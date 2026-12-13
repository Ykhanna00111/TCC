import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import {
  chmodSync,
  lstatSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import {
  APPROVED_POSTGRES_IMAGE_DIGEST,
  APPROVED_POSTGRES_RUNNER_IMAGE,
  type DockerContainerInspection,
  type DockerImageInspection,
  type DockerNetworkInspection,
  type DockerVolumeInspection,
} from "../server/postgres-test-safety";
import {
  DockerCommandAdapter,
  DockerCommandError,
  BootstrapOperationError,
  ProvisioningOperationError,
  assertDistinctRunIds,
  createProvisioningPlan,
  createPostgresResources,
  bootstrapPostgresTargets,
  buildBootstrapSql,
  createProtectedSecretDirectory,
  createSecretDirectoryFactory,
  writeProtectedSecretFile,
  findResourceNameCollisions,
  makeTargetDatabaseIdentifiers,
  makePlannedPostgresTargets,
  quoteSqlIdentifier,
  quoteSqlLiteral,
  parseDockerContainerId,
  parseDockerContainerName,
  parseDockerBootstrapContainerName,
  parseDockerNetworkId,
  parseDockerNetworkName,
  parseDockerVolumeName,
  parseProvisionerRunId,
  runProvisionerCli,
  inspectDockerDaemon,
  verifyNodeRunnerImage,
  verifyPostgresImage,
  verifyImagesReadOnly,
  resumePostgresResources,
  verifyPostgresPasswordFileEntrypoint,
  verifyBootstrapContainerInspection,
  parseDatabaseInitializationVerification,
  verifyDatabaseInitialization,
  type DockerCommandExecutor,
  type DockerDaemonReport,
  type DockerProvisioningAdapter,
  type DockerBootstrapAdapter,
  type BootstrapContainerSpec,
  type BootstrapProvisioningOptions,
  type BootstrapStateManifest,
  type SecretStateManifest,
  type SecretMountInspector,
  type SecretDirectoryFactory,
  type DatabaseInitializationPlan,
  type DockerExecutionOptions,
  type DockerExecutionResult,
  parseProvisionerManifestText,
  parseBootstrapStateManifest,
  parseSecretStateManifest,
  type NonSecretProvisionerManifest,
  type ProvisionerDiagnosticReport,
  type ResourceInventory,
} from "./postgres-test-provisioner";

const postgresReference =
  `docker.io/library/postgres@sha256:${APPROVED_POSTGRES_IMAGE_DIGEST}`;
const nodeReference = APPROVED_POSTGRES_RUNNER_IMAGE;
const integrationRunId = "0b4a1f2c-7d3e-4a56-8b90-123456789abc";
const rehearsalRunId = "1b4a1f2c-7d3e-4a56-8b90-123456789abc";
const postgresEnvironment = [
  "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
  "GOSU_VERSION=1.19",
  "LANG=C.UTF-8",
  "PG_MAJOR=18",
  "PG_VERSION=18.7",
  `PGDATA=/var/lib/postgresql/18/docker`,
];

function postgresImage(
  overrides: Partial<DockerImageInspection> = {},
): DockerImageInspection {
  return {
    Id: `sha256:${"a".repeat(64)}`,
    RepoDigests: [postgresReference],
    Os: "linux",
    Architecture: "amd64",
    Config: {
      Entrypoint: ["docker-entrypoint.sh"],
      Cmd: ["postgres"],
      Env: [...postgresEnvironment],
      Volumes: { "/var/lib/postgresql": {} },
    },
    ...overrides,
  };
}

function nodeImage(
  overrides: Partial<DockerImageInspection> = {},
): DockerImageInspection {
  return {
    Id: `sha256:${"b".repeat(64)}`,
    RepoDigests: [nodeReference],
    Os: "linux",
    Architecture: "amd64",
    Config: {
      Entrypoint: ["docker-entrypoint.sh"],
      Cmd: ["node"],
      Env: [],
      Volumes: null,
    },
    ...overrides,
  };
}

const safeDaemonInfo = {
  ID: "daemon-identity-1234",
  ServerVersion: "29.0.1",
  OperatingSystem: "Ubuntu 24.04",
  OSType: "linux",
  Architecture: "x86_64",
};

const safeContext = {
  Name: "default",
  Endpoints: {
    docker: {
      Host: "unix:///var/run/docker.sock",
    },
  },
};

class FakeDockerAdapter implements DockerProvisioningAdapter {
  readonly calls: string[] = [];
  readonly mutations: string[] = [];
  readonly networkInspectionRequests: string[] = [];
  readonly containerInspectionRequests: string[] = [];
  readonly manifestSnapshots: string[] = [];
  readonly mutationIntents: Array<{ operation: string; manifest: string }> = [];
  readonly images = new Map<string, DockerImageInspection | null>([
    [postgresReference, postgresImage()],
    [nodeReference, nodeImage()],
  ]);
  readonly networks = new Map<string, DockerNetworkInspection>();
  readonly volumes = new Map<string, DockerVolumeInspection>();
  readonly containers = new Map<string, DockerContainerInspection>();
  readonly containerNames = new Map<string, DockerContainerInspection>();
  context = safeContext;
  daemon: unknown = safeDaemonInfo;
  failAt: string | undefined;
  loseResponseAt: string | undefined;
  failInspectionAt: string | undefined;
  manifestPathToObserve: string | undefined;
  afterMutation: ((operation: string) => void) | undefined;
  invalidContainerState = false;
  private nextNetworkId = 1;
  private nextContainerId = 1;
  inventory: ResourceInventory = {
    containerNames: [],
    volumeNames: [],
    networkNames: [],
  };

  async activeContext(): Promise<string> {
    this.calls.push("activeContext");
    return this.context.Name;
  }

  async inspectContext(contextName: string): Promise<unknown> {
    this.calls.push("inspectContext");
    if (contextName !== this.context.Name) {
      throw new Error("unexpected context request");
    }
    return this.context;
  }

  async inspectDaemon(): Promise<unknown> {
    this.calls.push("inspectDaemon");
    return this.daemon;
  }

  async inspectImage(reference: string): Promise<DockerImageInspection | null> {
    this.calls.push(`inspectImage:${reference}`);
    return this.images.get(reference) ?? null;
  }

  async listContainerNames(): Promise<string[]> {
    this.calls.push("listContainerNames");
    return [...new Set([...this.inventory.containerNames, ...this.containerNames.keys()])];
  }

  async listVolumeNames(): Promise<string[]> {
    this.calls.push("listVolumeNames");
    return [...new Set([...this.inventory.volumeNames, ...this.volumes.keys()])];
  }

  async listNetworkNames(): Promise<string[]> {
    this.calls.push("listNetworkNames");
    return [...new Set([...this.inventory.networkNames, ...this.networks.keys()])];
  }

  async createNetwork(target: ReturnType<typeof makePlannedPostgresTargets>[0]): Promise<string> {
    const operation = `${target.purpose}:network-create`;
    this.observeMutationIntent(operation);
    this.mutations.push(operation);
    this.fail(operation);
    const id = `c${String(this.nextNetworkId++).padStart(63, "0")}`;
    this.networks.set(target.networkName, {
      Id: id,
      Name: target.networkName,
      Created: "2026-12-12T23:53:13.899190544Z",
      Driver: "bridge",
      Scope: "local",
      Internal: true,
      Labels: { ...target.networkLabels },
      Containers: {},
    });
    this.afterMutation?.(operation);
    if (this.loseResponseAt === operation) {
      throw new DockerCommandError(1, "timeout");
    }
    return id;
  }

  async inspectNetwork(identity: string): Promise<DockerNetworkInspection> {
    this.calls.push("inspectNetwork");
    this.networkInspectionRequests.push(identity);
    this.observeManifest();
    const network = [...this.networks.values()].find((item) =>
      item.Id === identity || item.Name === identity
    );
    if (!network) throw new Error("network not found");
    if (
      this.failInspectionAt === "integration:network-attestation" &&
      network.Labels?.["com.cyberconnect.disposable-postgres.run-id"] === integrationRunId
    ) {
      throw new Error("mocked network inspection failure");
    }
    return network;
  }

  async createVolume(target: ReturnType<typeof makePlannedPostgresTargets>[0]): Promise<string> {
    const operation = `${target.purpose}:volume-create`;
    this.observeMutationIntent(operation);
    this.mutations.push(operation);
    this.fail(operation);
    this.volumes.set(target.volumeName, {
      Name: target.volumeName,
      Driver: "local",
      Scope: "local",
      CreatedAt: new Date().toISOString(),
      Labels: { ...target.volumeLabels },
      Options: {},
    });
    this.afterMutation?.(operation);
    if (this.loseResponseAt === operation) {
      throw new DockerCommandError(1, "timeout");
    }
    return target.volumeName;
  }

  async inspectVolume(name: string): Promise<DockerVolumeInspection> {
    this.calls.push("inspectVolume");
    this.observeManifest();
    const volume = this.volumes.get(name);
    if (!volume) throw new Error("volume not found");
    if (
      this.failInspectionAt === "integration:volume-attestation" &&
      volume.Labels?.["com.cyberconnect.disposable-postgres.run-id"] === integrationRunId
    ) {
      throw new Error("mocked volume inspection failure");
    }
    return volume;
  }

  async createContainer(target: ReturnType<typeof makePlannedPostgresTargets>[0]): Promise<string> {
    const operation = `${target.purpose}:container-create`;
    this.observeMutationIntent(operation);
    this.mutations.push(operation);
    this.fail(operation);
    const id = `${String.fromCharCode(96 + this.nextContainerId++)}${"a".repeat(63)}`;
    const network = this.networks.get(target.networkName);
    if (!network) throw new Error("network missing");
    const container: DockerContainerInspection = {
      Id: id,
      Image: `sha256:${"a".repeat(64)}`,
      Created: new Date().toISOString(),
      RestartCount: 0,
      State: {
        Running: this.invalidContainerState,
        Status: this.invalidContainerState ? "running" : "created",
        StartedAt: this.invalidContainerState
          ? new Date().toISOString()
          : "0001-01-01T00:00:00Z",
        FinishedAt: "0001-01-01T00:00:00Z",
      },
      Config: {
        Image: postgresReference,
        Entrypoint: ["docker-entrypoint.sh"],
        Cmd: ["postgres"],
        Env: [...postgresEnvironment],
        Labels: { ...target.containerLabels },
        Volumes: { "/var/lib/postgresql": {} },
      },
      HostConfig: {
        Binds: [],
        Mounts: [{
          Type: "volume",
          Source: target.volumeName,
          Target: "/var/lib/postgresql",
          ReadOnly: false,
          VolumeOptions: { NoCopy: true, Labels: null, DriverConfig: null },
        }],
        Devices: [],
        DeviceRequests: [],
        DeviceCgroupRules: [],
        CapAdd: [],
        CapDrop: null,
        Privileged: false,
        NetworkMode: target.networkName,
        RestartPolicy: { Name: "no" },
        PortBindings: {},
        PidMode: "",
        IpcMode: "private",
        UTSMode: "",
      },
      NetworkSettings: {
        Ports: {},
        Networks: {
          [target.networkName]: {
            NetworkID: "",
            EndpointID: "",
            IPAddress: "",
            Aliases: [target.containerName, target.networkAlias],
          },
        },
      },
      Mounts: [{
        Type: "volume",
        Name: target.volumeName,
        Source: target.volumeName,
        Destination: "/var/lib/postgresql",
        RW: true,
      }],
    };
    this.containers.set(id, container);
    this.containerNames.set(target.containerName, container);
    network.Containers = {};
    this.afterMutation?.(operation);
    if (this.loseResponseAt === operation) {
      throw new DockerCommandError(1, "timeout");
    }
    return id;
  }

  async inspectContainer(identity: string): Promise<DockerContainerInspection> {
    this.calls.push("inspectContainer");
    this.containerInspectionRequests.push(identity);
    this.observeManifest();
    const container = this.containers.get(identity) ?? this.containerNames.get(identity);
    if (!container) throw new Error("container not found");
    if (
      this.failInspectionAt === "integration:container-attestation" &&
      container.Config.Labels?.["com.cyberconnect.disposable-postgres.run-id"] === integrationRunId
    ) {
      throw new Error("mocked container inspection failure");
    }
    return container;
  }

  async listContainersUsingVolume(name: string): Promise<string[]> {
    return [...this.containers.values()]
      .filter((container) => container.Mounts.some((mount) => mount.Name === name))
      .map((container) => container.Id);
  }

  protected fail(operation: string): void {
    if (this.failAt === operation) {
      throw new Error("mocked Docker failure containing SECRET_OUTPUT");
    }
  }

  private observeManifest(): void {
    if (this.manifestPathToObserve) {
      this.manifestSnapshots.push(readFileSync(this.manifestPathToObserve, "utf8"));
    }
  }

  private observeMutationIntent(operation: string): void {
    if (this.manifestPathToObserve) {
      const manifest = readFileSync(this.manifestPathToObserve, "utf8");
      this.manifestSnapshots.push(manifest);
      this.mutationIntents.push({ operation, manifest });
    }
  }
}

const compatibleEntrypointScript = `
  file_env() {
    local var="$1"
    local fileVar="\${var}_FILE"
    local def="\${2:-}"
    if [ "\${!var:-}" ] && [ "\${!fileVar:-}" ]; then
      echo >&2 "error: both $var and $fileVar are set (but are exclusive)"
      exit 1
    fi
    local val="$def"
    if [ "\${!var:-}" ]; then
      val="\${!var}"
    elif [ "\${!fileVar:-}" ]; then
      val="$(< "\${!fileVar}")"
    fi
    export "$var"="$val"
    unset "$fileVar"
  }
  file_env 'POSTGRES_PASSWORD'
  `;

class FakeBootstrapAdapter extends FakeDockerAdapter implements DockerBootstrapAdapter {
    readonly bootstrapContainers = new Map<string, DockerContainerInspection>();
    readonly bootstrapSpecs = new Map<string, BootstrapContainerSpec>();
    readonly execCalls: string[][] = [];
    clusterIdentity = "123456789012345678";
    failExecAt: string | undefined;
    private nextBootstrapId = 1;

    async inspectEntrypointScript(reference: string): Promise<string> {
      this.calls.push("inspectEntrypointScript");
      if (reference !== postgresReference) {
        throw new Error("unexpected entrypoint script request");
      }
      return compatibleEntrypointScript;
    }

    async createBootstrapContainer(spec: BootstrapContainerSpec): Promise<string> {
      const operation = `${spec.target.purpose}:bootstrap-create`;
      this.mutations.push(operation);
      this.fail(operation);
      const id = `e${String(this.nextBootstrapId++).padStart(63, "0")}`;
      const container: DockerContainerInspection = {
        Id: id,
        Image: `sha256:${"a".repeat(64)}`,
        Created: new Date().toISOString(),
        RestartCount: 0,
        State: {
          Running: false,
          Status: "created",
          StartedAt: "0001-01-01T00:00:00Z",
          FinishedAt: "0001-01-01T00:00:00Z",
        },
        Config: {
          Image: postgresReference,
          Entrypoint: ["docker-entrypoint.sh"],
          Cmd: ["postgres"],
          Env: [
            ...postgresEnvironment,
            "POSTGRES_PASSWORD_FILE=/run/secrets/postgres/bootstrap-password",
            "POSTGRES_DB=postgres",
            "POSTGRES_INITDB_ARGS=--auth-host=scram-sha-256 --auth-local=trust",
          ],
          Labels: { ...spec.labels },
          Volumes: { "/var/lib/postgresql": {} },
        },
        HostConfig: {
          Binds: null,
          Mounts: [{
            Type: "volume",
            Source: spec.target.volumeName,
            Target: "/var/lib/postgresql",
            ReadOnly: false,
            VolumeOptions: { NoCopy: true },
          }, {
            Type: "bind",
            Source: spec.secretDirectory,
            Target: "/run/secrets/postgres",
            ReadOnly: true,
          }],
          Devices: [],
          DeviceRequests: [],
          DeviceCgroupRules: [],
          CapAdd: [],
          CapDrop: ["ALL"],
          Privileged: false,
          NetworkMode: "none",
          RestartPolicy: { Name: "no" },
          PortBindings: {},
          ReadonlyRootfs: true,
          SecurityOpt: ["no-new-privileges:true"],
          PidsLimit: 128,
          Memory: 2_147_483_648,
          NanoCpus: 2_000_000_000,
          ShmSize: 67_108_864,
          PidMode: "",
          IpcMode: "private",
          UTSMode: "",
          Tmpfs: {
            "/tmp": "rw,noexec,nosuid,nodev,size=67108864,mode=1777",
            "/var/run/postgresql":
              "rw,noexec,nosuid,nodev,size=67108864,mode=0770",
          },
        },
        NetworkSettings: {
          Ports: {},
          Networks: null,
        },
        Mounts: [{
          Type: "volume",
          Name: spec.target.volumeName,
          Source: spec.target.volumeName,
          Destination: "/var/lib/postgresql",
          RW: true,
        }, {
          Type: "bind",
          Name: "",
          Source: spec.secretDirectory,
          Destination: "/run/secrets/postgres",
          RW: false,
        }],
      };
      this.bootstrapContainers.set(id, container);
      this.bootstrapSpecs.set(id, spec);
      this.afterMutation?.(operation);
      if (this.loseResponseAt === operation) {
        throw new DockerCommandError(1, "timeout");
      }
      return id;
    }

    async inspectBootstrapContainer(
      identity: string,
    ): Promise<DockerContainerInspection> {
      const container = this.bootstrapContainers.get(identity);
      if (!container) throw new Error("bootstrap container not found");
      return container;
    }

    async startContainer(identity: string): Promise<void> {
      const bootstrapContainer = this.bootstrapContainers.get(identity);
      const isBootstrapContainer = bootstrapContainer !== undefined;
      const operation = isBootstrapContainer ? "bootstrap:start" : "final:start";
      this.mutations.push(operation);
      this.fail(operation);
      const container = bootstrapContainer ?? this.containers.get(identity);
      if (!container) throw new Error("container not found");
      container.State.Running = true;
      container.State.Status = "running";
      container.State.StartedAt = new Date().toISOString();
      container.State.FinishedAt = "0001-01-01T00:00:00Z";
      if (!isBootstrapContainer) {
        const network = this.networks.get(container.HostConfig.NetworkMode);
        const attachment = container.NetworkSettings.Networks?.[container.HostConfig.NetworkMode];
        if (!network || !attachment) throw new Error("network attachment missing");
        attachment.NetworkID = network.Id;
        attachment.EndpointID = "f".repeat(64);
        attachment.IPAddress = "172.18.0.2";
        network.Containers = { [identity]: {} };
      }
    }

    async stopContainer(identity: string): Promise<void> {
      const operation = "bootstrap:stop";
      this.mutations.push(operation);
      this.fail(operation);
      const container = this.bootstrapContainers.get(identity);
      if (!container) throw new Error("bootstrap container not found");
      container.State.Running = false;
      container.State.Status = "exited";
      container.State.FinishedAt = new Date().toISOString();
    }

    async removeContainer(identity: string): Promise<void> {
      const operation = "bootstrap:remove";
      this.mutations.push(operation);
      this.fail(operation);
      this.bootstrapContainers.delete(identity);
    }

    async execContainer(identity: string, args: readonly string[]): Promise<string> {
      this.execCalls.push([...args]);
      const command = args.join(" ");
      const operation = command.includes("current_user || ':'")
        ? "bootstrap:final-role"
        : command.includes("bootstrap.sql")
        ? "bootstrap:sql"
        : command.includes("json_build_object")
          ? "bootstrap:verify"
          : command.includes("SELECT 1;") && args.includes("postgres")
            ? "bootstrap:retire"
            : "bootstrap:exec";
      if (this.failExecAt === operation) {
        throw new Error("mocked bootstrap exec failure");
      }
      if (command.includes("bootstrap.sql")) return "";
      if (command.includes("rolpassword IS NULL")) {
        return JSON.stringify({ login: false, passwordRemoved: true });
      }
      if (command.includes("json_build_object")) {
        const role = command.match(/has_database_privilege\('([^']+)'/)?.[1];
        const database = command.match(/WHERE d\.datname='([^']+)'/)?.[1];
        if (!role || !database) throw new Error("verification query malformed");
        return JSON.stringify({
          clusterIdentity: this.clusterIdentity,
          databaseName: database,
          roleName: role,
          ownerName: role,
          roleAttributes: {
            login: true,
            superuser: false,
            createDatabase: false,
            createRole: false,
            replication: false,
            bypassRls: false,
            inherit: false,
          },
          publicConnect: false,
          roleConnect: true,
          otherDatabaseConnect: false,
          unrelatedDatabaseConnect: false,
        });
      }
      if (command.includes("current_user || ':'")) {
        const roleIndex = args.indexOf("-U");
        const databaseIndex = args.indexOf("-d");
        return `${args[roleIndex + 1]}:${args[databaseIndex + 1]}\n`;
      }
      if (command.includes("system_identifier")) {
        return `${this.clusterIdentity}\n`;
      }
      if (command.includes("SELECT 1;") && args.includes("postgres")) {
        throw new DockerCommandError(2, "command");
      }
      if (command.includes("SELECT 1;")) {
        throw new DockerCommandError(2, "command");
      }
      return "";
    }

    async waitForReady(identity: string): Promise<void> {
      this.mutations.push(identity.startsWith("e") ? "bootstrap:ready" : "final:ready");
    }
  }

  class FakeSecretMountInspector implements SecretMountInspector {
    constructor(
      private readonly target = "/dev/shm",
      private readonly filesystemType = "tmpfs",
      private readonly options = ["rw", "nosuid", "nodev"],
    ) {}

    async inspectMount(path: string) {
      if (!path.startsWith("/dev/shm/") && path !== "/dev/shm") {
        return {
          target: "/",
          filesystemType: "overlay",
          options: ["rw", "nosuid", "nodev"],
        };
      }
      return {
        target: this.target,
        filesystemType: this.filesystemType,
        options: this.options,
      };
    }
  }

  class FakeSecretDirectoryFactory implements SecretDirectoryFactory {
    readonly paths: string[] = [];
    readonly removals: string[] = [];
  constructor(
    readonly parent = "/dev/shm",
    private readonly mode = 0o700,
  ) {}

    async create(): Promise<string> {
      const path = mkdtempSync(join(this.parent, "cyberconnect-pg-secrets-"));
      chmodSync(path, this.mode);
      this.paths.push(path);
      return path;
    }

    async remove(path: string): Promise<void> {
      this.removals.push(path);
      rmSync(path, { recursive: true, force: true });
    }
}

