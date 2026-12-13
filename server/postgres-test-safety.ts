import { execFileSync } from "node:child_process";
import { isIPv4 } from "node:net";
import { posix as posixPath } from "node:path";
import { Pool } from "pg";

export interface DisposablePostgresTarget {
  connectionString: string;
  hostname: string;
  port: number;
  databaseName: string;
  username: string;
}

export interface DisposablePostgresContainerProof {
  containerId: string;
  runId: string;
  volumeName: string;
  networkId: string;
  networkName: string;
  networkAlias: string;
  clusterIdentity?: string;
  dataDirectory: string;
  imageDigest: string;
  containerAddresses: string[];
  databasePort: number;
}

export interface DisposablePostgresPreflightTarget {
  target: DisposablePostgresTarget;
  containerId: string;
  runId: string;
  expectedClusterIdentity?: string;
}

export interface DockerPortBinding {
  HostIp: string;
  HostPort: string;
}

export interface DockerHostMount {
  Type: string;
  Source: string;
  Target: string;
  ReadOnly?: boolean;
  Consistency?: string;
  BindOptions?: unknown;
  VolumeOptions?: { NoCopy?: boolean; [key: string]: unknown } | null;
  TmpfsOptions?: unknown;
  ClusterOptions?: unknown;
  [key: string]: unknown;
}

export interface DockerContainerInspection {
  Id: string;
  Name?: string;
  Image: string;
  Created: string;
  RestartCount: number;
  State: {
    Running: boolean;
    Status?: string;
    Health?: { Status: string } | null;
    StartedAt?: string;
    FinishedAt?: string;
    ExitCode?: number;
    OOMKilled?: boolean;
  };
  Config: {
    Image: string;
    Entrypoint: string[] | null;
    Cmd: string[] | null;
    Env: string[] | null;
    Labels: Record<string, string> | null;
    Volumes: Record<string, unknown> | null;
    User?: string;
    WorkingDir?: string;
  };
  HostConfig: {
    Binds: string[] | null;
    Mounts: DockerHostMount[] | null;
    Devices: unknown[] | null;
    DeviceRequests?: unknown[] | null;
    DeviceCgroupRules?: string[] | null;
    GroupAdd?: string[] | null;
    CapAdd: string[] | null;
    CapDrop?: string[] | null;
    Privileged: boolean;
    NetworkMode: string;
    RestartPolicy: { Name: string };
    PortBindings: Record<string, DockerPortBinding[] | null> | null;
    ReadonlyRootfs?: boolean;
    SecurityOpt?: string[] | null;
    PidsLimit?: number;
    Memory?: number;
    NanoCpus?: number;
    ShmSize?: number;
    PidMode?: string;
    IpcMode?: string;
    UTSMode?: string;
    Tmpfs?: Record<string, string> | null;
    Dns?: string[] | null;
    ExtraHosts?: string[] | null;
    Links?: string[] | null;
  };
  NetworkSettings: {
    Ports: Record<string, DockerPortBinding[] | null> | null;
    Networks: Record<string, {
      NetworkID: string;
      EndpointID?: string;
      Gateway?: string;
      IPAddress: string;
      IPv6Address?: string;
      IPv6Gateway?: string;
      GlobalIPv6Address?: string;
      IPPrefixLen?: number;
      GlobalIPv6PrefixLen?: number;
      MacAddress?: string;
      Aliases?: string[] | null;
    }> | null;
  };
  Mounts: DockerContainerRuntimeMount[];
}

export type DockerContainerRuntimeMount =
  | {
    Type: "volume";
    Name: string;
    Source?: string;
    Destination: string;
    RW: boolean;
    [key: string]: unknown;
  }
  | {
    Type: "bind" | "tmpfs";
    Name?: string;
    Source?: string;
    Destination: string;
    RW: boolean;
    [key: string]: unknown;
  };

export interface DockerImageInspection {
  Id?: string;
  RepoDigests: string[] | null;
  Os?: string;
  Architecture?: string;
  Config: {
    Entrypoint: string[] | null;
    Cmd: string[] | null;
    Env: string[] | null;
    Volumes: Record<string, unknown> | null;
  };
}

export interface DockerNetworkInspection {
  Id: string;
  Name: string;
  Created: string;
  Driver?: string;
  Scope?: string;
  Internal: boolean;
  Labels?: Record<string, string> | null;
  Containers: Record<string, unknown> | null;
}

export interface DisposablePostgresRunnerExpectation {
  containerId: string;
  databaseContainerId: string;
  networkId: string;
  networkName: string;
  sourceRoot: string;
  dependenciesRoot: string;
  secretFileSource: string;
  runId: string;
  operation: PostgresRunnerOperation;
}

export type PostgresRunnerOperation =
  | "preflight"
  | "integration-migrate"
  | "integration-tests"
  | "migration-rehearsal";

export interface DockerVolumeInspection {
  Name: string;
  Driver: string;
  Scope: string;
  CreatedAt: string;
  Labels: Record<string, string> | null;
  Options: Record<string, string> | null;
}

export interface PostgresDatabaseAccess {
  database_oid: string;
  database_name: string;
  is_template: boolean;
  allows_connections: boolean;
  can_connect: boolean;
}

export interface PostgresRoleDatabaseSetting {
  setdatabase: string;
  setrole: string;
}

interface DockerContextInspection {
  Endpoints?: { docker?: { Host?: string } };
}

export interface PostgresCatalogInventory {
  publicSchemaPresent: boolean;
  unexpectedSchemas: string[];
  relations: string[];
  routines: string[];
  types: string[];
  extensions: string[];
  operators: string[];
  accessMethods: string[];
  textSearchObjects: string[];
  collationsAndConversions: string[];
  statistics: string[];
  languages: string[];
  foreignObjects: string[];
  eventTriggers: string[];
  defaultPrivileges: string[];
  publications: string[];
  subscriptions: string[];
  largeObjects: string[];
  roleDatabaseSettings: string[];
  migrationJournal: string[];
}

export interface VerifiedPostgresDatabase {
  containerId: string;
  runId: string;
  volumeName: string;
  networkId: string;
  clusterIdentity: string;
  targetHostname: string;
  targetPort: number;
  databaseName: string;
  databaseOid: string;
  serverAddress: string;
  serverPort: number;
}

export interface PostgresDatabaseIdentity {
  database_name: string;
  connected_role: string;
  authenticated_role: string;
  authenticated_role_oid: string;
  server_address: string;
  server_port: number;
  data_directory: string | null;
  server_version_num: number;
  database_oid: string;
  is_database_owner: boolean;
  can_login: boolean;
  is_superuser: boolean;
  can_create_database: boolean;
  can_create_role: boolean;
  can_replicate: boolean;
  bypasses_rls: boolean;
  credential_expiry: Date | null;
  inherited_role_count: number;
  other_owned_database_count: number;
}

const forbiddenParameters = new Set([
  "database",
  "dbname",
  "host",
  "hostaddr",
  "options",
  "password",
  "port",
  "service",
  "servicefile",
  "user",
]);
const maxDisposableContainerAgeMs = 30 * 60 * 1000;
const maxRecoveryDisposableContainerAgeMs = 24 * 60 * 60 * 1000;
const dockerNeverStartedTimestamp = "0001-01-01T00:00:00Z";
const dockerNeverFinishedTimestamp = "0001-01-01T00:00:00Z";
const volumeContainerCreationToleranceMs = 60 * 1000;
const volumeLabelPrefix = "com.cyberconnect.disposable-postgres";
const postgresDataDirectory = "/var/lib/postgresql";
const expectedPostgresEntrypoint = ["docker-entrypoint.sh"];
const expectedPostgresCommand = ["postgres"];
const allowedPostgresContainerEnvironmentNames = new Set([
  "DOCKER_PG_LLVM_DEPS",
  "GOSU_VERSION",
  "LANG",
  "PATH",
  "PGDATA",
  "PG_MAJOR",
  "PG_SHA256",
  "PG_VERSION",
]);
const credentialEnvironmentNamePattern =
  /(?:^|_)(?:PASSWORD|PASSWD|SECRET|TOKEN|CREDENTIALS?|API_KEY|PRIVATE_KEY|DATABASE_URL|PGPASSWORD|PGPASSFILE)(?:_|$)/i;
export const APPROVED_POSTGRES_IMAGE_DIGEST =
  "e7213419f07ddec4185ba84d357ab644cf19c52e7ef95ac59ff37cb6c8e1c763";
export const APPROVED_POSTGRES_RUNNER_IMAGE_DIGEST =
  "115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8";
export const APPROVED_POSTGRES_RUNNER_IMAGE =
  `docker.io/library/node@sha256:${APPROVED_POSTGRES_RUNNER_IMAGE_DIGEST}`;

export function disposablePostgresNetworkAlias(runId: string): string {
  return `cyberconnect-postgres-${parseDisposableRunId(runId, "PostgreSQL test run ID")}`;
}

export function parseDisposablePostgresTarget(
  connectionString: string | undefined,
  variableName: string,
  expectedNetworkAlias: string,
): DisposablePostgresTarget {
  if (!connectionString) {
    throw new Error(`${variableName} must explicitly name a disposable PostgreSQL test database`);
  }

  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error(`${variableName} is not a valid PostgreSQL URL`);
  }

  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    throw new Error(`${variableName} must use the PostgreSQL protocol`);
  }

  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!/^[a-z0-9][a-z0-9-]*$/.test(expectedNetworkAlias) ||
      hostname !== expectedNetworkAlias.toLowerCase()) {
    throw new Error(`${variableName} must use the exact attested PostgreSQL network alias`);
  }

  let hasForbiddenParameter = false;
  url.searchParams.forEach((_value, key) => {
    if (forbiddenParameters.has(key.toLowerCase())) hasForbiddenParameter = true;
  });
  if (hasForbiddenParameter) {
    throw new Error(`${variableName} contains connection overrides that are not allowed`);
  }

  if (url.hash) {
    throw new Error(`${variableName} must not contain a URL fragment`);
  }

  let databaseName: string;
  let username: string;
  let password: string;
  try {
    databaseName = decodeURIComponent(url.pathname.slice(1));
    username = decodeURIComponent(url.username);
    password = decodeURIComponent(url.password);
  } catch {
    throw new Error(`${variableName} contains invalid URL encoding`);
  }

  const port = url.port ? Number(url.port) : 5432;
  const passwordClasses = [
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /[0-9]/.test(password),
    /[^a-zA-Z0-9]/.test(password),
  ].filter(Boolean).length;
  if (!Number.isInteger(port) || port !== 5432) {
    throw new Error(`${variableName} must use PostgreSQL's internal port 5432`);
  }
  if (!/^[a-z0-9][a-z0-9_-]*(?:_test|-test)$/i.test(databaseName)) {
    throw new Error(`${variableName} database name must end in _test or -test`);
  }
  if (!username || !/(?:^|[_-])test(?:$|[_-])/i.test(username)) {
    throw new Error(`${variableName} must use a dedicated test database role`);
  }
  if (password.length < 32 || new Set(password).size < 16 || passwordClasses < 3) {
    throw new Error(`${variableName} must use a strong temporary test credential`);
  }

  return {
    connectionString,
    hostname,
    port,
    databaseName,
    username,
  };
}

