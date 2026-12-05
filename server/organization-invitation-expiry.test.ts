import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { opportunityAuditEvents, organizationInvitations } from "@shared/schema";
import { PgDialect } from "drizzle-orm/pg-core";
import {
  acceptPendingInvitation,
  expireInvitation,
  expireInvitationRows,
  revokePendingInvitation,
} from "./organization-invitation-expiry";

interface InvitationRow {
  id: string;
  organizationId: string;
  status: string;
  expiresAt: Date;
  invitedBy: string;
  email: string;
  tokenHash: string;
}

function createExpiryExecutor(rows: InvitationRow[], options: { failAudit?: boolean } = {}) {
  const auditEvents: Record<string, unknown>[] = [];
  const whereSql: string[] = [];
  const dialect = new PgDialect();

  const executor = {
    update(table: typeof organizationInvitations) {
      assert.equal(table, organizationInvitations);
      return {
        set(values: Partial<InvitationRow> & { respondedAt?: Date; updatedAt?: Date }) {
          return {
            where(condition: Parameters<PgDialect["sqlToQuery"]>[0]) {
              const query = dialect.sqlToQuery(condition);
              whereSql.push(query.sql);

              return {
                async returning(selection: { id: typeof organizationInvitations.id }) {
                  assert.equal(selection.id, organizationInvitations.id);
                  const parameterFor = (column: string, operator: string) => {
                    const match = new RegExp(`"${column}" ${operator} \\$([0-9]+)`).exec(query.sql);
                    return match ? query.params[Number(match[1]) - 1] : undefined;
                  };
                  const requestedId = parameterFor("id", "=");
                  const requestedOrganization = parameterFor("organization_id", "=");
                  const requestedStatus = parameterFor("status", "=");
                  const expiration = parameterFor("expires_at", "<=");
                  const expirationAfter = parameterFor("expires_at", ">");
                  const cutoff = expiration === undefined ? undefined : new Date(String(expiration));
                  const cutoffExclusive = expirationAfter === undefined
                    ? undefined
                    : new Date(String(expirationAfter));

                  const changed = rows.filter((row) =>
                    (requestedId === undefined || row.id === requestedId)
                    && (requestedOrganization === undefined || row.organizationId === requestedOrganization)
                    && (requestedStatus === undefined || row.status === requestedStatus)
                    && (cutoff === undefined || row.expiresAt <= cutoff)
                    && (cutoffExclusive === undefined || row.expiresAt > cutoffExclusive),
                  );
                  for (const row of changed) Object.assign(row, values);
                  return changed.map(({ id }) => ({ id }));
                },
              };
            },
          };
        },
      };
    },
    insert(table: typeof opportunityAuditEvents) {
      assert.equal(table, opportunityAuditEvents);
      return {
        async values(event: Record<string, unknown>) {
          if (options.failAudit) throw new Error("audit insert failed");
          auditEvents.push(event);
        },
      };
    },
  };
  const transaction = async <T>(operation: (tx: typeof executor) => Promise<T>) => {
    const rowSnapshot = rows.map((row) => ({ ...row, expiresAt: new Date(row.expiresAt) }));
    const eventCount = auditEvents.length;
    try {
      return await operation(executor);
    } catch (error) {
      rows.splice(0, rows.length, ...rowSnapshot);
      auditEvents.splice(eventCount);
      throw error;
    }
  };
  return { executor, auditEvents, whereSql, transaction };
}

function invitation(
  id: string,
  organizationId: string,
  expiresAt = new Date("2026-01-01T00:00:00Z"),
): InvitationRow {
  return {
    id,
    organizationId,
    status: "pending",
    expiresAt,
    invitedBy: "original-inviter",
    email: "private@example.test",
    tokenHash: "private-token-hash",
  };
}

const now = new Date("2026-02-01T00:00:00Z");

test("automatic expiry writes a system actor and only minimal organization-scoped audit details", async () => {
  const rows = [
    invitation("expired-in-org-1", "org-1"),
    invitation("expired-in-org-2", "org-2"),
    invitation("not-yet-expired", "org-1", new Date("2026-03-01T00:00:00Z")),
  ];
  const { executor, auditEvents, whereSql } = createExpiryExecutor(rows);

  await expireInvitationRows(executor, "org-1", now);

  assert.equal(rows[0].status, "expired");
  assert.equal(rows[1].status, "pending");
  assert.equal(rows[2].status, "pending");
  assert.equal(auditEvents.length, 1);
  assert.deepEqual(auditEvents[0], {
    actorType: "system",
    actorUserId: null,
    organizationId: "org-1",
    jobId: null,
    applicationId: null,
    action: "organization_invitation_expired",
    details: { invitationId: "expired-in-org-1" },
  });
  assert.match(whereSql[0], /"organization_invitations"\."organization_id" = \$1/);
  assert.equal(JSON.stringify(auditEvents).includes("original-inviter"), false);
  assert.equal(JSON.stringify(auditEvents).includes("private@example.test"), false);
  assert.equal(JSON.stringify(auditEvents).includes("private-token-hash"), false);
});

