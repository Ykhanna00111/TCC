import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import type { PoolClient } from "pg";
import { pool } from "./db";
import { isStrongSecret } from "./secrets";
import { getSessionSecret } from "./session";

export const OTP_TTL_MS = 3 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
const RATE_WINDOW_MS = 10 * 60 * 1000;

export interface PendingRegistration {
  email: string;
  username: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  role: "user" | "creator";
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function generateOTP(): string {
  return randomInt(100_000, 1_000_000).toString();
}

export function hashOTP(email: string, otp: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`${normalizeEmail(email)}\0${otp}`)
    .digest("hex");
}

export function getOTPHashSecret(): string {
  const secret = process.env.OTP_HASH_SECRET || process.env.SESSION_SECRET;
  if (!isStrongSecret(secret)) {
    throw new Error("OTP_HASH_SECRET or a SESSION_SECRET of at least 32 bytes is required");
  }
  return secret;
}

function getRateLimitSecret(): string {
  const secret = process.env.OTP_HASH_SECRET || getSessionSecret();
  if (!isStrongSecret(secret)) {
    throw new Error("A strong authentication rate-limit secret is required");
  }
  return secret;
}

function requirePool() {
  if (!pool) {
    throw new Error("PostgreSQL is required for persistent authentication state");
  }
  return pool;
}

function rateLimitHash(scope: string, subject: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`${scope}\0${subject}`)
    .digest("hex");
}

async function consumeLimit(
  client: PoolClient,
  keyHash: string,
  maximum: number,
  windowMs: number,
): Promise<boolean> {
  const result = await client.query<{ attempt_count: number }>(
    `INSERT INTO auth_rate_limits (key_hash, window_started_at, attempt_count, expires_at)
     VALUES ($1, now(), 1, now() + ($2::double precision * interval '1 millisecond'))
     ON CONFLICT (key_hash) DO UPDATE SET
       window_started_at = CASE
         WHEN auth_rate_limits.window_started_at <= now() - ($2::double precision * interval '1 millisecond')
         THEN now() ELSE auth_rate_limits.window_started_at END,
       attempt_count = CASE
         WHEN auth_rate_limits.window_started_at <= now() - ($2::double precision * interval '1 millisecond')
         THEN 1 ELSE auth_rate_limits.attempt_count + 1 END,
       expires_at = CASE
         WHEN auth_rate_limits.window_started_at <= now() - ($2::double precision * interval '1 millisecond')
         THEN now() + ($2::double precision * interval '1 millisecond')
         ELSE auth_rate_limits.expires_at END
     RETURNING attempt_count`,
    [keyHash, windowMs],
  );
  return result.rows[0].attempt_count <= maximum;
}