function safeEnvironment(): NodeJS.ProcessEnv {
  return {
    PATH: "/usr/bin:/bin",
    HOME: "/home/test",
  };
}

function createStateDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), "cyberconnect-postgres-provisioner-"));
  chmodSync(directory, 0o700);
  return directory;
}

function failManifestWriteOnce(
  predicate: (manifest: NonSecretProvisionerManifest) => boolean,
) {
  let failed = false;
  return (manifest: NonSecretProvisionerManifest) => {
    if (!failed && predicate(manifest)) {
      failed = true;
      throw new Error("mocked manifest persistence failure");
    }
  };
}

function failManifestWrites(
  predicate: (manifest: NonSecretProvisionerManifest) => boolean,
  count: number,
) {
  let failures = 0;
  return (manifest: NonSecretProvisionerManifest) => {
    if (failures < count && predicate(manifest)) {
      failures += 1;
      throw new Error("mocked manifest persistence failure");
    }
  };
}

function failSecretStateWriteOnce(
  predicate: (manifest: SecretStateManifest) => boolean,
) {
  let failed = false;
  return (manifest: SecretStateManifest) => {
    if (!failed && predicate(manifest)) {
      failed = true;
      throw new Error("mocked secret-state persistence failure");
    }
  };
}

function failBootstrapStateWrites(
  predicate: (manifest: BootstrapStateManifest) => boolean,
  count: number,
) {
  let failures = 0;
  return (manifest: BootstrapStateManifest) => {
    if (failures < count && predicate(manifest)) {
      failures += 1;
      throw new Error("mocked bootstrap-state persistence failure");
    }
  };
}

function fixtureRunIds(): readonly [string, string] {
  return [integrationRunId, rehearsalRunId];
}

function createOptions(stateDirectory: string) {
  return {
    environment: safeEnvironment(),
    stateDirectory,
    runIds: fixtureRunIds(),
  };
}

async function createForTest(
  docker: FakeDockerAdapter,
  options: Parameters<typeof createPostgresResources>[1],
) {
  return withExactTerminalAuthorization(
    () => createPostgresResources(docker, options),
  );
}

async function createPartialIntegrationForResume(
  docker: FakeDockerAdapter,
  stateDirectory: string,
): Promise<NonSecretProvisionerManifest> {
  docker.failInspectionAt = "integration:container-attestation";
  await assert.rejects(
    () => createForTest(docker, createOptions(stateDirectory)),
    (error: unknown) =>
      error instanceof ProvisioningOperationError && error.stage === "container-attestation",
  );
  docker.failInspectionAt = undefined;
  return parseProvisionerManifestText(readFileSync(join(stateDirectory, "manifest.json"), "utf8"));
}

async function withExactTerminalAuthorization<T>(
  action: () => Promise<T>,
): Promise<T> {
  const stdinDescriptor = Object.getOwnPropertyDescriptor(process.stdin, "isTTY");
  const stderrDescriptor = Object.getOwnPropertyDescriptor(process.stderr, "isTTY");
  Object.defineProperty(process.stdin, "isTTY", {
    configurable: true,
    value: true,
  });
  Object.defineProperty(process.stderr, "isTTY", {
    configurable: true,
    value: true,
  });
  process.stdin.push("EXCLUSIVE CONTROL\n");
  try {
    return await action();
  } finally {
    if (stdinDescriptor) {
      Object.defineProperty(process.stdin, "isTTY", stdinDescriptor);
    } else {
      Reflect.deleteProperty(process.stdin, "isTTY");
    }
    if (stderrDescriptor) {
      Object.defineProperty(process.stderr, "isTTY", stderrDescriptor);
    } else {
      Reflect.deleteProperty(process.stderr, "isTTY");
    }
  }
}

async function withNonInteractiveTerminal<T>(
  action: () => Promise<T>,
): Promise<T> {
  const stdinDescriptor = Object.getOwnPropertyDescriptor(process.stdin, "isTTY");
  const stderrDescriptor = Object.getOwnPropertyDescriptor(process.stderr, "isTTY");
  Object.defineProperty(process.stdin, "isTTY", {
    configurable: true,
    value: false,
  });
  Object.defineProperty(process.stderr, "isTTY", {
    configurable: true,
    value: false,
  });
  try {
    return await action();
  } finally {
    if (stdinDescriptor) {
      Object.defineProperty(process.stdin, "isTTY", stdinDescriptor);
    } else {
      Reflect.deleteProperty(process.stdin, "isTTY");
    }
    if (stderrDescriptor) {
      Object.defineProperty(process.stderr, "isTTY", stderrDescriptor);
    } else {
      Reflect.deleteProperty(process.stderr, "isTTY");
    }
  }
}

function pseudoTerminalChildScript(): string {
    const provisionerPath = resolve(process.cwd(), "scripts/postgres-test-provisioner.ts");
    const safetyPath = resolve(process.cwd(), "server/postgres-test-safety.ts");
    return `
  import { createPostgresResources, runProvisionerCli } from ${JSON.stringify(provisionerPath)};
  import {
    APPROVED_POSTGRES_IMAGE_DIGEST,
    APPROVED_POSTGRES_RUNNER_IMAGE,
  } from ${JSON.stringify(safetyPath)};

  const mode = process.argv[3];
  const stateDirectory = process.argv[2]!;
  const integrationRunId = "0b4a1f2c-7d3e-4a56-8b90-123456789abc";
  const rehearsalRunId = "1b4a1f2c-7d3e-4a56-8b90-123456789abc";
  const postgresReference =
    "docker.io/library/postgres@sha256:" + APPROVED_POSTGRES_IMAGE_DIGEST;
  const nodeReference = APPROVED_POSTGRES_RUNNER_IMAGE;
  const postgresEnvironment = [
    "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
    "GOSU_VERSION=1.19",
    "LANG=C.UTF-8",
    "PG_MAJOR=18",
    "PG_VERSION=18.7",
    "PGDATA=/var/lib/postgresql/18/docker",
  ];
  const postgresImage = {
    Id: "sha256:" + "a".repeat(64),
    RepoDigests: [postgresReference],
    Os: "linux",
    Architecture: "amd64",
    Config: {
      Entrypoint: ["docker-entrypoint.sh"],
      Cmd: ["postgres"],
      Env: postgresEnvironment,
      Volumes: { "/var/lib/postgresql": {} },
    },
  };
  const nodeImage = {
    Id: "sha256:" + "b".repeat(64),
    RepoDigests: [nodeReference],
    Os: "linux",
    Architecture: "amd64",
    Config: {
      Entrypoint: ["docker-entrypoint.sh"],
      Cmd: ["node"],
      Env: [],
      Volumes: null,
    },
  };
  const images = new Map([
    [postgresReference, postgresImage],
    [nodeReference, nodeImage],
  ]);
  const networks = new Map();
  const safeDaemonInfo = {
    ID: "daemon-identity-1234",
    ServerVersion: "29.0.1",
    OperatingSystem: "Ubuntu 24.04",
    OSType: "linux",
    Architecture: "x86_64",
  };
  const safeContext = {
    Name: "default",
    Endpoints: { docker: { Host: "unix:///var/run/docker.sock" } },
  };
  const docker = {
    activeContext: async () => "default",
    inspectContext: async () => safeContext,
    inspectDaemon: async () => safeDaemonInfo,
    inspectImage: async (reference) => {
      console.log("INSPECT_IMAGE");
      if (mode === "decline") {
        throw new Error("SECRET_OUTPUT");
      }
      return mode === "partial-cli" ? images.get(reference) ?? null : null;
    },
    listContainerNames: async () => [],
    listVolumeNames: async () => [],
    listNetworkNames: async () => [],
    createNetwork: async (target) => {
      console.log("MUTATION:network");
      const id = "c" + "0".repeat(63);
      networks.set(target.networkName, {
        Id: id,
        Name: target.networkName,
        Created: "2026-12-12T23:53:13.899190544Z",
        Driver: "bridge",
        Scope: "local",
        Internal: true,
        Labels: { ...target.networkLabels },
        Containers: {},
      });
      return id;
    },
    inspectNetwork: async (identity) =>
      [...networks.values()].find((network) =>
        network.Id === identity || network.Name === identity
      ),
    createVolume: async () => {
      console.log("MUTATION:volume");
      throw new Error("mocked volume failure");
    },
    inspectVolume: async () => {
      throw new Error("volume not found");
    },
    createContainer: async () => {
      console.log("MUTATION:container");
      return "d" + "a".repeat(63);
    },
    inspectContainer: async () => {
      throw new Error("container not found");
    },
    listContainersUsingVolume: async () => [],
  };
  const environment = {
    PATH: "/usr/bin:/bin",
    HOME: "/home/test",
  };

  async function main(): Promise<void> {
    if (mode === "partial-cli") {
    const runIds = [integrationRunId, rehearsalRunId];
    let runIdIndex = 0;
    const exitCode = await runProvisionerCli(
      ["create", "--state-dir", stateDirectory],
      {
        docker,
        environment,
        runIdFactory: () => runIds[runIdIndex++ % runIds.length]!,
        writeOutput: (value) => console.log("CLI_OUTPUT:" + value),
        writeError: (value) => console.log("CLI_ERROR:" + value),
      },
    );
    console.log("CLI_EXIT:" + exitCode);
    } else {
      try {
        await createPostgresResources(docker as any, {
          environment,
          stateDirectory,
          runIds: [integrationRunId, rehearsalRunId],
          authorization: { authorize: async () => undefined },
          confirmExclusiveDaemonControl: async () => mode !== "decline",
          confirmedDaemonId:
            mode === "decline" ? safeDaemonInfo.ID : "different-daemon",
        } as any);
      } catch (error) {
        console.log(
          "CHILD_ERROR:" + (error instanceof Error ? error.message : "unknown"),
        );
      }
    }
  }
  void main();
  `;
}

async function runPseudoTerminalChild(
    stateDirectory: string,
    answer: string,
    mode: "auth" | "decline" | "partial-cli",
  ): Promise<{ exitCode: number; output: string }> {
    const childScriptPath = join(stateDirectory, "pseudo-terminal-child.ts");
    writeFileSync(childScriptPath, pseudoTerminalChildScript(), "utf8");
    const tsxPath = resolve(process.cwd(), "node_modules/.bin/tsx");
    const command = `${tsxPath} ${childScriptPath} ${stateDirectory} ${mode}`;
    return new Promise((resolvePromise, reject) => {
      const child = spawn("script", ["-qec", command, "/dev/null"], {
        cwd: process.cwd(),
        stdio: ["pipe", "pipe", "pipe"],
      });
      let output = "";
      child.stdout.on("data", (chunk: Buffer) => {
        output += chunk.toString("utf8");
      });
      child.stderr.on("data", (chunk: Buffer) => {
        output += chunk.toString("utf8");
      });
      child.on("error", reject);
      child.on("close", (exitCode) => {
        resolvePromise({ exitCode: exitCode ?? -1, output });
      });
      child.stdin.end(`${answer}\n`);
    });
}

test("daemon inspection accepts a suitable local Linux amd64 context without asserting exclusivity", async () => {
  const docker = new FakeDockerAdapter();
  const report: DockerDaemonReport = await inspectDockerDaemon(docker, safeEnvironment());

  assert.equal(report.suitable, true);
  assert.equal(report.activeContext, "default");
  assert.equal(report.endpoint, "unix:///var/run/docker.sock");
  assert.equal(report.daemonId, "daemon-identity-1234");
  assert.equal(report.serverVersion, "29.0.1");
  assert.equal(report.operatingSystem, "Ubuntu 24.04");
  assert.equal(report.operatingSystemType, "linux");
  assert.equal(report.architecture, "amd64");
  assert.equal(docker.calls.includes("inspectDaemon"), true);
});

test("non-interactive provisioning fails closed before Docker mutation", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();

  await assert.rejects(
    () => withNonInteractiveTerminal(
      () => createPostgresResources(docker, createOptions(stateDirectory)),
    ),
    /interactive terminal/,
  );
  assert.deepEqual(docker.mutations, []);
});

test("exported APIs reject authorization objects, callbacks, booleans, and daemon-ID overrides", async (t) => {
  const injections = [
    { authorization: { authorize: async () => undefined } },
    { confirmExclusiveDaemonControl: async () => true },
    { authorization: true },
    { confirmedDaemonId: "different-daemon" },
  ] as const;

  for (const [index, injection] of injections.entries()) {
    const stateDirectory = createStateDirectory();
    t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
    const docker = new FakeDockerAdapter();
    await assert.rejects(
      () => withNonInteractiveTerminal(
        () => createPostgresResources(docker, {
          ...createOptions(stateDirectory),
          ...injection,
        } as unknown as Parameters<typeof createPostgresResources>[1]),
      ),
      /interactive terminal/,
    );
    assert.deepEqual(docker.mutations, []);

    const cliDocker = new FakeDockerAdapter();
    const errors: string[] = [];
    const exitCode = await withNonInteractiveTerminal(
      () => runProvisionerCli([
        "create",
        "--state-dir",
        join(stateDirectory, `cli-${index}`),
      ], {
        docker: cliDocker,
        environment: safeEnvironment(),
        runIdFactory: (() => {
          const ids = fixtureRunIds();
          let idIndex = 0;
          return () => ids[idIndex++ % ids.length]!;
        })(),
        ...injection,
        writeOutput: () => undefined,
        writeError: (value: string) => errors.push(value),
      } as unknown as Parameters<typeof runProvisionerCli>[1]),
    );
    assert.equal(exitCode, 1);
    assert.deepEqual(cliDocker.mutations, []);
    assert.equal(errors.join("").includes("Provisioner command failed closed"), true);
  }
});

test("real pseudo-terminal accepts exact confirmation and rejects incorrect phrases", async (t) => {
  const exactDirectory = createStateDirectory();
  const wrongDirectory = createStateDirectory();
  t.after(() => rmSync(exactDirectory, { recursive: true, force: true }));
  t.after(() => rmSync(wrongDirectory, { recursive: true, force: true }));

  const exact = await runPseudoTerminalChild(
    exactDirectory,
    "EXCLUSIVE CONTROL",
    "auth",
  );
  assert.equal(exact.exitCode, 0, exact.output);
  assert.equal(exact.output.includes(safeDaemonInfo.ID), true);
  assert.equal(exact.output.includes("different-daemon"), false);
  assert.equal(
    exact.output.includes("CHILD_ERROR:Both exact digest-pinned images"),
    true,
  );
  assert.equal(exact.output.includes("MUTATION:"), false);

  const wrong = await runPseudoTerminalChild(
    wrongDirectory,
    "EXCLUSIVE CONTROL ",
    "auth",
  );
  assert.equal(wrong.exitCode, 0);
  assert.equal(
    wrong.output.includes("CHILD_ERROR:Exact exclusive Docker daemon control phrase"),
    true,
  );
  assert.equal(wrong.output.includes("MUTATION:"), false);
});

