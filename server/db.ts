import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from "@shared/schema";
import { platform } from "./platform";

let pool: Pool | null = null;
let db: any = null;

if (platform.env.dbUrl) {
  let databaseHost: string;
  try {
    databaseHost = new URL(platform.env.dbUrl).hostname;
  } catch {
    throw new Error("DATABASE_URL is invalid");
  }

  const expectedTarget =
    process.env.NODE_ENV === "production" ? "production" : "development";
  if (
    process.env.DATABASE_TARGET !== expectedTarget ||
    !process.env.DATABASE_EXPECTED_HOST ||
    process.env.DATABASE_EXPECTED_HOST !== databaseHost
  ) {
    throw new Error(
      "Database target confirmation is missing or does not match the configured endpoint",
    );
  }

  pool = new Pool({ connectionString: platform.env.dbUrl });
  db = drizzle(pool, { schema });
} else if (process.env.NODE_ENV === "production") {
  throw new Error("DATABASE_URL is required in production");
} else {
  console.warn("DATABASE_URL is not set; database-backed features are unavailable");
}

export { pool, db };
