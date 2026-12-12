import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import {
  chmodSync,
  closeSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  renameSync,
  writeFileSync,
  type Stats,
} from "node:fs";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { isAbsolute, resolve, sep } from "node:path";
import {
  APPROVED_POSTGRES_IMAGE_DIGEST,
  APPROVED_POSTGRES_RUNNER_IMAGE,
  APPROVED_POSTGRES_RUNNER_IMAGE_DIGEST,
  assertApprovedPostgresRunnerImage,
  assertCreatedDisposablePostgresContainer,
  assertLocalDockerEndpoint,
  assertPostgresContainerEnvironment,
  parsePostgresDataDirectory,
  type DisposablePostgresTarget,
  type DockerContainerInspection,
  type DockerImageInspection,
  type DockerNetworkInspection,
  type DockerVolumeInspection,
} from "../server/postgres-test-safety";

const dockerTimeoutMs = 10_000;
const dockerMaxBufferBytes = 1024 * 1024;
const postgresDataDirectory = "/var/lib/postgresql/18/docker";
const postgresVolumeDirectory = "/var/lib/postgresql";
const postgresEntrypoint = ["docker-entrypoint.sh"];
const postgresCommand = ["postgres"];
const expectedPostgresDigest = APPROVED_POSTGRES_IMAGE_DIGEST;
const expectedNodeDigest = APPROVED_POSTGRES_RUNNER_IMAGE_DIGEST;
const postgresImageReference =
  `docker.io/library/postgres@sha256:${expectedPostgresDigest}`;
const nodeImageReference = APPROVED_POSTGRES_RUNNER_IMAGE;
const postgresImageReferences = new Set([
  postgresImageReference,
  `postgres@sha256:${expectedPostgresDigest}`,
]);
const nodeImageReferences = new Set([
  nodeImageReference,
  `node@sha256:${expectedNodeDigest}`,
]);
const dockerFormatJson = "{{json .}}";
const dockerContextNamePattern = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/;
const resourceNamePattern = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/;
const requiredEnvironmentVariables = [
  "CYBERCONNECT_PG_TEST_DATABASE_URL",
  "CYBERCONNECT_PG_TEST_CONTAINER_ID",
  "CYBERCONNECT_PG_TEST_RUN_ID",
  "CYBERCONNECT_PG_MIGRATION_DATABASE_URL",
  "CYBERCONNECT_PG_MIGRATION_CONTAINER_ID",
  "CYBERCONNECT_PG_MIGRATION_RUN_ID",
] as const;
const ownershipLabelPrefix = "com.cyberconnect.disposable-postgres";

declare const runIdBrand: unique symbol;
declare const containerIdBrand: unique symbol;
declare const networkIdBrand: unique symbol;
declare const volumeNameBrand: unique symbol;
declare const containerNameBrand: unique symbol;
declare const networkNameBrand: unique symbol;

export type ProvisionerRunId = string & { readonly [runIdBrand]: true };
export type DockerContainerId = string & { readonly [containerIdBrand]: true };
export type DockerNetworkId = string & { readonly [networkIdBrand]: true };
export type DockerVolumeName = string & { readonly [volumeNameBrand]: true };
export type DockerContainerName = string & { readonly [containerNameBrand]: true };
export type DockerNetworkName = string & { readonly [networkNameBrand]: true };

export interface DockerExecutionOptions {
  readonly encoding: "utf8";
  readonly shell: false;
  readonly timeoutMs: number;
  readonly maxBufferBytes: number;
  readonly env: NodeJS.ProcessEnv;
}

export interface DockerExecutionResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly timedOut?: boolean;
  readonly outputLimitExceeded?: boolean;
}

export type DockerCommandExecutor = (
  executable: string,
  args: readonly string[],
  options: DockerExecutionOptions,
) => Promise<DockerExecutionResult>;

export class DockerCommandError extends Error {
  constructor(
    readonly exitCode: number,
    readonly reason: "command" | "timeout" | "output-limit",
  ) {
    super(reason === "timeout"
      ? "Docker command timed out"
      : reason === "output-limit"
        ? "Docker command exceeded its output limit"
        : "Docker command failed");
    this.name = "DockerCommandError";
  }
}

export interface DockerReadOnlyAdapter {
  activeContext(): Promise<string>;
  inspectContext(contextName: string): Promise<unknown>;
  inspectDaemon(): Promise<unknown>;
  inspectImage(reference: string): Promise<DockerImageInspection | null>;
  listContainerNames(): Promise<string[]>;
  listVolumeNames(): Promise<string[]>;
  listNetworkNames(): Promise<string[]>;
}

export interface DockerProvisioningAdapter extends DockerReadOnlyAdapter {
  createNetwork(target: PlannedPostgresTarget): Promise<string>;
  inspectNetwork(identity: string): Promise<DockerNetworkInspection>;
  createVolume(target: PlannedPostgresTarget): Promise<string>;
  inspectVolume(name: DockerVolumeName): Promise<DockerVolumeInspection>;
  createContainer(target: PlannedPostgresTarget): Promise<string>;
  inspectContainer(
    identity: DockerContainerId | DockerContainerName,
  ): Promise<DockerContainerInspection>;
  listContainersUsingVolume(name: DockerVolumeName): Promise<string[]>;
}

function isDockerProvisioningAdapter(
  adapter: DockerReadOnlyAdapter,
): adapter is DockerProvisioningAdapter {
  return "createNetwork" in adapter &&
    typeof adapter.createNetwork === "function" &&
    "inspectNetwork" in adapter &&
    typeof adapter.inspectNetwork === "function" &&
    "createVolume" in adapter &&
    typeof adapter.createVolume === "function" &&
    "inspectVolume" in adapter &&
    typeof adapter.inspectVolume === "function" &&
    "createContainer" in adapter &&
    typeof adapter.createContainer === "function" &&
    "inspectContainer" in adapter &&
    typeof adapter.inspectContainer === "function" &&
    "listContainersUsingVolume" in adapter &&
    typeof adapter.listContainersUsingVolume === "function";
}

export interface DockerDaemonReport {
  suitable: boolean;
  activeContext: string | null;
  endpoint: string | null;
  daemonId: string | null;
  serverVersion: string | null;
  operatingSystem: string | null;
  operatingSystemType: string | null;
  architecture: string | null;
  reason?: string;
}

export interface PostgresContainerLabels {
  readonly "com.cyberconnect.disposable-postgres": "true";
  readonly "com.cyberconnect.disposable-postgres.run-id": ProvisionerRunId;
  readonly "com.cyberconnect.disposable-postgres.volume-name": DockerVolumeName;
  readonly "com.cyberconnect.disposable-postgres.network-alias": string;
  readonly "com.cyberconnect.disposable-postgres.managed-by": "cyberconnect-test-provisioner";
}

export interface PostgresVolumeLabels {
  readonly "com.cyberconnect.disposable-postgres": "true";
  readonly "com.cyberconnect.disposable-postgres.run-id": ProvisionerRunId;
  readonly "com.cyberconnect.disposable-postgres.purpose": "postgres-data";
  readonly "com.cyberconnect.disposable-postgres.managed-by": "cyberconnect-test-provisioner";
}

export interface PostgresNetworkLabels {
  readonly "com.cyberconnect.disposable-postgres": "true";
  readonly "com.cyberconnect.disposable-postgres.run-id": ProvisionerRunId;
  readonly "com.cyberconnect.disposable-postgres.purpose": "postgres-network";
  readonly "com.cyberconnect.disposable-postgres.managed-by": "cyberconnect-test-provisioner";
}

export type PostgresTargetPurpose = "integration" | "rehearsal";

export interface PlannedPostgresTarget {
  readonly purpose: PostgresTargetPurpose;
  readonly runId: ProvisionerRunId;
  readonly containerName: DockerContainerName;
  readonly volumeName: DockerVolumeName;
  readonly networkName: DockerNetworkName;
  readonly networkAlias: string;
  readonly containerLabels: PostgresContainerLabels;
  readonly volumeLabels: PostgresVolumeLabels;
  readonly networkLabels: PostgresNetworkLabels;
}

export interface SecretStateReference {
  readonly provider: "private-file" | "external-secret-store";
  readonly referenceId: string;
}

export interface ProvisionerTargetManifest {
  readonly purpose: PostgresTargetPurpose;
  readonly runId: ProvisionerRunId;
  readonly containerName: DockerContainerName;
  readonly containerId?: DockerContainerId;
  readonly volumeName: DockerVolumeName;
  readonly volumeCreatedAt?: string;
  readonly networkName: DockerNetworkName;
  readonly networkAlias: string;
  readonly networkId?: DockerNetworkId;
  readonly networkCreatedAt?: string;
  readonly containerCreatedAt?: string;
  readonly labels: PostgresContainerLabels;
  readonly volumeLabels: PostgresVolumeLabels;
  readonly networkLabels: PostgresNetworkLabels;
}

export type ProvisioningStage =
  | "network-create"
  | "network-attestation"
  | "volume-create"
  | "volume-attestation"
  | "container-create"
  | "container-attestation"
  | "manifest-finalize";

export interface PendingProvisioningResource {
  readonly purpose: PostgresTargetPurpose;
  readonly kind: "network" | "volume" | "container" | "manifest";
  readonly name: string;
}

export interface NonSecretProvisionerManifest {
  readonly schemaVersion: 2;
  readonly status: "creating" | "complete" | "partial";
  readonly updatedAt: string;
  readonly daemonId: string;
  readonly operatorConfirmedExclusiveDaemonControl: true;
  readonly postgresImageReference: string;
  readonly currentStage?: ProvisioningStage;
  readonly failureStage?: ProvisioningStage;
  readonly pendingResource?: PendingProvisioningResource;
  readonly uncertain?: true;
  readonly targets: readonly [
    ProvisionerTargetManifest,
    ProvisionerTargetManifest,
  ];
}

