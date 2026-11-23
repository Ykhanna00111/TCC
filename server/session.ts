import connectPgSimple from "connect-pg-simple";
import session from "express-session";
import { randomBytes } from "node:crypto";
import { pool } from "./db";
import { isStrongSecret } from "./secrets";

export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const SESSION_COOKIE_NAME = "connect.sid";
let developmentSessionSecret: string | undefined;

export function getSessionSecret(): string {
  const configuredSecret = process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === "production") {
    return resolveSessionSecret(process.env.NODE_ENV, configuredSecret);
  }
  if (configuredSecret) {
    return configuredSecret;
  }
  developmentSessionSecret ??= randomBytes(32).toString("base64url");
  return developmentSessionSecret;
}

export function clearSessionCookie(
  res: import("express").Response,
): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
}

export function resolveSessionSecret(
  nodeEnv: string | undefined,
  configuredSecret: string | undefined,
): string {
  if (nodeEnv === "production") {
    if (!isStrongSecret(configuredSecret)) {
      throw new Error("A SESSION_SECRET of at least 32 bytes is required in production");
    }
    return configuredSecret;
  }

  return configuredSecret || randomBytes(32).toString("base64url");
}

export function createSessionMiddleware() {
  const isProduction = process.env.NODE_ENV === "production";
  if (isProduction && !pool) {
    throw new Error("DATABASE_URL is required for production sessions");
  }

  const secret = getSessionSecret();
  const PgSession = connectPgSimple(session);
  const store = pool
    ? new PgSession({
        pool,
        tableName: "session",
        createTableIfMissing: false,
        pruneSessionInterval: 15 * 60,
        errorLog: (message: unknown) => {
          const errorName =
            message instanceof Error ? message.name : "SessionStoreError";
          console.error("PostgreSQL session store error", { errorName });
        },
      })
    : undefined;

  if (!store && !isProduction) {
    console.warn("PostgreSQL unavailable; development sessions are process-local");
  }

  return session({
    name: SESSION_COOKIE_NAME,
    secret,
    ...(store ? { store } : {}),
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: isProduction,
      sameSite: "lax",
      maxAge: SESSION_TTL_MS,
      path: "/",
    },
  });
}
