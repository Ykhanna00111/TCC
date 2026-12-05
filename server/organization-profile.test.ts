import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express from "express";
import {
  organizationProfileUpdateSchema,
} from "@shared/schema";
import { canAccessRoute, getRouteAccess } from "../client/src/lib/route-access";
import {
  hasActiveOrganizationMembership,
  hasOrganizationPermission,
} from "./organization-permissions";
import {
  createOrganizationProfileRouter,
  type OrganizationProfileRecord,
  type OrganizationProfileStorage,
} from "./organization-profile-routes";

const now = new Date("2026-03-01T10:00:00.000Z");

function createMemoryProfileStorage() {
  const organizations = new Map<string, OrganizationProfileRecord>([
    ["org-1", {
      id: "org-1",
      name: "Example Security",
      website: "https://example.test",
      description: null,
      industry: null,
      organizationType: null,
      headquartersCountry: null,
      headquartersCity: null,
      logoUrl: null,
      publicProfileEnabled: false,
      evidenceStatus: "unverified",
      createdAt: now,
      updatedAt: now,
    }],
    ["org-2", {
      id: "org-2",
      name: "Other Security",
      website: null,
      description: "Another organization's overview",
      industry: null,
      organizationType: null,
      headquartersCountry: null,
      headquartersCity: null,
      logoUrl: null,
      publicProfileEnabled: false,
      evidenceStatus: "unverified",
      createdAt: now,
      updatedAt: now,
    }],
  ]);
  const memberships = new Map<string, { role: string; status: string }>([
    ["owner-1:org-1", { role: "owner", status: "active" }],
    ["employer-1:org-1", { role: "employer", status: "active" }],
    ["administrator-1:org-1", { role: "administrator", status: "active" }],
    ["event-manager-1:org-1", { role: "event_manager", status: "active" }],
    ["content-manager-1:org-1", { role: "content_manager", status: "active" }],
    ["member-1:org-1", { role: "member", status: "active" }],
    ["revoked-owner:org-1", { role: "owner", status: "revoked" }],
    ["unsupported-owner:org-1", { role: "future-role", status: "active" }],
    ["other-owner:org-2", { role: "owner", status: "active" }],
  ]);
  const updatedFields: string[][] = [];

  const storage: OrganizationProfileStorage = {
    async getOrganizationProfile(userId, organizationId) {
      const membership = memberships.get(`${userId}:${organizationId}`);
      const organization = organizations.get(organizationId);
      if (!organization || !hasActiveOrganizationMembership(membership)) {
        return undefined;
      }
      return { organization, ...membership };
    },
    async updateOrganizationProfile(userId, organizationId, input) {
      const membership = memberships.get(`${userId}:${organizationId}`);
      if (!hasOrganizationPermission(membership, "organization.profile.manage")) return undefined;
      const parsed = organizationProfileUpdateSchema.safeParse(input);
      if (!parsed.success) return undefined;
      const current = organizations.get(organizationId);
      if (!current) return undefined;
      const updated = { ...current, ...parsed.data, updatedAt: new Date(now.getTime() + 1000) };
      organizations.set(organizationId, updated);
      updatedFields.push(Object.keys(parsed.data).sort());
      return updated;
    },
  };
  return { storage, organizations, memberships, updatedFields };
}

async function withRouter(
  storage: OrganizationProfileStorage,
  action: (baseUrl: string) => Promise<void>,
) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const userId = req.header("x-test-user");
    if (userId) req.authUser = { id: userId, role: "user" } as NonNullable<typeof req.authUser>;
    next();
  });
  app.use("/api", createOrganizationProfileRouter(storage));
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

