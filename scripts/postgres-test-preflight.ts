import {
  clearPostgresTestEnvironment,
  createPostgresRunnerWorkspace,
  loadPostgresTarget,
  runTwoTargetDatabasePreflight,
} from "./postgres-test-host";

async function main(): Promise<void> {
  let workspace: ReturnType<typeof createPostgresRunnerWorkspace> | undefined;
  try {
    workspace = createPostgresRunnerWorkspace();
    const [integration, rehearsal] = await Promise.all([
      loadPostgresTarget("integration"),
      loadPostgresTarget("rehearsal"),
    ]);
    await runTwoTargetDatabasePreflight(integration, rehearsal, workspace);
    console.log("PASS: both disposable PostgreSQL targets are isolated, distinct, and empty.");
  } finally {
    try {
      workspace?.cleanup();
    } finally {
      clearPostgresTestEnvironment();
    }
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "PostgreSQL target preflight failed";
  console.error(message);
  process.exitCode = 1;
});
