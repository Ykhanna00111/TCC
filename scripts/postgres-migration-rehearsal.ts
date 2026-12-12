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
    let rehearsalProof: DisposablePostgresContainerProof | undefined;

    return await runOnlyAfterSafetyPreflight(
      async () => {
        const preflight = await runTwoTargetDatabasePreflight(
          integration,
          rehearsal,
          workspace!,
          { integrationRequireEmpty: false, rehearsalRequireEmpty: true },
        );
        rehearsalProof = preflight.rehearsalProof;
        console.log("Verified integration and empty rehearsal targets using separate network-bound runners.");
      },
      async () => {
        if (!rehearsalProof) {
          throw new Error("Both database preflights must pass before migration rehearsal");
        }
        console.log("Running migrations 0000 through 0010 only in the rehearsal-network runner.");
        const result = await runPostgresTestRunner(
          rehearsal.target,
          rehearsalProof,
          "rehearsal",
          "migration-rehearsal",
          workspace!,
          true,
        );
        return result.exitCode;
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
    const message = error instanceof Error ? error.message : "PostgreSQL migration rehearsal failed";
    console.error(message);
    process.exitCode = 1;
  });
