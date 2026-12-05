import {
  opportunityAuditEvents,
  organizationInvitations,
  organizationMemberships,
  organizations,
  users,
} from "@shared/schema";
import { and, asc, desc, eq, lte, sql } from "drizzle-orm";
import { db } from "./db";
import {
  canAssignOrganizationRole,
  canManageOrganizationMember,
  canTransferOrganizationOwnership,
  hasOrganizationPermission,
  type AssignableOrganizationRole,
} from "./organization-permissions";

const INVITATION_STATUSES = [
  "pending",
  "accepted",
  "declined",
  "expired",
  "revoked",
  "superseded",
] as const;

export interface OrganizationMemberView {
  membershipId: number;
  userId: string;
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  role: string;
  status: string;
  createdAt: Date | null;
}

export interface OrganizationInvitationView {
  id: string;
  email: string;
  role: string;
  status: typeof INVITATION_STATUSES[number];
  expiresAt: Date;
  respondedAt: Date | null;
  createdAt: Date;
}

export type InvitationStorageResult =
  | {
      kind: "ok";
      invitation: OrganizationInvitationView;
      organizationName: string;
    }
  | { kind: "not_found" | "conflict" | "expired" };

export interface OrganizationMembershipStorage {
  listMembers(
    userId: string,
    organizationId: string,
  ): Promise<{ members: OrganizationMemberView[]; hasMore: boolean } | undefined>;
  changeMemberRole(
    actorUserId: string,
    organizationId: string,
    membershipId: number,
    role: AssignableOrganizationRole,
  ): Promise<"ok" | "not_found" | "conflict" | "last_owner">;
  revokeMember(
    actorUserId: string,
    organizationId: string,
    membershipId: number,
  ): Promise<"ok" | "not_found" | "conflict" | "last_owner">;
  transferOwnership(
    actorUserId: string,
    organizationId: string,
    targetUserId: string,
  ): Promise<"ok" | "not_found" | "conflict">;
  listInvitations(
    userId: string,
    organizationId: string,
  ): Promise<{ invitations: OrganizationInvitationView[]; hasMore: boolean } | undefined>;
  createInvitation(
    actorUserId: string,
    organizationId: string,
    input: { email: string; role: AssignableOrganizationRole; tokenHash: string; expiresAt: Date },
  ): Promise<InvitationStorageResult>;
  reissueInvitation(
    actorUserId: string,
    organizationId: string,
    invitationId: string,
    input: { tokenHash: string; expiresAt: Date },
  ): Promise<InvitationStorageResult>;
  revokeInvitation(
    actorUserId: string,
    organizationId: string,
    invitationId: string,
  ): Promise<"ok" | "not_found" | "expired">;
  markInvitationDeliveryFailed(invitationId: string): Promise<void>;
  acceptInvitation(
    userId: string,
    tokenHash: string,
  ): Promise<{ organizationId: string; role: string } | undefined>;
  declineInvitation(userId: string, tokenHash: string): Promise<boolean>;
}

function requireDatabase() {
  if (!db) throw new Error("Database not initialized. Check DATABASE_URL environment variable.");
  return db;
}

async function writeAudit(
  executor: any,
  input: {
    actorUserId: string;
    organizationId: string;
    action: string;
    details?: Record<string, unknown>;
  },
) {
  await executor.insert(opportunityAuditEvents).values({
    actorUserId: input.actorUserId,
    organizationId: input.organizationId,
    action: input.action,
    details: input.details ?? {},
  });
}

async function lockOrganization(executor: any, organizationId: string) {
  const [organization] = await executor
    .select({ id: organizations.id, name: organizations.name })
    .from(organizations)
    .where(eq(organizations.id, organizationId))
    .limit(1)
    .for("update");
  return organization as { id: string; name: string } | undefined;
}

