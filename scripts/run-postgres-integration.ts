import {
  clearPostgresTestEnvironment,
  createPostgresRunnerWorkspace,
  loadPostgresTarget,
  runPostgresTestRunner,
  runTwoTargetDatabasePreflight,
} from "./postgres-test-host";
import {
  runOnlyAfterSafetyPreflight,
  type DisposablePostgresContainerProof,
} from "../server/postgres-test-safety";

async function main(): Promise<number> {
  let workspace: ReturnType<typeof createPostgresRunnerWorkspace> | undefined;
  try {
    workspace = createPostgresRunnerWorkspace();
    const [integration, rehearsal] = await Promise.all([
      loadPostgresTarget("integration"),
      loadPostgresTarget("rehearsal"),
    ]);
    let integrationProof: DisposablePostgresContainerProof | undefined;

    return await runOnlyAfterSafetyPreflight(
      async () => {
        const preflight = await runTwoTargetDatabasePreflight(integration, rehearsal, workspace!);
        integrationProof = preflight.integrationProof;
        console.log("Verified both isolated PostgreSQL targets in separate network-bound runners.");
      },
      async () => {
        if (!integrationProof) {
          throw new Error("Both database preflights must pass before the first migration");
        }

        console.log("Applying application migrations in the integration-network runner.");
        const migration = await runPostgresTestRunner(
          integration.target,
          integrationProof,
          "integration",
          "integration-migrate",
          workspace!,
          true,
        );
        if (migration.exitCode !== 0) return migration.exitCode;

        console.log("Running PostgreSQL application tests in a separate integration-network runner.");
        const tests = await runPostgresTestRunner(
          integration.target,
          integrationProof,
          "integration",
          "integration-tests",
          workspace!,
          false,
        );
        return tests.exitCode;
      },
    );
  } finally {
    try {
      workspace?.cleanup();
    } finally {
      clearPostgresTestEnvironment();
    }
  }
}

main()
  .then((exitCode) => {
    if (typeof exitCode === "number") process.exitCode = exitCode;
  })
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "PostgreSQL integration safety preflight failed";
    console.error(message);
    process.exitCode = 1;
  });