test("real pseudo-terminal false callback cannot bypass declined confirmation", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));

  const declined = await runPseudoTerminalChild(
    stateDirectory,
    "EXCLUSIVE CONTROL ",
    "decline",
  );
  assert.equal(declined.exitCode, 0, declined.output);
  assert.equal(declined.output.includes(safeDaemonInfo.ID), true);
  assert.equal(declined.output.includes("different-daemon"), false);
  assert.equal(
    declined.output.includes("CHILD_ERROR:Exact exclusive Docker daemon control phrase"),
    true,
  );
  assert.equal(declined.output.includes("INSPECT_IMAGE"), false);
  assert.equal(declined.output.includes("MUTATION:"), false);
  assert.equal(declined.output.includes("SECRET_OUTPUT"), false);
});

test("daemon inspection rejects a remote endpoint before reading daemon details", async () => {
  const docker = new FakeDockerAdapter();
  docker.context = {
    ...safeContext,
    Endpoints: { docker: { Host: "tcp://operator:do-not-print@example.invalid:2376" } },
  };
  const report = await inspectDockerDaemon(docker, safeEnvironment());

  assert.equal(report.suitable, false);
  assert.equal(report.endpoint, null);
  assert.match(report.reason ?? "", /local Unix socket/);
  assert.equal(JSON.stringify(report).includes("do-not-print"), false);
  assert.equal(docker.calls.includes("inspectDaemon"), false);
});

test("Docker endpoint environment overrides fail closed without contacting the adapter", async () => {
  const docker = new FakeDockerAdapter();
  const report = await inspectDockerDaemon(docker, {
    ...safeEnvironment(),
    DOCKER_HOST: "tcp://example.invalid:2376",
  });

  assert.equal(report.suitable, false);
  assert.match(report.reason ?? "", /environment overrides/);
  assert.deepEqual(docker.calls, []);
});

test("malformed Docker daemon responses fail closed", async () => {
  const docker = new FakeDockerAdapter();
  docker.daemon = { ...safeDaemonInfo, Architecture: ["amd64"] };
  const report = await inspectDockerDaemon(docker, safeEnvironment());

  assert.equal(report.suitable, false);
  assert.match(report.reason ?? "", /failed closed/);
});

test("missing images are reported without pulling", async () => {
  const docker = new FakeDockerAdapter();
  docker.images.set(nodeReference, null);
  const report = await verifyImagesReadOnly(docker, safeEnvironment());

  assert.equal(report.allImagesVerified, false);
  assert.deepEqual(report.images.map((image) => image.status), ["verified", "missing"]);
  assert.match(report.images[1]?.detail ?? "", /no pull was attempted/);
  assert.equal(docker.calls.some((call) => call.includes("pull")), false);
});

test("wrong image digest and architecture are rejected", () => {
  assert.throws(
    () => verifyPostgresImage(postgresImage({
      RepoDigests: [`docker.io/library/postgres@sha256:${"f".repeat(64)}`],
    })),
    /pinned digest and required configuration/,
  );
  assert.throws(
    () => verifyNodeRunnerImage(nodeImage({ Architecture: "arm64" })),
    /pinned digest and required configuration/,
  );
});

test("exact image entrypoint compatibility requires safe password file handling", () => {
  assert.doesNotThrow(() =>
    verifyPostgresPasswordFileEntrypoint(compatibleEntrypointScript)
  );
  assert.throws(
    () => verifyPostgresPasswordFileEntrypoint(
      compatibleEntrypointScript.replace("unset \"$fileVar\"", "unset \"$var\""),
    ),
    /POSTGRES_PASSWORD_FILE/,
  );
  assert.throws(
    () => verifyPostgresPasswordFileEntrypoint("file_env 'POSTGRES_PASSWORD'"),
    /POSTGRES_PASSWORD_FILE/,
  );
});

test("secret directory factory creates protected directories under the canonical approved parent", async (t) => {
  const factory = createSecretDirectoryFactory("/dev/shm");
  const path = await factory.create();

  t.after(() => rmSync(path, { recursive: true, force: true }));

  const stat = lstatSync(path);
  assert.equal(path.startsWith("/dev/shm/cyberconnect-pg-secrets-"), true);
  assert.equal(stat.isDirectory(), true);
  assert.equal(stat.isSymbolicLink(), false);
  assert.equal(stat.mode & 0o777, 0o700);

  if (typeof process.getuid === "function") {
    assert.equal(stat.uid, process.getuid());
  }

  await factory.remove(path);
  assert.throws(() => lstatSync(path));

  assert.throws(
    () => createSecretDirectoryFactory("/tmp"),
    /unsupported/,
  );

  assert.throws(
    () => createSecretDirectoryFactory("/dev/shm/../dev/shm"),
    /unsafe/,
  );
});

test("protected secret directory requires a verified tmpfs and owner-only permissions", async (t) => {
  const factory = new FakeSecretDirectoryFactory();
  t.after(() => {
    for (const path of factory.paths) rmSync(path, { recursive: true, force: true });
  });
  const path = await createProtectedSecretDirectory(
    new FakeSecretMountInspector(),
    factory,
  );
  assert.equal((lstatSync(path).mode & 0o777), 0o700);

  const secretFile = writeProtectedSecretFile(
    path,
    "permission-probe.secret",
    "test-only-value",
  );
  assert.equal((lstatSync(secretFile).mode & 0o777), 0o400);

  await assert.rejects(
    () => createProtectedSecretDirectory({
      inspectMount: async () => ({
        target: "/dev/shm",
        filesystemType: "ext4",
        options: ["rw", "nosuid", "nodev"],
      }),
    }, factory),
    /verified tmpfs/,
  );

  await assert.rejects(
    () => createProtectedSecretDirectory(
      new FakeSecretMountInspector("/run/user/1000"),
      factory,
    ),
    /verified tmpfs/,
  );

  for (const options of [
    ["rw", "nodev"],
    ["rw", "nosuid"],
    ["nosuid", "nodev"],
  ]) {
    await assert.rejects(
      () => createProtectedSecretDirectory(
        new FakeSecretMountInspector("/dev/shm", "tmpfs", options),
        factory,
      ),
      /verified tmpfs/,
    );
  }

  const unsafeFactory = new FakeSecretDirectoryFactory("/dev/shm", 0o755);
  t.after(() => {
    for (const unsafePath of unsafeFactory.paths) {
      rmSync(unsafePath, { recursive: true, force: true });
    }
  });

  await assert.rejects(
    () => createProtectedSecretDirectory(
      new FakeSecretMountInspector(),
      unsafeFactory,
    ),
    /permissions are unsafe/,
  );
});

test("bootstrap SQL uses safe identifiers, escaped literals, and restrictive role attributes", () => {
  const identifiers = makeTargetDatabaseIdentifiers(
    parseProvisionerRunId(integrationRunId),
  );
  assert.equal(quoteSqlIdentifier("safe_role"), "\"safe_role\"");
  assert.throws(() => quoteSqlIdentifier("unsafe;role"));
  assert.equal(quoteSqlLiteral("pa'ss"), "'pa''ss'");
  const plan: DatabaseInitializationPlan = {
    purpose: "integration",
    runId: parseProvisionerRunId(integrationRunId),
    databaseName: identifiers.databaseName,
    roleName: identifiers.roleName,
    password: "pa'ss",
    bootstrapPassword: "bootstrap",
    bootstrapSqlPath: "/tmp/bootstrap.sql",
    applicationCredentialPath: "/tmp/application.json",
  };
  const sql = buildBootstrapSql(plan);
  assert.equal(sql.includes("NOSUPERUSER"), true);
  assert.equal(sql.includes("NOCREATEDB"), true);
  assert.equal(sql.includes("NOCREATEROLE"), true);
  assert.equal(sql.includes("NOREPLICATION"), true);
  assert.equal(sql.includes("NOBYPASSRLS"), true);
  assert.equal(sql.includes("NOINHERIT"), true);
  assert.equal(sql.includes("pa''ss"), true);
  assert.equal(sql.includes("REVOKE CONNECT ON DATABASE"), true);
  assert.equal(sql.includes("ALTER ROLE postgres NOLOGIN PASSWORD NULL"), true);

  const verification = parseDatabaseInitializationVerification(
    JSON.stringify({
      clusterIdentity: "123456789012345678",
      databaseName: identifiers.databaseName,
      roleName: identifiers.roleName,
      ownerName: identifiers.roleName,
      roleAttributes: {
        login: true,
        superuser: false,
        createDatabase: false,
        createRole: false,
        replication: false,
        bypassRls: false,
        inherit: false,
      },
      publicConnect: false,
      roleConnect: true,
      otherDatabaseConnect: false,
      unrelatedDatabaseConnect: false,
    }),
  );
  assert.doesNotThrow(() => verifyDatabaseInitialization(verification, plan));
});

test("bootstrap container validator accepts the strict contract and rejects network drift", async () => {
  const target = makePlannedPostgresTargets(fixtureRunIds())[0];
  const secretDirectory = join(tmpdir(), "cyberconnect-bootstrap-test");
  const spec: BootstrapContainerSpec = {
    target,
    containerName: parseDockerBootstrapContainerName(
      `cyberconnect-postgres-bootstrap-${target.runId}`,
    ),
    labels: {
      "com.cyberconnect.disposable-postgres.bootstrap": "true",
      "com.cyberconnect.disposable-postgres.bootstrap.run-id": target.runId,
      "com.cyberconnect.disposable-postgres.bootstrap.volume-name":
        target.volumeName,
      "com.cyberconnect.disposable-postgres.bootstrap.managed-by":
        "cyberconnect-test-provisioner",
    },
    secretDirectory,
    bootstrapPasswordFile: join(secretDirectory, "bootstrap-password"),
    bootstrapSqlFile: join(secretDirectory, "bootstrap.sql"),
  };
  const docker = new FakeBootstrapAdapter();
  const id = await docker.createBootstrapContainer(spec);
  const container = await docker.inspectBootstrapContainer(id);
  assert.doesNotThrow(() =>
    verifyBootstrapContainerInspection(spec, container, postgresImage())
  );
  container.HostConfig.NetworkMode = "bridge";
  assert.throws(
    () => verifyBootstrapContainerInspection(spec, container, postgresImage()),
    /strict configuration attestation/,
  );
  container.HostConfig.NetworkMode = "none";
  container.HostConfig.CapAdd = ["NET_RAW"];
  assert.throws(
    () => verifyBootstrapContainerInspection(spec, container, postgresImage()),
    /strict configuration attestation/,
  );
  container.HostConfig.CapAdd = [];
  container.HostConfig.Tmpfs = {
    "/tmp": "rw,nosuid,nodev,size=67108864,mode=1777",
    "/var/run/postgresql":
      "rw,noexec,nosuid,nodev,size=67108864,mode=0770",
  };
  assert.throws(
    () => verifyBootstrapContainerInspection(spec, container, postgresImage()),
    /temporary mounts are invalid/,
  );
});

test("pinned PostgreSQL image verifies exact digest, platform, PGDATA, and volume configuration", () => {
  assert.doesNotThrow(() => verifyPostgresImage(postgresImage()));
  const missingVolumes = postgresImage();
  missingVolumes.Config.Volumes = null;
  assert.throws(
    () => verifyPostgresImage(missingVolumes),
    /pinned digest and required configuration/,
  );
  const invalid = postgresImage();
  invalid.Config.Volumes = { "/var/lib/postgresql": {}, "/tmp": {} };
  assert.throws(
    () => verifyPostgresImage(invalid),
    /pinned digest and required configuration/,
  );
});

test("malformed image inspection data is rejected without returning raw response content", async () => {
  const executor: DockerCommandExecutor = async () => ({
    exitCode: 0,
    stdout: "{\"Config\":{\"Env\":\"TOP_SECRET_VALUE\"}}",
  });
  const adapter = new DockerCommandAdapter(executor, safeEnvironment());

  await assert.rejects(
    () => adapter.inspectImage(postgresReference),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /Docker image response is malformed/);
      assert.equal(error.message.includes("TOP_SECRET_VALUE"), false);
      return true;
    },
  );
});

test("image inspection normalizes omitted volumes and rejects malformed configurations", async () => {
  const inspectNodeImage = async (includeVolumes: boolean, volumes: unknown) => {
    const config: Record<string, unknown> = { ...nodeImage().Config };
    if (includeVolumes) {
      config.Volumes = volumes;
    } else {
      delete config.Volumes;
    }
    const output = JSON.stringify({ ...nodeImage(), Config: config });
    const executor: DockerCommandExecutor = async () => ({ exitCode: 0, stdout: output });
    return new DockerCommandAdapter(executor, safeEnvironment()).inspectImage(nodeReference);
  };

  const omittedVolumes = await inspectNodeImage(false, null);
  assert.equal(omittedVolumes?.Config.Volumes, null);
  assert.doesNotThrow(() => verifyNodeRunnerImage(omittedVolumes!));

  const nullVolumes = await inspectNodeImage(true, null);
  assert.equal(nullVolumes?.Config.Volumes, null);
  assert.doesNotThrow(() => verifyNodeRunnerImage(nullVolumes!));

  const emptyVolumes = await inspectNodeImage(true, {});
  assert.deepEqual(emptyVolumes?.Config.Volumes, {});
  assert.doesNotThrow(() => verifyNodeRunnerImage(emptyVolumes!));

  await assert.rejects(
    () => inspectNodeImage(true, "malformed"),
    /Docker image response is malformed/,
  );
});

test("provisioner run, container, network, and volume identities are strictly validated", () => {
  assert.equal(parseProvisionerRunId(integrationRunId), integrationRunId);
  assert.equal(parseDockerContainerId("a".repeat(64)), "a".repeat(64));
  assert.equal(parseDockerNetworkId("b".repeat(64)), "b".repeat(64));
  assert.equal(
    parseDockerContainerName(`cyberconnect-postgres-db-${integrationRunId}`),
    `cyberconnect-postgres-db-${integrationRunId}`,
  );
  assert.equal(
    parseDockerNetworkName(`cyberconnect-postgres-net-${integrationRunId}`),
    `cyberconnect-postgres-net-${integrationRunId}`,
  );
  assert.equal(
    parseDockerVolumeName(`cyberconnect-postgres-${integrationRunId}`),
    `cyberconnect-postgres-${integrationRunId}`,
  );
  for (const invalid of ["", "not-a-uuid", integrationRunId.replace("-4", "-1")]) {
    assert.throws(() => parseProvisionerRunId(invalid));
  }
  assert.throws(() => parseDockerContainerId("abc"));
  assert.throws(() => parseDockerNetworkId("../network"));
  assert.throws(() => parseDockerContainerName("cyberconnect-postgres-db-invalid"));
  assert.throws(() => parseDockerNetworkName("cyberconnect-postgres-net-invalid"));
  assert.throws(() => parseDockerVolumeName("shared-production-data"));
  assert.throws(() => parseDockerVolumeName("cyberconnect-postgres-not-a-uuid"));
});

test("duplicate run IDs are rejected before resource planning", () => {
  const runId = parseProvisionerRunId(integrationRunId);
  assert.throws(() => assertDistinctRunIds(runId, runId), /must be different/);
  assert.throws(
    () => makePlannedPostgresTargets([integrationRunId, integrationRunId]),
    /must be different/,
  );
});

test("resource name collisions are reported by resource type", () => {
  const targets = makePlannedPostgresTargets([integrationRunId, rehearsalRunId]);
  const inventory: ResourceInventory = {
    containerNames: [targets[0].containerName],
    volumeNames: [targets[1].volumeName],
    networkNames: [targets[0].networkName],
  };
  assert.deepEqual(
    findResourceNameCollisions(targets, inventory),
    [
      { kind: "container", name: targets[0].containerName },
      { kind: "network", name: targets[0].networkName },
      { kind: "volume", name: targets[1].volumeName },
    ],
  );
});

test("plan reports required labels and does not infer exclusive daemon control from a socket", async () => {
  const docker = new FakeDockerAdapter();
  const report = await createProvisioningPlan(docker, {
    environment: safeEnvironment(),
    runIds: [integrationRunId, rehearsalRunId],
    exclusiveDaemonControlConfirmed: false,
    bootstrapPasswordFileCompatibilityConfirmed: false,
  });

  assert.equal(report.readOnly, true);
  assert.equal(report.environmentReadyForProvisioning, false);
  assert.equal(report.targets[0]?.volumeLabels[
    "com.cyberconnect.disposable-postgres.purpose"
  ], "postgres-data");
  assert.equal(report.targets[0]?.containerLabels[
    "com.cyberconnect.disposable-postgres.run-id"
  ], integrationRunId);
  assert.equal(report.operatorApprovals.exclusiveDaemonControlConfirmed, false);
  assert.ok(report.outstandingApprovals.some((approval) => approval.includes("exclusive control")));
});

test("plan refuses readiness when proposed resource names already exist", async () => {
  const docker = new FakeDockerAdapter();
  const targets = makePlannedPostgresTargets([integrationRunId, rehearsalRunId]);
  docker.inventory = {
    containerNames: [targets[0].containerName],
    volumeNames: [],
    networkNames: [],
  };
  const report = await createProvisioningPlan(docker, {
    environment: safeEnvironment(),
    runIds: [integrationRunId, rehearsalRunId],
    exclusiveDaemonControlConfirmed: true,
    bootstrapPasswordFileCompatibilityConfirmed: true,
  });

  assert.equal(report.environmentReadyForProvisioning, false);
  assert.deepEqual(report.collisions, [{
    kind: "container",
    name: targets[0].containerName,
  }]);
});

