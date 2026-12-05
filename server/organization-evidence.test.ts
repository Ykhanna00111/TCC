import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express from "express";
import {
  organizationEvidenceReviewSchema,
  organizationEvidenceSubmissionSchema,
  type OrganizationEvidenceReviewInput,
  type OrganizationEvidenceSubmission,
  type OrganizationEvidenceSubmissionInput,
} from "@shared/schema";
import { hasOrganizationPermission } from "./organization-permissions";
import {
  createOrganizationEvidenceRouter,
  type OrganizationEvidenceStorage,
} from "./organization-evidence-routes";

const organizationId = "8cf9d4c3-b4e2-47a1-82bd-95aed6176801";
const otherOrganizationId = "c9ca108c-eaf0-42ec-a697-5d4fb08130b1";
const evidenceId = "1c76bc17-30d3-4f4a-9187-42c57a85c8a9";
const currentTime = new Date("2026-03-01T10:00:00.000Z");
type EvidenceView = Pick<
  OrganizationEvidenceSubmission,
  | "id"
  | "organizationId"
  | "evidenceType"
  | "issuer"
  | "referenceCode"
  | "referenceUrl"
  | "expiresAt"
  | "status"
  | "reviewerUserId"
  | "reviewNotes"
  | "submittedAt"
  | "reviewedAt"
  | "createdAt"
  | "updatedAt"
>;

function createMemoryEvidenceStorage() {
  const memberships = new Map<string, { role: string; status: string }>([
    [`owner:${organizationId}`, { role: "owner", status: "active" }],
    [`employer:${organizationId}`, { role: "employer", status: "active" }],
    [`revoked:${organizationId}`, { role: "owner", status: "revoked" }],
    [`admin-member:${organizationId}`, { role: "administrator", status: "active" }],
  ]);
  const records = new Map<string, EvidenceView>();
  const auditEvents: Array<{ action: string; organizationId: string; details: Record<string, unknown> }> = [];
  let nextId = 1;
  const storage: OrganizationEvidenceStorage = {
    async listOrganizationEvidence(userId, targetOrganizationId, limit) {
      const membership = memberships.get(`${userId}:${targetOrganizationId}`);
      if (!hasOrganizationPermission(membership, "organization.evidence.submit")) return undefined;
      const values = [...records.values()]
        .filter((record) => record.organizationId === targetOrganizationId)
        .sort((left, right) => right.submittedAt.getTime() - left.submittedAt.getTime());
      return { evidence: values.slice(0, limit), hasMore: values.length > limit };
    },
    async submitOrganizationEvidence(userId, targetOrganizationId, input) {
      const membership = memberships.get(`${userId}:${targetOrganizationId}`);
      if (
        ![organizationId, otherOrganizationId].includes(targetOrganizationId) ||
        !hasOrganizationPermission(membership, "organization.evidence.submit")
      ) return { kind: "not_found" };
      if (input.expiresAt && new Date(input.expiresAt).getTime() <= currentTime.getTime()) {
        return { kind: "invalid_expiry" };
      }
      if ([...records.values()].some((record) =>
        record.organizationId === targetOrganizationId &&
        ["submitted", "under_review"].includes(record.status),
      )) return { kind: "conflict" };
      const now = new Date(currentTime);
      const record: EvidenceView = {
        id: `evidence-${nextId++}`,
        organizationId: targetOrganizationId,
        evidenceType: input.evidenceType,
        issuer: input.issuer,
        referenceCode: input.referenceCode ?? null,
        referenceUrl: input.referenceUrl ?? null,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        status: "submitted",
        reviewerUserId: null,
        reviewNotes: null,
        submittedAt: now,
        reviewedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      records.set(record.id, record);
      auditEvents.push({
        action: "organization_evidence_submitted",
        organizationId: targetOrganizationId,
        details: { submissionId: record.id, evidenceType: input.evidenceType },
      });
      return { kind: "ok", evidence: record };
    },
    async listEvidenceForReview(status, limit, offset) {
      const values = [...records.values()]
        .filter((record) => !status || record.status === status)
        .slice(offset, offset + limit + 1)
        .map((record) => ({ ...record, organizationName: "Example Organization" }));
      return { evidence: values.slice(0, limit), hasMore: values.length > limit };
    },
    async reviewOrganizationEvidence(reviewerUserId, targetEvidenceId, input) {
      const record = records.get(targetEvidenceId);
      if (!record) return { kind: "not_found" };
      if (memberships.has(`${reviewerUserId}:${record.organizationId}`)) {
        auditEvents.push({
          action: "organization_evidence_review_denied",
          organizationId: record.organizationId,
          details: { submissionId: record.id, reason: "reviewer_is_organization_member" },
        });
        return { kind: "organization_member" };
      }
      const allowedNextStatuses: Record<string, string[]> = {
        submitted: ["under_review", "more_information_requested", "verified", "rejected"],
        under_review: ["more_information_requested", "verified", "rejected"],
      };
      if (!allowedNextStatuses[record.status]?.includes(input.status)) return { kind: "conflict" };
      record.status = input.status;
      record.reviewerUserId = reviewerUserId;
      record.reviewNotes = input.reviewNotes ?? null;
      record.reviewedAt = new Date(currentTime);
      record.updatedAt = new Date(currentTime);
      auditEvents.push({
        action: "organization_evidence_reviewed",
        organizationId: record.organizationId,
        details: { submissionId: record.id, to: input.status },
      });
      return { kind: "ok", evidence: record };
    },
  };
  return { storage, memberships, records, auditEvents };
}

async function withRouter(
  storage: OrganizationEvidenceStorage,
  action: (baseUrl: string) => Promise<void>,
) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const userId = req.header("x-test-user");
    const role = req.header("x-test-role") ?? "user";
    if (userId) req.authUser = { id: userId, role } as NonNullable<typeof req.authUser>;
    next();
  });
  app.use("/api", createOrganizationEvidenceRouter(storage, undefined, undefined, async () => true));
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

