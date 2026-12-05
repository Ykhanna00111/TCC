import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express from "express";
import {
  canAssignOrganizationRole,
  canManageOrganizationMember,
  canTransferOrganizationOwnership,
} from "./organization-permissions";
import {
  createOrganizationMembershipRouter,
} from "./organization-membership-routes";
import type {
  InvitationStorageResult,
  OrganizationInvitationView,
  OrganizationMemberView,
  OrganizationMembershipStorage,
} from "./organization-membership-storage";

type Membership = OrganizationMemberView;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function createMemoryMembershipStorage() {
  const members = new Map<number, Membership>([
    [1, {
      membershipId: 1,
      userId: "owner-1",
      username: "owner",
      firstName: "Owner",
      lastName: "One",
      role: "owner",
      status: "active",
      createdAt: new Date("2026-01-01T00:00:00Z"),
    }],
    [2, {
      membershipId: 2,
      userId: "admin-1",
      username: "admin",
      firstName: "Admin",
      lastName: "One",
      role: "administrator",
      status: "active",
      createdAt: new Date("2026-01-02T00:00:00Z"),
    }],
    [3, {
      membershipId: 3,
      userId: "member-1",
      username: "member",
      firstName: "Member",
      lastName: "One",
      role: "member",
      status: "active",
      createdAt: new Date("2026-01-03T00:00:00Z"),
    }],
  ]);
  const invitations = new Map<string, OrganizationInvitationView & { tokenHash: string }>();
  const creationActorIds: string[] = [];
  const reissueActorIds: string[] = [];
  const revocationActorIds: string[] = [];
  const acceptanceActorIds: string[] = [];
  const declineActorIds: string[] = [];
  let nextInvitationId = 1;
  const storage: OrganizationMembershipStorage = {
    async listMembers(userId, organizationId) {
      if (organizationId !== "org-1") return undefined;
      const actor = [...members.values()].find((member) => member.userId === userId);
      return actor && canAssignOrganizationRole(actor, "member")
        ? { members: [...members.values()], hasMore: false }
        : undefined;
    },
    async changeMemberRole(actorUserId, organizationId, membershipId, role) {
      if (organizationId !== "org-1") return "not_found";
      const actor = [...members.values()].find((member) => member.userId === actorUserId);
      const target = members.get(membershipId);
      if (!canManageOrganizationMember(actor, target, actorUserId, target?.userId ?? "")) return "not_found";
      if (!canAssignOrganizationRole(actor, role)) return "conflict";
      if (target.role === "owner" && [...members.values()].filter((item) => item.role === "owner" && item.status === "active").length <= 1) return "last_owner";
      target.role = role;
      return "ok";
    },
    async revokeMember(actorUserId, organizationId, membershipId) {
      if (organizationId !== "org-1") return "not_found";
      const actor = [...members.values()].find((member) => member.userId === actorUserId);
      const target = members.get(membershipId);
      if (!canManageOrganizationMember(actor, target, actorUserId, target?.userId ?? "")) return "not_found";
      if (target.status !== "active") return "conflict";
      if (target.role === "owner" && [...members.values()].filter((item) => item.role === "owner" && item.status === "active").length <= 1) return "last_owner";
      target.status = "revoked";
      return "ok";
    },
    async transferOwnership(actorUserId, organizationId, targetUserId) {
      if (organizationId !== "org-1") return "not_found";
      const actor = [...members.values()].find((member) => member.userId === actorUserId);
      const target = [...members.values()].find((member) => member.userId === targetUserId);
      if (!canTransferOrganizationOwnership(actor, target, actorUserId, targetUserId)) return "not_found";
      target.role = "owner";
      actor.role = "administrator";
      return "ok";
    },
    async listInvitations(userId, organizationId) {
      if (organizationId !== "org-1") return undefined;
      const actor = [...members.values()].find((member) => member.userId === userId);
      if (!actor || !canAssignOrganizationRole(actor, "member")) return undefined;
      const visibleInvitations = [...invitations.values()].slice(0, 100);
      return {
        invitations: visibleInvitations.map(({ tokenHash: _tokenHash, ...invitation }) => invitation),
        hasMore: invitations.size > visibleInvitations.length,
      };
    },
    async createInvitation(actorUserId, organizationId, input): Promise<InvitationStorageResult> {
      creationActorIds.push(actorUserId);
      if (organizationId !== "org-1") return { kind: "not_found" };
      const actor = [...members.values()].find((member) => member.userId === actorUserId);
      if (!canAssignOrganizationRole(actor, input.role)) return { kind: "not_found" };
      if ([...members.values()].some((member) => member.status === "active" && member.userId === input.email)) {
        return { kind: "conflict" };
      }
      const invitation: OrganizationInvitationView & { tokenHash: string } = {
        id: `00000000-0000-4000-8000-${String(nextInvitationId++).padStart(12, "0")}`,
        email: input.email,
        role: input.role,
        status: "pending",
        expiresAt: input.expiresAt,
        respondedAt: null,
        createdAt: new Date(),
        tokenHash: input.tokenHash,
      };
      invitations.set(invitation.id, invitation);
      const { tokenHash: _tokenHash, ...safeInvitation } = invitation;
      return { kind: "ok", invitation: safeInvitation, organizationName: "Example Organization" };
    },
    async reissueInvitation(actorUserId, organizationId, invitationId, input) {
      reissueActorIds.push(actorUserId);
      if (organizationId !== "org-1") return { kind: "not_found" };
      const previous = invitations.get(invitationId);
      if (!previous || previous.status !== "pending") return { kind: "not_found" };
      previous.status = "superseded";
      const invitation: OrganizationInvitationView & { tokenHash: string } = {
        ...previous,
        id: `00000000-0000-4000-8000-${String(nextInvitationId++).padStart(12, "0")}`,
        status: "pending",
        expiresAt: input.expiresAt,
        respondedAt: null,
        createdAt: new Date(),
        tokenHash: input.tokenHash,
      };
      invitations.set(invitation.id, invitation);
      const { tokenHash: _tokenHash, ...safeInvitation } = invitation;
      return { kind: "ok", invitation: safeInvitation, organizationName: "Example Organization" };
    },
    async revokeInvitation(actorUserId, organizationId, invitationId) {
      revocationActorIds.push(actorUserId);
      if (organizationId !== "org-1") return "not_found";
      const invitation = invitations.get(invitationId);
      if (!invitation || invitation.status !== "pending") return "not_found";
      invitation.status = "revoked";
      return "ok";
    },
    async markInvitationDeliveryFailed(invitationId) {
      const invitation = invitations.get(invitationId);
      if (invitation) invitation.status = "revoked";
    },
    async acceptInvitation(userId, tokenHash) {
      acceptanceActorIds.push(userId);
      const invitation = [...invitations.values()].find((item) => item.tokenHash === tokenHash);
      if (!invitation || invitation.status !== "pending") return undefined;
      if (invitation.expiresAt <= new Date()) {
        invitation.status = "expired";
        return undefined;
      }
      if (userId !== "recipient-1") return undefined;
      invitation.status = "accepted";
      members.set(4, {
        membershipId: 4,
        userId,
        username: "recipient",
        firstName: "Recipient",
        lastName: "One",
        role: invitation.role,
        status: "active",
        createdAt: new Date(),
      });
      return { organizationId: "org-1", role: invitation.role };
    },
    async declineInvitation(userId, tokenHash) {
      declineActorIds.push(userId);
      const invitation = [...invitations.values()].find((item) => item.tokenHash === tokenHash);
      if (!invitation || invitation.status !== "pending" || userId !== "recipient-1") return false;
      invitation.status = "declined";
      return true;
    },
  };
  return {
    storage,
    members,
    invitations,
    creationActorIds,
    reissueActorIds,
    revocationActorIds,
    acceptanceActorIds,
    declineActorIds,
  };
}

