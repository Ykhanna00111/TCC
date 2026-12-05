import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express from "express";
import {
  organizationContentCreateSchema,
  organizationEventCreateSchema,
  type Content,
  type Event,
} from "@shared/schema";
import { hasOrganizationPermission } from "./organization-permissions";
import {
  createOrganizationIntegrationRouter,
  type OrganizationIntegrationStorage,
} from "./organization-integration-routes";

const organizationId = "8cf9d4c3-b4e2-47a1-82bd-95aed6176801";
const privateOrganizationId = "c9ca108c-eaf0-42ec-a697-5d4fb08130b1";
const otherUserId = "1c76bc17-30d3-4f4a-9187-42c57a85c8a9";
const now = new Date("2026-03-01T10:00:00.000Z");

function createMemoryStorage() {
  const memberships = new Map<string, { role: string; status: string }>([
    [`owner:${organizationId}`, { role: "owner", status: "active" }],
    [`administrator:${organizationId}`, { role: "administrator", status: "active" }],
    [`event-manager:${organizationId}`, { role: "event_manager", status: "active" }],
    [`content-manager:${organizationId}`, { role: "content_manager", status: "active" }],
    [`recruiter:${organizationId}`, { role: "recruiter", status: "active" }],
    [`member:${organizationId}`, { role: "member", status: "active" }],
    [`revoked:${organizationId}`, { role: "event_manager", status: "revoked" }],
    [`inactive:${organizationId}`, { role: "event_manager", status: "inactive" }],
    [`unsupported:${organizationId}`, { role: "unsupported", status: "active" }],
    [`other-event-manager:${privateOrganizationId}`, { role: "event_manager", status: "active" }],
    [`other-content-manager:${privateOrganizationId}`, { role: "content_manager", status: "active" }],
  ]);
  const events = new Map<number, Event>();
  const content = new Map<number, Content>();
  const auditEvents: Array<{ action: string; organizationId: string; details: Record<string, unknown> }> = [];
  let nextEventId = 1;
  let nextContentId = 1;

  const storage: OrganizationIntegrationStorage = {
    async listOrganizationEvents(userId, targetOrganizationId, limit) {
      if (!hasOrganizationPermission(
        memberships.get(`${userId}:${targetOrganizationId}`),
        "organization.events.manage",
      )) return undefined;
      const values = [...events.values()].filter((item) => item.organizationId === targetOrganizationId);
      return {
        events: values.slice(0, limit).map(({
          id, title, description, type, location, startDate, endDate, prizePool, registrationUrl,
          imageUrl, status, isActive,
        }) => ({
          id, title, description, type, location, startDate, endDate, prizePool, registrationUrl,
          imageUrl, status, isActive,
        })),
        hasMore: values.length > limit,
      };
    },
    async listOrganizationContent(userId, targetOrganizationId, limit) {
      if (!hasOrganizationPermission(
        memberships.get(`${userId}:${targetOrganizationId}`),
        "organization.content.manage",
      )) return undefined;
      const values = [...content.values()].filter((item) =>
        item.organizationId === targetOrganizationId && item.authorId === userId,
      );
      return {
        content: values.slice(0, limit).map(({
          id, title, description, type, category, content, imageUrl, videoUrl, promotionUrl,
          externalLink, status, isPublished, createdAt,
        }) => ({
          id, title, description, type, category, content, imageUrl, videoUrl, promotionUrl,
          externalLink, status, isPublished, createdAt,
        })),
        hasMore: values.length > limit,
      };
    },
    async createOrganizationEvent(userId, targetOrganizationId, input) {
      if (!hasOrganizationPermission(
        memberships.get(`${userId}:${targetOrganizationId}`),
        "organization.events.manage",
      )) return undefined;
      const event: Event = {
        id: nextEventId++,
        organizationId: targetOrganizationId,
        title: input.title,
        description: input.description,
        type: input.type,
        location: input.location ?? null,
        startDate: new Date(input.startDate),
        endDate: new Date(input.endDate),
        prizePool: input.prizePool ?? null,
        registrationUrl: input.registrationUrl ?? null,
        imageUrl: input.imageUrl ?? null,
        organizerId: userId,
        participantCount: 0,
        status: "pending",
        rejectionReason: null,
        moderatedBy: null,
        moderatedAt: null,
        isActive: true,
        createdAt: new Date(now),
        updatedAt: new Date(now),
      };
      events.set(event.id, event);
      auditEvents.push({ action: "organization_event_created", organizationId: targetOrganizationId, details: { eventId: event.id } });
      return event;
    },
    async updateOrganizationEvent(userId, targetOrganizationId, eventId, input) {
      if (!hasOrganizationPermission(
        memberships.get(`${userId}:${targetOrganizationId}`),
        "organization.events.manage",
      )) return undefined;
      const existing = events.get(eventId);
      if (!existing || existing.organizationId !== targetOrganizationId) return undefined;
      const updated: Event = {
        ...existing,
        ...input,
        startDate: input.startDate ? new Date(input.startDate) : existing.startDate,
        endDate: input.endDate ? new Date(input.endDate) : existing.endDate,
        status: "pending",
        rejectionReason: null,
        moderatedBy: null,
        moderatedAt: null,
      };
      events.set(eventId, updated);
      auditEvents.push({ action: "organization_event_updated", organizationId: targetOrganizationId, details: { eventId } });
      return updated;
    },
    async deleteOrganizationEvent(userId, targetOrganizationId, eventId) {
      if (!hasOrganizationPermission(
        memberships.get(`${userId}:${targetOrganizationId}`),
        "organization.events.manage",
      )) return undefined;
      const existing = events.get(eventId);
      if (!existing || existing.organizationId !== targetOrganizationId || !existing.isActive) return undefined;
      events.set(eventId, { ...existing, isActive: false });
      auditEvents.push({ action: "organization_event_archived", organizationId: targetOrganizationId, details: { eventId } });
      return true;
    },
    async createOrganizationContent(userId, targetOrganizationId, input) {
      if (!hasOrganizationPermission(
        memberships.get(`${userId}:${targetOrganizationId}`),
        "organization.content.manage",
      )) return undefined;
      const item: Content = {
        id: nextContentId++,
        organizationId: targetOrganizationId,
        title: input.title,
        description: input.description,
        authorId: userId,
        type: input.type,
        promotionUrl: input.promotionUrl ?? null,
        category: input.category,
        content: input.content ?? null,
        imageUrl: input.imageUrl ?? null,
        videoUrl: input.videoUrl ?? null,
        views: 0,
        likes: 0,
        status: "pending",
        rejectionReason: null,
        moderatedBy: null,
        moderatedAt: null,
        externalLink: input.externalLink ?? null,
        isPublished: false,
        createdAt: new Date(now),
        updatedAt: new Date(now),
      };
      content.set(item.id, item);
      auditEvents.push({ action: "organization_content_created", organizationId: targetOrganizationId, details: { contentId: item.id } });
      return item;
    },
    async updateOrganizationContent(userId, targetOrganizationId, contentId, input) {
      if (!hasOrganizationPermission(
        memberships.get(`${userId}:${targetOrganizationId}`),
        "organization.content.manage",
      )) return undefined;
      const existing = content.get(contentId);
      if (!existing || existing.organizationId !== targetOrganizationId || existing.authorId !== userId) return undefined;
      const updated: Content = {
        ...existing,
        ...input,
        status: "pending",
        isPublished: false,
        moderatedBy: null,
        moderatedAt: null,
        rejectionReason: null,
      };
      content.set(contentId, updated);
      auditEvents.push({ action: "organization_content_updated", organizationId: targetOrganizationId, details: { contentId } });
      return updated;
    },
    async deleteOrganizationContent(userId, targetOrganizationId, contentId) {
      if (!hasOrganizationPermission(
        memberships.get(`${userId}:${targetOrganizationId}`),
        "organization.content.manage",
      )) return undefined;
      const existing = content.get(contentId);
      if (!existing || existing.organizationId !== targetOrganizationId || existing.authorId !== userId) return undefined;
      content.set(contentId, { ...existing, isPublished: false });
      auditEvents.push({ action: "organization_content_unpublished", organizationId: targetOrganizationId, details: { contentId } });
      return true;
    },
    async setOrganizationContentPublished(userId, targetOrganizationId, contentId, published) {
      if (!hasOrganizationPermission(
        memberships.get(`${userId}:${targetOrganizationId}`),
        "organization.content.manage",
      )) return undefined;
      const existing = content.get(contentId);
      if (!existing || existing.organizationId !== targetOrganizationId || existing.authorId !== userId) return undefined;
      if (published && existing.status !== "approved") return undefined;
      content.set(contentId, { ...existing, isPublished: published });
      auditEvents.push({
        action: published ? "organization_content_published" : "organization_content_unpublished",
        organizationId: targetOrganizationId,
        details: { contentId },
      });
      return true;
    },
    async getPublicOrganizationAttributions(ids) {
      return ids.includes(organizationId)
        ? { [organizationId]: "Public Example Organization" }
        : {};
    },
  };
  return { storage, memberships, events, content, auditEvents };
}