test("repeated expiry processing is idempotent", async () => {
  const rows = [invitation("once", "org-1")];
  const { executor, auditEvents } = createExpiryExecutor(rows);

  await expireInvitationRows(executor, "org-1", now);
  await expireInvitationRows(executor, "org-1", now);

  assert.equal(rows[0].status, "expired");
  assert.equal(auditEvents.length, 1);
});

test("concurrent expiry attempts emit one system audit for the winning transition", async () => {
  const rows = [invitation("contended", "org-1")];
  const { executor, auditEvents } = createExpiryExecutor(rows);

  await Promise.all([
    expireInvitationRows(executor, "org-1", now),
    expireInvitationRows(executor, "org-1", now),
  ]);

  assert.equal(rows[0].status, "expired");
  assert.equal(auditEvents.length, 1);
  assert.equal(auditEvents[0].actorType, "system");
});

test("acceptance after the expiry cutoff fails and materializes system expiry", async () => {
  const rows = [invitation("accept-expired", "org-1", new Date(now.getTime() - 1))];
  const { executor, auditEvents } = createExpiryExecutor(rows);

  assert.equal(
    await acceptPendingInvitation(executor, "recipient-user", "org-1", "accept-expired", "recruiter", now),
    false,
  );
  assert.equal(rows[0].status, "expired");
  assert.deepEqual(auditEvents.map(({ actorType, actorUserId, action }) => ({ actorType, actorUserId, action })), [
    { actorType: "system", actorUserId: null, action: "organization_invitation_expired" },
  ]);
});

test("revocation after the expiry cutoff fails and materializes system expiry", async () => {
  const rows = [invitation("revoke-expired", "org-1", new Date(now.getTime() - 1))];
  const { executor, auditEvents } = createExpiryExecutor(rows);

  assert.equal(
    await revokePendingInvitation(executor, "manager-user", "org-1", "revoke-expired", now),
    "expired",
  );
  assert.equal(rows[0].status, "expired");
  assert.deepEqual(auditEvents.map(({ actorType, actorUserId, action }) => ({ actorType, actorUserId, action })), [
    { actorType: "system", actorUserId: null, action: "organization_invitation_expired" },
  ]);
});

test("acceptance and revocation immediately before expiry remain valid", async () => {
  const expiresAt = new Date(now.getTime() + 1);
  const rows = [
    invitation("accept-before-expiry", "org-1", expiresAt),
    invitation("revoke-before-expiry", "org-1", expiresAt),
  ];
  const { executor, auditEvents } = createExpiryExecutor(rows);

  assert.equal(
    await acceptPendingInvitation(executor, "recipient-user", "org-1", "accept-before-expiry", "recruiter", now),
    true,
  );
  assert.equal(
    await revokePendingInvitation(executor, "manager-user", "org-1", "revoke-before-expiry", now),
    "revoked",
  );
  assert.deepEqual(rows.map(({ status }) => status), ["accepted", "revoked"]);
  assert.deepEqual(auditEvents.map(({ actorType, action }) => ({ actorType, action })), [
    { actorType: "user", action: "organization_invitation_accepted" },
    { actorType: "user", action: "organization_invitation_revoked" },
  ]);
});

test("expiry racing acceptance of an expired invitation produces only the system expiry audit", async () => {
  const rows = [invitation("accept-race", "org-1", now)];
  const { executor, auditEvents } = createExpiryExecutor(rows);

  const outcomes = await Promise.all([
    expireInvitation(executor, "org-1", "accept-race", now),
    acceptPendingInvitation(executor, "recipient-user", "org-1", "accept-race", "recruiter", now),
  ]);

  assert.equal(outcomes[1], false);
  assert.equal(rows[0].status, "expired");
  assert.equal(auditEvents.length, 1);
  assert.equal(auditEvents[0].action, "organization_invitation_expired");
  assert.equal(auditEvents[0].actorType, "system");
  assert.equal(auditEvents[0].actorUserId, null);
});