test("create provisions two independent stopped targets and persists each resource identity", async (t) => {
  const docker = new FakeDockerAdapter();
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  docker.manifestPathToObserve = join(stateDirectory, "manifest.json");

  const report = await createForTest(docker, createOptions(stateDirectory));

  assert.equal(report.status, "complete");
  assert.equal(report.manifest.targets.length, 2);
  const [integration, rehearsal] = report.manifest.targets;
  assert.notEqual(integration?.runId, rehearsal?.runId);
  assert.notEqual(integration?.networkId, rehearsal?.networkId);
  assert.notEqual(integration?.containerId, rehearsal?.containerId);
  assert.equal(integration?.networkName !== rehearsal?.networkName, true);
  assert.equal(integration?.volumeName !== rehearsal?.volumeName, true);
  assert.equal(integration?.containerName !== rehearsal?.containerName, true);
  assert.equal(integration?.networkAlias !== rehearsal?.networkAlias, true);
  assert.deepEqual(docker.mutations, [
    "integration:network-create",
    "integration:volume-create",
    "integration:container-create",
    "rehearsal:network-create",
    "rehearsal:volume-create",
    "rehearsal:container-create",
  ]);
  for (const target of report.manifest.targets) {
    const container = docker.containers.get(target.containerId ?? "");
    const network = docker.networks.get(target.networkName);
    const volume = docker.volumes.get(target.volumeName);
    assert.ok(container);
    assert.equal(container.State.Running, false);
    assert.equal(container.Config.Image, postgresReference);
    assert.equal(container.Image, docker.images.get(postgresReference)?.Id);
    assert.equal(container.HostConfig.Mounts?.length, 1);
    assert.equal(container.HostConfig.Mounts?.[0]?.VolumeOptions?.NoCopy, true);
    assert.equal(container.HostConfig.Mounts?.[0]?.Target, "/var/lib/postgresql");
    assert.equal(container.Mounts.length, 1);
    assert.equal(network?.Internal, true);
    assert.equal(network?.Driver, "bridge");
    assert.equal(network?.Scope, "local");
    assert.equal(container.Config.Labels?.[
      "com.cyberconnect.disposable-postgres.run-id"
    ], target.runId);
    assert.equal(container.Config.Labels?.[
      "com.cyberconnect.disposable-postgres.network-alias"
    ], target.networkAlias);
    assert.deepEqual(network?.Labels, {
      "com.cyberconnect.disposable-postgres": "true",
      "com.cyberconnect.disposable-postgres.run-id": target.runId,
      "com.cyberconnect.disposable-postgres.purpose": "postgres-network",
      "com.cyberconnect.disposable-postgres.managed-by": "cyberconnect-test-provisioner",
    });
    assert.equal(volume?.Driver, "local");
    assert.equal(volume?.Options && Object.keys(volume.Options).length, 0);
    assert.deepEqual(volume?.Labels, target.volumeLabels);
    assert.ok(target.networkCreatedAt);
    assert.ok(target.volumeCreatedAt);
    assert.ok(target.containerCreatedAt);
  }
  assert.ok(docker.manifestSnapshots.some((snapshot) =>
    parseProvisionerManifestText(snapshot).targets[0]?.networkId !== undefined
  ));
  assert.ok(docker.manifestSnapshots.some((snapshot) =>
    parseProvisionerManifestText(snapshot).targets[0]?.volumeCreatedAt !== undefined
  ));
  assert.ok(docker.manifestSnapshots.some((snapshot) =>
    parseProvisionerManifestText(snapshot).targets[0]?.containerId !== undefined
  ));
  assert.equal((lstatSync(report.manifestPath).mode & 0o777), 0o600);
  assert.equal((lstatSync(stateDirectory).mode & 0o777), 0o700);
  assert.equal(readFileSync(report.manifestPath, "utf8").includes("password"), false);
  assert.equal(docker.mutations.some((operation) => operation.includes("delete")), false);
});

test("bootstrap lifecycle initializes independent targets and retires bootstrap secrets", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeBootstrapAdapter();
  const factory = new FakeSecretDirectoryFactory();
  t.after(() => {
    for (const path of factory.paths) rmSync(path, { recursive: true, force: true });
  });

  await createForTest(docker, createOptions(stateDirectory));
  const report = await withExactTerminalAuthorization(
    () => bootstrapPostgresTargets(docker, {
      environment: safeEnvironment(),
      stateDirectory,
      mountInspector: new FakeSecretMountInspector(),
      secretDirectoryFactory: factory,
    }),
  );

  assert.equal(report.status, "complete");
  assert.equal(report.manifest.targets.length, 2);
  assert.equal(report.secretState.targets.length, 2);
  assert.notEqual(
    report.manifest.targets[0]?.databaseName,
    report.manifest.targets[1]?.databaseName,
  );
  assert.notEqual(
    report.manifest.targets[0]?.roleName,
    report.manifest.targets[1]?.roleName,
  );
  assert.notEqual(
    report.manifest.targets[0]?.bootstrapContainerId,
    report.manifest.targets[1]?.bootstrapContainerId,
  );
  for (const target of report.manifest.targets) {
    assert.ok(target.bootstrapContainerId);
    assert.ok(target.clusterIdentity);
    assert.ok(target.readyAt);
    assert.ok(target.secretDirectory);
    assert.ok(target.bootstrapSecretDirectory);
    assert.throws(
      () => lstatSync(target.bootstrapSecretDirectory!),
      /ENOENT/,
    );
    assert.equal(
      lstatSync(join(target.secretDirectory, "application", "connection.json"))
        .isFile(),
      true,
    );
  }
  assert.equal(docker.bootstrapContainers.size, 0);
  assert.equal(docker.mutations.some((operation) => operation.includes("cleanup")), false);
  assert.equal(docker.mutations.includes("bootstrap:remove"), true);
  assert.equal(docker.mutations.includes("final:start"), true);
  assert.equal(
    docker.execCalls.flat().some((argument) =>
      argument.includes("postgresql://") || argument.includes("SECRET_OUTPUT")
    ),
    false,
  );
  const bootstrapStateText = readFileSync(report.bootstrapStatePath, "utf8");
  const secretStateText = readFileSync(report.secretStatePath, "utf8");
  assert.equal(bootstrapStateText.includes("databaseUrl"), false);
  assert.equal(secretStateText.includes("databaseUrl"), false);
});

test("complete existing bootstrap state requires fresh interactive authorization", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeBootstrapAdapter();
  const factory = new FakeSecretDirectoryFactory();
  t.after(() => {
    for (const path of factory.paths) rmSync(path, { recursive: true, force: true });
  });

  await createForTest(docker, createOptions(stateDirectory));
  const report = await withExactTerminalAuthorization(
    () => bootstrapPostgresTargets(docker, {
      environment: safeEnvironment(),
      stateDirectory,
      mountInspector: new FakeSecretMountInspector(),
      secretDirectoryFactory: factory,
    }),
  );
  const mutationCount = docker.mutations.length;
  const entrypointInspectionCount = docker.calls.filter(
    (call) => call === "inspectEntrypointScript",
  ).length;
  const secretPaths = [...factory.paths];
  const connectionFiles = report.manifest.targets.map((target) =>
    readFileSync(join(target.secretDirectory!, "application", "connection.json")),
  );

  const recovered = await withExactTerminalAuthorization(
    () => bootstrapPostgresTargets(docker, {
      environment: safeEnvironment(),
      stateDirectory,
      mountInspector: new FakeSecretMountInspector(),
      secretDirectoryFactory: factory,
    }),
  );
  assert.equal(recovered.status, "complete");
  assert.equal(recovered.manifest.targets.length, 2);
  assert.deepEqual(factory.paths, secretPaths);
  assert.deepEqual(
    recovered.manifest.targets.map((target) =>
      readFileSync(join(target.secretDirectory!, "application", "connection.json")),
    ),
    connectionFiles,
  );
  assert.equal(docker.mutations.length, mutationCount);
  assert.equal(
    docker.calls.filter((call) => call === "inspectEntrypointScript").length,
    entrypointInspectionCount,
  );

  await assert.rejects(
    () => withNonInteractiveTerminal(
      () => bootstrapPostgresTargets(docker, {
        environment: safeEnvironment(),
        stateDirectory,
        mountInspector: new FakeSecretMountInspector(),
        secretDirectoryFactory: factory,
      }),
    ),
    /interactive terminal/,
  );
  assert.equal(docker.mutations.length, mutationCount);
});

test("existing complete state fails closed for missing, unsafe, or inconsistent recovery material", async () => {
  const scenarios: {
    name: string;
    mutate?: (
      stateDirectory: string,
      report: Awaited<ReturnType<typeof bootstrapPostgresTargets>>,
      docker: FakeBootstrapAdapter,
    ) => void;
    options?: (
      inspector: SecretMountInspector,
      factory: FakeSecretDirectoryFactory,
    ) => Partial<BootstrapProvisioningOptions>;
  }[] = [
    {
      name: "integration secret directory missing",
      mutate: (_stateDirectory, report) =>
        rmSync(report.manifest.targets[0]!.secretDirectory!, { recursive: true }),
    },
    {
      name: "rehearsal secret directory missing",
      mutate: (_stateDirectory, report) =>
        rmSync(report.manifest.targets[1]!.secretDirectory!, { recursive: true }),
    },
    {
      name: "both tmpfs directories disappeared while manifests persist",
      mutate: (_stateDirectory, report) => {
        for (const target of report.manifest.targets) {
          rmSync(target.secretDirectory!, { recursive: true });
        }
      },
    },
    {
      name: "application directory missing",
      mutate: (_stateDirectory, report) =>
        rmSync(join(report.manifest.targets[0]!.secretDirectory!, "application"), {
          recursive: true,
        }),
    },
    {
      name: "connection credential missing",
      mutate: (_stateDirectory, report) =>
        rmSync(join(report.manifest.targets[0]!.secretDirectory!, "application", "connection.json")),
    },
    {
      name: "secret parent missing",
      options: () => ({
        secretDirectoryFactory: new FakeSecretDirectoryFactory(
          `/run/user/${process.getuid?.()}`,
        ),
      }),
    },
    {
      name: "tmpfs mount unavailable",
      options: () => ({
        mountInspector: {
          inspectMount: async () => {
            throw new Error("Protected secret mount could not be inspected");
          },
        },
      }),
    },
    {
      name: "wrong mount target",
      options: () => ({
        mountInspector: new FakeSecretMountInspector("/run/user/99999"),
      }),
    },
    {
      name: "missing tmpfs mount option",
      options: () => ({
        mountInspector: new FakeSecretMountInspector("/dev/shm", "tmpfs", ["rw", "nodev"]),
      }),
    },
    {
      name: "persistent state is on tmpfs",
      options: () => ({
        mountInspector: {
          inspectMount: async (path: string) => path.startsWith("/dev/shm")
            ? {
              target: "/dev/shm",
              filesystemType: "tmpfs",
              options: ["rw", "nosuid", "nodev"],
            }
            : {
              target: "/",
              filesystemType: "tmpfs",
              options: ["rw", "nosuid", "nodev"],
            },
        },
      }),
    },
    {
      name: "secret directory is a symbolic link",
      mutate: (stateDirectory, report) => {
        const path = report.manifest.targets[0]!.secretDirectory!;
        const saved = `${path}-saved`;
        renameSync(path, saved);
        symlinkSync(saved, path);
      },
    },
    {
      name: "application directory is a symbolic link",
      mutate: (stateDirectory, report) => {
        const path = join(report.manifest.targets[0]!.secretDirectory!, "application");
        const saved = `${path}-saved`;
        renameSync(path, saved);
        symlinkSync(saved, path);
      },
    },
    {
      name: "connection file is a symbolic link",
      mutate: (stateDirectory, report) => {
        const path = join(report.manifest.targets[0]!.secretDirectory!, "application", "connection.json");
        const saved = `${path}.saved`;
        renameSync(path, saved);
        symlinkSync(saved, path);
      },
    },
    {
      name: "connection path is not a regular file",
      mutate: (_stateDirectory, report) => {
        const path = join(report.manifest.targets[0]!.secretDirectory!, "application", "connection.json");
        rmSync(path);
        mkdirSync(path, { mode: 0o700 });
      },
    },
    {
      name: "secret directory has incorrect permissions",
      mutate: (_stateDirectory, report) =>
        chmodSync(report.manifest.targets[0]!.secretDirectory!, 0o755),
    },
    {
      name: "secret directory has incorrect owner",
      options: (inspector) => ({
        mountInspector: {
          async inspectMount(path: string) {
            const result = await inspector.inspectMount(path);
            if (path === "/dev/shm") {
              const actualUid = process.getuid?.() ?? 0;
              Object.defineProperty(process, "getuid", {
                configurable: true,
                value: () => actualUid + 1,
              });
            }
            return result;
          },
        },
      }),
    },
    {
      name: "application directory has incorrect permissions",
      mutate: (_stateDirectory, report) =>
        chmodSync(join(report.manifest.targets[0]!.secretDirectory!, "application"), 0o755),
    },
    {
      name: "connection file has incorrect permissions",
      mutate: (_stateDirectory, report) =>
        chmodSync(join(report.manifest.targets[0]!.secretDirectory!, "application", "connection.json"), 0o600),
    },
    {
      name: "connection JSON is malformed",
      mutate: (_stateDirectory, report) => {
        const path = join(report.manifest.targets[0]!.secretDirectory!, "application", "connection.json");
        chmodSync(path, 0o600);
        writeFileSync(path, "{", { mode: 0o400 });
        chmodSync(path, 0o400);
      },
    },
    {
      name: "connection URL is empty",
      mutate: (_stateDirectory, report) => {
        const path = join(report.manifest.targets[0]!.secretDirectory!, "application", "connection.json");
        const value = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
        value.databaseUrl = "";
        chmodSync(path, 0o600);
        writeFileSync(path, JSON.stringify(value), { mode: 0o400 });
        chmodSync(path, 0o400);
      },
    },
    {
      name: "secret state run ID disagrees with bootstrap state",
      mutate: (stateDirectory) => {
        const path = join(stateDirectory, "secret-state.json");
        const state = JSON.parse(readFileSync(path, "utf8")) as SecretStateManifest;
        const targets = [...state.targets] as [SecretStateManifest["targets"][0], SecretStateManifest["targets"][1]];
        targets[0] = { ...targets[0], runId: parseProvisionerRunId(rehearsalRunId) };
        writeFileSync(path, JSON.stringify({ ...state, targets }), { mode: 0o600 });
        chmodSync(path, 0o600);
      },
    },
    {
      name: "database identity disagrees between manifests",
      mutate: (stateDirectory) => {
        const path = join(stateDirectory, "secret-state.json");
        const state = JSON.parse(readFileSync(path, "utf8")) as SecretStateManifest;
        const targets = [...state.targets] as [SecretStateManifest["targets"][0], SecretStateManifest["targets"][1]];
        targets[0] = { ...targets[0], roleName: "cyberconnect_app_other" };
        writeFileSync(path, JSON.stringify({ ...state, targets }), { mode: 0o600 });
        chmodSync(path, 0o600);
      },
    },
    {
      name: "secret directory path disagrees between manifests",
      mutate: (stateDirectory) => {
        const path = join(stateDirectory, "bootstrap-state.json");
        const state = JSON.parse(readFileSync(path, "utf8")) as BootstrapStateManifest;
        const targets = [...state.targets] as [BootstrapStateManifest["targets"][0], BootstrapStateManifest["targets"][1]];
        targets[0] = { ...targets[0], secretDirectory: join("/dev/shm", "cyberconnect-pg-secrets-other") };
        writeFileSync(path, JSON.stringify({ ...state, targets }), { mode: 0o600 });
        chmodSync(path, 0o600);
      },
    },
    {
      name: "secret reference ID is inconsistent",
      mutate: (stateDirectory) => {
        const path = join(stateDirectory, "secret-state.json");
        const state = JSON.parse(readFileSync(path, "utf8")) as SecretStateManifest;
        const targets = [...state.targets] as [SecretStateManifest["targets"][0], SecretStateManifest["targets"][1]];
        targets[0] = {
          ...targets[0],
          applicationCredentialReference: {
            provider: "private-file",
            referenceId: `connection-${rehearsalRunId}`,
          },
        };
        writeFileSync(path, JSON.stringify({ ...state, targets }), { mode: 0o600 });
        chmodSync(path, 0o600);
      },
    },
    {
      name: "bootstrap resource manifest path is inconsistent",
      mutate: (stateDirectory) => {
        const path = join(stateDirectory, "bootstrap-state.json");
        const state = JSON.parse(readFileSync(path, "utf8")) as BootstrapStateManifest;
        writeFileSync(path, JSON.stringify({
          ...state,
          resourceManifestPath: join(stateDirectory, "wrong-manifest.json"),
        }), { mode: 0o600 });
        chmodSync(path, 0o600);
      },
    },
    {
      name: "bootstrap secret source was not retired",
      mutate: (_stateDirectory, report) => {
        const path = report.manifest.targets[0]!.bootstrapSecretDirectory!;
        mkdirSync(path, { mode: 0o700 });
        writeFileSync(join(path, "bootstrap-password"), "retired-secret", { mode: 0o400 });
      },
    },
    {
      name: "integration container is missing",
      mutate: (_stateDirectory, report, docker) =>
        docker.containers.delete(report.manifest.targets[0]!.containerId!),
    },
    {
      name: "rehearsal container is missing",
      mutate: (_stateDirectory, report, docker) =>
        docker.containers.delete(report.manifest.targets[1]!.containerId!),
    },
    {
      name: "container ID changed",
      mutate: (_stateDirectory, report, docker) => {
        const container = docker.containers.get(report.manifest.targets[0]!.containerId!)!;
        container.Id = "9".repeat(64);
      },
    },
    {
      name: "container is stopped",
      mutate: (_stateDirectory, report, docker) => {
        const container = docker.containers.get(report.manifest.targets[0]!.containerId!)!;
        container.State.Running = false;
        container.State.Status = "exited";
      },
    },
    {
      name: "container is unhealthy",
      mutate: (_stateDirectory, report, docker) => {
        const container = docker.containers.get(report.manifest.targets[0]!.containerId!)!;
        container.State.Health = { Status: "unhealthy" };
      },
    },
    {
      name: "wrong pinned image",
      mutate: (_stateDirectory, report, docker) => {
        docker.images.set(postgresReference, postgresImage({
          RepoDigests: [`docker.io/library/postgres@sha256:${"f".repeat(64)}`],
        }));
        const container = docker.containers.get(report.manifest.targets[0]!.containerId!)!;
        container.Config.Image = "postgres:latest";
      },
    },
    {
      name: "wrong network identity",
      mutate: (_stateDirectory, report, docker) => {
        const target = report.manifest.targets[0]!;
        docker.networks.get(target.networkName)!.Id = "9".repeat(64);
      },
    },
    {
      name: "wrong volume attachment",
      mutate: (_stateDirectory, report, docker) => {
        const container = docker.containers.get(report.manifest.targets[0]!.containerId!)!;
        container.Mounts[0]!.Name = "unexpected-volume";
        container.HostConfig.Mounts![0]!.Source = "unexpected-volume";
      },
    },
    {
      name: "unexpected published port",
      mutate: (_stateDirectory, report, docker) => {
        const container = docker.containers.get(report.manifest.targets[0]!.containerId!)!;
        container.HostConfig.PortBindings = { "5432/tcp": [] };
      },
    },
    {
      name: "container configuration drift",
      mutate: (_stateDirectory, report, docker) => {
        const container = docker.containers.get(report.manifest.targets[0]!.containerId!)!;
        container.HostConfig.Privileged = true;
      },
    },
    {
      name: "Docker daemon identity changed",
      mutate: (_stateDirectory, _report, docker) => {
        docker.daemon = { ...safeDaemonInfo, ID: "different-daemon-identity" };
      },
    },
  ];

  for (const scenario of scenarios) {
    const stateDirectory = createStateDirectory();
    const docker = new FakeBootstrapAdapter();
    const factory = new FakeSecretDirectoryFactory();
    const uidDescriptor = Object.getOwnPropertyDescriptor(process, "getuid");
    try {
      await createForTest(docker, createOptions(stateDirectory));
      const report = await withExactTerminalAuthorization(
        () => bootstrapPostgresTargets(docker, {
          environment: safeEnvironment(),
          stateDirectory,
          mountInspector: new FakeSecretMountInspector(),
          secretDirectoryFactory: factory,
        }),
      );
      const mutationCount = docker.mutations.length;
      const entrypointInspectionCount = docker.calls.filter(
        (call) => call === "inspectEntrypointScript",
      ).length;
      const factoryPaths = [...factory.paths];
      const removals = [...factory.removals];
      const retainedCredential = readFileSync(
        join(report.manifest.targets[0]!.secretDirectory!, "application", "connection.json"),
        "utf8",
      );
      scenario.mutate?.(stateDirectory, report, docker);
      const resourceBefore = readFileSync(join(stateDirectory, "manifest.json"));
      const bootstrapBefore = readFileSync(join(stateDirectory, "bootstrap-state.json"));
      const secretBefore = readFileSync(join(stateDirectory, "secret-state.json"));
      const extraOptions = scenario.options?.(
        new FakeSecretMountInspector(),
        factory,
      ) ?? {};
      await assert.rejects(
        () => withExactTerminalAuthorization(
          () => bootstrapPostgresTargets(docker, {
            environment: safeEnvironment(),
            stateDirectory,
            mountInspector: new FakeSecretMountInspector(),
            secretDirectoryFactory: factory,
            ...extraOptions,
          }),
        ),
        (error: unknown) => {
          assert.ok(error instanceof Error, scenario.name);
          assert.equal(error.message.includes(retainedCredential), false, scenario.name);
          assert.equal(error.message.length < 200, true, scenario.name);
          return true;
        },
        scenario.name,
      );
      assert.equal(docker.mutations.length, mutationCount, scenario.name);
      assert.equal(
        docker.calls.filter((call) => call === "inspectEntrypointScript").length,
        entrypointInspectionCount,
        `${scenario.name}: recovery must not run a temporary Docker container`,
      );
      assert.deepEqual(factory.paths, factoryPaths, scenario.name);
      assert.deepEqual(factory.removals, removals, scenario.name);
      assert.deepEqual(readFileSync(join(stateDirectory, "manifest.json")), resourceBefore, scenario.name);
      assert.deepEqual(readFileSync(join(stateDirectory, "bootstrap-state.json")), bootstrapBefore, scenario.name);
      assert.deepEqual(readFileSync(join(stateDirectory, "secret-state.json")), secretBefore, scenario.name);
    } finally {
      if (uidDescriptor) {
        Object.defineProperty(process, "getuid", uidDescriptor);
      }
      rmSync(stateDirectory, { recursive: true, force: true });
      for (const path of factory.paths) {
        rmSync(path, { recursive: true, force: true });
        rmSync(`${path}-saved`, { recursive: true, force: true });
        rmSync(join(path, "application", "connection.json.saved"), {
          recursive: true,
          force: true,
        });
      }
    }
  }
});