export function parseDisposableContainerId(value: string | undefined, variableName: string): string {
  if (!value || !/^[a-f0-9]{64}$/i.test(value)) {
    throw new Error(`${variableName} must identify a full disposable PostgreSQL container ID`);
  }
  return value.toLowerCase();
}

export function parseDisposableRunId(value: string | undefined, variableName: string): string {
  if (!value || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value)) {
    throw new Error(`${variableName} must be a fresh UUIDv4 from the disposable-resource provisioner`);
  }
  return value.toLowerCase();
}

export function disposablePostgresVolumeName(runId: string): string {
  return `cyberconnect-postgres-${parseDisposableRunId(runId, "PostgreSQL test run ID")}`;
}

export function assertDifferentDisposableDatabases(
  first: DisposablePostgresTarget,
  second: DisposablePostgresTarget,
): void {
  if (first.databaseName === second.databaseName) {
    throw new Error("Integration and migration rehearsal URLs must use different database names");
  }
}

export function assertDifferentVerifiedDatabases(
  first: VerifiedPostgresDatabase,
  second: VerifiedPostgresDatabase,
): void {
  if (!isValidPostgresClusterIdentity(first.clusterIdentity) ||
      !isValidPostgresClusterIdentity(second.clusterIdentity)) {
    throw new Error("PostgreSQL cluster identity is missing or ambiguous");
  }

  if (
    first.containerId === second.containerId ||
    first.runId === second.runId ||
    first.volumeName === second.volumeName ||
    first.networkId === second.networkId ||
    first.targetHostname === second.targetHostname && first.targetPort === second.targetPort ||
    first.databaseName === second.databaseName
  ) {
    throw new Error(
      "Integration and migration rehearsal targets must have distinct containers, networks, volumes, endpoints, and database identities",
    );
  }
  if (
    first.clusterIdentity === second.clusterIdentity &&
    first.databaseOid === second.databaseOid
  ) {
    throw new Error("Targets on the same PostgreSQL cluster must have distinct database OIDs");
  }
}

function isValidPostgresClusterIdentity(value: string | undefined): value is string {
  if (!value || !/^[1-9]\d{0,19}$/.test(value)) return false;
  const maximumSystemIdentifier = "18446744073709551615";
  return value.length < maximumSystemIdentifier.length ||
    (value.length === maximumSystemIdentifier.length && value <= maximumSystemIdentifier);
}

function isValidPostgresCatalogOid(value: string | undefined): value is string {
  if (!value || !/^(?:0|[1-9]\d{0,9})$/.test(value)) return false;
  const maximumOid = "4294967295";
  return value.length < maximumOid.length ||
    (value.length === maximumOid.length && value <= maximumOid);
}

function hasExactArguments(actual: string[] | null, expected: string[]): boolean {
  return actual !== null &&
    actual.length === expected.length &&
    actual.every((argument, index) => argument === expected[index]);
}

function isPlainReadOnlyBind(mount: DockerHostMount): boolean {
  return mount.Consistency === undefined || mount.Consistency === ""
    ? (mount.BindOptions === undefined || mount.BindOptions === null) &&
      (mount.VolumeOptions === undefined || mount.VolumeOptions === null) &&
      (mount.TmpfsOptions === undefined || mount.TmpfsOptions === null) &&
      (mount.ClusterOptions === undefined || mount.ClusterOptions === null)
    : false;
}

function isPrivateIPv4Address(value: string): boolean {
  if (!isIPv4(value)) return false;
  const [first, second] = value.split(".").map(Number);
  return first === 10 ||
    (first === 172 && second !== undefined && second >= 16 && second <= 31) ||
    (first === 192 && second === 168);
}

export function assertPostgresDnsResolution(
  hostname: string,
  resolvedAddresses: string[],
  proof: DisposablePostgresContainerProof,
): void {
  const resolved = Array.from(new Set(resolvedAddresses)).sort();
  const attested = Array.from(new Set(proof.containerAddresses)).sort();
  if (
    hostname !== proof.networkAlias ||
    resolved.length === 0 ||
    resolved.some((address) => !isPrivateIPv4Address(address)) ||
    resolved.length !== attested.length ||
    resolved.some((address, index) => address !== attested[index])
  ) {
    throw new Error("PostgreSQL network alias did not resolve exclusively to the attested container address");
  }
}

export function assertPostgresRunnerHasNoDockerAccess(
  environment: NodeJS.ProcessEnv,
  mountedTargets: string[],
  dockerSocketExists: boolean,
): void {
  const dockerVariables = ["DOCKER_HOST", "DOCKER_CONTEXT", "DOCKER_TLS_VERIFY", "DOCKER_CERT_PATH"];
  if (
    dockerSocketExists ||
    dockerVariables.some((name) => environment[name] !== undefined) ||
    mountedTargets.some((target) =>
      target === "/var/run/docker.sock" ||
      target === "/run/docker.sock" ||
      target === "/run/podman/podman.sock"
    )
  ) {
    throw new Error("PostgreSQL test runner must not have Docker socket or daemon access");
  }
}

export async function withPostgresRunnerCleanup<T>(
  operation: () => Promise<T>,
  cleanup: () => Promise<void>,
  clearSecrets: () => void,
): Promise<T> {
  try {
    return await operation();
  } finally {
    try {
      await cleanup();
    } finally {
      clearSecrets();
    }
  }
}

function haveSameArguments(first: string[] | null, second: string[] | null): boolean {
  return first !== null &&
    second !== null &&
    first.length === second.length &&
    first.every((argument, index) => argument === second[index]);
}

export function parsePostgresDataDirectory(
  environment: string[] | null,
  source: string,
): string {
  const entries = (environment ?? []).filter((entry) => {
    const separator = entry.indexOf("=");
    return (separator < 0 ? entry : entry.slice(0, separator)) === "PGDATA";
  });
  const entry = entries[0];
  if (entries.length !== 1 || entry === undefined) {
    throw new Error(`${source} must contain exactly one PGDATA entry`);
  }

  const separator = entry.indexOf("=");
  const dataDirectory = separator < 0 ? "" : entry.slice(separator + 1);
  const normalizedDirectory = posixPath.normalize(dataDirectory);
  const relativeToPostgresRoot = posixPath.relative(postgresDataDirectory, normalizedDirectory);
  if (
    !dataDirectory ||
    !posixPath.isAbsolute(dataDirectory) ||
    normalizedDirectory !== dataDirectory ||
    dataDirectory.includes("\\") ||
    /[\u0000-\u001f]/.test(dataDirectory) ||
    relativeToPostgresRoot === ".." ||
    relativeToPostgresRoot.startsWith(`..${posixPath.sep}`) ||
    posixPath.isAbsolute(relativeToPostgresRoot)
  ) {
    throw new Error(`${source} contains an invalid PostgreSQL data directory`);
  }
  return dataDirectory;
}

export function assertPostgresContainerEnvironment(
  imageEnvironment: string[] | null,
  containerEnvironment: string[] | null,
): void {
  const parseAllowedEnvironment = (
    environment: string[] | null,
    source: string,
  ): Map<string, string> => {
    if (!environment) {
      throw new Error(`${source} environment does not match the approved PostgreSQL image`);
    }

    const entries = new Map<string, string>();
    for (const entry of environment) {
      const separator = entry.indexOf("=");
      const name = separator < 0 ? "" : entry.slice(0, separator);
      if (
        separator < 1 ||
        !allowedPostgresContainerEnvironmentNames.has(name) ||
        credentialEnvironmentNamePattern.test(name) ||
        entries.has(name)
      ) {
        throw new Error(
          `${source} contains an unapproved or credential-bearing environment variable`,
        );
      }
      entries.set(name, entry.slice(separator + 1));
    }
    if (!entries.has("PGDATA")) {
      throw new Error(`${source} must contain exactly one PGDATA entry`);
    }
    return entries;
  };

  const approvedDefaults = parseAllowedEnvironment(imageEnvironment, "Pinned PostgreSQL image");
  const containerDefaults = parseAllowedEnvironment(
    containerEnvironment,
    "Disposable PostgreSQL container",
  );
  let environmentMismatch = approvedDefaults.size !== containerDefaults.size;
  approvedDefaults.forEach((value, name) => {
    if (name !== "PGDATA" && containerDefaults.get(name) !== value) {
      environmentMismatch = true;
    }
  });
  if (environmentMismatch) {
    throw new Error(
      "Disposable PostgreSQL container environment does not match the approved PostgreSQL image",
    );
  }
}

function dockerJson<T>(args: string[]): T {
  try {
    const output = execFileSync("docker", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 5000,
      maxBuffer: 1024 * 1024,
      env: {
        PATH: process.env.PATH ?? "",
        HOME: process.env.HOME ?? "",
        TMPDIR: process.env.TMPDIR ?? "/tmp",
      },
    });
    const parsed: unknown = JSON.parse(output);
    return (Array.isArray(parsed) ? parsed[0] : parsed) as T;
  } catch {
    throw new Error("Disposable PostgreSQL container isolation could not be verified");
  }
}

