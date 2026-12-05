import assert from "node:assert/strict";
import test from "node:test";
import { parseInvitationListResponse } from "./organization-invitation-response";

test("frontend invitation response parser supports populated responses", () => {
  const response = parseInvitationListResponse({
    invitations: [{
      id: "invitation-1",
      email: "invitee@example.test",
      role: "recruiter",
      status: "pending",
      expiresAt: "2026-01-08T00:00:00.000Z",
      respondedAt: null,
      createdAt: "2026-01-01T00:00:00.000Z",
    }],
    hasMore: true,
  });

  assert.equal(response.hasMore, true);
  assert.deepEqual(response.invitations.map((invitation) => invitation.email), ["invitee@example.test"]);
});

test("frontend invitation response parser supports empty responses", () => {
  const response = parseInvitationListResponse({ invitations: [], hasMore: false });

  assert.equal(response.invitations.length, 0);
  assert.deepEqual(response.invitations.map((invitation) => invitation.id), []);
  assert.equal(response.hasMore, false);
});

test("frontend invitation response parser rejects the previous nested response contract", () => {
  assert.throws(
    () => parseInvitationListResponse({ invitations: { invitations: [], hasMore: false } }),
    /invalid response/,
  );
});
