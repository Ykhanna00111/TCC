import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from "@shared/schema";
import { platform } from "./platform";

let pool: Pool | null = null;
let db: any = null;

if (platform.env.dbUrl) {
  pool = new Pool({ connectionString: platform.env.dbUrl });
  db = drizzle(pool, { schema });
} else {
  console.log("DATABASE_URL not set, using in-memory storage");
}

export { pool, db };
