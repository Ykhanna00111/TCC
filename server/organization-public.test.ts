import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express from "express";
import { canAccessRoute, getRouteAccess } from "../client/src/lib/route-access";
import { hasOrganizationPermission } from "./organization-permissions";
import {
  createOrganizationPublicRouter,
  type OrganizationDirectoryFilters,
  type OrganizationPublicStorage,
  type PublicOrganizationRecord,
} from "./organization-public-routes";
import type { OpportunityRecord } from "./opportunity-routes";

const organizationId = "8cf9d4c3-b4e2-47a1-82bd-95aed6176801";
const otherOrganizationId = "c9ca108c-eaf0-42ec-a697-5d4fb08130b1";
const cyberLabsId = "1c76bc17-30d3-4f4a-9187-42c57a85c8a9";
const cyberSystemsId = "99aaf74e-66ef-4e31-9cb1-6be6f8cdaf75";
const now = new Date("2026-03-01T10:00:00.000Z");

function opportunityFixture(): OpportunityRecord {
  return {
    id: 8,
    organizationId,
    title: "Security Engineer",
    company: "Example Security",
    description: "Build and maintain secure systems.",
    responsibilities: "Review and improve system security.",
    requirements: "Security engineering experience.",
    requiredSkills: ["Application security"],
    preferredSkills: ["Cloud security"],
    experienceRequirements: "Relevant experience.",
    type: "full-time",
    workType: "hybrid",
    level: "mid-level",
    location: "Remote",
    salary: null,
    specialization: "Application security",
    applicationDeadline: null,
    applicationInstructions: "Apply through the opportunity form.",
    publicationStatus: "published",
    moderationStatus: "approved",
    isActive: true,
    publishedAt: now,
    organizationEvidenceStatus: "unverified",
  };
}

function createMemoryStorage() {
  const profiles = new Map<string, {
    organization: PublicOrganizationRecord;
    enabled: boolean;
  }>([
    [organizationId, {
      organization: {
        id: organizationId,
        name: "Example Security",
        website: "https://example.test",
        description: "Security engineering and incident response.",
        industry: "cybersecurity-services",
        organizationType: "company",
        headquartersCountry: "Canada",
        headquartersCity: "Toronto",
        evidenceStatus: "unverified",
      },
      enabled: false,
    }],
    [otherOrganizationId, {
      organization: {
        id: otherOrganizationId,
        name: "Private Organization",
        website: null,
        description: "Private description",
        industry: null,
        organizationType: null,
        headquartersCountry: null,
        headquartersCity: null,
        evidenceStatus: "unverified",
      },
      enabled: false,
    }],
    [cyberLabsId, {
      organization: {
        id: cyberLabsId,
        name: "Cyber Labs",
        website: "https://labs.example.test",
        description: "Cloud security research.",
        industry: "cybersecurity-services",
        organizationType: "company",
        headquartersCountry: "Canada",
        headquartersCity: "Montreal",
        evidenceStatus: "unverified",
      },
      enabled: true,
    }],
    [cyberSystemsId, {
      organization: {
        id: cyberSystemsId,
        name: "Cyber Systems",
        website: null,
        description: "Security engineering.",
        industry: "cybersecurity-services",
        organizationType: "company",
        headquartersCountry: "Canada",
        headquartersCity: "Toronto",
        evidenceStatus: "unverified",
      },
      enabled: true,
    }],
  ]);
  const memberships = new Map<string, { role: string; status: string }>([
    [`owner:${organizationId}`, { role: "owner", status: "active" }],
    [`admin:${organizationId}`, { role: "administrator", status: "active" }],
    [`employer:${organizationId}`, { role: "employer", status: "active" }],
    [`revoked:${organizationId}`, { role: "owner", status: "revoked" }],
    [`unsupported:${organizationId}`, { role: "future-role", status: "active" }],
  ]);

  const storage: OrganizationPublicStorage = {
    async searchPublicOrganizations(filters: OrganizationDirectoryFilters) {
      directoryReads += 1;
      const visible = Array.from(profiles.values())
        .filter((profile) => profile.enabled)
        .map((profile) => profile.organization)
        .filter((organization) =>
          (!filters.q || organization.name.toLowerCase().includes(filters.q.toLowerCase())) &&
          (!filters.industry || organization.industry === filters.industry) &&
          (!filters.organizationType || organization.organizationType === filters.organizationType) &&
          (!filters.country || organization.headquartersCountry?.toLowerCase().includes(filters.country.toLowerCase())) &&
          (!filters.city || organization.headquartersCity?.toLowerCase().includes(filters.city.toLowerCase())),
        )
        .sort((left, right) =>
          left.name.localeCompare(right.name) || left.id.localeCompare(right.id),
        );
      const page = visible.slice(filters.offset, filters.offset + filters.limit + 1);
      return {
        organizations: page.slice(0, filters.limit),
        hasMore: page.length > filters.limit,
      };
    },
    async getPublicOrganizationProfile(id) {
      const profile = profiles.get(id);
      if (!profile?.enabled) return undefined;
      return {
        organization: profile.organization,
        opportunities: id === organizationId ? [opportunityFixture()] : [],
      };
    },
    async setPublicOrganizationProfile(userId, id, enabled) {
      const profile = profiles.get(id);
      if (!profile || !hasOrganizationPermission(
        memberships.get(`${userId}:${id}`),
        "organization.settings.manage",
      )) return undefined;
      profile.enabled = enabled;
      return enabled;
    },
  };
  let directoryReads = 0;
  return { storage, profiles, getDirectoryReads: () => directoryReads };
}

