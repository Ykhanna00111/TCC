import { spawnSync } from "node:child_process";
import { lookup } from "node:dns/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import * as schema from "@shared/schema";
import { writeSystemInvitationExpiryAudit } from "./organization-audit";
import {
  assertPostgresDnsResolution,
  assertPostgresRunnerHasNoDockerAccess,
  disposableDatabaseEnvironment,
  disposablePostgresNetworkAlias,
  parseDisposablePostgresTarget,
  parseDisposableRunId,
  redactPostgresSecrets,
  verifyDisposablePostgresDatabase,
  type DisposablePostgresContainerProof,
  type DisposablePostgresTarget,
} from "./postgres-test-safety";

type RunnerOperation =
  | "preflight"
  | "integration-migrate"
  | "integration-tests"
  | "migration-rehearsal";

interface MigrationJournal {
  version: string;
  dialect: string;
  entries: Array<{ idx: number; tag: string; [key: string]: unknown }>;
  [key: string]: unknown;
}

const projectRoot = fileURLToPath(new URL("..", import.meta.url));
const migrationsDirectory = join(projectRoot, "migrations");
let reportTarget: DisposablePostgresTarget | undefined;

function assertRunnerProcessIsolation(): void {
  assertPostgresRunnerHasNoDockerAccess(
    process.env,
    [],
    ["/var/run/docker.sock", "/run/docker.sock", "/run/podman/podman.sock"]
      .some((path) => existsSync(path)),
  );
}

function readRunnerTarget(): {
  target: DisposablePostgresTarget;
  proof: DisposablePostgresContainerProof;
} {
  const connectionString = process.env.CYBERCONNECT_POSTGRES_RUNNER_DATABASE_URL;
  const runId = parseDisposableRunId(
    process.env.CYBERCONNECT_POSTGRES_RUNNER_RUN_ID,
    "CYBERCONNECT_POSTGRES_RUNNER_RUN_ID",
  );
  const networkAlias = disposablePostgresNetworkAlias(runId);
  const serializedProof = process.env.CYBERCONNECT_POSTGRES_RUNNER_PROOF_JSON;
  if (!serializedProof) {
    throw new Error("Host-attested PostgreSQL container proof is missing");
  }
  let proof: DisposablePostgresContainerProof;
  try {
    proof = JSON.parse(serializedProof) as DisposablePostgresContainerProof;
  } catch {
    throw new Error("Host-attested PostgreSQL container proof is malformed");
  }
  if (
    proof.runId !== runId ||
    proof.networkAlias !== networkAlias ||
    proof.volumeName !== `cyberconnect-postgres-${runId}` ||
    proof.databasePort !== 5432 ||
    !proof.clusterIdentity ||
    !proof.containerAddresses.length
  ) {
    throw new Error("Host-attested PostgreSQL container proof does not match the target run");
  }

  const target = parseDisposablePostgresTarget(
    connectionString,
    "CYBERCONNECT_POSTGRES_RUNNER_DATABASE_URL",
    networkAlias,
  );
  if (
    process.env.DATABASE_URL !== target.connectionString ||
    process.env.DATABASE_TARGET !== "development" ||
    process.env.DATABASE_EXPECTED_HOST !== networkAlias
  ) {
    throw new Error("Database environment does not match the verified PostgreSQL network target");
  }
  reportTarget = target;
  return { target, proof };
}

async function assertDatabaseDnsIdentity(
  target: DisposablePostgresTarget,
  proof: DisposablePostgresContainerProof,
): Promise<void> {
  let addresses: string[];
  try {
    addresses = (await lookup(target.hostname, { all: true, verbatim: true }))
      .map((entry) => entry.address);
  } catch {
    throw new Error("PostgreSQL network alias could not be resolved from the isolated runner");
  }
  assertPostgresDnsResolution(target.hostname, addresses, proof);
}

function requireEmptyFlag(): boolean {
  const value = process.env.CYBERCONNECT_POSTGRES_RUNNER_REQUIRE_EMPTY;
  if (value !== "true" && value !== "false") {
    throw new Error("PostgreSQL runner requires an explicit empty-catalog policy");
  }
  return value === "true";
}