test("bootstrap failure injection preserves partial state and stops subsequent mutation", async (t) => {
  const cases = [
    {
      name: "bootstrap create",
      failAt: "integration:bootstrap-create",
      stage: "bootstrap-intent",
      uncertain: false,
    },
    {
      name: "lost bootstrap response",
      loseResponseAt: "integration:bootstrap-create",
      stage: "bootstrap-intent",
      uncertain: true,
    },
    {
      name: "bootstrap startup",
      failAt: "bootstrap:start",
      stage: "bootstrap-running",
      uncertain: false,
    },
    {
      name: "database initialization",
      failExecAt: "bootstrap:sql",
      stage: "bootstrap-running",
      uncertain: false,
    },
    {
      name: "database verification",
      failExecAt: "bootstrap:verify",
      stage: "database-verified",
      uncertain: false,
    },
    {
      name: "bootstrap stop",
      failAt: "bootstrap:stop",
      stage: "bootstrap-retirement-intent",
      uncertain: false,
    },
    {
      name: "bootstrap removal",
      failAt: "bootstrap:remove",
      stage: "bootstrap-stopped",
      uncertain: false,
    },
    {
      name: "final start",
      failAt: "final:start",
      stage: "final-start-intent",
      uncertain: false,
    },
    {
      name: "unexpected final role execution failure",
      failExecAt: "bootstrap:final-role",
      stage: "final-running",
      uncertain: false,
    },
  ] as const;

  for (const scenario of cases) {
    const stateDirectory = createStateDirectory();
    t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
    const docker = new FakeBootstrapAdapter();
    await createForTest(docker, createOptions(stateDirectory));
    if ("failAt" in scenario) docker.failAt = scenario.failAt;
    if ("loseResponseAt" in scenario) docker.loseResponseAt = scenario.loseResponseAt;
    if ("failExecAt" in scenario) docker.failExecAt = scenario.failExecAt;
    const factory = new FakeSecretDirectoryFactory();
    t.after(() => {
      for (const path of factory.paths) rmSync(path, { recursive: true, force: true });
    });

    await assert.rejects(
      () => withExactTerminalAuthorization(
        () => bootstrapPostgresTargets(docker, {
          environment: safeEnvironment(),
          stateDirectory,
          mountInspector: new FakeSecretMountInspector(),
          secretDirectoryFactory: factory,
        }),
      ),
      (error: unknown) => {
        assert.ok(error instanceof BootstrapOperationError);
        assert.equal(error.stage, scenario.stage);
        assert.equal(error.manifest.status, "partial");
        assert.equal(error.manifest.uncertain, scenario.uncertain ? true : undefined);
        return true;
      },
    );

    const durable = parseBootstrapStateManifest(
      JSON.parse(readFileSync(join(stateDirectory, "bootstrap-state.json"), "utf8")),
    );
    assert.equal(durable.status, "partial");
    assert.equal(durable.failureStage, scenario.stage);
    assert.equal(durable.uncertain, scenario.uncertain ? true : undefined);
    assert.equal(docker.mutations.some((operation) => operation.includes("cleanup")), false);
    assert.equal(
      docker.mutations.some((operation) => operation === "final:start"),
      scenario.name === "final start" ||
        scenario.name === "unexpected final role execution failure",
    );
  }
});

test("secret-state persistence failure preserves durable references and stops bootstrap creation", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeBootstrapAdapter();
  await createForTest(docker, createOptions(stateDirectory));
  const factory = new FakeSecretDirectoryFactory();
  t.after(() => {
    for (const path of factory.paths) rmSync(path, { recursive: true, force: true });
  });

  await assert.rejects(
    () => withExactTerminalAuthorization(
      () => bootstrapPostgresTargets(docker, {
        environment: safeEnvironment(),
        stateDirectory,
        mountInspector: new FakeSecretMountInspector(),
        secretDirectoryFactory: factory,
        secretStateWriteObserver: failSecretStateWriteOnce(
          (manifest) => manifest.status === "complete",
        ),
      }),
    ),
    (error: unknown) => {
      assert.ok(error instanceof BootstrapOperationError);
      assert.equal(error.manifest.status, "partial");
      assert.equal(error.stage, "compatibility-verified");
      return true;
    },
  );

  const secretState = parseSecretStateManifest(
    JSON.parse(readFileSync(join(stateDirectory, "secret-state.json"), "utf8")),
  );
  assert.equal(secretState.status, "partial");
  assert.equal(secretState.targets[0]?.applicationCredentialReference.provider, "private-file");
  assert.equal(secretState.targets[1]?.applicationCredentialReference.provider, "private-file");
  assert.equal(docker.mutations.some((operation) => operation.includes("bootstrap:create")), false);
  assert.equal(docker.mutations.some((operation) => operation.includes("cleanup")), false);
});

test("bootstrap primary and partial-state persistence failure preserves prior durable evidence", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeBootstrapAdapter();
  await createForTest(docker, createOptions(stateDirectory));
  const factory = new FakeSecretDirectoryFactory();
  t.after(() => {
    for (const path of factory.paths) rmSync(path, { recursive: true, force: true });
  });

  await assert.rejects(
    () => withExactTerminalAuthorization(
      () => bootstrapPostgresTargets(docker, {
        environment: safeEnvironment(),
        stateDirectory,
        mountInspector: new FakeSecretMountInspector(),
        secretDirectoryFactory: factory,
        manifestWriteObserver: failBootstrapStateWrites(
          (manifest) =>
            manifest.currentStage === "compatibility-verified",
          2,
        ),
      }),
    ),
    (error: unknown) => {
      assert.ok(error instanceof BootstrapOperationError);
      assert.equal(error.stage, "compatibility-verified");
      assert.equal(error.manifest.status, "partial");
      assert.ok(error.manifest.targets[0]?.compatibilityVerifiedAt);
      return true;
    },
  );

  const durable = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  assert.equal(durable.status, "creating");
  assert.equal(durable.currentStage, "compatibility-intent");
  assert.equal(durable.failureStage, undefined);
  assert.equal(durable.targets[0]?.compatibilityVerifiedAt, undefined);
  assert.equal(docker.mutations.some((operation) => operation.includes("bootstrap:create")), false);
});

test("bootstrap CLI parses secret-parent and rejects malformed options", async () => {
  const errors: string[] = [];
  const options = {
    docker: {} as never,
    environment: safeEnvironment(),
    writeError: (value: string) => errors.push(value),
    writeOutput: () => undefined,
  };

  const validSyntaxExit = await runProvisionerCli(
    [
      "bootstrap",
      "--state-dir",
      "/tmp/provisioner-test-state",
      "--secret-parent",
      "/dev/shm",
    ],
    options,
  );

  // The parser accepts the command; execution stops because this test
  // deliberately supplies no Docker bootstrap adapter.
  assert.equal(validSyntaxExit, 2);
  assert.deepEqual(errors, [
    JSON.stringify({ error: "Bootstrap adapter is unavailable" }),
  ]);

  const invalidCommands = [
    ["bootstrap", "--state-dir", "/tmp/state", "--secret-parent"],
    ["bootstrap", "--state-dir", "/tmp/state", "--secret-parent", "/dev/shm", "--secret-parent", "/dev/shm"],
    ["bootstrap", "--state-dir", "/tmp/state", "--state-dir", "/tmp/other"],
    ["bootstrap", "--secret-parent", "/dev/shm"],
  ];

  errors.length = 0;

  for (const command of invalidCommands) {
    assert.equal(await runProvisionerCli(command, options), 2);
  }

  assert.equal(errors.length, invalidCommands.length);
  assert.ok(errors.every((error) => error.includes("error")));
});

test("create CLI rejects caller daemon IDs and fails non-interactively", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();
  const errors: string[] = [];
  const options = {
    docker,
    environment: safeEnvironment(),
    runIdFactory: (() => {
      let index = 0;
      const ids = fixtureRunIds();
      return () => ids[index++ % ids.length]!;
    })(),
    writeError: (value: string) => errors.push(value),
    writeOutput: () => undefined,
  };

  assert.equal(await runProvisionerCli([
    "create",
    "--state-dir",
    stateDirectory,
    "--confirm-daemon-id",
    "different-daemon",
  ], options), 2);
  assert.deepEqual(docker.mutations, []);
  assert.equal(errors.some((error) => error.includes("different-daemon")), false);

  assert.equal(await runProvisionerCli([
    "create",
    "--state-dir",
    stateDirectory,
  ], options), 1);
  assert.deepEqual(docker.mutations, []);
});

test("create rejects wrong or missing images and resource-name collisions before mutation", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();

  docker.images.set(postgresReference, null);
  await assert.rejects(
    () => createForTest(docker, createOptions(stateDirectory)),
    /exact digest-pinned images/,
  );
  assert.deepEqual(docker.mutations, []);

  docker.images.set(postgresReference, postgresImage());
  docker.images.set(nodeReference, null);
  await assert.rejects(
    () => createForTest(docker, createOptions(stateDirectory)),
    /exact digest-pinned images/,
  );
  docker.images.set(nodeReference, nodeImage({ Architecture: "arm64" }));
  await assert.rejects(
    () => createForTest(docker, createOptions(stateDirectory)),
    /exact digest-pinned images/,
  );
  assert.deepEqual(docker.mutations, []);

  docker.images.set(nodeReference, nodeImage());
  docker.images.set(postgresReference, postgresImage({
    RepoDigests: [`docker.io/library/postgres@sha256:${"f".repeat(64)}`],
  }));
  await assert.rejects(
    () => createForTest(docker, createOptions(stateDirectory)),
    /exact digest-pinned images/,
  );
  assert.deepEqual(docker.mutations, []);

  docker.images.set(postgresReference, postgresImage());
  const targets = makePlannedPostgresTargets(fixtureRunIds());
  for (const kind of ["container", "volume", "network"] as const) {
    docker.inventory = {
      containerNames: kind === "container" ? [targets[1].containerName] : [],
      volumeNames: kind === "volume" ? [targets[1].volumeName] : [],
      networkNames: kind === "network" ? [targets[1].networkName] : [],
    };
    await assert.rejects(
      () => createForTest(docker, createOptions(stateDirectory)),
      /resource names already exist/,
    );
  }
  assert.deepEqual(docker.mutations, []);
});

test("create fails closed before mutation for an unsuitable daemon", async (t) => {
  const wrongDaemonDirectory = createStateDirectory();
  t.after(() => rmSync(wrongDaemonDirectory, { recursive: true, force: true }));
  const wrongDaemon = new FakeDockerAdapter();
  wrongDaemon.daemon = { ...safeDaemonInfo, ID: "" };
  await assert.rejects(
    () => createPostgresResources(wrongDaemon, createOptions(wrongDaemonDirectory)),
    /unsuitable or its observed identity/,
  );
  assert.deepEqual(wrongDaemon.mutations, []);
});

test("create CLI reports partial ownership without leaking Docker output", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const result = await runPseudoTerminalChild(
    stateDirectory,
    "EXCLUSIVE CONTROL",
    "partial-cli",
  );
  assert.equal(result.exitCode, 0, result.output);
  assert.equal(result.output.includes("CLI_EXIT:1"), true);
  const errorJson = result.output.match(/CLI_ERROR:(\{.*\})/)?.[1];
  assert.ok(errorJson);
  const report = JSON.parse(errorJson) as {
    failureStage?: string;
    resources?: Array<{ networkId?: string }>;
    pendingResource?: { kind?: string; name?: string };
  };
  assert.equal(report.failureStage, "volume-create");
  assert.ok(report.resources?.[0]?.networkId);
  assert.equal(report.pendingResource?.kind, "volume");
  assert.equal(
    report.pendingResource?.name,
    "cyberconnect-postgres-0b4a1f2c-7d3e-4a56-8b90-123456789abc",
  );
  assert.equal(result.output.includes("SECRET_OUTPUT"), false);
  assert.equal(result.output.includes("MUTATION:network"), true);
  assert.equal(result.output.includes("MUTATION:volume"), true);
  assert.equal(result.output.includes("MUTATION:container"), false);
});

test("create rejects symlinked state paths and manifest files before Docker mutation", async (t) => {
  const root = createStateDirectory();
  const stateDirectory = join(root, "real-state");
  mkdirSync(stateDirectory, { mode: 0o700 });
  const linkedDirectory = join(root, "linked-state");
  symlinkSync(stateDirectory, linkedDirectory, "dir");
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();

  await assert.rejects(
    () => createPostgresResources(docker, {
      ...createOptions(linkedDirectory),
    }),
    /unsafe component/,
  );
  symlinkSync(join(stateDirectory, "missing-manifest-target"), join(stateDirectory, "manifest.json"));
  await assert.rejects(
    () => createForTest(docker, createOptions(stateDirectory)),
    /already contains a manifest/,
  );
  assert.deepEqual(docker.mutations, []);
});

test("every network, volume, and container creation failure preserves state without cleanup", async (t) => {
  const operations = [
    "integration:network-create",
    "integration:volume-create",
    "integration:container-create",
    "rehearsal:network-create",
    "rehearsal:volume-create",
    "rehearsal:container-create",
  ] as const;
  for (const [index, operation] of operations.entries()) {
    const stateDirectory = createStateDirectory();
    t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
    const docker = new FakeDockerAdapter();
    docker.failAt = operation;

    await assert.rejects(
      () => createForTest(docker, createOptions(stateDirectory)),
      (error: unknown) => {
        assert.ok(error instanceof ProvisioningOperationError);
        assert.equal(error.stage, operation.slice(operation.indexOf(":") + 1));
        assert.equal(error.manifest.status, "partial");
        assert.equal(error.message.includes("SECRET_OUTPUT"), false);
        return true;
      },
    );
    const manifest = parseProvisionerManifestText(
      readFileSync(join(stateDirectory, "manifest.json"), "utf8"),
    );
    assert.equal(manifest.status, "partial");
    assert.equal(manifest.failureStage, operation.slice(operation.indexOf(":") + 1));
    assert.equal(docker.mutations.length, index + 1);
    assert.equal(docker.mutations.some((item) => item.includes("cleanup")), false);
    if (index >= 1) assert.ok(manifest.targets[0]?.networkId);
    if (index >= 2) assert.ok(manifest.targets[0]?.volumeCreatedAt);
    if (index >= 3) assert.ok(manifest.targets[0]?.containerId);
    if (index >= 4) assert.ok(manifest.targets[1]?.networkId);
    if (index >= 5) assert.ok(manifest.targets[1]?.volumeCreatedAt);
  }
});