function dockerText(args: string[]): string {
  try {
    return execFileSync("docker", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 5000,
      maxBuffer: 1024 * 1024,
      env: {
        PATH: process.env.PATH ?? "",
        HOME: process.env.HOME ?? "",
        TMPDIR: process.env.TMPDIR ?? "/tmp",
      },
    });
  } catch {
    throw new Error("Disposable PostgreSQL container isolation could not be verified");
  }
}

function listContainersUsingVolume(volumeName: string): string[] {
  const output = dockerText([
    "ps",
    "--all",
    "--quiet",
    "--no-trunc",
    "--filter",
    `volume=${volumeName}`,
  ]);
  const ids = output.split(/\r?\n/).filter(Boolean).map((id) => id.toLowerCase());
  if (ids.some((id) => !/^[a-f0-9]{64}$/.test(id))) {
    throw new Error("Disposable PostgreSQL volume attachments could not be verified");
  }
  return ids;
}

function inspectPostgresClusterIdentity(containerId: string, dataDirectory: string): string {
  const output = dockerText([
    "exec",
    "--user",
    "postgres",
    "--env",
    "LC_ALL=C",
    containerId,
    "pg_controldata",
    dataDirectory,
  ]);
  return parsePostgresClusterIdentity(output);
}

export function parsePostgresClusterIdentity(output: string): string {
  const identities: string[] = [];
  for (const line of output.split(/\r?\n/)) {
    const match = /^Database system identifier:\s*(\d+)\s*$/.exec(line);
    if (match?.[1]) identities.push(match[1]);
  }
  const identity = identities[0];
  if (identities.length !== 1 || !isValidPostgresClusterIdentity(identity)) {
    throw new Error("PostgreSQL cluster identity could not be verified");
  }
  return identity;
}

export function assertLocalDockerEndpoint(host: string | undefined): void {
  if (!host || !host.startsWith("unix:///")) {
    throw new Error("PostgreSQL test containers require a local Unix-socket Docker daemon");
  }
}

export function hasNoPublishedDockerPorts(container: DockerContainerInspection): boolean {
  const configuredBindings = container.HostConfig.PortBindings;
  if (configuredBindings !== null && Object.keys(configuredBindings).length !== 0) {
    return false;
  }
  return Object.values(container.NetworkSettings.Ports ?? {}).every(
    (bindings) => bindings === null || bindings.length === 0,
  );
}

export function assertPostgresRunnerNetwork(
  network: DockerNetworkInspection,
  expectedNetworkId: string,
  databaseContainerId: string,
  runnerContainerId: string,
): void {
  const attachedIds = Object.keys(network.Containers ?? {}).map((id) => id.toLowerCase()).sort();
  const expectedIds = [databaseContainerId.toLowerCase(), runnerContainerId.toLowerCase()].sort();
  if (
    network.Id !== expectedNetworkId ||
    network.Driver !== "bridge" ||
    !network.Internal ||
    attachedIds.length !== 2 ||
    attachedIds.some((id, index) => id !== expectedIds[index])
  ) {
    throw new Error("PostgreSQL runner network must contain only the attested database and current runner");
  }
}

export function assertPostgresRunnerNetworkAttachments(
  networks: DockerContainerInspection["NetworkSettings"]["Networks"],
  expectedNetworkId: string,
): void {
  const attachedNetworks = Object.values(networks ?? {});
  if (
    attachedNetworks.length !== 1 ||
    attachedNetworks[0]?.NetworkID !== expectedNetworkId ||
    Boolean(attachedNetworks[0]?.IPv6Address)
  ) {
    throw new Error("PostgreSQL runner must be attached only to its expected internal network");
  }
}

export function assertPostgresRunnerPrivilegeBoundary(
  hostConfig: DockerContainerInspection["HostConfig"],
): void {
  if (
    hostConfig.Privileged ||
    (hostConfig.CapAdd?.length ?? 0) !== 0 ||
    !hasExactArguments(hostConfig.CapDrop ?? null, ["ALL"])
  ) {
    throw new Error("PostgreSQL runner must be unprivileged with all capabilities dropped");
  }
}

export function assertPostgresRunnerDeviceIsolation(
  hostConfig: DockerContainerInspection["HostConfig"],
): void {
  if (
    !hasNoDeviceConfiguration(hostConfig.Devices) ||
    !hasNoDeviceConfiguration(hostConfig.DeviceRequests) ||
    !hasNoDeviceConfiguration(hostConfig.DeviceCgroupRules)
  ) {
    throw new Error("PostgreSQL runner must not request devices or device allocations");
  }
}

function hasNoDeviceConfiguration(value: unknown): boolean {
  return value === null ||
    value === undefined ||
    Array.isArray(value) && value.length === 0;
}

export function assertPostgresRunnerNamespaceIsolation(
  hostConfig: DockerContainerInspection["HostConfig"],
): void {
  if (
    hostConfig.PidMode !== "" ||
    hostConfig.IpcMode !== "private" ||
    hostConfig.UTSMode !== ""
  ) {
    throw new Error("PostgreSQL runner must use private/default PID, IPC, and UTS namespaces");
  }
}

export function assertPostgresContainerDeviceIsolation(
  hostConfig: DockerContainerInspection["HostConfig"],
): void {
  if (
    !hasNoDeviceConfiguration(hostConfig.Devices) ||
    !hasNoDeviceConfiguration(hostConfig.DeviceRequests) ||
    !hasNoDeviceConfiguration(hostConfig.DeviceCgroupRules)
  ) {
    throw new Error("PostgreSQL container must not request devices or device allocations");
  }
}

export function assertPostgresContainerNamespaceIsolation(
  hostConfig: DockerContainerInspection["HostConfig"],
): void {
  if (
    hostConfig.PidMode !== "" ||
    hostConfig.IpcMode !== "private" ||
    hostConfig.UTSMode !== ""
  ) {
    throw new Error(
      "PostgreSQL container must use private/default PID, IPC, and UTS namespaces",
    );
  }
}

export function assertPostgresNetworkContainsOnlyDatabase(
  network: DockerNetworkInspection,
  proof: DisposablePostgresContainerProof,
): void {
  const attachedIds = Object.keys(network.Containers ?? {}).map((id) => id.toLowerCase());
  if (
    network.Id !== proof.networkId ||
    network.Name !== proof.networkName ||
    network.Driver !== "bridge" ||
    !network.Internal ||
    attachedIds.length !== 1 ||
    attachedIds[0] !== proof.containerId.toLowerCase()
  ) {
    throw new Error("PostgreSQL internal network has an unexpected container attachment");
  }
}

export function assertPostgresContainerProofUnchanged(
  expected: DisposablePostgresContainerProof,
  observed: DisposablePostgresContainerProof,
): void {
  const sameAddresses = expected.containerAddresses.length === observed.containerAddresses.length &&
    expected.containerAddresses.every((address) => observed.containerAddresses.includes(address));
  if (
    expected.containerId !== observed.containerId ||
    expected.runId !== observed.runId ||
    expected.volumeName !== observed.volumeName ||
    expected.networkId !== observed.networkId ||
    expected.networkName !== observed.networkName ||
    expected.networkAlias !== observed.networkAlias ||
    expected.clusterIdentity !== observed.clusterIdentity ||
    expected.dataDirectory !== observed.dataDirectory ||
    expected.imageDigest !== observed.imageDigest ||
    expected.databasePort !== observed.databasePort ||
    !sameAddresses
  ) {
    throw new Error("PostgreSQL container identity changed after host-side attestation");
  }
}

export function assertApprovedPostgresRunnerImage(image: DockerImageInspection): void {
  const acceptedRepoDigests = new Set([
    APPROVED_POSTGRES_RUNNER_IMAGE,
    `node@sha256:${APPROVED_POSTGRES_RUNNER_IMAGE_DIGEST}`,
  ]);
  if (
    image.Os !== "linux" ||
    image.Architecture !== "amd64" ||
    !image.Id ||
    !/^sha256:[a-f0-9]{64}$/.test(image.Id) ||
    !image.RepoDigests ||
    image.RepoDigests.length !== 1 ||
    !acceptedRepoDigests.has(image.RepoDigests[0] ?? "") ||
    !hasExactArguments(image.Config.Entrypoint, ["docker-entrypoint.sh"]) ||
    !hasExactArguments(image.Config.Cmd, ["node"])
  ) {
    throw new Error("PostgreSQL runner image must be the pinned official Node linux/amd64 image");
  }
}

