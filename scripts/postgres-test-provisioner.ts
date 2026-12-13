import { randomBytes, randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import {
  constants as fsConstants,
  chmodSync,
  closeSync,
  fstatSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
  type Stats,
} from "node:fs";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { basename, dirname, isAbsolute, join, resolve, sep } from "node:path";
import {
  APPROVED_POSTGRES_IMAGE_DIGEST,
  APPROVED_POSTGRES_RUNNER_IMAGE,
  APPROVED_POSTGRES_RUNNER_IMAGE_DIGEST,
  assertApprovedPostgresRunnerImage,
  assertCreatedDisposablePostgresContainer,
  assertRecoverableCreatedDisposablePostgresContainer,
  assertDisposablePostgresContainer,
  assertLocalDockerEndpoint,
  assertPostgresContainerEnvironment,
  parsePostgresDataDirectory,
  validateDisposablePostgresContainerRequirements,
  type DisposablePostgresContainerProof,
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
declare const bootstrapContainerNameBrand: unique symbol;

export type ProvisionerRunId = string & { readonly [runIdBrand]: true };
export type DockerContainerId = string & { readonly [containerIdBrand]: true };
export type DockerNetworkId = string & { readonly [networkIdBrand]: true };
export type DockerVolumeName = string & { readonly [volumeNameBrand]: true };
export type DockerContainerName = string & { readonly [containerNameBrand]: true };
export type DockerNetworkName = string & { readonly [networkNameBrand]: true };
export type DockerBootstrapContainerName = string &
  { readonly [bootstrapContainerNameBrand]: true };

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

export interface DockerRecoveryDiagnosticAdapter extends DockerReadOnlyAdapter {
  inspectNetwork(identity: string): Promise<DockerNetworkInspection>;
  inspectVolume(name: DockerVolumeName): Promise<DockerVolumeInspection>;
  inspectContainer(
    identity: DockerContainerId | DockerContainerName,
  ): Promise<DockerContainerInspection>;
  listContainersUsingVolume(name: DockerVolumeName): Promise<string[]>;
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

export interface DockerBootstrapAdapter extends DockerProvisioningAdapter {
  inspectEntrypointScript(reference: string): Promise<string>;
  createBootstrapContainer(spec: BootstrapContainerSpec): Promise<string>;
  inspectBootstrapContainer(identity: DockerContainerId): Promise<DockerContainerInspection>;
  startContainer(identity: DockerContainerId): Promise<void>;
  stopContainer(identity: DockerContainerId): Promise<void>;
  removeContainer(identity: DockerContainerId): Promise<void>;
  execContainer(identity: DockerContainerId, args: readonly string[]): Promise<string>;
  waitForReady(identity: DockerContainerId): Promise<void>;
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

function isDockerRecoveryDiagnosticAdapter(
  adapter: DockerReadOnlyAdapter,
): adapter is DockerRecoveryDiagnosticAdapter {
  return "inspectNetwork" in adapter && typeof adapter.inspectNetwork === "function" &&
    "inspectVolume" in adapter && typeof adapter.inspectVolume === "function" &&
    "inspectContainer" in adapter && typeof adapter.inspectContainer === "function" &&
    "listContainersUsingVolume" in adapter &&
      typeof adapter.listContainersUsingVolume === "function";
}

export function isDockerBootstrapAdapter(
  adapter: DockerReadOnlyAdapter,
): adapter is DockerBootstrapAdapter {
  return isDockerProvisioningAdapter(adapter) &&
    "inspectEntrypointScript" in adapter &&
    typeof adapter.inspectEntrypointScript === "function" &&
    "createBootstrapContainer" in adapter &&
    typeof adapter.createBootstrapContainer === "function" &&
    "inspectBootstrapContainer" in adapter &&
    typeof adapter.inspectBootstrapContainer === "function" &&
    "startContainer" in adapter &&
    typeof adapter.startContainer === "function" &&
    "stopContainer" in adapter &&
    typeof adapter.stopContainer === "function" &&
    "removeContainer" in adapter &&
    typeof adapter.removeContainer === "function" &&
    "execContainer" in adapter &&
    typeof adapter.execContainer === "function" &&
    "waitForReady" in adapter &&
    typeof adapter.waitForReady === "function";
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

export interface BootstrapContainerLabels {
  readonly "com.cyberconnect.disposable-postgres.bootstrap": "true";
  readonly "com.cyberconnect.disposable-postgres.bootstrap.run-id": ProvisionerRunId;
  readonly "com.cyberconnect.disposable-postgres.bootstrap.volume-name": DockerVolumeName;
  readonly "com.cyberconnect.disposable-postgres.bootstrap.managed-by":
    "cyberconnect-test-provisioner";
}

export interface BootstrapContainerSpec {
  readonly target: PlannedPostgresTarget;
  readonly containerName: DockerBootstrapContainerName;
  readonly labels: BootstrapContainerLabels;
  readonly secretDirectory: string;
  readonly bootstrapPasswordFile: string;
  readonly bootstrapSqlFile: string;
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

export type BootstrapStage =
  | "compatibility-intent"
  | "compatibility-verified"
  | "bootstrap-intent"
  | "bootstrap-created"
  | "bootstrap-running"
  | "database-initialized"
  | "database-verified"
  | "bootstrap-retirement-intent"
  | "bootstrap-stopped"
  | "bootstrap-removed"
  | "secret-source-deleted"
  | "final-start-intent"
  | "final-running"
  | "final-attested"
  | "ready";

export interface PendingProvisioningResource {
  readonly purpose: PostgresTargetPurpose;
  readonly kind:
    | "network"
    | "volume"
    | "container"
    | "manifest"
    | "bootstrap-container"
    | "secret-source"
    | "final-container";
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

export interface BootstrapTargetState {
  readonly purpose: PostgresTargetPurpose;
  readonly runId: ProvisionerRunId;
  readonly containerName: DockerContainerName;
  readonly containerId: DockerContainerId;
  readonly volumeName: DockerVolumeName;
  readonly networkName: DockerNetworkName;
  readonly networkAlias: string;
  readonly bootstrapContainerName: DockerBootstrapContainerName;
  readonly bootstrapContainerId?: DockerContainerId;
  readonly databaseName: string;
  readonly roleName: string;
  readonly clusterIdentity?: string;
  readonly secretDirectory?: string;
  readonly bootstrapSecretDirectory?: string;
  readonly applicationCredentialReference?: SecretStateReference;
  readonly compatibilityVerifiedAt?: string;
  readonly bootstrapCreatedAt?: string;
  readonly bootstrapStartedAt?: string;
  readonly databaseInitializedAt?: string;
  readonly databaseVerifiedAt?: string;
  readonly bootstrapStoppedAt?: string;
  readonly bootstrapRemovedAt?: string;
  readonly secretSourceDeletedAt?: string;
  readonly finalStartedAt?: string;
  readonly finalAttestedAt?: string;
  readonly readyAt?: string;
}

export interface BootstrapStateManifest {
  readonly schemaVersion: 1;
  readonly status: "creating" | "complete" | "partial";
  readonly updatedAt: string;
  readonly resourceManifestPath: string;
  readonly daemonId: string;
  readonly postgresImageReference: string;
  readonly currentStage?: BootstrapStage;
  readonly failureStage?: BootstrapStage;
  readonly pendingResource?: PendingProvisioningResource;
  readonly uncertain?: true;
  readonly targets: readonly [BootstrapTargetState, BootstrapTargetState];
}

export interface SecretStateTarget {
  readonly purpose: PostgresTargetPurpose;
  readonly runId: ProvisionerRunId;
  readonly databaseName: string;
  readonly roleName: string;
  readonly secretDirectory: string;
  readonly bootstrapPasswordReference: SecretStateReference;
  readonly applicationPasswordReference: SecretStateReference;
  readonly bootstrapSqlReference: SecretStateReference;
  readonly applicationCredentialReference: SecretStateReference;
}

export interface SecretStateManifest {
  readonly schemaVersion: 1;
  readonly status: "creating" | "complete" | "partial";
  readonly updatedAt: string;
  readonly resourceManifestPath: string;
  readonly targets: readonly [SecretStateTarget, SecretStateTarget];
}

export interface DatabaseInitializationPlan {
  readonly purpose: PostgresTargetPurpose;
  readonly runId: ProvisionerRunId;
  readonly databaseName: string;
  readonly roleName: string;
  readonly password: string;
  readonly bootstrapPassword: string;
  readonly bootstrapSqlPath: string;
  readonly applicationCredentialPath: string;
}

export interface DatabaseInitializationVerification {
  readonly clusterIdentity: string;
  readonly databaseName: string;
  readonly roleName: string;
  readonly ownerName: string;
  readonly roleAttributes: {
    readonly login: boolean;
    readonly superuser: boolean;
    readonly createDatabase: boolean;
    readonly createRole: boolean;
    readonly replication: boolean;
    readonly bypassRls: boolean;
    readonly inherit: boolean;
  };
  readonly publicConnect: boolean;
  readonly roleConnect: boolean;
  readonly otherDatabaseConnect: boolean;
  readonly unrelatedDatabaseConnect: boolean;
}

export interface SecretMountReport {
  readonly target: string;
  readonly filesystemType: string;
  readonly options: readonly string[];
}

export interface SecretMountInspector {
  inspectMount(path: string): Promise<SecretMountReport>;
}

export interface SecretDirectoryFactory {
  readonly parent: string;
  create(): Promise<string>;
  remove(path: string): Promise<void>;
}

export interface BootstrapProvisioningOptions {
  readonly environment: NodeJS.ProcessEnv;
  readonly stateDirectory: string;
  readonly secretParent?: string;
  readonly mountInspector?: SecretMountInspector;
  readonly secretDirectoryFactory?: SecretDirectoryFactory;
  readonly manifestWriteObserver?: (manifest: BootstrapStateManifest) => void;
  readonly secretStateWriteObserver?: (manifest: SecretStateManifest) => void;
}

export interface BootstrapProvisioningReport {
  readonly command: "bootstrap";
  readonly status: "complete";
  readonly daemonId: string;
  readonly bootstrapStatePath: string;
  readonly secretStatePath: string;
  readonly manifest: BootstrapStateManifest;
  readonly secretState: SecretStateManifest;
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

export function parseDockerBootstrapContainerName(
  value: string,
): DockerBootstrapContainerName {
  const prefix = "cyberconnect-postgres-bootstrap-";
  if (!resourceNamePattern.test(value) || !value.startsWith(prefix)) {
    throw new Error("Docker bootstrap container name is invalid");
  }
  const runId = parseProvisionerRunId(value.slice(prefix.length));
  if (value !== `${prefix}${runId}`) {
    throw new Error("Docker bootstrap container name is invalid");
  }
  return value as DockerBootstrapContainerName;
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

function plannedTargetFromManifest(
  target: ProvisionerTargetManifest,
): PlannedPostgresTarget {
  return createPlannedTarget(
    target.purpose,
    parseProvisionerRunId(target.runId),
  );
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

export class FindmntMountInspector implements SecretMountInspector {
  async inspectMount(path: string): Promise<SecretMountReport> {
    const safePath = assertSafeBootstrapSecretPath(path);
    return new Promise((resolveInspection, reject) => {
      execFile(
        "findmnt",
        [
          "--target",
          safePath,
          "--output",
          "TARGET,FSTYPE,OPTIONS",
          "--json",
        ],
        {
          encoding: "utf8",
          shell: false,
          timeout: 5_000,
          maxBuffer: dockerMaxBufferBytes,
          env: dockerEnvironment(process.env),
          windowsHide: true,
        },
        (error, stdout) => {
          if (error) {
            reject(new Error("Protected secret mount could not be inspected"));
            return;
          }
          let parsed: unknown;
          try {
            parsed = JSON.parse(stdout);
          } catch {
            reject(new Error("Protected secret mount response is malformed"));
            return;
          }
          if (
            !isRecord(parsed) ||
            !Array.isArray(parsed.filesystems) ||
            parsed.filesystems.length !== 1 ||
            !isRecord(parsed.filesystems[0])
          ) {
            reject(new Error("Protected secret mount response is malformed"));
            return;
          }
          const filesystem = parsed.filesystems[0];
          if (
            typeof filesystem.target !== "string" ||
            typeof filesystem.fstype !== "string" ||
            typeof filesystem.options !== "string"
          ) {
            reject(new Error("Protected secret mount response is malformed"));
            return;
          }
          resolveInspection({
            target: filesystem.target,
            filesystemType: filesystem.fstype,
            options: filesystem.options.split(",").filter(Boolean),
          });
        },
      );
    });
  }
}

function assertConfiguredSecretParent(parent: string): string {
  const safeParent = assertSafeBootstrapSecretPath(parent);
  const canonicalParent = realpathSync(safeParent);
  if (canonicalParent !== safeParent) {
    throw new Error("Configured secret parent path is not canonical");
  }
  const uid = typeof process.getuid === "function" ? process.getuid() : undefined;
  if (
    safeParent !== "/dev/shm" &&
    safeParent !== `/run/user/${uid}`
  ) {
    throw new Error("Configured secret parent is unsupported");
  }
  const parentStat = lstatSync(safeParent);
  const expectedOwnerUid = safeParent === "/dev/shm" ? 0 : uid;
  if (
    parentStat.isSymbolicLink() ||
    !parentStat.isDirectory() ||
    (typeof expectedOwnerUid === "number" &&
      parentStat.uid !== expectedOwnerUid)
  ) {
    throw new Error("Configured secret parent directory is unsafe");
  }
  const mode = parentStat.mode & 0o7777;
  if (
    safeParent === "/dev/shm"
      ? mode !== 0o1777
      : mode !== 0o700
  ) {
    throw new Error("Configured secret parent permissions are unsafe");
  }
  return safeParent;
}

export function createSecretDirectoryFactory(
  parent: string,
): SecretDirectoryFactory {
  const safeParent = assertConfiguredSecretParent(parent);
  return {
    parent: safeParent,
    async create(): Promise<string> {
      assertConfiguredSecretParent(safeParent);
      const path = mkdtempSync(join(safeParent, "cyberconnect-pg-secrets-"));
    chmodSync(path, 0o700);
    return path;
    },
    async remove(path: string): Promise<void> {
      const safePath = assertSafeBootstrapSecretPath(path);
      if (!safePath.startsWith(`${safeParent}/cyberconnect-pg-secrets-`)) {
        throw new Error("Refusing to remove an unexpected protected secret directory");
      }
      rmSync(safePath, { recursive: true, force: true });
    },
  };
}

export const defaultSecretDirectoryFactory =
  createSecretDirectoryFactory("/dev/shm");

export async function createProtectedSecretDirectory(
  mountInspector: SecretMountInspector,
  factory: SecretDirectoryFactory = defaultSecretDirectoryFactory,
): Promise<string> {
  const path = await factory.create();
  try {
    const stat = lstatSync(path);
    if (
      stat.isSymbolicLink() ||
      !stat.isDirectory() ||
      (stat.mode & 0o7777) !== 0o700 ||
      typeof process.getuid === "function" && stat.uid !== process.getuid()
    ) {
      throw new Error("Protected secret directory permissions are unsafe");
    }
    assertVerifiedSecretMount(
      await mountInspector.inspectMount(path),
      factory.parent,
    );
    return path;
  } catch (error) {
    await factory.remove(path);
    throw error;
  }
}

export function writeProtectedSecretFile(
  directory: string,
  name: string,
  value: string,
): string {
  const safeDirectory = assertSafeBootstrapSecretPath(directory);
  if (!/^[a-z0-9][a-z0-9.-]{0,63}$/.test(name)) {
    throw new Error("Protected secret file name is invalid");
  }
  const path = join(safeDirectory, name);
  writeFileSync(path, value, { encoding: "utf8", mode: 0o400, flag: "wx" });
  chmodSync(path, 0o400);
  return path;
}

export async function removeProtectedSecretDirectory(
  path: string,
  factory: SecretDirectoryFactory = defaultSecretDirectoryFactory,
): Promise<void> {
  await factory.remove(path);
}

export function generateProtectedCredential(): string {
  return randomBytes(32).toString("base64url");
}

export function quoteSqlIdentifier(value: string): string {
  if (!/^[A-Za-z_][A-Za-z0-9_$]{0,63}$/.test(value)) {
    throw new Error("PostgreSQL SQL identifier is invalid");
  }
  return `"${value.replace(/"/g, "\"\"")}"`;
}

export function quoteSqlLiteral(value: string): string {
  if (value.includes("\0")) {
    throw new Error("PostgreSQL SQL literal is invalid");
  }
  return `'${value.replace(/'/g, "''")}'`;
}

export function makeTargetDatabaseIdentifiers(
  runId: ProvisionerRunId,
): { readonly databaseName: string; readonly roleName: string } {
  const suffix = runId.replace(/-/g, "");
  const databaseName = `cyberconnect_test_${suffix}`;
  const roleName = `cyberconnect_app_${suffix}`;
  if (
    !/^[A-Za-z_][A-Za-z0-9_$]{0,63}$/.test(databaseName) ||
    !/^[A-Za-z_][A-Za-z0-9_$]{0,63}$/.test(roleName)
  ) {
    throw new Error("Generated PostgreSQL identifiers are invalid");
  }
  return { databaseName, roleName };
}

export function buildBootstrapSql(plan: DatabaseInitializationPlan): string {
  const database = quoteSqlIdentifier(plan.databaseName);
  const role = quoteSqlIdentifier(plan.roleName);
  const password = quoteSqlLiteral(plan.password);
  return [
    "SET password_encryption='scram-sha-256';",
    `CREATE ROLE ${role} LOGIN PASSWORD ${password} NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;`,
    `CREATE DATABASE ${database} OWNER ${role};`,
    `REVOKE CONNECT ON DATABASE ${database} FROM PUBLIC;`,
    `GRANT CONNECT ON DATABASE ${database} TO ${role};`,
    "ALTER ROLE postgres NOLOGIN PASSWORD NULL;",
    "",
  ].join("\n");
}

export function buildDatabaseVerificationSql(
  plan: DatabaseInitializationPlan,
  otherDatabaseName: string,
): string {
  const database = quoteSqlLiteral(plan.databaseName);
  const role = quoteSqlLiteral(plan.roleName);
  const otherDatabase = quoteSqlLiteral(otherDatabaseName);
  const roleIdentifier = quoteSqlIdentifier(plan.roleName);
  const databaseIdentifier = quoteSqlIdentifier(plan.databaseName);
  const otherDatabaseIdentifier = quoteSqlIdentifier(otherDatabaseName);
  return [
    "SELECT json_build_object(",
    "'clusterIdentity', (SELECT system_identifier::text FROM pg_control_system()),",
    "'databaseName', current_database(),",
    "'roleName', current_user,",
    `'ownerName', (SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname=${database}),`,
    "'roleAttributes', json_build_object(",
    "'login', rolcanlogin, 'superuser', rolsuper, 'createDatabase', rolcreatedb,",
    "'createRole', rolcreaterole, 'replication', rolreplication,",
    "'bypassRls', rolbypassrls, 'inherit', rolinherit",
    `) FROM pg_roles WHERE rolname=${role},`,
    `'publicConnect', COALESCE((SELECT bool_or(grantee=0 AND privilege_type='CONNECT') FROM pg_database d CROSS JOIN LATERAL aclexplode(d.datacl) a WHERE d.datname=${database}), false),`,
    `'roleConnect', has_database_privilege(${role}, ${database}, 'CONNECT'),`,
    `'otherDatabaseConnect', has_database_privilege(${role}, ${otherDatabase}, 'CONNECT'),`,
    `'unrelatedDatabaseConnect', COALESCE((SELECT bool_or(has_database_privilege(${role}, datname, 'CONNECT')) FROM pg_database WHERE datname NOT IN (${database}, ${otherDatabase})), false)`,
    ")::text;",
  ].join("\n");
}

export function parseDatabaseInitializationVerification(
  output: string,
): DatabaseInitializationVerification {
  let parsed: unknown;
  try {
    parsed = JSON.parse(output.trim());
  } catch {
    throw new Error("Database initialization verification response is malformed");
  }
  if (
    !isRecord(parsed) ||
    typeof parsed.clusterIdentity !== "string" ||
    typeof parsed.databaseName !== "string" ||
    typeof parsed.roleName !== "string" ||
    typeof parsed.ownerName !== "string" ||
    !isRecord(parsed.roleAttributes) ||
    typeof parsed.publicConnect !== "boolean" ||
    typeof parsed.roleConnect !== "boolean" ||
    typeof parsed.otherDatabaseConnect !== "boolean" ||
    typeof parsed.unrelatedDatabaseConnect !== "boolean"
  ) {
    throw new Error("Database initialization verification response is malformed");
  }
  const attributes = parsed.roleAttributes;
  const attributeKeys = [
    "login",
    "superuser",
    "createDatabase",
    "createRole",
    "replication",
    "bypassRls",
    "inherit",
  ] as const;
  if (attributeKeys.some((key) => typeof attributes[key] !== "boolean")) {
    throw new Error("Database initialization verification response is malformed");
  }
  return {
    clusterIdentity: parsed.clusterIdentity,
    databaseName: parsed.databaseName,
    roleName: parsed.roleName,
    ownerName: parsed.ownerName,
    roleAttributes: {
      login: attributes.login as boolean,
      superuser: attributes.superuser as boolean,
      createDatabase: attributes.createDatabase as boolean,
      createRole: attributes.createRole as boolean,
      replication: attributes.replication as boolean,
      bypassRls: attributes.bypassRls as boolean,
      inherit: attributes.inherit as boolean,
    },
    publicConnect: parsed.publicConnect,
    roleConnect: parsed.roleConnect,
    otherDatabaseConnect: parsed.otherDatabaseConnect,
    unrelatedDatabaseConnect: parsed.unrelatedDatabaseConnect,
  };
}

export function verifyDatabaseInitialization(
  verification: DatabaseInitializationVerification,
  plan: DatabaseInitializationPlan,
): void {
  if (
    verification.databaseName !== plan.databaseName ||
    verification.roleName !== plan.roleName ||
    verification.ownerName !== plan.roleName ||
    verification.roleAttributes.login !== true ||
    verification.roleAttributes.superuser !== false ||
    verification.roleAttributes.createDatabase !== false ||
    verification.roleAttributes.createRole !== false ||
    verification.roleAttributes.replication !== false ||
    verification.roleAttributes.bypassRls !== false ||
    verification.roleAttributes.inherit !== false ||
    verification.publicConnect !== false ||
    verification.roleConnect !== true ||
    verification.otherDatabaseConnect !== false ||
    verification.unrelatedDatabaseConnect !== false
  ) {
    throw new Error("Database initialization verification failed");
  }
}

export function buildBootstrapRetirementVerificationSql(): string {
  return [
    "SELECT json_build_object(",
    "'login', rolcanlogin,",
    "'passwordRemoved', rolpassword IS NULL",
    ")::text FROM pg_roles WHERE rolname='postgres';",
  ].join("\n");
}

export function verifyBootstrapRetirement(output: string): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(output.trim());
  } catch {
    throw new Error("Bootstrap retirement verification response is malformed");
  }
  if (
    !isRecord(parsed) ||
    parsed.login !== false ||
    parsed.passwordRemoved !== true
  ) {
    throw new Error("Bootstrap superuser login retirement verification failed");
  }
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

export class DockerCommandAdapter implements DockerBootstrapAdapter {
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

  async inspectEntrypointScript(reference: string): Promise<string> {
    if (reference !== postgresImageReference) {
      throw new Error("Only the approved PostgreSQL image may be inspected");
    }
    return (await this.execute([
      "run",
      "--rm",
      "--pull",
      "never",
      "--platform",
      "linux/amd64",
      "--network",
      "none",
      "--read-only",
      "--cap-drop",
      "ALL",
      "--security-opt",
      "no-new-privileges:true",
      "--entrypoint",
      "/bin/sh",
      postgresImageReference,
      "-c",
      "cat /usr/local/bin/docker-entrypoint.sh",
    ])).trim();
  }

  async createBootstrapContainer(spec: BootstrapContainerSpec): Promise<string> {
    assertExpectedPlannedTarget(spec.target);
    const safeContainerName = parseDockerBootstrapContainerName(spec.containerName);
    const safeSecretDirectory = assertSafeBootstrapSecretPath(spec.secretDirectory);
    const safePasswordFile = assertSafeBootstrapSecretPath(spec.bootstrapPasswordFile);
    const safeSqlFile = assertSafeBootstrapSecretPath(spec.bootstrapSqlFile);
    if (
      safePasswordFile !== `${safeSecretDirectory}/bootstrap-password` ||
      safeSqlFile !== `${safeSecretDirectory}/bootstrap.sql`
    ) {
      throw new Error("Bootstrap secret paths are malformed");
    }
    return (await this.execute([
      "create",
      "--pull",
      "never",
      "--platform",
      "linux/amd64",
      "--name",
      safeContainerName,
      "--network",
      "none",
      "--restart",
      "no",
      "--read-only",
      "--tmpfs",
      "/tmp:rw,noexec,nosuid,nodev,size=67108864,mode=1777",
      "--tmpfs",
      "/var/run/postgresql:rw,noexec,nosuid,nodev,size=67108864,mode=0770",
      "--shm-size",
      "64m",
      "--mount",
      `type=volume,source=${spec.target.volumeName},target=${postgresVolumeDirectory},volume-nocopy`,
      "--mount",
      `type=bind,source=${safeSecretDirectory},target=/run/secrets/postgres,readonly`,
      "--env",
      "POSTGRES_PASSWORD_FILE=/run/secrets/postgres/bootstrap-password",
      "--env",
      "POSTGRES_DB=postgres",
      "--env",
      "POSTGRES_INITDB_ARGS=--auth-host=scram-sha-256 --auth-local=trust",
      "--env",
      `PGDATA=${postgresDataDirectory}`,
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
      ...labelArguments(spec.labels),
      postgresImageReference,
      "postgres",
    ])).trim();
  }

  async inspectBootstrapContainer(
    identity: DockerContainerId,
  ): Promise<DockerContainerInspection> {
    return this.inspectContainer(parseDockerContainerId(identity));
  }

  async startContainer(identity: DockerContainerId): Promise<void> {
    await this.execute([
      "start",
      parseDockerContainerId(identity),
    ]);
  }

  async stopContainer(identity: DockerContainerId): Promise<void> {
    await this.execute([
      "stop",
      "--time",
      "10",
      parseDockerContainerId(identity),
    ]);
  }

  async removeContainer(identity: DockerContainerId): Promise<void> {
    await this.execute([
      "rm",
      parseDockerContainerId(identity),
    ]);
  }

  async execContainer(
    identity: DockerContainerId,
    args: readonly string[],
  ): Promise<string> {
    return this.execute([
      "exec",
      parseDockerContainerId(identity),
      ...args,
    ]);
  }

  async waitForReady(identity: DockerContainerId): Promise<void> {
    const safeIdentity = parseDockerContainerId(identity);
    const deadline = Date.now() + dockerTimeoutMs;
    while (Date.now() < deadline) {
      try {
        await this.execContainer(safeIdentity, [
          "pg_isready",
          "-U",
          "postgres",
          "-d",
          "postgres",
        ]);
        return;
      } catch {
        await new Promise((resolveWait) => setTimeout(resolveWait, 100));
      }
    }
    throw new Error("PostgreSQL bootstrap container readiness timed out");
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

function assertSafeBootstrapSecretPath(path: string): string {
  if (!isAbsolute(path) || path.includes("\0") || path.split(sep).includes("..")) {
    throw new Error("Bootstrap secret path is unsafe");
  }
  return resolve(path);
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
  const volumes = config.Volumes ?? null;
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
    typeof value.Created !== "string" ||
    !isDockerTimestamp(value.Created) ||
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

function isDockerTimestamp(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match) return false;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, , zone] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  if (
    month < 1 || month > 12 ||
    day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate() ||
    hour > 23 || minute > 59 || second > 59
  ) {
    return false;
  }
  if (zone !== "Z") {
    const offsetHour = Number(zone.slice(1, 3));
    const offsetMinute = Number(zone.slice(4, 6));
    if (offsetHour > 23 || offsetMinute > 59) return false;
  }
  return Number.isFinite(Date.parse(value));
}

function normalizeDockerTimestamp(value: string): string {
  if (!isDockerTimestamp(value)) {
    throw new Error("Docker network inspection is malformed");
  }
  return new Date(Date.parse(value)).toISOString();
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
    state.StartedAt !== undefined && typeof state.StartedAt !== "string" ||
    state.FinishedAt !== undefined && typeof state.FinishedAt !== "string" ||
    state.RestartCount !== undefined &&
      (!Number.isSafeInteger(state.RestartCount) || (state.RestartCount as number) < 0) ||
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

export function verifyPostgresPasswordFileEntrypoint(script: string): void {
  if (
    script.length === 0 ||
    script.length > dockerMaxBufferBytes ||
    !script.includes("file_env()") ||
    !script.includes("file_env 'POSTGRES_PASSWORD'") ||
    !script.includes('local fileVar="${var}_FILE"') ||
    !script.includes('if [ "${!var:-}" ] && [ "${!fileVar:-}" ]') ||
    !script.includes('val="$(< "${!fileVar}")"') ||
    !script.includes('export "$var"="$val"') ||
    !script.includes('unset "$fileVar"')
  ) {
    throw new Error("Pinned PostgreSQL entrypoint does not implement safe POSTGRES_PASSWORD_FILE handling");
  }
}

export function verifyBootstrapContainerInspection(
  spec: BootstrapContainerSpec,
  container: DockerContainerInspection,
  image: DockerImageInspection,
): void {
  verifyPostgresImage(image);
  const containerId = parseDockerContainerId(container.Id);
  if (
    containerId !== container.Id.toLowerCase() ||
    container.Image !== image.Id ||
    container.Config.Image !== postgresImageReference ||
    container.State.Running ||
    !sameArguments(container.Config.Entrypoint, postgresEntrypoint) ||
    !sameArguments(container.Config.Cmd, postgresCommand) ||
    container.Config.Labels === null ||
    !hasExactRecordValues(container.Config.Labels, spec.labels) ||
    container.HostConfig.NetworkMode !== "none" ||
    container.HostConfig.Privileged ||
    container.HostConfig.ReadonlyRootfs !== true ||
    container.HostConfig.CapAdd === null ||
    container.HostConfig.CapAdd.length !== 0 ||
    container.HostConfig.CapDrop?.includes("ALL") !== true ||
    container.HostConfig.SecurityOpt?.includes("no-new-privileges:true") !== true ||
    container.HostConfig.Devices === null ||
    container.HostConfig.Devices.length !== 0 ||
    (container.HostConfig.DeviceRequests?.length ?? 0) !== 0 ||
    (container.HostConfig.DeviceCgroupRules?.length ?? 0) !== 0 ||
    container.HostConfig.PidMode !== "" ||
    container.HostConfig.IpcMode !== "private" ||
    container.HostConfig.UTSMode !== "" ||
    container.HostConfig.PidsLimit !== 128 ||
    container.HostConfig.Memory !== 2_147_483_648 ||
    container.HostConfig.NanoCpus !== 2_000_000_000 ||
    container.HostConfig.ShmSize !== 67_108_864 ||
    container.HostConfig.PortBindings === null ||
    Object.keys(container.HostConfig.PortBindings).length !== 0 ||
    container.NetworkSettings.Networks !== null &&
      Object.keys(container.NetworkSettings.Networks).length !== 0 ||
    container.HostConfig.Mounts === null ||
    container.HostConfig.Mounts.length !== 2 ||
    container.Mounts.length !== 2
  ) {
    throw new Error("Bootstrap PostgreSQL container failed strict configuration attestation");
  }

  const env = container.Config.Env;
  if (
    env === null ||
    env.some((entry) => entry.startsWith("POSTGRES_PASSWORD=")) ||
    !env.includes("POSTGRES_PASSWORD_FILE=/run/secrets/postgres/bootstrap-password") ||
    !env.includes("POSTGRES_DB=postgres") ||
    !env.includes("POSTGRES_INITDB_ARGS=--auth-host=scram-sha-256 --auth-local=trust") ||
    !env.includes(`PGDATA=${postgresDataDirectory}`)
  ) {
    throw new Error("Bootstrap PostgreSQL container environment is invalid");
  }
  const allowedEnv = new Set([
    "PATH",
    "GOSU_VERSION",
    "LANG",
    "PG_MAJOR",
    "PG_VERSION",
    "PGDATA",
    "POSTGRES_PASSWORD_FILE",
    "POSTGRES_DB",
    "POSTGRES_INITDB_ARGS",
  ]);
  if (
    env.some((entry) => {
      const key = entry.split("=", 1)[0] ?? "";
      return !allowedEnv.has(key);
    })
  ) {
    throw new Error("Bootstrap PostgreSQL container has unexpected environment variables");
  }

  const volumeMount = container.HostConfig.Mounts.find((mount) =>
    mount.Type === "volume" && mount.Target === postgresVolumeDirectory
  );
  const secretMount = container.HostConfig.Mounts.find((mount) =>
    mount.Type === "bind" && mount.Target === "/run/secrets/postgres"
  );
  if (
    volumeMount === undefined ||
    volumeMount.Source !== spec.target.volumeName ||
    volumeMount.ReadOnly === true ||
    volumeMount.VolumeOptions?.NoCopy !== true ||
    secretMount === undefined ||
    secretMount.Source !== spec.secretDirectory ||
    secretMount.ReadOnly !== true
  ) {
    throw new Error("Bootstrap PostgreSQL container mounts are invalid");
  }
  const tmpfs = container.HostConfig.Tmpfs;
  if (
    tmpfs === null ||
    tmpfs === undefined ||
    Object.keys(tmpfs).length !== 2 ||
    tmpfs["/tmp"] !==
      "rw,noexec,nosuid,nodev,size=67108864,mode=1777" ||
    tmpfs["/var/run/postgresql"] !==
      "rw,noexec,nosuid,nodev,size=67108864,mode=0770"
  ) {
    throw new Error("Bootstrap PostgreSQL container temporary mounts are invalid");
  }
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
const bootstrapStages = new Set<BootstrapStage>([
  "compatibility-intent",
  "compatibility-verified",
  "bootstrap-intent",
  "bootstrap-created",
  "bootstrap-running",
  "database-initialized",
  "database-verified",
  "bootstrap-retirement-intent",
  "bootstrap-stopped",
  "bootstrap-removed",
  "secret-source-deleted",
  "final-start-intent",
  "final-running",
  "final-attested",
  "ready",
]);
const provisionerManifestName = "manifest.json";
const postgresNetworkPort = 5432;

export interface ProvisioningCreateOptions {
  readonly environment: NodeJS.ProcessEnv;
  readonly stateDirectory: string;
  readonly runIds: readonly [string, string];
  readonly manifestWriteObserver?: (manifest: NonSecretProvisionerManifest) => void;
}

export interface ProvisioningResumeOptions {
  readonly environment: NodeJS.ProcessEnv;
  readonly stateDirectory: string;
  readonly manifestWriteObserver?: (manifest: NonSecretProvisionerManifest) => void;
}

export interface ProvisioningCreateReport {
  readonly command: "create";
  readonly status: "complete";
  readonly daemonId: string;
  readonly manifestPath: string;
  readonly manifest: NonSecretProvisionerManifest;
}

export interface ProvisioningResumeReport {
  readonly command: "resume";
  readonly status: "complete";
  readonly daemonId: string;
  readonly manifestPath: string;
  readonly manifest: NonSecretProvisionerManifest;
  readonly alreadyComplete: boolean;
}

export type ProvisionerDiagnosticStage =
  | "state-directory"
  | "manifest"
  | "daemon"
  | "images"
  | "inventory"
  | "network"
  | "volume"
  | "container"
  | "safety-proof";

export interface ProvisionerDiagnosticCheck {
  readonly stage: ProvisionerDiagnosticStage;
  readonly check?: string;
  readonly passed: boolean;
  readonly message: string;
}

export interface ProvisionerDiagnosticReport {
  readonly command: "diagnose";
  readonly readOnly: true;
  readonly status: "passed" | "failed";
  readonly stateDirectory: string;
  readonly manifestPath: string;
  readonly daemonId?: string;
  readonly failedStage?: ProvisionerDiagnosticStage;
  readonly message: string;
  readonly checks: readonly ProvisionerDiagnosticCheck[];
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

export class BootstrapOperationError extends Error {
  constructor(
    readonly stage: BootstrapStage,
    readonly statePath: string,
    readonly manifest: BootstrapStateManifest,
  ) {
    super("PostgreSQL bootstrap failed closed; ambiguous resources were not removed");
    this.name = "BootstrapOperationError";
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

function parsePendingResource(value: unknown): PendingProvisioningResource | undefined {
  if (value === undefined) return undefined;
  if (
    !isRecord(value) ||
    !hasOnlyKeys(value, ["purpose", "kind", "name"]) ||
    (value.purpose !== "integration" && value.purpose !== "rehearsal") ||
    ![
      "network",
      "volume",
      "container",
      "manifest",
      "bootstrap-container",
      "secret-source",
      "final-container",
    ].includes(value.kind as string) ||
    typeof value.name !== "string" ||
    !resourceNamePattern.test(value.name)
  ) {
    throw new Error("Bootstrap ownership manifest is malformed");
  }
  return value as unknown as PendingProvisioningResource;
}

export function parseBootstrapStateManifest(
  value: unknown,
): BootstrapStateManifest {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(
      value,
      [
        "schemaVersion",
        "status",
        "updatedAt",
        "resourceManifestPath",
        "daemonId",
        "postgresImageReference",
        "targets",
      ],
      ["currentStage", "failureStage", "pendingResource", "uncertain"],
    ) ||
    value.schemaVersion !== 1 ||
    value.status !== "creating" && value.status !== "complete" && value.status !== "partial" ||
    !isValidManifestTimestamp(value.updatedAt) ||
    typeof value.resourceManifestPath !== "string" ||
    typeof value.daemonId !== "string" ||
    value.postgresImageReference !== postgresImageReference ||
    !Array.isArray(value.targets) ||
    value.targets.length !== 2
  ) {
    throw new Error("Bootstrap ownership manifest is malformed");
  }
  if (
    value.currentStage !== undefined &&
    !bootstrapStages.has(value.currentStage as BootstrapStage) ||
    value.failureStage !== undefined &&
    !bootstrapStages.has(value.failureStage as BootstrapStage)
  ) {
    throw new Error("Bootstrap ownership manifest is malformed");
  }
  if (value.uncertain !== undefined && value.uncertain !== true) {
    throw new Error("Bootstrap ownership manifest is malformed");
  }
  if (value.status === "partial" && value.failureStage === undefined) {
    throw new Error("Bootstrap ownership manifest is malformed");
  }
  if (
    value.status === "partial" &&
      (value.currentStage === undefined || value.pendingResource === undefined) ||
    value.status === "complete" &&
      (value.currentStage !== undefined ||
        value.failureStage !== undefined ||
        value.pendingResource !== undefined)
  ) {
    throw new Error("Bootstrap ownership manifest is malformed");
  }
  const parsedTargets = value.targets.map((targetValue, index) => {
    if (!isRecord(targetValue)) {
      throw new Error("Bootstrap ownership manifest is malformed");
    }
    const requiredKeys = [
      "purpose",
      "runId",
      "containerName",
      "containerId",
      "volumeName",
      "networkName",
      "networkAlias",
      "bootstrapContainerName",
      "databaseName",
      "roleName",
    ];
    const optionalKeys = [
      "bootstrapContainerId",
      "secretDirectory",
      "bootstrapSecretDirectory",
      "applicationCredentialReference",
      "clusterIdentity",
      "compatibilityVerifiedAt",
      "bootstrapCreatedAt",
      "bootstrapStartedAt",
      "databaseInitializedAt",
      "databaseVerifiedAt",
      "bootstrapStoppedAt",
      "bootstrapRemovedAt",
      "secretSourceDeletedAt",
      "finalStartedAt",
      "finalAttestedAt",
      "readyAt",
    ];
    if (!hasOnlyKeys(targetValue, requiredKeys, optionalKeys)) {
      throw new Error("Bootstrap ownership manifest is malformed");
    }
    const expectedPurpose = index === 0 ? "integration" : "rehearsal";
    if (
      targetValue.purpose !== expectedPurpose ||
      typeof targetValue.runId !== "string" ||
      typeof targetValue.containerName !== "string" ||
      typeof targetValue.containerId !== "string" ||
      typeof targetValue.volumeName !== "string" ||
      typeof targetValue.networkName !== "string" ||
      typeof targetValue.networkAlias !== "string" ||
      typeof targetValue.bootstrapContainerName !== "string" ||
      typeof targetValue.databaseName !== "string" ||
      typeof targetValue.roleName !== "string"
    ) {
      throw new Error("Bootstrap ownership manifest is malformed");
    }
    const runId = parseProvisionerRunId(targetValue.runId);
    const target = createPlannedTarget(expectedPurpose, runId);
    if (
      targetValue.containerName !== target.containerName ||
      targetValue.containerId !== parseDockerContainerId(targetValue.containerId) ||
      targetValue.volumeName !== target.volumeName ||
      targetValue.networkName !== target.networkName ||
      targetValue.networkAlias !== target.networkAlias ||
      targetValue.bootstrapContainerName !==
        parseDockerBootstrapContainerName(targetValue.bootstrapContainerName) ||
      targetValue.databaseName !== makeTargetDatabaseIdentifiers(runId).databaseName ||
      targetValue.roleName !== makeTargetDatabaseIdentifiers(runId).roleName
    ) {
      throw new Error("Bootstrap ownership manifest is malformed");
    }
    if (
      targetValue.bootstrapContainerId !== undefined &&
        (typeof targetValue.bootstrapContainerId !== "string" ||
          parseDockerContainerId(targetValue.bootstrapContainerId) !==
            targetValue.bootstrapContainerId) ||
      targetValue.secretDirectory !== undefined &&
        (typeof targetValue.secretDirectory !== "string" ||
          assertSafeBootstrapSecretPath(targetValue.secretDirectory) !==
            targetValue.secretDirectory) ||
      targetValue.bootstrapSecretDirectory !== undefined &&
        (typeof targetValue.bootstrapSecretDirectory !== "string" ||
          assertSafeBootstrapSecretPath(targetValue.bootstrapSecretDirectory) !==
            targetValue.bootstrapSecretDirectory)
      ||
      targetValue.clusterIdentity !== undefined &&
        (typeof targetValue.clusterIdentity !== "string" ||
          !/^[0-9]+$/.test(targetValue.clusterIdentity))
    ) {
      throw new Error("Bootstrap ownership manifest is malformed");
    }
    for (const key of [
      "compatibilityVerifiedAt",
      "bootstrapCreatedAt",
      "bootstrapStartedAt",
      "databaseInitializedAt",
      "databaseVerifiedAt",
      "bootstrapStoppedAt",
      "bootstrapRemovedAt",
      "secretSourceDeletedAt",
      "finalStartedAt",
      "finalAttestedAt",
      "readyAt",
    ] as const) {
      if (
        targetValue[key] !== undefined &&
        !isValidManifestTimestamp(targetValue[key])
      ) {
        throw new Error("Bootstrap ownership manifest is malformed");
      }
    }
    if (targetValue.applicationCredentialReference !== undefined) {
      assertValidSecretStateReference(
        targetValue.applicationCredentialReference as SecretStateReference,
      );
    }
    return targetValue as unknown as BootstrapTargetState;
  });
  if (parsedTargets[0]?.runId === parsedTargets[1]?.runId) {
    throw new Error("Bootstrap ownership manifest contains duplicate run IDs");
  }
  if (
    value.status === "complete" &&
    parsedTargets.some((target) =>
      target.readyAt === undefined ||
      target.bootstrapContainerId === undefined ||
      target.clusterIdentity === undefined
    )
  ) {
    throw new Error("Bootstrap ownership manifest is incomplete");
  }
  return {
    schemaVersion: 1,
    status: value.status,
    updatedAt: value.updatedAt,
    resourceManifestPath: value.resourceManifestPath,
    daemonId: value.daemonId,
    postgresImageReference,
    ...(value.currentStage === undefined
      ? {}
      : { currentStage: value.currentStage as BootstrapStage }),
    ...(value.failureStage === undefined
      ? {}
      : { failureStage: value.failureStage as BootstrapStage }),
    ...(value.pendingResource === undefined
      ? {}
      : { pendingResource: parsePendingResource(value.pendingResource) }),
    ...(value.uncertain === undefined ? {} : { uncertain: true }),
    targets: parsedTargets as unknown as BootstrapStateManifest["targets"],
  };
}

export function parseSecretStateManifest(value: unknown): SecretStateManifest {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(
      value,
      ["schemaVersion", "status", "updatedAt", "resourceManifestPath", "targets"],
    ) ||
    value.schemaVersion !== 1 ||
    value.status !== "creating" && value.status !== "complete" && value.status !== "partial" ||
    !isValidManifestTimestamp(value.updatedAt) ||
    typeof value.resourceManifestPath !== "string" ||
    !Array.isArray(value.targets) ||
    value.targets.length !== 2
  ) {
    throw new Error("Protected secret state manifest is malformed");
  }
  const targets = value.targets.map((targetValue, index) => {
    if (
      !isRecord(targetValue) ||
      !hasOnlyKeys(
        targetValue,
        [
          "purpose",
          "runId",
          "databaseName",
          "roleName",
          "secretDirectory",
          "bootstrapPasswordReference",
          "applicationPasswordReference",
          "bootstrapSqlReference",
          "applicationCredentialReference",
        ],
      ) ||
      targetValue.purpose !== (index === 0 ? "integration" : "rehearsal") ||
      typeof targetValue.runId !== "string" ||
      typeof targetValue.databaseName !== "string" ||
      typeof targetValue.roleName !== "string" ||
      typeof targetValue.secretDirectory !== "string"
    ) {
      throw new Error("Protected secret state manifest is malformed");
    }
    const runId = parseProvisionerRunId(targetValue.runId);
    const identifiers = makeTargetDatabaseIdentifiers(runId);
    if (
      targetValue.databaseName !== identifiers.databaseName ||
      targetValue.roleName !== identifiers.roleName ||
      assertSafeBootstrapSecretPath(targetValue.secretDirectory) !==
        targetValue.secretDirectory
    ) {
      throw new Error("Protected secret state manifest is malformed");
    }
    for (const key of [
      "bootstrapPasswordReference",
      "applicationPasswordReference",
      "bootstrapSqlReference",
      "applicationCredentialReference",
    ] as const) {
      assertValidSecretStateReference(targetValue[key] as SecretStateReference);
    }
    return targetValue as unknown as SecretStateTarget;
  });
  return {
    schemaVersion: 1,
    status: value.status,
    updatedAt: value.updatedAt,
    resourceManifestPath: value.resourceManifestPath,
    targets: targets as unknown as SecretStateManifest["targets"],
  };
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

function assertPrivateStateDirectory(path: string): string {
  if (!isAbsolute(path) || path.includes("\0") || path.split(sep).includes("..")) {
    throw new Error("Provisioner state directory must be an absolute safe path");
  }
  const absolutePath = resolve(path);
  if (absolutePath === sep || absolutePath !== path) {
    throw new Error("Provisioner state directory path is not canonical or is the filesystem root");
  }
  let current: string = sep;
  for (const component of absolutePath.split(sep).filter(Boolean)) {
    current = current === sep ? `${current}${component}` : `${current}${sep}${component}`;
    const stat = lstatOrNull(current);
    if (!stat || stat.isSymbolicLink() || !stat.isDirectory()) {
      throw new Error("Provisioner state directory path is unsafe or missing");
    }
  }
  const stat = lstatSync(absolutePath);
  const uid = process.getuid?.();
  if (
    realpathSync(absolutePath) !== absolutePath ||
    stat.isSymbolicLink() ||
    !stat.isDirectory() ||
    (stat.mode & 0o7777) !== 0o700 ||
    uid === undefined ||
    stat.uid !== uid
  ) {
    throw new Error("Provisioner state directory must be canonical, owned by this user, and mode 0700");
  }
  return absolutePath;
}

function parsePrivateJson(text: string, description: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error(`${description} is malformed`);
  }
}

function readProtectedFile(
  path: string,
  expectedMode: number,
  description: string,
): string {
  let descriptor: number | undefined;
  try {
    descriptor = openSync(path, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
    const stat = fstatSync(descriptor);
    const pathStat = lstatSync(path);
    const uid = process.getuid?.();
    if (
      !stat.isFile() ||
      stat.nlink !== 1 ||
      (stat.mode & 0o7777) !== expectedMode ||
      uid === undefined ||
      stat.uid !== uid ||
      pathStat.isSymbolicLink() ||
      !pathStat.isFile() ||
      pathStat.dev !== stat.dev ||
      pathStat.ino !== stat.ino ||
      realpathSync(path) !== path
    ) {
      throw new Error(`${description} has unsafe ownership or permissions`);
    }
    return readFileSync(descriptor, { encoding: "utf8" });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith(description)) {
      throw error;
    }
    throw new Error(`${description} is missing or unsafe`);
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
}

function assertProtectedDirectory(
  path: string,
  expectedParent: string | undefined,
  description: string,
): number {
  const uid = process.getuid?.();
  let descriptor: number | undefined;
  try {
    if (
      !isAbsolute(path) ||
      resolve(path) !== path ||
      expectedParent !== undefined && dirname(path) !== expectedParent ||
      realpathSync(path) !== path
    ) {
      throw new Error(`${description} has an unsafe path`);
    }
    const stat = lstatSync(path);
    if (
      stat.isSymbolicLink() ||
      !stat.isDirectory() ||
      (stat.mode & 0o7777) !== 0o700 ||
      uid === undefined ||
      stat.uid !== uid
    ) {
      throw new Error(`${description} has unsafe ownership or permissions`);
    }
    descriptor = openSync(
      path,
      fsConstants.O_RDONLY | fsConstants.O_DIRECTORY | fsConstants.O_NOFOLLOW,
    );
    const openedStat = fstatSync(descriptor);
    if (
      !openedStat.isDirectory() ||
      openedStat.dev !== stat.dev ||
      openedStat.ino !== stat.ino ||
      openedStat.uid !== uid ||
      (openedStat.mode & 0o7777) !== 0o700
    ) {
      throw new Error(`${description} changed during inspection`);
    }
    return descriptor;
  } catch (error) {
    if (descriptor !== undefined) closeSync(descriptor);
    if (error instanceof Error && error.message.startsWith(description)) {
      throw error;
    }
    throw new Error(`${description} is missing or unsafe`);
  }
}

function readApplicationCredential(
  secretDirectory: string,
  applicationPath: string,
): unknown {
  const secretDescriptor = assertProtectedDirectory(
    secretDirectory,
    undefined,
    "Protected secret directory",
  );
  let applicationDescriptor: number | undefined;
  let credentialDescriptor: number | undefined;
  try {
    const uid = process.getuid?.();
    const applicationStat = lstatSync(applicationPath);
    if (
      resolve(applicationPath) !== applicationPath ||
      dirname(applicationPath) !== secretDirectory ||
      realpathSync(applicationPath) !== applicationPath ||
      applicationStat.isSymbolicLink() ||
      !applicationStat.isDirectory() ||
      (applicationStat.mode & 0o7777) !== 0o700 ||
      uid === undefined ||
      applicationStat.uid !== uid
    ) {
      throw new Error("Application credential directory has unsafe ownership or permissions");
    }
    applicationDescriptor = openSync(
      `/proc/self/fd/${secretDescriptor}/application`,
      fsConstants.O_RDONLY | fsConstants.O_DIRECTORY | fsConstants.O_NOFOLLOW,
    );
    const openedApplicationStat = fstatSync(applicationDescriptor);
    if (
      !openedApplicationStat.isDirectory() ||
      openedApplicationStat.dev !== applicationStat.dev ||
      openedApplicationStat.ino !== applicationStat.ino ||
      openedApplicationStat.uid !== uid ||
      (openedApplicationStat.mode & 0o7777) !== 0o700
    ) {
      throw new Error("Application credential directory changed during inspection");
    }
    credentialDescriptor = openSync(
      `/proc/self/fd/${applicationDescriptor}/connection.json`,
      fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW,
    );
    const stat = fstatSync(credentialDescriptor);
    const credentialPath = join(applicationPath, "connection.json");
    const pathStat = lstatSync(credentialPath);
    if (
      !stat.isFile() ||
      stat.nlink !== 1 ||
      (stat.mode & 0o7777) !== 0o400 ||
      uid === undefined ||
      stat.uid !== uid ||
      pathStat.isSymbolicLink() ||
      !pathStat.isFile() ||
      pathStat.dev !== stat.dev ||
      pathStat.ino !== stat.ino ||
      realpathSync(credentialPath) !== credentialPath
    ) {
      throw new Error("Application credential file has unsafe ownership or permissions");
    }
    const contents = readFileSync(credentialDescriptor, { encoding: "utf8" });
    const parsed = parsePrivateJson(contents, "Application credential file");
    if (
      readdirSync(`/proc/self/fd/${secretDescriptor}`).sort().join("\0") !== "application" ||
      readdirSync(`/proc/self/fd/${applicationDescriptor}`).sort().join("\0") !== "connection.json"
    ) {
      throw new Error("Protected secret directories contain unexpected files");
    }
    return parsed;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Application credential")) {
      throw error;
    }
    throw new Error("Application credential file is missing or unsafe");
  } finally {
    if (credentialDescriptor !== undefined) closeSync(credentialDescriptor);
    if (applicationDescriptor !== undefined) closeSync(applicationDescriptor);
    closeSync(secretDescriptor);
  }
}

function assertVerifiedSecretMount(
  mount: SecretMountReport,
  expectedParent: string,
): void {
  if (
    mount.filesystemType !== "tmpfs" ||
    mount.target !== expectedParent ||
    !mount.options.includes("rw") ||
    !mount.options.includes("nosuid") ||
    !mount.options.includes("nodev")
  ) {
    throw new Error("Protected secret directory is not on a verified tmpfs");
  }
}

function assertExpectedConnectionCredential(
  value: unknown,
  target: SecretStateTarget,
  networkAlias: string,
): DisposablePostgresTarget {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(value, ["databaseUrl", "databaseName", "roleName", "runId"]) ||
    typeof value.databaseUrl !== "string" ||
    value.databaseName !== target.databaseName ||
    value.roleName !== target.roleName ||
    value.runId !== target.runId
  ) {
    throw new Error("Protected PostgreSQL application credential is malformed");
  }
  let url: URL;
  try {
    url = new URL(value.databaseUrl);
  } catch {
    throw new Error("Protected PostgreSQL application credential is malformed");
  }
  let username: string;
  let password: string;
  let databaseName: string;
  try {
    username = decodeURIComponent(url.username);
    password = decodeURIComponent(url.password);
    databaseName = decodeURIComponent(url.pathname.slice(1));
  } catch {
    throw new Error("Protected PostgreSQL application credential is malformed");
  }
  const passwordClasses = [
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /[0-9]/.test(password),
    /[^a-zA-Z0-9]/.test(password),
  ].filter(Boolean).length;
  if (
    (url.protocol !== "postgres:" && url.protocol !== "postgresql:") ||
    url.hostname.toLowerCase() !== networkAlias ||
    (url.port !== "" && url.port !== String(postgresNetworkPort)) ||
    url.pathname !== `/${target.databaseName}` ||
    databaseName !== target.databaseName ||
    username !== target.roleName ||
    password.length < 32 ||
    new Set(password).size < 16 ||
    passwordClasses < 3 ||
    url.search !== "" ||
    url.hash !== ""
  ) {
    throw new Error("Protected PostgreSQL application credential is malformed");
  }
  return {
    connectionString: value.databaseUrl,
    hostname: url.hostname.toLowerCase(),
    port: url.port === "" ? postgresNetworkPort : Number(url.port),
    databaseName,
    username,
  };
}

export interface ValidatedPostgresRecoveryState {
  readonly resourceManifest: NonSecretProvisionerManifest;
  readonly bootstrapState: BootstrapStateManifest;
  readonly secretState: SecretStateManifest;
  readonly targetConnections: readonly [
    DisposablePostgresTarget,
    DisposablePostgresTarget,
  ];
}

export async function validateExistingPostgresStateRecovery(
  stateDirectoryPath: string,
  mountInspector: SecretMountInspector = new FindmntMountInspector(),
  configuredSecretParent?: string,
): Promise<ValidatedPostgresRecoveryState> {
  const stateDirectory = assertPrivateStateDirectory(stateDirectoryPath);
  const resourceManifestPath = join(stateDirectory, provisionerManifestName);
  const secretState = parseSecretStateManifest(
    parsePrivateJson(
      readProtectedFile(
        join(stateDirectory, "secret-state.json"),
        0o600,
        "Protected secret state manifest",
      ),
      "Protected secret state manifest",
    ),
  );
  if (secretState.status !== "complete") {
    throw new Error("Protected PostgreSQL secret state is not complete");
  }
  const bootstrapState = parseBootstrapStateManifest(
    parsePrivateJson(
      readProtectedFile(
        join(stateDirectory, "bootstrap-state.json"),
        0o600,
        "Bootstrap state manifest",
      ),
      "Bootstrap state manifest",
    ),
  );
  if (bootstrapState.status !== "complete") {
    throw new Error("Protected PostgreSQL bootstrap state is not complete");
  }
  const resourceManifest = parseProvisionerManifestText(
    readProtectedFile(resourceManifestPath, 0o600, "Provisioner ownership manifest"),
  );
  if (resourceManifest.status !== "complete") {
    throw new Error("Wave 2 resource manifest is not complete");
  }
  if (
    resourceManifest.uncertain === true ||
    bootstrapState.uncertain === true ||
    bootstrapState.daemonId !== resourceManifest.daemonId ||
    bootstrapState.resourceManifestPath !== resourceManifestPath ||
    secretState.resourceManifestPath !== resourceManifestPath ||
    !isAbsolute(bootstrapState.resourceManifestPath) ||
    resolve(bootstrapState.resourceManifestPath) !== bootstrapState.resourceManifestPath
  ) {
    throw new Error("Persistent PostgreSQL manifests are incomplete or inconsistent");
  }
  if (
    secretState.targets[0]!.secretDirectory ===
    secretState.targets[1]!.secretDirectory
  ) {
    throw new Error("PostgreSQL targets must use independent protected secret directories");
  }

  const secretParent = configuredSecretParent ??
    dirname(secretState.targets[0]!.secretDirectory);
  const safeSecretParent = assertConfiguredSecretParent(secretParent);
  if (
    secretState.targets.some((target) =>
      dirname(target.secretDirectory) !== safeSecretParent
    )
  ) {
    throw new Error("Existing protected secret state uses a different secret parent");
  }
  const stateMount = await mountInspector.inspectMount(stateDirectory);
  if (
    stateMount.filesystemType === "tmpfs" &&
    (stateDirectory === stateMount.target ||
      stateDirectory.startsWith(`${stateMount.target.replace(/\/$/, "")}/`))
  ) {
    throw new Error("Provisioner state directory is on an ephemeral filesystem");
  }
  assertVerifiedSecretMount(
    await mountInspector.inspectMount(safeSecretParent),
    safeSecretParent,
  );

  const targetConnections: DisposablePostgresTarget[] = [];
  for (const [index, secretTarget] of secretState.targets.entries()) {
    const resourceTarget = resourceManifest.targets[index]!;
    const bootstrapTarget = bootstrapState.targets[index]!;
    const expectedTarget = createPlannedTarget(
      secretTarget.purpose,
      parseProvisionerRunId(secretTarget.runId),
    );
    const expectedReference = (prefix: string): SecretStateReference => ({
      provider: "private-file",
      referenceId: `${prefix}-${secretTarget.runId}`,
    });
    if (
      secretTarget.purpose !== (index === 0 ? "integration" : "rehearsal") ||
      !basename(secretTarget.secretDirectory).startsWith("cyberconnect-pg-secrets-") ||
      resourceTarget.purpose !== secretTarget.purpose ||
      bootstrapTarget.purpose !== secretTarget.purpose ||
      resourceTarget.runId !== secretTarget.runId ||
      bootstrapTarget.runId !== secretTarget.runId ||
      resourceTarget.containerName !== bootstrapTarget.containerName ||
      resourceTarget.containerId !== bootstrapTarget.containerId ||
      resourceTarget.volumeName !== bootstrapTarget.volumeName ||
      resourceTarget.networkName !== bootstrapTarget.networkName ||
      resourceTarget.networkAlias !== bootstrapTarget.networkAlias ||
      bootstrapTarget.databaseName !== secretTarget.databaseName ||
      bootstrapTarget.roleName !== secretTarget.roleName ||
      secretTarget.databaseName !== makeTargetDatabaseIdentifiers(secretTarget.runId).databaseName ||
      secretTarget.roleName !== makeTargetDatabaseIdentifiers(secretTarget.runId).roleName ||
      bootstrapTarget.containerName !== expectedTarget.containerName ||
      bootstrapTarget.volumeName !== expectedTarget.volumeName ||
      bootstrapTarget.networkName !== expectedTarget.networkName ||
      bootstrapTarget.networkAlias !== expectedTarget.networkAlias ||
      bootstrapTarget.secretDirectory !== secretTarget.secretDirectory ||
      bootstrapTarget.bootstrapSecretDirectory !== join(secretTarget.secretDirectory, "bootstrap") ||
      bootstrapTarget.applicationCredentialReference?.provider !== "private-file" ||
      bootstrapTarget.applicationCredentialReference?.referenceId !== `connection-${secretTarget.runId}` ||
      secretTarget.bootstrapPasswordReference.provider !== "private-file" ||
      secretTarget.bootstrapPasswordReference.referenceId !== expectedReference("bootstrap").referenceId ||
      secretTarget.applicationPasswordReference.provider !== "private-file" ||
      secretTarget.applicationPasswordReference.referenceId !== expectedReference("application").referenceId ||
      secretTarget.bootstrapSqlReference.provider !== "private-file" ||
      secretTarget.bootstrapSqlReference.referenceId !== expectedReference("sql").referenceId ||
      secretTarget.applicationCredentialReference.provider !== "private-file" ||
      secretTarget.applicationCredentialReference.referenceId !== expectedReference("connection").referenceId
    ) {
      throw new Error("Persistent PostgreSQL manifest target identities are inconsistent");
    }
    const lifecycle = [
      bootstrapTarget.compatibilityVerifiedAt,
      bootstrapTarget.bootstrapCreatedAt,
      bootstrapTarget.bootstrapStartedAt,
      bootstrapTarget.databaseInitializedAt,
      bootstrapTarget.databaseVerifiedAt,
      bootstrapTarget.bootstrapStoppedAt,
      bootstrapTarget.bootstrapRemovedAt,
      bootstrapTarget.secretSourceDeletedAt,
      bootstrapTarget.finalStartedAt,
      bootstrapTarget.finalAttestedAt,
      bootstrapTarget.readyAt,
    ];
    const lifecycleTimes = lifecycle.map((timestamp) =>
      timestamp === undefined ? Number.NaN : Date.parse(timestamp)
    );
    if (
      bootstrapTarget.containerId === undefined ||
      bootstrapTarget.bootstrapContainerId === undefined ||
      bootstrapTarget.clusterIdentity === undefined ||
      lifecycleTimes.some((timestamp) => !Number.isFinite(timestamp)) ||
      lifecycleTimes.some((timestamp, index) =>
        index > 0 && timestamp < lifecycleTimes[index - 1]!
      )
    ) {
      throw new Error("PostgreSQL bootstrap retirement evidence is incomplete");
    }

    const secretDescriptor = assertProtectedDirectory(
      secretTarget.secretDirectory,
      safeSecretParent,
      "Protected secret directory",
    );
    closeSync(secretDescriptor);
    assertVerifiedSecretMount(
      await mountInspector.inspectMount(secretTarget.secretDirectory),
      safeSecretParent,
    );
    if (lstatOrNull(bootstrapTarget.bootstrapSecretDirectory!) !== null) {
      throw new Error("Retired bootstrap secret source is unexpectedly present");
    }

    const applicationPath = join(secretTarget.secretDirectory, "application");
    const credential = readApplicationCredential(
      secretTarget.secretDirectory,
      applicationPath,
    );
    targetConnections.push(assertExpectedConnectionCredential(
      credential,
      secretTarget,
      expectedTarget.networkAlias,
    ));
  }

  return {
    resourceManifest,
    bootstrapState,
    secretState,
    targetConnections: [targetConnections[0]!, targetConnections[1]!],
  };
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

  loadExisting(): NonSecretProvisionerManifest {
    if (this.initialized) {
      throw new Error("Provisioner ownership manifest is already loaded");
    }
    const manifest = parseProvisionerManifestText(
      readProtectedFile(
        this.manifestPath,
        0o600,
        "Provisioner ownership manifest",
      ),
    );
    this.initialized = true;
    return manifest;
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

function writeAtomicStateFile(
      stateDirectory: string,
      manifestPath: string,
      value: unknown,
    ): void {
      const directoryStat = lstatSync(stateDirectory);
      if (
        directoryStat.isSymbolicLink() ||
        !directoryStat.isDirectory() ||
        (directoryStat.mode & 0o777) !== 0o700
      ) {
        throw new Error("Provisioner state directory is unsafe");
      }
      const temporaryPath = `${manifestPath}.tmp-${randomUUID()}`;
      let fileDescriptor: number | undefined;
      try {
        fileDescriptor = openSync(temporaryPath, "wx", 0o600);
        chmodSync(temporaryPath, 0o600);
        writeFileSync(
          fileDescriptor,
          `${JSON.stringify(value, null, 2)}\n`,
          "utf8",
        );
        fsyncSync(fileDescriptor);
        closeSync(fileDescriptor);
        fileDescriptor = undefined;
        renameSync(temporaryPath, manifestPath);
        const directoryDescriptor = openSync(stateDirectory, "r");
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

class BootstrapStateStore {
      readonly manifestPath: string;
      private initialized = false;

      constructor(
        private readonly stateDirectory: string,
        private readonly observer?: (manifest: BootstrapStateManifest) => void,
      ) {
        this.manifestPath = resolve(stateDirectory, "bootstrap-state.json");
      }

      initialize(manifest: BootstrapStateManifest): void {
        if (lstatOrNull(this.manifestPath) !== null) {
          throw new Error("Bootstrap state directory already contains a state manifest");
        }
        this.observer?.(manifest);
        writeAtomicStateFile(
          this.stateDirectory,
          this.manifestPath,
          parseBootstrapStateManifest(manifest),
        );
        this.initialized = true;
      }

      read(): BootstrapStateManifest | null {
        const path = lstatOrNull(this.manifestPath);
        if (path === null) return null;
        if (
          path.isSymbolicLink() ||
          !path.isFile() ||
          path.nlink !== 1 ||
          (path.mode & 0o777) !== 0o600
        ) {
          throw new Error("Bootstrap state manifest path is unsafe");
        }
        return parseBootstrapStateManifest(
          JSON.parse(readFileSync(this.manifestPath, "utf8")),
        );
      }

      write(manifest: BootstrapStateManifest): void {
        if (!this.initialized) {
          throw new Error("Bootstrap state manifest has not been initialized");
        }
        const current = lstatOrNull(this.manifestPath);
        if (
          current === null ||
          current.isSymbolicLink() ||
          !current.isFile() ||
          current.nlink !== 1 ||
          (current.mode & 0o777) !== 0o600
        ) {
          throw new Error("Bootstrap state manifest path is unsafe");
        }
        const validated = parseBootstrapStateManifest(manifest);
        this.observer?.(validated);
        writeAtomicStateFile(this.stateDirectory, this.manifestPath, validated);
      }
    }

class SecretStateStore {
      readonly manifestPath: string;
      private initialized = false;

      constructor(
        private readonly stateDirectory: string,
        private readonly observer?: (manifest: SecretStateManifest) => void,
      ) {
        this.manifestPath = resolve(stateDirectory, "secret-state.json");
      }

      initialize(manifest: SecretStateManifest): void {
        if (lstatOrNull(this.manifestPath) !== null) {
          throw new Error("Provisioner state directory already contains secret state");
        }
        this.observer?.(manifest);
        writeAtomicStateFile(
          this.stateDirectory,
          this.manifestPath,
          parseSecretStateManifest(manifest),
        );
        this.initialized = true;
      }

      read(): SecretStateManifest | null {
        const path = lstatOrNull(this.manifestPath);
        if (path === null) return null;
        if (
          path.isSymbolicLink() ||
          !path.isFile() ||
          path.nlink !== 1 ||
          (path.mode & 0o777) !== 0o600
        ) {
          throw new Error("Protected secret state manifest path is unsafe");
        }
        return parseSecretStateManifest(
          JSON.parse(readFileSync(this.manifestPath, "utf8")),
        );
      }

      write(manifest: SecretStateManifest): void {
        if (!this.initialized) {
          throw new Error("Protected secret state manifest has not been initialized");
        }
        const current = lstatOrNull(this.manifestPath);
        if (
          current === null ||
          current.isSymbolicLink() ||
          !current.isFile() ||
          current.nlink !== 1 ||
          (current.mode & 0o777) !== 0o600
        ) {
          throw new Error("Protected secret state manifest path is unsafe");
        }
        const validated = parseSecretStateManifest(manifest);
        this.observer?.(validated);
        writeAtomicStateFile(this.stateDirectory, this.manifestPath, validated);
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

function initialBootstrapStateManifest(
  resourceManifest: NonSecretProvisionerManifest,
  resourceManifestPath: string,
): BootstrapStateManifest {
  const targets = resourceManifest.targets.map((target): BootstrapTargetState => {
    const identifiers = makeTargetDatabaseIdentifiers(target.runId);
    const bootstrapContainerName = parseDockerBootstrapContainerName(
      `cyberconnect-postgres-bootstrap-${target.runId}`,
    );
    return {
      purpose: target.purpose,
      runId: target.runId,
      containerName: target.containerName,
      containerId: target.containerId!,
      volumeName: target.volumeName,
      networkName: target.networkName,
      networkAlias: target.networkAlias,
      bootstrapContainerName,
      databaseName: identifiers.databaseName,
      roleName: identifiers.roleName,
    };
  }) as unknown as BootstrapStateManifest["targets"];
  return {
    schemaVersion: 1,
    status: "creating",
    updatedAt: new Date().toISOString(),
    resourceManifestPath: resolve(resourceManifestPath),
    daemonId: resourceManifest.daemonId,
    postgresImageReference,
    currentStage: "compatibility-intent",
    pendingResource: {
      purpose: "integration",
      kind: "manifest",
      name: "bootstrap-state.json",
    },
    targets,
  };
}

function withBootstrapStateUpdate(
  manifest: BootstrapStateManifest,
  patch: Partial<BootstrapStateManifest>,
): BootstrapStateManifest {
  return parseBootstrapStateManifest({
    ...manifest,
    ...patch,
    updatedAt: new Date().toISOString(),
  });
}

function updateBootstrapTarget(
  manifest: BootstrapStateManifest,
  purpose: PostgresTargetPurpose,
  patch: Partial<BootstrapTargetState>,
): BootstrapStateManifest {
  const targets = manifest.targets.map((target) =>
    target.purpose === purpose ? { ...target, ...patch } : target
  ) as unknown as BootstrapStateManifest["targets"];
  return withBootstrapStateUpdate(manifest, { targets });
}

function initialSecretStateManifest(
  resourceManifestPath: string,
  targets: readonly [BootstrapTargetState, BootstrapTargetState],
  secretDirectories: readonly [string, string],
): SecretStateManifest {
  const secretTargets = targets.map((target, index): SecretStateTarget => ({
    purpose: target.purpose,
    runId: target.runId,
    databaseName: target.databaseName,
    roleName: target.roleName,
    secretDirectory: secretDirectories[index]!,
    bootstrapPasswordReference: {
      provider: "private-file",
      referenceId: `bootstrap-${target.runId}`,
    },
    applicationPasswordReference: {
      provider: "private-file",
      referenceId: `application-${target.runId}`,
    },
    bootstrapSqlReference: {
      provider: "private-file",
      referenceId: `sql-${target.runId}`,
    },
    applicationCredentialReference: {
      provider: "private-file",
      referenceId: `connection-${target.runId}`,
    },
  })) as unknown as SecretStateManifest["targets"];
  return {
    schemaVersion: 1,
    status: "creating",
    updatedAt: new Date().toISOString(),
    resourceManifestPath,
    targets: secretTargets,
  };
}

function withSecretStateUpdate(
  manifest: SecretStateManifest,
  patch: Partial<SecretStateManifest>,
): SecretStateManifest {
  return parseSecretStateManifest({
    ...manifest,
    ...patch,
    updatedAt: new Date().toISOString(),
  });
}

function updateSecretTarget(
  manifest: SecretStateManifest,
  purpose: PostgresTargetPurpose,
  patch: Partial<SecretStateTarget>,
): SecretStateManifest {
  const targets = manifest.targets.map((target) =>
    target.purpose === purpose ? { ...target, ...patch } : target
  ) as unknown as SecretStateManifest["targets"];
  return withSecretStateUpdate(manifest, { targets });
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
): string {
  const attachedIds = Object.keys(network.Containers ?? []).map((id) => id.toLowerCase());
  const attachmentValid = containerId === undefined
    ? attachedIds.length === 0
    : attachedIds.length === 0 ||
      attachedIds.length === 1 && attachedIds[0] === containerId;
  const createdAt = normalizeDockerTimestamp(network.Created);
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
  return createdAt;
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

function safeBootstrapSummary(
  manifest: BootstrapStateManifest,
): Array<{
  purpose: PostgresTargetPurpose;
  bootstrapContainerId?: DockerContainerId;
  clusterIdentity?: string;
  readyAt?: string;
}> {
  return manifest.targets.map((target) => ({
    purpose: target.purpose,
    ...(target.bootstrapContainerId === undefined
      ? {}
      : { bootstrapContainerId: target.bootstrapContainerId }),
    ...(target.clusterIdentity === undefined
      ? {}
      : { clusterIdentity: target.clusterIdentity }),
    ...(target.readyAt === undefined ? {} : { readyAt: target.readyAt }),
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
    currentManifest = updateManifestTarget(currentManifest, target.purpose, {
      networkId: createdNetworkId,
    });
    store.write(currentManifest);

    currentStage = "network-attestation";
    currentManifest = withManifestUpdate(currentManifest, { currentStage });
    store.write(currentManifest);
    const networkCreatedAt = verifyNetworkInspection(
      target,
      await docker.inspectNetwork(createdNetworkId),
      createdNetworkId,
    );
    currentManifest = updateManifestTarget(currentManifest, target.purpose, {
      networkCreatedAt,
    });
    store.write(currentManifest);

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
    const inspectedNetworkCreatedAt = verifyNetworkInspection(
      target,
      network,
      expectedNetworkId,
      createdContainerId,
    );
    const recordedTarget = currentManifest.targets.find(
      (entry) => entry.purpose === target.purpose,
    );
    if (
      !recordedTarget?.volumeCreatedAt ||
      !recordedTarget.networkCreatedAt ||
      !sameManifestTimestamp(inspectedNetworkCreatedAt, recordedTarget.networkCreatedAt) ||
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

function manifestTargetHasResourceData(target: ProvisionerTargetManifest): boolean {
  return target.networkId !== undefined ||
    target.networkCreatedAt !== undefined ||
    target.volumeCreatedAt !== undefined ||
    target.containerId !== undefined ||
    target.containerCreatedAt !== undefined;
}

function assertResumableManifest(manifest: NonSecretProvisionerManifest): void {
  if (manifest.uncertain === true) {
    throw new Error("Uncertain PostgreSQL ownership state cannot be resumed automatically");
  }
  if (manifest.status === "complete") return;
  if (manifest.status !== "partial" && manifest.status !== "creating") {
    throw new Error("Only an existing partial PostgreSQL manifest can be resumed");
  }

  const [integration, rehearsal] = manifest.targets;
  if (
    !integration.networkId ||
    !integration.volumeCreatedAt ||
    !integration.containerId ||
    (integration.containerCreatedAt !== undefined &&
      !isValidManifestTimestamp(integration.containerCreatedAt))
  ) {
    throw new Error("Integration resource identities are incomplete and cannot be resumed safely");
  }
  const stage = manifest.currentStage;
  const pending = manifest.pendingResource;
  const rehearsalNetworkTimestampPending = rehearsal.networkId !== undefined &&
    rehearsal.networkCreatedAt === undefined &&
    (stage === "network-create" || stage === "network-attestation") &&
    pending?.purpose === "rehearsal" &&
    pending.kind === "network" &&
    pending.name === rehearsal.networkName;
  if (
    rehearsal.networkId === undefined && rehearsal.networkCreatedAt !== undefined ||
    rehearsal.networkId !== undefined &&
      rehearsal.networkCreatedAt === undefined &&
      !rehearsalNetworkTimestampPending ||
    rehearsal.volumeCreatedAt !== undefined && rehearsal.networkId === undefined ||
    rehearsal.containerId !== undefined &&
      (rehearsal.networkId === undefined || rehearsal.volumeCreatedAt === undefined) ||
    rehearsal.containerCreatedAt !== undefined && rehearsal.containerId === undefined
  ) {
    throw new Error("Rehearsal resource identities are inconsistent and cannot be resumed safely");
  }

  if (manifest.status === "partial" && manifest.failureStage !== stage) {
    throw new Error("Partial PostgreSQL manifest has inconsistent failure state");
  }
  if (stage === undefined) {
    if (pending !== undefined || !rehearsal.containerCreatedAt) {
      throw new Error("PostgreSQL manifest has no safe recovery checkpoint");
    }
    return;
  }
  if (!pending) {
    throw new Error("PostgreSQL manifest recovery checkpoint is missing its pending resource");
  }

  const pendingMatches = (purpose: PostgresTargetPurpose, kind: PendingProvisioningResource["kind"], name: string) =>
    pending.purpose === purpose && pending.kind === kind && pending.name === name;
  if (
    stage === "container-attestation" &&
      pendingMatches("integration", "container", integration.containerName) &&
      !manifestTargetHasResourceData(rehearsal)
  ) {
    return;
  }
  if (stage === "manifest-finalize") {
    if (
      !integration.containerCreatedAt ||
      !rehearsal.networkId ||
      !rehearsal.networkCreatedAt ||
      !rehearsal.volumeCreatedAt ||
      !rehearsal.containerId ||
      !rehearsal.containerCreatedAt ||
      !pendingMatches("rehearsal", "manifest", provisionerManifestName)
    ) {
      throw new Error("PostgreSQL manifest-finalize checkpoint is inconsistent");
    }
    return;
  }

  const rehearsalPendingKind = stage.startsWith("network-")
    ? "network"
    : stage.startsWith("volume-")
      ? "volume"
      : "container";
  const isRehearsalResourceStage =
    stage === "network-create" ||
    stage === "network-attestation" ||
    stage === "volume-create" ||
    stage === "volume-attestation" ||
    stage === "container-create" ||
    stage === "container-attestation";
  if (
    !isRehearsalResourceStage ||
    !pendingMatches("rehearsal", rehearsalPendingKind, rehearsalTargetName(rehearsal, rehearsalPendingKind)) ||
    !integration.containerCreatedAt
  ) {
    throw new Error("PostgreSQL manifest has an unsupported or inconsistent recovery checkpoint");
  }
}

function rehearsalTargetName(
  target: ProvisionerTargetManifest,
  kind: PendingProvisioningResource["kind"],
): string {
  if (kind === "network") return target.networkName;
  if (kind === "volume") return target.volumeName;
  return target.containerName;
}

function manifestResourceNameIsPresent(
  inventory: ResourceInventory,
  kind: "container" | "volume" | "network",
  name: string,
): boolean {
  const names = kind === "container"
    ? inventory.containerNames
    : kind === "volume"
      ? inventory.volumeNames
      : inventory.networkNames;
  return names.includes(name);
}

async function assertManifestResourceListed(
  docker: DockerReadOnlyAdapter,
  kind: "container" | "volume" | "network",
  name: string,
  shouldExist: boolean,
): Promise<void> {
  const inventory = await inspectInventory(docker);
  if (manifestResourceNameIsPresent(inventory, kind, name) !== shouldExist) {
    throw new Error(shouldExist
      ? `Recorded PostgreSQL ${kind} is missing from Docker inventory`
      : `Unrecorded PostgreSQL ${kind} already occupies its planned name`);
  }
}

async function attestRecordedCreatedTarget(
  docker: DockerProvisioningAdapter,
  manifestTarget: ProvisionerTargetManifest,
  target: PlannedPostgresTarget,
): Promise<{ readonly manifest: ProvisionerTargetManifest; readonly proof: DisposablePostgresContainerProof }> {
  if (
    !manifestTarget.networkId ||
    !manifestTarget.volumeCreatedAt ||
    !manifestTarget.containerId
  ) {
    throw new Error("Recorded PostgreSQL resource identities are incomplete");
  }
  await Promise.all([
    assertManifestResourceListed(docker, "network", target.networkName, true),
    assertManifestResourceListed(docker, "volume", target.volumeName, true),
    assertManifestResourceListed(docker, "container", target.containerName, true),
  ]);
  const [container, image, network, volume, attachedContainerIds] = await Promise.all([
    docker.inspectContainer(manifestTarget.containerId),
    docker.inspectImage(postgresImageReference),
    docker.inspectNetwork(manifestTarget.networkId),
    docker.inspectVolume(target.volumeName),
    docker.listContainersUsingVolume(target.volumeName),
  ]);
  if (image === null) {
    throw new Error("Pinned PostgreSQL image is unavailable during recovery");
  }
  verifyPostgresImage(image);
  if (
    network.Id !== manifestTarget.networkId ||
    !sameManifestTimestamp(volume.CreatedAt, manifestTarget.volumeCreatedAt) ||
    container.Image !== image.Id ||
    !hasExactRecordValues(container.Config.Labels, target.containerLabels)
  ) {
    throw new Error("Recorded PostgreSQL resource identity changed during recovery");
  }
  const networkCreatedAt = verifyNetworkInspection(
    target,
    network,
    manifestTarget.networkId,
    manifestTarget.containerId,
  );
  verifyVolumeInspection(target, volume, Date.parse(manifestTarget.volumeCreatedAt));
  const proof = assertRecoverableCreatedDisposablePostgresContainer(
    disposableTargetForAttestation(target),
    manifestTarget.containerId,
    target.runId,
    container,
    image,
    network,
    [volume],
    attachedContainerIds,
  );
  const inspectedCreatedAt = new Date(Date.parse(container.Created)).toISOString();
  if (
    manifestTarget.containerCreatedAt !== undefined &&
    inspectedCreatedAt !== manifestTarget.containerCreatedAt
  ) {
    throw new Error("Recorded PostgreSQL container creation time changed during recovery");
  }
  return {
    manifest: {
      ...manifestTarget,
      networkCreatedAt,
      containerCreatedAt: manifestTarget.containerCreatedAt ?? inspectedCreatedAt,
    },
    proof,
  };
}

function sameManifestTimestamp(actual: string, expected: string): boolean {
  const parsed = Date.parse(actual);
  return Number.isFinite(parsed) && new Date(parsed).toISOString() === expected;
}

async function reconcileResumedTarget(
  docker: DockerProvisioningAdapter,
  store: ProvisionerManifestStore,
  manifest: NonSecretProvisionerManifest,
  target: PlannedPostgresTarget,
): Promise<NonSecretProvisionerManifest> {
  let currentManifest = manifest;
  let currentStage: ProvisioningStage = manifest.currentStage ?? "network-create";
  let pending = manifest.pendingResource ?? pendingResourceForTargetStage(target, currentStage);
  const markStage = (stage: ProvisioningStage) => {
    currentStage = stage;
    const kind = stage === "network-create" || stage === "network-attestation"
      ? "network"
      : stage === "volume-create" || stage === "volume-attestation"
        ? "volume"
        : "container";
    pending = { purpose: target.purpose, kind, name: rehearsalTargetName(
      currentManifest.targets[1]!,
      kind,
    ) };
    currentManifest = withManifestUpdate(currentManifest, {
      status: "creating",
      currentStage: stage,
      failureStage: undefined,
      pendingResource: pending,
      uncertain: undefined,
    });
    store.write(currentManifest);
  };
  const targetManifest = () => currentManifest.targets[1]!;
  try {
    let recorded = targetManifest();
    let network: DockerNetworkInspection;
    if (recorded.networkId) {
      await assertManifestResourceListed(docker, "network", target.networkName, true);
      markStage("network-attestation");
      network = await docker.inspectNetwork(recorded.networkId);
      const networkCreatedAt = verifyNetworkInspection(target, network, recorded.networkId);
      if (networkCreatedAt !== recorded.networkCreatedAt) {
        currentManifest = updateManifestTarget(currentManifest, "rehearsal", { networkCreatedAt });
        store.write(currentManifest);
      }
    } else {
      if (recorded.networkCreatedAt || manifestResourceNameIsPresent(
        await inspectInventory(docker),
        "network",
        target.networkName,
      )) {
        throw new Error("Unrecorded rehearsal network state is ambiguous");
      }
      markStage("network-create");
      const networkId = parseDockerNetworkId(await docker.createNetwork(target));
      recorded = { ...targetManifest(), networkId };
      currentManifest = updateManifestTarget(currentManifest, "rehearsal", recorded);
      store.write(currentManifest);
      markStage("network-attestation");
      network = await docker.inspectNetwork(networkId);
      const networkCreatedAt = verifyNetworkInspection(target, network, networkId);
      currentManifest = updateManifestTarget(currentManifest, "rehearsal", { networkCreatedAt });
      store.write(currentManifest);
    }

    recorded = targetManifest();
    let volume: DockerVolumeInspection;
    if (recorded.volumeCreatedAt) {
      await assertManifestResourceListed(docker, "volume", target.volumeName, true);
      markStage("volume-attestation");
      volume = await docker.inspectVolume(target.volumeName);
      if (!sameManifestTimestamp(volume.CreatedAt, recorded.volumeCreatedAt)) {
        throw new Error("Recorded rehearsal volume creation time changed during recovery");
      }
      verifyVolumeInspection(target, volume, Date.parse(recorded.volumeCreatedAt));
    } else {
      if (recorded.containerId || manifestResourceNameIsPresent(
        await inspectInventory(docker),
        "volume",
        target.volumeName,
      )) {
        throw new Error("Unrecorded rehearsal volume state is ambiguous");
      }
      markStage("volume-create");
      const volumeCreateStartedAt = Date.now();
      const volumeName = await docker.createVolume(target);
      if (volumeName.trim() !== target.volumeName) {
        throw new Error("Docker returned an unexpected rehearsal volume name");
      }
      markStage("volume-attestation");
      volume = await docker.inspectVolume(target.volumeName);
      const createdAt = verifyVolumeInspection(target, volume, volumeCreateStartedAt);
      currentManifest = updateManifestTarget(currentManifest, "rehearsal", {
        volumeCreatedAt: createdAt,
      });
      store.write(currentManifest);
    }

    recorded = targetManifest();
    let container: DockerContainerInspection;
    if (recorded.containerId) {
      await assertManifestResourceListed(docker, "container", target.containerName, true);
      markStage("container-attestation");
      container = await docker.inspectContainer(recorded.containerId);
    } else {
      if (manifestResourceNameIsPresent(
        await inspectInventory(docker),
        "container",
        target.containerName,
      )) {
        throw new Error("Unrecorded rehearsal container already occupies its planned name");
      }
      markStage("container-create");
      const containerId = parseDockerContainerId(await docker.createContainer(target));
      currentManifest = updateManifestTarget(currentManifest, "rehearsal", { containerId });
      store.write(currentManifest);
      markStage("container-attestation");
      container = await docker.inspectContainer(containerId);
    }

    const image = await docker.inspectImage(postgresImageReference);
    if (!image) throw new Error("Pinned PostgreSQL image is unavailable during recovery");
    verifyPostgresImage(image);
    const [currentNetwork, currentVolume, attachedContainerIds] = await Promise.all([
      docker.inspectNetwork(target.networkName),
      docker.inspectVolume(target.volumeName),
      docker.listContainersUsingVolume(target.volumeName),
    ]);
    recorded = targetManifest();
    const inspectedNetworkCreatedAt = verifyNetworkInspection(
      target,
      currentNetwork,
      recorded.networkId!,
      recorded.containerId,
    );
    if (
      currentNetwork.Id !== recorded.networkId ||
      !recorded.networkCreatedAt ||
      !sameManifestTimestamp(inspectedNetworkCreatedAt, recorded.networkCreatedAt) ||
      !recorded.volumeCreatedAt ||
      !sameManifestTimestamp(currentVolume.CreatedAt, recorded.volumeCreatedAt) ||
      container.Image !== image.Id ||
      !hasExactRecordValues(container.Config.Labels, target.containerLabels)
    ) {
      throw new Error("Recorded rehearsal resource identity changed during recovery");
    }
    verifyVolumeInspection(target, currentVolume, Date.parse(recorded.volumeCreatedAt));
    const proof = assertRecoverableCreatedDisposablePostgresContainer(
      disposableTargetForAttestation(target),
      recorded.containerId!,
      target.runId,
      container,
      image,
      currentNetwork,
      [currentVolume],
      attachedContainerIds,
    );
    const containerCreatedAt = new Date(Date.parse(container.Created)).toISOString();
    if (
      recorded.containerCreatedAt !== undefined &&
      recorded.containerCreatedAt !== containerCreatedAt
    ) {
      throw new Error("Recorded rehearsal container creation time changed during recovery");
    }
    currentManifest = updateManifestTarget(currentManifest, "rehearsal", {
      containerCreatedAt,
      networkId: proof.networkId as DockerNetworkId,
    });
    currentManifest = withManifestUpdate(currentManifest, {
      status: "creating",
      currentStage: undefined,
      failureStage: undefined,
      pendingResource: undefined,
      uncertain: undefined,
    });
    store.write(currentManifest);
    return currentManifest;
  } catch (error) {
    throw persistPartialFailure(
      store,
      currentManifest,
      currentStage,
      pending,
      isUncertainMutationError(error),
    );
  }
}

export async function resumePostgresResources(
  docker: DockerProvisioningAdapter,
  options: ProvisioningResumeOptions,
): Promise<ProvisioningResumeReport> {
  const stateDirectory = assertPrivateStateDirectory(options.stateDirectory);
  const store = new ProvisionerManifestStore(
    stateDirectory,
    options.manifestWriteObserver,
  );
  let manifest = store.loadExisting();
  assertResumableManifest(manifest);

  const daemon = await inspectDockerDaemon(docker, options.environment);
  if (!daemon.suitable || daemon.daemonId !== manifest.daemonId) {
    throw new Error("Recovery Docker daemon identity does not match the ownership manifest");
  }
  await authorizeExclusiveDaemonControl(daemon.daemonId);
  if (manifest.status === "complete") {
    return {
      command: "resume",
      status: "complete",
      daemonId: manifest.daemonId,
      manifestPath: store.manifestPath,
      manifest,
      alreadyComplete: true,
    };
  }
  const images = await verifyImages(docker);
  if (images.some((image) => image.status !== "verified")) {
    throw new Error("The exact pinned PostgreSQL and Node images must already be verified locally");
  }

  const integrationTarget = createPlannedTarget("integration", manifest.targets[0].runId);
  const integrationAttestation = await attestRecordedCreatedTarget(
    docker,
    manifest.targets[0],
    integrationTarget,
  );
  if (
    manifest.targets[0].containerCreatedAt !== integrationAttestation.manifest.containerCreatedAt ||
    manifest.targets[0].networkCreatedAt !== integrationAttestation.manifest.networkCreatedAt
  ) {
    manifest = updateManifestTarget(manifest, "integration", integrationAttestation.manifest);
    store.write(manifest);
  }

  const rehearsalTarget = createPlannedTarget("rehearsal", manifest.targets[1].runId);
  if (manifest.currentStage === "container-attestation" &&
      manifest.pendingResource?.purpose === "integration") {
    manifest = withManifestUpdate(manifest, {
      status: "creating",
      currentStage: "network-create",
      failureStage: undefined,
      pendingResource: {
        purpose: "rehearsal",
        kind: "network",
        name: rehearsalTarget.networkName,
      },
      uncertain: undefined,
    });
    store.write(manifest);
  }
  manifest = await reconcileResumedTarget(docker, store, manifest, rehearsalTarget);

  const finalizingManifest = withManifestUpdate(manifest, {
    currentStage: "manifest-finalize",
    pendingResource: {
      purpose: "rehearsal",
      kind: "manifest",
      name: provisionerManifestName,
    },
  });
  store.write(finalizingManifest);
  manifest = withManifestUpdate(finalizingManifest, {
    status: "complete",
    currentStage: undefined,
    failureStage: undefined,
    pendingResource: undefined,
    uncertain: undefined,
  });
  store.write(manifest);
  return {
    command: "resume",
    status: "complete",
    daemonId: daemon.daemonId,
    manifestPath: store.manifestPath,
    manifest,
    alreadyComplete: false,
  };
}

export async function diagnosePostgresRecovery(
  docker: DockerRecoveryDiagnosticAdapter,
  options: { readonly environment: NodeJS.ProcessEnv; readonly stateDirectory: string },
): Promise<ProvisionerDiagnosticReport> {
  const checks: ProvisionerDiagnosticCheck[] = [];
  const manifestPath = resolve(options.stateDirectory, provisionerManifestName);
  let failedStage: ProvisionerDiagnosticStage | undefined;
  const recordPass = (stage: ProvisionerDiagnosticStage, message: string, check?: string) => {
    checks.push({ stage, ...(check === undefined ? {} : { check }), passed: true, message });
  };
  const recordFailure = (stage: ProvisionerDiagnosticStage, message: string, check?: string) => {
    checks.push({ stage, ...(check === undefined ? {} : { check }), passed: false, message });
    failedStage ??= stage;
  };
  const recordNetworkCheck = (
    check: string,
    passed: boolean,
    successMessage: string,
    failureMessage: string,
  ) => {
    if (passed) recordPass("network", successMessage, check);
    else recordFailure("network", failureMessage, check);
  };
  const finish = (daemonId?: string): ProvisionerDiagnosticReport => ({
    command: "diagnose",
    readOnly: true,
    status: failedStage === undefined ? "passed" : "failed",
    stateDirectory: options.stateDirectory,
    manifestPath,
    ...(daemonId === undefined ? {} : { daemonId }),
    ...(failedStage === undefined ? {} : { failedStage }),
    message: failedStage === undefined
      ? "All integration recovery checks passed; no state was changed."
      : checks.find((check) => check.stage === failedStage && !check.passed)?.message ??
        "A recovery validation failed; no state was changed.",
    checks,
  });

  let stateDirectory: string;
  try {
    stateDirectory = assertPrivateStateDirectory(options.stateDirectory);
    recordPass("state-directory", "State directory ownership and permissions are valid.");
  } catch {
    recordFailure("state-directory", "State directory is missing or has unsafe ownership or permissions.");
    return finish();
  }

  let manifest: NonSecretProvisionerManifest;
  try {
    manifest = parseProvisionerManifestText(
      readProtectedFile(
        join(stateDirectory, provisionerManifestName),
        0o600,
        "Provisioner ownership manifest",
      ),
    );
    assertResumableManifest(manifest);
    if (
      manifest.status !== "partial" ||
      manifest.currentStage !== "container-attestation" ||
      manifest.pendingResource?.purpose !== "integration" ||
      manifest.pendingResource.kind !== "container" ||
      manifest.pendingResource.name !== manifest.targets[0].containerName
    ) {
      throw new Error("unsupported checkpoint");
    }
    recordPass("manifest", "Manifest schema, ownership labels, and integration recovery checkpoint are valid.");
  } catch {
    recordFailure("manifest", "Manifest is malformed, unsafe, or not at the supported integration recovery checkpoint.");
    return finish();
  }

  const daemon = await inspectDockerDaemon(docker, options.environment);
  if (!daemon.suitable || daemon.daemonId !== manifest.daemonId) {
    recordFailure("daemon", "Docker daemon is unsuitable or does not match the manifest identity.");
    return finish(daemon.daemonId ?? undefined);
  }
  recordPass("daemon", "Docker daemon identity matches the manifest.");

  let image: DockerImageInspection | null = null;
  try {
    const images = await verifyImages(docker);
    if (images.some((item) => item.status !== "verified")) {
      throw new Error("image verification failed");
    }
    image = await docker.inspectImage(postgresImageReference);
    if (image === null) throw new Error("pinned image missing");
    verifyPostgresImage(image);
    recordPass("images", "Pinned PostgreSQL and Node images are verified.");
  } catch {
    recordFailure("images", "Pinned PostgreSQL or Node image verification failed.");
  }

  const integration = manifest.targets[0];
  const target = createPlannedTarget("integration", integration.runId);
  let inventory: ResourceInventory | undefined;
  try {
    inventory = await inspectInventory(docker);
    if (
      !inventory.networkNames.includes(integration.networkName) ||
      !inventory.volumeNames.includes(integration.volumeName) ||
      !inventory.containerNames.includes(integration.containerName)
    ) {
      throw new Error("recorded resource missing");
    }
    recordPass("inventory", "Recorded integration resources are present by their persisted names.");
  } catch {
    recordFailure("inventory", "One or more recorded integration resources are missing or inventory is invalid.");
  }

  let network: DockerNetworkInspection | undefined;
  try {
    if (!integration.networkId || !integration.networkCreatedAt || !integration.containerId) {
      throw new Error("recorded network identity incomplete");
    }
    network = await docker.inspectNetwork(integration.networkId);
    recordPass("network", "Docker network inspection by the persisted ID succeeded.", "network-inspection");
  } catch {
    recordFailure("network", "Docker network inspection by the persisted ID failed.", "network-inspection");
  }
  const networkCheck = (condition: () => boolean): boolean => {
    if (!network) return false;
    try {
      return condition();
    } catch {
      return false;
    }
  };
  recordNetworkCheck(
    "network-id",
    networkCheck(() => network!.Id === integration.networkId),
    "Docker network ID matches the manifest.",
    "Docker network ID does not match the manifest.",
  );
  recordNetworkCheck(
    "network-created",
    networkCheck(() => normalizeDockerTimestamp(network!.Created) === integration.networkCreatedAt),
    "Docker Created timestamp matches the manifest.",
    "Docker Created timestamp does not match the manifest timestamp.",
  );
  recordNetworkCheck(
    "network-name",
    networkCheck(() => network!.Name === integration.networkName),
    "Docker network name matches the manifest.",
    "Docker network name does not match the manifest.",
  );
  recordNetworkCheck(
    "network-driver-scope",
    networkCheck(() => network!.Driver === "bridge" && network!.Scope === "local"),
    "Docker network driver and scope are bridge/local.",
    "Docker network driver or scope is not bridge/local.",
  );
  recordNetworkCheck(
    "network-internal",
    networkCheck(() => network!.Internal === true),
    "Docker network is internal.",
    "Docker network is not internal.",
  );
  recordNetworkCheck(
    "network-labels",
    networkCheck(() => hasExactRecordValues(network!.Labels, integration.networkLabels)),
    "Docker network ownership labels match the manifest.",
    "Docker network ownership labels do not match the manifest.",
  );
  recordNetworkCheck(
    "network-attachment",
    networkCheck(() => {
      const attachedIds = Object.keys(network!.Containers ?? {}).map((id) => id.toLowerCase());
      const expectedContainerId = integration.containerId?.toLowerCase();
      return expectedContainerId !== undefined && (
        attachedIds.length === 0 ||
        attachedIds.length === 1 && attachedIds[0] === expectedContainerId
      );
    }),
    "Docker network attachment state contains no unexpected containers.",
    "Docker network has unexpected container attachment state.",
  );
  if (network && integration.networkId && integration.containerId) {
    try {
      verifyNetworkInspection(target, network, integration.networkId, integration.containerId);
    } catch {
      recordFailure("network", "Docker network failed the complete ownership or isolation attestation.", "network-attestation");
    }
  }

  let volume: DockerVolumeInspection | undefined;
  let attachedContainerIds: string[] | undefined;
  try {
    if (!integration.volumeCreatedAt || !integration.containerId) {
      throw new Error("recorded volume identity incomplete");
    }
    volume = await docker.inspectVolume(integration.volumeName);
    if (
      volume.Name !== integration.volumeName ||
      !sameManifestTimestamp(volume.CreatedAt, integration.volumeCreatedAt)
    ) {
      throw new Error("volume identity or timestamp mismatch");
    }
    verifyVolumeInspection(target, volume, Date.parse(integration.volumeCreatedAt));
    attachedContainerIds = await docker.listContainersUsingVolume(integration.volumeName);
    if (
      attachedContainerIds.length !== 1 ||
      attachedContainerIds[0]?.toLowerCase() !== integration.containerId.toLowerCase()
    ) {
      throw new Error("volume attachment mismatch");
    }
    recordPass("volume", "Volume identity, timestamp, labels, configuration and exclusive attachment are valid.");
  } catch {
    recordFailure("volume", "Recorded volume identity, timestamp, labels, or exclusive attachment did not match Docker inspection.");
  }

  let container: DockerContainerInspection | undefined;
  try {
    if (!integration.containerId || !integration.networkId || image === null) {
      throw new Error("recorded container identity incomplete");
    }
    container = await docker.inspectContainer(integration.containerId);
    const networkEntries = Object.entries(container.NetworkSettings.Networks ?? {});
    if (
      parseDockerContainerId(container.Id) !== integration.containerId ||
      container.Config.Image !== postgresImageReference ||
      container.Image !== image.Id ||
      !hasExactRecordValues(container.Config.Labels, integration.labels) ||
      container.State.Running ||
      container.State.Status !== "created" ||
      container.HostConfig.NetworkMode !== integration.networkName ||
      networkEntries.length !== 1 ||
      networkEntries[0]?.[0] !== integration.networkName ||
      !networkEntries[0]?.[1].Aliases?.includes(integration.networkAlias) ||
      integration.containerCreatedAt !== undefined &&
        !sameManifestTimestamp(container.Created, integration.containerCreatedAt)
    ) {
      throw new Error("container inspection mismatch");
    }
    recordPass("container", "Container ID, image, labels, stopped state and configured network are valid.");
  } catch {
    recordFailure("container", "Recorded container identity, image, labels, stopped state, or network configuration did not match Docker inspection.");
  }

  let finalSafetyProofPassed = false;
  if (container && image && network && volume && attachedContainerIds && integration.containerId) {
    const requirementChecks = validateDisposablePostgresContainerRequirements(
      disposableTargetForAttestation(target),
      integration.containerId,
      integration.runId,
      container,
      image,
      "stopped",
      Date.now(),
      "recovery",
    );
    for (const check of requirementChecks) {
      if (check.passed) recordPass("safety-proof", check.message, check.code);
      else recordFailure("safety-proof", check.message, check.code);
    }
    if (requirementChecks.every((check) => check.passed)) {
      try {
        assertRecoverableCreatedDisposablePostgresContainer(
          disposableTargetForAttestation(target),
          integration.containerId,
          integration.runId,
          container,
          image,
          network,
          [volume],
          attachedContainerIds,
        );
        finalSafetyProofPassed = true;
        recordPass("safety-proof", "Remaining network, volume, mount and isolation assertions passed.", "final-proof");
      } catch (error) {
        recordFailure("safety-proof", safeDiagnosticSafetyProofFailure(error), "final-proof");
      }
    }
  } else {
    recordFailure("safety-proof", "Final disposable PostgreSQL safety proof could not run because an earlier inspection was unavailable.");
  }

  const recoveryOwnershipChecksPassed = checks
    .filter((check) => check.stage !== "safety-proof")
    .every((check) => check.passed);
  const recoveryAgeEligible = finalSafetyProofPassed &&
    recoveryOwnershipChecksPassed &&
    checks.filter((check) => check.stage === "safety-proof").every((check) => check.passed);
  if (recoveryAgeEligible) {
    recordPass(
      "safety-proof",
      "Container qualifies for the recovery age policy after complete ownership and safety verification.",
      "recovery-age-eligibility",
    );
  } else {
    recordFailure(
      "safety-proof",
      "Container is not eligible for the recovery age policy because lifecycle, ownership, or safety checks failed.",
      "recovery-age-eligibility",
    );
  }

  return finish(daemon.daemonId ?? undefined);
}

const diagnosticSafetyProofMessages = new Set([
  "PostgreSQL test run ID must be a fresh UUIDv4 from the disposable-resource provisioner",
  "Pinned PostgreSQL image must contain exactly one PGDATA entry",
  "Disposable PostgreSQL container must contain exactly one PGDATA entry",
  "Pinned PostgreSQL image contains an invalid PostgreSQL data directory",
  "Disposable PostgreSQL container contains an invalid PostgreSQL data directory",
  "Pinned PostgreSQL image environment does not match the approved PostgreSQL image",
  "Disposable PostgreSQL container environment does not match the approved PostgreSQL image",
  "Pinned PostgreSQL image contains an unapproved or credential-bearing environment variable",
  "Disposable PostgreSQL container contains an unapproved or credential-bearing environment variable",
  "PostgreSQL container must not request devices or device allocations",
  "PostgreSQL container must use private/default PID, IPC, and UTS namespaces",
  "PostgreSQL container does not meet the disposable-instance requirements",
  "PostgreSQL container data directory does not match the pinned image",
  "PostgreSQL container must be alone on an internal Docker network",
  "PostgreSQL data volume must be fresh, run-owned, and exclusively attached",
  "PostgreSQL container must not publish host ports",
  "PostgreSQL container has no verifiable internal address",
  "PostgreSQL container image is not pinned to a verified digest",
]);

function safeDiagnosticSafetyProofFailure(error: unknown): string {
  if (error instanceof Error && diagnosticSafetyProofMessages.has(error.message)) {
    return error.message;
  }
  return "Final disposable PostgreSQL safety proof failed an unrecognized assertion.";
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

function bootstrapContainerLabels(
  target: PlannedPostgresTarget,
): BootstrapContainerLabels {
  return {
    "com.cyberconnect.disposable-postgres.bootstrap": "true",
    "com.cyberconnect.disposable-postgres.bootstrap.run-id": target.runId,
    "com.cyberconnect.disposable-postgres.bootstrap.volume-name":
      target.volumeName,
    "com.cyberconnect.disposable-postgres.bootstrap.managed-by":
      "cyberconnect-test-provisioner",
  };
}

function bootstrapContainerSpec(
  target: PlannedPostgresTarget,
  state: BootstrapTargetState,
): BootstrapContainerSpec {
  if (!state.bootstrapSecretDirectory) {
    throw new Error("Bootstrap secret directory is missing");
  }
  return {
    target,
    containerName: state.bootstrapContainerName,
    labels: bootstrapContainerLabels(target),
    secretDirectory: state.bootstrapSecretDirectory,
    bootstrapPasswordFile: join(state.bootstrapSecretDirectory, "bootstrap-password"),
    bootstrapSqlFile: join(state.bootstrapSecretDirectory, "bootstrap.sql"),
  };
}

function createDatabaseInitializationPlan(
  target: BootstrapTargetState,
  bootstrapPassword: string,
  applicationPassword: string,
): DatabaseInitializationPlan {
  return {
    purpose: target.purpose,
    runId: target.runId,
    databaseName: target.databaseName,
    roleName: target.roleName,
    password: applicationPassword,
    bootstrapPassword,
    bootstrapSqlPath: join(target.bootstrapSecretDirectory!, "bootstrap.sql"),
    applicationCredentialPath: join(
      target.secretDirectory!,
      "application",
      "connection.json",
    ),
  };
}

function persistBootstrapFailure(
  store: BootstrapStateStore,
  manifest: BootstrapStateManifest,
  stage: BootstrapStage,
  pendingResource: PendingProvisioningResource,
  uncertain = false,
): BootstrapOperationError {
  const partialManifest = withBootstrapStateUpdate(manifest, {
    status: "partial",
    currentStage: stage,
    failureStage: stage,
    pendingResource,
    ...(uncertain ? { uncertain: true } : {}),
  });
  try {
    store.write(partialManifest);
  } catch {
    // The prior durable state remains available for manual recovery.
  }
  return new BootstrapOperationError(stage, store.manifestPath, partialManifest);
}

function removeBootstrapSecretSource(path: string): void {
  const safePath = assertSafeBootstrapSecretPath(path);
  if (!safePath.endsWith("/bootstrap")) {
    throw new Error("Refusing to remove an unexpected bootstrap secret source");
  }
  rmSync(safePath, { recursive: true, force: true });
}

async function verifyFinalStartedTarget(
  docker: DockerBootstrapAdapter,
  target: PlannedPostgresTarget,
  containerId: DockerContainerId,
): Promise<{
  readonly proof: DisposablePostgresContainerProof;
  readonly container: DockerContainerInspection;
  readonly network: DockerNetworkInspection;
  readonly volume: DockerVolumeInspection;
}> {
  const [container, image, network, volume, attachedContainerIds] =
    await Promise.all([
      docker.inspectContainer(containerId),
      docker.inspectImage(postgresImageReference),
      docker.inspectNetwork(target.networkName),
      docker.inspectVolume(target.volumeName),
      docker.listContainersUsingVolume(target.volumeName),
    ]);
  if (image === null) {
    throw new Error("Pinned PostgreSQL image disappeared during final start");
  }
  verifyPostgresImage(image);
  const proof = assertDisposablePostgresContainer(
    disposableTargetForAttestation(target),
    containerId,
    target.runId,
    container,
    image,
    network,
    [volume],
    attachedContainerIds,
  );
  if (
    !hasExactRecordValues(container.Config.Labels, target.containerLabels) ||
    !hasExactRecordValues(network.Labels, target.networkLabels) ||
    !hasExactRecordValues(volume.Labels, target.volumeLabels)
  ) {
    throw new Error("PostgreSQL resource labels do not match persisted ownership state");
  }
  return { proof, container, network, volume };
}

async function verifyRecoveredDockerResources(
  docker: DockerBootstrapAdapter,
  daemonId: string,
  recovery: ValidatedPostgresRecoveryState,
): Promise<void> {
  if (daemonId !== recovery.resourceManifest.daemonId) {
    throw new Error("Docker daemon identity does not match persisted PostgreSQL ownership state");
  }
  for (const [index, targetState] of recovery.bootstrapState.targets.entries()) {
    const resourceState = recovery.resourceManifest.targets[index]!;
    if (!resourceState.containerId || !resourceState.networkId) {
      throw new Error("Persisted PostgreSQL resource identity is incomplete");
    }
    const target = plannedTargetFromManifest(resourceState);
    const attestation = await verifyFinalStartedTarget(
      docker,
      target,
      parseDockerContainerId(resourceState.containerId),
    );
    if (
      attestation.proof.containerId !== resourceState.containerId ||
      attestation.proof.networkId !== resourceState.networkId ||
      attestation.proof.volumeName !== resourceState.volumeName ||
      new Date(Date.parse(attestation.container.Created)).toISOString() !==
        resourceState.containerCreatedAt ||
      new Date(Date.parse(attestation.volume.CreatedAt)).toISOString() !==
        resourceState.volumeCreatedAt
    ) {
      throw new Error("Live PostgreSQL resources do not match persisted ownership state");
    }
  }
}

async function verifyFinalTargetRole(
  docker: DockerBootstrapAdapter,
  containerId: DockerContainerId,
  state: BootstrapTargetState,
  otherDatabaseName: string,
): Promise<void> {
  const own = await docker.execContainer(containerId, [
    "psql",
    "-X",
    "-At",
    "-v",
    "ON_ERROR_STOP=1",
    "-U",
    state.roleName,
    "-d",
    state.databaseName,
    "-c",
    "SELECT current_user || ':' || current_database();",
  ]);
  if (own.trim() !== `${state.roleName}:${state.databaseName}`) {
    throw new Error("Application test role could not use its own database");
  }
  let otherDatabaseConnected = false;
  try {
    await docker.execContainer(containerId, [
      "psql",
      "-X",
      "-At",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      state.roleName,
      "-d",
      otherDatabaseName,
      "-c",
      "SELECT 1;",
    ]);
    otherDatabaseConnected = true;
  } catch (error) {
    if (!isExpectedPostgresDenial(error)) throw error;
  }
  if (otherDatabaseConnected) {
    throw new Error("Application test role connected to another target database");
  }

  let bootstrapLoginSucceeded = false;
  try {
    await docker.execContainer(containerId, [
      "psql",
      "-X",
      "-At",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-c",
      "SELECT 1;",
    ]);
    bootstrapLoginSucceeded = true;
  } catch (error) {
    if (!isExpectedPostgresDenial(error)) throw error;
  }
  if (bootstrapLoginSucceeded) {
    throw new Error("Bootstrap superuser login remained usable");
  }
  const clusterIdentity = await docker.execContainer(containerId, [
    "psql",
    "-X",
    "-At",
    "-v",
    "ON_ERROR_STOP=1",
    "-U",
    state.roleName,
    "-d",
    state.databaseName,
    "-c",
    "SELECT system_identifier::text FROM pg_control_system();",
  ]);
  if (clusterIdentity.trim() !== state.clusterIdentity) {
    throw new Error("Final PostgreSQL cluster identity changed");
  }
}

function isExpectedPostgresDenial(error: unknown): boolean {
  return error instanceof DockerCommandError &&
    error.reason === "command" &&
    error.exitCode === 2;
}

async function attemptBootstrapRecoveryInspection(
  docker: DockerBootstrapAdapter,
  manifest: BootstrapStateManifest,
  stage: BootstrapStage,
): Promise<void> {
  const target = manifest.targets.find((entry) =>
    entry.purpose === manifest.pendingResource?.purpose
  );
  if (!target) return;
  try {
    if (
      stage === "bootstrap-intent" ||
      stage === "bootstrap-created" ||
      stage === "bootstrap-running" ||
      stage === "bootstrap-retirement-intent" ||
      stage === "bootstrap-stopped" ||
      stage === "bootstrap-removed"
    ) {
      if (target.bootstrapContainerId) {
        await docker.inspectBootstrapContainer(target.bootstrapContainerId);
      }
    } else if (
      stage === "final-start-intent" ||
      stage === "final-running" ||
      stage === "final-attested"
    ) {
      await docker.inspectContainer(target.containerId);
    }
  } catch {
    // Recovery inspection is best-effort; the operation remains uncertain.
  }
}

export async function bootstrapPostgresTargets(
    docker: DockerBootstrapAdapter,
    options: BootstrapProvisioningOptions,
  ): Promise<BootstrapProvisioningReport> {
    const stateDirectory = assertPrivateStateDirectory(options.stateDirectory);
    const resourceManifestPath = resolve(stateDirectory, provisionerManifestName);
    const resourceManifest = parseProvisionerManifestText(
      readProtectedFile(
        resourceManifestPath,
        0o600,
        "Provisioner ownership manifest",
      ),
    );
    if (resourceManifest.status !== "complete") {
      throw new Error("Wave 2 resource manifest is not complete");
    }
    const stateStore = new BootstrapStateStore(
      stateDirectory,
      options.manifestWriteObserver,
    );
    const secretStore = new SecretStateStore(
      stateDirectory,
      options.secretStateWriteObserver,
    );
    const secretDirectoryFactory =
      options.secretDirectoryFactory ??
      createSecretDirectoryFactory(options.secretParent ?? "/dev/shm");
    const daemon = await inspectDockerDaemon(docker, options.environment);
    const daemonId = daemon.daemonId;
    if (!daemon.suitable || !daemonId) {
      throw new Error("Docker daemon is unsuitable or its observed identity is unavailable");
    }
    await authorizeExclusiveDaemonControl(daemonId);
    const existingState = stateStore.read();
    if (existingState !== null) {
      if (existingState.status !== "complete") {
        throw new Error("Existing bootstrap state requires explicit recovery");
      }
      const validated = await validateExistingPostgresStateRecovery(
        stateDirectory,
        options.mountInspector ?? new FindmntMountInspector(),
        secretDirectoryFactory.parent,
      );
      await verifyRecoveredDockerResources(docker, daemonId, validated);
      return {
        command: "bootstrap",
        status: "complete",
        daemonId,
        bootstrapStatePath: stateStore.manifestPath,
        secretStatePath: secretStore.manifestPath,
        manifest: validated.bootstrapState,
        secretState: validated.secretState,
      };
    }

    const images = await verifyImages(docker);
    if (images.some((image) => image.status !== "verified")) {
      throw new Error("Both exact digest-pinned images must already be verified locally");
    }
    const entrypointScript = await docker.inspectEntrypointScript(
      postgresImageReference,
    );
    verifyPostgresPasswordFileEntrypoint(entrypointScript);

    let state = initialBootstrapStateManifest(resourceManifest, resourceManifestPath);
    stateStore.initialize(state);
    let secretState: SecretStateManifest | undefined;
    try {
      state = withBootstrapStateUpdate(state, {
        currentStage: "compatibility-verified",
        pendingResource: undefined,
      });
      state = updateBootstrapTarget(
        state,
        "integration",
        { compatibilityVerifiedAt: new Date().toISOString() },
      );
      state = updateBootstrapTarget(
        state,
        "rehearsal",
        { compatibilityVerifiedAt: new Date().toISOString() },
      );
      stateStore.write(state);

      const mountInspector =
        options.mountInspector ?? new FindmntMountInspector();
      const secretDirectories: string[] = [];
      for (const target of state.targets) {
        const directory = await createProtectedSecretDirectory(
          mountInspector,
          secretDirectoryFactory,
        );
        secretDirectories.push(directory);
        const bootstrapDirectory = join(directory, "bootstrap");
        const applicationDirectory = join(directory, "application");
        mkdirSync(bootstrapDirectory, { mode: 0o700 });
        mkdirSync(applicationDirectory, { mode: 0o700 });
        const applicationCredentialReference: SecretStateReference = {
          provider: "private-file",
          referenceId: `connection-${target.runId}`,
        };
        state = updateBootstrapTarget(state, target.purpose, {
          secretDirectory: directory,
          bootstrapSecretDirectory: bootstrapDirectory,
          applicationCredentialReference,
        });
        stateStore.write(state);
      }
      const directories = secretDirectories as unknown as readonly [string, string];
      secretState = initialSecretStateManifest(
        resourceManifestPath,
        state.targets,
        directories,
      );
      const secretStoreInitialized = secretStore;
      secretStoreInitialized.initialize(secretState);

      const plans: DatabaseInitializationPlan[] = [];
      for (const target of state.targets) {
        const bootstrapPassword = generateProtectedCredential();
        const applicationPassword = generateProtectedCredential();
        const plan = createDatabaseInitializationPlan(
          target,
          bootstrapPassword,
          applicationPassword,
        );
        plans.push(plan);
        writeProtectedSecretFile(
          target.bootstrapSecretDirectory!,
          "bootstrap-password",
          bootstrapPassword,
        );
        writeProtectedSecretFile(
          target.bootstrapSecretDirectory!,
          "bootstrap.sql",
          buildBootstrapSql(plan),
        );
        writeProtectedSecretFile(
          join(target.secretDirectory!, "application"),
          "connection.json",
          JSON.stringify({
            databaseUrl:
              `postgresql://${target.roleName}:${applicationPassword}@${target.networkAlias}:5432/${target.databaseName}`,
            databaseName: target.databaseName,
            roleName: target.roleName,
            runId: target.runId,
          }),
        );
      }
      secretState = withSecretStateUpdate(secretState, { status: "complete" });
      secretStore.write(secretState);

      for (const [targetIndex, target] of state.targets.entries()) {
        const plan = plans[targetIndex]!;
        const otherDatabaseName =
          state.targets[targetIndex === 0 ? 1 : 0]!.databaseName;
        const pendingBootstrap: PendingProvisioningResource = {
          purpose: target.purpose,
          kind: "bootstrap-container",
          name: target.bootstrapContainerName,
        };
        state = updateBootstrapTarget(state, target.purpose, {
          bootstrapCreatedAt: undefined,
          bootstrapStartedAt: undefined,
        });
        state = withBootstrapStateUpdate(state, {
          currentStage: "bootstrap-intent",
          pendingResource: pendingBootstrap,
        });
        stateStore.write(state);

        const bootstrapId = parseDockerContainerId(
          await docker.createBootstrapContainer(
            bootstrapContainerSpec(
              plannedTargetFromManifest(resourceManifest.targets[targetIndex]!),
              target,
            ),
          ),
        );
        state = updateBootstrapTarget(state, target.purpose, {
          bootstrapContainerId: bootstrapId,
          bootstrapCreatedAt: new Date().toISOString(),
        });
        state = withBootstrapStateUpdate(state, {
          currentStage: "bootstrap-created",
          pendingResource: pendingBootstrap,
        });
        stateStore.write(state);

        const bootstrapImage = await docker.inspectImage(postgresImageReference);
        if (bootstrapImage === null) {
          throw new Error("Pinned PostgreSQL image disappeared during bootstrap");
        }
        verifyBootstrapContainerInspection(
          bootstrapContainerSpec(
            plannedTargetFromManifest(resourceManifest.targets[targetIndex]!),
            target,
          ),
          await docker.inspectBootstrapContainer(bootstrapId),
          bootstrapImage,
        );

        state = withBootstrapStateUpdate(state, {
          currentStage: "bootstrap-running",
          pendingResource: pendingBootstrap,
        });
        stateStore.write(state);
        await docker.startContainer(bootstrapId);
        await docker.waitForReady(bootstrapId);
        state = updateBootstrapTarget(state, target.purpose, {
          bootstrapStartedAt: new Date().toISOString(),
        });
        stateStore.write(state);

        await docker.execContainer(bootstrapId, [
          "psql",
          "-X",
          "-v",
          "ON_ERROR_STOP=1",
          "-U",
          "postgres",
          "-d",
          "postgres",
          "-f",
          "/run/secrets/postgres/bootstrap.sql",
        ]);
        state = updateBootstrapTarget(state, target.purpose, {
          databaseInitializedAt: new Date().toISOString(),
        });
        state = withBootstrapStateUpdate(state, {
          currentStage: "database-initialized",
          pendingResource: pendingBootstrap,
        });
        stateStore.write(state);

        state = withBootstrapStateUpdate(state, {
          currentStage: "database-verified",
          pendingResource: pendingBootstrap,
        });
        stateStore.write(state);

        const verificationOutput = await docker.execContainer(bootstrapId, [
          "psql",
          "-X",
          "-At",
          "-v",
          "ON_ERROR_STOP=1",
          "-U",
          "postgres",
          "-d",
          "postgres",
          "-c",
          buildDatabaseVerificationSql(plan, otherDatabaseName),
        ]);
        const verification = parseDatabaseInitializationVerification(
          verificationOutput,
        );
        verifyDatabaseInitialization(verification, plan);
        state = updateBootstrapTarget(state, target.purpose, {
          clusterIdentity: verification.clusterIdentity,
          databaseVerifiedAt: new Date().toISOString(),
        });
        state = withBootstrapStateUpdate(state, {
          currentStage: "database-verified",
          pendingResource: pendingBootstrap,
        });
        stateStore.write(state);

        state = withBootstrapStateUpdate(state, {
          currentStage: "bootstrap-retirement-intent",
          pendingResource: pendingBootstrap,
        });
        stateStore.write(state);
        await docker.execContainer(bootstrapId, [
          "psql",
          "-X",
          "-v",
          "ON_ERROR_STOP=1",
          "-U",
          "postgres",
          "-d",
          "postgres",
          "-c",
          "ALTER ROLE postgres NOLOGIN PASSWORD NULL;",
        ]);
        const retirementOutput = await docker.execContainer(bootstrapId, [
          "psql",
          "-X",
          "-At",
          "-v",
          "ON_ERROR_STOP=1",
          "-U",
          "postgres",
          "-d",
          "postgres",
          "-c",
          buildBootstrapRetirementVerificationSql(),
        ]);
        verifyBootstrapRetirement(retirementOutput);
        await docker.stopContainer(bootstrapId);
        state = updateBootstrapTarget(state, target.purpose, {
          bootstrapStoppedAt: new Date().toISOString(),
        });
        state = withBootstrapStateUpdate(state, {
          currentStage: "bootstrap-stopped",
          pendingResource: pendingBootstrap,
        });
        stateStore.write(state);
        await docker.removeContainer(bootstrapId);
        state = updateBootstrapTarget(state, target.purpose, {
          bootstrapRemovedAt: new Date().toISOString(),
        });
        state = withBootstrapStateUpdate(state, {
          currentStage: "bootstrap-removed",
          pendingResource: pendingBootstrap,
        });
        stateStore.write(state);

        state = withBootstrapStateUpdate(state, {
          currentStage: "secret-source-deleted",
          pendingResource: {
            purpose: target.purpose,
            kind: "secret-source",
            name: "bootstrap-secret-source",
          },
        });
        stateStore.write(state);
        removeBootstrapSecretSource(target.bootstrapSecretDirectory!);
        state = updateBootstrapTarget(state, target.purpose, {
          secretSourceDeletedAt: new Date().toISOString(),
        });
        stateStore.write(state);

        const finalPending: PendingProvisioningResource = {
          purpose: target.purpose,
          kind: "final-container",
          name: target.containerName,
        };
        state = withBootstrapStateUpdate(state, {
          currentStage: "final-start-intent",
          pendingResource: finalPending,
        });
        stateStore.write(state);
        await docker.startContainer(target.containerId);
        await docker.waitForReady(target.containerId);
        state = updateBootstrapTarget(state, target.purpose, {
          finalStartedAt: new Date().toISOString(),
        });
        state = withBootstrapStateUpdate(state, {
          currentStage: "final-running",
          pendingResource: finalPending,
        });
        stateStore.write(state);
        await verifyFinalStartedTarget(
          docker,
          plannedTargetFromManifest(resourceManifest.targets[targetIndex]!),
          target.containerId,
        );
        await verifyFinalTargetRole(
          docker,
          target.containerId,
          state.targets[targetIndex]!,
          otherDatabaseName,
        );
        state = updateBootstrapTarget(state, target.purpose, {
          finalAttestedAt: new Date().toISOString(),
          readyAt: new Date().toISOString(),
        });
        state = withBootstrapStateUpdate(state, {
          currentStage: "final-attested",
          pendingResource: finalPending,
        });
        stateStore.write(state);
        state = withBootstrapStateUpdate(state, {
          currentStage: undefined,
          pendingResource: undefined,
        });
        stateStore.write(state);
      }

      state = withBootstrapStateUpdate(state, {
        status: "complete",
        currentStage: undefined,
        failureStage: undefined,
        pendingResource: undefined,
      });
      stateStore.write(state);
      return {
        command: "bootstrap",
        status: "complete",
        daemonId,
        bootstrapStatePath: stateStore.manifestPath,
        secretStatePath: secretStore.manifestPath,
        manifest: state,
        secretState: secretState!,
      };
    } catch (error) {
      const uncertain = isUncertainMutationError(error);
      const stage = state.currentStage ?? "compatibility-intent";
      const pending = state.pendingResource ?? {
        purpose: "integration",
        kind: "manifest",
        name: "bootstrap-state.json",
      };
      if (uncertain) {
        await attemptBootstrapRecoveryInspection(docker, state, stage);
      }
      const operationError = persistBootstrapFailure(
        stateStore,
        state,
        stage,
        pending,
        uncertain,
      );
      if (secretState !== undefined) {
        try {
          secretStore.write(withSecretStateUpdate(secretState, { status: "partial" }));
        } catch {
          // The prior durable secret-state evidence remains intact.
        }
      }
      throw operationError;
    }
}

interface ParsedCliCommand {
  readonly command: "plan" | "images-verify" | "create" | "resume" | "diagnose" | "bootstrap" | "unsupported";
  readonly runIds?: readonly [string, string];
  readonly exclusiveDaemonControlConfirmed?: boolean;
  readonly bootstrapPasswordFileCompatibilityConfirmed?: boolean;
  readonly stateDirectory?: string;
  readonly secretParent?: string;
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
  if (args[0] === "bootstrap") {
    let stateDirectory: string | undefined;
    let secretParent: string | undefined;
    for (let index = 1; index < args.length; index += 1) {
      const option = args[index];
      if (option !== "--state-dir" && option !== "--secret-parent") {
        return { command: "unsupported", error: "Unsupported provisioner command or option" };
      }
      const value = args[index + 1];
      if (!value) {
        return { command: "unsupported", error: "Bootstrap option is missing a value" };
      }
      if (option === "--state-dir") {
        if (stateDirectory !== undefined) {
          return { command: "unsupported", error: "Bootstrap state directory option was repeated" };
        }
        stateDirectory = value;
      } else {
        if (secretParent !== undefined) {
          return { command: "unsupported", error: "Bootstrap secret parent option was repeated" };
        }
        secretParent = value;
      }
      index += 1;
    }
    if (stateDirectory === undefined) {
      return {
        command: "unsupported",
        error: "Bootstrap requires --state-dir",
      };
    }
    return { command: "bootstrap", stateDirectory, secretParent };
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
  if (args[0] === "resume") {
    if (args.length !== 3 || args[1] !== "--state-dir" || !args[2]) {
      return {
        command: "unsupported",
        error: "Resume requires exactly one --state-dir option",
      };
    }
    return { command: "resume", stateDirectory: args[2] };
  }
  if (args[0] === "diagnose") {
    if (args.length !== 3 || args[1] !== "--state-dir" || !args[2]) {
      return {
        command: "unsupported",
        error: "Diagnose requires exactly one --state-dir option",
      };
    }
    return { command: "diagnose", stateDirectory: args[2] };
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
    if (command.command === "diagnose") {
      if (!isDockerRecoveryDiagnosticAdapter(docker)) {
        writeError(JSON.stringify({ error: "Read-only recovery diagnostic adapter is unavailable" }));
        return 2;
      }
      const report = await diagnosePostgresRecovery(docker, {
        environment,
        stateDirectory: command.stateDirectory!,
      });
      writeOutput(JSON.stringify(report, null, 2));
      return report.status === "passed" ? 0 : 1;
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
    if (command.command === "resume") {
      if (!isDockerProvisioningAdapter(docker)) {
        writeError(JSON.stringify({ error: "Resource recovery adapter is unavailable" }));
        return 2;
      }
      const report = await resumePostgresResources(docker, {
        environment,
        stateDirectory: command.stateDirectory!,
      });
      writeOutput(JSON.stringify(report, null, 2));
      return 0;
    }
    if (command.command === "bootstrap") {
      if (!isDockerBootstrapAdapter(docker)) {
        writeError(JSON.stringify({ error: "Bootstrap adapter is unavailable" }));
        return 2;
      }
      const report = await bootstrapPostgresTargets(docker, {
        environment,
        stateDirectory: command.stateDirectory!,
        secretParent: command.secretParent,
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
    if (error instanceof BootstrapOperationError) {
      writeError(JSON.stringify({
        error: error.message,
        failureStage: error.stage,
        statePath: error.statePath,
        targets: safeBootstrapSummary(error.manifest),
        pendingResource: error.manifest.pendingResource ?? null,
      }));
      return 1;
    }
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