async function withRouter(
  storage: OrganizationIntegrationStorage,
  action: (baseUrl: string) => Promise<void>,
) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const userId = req.header("x-test-user");
    if (userId) req.authUser = { id: userId, role: "user" } as NonNullable<typeof req.authUser>;
    next();
  });
  app.use("/api", createOrganizationIntegrationRouter(storage));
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

function validEventInput() {
  return {
    title: "Cybersecurity Research Conference",
    description: "An organization-hosted forum for security research and professional exchange.",
    type: "conference",
    location: "Toronto",
    startDate: "2027-03-01T09:00:00.000Z",
    endDate: "2027-03-01T17:00:00.000Z",
  };
}

function validContentInput() {
  return {
    title: "Secure Systems Research Notes",
    description: "A practical overview of secure development approaches for complex systems.",
    type: "article",
    category: "security",
    content: "This article describes defensive engineering practices and review considerations. ".repeat(3),
  };
}

test("organization event and content schemas reject unsafe outbound URL schemes", () => {
  for (const unsafeUrl of [
    "javascript:0",
    "data:text/html,unsafe",
    "http://example.org/resource",
    "https://user:password@example.org/resource",
  ]) {
    assert.equal(
      organizationEventCreateSchema.safeParse({
        ...validEventInput(),
        registrationUrl: unsafeUrl,
        imageUrl: unsafeUrl,
      }).success,
      false,
    );
    assert.equal(
      organizationContentCreateSchema.safeParse({
        ...validContentInput(),
        externalLink: unsafeUrl,
        videoUrl: unsafeUrl,
      }).success,
      false,
    );
  }

  assert.equal(organizationEventCreateSchema.safeParse({
    ...validEventInput(),
    registrationUrl: "https://events.example.org/register",
    imageUrl: "",
  }).success, true);
  assert.equal(organizationContentCreateSchema.safeParse({
    ...validContentInput(),
    externalLink: "",
    imageUrl: "https://content.example.org/image.png",
  }).success, true);
});

