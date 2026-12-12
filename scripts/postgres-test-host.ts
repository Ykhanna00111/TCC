import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  APPROVED_POSTGRES_RUNNER_IMAGE,
  assertApprovedPostgresRunnerImage,
  assertDisposablePostgresRunner,
  assertLocalDockerEndpoint,
  assertPostgresContainerProofUnchanged,
  assertPostgresNetworkContainsOnlyDatabase,
  assertDisposablePostgresVolumeExclusive,
  parseDisposableContainerId,
  parseDisposablePostgresTarget,
  parseDisposableRunId,
  disposablePostgresNetworkAlias,
  inspectDisposablePostgresContainer,
  preflightDisposablePostgresTargets,
  redactPostgresSecrets,
  withPostgresRunnerCleanup,
  type DisposablePostgresContainerProof,
  type DisposablePostgresPreflightTarget,
  type DisposablePostgresTarget,
  type DockerContainerInspection,
  type DockerImageInspection,
  type DockerNetworkInspection,
  type PostgresRunnerOperation,
  type VerifiedPostgresDatabase,
} from "../server/postgres-test-safety";
import {
  parseBootstrapStateManifest,
  parseProvisionerManifestText,
  parseSecretStateManifest,
} from "./postgres-test-provisioner";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const runnerTimeouts: Record<PostgresRunnerOperation, number> = {
  preflight: 120_000,
  "integration-migrate": 5 * 60_000,
  "integration-tests": 20 * 60_000,
  "migration-rehearsal": 10 * 60_000,
};
const runnerEnvironmentKeys = [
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
  "CYBERCONNECT_PG_TEST_SECRET_STATE",
  "CYBERCONNECT_PG_MIGRATION_SECRET_STATE",
] as const;

export type PostgresTargetKind = "integration" | "rehearsal";

export interface DisposablePostgresRunnerWorkspace {
  sourceRoot: string;
  dependenciesRoot: string;
  cleanup(): void;
}

export interface PostgresRunnerResult {
  exitCode: number;
  stdout: string;
}

export interface DockerCommandOptions {
  env: NodeJS.ProcessEnv;
  timeout?: number;
  maxBuffer?: number;
}

export interface DockerCommandResult {
  status: number | null;
  stdout: string;
  stderr: string;
  error?: Error;
}

export interface DockerCommandAdapter {
  exec(args: string[], options: DockerCommandOptions): string;
  spawn(args: string[], options: DockerCommandOptions): DockerCommandResult;
}

export interface PostgresRunnerHostAdapter {
  commands: DockerCommandAdapter;
  assertLocalDockerEndpoint(): void;
  assertRunnerHostUser(): void;
  inspectTarget(
    target: DisposablePostgresTarget,
    containerId: string,
    runId: string,
  ): DisposablePostgresContainerProof;
  inspectRunnerImage(): DockerImageInspection;
  inspectRunnerContainer(containerId: string): DockerContainerInspection;
  inspectRunnerByName(name: string): DockerContainerInspection | undefined;
  inspectNetwork(networkId: string): DockerNetworkInspection;
  assertVolumeExclusive(proof: DisposablePostgresContainerProof): void;
  assertNetworkContainsOnlyDatabase(
    network: DockerNetworkInspection,
    proof: DisposablePostgresContainerProof,
  ): void;
}

function dockerEnvironment(extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH ?? "",
    HOME: process.env.HOME ?? "",
    TMPDIR: process.env.TMPDIR ?? "/tmp",
    ...extra,
  };
}

const defaultDockerCommandAdapter: DockerCommandAdapter = {
  exec(args, options) {
    return execFileSync("docker", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: options.timeout ?? 5000,
      maxBuffer: options.maxBuffer ?? 8 * 1024 * 1024,
      env: options.env,
    });
  },
  spawn(args, options) {
    const result = spawnSync("docker", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: options.timeout ?? 5000,
      maxBuffer: options.maxBuffer ?? 8 * 1024 * 1024,
      env: options.env,
    });
    return {
      status: result.status,
      stdout: result.stdout ?? "",
      stderr: result.stderr ?? "",
      error: result.error,
    };
  },
};