test("lost Docker responses preserve planned identities, record uncertainty, and inspect only read-only", async (t) => {
  const cases = [
    {
      operation: "integration:network-create",
      stage: "network-create",
      inspectCall: "inspectNetwork",
      pendingName: "cyberconnect-postgres-net-0b4a1f2c-7d3e-4a56-8b90-123456789abc",
      expectedMutations: 1,
    },
    {
      operation: "integration:volume-create",
      stage: "volume-create",
      inspectCall: "inspectVolume",
      pendingName: "cyberconnect-postgres-0b4a1f2c-7d3e-4a56-8b90-123456789abc",
      expectedMutations: 2,
    },
    {
      operation: "integration:container-create",
      stage: "container-create",
      inspectCall: "inspectContainer",
      pendingName: "cyberconnect-postgres-db-0b4a1f2c-7d3e-4a56-8b90-123456789abc",
      expectedMutations: 3,
    },
  ] as const;

  for (const scenario of cases) {
    const stateDirectory = createStateDirectory();
    t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
    const docker = new FakeDockerAdapter();
    docker.loseResponseAt = scenario.operation;

    await assert.rejects(
      () => createForTest(docker, createOptions(stateDirectory)),
      (error: unknown) => {
        assert.ok(error instanceof ProvisioningOperationError);
        assert.equal(error.stage, scenario.stage);
        assert.equal(error.manifest.uncertain, true);
        assert.equal(error.manifest.pendingResource?.name, scenario.pendingName);
        if (scenario.stage === "network-create") {
          assert.equal(error.manifest.targets[0]?.networkId, undefined);
        } else {
          assert.ok(error.manifest.targets[0]?.networkId);
        }
        if (scenario.stage === "container-create") {
          assert.ok(error.manifest.targets[0]?.volumeCreatedAt);
        } else {
          assert.equal(error.manifest.targets[0]?.volumeCreatedAt, undefined);
        }
        assert.equal(error.manifest.targets[0]?.containerId, undefined);
        return true;
      },
    );

    const durable = parseProvisionerManifestText(
      readFileSync(join(stateDirectory, "manifest.json"), "utf8"),
    );
    assert.equal(durable.uncertain, true);
    assert.equal(durable.failureStage, scenario.stage);
    assert.equal(durable.pendingResource?.name, scenario.pendingName);
    if (scenario.stage === "network-create") {
      assert.equal(durable.targets[0]?.networkId, undefined);
    } else {
      assert.ok(durable.targets[0]?.networkId);
    }
    if (scenario.stage === "container-create") {
      assert.ok(durable.targets[0]?.volumeCreatedAt);
    } else {
      assert.equal(durable.targets[0]?.volumeCreatedAt, undefined);
    }
    assert.equal(durable.targets[0]?.containerId, undefined);
    assert.equal(docker.calls.includes(scenario.inspectCall), true);
    assert.equal(docker.mutations.length, scenario.expectedMutations);
    assert.equal(docker.mutations.some((operation) => operation.includes("delete")), false);
  }
});

test("resource inspection failures preserve known IDs and stop subsequent creation", async (t) => {
  const cases = [
    ["integration:network-attestation", "network-attestation"],
    ["integration:volume-attestation", "volume-attestation"],
    ["integration:container-attestation", "container-attestation"],
  ] as const;

  for (const [failure, stage] of cases) {
    const stateDirectory = createStateDirectory();
    t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
    const docker = new FakeDockerAdapter();
    docker.failInspectionAt = failure;

    await assert.rejects(
      () => createForTest(docker, createOptions(stateDirectory)),
      (error: unknown) => {
        assert.ok(error instanceof ProvisioningOperationError);
        assert.equal(error.stage, stage);
        assert.equal(error.manifest.uncertain, undefined);
        if (stage === "network-attestation") {
          assert.ok(error.manifest.targets[0]?.networkId);
        } else if (stage === "volume-attestation") {
          assert.ok(error.manifest.targets[0]?.networkId);
          assert.equal(error.manifest.targets[0]?.volumeCreatedAt, undefined);
        } else {
          assert.ok(error.manifest.targets[0]?.networkId);
          assert.ok(error.manifest.targets[0]?.volumeCreatedAt);
          assert.ok(error.manifest.targets[0]?.containerId);
        }
        return true;
      },
    );

    const durable = parseProvisionerManifestText(
      readFileSync(join(stateDirectory, "manifest.json"), "utf8"),
    );
    assert.equal(durable.failureStage, stage);
    assert.equal(docker.mutations.length, stage === "network-attestation" ? 1 :
      stage === "volume-attestation" ? 2 : 3);
    assert.equal(docker.mutations.some((operation) => operation.includes("delete")), false);
  }
});

test("final attestation rejects a running container and preserves its full ID", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();
  docker.invalidContainerState = true;

  await assert.rejects(
    () => createForTest(docker, createOptions(stateDirectory)),
    (error: unknown) => {
      assert.ok(error instanceof ProvisioningOperationError);
      assert.equal(error.stage, "container-attestation");
      assert.ok(error.manifest.targets[0]?.containerId);
      return true;
    },
  );
  const manifest = parseProvisionerManifestText(
    readFileSync(join(stateDirectory, "manifest.json"), "utf8"),
  );
  assert.equal(manifest.status, "partial");
  assert.ok(manifest.targets[0]?.containerId);
  assert.equal(
    docker.containers.get(manifest.targets[0]?.containerId ?? "")?.State.Running,
    true,
  );
  assert.equal(docker.mutations.length, 3);
});

test("manifest update failure preserves the pending resource evidence and performs no cleanup", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => {
    chmodSync(stateDirectory, 0o700);
    rmSync(stateDirectory, { recursive: true, force: true });
  });
  const docker = new FakeDockerAdapter();
  docker.afterMutation = (operation) => {
    if (operation === "integration:network-create") chmodSync(stateDirectory, 0o500);
  };

  await assert.rejects(
    () => createForTest(docker, createOptions(stateDirectory)),
    (error: unknown) => {
      assert.ok(error instanceof ProvisioningOperationError);
      assert.equal(error.stage, "network-create");
      assert.ok(error.manifest.targets[0]?.networkId);
      return true;
    },
  );
  chmodSync(stateDirectory, 0o700);
  const durable = parseProvisionerManifestText(
    readFileSync(join(stateDirectory, "manifest.json"), "utf8"),
  );
  assert.equal(durable.pendingResource?.kind, "network");
  assert.equal(durable.pendingResource?.name, "cyberconnect-postgres-net-0b4a1f2c-7d3e-4a56-8b90-123456789abc");
  assert.equal(docker.mutations.length, 1);
});

test("manifest persistence failures preserve durable evidence at every mutation boundary", async (t) => {
  const cases = [
    {
      name: "before Docker mutation",
      predicate: (manifest: NonSecretProvisionerManifest) =>
        manifest.currentStage === undefined,
      expectedStage: undefined,
      expectedMutations: 0,
    },
    {
      name: "after network creation",
      predicate: (manifest: NonSecretProvisionerManifest) =>
        manifest.currentStage === "network-create" &&
        manifest.targets[0]?.networkId !== undefined,
      expectedStage: "network-create",
      expectedMutations: 1,
    },
    {
      name: "after volume creation",
      predicate: (manifest: NonSecretProvisionerManifest) =>
        manifest.currentStage === "volume-attestation" &&
        manifest.targets[0]?.volumeCreatedAt === undefined,
      expectedStage: "volume-attestation",
      expectedMutations: 2,
    },
    {
      name: "after container creation",
      predicate: (manifest: NonSecretProvisionerManifest) =>
        manifest.currentStage === "container-create" &&
        manifest.targets[0]?.containerId !== undefined,
      expectedStage: "container-create",
      expectedMutations: 3,
    },
    {
      name: "during final manifest finalization",
      predicate: (manifest: NonSecretProvisionerManifest) =>
        manifest.currentStage === "manifest-finalize" &&
        manifest.status === "creating",
      expectedStage: "manifest-finalize",
      expectedMutations: 6,
    },
    {
      name: "during final target completion",
      predicate: (manifest: NonSecretProvisionerManifest) =>
        manifest.status === "complete",
      expectedStage: "manifest-finalize",
      expectedMutations: 6,
    },
  ] as const;

  for (const scenario of cases) {
    const stateDirectory = createStateDirectory();
    t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
    const docker = new FakeDockerAdapter();
    const options = {
      ...createOptions(stateDirectory),
      manifestWriteObserver: failManifestWriteOnce(scenario.predicate),
    };

    await assert.rejects(
      () => createForTest(docker, options),
      (error: unknown) => {
        if (scenario.expectedStage === undefined) {
          assert.ok(error instanceof Error);
          assert.equal(error instanceof ProvisioningOperationError, false);
        } else {
          assert.ok(error instanceof ProvisioningOperationError);
          assert.equal(error.stage, scenario.expectedStage);
          assert.equal(error.manifest.status, "partial");
        }
        return true;
      },
    );

    assert.equal(docker.mutations.length, scenario.expectedMutations);
    assert.equal(docker.mutations.some((operation) => operation.includes("delete")), false);
    if (scenario.expectedStage === undefined) {
      assert.throws(
        () => lstatSync(join(stateDirectory, "manifest.json")),
        /ENOENT/,
      );
      continue;
    }

    const durable = parseProvisionerManifestText(
      readFileSync(join(stateDirectory, "manifest.json"), "utf8"),
    );
    assert.equal(durable.status, "partial");
    assert.equal(durable.failureStage, scenario.expectedStage);
    if (scenario.expectedStage === "network-create") {
      assert.ok(durable.targets[0]?.networkId);
      assert.equal(durable.targets[0]?.volumeCreatedAt, undefined);
    } else if (scenario.expectedStage === "volume-attestation") {
      assert.ok(durable.targets[0]?.networkId);
      assert.equal(durable.targets[0]?.volumeCreatedAt, undefined);
    } else if (scenario.expectedStage === "container-create") {
      assert.ok(durable.targets[0]?.networkId);
      assert.ok(durable.targets[0]?.volumeCreatedAt);
      assert.ok(durable.targets[0]?.containerId);
    } else if (scenario.expectedStage === "manifest-finalize") {
      assert.ok(durable.targets[0]?.containerId);
      assert.ok(durable.targets[1]?.containerId);
    }
  }
});

test("failure of primary and partial manifest persistence preserves prior durable evidence", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();
  const options = {
    ...createOptions(stateDirectory),
    manifestWriteObserver: failManifestWrites(
      (manifest) =>
        manifest.currentStage === "network-create" &&
        manifest.targets[0]?.networkId !== undefined,
      2,
    ),
  };

  await assert.rejects(
    () => createForTest(docker, options),
    (error: unknown) => {
      assert.ok(error instanceof ProvisioningOperationError);
      assert.equal(error.stage, "network-create");
      assert.equal(error.manifest.status, "partial");
      assert.ok(error.manifest.targets[0]?.networkId);
      assert.equal(error.manifest.targets[0]?.volumeCreatedAt, undefined);
      assert.equal(error.manifest.targets[0]?.containerId, undefined);
      return true;
    },
  );

  const durable = parseProvisionerManifestText(
    readFileSync(join(stateDirectory, "manifest.json"), "utf8"),
  );
  assert.equal(durable.status, "creating");
  assert.equal(durable.currentStage, "network-create");
  assert.equal(durable.failureStage, undefined);
  assert.equal(durable.pendingResource?.kind, "network");
  assert.equal(durable.pendingResource?.name, "cyberconnect-postgres-net-0b4a1f2c-7d3e-4a56-8b90-123456789abc");
  assert.equal(durable.targets[0]?.networkId, undefined);
  assert.equal(durable.targets[0]?.volumeCreatedAt, undefined);
  assert.equal(durable.targets[0]?.containerId, undefined);
  assert.equal(docker.mutations.length, 1);
  assert.equal(docker.mutations.some((operation) => operation.includes("delete")), false);
});

test("partial two-target provisioning preserves both target identities and operation states", async (t) => {
  const cases = [
    {
      failAt: "integration:container-create",
      stage: "container-create",
      pendingPurpose: "integration",
      expectedMutations: ["integration:network-create", "integration:volume-create",
        "integration:container-create"],
    },
    {
      failAt: "rehearsal:volume-create",
      stage: "volume-create",
      pendingPurpose: "rehearsal",
      expectedMutations: ["integration:network-create", "integration:volume-create",
        "integration:container-create", "rehearsal:network-create",
        "rehearsal:volume-create"],
    },
  ] as const;

  for (const scenario of cases) {
    const stateDirectory = createStateDirectory();
    t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
    const docker = new FakeDockerAdapter();
    docker.failAt = scenario.failAt;

    await assert.rejects(
      () => createForTest(docker, createOptions(stateDirectory)),
      (error: unknown) => {
        assert.ok(error instanceof ProvisioningOperationError);
        assert.equal(error.stage, scenario.stage);
        assert.equal(error.manifest.status, "partial");
        assert.equal(error.manifest.pendingResource?.purpose, scenario.pendingPurpose);
        assert.equal(error.manifest.targets[0]?.runId, integrationRunId);
        assert.equal(error.manifest.targets[1]?.runId, rehearsalRunId);
        assert.notEqual(
          error.manifest.targets[0]?.containerName,
          error.manifest.targets[1]?.containerName,
        );
        assert.notEqual(
          error.manifest.targets[0]?.volumeName,
          error.manifest.targets[1]?.volumeName,
        );
        assert.notEqual(
          error.manifest.targets[0]?.networkName,
          error.manifest.targets[1]?.networkName,
        );
        return true;
      },
    );

    const durable = parseProvisionerManifestText(
      readFileSync(join(stateDirectory, "manifest.json"), "utf8"),
    );
    assert.equal(durable.status, "partial");
    assert.equal(durable.failureStage, scenario.stage);
    assert.deepEqual(docker.mutations, [...scenario.expectedMutations]);
    assert.equal(durable.targets[0]?.runId, integrationRunId);
    assert.equal(durable.targets[1]?.runId, rehearsalRunId);
    assert.equal(docker.mutations.some((operation) => operation.includes("delete")), false);
  }
});

test("resume re-attests persisted integration IDs and provisions the original rehearsal plan", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();
  const manifestPath = join(stateDirectory, "manifest.json");
  docker.manifestPathToObserve = manifestPath;
  const partial = await createPartialIntegrationForResume(docker, stateDirectory);
  const [integrationBefore, rehearsalBefore] = partial.targets;
  assert.equal(partial.failureStage, "container-attestation");
  assert.ok(integrationBefore.networkId);
  assert.ok(integrationBefore.containerId);
  assert.equal(integrationBefore.containerCreatedAt, undefined);
  assert.equal(rehearsalBefore.runId, rehearsalRunId);
  const initialMutationCount = docker.mutations.length;

  let generatedRunIds = 0;
  const output: string[] = [];
  const exitCode = await withExactTerminalAuthorization(() => runProvisionerCli(
    ["resume", "--state-dir", stateDirectory],
    {
      docker,
      environment: safeEnvironment(),
      runIdFactory: () => {
        generatedRunIds += 1;
        return integrationRunId;
      },
      writeOutput: (value) => output.push(value),
      writeError: (value) => output.push(value),
    },
  ));
  assert.equal(exitCode, 0);
  assert.equal(generatedRunIds, 0);
  const report = JSON.parse(output[0]!) as ProvisioningResumeReport;
  assert.equal(report.command, "resume");
  assert.equal(report.alreadyComplete, false);
  assert.equal(report.manifest.status, "complete");

  const [integrationAfter, rehearsalAfter] = report.manifest.targets;
  assert.equal(integrationAfter.runId, integrationBefore.runId);
  assert.equal(integrationAfter.networkId, integrationBefore.networkId);
  assert.equal(integrationAfter.volumeName, integrationBefore.volumeName);
  assert.equal(integrationAfter.containerId, integrationBefore.containerId);
  assert.equal(integrationAfter.containerCreatedAt, docker.containers.get(integrationBefore.containerId!)?.Created);
  assert.equal(rehearsalAfter.runId, rehearsalBefore.runId);
  assert.equal(rehearsalAfter.networkName, rehearsalBefore.networkName);
  assert.equal(rehearsalAfter.volumeName, rehearsalBefore.volumeName);
  assert.ok(rehearsalAfter.networkId);
  assert.ok(rehearsalAfter.containerId);
  assert.ok(rehearsalAfter.containerCreatedAt);
  assert.equal(integrationAfter.networkCreatedAt, "2026-12-12T23:53:13.899Z");
  assert.equal(rehearsalAfter.networkCreatedAt, "2026-12-12T23:53:13.899Z");
  assert.ok(docker.networkInspectionRequests.includes(integrationBefore.networkId!));
  assert.ok(docker.containerInspectionRequests.includes(integrationBefore.containerId!));
  assert.deepEqual(docker.mutations.slice(initialMutationCount), [
    "rehearsal:network-create",
    "rehearsal:volume-create",
    "rehearsal:container-create",
  ]);
  for (const intent of docker.mutationIntents.slice(initialMutationCount)) {
    const persistedIntent = parseProvisionerManifestText(intent.manifest);
    assert.equal(persistedIntent.currentStage, intent.operation.slice("rehearsal:".length) as ProvisioningStage);
    assert.equal(persistedIntent.pendingResource?.purpose, "rehearsal");
  }
  assert.equal(docker.mutations.some((operation) => operation.includes("bootstrap")), false);

  const mutationCount = docker.mutations.length;
  const repeated = await withExactTerminalAuthorization(() => resumePostgresResources(docker, {
    environment: safeEnvironment(),
    stateDirectory,
  }));
  assert.equal(repeated.alreadyComplete, true);
  assert.equal(docker.mutations.length, mutationCount);
});

test("resume accepts a 99-minute integration container only through recovery policy", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();
  const partial = await createPartialIntegrationForResume(docker, stateDirectory);
  const integration = partial.targets[0]!;
  const container = docker.containers.get(integration.containerId!)!;
  const volume = docker.volumes.get(integration.volumeName)!;
  container.Created = new Date(Date.now() - 99 * 60_000).toISOString();
  volume.CreatedAt = new Date(Date.parse(container.Created) - 10_000).toISOString();
  const manifestPath = join(stateDirectory, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as NonSecretProvisionerManifest;
  (manifest.targets[0] as { volumeCreatedAt?: string }).volumeCreatedAt = volume.CreatedAt;
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  const mutationCount = docker.mutations.length;

  const resumed = await withExactTerminalAuthorization(() => resumePostgresResources(docker, {
    environment: safeEnvironment(),
    stateDirectory,
  }));

  assert.equal(resumed.manifest.status, "complete");
  assert.equal(resumed.manifest.targets[0]?.containerId, integration.containerId);
  assert.equal(resumed.manifest.targets[0]?.containerCreatedAt, container.Created);
  assert.equal(docker.mutations.slice(mutationCount).includes("integration:container-create"), false);
});