async function withRouter(
  storage: OrganizationPublicStorage,
  action: (baseUrl: string) => Promise<void>,
  discoveryRateLimit: (ip: string) => Promise<boolean> = async () => true,
) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const userId = req.header("x-test-user");
    if (userId) req.authUser = { id: userId, role: "user" } as NonNullable<typeof req.authUser>;
    next();
  });
  app.use("/api", createOrganizationPublicRouter(storage, undefined, discoveryRateLimit));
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

test("public organization pages require explicit publication and expose only allowlisted fields", async () => {
  const { storage } = createMemoryStorage();
  await withRouter(storage, async (baseUrl) => {
    const hidden = await fetch(`${baseUrl}/api/organizations/${organizationId}`);
    assert.equal(hidden.status, 404);
    assert.equal((await hidden.text()).includes("Example Security"), false);

    const publish = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/public-profile`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "owner" },
      body: JSON.stringify({ enabled: true }),
    });
    assert.equal(publish.status, 200);
    assert.deepEqual(await publish.json(), { publicProfileEnabled: true });

    const response = await fetch(`${baseUrl}/api/organizations/${organizationId}`);
    assert.equal(response.status, 200);
    const body = await response.json() as {
      organization: Record<string, unknown>;
      opportunities: Array<Record<string, unknown>>;
    };
    assert.deepEqual(Object.keys(body.organization).sort(), [
      "description",
      "evidenceStatus",
      "headquartersCity",
      "headquartersCountry",
      "id",
      "industry",
      "name",
      "organizationType",
      "website",
    ]);
    assert.equal(body.organization.evidenceStatus, "unverified");
    assert.equal("logoUrl" in body.organization, false);
    assert.equal("membership" in body.organization, false);
    assert.equal("createdBy" in body.organization, false);
    assert.equal(body.opportunities.length, 1);
    assert.equal(body.opportunities[0].title, "Security Engineer");
    assert.equal("moderationStatus" in body.opportunities[0], false);
    assert.equal("organizationId" in body.opportunities[0], false);
    assert.equal("applicationId" in body.opportunities[0], false);

    const makePrivate = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/public-profile`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "owner" },
      body: JSON.stringify({ enabled: false }),
    });
    assert.equal(makePrivate.status, 200);
    const hiddenAgain = await fetch(`${baseUrl}/api/organizations/${organizationId}`);
    assert.equal(hiddenAgain.status, 404);
    assert.equal(hiddenAgain.headers.get("cache-control"), "no-store");
  });
});