function dockerJson<T>(commands: DockerCommandAdapter, args: string[]): T {
  try {
    const output = commands.exec(args, { env: dockerEnvironment(), timeout: 5000 });
    const parsed: unknown = JSON.parse(output);
    return (Array.isArray(parsed) ? parsed[0] : parsed) as T;
  } catch {
    throw new Error("PostgreSQL runner Docker inspection failed closed");
  }
}

function dockerText(
  commands: DockerCommandAdapter,
  args: string[],
  extraEnv: NodeJS.ProcessEnv = {},
): string {
  try {
    return commands.exec(args, {
      timeout: 5000,
      maxBuffer: 1024 * 1024,
      env: dockerEnvironment(extraEnv),
    });
  } catch {
    throw new Error("PostgreSQL runner Docker operation failed");
  }
}

const excludedPrivateDirectories = new Set([
  ".aws",
  ".azure",
  ".config",
  ".credentials",
  ".docker",
  ".gcloud",
  ".gnupg",
  ".kube",
  ".local",
  ".npm",
  ".pip",
  ".pki",
  ".private",
  ".pypi",
  ".ssh",
  ".terraform",
  ".vault",
  "credentials",
  "private",
  "secrets",
]);

const excludedCredentialFiles = new Set([
  ".git-credentials",
  ".gitconfig",
  ".netrc",
  ".npmrc",
  ".pgpass",
  ".pypirc",
  ".vault-token",
  "credentials",
  "credentials.json",
  "pip.conf",
  "pip.ini",
  "service-account.json",
  "terraform.tfvars",
  "terraform.tfvars.json",
]);

export function shouldExclude(name: string): boolean {
  const normalizedName = name.toLowerCase();
  return normalizedName === ".git" ||
    normalizedName === "node_modules" ||
    normalizedName === "dist" ||
    normalizedName === "build" ||
    normalizedName === "coverage" ||
    normalizedName === ".cache" ||
    normalizedName === ".next" ||
    normalizedName === "uploads" ||
    excludedPrivateDirectories.has(normalizedName) ||
    excludedCredentialFiles.has(normalizedName) ||
    normalizedName === ".env" ||
    normalizedName.startsWith(".env.") ||
    normalizedName.endsWith(".zip") ||
    /(?:^|[._-])(?:credential|credentials|secret|secrets)(?:[._-]|$)/.test(normalizedName) ||
    /^(?:id_(?:rsa|dsa|ecdsa|ed25519)|.*\.(?:pem|key|p12|pfx|p7b|p7c|p8|der|crt|cer|kubeconfig|tfvars(?:\.json)?))$/i.test(name);
}

function copyProjectTree(
  source: string,
  destination: string,
  repositoryRoot: string,
): void {
  const stat = lstatSync(source);
  if (stat.isSymbolicLink()) {
    throw new Error("Runner source staging rejects symbolic links");
  }
  const resolvedSource = realpathSync(source);
  if (
    resolvedSource !== repositoryRoot &&
    !resolvedSource.startsWith(`${repositoryRoot}${sep}`)
  ) {
    throw new Error("Runner source staging encountered a path outside the repository");
  }
  if (stat.isDirectory()) {
    mkdirSync(destination, { recursive: true, mode: 0o755 });
    for (const name of readdirSync(source)) {
      if (shouldExclude(name)) continue;
      copyProjectTree(
        join(source, name),
        join(destination, name),
        repositoryRoot,
      );
    }
    return;
  }
  if (!stat.isFile()) {
    throw new Error("Runner source staging encountered an unsupported filesystem object");
  }
  mkdirSync(dirname(destination), { recursive: true, mode: 0o700 });
  copyFileSync(source, destination);
}