export function assertDisposablePostgresRunner(
  container: DockerContainerInspection,
  image: DockerImageInspection,
  network: DockerNetworkInspection,
  expected: DisposablePostgresRunnerExpectation,
): void {
  const canonicalRunnerImage = APPROVED_POSTGRES_RUNNER_IMAGE;
  const env = container.Config.Env ?? [];
  const mountedTargets = (container.Mounts ?? []).map((mount) => mount.Destination);
  const hostMounts = container.HostConfig.Mounts ?? [];
  const runtimeMounts = container.Mounts ?? [];
  const runtimeBindMounts = runtimeMounts.filter((mount) => mount.Type === "bind");
  const runtimeTmpfsMounts = runtimeMounts.filter((mount) => mount.Type === "tmpfs");
  const tmpfsOptions = container.HostConfig.Tmpfs ?? {};
  const sourceMount = hostMounts.find((mount) => mount.Target === "/workspace");
  const dependenciesMount = hostMounts.find((mount) => mount.Target === "/workspace/node_modules");
  const secretMount = hostMounts.find((mount) => mount.Target === "/run/secrets/postgres-test.json");
  const tmpfsValue = tmpfsOptions["/tmp"] ?? "";
  const tmpfsParts = tmpfsValue.split(",");
  const expectedTmpfsParts = [
    "rw",
    "noexec",
    "nosuid",
    "nodev",
    "size=536870912",
    "mode=1777",
  ];
  const validTmpfsOptions = tmpfsParts.length === expectedTmpfsParts.length &&
    new Set(tmpfsParts).size === expectedTmpfsParts.length &&
    expectedTmpfsParts.every((option) => tmpfsParts.includes(option));
  const attachedNetworks = Object.entries(container.NetworkSettings.Networks ?? {});
  const attachedNetworkIds = new Set(attachedNetworks.map(([, value]) => value.NetworkID));
  const runnerLabels = container.Config.Labels;
  const expectedRunnerCommand = [
    "node",
    "/workspace/node_modules/tsx/dist/cli.mjs",
    "/workspace/scripts/postgres-test-runner.ts",
    expected.operation,
  ];

  assertPostgresRunnerHasNoDockerAccess(
    Object.fromEntries(env.map((entry) => {
      const separator = entry.indexOf("=");
      return separator < 0
        ? [entry, ""]
        : [entry.slice(0, separator), entry.slice(separator + 1)];
    })),
    mountedTargets,
    false,
  );
  assertPostgresRunnerNetwork(
    network,
    expected.networkId,
    expected.databaseContainerId,
    expected.containerId,
  );
  assertPostgresRunnerNetworkAttachments(
    container.NetworkSettings.Networks,
    expected.networkId,
  );
  assertPostgresRunnerPrivilegeBoundary(container.HostConfig);
  assertPostgresRunnerDeviceIsolation(container.HostConfig);
  assertPostgresRunnerNamespaceIsolation(container.HostConfig);
  assertApprovedPostgresRunnerImage(image);

  const safeMountKeys = new Set([
    "Type",
    "Source",
    "Target",
    "ReadOnly",
    "Consistency",
    "BindOptions",
    "VolumeOptions",
    "TmpfsOptions",
    "ClusterOptions",
  ]);
  const validSourceMount = sourceMount?.Type === "bind" &&
    sourceMount.Source === expected.sourceRoot &&
    sourceMount.ReadOnly === true &&
    isPlainReadOnlyBind(sourceMount) &&
    Object.keys(sourceMount).every((key) => safeMountKeys.has(key));
  const validDependenciesMount = dependenciesMount?.Type === "bind" &&
    dependenciesMount.Source === expected.dependenciesRoot &&
    dependenciesMount.ReadOnly === true &&
    isPlainReadOnlyBind(dependenciesMount) &&
    Object.keys(dependenciesMount).every((key) => safeMountKeys.has(key));
  const validSecretMount = secretMount?.Type === "bind" &&
    secretMount.Source === expected.secretFileSource &&
    secretMount.ReadOnly === true &&
    isPlainReadOnlyBind(secretMount) &&
    Object.keys(secretMount).every((key) => safeMountKeys.has(key));
  const validRuntimeMounts = runtimeBindMounts.length === 3 &&
    runtimeTmpfsMounts.length <= 2 &&
    runtimeMounts.every((mount) => {
      if (mount.Type === "bind") {
        return (mount.Source === expected.sourceRoot && mount.Destination === "/workspace" ||
          mount.Source === expected.dependenciesRoot && mount.Destination === "/workspace/node_modules" ||
          mount.Source === expected.secretFileSource &&
            mount.Destination === "/run/secrets/postgres-test.json") &&
          mount.RW === false;
      }
      return mount.Type === "tmpfs" &&
        (mount.Destination === "/tmp" || mount.Destination === "/dev/shm");
    });
  const actualEnvironment = new Map(env.map((entry) => {
    const separator = entry.indexOf("=");
    return [separator < 0 ? entry : entry.slice(0, separator), separator < 0 ? "" : entry.slice(separator + 1)];
  }));
  const expectedEnvironment = new Map([
    ["NODE_ENV", "test"],
    ["HOME", "/tmp"],
    ["TMPDIR", "/tmp"],
    ["npm_config_cache", "/tmp/npm-cache"],
    ["CYBERCONNECT_POSTGRES_RUNNER_SECRET_FILE", "/run/secrets/postgres-test.json"],
  ]);
  const imageEnvironment = new Map((image.Config.Env ?? []).map((entry) => {
    const separator = entry.indexOf("=");
    return [separator < 0 ? entry : entry.slice(0, separator), separator < 0 ? "" : entry.slice(separator + 1)];
  }));
  expectedEnvironment.forEach((value, name) => imageEnvironment.set(name, value));
  const safeEnv = actualEnvironment.size === env.length &&
    actualEnvironment.size === imageEnvironment.size &&
    Array.from(imageEnvironment.entries()).every(([name, value]) => actualEnvironment.get(name) === value);
  if (
    container.Id.toLowerCase() !== expected.containerId.toLowerCase() ||
    container.Config.Image !== canonicalRunnerImage ||
    !/^sha256:[a-f0-9]{64}$/.test(container.Image) ||
    image.Id !== container.Image ||
    !hasExactArguments(container.Config.Entrypoint, ["docker-entrypoint.sh"]) ||
    !hasExactArguments(container.Config.Cmd, expectedRunnerCommand) ||
    container.Config.User !== "1000:1000" ||
    container.Config.WorkingDir !== "/workspace" ||
    !safeEnv ||
    hostMounts.length !== 3 ||
    !validSourceMount ||
    !validDependenciesMount ||
    !validSecretMount ||
    !validRuntimeMounts ||
    Object.keys(tmpfsOptions).length !== 1 ||
    container.HostConfig.ShmSize !== 64 * 1024 * 1024 ||
    !validTmpfsOptions ||
    (container.HostConfig.Binds?.length ?? 0) !== 0 ||
    container.HostConfig.ReadonlyRootfs !== true ||
    !hasExactArguments(container.HostConfig.SecurityOpt ?? null, ["no-new-privileges:true"]) ||
    !container.HostConfig.PidsLimit ||
    container.HostConfig.PidsLimit > 128 ||
    !container.HostConfig.Memory ||
    container.HostConfig.Memory > 2 * 1024 * 1024 * 1024 ||
    !container.HostConfig.NanoCpus ||
    container.HostConfig.NanoCpus > 2_000_000_000 ||
    (container.HostConfig.Dns?.length ?? 0) !== 0 ||
    (container.HostConfig.ExtraHosts?.length ?? 0) !== 0 ||
    (container.HostConfig.Links?.length ?? 0) !== 0 ||
    !hasNoPublishedDockerPorts(container) ||
    (container.HostConfig.NetworkMode !== expected.networkName &&
      container.HostConfig.NetworkMode !== expected.networkId) ||
    network.Name !== expected.networkName ||
    attachedNetworkIds.size !== 1 ||
    runnerLabels?.["com.cyberconnect.postgres-runner"] !== "true" ||
    runnerLabels?.["com.cyberconnect.postgres-runner.run-id"] !== expected.runId ||
    runnerLabels?.["com.cyberconnect.postgres-runner.operation"] !== expected.operation ||
    runnerLabels?.["com.cyberconnect.postgres-runner.managed-by"] !== "cyberconnect-test-orchestrator"
  ) {
    throw new Error("PostgreSQL test runner does not meet the isolated, read-only execution requirements");
  }
}

function isExpectedNoCopyVolumeMount(
  mount: DockerHostMount,
  expectedVolumeName: string,
  expectedDestination: string | undefined,
): boolean {
  const allowedMountKeys = new Set([
    "Type",
    "Source",
    "Target",
    "ReadOnly",
    "Consistency",
    "BindOptions",
    "VolumeOptions",
    "TmpfsOptions",
    "ClusterOptions",
  ]);
  const volumeOptions = mount.VolumeOptions;
  const safeVolumeOptions = volumeOptions &&
    volumeOptions.NoCopy === true &&
    Object.entries(volumeOptions).every(([key, value]) =>
      key === "NoCopy" ? value === true
        : key === "Labels" || key === "DriverConfig" ? value === null
        : false
    );

  return mount.Type === "volume" &&
    mount.Source === expectedVolumeName &&
    mount.Target === expectedDestination &&
    mount.ReadOnly !== true &&
    (mount.Consistency === undefined || mount.Consistency === "") &&
    (mount.BindOptions === undefined || mount.BindOptions === null) &&
    (mount.TmpfsOptions === undefined || mount.TmpfsOptions === null) &&
    (mount.ClusterOptions === undefined || mount.ClusterOptions === null) &&
    Object.keys(mount).every((key) => allowedMountKeys.has(key)) &&
    Boolean(safeVolumeOptions);
}

export function assertDisposablePostgresContainer(
  target: DisposablePostgresTarget,
  requestedContainerId: string,
  runId: string,
  container: DockerContainerInspection,
  image: DockerImageInspection,
  network: DockerNetworkInspection,
  volumes: DockerVolumeInspection[],
  attachedContainerIds: string[],
): DisposablePostgresContainerProof {
  return assertPostgresContainerState(
    target,
    requestedContainerId,
    runId,
    container,
    image,
    network,
    volumes,
    attachedContainerIds,
    "running",
  );
}

export function assertCreatedDisposablePostgresContainer(
  target: DisposablePostgresTarget,
  requestedContainerId: string,
  runId: string,
  container: DockerContainerInspection,
  image: DockerImageInspection,
  network: DockerNetworkInspection,
  volumes: DockerVolumeInspection[],
  attachedContainerIds: string[],
): DisposablePostgresContainerProof {
  return assertPostgresContainerState(
    target,
    requestedContainerId,
    runId,
    container,
    image,
    network,
    volumes,
    attachedContainerIds,
    "stopped",
  );
}

export function assertRecoverableCreatedDisposablePostgresContainer(
  target: DisposablePostgresTarget,
  requestedContainerId: string,
  runId: string,
  container: DockerContainerInspection,
  image: DockerImageInspection,
  network: DockerNetworkInspection,
  volumes: DockerVolumeInspection[],
  attachedContainerIds: string[],
  additionalAuthorizedContainerIds: readonly string[] = [],
): DisposablePostgresContainerProof {
  return assertPostgresContainerState(
    target,
    requestedContainerId,
    runId,
    container,
    image,
    network,
    volumes,
    attachedContainerIds,
    "stopped",
    "recovery",
    additionalAuthorizedContainerIds,
  );
}

export interface DisposablePostgresContainerRequirementCheck {
  readonly code: string;
  readonly passed: boolean;
  readonly message: string;
}

