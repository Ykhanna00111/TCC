import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express from "express";
import type { ProfessionalProfile } from "@shared/schema";
import { professionalProfileUpdateSchema } from "@shared/schema";
import type { IStorage, ProfessionalProfileSearchFilters, ProfessionalProfileWithOwner } from "./storage";
import { createProfessionalProfileRouter } from "./professional-profile-routes";

type ProfileStorage = Pick<
  IStorage,
  | "getProfessionalProfile"
  | "updateProfessionalProfile"
  | "getPublicProfessionalProfile"
  | "searchPublicProfessionalProfiles"
>;

function profileFixture(
  overrides: Partial<ProfessionalProfileWithOwner> = {},
): ProfessionalProfileWithOwner {
  const now = new Date("2025-01-01T00:00:00Z");
  return {
    id: 1,
    userId: "owner-1",
    firstName: "Riya",
    lastName: "Shah",
    headline: null,
    bio: null,
    avatarUrl: null,
    location: null,
    professionalStatus: null,
    specialization: null,
    experienceLevel: null,
    isDiscoverable: false,
    showSkills: false,
    showExperience: false,
    showEducation: false,
    showCertifications: false,
    showProjects: false,
    contactEmail: null,
    showContactInfo: false,
    skills: [],
    skillSearch: [],
    experience: [],
    education: [],
    certifications: [],
    projects: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function createMemoryProfileStorage(initial: ProfessionalProfileWithOwner[] = []) {
  const profiles = new Map(initial.map((profile) => [profile.userId, profile]));
  const writeOwners: string[] = [];
  let lastSearch: ProfessionalProfileSearchFilters | undefined;

  const storage: ProfileStorage = {
    async getProfessionalProfile(userId) {
      return profiles.get(userId);
    },
    async updateProfessionalProfile(userId, data) {
      writeOwners.push(userId);
      const current = profiles.get(userId) ?? profileFixture({ userId });
      const updated: ProfessionalProfileWithOwner = {
        ...current,
        ...data,
        userId,
        skillSearch: data.skills
          ? data.skills.map((skill) => skill.name.toLowerCase())
          : current.skillSearch,
        updatedAt: new Date(),
      };
      profiles.set(userId, updated);
      return updated;
    },
    async getPublicProfessionalProfile(userId) {
      const profile = profiles.get(userId);
      return profile?.isDiscoverable ? profile : undefined;
    },
    async searchPublicProfessionalProfiles(filters) {
      lastSearch = filters;
      return Array.from(profiles.values()).filter((profile) => profile.isDiscoverable).slice(0, filters.limit);
    },
  };

  return {
    storage,
    profiles,
    writeOwners,
    getLastSearch: () => lastSearch,
  };
}

async function withProfileRouter(
  storage: ProfileStorage,
  action: (baseUrl: string) => Promise<void>,
) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const userId = req.header("x-test-user");
    if (userId) {
      req.authUser = { id: userId, role: "user" } as NonNullable<typeof req.authUser>;
    }
    next();
  });
  app.use("/api", createProfessionalProfileRouter(storage));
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

test("professional profile routes require authentication and bind writes to the authenticated owner", async () => {
  const fakeStorage = createMemoryProfileStorage();
  await withProfileRouter(fakeStorage.storage, async (baseUrl) => {
    const unauthenticated = await fetch(`${baseUrl}/api/professional-profile/me`);
    assert.equal(unauthenticated.status, 401);

    const forgedOwner = await fetch(`${baseUrl}/api/professional-profile/me`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "owner-1" },
      body: JSON.stringify({ userId: "owner-2", headline: "Security analyst" }),
    });
    assert.equal(forgedOwner.status, 400);
    assert.deepEqual(fakeStorage.writeOwners, []);

    const created = await fetch(`${baseUrl}/api/professional-profile/me`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "owner-1" },
      body: JSON.stringify({ headline: "Security analyst" }),
    });
    assert.equal(created.status, 200);
    assert.deepEqual(fakeStorage.writeOwners, ["owner-1"]);

    const readByOwner = await fetch(`${baseUrl}/api/professional-profile/me`, {
      headers: { "x-test-user": "owner-1" },
    });
    assert.equal(readByOwner.status, 200);
    const ownerProfile = await readByOwner.json();
    assert.equal(ownerProfile.profile.headline, "Security analyst");
    assert.equal(ownerProfile.profile.skillSearch, undefined);
    const secondOwnerUpdate = await fetch(`${baseUrl}/api/professional-profile/me`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "owner-2" },
      body: JSON.stringify({ headline: "Different account" }),
    });
    assert.equal(secondOwnerUpdate.status, 200);
    const ownerOneAfterSecondWrite = await fetch(`${baseUrl}/api/professional-profile/me`, {
      headers: { "x-test-user": "owner-1" },
    });
    assert.equal((await ownerOneAfterSecondWrite.json()).profile.headline, "Security analyst");
    const ownerTwoProfile = await fetch(`${baseUrl}/api/professional-profile/me`, {
      headers: { "x-test-user": "owner-2" },
    });
    assert.equal(ownerTwoProfile.status, 200);
    assert.equal((await ownerTwoProfile.json()).profile.headline, "Different account");
  });
});