async function verifyTarget(
  target: DisposablePostgresTarget,
  proof: DisposablePostgresContainerProof,
  requireEmpty: boolean,
) {
  await assertDatabaseDnsIdentity(target, proof);
  return verifyDisposablePostgresDatabase(target, proof, { requireEmpty });
}

function runChild(command: string, args: string[]): number {
  if (!reportTarget) throw new Error("PostgreSQL target must be verified before child execution");
  const environment = {
    ...process.env,
    ...disposableDatabaseEnvironment(reportTarget),
    HOME: "/tmp",
    TMPDIR: "/tmp",
    npm_config_cache: "/tmp/npm-cache",
  };
  const result = spawnSync(command, args, {
    cwd: projectRoot,
    env: environment,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 20 * 1024 * 1024,
  });
  if (result.error) {
    throw new Error(`Unable to start ${command} in the isolated PostgreSQL runner`);
  }
  const output = redactPostgresSecrets(
    `${result.stdout ?? ""}${result.stderr ?? ""}`,
    [reportTarget],
  );
  if (output) process.stdout.write(output);
  return result.status ?? 1;
}

async function applyFirstTenMigrations(
  database: ReturnType<typeof drizzle>,
  temporaryDirectory: string,
): Promise<void> {
  const journalPath = join(migrationsDirectory, "meta", "_journal.json");
  const journal = JSON.parse(await readFile(journalPath, "utf8")) as MigrationJournal;
  const entries = journal.entries.filter((entry) => entry.idx <= 9);
  assert.equal(entries.length, 10, "Expected migrations 0000 through 0009");

  const partialDirectory = join(temporaryDirectory, "migrations-0000-through-0009");
  const metadataDirectory = join(partialDirectory, "meta");
  await mkdir(metadataDirectory, { recursive: true });
  await writeFile(
    join(metadataDirectory, "_journal.json"),
    `${JSON.stringify({ ...journal, entries }, null, 2)}\n`,
  );
  for (const entry of entries) {
    await copyFile(
      join(migrationsDirectory, `${entry.tag}.sql`),
      join(partialDirectory, `${entry.tag}.sql`),
    );
  }

  await migrate(database, { migrationsFolder: partialDirectory });
}