export function stagePostgresRunnerSource(repositoryRoot: string, destinationRoot: string): void {
  const resolvedRepositoryRoot = realpathSync(repositoryRoot);
  copyProjectTree(resolvedRepositoryRoot, destinationRoot, resolvedRepositoryRoot);
}

export function isPathWithinDirectory(root: string, candidate: string): boolean {
  const relativePath = relative(root, candidate);
  return relativePath !== "" &&
    relativePath !== ".." &&
    !relativePath.startsWith(`..${sep}`) &&
    !isAbsolute(relativePath);
}

export function resolvePostgresRunnerDependenciesRoot(repositoryRoot: string): string {
  const canonicalRepositoryRoot = realpathSync(repositoryRoot);
  const dependenciesPath = join(canonicalRepositoryRoot, "node_modules");
  const initialStat = lstatSync(dependenciesPath);
  if (initialStat.isSymbolicLink() || !initialStat.isDirectory()) {
    throw new Error("PostgreSQL runner dependencies must be a real node_modules directory inside the repository");
  }

  const canonicalDependenciesRoot = realpathSync(dependenciesPath);
  const finalStat = lstatSync(dependenciesPath);
  if (
    finalStat.isSymbolicLink() ||
    !finalStat.isDirectory() ||
    initialStat.dev !== finalStat.dev ||
    initialStat.ino !== finalStat.ino ||
    !isPathWithinDirectory(canonicalRepositoryRoot, canonicalDependenciesRoot)
  ) {
    throw new Error("PostgreSQL runner dependencies must resolve unambiguously inside the repository");
  }
  return canonicalDependenciesRoot;
}

export function createPostgresRunnerWorkspace(): DisposablePostgresRunnerWorkspace {
  const repositoryRoot = realpathSync(projectRoot);
  const dependenciesRoot = resolvePostgresRunnerDependenciesRoot(repositoryRoot);
  const workspaceParent = mkdtempSync(join(tmpdir(), "cyberconnect-postgres-runner-"));
  const sourceRoot = join(workspaceParent, "workspace");
  try {
    stagePostgresRunnerSource(repositoryRoot, sourceRoot);
    return {
      sourceRoot,
      dependenciesRoot,
      cleanup() {
        if (!workspaceParent.startsWith(join(tmpdir(), "cyberconnect-postgres-runner-"))) {
          throw new Error("Refusing to remove an unexpected PostgreSQL runner workspace path");
        }
        rmSync(workspaceParent, { recursive: true, force: true });
      },
    };
  } catch (error) {
    rmSync(workspaceParent, { recursive: true, force: true });
    throw error;
  }
}

export function clearPostgresTestEnvironment(environment: NodeJS.ProcessEnv = process.env): void {
  for (const key of runnerEnvironmentKeys) delete environment[key];
  for (const key of [
    "CYBERCONNECT_PG_TEST_CONTAINER_ID",
    "CYBERCONNECT_PG_TEST_RUN_ID",
    "CYBERCONNECT_PG_TEST_DATABASE_URL",
    "CYBERCONNECT_PG_MIGRATION_CONTAINER_ID",
    "CYBERCONNECT_PG_MIGRATION_RUN_ID",
    "CYBERCONNECT_PG_MIGRATION_DATABASE_URL",
  ]) {
    delete environment[key];
  }
}