test("event managers create and manage organization events without changing organizer or moderation authority", async () => {
  const memory = createMemoryStorage();
  await withRouter(memory.storage, async (baseUrl) => {
    const unsafeUrl = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/events`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "event-manager" },
      body: JSON.stringify({ ...validEventInput(), registrationUrl: "javascript:0" }),
    });
    assert.equal(unsafeUrl.status, 400);

    const created = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/events`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "event-manager" },
      body: JSON.stringify(validEventInput()),
    });
    assert.equal(created.status, 201);
    const body = await created.json() as { event: Event };
    assert.equal(body.event.organizationId, organizationId);
    assert.equal(body.event.organizerId, "event-manager");
    assert.equal(body.event.status, "pending");
    assert.equal(body.event.moderatedBy, null);

    const edited = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/events/${body.event.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "owner" },
      body: JSON.stringify({ title: "Updated Cybersecurity Conference" }),
    });
    assert.equal(edited.status, 200);
    const editedBody = await edited.json() as { event: Event };
    assert.equal(editedBody.event.organizerId, "event-manager");
    assert.equal(editedBody.event.status, "pending");

    const forgedOrganizer = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/events/${body.event.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "owner" },
      body: JSON.stringify({ organizerId: "attacker" }),
    });
    assert.equal(forgedOrganizer.status, 400);

    const recruiterDenied = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/events`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "recruiter" },
      body: JSON.stringify(validEventInput()),
    });
    assert.equal(recruiterDenied.status, 404);
    assert.equal(memory.auditEvents.some((event) => event.action === "organization_event_created"), true);
  });
});

test("organization event lists and archival enforce active membership and organization scope", async () => {
  const memory = createMemoryStorage();
  await withRouter(memory.storage, async (baseUrl) => {
    const created = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/events`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "event-manager" },
      body: JSON.stringify(validEventInput()),
    });
    const { event } = await created.json() as { event: Event };

    const allowedList = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/events`, {
      headers: { "x-test-user": "event-manager" },
    });
    assert.equal(allowedList.status, 200);
    const allowed = await allowedList.json() as { events: Array<{ id: number }>; hasMore: boolean };
    assert.equal(allowed.events[0]?.id, event.id);
    assert.equal(allowed.hasMore, false);

    for (const userId of ["recruiter", "content-manager", "member", "revoked", "inactive", "unsupported"]) {
      const denied = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/events`, {
        headers: { "x-test-user": userId },
      });
      assert.equal(denied.status, 404);
    }
    for (const userId of ["owner", "administrator"]) {
      const allowed = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/events`, {
        headers: { "x-test-user": userId },
      });
      assert.equal(allowed.status, 200);
    }

    const crossOrganization = await fetch(
      `${baseUrl}/api/employer/organizations/${privateOrganizationId}/events/${event.id}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-test-user": "other-event-manager" },
        body: JSON.stringify({ title: "Cross-organization edit" }),
      },
    );
    assert.equal(crossOrganization.status, 404);

    const archived = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/events/${event.id}`, {
      method: "DELETE",
      headers: { "x-test-user": "event-manager" },
    });
    assert.equal(archived.status, 200);
    assert.equal(memory.events.get(event.id)?.isActive, false);

    const archivedAgain = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/events/${event.id}`, {
      method: "DELETE",
      headers: { "x-test-user": "event-manager" },
    });
    assert.equal(archivedAgain.status, 404);
  });
});