async function runMigrationRehearsal(
  target: DisposablePostgresTarget,
  proof: DisposablePostgresContainerProof,
): Promise<number> {
  const userId = randomUUID();
  const organizationId = randomUUID();
  const invitationId = randomUUID();
  const legacyAction = `stage3_legacy_actor_${randomUUID().replaceAll("-", "")}`;
  const temporaryDirectory = await mkdtemp(join(tmpdir(), "cyberconnect-pg-rehearsal-"));
  const pool = new Pool({
    connectionString: target.connectionString,
    connectionTimeoutMillis: 5000,
    statement_timeout: 10000,
  });
  const database = drizzle(pool, { schema });
  let fixtureCreated = false;

  async function seedLegacyRows(): Promise<void> {
    fixtureCreated = true;
    await pool.query(
      "INSERT INTO users (id, email, username) VALUES ($1, $2, $3)",
      [userId, `${userId}@example.test`, `test-${userId}`],
    );
    await pool.query(
      "INSERT INTO organizations (id, name, created_by) VALUES ($1, $2, $3)",
      [organizationId, `Synthetic rehearsal ${organizationId}`, userId],
    );
    await pool.query(
      `INSERT INTO opportunity_audit_events
         (actor_user_id, organization_id, action, details)
       VALUES ($1, $2, $3, '{}'::jsonb)`,
      [userId, organizationId, legacyAction],
    );
  }

  async function verifyMigration0010(): Promise<void> {
    await migrate(database, { migrationsFolder: migrationsDirectory });

    const legacyResult = await pool.query(
      `SELECT actor_type, actor_user_id
         FROM opportunity_audit_events
        WHERE organization_id = $1 AND action = $2`,
      [organizationId, legacyAction],
    );
    assert.deepEqual(legacyResult.rows, [{ actor_type: "user", actor_user_id: userId }]);
    console.log("PASS migration 0010 preserves a pre-existing synthetic user audit actor");

    await writeSystemInvitationExpiryAudit(database, { organizationId, invitationId });
    const systemResult = await pool.query(
      `SELECT actor_type, actor_user_id, action
         FROM opportunity_audit_events
        WHERE organization_id = $1 AND action = 'organization_invitation_expired'
          AND details->>'invitationId' = $2`,
      [organizationId, invitationId],
    );
    assert.deepEqual(systemResult.rows, [{
      actor_type: "system",
      actor_user_id: null,
      action: "organization_invitation_expired",
    }]);
    console.log("PASS application system-audit writer persists a valid system actor");
  }

  async function cleanupSyntheticRows(): Promise<void> {
    if (!fixtureCreated) return;
    await pool.query(
      "DELETE FROM opportunity_audit_events WHERE organization_id = $1 OR actor_user_id = $2",
      [organizationId, userId],
    );
    await pool.query("DELETE FROM organizations WHERE id = $1", [organizationId]);
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
  }

  try {
    const identity = await verifyTarget(target, proof, true);
    assert.equal(identity.databaseName, target.databaseName);
    const targetResult = await pool.query(
      `SELECT current_database() AS database_name, current_user AS role_name,
              to_regclass('public.users') AS users_table,
              to_regclass('drizzle.__drizzle_migrations') AS migration_table,
              (SELECT count(*)::int FROM pg_tables WHERE schemaname = 'public') AS public_table_count`,
    );
    assert.equal(targetResult.rows[0]?.database_name, target.databaseName);
    assert.equal(targetResult.rows[0]?.role_name, target.username);
    assert.equal(targetResult.rows[0]?.users_table, null, "Migration rehearsal database must be empty");
    assert.equal(targetResult.rows[0]?.migration_table, null, "Migration rehearsal database must be unmigrated");
    assert.equal(targetResult.rows[0]?.public_table_count, 0, "Migration rehearsal database must contain no public tables");

    await applyFirstTenMigrations(database, temporaryDirectory);
    const partialJournal = await pool.query(
      "SELECT count(*)::int AS count FROM drizzle.__drizzle_migrations",
    );
    assert.equal(partialJournal.rows[0]?.count, 10);
    console.log("PASS Drizzle migrator applied migrations 0000 through 0009.");
    await seedLegacyRows();
    await verifyMigration0010();
    const finalJournal = await pool.query(
      "SELECT count(*)::int AS count FROM drizzle.__drizzle_migrations",
    );
    assert.equal(finalJournal.rows[0]?.count, 11);
    console.log("PASS migration journal contains exactly migrations 0000 through 0010.");
    return 0;
  } finally {
    try {
      await cleanupSyntheticRows();
    } finally {
      try {
        await pool.end();
      } finally {
        await rm(temporaryDirectory, { recursive: true, force: true });
      }
    }
  }
}

async function main(): Promise<void> {
  loadRunnerSecretEnvironment();
  assertRunnerProcessIsolation();
  const { target, proof } = readRunnerTarget();
  const operation = process.argv[2] as RunnerOperation | undefined;
  if (!operation || ![
    "preflight",
    "integration-migrate",
    "integration-tests",
    "migration-rehearsal",
  ].includes(operation)) {
    throw new Error("PostgreSQL runner operation is invalid");
  }
  const requireEmpty = requireEmptyFlag();

  if (operation === "preflight") {
    const verified = await verifyTarget(target, proof, requireEmpty);
    console.log(`VERIFIED_POSTGRES_DATABASE=${JSON.stringify(verified)}`);
    return;
  }
  if (operation === "integration-migrate") {
    await verifyTarget(target, proof, true);
    const status = runChild("npm", ["run", "db:migrate"]);
    if (status !== 0) process.exitCode = status;
    return;
  }
  if (operation === "integration-tests") {
    await verifyTarget(target, proof, false);
    const tsx = join(projectRoot, "node_modules", "tsx", "dist", "cli.mjs");
    const status = runChild(process.execPath, [
      tsx,
      "--test",
      "--test-concurrency=1",
      "server/postgres-integration.test.ts",
    ]);
    if (status !== 0) process.exitCode = status;
    return;
  }
  await runMigrationRehearsal(target, proof);
}