test("organization profile schema validates supported fields and normalizes optional blanks", () => {
  const valid = organizationProfileUpdateSchema.safeParse({
    name: "  Example Security  ",
    website: "https://example.test",
    description: "  Security engineering and response.  ",
    industry: "incident-response",
    organizationType: "company",
    headquartersCountry: "  Canada ",
    headquartersCity: "  Toronto ",
    logoUrl: "https://example.test/logo.png",
  });
  assert.equal(valid.success, true);
  if (!valid.success) return;
  assert.equal(valid.data.name, "Example Security");
  assert.equal(valid.data.description, "Security engineering and response.");
  assert.equal(valid.data.headquartersCity, "Toronto");

  const emptyOptionalValues = organizationProfileUpdateSchema.safeParse({
    website: "   ",
    description: " ",
    industry: " ",
    organizationType: "",
    headquartersCountry: "",
    headquartersCity: "  ",
    logoUrl: "",
  });
  assert.equal(emptyOptionalValues.success, true);
  if (!emptyOptionalValues.success) return;
  assert.equal(emptyOptionalValues.data.website, null);
  assert.equal(emptyOptionalValues.data.description, null);
  assert.equal(emptyOptionalValues.data.industry, null);
  assert.equal(emptyOptionalValues.data.organizationType, null);
  assert.equal(emptyOptionalValues.data.logoUrl, null);
});
test("organization profile schema rejects unsafe URLs, unsupported values, unknown fields, and bounds violations", () => {
  for (const url of [
    "http://example.test",
    "javascript:alert(1)",
    "https://user:pass@example.test",
    "https://",
  ]) {
    assert.equal(organizationProfileUpdateSchema.safeParse({ website: url }).success, false);
    assert.equal(organizationProfileUpdateSchema.safeParse({ logoUrl: url }).success, false);
  }

  assert.equal(organizationProfileUpdateSchema.safeParse({ industry: "general-it" }).success, false);
  assert.equal(organizationProfileUpdateSchema.safeParse({ organizationType: "university" }).success, false);
  assert.equal(organizationProfileUpdateSchema.safeParse({ evidenceStatus: "verified" }).success, false);
  assert.equal(organizationProfileUpdateSchema.safeParse({ createdBy: "attacker" }).success, false);
  assert.equal(organizationProfileUpdateSchema.safeParse({ id: "org-2" }).success, false);
  for (const immutableField of [
    "createdAt",
    "updatedAt",
    "membership",
    "auditHistory",
  ]) {
    assert.equal(
      organizationProfileUpdateSchema.safeParse({ [immutableField]: "attacker" }).success,
      false,
    );
  }
  assert.equal(organizationProfileUpdateSchema.safeParse({ name: " " }).success, false);
  assert.equal(organizationProfileUpdateSchema.safeParse({ name: "x".repeat(161) }).success, false);
  assert.equal(organizationProfileUpdateSchema.safeParse({ description: "x".repeat(2001) }).success, false);
  assert.equal(organizationProfileUpdateSchema.safeParse({ headquartersCountry: "x".repeat(101) }).success, false);
  assert.equal(organizationProfileUpdateSchema.safeParse({ headquartersCity: "x".repeat(121) }).success, false);
  assert.equal(organizationProfileUpdateSchema.safeParse({ logoUrl: `https://${"a".repeat(2048)}.test` }).success, false);
  assert.equal(organizationProfileUpdateSchema.safeParse({ website: `https://example.test/${"a".repeat(2048)}` }).success, false);
  assert.equal(organizationProfileUpdateSchema.safeParse({}).success, false);
});

test("active owners can read and partially update profiles without changing immutable or omitted fields", async () => {
  const memory = createMemoryProfileStorage();
  await withRouter(memory.storage, async (baseUrl) => {
    const initial = await fetch(`${baseUrl}/api/employer/organizations/org-1/profile`, {
      headers: { "x-test-user": "owner-1" },
    });
    assert.equal(initial.status, 200);
    const initialBody = await initial.json();
    assert.equal(initialBody.permissions.canManageProfile, true);
    assert.equal(initialBody.permissions.canManageSettings, true);
    assert.equal(initialBody.permissions.canSubmitEvidence, true);
    assert.equal(initialBody.permissions.canManageEvents, true);
    assert.equal(initialBody.permissions.canManageContent, true);
    assert.equal("createdBy" in initialBody.organization, false);

    const response = await fetch(`${baseUrl}/api/employer/organizations/org-1/profile`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "owner-1" },
      body: JSON.stringify({ description: " Incident response services ", logoUrl: "https://example.test/logo.svg" }),
    });
    assert.equal(response.status, 200);
    const updated = (await response.json()).organization as OrganizationProfileRecord;
    assert.equal(updated.description, "Incident response services");
    assert.equal(updated.logoUrl, "https://example.test/logo.svg");
    assert.equal(updated.name, "Example Security");
    assert.equal(updated.website, "https://example.test");
    assert.equal(updated.evidenceStatus, "unverified");
    assert.equal(updated.updatedAt > updated.createdAt, true);
    assert.equal(memory.updatedFields.length, 1);
    assert.deepEqual(memory.updatedFields[0], ["description", "logoUrl"]);
  });
});

