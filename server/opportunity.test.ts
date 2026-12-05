import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express from "express";
import {
  opportunityInputSchema,
  type OpportunityInput,
  type OpportunityApplication,
} from "@shared/schema";
import type { ProfessionalProfileWithOwner } from "./storage";
import {
  createOpportunityRouter,
  type ApplicationRecord,
  type OpportunityFilters,
  type OpportunityRecord,
  type OpportunityStorage,
  isApplicationTransitionAllowed,
  isOpportunityTransitionAllowed,
} from "./opportunity-routes";
import {
  hasActiveOrganizationMembership,
  hasOrganizationPermission,
  organizationPermissionProjection,
} from "./organization-permissions";

const now = new Date("2026-01-02T03:04:05.000Z");
function opportunityFixture(overrides: Partial<OpportunityRecord> = {}): OpportunityRecord {
  return {
    id: 1,
    organizationId: "org-1",
    title: "Security Analyst",
    company: "Example Security",
    description: "Investigate and respond to cybersecurity incidents across customer environments.",
    responsibilities: "Triage alerts and document investigations.",
    requirements: "Incident response",
    requiredSkills: ["Incident response"],
    preferredSkills: ["Threat hunting"],
    experienceRequirements: "Early-career applicants welcome.",
    type: "full-time",
    workType: "hybrid",
    level: "early-career",
    location: "Remote",
    salary: null,
    specialization: "Incident response",
    applicationDeadline: null,
    applicationInstructions: "Apply through this page.",
    publicationStatus: "published",
    moderationStatus: "approved",
    isActive: true,
    publishedAt: now,
    organizationEvidenceStatus: "unverified",
    ...overrides,
  };
}

function profileFixture(userId = "candidate-1"): ProfessionalProfileWithOwner {
  return {
    id: 1,
    userId,
    firstName: "Riya",
    lastName: "Shah",
    headline: "Early-career security analyst",
    bio: "Interested in incident response.",
    avatarUrl: null,
    location: "Delhi",
    professionalStatus: "open-to-opportunities",
    specialization: "Incident response",
    experienceLevel: "early-career",
    isDiscoverable: false,
    showSkills: false,
    showExperience: false,
    showEducation: false,
    showCertifications: false,
    showProjects: false,
    contactEmail: "private-profile@example.test",
    showContactInfo: false,
    skills: [{ name: "Threat hunting", category: "SOC", description: "Self-reported" }],
    skillSearch: ["threat hunting"],
    experience: [{
      title: "Analyst", organization: "Prior Org", employmentType: "internship", location: "Delhi",
      startDate: "2025-01-01", endDate: null, isCurrent: true, description: "Triage.",
      evidenceUrl: "https://evidence.example.test/private",
    }],
    education: [],
    certifications: [{
      name: "Security certificate", issuer: "Example", issueDate: null, expiryDate: null,
      credentialId: "private-credential", credentialUrl: "https://credentials.example.test/id",
      evidenceUrl: "https://evidence.example.test/cert",
    }],
    projects: [],
    createdAt: now,
    updatedAt: now,
  };
}