async function getMembership(executor: any, organizationId: string, userId: string) {
  const [membership] = await executor
    .select({
      id: organizationMemberships.id,
      userId: organizationMemberships.userId,
      role: organizationMemberships.role,
      status: organizationMemberships.status,
    })
    .from(organizationMemberships)
    .where(and(
      eq(organizationMemberships.organizationId, organizationId),
      eq(organizationMemberships.userId, userId),
    ))
    .limit(1)
    .for("update");
  return membership;
}

async function auditDenied(
  executor: any,
  organizationId: string,
  actorUserId: string,
  action: string,
) {
  await writeAudit(executor, {
    actorUserId,
    organizationId,
    action: "organization_access_denied",
    details: { operation: action },
  });
}

async function checkInvitationManager(
  tx: any,
  actorUserId: string,
  organizationId: string,
  action: string,
) {
  const organization = await lockOrganization(tx, organizationId);
  if (!organization) return undefined;
  const actor = await getMembership(tx, organizationId, actorUserId);
  if (!hasOrganizationPermission(actor, "organization.members.manage")) {
    await auditDenied(tx, organizationId, actorUserId, action);
    return undefined;
  }
  return { organization, actor };
}

function invitationView(row: typeof organizationInvitations.$inferSelect): OrganizationInvitationView {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    status: row.status as OrganizationInvitationView["status"],
    expiresAt: row.expiresAt,
    respondedAt: row.respondedAt,
    createdAt: row.createdAt,
  };
}

async function expireInvitationRows(executor: any, organizationId: string, now: Date) {
  const expired = await executor.update(organizationInvitations)
    .set({ status: "expired", updatedAt: now, respondedAt: now })
    .where(and(
      eq(organizationInvitations.organizationId, organizationId),
      eq(organizationInvitations.status, "pending"),
      lte(organizationInvitations.expiresAt, now),
    ))
    .returning({
      id: organizationInvitations.id,
      invitedBy: organizationInvitations.invitedBy,
    });
  for (const invitation of expired) {
    await writeAudit(executor, {
      actorUserId: invitation.invitedBy,
      organizationId,
      action: "organization_invitation_expired",
      details: { invitationId: invitation.id },
    });
  }
}

async function insertInvitation(
  tx: any,
  actorUserId: string,
  organizationId: string,
  organizationName: string,
  input: { email: string; role: AssignableOrganizationRole; tokenHash: string; expiresAt: Date },
) {
  const now = new Date();
  await expireInvitationRows(tx, organizationId, now);

  const [actor] = await tx.select({ email: users.email }).from(users)
    .where(eq(users.id, actorUserId)).limit(1);
  if (!actor || actor.email?.trim().toLowerCase() === input.email) return { kind: "conflict" as const };

  const [existingMember] = await tx.select({ userId: organizationMemberships.userId })
    .from(organizationMemberships)
    .innerJoin(users, eq(users.id, organizationMemberships.userId))
    .where(and(
      eq(organizationMemberships.organizationId, organizationId),
      eq(organizationMemberships.status, "active"),
      sql`lower(trim(${users.email})) = ${input.email}`,
    ))
    .limit(1);
  if (existingMember) return { kind: "conflict" as const };

  const superseded = await tx.update(organizationInvitations)
    .set({ status: "superseded", updatedAt: now, respondedAt: now })
    .where(and(
      eq(organizationInvitations.organizationId, organizationId),
      eq(organizationInvitations.email, input.email),
      eq(organizationInvitations.status, "pending"),
    ))
    .returning({ id: organizationInvitations.id });
  for (const invitation of superseded) {
    await writeAudit(tx, {
      actorUserId,
      organizationId,
      action: "organization_invitation_superseded",
      details: { invitationId: invitation.id },
    });
  }

  const [invitation] = await tx.insert(organizationInvitations).values({
    organizationId,
    email: input.email,
    role: input.role,
    tokenHash: input.tokenHash,
    status: "pending",
    invitedBy: actorUserId,
    expiresAt: input.expiresAt,
  }).returning();
  await writeAudit(tx, {
    actorUserId,
    organizationId,
    action: "organization_invitation_created",
    details: { invitationId: invitation.id, role: invitation.role },
  });
  return {
    kind: "ok" as const,
    invitation: invitationView(invitation),
    organizationName,
  };
}