export function validateDisposablePostgresContainerRequirements(
  target: DisposablePostgresTarget,
  requestedContainerId: string,
  runId: string,
  container: DockerContainerInspection,
  image: DockerImageInspection,
  expectedState: "running" | "stopped",
  nowMs: number,
  agePolicy: "normal" | "recovery" = "normal",
): DisposablePostgresContainerRequirementCheck[] {
  const checks: DisposablePostgresContainerRequirementCheck[] = [];
  const addCheck = (
    code: string,
    condition: () => boolean,
    passMessage: string,
    failMessage: string,
  ) => {
    let passed = false;
    try {
      passed = condition();
    } catch {
      passed = false;
    }
    checks.push({ code, passed, message: passed ? passMessage : failMessage });
  };

  let normalizedRunId: string | undefined;
  try {
    normalizedRunId = parseDisposableRunId(runId, "PostgreSQL test run ID");
  } catch {
    normalizedRunId = undefined;
  }
  const expectedVolumeName = normalizedRunId === undefined
    ? undefined
    : disposablePostgresVolumeName(normalizedRunId);
  const expectedDigest = APPROVED_POSTGRES_IMAGE_DIGEST;
  const canonicalImage = `docker.io/library/postgres@sha256:${expectedDigest}`;
  const approvedRepoDigest = (reference: string) =>
    reference === canonicalImage || reference === `postgres@sha256:${expectedDigest}`;
  const containerCreatedAt = Date.parse(container.Created);
  const containerAge = nowMs - containerCreatedAt;
  const recoveryLifecycleEligible = expectedState === "stopped" &&
    container.State.Running === false &&
    container.State.Status === "created" &&
    container.State.StartedAt === dockerNeverStartedTimestamp &&
    container.State.FinishedAt === dockerNeverFinishedTimestamp &&
    container.RestartCount === 0;
  const maxContainerAgeMs = agePolicy === "recovery" && recoveryLifecycleEligible
    ? maxRecoveryDisposableContainerAgeMs
    : maxDisposableContainerAgeMs;
  let imageDataDirectory: string | undefined;
  let containerDataDirectory: string | undefined;
  try {
    imageDataDirectory = parsePostgresDataDirectory(image.Config.Env, "Pinned PostgreSQL image");
  } catch {
    imageDataDirectory = undefined;
  }
  try {
    containerDataDirectory = parsePostgresDataDirectory(
      container.Config.Env,
      "Disposable PostgreSQL container",
    );
  } catch {
    containerDataDirectory = undefined;
  }

  addCheck(
    "container-id",
    () => container.Id.toLowerCase() === requestedContainerId.toLowerCase(),
    "Container ID matches the recorded identity.",
    "Container ID does not match the recorded identity.",
  );
  addCheck(
    "container-created-time",
    () => Number.isFinite(containerCreatedAt),
    "Container creation time is valid.",
    "Container creation time is invalid.",
  );
  addCheck(
    "container-age-not-future",
    () => containerAge >= -volumeContainerCreationToleranceMs,
    "Container creation time is not unexpectedly in the future.",
    "Container creation time is unexpectedly in the future.",
  );
  addCheck(
    "container-age-within-limit",
    () => containerAge <= maxContainerAgeMs,
    maxContainerAgeMs === maxRecoveryDisposableContainerAgeMs
      ? "Container age is within the 24-hour recovery limit."
      : "Container age is within the 30-minute normal limit.",
    maxContainerAgeMs === maxRecoveryDisposableContainerAgeMs
      ? "Container exceeds the 24-hour recovery age limit."
      : "Container exceeds the 30-minute normal age limit.",
  );
  if (agePolicy === "recovery") {
    addCheck(
      "recovery-never-started",
      () => recoveryLifecycleEligible,
      "Container is a never-started Docker created container eligible for recovery age policy.",
      "Container state does not qualify for the never-started recovery age policy.",
    );
  }
  addCheck(
    "container-state",
    () => container.State.Running === (expectedState === "running"),
    expectedState === "running" ? "Container is running as expected." : "Container is stopped as expected.",
    expectedState === "running" ? "Container is not running as expected." : "Container is not stopped as expected.",
  );
  addCheck(
    "container-health",
    () => container.State.Health == null || container.State.Health.Status === "healthy",
    "Container health state is acceptable.",
    "Container health state is not healthy.",
  );
  addCheck(
    "image-reference",
    () => container.Config.Image === canonicalImage,
    "Container references the pinned PostgreSQL image.",
    "Container image reference does not match the pinned PostgreSQL image.",
  );
  addCheck(
    "image-repository-digest",
    () => image.RepoDigests !== null && image.RepoDigests.length === 1 &&
      approvedRepoDigest(image.RepoDigests[0] ?? ""),
    "Image repository digest matches the approved PostgreSQL image.",
    "Image repository digest does not match the approved PostgreSQL image.",
  );
  addCheck(
    "image-id",
    () => /^sha256:[a-f0-9]{64}$/.test(container.Image),
    "Container image ID has the expected digest format.",
    "Container image ID does not have the expected digest format.",
  );
  addCheck(
    "image-entrypoint",
    () => hasExactArguments(image.Config.Entrypoint, expectedPostgresEntrypoint),
    "Pinned image entrypoint matches the approved PostgreSQL entrypoint.",
    "Pinned image entrypoint does not match the approved PostgreSQL entrypoint.",
  );
  addCheck(
    "container-entrypoint",
    () => haveSameArguments(container.Config.Entrypoint, image.Config.Entrypoint) &&
      hasExactArguments(container.Config.Entrypoint, expectedPostgresEntrypoint),
    "Container entrypoint matches the pinned image.",
    "Container entrypoint does not match the pinned image.",
  );
  addCheck(
    "image-command",
    () => hasExactArguments(image.Config.Cmd, expectedPostgresCommand),
    "Pinned image command matches the approved PostgreSQL command.",
    "Pinned image command does not match the approved PostgreSQL command.",
  );
  addCheck(
    "container-command",
    () => hasExactArguments(container.Config.Cmd, expectedPostgresCommand) &&
      container.Config.Cmd?.[0] === "postgres",
    "Container command matches the pinned image.",
    "Container command does not match the pinned image.",
  );
  addCheck(
    "container-environment",
    () => {
      assertPostgresContainerEnvironment(image.Config.Env, container.Config.Env);
      return true;
    },
    "Container environment matches approved non-secret image defaults.",
    "Container environment does not match approved image defaults.",
  );
  addCheck(
    "postgres-data-directory",
    () => imageDataDirectory !== undefined &&
      containerDataDirectory !== undefined &&
      containerDataDirectory === imageDataDirectory,
    "PostgreSQL data directory matches the pinned image.",
    "PostgreSQL data directory is invalid or does not match the pinned image.",
  );
  addCheck(
    "label-disposable",
    () => container.Config.Labels?.["com.cyberconnect.disposable-postgres"] === "true",
    "Disposable ownership label is present.",
    "Disposable ownership label is missing or incorrect.",
  );
  addCheck(
    "label-run-id",
    () => normalizedRunId !== undefined &&
      container.Config.Labels?.[`${volumeLabelPrefix}.run-id`] === normalizedRunId,
    "Run ownership label matches the manifest.",
    "Run ownership label does not match the manifest.",
  );
  addCheck(
    "label-volume-name",
    () => expectedVolumeName !== undefined &&
      container.Config.Labels?.[`${volumeLabelPrefix}.volume-name`] === expectedVolumeName,
    "Volume ownership label matches the manifest.",
    "Volume ownership label does not match the manifest.",
  );
  addCheck(
    "label-network-alias",
    () => container.Config.Labels?.[`${volumeLabelPrefix}.network-alias`] === target.hostname,
    "Network alias ownership label matches the target.",
    "Network alias ownership label does not match the target.",
  );
  addCheck(
    "label-managed-by",
    () => container.Config.Labels?.[`${volumeLabelPrefix}.managed-by`] ===
      "cyberconnect-test-provisioner",
    "Managed-by ownership label is correct.",
    "Managed-by ownership label is missing or incorrect.",
  );
  addCheck(
    "privileged",
    () => container.HostConfig.Privileged === false,
    "Container is not privileged.",
    "Container must not run privileged.",
  );
  addCheck(
    "capabilities",
    () => (container.HostConfig.CapAdd?.length ?? 0) === 0,
    "No additional Linux capabilities are configured.",
    "Container requests additional Linux capabilities.",
  );
  addCheck(
    "devices",
    () => {
      assertPostgresContainerDeviceIsolation(container.HostConfig);
      return true;
    },
    "No devices or device allocations are configured.",
    "Container device isolation requirements are not met.",
  );
  addCheck(
    "namespaces",
    () => {
      assertPostgresContainerNamespaceIsolation(container.HostConfig);
      return true;
    },
    "Container uses private/default PID, IPC and UTS namespaces.",
    "Container namespace isolation requirements are not met.",
  );
  addCheck(
    "host-bind-mounts",
    () => (container.HostConfig.Binds?.length ?? 0) === 0,
    "No host bind mounts are configured.",
    "Container has an unexpected host bind mount.",
  );
  addCheck(
    "host-network-mode",
    () => container.HostConfig.NetworkMode !== "host",
    "Container does not use host networking.",
    "Container must not use host networking.",
  );
  addCheck(
    "restart-policy",
    () => container.HostConfig.RestartPolicy.Name === "no",
    "Container restart policy is disabled.",
    "Container restart policy must be disabled.",
  );

  return checks;
}