export function loadPostgresTarget(kind: PostgresTargetKind): DisposablePostgresPreflightTarget {
  const prefix = kind === "integration" ? "CYBERCONNECT_PG_TEST" : "CYBERCONNECT_PG_MIGRATION";
  const secretStatePath = process.env[`${prefix}_SECRET_STATE`];
  if (secretStatePath) {
    const secretState = parseSecretStateManifest(
      JSON.parse(readFileSync(secretStatePath, "utf8")),
    );
    if (secretState.status !== "complete") {
      throw new Error("Protected PostgreSQL secret state is not complete");
    }
    const targetState = secretState.targets[
      kind === "integration" ? 0 : 1
    ];
    if (!targetState) {
      throw new Error("Protected PostgreSQL secret state target is missing");
    }
    const applicationCredentialPath = join(
      targetState.secretDirectory,
      "application",
      "connection.json",
    );
    const credential = JSON.parse(
      readFileSync(applicationCredentialPath, "utf8"),
    ) as unknown;
    if (
      !isRecord(credential) ||
      typeof credential.databaseUrl !== "string" ||
      credential.databaseName !== targetState.databaseName ||
      credential.roleName !== targetState.roleName ||
      credential.runId !== targetState.runId
    ) {
      throw new Error("Protected PostgreSQL application credential is malformed");
    }
    const bootstrapStatePath = join(
      dirname(secretState.resourceManifestPath),
      "bootstrap-state.json",
    );
    const bootstrapState = parseBootstrapStateManifest(
      JSON.parse(readFileSync(bootstrapStatePath, "utf8")),
    );
    if (bootstrapState.status !== "complete") {
      throw new Error("Protected PostgreSQL bootstrap state is not complete");
    }
    const bootstrapTarget = bootstrapState.targets[
      kind === "integration" ? 0 : 1
    ];
    if (
      !bootstrapTarget ||
      bootstrapTarget.runId !== targetState.runId ||
      bootstrapTarget.containerId === undefined ||
      bootstrapTarget.readyAt === undefined ||
      bootstrapTarget.clusterIdentity === undefined
    ) {
      throw new Error("Protected PostgreSQL bootstrap state target is malformed");
    }
    const runId = parseDisposableRunId(
      targetState.runId,
      `${prefix}_RUN_ID`,
    );
    const networkAlias = disposablePostgresNetworkAlias(runId);
    const target = parseDisposablePostgresTarget(
      credential.databaseUrl,
      `${prefix}_DATABASE_URL`,
      networkAlias,
    );
    const containerId = parseDisposableContainerId(
      bootstrapTarget.containerId,
      `${prefix}_CONTAINER_ID`,
    );
    const resourceManifest = parseProvisionerManifestText(
      readFileSync(secretState.resourceManifestPath, "utf8"),
    );
    if (resourceManifest.status !== "complete") {
      throw new Error("Wave 2 PostgreSQL resource manifest is not complete");
    }
    const resourceTarget = resourceManifest.targets[
      kind === "integration" ? 0 : 1
    ];
    if (
      resourceTarget?.runId !== targetState.runId ||
      resourceTarget.containerId !== containerId
    ) {
      throw new Error("Protected PostgreSQL target identity is inconsistent");
    }
    return { target, containerId, runId };
  }
  const runId = parseDisposableRunId(
    process.env[`${prefix}_RUN_ID`],
    `${prefix}_RUN_ID`,
  );
  const networkAlias = disposablePostgresNetworkAlias(runId);
  const target = parseDisposablePostgresTarget(
    process.env[`${prefix}_DATABASE_URL`],
    `${prefix}_DATABASE_URL`,
    networkAlias,
  );
  const containerId = parseDisposableContainerId(
    process.env[`${prefix}_CONTAINER_ID`],
    `${prefix}_CONTAINER_ID`,
  );
  return { target, containerId, runId };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function loadRunnerImage(commands: DockerCommandAdapter): DockerImageInspection {
  const image = dockerJson<DockerImageInspection>(commands, [
    "image",
    "inspect",
    "--format",
    "{{json .}}",
    APPROVED_POSTGRES_RUNNER_IMAGE,
  ]);
  assertApprovedPostgresRunnerImage(image);
  return image;
}

function inspectRunnerContainer(
  commands: DockerCommandAdapter,
  id: string,
): DockerContainerInspection {
  return dockerJson<DockerContainerInspection>(commands, [
    "inspect",
    "--type=container",
    "--format",
    "{{json .}}",
    id,
  ]);
}

function inspectNetwork(
  commands: DockerCommandAdapter,
  id: string,
): DockerNetworkInspection {
  return dockerJson<DockerNetworkInspection>(commands, [
    "network",
    "inspect",
    "--format",
    "{{json .}}",
    id,
  ]);
}

function makeRunnerEnvironment(
  target: DisposablePostgresTarget,
  proof: DisposablePostgresContainerProof,
  kind: PostgresTargetKind,
  requireEmpty: boolean,
): NodeJS.ProcessEnv {
  const environment: NodeJS.ProcessEnv = {
    NODE_ENV: "test",
    HOME: "/tmp",
    TMPDIR: "/tmp",
    npm_config_cache: "/tmp/npm-cache",
    DATABASE_URL: target.connectionString,
    DATABASE_TARGET: "development",
    DATABASE_EXPECTED_HOST: target.hostname,
    CYBERCONNECT_POSTGRES_RUNNER_DATABASE_URL: target.connectionString,
    CYBERCONNECT_POSTGRES_RUNNER_RUN_ID: proof.runId,
    CYBERCONNECT_POSTGRES_RUNNER_PROOF_JSON: JSON.stringify(proof),
    CYBERCONNECT_POSTGRES_RUNNER_REQUIRE_EMPTY: String(requireEmpty),
  };
  if (kind === "integration") {
    environment.CYBERCONNECT_PG_TEST_DATABASE_URL = target.connectionString;
    environment.CYBERCONNECT_PG_TEST_CONTAINER_ID = proof.containerId;
    environment.CYBERCONNECT_PG_TEST_RUN_ID = proof.runId;
    environment.CYBERCONNECT_PG_TEST_NETWORK_ALIAS = proof.networkAlias;
  } else {
    environment.CYBERCONNECT_PG_MIGRATION_DATABASE_URL = target.connectionString;
    environment.CYBERCONNECT_PG_MIGRATION_CONTAINER_ID = proof.containerId;
    environment.CYBERCONNECT_PG_MIGRATION_RUN_ID = proof.runId;
    environment.CYBERCONNECT_PG_MIGRATION_NETWORK_ALIAS = proof.networkAlias;
  }
  return environment;
}

function readOptionalContainerByName(
  name: string,
  commands: DockerCommandAdapter,
): DockerContainerInspection | undefined {
  const result = commands.spawn(
    ["inspect", "--type=container", "--format", "{{json .}}", name],
    {
      env: dockerEnvironment(),
      timeout: 5000,
      maxBuffer: 8 * 1024 * 1024,
    },
  );
  if (result.status === 0) {
    try {
      return JSON.parse(result.stdout) as DockerContainerInspection;
    } catch {
      throw new Error("PostgreSQL runner container inspection returned malformed data");
    }
  }
  if (/no such (?:object|container)/i.test(result.stderr)) return undefined;
  throw new Error("PostgreSQL runner container state could not be verified");
}

const defaultPostgresRunnerHostAdapter: PostgresRunnerHostAdapter = {
  commands: defaultDockerCommandAdapter,
  assertLocalDockerEndpoint() {
    assertLocalDockerEndpoint(
      dockerJson<{ Endpoints?: { docker?: { Host?: string } } }>(
        defaultDockerCommandAdapter,
        ["context", "inspect", "--format", "{{json .}}"],
      ).Endpoints?.docker?.Host,
    );
  },
  assertRunnerHostUser() {
    if (process.getuid?.() !== 1000) {
      throw new Error("PostgreSQL runner host must use UID 1000 to preserve read-only mount ownership");
    }
  },
  inspectTarget: inspectDisposablePostgresContainer,
  inspectRunnerImage() {
    return loadRunnerImage(defaultDockerCommandAdapter);
  },
  inspectRunnerContainer(id) {
    return inspectRunnerContainer(defaultDockerCommandAdapter, id);
  },
  inspectRunnerByName(name) {
    return readOptionalContainerByName(name, defaultDockerCommandAdapter);
  },
  inspectNetwork(id) {
    return inspectNetwork(defaultDockerCommandAdapter, id);
  },
  assertVolumeExclusive: assertDisposablePostgresVolumeExclusive,
  assertNetworkContainsOnlyDatabase: assertPostgresNetworkContainsOnlyDatabase,
};

export interface RunnerCreateArguments {
  name: string;
  networkId: string;
  sourceRoot: string;
  dependenciesRoot: string;
  secretFileSource: string;
  proof: DisposablePostgresContainerProof;
  operation: PostgresRunnerOperation;
  environment: NodeJS.ProcessEnv;
}

export function buildPostgresRunnerCreateArguments(input: RunnerCreateArguments): string[] {
  const labelPrefix = "com.cyberconnect.postgres-runner";
  const args = [
    "create",
    "--pull=never",
    "--platform=linux/amd64",
    "--name",
    input.name,
    "--network",
    input.networkId,
    "--read-only",
    "--tmpfs",
    "/tmp:rw,noexec,nosuid,nodev,size=536870912,mode=1777",
    "--shm-size",
    "64m",
    "--mount",
    `type=bind,source=${input.sourceRoot},target=/workspace,readonly`,
    "--mount",
    `type=bind,source=${input.dependenciesRoot},target=/workspace/node_modules,readonly`,
    "--mount",
    `type=bind,source=${input.secretFileSource},target=/run/secrets/postgres-test.json,readonly`,
    "--user",
    "1000:1000",
    "--workdir",
    "/workspace",
    "--cap-drop",
    "ALL",
    "--security-opt",
    "no-new-privileges:true",
    "--pids-limit",
    "128",
    "--memory",
    "2g",
    "--cpus",
    "2",
    "--label",
    `${labelPrefix}=true`,
    "--label",
    `${labelPrefix}.run-id=${input.proof.runId}`,
    "--label",
    `${labelPrefix}.operation=${input.operation}`,
    "--label",
    `${labelPrefix}.managed-by=cyberconnect-test-orchestrator`,
  ];
  for (const key of Object.keys(input.environment)) args.push("--env", key);
  args.push(
    APPROVED_POSTGRES_RUNNER_IMAGE,
    "node",
    "/workspace/node_modules/tsx/dist/cli.mjs",
    "/workspace/scripts/postgres-test-runner.ts",
    input.operation,
  );
  return args;
}

function sameProof(
  expected: DisposablePostgresContainerProof,
  observed: DisposablePostgresContainerProof,
): void {
  assertPostgresContainerProofUnchanged(expected, observed);
}

export async function runPostgresTestRunner(
  target: DisposablePostgresTarget,
  proof: DisposablePostgresContainerProof,
  kind: PostgresTargetKind,
  operation: PostgresRunnerOperation,
  workspace: DisposablePostgresRunnerWorkspace,
  requireEmpty: boolean,
  adapter: PostgresRunnerHostAdapter = defaultPostgresRunnerHostAdapter,
): Promise<PostgresRunnerResult> {
  const dependenciesRoot = resolvePostgresRunnerDependenciesRoot(projectRoot);
  if (
    !isRunnerSourceRootSafe(workspace.sourceRoot) ||
    workspace.dependenciesRoot !== dependenciesRoot
  ) {
    throw new Error("PostgreSQL runner source or dependency mount is not an approved read-only path");
  }
  assertPostgresTargetEnvironmentName(target, proof);
  adapter.assertLocalDockerEndpoint();
  const currentProof = adapter.inspectTarget(target, proof.containerId, proof.runId);
  sameProof(proof, currentProof);
  const runnerImage = adapter.inspectRunnerImage();
  assertApprovedPostgresRunnerImage(runnerImage);
  const runnerName = `cyberconnect-postgres-runner-${randomUUID()}`;
  const operationEnvironment = makeRunnerEnvironment(target, currentProof, kind, requireEmpty);
  let runnerId: string | undefined;
  let createAttempted = false;
  let secretDirectory: string | undefined;
  let stdout = "";

  const clearSecrets = () => {
    for (const key of runnerEnvironmentKeys) delete operationEnvironment[key];
    if (secretDirectory) {
      rmSync(secretDirectory, { recursive: true, force: true });
      secretDirectory = undefined;
    }
  };

  return withPostgresRunnerCleanup(
    async () => {
      const collision = adapter.commands.spawn(
        ["ps", "--all", "--quiet", "--no-trunc", "--filter", `name=^${runnerName}$`],
        {
          timeout: 5000,
          maxBuffer: 8 * 1024 * 1024,
          env: dockerEnvironment(),
        },
      );
      if (collision.error || collision.status !== 0 || collision.stdout.trim()) {
        throw new Error("PostgreSQL runner name is not unique; refusing to create runner");
      }

      adapter.assertRunnerHostUser();
      secretDirectory = mkdtempSync(join(tmpdir(), "cyberconnect-postgres-secret-"));
      const secretFileSource = join(secretDirectory, "postgres-test.json");
      writeFileSync(secretFileSource, JSON.stringify(operationEnvironment), {
        encoding: "utf8",
        mode: 0o400,
        flag: "wx",
      });
      const runnerEnvironment: NodeJS.ProcessEnv = {
        NODE_ENV: "test",
        HOME: "/tmp",
        TMPDIR: "/tmp",
        npm_config_cache: "/tmp/npm-cache",
        CYBERCONNECT_POSTGRES_RUNNER_SECRET_FILE: "/run/secrets/postgres-test.json",
      };
      const args = buildPostgresRunnerCreateArguments({
        name: runnerName,
        networkId: currentProof.networkId,
        sourceRoot: workspace.sourceRoot,
        dependenciesRoot,
        secretFileSource,
        proof: currentProof,
        operation,
        environment: runnerEnvironment,
      });
      createAttempted = true;
      try {
        runnerId = dockerText(adapter.commands, args, runnerEnvironment).trim().toLowerCase();
      } catch {
        throw new Error("PostgreSQL runner container could not be created without pulling an image");
      }
      if (!/^[a-f0-9]{64}$/.test(runnerId)) {
        throw new Error("Docker returned an invalid PostgreSQL runner container ID");
      }

      const container = adapter.inspectRunnerContainer(runnerId);
      const network = adapter.inspectNetwork(currentProof.networkId);
      assertDisposablePostgresRunner(container, runnerImage, network, {
        containerId: runnerId,
        databaseContainerId: currentProof.containerId,
        networkId: currentProof.networkId,
        networkName: currentProof.networkName,
        sourceRoot: workspace.sourceRoot,
        dependenciesRoot,
        secretFileSource,
        runId: currentProof.runId,
        operation,
      });

      const start = adapter.commands.spawn(["start", "--attach", "--interactive", runnerId], {
        timeout: runnerTimeouts[operation],
        maxBuffer: 20 * 1024 * 1024,
        env: dockerEnvironment(),
      });
      if (start.error || start.status === null) {
        throw new Error(`PostgreSQL runner failed to start or exceeded its ${runnerTimeouts[operation]}ms time limit`);
      }
      const combinedOutput = `${start.stdout ?? ""}${start.stderr ?? ""}`;
      stdout = redactPostgresSecrets(combinedOutput, [target]);
      if (stdout) process.stdout.write(stdout);

      const exitStatus = dockerText(adapter.commands, ["wait", runnerId]).trim();
      if (!/^\d{1,3}$/.test(exitStatus)) {
        throw new Error("PostgreSQL runner returned an invalid exit status");
      }
      return { exitCode: Number(exitStatus), stdout };
    },
    async () => {
      if (!runnerId && createAttempted) {
        const partial = adapter.inspectRunnerByName(runnerName);
        const labels = partial?.Config.Labels ?? {};
        if (partial &&
            /^[a-f0-9]{64}$/i.test(partial.Id) &&
            labels["com.cyberconnect.postgres-runner.run-id"] === currentProof.runId &&
            labels["com.cyberconnect.postgres-runner.operation"] === operation &&
            labels["com.cyberconnect.postgres-runner.managed-by"] === "cyberconnect-test-orchestrator") {
          runnerId = partial.Id.toLowerCase();
        }
      }
      if (runnerId) {
        const existing = adapter.inspectRunnerContainer(runnerId);
        if (existing.Id.toLowerCase() !== runnerId) {
          throw new Error("PostgreSQL runner identity changed before cleanup");
        }
        dockerText(adapter.commands, ["rm", "--force", runnerId]);
      }
      adapter.assertVolumeExclusive(currentProof);
      adapter.assertNetworkContainsOnlyDatabase(
        adapter.inspectNetwork(currentProof.networkId),
        currentProof,
      );
    },
    clearSecrets,
  );
}

export async function runTwoTargetDatabasePreflight(
  integration: DisposablePostgresPreflightTarget,
  rehearsal: DisposablePostgresPreflightTarget,
  workspace: DisposablePostgresRunnerWorkspace,
  options: { integrationRequireEmpty?: boolean; rehearsalRequireEmpty?: boolean } = {},
  adapter: PostgresRunnerHostAdapter = defaultPostgresRunnerHostAdapter,
  executeRunner: typeof runPostgresTestRunner = runPostgresTestRunner,
): Promise<{
  integrationProof: DisposablePostgresContainerProof;
  rehearsalProof: DisposablePostgresContainerProof;
  integrationIdentity: VerifiedPostgresDatabase;
  rehearsalIdentity: VerifiedPostgresDatabase;
}> {
  return preflightDisposablePostgresTargets(
    integration,
    rehearsal,
    async (target, proof, requireEmpty) => {
      const kind = proof.runId === integration.runId ? "integration" : "rehearsal";
      const result = await executeRunner(
        target,
        proof,
        kind,
        "preflight",
        workspace,
        requireEmpty,
        adapter,
      );
      if (result.exitCode !== 0) {
        throw new Error(`PostgreSQL ${kind} target preflight failed with exit code ${result.exitCode}`);
      }
      const marker = result.stdout
        .split(/\r?\n/)
        .find((line) => line.startsWith("VERIFIED_POSTGRES_DATABASE="));
      if (!marker) {
        throw new Error(`PostgreSQL ${kind} runner did not return a verified database identity`);
      }
      try {
        return JSON.parse(marker.slice("VERIFIED_POSTGRES_DATABASE=".length)) as VerifiedPostgresDatabase;
      } catch {
        throw new Error(`PostgreSQL ${kind} runner returned malformed database identity evidence`);
      }
    },
    options,
    (target, containerId, runId) => adapter.inspectTarget(target, containerId, runId),
  );
}

export function assertPostgresTargetEnvironmentName(
  target: DisposablePostgresTarget,
  proof: DisposablePostgresContainerProof,
): void {
  if (
    target.hostname !== proof.networkAlias ||
    target.port !== proof.databasePort ||
    proof.networkId.length === 0 ||
    !proof.containerAddresses.length
  ) {
    throw new Error("PostgreSQL target does not match its host-attested internal network identity");
  }
}

export function removePostgresRunnerWorkspace(workspace: DisposablePostgresRunnerWorkspace): void {
  workspace.cleanup();
}

export function isRunnerSourceRootSafe(sourceRoot: string): boolean {
  return isAbsolute(sourceRoot) &&
    sourceRoot.startsWith(join(tmpdir(), "cyberconnect-postgres-runner-")) &&
    !sourceRoot.includes("..");
}