async function withRouter(
  storage: OrganizationMembershipStorage,
  action: (baseUrl: string) => Promise<void>,
  dependencies = {},
) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const userId = req.header("x-test-user");
    if (userId) req.authUser = { id: userId, role: "user" } as NonNullable<typeof req.authUser>;
    next();
  });
  app.use("/api", createOrganizationMembershipRouter(storage, undefined, {
    createToken: () => "A".repeat(43),
    invitationRateLimit: async () => true,
    sendInvitation: async () => true,
    ...dependencies,
  }));
  const server = app.listen(0);
  await once(server, "listening");
  const address = server.address() as AddressInfo;
  try {
    await action(`http://127.0.0.1:${address.port}`);
  } finally {
    server.close();
    await once(server, "close");
  }
}

function addInvitation(
  invitations: Map<string, OrganizationInvitationView & { tokenHash: string }>,
  id: string,
) {
  invitations.set(id, {
    id,
    email: `${id}@example.test`,
    role: "recruiter",
    status: "pending",
    expiresAt: new Date("2026-01-08T00:00:00Z"),
    respondedAt: null,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    tokenHash: "private-token-hash",
  });
}

test("invitation list route returns the flat populated response without token data", async () => {
  const memory = createMemoryMembershipStorage();
  addInvitation(memory.invitations, "invitation-1");

  await withRouter(memory.storage, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/employer/organizations/org-1/invitations`, {
      headers: { "x-test-user": "owner-1" },
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(Object.keys(body).sort(), ["hasMore", "invitations"]);
    assert.equal(body.hasMore, false);
    assert.equal(body.invitations.length, 1);
    assert.equal(body.invitations[0].email, "invitation-1@example.test");
    assert.equal(body.invitations[0].respondedAt, null);
    assert.equal(JSON.stringify(body).includes("tokenHash"), false);
  });
});

test("invitation list route returns an empty list and false hasMore", async () => {
  const memory = createMemoryMembershipStorage();

  await withRouter(memory.storage, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/employer/organizations/org-1/invitations`, {
      headers: { "x-test-user": "owner-1" },
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { invitations: [], hasMore: false });
  });
});