test("organization directory validates filters and returns stable bounded public results", async () => {
  const memory = createMemoryStorage();
  await withRouter(memory.storage, async (baseUrl) => {
    const firstPage = await fetch(
      `${baseUrl}/api/organizations?q=cyber&industry=cybersecurity-services&organizationType=company&country=Canada&limit=1&page=1`,
    );
    assert.equal(firstPage.status, 200);
    const firstBody = await firstPage.json() as {
      organizations: Array<Record<string, unknown>>;
      page: number;
      limit: number;
      hasMore: boolean;
    };
    assert.equal(firstBody.organizations[0].name, "Cyber Labs");
    assert.equal(firstBody.page, 1);
    assert.equal(firstBody.limit, 1);
    assert.equal(firstBody.hasMore, true);
    assert.equal("publicProfileEnabled" in firstBody.organizations[0], false);
    assert.equal("membership" in firstBody.organizations[0], false);

    const secondPage = await fetch(
      `${baseUrl}/api/organizations?q=cyber&industry=cybersecurity-services&organizationType=company&country=Canada&limit=1&page=2`,
    );
    const secondBody = await secondPage.json() as {
      organizations: Array<Record<string, unknown>>;
      hasMore: boolean;
    };
    assert.equal(secondBody.organizations[0].name, "Cyber Systems");
    assert.equal(secondBody.hasMore, false);

    const cityFilter = await fetch(`${baseUrl}/api/organizations?city=montreal`);
    const cityBody = await cityFilter.json() as {
      organizations: Array<Record<string, unknown>>;
    };
    assert.equal(cityBody.organizations.length, 1);
    assert.equal(cityBody.organizations[0].name, "Cyber Labs");

    for (const query of [
      "?q=a",
      "?page=51",
      "?industry=not-a-supported-industry",
      "?unknown=1",
    ]) {
      const invalid = await fetch(`${baseUrl}/api/organizations${query}`);
      assert.equal(invalid.status, 400);
    }
    assert.equal(getRouteAccess("/organizations"), "public");
  });
});

test("only owner/admin settings permissions can publish; invalid, revoked, unsupported, or cross-org access fails closed", async () => {
  const memory = createMemoryStorage();
  await withRouter(memory.storage, async (baseUrl) => {
    for (const userId of [
      "employer",
      "revoked",
      "unsupported",
      "missing",
    ]) {
      const denied = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/public-profile`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-test-user": userId },
        body: JSON.stringify({ enabled: true }),
      });
      assert.equal(denied.status, 404);
    }

    const extraFields = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/public-profile`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "owner" },
      body: JSON.stringify({ enabled: true, evidenceStatus: "verified" }),
    });
    assert.equal(extraFields.status, 400);
    assert.equal(memory.profiles.get(organizationId)?.enabled, false);

    const adminPublish = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/public-profile`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "admin" },
      body: JSON.stringify({ enabled: true }),
    });
    assert.equal(adminPublish.status, 200);

    const crossOrganization = await fetch(`${baseUrl}/api/employer/organizations/${otherOrganizationId}/public-profile`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "owner" },
      body: JSON.stringify({ enabled: true }),
    });
    assert.equal(crossOrganization.status, 404);
    const privateOtherOrganization = await fetch(`${baseUrl}/api/organizations/${otherOrganizationId}`);
    assert.equal(privateOtherOrganization.status, 404);
    assert.equal((await privateOtherOrganization.text()).includes("Private description"), false);
  });
});

test("public organization profiles are rate limited before storage reads and use a public frontend route", async () => {
  const memory = createMemoryStorage();
  let storageReads = 0;
  const originalRead = memory.storage.getPublicOrganizationProfile.bind(memory.storage);
  memory.storage.getPublicOrganizationProfile = async (id) => {
    storageReads += 1;
    return originalRead(id);
  };
  await withRouter(memory.storage, async (baseUrl) => {
    const limited = await fetch(`${baseUrl}/api/organizations/${organizationId}`);
    assert.equal(limited.status, 429);
    assert.equal(storageReads, 0);
    const directoryLimited = await fetch(`${baseUrl}/api/organizations`);
    assert.equal(directoryLimited.status, 429);
    assert.equal(memory.getDirectoryReads(), 0);
    assert.equal(getRouteAccess(`/organizations/${organizationId}`), "public");
    assert.equal(canAccessRoute(getRouteAccess(`/organizations/${organizationId}`), undefined), true);
  }, async () => false);
});