test("public profile APIs hide private profiles and project only opted-in allowlisted fields", async () => {
  const privateProfile = profileFixture({
    userId: "private-user",
    contactEmail: "private-contact@example.test",
    skills: [{ name: "Threat hunting", category: null, description: "Internal notes" }],
    skillSearch: ["threat hunting"],
    showSkills: false,
    showCertifications: true,
    certifications: [{
      name: "Security certification",
      issuer: "Example issuer",
      issueDate: null,
      expiryDate: null,
      credentialId: "secret-credential-id",
      credentialUrl: "https://credentials.example.test/private",
      evidenceUrl: "https://evidence.example.test/private",
    }],
  });
  const publicProfile = profileFixture({
    ...privateProfile,
    userId: "public-user",
    isDiscoverable: true,
    showContactInfo: false,
    showCertifications: true,
  });
  const fakeStorage = createMemoryProfileStorage([privateProfile, publicProfile]);

  await withProfileRouter(fakeStorage.storage, async (baseUrl) => {
    const hiddenDetail = await fetch(`${baseUrl}/api/professionals/private-user`);
    assert.equal(hiddenDetail.status, 404);
    const unknownDetail = await fetch(`${baseUrl}/api/professionals/unknown-user`);
    assert.equal(unknownDetail.status, 404);

    const visibleDetail = await fetch(`${baseUrl}/api/professionals/public-user`);
    assert.equal(visibleDetail.status, 200);
    assert.equal(visibleDetail.headers.get("cache-control"), "no-store");
    const responseText = await visibleDetail.text();
    const response = JSON.parse(responseText);
    assert.equal(response.profile.displayName, "Riya Shah");
    assert.equal(response.profile.skills, undefined);
    assert.equal(response.profile.contactEmail, undefined);
    assert.equal(response.profile.certifications[0].claimStatus, "Evidence submitted · not reviewed");
    for (const privateValue of [
      "private-contact@example.test",
      "secret-credential-id",
      "credentials.example.test/private",
      "evidence.example.test/private",
      "skillSearch",
    ]) {
      assert.equal(responseText.includes(privateValue), false);
    }

    const directory = await fetch(`${baseUrl}/api/professionals`);
    assert.equal(directory.status, 200);
    const directoryResponse = await directory.json();
    assert.deepEqual(directoryResponse.profiles.map((profile: { userId: string }) => profile.userId), ["public-user"]);
  });
});

test("professional discovery validates filters and applies public-only bounded search", async () => {
  const fakeStorage = createMemoryProfileStorage([
    profileFixture({ userId: "discoverable", isDiscoverable: true }),
    profileFixture({ userId: "private", isDiscoverable: false }),
  ]);
  await withProfileRouter(fakeStorage.storage, async (baseUrl) => {
    const response = await fetch(
      `${baseUrl}/api/professionals?skill=Threat%20Hunting&location=Delhi&limit=5`,
    );
    assert.equal(response.status, 200);
    assert.deepEqual(fakeStorage.getLastSearch(), {
      limit: 5,
      skill: "threat hunting",
      location: "Delhi",
    });
    assert.deepEqual((await response.json()).profiles.map((profile: { userId: string }) => profile.userId), ["discoverable"]);

    const invalidLimit = await fetch(`${baseUrl}/api/professionals?limit=500`);
    assert.equal(invalidLimit.status, 400);
  });
});

test("professional profile input rejects unsafe URLs, invalid dates, and mass-assigned trust fields", () => {
  assert.equal(professionalProfileUpdateSchema.safeParse({
    avatarUrl: "http://images.example.test/avatar.png",
  }).success, false);
  assert.equal(professionalProfileUpdateSchema.safeParse({
    isDiscoverable: true,
    isVerified: true,
  }).success, false);
  assert.equal(professionalProfileUpdateSchema.safeParse({
    experience: [{
      title: "Analyst",
      organization: "Example",
      startDate: "2025-03-01",
      endDate: "2025-02-01",
      isCurrent: false,
    }],
  }).success, false);
  assert.equal(professionalProfileUpdateSchema.safeParse({
    projects: [{
      name: "Project",
      description: "Description",
      technologies: [],
      projectUrl: "https://user:password@example.test/project",
    }],
  }).success, false);
});