test("content managers retain individual authorship and cannot bypass moderation or edit others' work", async () => {
  const memory = createMemoryStorage();
  await withRouter(memory.storage, async (baseUrl) => {
    const unsafeUrl = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/content`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "content-manager" },
      body: JSON.stringify({ ...validContentInput(), externalLink: "javascript:0" }),
    });
    assert.equal(unsafeUrl.status, 400);

    const created = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/content`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "content-manager" },
      body: JSON.stringify({
        ...validContentInput(),
        authorId: otherUserId,
        status: "approved",
        isPublished: true,
      }),
    });
    assert.equal(created.status, 400);

    const validCreate = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/content`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "content-manager" },
      body: JSON.stringify(validContentInput()),
    });
    assert.equal(validCreate.status, 201);
    const body = await validCreate.json() as { content: Content };
    assert.equal(body.content.authorId, "content-manager");
    assert.equal(body.content.organizationId, organizationId);
    assert.equal(body.content.status, "pending");
    assert.equal(body.content.isPublished, false);

    const ownList = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/content`, {
      headers: { "x-test-user": "content-manager" },
    });
    assert.equal(ownList.status, 200);
    const ownContent = await ownList.json() as { content: Array<{ id: number }> };
    assert.deepEqual(ownContent.content.map((item) => item.id), [body.content.id]);

    const memberList = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/content`, {
      headers: { "x-test-user": "owner" },
    });
    assert.equal(memberList.status, 200);
    const ownerContent = await memberList.json() as { content: Array<{ id: number }> };
    assert.deepEqual(ownerContent.content, []);
    for (const userId of ["recruiter", "event-manager", "member"]) {
      const denied = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/content`, {
        headers: { "x-test-user": userId },
      });
      assert.equal(denied.status, 404);
    }
    for (const userId of ["owner", "administrator"]) {
      const allowed = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/content`, {
        headers: { "x-test-user": userId },
      });
      assert.equal(allowed.status, 200);
    }

    const publishBeforeApproval = await fetch(
      `${baseUrl}/api/employer/organizations/${organizationId}/content/${body.content.id}/publication`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-test-user": "content-manager" },
        body: JSON.stringify({ published: true }),
      },
    );
    assert.equal(publishBeforeApproval.status, 404);

    const otherAuthorEdit = await fetch(
      `${baseUrl}/api/employer/organizations/${organizationId}/content/${body.content.id}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-test-user": "owner" },
        body: JSON.stringify({ title: "Changed by another member" }),
      },
    );
    assert.equal(otherAuthorEdit.status, 404);

    const crossOrganizationEdit = await fetch(
      `${baseUrl}/api/employer/organizations/${privateOrganizationId}/content/${body.content.id}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-test-user": "other-content-manager" },
        body: JSON.stringify({ title: "Cross-organization edit" }),
      },
    );
    assert.equal(crossOrganizationEdit.status, 404);

    const ownEdit = await fetch(
      `${baseUrl}/api/employer/organizations/${organizationId}/content/${body.content.id}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-test-user": "content-manager" },
        body: JSON.stringify({ title: "Edited Individual Research Notes" }),
      },
    );
    assert.equal(ownEdit.status, 200);
    const edited = await ownEdit.json() as { content: Content };
    assert.equal(edited.content.authorId, "content-manager");
    assert.equal(edited.content.status, "pending");
    assert.equal(edited.content.isPublished, false);

    memory.content.set(body.content.id, { ...edited.content, status: "approved" });
    const publishAfterApproval = await fetch(
      `${baseUrl}/api/employer/organizations/${organizationId}/content/${body.content.id}/publication`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-test-user": "content-manager" },
        body: JSON.stringify({ published: true }),
      },
    );
    assert.equal(publishAfterApproval.status, 200);
    assert.equal(memory.content.get(body.content.id)?.isPublished, true);

    const deniedOtherOrg = await fetch(
      `${baseUrl}/api/employer/organizations/${privateOrganizationId}/content`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-test-user": "content-manager" },
        body: JSON.stringify(validContentInput()),
      },
    );
    assert.equal(deniedOtherOrg.status, 404);
  });
});