export interface ResourceInventory {
  readonly containerNames: readonly string[];
  readonly volumeNames: readonly string[];
  readonly networkNames: readonly string[];
}

export interface ResourceCollision {
  readonly kind: "container" | "volume" | "network";
  readonly name: string;
}

export type ImageVerificationStatus =
  | "verified"
  | "missing"
  | "invalid"
  | "unavailable"
  | "not-checked";

export interface ImageVerification {
  readonly reference: string;
  readonly status: ImageVerificationStatus;
  readonly detail?: string;
}

export interface ProvisioningPlanReport {
  readonly command: "plan";
  readonly readOnly: true;
  readonly daemon: DockerDaemonReport;
  readonly images: readonly ImageVerification[];
  readonly targets: readonly PlannedPostgresTarget[];
  readonly collisions: readonly ResourceCollision[];
  readonly requiredEnvironmentVariables: typeof requiredEnvironmentVariables;
  readonly operatorApprovals: {
    readonly exclusiveDaemonControlConfirmed: boolean;
    readonly bootstrapPasswordFileCompatibilityConfirmed: boolean;
    readonly resourceCreationAuthorizationRequired: true;
    readonly imagePullAuthorizationRequired: true;
  };
  readonly outstandingApprovals: readonly string[];
  readonly environmentReadyForProvisioning: boolean;
  readonly resourceOperationsImplemented: true;
}

export interface ImageVerificationReport {
  readonly command: "images verify";
  readonly readOnly: true;
  readonly daemon: DockerDaemonReport;
  readonly images: readonly ImageVerification[];
  readonly allImagesVerified: boolean;
}

export interface ProvisionerCliOptions {
  readonly docker?: DockerReadOnlyAdapter;
  readonly environment?: NodeJS.ProcessEnv;
  readonly runIdFactory?: () => string;
  readonly writeOutput?: (output: string) => void;
  readonly writeError?: (output: string) => void;
}

export function parseProvisionerRunId(value: string): ProvisionerRunId {
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value)) {
    throw new Error("Provisioner run ID must be a UUIDv4");
  }
  return value.toLowerCase() as ProvisionerRunId;
}

export function parseDockerContainerId(value: string): DockerContainerId {
  if (!/^[a-f0-9]{64}$/i.test(value)) {
    throw new Error("Docker container ID must be a full 64-character ID");
  }
  return value.toLowerCase() as DockerContainerId;
}

export function parseDockerNetworkId(value: string): DockerNetworkId {
  if (!/^[a-f0-9]{64}$/i.test(value)) {
    throw new Error("Docker network ID must be a full 64-character ID");
  }
  return value.toLowerCase() as DockerNetworkId;
}

export function parseDockerContainerName(value: string): DockerContainerName {
  const prefix = "cyberconnect-postgres-db-";
  if (!resourceNamePattern.test(value) || !value.startsWith(prefix)) {
    throw new Error("Docker container name is invalid");
  }
  const runId = parseProvisionerRunId(value.slice(prefix.length));
  if (value !== `${prefix}${runId}`) {
    throw new Error("Docker container name is invalid");
  }
  return value as DockerContainerName;
}

export function parseDockerNetworkName(value: string): DockerNetworkName {
  const prefix = "cyberconnect-postgres-net-";
  if (!resourceNamePattern.test(value) || !value.startsWith(prefix)) {
    throw new Error("Docker network name is invalid");
  }
  const runId = parseProvisionerRunId(value.slice(prefix.length));
  if (value !== `${prefix}${runId}`) {
    throw new Error("Docker network name is invalid");
  }
  return value as DockerNetworkName;
}

export function parseDockerVolumeName(value: string): DockerVolumeName {
  const prefix = "cyberconnect-postgres-";
  if (!resourceNamePattern.test(value) || !value.startsWith(prefix)) {
    throw new Error("Docker volume name is invalid");
  }
  const runId = parseProvisionerRunId(value.slice(prefix.length));
  if (value !== `${prefix}${runId}`) {
    throw new Error("Docker volume name is invalid");
  }
  return value as DockerVolumeName;
}

export function assertDistinctRunIds(
  first: ProvisionerRunId,
  second: ProvisionerRunId,
): void {
  if (first === second) {
    throw new Error("Integration and rehearsal run IDs must be different");
  }
}

export function makePlannedPostgresTargets(
  runIdValues: readonly [string, string],
): readonly [PlannedPostgresTarget, PlannedPostgresTarget] {
  const integrationRunId = parseProvisionerRunId(runIdValues[0]);
  const rehearsalRunId = parseProvisionerRunId(runIdValues[1]);
  assertDistinctRunIds(integrationRunId, rehearsalRunId);
  const targets = [
    createPlannedTarget("integration", integrationRunId),
    createPlannedTarget("rehearsal", rehearsalRunId),
  ] as const;
  return targets;
}

function createPlannedTarget(
  purpose: PostgresTargetPurpose,
  runId: ProvisionerRunId,
): PlannedPostgresTarget {
  const volumeName = parseDockerVolumeName(`cyberconnect-postgres-${runId}`);
  const networkAlias = `cyberconnect-postgres-${runId}`;
  const containerName = parseDockerContainerName(`cyberconnect-postgres-db-${runId}`);
  const networkName = parseDockerNetworkName(`cyberconnect-postgres-net-${runId}`);
  const containerLabels: PostgresContainerLabels = {
    [ownershipLabelPrefix]: "true",
    [`${ownershipLabelPrefix}.run-id`]: runId,
    [`${ownershipLabelPrefix}.volume-name`]: volumeName,
    [`${ownershipLabelPrefix}.network-alias`]: networkAlias,
    [`${ownershipLabelPrefix}.managed-by`]: "cyberconnect-test-provisioner",
  };
  const volumeLabels: PostgresVolumeLabels = {
    [ownershipLabelPrefix]: "true",
    [`${ownershipLabelPrefix}.run-id`]: runId,
    [`${ownershipLabelPrefix}.purpose`]: "postgres-data",
    [`${ownershipLabelPrefix}.managed-by`]: "cyberconnect-test-provisioner",
  };
  const networkLabels: PostgresNetworkLabels = {
    [ownershipLabelPrefix]: "true",
    [`${ownershipLabelPrefix}.run-id`]: runId,
    [`${ownershipLabelPrefix}.purpose`]: "postgres-network",
    [`${ownershipLabelPrefix}.managed-by`]: "cyberconnect-test-provisioner",
  };
  return {
    purpose,
    runId,
    containerName,
    volumeName,
    networkName,
    networkAlias,
    containerLabels,
    volumeLabels,
    networkLabels,
  };
}

function assertExpectedPlannedTarget(target: PlannedPostgresTarget): void {
  if (target.purpose !== "integration" && target.purpose !== "rehearsal") {
    throw new Error("Provisioner target identity is malformed");
  }
  const expected = createPlannedTarget(
    target.purpose,
    parseProvisionerRunId(target.runId),
  );
  if (
    target.containerName !== expected.containerName ||
    target.volumeName !== expected.volumeName ||
    target.networkName !== expected.networkName ||
    target.networkAlias !== expected.networkAlias ||
    !hasExactRecordValues(target.containerLabels, expected.containerLabels) ||
    !hasExactRecordValues(target.volumeLabels, expected.volumeLabels) ||
    !hasExactRecordValues(target.networkLabels, expected.networkLabels)
  ) {
    throw new Error("Provisioner target identity is malformed");
  }
}

export function findResourceNameCollisions(
  targets: readonly PlannedPostgresTarget[],
  inventory: ResourceInventory,
): ResourceCollision[] {
  const collisions: ResourceCollision[] = [];
  for (const target of targets) {
    if (inventory.containerNames.includes(target.containerName)) {
      collisions.push({ kind: "container", name: target.containerName });
    }
    if (inventory.volumeNames.includes(target.volumeName)) {
      collisions.push({ kind: "volume", name: target.volumeName });
    }
    if (inventory.networkNames.includes(target.networkName)) {
      collisions.push({ kind: "network", name: target.networkName });
    }
  }
  return collisions;
}

export function assertValidSecretStateReference(
  reference: SecretStateReference,
): SecretStateReference {
  if (
    (reference.provider !== "private-file" &&
      reference.provider !== "external-secret-store") ||
    !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,255}$/.test(reference.referenceId) ||
    /password|secret|token|credential/i.test(reference.referenceId)
  ) {
    throw new Error("Secret state reference is malformed");
  }
  return reference;
}

function defaultDockerExecutor(
  executable: string,
  args: readonly string[],
  options: DockerExecutionOptions,
): Promise<DockerExecutionResult> {
  return new Promise((resolveExecution) => {
    execFile(executable, [...args], {
      encoding: options.encoding,
      shell: options.shell,
      timeout: options.timeoutMs,
      maxBuffer: options.maxBufferBytes,
      env: options.env,
      windowsHide: true,
    }, (error, stdout) => {
      if (!error) {
        resolveExecution({
          exitCode: 0,
          stdout,
        });
        return;
      }

      const errorCode = error.code;
      resolveExecution({
        exitCode: typeof errorCode === "number"
          ? errorCode
          : errorCode === "ENOENT"
            ? 127
            : 1,
        stdout: "",
        timedOut: error.killed === true || errorCode === "ETIMEDOUT",
        outputLimitExceeded: errorCode === "ENOBUFS",
      });
    });
  });
}

function dockerEnvironment(source: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const environment: NodeJS.ProcessEnv = {
    PATH: source.PATH ?? "",
    HOME: source.HOME ?? "",
  };
  if (source.DOCKER_CONFIG) {
    environment.DOCKER_CONFIG = source.DOCKER_CONFIG;
  }
  if (source.DOCKER_CONTEXT) {
    environment.DOCKER_CONTEXT = source.DOCKER_CONTEXT;
  }
  return environment;
}