test("resume rejects altered, mismatched, missing, unexpected, and unauthorized state without mutation", async (t) => {
  const scenarios: Array<{
    name: string;
    alter: (stateDirectory: string, docker: FakeDockerAdapter) => void;
  }> = [
    {
      name: "altered schema",
      alter: (stateDirectory) => {
        const path = join(stateDirectory, "manifest.json");
        const manifest = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
        manifest.schemaVersion = 99;
        writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
      },
    },
    {
      name: "altered ownership labels",
      alter: (stateDirectory) => {
        const path = join(stateDirectory, "manifest.json");
        const manifest = JSON.parse(readFileSync(path, "utf8")) as NonSecretProvisionerManifest;
        (manifest.targets[0]!.labels as Record<string, string>)[
          "com.cyberconnect.disposable-postgres.run-id"
        ] = rehearsalRunId;
        writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
      },
    },
    {
      name: "mismatched recorded network ID",
      alter: (stateDirectory) => {
        const path = join(stateDirectory, "manifest.json");
        const manifest = JSON.parse(readFileSync(path, "utf8")) as NonSecretProvisionerManifest;
        (manifest.targets[0] as { networkId?: string }).networkId = "f".repeat(64);
        writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
      },
    },
    {
      name: "missing recorded container",
      alter: (_stateDirectory, docker) => {
        const container = [...docker.containers.values()].find((item) =>
          item.Config.Labels?.["com.cyberconnect.disposable-postgres.run-id"] === integrationRunId
        )!;
        docker.containers.delete(container.Id);
        const containerName = [...docker.containerNames].find(([, item]) => item.Id === container.Id)?.[0];
        if (containerName) docker.containerNames.delete(containerName);
      },
    },
    {
      name: "unexpected rehearsal network by planned name",
      alter: (_stateDirectory, docker) => {
        docker.inventory = {
          ...docker.inventory,
          networkNames: [`cyberconnect-postgres-net-${rehearsalRunId}`],
        };
      },
    },
    {
      name: "changed daemon identity",
      alter: (_stateDirectory, docker) => {
        docker.daemon = { ...safeDaemonInfo, ID: "different-daemon-identity" };
      },
    },
    {
      name: "unsafe manifest permissions",
      alter: (stateDirectory) => chmodSync(join(stateDirectory, "manifest.json"), 0o644),
    },
  ];

  for (const scenario of scenarios) {
    const stateDirectory = createStateDirectory();
    t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
    const docker = new FakeDockerAdapter();
    await createPartialIntegrationForResume(docker, stateDirectory);
    scenario.alter(stateDirectory, docker);
    const before = [...docker.mutations];
    await assert.rejects(
      () => withExactTerminalAuthorization(() => resumePostgresResources(docker, {
        environment: safeEnvironment(),
        stateDirectory,
      })),
    );
    assert.deepEqual(docker.mutations, before, scenario.name);
  }
});

test("resume survives a manifest persistence failure without losing recorded ownership", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();
  const original = await createPartialIntegrationForResume(docker, stateDirectory);
  let failOnce = true;

  await assert.rejects(
    () => withExactTerminalAuthorization(() => resumePostgresResources(docker, {
      environment: safeEnvironment(),
      stateDirectory,
      manifestWriteObserver: (manifest) => {
        if (failOnce && manifest.targets[0]!.containerCreatedAt !== undefined) {
          failOnce = false;
          throw new Error("injected recovery manifest persistence failure");
        }
      },
    })),
    /injected recovery manifest persistence failure/,
  );
  const durable = parseProvisionerManifestText(readFileSync(join(stateDirectory, "manifest.json"), "utf8"));
  assert.equal(durable.targets[0]?.containerId, original.targets[0]?.containerId);
  assert.equal(durable.targets[0]?.networkId, original.targets[0]?.networkId);
  assert.equal(durable.targets[0]?.containerCreatedAt, undefined);
  assert.equal(docker.mutations.length, 3);

  const resumed = await withExactTerminalAuthorization(() => resumePostgresResources(docker, {
    environment: safeEnvironment(),
    stateDirectory,
  }));
  assert.equal(resumed.manifest.status, "complete");
  assert.equal(docker.mutations.filter((operation) => operation === "integration:container-create").length, 1);
});

test("resume replaces a host-observation network timestamp with Docker Created from the recorded ID", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();
  const manifestPath = join(stateDirectory, "manifest.json");
  const initial = await createPartialIntegrationForResume(docker, stateDirectory);
  const recordedNetworkId = initial.targets[0]!.networkId;
  const altered = JSON.parse(readFileSync(manifestPath, "utf8")) as NonSecretProvisionerManifest;
  (altered.targets[0] as { networkCreatedAt?: string }).networkCreatedAt =
    "2026-12-13T00:00:00.000Z";
  writeFileSync(manifestPath, `${JSON.stringify(altered, null, 2)}\n`);

  const resumed = await withExactTerminalAuthorization(() => resumePostgresResources(docker, {
    environment: safeEnvironment(),
    stateDirectory,
  }));
  assert.equal(resumed.manifest.targets[0]?.networkId, recordedNetworkId);
  assert.equal(resumed.manifest.targets[0]?.networkCreatedAt, "2026-12-12T23:53:13.899Z");
  assert.ok(docker.networkInspectionRequests.includes(recordedNetworkId!));
});

test("diagnose passes all integration checks without mutations or manifest writes", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();
  await createPartialIntegrationForResume(docker, stateDirectory);
  const manifestPath = join(stateDirectory, "manifest.json");
  const manifestBefore = readFileSync(manifestPath);
  const mutationsBefore = [...docker.mutations];
  const diagnosticSecret = "diagnostic-secret-must-not-be-printed";
  const output: string[] = [];

  const exitCode = await runProvisionerCli(["diagnose", "--state-dir", stateDirectory], {
    docker,
    environment: { ...safeEnvironment(), POSTGRES_PASSWORD: diagnosticSecret },
    writeOutput: (value) => output.push(value),
    writeError: (value) => output.push(value),
  });
  const report = JSON.parse(output[0]!) as ProvisionerDiagnosticReport;

  assert.equal(exitCode, 0);
  assert.equal(report.command, "diagnose");
  assert.equal(report.readOnly, true);
  assert.equal(report.status, "passed");
  assert.deepEqual(report.checks
    .filter((check) => check.stage !== "network" && check.stage !== "safety-proof")
    .map((check) => check.stage), [
    "state-directory",
    "manifest",
    "daemon",
    "images",
    "inventory",
    "volume",
    "container",
  ]);
  assert.deepEqual(report.checks.filter((check) => check.stage === "network").map((check) => check.check), [
    "network-inspection",
    "network-id",
    "network-created",
    "network-name",
    "network-driver-scope",
    "network-internal",
    "network-labels",
    "network-attachment",
  ]);
  assert.ok(report.checks.every((check) => check.passed));
  assert.equal(report.checks.find((check) => check.check === "final-proof")?.passed, true);
  assert.equal(output.join("\n").includes(diagnosticSecret), false);
  assert.deepEqual(docker.mutations, mutationsBefore);
  assert.deepEqual(readFileSync(manifestPath), manifestBefore);
});

test("diagnose reports recovery eligibility for a 99-minute never-started integration container", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();
  await createPartialIntegrationForResume(docker, stateDirectory);
  const manifestPath = join(stateDirectory, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as NonSecretProvisionerManifest;
  const integration = manifest.targets[0]!;
  const container = docker.containers.get(integration.containerId!)!;
  const volume = docker.volumes.get(integration.volumeName)!;
  container.Created = new Date(Date.now() - 99 * 60_000).toISOString();
  volume.CreatedAt = new Date(Date.parse(container.Created) - 10_000).toISOString();
  (manifest.targets[0] as { volumeCreatedAt?: string }).volumeCreatedAt = volume.CreatedAt;
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  const manifestBefore = readFileSync(manifestPath);
  const mutationsBefore = [...docker.mutations];
  const output: string[] = [];

  const exitCode = await runProvisionerCli(["diagnose", "--state-dir", stateDirectory], {
    docker,
    environment: safeEnvironment(),
    writeOutput: (value) => output.push(value),
    writeError: (value) => output.push(value),
  });
  const report = JSON.parse(output[0]!) as ProvisionerDiagnosticReport;

  assert.equal(exitCode, 0);
  assert.equal(report.status, "passed");
  assert.equal(report.checks.find((check) => check.check === "container-age-within-limit")?.passed, true);
  assert.equal(report.checks.find((check) => check.check === "recovery-never-started")?.passed, true);
  assert.equal(report.checks.find((check) => check.check === "recovery-age-eligibility")?.passed, true);
  assert.deepEqual(docker.mutations, mutationsBefore);
  assert.deepEqual(readFileSync(manifestPath), manifestBefore);
});

test("diagnose rejects extended age when a created container has StartedAt populated", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();
  await createPartialIntegrationForResume(docker, stateDirectory);
  const manifestPath = join(stateDirectory, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as NonSecretProvisionerManifest;
  const integration = manifest.targets[0]!;
  const container = docker.containers.get(integration.containerId!)!;
  const volume = docker.volumes.get(integration.volumeName)!;
  container.Created = new Date(Date.now() - 99 * 60_000).toISOString();
  container.State.StartedAt = new Date(Date.now() - 98 * 60_000).toISOString();
  volume.CreatedAt = new Date(Date.parse(container.Created) - 10_000).toISOString();
  (manifest.targets[0] as { volumeCreatedAt?: string }).volumeCreatedAt = volume.CreatedAt;
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  const manifestBefore = readFileSync(manifestPath);
  const mutationsBefore = [...docker.mutations];
  const output: string[] = [];

  const exitCode = await runProvisionerCli(["diagnose", "--state-dir", stateDirectory], {
    docker,
    environment: safeEnvironment(),
    writeOutput: (value) => output.push(value),
    writeError: (value) => output.push(value),
  });
  const report = JSON.parse(output[0]!) as ProvisionerDiagnosticReport;

  assert.equal(exitCode, 1);
  assert.equal(report.failedStage, "safety-proof");
  assert.equal(report.checks.find((check) => check.check === "container-age-within-limit")?.passed, false);
  assert.equal(report.checks.find((check) => check.check === "recovery-never-started")?.passed, false);
  assert.equal(report.checks.find((check) => check.check === "recovery-age-eligibility")?.passed, false);
  assert.deepEqual(docker.mutations, mutationsBefore);
  assert.deepEqual(readFileSync(manifestPath), manifestBefore);
});

test("diagnose reports a network timestamp mismatch without mutating resources or manifest", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();
  await createPartialIntegrationForResume(docker, stateDirectory);
  const manifestPath = join(stateDirectory, "manifest.json");
  const manifestBefore = readFileSync(manifestPath);
  const mutationsBefore = [...docker.mutations];
  const integrationNetwork = docker.networks.get(
    `cyberconnect-postgres-net-${integrationRunId}`,
  )!;
  integrationNetwork.Created = "2026-12-12T23:53:14.000000000Z";
  const diagnosticSecret = "diagnostic-secret-must-not-be-printed";
  const output: string[] = [];

  const exitCode = await runProvisionerCli(["diagnose", "--state-dir", stateDirectory], {
    docker,
    environment: { ...safeEnvironment(), POSTGRES_PASSWORD: diagnosticSecret },
    writeOutput: (value) => output.push(value),
    writeError: (value) => output.push(value),
  });
  const report = JSON.parse(output[0]!) as ProvisionerDiagnosticReport;

  assert.equal(exitCode, 1);
  assert.equal(report.status, "failed");
  assert.equal(report.failedStage, "network");
  assert.match(report.message, /timestamp/);
  assert.equal(report.checks.find((check) => check.check === "network-id")?.passed, true);
  assert.equal(report.checks.find((check) => check.check === "network-created")?.passed, false);
  assert.equal(report.checks.find((check) => check.check === "network-name")?.passed, true);
  assert.equal(report.checks.find((check) => check.check === "network-labels")?.passed, true);
  assert.equal(output.join("\n").includes(diagnosticSecret), false);
  assert.deepEqual(docker.mutations, mutationsBefore);
  assert.deepEqual(readFileSync(manifestPath), manifestBefore);
});

test("diagnose reports the allowlisted safety-proof assertion without mutating state", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();
  await createPartialIntegrationForResume(docker, stateDirectory);
  const manifestPath = join(stateDirectory, "manifest.json");
  const manifestBefore = readFileSync(manifestPath);
  const mutationsBefore = [...docker.mutations];
  const integrationContainer = [...docker.containers.values()].find((container) =>
    container.Config.Labels?.["com.cyberconnect.disposable-postgres.run-id"] === integrationRunId
  )!;
  integrationContainer.Mounts[0]!.Destination = "/tmp";
  const output: string[] = [];

  const exitCode = await runProvisionerCli(["diagnose", "--state-dir", stateDirectory], {
    docker,
    environment: safeEnvironment(),
    writeOutput: (value) => output.push(value),
    writeError: (value) => output.push(value),
  });
  const report = JSON.parse(output[0]!) as ProvisionerDiagnosticReport;
  const proofCheck = report.checks.find((check) => check.check === "final-proof");

  assert.equal(exitCode, 1);
  assert.equal(report.failedStage, "safety-proof");
  assert.equal(proofCheck?.passed, false);
  assert.equal(proofCheck?.message, "PostgreSQL data volume must be fresh, run-owned, and exclusively attached");
  assert.equal(output.join("\n").includes("PGDATA="), false);
  assert.deepEqual(docker.mutations, mutationsBefore);
  assert.deepEqual(readFileSync(manifestPath), manifestBefore);
});

test("diagnose identifies the exact shared privilege predicate without mutating state", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();
  await createPartialIntegrationForResume(docker, stateDirectory);
  const manifestPath = join(stateDirectory, "manifest.json");
  const manifestBefore = readFileSync(manifestPath);
  const mutationsBefore = [...docker.mutations];
  const integrationContainer = [...docker.containers.values()].find((container) =>
    container.Config.Labels?.["com.cyberconnect.disposable-postgres.run-id"] === integrationRunId
  )!;
  integrationContainer.HostConfig.Privileged = true;
  const output: string[] = [];

  const exitCode = await runProvisionerCli(["diagnose", "--state-dir", stateDirectory], {
    docker,
    environment: safeEnvironment(),
    writeOutput: (value) => output.push(value),
    writeError: (value) => output.push(value),
  });
  const report = JSON.parse(output[0]!) as ProvisionerDiagnosticReport;
  const privilegeCheck = report.checks.find((check) => check.check === "privileged");

  assert.equal(integrationContainer.HostConfig.Privileged, true);
  assert.equal(exitCode, 1);
  assert.equal(report.failedStage, "safety-proof");
  assert.equal(privilegeCheck?.passed, false);
  assert.equal(privilegeCheck?.message, "Container must not run privileged.");
  assert.deepEqual(docker.mutations, mutationsBefore);
  assert.deepEqual(readFileSync(manifestPath), manifestBefore);
});

test("network timestamp persistence interruption retains the ID and resumes from inspection", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();
  await createPartialIntegrationForResume(docker, stateDirectory);
  const expectedCreatedAt = "2026-12-12T23:53:13.899Z";
  const failTimestampPersistence = (manifest: NonSecretProvisionerManifest) => {
    if (manifest.targets[1]!.networkCreatedAt === expectedCreatedAt) {
      throw new Error("injected Docker network timestamp persistence failure");
    }
  };

  await assert.rejects(
    () => withExactTerminalAuthorization(() => resumePostgresResources(docker, {
      environment: safeEnvironment(),
      stateDirectory,
      manifestWriteObserver: failTimestampPersistence,
    })),
    /PostgreSQL resource creation failed closed/,
  );
  const manifestPath = join(stateDirectory, "manifest.json");
  const interrupted = parseProvisionerManifestText(readFileSync(manifestPath, "utf8"));
  assert.equal(interrupted.targets[1]?.networkId, docker.networks.get(interrupted.targets[1]!.networkName)?.Id);
  assert.equal(interrupted.targets[1]?.networkCreatedAt, undefined);
  assert.equal(interrupted.currentStage, "network-attestation");

  const resumed = await withExactTerminalAuthorization(() => resumePostgresResources(docker, {
    environment: safeEnvironment(),
    stateDirectory,
  }));
  assert.equal(resumed.manifest.status, "complete");
  assert.equal(resumed.manifest.targets[1]?.networkCreatedAt, expectedCreatedAt);
  assert.equal(docker.mutations.filter((operation) => operation === "rehearsal:network-create").length, 1);
});

test("resume checkpoints rehearsal identity and continues without recreating it", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();
  await createPartialIntegrationForResume(docker, stateDirectory);
  let failOnce = true;

  await assert.rejects(
    () => withExactTerminalAuthorization(() => resumePostgresResources(docker, {
      environment: safeEnvironment(),
      stateDirectory,
      manifestWriteObserver: (manifest) => {
        if (failOnce && manifest.targets[1]!.networkId !== undefined) {
          failOnce = false;
          throw new Error("injected rehearsal identity persistence failure");
        }
      },
    })),
    /PostgreSQL resource creation failed closed/,
  );
  const partial = parseProvisionerManifestText(readFileSync(join(stateDirectory, "manifest.json"), "utf8"));
  assert.equal(partial.status, "partial");
  assert.ok(partial.targets[1]?.networkId);
  assert.equal(partial.targets[1]?.volumeCreatedAt, undefined);
  assert.equal(docker.mutations.filter((operation) => operation === "rehearsal:network-create").length, 1);

  const resumed = await withExactTerminalAuthorization(() => resumePostgresResources(docker, {
    environment: safeEnvironment(),
    stateDirectory,
  }));
  assert.equal(resumed.manifest.status, "complete");
  assert.equal(docker.mutations.filter((operation) => operation === "rehearsal:network-create").length, 1);
  assert.equal(docker.mutations.filter((operation) => operation === "rehearsal:volume-create").length, 1);
  assert.equal(docker.mutations.filter((operation) => operation === "rehearsal:container-create").length, 1);
});