test("expiry racing manual revocation of an expired invitation produces only system expiry", async () => {
  const rows = [invitation("revoke-race", "org-1", now)];
  const { executor, auditEvents } = createExpiryExecutor(rows);

  const outcomes = await Promise.all([
    expireInvitation(executor, "org-1", "revoke-race", now),
    revokePendingInvitation(executor, "manager-user", "org-1", "revoke-race", now),
  ]);

  assert.notEqual(outcomes[1], "revoked");
  assert.equal(rows[0].status, "expired");
  assert.equal(auditEvents.length, 1);
  assert.equal(auditEvents[0].action, "organization_invitation_expired");
  assert.equal(auditEvents[0].actorType, "system");
  assert.equal(auditEvents[0].actorUserId, null);
});

test("audit insertion failure rolls back expiry within the enclosing transaction", async () => {
  const rows = [invitation("rollback", "org-1")];
  const { auditEvents, transaction } = createExpiryExecutor(rows, { failAudit: true });

  await assert.rejects(
    transaction((tx) => expireInvitationRows(tx, "org-1", now)),
    /audit insert failed/,
  );
  assert.equal(rows[0].status, "pending");
  assert.equal(auditEvents.length, 0);
});

test("individual expiry is tenant-scoped and only audits a pending expired invitation once", async () => {
  const rows = [invitation("target", "org-1")];
  const { executor, auditEvents, whereSql } = createExpiryExecutor(rows);

  assert.equal(await expireInvitation(executor, "org-2", "target", now), false);
  assert.equal(rows[0].status, "pending");
  assert.equal(await expireInvitation(executor, "org-1", "target", now), true);
  assert.equal(await expireInvitation(executor, "org-1", "target", now), false);
  assert.equal(auditEvents.length, 1);
  assert.match(whereSql[0], /"organization_invitations"\."organization_id" = \$2/);
  assert.deepEqual(auditEvents[0], {
    actorType: "system",
    actorUserId: null,
    organizationId: "org-1",
    jobId: null,
    applicationId: null,
    action: "organization_invitation_expired",
    details: { invitationId: "target" },
  });
});

test("migration preserves existing user audit rows and constrains actor combinations", async () => {
  const migration = await readFile(
    new URL("../migrations/0010_m1_6_3_system_invitation_expiry_audit.sql", import.meta.url),
    "utf8",
  );
  const snapshot = JSON.parse(await readFile(
    new URL("../migrations/meta/0010_snapshot.json", import.meta.url),
    "utf8",
  )) as {
    tables: Record<string, {
      columns: Record<string, { default?: string; notNull: boolean }>;
      checkConstraints: Record<string, { value: string }>;
    }>;
  };
  const auditTable = snapshot.tables["public.opportunity_audit_events"];

  assert.match(migration, /ALTER COLUMN "actor_user_id" DROP NOT NULL/);
  assert.match(migration, /ADD COLUMN "actor_type" varchar\(12\) DEFAULT 'user' NOT NULL/);
  assert.match(
    migration,
    /"actor_type" = 'user' AND .*"actor_user_id" IS NOT NULL.*"actor_type" = 'system' AND .*"actor_user_id" IS NULL/s,
  );
  assert.doesNotMatch(migration, /\b(?:UPDATE|DELETE|TRUNCATE|DROP TABLE)\b/i);
  assert.equal(auditTable.columns.actor_type.default, "'user'");
  assert.equal(auditTable.columns.actor_type.notNull, true);
  assert.equal(auditTable.columns.actor_user_id.notNull, false);
  assert.match(
    auditTable.checkConstraints.opportunity_audit_events_actor_integrity_chk.value,
    /actor_type.*'user'.*actor_user_id.*IS NOT NULL.*actor_type.*'system'.*actor_user_id.*IS NULL/,
  );
});

test("manual invitation revocation audit uses the authenticated human actor", async () => {
  const expiresAt = new Date(now.getTime() + 1);
  const rows = [
    invitation("invitation-1", "org-1", expiresAt),
    invitation("other-org", "org-2", expiresAt),
  ];
  const { executor, auditEvents, whereSql } = createExpiryExecutor(rows);

  assert.equal(await revokePendingInvitation(executor, "manager-user", "org-1", "invitation-1", now), "revoked");
  assert.equal(await revokePendingInvitation(executor, "manager-user", "org-1", "invitation-1", now), "not_found");
  assert.equal(rows[0].status, "revoked");
  assert.equal(rows[1].status, "pending");
  assert.match(whereSql[0], /"organization_invitations"\."organization_id" = \$2/);
  assert.equal(auditEvents.length, 1);

  assert.deepEqual(auditEvents[0], {
    actorType: "user",
    actorUserId: "manager-user",
    organizationId: "org-1",
    jobId: null,
    applicationId: null,
    action: "organization_invitation_revoked",
    details: { invitationId: "invitation-1" },
  });
});