function assertPostgresContainerState(
  target: DisposablePostgresTarget,
  requestedContainerId: string,
  runId: string,
  container: DockerContainerInspection,
  image: DockerImageInspection,
  network: DockerNetworkInspection,
  volumes: DockerVolumeInspection[],
  attachedContainerIds: string[],
  expectedState: "running" | "stopped",
  agePolicy: "normal" | "recovery" = "normal",
  additionalAuthorizedContainerIds: readonly string[] = [],
): DisposablePostgresContainerProof {
  const normalizedRunId = parseDisposableRunId(runId, "PostgreSQL test run ID");
  const expectedVolumeName = disposablePostgresVolumeName(normalizedRunId);
  const digest = APPROVED_POSTGRES_IMAGE_DIGEST;
  const containerId = container.Id.toLowerCase();
  const expectedAttachedContainerIds = [
    containerId,
    ...additionalAuthorizedContainerIds.map((id) => id.toLowerCase()),
  ];
  const normalizedAttachedContainerIds = attachedContainerIds.map((id) =>
    typeof id === "string" ? id.toLowerCase() : ""
  );
  const exactAuthorizedVolumeAttachments =
    expectedAttachedContainerIds.every((id) => /^[a-f0-9]{64}$/.test(id)) &&
    new Set(expectedAttachedContainerIds).size === expectedAttachedContainerIds.length &&
    normalizedAttachedContainerIds.length === expectedAttachedContainerIds.length &&
    new Set(normalizedAttachedContainerIds).size === normalizedAttachedContainerIds.length &&
    expectedAttachedContainerIds.every((id) => normalizedAttachedContainerIds.includes(id));
  const containerCreatedAt = Date.parse(container.Created);
  const imageDataDirectory = parsePostgresDataDirectory(image.Config.Env, "Pinned PostgreSQL image");
  const containerDataDirectory = parsePostgresDataDirectory(
    container.Config.Env,
    "Disposable PostgreSQL container",
  );
  assertPostgresContainerEnvironment(image.Config.Env, container.Config.Env);
  assertPostgresContainerDeviceIsolation(container.HostConfig);
  assertPostgresContainerNamespaceIsolation(container.HostConfig);
  const requirementChecks = validateDisposablePostgresContainerRequirements(
    target,
    requestedContainerId,
    runId,
    container,
    image,
    expectedState,
    Date.now(),
    agePolicy,
  );
  const checksWithAggregateFailure = requirementChecks.filter((check) =>
    check.code !== "container-environment" &&
    check.code !== "postgres-data-directory" &&
    check.code !== "devices" &&
    check.code !== "namespaces"
  );
  if (checksWithAggregateFailure.some((check) => !check.passed)) {
    throw new Error("PostgreSQL container does not meet the disposable-instance requirements");
  }
  if (containerDataDirectory !== imageDataDirectory) {
    throw new Error("PostgreSQL container data directory does not match the pinned image");
  }

  const networkEntries = Object.entries(container.NetworkSettings.Networks ?? {});
  const networks = networkEntries.map(([, entry]) => entry);
  const networkEntryName = networkEntries[0]?.[0];
  const networkAttachment = networks[0];
  const networkAliases = networkAttachment?.Aliases ?? [];
  const attachedNetworkContainerIds = Object.keys(network.Containers ?? [])
    .map((id) => id.toLowerCase());
  const networkMembershipIsValid = expectedState === "running"
    ? attachedNetworkContainerIds.length === 1 &&
      attachedNetworkContainerIds[0] === containerId
    : attachedNetworkContainerIds.length === 0;
  const endpointIsValid = expectedState === "running"
    ? /^([a-f0-9]{64})$/i.test(networkAttachment?.EndpointID ?? "") &&
      isIPv4(networkAttachment?.IPAddress ?? "")
    : networkAttachment?.EndpointID === "" && networkAttachment.IPAddress === "";
  const networkIdIsValid = expectedState === "running"
    ? networkAttachment?.NetworkID === network.Id
    : networkAttachment?.NetworkID === "";
  const networkHasNoIpv6 = networks.every((entry) =>
    !entry.IPv6Address &&
    !entry.IPv6Gateway &&
    !entry.GlobalIPv6Address &&
    (entry.GlobalIPv6PrefixLen === undefined || entry.GlobalIPv6PrefixLen === 0)
  );
  const createdEndpointHasNoAddress = expectedState === "running" ||
    networkAttachment?.Gateway === undefined || networkAttachment.Gateway === "";
  const createdEndpointHasNoPrefix = expectedState === "running" ||
    networkAttachment?.IPPrefixLen === undefined || networkAttachment.IPPrefixLen === 0;
  const createdEndpointHasNoMacAddress = expectedState === "running" ||
    !networkAttachment?.MacAddress;
  if (
    networks.length !== 1 ||
    networkEntryName !== network.Name ||
    !networkIdIsValid ||
    !endpointIsValid ||
    !networkHasNoIpv6 ||
    !createdEndpointHasNoAddress ||
    !createdEndpointHasNoPrefix ||
    !createdEndpointHasNoMacAddress ||
    !networkAliases.includes(target.hostname) ||
    (expectedState === "stopped"
      ? container.HostConfig.NetworkMode !== network.Name
      : container.HostConfig.NetworkMode !== network.Name &&
        container.HostConfig.NetworkMode !== network.Id) ||
    network.Driver !== "bridge" ||
    network.Scope !== "local" ||
    !network.Internal ||
    !networkMembershipIsValid
  ) {
    throw new Error("PostgreSQL container must be alone on an internal Docker network");
  }

  const containsDataDirectory = (mountPath: string) => {
    const normalizedMountPath = posixPath.normalize(mountPath);
    const relative = posixPath.relative(normalizedMountPath, containerDataDirectory);
    return relative === "" || (
      relative !== ".." &&
      !relative.startsWith(`..${posixPath.sep}`) &&
      !posixPath.isAbsolute(relative)
    );
  };
  const volumePaths = new Set(Object.keys(image.Config.Volumes ?? {}));
  const mounts = container.Mounts ?? [];
  const hostMounts = container.HostConfig.Mounts ?? [];
  const mountNames = new Set(
    mounts.filter((mount) => mount.Type === "volume").map((mount) => mount.Name),
  );
  const dataDirectoryMounts = mounts.filter((mount) => containsDataDirectory(mount.Destination));
  if (
    volumePaths.size === 0 ||
    hostMounts.length !== 1 ||
    mounts.length !== volumePaths.size ||
    volumes.length !== mounts.length ||
    new Set(volumes.map((volume) => volume.Name)).size !== mounts.length ||
    mounts.some((mount) =>
      mount.Type !== "volume" ||
      !volumePaths.has(mount.Destination) ||
      mount.Name !== expectedVolumeName ||
      !mount.RW
    ) ||
    dataDirectoryMounts.length !== 1 ||
    hostMounts.some((mount) => !isExpectedNoCopyVolumeMount(
      mount,
      expectedVolumeName,
      dataDirectoryMounts[0]?.Destination,
    )) ||
    volumes.some((volume) => {
      const createdAt = Date.parse(volume.CreatedAt);
      const expectedLabels = {
        [volumeLabelPrefix]: "true",
        [`${volumeLabelPrefix}.run-id`]: normalizedRunId,
        [`${volumeLabelPrefix}.purpose`]: "postgres-data",
        [`${volumeLabelPrefix}.managed-by`]: "cyberconnect-test-provisioner",
      };
      return !mountNames.has(volume.Name) ||
        volume.Name !== expectedVolumeName ||
        volume.Driver !== "local" ||
        volume.Scope !== "local" ||
        !volume.Labels ||
        Object.entries(expectedLabels).some(([key, value]) => volume.Labels?.[key] !== value) ||
        Object.keys(volume.Labels).length !== Object.keys(expectedLabels).length ||
        Object.keys(volume.Options ?? {}).length > 0 ||
        !Number.isFinite(createdAt) ||
        createdAt > containerCreatedAt ||
        containerCreatedAt - createdAt > volumeContainerCreationToleranceMs;
    }) ||
    !exactAuthorizedVolumeAttachments
  ) {
    throw new Error("PostgreSQL data volume must be fresh, run-owned, and exclusively attached");
  }

  if (!hasNoPublishedDockerPorts(container)) {
    throw new Error("PostgreSQL container must not publish host ports");
  }

  const containerAddresses = networks
    .map((entry) => entry.IPAddress)
    .filter((address) => address.length > 0);
  if (expectedState === "running" && containerAddresses.length === 0) {
    throw new Error("PostgreSQL container has no verifiable internal address");
  }
  if (!digest) {
    throw new Error("PostgreSQL container image is not pinned to a verified digest");
  }

  return {
    containerId,
    runId: normalizedRunId,
    volumeName: expectedVolumeName,
    networkId: network.Id,
    networkName: network.Name,
    networkAlias: target.hostname,
    dataDirectory: containerDataDirectory,
    imageDigest: digest,
    containerAddresses,
    databasePort: 5432,
  };
}

export function inspectDisposablePostgresContainer(
  target: DisposablePostgresTarget,
  containerId: string,
  runId: string,
): DisposablePostgresContainerProof {
  const dockerContext = dockerJson<DockerContextInspection>([
    "context",
    "inspect",
    "--format",
    "{{json .}}",
  ]);
  assertLocalDockerEndpoint(dockerContext.Endpoints?.docker?.Host);

  const container = dockerJson<DockerContainerInspection>([
    "inspect",
    "--type=container",
    "--format",
    "{{json .}}",
    containerId,
  ]);
  if (!container) {
    throw new Error("Disposable PostgreSQL container isolation could not be verified");
  }
  const image = dockerJson<DockerImageInspection>([
    "image",
    "inspect",
    "--format",
    "{{json .}}",
    container.Image,
  ]);
  const networkId = Object.values(container.NetworkSettings.Networks ?? {})[0]?.NetworkID;
  if (!image || !networkId) {
    throw new Error("Disposable PostgreSQL container isolation could not be verified");
  }
  const network = dockerJson<DockerNetworkInspection>([
    "network",
    "inspect",
    "--format",
    "{{json .}}",
    networkId,
  ]);
  if (!network) {
    throw new Error("Disposable PostgreSQL container isolation could not be verified");
  }
  const volumeName = disposablePostgresVolumeName(runId);
  const volumes = (container.Mounts ?? [])
    .filter((mount) => mount.Type === "volume")
    .map((mount) => dockerJson<DockerVolumeInspection>([
      "volume",
      "inspect",
      "--format",
      "{{json .}}",
      mount.Name,
    ]));
  const attachedContainerIds = listContainersUsingVolume(volumeName);
  const proof = assertDisposablePostgresContainer(
    target,
    containerId,
    runId,
    container,
    image,
    network,
    volumes,
    attachedContainerIds,
  );
  proof.clusterIdentity = inspectPostgresClusterIdentity(proof.containerId, proof.dataDirectory);
  assertDisposablePostgresVolumeExclusive(proof);
  return proof;
}

export function assertDisposablePostgresVolumeExclusive(
  proof: DisposablePostgresContainerProof,
): void {
  const dockerContext = dockerJson<DockerContextInspection>([
    "context",
    "inspect",
    "--format",
    "{{json .}}",
  ]);
  assertLocalDockerEndpoint(dockerContext.Endpoints?.docker?.Host);
  const attachedContainerIds = listContainersUsingVolume(proof.volumeName);
  if (
    attachedContainerIds.length !== 1 ||
    attachedContainerIds[0] !== proof.containerId
  ) {
    throw new Error("PostgreSQL data volume is attached to an unexpected container");
  }
}