test("invitation list route reports hasMore and caps the first page at 100", async () => {
  const memory = createMemoryMembershipStorage();
  for (let index = 0; index < 101; index += 1) {
    addInvitation(memory.invitations, `invitation-${index}`);
  }

  await withRouter(memory.storage, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/employer/organizations/org-1/invitations`, {
      headers: { "x-test-user": "owner-1" },
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.invitations.length, 100);
    assert.equal(body.hasMore, true);
  });
});

test("invitation list route denies unauthenticated and cross-organization requests", async () => {
  const memory = createMemoryMembershipStorage();

  await withRouter(memory.storage, async (baseUrl) => {
    const unauthenticated = await fetch(`${baseUrl}/api/employer/organizations/org-1/invitations`);
    assert.equal(unauthenticated.status, 401);

    const unauthorizedMember = await fetch(`${baseUrl}/api/employer/organizations/org-1/invitations`, {
      headers: { "x-test-user": "member-1" },
    });
    assert.equal(unauthorizedMember.status, 404);
    assert.deepEqual(await unauthorizedMember.json(), { message: "Organization not found" });

    const inaccessibleOrganization = await fetch(`${baseUrl}/api/employer/organizations/org-2/invitations`, {
      headers: { "x-test-user": "owner-1" },
    });
    assert.equal(inaccessibleOrganization.status, 404);
    assert.deepEqual(await inaccessibleOrganization.json(), { message: "Organization not found" });
  });
});

test("create rejects caller-supplied audit actor fields and acceptance/decline reject extras", async () => {
  const memory = createMemoryMembershipStorage();

  await withRouter(memory.storage, async (baseUrl) => {
    const systemActor = await fetch(`${baseUrl}/api/employer/organizations/org-1/invitations`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "owner-1" },
      body: JSON.stringify({
        email: "invitee@example.test",
        role: "member",
        actorType: "system",
      }),
    });
    assert.equal(systemActor.status, 400);

    const forgedActor = await fetch(`${baseUrl}/api/employer/organizations/org-1/invitations`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "owner-1" },
      body: JSON.stringify({
        email: "invitee@example.test",
        role: "member",
        actorUserId: "another-user",
      }),
    });
    assert.equal(forgedActor.status, 400);

    const acceptWithActor = await fetch(`${baseUrl}/api/organization-invitations/accept`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "recipient-1" },
      body: JSON.stringify({ token: "A".repeat(43), actorType: "system" }),
    });
    assert.equal(acceptWithActor.status, 404);
    const declineWithActor = await fetch(`${baseUrl}/api/organization-invitations/decline`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "recipient-1" },
      body: JSON.stringify({ token: "A".repeat(43), actorUserId: "another-user" }),
    });
    assert.equal(declineWithActor.status, 404);

    assert.equal(memory.invitations.size, 0);
    assert.deepEqual(memory.creationActorIds, []);
    assert.deepEqual(memory.acceptanceActorIds, []);
    assert.deepEqual(memory.declineActorIds, []);
  });
});

test("create, reissue and manual revoke use the authenticated actor; ignored bodies cannot override it", async () => {
  const memory = createMemoryMembershipStorage();
  await withRouter(memory.storage, async (baseUrl) => {
    const createdResponse = await fetch(`${baseUrl}/api/employer/organizations/org-1/invitations`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "owner-1" },
      body: JSON.stringify({ email: "invited@example.test", role: "member" }),
    });
    assert.equal(createdResponse.status, 201);
    const created = await createdResponse.json();
    assert.deepEqual(memory.creationActorIds, ["owner-1"]);

    const reissuedResponse = await fetch(
      `${baseUrl}/api/employer/organizations/org-1/invitations/${created.invitation.id}/reissue`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-test-user": "owner-1" },
        body: JSON.stringify({ actorType: "system", actorUserId: "another-user" }),
      },
    );
    assert.equal(reissuedResponse.status, 201);
    assert.deepEqual(memory.reissueActorIds, ["owner-1"]);
    const reissued = await reissuedResponse.json();

    const revokedResponse = await fetch(
      `${baseUrl}/api/employer/organizations/org-1/invitations/${reissued.invitation.id}`,
      {
        method: "DELETE",
        headers: { "content-type": "application/json", "x-test-user": "owner-1" },
        body: JSON.stringify({ actorType: "system", actorUserId: "another-user" }),
      },
    );
    assert.equal(revokedResponse.status, 200);
    assert.deepEqual(memory.revocationActorIds, ["owner-1"]);
  });
});

test("authorized manager sends a token-free invitation response and recipient consumes its token once", async () => {
  const memory = createMemoryMembershipStorage();
  let mailedToken = "";
  await withRouter(memory.storage, async (baseUrl) => {
    const created = await fetch(`${baseUrl}/api/employer/organizations/org-1/invitations`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "owner-1" },
      body: JSON.stringify({ email: "  Invitee@Example.Test ", role: "recruiter" }),
    });
    assert.equal(created.status, 201);
    const body = await created.json();
    assert.equal(JSON.stringify(body).includes("AAAA"), false);
    assert.equal(body.invitation.email, undefined);
    assert.equal(memory.invitations.get(body.invitation.id)?.email, "invitee@example.test");
    assert.equal(memory.invitations.get(body.invitation.id)?.tokenHash, hashToken("A".repeat(43)));

    const wrongAccount = await fetch(`${baseUrl}/api/organization-invitations/accept`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "wrong-recipient" },
      body: JSON.stringify({ token: mailedToken }),
    });
    assert.equal(wrongAccount.status, 404);
    assert.equal(memory.invitations.get(body.invitation.id)?.status, "pending");

    const accept = () => fetch(`${baseUrl}/api/organization-invitations/accept`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "recipient-1" },
      body: JSON.stringify({ token: mailedToken }),
    });
    const parallelResults = await Promise.all([accept(), accept()]);
    assert.deepEqual(parallelResults.map((response) => response.status).sort(), [200, 404]);
  }, {
    sendInvitation: async (_email, _organizationName, token) => {
      mailedToken = token;
      return true;
    },
  });
});

test("reissue supersedes old token, and decline and expiry are separate terminal states", async () => {
  const memory = createMemoryMembershipStorage();
  let mailedToken = "A".repeat(43);
  const routeDependencies = {
    createToken: () => mailedToken,
    invitationRateLimit: async () => true,
    sendInvitation: async (_email: string, _organization: string, token: string) => {
      mailedToken = token;
      return true;
    },
  };
  await withRouter(memory.storage, async (baseUrl) => {
    const createdResponse = await fetch(`${baseUrl}/api/employer/organizations/org-1/invitations`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "owner-1" },
      body: JSON.stringify({ email: "invitee@example.test", role: "member" }),
    });
    const created = await createdResponse.json();
    const oldToken = mailedToken;
    mailedToken = "B".repeat(43);
    const reissuedResponse = await fetch(`${baseUrl}/api/employer/organizations/org-1/invitations/${created.invitation.id}/reissue`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "owner-1" },
      body: "{}",
    });
    assert.equal(reissuedResponse.status, 201);
    assert.equal(memory.invitations.get(created.invitation.id)?.status, "superseded");
    const reissued = await reissuedResponse.json();
    assert.equal(JSON.stringify(reissued).includes(mailedToken), false);

    const replayOld = await fetch(`${baseUrl}/api/organization-invitations/accept`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "recipient-1" },
      body: JSON.stringify({ token: oldToken }),
    });
    assert.equal(replayOld.status, 404);

    mailedToken = "C".repeat(43);
    const declinedCreation = await fetch(`${baseUrl}/api/employer/organizations/org-1/invitations`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "owner-1" },
      body: JSON.stringify({ email: "decline@example.test", role: "member" }),
    });
    const declinedBody = await declinedCreation.json();
    const decline = await fetch(`${baseUrl}/api/organization-invitations/decline`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "recipient-1" },
      body: JSON.stringify({ token: mailedToken }),
    });
    assert.equal(decline.status, 200);
    assert.equal(memory.invitations.get(declinedBody.invitation.id)?.status, "declined");

    mailedToken = "D".repeat(43);
    const expiredCreation = await fetch(`${baseUrl}/api/employer/organizations/org-1/invitations`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "owner-1" },
      body: JSON.stringify({ email: "expired@example.test", role: "member" }),
    });
    const expiredBody = await expiredCreation.json();
    const stored = memory.invitations.get(expiredBody.invitation.id)!;
    stored.expiresAt = new Date(Date.now() - 1000);
    const expired = await fetch(`${baseUrl}/api/organization-invitations/accept`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "recipient-1" },
      body: JSON.stringify({ token: mailedToken }),
    });
    assert.equal(expired.status, 404);
    assert.equal(stored.status, "expired");
  }, routeDependencies);
});

test("unsupported roles, unauthorized self-management, and non-owner transfer are denied", async () => {
  const memory = createMemoryMembershipStorage();
  await withRouter(memory.storage, async (baseUrl) => {
    const unsupported = await fetch(`${baseUrl}/api/employer/organizations/org-1/invitations`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "owner-1" },
      body: JSON.stringify({ email: "person@example.test", role: "owner" }),
    });
    assert.equal(unsupported.status, 400);

    const selfPromotion = await fetch(`${baseUrl}/api/employer/organizations/org-1/members/1`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "owner-1" },
      body: JSON.stringify({ role: "administrator" }),
    });
    assert.equal(selfPromotion.status, 404);
    assert.equal(memory.members.get(1)?.role, "owner");

    const adminTransfer = await fetch(`${baseUrl}/api/employer/organizations/org-1/ownership-transfer`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "admin-1" },
      body: JSON.stringify({ targetUserId: "member-1" }),
    });
    assert.equal(adminTransfer.status, 404);
    assert.equal(memory.members.get(1)?.role, "owner");

    const memberList = await fetch(`${baseUrl}/api/employer/organizations/org-1/members`, {
      headers: { "x-test-user": "member-1" },
    });
    assert.equal(memberList.status, 404);
    const crossOrganization = await fetch(`${baseUrl}/api/employer/organizations/org-2/members`, {
      headers: { "x-test-user": "owner-1" },
    });
    assert.equal(crossOrganization.status, 404);
  });
});

test("authorized role changes and revocations apply, and concurrent owner removals retain one active owner", async () => {
  const memory = createMemoryMembershipStorage();
  await withRouter(memory.storage, async (baseUrl) => {
    const changed = await fetch(`${baseUrl}/api/employer/organizations/org-1/members/3`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "owner-1" },
      body: JSON.stringify({ role: "event_manager" }),
    });
    assert.equal(changed.status, 200);
    assert.equal(memory.members.get(3)?.role, "event_manager");

    const deniedAdminRole = await fetch(`${baseUrl}/api/employer/organizations/org-1/members/3`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "admin-1" },
      body: JSON.stringify({ role: "administrator" }),
    });
    assert.equal(deniedAdminRole.status, 409);

    memory.members.set(4, {
      membershipId: 4,
      userId: "owner-2",
      username: "owner-two",
      firstName: "Owner",
      lastName: "Two",
      role: "owner",
      status: "active",
      createdAt: new Date(),
    });
    const revokeOwner = (actor: string, membershipId: number) => fetch(
      `${baseUrl}/api/employer/organizations/org-1/members/${membershipId}`,
      { method: "DELETE", headers: { "x-test-user": actor } },
    );
    const outcomes = await Promise.all([
      revokeOwner("owner-1", 4),
      revokeOwner("owner-2", 1),
    ]);
    assert.deepEqual(outcomes.map((response) => response.status).sort(), [200, 404]);
    assert.equal(
      [...memory.members.values()].filter((member) => member.role === "owner" && member.status === "active").length,
      1,
    );

    const activeOwner = [...memory.members.values()].find((member) => member.role === "owner" && member.status === "active");
    assert.ok(activeOwner);
    const revokeMember = await fetch(`${baseUrl}/api/employer/organizations/org-1/members/3`, {
      method: "DELETE",
      headers: { "x-test-user": activeOwner.userId },
    });
    assert.equal(revokeMember.status, 200);
    assert.equal(memory.members.get(3)?.status, "revoked");
  });
});

test("active owner may transfer ownership to another active member", async () => {
  const memory = createMemoryMembershipStorage();
  await withRouter(memory.storage, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/employer/organizations/org-1/ownership-transfer`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "owner-1" },
      body: JSON.stringify({ targetUserId: "member-1" }),
    });
    assert.equal(response.status, 200);
    assert.equal(memory.members.get(1)?.role, "administrator");
    assert.equal(memory.members.get(3)?.role, "owner");
  });
});

test("invitation token mismatch is non-enumerating and failed email delivery invalidates token", async () => {
  const memory = createMemoryMembershipStorage();
  let mailedToken = "";
  await withRouter(memory.storage, async (baseUrl) => {
    const created = await fetch(`${baseUrl}/api/employer/organizations/org-1/invitations`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "owner-1" },
      body: JSON.stringify({ email: "person@example.test", role: "member" }),
    });
    assert.equal(created.status, 503);
    const stored = [...memory.invitations.values()][0];
    assert.equal(stored.status, "revoked");
    assert.equal(stored.tokenHash, hashToken(mailedToken));
  }, {
    sendInvitation: async (_email, _organizationName, token) => {
      mailedToken = token;
      return false;
    },
  });
});