test("resume refuses to adopt a resource created before its identity was persisted", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();
  await createPartialIntegrationForResume(docker, stateDirectory);
  docker.afterMutation = (operation) => {
    if (operation === "rehearsal:network-create") {
      docker.afterMutation = undefined;
      throw new Error("simulated interruption after network creation");
    }
  };

  await assert.rejects(
    () => withExactTerminalAuthorization(() => resumePostgresResources(docker, {
      environment: safeEnvironment(),
      stateDirectory,
    })),
    /PostgreSQL resource creation failed closed/,
  );
  const partial = parseProvisionerManifestText(readFileSync(join(stateDirectory, "manifest.json"), "utf8"));
  assert.equal(partial.status, "partial");
  assert.equal(partial.targets[1]?.networkId, undefined);
  assert.equal(partial.pendingResource?.kind, "network");
  const mutationCount = docker.mutations.length;

  await assert.rejects(
    () => withExactTerminalAuthorization(() => resumePostgresResources(docker, {
      environment: safeEnvironment(),
      stateDirectory,
    })),
    (error: unknown) =>
      error instanceof ProvisioningOperationError && error.stage === "network-create",
  );
  assert.equal(docker.mutations.length, mutationCount);
});

test("manifest parser rejects malformed, duplicate-run, and secret-bearing state", () => {
  const docker = new FakeDockerAdapter();
  const targets = makePlannedPostgresTargets(fixtureRunIds());
  const manifest = {
    schemaVersion: 2,
    status: "creating",
    updatedAt: new Date().toISOString(),
    daemonId: safeDaemonInfo.ID,
    operatorConfirmedExclusiveDaemonControl: true,
    postgresImageReference: postgresReference,
    targets: targets.map((target) => ({
      purpose: target.purpose,
      runId: target.runId,
      containerName: target.containerName,
      volumeName: target.volumeName,
      networkName: target.networkName,
      networkAlias: target.networkAlias,
      labels: target.containerLabels,
      volumeLabels: target.volumeLabels,
      networkLabels: target.networkLabels,
    })),
  };
  const text = `${JSON.stringify(manifest, null, 2)}\n`;
  assert.equal(parseProvisionerManifestText(text).targets.length, 2);
  assert.throws(() => parseProvisionerManifestText("not-json"));
  assert.throws(() => parseProvisionerManifestText(`${text.trim()} `));
  assert.throws(() => parseProvisionerManifestText(
    `${JSON.stringify({
      ...manifest,
      password: "must-not-be-accepted",
    }, null, 2)}\n`,
  ));
  assert.throws(() => parseProvisionerManifestText(
    `${JSON.stringify({
      ...manifest,
      targets: [manifest.targets[0], { ...manifest.targets[1], runId: manifest.targets[0]?.runId }],
    }, null, 2)}\n`,
  ));
  assert.deepEqual(docker.mutations, []);
});

test("read-only plan and image verification issue only inspection commands", async () => {
  const calls: Array<{
    executable: string;
    args: readonly string[];
    options: DockerExecutionOptions;
  }> = [];
  const images = new Map([
    [postgresReference, postgresImage()],
    [nodeReference, nodeImage()],
  ]);
  const executor: DockerCommandExecutor = async (executable, args, options) => {
    calls.push({ executable, args, options });
    const key = args.join(" ");
    if (key === "context show") {
      return { exitCode: 0, stdout: "default\n" };
    }
    if (args[0] === "context" && args[1] === "inspect") {
      return { exitCode: 0, stdout: JSON.stringify(safeContext) };
    }
    if (args[0] === "info") {
      return { exitCode: 0, stdout: JSON.stringify(safeDaemonInfo) };
    }
    if (args[0] === "image" && args[1] === "inspect") {
      const image = images.get(args[2] ?? "");
      return image
        ? { exitCode: 0, stdout: JSON.stringify(image) }
        : { exitCode: 1, stdout: "" };
    }
    if (args[0] === "ps" || args[0] === "volume" || args[0] === "network") {
      return { exitCode: 0, stdout: "" };
    }
    return { exitCode: 99, stdout: "SECRET_OUTPUT_MUST_NOT_LEAK" };
  };
  const adapter = new DockerCommandAdapter(executor, safeEnvironment());
  const output: string[] = [];
  const cliOptions = {
    docker: adapter,
    environment: safeEnvironment(),
    runIdFactory: (() => {
      const ids = [integrationRunId, rehearsalRunId];
      return () => ids.shift() ?? rehearsalRunId;
    })(),
    writeOutput: (value: string) => output.push(value),
    writeError: (value: string) => output.push(value),
  };

  assert.equal(await runProvisionerCli(["plan"], cliOptions), 0);
  assert.equal(await runProvisionerCli(["images", "verify"], cliOptions), 0);
  const allowedCommands = new Set([
    "context show",
    "context inspect",
    "info",
    "image inspect",
    "ps",
    "volume ls",
    "network ls",
  ]);
  for (const call of calls) {
    assert.equal(call.executable, "docker");
    assert.equal(call.options.shell, false);
    assert.ok(call.options.timeoutMs > 0);
    assert.ok(call.options.maxBufferBytes > 0);
    const command = call.args[0] === "ps" || call.args[0] === "info"
      ? call.args[0]
      : call.args.slice(0, 2).join(" ");
    assert.equal(allowedCommands.has(command), true);
  }
  assert.equal(output.some((value) => value.includes("SECRET_OUTPUT_MUST_NOT_LEAK")), false);
});

test("Docker adapter invokes the executable with argv and rejects context shell syntax", async () => {
  const calls: Array<{
    executable: string;
    args: readonly string[];
    options: DockerExecutionOptions;
  }> = [];
  const executor: DockerCommandExecutor = async (executable, args, options) => {
    calls.push({ executable, args, options });
    return { exitCode: 0, stdout: "default\n" };
  };
  const adapter = new DockerCommandAdapter(executor, {
    ...safeEnvironment(),
    POSTGRES_PASSWORD: "must-not-reach-docker",
    AWS_SECRET_ACCESS_KEY: "also-must-not-reach-docker",
  });
  await adapter.activeContext();

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.executable, "docker");
  assert.deepEqual(calls[0]?.args, ["context", "show"]);
  assert.equal(calls[0]?.options.shell, false);
  assert.equal(calls[0]?.options.env.POSTGRES_PASSWORD, undefined);
  assert.equal(calls[0]?.options.env.AWS_SECRET_ACCESS_KEY, undefined);
  await assert.rejects(
    () => adapter.inspectContext("default;touch /tmp/not-run"),
    /context name is malformed/,
  );
  assert.equal(calls.length, 1);
});

test("Docker command failures use safe bounded errors", async () => {
  const executor: DockerCommandExecutor = async () => ({
    exitCode: 1,
    stdout: "PASSWORD=must-not-be-reported",
  });
  const adapter = new DockerCommandAdapter(executor, safeEnvironment());

  await assert.rejects(
    () => adapter.inspectDaemon(),
    (error: unknown) => {
      assert.ok(error instanceof DockerCommandError);
      assert.equal(error.message.includes("must-not-be-reported"), false);
      assert.equal(error.message.includes("PASSWORD"), false);
      return true;
    },
  );
});

test("Docker command timeout fails once with a bounded sanitized error", async () => {
  const calls: Array<{
    executable: string;
    args: readonly string[];
    options: DockerExecutionOptions;
  }> = [];
  const simulatedResult = {
    exitCode: 1,
    stdout: "TIMEOUT_STDOUT_SECRET",
    stderr: "TIMEOUT_STDERR_SECRET",
    timedOut: true,
  };
  const executor: DockerCommandExecutor = async (executable, args, options) => {
    calls.push({ executable, args, options });
    return simulatedResult;
  };
  const adapter = new DockerCommandAdapter(executor, safeEnvironment());

  await assert.rejects(
    () => adapter.inspectDaemon(),
    (error: unknown) => {
      assert.ok(error instanceof DockerCommandError);
      assert.equal(error.reason, "timeout");
      assert.ok(error.message.length < 128);
      assert.equal(error.message.includes(simulatedResult.stdout), false);
      assert.equal(error.message.includes(simulatedResult.stderr), false);
      return true;
    },
  );
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.executable, "docker");
  assert.equal(calls[0]?.options.timeoutMs, 10_000);
  assert.equal(calls[0]?.options.maxBufferBytes, 1024 * 1024);
});

test("Docker command output above 1 MiB fails closed without exposing partial output", async () => {
  const calls: Array<{
    executable: string;
    args: readonly string[];
    options: DockerExecutionOptions;
  }> = [];
  const simulatedResult = {
    exitCode: 0,
    stdout: `OUTPUT_LIMIT_STDOUT_SECRET:${"x".repeat(1024 * 1024)}`,
    stderr: "OUTPUT_LIMIT_STDERR_SECRET",
  };
  const executor: DockerCommandExecutor = async (executable, args, options) => {
    calls.push({ executable, args, options });
    return simulatedResult as DockerExecutionResult;
  };
  const adapter = new DockerCommandAdapter(executor, safeEnvironment());

  await assert.rejects(
    () => adapter.inspectDaemon(),
    (error: unknown) => {
      assert.ok(error instanceof DockerCommandError);
      assert.equal(error.reason, "output-limit");
      assert.ok(error.message.length < 128);
      assert.equal(error.message.includes("OUTPUT_LIMIT_STDOUT_SECRET"), false);
      assert.equal(error.message.includes(simulatedResult.stderr), false);
      return true;
    },
  );
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.options.maxBufferBytes, 1024 * 1024);
});

test("Docker creation adapter uses fixed argv for internal networks, fresh volumes, and stopped targets", async () => {
  const targets = makePlannedPostgresTargets(fixtureRunIds());
  const calls: Array<{
    executable: string;
    args: readonly string[];
    options: DockerExecutionOptions;
  }> = [];
  const executor: DockerCommandExecutor = async (executable, args, options) => {
    calls.push({ executable, args, options });
    if (args[0] === "network" && args[1] === "create") {
      return { exitCode: 0, stdout: "c".repeat(64) };
    }
    if (args[0] === "volume" && args[1] === "create") {
      return { exitCode: 0, stdout: targets[0].volumeName };
    }
    if (args[0] === "create") {
      return { exitCode: 0, stdout: "d".repeat(64) };
    }
    return { exitCode: 99, stdout: "must-not-be-reported" };
  };
  const adapter = new DockerCommandAdapter(executor, safeEnvironment());

  assert.equal(await adapter.createNetwork(targets[0]), "c".repeat(64));
  assert.equal(await adapter.createVolume(targets[0]), targets[0].volumeName);
  assert.equal(await adapter.createContainer(targets[0]), "d".repeat(64));

  const networkArgs = calls[0]?.args ?? [];
  assert.deepEqual(networkArgs.slice(0, 5), [
    "network",
    "create",
    "--driver",
    "bridge",
    "--internal",
  ]);
  assert.ok(networkArgs.includes(targets[0].networkName));
  assert.ok(networkArgs.includes(
    `com.cyberconnect.disposable-postgres.run-id=${targets[0].runId}`,
  ));
  const volumeArgs = calls[1]?.args ?? [];
  assert.deepEqual(volumeArgs.slice(0, 4), ["volume", "create", "--driver", "local"]);
  assert.ok(volumeArgs.includes(targets[0].volumeName));
  assert.ok(volumeArgs.includes("com.cyberconnect.disposable-postgres.purpose=postgres-data"));
  const containerArgs = calls[2]?.args ?? [];
  assert.equal(containerArgs[0], "create");
  assert.deepEqual(containerArgs.slice(0, 3), ["create", "--pull", "never"]);
  assert.ok(containerArgs.includes("--network"));
  assert.ok(containerArgs.includes(targets[0].networkName));
  assert.ok(containerArgs.includes("--network-alias"));
  assert.ok(containerArgs.includes(targets[0].networkAlias));
  assert.ok(containerArgs.includes(
    `type=volume,source=${targets[0].volumeName},target=/var/lib/postgresql,volume-nocopy`,
  ));
  assert.ok(containerArgs.includes(postgresReference));
  assert.equal(containerArgs.includes("--publish"), false);
  assert.equal(containerArgs.includes("start"), false);
  assert.equal(containerArgs.includes("rm"), false);
  const maliciousTarget = {
    ...targets[0],
    networkName: `${targets[0].networkName};touch`,
  } as typeof targets[number];
  await assert.rejects(
    () => adapter.createNetwork(maliciousTarget),
    /target identity is malformed/,
  );
  assert.equal(calls.length, 3);
  for (const call of calls) {
    assert.equal(call.executable, "docker");
    assert.equal(call.options.shell, false);
    assert.equal(call.options.timeoutMs, 10_000);
    assert.equal(call.options.maxBufferBytes, 1024 * 1024);
  }
});

test("Docker resource inspectors reject malformed network, volume, and container responses", async () => {
  const executor: DockerCommandExecutor = async () => ({ exitCode: 0, stdout: "[]" });
  const adapter = new DockerCommandAdapter(executor, safeEnvironment());
  const [target] = makePlannedPostgresTargets(fixtureRunIds());

  await assert.rejects(
    () => adapter.inspectNetwork(target.networkName),
    /network inspection is malformed/,
  );
  await assert.rejects(
    () => adapter.inspectVolume(
      parseDockerVolumeName(`cyberconnect-postgres-${integrationRunId}`),
    ),
    /volume inspection is malformed/,
  );
  await assert.rejects(
    () => adapter.inspectContainer(parseDockerContainerId("a".repeat(64))),
    /container inspection is malformed/,
  );
});

test("Docker container inspection requires a top-level non-negative safe RestartCount", async () => {
  const state: Record<string, unknown> = {
    Running: false,
    Status: "created",
    StartedAt: "0001-01-01T00:00:00Z",
    FinishedAt: "0001-01-01T00:00:00Z",
  };
  const inspection: Record<string, unknown> = {
    Id: "a".repeat(64),
    Image: `sha256:${"b".repeat(64)}`,
    Created: "2026-12-12T23:53:13.899190544Z",
    RestartCount: 0,
    State: state,
    Config: {
      Image: postgresReference,
      Entrypoint: ["docker-entrypoint.sh"],
      Cmd: ["postgres"],
      Env: [],
      Labels: {},
      Volumes: null,
    },
    HostConfig: {
      Binds: null,
      Mounts: null,
      Devices: null,
      RestartPolicy: { Name: "no" },
      Privileged: false,
      NetworkMode: "bridge",
      CapAdd: null,
      PortBindings: null,
    },
    NetworkSettings: { Ports: null, Networks: {} },
    Mounts: [],
  };
  let response = JSON.stringify(inspection);
  const executor: DockerCommandExecutor = async () => ({ exitCode: 0, stdout: response });
  const adapter = new DockerCommandAdapter(executor, safeEnvironment());
  const identity = parseDockerContainerId("a".repeat(64));

  const parsed = await adapter.inspectContainer(identity);
  assert.equal(parsed.RestartCount, 0);
  assert.equal("RestartCount" in parsed.State, false);

  inspection.RestartCount = undefined;
  state.RestartCount = 0;
  response = JSON.stringify(inspection);
  await assert.rejects(() => adapter.inspectContainer(identity), /container inspection is malformed/);

  delete state.RestartCount;
  for (const malformedRestartCount of [
    null,
    -1,
    1.5,
    Number.MAX_SAFE_INTEGER + 1,
    "0",
  ]) {
    inspection.RestartCount = malformedRestartCount;
    response = JSON.stringify(inspection);
    await assert.rejects(
      () => adapter.inspectContainer(identity),
      /container inspection is malformed/,
    );
  }
});

test("Docker network inspection validates its Created timestamp", async () => {
  const [target] = makePlannedPostgresTargets(fixtureRunIds());
  const inspection: Record<string, unknown> = {
    Id: "c".repeat(64),
    Name: target!.networkName,
    Created: "2026-12-12T23:53:13.899190544Z",
    Driver: "bridge",
    Scope: "local",
    Internal: true,
    Labels: {},
    Containers: {},
  };
  let response = JSON.stringify(inspection);
  const executor: DockerCommandExecutor = async () => ({ exitCode: 0, stdout: response });
  const adapter = new DockerCommandAdapter(executor, safeEnvironment());

  assert.equal((await adapter.inspectNetwork(target!.networkName)).Created, inspection.Created);
  for (const invalidCreated of [
    undefined,
    null,
    42,
    "not-a-timestamp",
    "2026-02-30T12:00:00Z",
    "2026-12-12T23:53:13.1234567890Z",
    "2026-12-12T23:53:13+99:00",
  ]) {
    const invalid = { ...inspection, Created: invalidCreated };
    if (invalidCreated === undefined) delete invalid.Created;
    response = JSON.stringify(invalid);
    await assert.rejects(
      () => adapter.inspectNetwork(target!.networkName),
      /network inspection is malformed/,
    );
  }
});

test("partial manifest preserves a network ID while its inspected Created timestamp is pending", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();
  const manifest = await createPartialIntegrationForResume(docker, stateDirectory);
  const interrupted = JSON.parse(JSON.stringify(manifest)) as NonSecretProvisionerManifest;
  (interrupted as { currentStage?: ProvisioningStage }).currentStage = "network-attestation";
  (interrupted as { failureStage?: ProvisioningStage }).failureStage = "network-attestation";
  (interrupted as { pendingResource?: NonSecretProvisionerManifest["pendingResource"] }).pendingResource = {
    purpose: "rehearsal",
    kind: "network",
    name: interrupted.targets[1]!.networkName,
  };
  (interrupted.targets[1] as { networkId?: string }).networkId = "f".repeat(64);
  delete (interrupted.targets[1] as { networkCreatedAt?: string }).networkCreatedAt;

  const parsed = parseProvisionerManifestText(`${JSON.stringify(interrupted, null, 2)}\n`);
  assert.equal(parsed.targets[1]?.networkId, "f".repeat(64));
  assert.equal(parsed.targets[1]?.networkCreatedAt, undefined);
});

test("unsupported image pull, start, verify, run, and cleanup operations issue no Docker calls", async () => {
  const docker = new FakeDockerAdapter();
  const output: string[] = [];
  for (const command of [
    ["images", "pull"],
    ["create"],
    ["verify"],
    ["start"],
    ["run"],
    ["cleanup"],
  ]) {
    assert.equal(
      await runProvisionerCli(command, {
        docker,
        environment: safeEnvironment(),
        writeOutput: (value) => output.push(value),
        writeError: (value) => output.push(value),
      }),
      2,
    );
  }
  assert.equal(
    await runProvisionerCli(
      ["plan", "--run-id", integrationRunId, "--run-id", rehearsalRunId],
      {
        docker,
        environment: safeEnvironment(),
        writeOutput: (value) => output.push(value),
        writeError: (value) => output.push(value),
      },
    ),
    2,
  );
  assert.deepEqual(docker.calls, []);
  assert.deepEqual(docker.mutations, []);
});