export function assertEmptyPostgresCatalog(inventory: PostgresCatalogInventory): void {
  const unexpectedCategories = Object.entries(inventory)
    .filter(([category]) => category !== "publicSchemaPresent")
    .filter(([, objects]) => Array.isArray(objects) && objects.length > 0)
    .map(([category]) => category);
  if (!inventory.publicSchemaPresent) unexpectedCategories.unshift("publicSchemaMissing");
  if (unexpectedCategories.length > 0) {
    throw new Error(
      `PostgreSQL test database contains unexpected catalog objects: ${unexpectedCategories.join(", ")}`,
    );
  }
}

export function collectApplicablePostgresRoleDatabaseSettings(
  settings: PostgresRoleDatabaseSetting[],
  databaseOid: string,
  roleOid: string,
): string[] {
  if (!isValidPostgresCatalogOid(databaseOid) ||
      databaseOid === "0" ||
      !isValidPostgresCatalogOid(roleOid) ||
      roleOid === "0") {
    throw new Error("PostgreSQL database and authenticated role OIDs could not be verified");
  }
  if (settings.some((setting) =>
    !isValidPostgresCatalogOid(setting.setdatabase) ||
    !isValidPostgresCatalogOid(setting.setrole)
  )) {
    throw new Error("PostgreSQL role/database settings inventory is incomplete");
  }
  return settings
    .filter((setting) =>
      (setting.setdatabase === "0" || setting.setdatabase === databaseOid) &&
      (setting.setrole === "0" || setting.setrole === roleOid)
    )
    .map((setting) => `database=${setting.setdatabase},role=${setting.setrole}`);
}

export function assertPostgresDatabaseIdentity(
  target: DisposablePostgresTarget,
  containerProof: DisposablePostgresContainerProof,
  identity: PostgresDatabaseIdentity,
): VerifiedPostgresDatabase {
  const credentialExpiry = identity.credential_expiry?.getTime() ?? Number.NaN;
  if (
    !isValidPostgresClusterIdentity(containerProof.clusterIdentity) ||
    !isValidPostgresCatalogOid(identity.database_oid) ||
    identity.database_oid === "0" ||
    !isValidPostgresCatalogOid(identity.authenticated_role_oid) ||
    identity.authenticated_role_oid === "0" ||
    identity.database_name !== target.databaseName ||
    identity.connected_role !== target.username ||
    identity.authenticated_role !== target.username ||
    identity.data_directory !== containerProof.dataDirectory ||
    !containerProof.containerAddresses.includes(identity.server_address) ||
    Number(identity.server_port) !== containerProof.databasePort ||
    Math.floor(identity.server_version_num / 10000) !== 18 ||
    identity.is_database_owner !== true ||
    identity.can_login !== true ||
    identity.is_superuser !== false ||
    identity.can_create_database !== false ||
    identity.can_create_role !== false ||
    identity.can_replicate !== false ||
    identity.bypasses_rls !== false ||
    Number(identity.inherited_role_count) !== 0 ||
    Number(identity.other_owned_database_count) !== 0 ||
    !Number.isFinite(credentialExpiry) ||
    credentialExpiry <= Date.now()
  ) {
    throw new Error("PostgreSQL instance identity or test-only role privileges are unsafe");
  }

  return {
    containerId: containerProof.containerId,
    runId: containerProof.runId,
    volumeName: containerProof.volumeName,
    networkId: containerProof.networkId,
    clusterIdentity: containerProof.clusterIdentity,
    targetHostname: target.hostname,
    targetPort: target.port,
    databaseName: target.databaseName,
    databaseOid: String(identity.database_oid),
    serverAddress: identity.server_address,
    serverPort: Number(identity.server_port),
  };
}

export async function preflightDisposablePostgresTargets(
  integration: DisposablePostgresPreflightTarget,
  rehearsal: DisposablePostgresPreflightTarget,
  runDatabasePreflight: (
    target: DisposablePostgresTarget,
    proof: DisposablePostgresContainerProof,
    requireEmpty: boolean,
  ) => Promise<VerifiedPostgresDatabase>,
  options: { integrationRequireEmpty?: boolean; rehearsalRequireEmpty?: boolean } = {},
  inspectTarget: (
    target: DisposablePostgresTarget,
    containerId: string,
    runId: string,
  ) => DisposablePostgresContainerProof = inspectDisposablePostgresContainer,
): Promise<{
  integrationProof: DisposablePostgresContainerProof;
  rehearsalProof: DisposablePostgresContainerProof;
  integrationIdentity: VerifiedPostgresDatabase;
  rehearsalIdentity: VerifiedPostgresDatabase;
}> {
  assertDifferentDisposableDatabases(integration.target, rehearsal.target);
  if (
    integration.containerId === rehearsal.containerId ||
    integration.runId === rehearsal.runId ||
    integration.target.hostname === rehearsal.target.hostname &&
      integration.target.port === rehearsal.target.port
  ) {
    throw new Error("PostgreSQL preflight targets must use distinct containers, run IDs, and endpoints");
  }

  const integrationProof = inspectTarget(
    integration.target,
    integration.containerId,
    integration.runId,
  );
  const rehearsalProof = inspectTarget(
    rehearsal.target,
    rehearsal.containerId,
    rehearsal.runId,
  );
  if (
    integration.expectedClusterIdentity !== undefined &&
      integration.expectedClusterIdentity !== integrationProof.clusterIdentity ||
    rehearsal.expectedClusterIdentity !== undefined &&
      rehearsal.expectedClusterIdentity !== rehearsalProof.clusterIdentity
  ) {
    throw new Error("PostgreSQL cluster identity does not match provisioned bootstrap state");
  }
  if (
    integrationProof.containerId === rehearsalProof.containerId ||
    integrationProof.runId === rehearsalProof.runId ||
    integrationProof.volumeName === rehearsalProof.volumeName ||
    integrationProof.networkId === rehearsalProof.networkId
  ) {
    throw new Error("PostgreSQL preflight targets share a container, volume, network, or run ID");
  }

  const integrationIdentity = await runDatabasePreflight(
    integration.target,
    integrationProof,
    options.integrationRequireEmpty ?? true,
  );
  const rehearsalIdentity = await runDatabasePreflight(
    rehearsal.target,
    rehearsalProof,
    options.rehearsalRequireEmpty ?? true,
  );
  assertDifferentVerifiedDatabases(integrationIdentity, rehearsalIdentity);
  return {
    integrationProof,
    rehearsalProof,
    integrationIdentity,
    rehearsalIdentity,
  };
}

export function assertPostgresDatabaseAccessBoundary(
  target: DisposablePostgresTarget,
  targetDatabaseOid: string,
  databases: PostgresDatabaseAccess[],
): void {
  // Match initdb's built-in database OIDs and metadata, not names alone.
  const builtInDatabases = new Map([
    ["1", { name: "template1", isTemplate: true, allowsConnections: true }],
    ["4", { name: "template0", isTemplate: true, allowsConnections: false }],
    ["5", { name: "postgres", isTemplate: false, allowsConnections: true }],
  ]);
  const targetDatabases = databases.filter((database) => database.database_oid === targetDatabaseOid);
  if (
    targetDatabases.length !== 1 ||
    targetDatabases[0]?.database_name !== target.databaseName ||
    targetDatabases[0]?.is_template !== false ||
    targetDatabases[0]?.allows_connections !== true ||
    targetDatabases[0]?.can_connect !== true
  ) {
    throw new Error("PostgreSQL test role cannot be verified as the target database owner");
  }

  const otherDatabases = databases.filter((database) => database.database_oid !== targetDatabaseOid);
  if (otherDatabases.length !== builtInDatabases.size) {
    throw new Error("Disposable PostgreSQL instance contains unexpected application databases");
  }
  for (const database of otherDatabases) {
    const expected = builtInDatabases.get(database.database_oid);
    if (
      !expected ||
      database.database_name !== expected.name ||
      database.is_template !== expected.isTemplate ||
      database.allows_connections !== expected.allowsConnections
    ) {
      throw new Error("Disposable PostgreSQL instance contains an unexpected database identity");
    }
  }
}

const identityQuery = `
  WITH RECURSIVE inherited_roles(role_oid) AS (
    SELECT roleid
    FROM pg_auth_members
    WHERE member = (SELECT oid FROM pg_roles WHERE rolname = session_user)
    UNION
    SELECT membership.roleid
    FROM pg_auth_members AS membership
    JOIN inherited_roles AS inherited ON membership.member = inherited.role_oid
  )
  SELECT current_database() AS database_name,
         current_user AS connected_role,
         session_user AS authenticated_role,
         role_catalog.oid::text AS authenticated_role_oid,
         inet_server_addr()::text AS server_address,
         inet_server_port() AS server_port,
         current_setting('data_directory') AS data_directory,
         current_setting('server_version_num')::integer AS server_version_num,
         db_catalog.oid::text AS database_oid,
         db_catalog.datdba = role_catalog.oid AS is_database_owner,
         role_catalog.rolcanlogin AS can_login,
         role_catalog.rolsuper AS is_superuser,
         role_catalog.rolcreatedb AS can_create_database,
         role_catalog.rolcreaterole AS can_create_role,
         role_catalog.rolreplication AS can_replicate,
         role_catalog.rolbypassrls AS bypasses_rls,
         role_catalog.rolvaliduntil AS credential_expiry,
         (SELECT count(*)::integer FROM inherited_roles) AS inherited_role_count,
         (SELECT count(*)::integer
            FROM pg_database AS other_database
           WHERE other_database.datname <> current_database()
             AND other_database.datdba = role_catalog.oid
         ) AS other_owned_database_count
    FROM pg_database AS db_catalog
    JOIN pg_roles AS role_catalog ON role_catalog.rolname = session_user
   WHERE db_catalog.datname = current_database()
`;

const databaseAccessQuery = `
  SELECT oid::text AS database_oid,
         datname AS database_name,
         datistemplate AS is_template,
         datallowconn AS allows_connections,
         has_database_privilege(session_user, oid, 'CONNECT') AS can_connect
    FROM pg_database
   ORDER BY oid
`;