function validEvidenceInput() {
  return {
    evidenceType: "business_registration",
    issuer: "  Provincial Registry  ",
    referenceCode: "REG-123",
    referenceUrl: "https://registry.example.com/organization/123",
    expiresAt: "2027-03-01T23:59:59.999Z",
  };
}

test("evidence submission schema accepts HTTPS references and rejects unsafe URLs and invalid metadata", () => {
  const valid = organizationEvidenceSubmissionSchema.safeParse(validEvidenceInput());
  assert.equal(valid.success, true);
  if (valid.success) assert.equal(valid.data.issuer, "Provincial Registry");

  for (const referenceUrl of [
    "http://registry.example.com/organization/123",
    "https://user:password@registry.example.com/organization/123",
    "javascript:alert(1)",
    "not-a-url",
  ]) {
    assert.equal(
      organizationEvidenceSubmissionSchema.safeParse({ ...validEvidenceInput(), referenceUrl }).success,
      false,
    );
  }
  assert.equal(
    organizationEvidenceSubmissionSchema.safeParse({ ...validEvidenceInput(), unreviewedStatus: "verified" }).success,
    false,
  );
  assert.equal(
    organizationEvidenceReviewSchema.safeParse({ status: "verified", evidenceStatus: "verified" }).success,
    false,
  );
  assert.equal(
    organizationEvidenceReviewSchema.safeParse({ status: "rejected" }).success,
    false,
  );
});