function createMemoryStorage() {
  const organizations = new Map([
    ["org-1", { id: "org-1", name: "Example Security" }],
    ["org-2", { id: "org-2", name: "Other Security" }],
  ]);
  const memberships = new Map<string, { role: string; status: string }>([
    ["employer-1:org-1", { role: "owner", status: "active" }],
    ["recruiter-1:org-1", { role: "employer", status: "active" }],
    ["employer-2:org-2", { role: "owner", status: "active" }],
    ["event-manager:org-1", { role: "event_manager", status: "active" }],
    ["content-manager:org-1", { role: "content_manager", status: "active" }],
    ["administrator:org-1", { role: "administrator", status: "active" }],
    ["revoked-recruiter:org-1", { role: "employer", status: "revoked" }],
    ["inactive-recruiter:org-1", { role: "employer", status: "inactive" }],
    ["unsupported-recruiter:org-1", { role: "member", status: "active" }],
  ]);
  const canAccess = (userId: string, organizationId: string, permission:
    "organization.opportunities.manage" |
    "organization.applications.read" |
    "organization.applications.manage") =>
    hasOrganizationPermission(memberships.get(`${userId}:${organizationId}`), permission);
  const opportunities = new Map<number, OpportunityRecord>([
    [1, opportunityFixture()],
    [2, opportunityFixture({ id: 2, publicationStatus: "draft", moderationStatus: "pending", isActive: false })],
  ]);
  const profiles = new Map([
    ["candidate-1", profileFixture()],
    ["candidate-2", profileFixture("candidate-2")],
  ]);
  const applications = new Map<number, ApplicationRecord>();
  const nextId = { value: 1 };
  const filtersSeen: OpportunityFilters[] = [];

  const storage: OpportunityStorage = {
    async createOrganization(userId, input) {
      const id = `org-created-${userId}`;
      organizations.set(id, { id, name: input.name });
      memberships.set(`${userId}:${id}`, { role: "owner", status: "active" });
      return { id, name: input.name, website: input.website ?? null, evidenceStatus: "unverified" };
    },
    async listEmployerOrganizations(userId) {
      return Array.from(memberships.entries())
        .filter(([key, membership]) =>
          key.startsWith(`${userId}:`) &&
          hasActiveOrganizationMembership(membership),
        )
        .map(([key, membership]) => {
          const organization = organizations.get(key.slice(userId.length + 1))!;
          return {
            ...organization,
            website: null,
            evidenceStatus: "unverified",
            permissions: organizationPermissionProjection(membership),
          };
        });
    },
    async createOpportunity(userId, organizationId, input: OpportunityInput) {
      const organization = organizations.get(organizationId);
      if (!organization || !canAccess(userId, organizationId, "organization.opportunities.manage")) return undefined;
      const record = opportunityFixture({
        id: Math.max(...opportunities.keys()) + 1,
        organizationId,
        company: organization.name,
        title: input.title,
        description: input.description,
        responsibilities: input.responsibilities,
        requiredSkills: input.requiredSkills,
        preferredSkills: input.preferredSkills,
        type: input.type,
        workType: input.workType,
        level: input.level,
        location: input.location,
        salary: input.salary,
        specialization: input.specialization,
        publicationStatus: "draft",
        moderationStatus: "pending",
        isActive: false,
      });
      opportunities.set(record.id, record);
      return record;
    },
    async updateOpportunity(userId, id, input) {
      const current = opportunities.get(id);
      if (!current || !canAccess(userId, current.organizationId, "organization.opportunities.manage")) return undefined;
      const updated = { ...current, ...input, moderationStatus: "pending" };
      opportunities.set(id, updated);
      return updated;
    },
    async transitionOpportunity(userId, id, status) {
      const current = opportunities.get(id);
      if (!current || !canAccess(userId, current.organizationId, "organization.opportunities.manage")) return undefined;
      if (!isOpportunityTransitionAllowed(current.publicationStatus, status)) return undefined;
      const updated = { ...current, publicationStatus: status, isActive: status === "published" };
      opportunities.set(id, updated);
      return updated;
    },
    async listEmployerOpportunities(userId, organizationId) {
      return Array.from(opportunities.values()).filter((item) =>
        canAccess(userId, item.organizationId, "organization.opportunities.manage") &&
        (!organizationId || organizationId === item.organizationId),
      );
    },
    async searchPublicOpportunities(filters) {
      filtersSeen.push(filters);
      return Array.from(opportunities.values()).filter((item) =>
        item.publicationStatus === "published" && item.moderationStatus === "approved" && item.isActive,
      ).slice(filters.offset, filters.offset + filters.limit);
    },
    async getPublicOpportunity(id) {
      const opportunity = opportunities.get(id);
      return opportunity?.publicationStatus === "published" &&
        opportunity.moderationStatus === "approved" && opportunity.isActive
        ? opportunity
        : undefined;
    },
    async getCandidateApplicationProfile(userId) {
      return profiles.get(userId);
    },
    async getCandidateApplications(userId) {
      return Array.from(applications.values()).filter((application) => application.candidateUserId === userId);
    },
    async getCandidateApplication(userId, id) {
      const application = applications.get(id);
      return application?.candidateUserId === userId ? application : undefined;
    },
    async createApplication(input) {
      const opportunity = opportunities.get(input.jobId);
      if (!opportunity || opportunity.publicationStatus !== "published" ||
          opportunity.moderationStatus !== "approved" || !opportunity.isActive) return undefined;
      if (Array.from(applications.values()).some((application) =>
        application.jobId === input.jobId &&
        application.candidateUserId === input.candidateUserId &&
        ["submitted", "under_review", "shortlisted", "interview"].includes(application.status),
      )) {
        throw Object.assign(new Error("duplicate"), { code: "23505" });
      }
      const application: ApplicationRecord = {
        id: nextId.value++,
        jobId: opportunity.id,
        organizationId: opportunity.organizationId,
        candidateUserId: input.candidateUserId,
        status: "submitted",
        sharedSections: input.sharedSections,
        sharedProfile: input.sharedProfile,
        consentAt: now,
        consentVersion: input.consentVersion,
        retentionExpiresAt: new Date("2027-01-02T03:04:05.000Z"),
        recipientOrganizationName: opportunity.company,
        opportunityTitle: opportunity.title,
        candidateMessage: null,
        submittedAt: now,
        statusUpdatedAt: now,
        withdrawnAt: null,
      } as OpportunityApplication;
      applications.set(application.id, application);
      return application;
    },
    async withdrawApplication(userId, id) {
      const application = applications.get(id);
      if (!application || application.candidateUserId !== userId ||
          !isApplicationTransitionAllowed(application.status as never, "withdrawn")) return undefined;
      const updated = {
        ...application,
        status: "withdrawn",
        withdrawnAt: now,
        statusUpdatedAt: now,
        retentionExpiresAt: new Date("2026-02-01T03:04:05.000Z"),
      };
      applications.set(id, updated);
      return updated;
    },
    async getEmployerApplications(userId, jobId) {
      const opportunity = opportunities.get(jobId);
      if (!opportunity || !canAccess(userId, opportunity.organizationId, "organization.applications.read")) return undefined;
      return Array.from(applications.values()).filter((application) => application.jobId === jobId);
    },
    async getEmployerApplication(userId, id, permission = "organization.applications.read") {
      const application = applications.get(id);
      return application && canAccess(userId, application.organizationId, permission)
        ? { ...application, notes: application.notes ?? [] }
        : undefined;
    },
    async updateEmployerApplication(userId, id, input) {
      const application = applications.get(id);
      if (!application || !canAccess(userId, application.organizationId, "organization.applications.manage") ||
          !isApplicationTransitionAllowed(application.status as never, input.status)) return undefined;
      const updated = { ...application, status: input.status, candidateMessage: input.candidateMessage ?? null, statusUpdatedAt: now };
      applications.set(id, updated);
      return updated;
    },
    async addEmployerApplicationNote(userId, id, body) {
      const application = applications.get(id);
      if (!application || !canAccess(userId, application.organizationId, "organization.applications.manage")) return false;
      const note = { id: (application.notes?.length ?? 0) + 1, body, createdAt: now, authorUserId: userId };
      applications.set(id, { ...application, notes: [...(application.notes ?? []), note] });
      return true;
    },
  };
  return { storage, applications, opportunities, filtersSeen, memberships };
}