export class DockerCommandAdapter implements DockerReadOnlyAdapter {
  constructor(
    private readonly executor: DockerCommandExecutor = defaultDockerExecutor,
    private readonly sourceEnvironment: NodeJS.ProcessEnv = process.env,
  ) {}

  async activeContext(): Promise<string> {
    return (await this.execute(["context", "show"])).trim();
  }

  async inspectContext(contextName: string): Promise<unknown> {
    if (!dockerContextNamePattern.test(contextName)) {
      throw new Error("Docker context name is malformed");
    }
    const output = await this.execute([
      "context",
      "inspect",
      "--format",
      dockerFormatJson,
      contextName,
    ]);
    return parseJson(output, "Docker context response is malformed");
  }

  async inspectDaemon(): Promise<unknown> {
    const output = await this.execute(["info", "--format", dockerFormatJson]);
    return parseJson(output, "Docker daemon response is malformed");
  }

  async inspectImage(reference: string): Promise<DockerImageInspection | null> {
    if (reference !== postgresImageReference && reference !== nodeImageReference) {
      throw new Error("Only the approved digest-pinned images may be inspected");
    }
    let output: string;
    try {
      output = await this.execute([
        "image",
        "inspect",
        reference,
        "--format",
        dockerFormatJson,
      ]);
    } catch (error) {
      if (error instanceof DockerCommandError && error.exitCode === 1 &&
          error.reason === "command") {
        return null;
      }
      throw error;
    }
    return parseDockerImageInspection(output);
  }

  async listContainerNames(): Promise<string[]> {
    return parseDockerNameLines(await this.execute([
      "ps",
      "--all",
      "--format",
      "{{json .Names}}",
    ]));
  }

  async listVolumeNames(): Promise<string[]> {
    return parseDockerNameLines(await this.execute([
      "volume",
      "ls",
      "--format",
      "{{json .Name}}",
    ]));
  }

  async listNetworkNames(): Promise<string[]> {
    return parseDockerNameLines(await this.execute([
      "network",
      "ls",
      "--format",
      "{{json .Name}}",
    ]));
  }

  async createNetwork(target: PlannedPostgresTarget): Promise<string> {
    assertExpectedPlannedTarget(target);
    return (await this.execute([
      "network",
      "create",
      "--driver",
      "bridge",
      "--internal",
      ...labelArguments(target.networkLabels),
      target.networkName,
    ])).trim();
  }

  async inspectNetwork(identity: string): Promise<DockerNetworkInspection> {
    const safeIdentity = /^[a-f0-9]{64}$/i.test(identity)
      ? parseDockerNetworkId(identity)
      : parseDockerNetworkName(identity);
    return parseDockerNetworkInspection(await this.execute([
      "network",
      "inspect",
      "--format",
      dockerFormatJson,
      safeIdentity,
    ]));
  }

  async createVolume(target: PlannedPostgresTarget): Promise<string> {
    assertExpectedPlannedTarget(target);
    return (await this.execute([
      "volume",
      "create",
      "--driver",
      "local",
      ...labelArguments(target.volumeLabels),
      target.volumeName,
    ])).trim();
  }

  async inspectVolume(name: DockerVolumeName): Promise<DockerVolumeInspection> {
    const safeName = parseDockerVolumeName(name);
    return parseDockerVolumeInspection(await this.execute([
      "volume",
      "inspect",
      "--format",
      dockerFormatJson,
      safeName,
    ]));
  }

  async createContainer(target: PlannedPostgresTarget): Promise<string> {
    assertExpectedPlannedTarget(target);
    return (await this.execute([
      "create",
      "--pull",
      "never",
      "--name",
      target.containerName,
      "--network",
      target.networkName,
      "--network-alias",
      target.networkAlias,
      "--restart",
      "no",
      "--mount",
      `type=volume,source=${target.volumeName},target=${postgresVolumeDirectory},volume-nocopy`,
      ...labelArguments(target.containerLabels),
      postgresImageReference,
    ])).trim();
  }

  async inspectContainer(
    identity: DockerContainerId | DockerContainerName,
  ): Promise<DockerContainerInspection> {
    const safeIdentity = /^[a-f0-9]{64}$/i.test(identity)
      ? parseDockerContainerId(identity)
      : parseDockerContainerName(identity);
    return parseDockerContainerInspection(await this.execute([
      "inspect",
      "--type",
      "container",
      "--format",
      dockerFormatJson,
      safeIdentity,
    ]));
  }

  async listContainersUsingVolume(name: DockerVolumeName): Promise<string[]> {
    const safeName = parseDockerVolumeName(name);
    return parseDockerNameLines(await this.execute([
      "ps",
      "--all",
      "--no-trunc",
      "--filter",
      `volume=${safeName}`,
      "--format",
      "{{json .ID}}",
    ]));
  }

  private async execute(args: readonly string[]): Promise<string> {
    const environment = dockerEnvironment(this.sourceEnvironment);
    const result = await this.executor("docker", args, {
      encoding: "utf8",
      shell: false,
      timeoutMs: dockerTimeoutMs,
      maxBufferBytes: dockerMaxBufferBytes,
      env: environment,
    });
    if (result.timedOut) {
      throw new DockerCommandError(result.exitCode, "timeout");
    }
    if (result.outputLimitExceeded ||
        Buffer.byteLength(result.stdout, "utf8") > dockerMaxBufferBytes) {
      throw new DockerCommandError(result.exitCode, "output-limit");
    }
    if (result.exitCode !== 0) {
      throw new DockerCommandError(result.exitCode, "command");
    }
    return result.stdout;
  }
}

function parseDockerNameLines(output: string): string[] {
  if (output.trim() === "") {
    return [];
  }
  return output.split(/\r?\n/).filter((line) => line.length > 0).flatMap((line) => {
    const value = parseJson(line, "Docker resource listing is malformed");
    if (typeof value !== "string") {
      throw new Error("Docker resource listing contains an invalid name");
    }
    return value.split(",").map((name) => {
      const normalized = name.replace(/^\/+/, "");
      if (!resourceNamePattern.test(normalized)) {
        throw new Error("Docker resource listing contains an invalid name");
      }
      return normalized;
    });
  });
}