test("only organization evidence permission can read and submit; inaccessible organizations are not enumerated", async () => {
  const { storage } = createMemoryEvidenceStorage();
  await withRouter(storage, async (baseUrl) => {
    const ownerRead = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/evidence`, {
      headers: { "x-test-user": "owner" },
    });
    assert.equal(ownerRead.status, 200);

    const employerRead = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/evidence`, {
      headers: { "x-test-user": "employer" },
    });
    assert.equal(employerRead.status, 404);

    const revokedRead = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/evidence`, {
      headers: { "x-test-user": "revoked" },
    });
    assert.equal(revokedRead.status, 404);

    const crossOrganization = await fetch(`${baseUrl}/api/employer/organizations/${otherOrganizationId}/evidence`, {
      headers: { "x-test-user": "owner" },
    });
    assert.equal(crossOrganization.status, 404);

    const ownerSubmit = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/evidence`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "owner" },
      body: JSON.stringify(validEvidenceInput()),
    });
    assert.equal(ownerSubmit.status, 201);

    const unauthorizedSubmit = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/evidence`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "employer" },
      body: JSON.stringify(validEvidenceInput()),
    });
    assert.equal(unauthorizedSubmit.status, 404);
  });
});

test("platform reviewer decisions are admin-only and organization members cannot review their own evidence", async () => {
  const { storage, records, auditEvents } = createMemoryEvidenceStorage();
  const record: EvidenceView = {
    id: evidenceId,
    organizationId,
    evidenceType: "business_registration",
    issuer: "Provincial Registry",
    referenceCode: "REG-123",
    referenceUrl: "https://registry.example.com/organization/123",
    expiresAt: new Date("2027-03-01T23:59:59.999Z"),
    status: "submitted",
    reviewerUserId: null,
    reviewNotes: null,
    submittedAt: new Date(currentTime),
    reviewedAt: null,
    createdAt: new Date(currentTime),
    updatedAt: new Date(currentTime),
  };
  records.set(evidenceId, record);

  await withRouter(storage, async (baseUrl) => {
    const nonAdmin = await fetch(`${baseUrl}/api/admin/organization-evidence/${evidenceId}/review`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        "x-test-user": "ordinary-user",
        "x-test-role": "user",
      },
      body: JSON.stringify({ status: "verified" }),
    });
    assert.equal(nonAdmin.status, 403);

    const memberReviewer = await fetch(`${baseUrl}/api/admin/organization-evidence/${evidenceId}/review`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        "x-test-user": "admin-member",
        "x-test-role": "admin",
      },
      body: JSON.stringify({ status: "verified" }),
    });
    assert.equal(memberReviewer.status, 404);

    const reviewer = await fetch(`${baseUrl}/api/admin/organization-evidence/${evidenceId}/review`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        "x-test-user": "platform-admin",
        "x-test-role": "admin",
      },
      body: JSON.stringify({ status: "verified" } satisfies OrganizationEvidenceReviewInput),
    });
    assert.equal(reviewer.status, 200);
    const body = await reviewer.json() as { evidence: EvidenceView };
    assert.equal(body.evidence.status, "verified");
    assert.equal(body.evidence.reviewerUserId, "platform-admin");
  });

  assert.equal(
    auditEvents.some((event) => event.action === "organization_evidence_review_denied"),
    true,
  );
});

test("evidence review queue pagination is bounded and evidence expiry is enforced", async () => {
  const { storage, records } = createMemoryEvidenceStorage();
  records.set(evidenceId, {
    id: evidenceId,
    organizationId,
    evidenceType: "business_registration",
    issuer: "Provincial Registry",
    referenceCode: null,
    referenceUrl: null,
    expiresAt: new Date("2025-03-01T00:00:00.000Z"),
    status: "submitted",
    reviewerUserId: null,
    reviewNotes: null,
    submittedAt: new Date(currentTime),
    reviewedAt: null,
    createdAt: new Date(currentTime),
    updatedAt: new Date(currentTime),
  });

  await withRouter(storage, async (baseUrl) => {
    const privateReference = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/evidence`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "owner" },
      body: JSON.stringify({ ...validEvidenceInput(), referenceUrl: "https://127.0.0.1/private-record" }),
    });
    assert.equal(privateReference.status, 400);

    const invalidExpiry = await fetch(`${baseUrl}/api/employer/organizations/${organizationId}/evidence`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "owner" },
      body: JSON.stringify({ ...validEvidenceInput(), expiresAt: "2025-03-01T00:00:00.000Z" } satisfies OrganizationEvidenceSubmissionInput),
    });
    assert.equal(invalidExpiry.status, 400);

    const queue = await fetch(`${baseUrl}/api/admin/organization-evidence?status=submitted&page=1&limit=1`, {
      headers: { "x-test-user": "platform-admin", "x-test-role": "admin" },
    });
    assert.equal(queue.status, 200);
    const queueBody = await queue.json() as { evidence: EvidenceView[]; hasMore: boolean };
    assert.equal(queueBody.evidence.length, 1);
    assert.equal(queueBody.hasMore, false);

    const oversizedPage = await fetch(
      `${baseUrl}/api/admin/organization-evidence?page=101&limit=100`,
      { headers: { "x-test-user": "platform-admin", "x-test-role": "admin" } },
    );
    assert.equal(oversizedPage.status, 400);
  });
});
