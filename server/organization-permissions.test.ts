import assert from "node:assert/strict";
import test from "node:test";
import {
  canAssignOrganizationRole,
  canManageOrganizationMember,
  canTransferOrganizationOwnership,
  hasOrganizationPermission,
  ORGANIZATION_PERMISSIONS,
  rolesWithOrganizationPermission,
} from "./organization-permissions";

test("legacy owners receive the defined organization permissions", () => {
  for (const permission of ORGANIZATION_PERMISSIONS) {
    assert.equal(
      hasOrganizationPermission({ role: "owner", status: "active" }, permission),
      true,
      `owner should have ${permission}`,
    );
  }
});

test("legacy employers receive recruitment permissions only", () => {
  const recruitmentPermissions = new Set([
    "organization.opportunities.manage",
    "organization.applications.read",
    "organization.applications.manage",
  ]);
  for (const permission of ORGANIZATION_PERMISSIONS) {
    assert.equal(
      hasOrganizationPermission({ role: "employer", status: "active" }, permission),
      recruitmentPermissions.has(permission),
      `employer permission mismatch for ${permission}`,
    );
  }
  assert.deepEqual(rolesWithOrganizationPermission("organization.applications.read"), [
    "owner",
    "administrator",
    "recruiter",
    "employer",
  ]);
});

test("organization evidence submission is limited to authorized organization administrators", () => {
  for (const role of ["owner", "administrator"]) {
    assert.equal(
      hasOrganizationPermission({ role, status: "active" }, "organization.evidence.submit"),
      true,
    );
  }
  for (const role of ["employer", "recruiter", "event_manager", "content_manager", "member"]) {
    assert.equal(
      hasOrganizationPermission({ role, status: "active" }, "organization.evidence.submit"),
      false,
    );
  }
});

test("new organization roles receive only their centralized permissions", () => {
  const expected: Record<string, string[]> = {
    administrator: ORGANIZATION_PERMISSIONS.filter(
      (permission) => permission !== "organization.ownership.transfer",
    ),
    recruiter: [
      "organization.opportunities.manage",
      "organization.applications.read",
      "organization.applications.manage",
    ],
    event_manager: ["organization.events.manage"],
    content_manager: ["organization.content.manage"],
    member: [],
  };
  for (const [role, permissions] of Object.entries(expected)) {
    for (const permission of ORGANIZATION_PERMISSIONS) {
      assert.equal(
        hasOrganizationPermission({ role, status: "active" }, permission),
        permissions.includes(permission),
        `${role} permission mismatch for ${permission}`,
      );
    }
  }
});

test("membership management cannot self-promote or let admins manage privileged roles", () => {
  assert.equal(canAssignOrganizationRole({ role: "owner", status: "active" }, "administrator"), true);
  assert.equal(canAssignOrganizationRole({ role: "owner", status: "active" }, "owner"), false);
  assert.equal(canAssignOrganizationRole({ role: "administrator", status: "active" }, "recruiter"), true);
  assert.equal(canAssignOrganizationRole({ role: "administrator", status: "active" }, "administrator"), false);
  assert.equal(canAssignOrganizationRole({ role: "recruiter", status: "active" }, "member"), false);
  assert.equal(
    canManageOrganizationMember(
      { role: "administrator", status: "active" },
      { role: "recruiter", status: "active" },
      "admin-user",
      "recruiter-user",
    ),
    true,
  );
  assert.equal(
    canManageOrganizationMember(
      { role: "administrator", status: "active" },
      { role: "administrator", status: "active" },
      "admin-user",
      "other-admin",
    ),
    false,
  );
  assert.equal(
    canManageOrganizationMember(
      { role: "owner", status: "active" },
      { role: "owner", status: "active" },
      "owner-user",
      "owner-user",
    ),
    false,
  );
});

test("ownership transfer requires an active owner and a distinct active member", () => {
  assert.equal(
    canTransferOrganizationOwnership(
      { role: "owner", status: "active" },
      { role: "recruiter", status: "active" },
      "owner",
      "member",
    ),
    true,
  );
  assert.equal(
    canTransferOrganizationOwnership(
      { role: "administrator", status: "active" },
      { role: "recruiter", status: "active" },
      "admin",
      "member",
    ),
    false,
  );
  assert.equal(
    canTransferOrganizationOwnership(
      { role: "owner", status: "active" },
      { role: "recruiter", status: "revoked" },
      "owner",
      "member",
    ),
    false,
  );
});

test("missing, inactive, revoked, malformed, and unsupported memberships fail closed", () => {
  const permission = "organization.applications.read";
  for (const membership of [
    undefined,
    { role: "owner", status: "revoked" },
    { role: "owner", status: "inactive" },
    { role: "owner", status: undefined },
    { role: "administrator", status: "suspended" },
    { role: "future-role", status: "active" },
    { role: null, status: "active" },
  ]) {
    assert.equal(hasOrganizationPermission(membership, permission), false);
  }
});