const inventoryQuery = `
  SELECT
    EXISTS(SELECT 1 FROM pg_namespace WHERE nspname = 'public') AS "publicSchemaPresent",
    ARRAY(
      SELECT nspname
        FROM pg_namespace
       WHERE nspname NOT IN ('public', 'pg_catalog', 'information_schema', 'pg_toast')
         AND nspname !~ '^pg_temp_[0-9]+$'
         AND nspname !~ '^pg_toast_temp_[0-9]+$'
       ORDER BY nspname
    ) AS "unexpectedSchemas",
    ARRAY(
      SELECT format('%I.%I', namespace.nspname, relation.relname)
        FROM pg_class AS relation
        JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
       WHERE namespace.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
         AND namespace.nspname !~ '^pg_temp_[0-9]+$'
         AND namespace.nspname !~ '^pg_toast_temp_[0-9]+$'
       ORDER BY namespace.nspname, relation.relname
    ) AS relations,
    ARRAY(
      SELECT format('%I.%I', namespace.nspname, procedure.proname)
        FROM pg_proc AS procedure
        JOIN pg_namespace AS namespace ON namespace.oid = procedure.pronamespace
       WHERE namespace.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
         AND namespace.nspname !~ '^pg_temp_[0-9]+$'
         AND namespace.nspname !~ '^pg_toast_temp_[0-9]+$'
       ORDER BY namespace.nspname, procedure.proname
    ) AS routines,
    ARRAY(
      SELECT format('%I.%I', namespace.nspname, type.typname)
        FROM pg_type AS type
        JOIN pg_namespace AS namespace ON namespace.oid = type.typnamespace
       WHERE namespace.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
         AND namespace.nspname !~ '^pg_temp_[0-9]+$'
         AND namespace.nspname !~ '^pg_toast_temp_[0-9]+$'
       ORDER BY namespace.nspname, type.typname
    ) AS types,
    ARRAY(
      SELECT extension.extname
        FROM pg_extension AS extension
        JOIN pg_namespace AS namespace ON namespace.oid = extension.extnamespace
       WHERE namespace.nspname NOT IN ('pg_catalog', 'information_schema')
       ORDER BY extension.extname
    ) AS extensions,
    ARRAY(
      SELECT format('%I.%I', namespace.nspname, operator.oprname)
        FROM pg_operator AS operator
        JOIN pg_namespace AS namespace ON namespace.oid = operator.oprnamespace
       WHERE namespace.nspname NOT IN ('pg_catalog', 'information_schema')
       ORDER BY namespace.nspname, operator.oprname
    ) AS operators,
    ARRAY(
      SELECT format('%I.%I', namespace.nspname, access_object.name)
        FROM (
          SELECT opcnamespace AS namespace_oid, opcname AS name FROM pg_opclass
          UNION ALL
          SELECT opfnamespace, opfname FROM pg_opfamily
        ) AS access_object
        JOIN pg_namespace AS namespace ON namespace.oid = access_object.namespace_oid
       WHERE namespace.nspname NOT IN ('pg_catalog', 'information_schema')
       ORDER BY namespace.nspname, access_object.name
    ) AS "accessMethods",
    ARRAY(
      SELECT format('%I.%I', namespace.nspname, search_object.name)
        FROM (
          SELECT cfgnamespace AS namespace_oid, cfgname AS name FROM pg_ts_config
          UNION ALL
          SELECT dictnamespace, dictname FROM pg_ts_dict
          UNION ALL
          SELECT prsnamespace, prsname FROM pg_ts_parser
          UNION ALL
          SELECT tmplnamespace, tmplname FROM pg_ts_template
        ) AS search_object
        JOIN pg_namespace AS namespace ON namespace.oid = search_object.namespace_oid
       WHERE namespace.nspname NOT IN ('pg_catalog', 'information_schema')
       ORDER BY namespace.nspname, search_object.name
    ) AS "textSearchObjects",
    ARRAY(
      SELECT format('%I.%I', namespace.nspname, named_object.name)
        FROM (
          SELECT collnamespace AS namespace_oid, collname AS name FROM pg_collation
          UNION ALL
          SELECT connamespace, conname FROM pg_conversion
        ) AS named_object
        JOIN pg_namespace AS namespace ON namespace.oid = named_object.namespace_oid
       WHERE namespace.nspname NOT IN ('pg_catalog', 'information_schema')
       ORDER BY namespace.nspname, named_object.name
    ) AS "collationsAndConversions",
    ARRAY(
      SELECT format('%I.%I', namespace.nspname, statistic.stxname)
        FROM pg_statistic_ext AS statistic
        JOIN pg_namespace AS namespace ON namespace.oid = statistic.stxnamespace
       WHERE namespace.nspname NOT IN ('pg_catalog', 'information_schema')
       ORDER BY namespace.nspname, statistic.stxname
    ) AS statistics,
    ARRAY(
      SELECT lanname
        FROM pg_language
       WHERE lanname NOT IN ('internal', 'c', 'sql', 'plpgsql')
       ORDER BY lanname
    ) AS languages,
    ARRAY(
      SELECT foreign_object.name
        FROM (
          SELECT 'wrapper:' || fdwname AS name FROM pg_foreign_data_wrapper
          UNION ALL
          SELECT 'server:' || srvname FROM pg_foreign_server
        ) AS foreign_object
       ORDER BY foreign_object.name
    ) AS "foreignObjects",
    ARRAY(SELECT evtname FROM pg_event_trigger ORDER BY evtname) AS "eventTriggers",
    ARRAY(
      SELECT format('%I.%I', COALESCE(namespace.nspname, '<database>'), acl.defaclobjtype)
        FROM pg_default_acl AS acl
        LEFT JOIN pg_namespace AS namespace ON namespace.oid = acl.defaclnamespace
       ORDER BY 1
    ) AS "defaultPrivileges",
    ARRAY(SELECT pubname FROM pg_publication ORDER BY pubname) AS publications,
    ARRAY(SELECT subname FROM pg_subscription ORDER BY subname) AS subscriptions,
    ARRAY(SELECT oid::text FROM pg_largeobject_metadata ORDER BY oid) AS "largeObjects",
    ARRAY[]::text[] AS "roleDatabaseSettings",
    ARRAY(
      SELECT format('%I.%I', namespace.nspname, relation.relname)
        FROM pg_class AS relation
        JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
       WHERE namespace.nspname = 'drizzle'
         AND relation.relname = '__drizzle_migrations'
    ) AS "migrationJournal"
`;

const roleDatabaseSettingsQuery = `
  SELECT setdatabase::text AS setdatabase,
         setrole::text AS setrole
    FROM pg_db_role_setting
   ORDER BY setdatabase, setrole
`;

export async function verifyDisposablePostgresDatabase(
  target: DisposablePostgresTarget,
  containerProof: DisposablePostgresContainerProof,
  options: { requireEmpty: boolean },
): Promise<VerifiedPostgresDatabase> {
  const pool = new Pool({
    connectionString: target.connectionString,
    connectionTimeoutMillis: 5000,
    statement_timeout: 5000,
  });

  try {
    let identity: PostgresDatabaseIdentity | undefined;
    try {
      const result = await pool.query(identityQuery);
      identity = result.rows[0] as PostgresDatabaseIdentity | undefined;
    } catch {
      throw new Error("PostgreSQL instance identity and least-privilege role could not be verified");
    }
    if (!identity) throw new Error("PostgreSQL instance identity could not be verified");
    const verifiedIdentity = assertPostgresDatabaseIdentity(target, containerProof, identity);
    let databaseAccess: PostgresDatabaseAccess[];
    try {
      const result = await pool.query(databaseAccessQuery);
      databaseAccess = result.rows as PostgresDatabaseAccess[];
    } catch {
      throw new Error("PostgreSQL database access boundaries could not be verified");
    }
    assertPostgresDatabaseAccessBoundary(
      target,
      verifiedIdentity.databaseOid,
      databaseAccess,
    );

    if (options.requireEmpty) {
      let inventory: PostgresCatalogInventory;
      try {
        const result = await pool.query(inventoryQuery);
        inventory = result.rows[0] as PostgresCatalogInventory;
      } catch {
        throw new Error("PostgreSQL catalog emptiness could not be verified");
      }
      let roleDatabaseSettings: PostgresRoleDatabaseSetting[];
      try {
        const result = await pool.query(roleDatabaseSettingsQuery);
        roleDatabaseSettings = result.rows as PostgresRoleDatabaseSetting[];
      } catch {
        throw new Error("PostgreSQL role/database settings could not be verified");
      }
      inventory.roleDatabaseSettings = collectApplicablePostgresRoleDatabaseSettings(
        roleDatabaseSettings,
        verifiedIdentity.databaseOid,
        identity.authenticated_role_oid,
      );
      assertEmptyPostgresCatalog(inventory);
    }
    return {
      ...verifiedIdentity,
    };
  } finally {
    await pool.end();
  }
}

export async function runOnlyAfterSafetyPreflight(
  preflight: () => Promise<void>,
  migration: () => Promise<number>,
): Promise<number> {
  await preflight();
  return migration();
}

export function redactPostgresSecrets(output: string, targets: DisposablePostgresTarget[]): string {
  let redacted = output;
  for (const target of targets) {
    const url = new URL(target.connectionString);
    const password = decodeURIComponent(url.password);
    redacted = redacted.replaceAll(target.connectionString, "[redacted PostgreSQL URL]");
    for (const secret of Array.from(new Set([password, encodeURIComponent(password)]))) {
      if (secret) redacted = redacted.replaceAll(secret, "[redacted]");
    }
  }
  return redacted.replace(/\bpostgres(?:ql)?:\/\/[^\s"'`]+/gi, "[redacted PostgreSQL URL]");
}

export function disposableDatabaseEnvironment(
  target: DisposablePostgresTarget,
): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH ?? "",
    HOME: process.env.HOME ?? "",
    TMPDIR: process.env.TMPDIR ?? "/tmp",
    NODE_ENV: "test",
    DATABASE_URL: target.connectionString,
    DATABASE_TARGET: "development",
    DATABASE_EXPECTED_HOST: target.hostname,
  };
}