test("legacy employers may view profiles but cannot edit while authorized administrators can", async () => {
  const memory = createMemoryProfileStorage();
  await withRouter(memory.storage, async (baseUrl) => {
    const read = await fetch(`${baseUrl}/api/employer/organizations/org-1/profile`, {
      headers: { "x-test-user": "employer-1" },
    });
    assert.equal(read.status, 200);
    const readBody = await read.json();
    assert.equal(readBody.permissions.canManageProfile, false);
    assert.equal(readBody.permissions.canManageSettings, false);
    assert.equal(readBody.permissions.canSubmitEvidence, false);
    assert.equal(readBody.permissions.canManageEvents, false);
    assert.equal(readBody.permissions.canManageContent, false);

    const update = await fetch(`${baseUrl}/api/employer/organizations/org-1/profile`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "employer-1" },
      body: JSON.stringify({ name: "Unauthorized change" }),
    });
    assert.equal(update.status, 404);
    assert.equal(memory.organizations.get("org-1")?.name, "Example Security");

    const administratorUpdate = await fetch(`${baseUrl}/api/employer/organizations/org-1/profile`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "administrator-1" },
      body: JSON.stringify({ description: "Administratively managed profile" }),
    });
    assert.equal(administratorUpdate.status, 200);

    for (const userId of ["revoked-owner", "unsupported-owner", "missing-member"]) {
      const denied = await fetch(`${baseUrl}/api/employer/organizations/org-1/profile`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-test-user": userId },
        body: JSON.stringify({ description: "Unauthorized update" }),
      });
      assert.equal(denied.status, 404);
    }

    const crossOrganization = await fetch(`${baseUrl}/api/employer/organizations/org-2/profile`, {
      headers: { "x-test-user": "owner-1" },
    });
    assert.equal(crossOrganization.status, 404);
    assert.equal((await crossOrganization.text()).includes("Another organization's overview"), false);
  });
});

test("event and content managers can discover only their organization capabilities", async () => {
  const memory = createMemoryProfileStorage();
  await withRouter(memory.storage, async (baseUrl) => {
    const eventManagerResponse = await fetch(`${baseUrl}/api/employer/organizations/org-1/profile`, {
      headers: { "x-test-user": "event-manager-1" },
    });
    assert.equal(eventManagerResponse.status, 200);
    const eventManagerPermissions = (await eventManagerResponse.json()).permissions;
    assert.equal(eventManagerPermissions.canManageEvents, true);
    assert.equal(eventManagerPermissions.canManageContent, false);
    assert.equal(eventManagerPermissions.canManageProfile, false);

    const contentManagerResponse = await fetch(`${baseUrl}/api/employer/organizations/org-1/profile`, {
      headers: { "x-test-user": "content-manager-1" },
    });
    assert.equal(contentManagerResponse.status, 200);
    const contentManagerPermissions = (await contentManagerResponse.json()).permissions;
    assert.equal(contentManagerPermissions.canManageEvents, false);
    assert.equal(contentManagerPermissions.canManageContent, true);
    assert.equal(contentManagerPermissions.canManageProfile, false);

    for (const userId of ["owner-1", "administrator-1"]) {
      const response = await fetch(`${baseUrl}/api/employer/organizations/org-1/profile`, {
        headers: { "x-test-user": userId },
      });
      assert.equal(response.status, 200);
      const permissions = (await response.json()).permissions;
      assert.equal(permissions.canManageEvents, true);
      assert.equal(permissions.canManageContent, true);
    }

    const ordinaryMemberResponse = await fetch(`${baseUrl}/api/employer/organizations/org-1/profile`, {
      headers: { "x-test-user": "member-1" },
    });
    assert.equal(ordinaryMemberResponse.status, 404);
  });
});

test("organization profile route remains authenticated and cannot rely on client route checks", async () => {
  assert.equal(getRouteAccess("/employer/organizations/org-1/profile"), "authenticated");
  assert.equal(canAccessRoute(getRouteAccess("/employer/organizations/org-1/profile"), undefined), false);

  const memory = createMemoryProfileStorage();
  await withRouter(memory.storage, async (baseUrl) => {
    const unauthenticated = await fetch(`${baseUrl}/api/employer/organizations/org-1/profile`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "No session" }),
    });
    assert.equal(unauthenticated.status, 401);

    const forgedImmutable = await fetch(`${baseUrl}/api/employer/organizations/org-1/profile`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "owner-1" },
      body: JSON.stringify({ evidenceStatus: "verified" }),
    });
    assert.equal(forgedImmutable.status, 400);
    assert.equal(memory.organizations.get("org-1")?.evidenceStatus, "unverified");
  });
});