export const organizationMembershipStorage: OrganizationMembershipStorage = {
  async listMembers(userId, organizationId) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const access = await checkInvitationManager(tx, userId, organizationId, "membership_list");
      if (!access) return undefined;
      const rows = await tx.select({
        membershipId: organizationMemberships.id,
        userId: users.id,
        username: users.username,
        firstName: users.firstName,
        lastName: users.lastName,
        role: organizationMemberships.role,
        status: organizationMemberships.status,
        createdAt: organizationMemberships.createdAt,
      })
        .from(organizationMemberships)
        .innerJoin(users, eq(users.id, organizationMemberships.userId))
        .where(eq(organizationMemberships.organizationId, organizationId))
        .orderBy(asc(organizationMemberships.id))
        .limit(101);
      return {
        members: rows.slice(0, 100) as OrganizationMemberView[],
        hasMore: rows.length > 100,
      };
    });
  },

  async changeMemberRole(actorUserId, organizationId, membershipId, role) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const organization = await lockOrganization(tx, organizationId);
      if (!organization) return "not_found";
      const actor = await getMembership(tx, organizationId, actorUserId);
      const [target] = await tx.select({
        id: organizationMemberships.id,
        userId: organizationMemberships.userId,
        role: organizationMemberships.role,
        status: organizationMemberships.status,
      }).from(organizationMemberships)
        .where(and(
          eq(organizationMemberships.id, membershipId),
          eq(organizationMemberships.organizationId, organizationId),
        ))
        .limit(1)
        .for("update");
      if (!canManageOrganizationMember(actor, target, actorUserId, target?.userId ?? "")) {
        await auditDenied(tx, organizationId, actorUserId, "membership_role_change");
        return "not_found";
      }
      if (!canAssignOrganizationRole(actor, role)) {
        await auditDenied(tx, organizationId, actorUserId, "membership_role_assignment");
        return "conflict";
      }
      if (target.role === role) return "conflict";
      if (target.role === "owner") {
        const [ownerCount] = await tx.select({ count: sql<number>`count(*)::int` })
          .from(organizationMemberships)
          .where(and(
            eq(organizationMemberships.organizationId, organizationId),
            eq(organizationMemberships.status, "active"),
            eq(organizationMemberships.role, "owner"),
          ));
        if (Number(ownerCount?.count ?? 0) <= 1) return "last_owner";
      }
      await tx.update(organizationMemberships)
        .set({ role, status: "active" })
        .where(eq(organizationMemberships.id, membershipId));
      await writeAudit(tx, {
        actorUserId,
        organizationId,
        action: "organization_member_role_changed",
        details: { membershipId, previousRole: target.role, role },
      });
      return "ok";
    });
  },

  async revokeMember(actorUserId, organizationId, membershipId) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const organization = await lockOrganization(tx, organizationId);
      if (!organization) return "not_found";
      const actor = await getMembership(tx, organizationId, actorUserId);
      const [target] = await tx.select({
        id: organizationMemberships.id,
        userId: organizationMemberships.userId,
        role: organizationMemberships.role,
        status: organizationMemberships.status,
      }).from(organizationMemberships)
        .where(and(
          eq(organizationMemberships.id, membershipId),
          eq(organizationMemberships.organizationId, organizationId),
        ))
        .limit(1)
        .for("update");
      if (!canManageOrganizationMember(actor, target, actorUserId, target?.userId ?? "")) {
        await auditDenied(tx, organizationId, actorUserId, "membership_revocation");
        return "not_found";
      }
      if (target.status !== "active") return "conflict";
      if (target.role === "owner") {
        const [ownerCount] = await tx.select({ count: sql<number>`count(*)::int` })
          .from(organizationMemberships)
          .where(and(
            eq(organizationMemberships.organizationId, organizationId),
            eq(organizationMemberships.status, "active"),
            eq(organizationMemberships.role, "owner"),
          ));
        if (Number(ownerCount?.count ?? 0) <= 1) return "last_owner";
      }
      await tx.update(organizationMemberships)
        .set({ status: "revoked" })
        .where(eq(organizationMemberships.id, membershipId));
      await writeAudit(tx, {
        actorUserId,
        organizationId,
        action: "organization_membership_revoked",
        details: { membershipId, role: target.role },
      });
      return "ok";
    });
  },

  async transferOwnership(actorUserId, organizationId, targetUserId) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const organization = await lockOrganization(tx, organizationId);
      if (!organization) return "not_found";
      const actor = await getMembership(tx, organizationId, actorUserId);
      const target = await getMembership(tx, organizationId, targetUserId);
      if (!canTransferOrganizationOwnership(actor, target, actorUserId, targetUserId)) {
        await auditDenied(tx, organizationId, actorUserId, "ownership_transfer");
        return "not_found";
      }
      await tx.update(organizationMemberships)
        .set({ role: "owner", status: "active" })
        .where(and(
          eq(organizationMemberships.organizationId, organizationId),
          eq(organizationMemberships.userId, targetUserId),
        ));
      await tx.update(organizationMemberships)
        .set({ role: "administrator", status: "active" })
        .where(and(
          eq(organizationMemberships.organizationId, organizationId),
          eq(organizationMemberships.userId, actorUserId),
        ));
      await writeAudit(tx, {
        actorUserId,
        organizationId,
        action: "organization_ownership_transferred",
        details: { previousOwnerRole: "administrator" },
      });
      return "ok";
    });
  },

  async listInvitations(userId, organizationId) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const access = await checkInvitationManager(tx, userId, organizationId, "invitation_list");
      if (!access) return undefined;
      await expireInvitationRows(tx, organizationId, new Date());
      const rows = await tx.select().from(organizationInvitations)
        .where(eq(organizationInvitations.organizationId, organizationId))
        .orderBy(desc(organizationInvitations.createdAt), desc(organizationInvitations.id))
        .limit(101);
      return {
        invitations: rows.slice(0, 100).map(invitationView),
        hasMore: rows.length > 100,
      };
    });
  },

  async createInvitation(actorUserId, organizationId, input) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const access = await checkInvitationManager(tx, actorUserId, organizationId, "invitation_create");
      if (!access) return { kind: "not_found" };
      if (!canAssignOrganizationRole(access.actor, input.role)) {
        await auditDenied(tx, organizationId, actorUserId, "invitation_role_assignment");
        return { kind: "not_found" };
      }
      return insertInvitation(tx, actorUserId, organizationId, access.organization.name, input);
    });
  },

  async reissueInvitation(actorUserId, organizationId, invitationId, input) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const access = await checkInvitationManager(tx, actorUserId, organizationId, "invitation_reissue");
      if (!access) return { kind: "not_found" };
      const [existing] = await tx.select().from(organizationInvitations)
        .where(and(
          eq(organizationInvitations.id, invitationId),
          eq(organizationInvitations.organizationId, organizationId),
        ))
        .limit(1)
        .for("update");
      if (!existing) {
        return { kind: "not_found" };
      }
      if (!canAssignOrganizationRole(access.actor, existing.role)) {
        await auditDenied(tx, organizationId, actorUserId, "invitation_reissue");
        return { kind: "not_found" };
      }
      if (existing.status !== "pending") return { kind: "not_found" };
      if (existing.expiresAt <= new Date()) {
        await tx.update(organizationInvitations)
          .set({ status: "expired", respondedAt: new Date(), updatedAt: new Date() })
          .where(eq(organizationInvitations.id, invitationId));
        await writeAudit(tx, {
          actorUserId,
          organizationId,
          action: "organization_invitation_expired",
          details: { invitationId },
        });
        return { kind: "expired" };
      }
      await tx.update(organizationInvitations)
        .set({ status: "superseded", respondedAt: new Date(), updatedAt: new Date() })
        .where(eq(organizationInvitations.id, invitationId));
      await writeAudit(tx, {
        actorUserId,
        organizationId,
        action: "organization_invitation_superseded",
        details: { invitationId },
      });
      return insertInvitation(tx, actorUserId, organizationId, access.organization.name, {
        email: existing.email,
        role: existing.role as AssignableOrganizationRole,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
      });
    });
  },

  async revokeInvitation(actorUserId, organizationId, invitationId) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const access = await checkInvitationManager(tx, actorUserId, organizationId, "invitation_revoke");
      if (!access) return "not_found";
      const [invitation] = await tx.select().from(organizationInvitations)
        .where(and(
          eq(organizationInvitations.id, invitationId),
          eq(organizationInvitations.organizationId, organizationId),
        ))
        .limit(1)
        .for("update");
      if (!invitation) return "not_found";
      if (!canAssignOrganizationRole(access.actor, invitation.role)) {
        await auditDenied(tx, organizationId, actorUserId, "invitation_revoke");
        return "not_found";
      }
      if (invitation.status !== "pending") return "not_found";
      if (invitation.expiresAt <= new Date()) {
        const now = new Date();
        await tx.update(organizationInvitations)
          .set({ status: "expired", respondedAt: now, updatedAt: now })
          .where(eq(organizationInvitations.id, invitationId));
        await writeAudit(tx, {
          actorUserId: invitation.invitedBy,
          organizationId,
          action: "organization_invitation_expired",
          details: { invitationId },
        });
        return "expired";
      }
      await tx.update(organizationInvitations)
        .set({ status: "revoked", respondedAt: new Date(), updatedAt: new Date() })
        .where(eq(organizationInvitations.id, invitationId));
      await writeAudit(tx, {
        actorUserId,
        organizationId,
        action: "organization_invitation_revoked",
        details: { invitationId },
      });
      return "ok";
    });
  },

  async markInvitationDeliveryFailed(invitationId) {
    const database = requireDatabase();
    await database.transaction(async (tx: any) => {
      const [invitation] = await tx.update(organizationInvitations)
        .set({ status: "revoked", respondedAt: new Date(), updatedAt: new Date() })
        .where(and(
          eq(organizationInvitations.id, invitationId),
          eq(organizationInvitations.status, "pending"),
        ))
        .returning({
          organizationId: organizationInvitations.organizationId,
          invitedBy: organizationInvitations.invitedBy,
        });
      if (!invitation) return;
      await writeAudit(tx, {
        actorUserId: invitation.invitedBy,
        organizationId: invitation.organizationId,
        action: "organization_invitation_delivery_failed",
        details: { invitationId },
      });
    });
  },

  async acceptInvitation(userId, tokenHash) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const [candidate] = await tx.select({
        id: organizationInvitations.id,
        organizationId: organizationInvitations.organizationId,
      }).from(organizationInvitations)
        .where(eq(organizationInvitations.tokenHash, tokenHash))
        .limit(1);
      if (!candidate) return undefined;
      const organization = await lockOrganization(tx, candidate.organizationId);
      if (!organization) return undefined;
      const [invitation] = await tx.select().from(organizationInvitations)
        .where(and(
          eq(organizationInvitations.id, candidate.id),
          eq(organizationInvitations.tokenHash, tokenHash),
        ))
        .limit(1)
        .for("update");
      if (!invitation || invitation.status !== "pending") return undefined;
      const now = new Date();
      if (invitation.expiresAt <= now) {
        await tx.update(organizationInvitations)
          .set({ status: "expired", respondedAt: now, updatedAt: now })
          .where(eq(organizationInvitations.id, invitation.id));
        await writeAudit(tx, {
          actorUserId: invitation.invitedBy,
          organizationId: invitation.organizationId,
          action: "organization_invitation_expired",
          details: { invitationId: invitation.id },
        });
        return undefined;
      }
      const [user] = await tx.select({ email: users.email }).from(users)
        .where(eq(users.id, userId)).limit(1);
      if (!user?.email || user.email.trim().toLowerCase() !== invitation.email) {
        await auditDenied(tx, invitation.organizationId, userId, "invitation_accept");
        return undefined;
      }
      const existingMembership = await getMembership(tx, invitation.organizationId, userId);
      if (existingMembership?.status === "active") {
        await auditDenied(tx, invitation.organizationId, userId, "invitation_accept_existing_member");
        return undefined;
      }
      if (existingMembership) {
        await tx.update(organizationMemberships)
          .set({ role: invitation.role, status: "active" })
          .where(eq(organizationMemberships.id, existingMembership.id));
      } else {
        await tx.insert(organizationMemberships).values({
          organizationId: invitation.organizationId,
          userId,
          role: invitation.role,
          status: "active",
        });
      }
      await tx.update(organizationInvitations)
        .set({ status: "accepted", respondedAt: now, updatedAt: now })
        .where(and(
          eq(organizationInvitations.id, invitation.id),
          eq(organizationInvitations.status, "pending"),
        ));
      await tx.update(organizationInvitations)
        .set({ status: "superseded", respondedAt: now, updatedAt: now })
        .where(and(
          eq(organizationInvitations.organizationId, invitation.organizationId),
          eq(organizationInvitations.email, invitation.email),
          eq(organizationInvitations.status, "pending"),
          sql`${organizationInvitations.id} <> ${invitation.id}`,
        ));
      await writeAudit(tx, {
        actorUserId: userId,
        organizationId: invitation.organizationId,
        action: "organization_invitation_accepted",
        details: { invitationId: invitation.id, role: invitation.role },
      });
      return { organizationId: invitation.organizationId, role: invitation.role };
    });
  },

  async declineInvitation(userId, tokenHash) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const [candidate] = await tx.select({
        id: organizationInvitations.id,
        organizationId: organizationInvitations.organizationId,
      }).from(organizationInvitations)
        .where(eq(organizationInvitations.tokenHash, tokenHash))
        .limit(1);
      if (!candidate) return false;
      const organization = await lockOrganization(tx, candidate.organizationId);
      if (!organization) return false;
      const [invitation] = await tx.select().from(organizationInvitations)
        .where(and(
          eq(organizationInvitations.id, candidate.id),
          eq(organizationInvitations.tokenHash, tokenHash),
        ))
        .limit(1)
        .for("update");
      if (!invitation || invitation.status !== "pending") {
        return false;
      }
      const now = new Date();
      if (invitation.expiresAt <= now) {
        await tx.update(organizationInvitations)
          .set({ status: "expired", respondedAt: now, updatedAt: now })
          .where(eq(organizationInvitations.id, invitation.id));
        await writeAudit(tx, {
          actorUserId: invitation.invitedBy,
          organizationId: invitation.organizationId,
          action: "organization_invitation_expired",
          details: { invitationId: invitation.id },
        });
        return false;
      }
      const [user] = await tx.select({ email: users.email }).from(users)
        .where(eq(users.id, userId)).limit(1);
      if (!user?.email || user.email.trim().toLowerCase() !== invitation.email) {
        await auditDenied(tx, invitation.organizationId, userId, "invitation_decline");
        return false;
      }
      await tx.update(organizationInvitations)
        .set({ status: "declined", respondedAt: now, updatedAt: now })
        .where(and(
          eq(organizationInvitations.id, invitation.id),
          eq(organizationInvitations.status, "pending"),
        ));
      await writeAudit(tx, {
        actorUserId: userId,
        organizationId: invitation.organizationId,
        action: "organization_invitation_declined",
        details: { invitationId: invitation.id },
      });
      return true;
    });
  },
};
