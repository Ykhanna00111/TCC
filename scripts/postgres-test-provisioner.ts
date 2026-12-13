import { randomBytes, randomUUID } from "node:crypto";
import { execFile, execFileSync } from "node:child_process";
import {
  constants as fsConstants,
  chmodSync,
  closeSync,
  fchmodSync,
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
  type DockerContainerRuntimeMount,
  type DockerImageInspection,
  type DockerNetworkInspection,
  type DockerVolumeInspection,
} from "../server/postgres-test-safety";

const dockerTimeoutMs = 10_000;
const dockerMaxBufferBytes = 1024 * 1024;
const dockerZeroTimestamp = "0001-01-01T00:00:00Z";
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
  listBootstrapContainerIdsByExactName(
    name: DockerBootstrapContainerName,
  ): Promise<DockerContainerId[]>;
  readBootstrapContainerLogs(identity: DockerContainerId): Promise<string>;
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
    "listBootstrapContainerIdsByExactName" in adapter &&
    typeof adapter.listBootstrapContainerIdsByExactName === "function" &&
    "readBootstrapContainerLogs" in adapter &&
    typeof adapter.readBootstrapContainerLogs === "function" &&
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
  readonly secretAccessGid: number;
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
  | "bootstrap-repair-intent"
  | "bootstrap-secret-metadata-intent"
  | "bootstrap-running"
  | "database-initialized"
  | "database-verified"
  | "bootstrap-retirement-intent"
  | "bootstrap-retired"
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
  readonly bootstrapRepairFailedContainerId?: DockerContainerId;
  readonly bootstrapRepairReplacementContainerId?: DockerContainerId;
  readonly bootstrapRepairIntentAt?: string;
  readonly bootstrapRepairCompletedAt?: string;
  readonly bootstrapSecretMetadataRepairedAt?: string;
  readonly bootstrapRehearsalCreateIntentAt?: string;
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
  readonly bootstrapRetiredAt?: string;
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

export type BootstrapSecretMetadataRepairStep =
  | "bootstrap-directory"
  | "bootstrap-password"
  | "bootstrap-sql";

export interface BootstrapProvisioningOptions {
  readonly environment: NodeJS.ProcessEnv;
  readonly stateDirectory: string;
  readonly secretParent?: string;
  readonly mountInspector?: SecretMountInspector;
  readonly secretDirectoryFactory?: SecretDirectoryFactory;
  readonly manifestWriteObserver?: (manifest: BootstrapStateManifest) => void;
  readonly secretStateWriteObserver?: (manifest: SecretStateManifest) => void;
  readonly bootstrapSecretMetadataRepairObserver?: (
    step: BootstrapSecretMetadataRepairStep,
    phase: "before" | "after",
  ) => void;
}

export interface BootstrapProvisioningReport {
  readonly command:
    | "bootstrap"
    | "recover-bootstrap"
    | "repair-bootstrap-start-failure";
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

function writeProtectedBootstrapSecretFile(
  directory: string,
  name: "bootstrap-password" | "bootstrap.sql",
  value: string,
): string {
  const safeDirectory = assertSafeBootstrapSecretPath(directory);
  const path = join(safeDirectory, name);
  writeFileSync(path, value, { encoding: "utf8", mode: 0o440, flag: "wx" });
  chmodSync(path, 0o440);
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
    "",
  ].join("\n");
}

export function buildDatabaseVerificationSql(
  plan: Pick<DatabaseInitializationPlan, "databaseName" | "roleName">,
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
  plan: Pick<DatabaseInitializationPlan, "databaseName" | "roleName">,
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
    ")::text FROM pg_catalog.pg_authid WHERE rolname='postgres';",
  ].join("\n");
}

export function buildBootstrapRetirementSql(): string {
  return [
    "ALTER ROLE postgres NOLOGIN PASSWORD NULL;",
    "DO $retirement$",
    "BEGIN",
    "  IF NOT EXISTS (",
    "    SELECT 1",
    "    FROM pg_catalog.pg_authid",
    "    WHERE rolname = 'postgres'",
    "      AND rolcanlogin = false",
    "      AND rolpassword IS NULL",
    "  ) THEN",
    "    RAISE EXCEPTION 'bootstrap credential retirement assertion failed';",
    "  END IF;",
    "END;",
    "$retirement$ LANGUAGE plpgsql;",
    buildBootstrapRetirementVerificationSql(),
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
    Object.keys(parsed).length !== 2 ||
    !Object.hasOwn(parsed, "login") ||
    !Object.hasOwn(parsed, "passwordRemoved") ||
    parsed.login !== false ||
    parsed.passwordRemoved !== true
  ) {
    throw new Error("Bootstrap superuser login retirement verification failed");
  }
}

export interface BootstrapInitializationProbe {
  readonly clusterIdentity: string;
  readonly currentDatabase: string;
  readonly currentUser: string;
  readonly bootstrapLoginEnabled: boolean;
  readonly bootstrapPasswordPresent: boolean;
  readonly expectedDatabasesAbsent: boolean;
  readonly expectedRolesAbsent: boolean;
}

export function buildBootstrapInitializationProbeSql(
  target: Pick<BootstrapTargetState, "databaseName" | "roleName">,
  otherTarget: Pick<BootstrapTargetState, "databaseName" | "roleName">,
): string {
  const databases = [
    quoteSqlLiteral(target.databaseName),
    quoteSqlLiteral(otherTarget.databaseName),
  ].join(", ");
  const roles = [
    quoteSqlLiteral(target.roleName),
    quoteSqlLiteral(otherTarget.roleName),
  ].join(", ");
  return [
    "SELECT json_build_object(",
    "'clusterIdentity', (SELECT system_identifier::text FROM pg_catalog.pg_control_system()),",
    "'currentDatabase', current_database(),",
    "'currentUser', current_user,",
    "'bootstrapLoginEnabled', (SELECT rolcanlogin FROM pg_catalog.pg_authid WHERE rolname='postgres'),",
    "'bootstrapPasswordPresent', (SELECT rolpassword IS NOT NULL FROM pg_catalog.pg_authid WHERE rolname='postgres'),",
    `'expectedDatabasesAbsent', NOT EXISTS (SELECT 1 FROM pg_catalog.pg_database WHERE datname IN (${databases})),`,
    `'expectedRolesAbsent', NOT EXISTS (SELECT 1 FROM pg_catalog.pg_authid WHERE rolname IN (${roles}))`,
    ")::text;",
  ].join("\n");
}

export function parseBootstrapInitializationProbe(
  output: string,
): BootstrapInitializationProbe {
  let parsed: unknown;
  try {
    parsed = JSON.parse(output.trim());
  } catch {
    throw new Error("Bootstrap initialization probe response is malformed");
  }
  if (
    !isRecord(parsed) ||
    Object.keys(parsed).length !== 7 ||
    !Object.hasOwn(parsed, "clusterIdentity") ||
    !Object.hasOwn(parsed, "currentDatabase") ||
    !Object.hasOwn(parsed, "currentUser") ||
    !Object.hasOwn(parsed, "bootstrapLoginEnabled") ||
    !Object.hasOwn(parsed, "bootstrapPasswordPresent") ||
    !Object.hasOwn(parsed, "expectedDatabasesAbsent") ||
    !Object.hasOwn(parsed, "expectedRolesAbsent") ||
    typeof parsed.clusterIdentity !== "string" ||
    !/^[0-9]+$/.test(parsed.clusterIdentity) ||
    typeof parsed.currentDatabase !== "string" ||
    typeof parsed.currentUser !== "string" ||
    typeof parsed.bootstrapLoginEnabled !== "boolean" ||
    typeof parsed.bootstrapPasswordPresent !== "boolean" ||
    typeof parsed.expectedDatabasesAbsent !== "boolean" ||
    typeof parsed.expectedRolesAbsent !== "boolean"
  ) {
    throw new Error("Bootstrap initialization probe response is malformed");
  }
  return {
    clusterIdentity: parsed.clusterIdentity,
    currentDatabase: parsed.currentDatabase,
    currentUser: parsed.currentUser,
    bootstrapLoginEnabled: parsed.bootstrapLoginEnabled,
    bootstrapPasswordPresent: parsed.bootstrapPasswordPresent,
    expectedDatabasesAbsent: parsed.expectedDatabasesAbsent,
    expectedRolesAbsent: parsed.expectedRolesAbsent,
  };
}