async function withRouter(
  storage: OpportunityStorage,
  action: (baseUrl: string) => Promise<void>,
  rateLimit: (userId: string, ip: string) => Promise<boolean> = async () => true,
  discoveryLimit: (ip: string) => Promise<boolean> = async () => true,
) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const userId = req.header("x-test-user");
    if (userId) req.authUser = { id: userId, role: "user" } as NonNullable<typeof req.authUser>;
    next();
  });
  app.use("/api", createOpportunityRouter(storage, undefined, rateLimit, discoveryLimit));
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

const validOpportunity = {
  title: "Security Engineer",
  description: "Protect systems through detection engineering and incident response.",
  responsibilities: "Investigate alerts and improve detections.",
  requiredSkills: ["Incident response"],
  preferredSkills: ["Threat hunting"],
  experienceRequirements: "Early-career candidates welcome.",
  type: "full-time",
  workType: "remote",
  level: "early-career",
  location: "Remote",
  salary: null,
  applicationDeadline: null,
  applicationInstructions: "Apply using this form.",
  specialization: "Incident response",
};

test("public discovery returns only approved published listings and validates paginated filters", async () => {
  const memory = createMemoryStorage();
  await withRouter(memory.storage, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/opportunities?skill=Incident%20response&page=1&limit=5`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const body = await response.json();
    assert.deepEqual(body.opportunities.map((item: { id: number }) => item.id), [1]);
    assert.equal(body.opportunities[0].organizationEvidence, "unverified");
    const bodyText = JSON.stringify(body);
    assert.equal(bodyText.includes("moderationStatus"), false);
    assert.equal(bodyText.includes("organizationId"), false);
    assert.equal((await fetch(`${baseUrl}/api/opportunities/2`)).status, 404);
    assert.equal((await fetch(`${baseUrl}/api/opportunities?limit=500`)).status, 400);
    assert.equal(memory.filtersSeen[0].offset, 0);
    await fetch(`${baseUrl}/api/opportunities?page=2&limit=5`);
    assert.equal(memory.filtersSeen[1].offset, 5);
  });
});

test("organization ownership, opportunity editing, and lifecycle transitions are enforced", async () => {
  const memory = createMemoryStorage();
  await withRouter(memory.storage, async (baseUrl) => {
    const unauthenticated = await fetch(`${baseUrl}/api/employer/opportunities`);
    assert.equal(unauthenticated.status, 401);

    const deniedCreate = await fetch(`${baseUrl}/api/employer/organizations/org-1/opportunities`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "employer-2" },
      body: JSON.stringify(validOpportunity),
    });
    assert.equal(deniedCreate.status, 404);

    const forgedOrg = await fetch(`${baseUrl}/api/employer/organizations/org-1/opportunities`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "employer-1" },
      body: JSON.stringify({ ...validOpportunity, organizationId: "org-2", status: "approved" }),
    });
    assert.equal(forgedOrg.status, 400);

    const created = await fetch(`${baseUrl}/api/employer/organizations/org-1/opportunities`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "employer-1" },
      body: JSON.stringify(validOpportunity),
    });
    assert.equal(created.status, 201);
    const createdBody = await created.json();
    const id = createdBody.opportunity.id;
    assert.equal(createdBody.opportunity.publicationStatus, "draft");
    assert.equal(createdBody.opportunity.moderationStatus, "pending");

    const massAssignment = await fetch(`${baseUrl}/api/employer/opportunities/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "employer-1" },
      body: JSON.stringify({ title: "Updated role", publicationStatus: "published", posterId: "employer-2" }),
    });
    assert.equal(massAssignment.status, 400);

    const invalidTransition = await fetch(`${baseUrl}/api/employer/opportunities/${id}/transition`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "employer-1" },
      body: JSON.stringify({ status: "closed" }),
    });
    assert.equal(invalidTransition.status, 404);

    const forbiddenUpdate = await fetch(`${baseUrl}/api/employer/opportunities/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "employer-2" },
      body: JSON.stringify({ title: "Hijacked role" }),
    });
    assert.equal(forbiddenUpdate.status, 404);

    const publish = await fetch(`${baseUrl}/api/employer/opportunities/${id}/transition`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "employer-1" },
      body: JSON.stringify({ status: "published" }),
    });
    assert.equal(publish.status, 200);
    assert.equal((await publish.json()).opportunity.isActive, true);
    assert.equal(isOpportunityTransitionAllowed("published", "paused"), true);
    assert.equal(isOpportunityTransitionAllowed("archived", "published"), false);
  });
});

test("organization creation binds membership to the authenticated user and rejects forged ownership", async () => {
  const memory = createMemoryStorage();
  await withRouter(memory.storage, async (baseUrl) => {
    const forged = await fetch(`${baseUrl}/api/employer/organizations`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "candidate-1" },
      body: JSON.stringify({ name: "Example Organization", createdBy: "employer-2", evidenceStatus: "verified" }),
    });
    assert.equal(forged.status, 400);

    const created = await fetch(`${baseUrl}/api/employer/organizations`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "candidate-1" },
      body: JSON.stringify({ name: "Example Organization" }),
    });
    assert.equal(created.status, 201);
    const organization = (await created.json()).organization;
    assert.equal(organization.evidenceStatus, "unverified");
    const ownOrganizations = await fetch(`${baseUrl}/api/employer/organizations`, {
      headers: { "x-test-user": "candidate-1" },
    });
    const listed = (await ownOrganizations.json()).organizations;
    assert.equal(listed.some((item: { id: string }) => item.id === organization.id), true);
  });
});

test("organization list returns minimal permission projection without management data", async () => {
  const memory = createMemoryStorage();
  await withRouter(memory.storage, async (baseUrl) => {
    const eventManagerResponse = await fetch(`${baseUrl}/api/employer/organizations`, {
      headers: { "x-test-user": "event-manager" },
    });
    assert.equal(eventManagerResponse.status, 200);
    const eventManagerList = await eventManagerResponse.json();
    assert.equal(eventManagerList.organizations.length, 1);
    assert.deepEqual(eventManagerList.organizations[0].permissions, {
      canManageProfile: false,
      canManageMembers: false,
      canManageOpportunities: false,
      canManageEvents: true,
      canManageContent: false,
    });
    assert.deepEqual(Object.keys(eventManagerList.organizations[0]).sort(), [
      "evidenceStatus", "id", "name", "permissions", "website",
    ]);

    const contentManagerResponse = await fetch(`${baseUrl}/api/employer/organizations`, {
      headers: { "x-test-user": "content-manager" },
    });
    const contentManagerList = await contentManagerResponse.json();
    assert.deepEqual(contentManagerList.organizations[0].permissions, {
      canManageProfile: false,
      canManageMembers: false,
      canManageOpportunities: false,
      canManageEvents: false,
      canManageContent: true,
    });

    const recruiterResponse = await fetch(`${baseUrl}/api/employer/organizations`, {
      headers: { "x-test-user": "recruiter-1" },
    });
    const recruiterList = await recruiterResponse.json();
    assert.equal(recruiterList.organizations[0].permissions.canManageOpportunities, true);
    assert.equal(recruiterList.organizations[0].permissions.canManageEvents, false);
    assert.equal(recruiterList.organizations[0].permissions.canManageContent, false);

    const ordinaryMemberResponse = await fetch(`${baseUrl}/api/employer/organizations`, {
      headers: { "x-test-user": "unsupported-recruiter" },
    });
    const ordinaryMemberList = await ordinaryMemberResponse.json();
    assert.equal(ordinaryMemberList.organizations[0].permissions.canManageEvents, false);
    assert.equal(ordinaryMemberList.organizations[0].permissions.canManageContent, false);
    assert.equal(ordinaryMemberList.organizations[0].permissions.canManageOpportunities, false);

    for (const userId of ["employer-1", "administrator"]) {
      const privilegedResponse = await fetch(`${baseUrl}/api/employer/organizations`, {
        headers: { "x-test-user": userId },
      });
      const privilegedList = await privilegedResponse.json();
      assert.equal(privilegedList.organizations[0].permissions.canManageEvents, true);
      assert.equal(privilegedList.organizations[0].permissions.canManageContent, true);
      assert.equal(privilegedList.organizations[0].permissions.canManageOpportunities, true);
    }
  });
});

test("candidate consent snapshots selected profile sections, blocks duplicates, and isolates private notes", async () => {
  const memory = createMemoryStorage();
  await withRouter(memory.storage, async (baseUrl) => {
    const invalidConsent = await fetch(`${baseUrl}/api/opportunities/1/applications`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "candidate-1" },
      body: JSON.stringify({ sharedSections: ["identity", "certifications"], consentAccepted: false, consentVersion: "m1.5-v1" }),
    });
    assert.equal(invalidConsent.status, 400);

    const forgedCandidate = await fetch(`${baseUrl}/api/opportunities/1/applications`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "candidate-1" },
      body: JSON.stringify({ sharedSections: ["identity"], consentAccepted: true, consentVersion: "m1.5-v1", candidateUserId: "candidate-2" }),
    });
    assert.equal(forgedCandidate.status, 400);

    const submitted = await fetch(`${baseUrl}/api/opportunities/1/applications`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "candidate-1" },
      body: JSON.stringify({ sharedSections: ["identity", "skills", "certifications"], consentAccepted: true, consentVersion: "m1.5-v1" }),
    });
    assert.equal(submitted.status, 201);
    const responseText = await submitted.text();
    const application = JSON.parse(responseText).application as ApplicationRecord;
    assert.equal(application.consentVersion, "m1.5-v1");
    assert.equal(application.opportunityTitle, "Security Analyst");
    assert.equal(application.organizationName, "Example Security");
    assert.deepEqual(application.sharedSections, ["identity", "skills", "certifications"]);
    assert.equal(application.sharedProfile.identity, "Riya Shah");
    assert.equal(application.retentionExpiresAt, "2027-01-02T03:04:05.000Z");
    assert.equal((application.sharedProfile.skills as Array<{ claimStatus: string }>)[0].claimStatus, "Self-reported");
    assert.equal((application.sharedProfile.certifications as Array<{ claimStatus: string }>)[0].claimStatus, "Evidence submitted · not reviewed");
    assert.equal("contactEmail" in application.sharedProfile, false);
    assert.equal(responseText.includes("private-credential"), false);
    assert.equal(responseText.includes("evidence.example.test"), false);

    const duplicate = await fetch(`${baseUrl}/api/opportunities/1/applications`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "candidate-1" },
      body: JSON.stringify({ sharedSections: ["identity"], consentAccepted: true, consentVersion: "m1.5-v1" }),
    });
    assert.equal(duplicate.status, 409);

    assert.equal((await fetch(`${baseUrl}/api/applications/${application.id}`, { headers: { "x-test-user": "candidate-2" } })).status, 404);
    assert.equal((await fetch(`${baseUrl}/api/employer/applications/${application.id}`, { headers: { "x-test-user": "employer-2" } })).status, 404);
    assert.equal((await fetch(`${baseUrl}/api/employer/applications/${application.id}`, { headers: { "x-test-user": "employer-1" } })).status, 200);

    const invalidTransition = await fetch(`${baseUrl}/api/employer/applications/${application.id}/status`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "employer-1" },
      body: JSON.stringify({ status: "selected" }),
    });
    assert.equal(invalidTransition.status, 409);

    const moved = await fetch(`${baseUrl}/api/employer/applications/${application.id}/status`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "employer-1" },
      body: JSON.stringify({ status: "under_review", candidateMessage: "Your application is being reviewed." }),
    });
    assert.equal(moved.status, 200);

    const note = await fetch(`${baseUrl}/api/employer/applications/${application.id}/notes`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "employer-1" },
      body: JSON.stringify({ body: "Internal evaluation only" }),
    });
    assert.equal(note.status, 201);
    const candidateView = await fetch(`${baseUrl}/api/applications/${application.id}`, {
      headers: { "x-test-user": "candidate-1" },
    });
    const candidateText = await candidateView.text();
    assert.equal(candidateText.includes("Internal evaluation only"), false);
    assert.equal(candidateText.includes("candidateMessage"), true);

    const withdrawn = await fetch(`${baseUrl}/api/applications/${application.id}/withdraw`, {
      method: "POST",
      headers: { "x-test-user": "candidate-1" },
    });
    assert.equal(withdrawn.status, 200);
    const withdrawnApplication = (await withdrawn.json()).application;
    assert.equal(withdrawnApplication.status, "withdrawn");
    assert.equal(withdrawnApplication.retentionExpiresAt, "2026-02-01T03:04:05.000Z");
    assert.equal(isApplicationTransitionAllowed("selected", "withdrawn"), false);

    const reapplied = await fetch(`${baseUrl}/api/opportunities/1/applications`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "candidate-1" },
      body: JSON.stringify({ sharedSections: ["identity"], consentAccepted: true, consentVersion: "m1.5-v1" }),
    });
    assert.equal(reapplied.status, 201);
  });

});

test("legacy employers can recruit only through active organization membership", async () => {
  const memory = createMemoryStorage();
  await withRouter(memory.storage, async (baseUrl) => {
    const submitted = await fetch(`${baseUrl}/api/opportunities/1/applications`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "candidate-1" },
      body: JSON.stringify({ sharedSections: ["identity"], consentAccepted: true, consentVersion: "m1.5-v1" }),
    });
    const applicationId = (await submitted.json()).application.id;

    for (const userId of [
      "employer-2",
      "revoked-recruiter",
      "inactive-recruiter",
      "unsupported-recruiter",
      "no-membership",
    ]) {
      const create = await fetch(`${baseUrl}/api/employer/organizations/org-1/opportunities`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-test-user": userId },
        body: JSON.stringify(validOpportunity),
      });
      assert.equal(create.status, 404, `${userId} must not create an opportunity`);

      const update = await fetch(`${baseUrl}/api/employer/opportunities/1`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-test-user": userId },
        body: JSON.stringify({ title: "Unauthorized update" }),
      });
      assert.equal(update.status, 404, `${userId} must not update an opportunity`);
    }

    const createdOpportunity = await fetch(`${baseUrl}/api/employer/organizations/org-1/opportunities`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "recruiter-1" },
      body: JSON.stringify(validOpportunity),
    });
    assert.equal(createdOpportunity.status, 201);

    const listed = await fetch(`${baseUrl}/api/employer/opportunities/1/applications`, {
      headers: { "x-test-user": "recruiter-1" },
    });
    assert.equal(listed.status, 200);
    assert.equal((await listed.json()).applications.length, 1);

    const accessed = await fetch(`${baseUrl}/api/employer/applications/${applicationId}`, {
      headers: { "x-test-user": "recruiter-1" },
    });
    assert.equal(accessed.status, 200);
    assert.deepEqual((await accessed.json()).application.internalNotes, []);

    const updated = await fetch(`${baseUrl}/api/employer/applications/${applicationId}/status`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "recruiter-1" },
      body: JSON.stringify({ status: "under_review" }),
    });
    assert.equal(updated.status, 200);

    const note = await fetch(`${baseUrl}/api/employer/applications/${applicationId}/notes`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "recruiter-1" },
      body: JSON.stringify({ body: "Recruitment-only note" }),
    });
    assert.equal(note.status, 201);

    const employerView = await fetch(`${baseUrl}/api/employer/applications/${applicationId}`, {
      headers: { "x-test-user": "recruiter-1" },
    });
    assert.equal((await employerView.json()).application.internalNotes[0].body, "Recruitment-only note");

    for (const userId of [
      "employer-2",
      "revoked-recruiter",
      "inactive-recruiter",
      "unsupported-recruiter",
      "no-membership",
    ]) {
      const read = await fetch(`${baseUrl}/api/employer/applications/${applicationId}`, {
        headers: { "x-test-user": userId },
      });
      assert.equal(read.status, 404, `${userId} must not read cross-organization application data`);
      assert.equal((await read.text()).includes("candidate-1"), false);

      const status = await fetch(`${baseUrl}/api/employer/applications/${applicationId}/status`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-test-user": userId },
        body: JSON.stringify({ status: "shortlisted" }),
      });
      assert.equal(status.status, 404, `${userId} must not change application status`);

      const noteResponse = await fetch(`${baseUrl}/api/employer/applications/${applicationId}/notes`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-test-user": userId },
        body: JSON.stringify({ body: "Unauthorized note" }),
      });
      assert.equal(noteResponse.status, 404, `${userId} must not add internal notes`);
    }

    assert.equal(memory.applications.get(applicationId)?.status, "under_review");
    assert.equal(
      memory.applications.get(applicationId)?.notes?.some((note) => note.body === "Unauthorized note"),
      false,
    );
  });
});

test("opportunity validation rejects past application deadlines", () => {
  assert.equal(opportunityInputSchema.safeParse({
    ...validOpportunity,
    applicationDeadline: "2020-01-01",
  }).success, false);
});

test("closed opportunity rejects application and contact email requires profile sharing to be enabled", async () => {
  const memory = createMemoryStorage();
  memory.opportunities.set(1, opportunityFixture({ publicationStatus: "closed", isActive: false }));
  await withRouter(memory.storage, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/opportunities/1/applications`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "candidate-1" },
      body: JSON.stringify({ sharedSections: ["identity"], consentAccepted: true, consentVersion: "m1.5-v1" }),
    });

    assert.equal(response.status, 409);

    memory.opportunities.set(1, opportunityFixture());
    const contact = await fetch(`${baseUrl}/api/opportunities/1/applications`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "candidate-1" },
      body: JSON.stringify({ sharedSections: ["contactEmail"], consentAccepted: true, consentVersion: "m1.5-v1" }),
    });
    assert.equal(contact.status, 400);
    assert.equal(memory.applications.size, 0);
  });
});

test("candidate submission rate limit prevents application writes when exhausted", async () => {
  const memory = createMemoryStorage();
  await withRouter(memory.storage, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/opportunities/1/applications`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "candidate-1" },
      body: JSON.stringify({ sharedSections: ["identity"], consentAccepted: true, consentVersion: "m1.5-v1" }),
    });
    assert.equal(response.status, 429);
    assert.equal(memory.applications.size, 0);
  }, async () => false);
});

test("public opportunity discovery is rate limited before storage access", async () => {
  const memory = createMemoryStorage();
  await withRouter(memory.storage, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/opportunities`);
    assert.equal(response.status, 429);
    assert.equal(memory.filtersSeen.length, 0);
  }, async () => true, async () => false);
});