function loadRunnerSecretEnvironment(): void {
  const secretPath = process.env.CYBERCONNECT_POSTGRES_RUNNER_SECRET_FILE;
  if (secretPath !== "/run/secrets/postgres-test.json") {
    throw new Error("PostgreSQL runner secret file is not mounted at its approved path");
  }
  let secretEnvironment: unknown;
  try {
    secretEnvironment = JSON.parse(readFileSync(secretPath, "utf8")) as unknown;
  } catch {
    throw new Error("PostgreSQL runner secret file is unavailable or malformed");
  }
  const allowedKeys = new Set([
    "NODE_ENV",
    "HOME",
    "TMPDIR",
    "npm_config_cache",
    "DATABASE_URL",
    "DATABASE_TARGET",
    "DATABASE_EXPECTED_HOST",
    "CYBERCONNECT_POSTGRES_RUNNER_DATABASE_URL",
    "CYBERCONNECT_POSTGRES_RUNNER_RUN_ID",
    "CYBERCONNECT_POSTGRES_RUNNER_PROOF_JSON",
    "CYBERCONNECT_POSTGRES_RUNNER_REQUIRE_EMPTY",
    "CYBERCONNECT_PG_TEST_DATABASE_URL",
    "CYBERCONNECT_PG_TEST_CONTAINER_ID",
    "CYBERCONNECT_PG_TEST_RUN_ID",
    "CYBERCONNECT_PG_TEST_NETWORK_ALIAS",
    "CYBERCONNECT_PG_MIGRATION_DATABASE_URL",
    "CYBERCONNECT_PG_MIGRATION_CONTAINER_ID",
    "CYBERCONNECT_PG_MIGRATION_RUN_ID",
    "CYBERCONNECT_PG_MIGRATION_NETWORK_ALIAS",
  ]);
  if (
    !secretEnvironment ||
    typeof secretEnvironment !== "object" ||
    Array.isArray(secretEnvironment) ||
    Object.entries(secretEnvironment).some(([key, value]) =>
      !allowedKeys.has(key) || typeof value !== "string"
    )
  ) {
    throw new Error("PostgreSQL runner secret file contains unexpected environment data");
  }
  for (const [key, value] of Object.entries(secretEnvironment)) {
    if (typeof value !== "string") {
      throw new Error("PostgreSQL runner secret file contains a non-string value");
    }
    process.env[key] = value;
  }
}

main()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "PostgreSQL runner failed";
    console.error(reportTarget ? redactPostgresSecrets(message, [reportTarget]) : message);
    process.exitCode = 1;
  })
  .finally(() => {
    for (const key of [
      "DATABASE_URL",
      "DATABASE_TARGET",
      "DATABASE_EXPECTED_HOST",
      "CYBERCONNECT_POSTGRES_RUNNER_SECRET_FILE",
      "CYBERCONNECT_POSTGRES_RUNNER_DATABASE_URL",
      "CYBERCONNECT_POSTGRES_RUNNER_RUN_ID",
      "CYBERCONNECT_POSTGRES_RUNNER_PROOF_JSON",
      "CYBERCONNECT_POSTGRES_RUNNER_REQUIRE_EMPTY",
      "CYBERCONNECT_PG_TEST_DATABASE_URL",
      "CYBERCONNECT_PG_TEST_CONTAINER_ID",
      "CYBERCONNECT_PG_TEST_RUN_ID",
      "CYBERCONNECT_PG_TEST_NETWORK_ALIAS",
      "CYBERCONNECT_PG_MIGRATION_DATABASE_URL",
      "CYBERCONNECT_PG_MIGRATION_CONTAINER_ID",
      "CYBERCONNECT_PG_MIGRATION_RUN_ID",
      "CYBERCONNECT_PG_MIGRATION_NETWORK_ALIAS",
    ]) {
      delete process.env[key];
    }
  });