function parseJson(output: string, errorMessage: string): unknown {
  try {
    return JSON.parse(output) as unknown;
  } catch {
    throw new Error(errorMessage);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseStringArrayOrNull(value: unknown): string[] | null {
  if (value === null) {
    return null;
  }
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) {
    throw new Error("Docker image response is malformed");
  }
  return value;
}

function parseDockerImageInspection(output: string): DockerImageInspection {
  const parsed = parseJson(output, "Docker image response is malformed");
  if (!isRecord(parsed) || !isRecord(parsed.Config)) {
    throw new Error("Docker image response is malformed");
  }
  const config = parsed.Config;
  const volumes = config.Volumes;
  if (volumes !== null && !isRecord(volumes)) {
    throw new Error("Docker image response is malformed");
  }
  const repoDigests = parsed.RepoDigests;
  if (
    repoDigests !== null &&
    (!Array.isArray(repoDigests) || !repoDigests.every((item) => typeof item === "string"))
  ) {
    throw new Error("Docker image response is malformed");
  }
  const id = parsed.Id;
  const os = parsed.Os;
  const architecture = parsed.Architecture;
  if (
    id !== undefined && typeof id !== "string" ||
    os !== undefined && typeof os !== "string" ||
    architecture !== undefined && typeof architecture !== "string"
  ) {
    throw new Error("Docker image response is malformed");
  }
  return {
    Id: id,
    RepoDigests: repoDigests,
    Os: os,
    Architecture: architecture,
    Config: {
      Entrypoint: parseStringArrayOrNull(config.Entrypoint),
      Cmd: parseStringArrayOrNull(config.Cmd),
      Env: parseStringArrayOrNull(config.Env),
      Volumes: volumes,
    },
  };
}

function labelArguments(labels: object): string[] {
  return Object.entries(labels).flatMap(([key, value]) => ["--label", `${key}=${value}`]);
}

function parseDockerObject(output: string, errorMessage: string): Record<string, unknown> {
  const parsed = parseJson(output, errorMessage);
  const object = Array.isArray(parsed)
    ? parsed.length === 1 ? parsed[0] : null
    : parsed;
  if (!isRecord(object)) {
    throw new Error(errorMessage);
  }
  return object;
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return isRecord(value) &&
    Object.values(value).every((item) => typeof item === "string");
}

function parseDockerNetworkInspection(output: string): DockerNetworkInspection {
  const value = parseDockerObject(output, "Docker network inspection is malformed");
  if (
    typeof value.Id !== "string" ||
    typeof value.Name !== "string" ||
    typeof value.Driver !== "string" ||
    typeof value.Scope !== "string" ||
    typeof value.Internal !== "boolean" ||
    value.Labels !== null && !isStringRecord(value.Labels) ||
    value.Containers !== null && !isRecord(value.Containers)
  ) {
    throw new Error("Docker network inspection is malformed");
  }
  return value as unknown as DockerNetworkInspection;
}

function parseDockerVolumeInspection(output: string): DockerVolumeInspection {
  const value = parseDockerObject(output, "Docker volume inspection is malformed");
  if (
    typeof value.Name !== "string" ||
    typeof value.Driver !== "string" ||
    typeof value.Scope !== "string" ||
    typeof value.CreatedAt !== "string" ||
    value.Labels !== null && !isStringRecord(value.Labels) ||
    value.Options !== null && !isStringRecord(value.Options)
  ) {
    throw new Error("Docker volume inspection is malformed");
  }
  return value as unknown as DockerVolumeInspection;
}

function isNullableStringArray(value: unknown): boolean {
  return value === null ||
    Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isNullableRecord(value: unknown): boolean {
  return value === null || isRecord(value);
}

function isNullableRecordArray(value: unknown): boolean {
  return value === null || Array.isArray(value) && value.every(isRecord);
}

function isNullableNetworkMap(value: unknown): boolean {
  return value === null ||
    isRecord(value) &&
      Object.values(value).every((network) =>
        isRecord(network) &&
        typeof network.NetworkID === "string" &&
        typeof network.IPAddress === "string" &&
        (network.Aliases === undefined ||
          network.Aliases === null ||
          Array.isArray(network.Aliases) &&
            network.Aliases.every((alias) => typeof alias === "string"))
      );
}

function isNullablePortMap(value: unknown): boolean {
  return value === null ||
    isRecord(value) &&
      Object.values(value).every((bindings) =>
        bindings === null ||
        Array.isArray(bindings) &&
          bindings.every((binding) =>
            isRecord(binding) &&
            typeof binding.HostIp === "string" &&
            typeof binding.HostPort === "string"
          )
      );
}

function parseDockerContainerInspection(output: string): DockerContainerInspection {
  const value = parseDockerObject(output, "Docker container inspection is malformed");
  const config = value.Config;
  const state = value.State;
  const hostConfig = value.HostConfig;
  const networkSettings = value.NetworkSettings;
  const runtimeMounts = value.Mounts;
  if (
    typeof value.Id !== "string" ||
    typeof value.Image !== "string" ||
    typeof value.Created !== "string" ||
    !isRecord(config) ||
    !isRecord(state) ||
    typeof state.Running !== "boolean" ||
    state.Status !== undefined && typeof state.Status !== "string" ||
    !isRecord(hostConfig) ||
    !isRecord(hostConfig.RestartPolicy) ||
    typeof hostConfig.RestartPolicy.Name !== "string" ||
    typeof hostConfig.Privileged !== "boolean" ||
    typeof hostConfig.NetworkMode !== "string" ||
    !isRecord(networkSettings) ||
    !Array.isArray(runtimeMounts) ||
    !runtimeMounts.every((mount) =>
      isRecord(mount) &&
      typeof mount.Type === "string" &&
      typeof mount.Name === "string" &&
      typeof mount.Destination === "string" &&
      typeof mount.RW === "boolean"
    ) ||
    typeof config.Image !== "string" ||
    !isNullableStringArray(config.Entrypoint) ||
    !isNullableStringArray(config.Cmd) ||
    !isNullableStringArray(config.Env) ||
    !isNullableRecord(config.Labels) ||
    !isNullableRecord(config.Volumes) ||
    !isNullableStringArray(hostConfig.Binds) ||
    !isNullableRecordArray(hostConfig.Mounts) ||
    !isNullableRecordArray(hostConfig.Devices) ||
    hostConfig.DeviceRequests !== undefined &&
      !isNullableRecordArray(hostConfig.DeviceRequests) ||
    hostConfig.DeviceCgroupRules !== undefined &&
      !isNullableStringArray(hostConfig.DeviceCgroupRules) ||
    !isNullableStringArray(hostConfig.CapAdd) ||
    !isNullablePortMap(hostConfig.PortBindings) ||
    !isNullablePortMap(networkSettings.Ports) ||
    !isNullableNetworkMap(networkSettings.Networks)
  ) {
    throw new Error("Docker container inspection is malformed");
  }
  return value as unknown as DockerContainerInspection;
}

function parseDockerContext(
  response: unknown,
  expectedName: string,
): { name: string; endpoint: string } {
  const contextValue = Array.isArray(response)
    ? response.length === 1 ? response[0] : null
    : response;
  if (!isRecord(contextValue) || contextValue.Name !== expectedName) {
    throw new Error("Docker context response is malformed");
  }
  const endpoints = contextValue.Endpoints;
  if (!isRecord(endpoints) || !isRecord(endpoints.docker)) {
    throw new Error("Docker context response is malformed");
  }
  const endpoint = endpoints.docker.Host;
  if (typeof endpoint !== "string" || endpoint.length === 0) {
    throw new Error("Docker context response is malformed");
  }
  return { name: expectedName, endpoint };
}

function isSafeLocalSocketEndpoint(endpoint: string): boolean {
  if (!/^unix:\/\/\/(?!\/)[A-Za-z0-9._/-]{1,256}$/.test(endpoint)) {
    return false;
  }
  const pathSegments = endpoint.slice("unix://".length).split("/");
  return !pathSegments.some((segment) => segment === "." || segment === "..");
}

interface ParsedDaemon {
  readonly daemonId: string;
  readonly serverVersion: string;
  readonly operatingSystem: string;
  readonly operatingSystemType: string;
  readonly architecture: string;
}

function parseDockerDaemon(response: unknown): ParsedDaemon {
  if (!isRecord(response)) {
    throw new Error("Docker daemon response is malformed");
  }
  const daemonId = response.ID;
  const serverVersion = response.ServerVersion;
  const operatingSystem = response.OperatingSystem;
  const operatingSystemType = response.OSType;
  const architecture = response.Architecture;
  if (
    typeof daemonId !== "string" || !/^[A-Za-z0-9._:-]{1,128}$/.test(daemonId) ||
    typeof serverVersion !== "string" || !/^[A-Za-z0-9.+_-]{1,64}$/.test(serverVersion) ||
    typeof operatingSystem !== "string" ||
    !/^[A-Za-z0-9 .()+_-]{1,128}$/.test(operatingSystem) ||
    typeof operatingSystemType !== "string" ||
    typeof architecture !== "string"
  ) {
    throw new Error("Docker daemon response is malformed");
  }
  return {
    daemonId,
    serverVersion,
    operatingSystem,
    operatingSystemType,
    architecture,
  };
}

function hasUnsupportedDockerEnvironmentOverrides(environment: NodeJS.ProcessEnv): boolean {
  return ["DOCKER_HOST", "DOCKER_TLS_VERIFY", "DOCKER_CERT_PATH"].some((key) =>
    Boolean(environment[key])
  );
}

export async function inspectDockerDaemon(
  docker: DockerReadOnlyAdapter,
  environment: NodeJS.ProcessEnv,
): Promise<DockerDaemonReport> {
  let contextName: string | null = null;
  let endpoint: string | null = null;
  if (hasUnsupportedDockerEnvironmentOverrides(environment)) {
    return {
      suitable: false,
      activeContext: null,
      endpoint: null,
      daemonId: null,
      serverVersion: null,
      operatingSystem: null,
      operatingSystemType: null,
      architecture: null,
      reason: "Docker endpoint environment overrides are unsupported",
    };
  }
  try {
    const activeContext = (await docker.activeContext()).trim();
    if (!dockerContextNamePattern.test(activeContext)) {
      throw new Error("Docker context name is malformed");
    }
    contextName = activeContext;
    const context = parseDockerContext(
      await docker.inspectContext(activeContext),
      activeContext,
    );
    assertLocalDockerEndpoint(context.endpoint);
    if (!isSafeLocalSocketEndpoint(context.endpoint)) {
      throw new Error("Docker endpoint must be a local Unix socket");
    }
    endpoint = context.endpoint;
    const daemon = parseDockerDaemon(await docker.inspectDaemon());
    const architecture = daemon.architecture === "x86_64"
      ? "amd64"
      : daemon.architecture;
    const suitable =
      daemon.operatingSystemType === "linux" &&
      architecture === "amd64";
    return {
      suitable,
      activeContext,
      endpoint,
      daemonId: daemon.daemonId,
      serverVersion: daemon.serverVersion,
      operatingSystem: daemon.operatingSystem,
      operatingSystemType: daemon.operatingSystemType,
      architecture,
      ...(suitable ? {} : {
        reason: "Docker daemon must report a Linux amd64 host",
      }),
    };
  } catch (error) {
    const reason = error instanceof Error &&
        (error.message === "PostgreSQL test containers require a local Unix-socket Docker daemon" ||
          error.message === "Docker endpoint must be a local Unix socket")
      ? "Docker endpoint must be a local Unix socket"
      : "Docker daemon inspection failed closed";
    return {
      suitable: false,
      activeContext: contextName,
      endpoint,
      daemonId: null,
      serverVersion: null,
      operatingSystem: null,
      operatingSystemType: null,
      architecture: null,
      reason,
    };
  }
}

function assertPostgresImageConfiguration(image: DockerImageInspection): void {
  if (
    !image.Id ||
    !/^sha256:[a-f0-9]{64}$/i.test(image.Id) ||
    !image.RepoDigests ||
    image.RepoDigests.length !== 1 ||
    !postgresImageReferences.has(image.RepoDigests[0] ?? "") ||
    image.Os !== "linux" ||
    image.Architecture !== "amd64" ||
    !sameArguments(image.Config.Entrypoint, postgresEntrypoint) ||
    !sameArguments(image.Config.Cmd, postgresCommand) ||
    !image.Config.Volumes ||
    Object.keys(image.Config.Volumes).length !== 1 ||
    !Object.prototype.hasOwnProperty.call(image.Config.Volumes, postgresVolumeDirectory)
  ) {
    throw new Error("PostgreSQL image does not match its pinned digest and required configuration");
  }
  assertPostgresContainerEnvironment(image.Config.Env, image.Config.Env);
  if (parsePostgresDataDirectory(image.Config.Env, "Pinned PostgreSQL image") !==
      postgresDataDirectory) {
    throw new Error("PostgreSQL image has an unexpected PGDATA configuration");
  }
}

function sameArguments(actual: string[] | null, expected: readonly string[]): boolean {
  return actual !== null &&
    actual.length === expected.length &&
    actual.every((value, index) => value === expected[index]);
}

export function verifyPostgresImage(image: DockerImageInspection): void {
  assertPostgresImageConfiguration(image);
}

export function verifyNodeRunnerImage(image: DockerImageInspection): void {
  try {
    assertApprovedPostgresRunnerImage(image);
  } catch {
    throw new Error("Node runner image does not match its pinned digest and required configuration");
  }
  if (image.Config.Volumes && Object.keys(image.Config.Volumes).length !== 0) {
    throw new Error("Node runner image has an unexpected volume configuration");
  }
}

async function verifyImages(docker: DockerReadOnlyAdapter): Promise<ImageVerification[]> {
  return Promise.all([
    verifyImage(docker, postgresImageReference, verifyPostgresImage),
    verifyImage(docker, nodeImageReference, verifyNodeRunnerImage),
  ]);
}

async function verifyImage(
  docker: DockerReadOnlyAdapter,
  reference: string,
  validate: (image: DockerImageInspection) => void,
): Promise<ImageVerification> {
  try {
    const image = await docker.inspectImage(reference);
    if (!image) {
      return {
        reference,
        status: "missing",
        detail: "Exact digest-pinned image is not available locally; no pull was attempted",
      };
    }
    try {
      validate(image);
    } catch {
      return {
        reference,
        status: "invalid",
        detail: "Local image inspection does not match the approved digest and configuration",
      };
    }
    return { reference, status: "verified" };
  } catch {
    return {
      reference,
      status: "unavailable",
      detail: "Image inspection failed; no pull was attempted",
    };
  }
}

async function inspectInventory(docker: DockerReadOnlyAdapter): Promise<ResourceInventory> {
  const [containerNames, volumeNames, networkNames] = await Promise.all([
    docker.listContainerNames(),
    docker.listVolumeNames(),
    docker.listNetworkNames(),
  ]);
  return {
    containerNames: validateResourceNames(containerNames),
    volumeNames: validateResourceNames(volumeNames),
    networkNames: validateResourceNames(networkNames),
  };
}

function validateResourceNames(names: readonly string[]): string[] {
  if (!Array.isArray(names) || names.some((name) => !resourceNamePattern.test(name))) {
    throw new Error("Docker resource inventory is malformed");
  }
  return [...names];
}

export async function createProvisioningPlan(
  docker: DockerReadOnlyAdapter,
  options: {
    readonly environment: NodeJS.ProcessEnv;
    readonly runIds: readonly [string, string];
    readonly exclusiveDaemonControlConfirmed: boolean;
    readonly bootstrapPasswordFileCompatibilityConfirmed: boolean;
  },
): Promise<ProvisioningPlanReport> {
  const targets = makePlannedPostgresTargets(options.runIds);
  const daemon = await inspectDockerDaemon(docker, options.environment);
  let images: ImageVerification[];
  let collisions: ResourceCollision[];
  if (!daemon.suitable) {
    images = [
      { reference: postgresImageReference, status: "not-checked" },
      { reference: nodeImageReference, status: "not-checked" },
    ];
    collisions = [];
  } else {
    try {
      const [verifiedImages, inventory] = await Promise.all([
        verifyImages(docker),
        inspectInventory(docker),
      ]);
      images = verifiedImages;
      collisions = findResourceNameCollisions(targets, inventory);
    } catch {
      images = [
        { reference: postgresImageReference, status: "unavailable" },
        { reference: nodeImageReference, status: "unavailable" },
      ];
      collisions = [];
    }
  }

  const outstandingApprovals: string[] = [];
  if (!options.exclusiveDaemonControlConfirmed) {
    outstandingApprovals.push(
      "Operator must confirm exclusive control of the Docker daemon; a local socket is not proof",
    );
  }
  if (!options.bootstrapPasswordFileCompatibilityConfirmed) {
    outstandingApprovals.push(
      "POSTGRES_PASSWORD_FILE compatibility must be verified against the exact pinned PostgreSQL image",
    );
  }
  if (images.some((image) => image.status !== "verified")) {
    outstandingApprovals.push("Both exact digest-pinned images must be available and verified locally");
  }
  if (collisions.length > 0) {
    outstandingApprovals.push("Proposed resource names collide with existing Docker resources");
  }
  outstandingApprovals.push(
    "This read-only plan does not authorize resource creation; the create command requires separate operator confirmation",
  );

  const environmentReadyForProvisioning =
    daemon.suitable &&
    options.exclusiveDaemonControlConfirmed &&
    options.bootstrapPasswordFileCompatibilityConfirmed &&
    images.every((image) => image.status === "verified") &&
    collisions.length === 0;
  return {
    command: "plan",
    readOnly: true,
    daemon,
    images,
    targets,
    collisions,
    requiredEnvironmentVariables,
    operatorApprovals: {
      exclusiveDaemonControlConfirmed: options.exclusiveDaemonControlConfirmed,
      bootstrapPasswordFileCompatibilityConfirmed:
        options.bootstrapPasswordFileCompatibilityConfirmed,
      resourceCreationAuthorizationRequired: true,
      imagePullAuthorizationRequired: true,
    },
    outstandingApprovals,
    environmentReadyForProvisioning,
    resourceOperationsImplemented: true,
  };
}

export async function verifyImagesReadOnly(
  docker: DockerReadOnlyAdapter,
  environment: NodeJS.ProcessEnv,
): Promise<ImageVerificationReport> {
  const daemon = await inspectDockerDaemon(docker, environment);
  const images = daemon.suitable
    ? await verifyImages(docker)
    : [
      { reference: postgresImageReference, status: "not-checked" as const },
      { reference: nodeImageReference, status: "not-checked" as const },
    ];
  return {
    command: "images verify",
    readOnly: true,
    daemon,
    images,
    allImagesVerified: daemon.suitable && images.every((image) => image.status === "verified"),
  };
}

const provisioningStages = new Set<ProvisioningStage>([
  "network-create",
  "network-attestation",
  "volume-create",
  "volume-attestation",
  "container-create",
  "container-attestation",
  "manifest-finalize",
]);
const provisionerManifestName = "manifest.json";
const postgresNetworkPort = 5432;

export interface ProvisioningCreateOptions {
  readonly environment: NodeJS.ProcessEnv;
  readonly stateDirectory: string;
  readonly runIds: readonly [string, string];
  readonly manifestWriteObserver?: (manifest: NonSecretProvisionerManifest) => void;
}

export interface ProvisioningCreateReport {
  readonly command: "create";
  readonly status: "complete";
  readonly daemonId: string;
  readonly manifestPath: string;
  readonly manifest: NonSecretProvisionerManifest;
}

export class ProvisioningOperationError extends Error {
  constructor(
    readonly stage: ProvisioningStage,
    readonly manifestPath: string,
    readonly manifest: NonSecretProvisionerManifest,
  ) {
    super("PostgreSQL resource creation failed closed; created resources were not removed");
    this.name = "ProvisioningOperationError";
  }
}

function hasExactRecordValues(
  actual: object | null | undefined,
  expected: object,
): boolean {
  if (actual === null || actual === undefined) {
    return false;
  }
  const actualEntries = new Map(Object.entries(actual));
  return actualEntries.size === Object.keys(expected).length &&
    Object.entries(expected).every(([key, value]) => actualEntries.get(key) === value);
}

function isValidManifestTimestamp(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value;
}

function hasOnlyKeys(
  value: Record<string, unknown>,
  required: readonly string[],
  optional: readonly string[] = [],
): boolean {
  const allowed = new Set([...required, ...optional]);
  return required.every((key) => Object.hasOwn(value, key)) &&
    Object.keys(value).every((key) => allowed.has(key));
}

export function parseProvisionerManifest(value: unknown): NonSecretProvisionerManifest {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(
      value,
      [
        "schemaVersion",
        "status",
        "updatedAt",
        "daemonId",
        "operatorConfirmedExclusiveDaemonControl",
        "postgresImageReference",
        "targets",
      ],
      ["currentStage", "failureStage", "pendingResource", "uncertain"],
    ) ||
    value.schemaVersion !== 2 ||
    value.status !== "creating" && value.status !== "complete" && value.status !== "partial" ||
    !isValidManifestTimestamp(value.updatedAt) ||
    typeof value.daemonId !== "string" ||
    !/^[A-Za-z0-9._:-]{1,128}$/.test(value.daemonId) ||
    value.operatorConfirmedExclusiveDaemonControl !== true ||
    value.postgresImageReference !== postgresImageReference ||
    !Array.isArray(value.targets) ||
    value.targets.length !== 2
  ) {
    throw new Error("Provisioner ownership manifest is malformed");
  }
  if (
    value.currentStage !== undefined &&
    !provisioningStages.has(value.currentStage as ProvisioningStage) ||
    value.failureStage !== undefined &&
    !provisioningStages.has(value.failureStage as ProvisioningStage)
  ) {
    throw new Error("Provisioner ownership manifest is malformed");
  }
  if (value.status === "partial" && value.failureStage === undefined) {
    throw new Error("Provisioner ownership manifest is malformed");
  }
  if (value.uncertain !== undefined && value.uncertain !== true) {
    throw new Error("Provisioner ownership manifest is malformed");
  }
  if (
    value.status === "partial" &&
      (value.currentStage === undefined || value.pendingResource === undefined) ||
    value.status === "complete" &&
      (value.currentStage !== undefined ||
        value.failureStage !== undefined ||
        value.pendingResource !== undefined)
  ) {
    throw new Error("Provisioner ownership manifest is malformed");
  }

  const parsedTargets = value.targets.map((targetValue, index) => {
    if (!isRecord(targetValue)) {
      throw new Error("Provisioner ownership manifest is malformed");
    }
    const requiredKeys = [
      "purpose",
      "runId",
      "containerName",
      "volumeName",
      "networkName",
      "networkAlias",
      "labels",
      "volumeLabels",
      "networkLabels",
    ];
    const optionalKeys = [
      "containerId",
      "volumeCreatedAt",
      "networkId",
      "networkCreatedAt",
      "containerCreatedAt",
    ];
    if (!hasOnlyKeys(targetValue, requiredKeys, optionalKeys)) {
      throw new Error("Provisioner ownership manifest is malformed");
    }
    const expectedPurpose = index === 0 ? "integration" : "rehearsal";
    if (targetValue.purpose !== expectedPurpose || typeof targetValue.runId !== "string") {
      throw new Error("Provisioner ownership manifest is malformed");
    }
    const target = createPlannedTarget(
      expectedPurpose,
      parseProvisionerRunId(targetValue.runId),
    );
    if (
      targetValue.containerName !== target.containerName ||
      targetValue.volumeName !== target.volumeName ||
      targetValue.networkName !== target.networkName ||
      targetValue.networkAlias !== target.networkAlias ||
      !isStringRecord(targetValue.labels) ||
      !hasExactRecordValues(targetValue.labels, target.containerLabels) ||
      !isStringRecord(targetValue.volumeLabels) ||
      !hasExactRecordValues(targetValue.volumeLabels, target.volumeLabels) ||
      !isStringRecord(targetValue.networkLabels) ||
      !hasExactRecordValues(targetValue.networkLabels, target.networkLabels)
    ) {
      throw new Error("Provisioner ownership manifest is malformed");
    }
    if (
      targetValue.containerId !== undefined &&
        (typeof targetValue.containerId !== "string" ||
          parseDockerContainerId(targetValue.containerId) !== targetValue.containerId) ||
      targetValue.networkId !== undefined &&
        (typeof targetValue.networkId !== "string" ||
          parseDockerNetworkId(targetValue.networkId) !== targetValue.networkId) ||
      targetValue.volumeCreatedAt !== undefined &&
        !isValidManifestTimestamp(targetValue.volumeCreatedAt) ||
      targetValue.networkCreatedAt !== undefined &&
        !isValidManifestTimestamp(targetValue.networkCreatedAt) ||
      targetValue.containerCreatedAt !== undefined &&
        !isValidManifestTimestamp(targetValue.containerCreatedAt)
    ) {
      throw new Error("Provisioner ownership manifest is malformed");
    }
    return targetValue as unknown as ProvisionerTargetManifest;
  });
  if (parsedTargets[0]?.runId === parsedTargets[1]?.runId) {
    throw new Error("Provisioner ownership manifest contains duplicate run IDs");
  }
  if (
    value.status === "complete" &&
    parsedTargets.some((target) =>
      target.networkId === undefined ||
      target.networkCreatedAt === undefined ||
      target.volumeCreatedAt === undefined ||
      target.containerId === undefined ||
      target.containerCreatedAt === undefined
    )
  ) {
    throw new Error("Provisioner ownership manifest is incomplete");
  }

  let pendingResource: PendingProvisioningResource | undefined;
  if (value.pendingResource !== undefined) {
    const pending = value.pendingResource;
    if (
      !isRecord(pending) ||
      !hasOnlyKeys(pending, ["purpose", "kind", "name"]) ||
      (pending.purpose !== "integration" && pending.purpose !== "rehearsal") ||
      (pending.kind !== "network" &&
        pending.kind !== "volume" &&
        pending.kind !== "container" &&
        pending.kind !== "manifest") ||
      typeof pending.name !== "string" ||
      !resourceNamePattern.test(pending.name)
    ) {
      throw new Error("Provisioner ownership manifest is malformed");
    }
    pendingResource = pending as unknown as PendingProvisioningResource;
  }

  return {
    schemaVersion: 2,
    status: value.status,
    updatedAt: value.updatedAt,
    daemonId: value.daemonId,
    operatorConfirmedExclusiveDaemonControl: true,
    postgresImageReference,
    ...(value.currentStage === undefined
      ? {}
      : { currentStage: value.currentStage as ProvisioningStage }),
    ...(value.failureStage === undefined
      ? {}
      : { failureStage: value.failureStage as ProvisioningStage }),
    ...(pendingResource === undefined ? {} : { pendingResource }),
    ...(value.uncertain === undefined ? {} : { uncertain: true }),
    targets: parsedTargets as unknown as NonSecretProvisionerManifest["targets"],
  };
}

export function parseProvisionerManifestText(text: string): NonSecretProvisionerManifest {
  if (Buffer.byteLength(text, "utf8") > dockerMaxBufferBytes) {
    throw new Error("Provisioner ownership manifest exceeds its size limit");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    throw new Error("Provisioner ownership manifest is malformed");
  }
  const manifest = parseProvisionerManifest(parsed);
  if (text !== `${JSON.stringify(manifest, null, 2)}\n`) {
    throw new Error("Provisioner ownership manifest is not in canonical format");
  }
  return manifest;
}

function lstatOrNull(path: string): Stats | null {
  try {
    return lstatSync(path, { bigint: false });
  } catch (error) {
    if (isRecord(error) && error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

function ensurePrivateStateDirectory(path: string): string {
  if (!isAbsolute(path) || path.includes("\0") || path.split(sep).includes("..")) {
    throw new Error("Provisioner state directory must be an absolute safe path");
  }
  const absolutePath = resolve(path);
  if (absolutePath === sep) {
    throw new Error("Provisioner state directory cannot be the filesystem root");
  }
  let current: string = sep;
  for (const component of absolutePath.split(sep).filter(Boolean)) {
    current = current === sep ? `${current}${component}` : `${current}${sep}${component}`;
    let stat = lstatOrNull(current);
    if (stat === null) {
      mkdirSync(current, { mode: 0o700 });
      stat = lstatSync(current);
    }
    if (!stat) {
      throw new Error("Provisioner state directory path could not be inspected");
    }
    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      throw new Error("Provisioner state directory path contains an unsafe component");
    }
  }
  const existingFinalStat = lstatSync(absolutePath);
  if (
    existingFinalStat.isSymbolicLink() ||
    !existingFinalStat.isDirectory() ||
    typeof process.getuid === "function" && existingFinalStat.uid !== process.getuid()
  ) {
    throw new Error("Provisioner state directory must be owned by this user");
  }
  chmodSync(absolutePath, 0o700);
  const finalStat = lstatSync(absolutePath);
  if (
    finalStat.isSymbolicLink() ||
    !finalStat.isDirectory() ||
    (finalStat.mode & 0o777) !== 0o700 ||
    typeof process.getuid === "function" && finalStat.uid !== process.getuid()
  ) {
    throw new Error("Provisioner state directory must be owned by this user with mode 0700");
  }
  return absolutePath;
}

class ProvisionerManifestStore {
  readonly manifestPath: string;
  private initialized = false;

  constructor(
    private readonly stateDirectory: string,
    private readonly manifestWriteObserver?: (
      manifest: NonSecretProvisionerManifest,
    ) => void,
  ) {
    this.manifestPath = resolve(stateDirectory, provisionerManifestName);
  }

  initialize(manifest: NonSecretProvisionerManifest): void {
    if (lstatOrNull(this.manifestPath) !== null) {
      throw new Error("Provisioner state directory already contains a manifest");
    }
    this.manifestWriteObserver?.(manifest);
    this.writeAtomic(manifest);
    this.initialized = true;
  }

  write(manifest: NonSecretProvisionerManifest): void {
    if (!this.initialized) {
      throw new Error("Provisioner ownership manifest has not been initialized");
    }
    const current = lstatOrNull(this.manifestPath);
    if (
      current === null ||
      current.isSymbolicLink() ||
      !current.isFile() ||
      current.nlink !== 1 ||
      (current.mode & 0o777) !== 0o600
    ) {
      throw new Error("Provisioner ownership manifest path is unsafe");
    }
    this.manifestWriteObserver?.(manifest);
    this.writeAtomic(manifest);
  }

  private writeAtomic(manifest: NonSecretProvisionerManifest): void {
    const validatedManifest = parseProvisionerManifest(manifest);
    const directoryStat = lstatSync(this.stateDirectory);
    if (
      directoryStat.isSymbolicLink() ||
      !directoryStat.isDirectory() ||
      (directoryStat.mode & 0o777) !== 0o700
    ) {
      throw new Error("Provisioner state directory is unsafe");
    }
    const temporaryPath = `${this.manifestPath}.tmp-${randomUUID()}`;
    let fileDescriptor: number | undefined;
    try {
      fileDescriptor = openSync(temporaryPath, "wx", 0o600);
      chmodSync(temporaryPath, 0o600);
      writeFileSync(
        fileDescriptor,
        `${JSON.stringify(validatedManifest, null, 2)}\n`,
        "utf8",
      );
      fsyncSync(fileDescriptor);
      closeSync(fileDescriptor);
      fileDescriptor = undefined;
      renameSync(temporaryPath, this.manifestPath);
      const directoryDescriptor = openSync(this.stateDirectory, "r");
      try {
        fsyncSync(directoryDescriptor);
      } finally {
        closeSync(directoryDescriptor);
      }
    } finally {
      if (fileDescriptor !== undefined) {
        closeSync(fileDescriptor);
      }
    }
  }
}

function initialOwnershipManifest(
  targets: readonly [PlannedPostgresTarget, PlannedPostgresTarget],
  daemonId: string,
): NonSecretProvisionerManifest {
  const manifestTargets = targets.map((target): ProvisionerTargetManifest => ({
    purpose: target.purpose,
    runId: target.runId,
    containerName: target.containerName,
    volumeName: target.volumeName,
    networkName: target.networkName,
    networkAlias: target.networkAlias,
    labels: target.containerLabels,
    volumeLabels: target.volumeLabels,
    networkLabels: target.networkLabels,
  })) as unknown as NonSecretProvisionerManifest["targets"];
  return {
    schemaVersion: 2,
    status: "creating",
    updatedAt: new Date().toISOString(),
    daemonId,
    operatorConfirmedExclusiveDaemonControl: true,
    postgresImageReference,
    targets: manifestTargets,
  };
}

function withManifestUpdate(
  manifest: NonSecretProvisionerManifest,
  patch: Partial<NonSecretProvisionerManifest>,
): NonSecretProvisionerManifest {
  return parseProvisionerManifest({
    ...manifest,
    ...patch,
    updatedAt: new Date().toISOString(),
  });
}

function updateManifestTarget(
  manifest: NonSecretProvisionerManifest,
  purpose: PostgresTargetPurpose,
  patch: Partial<ProvisionerTargetManifest>,
): NonSecretProvisionerManifest {
  const targets = manifest.targets.map((target) =>
    target.purpose === purpose ? { ...target, ...patch } : target
  ) as unknown as NonSecretProvisionerManifest["targets"];
  return withManifestUpdate(manifest, { targets });
}

function verifyNetworkInspection(
  target: PlannedPostgresTarget,
  network: DockerNetworkInspection,
  expectedId: DockerNetworkId,
  containerId?: DockerContainerId,
): void {
  const attachedIds = Object.keys(network.Containers ?? []).map((id) => id.toLowerCase());
  const attachmentValid = containerId === undefined
    ? attachedIds.length === 0
    : attachedIds.length === 0 ||
      attachedIds.length === 1 && attachedIds[0] === containerId;
  if (
    parseDockerNetworkId(network.Id) !== expectedId ||
    network.Name !== target.networkName ||
    network.Driver !== "bridge" ||
    network.Scope !== "local" ||
    network.Internal !== true ||
    !hasExactRecordValues(network.Labels, target.networkLabels) ||
    !attachmentValid
  ) {
    throw new Error("Created PostgreSQL network failed ownership or isolation attestation");
  }
}

function verifyVolumeInspection(
  target: PlannedPostgresTarget,
  volume: DockerVolumeInspection,
  operationStartedAt: number,
): string {
  const createdAt = Date.parse(volume.CreatedAt);
  if (
    volume.Name !== target.volumeName ||
    volume.Driver !== "local" ||
    volume.Scope !== "local" ||
    !hasExactRecordValues(volume.Labels, target.volumeLabels) ||
    volume.Options !== null && Object.keys(volume.Options).length !== 0 ||
    !Number.isFinite(createdAt) ||
    createdAt < operationStartedAt - 2_000 ||
    createdAt > Date.now() + 2_000
  ) {
    throw new Error("Created PostgreSQL volume failed freshness or ownership attestation");
  }
  return new Date(createdAt).toISOString();
}

function disposableTargetForAttestation(target: PlannedPostgresTarget): DisposablePostgresTarget {
  return {
    connectionString: `postgresql://provisioner@${target.networkAlias}:${postgresNetworkPort}/postgres`,
    hostname: target.networkAlias,
    port: postgresNetworkPort,
    databaseName: "postgres",
    username: "provisioner",
  };
}

function safeResourceSummary(
  manifest: NonSecretProvisionerManifest,
): Array<{
  purpose: PostgresTargetPurpose;
  networkId?: DockerNetworkId;
  volumeName?: DockerVolumeName;
  containerId?: DockerContainerId;
}> {
  return manifest.targets.map((target) => ({
    purpose: target.purpose,
    ...(target.networkId === undefined ? {} : { networkId: target.networkId }),
    ...(target.volumeCreatedAt === undefined ? {} : { volumeName: target.volumeName }),
    ...(target.containerId === undefined ? {} : { containerId: target.containerId }),
  }));
}

function pendingResourceForTargetStage(
  target: PlannedPostgresTarget,
  stage: ProvisioningStage,
): PendingProvisioningResource {
  if (stage === "network-create" || stage === "network-attestation") {
    return { purpose: target.purpose, kind: "network", name: target.networkName };
  }
  if (stage === "volume-create" || stage === "volume-attestation") {
    return { purpose: target.purpose, kind: "volume", name: target.volumeName };
  }
  return { purpose: target.purpose, kind: "container", name: target.containerName };
}

function persistPartialFailure(
  store: ProvisionerManifestStore,
  manifest: NonSecretProvisionerManifest,
  stage: ProvisioningStage,
  pendingResource: PendingProvisioningResource,
  uncertain = false,
): ProvisioningOperationError {
  const partialManifest = withManifestUpdate(manifest, {
    status: "partial",
    currentStage: stage,
    failureStage: stage,
    pendingResource,
    ...(uncertain ? { uncertain: true } : {}),
  });
  try {
    store.write(partialManifest);
  } catch {
    // The last durable manifest still records the current resource stage and name.
  }
  return new ProvisioningOperationError(stage, store.manifestPath, partialManifest);
}

function isUncertainMutationError(error: unknown): boolean {
  return error instanceof DockerCommandError &&
    (error.reason === "timeout" || error.reason === "output-limit");
}

async function attemptRecoveryInspection(
  docker: DockerProvisioningAdapter,
  target: PlannedPostgresTarget,
  stage: ProvisioningStage,
): Promise<void> {
  try {
    if (stage === "network-create") {
      const network = await docker.inspectNetwork(target.networkName);
      verifyNetworkInspection(target, network, parseDockerNetworkId(network.Id));
    } else if (stage === "volume-create") {
      const volume = await docker.inspectVolume(target.volumeName);
      if (
        volume.Name !== target.volumeName ||
        !hasExactRecordValues(volume.Labels, target.volumeLabels)
      ) {
        throw new Error("Recovered PostgreSQL volume failed ownership attestation");
      }
    } else if (stage === "container-create") {
      const container = await docker.inspectContainer(target.containerName);
      if (!hasExactRecordValues(container.Config.Labels, target.containerLabels)) {
        throw new Error("Recovered PostgreSQL container failed ownership attestation");
      }
    }
  } catch {
    // Recovery inspection is best-effort; the operation remains uncertain.
  }
}

async function createTargetResources(
  docker: DockerProvisioningAdapter,
  store: ProvisionerManifestStore,
  manifest: NonSecretProvisionerManifest,
  target: PlannedPostgresTarget,
): Promise<NonSecretProvisionerManifest> {
  let currentManifest = manifest;
  let currentStage: ProvisioningStage = "network-create";
  const markStage = (
    stage: ProvisioningStage,
    kind: PendingProvisioningResource["kind"],
    name: string,
  ) => {
    currentStage = stage;
    currentManifest = withManifestUpdate(currentManifest, {
      status: "creating",
      currentStage: stage,
      failureStage: undefined,
      pendingResource: { purpose: target.purpose, kind, name },
    });
    store.write(currentManifest);
  };
  try {
    markStage("network-create", "network", target.networkName);
    const createdNetworkId = parseDockerNetworkId(await docker.createNetwork(target));
    const networkCreatedAt = new Date().toISOString();
    currentManifest = updateManifestTarget(currentManifest, target.purpose, {
      networkId: createdNetworkId,
      networkCreatedAt,
    });
    store.write(currentManifest);

    currentStage = "network-attestation";
    currentManifest = withManifestUpdate(currentManifest, { currentStage });
    store.write(currentManifest);
    verifyNetworkInspection(
      target,
      await docker.inspectNetwork(createdNetworkId),
      createdNetworkId,
    );

    markStage("volume-create", "volume", target.volumeName);
    if (validateResourceNames(await docker.listVolumeNames()).includes(target.volumeName)) {
      throw new Error("PostgreSQL volume name became occupied before creation");
    }
    const volumeCreateStartedAt = Date.now();
    const createdVolumeName = await docker.createVolume(target);
    if (createdVolumeName.trim() !== target.volumeName) {
      throw new Error("Docker returned an unexpected volume name");
    }
    currentStage = "volume-attestation";
    currentManifest = withManifestUpdate(currentManifest, { currentStage });
    store.write(currentManifest);
    const volumeCreatedAt = verifyVolumeInspection(
      target,
      await docker.inspectVolume(target.volumeName),
      volumeCreateStartedAt,
    );
    currentManifest = updateManifestTarget(currentManifest, target.purpose, {
      volumeCreatedAt,
    });
    store.write(currentManifest);

    markStage("container-create", "container", target.containerName);
    const createdContainerId = parseDockerContainerId(await docker.createContainer(target));
    currentManifest = updateManifestTarget(currentManifest, target.purpose, {
      containerId: createdContainerId,
    });
    store.write(currentManifest);

    currentStage = "container-attestation";
    currentManifest = withManifestUpdate(currentManifest, { currentStage });
    store.write(currentManifest);
    const [container, image, network, volume, attachedContainerIds] = await Promise.all([
      docker.inspectContainer(createdContainerId),
      docker.inspectImage(postgresImageReference),
      docker.inspectNetwork(target.networkName),
      docker.inspectVolume(target.volumeName),
      docker.listContainersUsingVolume(target.volumeName),
    ]);
    if (image === null) {
      throw new Error("Pinned PostgreSQL image disappeared during creation");
    }
    verifyPostgresImage(image);
    const expectedNetworkId = currentManifest.targets.find(
      (entry) => entry.purpose === target.purpose,
    )?.networkId;
    if (!expectedNetworkId) {
      throw new Error("Created PostgreSQL network ID is missing from ownership state");
    }
    verifyNetworkInspection(target, network, expectedNetworkId, createdContainerId);
    const recordedTarget = currentManifest.targets.find(
      (entry) => entry.purpose === target.purpose,
    );
    if (
      !recordedTarget?.volumeCreatedAt ||
      new Date(Date.parse(volume.CreatedAt)).toISOString() !== recordedTarget.volumeCreatedAt ||
      container.Image !== image.Id ||
      !hasExactRecordValues(container.Config.Labels, target.containerLabels)
    ) {
      throw new Error("Created PostgreSQL resource identity changed after creation");
    }
    if (container.State.Running || container.State.Status !== "created") {
      throw new Error("Final PostgreSQL container did not remain stopped in the created state");
    }
    verifyVolumeInspection(target, volume, Date.parse(volume.CreatedAt));
    const containerProof = assertCreatedDisposablePostgresContainer(
      disposableTargetForAttestation(target),
      createdContainerId,
      target.runId,
      container,
      image,
      network,
      [volume],
      attachedContainerIds,
    );
    const containerCreatedAt = container.Created;
    currentManifest = updateManifestTarget(currentManifest, target.purpose, {
      networkId: containerProof.networkId as DockerNetworkId,
      volumeCreatedAt: recordedTarget.volumeCreatedAt,
      containerCreatedAt: new Date(Date.parse(containerCreatedAt)).toISOString(),
    });
    currentManifest = withManifestUpdate(currentManifest, {
      currentStage: undefined,
      pendingResource: undefined,
    });
    store.write(currentManifest);
    return currentManifest;
  } catch (error) {
    const uncertain = isUncertainMutationError(error);
    if (uncertain) {
      await attemptRecoveryInspection(docker, target, currentStage);
    }
    throw persistPartialFailure(
      store,
      currentManifest,
      currentStage,
      currentManifest.pendingResource ?? pendingResourceForTargetStage(target, currentStage),
      uncertain,
    );
  }
}

async function authorizeExclusiveDaemonControl(
  observedDaemonId: string,
): Promise<void> {
  if (process.stdin.isTTY !== true || process.stderr.isTTY !== true) {
    throw new Error("Exclusive Docker daemon control requires an interactive terminal");
  }
  const prompt = createInterface({ input: process.stdin, output: process.stderr });
  try {
    const answer = await prompt.question(
      `Confirm exclusive trusted control of Docker daemon ${observedDaemonId} by typing EXCLUSIVE CONTROL: `,
    );
    if (answer !== "EXCLUSIVE CONTROL") {
      throw new Error("Exact exclusive Docker daemon control phrase was not provided");
    }
  } finally {
    prompt.close();
  }
}

export async function createPostgresResources(
  docker: DockerProvisioningAdapter,
  options: ProvisioningCreateOptions,
): Promise<ProvisioningCreateReport> {
  const stateDirectory = ensurePrivateStateDirectory(options.stateDirectory);
  const targets = makePlannedPostgresTargets(options.runIds);
  const daemon = await inspectDockerDaemon(docker, options.environment);
  const daemonId = daemon.daemonId;
  if (!daemon.suitable || !daemonId) {
    throw new Error("Docker daemon is unsuitable or its observed identity is unavailable");
  }
  await authorizeExclusiveDaemonControl(daemonId);
  const images = await verifyImages(docker);
  if (images.some((image) => image.status !== "verified")) {
    throw new Error("Both exact digest-pinned images must already be verified locally; no pull was attempted");
  }
  const inventory = await inspectInventory(docker);
  const collisions = findResourceNameCollisions(targets, inventory);
  if (collisions.length > 0) {
    throw new Error("One or more planned Docker resource names already exist");
  }

  const store = new ProvisionerManifestStore(
    stateDirectory,
    options.manifestWriteObserver,
  );
  let manifest = initialOwnershipManifest(targets, daemonId);
  store.initialize(manifest);
  for (const target of targets) {
    manifest = await createTargetResources(docker, store, manifest, target);
  }
  const finalizingResource: PendingProvisioningResource = {
    purpose: "rehearsal",
    kind: "manifest",
    name: provisionerManifestName,
  };
  const finalizingManifest = withManifestUpdate(manifest, {
    currentStage: "manifest-finalize",
    pendingResource: finalizingResource,
  });
  try {
    store.write(finalizingManifest);
  } catch {
    throw persistPartialFailure(
      store,
      finalizingManifest,
      "manifest-finalize",
      finalizingResource,
    );
  }
  manifest = withManifestUpdate(finalizingManifest, {
    status: "complete",
    currentStage: undefined,
    failureStage: undefined,
    pendingResource: undefined,
  });
  try {
    store.write(manifest);
  } catch {
    throw persistPartialFailure(
      store,
      finalizingManifest,
      "manifest-finalize",
      finalizingResource,
    );
  }
  return {
    command: "create",
    status: "complete",
    daemonId,
    manifestPath: store.manifestPath,
    manifest,
  };
}

interface ParsedCliCommand {
  readonly command: "plan" | "images-verify" | "create" | "unsupported";
  readonly runIds?: readonly [string, string];
  readonly exclusiveDaemonControlConfirmed?: boolean;
  readonly bootstrapPasswordFileCompatibilityConfirmed?: boolean;
  readonly stateDirectory?: string;
  readonly error?: string;
}

function parseCliCommand(args: readonly string[], runIdFactory: () => string): ParsedCliCommand {
  if (args[0] === "plan") {
    let integrationRunId: string | undefined;
    let rehearsalRunId: string | undefined;
    let exclusiveDaemonControlConfirmed = false;
    let bootstrapPasswordFileCompatibilityConfirmed = false;
    for (let index = 1; index < args.length; index += 1) {
      const option = args[index];
      if (option === "--confirm-exclusive-daemon") {
        exclusiveDaemonControlConfirmed = true;
      } else if (option === "--confirm-bootstrap-file-support") {
        bootstrapPasswordFileCompatibilityConfirmed = true;
      } else if (option === "--run-id" || option === "--rehearsal-run-id") {
        const value = args[index + 1];
        if (!value) {
          return { command: "unsupported", error: "Plan run ID option is missing a value" };
        }
        if (option === "--run-id") {
          if (integrationRunId !== undefined) {
            return { command: "unsupported", error: "Plan run ID option was repeated" };
          }
          integrationRunId = value;
        } else {
          if (rehearsalRunId !== undefined) {
            return { command: "unsupported", error: "Plan run ID option was repeated" };
          }
          rehearsalRunId = value;
        }
        index += 1;
      } else {
        return { command: "unsupported", error: "Unsupported provisioner command or option" };
      }
    }
    if ((integrationRunId === undefined) !== (rehearsalRunId === undefined)) {
      return { command: "unsupported", error: "Both target run IDs must be provided together" };
    }
    return {
      command: "plan",
      runIds: integrationRunId !== undefined && rehearsalRunId !== undefined
        ? [integrationRunId, rehearsalRunId]
        : [runIdFactory(), runIdFactory()],
      exclusiveDaemonControlConfirmed,
      bootstrapPasswordFileCompatibilityConfirmed,
    };
  }
  if (args.length === 2 && args[0] === "images" && args[1] === "verify") {
    return { command: "images-verify" };
  }
  if (args[0] === "create") {
    let stateDirectory: string | undefined;
    for (let index = 1; index < args.length; index += 1) {
      const option = args[index];
      if (option !== "--state-dir") {
        return { command: "unsupported", error: "Unsupported provisioner command or option" };
      }
      const value = args[index + 1];
      if (!value) {
        return { command: "unsupported", error: "Create option is missing a value" };
      }
      if (stateDirectory !== undefined) {
        return { command: "unsupported", error: "State directory option was repeated" };
      }
      stateDirectory = value;
      index += 1;
    }
    if (stateDirectory === undefined) {
      return {
        command: "unsupported",
        error: "Create requires --state-dir",
      };
    }
    return {
      command: "create",
      stateDirectory,
      runIds: [runIdFactory(), runIdFactory()],
    };
  }
  return { command: "unsupported", error: "Command is unsupported or not implemented in Wave 2" };
}

export async function runProvisionerCli(
  args: readonly string[],
  options: ProvisionerCliOptions = {},
): Promise<number> {
  const writeOutput = options.writeOutput ?? ((output: string) => console.log(output));
  const writeError = options.writeError ?? ((output: string) => console.error(output));
  const docker = options.docker ?? new DockerCommandAdapter(
    defaultDockerExecutor,
    options.environment ?? process.env,
  );
  const environment = options.environment ?? process.env;
  const command = parseCliCommand(args, options.runIdFactory ?? randomUUID);

  if (command.command === "unsupported") {
    writeError(JSON.stringify({ error: command.error }));
    return 2;
  }

  try {
    if (command.command === "images-verify") {
      const report = await verifyImagesReadOnly(docker, environment);
      writeOutput(JSON.stringify(report, null, 2));
      return report.allImagesVerified ? 0 : 1;
    }
    if (command.command === "create") {
      if (!isDockerProvisioningAdapter(docker)) {
        writeError(JSON.stringify({ error: "Resource creation adapter is unavailable" }));
        return 2;
      }
      const report = await createPostgresResources(docker, {
        environment,
        stateDirectory: command.stateDirectory!,
        runIds: command.runIds!,
      });
      writeOutput(JSON.stringify(report, null, 2));
      return 0;
    }
    const report = await createProvisioningPlan(docker, {
      environment,
      runIds: command.runIds!,
      exclusiveDaemonControlConfirmed: command.exclusiveDaemonControlConfirmed === true,
      bootstrapPasswordFileCompatibilityConfirmed:
        command.bootstrapPasswordFileCompatibilityConfirmed === true,
    });
    writeOutput(JSON.stringify(report, null, 2));
    return 0;
  } catch (error) {
    if (error instanceof ProvisioningOperationError) {
      writeError(JSON.stringify({
        error: error.message,
        failureStage: error.stage,
        manifestPath: error.manifestPath,
        resources: safeResourceSummary(error.manifest),
        pendingResource: error.manifest.pendingResource ?? null,
      }));
      return 1;
    }
    writeError(JSON.stringify({ error: "Provisioner command failed closed" }));
    return 1;
  }
}

const isEntrypoint = process.argv[1] !== undefined &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isEntrypoint) {
  void runProvisionerCli(process.argv.slice(2)).then((exitCode) => {
    process.exitCode = exitCode;
  });
}
