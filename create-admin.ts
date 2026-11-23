import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import bcrypt from "bcryptjs";

const databaseUrl = process.env.DATABASE_URL;
const expectedDatabase = process.env.ADMIN_PROVISIONING_DATABASE;
const expectedHost = process.env.DATABASE_EXPECTED_HOST;
const databaseTarget = process.env.DATABASE_TARGET;
const username = process.env.ADMIN_USERNAME?.trim();
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;

class ProvisioningError extends Error {}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

if (
  !databaseUrl ||
  !expectedDatabase ||
  !expectedHost ||
  !databaseTarget ||
  !username ||
  !email ||
  !password
) {
  fail("Set the database target confirmation and administrator provisioning inputs.");
}
const requiredTarget = process.env.NODE_ENV === "production" ? "production" : "development";
if (databaseTarget !== requiredTarget) {
  fail("DATABASE_TARGET does not match NODE_ENV; no changes were made.");
}
if (process.env.ADMIN_PROVISIONING_CONFIRM !== "CREATE_INITIAL_ADMIN") {
  fail("Set ADMIN_PROVISIONING_CONFIRM=CREATE_INITIAL_ADMIN to authorize this one-time operation.");
}
if (!/^[a-zA-Z0-9_-]{3,30}$/.test(username)) {
  fail("ADMIN_USERNAME must be 3-30 letters, numbers, underscores, or hyphens.");
}
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
  fail("ADMIN_EMAIL must be a valid email address.");
}
if (
  password.length < 14 ||
  password.length > 128 ||
  [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter((rule) => rule.test(password)).length < 3
) {
  fail("ADMIN_PASSWORD must be 14-128 characters and meet at least three character classes.");
}

let target: string;
try {
  const parsed = new URL(databaseUrl);
  if (parsed.hostname !== expectedHost) {
    fail("DATABASE_EXPECTED_HOST does not match DATABASE_URL; no changes were made.");
  }
  target = `${parsed.hostname}/${decodeURIComponent(parsed.pathname.slice(1))}`;
} catch {
  fail("DATABASE_URL is invalid.");
}
if (target !== expectedDatabase) {
  fail("The explicit database identity does not match DATABASE_URL; no changes were made.");
}

const pool = new Pool({ connectionString: databaseUrl });

async function createInitialAdmin() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('cyberconnect-initial-admin-provisioning'))",
    );

    const existingAdmin = await client.query(
      "SELECT 1 FROM users WHERE role = 'admin' LIMIT 1",
    );
    if (existingAdmin.rowCount) {
      throw new ProvisioningError("An administrator already exists; no changes were made.");
    }

    const existingAccount = await client.query(
      "SELECT 1 FROM users WHERE email = $1 OR username = $2 LIMIT 1",
      [email, username],
    );
    if (existingAccount.rowCount) {
      throw new ProvisioningError("The requested account identity is already in use; no changes were made.");
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const userId = randomUUID();
    await client.query(
      `INSERT INTO users (id, username, password, email, first_name, last_name, role)
       VALUES ($1, $2, $3, $4, $5, $6, 'admin')`,
      [userId, username, passwordHash, email, "CyberConnect", "Administrator"],
    );
    await client.query("COMMIT");

    console.info("Initial administrator provisioned", { userId });
  } catch (error) {
    await client.query("ROLLBACK");
    const message = error instanceof ProvisioningError
      ? error.message
      : "Database operation failed; no account details or database diagnostics were logged.";
    console.error("Initial administrator provisioning failed", { message });
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

void createInitialAdmin();