export function verifyBootstrapInitializationProbe(
  probe: BootstrapInitializationProbe,
): void {
  if (
    probe.currentDatabase !== "postgres" ||
    probe.currentUser !== "postgres" ||
    !probe.bootstrapLoginEnabled ||
    !probe.bootstrapPasswordPresent ||
    !probe.expectedDatabasesAbsent ||
    !probe.expectedRolesAbsent
  ) {
    throw new Error("Bootstrap initialization probe found existing application state");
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

  protected verifiedBootstrapGroupId(): number {
    return verifiedPrimaryGroupId();
  }

  async createBootstrapContainer(spec: BootstrapContainerSpec): Promise<string> {
    assertExpectedPlannedTarget(spec.target);
    const safeContainerName = parseDockerBootstrapContainerName(spec.containerName);
    const safeSecretDirectory = assertSafeBootstrapSecretPath(spec.secretDirectory);
    const safePasswordFile = assertSafeBootstrapSecretPath(spec.bootstrapPasswordFile);
    const safeSqlFile = assertSafeBootstrapSecretPath(spec.bootstrapSqlFile);
    if (
      safePasswordFile !== `${safeSecretDirectory}/bootstrap-password` ||
      safeSqlFile !== `${safeSecretDirectory}/bootstrap.sql` ||
      !Number.isSafeInteger(spec.secretAccessGid) ||
      spec.secretAccessGid < 0 ||
      spec.secretAccessGid > 0xffff_ffff ||
      spec.secretAccessGid !== this.verifiedBootstrapGroupId()
    ) {
      throw new Error("Bootstrap secret paths or access group are malformed");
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
      "--group-add",
      String(spec.secretAccessGid),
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

  async listBootstrapContainerIdsByExactName(
    name: DockerBootstrapContainerName,
  ): Promise<DockerContainerId[]> {
    const safeName = parseDockerBootstrapContainerName(name);
    const listed = parseDockerNameLines(await this.execute([
      "ps",
      "--all",
      "--no-trunc",
      "--filter",
      `name=^/${safeName}$`,
      "--format",
      "{{json .ID}}",
    ]));
    const identities = listed.map(parseDockerContainerId);
    if (new Set(identities).size !== identities.length) {
      throw new Error("Docker bootstrap container listing is ambiguous");
    }
    return identities;
  }

  async readBootstrapContainerLogs(identity: DockerContainerId): Promise<string> {
    return this.execute([
      "logs",
      "--tail",
      "20",
      parseDockerContainerId(identity),
    ]);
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
    value.Name !== undefined && typeof value.Name !== "string" ||
    typeof value.Image !== "string" ||
    typeof value.Created !== "string" ||
    !Number.isSafeInteger(value.RestartCount) ||
    (value.RestartCount as number) < 0 ||
    !isRecord(config) ||
    !isRecord(state) ||
    typeof state.Running !== "boolean" ||
    state.Status !== undefined && typeof state.Status !== "string" ||
    state.StartedAt !== undefined && typeof state.StartedAt !== "string" ||
    state.FinishedAt !== undefined && typeof state.FinishedAt !== "string" ||
    state.ExitCode !== undefined && !Number.isSafeInteger(state.ExitCode) ||
    state.OOMKilled !== undefined && typeof state.OOMKilled !== "boolean" ||
    !isRecord(hostConfig) ||
    !isRecord(hostConfig.RestartPolicy) ||
    typeof hostConfig.RestartPolicy.Name !== "string" ||
    typeof hostConfig.Privileged !== "boolean" ||
    typeof hostConfig.NetworkMode !== "string" ||
    !isRecord(networkSettings) ||
    !Array.isArray(runtimeMounts) ||
    !runtimeMounts.every(isValidDockerRuntimeMount) ||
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
    hostConfig.GroupAdd !== undefined &&
      !isNullableStringArray(hostConfig.GroupAdd) ||
    !isNullableStringArray(hostConfig.CapAdd) ||
    !isNullablePortMap(hostConfig.PortBindings) ||
    !isNullablePortMap(networkSettings.Ports) ||
    !isNullableNetworkMap(networkSettings.Networks)
  ) {
    throw new Error("Docker container inspection is malformed");
  }
  return value as unknown as DockerContainerInspection;
}

function isValidDockerRuntimeMount(
  value: unknown,
): value is DockerContainerRuntimeMount {
  if (
    !isRecord(value) ||
    typeof value.Destination !== "string" ||
    value.Destination.length === 0 ||
    typeof value.RW !== "boolean" ||
    value.Source !== undefined && typeof value.Source !== "string"
  ) {
    return false;
  }
  if (value.Type === "volume") {
    return typeof value.Name === "string" && resourceNamePattern.test(value.Name);
  }
  if (value.Type === "bind" || value.Type === "tmpfs") {
    return value.Name === undefined || value.Name === "";
  }
  return false;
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

function isUnattachedDockerNoneNetwork(
  networks: DockerContainerInspection["NetworkSettings"]["Networks"],
): boolean {
  if (!isRecord(networks) || Object.keys(networks).length !== 1) {
    return false;
  }
  const noneNetworkValue: unknown = networks.none;
  if (!isRecord(noneNetworkValue)) {
    return false;
  }
  const noneNetwork = noneNetworkValue;
  const expectedNoneNetwork: Record<string, unknown> = {
    IPAMConfig: null,
    Links: null,
    Aliases: null,
    DriverOpts: null,
    GwPriority: 0,
    NetworkID: "",
    EndpointID: "",
    Gateway: "",
    IPAddress: "",
    MacAddress: "",
    IPPrefixLen: 0,
    IPv6Gateway: "",
    GlobalIPv6Address: "",
    GlobalIPv6PrefixLen: 0,
    DNSNames: null,
  };
  const expectedKeys = Object.keys(expectedNoneNetwork);
  return Object.keys(noneNetwork).length === expectedKeys.length &&
    expectedKeys.every((key) =>
      Object.prototype.hasOwnProperty.call(noneNetwork, key) &&
      noneNetwork[key] === expectedNoneNetwork[key]
    );
}

export function verifyBootstrapContainerInspection(
  spec: BootstrapContainerSpec,
  container: DockerContainerInspection,
  image: DockerImageInspection,
  expectedRunning = false,
): void {
  verifyPostgresImage(image);
  if (container.State.Running !== expectedRunning) {
    throw new Error("Bootstrap PostgreSQL container running state is invalid");
  }
  verifyBootstrapContainerConfiguration(spec, container, image);
}

function verifyBootstrapContainerConfiguration(
  spec: BootstrapContainerSpec,
  container: DockerContainerInspection,
  image: DockerImageInspection,
  expectedGroupAdd: readonly string[] = [String(spec.secretAccessGid)],
): void {
  const containerId = parseDockerContainerId(container.Id);
  const actualGroupAdd = container.HostConfig.GroupAdd;
  const groupAddMatches = expectedGroupAdd.length === 0
    ? actualGroupAdd === undefined || actualGroupAdd === null ||
      actualGroupAdd.length === 0
    : actualGroupAdd !== undefined && actualGroupAdd !== null &&
      actualGroupAdd.length === expectedGroupAdd.length &&
      actualGroupAdd.every((group, index) => group === expectedGroupAdd[index]);
  if (
    containerId !== container.Id.toLowerCase() ||
    container.Name !== `/${spec.containerName}` ||
    container.Image !== image.Id ||
    container.Config.Image !== postgresImageReference ||
    !sameArguments(container.Config.Entrypoint, postgresEntrypoint) ||
    !sameArguments(container.Config.Cmd, postgresCommand) ||
    container.Config.Labels === null ||
    !hasExactRecordValues(container.Config.Labels, spec.labels) ||
    container.HostConfig.NetworkMode !== "none" ||
    container.HostConfig.Privileged ||
    container.HostConfig.ReadonlyRootfs !== true ||
    container.HostConfig.CapAdd !== null &&
      container.HostConfig.CapAdd.length !== 0 ||
    container.HostConfig.CapDrop?.includes("ALL") !== true ||
    container.HostConfig.SecurityOpt?.includes("no-new-privileges:true") !== true ||
    container.HostConfig.Devices === null ||
    container.HostConfig.Devices.length !== 0 ||
    container.HostConfig.DeviceRequests !== null &&
      container.HostConfig.DeviceRequests?.length !== 0 ||
    container.HostConfig.DeviceCgroupRules !== null &&
      container.HostConfig.DeviceCgroupRules?.length !== 0 ||
    !groupAddMatches ||
    container.HostConfig.PidMode !== "" ||
    container.HostConfig.IpcMode !== "private" ||
    container.HostConfig.UTSMode !== "" ||
    container.HostConfig.PidsLimit !== 128 ||
    container.HostConfig.Memory !== 2_147_483_648 ||
    container.HostConfig.NanoCpus !== 2_000_000_000 ||
    container.HostConfig.ShmSize !== 67_108_864 ||
    container.HostConfig.PortBindings === null ||
    Object.keys(container.HostConfig.PortBindings).length !== 0 ||
    !isUnattachedDockerNoneNetwork(container.NetworkSettings.Networks) ||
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
  const runtimeVolumeMount = container.Mounts.find((mount) =>
    mount.Type === "volume" && mount.Destination === postgresVolumeDirectory
  );
  const runtimeSecretMount = container.Mounts.find((mount) =>
    mount.Type === "bind" && mount.Destination === "/run/secrets/postgres"
  );
  if (
    volumeMount === undefined ||
    volumeMount.Source !== spec.target.volumeName ||
    volumeMount.ReadOnly === true ||
    volumeMount.VolumeOptions?.NoCopy !== true ||
    secretMount === undefined ||
    secretMount.Source !== spec.secretDirectory ||
    secretMount.ReadOnly !== true ||
    runtimeVolumeMount?.Type !== "volume" ||
    runtimeVolumeMount.Name !== spec.target.volumeName ||
    runtimeVolumeMount.RW !== true ||
    runtimeSecretMount?.Type !== "bind" ||
    runtimeSecretMount.Source !== spec.secretDirectory ||
    runtimeSecretMount.RW !== false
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

function verifyStartedBootstrapContainerInspection(
  spec: BootstrapContainerSpec,
  container: DockerContainerInspection,
  expectedId: DockerContainerId,
  image: DockerImageInspection,
): void {
  if (container.Id !== expectedId) {
    throw new Error("Started bootstrap container ID does not match the recorded ID");
  }
  verifyBootstrapContainerInspection(spec, container, image, true);
  const startedAt = Date.parse(container.State.StartedAt);
  const finishedAt = Date.parse(container.State.FinishedAt);
  if (
    container.State.Status !== "running" ||
    !Number.isFinite(startedAt) ||
    startedAt === Date.parse(dockerZeroTimestamp) ||
    !Number.isFinite(finishedAt) ||
    finishedAt !== Date.parse(dockerZeroTimestamp) ||
    container.RestartCount !== 0
  ) {
    throw new Error("Started bootstrap container failed lifecycle attestation");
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
  "bootstrap-repair-intent",
  "bootstrap-secret-metadata-intent",
  "bootstrap-running",
  "database-initialized",
  "database-verified",
  "bootstrap-retirement-intent",
  "bootstrap-retired",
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
      "bootstrapRepairFailedContainerId",
      "bootstrapRepairReplacementContainerId",
      "bootstrapRepairIntentAt",
      "bootstrapRepairCompletedAt",
      "bootstrapSecretMetadataRepairedAt",
      "bootstrapRehearsalCreateIntentAt",
      "secretDirectory",
      "bootstrapSecretDirectory",
      "applicationCredentialReference",
      "clusterIdentity",
      "compatibilityVerifiedAt",
      "bootstrapCreatedAt",
      "bootstrapStartedAt",
      "databaseInitializedAt",
      "databaseVerifiedAt",
      "bootstrapRetiredAt",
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
      targetValue.bootstrapRepairFailedContainerId !== undefined &&
        (typeof targetValue.bootstrapRepairFailedContainerId !== "string" ||
          parseDockerContainerId(targetValue.bootstrapRepairFailedContainerId) !==
            targetValue.bootstrapRepairFailedContainerId) ||
      targetValue.bootstrapRepairReplacementContainerId !== undefined &&
        (typeof targetValue.bootstrapRepairReplacementContainerId !== "string" ||
          parseDockerContainerId(targetValue.bootstrapRepairReplacementContainerId) !==
            targetValue.bootstrapRepairReplacementContainerId ||
          targetValue.bootstrapRepairReplacementContainerId ===
            targetValue.bootstrapRepairFailedContainerId) ||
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
      "bootstrapRepairIntentAt",
      "bootstrapRepairCompletedAt",
      "bootstrapSecretMetadataRepairedAt",
      "bootstrapRehearsalCreateIntentAt",
      "bootstrapStartedAt",
      "databaseInitializedAt",
      "databaseVerifiedAt",
      "bootstrapRetiredAt",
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
  if (value.status === "partial" && value.currentStage === "bootstrap-retired") {
    const pending = parsePendingResource(value.pendingResource);
    const pendingTarget = pending === undefined
      ? undefined
      : parsedTargets.find((target) => target.purpose === pending.purpose);
    if (
      pending?.kind !== "bootstrap-container" ||
      pendingTarget?.bootstrapRetiredAt === undefined
    ) {
      throw new Error("Partial bootstrap-retired checkpoint is missing its retirement timestamp");
    }
  }
  const integrationRepairTarget = parsedTargets[0]!;
  const repairEvidencePresent = parsedTargets.some((target) =>
    target.bootstrapRepairFailedContainerId !== undefined ||
    target.bootstrapRepairReplacementContainerId !== undefined ||
    target.bootstrapRepairIntentAt !== undefined ||
    target.bootstrapRepairCompletedAt !== undefined
  );
  if (repairEvidencePresent) {
    const hasCompleteRepairEvidence =
      integrationRepairTarget.bootstrapRepairFailedContainerId !== undefined &&
      integrationRepairTarget.bootstrapRepairIntentAt !== undefined;
    const repairIntentCheckpoint =
      value.status === "partial" &&
      value.currentStage === "bootstrap-repair-intent" &&
      value.failureStage === "bootstrap-repair-intent" &&
      value.uncertain === true &&
      value.pendingResource !== undefined &&
      (value.pendingResource as PendingProvisioningResource).purpose === "integration" &&
      (value.pendingResource as PendingProvisioningResource).kind === "bootstrap-container" &&
      (value.pendingResource as PendingProvisioningResource).name ===
        integrationRepairTarget.bootstrapContainerName &&
      hasCompleteRepairEvidence &&
      integrationRepairTarget.bootstrapRepairCompletedAt === undefined &&
      (integrationRepairTarget.bootstrapRepairReplacementContainerId === undefined ||
        integrationRepairTarget.bootstrapRepairReplacementContainerId !==
          integrationRepairTarget.bootstrapRepairFailedContainerId) &&
      integrationRepairTarget.bootstrapContainerId ===
        integrationRepairTarget.bootstrapRepairFailedContainerId &&
      integrationRepairTarget.bootstrapCreatedAt !== undefined &&
      integrationRepairTarget.compatibilityVerifiedAt !== undefined &&
      integrationRepairTarget.secretDirectory !== undefined &&
      integrationRepairTarget.bootstrapSecretDirectory !== undefined &&
      integrationRepairTarget.bootstrapStartedAt === undefined &&
      integrationRepairTarget.databaseInitializedAt === undefined &&
      integrationRepairTarget.databaseVerifiedAt === undefined &&
      integrationRepairTarget.bootstrapRetiredAt === undefined &&
      integrationRepairTarget.bootstrapStoppedAt === undefined &&
      integrationRepairTarget.bootstrapRemovedAt === undefined &&
      integrationRepairTarget.secretSourceDeletedAt === undefined &&
      integrationRepairTarget.finalStartedAt === undefined &&
      integrationRepairTarget.finalAttestedAt === undefined &&
      integrationRepairTarget.readyAt === undefined &&
      integrationRepairTarget.clusterIdentity === undefined &&
      parsedTargets[1]!.bootstrapRepairFailedContainerId === undefined &&
      parsedTargets[1]!.bootstrapRepairReplacementContainerId === undefined &&
      parsedTargets[1]!.bootstrapRepairIntentAt === undefined &&
      parsedTargets[1]!.bootstrapRepairCompletedAt === undefined;
    const completedRepairEvidence =
      hasCompleteRepairEvidence &&
      integrationRepairTarget.bootstrapRepairCompletedAt !== undefined &&
      integrationRepairTarget.bootstrapContainerId !== undefined &&
      integrationRepairTarget.bootstrapContainerId !==
        integrationRepairTarget.bootstrapRepairFailedContainerId &&
      (integrationRepairTarget.bootstrapRepairReplacementContainerId === undefined ||
        integrationRepairTarget.bootstrapRepairReplacementContainerId ===
          integrationRepairTarget.bootstrapContainerId) &&
      integrationRepairTarget.bootstrapCreatedAt ===
        integrationRepairTarget.bootstrapRepairCompletedAt &&
      Date.parse(integrationRepairTarget.bootstrapRepairCompletedAt) >=
        Date.parse(integrationRepairTarget.bootstrapRepairIntentAt!) &&
      value.currentStage !== "bootstrap-repair-intent" &&
      parsedTargets[1]!.bootstrapRepairFailedContainerId === undefined &&
      parsedTargets[1]!.bootstrapRepairReplacementContainerId === undefined &&
      parsedTargets[1]!.bootstrapRepairIntentAt === undefined &&
      parsedTargets[1]!.bootstrapRepairCompletedAt === undefined;
    if (!repairIntentCheckpoint && !completedRepairEvidence) {
      throw new Error("Bootstrap repair checkpoint evidence is inconsistent");
    }
  }
  if (value.currentStage === "bootstrap-repair-intent" && !repairEvidencePresent) {
    throw new Error("Bootstrap repair intent is missing durable evidence");
  }
  const integrationState = parsedTargets[0]!;
  const rehearsalState = parsedTargets[1]!;
  if (
    integrationState.bootstrapSecretMetadataRepairedAt !== undefined ||
    integrationState.bootstrapRehearsalCreateIntentAt !== undefined ||
    value.currentStage === "bootstrap-secret-metadata-intent" &&
      (
        value.status !== "partial" ||
        value.failureStage !== "bootstrap-secret-metadata-intent" ||
        value.uncertain !== true ||
        value.pendingResource?.purpose !== "rehearsal" ||
        value.pendingResource.kind !== "secret-source" ||
        value.pendingResource.name !== "bootstrap-secret-metadata" ||
        integrationState.readyAt === undefined ||
        integrationState.clusterIdentity === undefined ||
        rehearsalState.bootstrapContainerId !== undefined ||
        rehearsalState.bootstrapCreatedAt !== undefined ||
        rehearsalState.bootstrapStartedAt !== undefined ||
        rehearsalState.databaseInitializedAt !== undefined ||
        rehearsalState.databaseVerifiedAt !== undefined ||
        rehearsalState.bootstrapRetiredAt !== undefined ||
        rehearsalState.bootstrapStoppedAt !== undefined ||
        rehearsalState.bootstrapRemovedAt !== undefined ||
        rehearsalState.secretSourceDeletedAt !== undefined ||
        rehearsalState.finalStartedAt !== undefined ||
        rehearsalState.finalAttestedAt !== undefined ||
        rehearsalState.readyAt !== undefined ||
        rehearsalState.clusterIdentity !== undefined
      ) ||
    value.currentStage === "bootstrap-intent" &&
      value.pendingResource?.purpose === "rehearsal" &&
      value.pendingResource.kind === "bootstrap-container" &&
      (
        rehearsalState.bootstrapSecretMetadataRepairedAt !== undefined ||
        rehearsalState.bootstrapRehearsalCreateIntentAt !== undefined
      ) &&
      (
        rehearsalState.bootstrapSecretMetadataRepairedAt === undefined ||
        rehearsalState.bootstrapRehearsalCreateIntentAt === undefined ||
        value.uncertain !== true ||
        !(
          value.status === "creating" && value.failureStage === undefined ||
          value.status === "partial" && value.failureStage === "bootstrap-intent"
        ) ||
        integrationState.readyAt === undefined ||
        integrationState.clusterIdentity === undefined ||
        rehearsalState.bootstrapContainerId !== undefined ||
        rehearsalState.bootstrapCreatedAt !== undefined ||
        rehearsalState.bootstrapStartedAt !== undefined ||
        rehearsalState.databaseInitializedAt !== undefined ||
        rehearsalState.databaseVerifiedAt !== undefined ||
        rehearsalState.bootstrapRetiredAt !== undefined ||
        rehearsalState.bootstrapStoppedAt !== undefined ||
        rehearsalState.bootstrapRemovedAt !== undefined ||
        rehearsalState.secretSourceDeletedAt !== undefined ||
        rehearsalState.finalStartedAt !== undefined ||
        rehearsalState.finalAttestedAt !== undefined ||
        rehearsalState.readyAt !== undefined ||
        rehearsalState.clusterIdentity !== undefined
      )
  ) {
    throw new Error("Bootstrap secret metadata recovery checkpoint is inconsistent");
  }
  if (
    rehearsalState.bootstrapSecretMetadataRepairedAt !== undefined &&
    (
      rehearsalState.bootstrapSecretMetadataRepairedAt !==
        rehearsalState.bootstrapSecretMetadataRepairedAt.trim() ||
      !isValidManifestTimestamp(rehearsalState.bootstrapSecretMetadataRepairedAt)
    )
  ) {
    throw new Error("Bootstrap secret metadata repair evidence is malformed");
  }
  if (
    rehearsalState.bootstrapRehearsalCreateIntentAt !== undefined &&
    (
      rehearsalState.bootstrapSecretMetadataRepairedAt === undefined ||
      !isValidManifestTimestamp(rehearsalState.bootstrapRehearsalCreateIntentAt)
    )
  ) {
    throw new Error("Rehearsal bootstrap creation intent is malformed");
  }
  if (parsedTargets[0]?.runId === parsedTargets[1]?.runId) {
    throw new Error("Bootstrap ownership manifest contains duplicate run IDs");
  }
  if (
    value.status === "complete" &&
    parsedTargets.some((target) =>
      target.readyAt === undefined ||
      target.bootstrapContainerId === undefined ||
      target.clusterIdentity === undefined ||
      target.bootstrapRetiredAt === undefined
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

function assertProtectedFileMetadata(
  path: string,
  expectedMode: number,
  description: string,
): void {
  let descriptor: number | undefined;
  try {
    descriptor = openSync(path, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
    const stat = fstatSync(descriptor);
    const pathStat = lstatSync(path);
    const uid = process.getuid?.();
    if (
      resolve(path) !== path ||
      realpathSync(path) !== path ||
      !stat.isFile() ||
      stat.size <= 0 ||
      stat.nlink !== 1 ||
      (stat.mode & 0o7777) !== expectedMode ||
      uid === undefined ||
      stat.uid !== uid ||
      pathStat.isSymbolicLink() ||
      !pathStat.isFile() ||
      pathStat.nlink !== 1 ||
      pathStat.dev !== stat.dev ||
      pathStat.ino !== stat.ino
    ) {
      throw new Error(`${description} has unsafe metadata`);
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith(description)) {
      throw error;
    }
    throw new Error(`${description} is missing or unsafe`);
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
}

function assertProtectedDirectoryEntries(
  path: string,
  expectedParent: string | undefined,
  expectedEntries: readonly string[],
  description: string,
): void {
  const descriptor = assertProtectedDirectory(path, expectedParent, description);
  try {
    const entries = readdirSync(`/proc/self/fd/${descriptor}`).sort();
    if (entries.length !== expectedEntries.length ||
      entries.some((entry, index) => entry !== [...expectedEntries].sort()[index])) {
      throw new Error(`${description} contains unexpected entries`);
    }
  } finally {
    closeSync(descriptor);
  }
}

type BootstrapSecretPermissionProfile =
  | "legacy"
  | "legacy-password-updated"
  | "legacy-files-updated"
  | "group-directory-open"
  | "group-password-updated"
  | "supplementary-group";

interface BootstrapSecretMetadata {
  readonly gid: number;
  readonly profile: BootstrapSecretPermissionProfile;
}

export interface HostIdentity {
  readonly uid: number | undefined;
  readonly gid: number | undefined;
  readonly effectiveGid: number | undefined;
}

export interface HostIdentityGroupEnumeration {
  readonly nsswitch: string;
  readonly passwdProviders: readonly HostIdentityProviderOutput[];
  readonly groupProviders: readonly HostIdentityProviderOutput[];
}

export type HostIdentityProvider = "files" | "systemd";

export interface HostIdentityProviderOutput {
  readonly provider: HostIdentityProvider;
  readonly output: string;
  readonly memberships?: string;
}

interface EnumeratedPasswdEntry {
  readonly name: string;
  readonly uid: number;
  readonly gid: number;
}

interface EnumeratedGroupEntry {
  readonly name: string;
  readonly gid: number;
  readonly members: readonly string[];
}

const hostIdentityEnumerationMaxBufferBytes = 16 * 1024 * 1024;
const hostIdentityEnumerationTimeoutMs = 10_000;
const hostIdentityNamePattern = /^[a-zA-Z_][a-zA-Z0-9_.-]*\$?$/;
const hostIdentityProviderNames = new Set<HostIdentityProvider>([
  "files",
  "systemd",
]);
const hostIdentityNssActionPattern =
  /^\[(?:!?(?:SUCCESS|NOTFOUND|UNAVAIL|TRYAGAIN)=(?:return|continue|merge))(?:\s+!?(?:SUCCESS|NOTFOUND|UNAVAIL|TRYAGAIN)=(?:return|continue|merge))*\]$/i;

interface HostNssProviders {
  readonly passwd: readonly HostIdentityProvider[];
  readonly group: readonly HostIdentityProvider[];
}

interface HostIdentityCommandOptions {
  readonly encoding: "utf8";
  readonly timeout: number;
  readonly maxBuffer: number;
  readonly env: NodeJS.ProcessEnv;
  readonly stdio: ["ignore", "pipe", "ignore"];
  readonly windowsHide: true;
}

type HostIdentityCommandRunner = (
  file: string,
  args: readonly string[],
  options: HostIdentityCommandOptions,
) => string;

function parseHostNssProviders(nsswitch: string): HostNssProviders {
  if (nsswitch.length === 0 || nsswitch.includes("\0")) {
    throw new Error("Host NSS configuration is invalid");
  }
  const found: Partial<Record<"passwd" | "group", readonly HostIdentityProvider[]>> = {};
  for (const rawLine of nsswitch.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, "").trim();
    if (line.length === 0) continue;
    const match = /^(passwd|group)\s*:\s*(.*)$/.exec(line);
    if (!match) continue;
    const database = match[1] as "passwd" | "group";
    if (found[database] !== undefined || match[2]!.endsWith("\\")) {
      throw new Error("Host NSS configuration is ambiguous");
    }

    const providerText = match[2]!.replace(/\[[^\]]*\]/g, (action) => {
      if (!hostIdentityNssActionPattern.test(action)) {
        throw new Error("Host NSS action is unsupported");
      }
      return " ";
    });
    if (/[\[\]]/.test(providerText)) {
      throw new Error("Host NSS action is malformed");
    }
    const providerNames = providerText.trim().split(/\s+/).filter(Boolean);
    if (
      providerNames.length === 0 ||
      providerNames.some(
        (name) => !hostIdentityProviderNames.has(name as HostIdentityProvider),
      ) ||
      new Set(providerNames).size !== providerNames.length
    ) {
      throw new Error("Host NSS provider is unsupported or ambiguous");
    }
    found[database] = providerNames as HostIdentityProvider[];
  }
  if (found.passwd === undefined || found.group === undefined) {
    throw new Error("Host NSS configuration is incomplete");
  }
  return { passwd: found.passwd, group: found.group };
}

const hostIdentityUserdbctlPath = "/usr/bin/userdbctl";
// systemd NSS enumeration can succeed without returning its userdb records.
const hostIdentityUserdbctlOptions = [
  "--no-pager",
  "--no-legend",
  "--output=classic",
  "--service=io.systemd.Multiplexer",
  "--with-nss=no",
  "--with-varlink=yes",
  "--with-dropin=yes",
  "--synthesize=no",
] as const;

const hostIdentityCommandOptions: HostIdentityCommandOptions = {
  encoding: "utf8",
  timeout: hostIdentityEnumerationTimeoutMs,
  maxBuffer: hostIdentityEnumerationMaxBufferBytes,
  env: { LC_ALL: "C", LANG: "C" },
  stdio: ["ignore", "pipe", "ignore"],
  windowsHide: true,
};

const runHostIdentityCommand: HostIdentityCommandRunner = (file, args, options) =>
  execFileSync(file, [...args], options);

export function enumerateConfiguredHostIdentityGroups(
  nsswitch: string,
  runCommand: HostIdentityCommandRunner = runHostIdentityCommand,
): HostIdentityGroupEnumeration {
  const providers = parseHostNssProviders(nsswitch);
  const enumeratePasswd = (
    provider: HostIdentityProvider,
  ): HostIdentityProviderOutput => ({
    provider,
    output: provider === "files"
      ? runCommand(
          "/usr/bin/getent",
          [`--service=${provider}`, "passwd"],
          hostIdentityCommandOptions,
        )
      : runCommand(
          hostIdentityUserdbctlPath,
          [...hostIdentityUserdbctlOptions, "user"],
          hostIdentityCommandOptions,
        ),
  });
  const enumerateGroup = (
    provider: HostIdentityProvider,
  ): HostIdentityProviderOutput => {
    if (provider === "files") {
      return {
        provider,
        output: runCommand(
          "/usr/bin/getent",
          [`--service=${provider}`, "group"],
          hostIdentityCommandOptions,
        ),
      };
    }
    return {
      provider,
      output: runCommand(
        hostIdentityUserdbctlPath,
        [...hostIdentityUserdbctlOptions, "group"],
        hostIdentityCommandOptions,
      ),
      memberships: runCommand(
        hostIdentityUserdbctlPath,
        [...hostIdentityUserdbctlOptions, "users-in-group"],
        hostIdentityCommandOptions,
      ),
    };
  };
  return {
    nsswitch,
    passwdProviders: providers.passwd.map(enumeratePasswd),
    groupProviders: providers.group.map(enumerateGroup),
  };
}

function enumerateHostIdentityGroups(): HostIdentityGroupEnumeration {
  return enumerateConfiguredHostIdentityGroups(
    readFileSync("/etc/nsswitch.conf", "utf8"),
  );
}

type HostIdentityEnumerationProvider = () => HostIdentityGroupEnumeration;

interface BootstrapWorkflowDependencies {
  readonly enumerateHostIdentityGroups: HostIdentityEnumerationProvider;
}

const productionBootstrapWorkflowDependencies: BootstrapWorkflowDependencies = {
  enumerateHostIdentityGroups: enumerateHostIdentityGroups,
};

function parseHostNumericId(value: string): number {
  if (!/^(?:0|[1-9]\d*)$/.test(value)) {
    throw new Error("Host identity enumeration is invalid");
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed > 0xffff_ffff) {
    throw new Error("Host identity enumeration is invalid");
  }
  return parsed;
}

function hostEnumerationLines(output: string): string[] {
  if (output.includes("\0")) {
    throw new Error("Host identity enumeration is invalid");
  }
  if (output.length === 0) return [];
  const lines = output.split(/\r?\n/);
  if (lines[lines.length - 1] === "") lines.pop();
  if (lines.length === 0 || lines.some((line) => line.length === 0)) {
    throw new Error("Host identity enumeration is invalid");
  }
  return lines;
}

function parseHostPasswdEntries(output: string): EnumeratedPasswdEntry[] {
  const entries = hostEnumerationLines(output).map((line) => {
    const fields = line.split(":");
    if (
      fields.length !== 7 ||
      !hostIdentityNamePattern.test(fields[0] ?? "")
    ) {
      throw new Error("Host identity enumeration is invalid");
    }
    return {
      name: fields[0]!,
      uid: parseHostNumericId(fields[2]!),
      gid: parseHostNumericId(fields[3]!),
    };
  });
  const names = new Set<string>();
  const uids = new Set<number>();
  for (const entry of entries) {
    if (names.has(entry.name) || uids.has(entry.uid)) {
      throw new Error("Host identity enumeration is ambiguous");
    }
    names.add(entry.name);
    uids.add(entry.uid);
  }
  return entries;
}

export function parseHostGroupEntries(outputs: readonly string[]): EnumeratedGroupEntry[] {
  const entries = outputs.flatMap((output) => hostEnumerationLines(output).map((line) => {
    const fields = line.split(":");
    if (
      fields.length !== 4 ||
      !hostIdentityNamePattern.test(fields[0] ?? "")
    ) {
      throw new Error("Host group enumeration is invalid");
    }
    const members = fields[3] === "" ? [] : fields[3]!.split(",");
    if (
      members.some((member) => !hostIdentityNamePattern.test(member)) ||
      new Set(members).size !== members.length
    ) {
      throw new Error("Host group enumeration is invalid");
    }
    return {
      name: fields[0]!,
      gid: parseHostNumericId(fields[2]!),
      members,
    };
  }));
  const byName = new Map<string, EnumeratedGroupEntry>();
  const byGid = new Map<number, EnumeratedGroupEntry>();
  for (const entry of entries) {
    const sameName = byName.get(entry.name);
    const sameGid = byGid.get(entry.gid);
    if (
      (sameName !== undefined && sameName.gid !== entry.gid) ||
      (sameGid !== undefined && sameGid.name !== entry.name)
    ) {
      throw new Error("Host group enumeration is ambiguous");
    }
    if (sameName !== undefined) {
      const merged = {
        name: entry.name,
        gid: entry.gid,
        members: [...new Set([...sameName.members, ...entry.members])],
      };
      byName.set(entry.name, merged);
      byGid.set(entry.gid, merged);
    } else {
      byName.set(entry.name, entry);
      byGid.set(entry.gid, entry);
    }
  }
  return [...byName.values()];
}

export function mergeHostGroupMemberships(
  groups: readonly EnumeratedGroupEntry[],
  outputs: readonly string[],
): EnumeratedGroupEntry[] {
  const membersByGroup = new Map<string, Set<string>>();
  const knownGroups = new Set(groups.map((group) => group.name));
  for (const output of outputs) {
    for (const line of hostEnumerationLines(output)) {
      const fields = line.split(":");
      if (
        fields.length !== 2 ||
        !hostIdentityNamePattern.test(fields[0] ?? "") ||
        !hostIdentityNamePattern.test(fields[1] ?? "") ||
        !knownGroups.has(fields[1]!)
      ) {
        throw new Error("Host group membership enumeration is invalid");
      }
      const members = membersByGroup.get(fields[1]!) ?? new Set<string>();
      members.add(fields[0]!);
      membersByGroup.set(fields[1]!, members);
    }
  }
  return groups.map((group) => ({
    ...group,
    members: [...new Set([
      ...group.members,
      ...(membersByGroup.get(group.name) ?? []),
    ])],
  }));
}

function verifyProviderOutputs(
  configured: readonly HostIdentityProvider[],
  outputs: readonly HostIdentityProviderOutput[],
  requireSystemdMemberships = false,
): HostIdentityProviderOutput[] {
  if (
    !Array.isArray(outputs) ||
    outputs.length !== configured.length ||
    outputs.some(
      (entry, index) =>
        entry === null ||
        typeof entry !== "object" ||
        entry.provider !== configured[index] ||
        typeof entry.output !== "string" ||
        (entry.provider === "systemd" &&
          requireSystemdMemberships &&
          typeof entry.memberships !== "string") ||
        (entry.provider !== "systemd" && entry.memberships !== undefined) ||
        (!requireSystemdMemberships && entry.memberships !== undefined),
    )
  ) {
    throw new Error("Host identity provider enumeration is incomplete");
  }
  return outputs as HostIdentityProviderOutput[];
}

export function verifyPrivatePrimaryGroupId(
  identity: HostIdentity,
  enumerate: () => HostIdentityGroupEnumeration,
): number {
  try {
    const { uid, gid, effectiveGid } = identity;
    if (
      uid === undefined ||
      gid === undefined ||
      effectiveGid === undefined ||
      gid !== effectiveGid ||
      !Number.isSafeInteger(uid) ||
      uid < 0 ||
      uid > 0xffff_ffff ||
      !Number.isSafeInteger(gid) ||
      gid < 0 ||
      gid > 0xffff_ffff
    ) {
      throw new Error("Invalid provisioner identity");
    }

    const enumeration = enumerate();
    const providers = parseHostNssProviders(enumeration.nsswitch);
    const passwdProviders = verifyProviderOutputs(
      providers.passwd,
      enumeration.passwdProviders,
    );
    const groupProviders = verifyProviderOutputs(
      providers.group,
      enumeration.groupProviders,
      true,
    );
    const passwdEntries = passwdProviders.flatMap((entry) =>
      parseHostPasswdEntries(entry.output),
    );
    const passwdNames = new Set(passwdEntries.map((entry) => entry.name));
    const passwdUids = new Set(passwdEntries.map((entry) => entry.uid));
    if (
      passwdNames.size !== passwdEntries.length ||
      passwdUids.size !== passwdEntries.length
    ) {
      throw new Error("Host identity enumeration is ambiguous");
    }
    const baseGroupEntries = parseHostGroupEntries(
      groupProviders.map((entry) => entry.output),
    );
    const memberships = groupProviders
      .filter((entry) => entry.provider === "systemd")
      .map((entry) => entry.memberships!);
    const groupEntries = mergeHostGroupMemberships(
      baseGroupEntries,
      memberships,
    );
    const provisionerEntries = passwdEntries.filter((entry) => entry.uid === uid);
    if (
      provisionerEntries.length !== 1 ||
      provisionerEntries[0]!.gid !== gid
    ) {
      throw new Error("Provisioner identity is ambiguous");
    }
    const provisioner = provisionerEntries[0]!;
    const primaryGroupEntries = groupEntries.filter((entry) => entry.gid === gid);
    const usersWithPrimaryGroup = passwdEntries.filter((entry) => entry.gid === gid);
    if (
      primaryGroupEntries.length !== 1 ||
      usersWithPrimaryGroup.length !== 1 ||
      usersWithPrimaryGroup[0]!.uid !== uid ||
      primaryGroupEntries[0]!.members.some((member) => member !== provisioner.name)
    ) {
      throw new Error("Provisioner primary group is not private");
    }
    return gid;
  } catch {
    throw new Error("Provisioner primary group privacy could not be verified");
  }
}

function verifiedPrimaryGroupId(
  enumerate: HostIdentityEnumerationProvider = enumerateHostIdentityGroups,
): number {
  return verifyPrivatePrimaryGroupId({
    uid: process.getuid?.(),
    gid: process.getgid?.(),
    effectiveGid: process.getegid?.(),
  }, enumerate);
}

function assertProtectedBootstrapSecretMetadata(
  path: string,
  expectedParent: string,
  allowedProfiles: readonly BootstrapSecretPermissionProfile[],
  enumerate: HostIdentityEnumerationProvider,
): BootstrapSecretMetadata {
  let descriptor: number | undefined;
  const uid = process.getuid?.();
  const gid = verifiedPrimaryGroupId(enumerate);
  try {
    if (
      !isAbsolute(path) ||
      resolve(path) !== path ||
      dirname(path) !== expectedParent ||
      realpathSync(path) !== path
    ) {
      throw new Error("Bootstrap secret directory has an unsafe path");
    }
    const stat = lstatSync(path);
    const mode = stat.mode & 0o7777;
    if (
      mode !== 0o700 && mode !== 0o710 ||
      stat.isSymbolicLink() ||
      !stat.isDirectory() ||
      uid === undefined ||
      stat.uid !== uid ||
      stat.gid !== gid
    ) {
      throw new Error("Bootstrap secret directory has unsafe metadata");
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
      openedStat.gid !== gid ||
      (openedStat.mode & 0o7777) !== mode
    ) {
      throw new Error("Bootstrap secret directory changed during inspection");
    }
    const entries = readdirSync(`/proc/self/fd/${descriptor}`).sort();
    if (entries.length !== 2 ||
      entries[0] !== "bootstrap-password" ||
      entries[1] !== "bootstrap.sql") {
      throw new Error("Bootstrap secret directory has unexpected entries");
    }
    const fileModes: number[] = [];
    for (const name of ["bootstrap-password", "bootstrap.sql"] as const) {
      const filePath = join(path, name);
      let fileDescriptor: number | undefined;
      try {
        fileDescriptor = openSync(
          `/proc/self/fd/${descriptor}/${name}`,
          fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW,
        );
        const fileStat = fstatSync(fileDescriptor);
        const pathStat = lstatSync(filePath);
        if (
          realpathSync(filePath) !== filePath ||
          !fileStat.isFile() ||
          fileStat.size <= 0 ||
          fileStat.nlink !== 1 ||
          ((fileStat.mode & 0o7777) !== 0o400 &&
            (fileStat.mode & 0o7777) !== 0o440) ||
          uid === undefined ||
          fileStat.uid !== uid ||
          fileStat.gid !== gid ||
          pathStat.isSymbolicLink() ||
          !pathStat.isFile() ||
          pathStat.nlink !== 1 ||
          pathStat.dev !== fileStat.dev ||
          pathStat.ino !== fileStat.ino
        ) {
          throw new Error("Bootstrap secret file has unsafe metadata");
        }
        fileModes.push(fileStat.mode & 0o7777);
      } finally {
        if (fileDescriptor !== undefined) closeSync(fileDescriptor);
      }
    }
    const passwordMode = fileModes[0];
    const sqlMode = fileModes[1];
    const profile =
      mode === 0o700 && passwordMode === 0o400 && sqlMode === 0o400
        ? "legacy"
        : mode === 0o700 && passwordMode === 0o440 && sqlMode === 0o400
          ? "legacy-password-updated"
          : mode === 0o700 && passwordMode === 0o440 && sqlMode === 0o440
            ? "legacy-files-updated"
            : mode === 0o710 && passwordMode === 0o400 && sqlMode === 0o400
              ? "group-directory-open"
              : mode === 0o710 && passwordMode === 0o440 && sqlMode === 0o400
                ? "group-password-updated"
                : mode === 0o710 && passwordMode === 0o440 && sqlMode === 0o440
                  ? "supplementary-group"
                  : undefined;
    if (profile === undefined || !allowedProfiles.includes(profile)) {
      throw new Error("Bootstrap secret metadata profile is not recognized");
    }
    return { gid, profile };
  } catch {
    throw new Error("Protected bootstrap secret metadata is unsafe");
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
}

function repairProtectedBootstrapSecretMetadata(
  secretDirectory: string,
  bootstrapDirectory: string,
  enumerate: HostIdentityEnumerationProvider,
  observe?: BootstrapProvisioningOptions["bootstrapSecretMetadataRepairObserver"],
): number {
  const metadata = assertProtectedBootstrapSecretMetadata(
    bootstrapDirectory,
    secretDirectory,
    [
      "legacy",
      "legacy-password-updated",
      "legacy-files-updated",
      "group-directory-open",
      "group-password-updated",
      "supplementary-group",
    ],
    enumerate,
  );
  if (metadata.profile === "supplementary-group") {
    return metadata.gid;
  }

  const rootDescriptor = assertProtectedDirectory(
    secretDirectory,
    dirname(secretDirectory),
    "Protected secret directory",
  );
  let directoryDescriptor: number | undefined;
  try {
    directoryDescriptor = openSync(
      `/proc/self/fd/${rootDescriptor}/bootstrap`,
      fsConstants.O_RDONLY | fsConstants.O_DIRECTORY | fsConstants.O_NOFOLLOW,
    );
    const uid = process.getuid?.();
    const directoryStat = fstatSync(directoryDescriptor);
    const pathStat = lstatSync(bootstrapDirectory);
    if (
      uid === undefined ||
      !directoryStat.isDirectory() ||
      directoryStat.dev !== pathStat.dev ||
      directoryStat.ino !== pathStat.ino ||
      directoryStat.uid !== uid ||
      directoryStat.gid !== metadata.gid ||
      ((directoryStat.mode & 0o7777) !== 0o700 &&
        (directoryStat.mode & 0o7777) !== 0o710) ||
      pathStat.isSymbolicLink()
    ) {
      throw new Error("Bootstrap secret directory changed before repair");
    }
    if (readdirSync(`/proc/self/fd/${directoryDescriptor}`).sort().join("\0") !==
        "bootstrap-password\0bootstrap.sql") {
      throw new Error("Bootstrap secret directory changed before repair");
    }

    if ((directoryStat.mode & 0o7777) === 0o700) {
      observe?.("bootstrap-directory", "before");
      fchmodSync(directoryDescriptor, 0o710);
      fsyncSync(directoryDescriptor);
      observe?.("bootstrap-directory", "after");
    }

    for (const name of ["bootstrap-password", "bootstrap.sql"] as const) {
      let fileDescriptor: number | undefined;
      try {
        fileDescriptor = openSync(
          `/proc/self/fd/${directoryDescriptor}/${name}`,
          fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW,
        );
        const fileStat = fstatSync(fileDescriptor);
        const currentPathStat = lstatSync(join(bootstrapDirectory, name));
        if (
          !fileStat.isFile() ||
          fileStat.size <= 0 ||
          fileStat.nlink !== 1 ||
          ((fileStat.mode & 0o7777) !== 0o400 &&
            (fileStat.mode & 0o7777) !== 0o440) ||
          fileStat.uid !== uid ||
          fileStat.gid !== metadata.gid ||
          currentPathStat.isSymbolicLink() ||
          currentPathStat.dev !== fileStat.dev ||
          currentPathStat.ino !== fileStat.ino
        ) {
          throw new Error("Bootstrap secret file changed before repair");
        }
        if ((fileStat.mode & 0o7777) === 0o400) {
          const step = name === "bootstrap-password"
            ? "bootstrap-password"
            : "bootstrap-sql";
          observe?.(step, "before");
          fchmodSync(fileDescriptor, 0o440);
          fsyncSync(fileDescriptor);
          observe?.(step, "after");
        }
      } finally {
        if (fileDescriptor !== undefined) closeSync(fileDescriptor);
      }
    }
    fsyncSync(rootDescriptor);
  } finally {
    if (directoryDescriptor !== undefined) closeSync(directoryDescriptor);
    closeSync(rootDescriptor);
  }
  const verified = assertProtectedBootstrapSecretMetadata(
    bootstrapDirectory,
    secretDirectory,
    ["supplementary-group"],
    enumerate,
  );
  return verified.gid;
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

function verifyBootstrapRecoverySecretMetadata(
  bootstrapState: BootstrapStateManifest,
  secretState: SecretStateManifest,
  secretParent: string,
  mode: "recovery" | "repair",
  enumerate: HostIdentityEnumerationProvider,
  repairProgressPurpose?: PostgresTargetPurpose,
): void {
  for (const [index, target] of bootstrapState.targets.entries()) {
    const secretTarget = secretState.targets[index]!;
    if (target.secretDirectory !== secretTarget.secretDirectory) {
      throw new Error("Protected secret state does not match the bootstrap checkpoint");
    }
    const root = secretTarget.secretDirectory;
    const bootstrapDirectory = join(root, "bootstrap");
    const applicationDirectory = join(root, "application");
    const retiredIntegrationBootstrapSource =
      index === 0 &&
      target.secretSourceDeletedAt !== undefined;
    assertProtectedDirectoryEntries(
      root,
      secretParent,
      retiredIntegrationBootstrapSource
        ? ["application"]
        : ["application", "bootstrap"],
      "Protected secret directory",
    );
    if (retiredIntegrationBootstrapSource) {
      if (lstatOrNull(bootstrapDirectory) !== null) {
        throw new Error("Retired integration bootstrap secret source still exists");
      }
    } else {
      const allowedBootstrapProfiles: BootstrapSecretPermissionProfile[] =
        target.bootstrapSecretMetadataRepairedAt !== undefined
          ? ["supplementary-group"]
          : mode === "repair" || index === 1
            ? ["supplementary-group", "legacy"]
            : ["supplementary-group"];
      if (repairProgressPurpose === target.purpose) {
        allowedBootstrapProfiles.push(
          "legacy-password-updated",
          "legacy-files-updated",
          "group-directory-open",
          "group-password-updated",
        );
      }
      assertProtectedBootstrapSecretMetadata(
        bootstrapDirectory,
        root,
        allowedBootstrapProfiles,
        enumerate,
      );
    }
    assertProtectedDirectoryEntries(
      applicationDirectory,
      root,
      ["connection.json"],
      "Application secret directory",
    );
    assertProtectedFileMetadata(
      join(applicationDirectory, "connection.json"),
      0o400,
      "Application credential file",
    );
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

interface BootstrapCreatedRecoveryContext {
  readonly checkpoint:
    | "bootstrap-created"
    | "bootstrap-repair-intent"
    | "bootstrap-secret-metadata-intent"
    | "rehearsal-bootstrap-intent";
  readonly resumeTargetIndex: 0 | 1;
  readonly discoveredBootstrapContainerId?: DockerContainerId;
  readonly stateDirectory: string;
  readonly daemonId: string;
  readonly resourceManifest: NonSecretProvisionerManifest;
  readonly bootstrapState: BootstrapStateManifest;
  readonly secretState: SecretStateManifest;
}

interface PersistedBootstrapCreatedRecoveryContext
  extends BootstrapCreatedRecoveryContext {
  readonly secretParent: string;
}

interface BootstrapCreatedRecoveryValidationOptions {
  readonly allowUncertainStartFailure?: boolean;
  readonly allowRepairIntent?: boolean;
  readonly allowSecretMetadataIntent?: boolean;
  readonly allowRehearsalBootstrapIntent?: boolean;
  readonly secretMetadataMode?: "recovery" | "repair";
  readonly repairProgressPurpose?: PostgresTargetPurpose;
}

type BootstrapRecoveryPreflightStage =
  | "persisted-state-validation"
  | "secret-mount-validation"
  | "secret-metadata-validation"
  | "docker-daemon-identity-validation"
  | "exclusive-control-authorization"
  | "pinned-image-verification"
  | "integration-resource-attestation"
  | "rehearsal-resource-attestation"
  | "bootstrap-spec-construction"
  | "bootstrap-container-id-validation"
  | "bootstrap-container-inspection-and-parsing"
  | "pinned-postgres-image-inspection"
  | "pinned-postgres-image-verification"
  | "strict-bootstrap-container-configuration-verification"
  | "never-started-lifecycle-verification"
  | "failed-bootstrap-lifecycle-verification"
  | "known-bootstrap-password-permission-failure-verification"
  | "bootstrap-repair-container-discovery";

const bootstrapRecoveryPreflightExplanations: Record<
  BootstrapRecoveryPreflightStage,
  string
> = {
  "persisted-state-validation":
    "Persisted bootstrap recovery state is invalid or unsupported.",
  "secret-mount-validation":
    "Protected secret mount validation failed.",
  "secret-metadata-validation":
    "Protected secret metadata validation failed.",
  "docker-daemon-identity-validation":
    "Docker daemon identity validation failed.",
  "exclusive-control-authorization":
    "Exclusive Docker daemon control could not be authorized.",
  "pinned-image-verification":
    "Pinned image verification failed.",
  "integration-resource-attestation":
    "Integration PostgreSQL resources failed attestation.",
  "rehearsal-resource-attestation":
    "Rehearsal PostgreSQL resources failed attestation.",
  "bootstrap-spec-construction":
    "Integration bootstrap specification could not be constructed.",
  "bootstrap-container-id-validation":
    "Recorded integration bootstrap container ID is invalid.",
  "bootstrap-container-inspection-and-parsing":
    "Integration bootstrap container inspection failed validation.",
  "pinned-postgres-image-inspection":
    "Pinned PostgreSQL image inspection failed.",
  "pinned-postgres-image-verification":
    "Pinned PostgreSQL image verification failed.",
  "strict-bootstrap-container-configuration-verification":
    "Integration bootstrap container configuration failed verification.",
  "never-started-lifecycle-verification":
    "Integration bootstrap container lifecycle is not safely unstarted.",
  "failed-bootstrap-lifecycle-verification":
    "Integration bootstrap helper did not match the supported failed-start state.",
  "known-bootstrap-password-permission-failure-verification":
    "Integration bootstrap helper failure did not match the supported permission error.",
  "bootstrap-repair-container-discovery":
    "Bootstrap repair found missing, duplicate, or conflicting helper containers.",
};

class BootstrapRecoveryPreflightError extends Error {
  constructor(readonly stage: BootstrapRecoveryPreflightStage) {
    super(bootstrapRecoveryPreflightExplanations[stage]);
    this.name = "BootstrapRecoveryPreflightError";
  }
}

async function withBootstrapRecoveryPreflightStage<T>(
  stage: BootstrapRecoveryPreflightStage,
  action: () => T | Promise<T>,
): Promise<T> {
  try {
    return await action();
  } catch {
    throw new BootstrapRecoveryPreflightError(stage);
  }
}

async function validateBootstrapCreatedRecoveryState(
  options: BootstrapProvisioningOptions,
  dependencies: BootstrapWorkflowDependencies,
  validationOptions: BootstrapCreatedRecoveryValidationOptions = {},
): Promise<BootstrapCreatedRecoveryContext> {
  const persisted = await withBootstrapRecoveryPreflightStage<PersistedBootstrapCreatedRecoveryContext>(
    "persisted-state-validation",
    () => {
      const stateDirectory = assertPrivateStateDirectory(options.stateDirectory);
      const resourceManifestPath = join(stateDirectory, provisionerManifestName);
      const resourceManifest = parseProvisionerManifestText(
        readProtectedFile(
          resourceManifestPath,
          0o600,
          "Provisioner ownership manifest",
        ),
      );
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
      const repairIntentCheckpoint =
        validationOptions.allowRepairIntent === true &&
        bootstrapState.currentStage === "bootstrap-repair-intent" &&
        bootstrapState.failureStage === "bootstrap-repair-intent" &&
        bootstrapState.uncertain === true;
      const metadataIntentCheckpoint =
        validationOptions.allowSecretMetadataIntent === true &&
        bootstrapState.currentStage === "bootstrap-secret-metadata-intent" &&
        bootstrapState.failureStage === "bootstrap-secret-metadata-intent" &&
        bootstrapState.uncertain === true;
      const rehearsalBootstrapIntentCheckpoint =
        validationOptions.allowRehearsalBootstrapIntent === true &&
        bootstrapState.currentStage === "bootstrap-intent" &&
        bootstrapState.pendingResource?.purpose === "rehearsal" &&
        bootstrapState.pendingResource.kind === "bootstrap-container" &&
        bootstrapState.targets[1]!.bootstrapSecretMetadataRepairedAt !== undefined &&
        bootstrapState.uncertain === true &&
        (
          bootstrapState.status === "creating" &&
          bootstrapState.failureStage === undefined ||
          bootstrapState.status === "partial" &&
          bootstrapState.failureStage === "bootstrap-intent"
        );
      const createdCheckpoint =
        bootstrapState.currentStage === "bootstrap-created" &&
        bootstrapState.failureStage === "bootstrap-created" &&
        bootstrapState.pendingResource?.kind === "bootstrap-container" &&
        (
          bootstrapState.pendingResource.purpose === "integration" ||
          validationOptions.allowRehearsalBootstrapIntent === true &&
            bootstrapState.pendingResource.purpose === "rehearsal"
        );
      const expectedPendingMatches =
        bootstrapState.currentStage === "bootstrap-secret-metadata-intent"
          ? bootstrapState.pendingResource?.purpose === "rehearsal" &&
            bootstrapState.pendingResource.kind === "secret-source" &&
            bootstrapState.pendingResource.name === "bootstrap-secret-metadata"
          : bootstrapState.currentStage === "bootstrap-repair-intent" ||
              bootstrapState.currentStage === "bootstrap-created"
            ? bootstrapState.pendingResource?.kind === "bootstrap-container" &&
              bootstrapState.pendingResource.name ===
                bootstrapState.targets[
                  bootstrapState.pendingResource.purpose === "integration" ? 0 : 1
                ]!.bootstrapContainerName
            : bootstrapState.currentStage === "bootstrap-intent"
              ? bootstrapState.pendingResource?.purpose === "rehearsal" &&
                bootstrapState.pendingResource.kind === "bootstrap-container" &&
                bootstrapState.pendingResource.name ===
                  bootstrapState.targets[1]!.bootstrapContainerName
              : false;
      const supportedCheckpoint = createdCheckpoint ||
        repairIntentCheckpoint ||
        metadataIntentCheckpoint ||
        rehearsalBootstrapIntentCheckpoint;

      if (
        resourceManifest.status !== "complete" ||
        resourceManifest.uncertain === true ||
        bootstrapState.status !== "partial" &&
          !rehearsalBootstrapIntentCheckpoint ||
        !supportedCheckpoint ||
        !expectedPendingMatches ||
        bootstrapState.failureStage !== bootstrapState.currentStage &&
          !rehearsalBootstrapIntentCheckpoint ||
        bootstrapState.uncertain === true &&
          validationOptions.allowUncertainStartFailure !== true &&
          !repairIntentCheckpoint &&
          !metadataIntentCheckpoint &&
          !rehearsalBootstrapIntentCheckpoint ||
        bootstrapState.daemonId !== resourceManifest.daemonId ||
        secretState.status !== "partial" ||
        !isAbsolute(bootstrapState.resourceManifestPath) ||
        resolve(bootstrapState.resourceManifestPath) !== resourceManifestPath ||
        bootstrapState.resourceManifestPath !== resourceManifestPath ||
        secretState.resourceManifestPath !== resourceManifestPath
      ) {
        throw new Error("Unsupported bootstrap-created checkpoint");
      }

      for (const [index, resourceTarget] of resourceManifest.targets.entries()) {
        const bootstrapTarget = bootstrapState.targets[index]!;
        const secretTarget = secretState.targets[index]!;
        const purpose = index === 0 ? "integration" : "rehearsal";
        const expectedTarget = createPlannedTarget(
          purpose,
          parseProvisionerRunId(resourceTarget.runId),
        );
        const identityChecks: Array<[string, boolean]> = [
          ["resource purpose", resourceTarget.purpose === purpose],
          ["bootstrap purpose", bootstrapTarget.purpose === purpose],
          ["secret purpose", secretTarget.purpose === purpose],
          ["run ID", bootstrapTarget.runId === resourceTarget.runId],
          ["secret run ID", secretTarget.runId === resourceTarget.runId],
          ["container name", bootstrapTarget.containerName === resourceTarget.containerName],
          ["container ID", bootstrapTarget.containerId === resourceTarget.containerId],
          ["volume name", bootstrapTarget.volumeName === resourceTarget.volumeName],
          ["network name", bootstrapTarget.networkName === resourceTarget.networkName],
          ["network alias", bootstrapTarget.networkAlias === resourceTarget.networkAlias],
          [
            "bootstrap-container name",
            bootstrapTarget.bootstrapContainerName === parseDockerBootstrapContainerName(
              `cyberconnect-postgres-bootstrap-${resourceTarget.runId}`,
            ),
          ],
          [
            "database name",
            bootstrapTarget.databaseName ===
              makeTargetDatabaseIdentifiers(resourceTarget.runId).databaseName,
          ],
          [
            "role name",
            bootstrapTarget.roleName ===
              makeTargetDatabaseIdentifiers(resourceTarget.runId).roleName,
          ],
          ["secret database name", secretTarget.databaseName === bootstrapTarget.databaseName],
          ["secret role name", secretTarget.roleName === bootstrapTarget.roleName],
          ["secret directory", secretTarget.secretDirectory === bootstrapTarget.secretDirectory],
          [
            "container labels",
            hasExactRecordValues(resourceTarget.labels, expectedTarget.containerLabels),
          ],
          [
            "volume labels",
            hasExactRecordValues(resourceTarget.volumeLabels, expectedTarget.volumeLabels),
          ],
          [
            "network labels",
            hasExactRecordValues(resourceTarget.networkLabels, expectedTarget.networkLabels),
          ],
          ["network ID", resourceTarget.networkId !== undefined],
          ["network creation timestamp", resourceTarget.networkCreatedAt !== undefined],
          ["volume creation timestamp", resourceTarget.volumeCreatedAt !== undefined],
          ["resource container ID", resourceTarget.containerId !== undefined],
          ["container creation timestamp", resourceTarget.containerCreatedAt !== undefined],
          ["secret path", bootstrapTarget.secretDirectory !== undefined],
          [
            "application credential reference",
            bootstrapTarget.applicationCredentialReference?.provider === "private-file" &&
              bootstrapTarget.applicationCredentialReference.referenceId ===
                `connection-${resourceTarget.runId}`,
          ],
          [
            "bootstrap password reference",
            secretTarget.bootstrapPasswordReference.provider === "private-file" &&
              secretTarget.bootstrapPasswordReference.referenceId ===
                `bootstrap-${resourceTarget.runId}`,
          ],
          [
            "application password reference",
            secretTarget.applicationPasswordReference.provider === "private-file" &&
              secretTarget.applicationPasswordReference.referenceId ===
                `application-${resourceTarget.runId}`,
          ],
          [
            "bootstrap SQL reference",
            secretTarget.bootstrapSqlReference.provider === "private-file" &&
              secretTarget.bootstrapSqlReference.referenceId ===
                `sql-${resourceTarget.runId}`,
          ],
          [
            "connection reference",
            secretTarget.applicationCredentialReference.provider === "private-file" &&
              secretTarget.applicationCredentialReference.referenceId ===
                `connection-${resourceTarget.runId}`,
          ],
        ];
        if (identityChecks.some(([, matches]) => !matches)) {
          throw new Error("Persisted resource and secret identities are inconsistent");
        }
        if (
          validationOptions.secretMetadataMode === "repair" &&
          !repairIntentCheckpoint &&
          (bootstrapTarget.bootstrapRepairIntentAt !== undefined ||
            bootstrapTarget.bootstrapRepairCompletedAt !== undefined ||
            bootstrapTarget.bootstrapRepairReplacementContainerId !== undefined)
        ) {
          throw new Error("Bootstrap repair has already started or completed");
        }

        const resumesRehearsal =
          metadataIntentCheckpoint ||
          rehearsalBootstrapIntentCheckpoint ||
          createdCheckpoint &&
            bootstrapState.pendingResource?.purpose === "rehearsal";
        if (resumesRehearsal) {
          if (index === 0) {
            const completedIntegrationLifecycle = [
              bootstrapTarget.compatibilityVerifiedAt,
              bootstrapTarget.bootstrapCreatedAt,
              bootstrapTarget.bootstrapStartedAt,
              bootstrapTarget.databaseInitializedAt,
              bootstrapTarget.databaseVerifiedAt,
              bootstrapTarget.bootstrapRetiredAt,
              bootstrapTarget.bootstrapStoppedAt,
              bootstrapTarget.bootstrapRemovedAt,
              bootstrapTarget.secretSourceDeletedAt,
              bootstrapTarget.finalStartedAt,
              bootstrapTarget.finalAttestedAt,
              bootstrapTarget.readyAt,
              bootstrapTarget.clusterIdentity,
            ];
            if (completedIntegrationLifecycle.some((value) => value === undefined)) {
              throw new Error("Integration target is not fully reconciled");
            }
          } else {
            const rehearsalHasBootstrap =
              bootstrapTarget.bootstrapContainerId !== undefined ||
              bootstrapTarget.bootstrapCreatedAt !== undefined;
            const rehearsalBootstrapIsCreated =
              createdCheckpoint &&
              bootstrapState.pendingResource?.purpose === "rehearsal";
            if (
              bootstrapTarget.compatibilityVerifiedAt === undefined ||
              bootstrapTarget.secretDirectory === undefined ||
              bootstrapTarget.bootstrapSecretDirectory !==
                join(bootstrapTarget.secretDirectory, "bootstrap") ||
              rehearsalBootstrapIsCreated &&
                (!rehearsalHasBootstrap ||
                  bootstrapTarget.bootstrapContainerId === undefined ||
                  bootstrapTarget.bootstrapCreatedAt === undefined ||
                  bootstrapTarget.bootstrapSecretMetadataRepairedAt === undefined ||
                  bootstrapTarget.bootstrapRehearsalCreateIntentAt === undefined) ||
              rehearsalBootstrapIntentCheckpoint &&
                bootstrapTarget.bootstrapRehearsalCreateIntentAt === undefined ||
              !rehearsalBootstrapIsCreated &&
                (rehearsalHasBootstrap ||
                  bootstrapTarget.bootstrapSecretMetadataRepairedAt !== undefined &&
                    !metadataIntentCheckpoint &&
                    !rehearsalBootstrapIntentCheckpoint) ||
              [
                bootstrapTarget.bootstrapStartedAt,
                bootstrapTarget.databaseInitializedAt,
                bootstrapTarget.databaseVerifiedAt,
                bootstrapTarget.bootstrapRetiredAt,
                bootstrapTarget.bootstrapStoppedAt,
                bootstrapTarget.bootstrapRemovedAt,
                bootstrapTarget.secretSourceDeletedAt,
                bootstrapTarget.finalStartedAt,
                bootstrapTarget.finalAttestedAt,
                bootstrapTarget.readyAt,
                bootstrapTarget.clusterIdentity,
              ].some((value) => value !== undefined)
            ) {
              throw new Error("Rehearsal target has contradictory recovery progress");
            }
          }
          continue;
        }

        const laterLifecycle = [
          bootstrapTarget.bootstrapStartedAt,
          bootstrapTarget.databaseInitializedAt,
          bootstrapTarget.databaseVerifiedAt,
          bootstrapTarget.bootstrapRetiredAt,
          bootstrapTarget.bootstrapStoppedAt,
          bootstrapTarget.bootstrapRemovedAt,
          bootstrapTarget.secretSourceDeletedAt,
          bootstrapTarget.finalStartedAt,
          bootstrapTarget.finalAttestedAt,
          bootstrapTarget.readyAt,
          bootstrapTarget.clusterIdentity,
        ];
        if (laterLifecycle.some((timestamp) => timestamp !== undefined)) {
          throw new Error("Contradictory bootstrap lifecycle progress");
        }
        if (index === 0) {
          if (
            bootstrapState.pendingResource?.name !== bootstrapTarget.bootstrapContainerName ||
            bootstrapTarget.bootstrapCreatedAt === undefined ||
            bootstrapTarget.compatibilityVerifiedAt === undefined
          ) {
            throw new Error("Integration bootstrap checkpoint is incomplete");
          }
        } else if (
          bootstrapTarget.bootstrapContainerId !== undefined ||
          bootstrapTarget.bootstrapCreatedAt !== undefined ||
          bootstrapTarget.compatibilityVerifiedAt === undefined
        ) {
          throw new Error("Rehearsal bootstrap progress is inconsistent");
        }
      }

      const configuredSecretParent =
        options.secretDirectoryFactory?.parent ??
        options.secretParent ??
        dirname(secretState.targets[0]!.secretDirectory);
      const secretParent = assertConfiguredSecretParent(configuredSecretParent);
      if (
        secretState.targets[0]!.secretDirectory ===
          secretState.targets[1]!.secretDirectory ||
        secretState.targets.some((target) =>
          dirname(target.secretDirectory) !== secretParent
        )
      ) {
        throw new Error("Protected secret state uses a different secret parent");
      }
      return {
        checkpoint: bootstrapState.currentStage === "bootstrap-created"
          ? "bootstrap-created"
          : bootstrapState.currentStage === "bootstrap-repair-intent"
            ? "bootstrap-repair-intent"
            : bootstrapState.currentStage === "bootstrap-secret-metadata-intent"
              ? "bootstrap-secret-metadata-intent"
              : "rehearsal-bootstrap-intent",
        resumeTargetIndex:
          bootstrapState.pendingResource!.purpose === "integration" ? 0 : 1,
        stateDirectory,
        daemonId: resourceManifest.daemonId,
        resourceManifest,
        bootstrapState,
        secretState,
        secretParent,
      };
    },
  );

  const mountInspector = options.mountInspector ?? new FindmntMountInspector();
  await withBootstrapRecoveryPreflightStage(
    "secret-mount-validation",
    async () => {
      const stateMount = await mountInspector.inspectMount(persisted.stateDirectory);
      if (
        stateMount.filesystemType === "tmpfs" &&
        (persisted.stateDirectory === stateMount.target ||
          persisted.stateDirectory.startsWith(
            `${stateMount.target.replace(/\/$/, "")}/`,
          ))
      ) {
        throw new Error("State directory is ephemeral");
      }
      assertVerifiedSecretMount(
        await mountInspector.inspectMount(persisted.secretParent),
        persisted.secretParent,
      );
    },
  );
  await withBootstrapRecoveryPreflightStage(
    "secret-metadata-validation",
    () => verifyBootstrapRecoverySecretMetadata(
      persisted.bootstrapState,
      persisted.secretState,
      persisted.secretParent,
      validationOptions.secretMetadataMode ?? "recovery",
      dependencies.enumerateHostIdentityGroups,
      persisted.bootstrapState.currentStage === "bootstrap-repair-intent"
        ? validationOptions.repairProgressPurpose
        : persisted.bootstrapState.currentStage ===
            "bootstrap-secret-metadata-intent" &&
            validationOptions.allowSecretMetadataIntent === true
          ? "rehearsal"
          : undefined,
    ),
  );

  return persisted;
}

async function prepareBootstrapCreatedRecovery(
  docker: DockerBootstrapAdapter,
  options: BootstrapProvisioningOptions,
  dependencies: BootstrapWorkflowDependencies,
): Promise<BootstrapCreatedRecoveryContext> {
  const context = await validateBootstrapCreatedRecoveryState(
    options,
    dependencies,
    { allowRehearsalBootstrapIntent: true },
  );
  if (context.checkpoint !== "bootstrap-created") {
    throw new BootstrapRecoveryPreflightError("persisted-state-validation");
  }
  await withBootstrapRecoveryPreflightStage(
    "docker-daemon-identity-validation",
    async () => {
      const daemon = await inspectDockerDaemon(docker, options.environment);
      if (!daemon.suitable || daemon.daemonId !== context.daemonId) {
        throw new Error("Docker daemon does not match persisted identity");
      }
    },
  );
  await withBootstrapRecoveryPreflightStage(
    "exclusive-control-authorization",
    () => authorizeExclusiveDaemonControl(context.daemonId),
  );
  await withBootstrapRecoveryPreflightStage(
    "pinned-image-verification",
    async () => {
      const nodeImage = await verifyImage(
        docker,
        nodeImageReference,
        verifyNodeRunnerImage,
      );
      if (nodeImage.status !== "verified") {
        throw new Error("Pinned Node runner image is not verified");
      }
    },
  );

  const bootstrapTargetIndex = context.resumeTargetIndex;
  const bootstrapState = context.bootstrapState.targets[bootstrapTargetIndex]!;
  const bootstrapResource = context.resourceManifest.targets[bootstrapTargetIndex]!;
  const { bootstrapTarget, bootstrapSpec } =
    await withBootstrapRecoveryPreflightStage(
      "bootstrap-spec-construction",
      () => {
        const target = plannedTargetFromManifest(bootstrapResource);
        const spec = bootstrapContainerSpec(
          target,
          bootstrapState,
          "current",
          dependencies.enumerateHostIdentityGroups,
        );
        if (
          bootstrapState.bootstrapSecretDirectory !==
          join(bootstrapState.secretDirectory!, "bootstrap")
        ) {
          throw new Error("Bootstrap secret directory identity is inconsistent");
        }
        return { bootstrapTarget: target, bootstrapSpec: spec };
      },
    );
  const integrationBootstrapId = await withBootstrapRecoveryPreflightStage(
    "bootstrap-container-id-validation",
    () => {
      if (bootstrapState.bootstrapContainerId === undefined) {
        throw new Error("Recorded integration bootstrap container ID is missing");
      }
      return parseDockerContainerId(bootstrapState.bootstrapContainerId);
    },
  );
  const bootstrapContainer = await withBootstrapRecoveryPreflightStage(
    "bootstrap-container-inspection-and-parsing",
    async () => {
      const inspected = await docker.inspectBootstrapContainer(integrationBootstrapId);
      if (inspected.Id !== integrationBootstrapId) {
        throw new Error("Inspected integration bootstrap container ID changed");
      }
      return inspected;
    },
  );
  const postgresImage = await withBootstrapRecoveryPreflightStage(
    "pinned-postgres-image-inspection",
    async () => {
      const image = await docker.inspectImage(postgresImageReference);
      if (image === null) {
        throw new Error("Pinned PostgreSQL image is unavailable");
      }
      return image;
    },
  );
  await withBootstrapRecoveryPreflightStage(
    "pinned-postgres-image-verification",
    () => verifyPostgresImage(postgresImage),
  );
  await withBootstrapRecoveryPreflightStage(
    "strict-bootstrap-container-configuration-verification",
    () => verifyBootstrapContainerConfiguration(
    bootstrapSpec,
      bootstrapContainer,
      postgresImage,
    ),
  );
  await withBootstrapRecoveryPreflightStage(
    "never-started-lifecycle-verification",
    () => {
      if (
        bootstrapContainer.State.Running !== false ||
        bootstrapContainer.State.Status !== "created" ||
        bootstrapContainer.State.StartedAt !== dockerZeroTimestamp ||
        bootstrapContainer.State.FinishedAt !== dockerZeroTimestamp ||
        bootstrapContainer.RestartCount !== 0
      ) {
        throw new Error("Recorded integration bootstrap container is not never-started");
      }
    },
  );

  for (const [index, resourceTarget] of context.resourceManifest.targets.entries()) {
    const stage = index === 0
      ? "integration-resource-attestation"
      : "rehearsal-resource-attestation";
    await withBootstrapRecoveryPreflightStage(
      stage,
      async () => {
        const target = plannedTargetFromManifest(resourceTarget);
        const attestation = await attestRecordedCreatedTarget(
          docker,
          resourceTarget,
          target,
          index === bootstrapTargetIndex ? [integrationBootstrapId] : [],
        );
        if (
          attestation.manifest.networkCreatedAt !== resourceTarget.networkCreatedAt ||
          attestation.manifest.containerCreatedAt !== resourceTarget.containerCreatedAt
        ) {
          throw new Error("Recorded resource timestamps changed");
        }
        if (context.bootstrapState.targets[index]!.purpose !== resourceTarget.purpose) {
          throw new Error("Recorded resource target identity changed");
        }
      },
    );
  }
  return context;
}

async function prepareBootstrapSecretMetadataRecovery(
  docker: DockerBootstrapAdapter,
  options: BootstrapProvisioningOptions,
  dependencies: BootstrapWorkflowDependencies,
): Promise<BootstrapCreatedRecoveryContext> {
  const context = await validateBootstrapCreatedRecoveryState(options, dependencies, {
    allowSecretMetadataIntent: true,
    allowRehearsalBootstrapIntent: true,
  });
  if (
    context.checkpoint !== "bootstrap-secret-metadata-intent" &&
    context.checkpoint !== "rehearsal-bootstrap-intent"
  ) {
    throw new BootstrapRecoveryPreflightError("persisted-state-validation");
  }
  await withBootstrapRecoveryPreflightStage(
    "docker-daemon-identity-validation",
    async () => {
      const daemon = await inspectDockerDaemon(docker, options.environment);
      if (!daemon.suitable || daemon.daemonId !== context.daemonId) {
        throw new Error("Docker daemon does not match persisted identity");
      }
    },
  );
  await withBootstrapRecoveryPreflightStage(
    "exclusive-control-authorization",
    () => authorizeExclusiveDaemonControl(context.daemonId),
  );
  const postgresImage = await withBootstrapRecoveryPreflightStage(
    "pinned-image-verification",
    async () => {
      const nodeImage = await verifyImage(
        docker,
        nodeImageReference,
        verifyNodeRunnerImage,
      );
      if (nodeImage.status !== "verified") {
        throw new Error("Pinned Node runner image is not verified");
      }
      const postgresImage = await docker.inspectImage(postgresImageReference);
      if (postgresImage === null) {
        throw new Error("Pinned PostgreSQL image is unavailable");
      }
      verifyPostgresImage(postgresImage);
      return postgresImage;
    },
  );

  const rehearsalState = context.bootstrapState.targets[1]!;
  const rehearsalResource = context.resourceManifest.targets[1]!;
  const rehearsalTarget = plannedTargetFromManifest(rehearsalResource);
  const rehearsalSpec = await withBootstrapRecoveryPreflightStage(
    "bootstrap-spec-construction",
    () => bootstrapContainerSpec(
      rehearsalTarget,
      rehearsalState,
      "repair",
      dependencies.enumerateHostIdentityGroups,
    ),
  );
  const exactNames = await withBootstrapRecoveryPreflightStage(
    "bootstrap-repair-container-discovery",
    async () => {
      const integrationIds = await docker.listBootstrapContainerIdsByExactName(
        context.bootstrapState.targets[0]!.bootstrapContainerName,
      );
      const rehearsalIds = await docker.listBootstrapContainerIdsByExactName(
        rehearsalState.bootstrapContainerName,
      );
      if (
        integrationIds.length !== 0 ||
        rehearsalIds.length > (context.checkpoint === "rehearsal-bootstrap-intent" ? 1 : 0)
      ) {
        throw new Error("Unexpected bootstrap helper exists at metadata checkpoint");
      }
      return rehearsalIds.map((id) => parseDockerContainerId(id));
    },
  );
  let discoveredBootstrapContainerId: DockerContainerId | undefined;
  if (exactNames.length === 1) {
    discoveredBootstrapContainerId = exactNames[0]!;
    const candidate = await withBootstrapRecoveryPreflightStage(
      "bootstrap-repair-container-discovery",
      async () => {
        const inspected = await docker.inspectBootstrapContainer(
          discoveredBootstrapContainerId!,
        );
        if (
          inspected.Id !== discoveredBootstrapContainerId ||
          inspected.Name !== `/${rehearsalSpec.containerName}` ||
          !Number.isFinite(Date.parse(inspected.Created)) ||
          Date.parse(inspected.Created) <
            Date.parse(
              rehearsalState.bootstrapRehearsalCreateIntentAt ?? "",
            )
        ) {
          throw new Error("Rehearsal helper identity is inconsistent");
        }
        verifyBootstrapContainerConfiguration(
          rehearsalSpec,
          inspected,
          postgresImage,
        );
        if (
          inspected.State.Running !== false ||
          inspected.State.Status !== "created" ||
          inspected.State.StartedAt !== dockerZeroTimestamp ||
          inspected.State.FinishedAt !== dockerZeroTimestamp ||
          inspected.RestartCount !== 0
        ) {
          throw new Error("Rehearsal helper is not safely unstarted");
        }
        return inspected;
      },
    );
    if (candidate.Name !== `/${rehearsalSpec.containerName}`) {
      throw new BootstrapRecoveryPreflightError(
        "bootstrap-repair-container-discovery",
      );
    }
  }

  for (const [index, resourceTarget] of context.resourceManifest.targets.entries()) {
    await withBootstrapRecoveryPreflightStage(
      index === 0
        ? "integration-resource-attestation"
        : "rehearsal-resource-attestation",
      async () => {
        const target = plannedTargetFromManifest(resourceTarget);
        if (index === 0) {
          if (resourceTarget.containerId === undefined) {
            throw new Error("Persisted integration container ID is missing");
          }
          const attestation = await verifyFinalStartedTarget(
            docker,
            target,
            parseDockerContainerId(resourceTarget.containerId),
          );
          if (
            attestation.proof.networkId !== resourceTarget.networkId ||
            attestation.proof.volumeName !== resourceTarget.volumeName ||
            new Date(Date.parse(attestation.container.Created)).toISOString() !==
              resourceTarget.containerCreatedAt ||
            new Date(Date.parse(attestation.volume.CreatedAt)).toISOString() !==
              resourceTarget.volumeCreatedAt
          ) {
            throw new Error("Recorded integration resources changed during recovery");
          }
          return;
        }
        const additionalIds = index === 1 && discoveredBootstrapContainerId !== undefined
          ? [discoveredBootstrapContainerId]
          : [];
        const attestation = await attestRecordedCreatedTarget(
          docker,
          resourceTarget,
          target,
          additionalIds,
        );
        if (
          attestation.manifest.networkCreatedAt !== resourceTarget.networkCreatedAt ||
          attestation.manifest.containerCreatedAt !== resourceTarget.containerCreatedAt
        ) {
          throw new Error("Recorded resource timestamps changed");
        }
      },
    );
  }
  return {
    ...context,
    ...(discoveredBootstrapContainerId === undefined
      ? {}
      : { discoveredBootstrapContainerId }),
  };
}

async function prepareResumableBootstrapRecovery(
  docker: DockerBootstrapAdapter,
  options: BootstrapProvisioningOptions,
  dependencies: BootstrapWorkflowDependencies,
  allowRepairIntent: boolean,
): Promise<BootstrapCreatedRecoveryContext> {
  let checkpoint: BootstrapStage | undefined;
  let pendingPurpose: PostgresTargetPurpose | undefined;
  try {
    const stateDirectory = assertPrivateStateDirectory(options.stateDirectory);
    const state = parseBootstrapStateManifest(
      parsePrivateJson(
        readProtectedFile(
          join(stateDirectory, "bootstrap-state.json"),
          0o600,
          "Bootstrap state manifest",
        ),
        "Bootstrap state manifest",
      ),
    );
    checkpoint = state.currentStage;
    pendingPurpose = state.pendingResource?.purpose;
  } catch {
    throw new BootstrapRecoveryPreflightError("persisted-state-validation");
  }
  switch (checkpoint) {
    case "bootstrap-created":
      return prepareBootstrapCreatedRecovery(docker, options, dependencies);
    case "bootstrap-secret-metadata-intent":
      return prepareBootstrapSecretMetadataRecovery(docker, options, dependencies);
    case "bootstrap-intent":
      if (pendingPurpose === "rehearsal") {
        return prepareBootstrapSecretMetadataRecovery(docker, options, dependencies);
      }
      break;
    case "bootstrap-repair-intent":
      if (allowRepairIntent) {
        return (await prepareBootstrapStartFailureRepair(
          docker,
          options,
          dependencies,
        )).context;
      }
      break;
    default:
      break;
  }
  throw new BootstrapRecoveryPreflightError("persisted-state-validation");
}

interface BootstrapStartFailureRepairPreflight {
  readonly context: BootstrapCreatedRecoveryContext;
  readonly target: PlannedPostgresTarget;
  readonly spec: BootstrapContainerSpec;
  readonly failedContainerId: DockerContainerId;
  readonly repairIntent: boolean;
  readonly failedContainerPresent: boolean;
  readonly replacementContainerId?: DockerContainerId;
}

function isValidFailedBootstrapLifecycle(
  container: DockerContainerInspection,
): boolean {
  const startedAt = Date.parse(container.State.StartedAt ?? "");
  const finishedAt = Date.parse(container.State.FinishedAt ?? "");
  return container.State.Running === false &&
    container.State.Status === "exited" &&
    container.State.ExitCode === 1 &&
    container.State.OOMKilled === false &&
    container.RestartCount === 0 &&
    Number.isFinite(startedAt) &&
    startedAt > 0 &&
    Number.isFinite(finishedAt) &&
    finishedAt > startedAt;
}

function isKnownBootstrapPasswordPermissionFailure(logs: string): boolean {
  const lines = logs.split(/\r?\n/).filter((line) => line.length > 0);
  return lines.length === 1 && (
    /^\/usr\/local\/bin\/docker-entrypoint\.sh: line [1-9]\d*: \/run\/secrets\/postgres\/bootstrap-password: Permission denied$/
      .test(lines[0]!) ||
    /^cat: \/run\/secrets\/postgres\/bootstrap-password: Permission denied$/
      .test(lines[0]!)
  );
}

async function prepareBootstrapStartFailureRepair(
  docker: DockerBootstrapAdapter,
  options: BootstrapProvisioningOptions,
  dependencies: BootstrapWorkflowDependencies,
): Promise<BootstrapStartFailureRepairPreflight> {
  const context = await validateBootstrapCreatedRecoveryState(options, dependencies, {
    allowUncertainStartFailure: true,
    allowRepairIntent: true,
    secretMetadataMode: "repair",
    repairProgressPurpose: "integration",
  });
  const integrationState = context.bootstrapState.targets[0];
  const repairIntent = context.bootstrapState.currentStage ===
    "bootstrap-repair-intent";
  await withBootstrapRecoveryPreflightStage(
    "docker-daemon-identity-validation",
    async () => {
      const daemon = await inspectDockerDaemon(docker, options.environment);
      if (!daemon.suitable || daemon.daemonId !== context.daemonId) {
        throw new Error("Docker daemon does not match persisted identity");
      }
    },
  );
  await withBootstrapRecoveryPreflightStage(
    "exclusive-control-authorization",
    () => authorizeExclusiveDaemonControl(context.daemonId),
  );
  await withBootstrapRecoveryPreflightStage(
    "pinned-image-verification",
    async () => {
      const nodeImage = await verifyImage(
        docker,
        nodeImageReference,
        verifyNodeRunnerImage,
      );
      if (nodeImage.status !== "verified") {
        throw new Error("Pinned Node runner image is not verified");
      }
    },
  );

  const integrationResource = context.resourceManifest.targets[0];
  const target = await withBootstrapRecoveryPreflightStage(
    "bootstrap-spec-construction",
    () => plannedTargetFromManifest(integrationResource),
  );
  const spec = await withBootstrapRecoveryPreflightStage(
    "bootstrap-spec-construction",
    () => bootstrapContainerSpec(
      target,
      integrationState,
      "repair",
      dependencies.enumerateHostIdentityGroups,
    ),
  );
  const failedContainerId = await withBootstrapRecoveryPreflightStage(
    "bootstrap-container-id-validation",
    () => {
      const recordedId = repairIntent
        ? integrationState.bootstrapRepairFailedContainerId
        : integrationState.bootstrapContainerId;
      if (
        recordedId === undefined ||
        repairIntent &&
          integrationState.bootstrapContainerId !== recordedId
      ) {
        throw new Error("Recorded integration bootstrap container ID is missing");
      }
      return parseDockerContainerId(recordedId);
    },
  );
  const listedIds = await withBootstrapRecoveryPreflightStage(
    "bootstrap-repair-container-discovery",
    async () => {
      const ids = await docker.listBootstrapContainerIdsByExactName(
        integrationState.bootstrapContainerName,
      );
      const parsed = ids.map((identity) => parseDockerContainerId(identity));
      if (new Set(parsed).size !== parsed.length) {
        throw new Error("Bootstrap helper name resolves to duplicate IDs");
      }
      if (!repairIntent && (
        parsed.length !== 1 || parsed[0] !== failedContainerId
      )) {
        throw new Error("Recorded failed helper is not the unique exact-name container");
      }
      if (repairIntent && parsed.length > 1) {
        throw new Error("Repair intent has duplicate exact-name helpers");
      }
      return parsed;
    },
  );
  const failedContainerPresent = listedIds.includes(failedContainerId);
  const recordedReplacementId = repairIntent
    ? integrationState.bootstrapRepairReplacementContainerId
    : undefined;
  let replacementContainerId = recordedReplacementId === undefined
    ? undefined
    : parseDockerContainerId(recordedReplacementId);
  if (repairIntent) {
    if (
      recordedReplacementId !== undefined &&
        (failedContainerPresent ||
          listedIds.length !== 1 ||
          listedIds[0] !== replacementContainerId) ||
      recordedReplacementId === undefined &&
        (failedContainerPresent && listedIds.length !== 1 ||
          !failedContainerPresent && listedIds.length > 1)
    ) {
      throw new BootstrapRecoveryPreflightError(
        "bootstrap-repair-container-discovery",
      );
    }
    if (
      recordedReplacementId === undefined &&
      listedIds.length === 1 &&
      !failedContainerPresent
    ) {
      replacementContainerId = listedIds[0]!;
    }
  }
  const postgresImage = await withBootstrapRecoveryPreflightStage(
    "pinned-postgres-image-inspection",
    async () => {
      const image = await docker.inspectImage(postgresImageReference);
      if (image === null) {
        throw new Error("Pinned PostgreSQL image is unavailable");
      }
      return image;
    },
  );
  await withBootstrapRecoveryPreflightStage(
    "pinned-postgres-image-verification",
    () => verifyPostgresImage(postgresImage),
  );
  let failedContainer: DockerContainerInspection | undefined;
  if (failedContainerPresent) {
    failedContainer = await withBootstrapRecoveryPreflightStage(
      "bootstrap-container-inspection-and-parsing",
      async () => {
        const inspected = await docker.inspectBootstrapContainer(failedContainerId);
        if (inspected.Id !== failedContainerId) {
          throw new Error("Inspected integration bootstrap container ID changed");
        }
        return inspected;
      },
    );
    await withBootstrapRecoveryPreflightStage(
      "strict-bootstrap-container-configuration-verification",
      () => verifyBootstrapContainerConfiguration(
        spec,
        failedContainer!,
        postgresImage,
        [],
      ),
    );
    await withBootstrapRecoveryPreflightStage(
      "failed-bootstrap-lifecycle-verification",
      () => {
        if (!isValidFailedBootstrapLifecycle(failedContainer!)) {
          throw new Error("Failed bootstrap lifecycle is unsupported");
        }
      },
    );
    await withBootstrapRecoveryPreflightStage(
      "known-bootstrap-password-permission-failure-verification",
      async () => {
        const logs = await docker.readBootstrapContainerLogs(failedContainerId);
        if (!isKnownBootstrapPasswordPermissionFailure(logs)) {
          throw new Error("Bootstrap helper failure is not the supported permission error");
        }
      },
    );
  }
  if (replacementContainerId !== undefined) {
    const replacement = await withBootstrapRecoveryPreflightStage(
      "bootstrap-repair-container-discovery",
      async () => {
        const inspected = await docker.inspectBootstrapContainer(
          replacementContainerId!,
        );
        if (
          inspected.Id !== replacementContainerId ||
          inspected.Created === undefined ||
          !Number.isFinite(Date.parse(inspected.Created)) ||
          Date.parse(inspected.Created) <
            Date.parse(integrationState.bootstrapRepairIntentAt!)
        ) {
          throw new Error("Replacement helper identity is inconsistent");
        }
        verifyBootstrapContainerConfiguration(spec, inspected, postgresImage);
        if (
          inspected.State.Running !== false ||
          inspected.State.Status !== "created" ||
          inspected.State.StartedAt !== dockerZeroTimestamp ||
          inspected.State.FinishedAt !== dockerZeroTimestamp ||
          inspected.RestartCount !== 0
        ) {
          throw new Error("Replacement helper is not safely unstarted");
        }
        return inspected;
      },
    );
    if (replacement.Name !== `/${spec.containerName}`) {
      throw new BootstrapRecoveryPreflightError(
        "bootstrap-repair-container-discovery",
      );
    }
  }

  for (const [index, resourceTarget] of context.resourceManifest.targets.entries()) {
    const stage = index === 0
      ? "integration-resource-attestation"
      : "rehearsal-resource-attestation";
    await withBootstrapRecoveryPreflightStage(
      stage,
      async () => {
        const attestation = await attestRecordedCreatedTarget(
          docker,
          resourceTarget,
          plannedTargetFromManifest(resourceTarget),
          index === 0
            ? failedContainerPresent
              ? [failedContainerId]
              : replacementContainerId === undefined
                ? []
                : [replacementContainerId]
            : [],
        );
        if (
          attestation.manifest.networkCreatedAt !== resourceTarget.networkCreatedAt ||
          attestation.manifest.containerCreatedAt !== resourceTarget.containerCreatedAt
        ) {
          throw new Error("Recorded resource timestamps changed");
        }
      },
    );
  }
  return {
    context,
    target,
    spec,
    failedContainerId,
    repairIntent,
    failedContainerPresent,
    ...(replacementContainerId === undefined
      ? {}
      : { replacementContainerId }),
  };
}

export interface BootstrapStartFailureRepairReport {
  readonly command: "repair-bootstrap-start-failure";
  readonly status: "repaired";
  readonly daemonId: string;
  readonly failedBootstrapContainerId: DockerContainerId;
  readonly replacementBootstrapContainerId: DockerContainerId;
}

export async function repairBootstrapStartFailure(
  docker: DockerBootstrapAdapter,
  options: BootstrapProvisioningOptions,
): Promise<BootstrapStartFailureRepairReport> {
  return repairBootstrapStartFailureWithDependencies(
    docker,
    options,
    productionBootstrapWorkflowDependencies,
  );
}

async function repairBootstrapStartFailureWithDependencies(
  docker: DockerBootstrapAdapter,
  options: BootstrapProvisioningOptions,
  dependencies: BootstrapWorkflowDependencies,
): Promise<BootstrapStartFailureRepairReport> {
  const stateDirectory = assertPrivateStateDirectory(options.stateDirectory);
  const existingRepairState = parseBootstrapStateManifest(
    parsePrivateJson(
      readProtectedFile(
        join(stateDirectory, "bootstrap-state.json"),
        0o600,
        "Bootstrap state manifest",
      ),
      "Bootstrap state manifest",
    ),
  );
  const priorRepairTarget = existingRepairState.targets[0];
  if (priorRepairTarget.bootstrapRepairCompletedAt !== undefined) {
    if (
      priorRepairTarget.bootstrapContainerId === undefined ||
      priorRepairTarget.bootstrapRepairFailedContainerId === undefined
    ) {
      throw new Error("Completed bootstrap repair evidence is inconsistent");
    }
    return {
      command: "repair-bootstrap-start-failure",
      status: "repaired",
      daemonId: existingRepairState.daemonId,
      failedBootstrapContainerId: priorRepairTarget.bootstrapRepairFailedContainerId,
      replacementBootstrapContainerId: priorRepairTarget.bootstrapContainerId,
    };
  }

  const preflight = await prepareBootstrapStartFailureRepair(
    docker,
    options,
    dependencies,
  );
  const { context, target, spec, failedContainerId } = preflight;
  const stateStore = new BootstrapStateStore(
    context.stateDirectory,
    options.manifestWriteObserver,
  );
  const secretStore = new SecretStateStore(context.stateDirectory);
  const existingState = stateStore.openExistingForUpdate();
  const existingSecretState = secretStore.read();
  const currentResourceManifest = parseProvisionerManifestText(
    readProtectedFile(
      join(context.stateDirectory, provisionerManifestName),
      0o600,
      "Provisioner ownership manifest",
    ),
  );
  if (
    JSON.stringify(existingState) !== JSON.stringify(context.bootstrapState) ||
    existingSecretState === null ||
    JSON.stringify(existingSecretState) !== JSON.stringify(context.secretState) ||
    JSON.stringify(currentResourceManifest) !== JSON.stringify(context.resourceManifest)
  ) {
    throw new Error("Persisted bootstrap repair state changed after read-only attestation");
  }

  let intentState = context.bootstrapState;
  if (!preflight.repairIntent) {
    const repairIntentAt = new Date().toISOString();
    const intentTargets = context.bootstrapState.targets.map((entry) =>
      entry.purpose === "integration"
        ? {
          ...entry,
          bootstrapRepairFailedContainerId: failedContainerId,
          bootstrapRepairIntentAt: repairIntentAt,
        }
        : entry
    ) as unknown as BootstrapStateManifest["targets"];
    intentState = withBootstrapStateUpdate(context.bootstrapState, {
      status: "partial",
      currentStage: "bootstrap-repair-intent",
      failureStage: "bootstrap-repair-intent",
      uncertain: true,
      pendingResource: {
        purpose: "integration",
        kind: "bootstrap-container",
        name: context.bootstrapState.targets[0].bootstrapContainerName,
      },
      targets: intentTargets,
    });
    stateStore.write(intentState);
  }

  const persistReplacementId = (replacementId: DockerContainerId): void => {
    const targets = intentState.targets.map((entry) =>
      entry.purpose === "integration"
        ? {
          ...entry,
          bootstrapRepairReplacementContainerId: replacementId,
        }
        : entry
    ) as unknown as BootstrapStateManifest["targets"];
    intentState = withBootstrapStateUpdate(intentState, { targets });
    stateStore.write(intentState);
  };

  let replacementId = preflight.replacementContainerId;
  if (
    replacementId !== undefined &&
    context.bootstrapState.targets[0].bootstrapRepairReplacementContainerId === undefined
  ) {
    persistReplacementId(replacementId);
  }

  if (preflight.failedContainerPresent) {
    await docker.removeContainer(failedContainerId);
    const remaining = await docker.listBootstrapContainerIdsByExactName(
      context.bootstrapState.targets[0].bootstrapContainerName,
    );
    if (
      remaining.length !== 0 ||
      (await docker.listContainersUsingVolume(
        context.resourceManifest.targets[0].volumeName,
      )).sort().join("\0") !==
        [context.resourceManifest.targets[0].containerId].sort().join("\0")
    ) {
      throw new Error("Failed bootstrap helper removal is not fully attested");
    }
  }

  const accessGid = repairProtectedBootstrapSecretMetadata(
    context.bootstrapState.targets[0].secretDirectory!,
    context.bootstrapState.targets[0].bootstrapSecretDirectory!,
    dependencies.enumerateHostIdentityGroups,
    options.bootstrapSecretMetadataRepairObserver,
  );
  if (accessGid !== spec.secretAccessGid) {
    throw new Error("Verified bootstrap secret group changed during repair");
  }
  const replacementSpec = bootstrapContainerSpec(
    target,
    context.bootstrapState.targets[0],
    "current",
    dependencies.enumerateHostIdentityGroups,
  );
  if (replacementId === undefined) {
    const beforeCreateIds = await docker.listBootstrapContainerIdsByExactName(
      replacementSpec.containerName,
    );
    if (beforeCreateIds.length !== 0) {
      throw new Error("Unexpected helper occupies the deterministic replacement name");
    }
    const attachedBeforeCreate = await docker.listContainersUsingVolume(
      context.resourceManifest.targets[0].volumeName,
    );
    if (
      attachedBeforeCreate.length !== 1 ||
      attachedBeforeCreate[0] !== context.resourceManifest.targets[0].containerId
    ) {
      throw new Error("Unexpected container is attached to the integration volume");
    }
    replacementId = parseDockerContainerId(
      await docker.createBootstrapContainer(replacementSpec),
    );
    if (replacementId === failedContainerId) {
      throw new Error("Replacement bootstrap container ID is not new");
    }
    persistReplacementId(replacementId);
  }

  const exactNameIds = await docker.listBootstrapContainerIdsByExactName(
    replacementSpec.containerName,
  );
  if (exactNameIds.length !== 1 || exactNameIds[0] !== replacementId) {
    throw new Error("Replacement helper is not the unique exact-name container");
  }
  const replacementContainer = await docker.inspectBootstrapContainer(replacementId);
  if (
    replacementContainer.Id !== replacementId ||
    replacementContainer.Name !== `/${replacementSpec.containerName}` ||
    !Number.isFinite(Date.parse(replacementContainer.Created)) ||
    Date.parse(replacementContainer.Created) <
      Date.parse(intentState.targets[0].bootstrapRepairIntentAt!)
  ) {
    throw new Error("Replacement bootstrap container identity changed");
  }
  const replacementImage = await docker.inspectImage(postgresImageReference);
  if (replacementImage === null) {
    throw new Error("Pinned PostgreSQL image disappeared during repair");
  }
  verifyBootstrapContainerInspection(
    replacementSpec,
    replacementContainer,
    replacementImage,
  );
  if (
    replacementContainer.State.Status !== "created" ||
    replacementContainer.State.StartedAt !== dockerZeroTimestamp ||
    replacementContainer.State.FinishedAt !== dockerZeroTimestamp ||
    replacementContainer.RestartCount !== 0
  ) {
    throw new Error("Replacement bootstrap container did not remain unstarted");
  }
  const integrationResource = context.resourceManifest.targets[0];
  const replacementAttestation = await attestRecordedCreatedTarget(
    docker,
    integrationResource,
    target,
    [replacementId],
  );
  if (
    replacementAttestation.manifest.networkCreatedAt !== integrationResource.networkCreatedAt ||
    replacementAttestation.manifest.containerCreatedAt !==
      integrationResource.containerCreatedAt
  ) {
    throw new Error("Integration resources changed during bootstrap repair");
  }

  const completedAt = new Date().toISOString();
  const completedTargets = intentState.targets.map((entry) =>
    entry.purpose === "integration"
      ? {
        ...entry,
        bootstrapContainerId: replacementId,
        bootstrapCreatedAt: completedAt,
        bootstrapRepairCompletedAt: completedAt,
        bootstrapRepairReplacementContainerId: replacementId,
      }
      : entry
  ) as unknown as BootstrapStateManifest["targets"];
  const repairedState = withBootstrapStateUpdate(intentState, {
    status: "partial",
    currentStage: "bootstrap-created",
    failureStage: "bootstrap-created",
    uncertain: undefined,
    pendingResource: {
      purpose: "integration",
      kind: "bootstrap-container",
      name: context.bootstrapState.targets[0].bootstrapContainerName,
    },
    targets: completedTargets,
  });
  stateStore.write(repairedState);
  return {
    command: "repair-bootstrap-start-failure",
    status: "repaired",
    daemonId: context.daemonId,
    failedBootstrapContainerId: failedContainerId,
    replacementBootstrapContainerId: replacementId,
  };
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
      bootstrapTarget.bootstrapRetiredAt,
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

      openExistingForUpdate(): BootstrapStateManifest {
        if (this.initialized) {
          throw new Error("Bootstrap state manifest is already open for updates");
        }
        const manifest = this.read();
        if (manifest === null) {
          throw new Error("Bootstrap state manifest is missing");
        }
        this.initialized = true;
        return manifest;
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

      openExistingForUpdate(): SecretStateManifest {
        if (this.initialized) {
          throw new Error("Protected secret state manifest is already open for updates");
        }
        const manifest = this.read();
        if (manifest === null) {
          throw new Error("Protected secret state manifest is missing");
        }
        this.initialized = true;
        return manifest;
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
  additionalAuthorizedContainerIds: readonly string[] = [],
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
    additionalAuthorizedContainerIds,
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
  metadataMode: "current" | "repair",
  enumerate: HostIdentityEnumerationProvider,
): BootstrapContainerSpec {
  if (
    !state.bootstrapSecretDirectory ||
    !state.secretDirectory ||
    state.bootstrapSecretDirectory !== join(state.secretDirectory, "bootstrap")
  ) {
    throw new Error("Bootstrap secret directory is missing");
  }
  const metadata = assertProtectedBootstrapSecretMetadata(
    state.bootstrapSecretDirectory,
    state.secretDirectory,
    metadataMode === "current"
      ? ["supplementary-group"]
      : [
        "supplementary-group",
        "legacy",
        "legacy-password-updated",
        "legacy-files-updated",
        "group-directory-open",
        "group-password-updated",
      ],
    enumerate,
  );
  return {
    target,
    containerName: state.bootstrapContainerName,
    labels: bootstrapContainerLabels(target),
    secretDirectory: state.bootstrapSecretDirectory,
    bootstrapPasswordFile: join(state.bootstrapSecretDirectory, "bootstrap-password"),
    bootstrapSqlFile: join(state.bootstrapSecretDirectory, "bootstrap.sql"),
    secretAccessGid: metadata.gid,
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
    uncertain: uncertain ? true : undefined,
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
      stage === "bootstrap-retired" ||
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
  return runBootstrapWorkflow(
    docker,
    options,
    productionBootstrapWorkflowDependencies,
  );
}

export async function recoverBootstrapPostgresTargets(
  docker: DockerBootstrapAdapter,
  options: BootstrapProvisioningOptions,
): Promise<BootstrapProvisioningReport> {
  const dependencies = productionBootstrapWorkflowDependencies;
  const recovery = await prepareResumableBootstrapRecovery(
    docker,
    options,
    dependencies,
    false,
  );
  return runBootstrapWorkflow(docker, options, dependencies, recovery);
}

/**
 * @internal Deterministic identity source for provisioner workflow tests only.
 * The CLI uses the production wrappers above and never calls this harness.
 */
export function createBootstrapWorkflowTestHarness(
  identityEnumeration: HostIdentityGroupEnumeration,
) {
  const dependencies: BootstrapWorkflowDependencies = {
    enumerateHostIdentityGroups: () => identityEnumeration,
  };
  return {
    bootstrapPostgresTargets: (
      docker: DockerBootstrapAdapter,
      options: BootstrapProvisioningOptions,
    ) => runBootstrapWorkflow(docker, options, dependencies),
    recoverBootstrapPostgresTargets: async (
      docker: DockerBootstrapAdapter,
      options: BootstrapProvisioningOptions,
    ) => {
      const recovery = await prepareResumableBootstrapRecovery(
        docker,
        options,
        dependencies,
        false,
      );
      return runBootstrapWorkflow(docker, options, dependencies, recovery);
    },
    repairBootstrapStartFailure: (
      docker: DockerBootstrapAdapter,
      options: BootstrapProvisioningOptions,
    ) => repairBootstrapStartFailureWithDependencies(
      docker,
      options,
      dependencies,
    ),
    runProvisionerCli: (
      args: readonly string[],
      options: ProvisionerCliOptions = {},
    ) => runProvisionerCliWithDependencies(args, options, dependencies),
  };
}

async function runBootstrapWorkflow(
  docker: DockerBootstrapAdapter,
  options: BootstrapProvisioningOptions,
  dependencies: BootstrapWorkflowDependencies,
  recovery?: BootstrapCreatedRecoveryContext,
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
  if (
    recovery !== undefined &&
    (recovery.stateDirectory !== stateDirectory ||
      JSON.stringify(recovery.resourceManifest) !== JSON.stringify(resourceManifest))
  ) {
    throw new Error("Persisted ownership state changed after bootstrap recovery attestation");
  }
  const daemon = await inspectDockerDaemon(docker, options.environment);
  const daemonId = daemon.daemonId;
  if (
    !daemon.suitable ||
    !daemonId ||
    recovery !== undefined && daemonId !== recovery.daemonId
  ) {
    throw new Error("Docker daemon is unsuitable or its observed identity is unavailable");
  }
  const existingState = stateStore.read();
  const existingSecretState = recovery === undefined ? null : secretStore.read();
  if (recovery !== undefined) {
    if (
      existingState === null ||
      existingSecretState === null ||
      JSON.stringify(existingState) !== JSON.stringify(recovery.bootstrapState) ||
      JSON.stringify(existingSecretState) !== JSON.stringify(recovery.secretState)
    ) {
      throw new Error("Bootstrap recovery state changed after read-only attestation");
    }
    stateStore.openExistingForUpdate();
    secretStore.openExistingForUpdate();
  } else {
    await authorizeExclusiveDaemonControl(daemonId);
  }
  if (recovery === undefined && existingState !== null) {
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

  let state = recovery?.bootstrapState ??
    initialBootstrapStateManifest(resourceManifest, resourceManifestPath);
  let secretState: SecretStateManifest | undefined = recovery?.secretState;
  const plans: Pick<DatabaseInitializationPlan, "databaseName" | "roleName">[] =
    recovery === undefined
      ? []
      : state.targets.map(({ databaseName, roleName }) => ({ databaseName, roleName }));
  const persistBootstrapCreatedCheckpoint = (
    purpose: PostgresTargetPurpose,
    bootstrapId: DockerContainerId,
    pendingResource: PendingProvisioningResource,
  ): void => {
    const createdAt = new Date().toISOString();
    const targets = state.targets.map((target) =>
      target.purpose === purpose
        ? {
          ...target,
          bootstrapContainerId: bootstrapId,
          bootstrapCreatedAt: createdAt,
        }
        : target
    ) as unknown as BootstrapStateManifest["targets"];
    state = withBootstrapStateUpdate(state, {
      status: "partial",
      currentStage: "bootstrap-created",
      failureStage: "bootstrap-created",
      uncertain: undefined,
      pendingResource,
      targets,
    });
    stateStore.write(state);
  };
  if (recovery === undefined) {
    const images = await verifyImages(docker);
    if (images.some((image) => image.status !== "verified")) {
      throw new Error("Both exact digest-pinned images must already be verified locally");
    }
    const entrypointScript = await docker.inspectEntrypointScript(
      postgresImageReference,
    );
    verifyPostgresPasswordFileEntrypoint(entrypointScript);
    stateStore.initialize(state);
  }
  try {
    if (recovery === undefined) {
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
        chmodSync(bootstrapDirectory, 0o710);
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
      secretStore.initialize(secretState);

      for (const target of state.targets) {
        const bootstrapPassword = generateProtectedCredential();
        const applicationPassword = generateProtectedCredential();
        const plan = createDatabaseInitializationPlan(
          target,
          bootstrapPassword,
          applicationPassword,
        );
        plans.push(plan);
        writeProtectedBootstrapSecretFile(
          target.bootstrapSecretDirectory!,
          "bootstrap-password",
          bootstrapPassword,
        );
        writeProtectedBootstrapSecretFile(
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
    }

    for (const [targetIndex, target] of state.targets.entries()) {
      if (recovery !== undefined && targetIndex < recovery.resumeTargetIndex) {
        continue;
      }
      const plan = plans[targetIndex]!;
      const otherDatabaseName =
        state.targets[targetIndex === 0 ? 1 : 0]!.databaseName;
      const pendingBootstrap: PendingProvisioningResource = {
        purpose: target.purpose,
        kind: "bootstrap-container",
        name: target.bootstrapContainerName,
      };
      const resumeMetadataIntent =
        recovery?.checkpoint === "bootstrap-secret-metadata-intent" &&
        targetIndex === 1;
      if (
        recovery !== undefined &&
        targetIndex === 1 &&
        (recovery.checkpoint === "bootstrap-created" || resumeMetadataIntent)
      ) {
        const bootstrapDirectory = target.bootstrapSecretDirectory!;
        const metadata = assertProtectedBootstrapSecretMetadata(
          bootstrapDirectory,
          target.secretDirectory!,
          resumeMetadataIntent
            ? [
              "supplementary-group",
              "legacy",
              "legacy-password-updated",
              "legacy-files-updated",
              "group-directory-open",
              "group-password-updated",
            ]
            : ["supplementary-group", "legacy"],
          dependencies.enumerateHostIdentityGroups,
        );
        if (resumeMetadataIntent || metadata.profile !== "supplementary-group") {
          const pendingMetadataRepair: PendingProvisioningResource = {
            purpose: "rehearsal",
            kind: "secret-source",
            name: "bootstrap-secret-metadata",
          };
          if (!resumeMetadataIntent) {
            state = withBootstrapStateUpdate(state, {
              status: "partial",
              currentStage: "bootstrap-secret-metadata-intent",
              failureStage: "bootstrap-secret-metadata-intent",
              uncertain: true,
              pendingResource: pendingMetadataRepair,
            });
            stateStore.write(state);
          }
          const accessGid = repairProtectedBootstrapSecretMetadata(
            target.secretDirectory!,
            bootstrapDirectory,
            dependencies.enumerateHostIdentityGroups,
            options.bootstrapSecretMetadataRepairObserver,
          );
          if (accessGid !== metadata.gid) {
            throw new Error("Verified bootstrap secret group changed during metadata repair");
          }
          assertProtectedBootstrapSecretMetadata(
            bootstrapDirectory,
            target.secretDirectory!,
            ["supplementary-group"],
            dependencies.enumerateHostIdentityGroups,
          );
          const repairedAt =
            target.bootstrapSecretMetadataRepairedAt ?? new Date().toISOString();
          const createIntentAt =
            target.bootstrapRehearsalCreateIntentAt ?? new Date().toISOString();
          const rehearsalTargets = state.targets.map((entry) =>
            entry.purpose === "rehearsal"
              ? {
                ...entry,
                bootstrapSecretMetadataRepairedAt: repairedAt,
                bootstrapRehearsalCreateIntentAt: createIntentAt,
              }
              : entry
          ) as unknown as BootstrapStateManifest["targets"];
          state = withBootstrapStateUpdate(state, {
            status: "creating",
            currentStage: "bootstrap-intent",
            failureStage: undefined,
            uncertain: true,
            pendingResource: pendingBootstrap,
            targets: rehearsalTargets,
          });
          stateStore.write(state);
        }
      }
      let bootstrapId: DockerContainerId;
      if (
        recovery !== undefined &&
        targetIndex === recovery.resumeTargetIndex &&
        recovery.checkpoint === "bootstrap-created"
      ) {
        bootstrapId = parseDockerContainerId(target.bootstrapContainerId!);
      } else if (
        recovery?.checkpoint === "rehearsal-bootstrap-intent" &&
        targetIndex === 1 &&
        recovery.discoveredBootstrapContainerId !== undefined
      ) {
        bootstrapId = recovery.discoveredBootstrapContainerId;
        persistBootstrapCreatedCheckpoint(
          target.purpose,
          bootstrapId,
          pendingBootstrap,
        );
      } else {
        const alreadyHasCreateIntent =
          recovery?.checkpoint === "bootstrap-secret-metadata-intent" ||
          recovery?.checkpoint === "rehearsal-bootstrap-intent";
        if (!alreadyHasCreateIntent) {
          state = updateBootstrapTarget(state, target.purpose, {
            bootstrapCreatedAt: undefined,
            bootstrapStartedAt: undefined,
          });
          state = withBootstrapStateUpdate(state, {
            status: "creating",
            currentStage: "bootstrap-intent",
            failureStage: undefined,
            uncertain: true,
            pendingResource: pendingBootstrap,
          });
          stateStore.write(state);
        }

        bootstrapId = parseDockerContainerId(
          await docker.createBootstrapContainer(
            bootstrapContainerSpec(
              plannedTargetFromManifest(resourceManifest.targets[targetIndex]!),
              target,
              "current",
              dependencies.enumerateHostIdentityGroups,
            ),
          ),
        );
        persistBootstrapCreatedCheckpoint(
          target.purpose,
          bootstrapId,
          pendingBootstrap,
        );
      }

      const bootstrapSpec = bootstrapContainerSpec(
        plannedTargetFromManifest(resourceManifest.targets[targetIndex]!),
        target,
        "current",
        dependencies.enumerateHostIdentityGroups,
      );
      const bootstrapContainer = await docker.inspectBootstrapContainer(bootstrapId);
      const bootstrapImage = await docker.inspectImage(postgresImageReference);
      if (bootstrapImage === null) {
        throw new Error("Pinned PostgreSQL image disappeared during bootstrap");
      }
      verifyBootstrapContainerInspection(
        bootstrapSpec,
        bootstrapContainer,
        bootstrapImage,
      );
      if (
        recovery !== undefined &&
        targetIndex === recovery.resumeTargetIndex &&
        (bootstrapContainer.Id !== bootstrapId ||
          bootstrapContainer.State.Status !== "created" ||
          bootstrapContainer.State.StartedAt !== dockerZeroTimestamp ||
          bootstrapContainer.State.FinishedAt !== dockerZeroTimestamp ||
          bootstrapContainer.RestartCount !== 0)
      ) {
        throw new Error("Recorded integration bootstrap container is not in the supported never-started state");
      }

      await docker.startContainer(bootstrapId);
      await docker.waitForReady(bootstrapId);
      const startedBootstrapContainer = await docker.inspectBootstrapContainer(
        bootstrapId,
      );
      verifyStartedBootstrapContainerInspection(
        bootstrapSpec,
        startedBootstrapContainer,
        bootstrapId,
        bootstrapImage,
      );
      state = updateBootstrapTarget(state, target.purpose, {
        bootstrapStartedAt: new Date().toISOString(),
      });
      state = withBootstrapStateUpdate(state, {
        status: "creating",
        currentStage: "bootstrap-running",
        failureStage: undefined,
        uncertain: undefined,
        pendingResource: pendingBootstrap,
      });
      stateStore.write(state);

      if (recovery !== undefined && targetIndex === 0) {
        const otherTarget = state.targets[1]!;
        const probeOutput = await docker.execContainer(bootstrapId, [
          "psql",
          "-X",
          "-q",
          "-At",
          "-v",
          "ON_ERROR_STOP=1",
          "-U",
          "postgres",
          "-d",
          "postgres",
          "-c",
          buildBootstrapInitializationProbeSql(target, otherTarget),
        ]);
        verifyBootstrapInitializationProbe(
          parseBootstrapInitializationProbe(probeOutput),
        );
      }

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
        uncertain: true,
        pendingResource: pendingBootstrap,
      });
      stateStore.write(state);
      const retirementOutput = await docker.execContainer(bootstrapId, [
        "psql",
        "-X",
        "-q",
        "-At",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        "postgres",
        "-d",
        "postgres",
        "-c",
        buildBootstrapRetirementSql(),
      ]);
      verifyBootstrapRetirement(retirementOutput);
      state = updateBootstrapTarget(state, target.purpose, {
        bootstrapRetiredAt: new Date().toISOString(),
      });
      state = withBootstrapStateUpdate(state, {
        currentStage: "bootstrap-retired",
        uncertain: undefined,
        pendingResource: pendingBootstrap,
      });
      stateStore.write(state);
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

    if (secretState!.status !== "complete") {
      secretState = withSecretStateUpdate(secretState!, { status: "complete" });
      secretStore.write(secretState);
    }

    state = withBootstrapStateUpdate(state, {
      status: "complete",
      currentStage: undefined,
      failureStage: undefined,
      pendingResource: undefined,
    });
    stateStore.write(state);
    return {
      command: recovery === undefined ? "bootstrap" : "recover-bootstrap",
      status: "complete",
      daemonId,
      bootstrapStatePath: stateStore.manifestPath,
      secretStatePath: secretStore.manifestPath,
      manifest: state,
      secretState: secretState!,
    };
  } catch (error) {
    const stage = state.currentStage ?? "compatibility-intent";
    const uncertain = stage === "bootstrap-secret-metadata-intent" ||
        stage === "bootstrap-repair-intent" ||
        stage === "bootstrap-retirement-intent" ||
        stage === "bootstrap-intent" &&
          state.targets[1]!.bootstrapSecretMetadataRepairedAt !== undefined &&
          state.targets[1]!.bootstrapRehearsalCreateIntentAt !== undefined
      ? true
      : isUncertainMutationError(error);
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
  readonly command:
    | "plan"
    | "images-verify"
    | "create"
    | "resume"
    | "diagnose"
    | "bootstrap"
    | "recover-bootstrap"
    | "repair-bootstrap-start-failure"
    | "check-bootstrap-recovery"
    | "unsupported";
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
  if (args[0] === "recover-bootstrap") {
    let stateDirectory: string | undefined;
    let secretParent: string | undefined;
    for (let index = 1; index < args.length; index += 1) {
      const option = args[index];
      if (option !== "--state-dir" && option !== "--secret-parent") {
        return { command: "unsupported", error: "Unsupported provisioner command or option" };
      }
      const value = args[index + 1];
      if (!value) {
        return { command: "unsupported", error: "Recovery option is missing a value" };
      }
      if (option === "--state-dir") {
        if (stateDirectory !== undefined) {
          return { command: "unsupported", error: "Recovery state directory option was repeated" };
        }
        stateDirectory = value;
      } else {
        if (secretParent !== undefined) {
          return { command: "unsupported", error: "Recovery secret parent option was repeated" };
        }
        secretParent = value;
      }
      index += 1;
    }
    if (stateDirectory === undefined) {
      return {
        command: "unsupported",
        error: "Recover-bootstrap requires --state-dir",
      };
    }
    return { command: "recover-bootstrap", stateDirectory, secretParent };
  }
  if (args[0] === "repair-bootstrap-start-failure") {
    let stateDirectory: string | undefined;
    let secretParent: string | undefined;
    for (let index = 1; index < args.length; index += 1) {
      const option = args[index];
      if (option !== "--state-dir" && option !== "--secret-parent") {
        return { command: "unsupported", error: "Unsupported provisioner command or option" };
      }
      const value = args[index + 1];
      if (!value) {
        return { command: "unsupported", error: "Repair option is missing a value" };
      }
      if (option === "--state-dir") {
        if (stateDirectory !== undefined) {
          return { command: "unsupported", error: "Repair state directory option was repeated" };
        }
        stateDirectory = value;
      } else {
        if (secretParent !== undefined) {
          return { command: "unsupported", error: "Repair secret parent option was repeated" };
        }
        secretParent = value;
      }
      index += 1;
    }
    if (stateDirectory === undefined) {
      return {
        command: "unsupported",
        error: "Repair-bootstrap-start-failure requires --state-dir",
      };
    }
    return {
      command: "repair-bootstrap-start-failure",
      stateDirectory,
      secretParent,
    };
  }
  if (args[0] === "check-bootstrap-recovery") {
    let stateDirectory: string | undefined;
    let secretParent: string | undefined;
    for (let index = 1; index < args.length; index += 1) {
      const option = args[index];
      if (option !== "--state-dir" && option !== "--secret-parent") {
        return { command: "unsupported", error: "Unsupported provisioner command or option" };
      }
      const value = args[index + 1];
      if (!value) {
        return {
          command: "unsupported",
          error: "Recovery check option is missing a value",
        };
      }
      if (option === "--state-dir") {
        if (stateDirectory !== undefined) {
          return {
            command: "unsupported",
            error: "Recovery check state directory option was repeated",
          };
        }
        stateDirectory = value;
      } else {
        if (secretParent !== undefined) {
          return {
            command: "unsupported",
            error: "Recovery check secret parent option was repeated",
          };
        }
        secretParent = value;
      }
      index += 1;
    }
    if (stateDirectory === undefined) {
      return {
        command: "unsupported",
        error: "Check-bootstrap-recovery requires --state-dir",
      };
    }
    return { command: "check-bootstrap-recovery", stateDirectory, secretParent };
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
  return { command: "unsupported", error: "Command is unsupported or not implemented" };
}

export async function runProvisionerCli(
  args: readonly string[],
  options: ProvisionerCliOptions = {},
): Promise<number> {
  return runProvisionerCliWithDependencies(
    args,
    options,
    productionBootstrapWorkflowDependencies,
  );
}

async function runProvisionerCliWithDependencies(
  args: readonly string[],
  options: ProvisionerCliOptions,
  dependencies: BootstrapWorkflowDependencies,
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
      const report = await runBootstrapWorkflow(docker, {
        environment,
        stateDirectory: command.stateDirectory!,
        secretParent: command.secretParent,
      }, dependencies);
      writeOutput(JSON.stringify(report, null, 2));
      return 0;
    }
    if (command.command === "recover-bootstrap") {
      if (!isDockerBootstrapAdapter(docker)) {
        writeError(JSON.stringify({ error: "Bootstrap recovery adapter is unavailable" }));
        return 2;
      }
      const bootstrapOptions: BootstrapProvisioningOptions = {
        environment,
        stateDirectory: command.stateDirectory!,
        secretParent: command.secretParent,
      };
      const recovery = await prepareResumableBootstrapRecovery(
        docker,
        bootstrapOptions,
        dependencies,
        false,
      );
      const report = await runBootstrapWorkflow(
        docker,
        bootstrapOptions,
        dependencies,
        recovery,
      );
      writeOutput(JSON.stringify(report, null, 2));
      return 0;
    }
    if (command.command === "repair-bootstrap-start-failure") {
      if (!isDockerBootstrapAdapter(docker)) {
        writeError(JSON.stringify({ error: "Bootstrap repair adapter is unavailable" }));
        return 2;
      }
      const report = await repairBootstrapStartFailureWithDependencies(docker, {
        environment,
        stateDirectory: command.stateDirectory!,
        secretParent: command.secretParent,
      }, dependencies);
      writeOutput(JSON.stringify(report, null, 2));
      return 0;
    }
    if (command.command === "check-bootstrap-recovery") {
      if (!isDockerBootstrapAdapter(docker)) {
        throw new BootstrapRecoveryPreflightError(
          "bootstrap-container-inspection-and-parsing",
        );
      }
      await prepareResumableBootstrapRecovery(docker, {
        environment,
        stateDirectory: command.stateDirectory!,
        secretParent: command.secretParent,
      }, dependencies, true);
      writeOutput(JSON.stringify({
        status: "ready",
        stage: "preflight-complete",
      }));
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
    if (error instanceof BootstrapRecoveryPreflightError) {
      writeError(JSON.stringify({
        failureStage: error.stage,
        error: error.message,
      }));
      return 1;
    }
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
