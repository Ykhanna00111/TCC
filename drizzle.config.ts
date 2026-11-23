import { defineConfig } from "drizzle-kit";

const isGenerateCommand = process.argv.includes("generate");
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl && !isGenerateCommand) {
  throw new Error("DATABASE_URL is required for database migration operations");
}

if (databaseUrl && !isGenerateCommand) {
  let databaseHost: string;
  try {
    databaseHost = new URL(databaseUrl).hostname;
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
}

export default defineConfig({
  out: "./migrations",
  schema: "./shared/schema.ts",
  dialect: "postgresql",
  dbCredentials: databaseUrl
    ? { url: databaseUrl }
    : { url: "postgresql://unused:unused@127.0.0.1:1/unused" },
});
