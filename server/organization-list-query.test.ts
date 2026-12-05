import assert from "node:assert/strict";
import test from "node:test";
import type { SQL } from "drizzle-orm";
import { getTableConfig, PgDialect } from "drizzle-orm/pg-core";
import { organizations, organizationMemberships } from "@shared/schema";
import { listEmployerOrganizations } from "./opportunity-storage";
import {
  ORGANIZATION_ROLES,
  ORGANIZATION_WORKSPACE_ROLES,
} from "./organization-permissions";

type QueryRow = {
  id: string;
  name: string;
  website: string | null;
  evidenceStatus: "unverified";
  role: string;
  membershipUserId: string;
  membershipStatus: string;
  invitationTokenHash: string;
  membershipRecord: { userId: string; createdAt: string };
  candidateData: { email: string };
  auditDetails: { actorId: string };
};

function createQueryAdapter(rows: QueryRow[]) {
  const calls: {
    selection?: Record<string, unknown>;
    from?: unknown;
    joinTable?: unknown;
    joinCondition?: SQL;
    where?: SQL;
    ordering?: unknown[];
  } = {};
  type QueryBuilder = {
    from(table: unknown): QueryBuilder;
    innerJoin(table: unknown, condition: SQL): QueryBuilder;
    where(condition: SQL): QueryBuilder;
    orderBy(...ordering: unknown[]): Promise<QueryRow[]>;
  };
  let builder: QueryBuilder;
  builder = {
    from(table) {
      calls.from = table;
      return builder;
    },
    innerJoin(table, condition) {
      calls.joinTable = table;
      calls.joinCondition = condition;
      return builder;
    },
    where(condition) {
      calls.where = condition;
      return builder;
    },
    orderBy(...ordering) {
      calls.ordering = ordering;
      const where = new PgDialect().sqlToQuery(calls.where!);
      const [userId, status, ...roles] = where.params;
      return Promise.resolve(rows
        .filter((row) =>
          row.membershipUserId === userId &&
          row.membershipStatus === status &&
          roles.includes(row.role),
        )
        .sort((left, right) => left.name.localeCompare(right.name)));
    },
  };
  return {
    calls,
    database: {
      select(selection: Record<string, unknown>) {
        calls.selection = selection;
        return builder;
      },
    },
  };
}

function organizationRow(
  id: string,
  role: string,
  membershipUserId = "authenticated-user",
  membershipStatus = "active",
): QueryRow {
  return {
    id,
    name: `Organization ${id}`,
    website: `https://${id}.example.test`,
    evidenceStatus: "unverified",
    role,
    membershipUserId,
    membershipStatus,
    invitationTokenHash: "must-not-be-selected",
    membershipRecord: { userId: "private-user", createdAt: "private-date" },
    candidateData: { email: "private-candidate@example.test" },
    auditDetails: { actorId: "private-auditor" },
  };
}

test("production organization-list query excludes members and inactive or cross-user memberships", async () => {
  const membershipUniqueIndex = getTableConfig(organizationMemberships).indexes.find(
    (index) => index.config.name === "organization_memberships_org_user_uq",
  );
  assert.ok(membershipUniqueIndex);
  assert.equal(membershipUniqueIndex.config.unique, true);
  assert.deepEqual(
    membershipUniqueIndex.config.columns.map((column) => column.name),
    ["organization_id", "user_id"],
  );
  assert.deepEqual(ORGANIZATION_ROLES, [
    "owner",
    "administrator",
    "recruiter",
    "event_manager",
    "content_manager",
    "member",
    "employer",
  ]);
  assert.deepEqual(ORGANIZATION_WORKSPACE_ROLES, [
    "owner",
    "administrator",
    "recruiter",
    "event_manager",
    "content_manager",
    "employer",
  ]);

  const rows = [
    organizationRow("org-event", "event_manager"),
    organizationRow("org-content", "content_manager"),
    organizationRow("org-recruiter", "recruiter"),
    organizationRow("org-employer", "employer"),
    organizationRow("org-owner", "owner"),
    organizationRow("org-admin", "administrator"),
    organizationRow("org-member", "member"),
    organizationRow("org-inactive-manager", "event_manager", "authenticated-user", "revoked"),
    organizationRow("org-nonactive-manager", "content_manager", "authenticated-user", "inactive"),
    organizationRow("org-other-user", "content_manager", "another-user"),
  ];
  const adapter = createQueryAdapter(rows);
  const result = await listEmployerOrganizations(adapter.database, "authenticated-user");

  assert.deepEqual(result.map(({ id }) => id), [
    "org-admin",
    "org-content",
    "org-employer",
    "org-event",
    "org-owner",
    "org-recruiter",
  ]);
  const permissionsById = Object.fromEntries(result.map(({ id, permissions }) => [id, permissions]));
  assert.deepEqual(permissionsById["org-event"], {
    canManageProfile: false,
    canManageMembers: false,
    canManageOpportunities: false,
    canManageEvents: true,
    canManageContent: false,
  });
  assert.deepEqual(permissionsById["org-content"], {
    canManageProfile: false,
    canManageMembers: false,
    canManageOpportunities: false,
    canManageEvents: false,
    canManageContent: true,
  });
  for (const id of ["org-recruiter", "org-employer"]) {
    assert.deepEqual(permissionsById[id], {
      canManageProfile: false,
      canManageMembers: false,
      canManageOpportunities: true,
      canManageEvents: false,
      canManageContent: false,
    });
  }
  for (const id of ["org-owner", "org-admin"]) {
    assert.deepEqual(permissionsById[id], {
      canManageProfile: true,
      canManageMembers: true,
      canManageOpportunities: true,
      canManageEvents: true,
      canManageContent: true,
    });
  }
  assert.equal(result.some(({ id }) => id === "org-member"), false);
  assert.equal(result.some(({ id }) => id === "org-inactive-manager"), false);
  assert.equal(result.some(({ id }) => id === "org-nonactive-manager"), false);
  assert.equal(result.some(({ id }) => id === "org-other-user"), false);

  assert.deepEqual(Object.keys(result[0]).sort(), [
    "evidenceStatus", "id", "name", "permissions", "website",
  ]);
  assert.deepEqual(Object.keys(result[0].permissions).sort(), [
    "canManageContent",
    "canManageEvents",
    "canManageMembers",
    "canManageOpportunities",
    "canManageProfile",
  ]);

  const selection = adapter.calls.selection;
  assert.ok(selection);
  assert.deepEqual(Object.keys(selection).sort(), [
    "evidenceStatus", "id", "name", "role", "website",
  ]);
  assert.equal(adapter.calls.from, organizationMemberships);
  assert.equal(adapter.calls.joinTable, organizations);
  assert.ok(adapter.calls.joinCondition);
  const join = new PgDialect().sqlToQuery(adapter.calls.joinCondition);
  assert.match(join.sql, /organization_memberships"\."organization_id".*"organizations"\."id"/);

  assert.ok(adapter.calls.where);
  const where = new PgDialect().sqlToQuery(adapter.calls.where);
  assert.match(where.sql, /"organization_memberships"\."user_id" = \$1/);
  assert.match(where.sql, /"organization_memberships"\."status" = \$2/);
  assert.match(where.sql, /"organization_memberships"\."role" in/);
  assert.deepEqual(where.params, ["authenticated-user", "active", ...ORGANIZATION_WORKSPACE_ROLES]);
  assert.ok(adapter.calls.ordering);
  assert.equal(adapter.calls.ordering.length, 1);
});