export async function checkAuthRateLimits(
  scope:
    | "registration"
    | "verification"
    | "login"
    | "application"
    | "discovery"
    | "organization-directory"
    | "organization-invitation"
    | "organization-evidence",
  subject: string,
  ip: string,
): Promise<boolean> {
  const secret = getRateLimitSecret();
  const client = await requirePool().connect();
  const policy = scope === "application"
    ? { email: 8, ip: 30 }
    : scope === "discovery"
      ? { email: 120, ip: 150 }
      : scope === "organization-directory"
        ? { email: 30, ip: 30 }
        : scope === "organization-invitation"
          ? { email: 10, ip: 20 }
          : scope === "organization-evidence"
            ? { email: 10, ip: 20 }
          : scope === "login"
            ? { email: 5, ip: 15 }
            : scope === "verification"
              ? { email: 10, ip: 20 }
              : { email: 3, ip: 10 };

  try {
    await client.query("BEGIN");
    const emailAllowed = await consumeLimit(
      client,
      rateLimitHash(`${scope}:subject`, subject, secret),
      policy.email,
      RATE_WINDOW_MS,
    );
    const ipAllowed = await consumeLimit(
      client,
      rateLimitHash(`${scope}:ip`, ip, secret),
      policy.ip,
      RATE_WINDOW_MS,
    );
    await client.query("COMMIT");
    return emailAllowed && ipAllowed;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function storePendingRegistration(
  registration: PendingRegistration,
  otpHash: string,
): Promise<boolean> {
  const client = await requirePool().connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM pending_registrations WHERE expires_at <= now()");

    const existingUser = await client.query(
      "SELECT 1 FROM users WHERE email = $1 OR username = $2 LIMIT 1",
      [registration.email, registration.username],
    );
    if (existingUser.rowCount) {
      await client.query("COMMIT");
      return false;
    }

    const result = await client.query(
      `INSERT INTO pending_registrations
         (email, username, password_hash, first_name, last_name, role, otp_hash,
          expires_at, attempt_count, resend_available_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7,
          now() + ($8::double precision * interval '1 millisecond'), 0,
          now() + interval '30 seconds', now())
       ON CONFLICT (email) DO NOTHING
       RETURNING email`,
      [
        registration.email,
        registration.username,
        registration.passwordHash,
        registration.firstName,
        registration.lastName,
        registration.role,
        otpHash,
        OTP_TTL_MS,
      ],
    );
    await client.query("COMMIT");
    return result.rowCount === 1;
  } catch (error) {
    await client.query("ROLLBACK");
    if (isUniqueViolation(error)) {
      return false;
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function resendPendingRegistration(
  email: string,
  otpHash: string,
): Promise<boolean> {
  const result = await requirePool().query(
    `UPDATE pending_registrations
     SET otp_hash = $2,
         expires_at = now() + ($3::double precision * interval '1 millisecond'),
         attempt_count = 0,
         resend_available_at = now() + interval '30 seconds'
     WHERE email = $1 AND expires_at > now() AND resend_available_at <= now()
     RETURNING email`,
    [normalizeEmail(email), otpHash, OTP_TTL_MS],
  );
  return result.rowCount === 1;
}

export async function verifyAndCreateAccount(
  email: string,
  submittedOtp: string,
  secret: string,
): Promise<boolean> {
  const normalizedEmail = normalizeEmail(email);
  const client = await requirePool().connect();

  try {
    await client.query("BEGIN");
    const result = await client.query<{
      email: string;
      username: string;
      password_hash: string;
      first_name: string;
      last_name: string;
      role: "user" | "creator";
      otp_hash: string;
      expires_at: Date;
      attempt_count: number;
    }>(
      `SELECT email, username, password_hash, first_name, last_name, role,
              otp_hash, expires_at, attempt_count
       FROM pending_registrations
       WHERE email = $1
       FOR UPDATE`,
      [normalizedEmail],
    );
    const pending = result.rows[0];
    if (!pending || pending.expires_at.getTime() <= Date.now() ||
        pending.attempt_count >= OTP_MAX_ATTEMPTS) {
      if (pending) {
        await client.query("DELETE FROM pending_registrations WHERE email = $1", [normalizedEmail]);
      }
      await client.query("COMMIT");
      return false;
    }

    const expectedHash = Buffer.from(pending.otp_hash, "hex");
    const submittedHash = Buffer.from(hashOTP(normalizedEmail, submittedOtp, secret), "hex");
    if (
      expectedHash.length !== submittedHash.length ||
      !timingSafeEqual(expectedHash, submittedHash)
    ) {
      const updated = await client.query<{ attempt_count: number }>(
        `UPDATE pending_registrations
         SET attempt_count = attempt_count + 1
         WHERE email = $1
         RETURNING attempt_count`,
        [normalizedEmail],
      );
      if (updated.rows[0].attempt_count >= OTP_MAX_ATTEMPTS) {
        await client.query("DELETE FROM pending_registrations WHERE email = $1", [normalizedEmail]);
      }
      await client.query("COMMIT");
      return false;
    }

    await client.query("DELETE FROM pending_registrations WHERE email = $1", [normalizedEmail]);
    await client.query(
      `INSERT INTO users (email, username, password, first_name, last_name, role)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        pending.email,
        pending.username,
        pending.password_hash,
        pending.first_name,
        pending.last_name,
        pending.role,
      ],
    );
    await client.query("COMMIT");
    return true;
  } catch (error) {
    await client.query("ROLLBACK");
    if (isUniqueViolation(error)) {
      await requirePool().query(
        "DELETE FROM pending_registrations WHERE email = $1",
        [normalizedEmail],
      );
      return false;
    }
    throw error;
  } finally {
    client.release();
  }
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error &&
    (error as { code?: string }).code === "23505";
}

export async function cleanupExpiredAuthState(): Promise<void> {
  const database = requirePool();
  await database.query("DELETE FROM pending_registrations WHERE expires_at <= now()");
  await database.query("DELETE FROM auth_rate_limits WHERE expires_at <= now()");
}

export async function hashRegistrationPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}
