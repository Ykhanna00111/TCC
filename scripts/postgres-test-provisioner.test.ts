import assert from "node:assert/strict";
import { spawn, type SpawnOptions } from "node:child_process";
import {
  chmodSync,
  lstatSync,
  linkSync,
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
import { PassThrough } from "node:stream";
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
  type DockerContainerId,
  assertDistinctRunIds,
  createProvisioningPlan,
  createPostgresResources,
  createBootstrapWorkflowTestHarness,
  buildBootstrapSql,
  buildBootstrapRetirementSql,
  buildBootstrapRetirementVerificationSql,
  buildBootstrapInitializationProbeSql,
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
  runProvisionerCli as productionRunProvisionerCli,
  inspectDockerDaemon,
  verifyNodeRunnerImage,
  verifyPostgresImage,
  verifyImagesReadOnly,
  resumePostgresResources,
  verifyPostgresPasswordFileEntrypoint,
  verifyBootstrapContainerInspection,
  parseDatabaseInitializationVerification,
  verifyDatabaseInitialization,
  verifyBootstrapRetirement,
  parseBootstrapInitializationProbe,
  verifyBootstrapInitializationProbe,
  verifyPrivatePrimaryGroupId,
  enumerateConfiguredHostIdentityGroups,
  mergeHostGroupMemberships,
  parseHostGroupEntries,
  type DockerCommandExecutor,
  type DockerDaemonReport,
  type DockerProvisioningAdapter,
  type DockerBootstrapAdapter,
  type BootstrapContainerSpec,
  type BootstrapProvisioningOptions,
  type HostIdentityGroupEnumeration,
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

function dockerNoneNetworkInspection() {
  return {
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
  volumeAttachmentOverride: string[] | undefined;
  readonly bootstrapInspectionRequests: string[] = [];
  readonly bootstrapNameListRequests: string[] = [];
  readonly bootstrapLogRequests: string[] = [];
  readonly bootstrapCreatePurposes: string[] = [];
  readonly bootstrapLifecycleEvents: string[] = [];
    readonly execCalls: string[][] = [];
    readonly startRequests: string[] = [];
    clusterIdentity = "123456789012345678";
    failExecAt: string | undefined;
    failRetirementAssertion = false;
    failStartBeforeDispatch = false;
    loseStartResponse = false;
    afterBootstrapStart:
      | ((identity: string, container: DockerContainerInspection) => void)
      | undefined;
  failBootstrapInspectionOnce = false;
  failBootstrapInspectionForId: string | undefined;
  initializationProbeOutput = JSON.stringify({
    clusterIdentity: "123456789012345678",
    currentDatabase: "postgres",
    currentUser: "postgres",
    bootstrapLoginEnabled: true,
    bootstrapPasswordPresent: true,
    expectedDatabasesAbsent: true,
    expectedRolesAbsent: true,
  });
    bootstrapLogs =
      "/usr/local/bin/docker-entrypoint.sh: line 88: /run/secrets/postgres/bootstrap-password: Permission denied\n";
    readonly removedBootstrapIds: string[] = [];
    beforeBootstrapStop: ((identity: string) => void) | undefined;
  beforeBootstrapStart: ((identity: string) => void) | undefined;
    beforeBootstrapRemove: ((identity: string) => void) | undefined;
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
      this.bootstrapCreatePurposes.push(spec.target.purpose);
      this.mutations.push(operation);
      this.fail(operation);
      const id = `e${String(this.nextBootstrapId++).padStart(63, "0")}`;
      const container: DockerContainerInspection = {
        Id: id,
        Name: `/${spec.containerName}`,
        Image: `sha256:${"a".repeat(64)}`,
        Created: new Date().toISOString(),
        RestartCount: 0,
        State: {
          Running: false,
          Status: "created",
          StartedAt: "0001-01-01T00:00:00Z",
          FinishedAt: "0001-01-01T00:00:00Z",
          ExitCode: 0,
          OOMKilled: false,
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
          DeviceRequests: null,
          DeviceCgroupRules: null,
          CapAdd: null,
          CapDrop: ["ALL"],
          GroupAdd: [String(spec.secretAccessGid)],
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
          Networks: {
            none: dockerNoneNetworkInspection(),
          },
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
      this.bootstrapInspectionRequests.push(identity);
      const container = this.bootstrapContainers.get(identity);
      if (!container) throw new Error("bootstrap container not found");
      this.bootstrapLifecycleEvents.push(
        `inspect:${identity}:${container.State.Status}`,
      );
      if (this.failBootstrapInspectionOnce) {
        this.failBootstrapInspectionOnce = false;
        throw new Error("mocked bootstrap inspection failure");
      }
      if (identity === this.failBootstrapInspectionForId) {
        this.failBootstrapInspectionForId = undefined;
        throw new Error("mocked replacement inspection failure");
      }
      return container;
    }

    async listBootstrapContainerIdsByExactName(name: string): Promise<DockerContainerId[]> {
      this.bootstrapNameListRequests.push(name);
      return [...this.bootstrapContainers.values()]
        .filter((container) => container.Name === `/${name}`)
        .map((container) => parseDockerContainerId(container.Id));
    }

    async readBootstrapContainerLogs(identity: string): Promise<string> {
      this.bootstrapLogRequests.push(identity);
      if (!this.bootstrapContainers.has(identity)) {
        throw new Error("bootstrap container not found");
      }
      return this.bootstrapLogs;
    }

    async listContainersUsingVolume(name: string): Promise<string[]> {
      if (this.volumeAttachmentOverride) {
        return [...this.volumeAttachmentOverride];
      }
      const mainContainerIds = await super.listContainersUsingVolume(name);
      const bootstrapContainerIds = [...this.bootstrapContainers.values()]
        .filter((container) => container.Mounts.some((mount) => mount.Name === name))
        .map((container) => container.Id);
      return [...mainContainerIds, ...bootstrapContainerIds];
    }

    async startContainer(identity: string): Promise<void> {
      const bootstrapContainer = this.bootstrapContainers.get(identity);
      const isBootstrapContainer = bootstrapContainer !== undefined;
      if (isBootstrapContainer && this.failStartBeforeDispatch) {
        this.failStartBeforeDispatch = false;
        throw new Error("mocked pre-dispatch start failure");
      }
      this.startRequests.push(identity);
      const operation = isBootstrapContainer ? "bootstrap:start" : "final:start";
      if (isBootstrapContainer) this.beforeBootstrapStart?.(identity);
      if (isBootstrapContainer) {
        this.bootstrapLifecycleEvents.push(`dispatch:${identity}`);
      }
      this.mutations.push(operation);
      this.fail(operation);
      const container = bootstrapContainer ?? this.containers.get(identity);
      if (!container) throw new Error("container not found");
      container.State.Running = true;
      container.State.Status = "running";
      container.State.StartedAt = new Date().toISOString();
      container.State.FinishedAt = "0001-01-01T00:00:00Z";
      if (isBootstrapContainer) {
        this.bootstrapLifecycleEvents.push(`started:${identity}`);
        this.afterBootstrapStart?.(identity, container);
      }
      if (isBootstrapContainer && this.loseStartResponse) {
        this.loseStartResponse = false;
        throw new DockerCommandError(1, "timeout");
      }
      if (!isBootstrapContainer) {
        const network = this.networks.get(container.HostConfig.NetworkMode);
        const attachment = container.NetworkSettings.Networks?.[container.HostConfig.NetworkMode];
        if (!network || !attachment) throw new Error("network attachment missing");
        attachment.NetworkID = network.Id;
        attachment.EndpointID = "f".repeat(64);
        attachment.IPAddress = "172.18.0.2";
        network.Containers = { [identity]: {} };
      }
      if (this.loseResponseAt === operation) {
        throw new DockerCommandError(1, "timeout");
      }
    }

    async stopContainer(identity: string): Promise<void> {
      const operation = "bootstrap:stop";
      this.mutations.push(operation);
      this.beforeBootstrapStop?.(identity);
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
      this.beforeBootstrapRemove?.(identity);
      this.fail(operation);
      this.removedBootstrapIds.push(identity);
      this.bootstrapContainers.delete(identity);
      this.afterMutation?.(operation);
    }

    async execContainer(identity: string, args: readonly string[]): Promise<string> {
      this.execCalls.push([...args]);
      const command = args.join(" ");
      const operation = command.includes("current_user || ':'")
        ? "bootstrap:final-role"
        : command.includes("bootstrap.sql")
          ? "bootstrap:sql"
          : command.includes("expectedDatabasesAbsent")
            ? "bootstrap:probe"
            : command.includes("rolpassword IS NULL")
              ? "bootstrap:retire"
              : command.includes("json_build_object")
                ? "bootstrap:verify"
                : "bootstrap:exec";
      if (this.failExecAt === operation) {
        throw new Error("mocked bootstrap exec failure");
      }
      if (
        this.failRetirementAssertion &&
        command.includes("bootstrap credential retirement assertion failed")
      ) {
        throw new Error("mocked SQL assertion failure");
      }
      if (command.includes("bootstrap.sql")) return "";
      if (command.includes("expectedDatabasesAbsent")) {
        return this.initializationProbeOutput;
      }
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
      if (identity.startsWith("e")) {
        this.bootstrapLifecycleEvents.push(`ready:${identity}`);
      }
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

function bootstrapWorkflowTestIdentityEnumeration(): HostIdentityGroupEnumeration {
  const uid = process.getuid?.();
  const gid = process.getgid?.();
  if (uid === undefined || gid === undefined) {
    throw new Error("Provisioner workflow tests require a Unix process identity");
  }
  const username = "provisioner-test";
  const groupName = "provisioner-test-private";
  return {
    nsswitch: "passwd: files systemd\ngroup: files [SUCCESS=merge] systemd\n",
    passwdProviders: [
      {
        provider: "files",
        output: `${username}:x:${uid}:${gid}:Provisioner Test:/home/provisioner-test:/usr/sbin/nologin`,
      },
      { provider: "systemd", output: "" },
    ],
    groupProviders: [
      {
        provider: "files",
        output: `${groupName}:x:${gid}:${username}`,
      },
      { provider: "systemd", output: "", memberships: "" },
    ],
  };
}

const bootstrapWorkflowTestHarness = createBootstrapWorkflowTestHarness(
  bootstrapWorkflowTestIdentityEnumeration(),
);
const {
  bootstrapPostgresTargets,
  recoverBootstrapPostgresTargets,
  repairBootstrapStartFailure,
  runProvisionerCli,
} = bootstrapWorkflowTestHarness;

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

async function createBootstrapCreatedCheckpoint() {
  const stateDirectory = createStateDirectory();
  const docker = new FakeBootstrapAdapter();
  const secretDirectoryFactory = new FakeSecretDirectoryFactory();
  await createForTest(docker, createOptions(stateDirectory));
  docker.failBootstrapInspectionOnce = true;
  await assert.rejects(
    () => withExactTerminalAuthorization(
      () => bootstrapPostgresTargets(docker, {
        environment: safeEnvironment(),
        stateDirectory,
        mountInspector: new FakeSecretMountInspector(),
        secretDirectoryFactory,
      }),
    ),
    (error: unknown) =>
      error instanceof BootstrapOperationError &&
      error.stage === "bootstrap-created",
  );
  const bootstrapState = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  const secretState = parseSecretStateManifest(
    JSON.parse(readFileSync(join(stateDirectory, "secret-state.json"), "utf8")),
  );
  assert.equal(bootstrapState.status, "partial");
  assert.equal(bootstrapState.currentStage, "bootstrap-created");
  assert.equal(bootstrapState.failureStage, "bootstrap-created");
  assert.equal(bootstrapState.pendingResource?.purpose, "integration");
  assert.equal(bootstrapState.pendingResource?.kind, "bootstrap-container");
  assert.equal(secretState.status, "partial");
  assert.ok(bootstrapState.targets[0].bootstrapContainerId);
  assert.equal(bootstrapState.targets[1].bootstrapContainerId, undefined);

  docker.calls.length = 0;
  docker.mutations.length = 0;
  docker.networkInspectionRequests.length = 0;
  docker.containerInspectionRequests.length = 0;
  docker.bootstrapInspectionRequests.length = 0;
  docker.bootstrapCreatePurposes.length = 0;
  docker.bootstrapLifecycleEvents.length = 0;
  docker.execCalls.length = 0;
  docker.startRequests.length = 0;
  return {
    stateDirectory,
    docker,
    secretDirectoryFactory,
    cleanup: () => {
      rmSync(stateDirectory, { recursive: true, force: true });
      for (const path of secretDirectoryFactory.paths) {
        rmSync(path, { recursive: true, force: true });
      }
    },
  };
}

async function createBootstrapStartFailureCheckpoint() {
  const checkpoint = await createBootstrapCreatedCheckpoint();
  const state = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  const failedContainerId = state.targets[0].bootstrapContainerId!;
  const failedContainer = checkpoint.docker.bootstrapContainers.get(failedContainerId)!;
  failedContainer.HostConfig.GroupAdd = [];
  failedContainer.State.Running = false;
  failedContainer.State.Status = "exited";
  failedContainer.State.StartedAt = "2026-01-01T00:00:00.000Z";
  failedContainer.State.FinishedAt = "2026-01-01T00:00:01.000Z";
  failedContainer.State.ExitCode = 1;
  failedContainer.State.OOMKilled = false;
  checkpoint.docker.bootstrapLogs =
    "/usr/local/bin/docker-entrypoint.sh: line 88: /run/secrets/postgres/bootstrap-password: Permission denied\n";
  const bootstrapDirectory = state.targets[0].bootstrapSecretDirectory!;
  chmodSync(bootstrapDirectory, 0o700);
  chmodSync(join(bootstrapDirectory, "bootstrap-password"), 0o400);
  chmodSync(join(bootstrapDirectory, "bootstrap.sql"), 0o400);
  updateJsonFile(
    join(checkpoint.stateDirectory, "bootstrap-state.json"),
    (value) => { value.uncertain = true; },
  );
  return checkpoint;
}

type BootstrapCreatedCheckpoint = Awaited<
  ReturnType<typeof createBootstrapCreatedCheckpoint>
>;

function bootstrapRecoveryOptions(
  checkpoint: BootstrapCreatedCheckpoint,
  overrides: Partial<BootstrapProvisioningOptions> = {},
): BootstrapProvisioningOptions {
  return {
    environment: safeEnvironment(),
    stateDirectory: checkpoint.stateDirectory,
    mountInspector: new FakeSecretMountInspector(),
    secretDirectoryFactory: checkpoint.secretDirectoryFactory,
    ...overrides,
  };
}

async function recoverBootstrapCheckpoint(
  checkpoint: BootstrapCreatedCheckpoint,
  overrides: Partial<BootstrapProvisioningOptions> = {},
) {
  return withExactTerminalAuthorization(
    () => recoverBootstrapPostgresTargets(
      checkpoint.docker,
      bootstrapRecoveryOptions(checkpoint, overrides),
    ),
  );
}

async function repairBootstrapCheckpoint(
  checkpoint: BootstrapCreatedCheckpoint,
  overrides: Partial<BootstrapProvisioningOptions> = {},
) {
  return withExactTerminalAuthorization(
    () => repairBootstrapStartFailure(
      checkpoint.docker,
      bootstrapRecoveryOptions(checkpoint, overrides),
    ),
  );
}

async function runRecoveryBootstrapCli(
  checkpoint: BootstrapCreatedCheckpoint,
  interactive = true,
): Promise<{ exitCode: number; errors: string[]; outputs: string[] }> {
  const errors: string[] = [];
  const outputs: string[] = [];
  const action = () => runProvisionerCli(
    ["recover-bootstrap", "--state-dir", checkpoint.stateDirectory],
    {
      docker: checkpoint.docker,
      environment: safeEnvironment(),
      writeError: (message) => errors.push(message),
      writeOutput: (message) => outputs.push(message),
    },
  );
  const exitCode = await (interactive
    ? withExactTerminalAuthorization(action)
    : withNonInteractiveTerminal(action));
  return { exitCode, errors, outputs };
}

async function runCheckBootstrapRecoveryCli(
  checkpoint: BootstrapCreatedCheckpoint,
  interactive = true,
): Promise<{ exitCode: number; errors: string[]; outputs: string[] }> {
  const errors: string[] = [];
  const outputs: string[] = [];
  const action = () => runProvisionerCli(
    ["check-bootstrap-recovery", "--state-dir", checkpoint.stateDirectory],
    {
      docker: checkpoint.docker,
      environment: safeEnvironment(),
      writeError: (message) => errors.push(message),
      writeOutput: (message) => outputs.push(message),
    },
  );
  const exitCode = await (interactive
    ? withExactTerminalAuthorization(action)
    : withNonInteractiveTerminal(action));
  return { exitCode, errors, outputs };
}

async function runRepairBootstrapCli(
  checkpoint: BootstrapCreatedCheckpoint,
): Promise<{ exitCode: number; errors: string[]; outputs: string[] }> {
  const errors: string[] = [];
  const outputs: string[] = [];
  const action = () => runProvisionerCli(
    ["repair-bootstrap-start-failure", "--state-dir", checkpoint.stateDirectory],
    {
      docker: checkpoint.docker,
      environment: safeEnvironment(),
      writeError: (message) => errors.push(message),
      writeOutput: (message) => outputs.push(message),
    },
  );
  const exitCode = await withExactTerminalAuthorization(action);
  return { exitCode, errors, outputs };
}

function updateJsonFile(
  path: string,
  update: (value: Record<string, unknown>) => void,
): void {
  const value = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
  update(value);
  writeFileSync(path, JSON.stringify(value));
}

async function withExactTerminalAuthorization<T>(
  action: () => Promise<T>,
): Promise<T> {
  const stdinPropertyDescriptor = Object.getOwnPropertyDescriptor(process, "stdin");
  const stdinTTYDescriptor = Object.getOwnPropertyDescriptor(process.stdin, "isTTY");
  const stderrDescriptor = Object.getOwnPropertyDescriptor(process.stderr, "isTTY");
  const authorizationInput = new PassThrough();
  Object.defineProperty(authorizationInput, "isTTY", {
    configurable: true,
    value: true,
  });
  try {
    Object.defineProperty(process, "stdin", {
      configurable: true,
      value: authorizationInput,
    });
    Object.defineProperty(process.stderr, "isTTY", {
      configurable: true,
      value: true,
    });
    authorizationInput.end("EXCLUSIVE CONTROL\n");
    return await action();
  } finally {
    const inputClosed = authorizationInput.closed
      ? Promise.resolve()
      : new Promise<void>((resolvePromise) =>
        authorizationInput.once("close", resolvePromise));
    authorizationInput.destroy();
    try {
      await inputClosed;
    } finally {
      if (stdinPropertyDescriptor) {
        Object.defineProperty(process, "stdin", stdinPropertyDescriptor);
      } else {
        Reflect.deleteProperty(process, "stdin");
      }
      if (stdinTTYDescriptor) {
        Object.defineProperty(process.stdin, "isTTY", stdinTTYDescriptor);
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

async function runChildProcess(
    command: string,
    args: readonly string[],
    options: SpawnOptions,
    inputText?: string,
    timeoutMilliseconds = 20_000,
): Promise<{ exitCode: number; output: string }> {
    const child = spawn(command, args, options);
    let output = "";
    let closed = false;
    let inputError: Error | undefined;
    let timeout: NodeJS.Timeout | undefined;
    const collectOutput = (chunk: Buffer) => {
      output += chunk.toString("utf8");
    };
    const collectErrorOutput = (chunk: Buffer) => {
      output += chunk.toString("utf8");
    };
    const recordInputError = (error: Error) => {
      inputError = error;
    };
    child.stdout?.on("data", collectOutput);
    child.stderr?.on("data", collectErrorOutput);
    child.stdin?.on("error", recordInputError);
    let rejectSpawnError: (error: Error) => void = () => undefined;
    const onSpawnError = (error: Error) => rejectSpawnError(error);
    child.once("error", onSpawnError);
    const closedPromise = new Promise<{ exitCode: number; output: string }>(
      (resolvePromise) => {
        child.once("close", (exitCode) => {
          closed = true;
          child.off("error", onSpawnError);
          child.stdout?.off("data", collectOutput);
          child.stderr?.off("data", collectErrorOutput);
          child.stdin?.off("error", recordInputError);
          resolvePromise({ exitCode: exitCode ?? -1, output });
        });
      },
    );
    const spawnError = new Promise<never>((_resolve, reject) => {
      rejectSpawnError = reject;
    });
    const timedOut = new Promise<never>((_resolve, reject) => {
      timeout = setTimeout(
        () => reject(new Error("Child process did not exit before its deadline")),
        timeoutMilliseconds,
      );
    });

    try {
      if (inputText !== undefined) {
        child.stdin?.end(inputText);
      }
      const result = await Promise.race([closedPromise, spawnError, timedOut]);
      if (inputError !== undefined) {
        throw inputError;
      }
      return result;
    } finally {
      if (timeout !== undefined) {
        clearTimeout(timeout);
      }
      if (!closed) {
        child.kill("SIGTERM");
        let escalationTimer: NodeJS.Timeout | undefined;
        try {
          await Promise.race([
            closedPromise,
            new Promise<void>((resolvePromise) => {
              escalationTimer = setTimeout(resolvePromise, 1_000);
            }),
          ]);
          if (!closed) {
            child.kill("SIGKILL");
            await closedPromise;
          }
        } finally {
          if (escalationTimer !== undefined) {
            clearTimeout(escalationTimer);
          }
        }
      }
    }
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
    return runChildProcess(
      "script",
      ["-qec", command, "/dev/null"],
      {
        cwd: process.cwd(),
        stdio: ["pipe", "pipe", "pipe"],
      },
      `${answer}\n`,
    );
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
  assert.equal(sql.includes("ALTER ROLE postgres NOLOGIN PASSWORD NULL"), false);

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

  const retirementSql = buildBootstrapRetirementSql();
  const alterIndex = retirementSql.indexOf(
    "ALTER ROLE postgres NOLOGIN PASSWORD NULL;",
  );
  const assertionIndex = retirementSql.indexOf("DO $retirement$");
  const verificationIndex = retirementSql.indexOf(
    buildBootstrapRetirementVerificationSql(),
  );
  assert.ok(alterIndex >= 0);
  assert.ok(assertionIndex > alterIndex);
  assert.ok(verificationIndex > assertionIndex);
  assert.equal(retirementSql.includes("FROM pg_catalog.pg_authid"), true);
  assert.equal(retirementSql.includes("rolcanlogin = false"), true);
  assert.equal(retirementSql.includes("rolpassword IS NULL"), true);
  assert.equal(
    retirementSql.includes("RAISE EXCEPTION 'bootstrap credential retirement assertion failed'"),
    true,
  );
  assert.equal(retirementSql.includes("pg_catalog.pg_authid"), true);
  assert.equal(retirementSql.includes("rolcanlogin"), true);
  assert.equal(retirementSql.includes("rolpassword IS NULL"), true);
  assert.doesNotThrow(() =>
    verifyBootstrapRetirement(
      JSON.stringify({ login: false, passwordRemoved: true }),
    ),
  );
  for (const output of [
    JSON.stringify({ login: true, passwordRemoved: true }),
    JSON.stringify({ login: false, passwordRemoved: false }),
    JSON.stringify({ login: false }),
    JSON.stringify({ login: false, passwordRemoved: true, extra: true }),
    "not-json",
  ]) {
    assert.throws(() => verifyBootstrapRetirement(output));
  }

  const otherIdentifiers = makeTargetDatabaseIdentifiers(
    parseProvisionerRunId(rehearsalRunId),
  );
  const probeSql = buildBootstrapInitializationProbeSql(
    { databaseName: identifiers.databaseName, roleName: identifiers.roleName },
    otherIdentifiers,
  );
  assert.equal(probeSql.includes(identifiers.databaseName), true);
  assert.equal(probeSql.includes(otherIdentifiers.databaseName), true);
  assert.equal(probeSql.includes("pg_catalog.pg_authid"), true);
  const probe = parseBootstrapInitializationProbe(JSON.stringify({
    clusterIdentity: "123456789012345678",
    currentDatabase: "postgres",
    currentUser: "postgres",
    bootstrapLoginEnabled: true,
    bootstrapPasswordPresent: true,
    expectedDatabasesAbsent: true,
    expectedRolesAbsent: true,
  }));
  assert.doesNotThrow(() => verifyBootstrapInitializationProbe(probe));
  assert.throws(() => verifyBootstrapInitializationProbe({
    ...probe,
    expectedDatabasesAbsent: false,
  }));
  assert.throws(() => parseBootstrapInitializationProbe(JSON.stringify({
    ...probe,
    extra: true,
  })));
});

test("bootstrap container validator accepts Docker's isolated none-network shape and rejects unsafe drift", async () => {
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
    secretAccessGid: process.getgid?.() ?? 0,
  };
  const docker = new FakeBootstrapAdapter();
  const id = await docker.createBootstrapContainer(spec);
  const container = await docker.inspectBootstrapContainer(id);
  assert.doesNotThrow(() =>
    verifyBootstrapContainerInspection(spec, container, postgresImage())
  );
  const commandCalls: string[][] = [];
  class FixtureDockerCommandAdapter extends DockerCommandAdapter {
    protected override verifiedBootstrapGroupId(): number {
      return verifyPrivatePrimaryGroupId({
        uid: process.getuid?.(),
        gid: process.getgid?.(),
        effectiveGid: process.getegid?.(),
      }, bootstrapWorkflowTestIdentityEnumeration);
    }
  }
  const commandAdapter = new FixtureDockerCommandAdapter(
    async (_executable, args) => {
      commandCalls.push([...args]);
      return { exitCode: 0, stdout: `${"e".repeat(64)}\n` };
    },
    safeEnvironment(),
  );
  await commandAdapter.createBootstrapContainer(spec);
  const createArgs = commandCalls[0]!;
  const groupAddIndex = createArgs.indexOf("--group-add");
  assert.ok(groupAddIndex >= 0);
  assert.equal(createArgs[groupAddIndex + 1], String(spec.secretAccessGid));
  const recordedLogId = parseDockerContainerId("d".repeat(64));
  await commandAdapter.readBootstrapContainerLogs(recordedLogId);
  assert.deepEqual(commandCalls[1], ["logs", "--tail", "20", recordedLogId]);

  const cloneContainer = (): DockerContainerInspection => {
    const networks = container.NetworkSettings.Networks;
    return {
      ...container,
      HostConfig: { ...container.HostConfig },
      NetworkSettings: {
        ...container.NetworkSettings,
        Networks: networks === null
          ? null
          : Object.fromEntries(
            Object.entries(networks).map(([name, network]) => [name, { ...network }]),
          ),
      },
    };
  };
  const assertRejected = (mutate: (candidate: DockerContainerInspection) => void) => {
    const candidate = cloneContainer();
    mutate(candidate);
    assert.throws(
      () => verifyBootstrapContainerInspection(spec, candidate, postgresImage()),
      /strict configuration attestation/,
    );
  };

  const emptyGrantArrays = cloneContainer();
  emptyGrantArrays.HostConfig.CapAdd = [];
  emptyGrantArrays.HostConfig.DeviceRequests = [];
  emptyGrantArrays.HostConfig.DeviceCgroupRules = [];
  assert.doesNotThrow(() =>
    verifyBootstrapContainerInspection(spec, emptyGrantArrays, postgresImage())
  );

  assertRejected((candidate) => { candidate.HostConfig.NetworkMode = "bridge"; });
  assertRejected((candidate) => { candidate.HostConfig.CapAdd = ["NET_RAW"]; });
  assertRejected((candidate) => { candidate.HostConfig.GroupAdd = undefined; });
  assertRejected((candidate) => { candidate.HostConfig.GroupAdd = []; });
  assertRejected((candidate) => {
    candidate.HostConfig.GroupAdd = [String(spec.secretAccessGid + 1)];
  });
  assertRejected((candidate) => {
    candidate.HostConfig.GroupAdd = [
      String(spec.secretAccessGid),
      String(spec.secretAccessGid + 1),
    ];
  });
  assertRejected((candidate) => { candidate.HostConfig.DeviceRequests = [{}]; });
  assertRejected((candidate) => { candidate.HostConfig.DeviceCgroupRules = ["c *:* m"]; });
  assertRejected((candidate) => {
    candidate.HostConfig.PortBindings = {
      "5432/tcp": [{ HostIp: "0.0.0.0", HostPort: "5432" }],
    };
  });
  assertRejected((candidate) => {
    candidate.NetworkSettings.Networks = {
      ...candidate.NetworkSettings.Networks!,
      bridge: { NetworkID: "network-id", IPAddress: "172.20.0.2" },
    };
  });
  for (const [field, value] of [
    ["NetworkID", "network-id"],
    ["EndpointID", "endpoint-id"],
    ["Gateway", "172.20.0.1"],
    ["IPAddress", "172.20.0.2"],
    ["Aliases", ["postgres"]],
    ["Links", ["other-container"]],
    ["DNSNames", ["postgres"]],
  ] as const) {
    assertRejected((candidate) => {
      Object.assign(candidate.NetworkSettings.Networks!.none!, { [field]: value });
    });
  }

  assertRejected((candidate) => { candidate.HostConfig.CapDrop = []; });
  assertRejected((candidate) => { candidate.HostConfig.Devices = [{}]; });
  assertRejected((candidate) => { candidate.HostConfig.Privileged = true; });

  const temporaryMounts = cloneContainer();
  temporaryMounts.HostConfig.Tmpfs = {
    "/tmp": "rw,nosuid,nodev,size=67108864,mode=1777",
    "/var/run/postgresql":
      "rw,noexec,nosuid,nodev,size=67108864,mode=0770",
  };
  assert.throws(
    () => verifyBootstrapContainerInspection(spec, temporaryMounts, postgresImage()),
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
  docker.beforeBootstrapStart = (identity) => {
    const persisted = parseBootstrapStateManifest(
      JSON.parse(readFileSync(join(stateDirectory, "bootstrap-state.json"), "utf8")),
    );
    const target = persisted.targets.find((entry) =>
      entry.bootstrapContainerId === identity
    );
    assert.equal(persisted.currentStage, "bootstrap-created");
    assert.equal(persisted.pendingResource?.purpose, target?.purpose);
    assert.equal(target?.bootstrapStartedAt, undefined);
    const bootstrapSpec = docker.bootstrapSpecs.get(identity)!;
    assert.equal(bootstrapSpec.secretAccessGid, process.getgid?.());
    assert.deepEqual(
      docker.bootstrapContainers.get(identity)?.HostConfig.GroupAdd,
      [String(process.getgid?.())],
    );
    assert.equal(
      lstatSync(target!.bootstrapSecretDirectory!).mode & 0o7777,
      0o710,
    );
    assert.equal(
      lstatSync(join(target!.bootstrapSecretDirectory!, "bootstrap-password")).mode &
        0o7777,
      0o440,
    );
    assert.equal(
      lstatSync(join(target!.bootstrapSecretDirectory!, "bootstrap.sql")).mode &
        0o7777,
      0o440,
    );
    assert.equal(
      lstatSync(target!.bootstrapSecretDirectory!).gid,
      process.getgid?.(),
    );
    assert.equal(
      lstatSync(join(target!.bootstrapSecretDirectory!, "bootstrap-password")).gid,
      process.getgid?.(),
    );
  };
  let stopCheckpointCount = 0;
  docker.beforeBootstrapStop = (identity) => {
    const persisted = parseBootstrapStateManifest(
      JSON.parse(readFileSync(join(stateDirectory, "bootstrap-state.json"), "utf8")),
    );
    const target = persisted.targets.find((entry) =>
      entry.bootstrapContainerId === identity
    );
    assert.equal(persisted.currentStage, "bootstrap-retired");
    assert.ok(target?.bootstrapRetiredAt);
    stopCheckpointCount += 1;
  };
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
  assert.equal(stopCheckpointCount, 2);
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
    assert.ok(target.bootstrapRetiredAt);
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
    const startDispatchIndex = docker.bootstrapLifecycleEvents.indexOf(
      `dispatch:${target.bootstrapContainerId}`,
    );
    const readyIndex = docker.bootstrapLifecycleEvents.indexOf(
      `ready:${target.bootstrapContainerId}`,
    );
    const runningInspectionIndex = docker.bootstrapLifecycleEvents.indexOf(
      `inspect:${target.bootstrapContainerId}:running`,
    );
    assert.ok(startDispatchIndex >= 0);
    assert.ok(startDispatchIndex < readyIndex);
    assert.ok(readyIndex < runningInspectionIndex);
  }
  assert.equal(docker.bootstrapContainers.size, 0);
  assert.equal(docker.mutations.some((operation) => operation.includes("cleanup")), false);
  assert.equal(docker.mutations.includes("bootstrap:remove"), true);
  assert.equal(docker.mutations.includes("final:start"), true);
  const retirementCalls = docker.execCalls.filter((args) => {
    const commandIndex = args.indexOf("-c");
    const command = commandIndex >= 0 ? args[commandIndex + 1] : "";
    return command?.includes("ALTER ROLE postgres NOLOGIN PASSWORD NULL");
  });
  assert.equal(retirementCalls.length, 2);
  for (const args of retirementCalls) {
    const command = args[args.indexOf("-c") + 1]!;
    assert.equal(command.includes("pg_catalog.pg_authid"), true);
    assert.equal(command.includes("rolpassword IS NULL"), true);
    assert.ok(command.indexOf("ALTER ROLE postgres NOLOGIN PASSWORD NULL;") <
      command.indexOf("DO $retirement$"));
    assert.ok(command.indexOf("DO $retirement$") <
      command.indexOf(buildBootstrapRetirementVerificationSql()));
    assert.equal(args.includes("-q"), true);
    assert.equal(args.includes("-At"), true);
    assert.equal(args.includes("ON_ERROR_STOP=1"), true);
  }
  assert.equal(
    docker.execCalls.flat().some((argument) =>
      argument.includes("postgresql://") || argument.includes("SECRET_OUTPUT")
    ),
    false,
  );
  const bootstrapStateText = readFileSync(report.bootstrapStatePath, "utf8");
  const secretStateText = readFileSync(report.secretStatePath, "utf8");
  const missingRetirementCheckpoint = JSON.parse(bootstrapStateText) as {
    targets: Record<string, unknown>[];
  };
  for (const target of missingRetirementCheckpoint.targets) {
    delete target.bootstrapRetiredAt;
  }
  assert.throws(
    () => parseBootstrapStateManifest(missingRetirementCheckpoint),
    /incomplete/,
  );
  const malformedRetirementTimestamp = JSON.parse(bootstrapStateText) as {
    targets: Record<string, unknown>[];
  };
  malformedRetirementTimestamp.targets[0]!.bootstrapRetiredAt = "invalid";
  assert.throws(
    () => parseBootstrapStateManifest(malformedRetirementTimestamp),
    /malformed/,
  );
  assert.equal(bootstrapStateText.includes("databaseUrl"), false);
  assert.equal(secretStateText.includes("databaseUrl"), false);
});

test("recover-bootstrap resumes the recorded integration container after read-only attestation", async (t) => {
  const checkpoint = await createBootstrapCreatedCheckpoint();
  t.after(checkpoint.cleanup);
  const resourceManifest = parseProvisionerManifestText(
    readFileSync(join(checkpoint.stateDirectory, "manifest.json"), "utf8"),
  );
  const bootstrapState = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  const integrationContainerId = resourceManifest.targets[0]!.containerId;
  const bootstrapContainerId = bootstrapState.targets[0]!.bootstrapContainerId!;
  const priorMutationCount = checkpoint.docker.mutations.length;
  checkpoint.docker.beforeBootstrapStart = (identity) => {
    if (identity !== bootstrapContainerId) return;
    assert.equal(identity, bootstrapContainerId);
    const persisted = parseBootstrapStateManifest(
      JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
    );
    assert.equal(persisted.status, "partial");
    assert.equal(persisted.currentStage, "bootstrap-created");
    assert.equal(persisted.failureStage, "bootstrap-created");
    assert.equal(persisted.uncertain, undefined);
    assert.equal(persisted.targets[0]!.bootstrapStartedAt, undefined);
    assert.equal(checkpoint.docker.mutations.length, priorMutationCount);
    assert.deepEqual(checkpoint.docker.execCalls, []);
    assert.deepEqual(checkpoint.docker.bootstrapCreatePurposes, []);
    assert.deepEqual(
      checkpoint.docker.bootstrapInspectionRequests,
      [bootstrapContainerId, bootstrapContainerId],
    );
    assert.ok(
      checkpoint.docker.containerInspectionRequests.includes(integrationContainerId),
    );
    assert.ok(checkpoint.docker.calls.includes("inspectNetwork"));
    assert.ok(checkpoint.docker.calls.includes("inspectVolume"));
    assert.ok(
      checkpoint.docker.calls.includes(`inspectImage:${postgresReference}`),
    );
    assert.equal(
      checkpoint.docker.calls.includes("inspectEntrypointScript"),
      false,
    );
  };

  const report = await recoverBootstrapCheckpoint(checkpoint);

  assert.equal(report.command, "recover-bootstrap");
  assert.equal(report.status, "complete");
  assert.deepEqual(
    report.manifest.targets.map((target) => target.containerId),
    resourceManifest.targets.map((target) => target.containerId),
  );
  assert.equal(checkpoint.docker.startRequests[0], bootstrapContainerId);
  assert.deepEqual(checkpoint.docker.bootstrapCreatePurposes, ["rehearsal"]);
  assert.equal(
    checkpoint.docker.mutations.some((operation) =>
      operation.endsWith(":container-create") ||
      operation.endsWith(":network-create") ||
      operation.endsWith(":volume-create")
    ),
    false,
  );
  const probeIndex = checkpoint.docker.execCalls.findIndex((args) =>
    args.join(" ").includes("expectedDatabasesAbsent")
  );
  const initializationIndex = checkpoint.docker.execCalls.findIndex((args) =>
    args.includes("/run/secrets/postgres/bootstrap.sql")
  );
  const verificationIndex = checkpoint.docker.execCalls.findIndex((args) =>
    args.join(" ").includes("has_database_privilege")
  );
  assert.ok(probeIndex >= 0);
  assert.ok(probeIndex < initializationIndex);
  assert.ok(initializationIndex < verificationIndex);
  for (const path of checkpoint.secretDirectoryFactory.paths) {
    assert.equal(lstatSync(path).isDirectory(), true);
  }

  const mutationsBeforeRepeat = [...checkpoint.docker.mutations];
  await assert.rejects(() => recoverBootstrapCheckpoint(checkpoint), /checkpoint|partial|recovery/i);
  assert.deepEqual(checkpoint.docker.mutations, mutationsBeforeRepeat);
});

test("repair-bootstrap-start-failure replaces only the recorded failed helper", async (t) => {
  const checkpoint = await createBootstrapStartFailureCheckpoint();
  t.after(checkpoint.cleanup);
  const resourceManifest = parseProvisionerManifestText(
    readFileSync(join(checkpoint.stateDirectory, "manifest.json"), "utf8"),
  );
  const originalState = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  const failedId = originalState.targets[0].bootstrapContainerId!;
  const mainId = resourceManifest.targets[0]!.containerId;
  const mainContainerBefore = checkpoint.docker.containers.get(mainId);
  const networkIdBefore = checkpoint.docker.networks.get(
    resourceManifest.targets[0]!.networkName,
  )!.Id;
  const volumeNameBefore = resourceManifest.targets[0]!.volumeName;
  const integrationSecretDirectory = originalState.targets[0].bootstrapSecretDirectory!;
  const rehearsalSecretDirectory = originalState.targets[1].bootstrapSecretDirectory!;
  checkpoint.docker.beforeBootstrapRemove = (identity) => {
    assert.equal(identity, failedId);
    const persisted = parseBootstrapStateManifest(
      JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
    );
    assert.equal(persisted.currentStage, "bootstrap-repair-intent");
    assert.equal(persisted.failureStage, "bootstrap-repair-intent");
    assert.equal(persisted.uncertain, true);
    assert.equal(persisted.targets[0].bootstrapRepairFailedContainerId, failedId);
    assert.ok(checkpoint.docker.bootstrapInspectionRequests.includes(failedId));
    assert.deepEqual(checkpoint.docker.bootstrapLogRequests, [failedId]);
    assert.ok(checkpoint.docker.containerInspectionRequests.includes(mainId));
    assert.ok(checkpoint.docker.calls.includes("inspectNetwork"));
    assert.ok(checkpoint.docker.calls.includes("inspectVolume"));
  };

  const result = await runRepairBootstrapCli(checkpoint);
  assert.equal(result.exitCode, 0);
  assert.deepEqual(result.errors, []);
  const report = JSON.parse(result.outputs[0]!) as {
    command: string;
    status: string;
    failedBootstrapContainerId: string;
    replacementBootstrapContainerId: string;
  };

  assert.equal(report.command, "repair-bootstrap-start-failure");
  assert.equal(report.status, "repaired");
  assert.equal(report.failedBootstrapContainerId, failedId);
  assert.notEqual(report.replacementBootstrapContainerId, failedId);
  const repairedState = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  assert.equal(repairedState.status, "partial");
  assert.equal(repairedState.currentStage, "bootstrap-created");
  assert.equal(repairedState.failureStage, "bootstrap-created");
  assert.equal(repairedState.uncertain, undefined);
  assert.equal(repairedState.targets[0].bootstrapContainerId, report.replacementBootstrapContainerId);
  assert.equal(repairedState.targets[0].bootstrapRepairFailedContainerId, failedId);
  assert.ok(repairedState.targets[0].bootstrapRepairIntentAt);
  assert.ok(repairedState.targets[0].bootstrapRepairCompletedAt);
  assert.equal(checkpoint.docker.bootstrapContainers.has(failedId), false);
  assert.equal(
    checkpoint.docker.bootstrapContainers.get(report.replacementBootstrapContainerId)
      ?.HostConfig.GroupAdd?.length,
    1,
  );
  assert.deepEqual(checkpoint.docker.removedBootstrapIds, [failedId]);
  assert.deepEqual(checkpoint.docker.bootstrapLogRequests, [failedId]);
  assert.deepEqual(checkpoint.docker.startRequests, []);
  assert.deepEqual(checkpoint.docker.execCalls, []);
  assert.deepEqual(checkpoint.docker.bootstrapCreatePurposes, ["integration"]);
  assert.deepEqual(checkpoint.docker.mutations, [
    "bootstrap:remove",
    "integration:bootstrap-create",
  ]);
  assert.equal(checkpoint.docker.containers.get(mainId), mainContainerBefore);
  assert.equal(checkpoint.docker.networks.get(
    resourceManifest.targets[0]!.networkName,
  )!.Id, networkIdBefore);
  assert.ok(checkpoint.docker.volumes.has(volumeNameBefore));
  assert.equal(lstatSync(integrationSecretDirectory).mode & 0o7777, 0o710);
  assert.equal(
    lstatSync(join(integrationSecretDirectory, "bootstrap-password")).mode & 0o7777,
    0o440,
  );
  assert.equal(
    lstatSync(join(integrationSecretDirectory, "bootstrap.sql")).mode & 0o7777,
    0o440,
  );
  assert.equal(lstatSync(rehearsalSecretDirectory).mode & 0o7777, 0o710);
  assert.equal(
    lstatSync(join(rehearsalSecretDirectory, "bootstrap-password")).mode & 0o7777,
    0o440,
  );

  const mutationsBeforeCheck = [...checkpoint.docker.mutations];
  const preflight = await runCheckBootstrapRecoveryCli(checkpoint);
  assert.equal(preflight.exitCode, 0);
  assert.equal(checkpoint.docker.mutations.length, mutationsBeforeCheck.length);

  const replacementId = report.replacementBootstrapContainerId;
  const rehearsalId = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  ).targets[1].bootstrapContainerId;
  assert.equal(rehearsalId, undefined);
  checkpoint.docker.beforeBootstrapRemove = undefined;
  checkpoint.docker.beforeBootstrapStart = (identity) => {
    if (identity === replacementId) return;
    const persisted = parseBootstrapStateManifest(
      JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
    );
    assert.equal(identity, persisted.targets[1].bootstrapContainerId);
    assert.ok(persisted.targets[0].readyAt);
    assert.equal(lstatSync(rehearsalSecretDirectory).mode & 0o7777, 0o710);
    assert.equal(
      lstatSync(join(rehearsalSecretDirectory, "bootstrap-password")).mode & 0o7777,
      0o440,
    );
    assert.equal(
      checkpoint.docker.bootstrapContainers.get(identity)?.HostConfig.GroupAdd?.[0],
      String(process.getgid?.()),
    );
  };
  const recovered = await recoverBootstrapCheckpoint(checkpoint);
  assert.equal(recovered.status, "complete");
  assert.deepEqual(checkpoint.docker.bootstrapCreatePurposes, ["integration", "rehearsal"]);
});

test("repair-bootstrap-start-failure rejects unrecognized failure and resource states before mutation", async (t) => {
  const scenarios: Array<{
    name: string;
    mutate: (checkpoint: BootstrapCreatedCheckpoint, failedId: string, mainId: string) => void;
  }> = [
    {
      name: "unexpected exit code",
      mutate: ({ docker }, failedId) => {
        docker.bootstrapContainers.get(failedId)!.State.ExitCode = 2;
      },
    },
    {
      name: "missing exit code",
      mutate: ({ docker }, failedId) => {
        docker.bootstrapContainers.get(failedId)!.State.ExitCode = undefined;
      },
    },
    {
      name: "OOM-killed helper",
      mutate: ({ docker }, failedId) => {
        docker.bootstrapContainers.get(failedId)!.State.OOMKilled = true;
      },
    },
    {
      name: "missing OOM state",
      mutate: ({ docker }, failedId) => {
        docker.bootstrapContainers.get(failedId)!.State.OOMKilled = undefined;
      },
    },
    {
      name: "restarted helper",
      mutate: ({ docker }, failedId) => {
        docker.bootstrapContainers.get(failedId)!.RestartCount = 1;
      },
    },
    {
      name: "zero start time",
      mutate: ({ docker }, failedId) => {
        docker.bootstrapContainers.get(failedId)!.State.StartedAt =
          "0001-01-01T00:00:00Z";
      },
    },
    {
      name: "invalid finish time",
      mutate: ({ docker }, failedId) => {
        docker.bootstrapContainers.get(failedId)!.State.FinishedAt = "invalid";
      },
    },
    {
      name: "finish time before start",
      mutate: ({ docker }, failedId) => {
        docker.bootstrapContainers.get(failedId)!.State.FinishedAt =
          "2025-12-31T23:59:59.000Z";
      },
    },
    {
      name: "unexpected failure log",
      mutate: ({ docker }) => {
        docker.bootstrapLogs = "Permission denied; secret value must not be surfaced";
      },
    },
    {
      name: "unexpected supplementary group",
      mutate: ({ docker }, failedId) => {
        docker.bootstrapContainers.get(failedId)!.HostConfig.GroupAdd = ["12345"];
      },
    },
    {
      name: "wrong recorded helper ID",
      mutate: ({ docker }, failedId) => {
        docker.bootstrapContainers.get(failedId)!.Id = "9".repeat(64);
      },
    },
    {
      name: "wrong bootstrap volume",
      mutate: ({ docker }, failedId) => {
        docker.bootstrapContainers.get(failedId)!.HostConfig.Mounts![0]!.Source =
          "unexpected-volume";
      },
    },
    {
      name: "unsafe bootstrap secret metadata",
      mutate: ({ stateDirectory }) => {
        const state = parseBootstrapStateManifest(
          JSON.parse(readFileSync(join(stateDirectory, "bootstrap-state.json"), "utf8")),
        );
        chmodSync(join(state.targets[0].bootstrapSecretDirectory!, "bootstrap.sql"), 0o600);
      },
    },
    {
      name: "unexpected main-container state",
      mutate: ({ docker, stateDirectory }) => {
        const manifest = parseProvisionerManifestText(
          readFileSync(join(stateDirectory, "manifest.json"), "utf8"),
        );
        const main = docker.containers.get(manifest.targets[0]!.containerId)!;
        main.State.Running = false;
        main.State.Status = "exited";
      },
    },
    {
      name: "missing volume attachment",
      mutate: ({ docker }, failedId, mainId) => {
        docker.volumeAttachmentOverride = [mainId];
        assert.ok(failedId);
      },
    },
    {
      name: "unexpected third volume attachment",
      mutate: ({ docker }, failedId, mainId) => {
        docker.volumeAttachmentOverride = [mainId, failedId, "f".repeat(64)];
      },
    },
  ];
  for (const scenario of scenarios) {
    const checkpoint = await createBootstrapStartFailureCheckpoint();
    t.after(checkpoint.cleanup);
    const state = parseBootstrapStateManifest(
      JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
    );
    const manifest = parseProvisionerManifestText(
      readFileSync(join(checkpoint.stateDirectory, "manifest.json"), "utf8"),
    );
    const failedId = state.targets[0].bootstrapContainerId!;
    const mainId = manifest.targets[0]!.containerId;
    scenario.mutate(checkpoint, failedId, mainId);
    await assert.rejects(() => repairBootstrapCheckpoint(checkpoint));
    assert.deepEqual(checkpoint.docker.mutations, []);
    assert.deepEqual(checkpoint.docker.startRequests, []);
    assert.deepEqual(checkpoint.docker.execCalls, []);
    assert.equal(checkpoint.docker.bootstrapContainers.has(failedId), true);
  }
});

test("repair-bootstrap-start-failure requires secret metadata to match the verified primary GID", async (t) => {
  const checkpoint = await createBootstrapStartFailureCheckpoint();
  t.after(checkpoint.cleanup);
  const originalGetgid = Object.getOwnPropertyDescriptor(process, "getgid");
  const actualGid = process.getgid?.();
  assert.notEqual(actualGid, undefined);
  Object.defineProperty(process, "getgid", {
    configurable: true,
    value: () => actualGid! + 1,
  });
  try {
    await assert.rejects(() => repairBootstrapCheckpoint(checkpoint));
    assert.deepEqual(checkpoint.docker.mutations, []);
  } finally {
    if (originalGetgid === undefined) {
      Reflect.deleteProperty(process, "getgid");
    } else {
      Object.defineProperty(process, "getgid", originalGetgid);
    }
  }
});

test("private primary group verification accepts only the provisioner's exclusive host group", () => {
  const identity = { uid: 1000, gid: 1000, effectiveGid: 1000 };
  const passwd = [
    "provisioner:x:1000:1000:Provisioner:/home/provisioner:/bin/bash",
    "other:x:1001:1001:Other:/home/other:/bin/bash",
  ].join("\n");
  const privateGroups = [
    "provisioner-private:x:1000:",
    "other:x:1001:",
  ].join("\n");
  const fileEnumeration = () => ({
    nsswitch: "passwd: files\ngroup: files\n",
    passwdProviders: [{ provider: "files" as const, output: passwd }],
    groupProviders: [{ provider: "files" as const, output: privateGroups }],
  });
  assert.equal(
    verifyPrivatePrimaryGroupId(identity, fileEnumeration),
    1000,
  );
  assert.equal(
    verifyPrivatePrimaryGroupId(identity, () => ({
      nsswitch: "passwd: files\ngroup: files\n",
      passwdProviders: [{ provider: "files", output: passwd }],
      groupProviders: [{
        provider: "files",
        output: "provisioner:x:1000:provisioner",
      }],
    })),
    1000,
  );
});

test("private primary group verification rejects shared or ambiguous identities without details", () => {
  const identity = { uid: 1000, gid: 1000, effectiveGid: 1000 };
  const passwd = [
    "provisioner:x:1000:1000:Provisioner:/home/provisioner:/bin/bash",
    "other:x:1001:1001:Other:/home/other:/bin/bash",
  ].join("\n");
  const cases: Array<{
    label: string;
    enumeration: () => {
      nsswitch: string;
      passwdProviders: Array<{ provider: "files"; output: string }>;
      groupProviders: Array<{ provider: "files"; output: string }>;
    };
  }> = [
    {
      label: "another primary user",
      enumeration: () => ({
        nsswitch: "passwd: files\ngroup: files\n",
        passwdProviders: [{
          provider: "files",
          output: [
            "provisioner:x:1000:1000:Provisioner:/home/provisioner:/bin/bash",
            "other:x:1001:1000:Other:/home/other:/bin/bash",
          ].join("\n"),
        }],
        groupProviders: [{ provider: "files", output: "provisioner:x:1000:" }],
      }),
    },
    {
      label: "another supplementary member",
      enumeration: () => ({
        nsswitch: "passwd: files\ngroup: files\n",
        passwdProviders: [{ provider: "files", output: passwd }],
        groupProviders: [{
          provider: "files",
          output: "provisioner:x:1000:other",
        }],
      }),
    },
    {
      label: "duplicate passwd identity",
      enumeration: () => ({
        nsswitch: "passwd: files systemd\ngroup: files systemd\n",
        passwdProviders: [
          { provider: "files", output: passwd },
          {
            provider: "systemd",
            output: "provisioner:x:1000:1000:Provisioner:/home/provisioner:/bin/bash",
          },
        ],
        groupProviders: [
          { provider: "files", output: "provisioner-private:x:1000:" },
          {
            provider: "systemd",
            output: "other:x:1001:",
            memberships: "",
          },
        ],
      }),
    },
  ];
  for (const entry of cases) {
    assert.throws(
      () => verifyPrivatePrimaryGroupId(identity, entry.enumeration),
      (error: unknown) =>
        error instanceof Error &&
        error.message === "Provisioner primary group privacy could not be verified" &&
        !error.message.includes("sensitive") &&
        !error.message.includes("other") &&
        !error.message.includes("provisioner"),
      entry.label,
    );
  }
});

test("systemd NSS enumeration is required even when files enumeration succeeds", () => {
  const identity = { uid: 1000, gid: 1000, effectiveGid: 1000 };
  const calls: string[] = [];
  assert.throws(
    () => verifyPrivatePrimaryGroupId(identity, () =>
      enumerateConfiguredHostIdentityGroups(
        "passwd: files systemd\ngroup: files [SUCCESS=merge] systemd\n",
        (file, args) => {
          if (file === "/usr/bin/userdbctl") {
            calls.push(`systemd:${args[args.length - 1]}`);
            throw new Error("sensitive systemd provider failure");
          }
          const provider = args[0]!.slice("--service=".length);
          const database = args[1]!;
          calls.push(`${provider}:${database}`);
          return database === "passwd"
            ? "provisioner:x:1000:1000:Provisioner:/home/provisioner:/bin/bash"
            : "provisioner-private:x:1000:";
        },
      )),
    (error: unknown) =>
      error instanceof Error &&
      error.message === "Provisioner primary group privacy could not be verified" &&
      !error.message.includes("sensitive"),
  );
  assert.deepEqual(calls, ["files:passwd", "systemd:user"]);
});

test("systemd group membership records are merged by exact group identity", () => {
  const identity = { uid: 1000, gid: 1000, effectiveGid: 1000 };
  const merged = mergeHostGroupMemberships(
    parseHostGroupEntries(["shared:x:2000:"]),
    ["provisioner:shared\nalice:shared", "bob:shared"],
  );
  assert.deepEqual(merged, [{
    name: "shared",
    gid: 2000,
    members: ["provisioner", "alice", "bob"],
  }]);

  assert.equal(verifyPrivatePrimaryGroupId(identity, () => ({
    nsswitch: "passwd: files systemd\ngroup: files [SUCCESS=merge] systemd\n",
    passwdProviders: [
      {
        provider: "files",
        output: [
          "provisioner:x:1000:1000:Provisioner:/home/provisioner:/bin/bash",
          "alice:x:1001:1001:Alice:/home/alice:/bin/bash",
        ].join("\n"),
      },
      {
        provider: "systemd",
        output: "bob:x:1002:1002:Bob:/home/bob:/bin/bash",
      },
    ],
    groupProviders: [
      { provider: "files", output: "private:x:1000:" },
      {
        provider: "systemd",
        output: "shared:x:2000:",
        memberships: "provisioner:shared\nalice:shared\nbob:shared",
      },
    ],
  })), 1000);
  assert.throws(() => verifyPrivatePrimaryGroupId(identity, () => ({
    nsswitch: "passwd: files systemd\ngroup: files [SUCCESS=merge] systemd\n",
    passwdProviders: [
      {
        provider: "files",
        output: "provisioner:x:1000:1000:Provisioner:/home/provisioner:/bin/bash",
      },
      {
        provider: "systemd",
        output: "other:x:1001:1001:Other:/home/other:/bin/bash",
      },
    ],
    groupProviders: [
      { provider: "files", output: "private:x:1000:" },
      {
        provider: "systemd",
        output: "private:x:1000:",
        memberships: "other:private",
      },
    ],
  })));
});

test("successfully enumerated empty systemd databases are distinct from unavailable providers", () => {
  const identity = { uid: 1000, gid: 1000, effectiveGid: 1000 };
  assert.equal(verifyPrivatePrimaryGroupId(identity, () => ({
    nsswitch: "passwd: files systemd\ngroup: files [SUCCESS=merge] systemd\n",
    passwdProviders: [
      {
        provider: "files",
        output: "provisioner:x:1000:1000:Provisioner:/home/provisioner:/bin/bash",
      },
      { provider: "systemd", output: "" },
    ],
    groupProviders: [
      { provider: "files", output: "private:x:1000:" },
      { provider: "systemd", output: "", memberships: "" },
    ],
  })), 1000);
});

test("host group parsing rejects conflicting names, GIDs, and malformed records", () => {
  for (const outputs of [
    ["shared:x:2000:", "shared:x:2001:"],
    ["first:x:2000:", "second:x:2000:"],
    ["shared:x:not-a-gid:"],
    ["shared:x:2000:alice,,bob"],
  ]) {
    assert.throws(() => parseHostGroupEntries(outputs));
  }
  assert.throws(() =>
    mergeHostGroupMemberships(
      parseHostGroupEntries(["known:x:2000:"]),
      ["malformed-membership"],
    ),
  );
  assert.throws(() =>
    mergeHostGroupMemberships(
      parseHostGroupEntries(["known:x:2000:"]),
      ["alice:unknown"],
    ),
  );
});

test("NSS provider enumeration uses a sanitized environment and bounded direct calls", () => {
  const calls: Array<{ file: string; args: readonly string[]; env: NodeJS.ProcessEnv; timeout: number; maxBuffer: number }> = [];
  const result = enumerateConfiguredHostIdentityGroups(
    "passwd: files systemd\ngroup: files [SUCCESS=merge] systemd\n",
    (file, args, options) => {
      calls.push({
        file,
        args,
        env: options.env,
        timeout: options.timeout,
        maxBuffer: options.maxBuffer,
      });
      if (file === "/usr/bin/getent") {
        return args[1] === "passwd"
          ? "provisioner:x:1000:1000:Provisioner:/home/provisioner:/bin/bash"
          : "private:x:1000:";
      }
      switch (args[args.length - 1]) {
        case "user":
          return "other:x:1001:1001:Other:/home/other:/bin/bash";
        case "group":
          return "shared:x:2000:";
        case "users-in-group":
          return "alice:shared\nbob:shared";
        default:
          throw new Error("Unexpected userdbctl invocation");
      }
    },
  );
  assert.equal(result.passwdProviders.length, 2);
  assert.equal(result.groupProviders.length, 2);
  assert.equal(result.groupProviders[1]!.memberships, "alice:shared\nbob:shared");
  assert.equal(calls.length, 5);
  for (const call of calls) {
    assert.deepEqual(call.env, { LC_ALL: "C", LANG: "C" });
    assert.equal(call.timeout, 10_000);
    assert.equal(call.maxBuffer, 16 * 1024 * 1024);
  }
  assert.deepEqual(
    calls.map((call) => [call.file, ...call.args]),
    [
      ["/usr/bin/getent", "--service=files", "passwd"],
      ["/usr/bin/userdbctl", "--no-pager", "--no-legend", "--output=classic", "--service=io.systemd.Multiplexer", "--with-nss=no", "--with-varlink=yes", "--with-dropin=yes", "--synthesize=no", "user"],
      ["/usr/bin/getent", "--service=files", "group"],
      ["/usr/bin/userdbctl", "--no-pager", "--no-legend", "--output=classic", "--service=io.systemd.Multiplexer", "--with-nss=no", "--with-varlink=yes", "--with-dropin=yes", "--synthesize=no", "group"],
      ["/usr/bin/userdbctl", "--no-pager", "--no-legend", "--output=classic", "--service=io.systemd.Multiplexer", "--with-nss=no", "--with-varlink=yes", "--with-dropin=yes", "--synthesize=no", "users-in-group"],
    ],
  );
});

test("incomplete, malformed, unsupported, or failed NSS provider enumeration fails closed", () => {
  const identity = { uid: 1000, gid: 1000, effectiveGid: 1000 };
  const validPasswd = "provisioner:x:1000:1000:Provisioner:/home/provisioner:/bin/bash";
  const validGroup = "private:x:1000:";
  const cases: Array<{
    label: string;
    enumeration: () => ReturnType<typeof enumerateConfiguredHostIdentityGroups>;
  }> = [
    {
      label: "missing systemd results",
      enumeration: () => ({
        nsswitch: "passwd: files systemd\ngroup: files systemd\n",
        passwdProviders: [{ provider: "files", output: validPasswd }],
        groupProviders: [{ provider: "files", output: validGroup }],
      }),
    },
    {
      label: "partial systemd group enumeration",
      enumeration: () => ({
        nsswitch: "passwd: files systemd\ngroup: files systemd\n",
        passwdProviders: [
          { provider: "files", output: validPasswd },
          { provider: "systemd", output: "other:x:1001:1001:Other:/home/other:/bin/bash" },
        ],
        groupProviders: [{ provider: "files", output: validGroup }],
      }),
    },
    {
      label: "systemd membership enumeration missing",
      enumeration: () => ({
        nsswitch: "passwd: files systemd\ngroup: files systemd\n",
        passwdProviders: [
          { provider: "files", output: validPasswd },
          { provider: "systemd", output: "" },
        ],
        groupProviders: [
          { provider: "files", output: validGroup },
          { provider: "systemd", output: "other:x:1001:" },
        ],
      }),
    },
    {
      label: "malformed systemd passwd result",
      enumeration: () => ({
        nsswitch: "passwd: files systemd\ngroup: files systemd\n",
        passwdProviders: [
          { provider: "files", output: validPasswd },
          { provider: "systemd", output: "malformed" },
        ],
        groupProviders: [
          { provider: "files", output: validGroup },
          {
            provider: "systemd",
            output: "other:x:1001:",
            memberships: "",
          },
        ],
      }),
    },
    {
      label: "unsupported NSS provider",
      enumeration: () =>
        enumerateConfiguredHostIdentityGroups(
          "passwd: files ldap\ngroup: files\n",
          () => validPasswd,
        ),
    },
    {
      label: "failed provider process",
      enumeration: () =>
        enumerateConfiguredHostIdentityGroups(
          "passwd: files systemd\ngroup: files systemd\n",
            (file, args) => {
              if (file === "/usr/bin/userdbctl") {
              throw new Error("sensitive incomplete provider details");
            }
              return args[1] === "passwd" ? validPasswd : validGroup;
          },
        ),
    },
  ];
  for (const entry of cases) {
    assert.throws(
      () => verifyPrivatePrimaryGroupId(identity, entry.enumeration),
      (error: unknown) =>
        error instanceof Error &&
        error.message === "Provisioner primary group privacy could not be verified" &&
        !error.message.includes("sensitive"),
      entry.label,
    );
  }
});

test("repair intent resumes after interruption before and after failed-helper removal", async (t) => {
  const checkpoint = await createBootstrapStartFailureCheckpoint();
  t.after(checkpoint.cleanup);
  const initialState = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  const failedId = initialState.targets[0].bootstrapContainerId!;
  checkpoint.docker.failAt = "integration:bootstrap-create";

  await assert.rejects(() => repairBootstrapCheckpoint(checkpoint));
  const interruptedState = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  assert.equal(interruptedState.currentStage, "bootstrap-repair-intent");
  assert.equal(interruptedState.failureStage, "bootstrap-repair-intent");
  assert.equal(interruptedState.uncertain, true);
  assert.equal(interruptedState.targets[0].bootstrapRepairFailedContainerId, failedId);
  const invalidIntent = JSON.parse(
    readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8"),
  ) as { targets: Record<string, unknown>[] };
  delete invalidIntent.targets[0]!.bootstrapRepairIntentAt;
  assert.throws(
    () => parseBootstrapStateManifest(invalidIntent),
    /repair checkpoint evidence/,
  );
  assert.deepEqual(checkpoint.docker.removedBootstrapIds, [failedId]);
  const mutationsAfterFailure = [...checkpoint.docker.mutations];
  checkpoint.docker.failAt = undefined;
  const resumed = await repairBootstrapCheckpoint(checkpoint);
  assert.equal(resumed.status, "repaired");
  assert.equal(resumed.failedBootstrapContainerId, failedId);
  assert.deepEqual(
    checkpoint.docker.mutations.slice(0, mutationsAfterFailure.length),
    mutationsAfterFailure,
  );
  const completedMutations = [...checkpoint.docker.mutations];
  await repairBootstrapCheckpoint(checkpoint);
  assert.deepEqual(checkpoint.docker.mutations, completedMutations);
  assert.deepEqual(checkpoint.docker.startRequests, []);
  assert.deepEqual(checkpoint.docker.execCalls, []);

  const removalCheckpoint = await createBootstrapStartFailureCheckpoint();
  t.after(removalCheckpoint.cleanup);
  const removalState = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(removalCheckpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  const removalFailedId = removalState.targets[0].bootstrapContainerId!;
  removalCheckpoint.docker.failAt = "bootstrap:remove";
  await assert.rejects(() => repairBootstrapCheckpoint(removalCheckpoint));
  assert.equal(removalCheckpoint.docker.bootstrapContainers.has(removalFailedId), true);
  assert.equal(parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(removalCheckpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  ).currentStage, "bootstrap-repair-intent");
  assert.deepEqual(removalCheckpoint.docker.startRequests, []);
  assert.deepEqual(removalCheckpoint.docker.execCalls, []);
  removalCheckpoint.docker.failAt = undefined;
  const resumedRemoval = await repairBootstrapCheckpoint(removalCheckpoint);
  assert.equal(resumedRemoval.status, "repaired");
  assert.equal(removalCheckpoint.docker.bootstrapContainers.has(removalFailedId), false);
  assert.deepEqual(removalCheckpoint.docker.startRequests, []);
  assert.deepEqual(removalCheckpoint.docker.execCalls, []);
});

test("repair fails closed when intent or completion checkpoint persistence fails", async (t) => {
  const intentCheckpoint = await createBootstrapStartFailureCheckpoint();
  t.after(intentCheckpoint.cleanup);
  await assert.rejects(() => repairBootstrapCheckpoint(intentCheckpoint, {
    manifestWriteObserver: (manifest) => {
      if (manifest.currentStage === "bootstrap-repair-intent") {
        throw new Error("simulated repair intent persistence failure");
      }
    },
  }));
  assert.deepEqual(intentCheckpoint.docker.mutations, []);
  const unchanged = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(intentCheckpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  assert.equal(unchanged.currentStage, "bootstrap-created");
  assert.equal(unchanged.targets[0].bootstrapRepairIntentAt, undefined);

  const completionCheckpoint = await createBootstrapStartFailureCheckpoint();
  t.after(completionCheckpoint.cleanup);
  await assert.rejects(() => repairBootstrapCheckpoint(completionCheckpoint, {
    manifestWriteObserver: (manifest) => {
      if (manifest.targets[0].bootstrapRepairCompletedAt !== undefined) {
        throw new Error("simulated repair completion persistence failure");
      }
    },
  }));
  const pending = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(completionCheckpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  assert.equal(pending.currentStage, "bootstrap-repair-intent");
  assert.equal(pending.uncertain, true);
  assert.equal(completionCheckpoint.docker.bootstrapContainers.size, 1);
  const mutationsBeforeRepeat = [...completionCheckpoint.docker.mutations];
  const resumed = await repairBootstrapCheckpoint(completionCheckpoint);
  assert.equal(resumed.status, "repaired");
  assert.deepEqual(completionCheckpoint.docker.mutations, mutationsBeforeRepeat);
  const completedMutations = [...completionCheckpoint.docker.mutations];
  await repairBootstrapCheckpoint(completionCheckpoint);
  assert.deepEqual(completionCheckpoint.docker.mutations, completedMutations);
  assert.deepEqual(completionCheckpoint.docker.startRequests, []);
  assert.deepEqual(completionCheckpoint.docker.execCalls, []);
});

test("repair resumes every secret-metadata permission transition without changing application credentials", async (t) => {
  const interruptions: Array<{
    step: "bootstrap-directory" | "bootstrap-password" | "bootstrap-sql";
    phase: "before" | "after";
  }> = [
    { step: "bootstrap-directory", phase: "before" },
    { step: "bootstrap-directory", phase: "after" },
    { step: "bootstrap-password", phase: "before" },
    { step: "bootstrap-password", phase: "after" },
    { step: "bootstrap-sql", phase: "before" },
    { step: "bootstrap-sql", phase: "after" },
  ];
  for (const interruption of interruptions) {
    const checkpoint = await createBootstrapStartFailureCheckpoint();
    t.after(checkpoint.cleanup);
    const state = parseBootstrapStateManifest(
      JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
    );
    const failedId = state.targets[0]!.bootstrapContainerId!;
    const applicationCredentials = checkpoint.secretDirectoryFactory.paths.map(
      (root) => readFileSync(join(root, "application", "connection.json")),
    );
    let injected = false;
    await assert.rejects(() => repairBootstrapCheckpoint(checkpoint, {
      bootstrapSecretMetadataRepairObserver: (step, phase) => {
        if (
          !injected &&
          step === interruption.step &&
          phase === interruption.phase
        ) {
          injected = true;
          throw new Error("simulated metadata repair interruption");
        }
      },
    }));
    assert.equal(injected, true);
    const interruptedState = parseBootstrapStateManifest(
      JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
    );
    assert.equal(interruptedState.currentStage, "bootstrap-repair-intent");
    assert.equal(interruptedState.uncertain, true);
    assert.equal(interruptedState.targets[0]!.bootstrapRepairFailedContainerId, failedId);

    const mutationsBeforePreflight = [...checkpoint.docker.mutations];
    const preflight = await runCheckBootstrapRecoveryCli(checkpoint);
    assert.equal(preflight.exitCode, 0, preflight.errors.join("\n"));
    assert.deepEqual(checkpoint.docker.mutations, mutationsBeforePreflight);

    const repaired = await repairBootstrapCheckpoint(checkpoint);
    assert.equal(repaired.status, "repaired");
    assert.equal(repaired.failedBootstrapContainerId, failedId);
    const completedState = parseBootstrapStateManifest(
      JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
    );
    assert.equal(completedState.currentStage, "bootstrap-created");
    assert.equal(completedState.targets[0]!.bootstrapRepairFailedContainerId, failedId);
    for (const [index, root] of checkpoint.secretDirectoryFactory.paths.entries()) {
      assert.deepEqual(
        readFileSync(join(root, "application", "connection.json")),
        applicationCredentials[index],
      );
    }
    const completedMutations = [...checkpoint.docker.mutations];
    await repairBootstrapCheckpoint(checkpoint);
    assert.deepEqual(checkpoint.docker.mutations, completedMutations);
  }
});

test("repair discovers an unrecorded exact replacement and rejects duplicate helpers", async (t) => {
  const checkpoint = await createBootstrapStartFailureCheckpoint();
  t.after(checkpoint.cleanup);
  const original = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  ).targets[0]!.bootstrapContainerId!;
  checkpoint.docker.afterMutation = (operation) => {
    if (operation === "integration:bootstrap-create") {
      checkpoint.docker.afterMutation = undefined;
      throw new Error("simulated crash after Docker created the replacement");
    }
  };
  await assert.rejects(() => repairBootstrapCheckpoint(checkpoint));
  let state = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  assert.equal(state.currentStage, "bootstrap-repair-intent");
  assert.equal(state.targets[0]!.bootstrapRepairReplacementContainerId, undefined);
  assert.equal(checkpoint.docker.bootstrapContainers.size, 1);
  const unrecordedId = [...checkpoint.docker.bootstrapContainers.keys()][0]!;

  const preflight = await runCheckBootstrapRecoveryCli(checkpoint);
  assert.equal(preflight.exitCode, 0);
  const repaired = await repairBootstrapCheckpoint(checkpoint);
  assert.equal(repaired.replacementBootstrapContainerId, unrecordedId);
  state = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  assert.equal(state.targets[0]!.bootstrapRepairFailedContainerId, original);
  assert.equal(state.targets[0]!.bootstrapContainerId, unrecordedId);
  assert.deepEqual([...checkpoint.docker.bootstrapContainers.keys()], [unrecordedId]);

  const duplicate = await createBootstrapStartFailureCheckpoint();
  t.after(duplicate.cleanup);
  duplicate.docker.failAt = "integration:bootstrap-create";
  await assert.rejects(() => repairBootstrapCheckpoint(duplicate));
  duplicate.docker.failAt = undefined;
  const recordedSpec = [...duplicate.docker.bootstrapSpecs.values()][0]!;
  await duplicate.docker.createBootstrapContainer(recordedSpec);
  await duplicate.docker.createBootstrapContainer(recordedSpec);
  const mutationsBeforeRetry = [...duplicate.docker.mutations];
  await assert.rejects(() => repairBootstrapCheckpoint(duplicate));
  assert.deepEqual(duplicate.docker.mutations, mutationsBeforeRetry);
  assert.equal(duplicate.docker.bootstrapContainers.size, 2);
});

test("repair resumes after replacement ID persistence and interrupted final attestation", async (t) => {
  const checkpoint = await createBootstrapStartFailureCheckpoint();
  t.after(checkpoint.cleanup);
  const failedId = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  ).targets[0]!.bootstrapContainerId!;
  checkpoint.docker.afterMutation = (operation) => {
    if (operation === "integration:bootstrap-create") {
      checkpoint.docker.afterMutation = undefined;
      const replacementId = [...checkpoint.docker.bootstrapContainers.keys()][0]!;
      checkpoint.docker.failBootstrapInspectionForId = replacementId;
    }
  };
  await assert.rejects(() => repairBootstrapCheckpoint(checkpoint));
  const interrupted = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  const replacementId = interrupted.targets[0]!.bootstrapRepairReplacementContainerId;
  assert.ok(replacementId);
  assert.equal(interrupted.targets[0]!.bootstrapRepairFailedContainerId, failedId);
  assert.equal(interrupted.currentStage, "bootstrap-repair-intent");

  const resumed = await repairBootstrapCheckpoint(checkpoint);
  assert.equal(resumed.replacementBootstrapContainerId, replacementId);
  assert.equal(checkpoint.docker.bootstrapContainers.size, 1);
  assert.deepEqual(checkpoint.docker.startRequests, []);
  assert.deepEqual(checkpoint.docker.execCalls, []);
});

test("metadata-intent recovery resumes metadata repair and rehearsal creation", async (t) => {
  for (const interruption of [
    { step: "bootstrap-directory" as const, phase: "before" as const },
    { step: "bootstrap-directory" as const, phase: "after" as const },
    { step: "bootstrap-password" as const, phase: "after" as const },
    { step: "bootstrap-sql" as const, phase: "after" as const },
  ]) {
    const checkpoint = await createBootstrapCreatedCheckpoint();
    t.after(checkpoint.cleanup);
    const state = parseBootstrapStateManifest(
      JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
    );
    const rehearsalDirectory = state.targets[1]!.bootstrapSecretDirectory!;
    chmodSync(rehearsalDirectory, 0o700);
    chmodSync(join(rehearsalDirectory, "bootstrap-password"), 0o400);
    chmodSync(join(rehearsalDirectory, "bootstrap.sql"), 0o400);
    const applicationCredentials = checkpoint.secretDirectoryFactory.paths.map(
      (root) => readFileSync(join(root, "application", "connection.json")),
    );
    let injected = false;
    await assert.rejects(() => recoverBootstrapCheckpoint(checkpoint, {
      bootstrapSecretMetadataRepairObserver: (step, phase) => {
        if (
          !injected &&
          step === interruption.step &&
          phase === interruption.phase
        ) {
          injected = true;
          throw new Error("simulated rehearsal metadata interruption");
        }
      },
    }));
    assert.equal(injected, true);
    const metadataIntent = parseBootstrapStateManifest(
      JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
    );
    assert.equal(metadataIntent.currentStage, "bootstrap-secret-metadata-intent");
    assert.equal(metadataIntent.uncertain, true);
    assert.equal(metadataIntent.targets[1]!.bootstrapContainerId, undefined);

    const mutationsBeforePreflight = [...checkpoint.docker.mutations];
    const preflight = await runCheckBootstrapRecoveryCli(checkpoint);
    assert.equal(preflight.exitCode, 0, preflight.errors.join("\n"));
    assert.deepEqual(checkpoint.docker.mutations, mutationsBeforePreflight);

    const resumed = await recoverBootstrapCheckpoint(checkpoint);
    assert.equal(resumed.status, "complete");
    const completed = parseBootstrapStateManifest(
      JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
    );
    assert.equal(completed.status, "complete");
    assert.equal(completed.currentStage, undefined);
    assert.ok(completed.targets[1]!.bootstrapSecretMetadataRepairedAt);
    assert.ok(completed.targets[1]!.bootstrapRehearsalCreateIntentAt);
    for (const [index, root] of checkpoint.secretDirectoryFactory.paths.entries()) {
      assert.deepEqual(
        readFileSync(join(root, "application", "connection.json")),
        applicationCredentials[index],
      );
    }
  }
});

test("rehearsal bootstrap-intent discovers and resumes an unrecorded exact helper", async (t) => {
  const checkpoint = await createBootstrapCreatedCheckpoint();
  t.after(checkpoint.cleanup);
  const initialState = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  const rehearsalDirectory = initialState.targets[1]!.bootstrapSecretDirectory!;
  chmodSync(rehearsalDirectory, 0o700);
  chmodSync(join(rehearsalDirectory, "bootstrap-password"), 0o400);
  chmodSync(join(rehearsalDirectory, "bootstrap.sql"), 0o400);
  checkpoint.docker.afterMutation = (operation) => {
    if (operation === "rehearsal:bootstrap-create") {
      checkpoint.docker.afterMutation = undefined;
      throw new Error("simulated crash after rehearsal helper creation");
    }
  };

  await assert.rejects(() => recoverBootstrapCheckpoint(checkpoint));
  const intentState = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  assert.equal(intentState.currentStage, "bootstrap-intent");
  assert.equal(intentState.failureStage, "bootstrap-intent");
  assert.equal(intentState.uncertain, true);
  assert.equal(intentState.targets[1]!.bootstrapContainerId, undefined);
  assert.ok(intentState.targets[1]!.bootstrapSecretMetadataRepairedAt);
  assert.ok(intentState.targets[1]!.bootstrapRehearsalCreateIntentAt);
  const discoveredId = [...checkpoint.docker.bootstrapContainers.keys()][0]!;
  const mutationsBeforeCheck = [...checkpoint.docker.mutations];

  const preflight = await runCheckBootstrapRecoveryCli(checkpoint);
  assert.equal(preflight.exitCode, 0, preflight.errors.join("\n"));
  assert.deepEqual(checkpoint.docker.mutations, mutationsBeforeCheck);

  const report = await recoverBootstrapCheckpoint(checkpoint);
  assert.equal(report.status, "complete");
  assert.equal(
    report.manifest.targets[1]!.bootstrapContainerId,
    discoveredId,
  );
  assert.deepEqual(checkpoint.docker.bootstrapCreatePurposes, ["rehearsal"]);
  const completedMutations = [...checkpoint.docker.mutations];
  await assert.rejects(() => recoverBootstrapCheckpoint(checkpoint));
  assert.deepEqual(checkpoint.docker.mutations, completedMutations);
});

test("repair diagnostics do not expose raw helper logs", async (t) => {
  const checkpoint = await createBootstrapStartFailureCheckpoint();
  t.after(checkpoint.cleanup);
  checkpoint.docker.bootstrapLogs = "secret-path /run/secrets/postgres/bootstrap-password secret=DO_NOT_PRINT";
  const errors: string[] = [];
  const outputs: string[] = [];
  const action = () => runProvisionerCli(
    ["repair-bootstrap-start-failure", "--state-dir", checkpoint.stateDirectory],
    {
      docker: checkpoint.docker,
      environment: safeEnvironment(),
      writeError: (message) => errors.push(message),
      writeOutput: (message) => outputs.push(message),
    },
  );
  const exitCode = await withExactTerminalAuthorization(action);
  assert.equal(exitCode, 1);
  assert.deepEqual(outputs, []);
  assert.equal(errors.length, 1);
  assert.equal(errors[0]!.includes("DO_NOT_PRINT"), false);
  assert.equal(errors[0]!.includes("/run/secrets"), false);
  assert.equal(errors[0]!.includes("secret-path"), false);
  assert.equal(checkpoint.docker.mutations.length, 0);
});

test("recovery preflight diagnostics expose only fixed stage and safe explanation", async (t) => {
  const scenarios: Array<{
    name: string;
    stage: string;
    explanation: string;
    interactive?: boolean;
    mutate: (checkpoint: BootstrapCreatedCheckpoint) => void;
  }> = [
    {
      name: "persisted state",
      stage: "persisted-state-validation",
      explanation: "Persisted bootstrap recovery state is invalid or unsupported.",
      mutate: ({ stateDirectory }) => {
        updateJsonFile(join(stateDirectory, "bootstrap-state.json"), (value) => {
          value.uncertain = true;
        });
      },
    },
    {
      name: "secret metadata",
      stage: "secret-metadata-validation",
      explanation: "Protected secret metadata validation failed.",
      mutate: ({ secretDirectoryFactory }) => {
        chmodSync(
          join(secretDirectoryFactory.paths[0]!, "bootstrap", "bootstrap-password"),
          0o644,
        );
      },
    },
    {
      name: "daemon identity",
      stage: "docker-daemon-identity-validation",
      explanation: "Docker daemon identity validation failed.",
      mutate: ({ docker }) => {
        docker.daemon = { ...safeDaemonInfo, ID: "different-daemon" };
      },
    },
    {
      name: "exclusive-control authorization",
      stage: "exclusive-control-authorization",
      explanation: "Exclusive Docker daemon control could not be authorized.",
      interactive: false,
      mutate: () => undefined,
    },
    {
      name: "pinned Node runner image",
      stage: "pinned-image-verification",
      explanation: "Pinned image verification failed.",
      mutate: ({ docker }) => {
        docker.images.delete(nodeReference);
      },
    },
    {
      name: "integration resources",
      stage: "integration-resource-attestation",
      explanation: "Integration PostgreSQL resources failed attestation.",
      mutate: ({ docker }) => {
        docker.failInspectionAt = "integration:container-attestation";
      },
    },
    {
      name: "rehearsal resources",
      stage: "rehearsal-resource-attestation",
      explanation: "Rehearsal PostgreSQL resources failed attestation.",
      mutate: ({ docker, stateDirectory }) => {
        const manifest = parseProvisionerManifestText(
          readFileSync(join(stateDirectory, "manifest.json"), "utf8"),
        );
        docker.containers.get(manifest.targets[1]!.containerId)!.Config.Labels![
          "com.cyberconnect.disposable-postgres.run-id"
        ] = "different-run";
      },
    },
    {
      name: "bootstrap specification construction",
      stage: "bootstrap-spec-construction",
      explanation: "Integration bootstrap specification could not be constructed.",
      mutate: ({ stateDirectory }) => {
        updateJsonFile(join(stateDirectory, "bootstrap-state.json"), (value) => {
          const targets = value.targets as Record<string, unknown>[];
          delete targets[0]!.bootstrapSecretDirectory;
        });
      },
    },
    {
      name: "bootstrap container ID validation",
      stage: "bootstrap-container-id-validation",
      explanation: "Recorded integration bootstrap container ID is invalid.",
      mutate: ({ stateDirectory }) => {
        updateJsonFile(join(stateDirectory, "bootstrap-state.json"), (value) => {
          const targets = value.targets as Record<string, unknown>[];
          delete targets[0]!.bootstrapContainerId;
        });
      },
    },
    {
      name: "bootstrap container inspection and parsing",
      stage: "bootstrap-container-inspection-and-parsing",
      explanation: "Integration bootstrap container inspection failed validation.",
      mutate: ({ docker }) => {
        docker.failBootstrapInspectionOnce = true;
      },
    },
    {
      name: "pinned PostgreSQL image inspection",
      stage: "pinned-postgres-image-inspection",
      explanation: "Pinned PostgreSQL image inspection failed.",
      mutate: ({ docker }) => {
        docker.images.delete(postgresReference);
      },
    },
    {
      name: "pinned PostgreSQL image verification",
      stage: "pinned-postgres-image-verification",
      explanation: "Pinned PostgreSQL image verification failed.",
      mutate: ({ docker }) => {
        docker.images.set(postgresReference, postgresImage({ RepoDigests: [] }));
      },
    },
    {
      name: "strict bootstrap configuration verification",
      stage: "strict-bootstrap-container-configuration-verification",
      explanation: "Integration bootstrap container configuration failed verification.",
      mutate: ({ docker, stateDirectory }) => {
        const state = parseBootstrapStateManifest(
          JSON.parse(readFileSync(join(stateDirectory, "bootstrap-state.json"), "utf8")),
        );
        docker.bootstrapContainers.get(state.targets[0]!.bootstrapContainerId!)!
          .HostConfig.Privileged = true;
      },
    },
    {
      name: "never-started lifecycle verification",
      stage: "never-started-lifecycle-verification",
      explanation: "Integration bootstrap container lifecycle is not safely unstarted.",
      mutate: ({ docker, stateDirectory }) => {
        const state = parseBootstrapStateManifest(
          JSON.parse(readFileSync(join(stateDirectory, "bootstrap-state.json"), "utf8")),
        );
        const container = docker.bootstrapContainers.get(
          state.targets[0]!.bootstrapContainerId!,
        )!;
        container.State.Status = "running";
        container.State.Running = true;
        container.State.StartedAt = "2026-12-12T23:54:00.000Z";
      },
    },
  ];

  for (const scenario of scenarios) {
    await t.test(scenario.name, async (subtest) => {
      const checkpoint = await createBootstrapCreatedCheckpoint();
      subtest.after(checkpoint.cleanup);
      scenario.mutate(checkpoint);

      const result = await runRecoveryBootstrapCli(
        checkpoint,
        scenario.interactive !== false,
      );

      assert.equal(result.exitCode, 1);
      assert.equal(result.outputs.length, 0);
      assert.equal(result.errors.length, 1);
      const output = result.errors[0]!;
      const diagnostic = JSON.parse(output) as Record<string, unknown>;
      assert.deepEqual(Object.keys(diagnostic).sort(), ["error", "failureStage"]);
      assert.equal(diagnostic.failureStage, scenario.stage);
      assert.equal(diagnostic.error, scenario.explanation);
      assert.equal(output.includes(checkpoint.stateDirectory), false);
      assert.equal(output.includes(checkpoint.secretDirectoryFactory.paths[0]!), false);
      assert.equal(output.includes("mocked"), false);
      assert.equal(output.includes("Error:"), false);
      assert.deepEqual(checkpoint.docker.mutations, []);
      assert.deepEqual(checkpoint.docker.execCalls, []);
      assert.deepEqual(checkpoint.docker.startRequests, []);
      assert.deepEqual(checkpoint.docker.bootstrapCreatePurposes, []);
    });
  }
});

test("secret mount preflight reports its fixed diagnostic stage", async (t) => {
  const checkpoint = await createBootstrapCreatedCheckpoint();
  t.after(checkpoint.cleanup);

  await assert.rejects(
    () => withExactTerminalAuthorization(
      () => recoverBootstrapPostgresTargets(
        checkpoint.docker,
        bootstrapRecoveryOptions(checkpoint, {
          mountInspector: new FakeSecretMountInspector("/dev/shm", "ext4"),
        }),
      ),
    ),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.equal(
        (error as Error & { stage?: string }).stage,
        "secret-mount-validation",
      );
      assert.equal(error.message, "Protected secret mount validation failed.");
      return true;
    },
  );
  assert.deepEqual(checkpoint.docker.mutations, []);
});

test("check-bootstrap-recovery runs only the read-only preflight", async (t) => {
  const checkpoint = await createBootstrapCreatedCheckpoint();
  t.after(checkpoint.cleanup);
  const bootstrapContainerId = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  ).targets[0]!.bootstrapContainerId!;
  const resourceManifest = parseProvisionerManifestText(
    readFileSync(join(checkpoint.stateDirectory, "manifest.json"), "utf8"),
  );
  const integrationContainerId = resourceManifest.targets[0]!.containerId;
  assert.ok(integrationContainerId);
  assert.deepEqual(
    (await checkpoint.docker.listContainersUsingVolume(
      resourceManifest.targets[0]!.volumeName,
    )).sort(),
    [integrationContainerId, bootstrapContainerId].sort(),
  );
  const stateFiles = [
    "manifest.json",
    "bootstrap-state.json",
    "secret-state.json",
  ];
  const before = stateFiles.map((file) =>
    readFileSync(join(checkpoint.stateDirectory, file), "utf8")
  );

  const result = await runCheckBootstrapRecoveryCli(checkpoint);

  assert.equal(result.exitCode, 0);
  assert.deepEqual(result.errors, []);
  assert.equal(result.outputs.length, 1);
  assert.deepEqual(JSON.parse(result.outputs[0]!), {
    status: "ready",
    stage: "preflight-complete",
  });
  assert.equal(
    result.outputs[0],
    '{"status":"ready","stage":"preflight-complete"}',
  );
  assert.deepEqual(checkpoint.docker.mutations, []);
  assert.deepEqual(checkpoint.docker.execCalls, []);
  assert.deepEqual(checkpoint.docker.startRequests, []);
  assert.deepEqual(checkpoint.docker.bootstrapCreatePurposes, []);
  assert.deepEqual(
    checkpoint.docker.bootstrapInspectionRequests,
    [bootstrapContainerId],
  );
  assert.deepEqual(
    stateFiles.map((file) => readFileSync(join(checkpoint.stateDirectory, file), "utf8")),
    before,
  );
});

test("recovery requires the verified bootstrap helper as the only additional volume attachment", async (t) => {
  const scenarios: Array<{
    name: string;
    stage: string;
    mutate: (checkpoint: BootstrapCreatedCheckpoint, mainId: string, bootstrapId: string) => void;
  }> = [
    {
      name: "unexpected third attachment",
      stage: "integration-resource-attestation",
      mutate: ({ docker }, mainId, bootstrapId) => {
        docker.volumeAttachmentOverride = [mainId, bootstrapId, "f".repeat(64)];
      },
    },
    {
      name: "missing bootstrap attachment",
      stage: "integration-resource-attestation",
      mutate: ({ docker }, mainId) => {
        docker.volumeAttachmentOverride = [mainId];
      },
    },
    {
      name: "inspection returns a different bootstrap ID",
      stage: "bootstrap-container-inspection-and-parsing",
      mutate: ({ docker }, _mainId, bootstrapId) => {
        docker.bootstrapContainers.get(bootstrapId)!.Id = "9".repeat(64);
      },
    },
    {
      name: "bootstrap helper uses a different data volume",
      stage: "strict-bootstrap-container-configuration-verification",
      mutate: ({ docker }, _mainId, bootstrapId) => {
        docker.bootstrapContainers.get(bootstrapId)!.HostConfig.Mounts![0]!.Source =
          "unexpected-volume";
      },
    },
  ];

  for (const scenario of scenarios) {
    await t.test(scenario.name, async (subtest) => {
      const checkpoint = await createBootstrapCreatedCheckpoint();
      subtest.after(checkpoint.cleanup);
      const manifest = parseProvisionerManifestText(
        readFileSync(join(checkpoint.stateDirectory, "manifest.json"), "utf8"),
      );
      const state = parseBootstrapStateManifest(
        JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
      );
      const mainId = manifest.targets[0]!.containerId!;
      const bootstrapId = state.targets[0]!.bootstrapContainerId!;
      scenario.mutate(checkpoint, mainId, bootstrapId);

      const result = await runCheckBootstrapRecoveryCli(checkpoint);

      assert.equal(result.exitCode, 1);
      assert.deepEqual(result.outputs, []);
      assert.equal(result.errors.length, 1);
      const diagnostic = JSON.parse(result.errors[0]!) as Record<string, unknown>;
      assert.equal(diagnostic.failureStage, scenario.stage);
      assert.deepEqual(checkpoint.docker.mutations, []);
      assert.deepEqual(checkpoint.docker.execCalls, []);
      assert.deepEqual(checkpoint.docker.startRequests, []);
      assert.deepEqual(checkpoint.docker.bootstrapCreatePurposes, []);
      assert.deepEqual(checkpoint.docker.bootstrapInspectionRequests, [bootstrapId]);
    });
  }
});

test("check-bootstrap-recovery returns safe diagnostics without mutation", async (t) => {
  const scenarios: Array<{
    name: string;
    stage: string;
    explanation: string;
    interactive?: boolean;
    mutate: (checkpoint: BootstrapCreatedCheckpoint) => void;
  }> = [
    {
      name: "persisted state",
      stage: "persisted-state-validation",
      explanation: "Persisted bootstrap recovery state is invalid or unsupported.",
      mutate: ({ stateDirectory }) => {
        updateJsonFile(join(stateDirectory, "bootstrap-state.json"), (value) => {
          value.uncertain = true;
        });
      },
    },
    {
      name: "authorization",
      stage: "exclusive-control-authorization",
      explanation: "Exclusive Docker daemon control could not be authorized.",
      interactive: false,
      mutate: () => undefined,
    },
    {
      name: "bootstrap container",
      stage: "strict-bootstrap-container-configuration-verification",
      explanation: "Integration bootstrap container configuration failed verification.",
      mutate: ({ docker, stateDirectory }) => {
        const state = parseBootstrapStateManifest(
          JSON.parse(readFileSync(join(stateDirectory, "bootstrap-state.json"), "utf8")),
        );
        docker.bootstrapContainers.get(state.targets[0]!.bootstrapContainerId!)!
          .HostConfig.Privileged = true;
      },
    },
  ];

  for (const scenario of scenarios) {
    await t.test(scenario.name, async (subtest) => {
      const checkpoint = await createBootstrapCreatedCheckpoint();
      subtest.after(checkpoint.cleanup);
      scenario.mutate(checkpoint);
      const before = [
        "manifest.json",
        "bootstrap-state.json",
        "secret-state.json",
      ].map((file) => readFileSync(join(checkpoint.stateDirectory, file), "utf8"));

      const result = await runCheckBootstrapRecoveryCli(
        checkpoint,
        scenario.interactive !== false,
      );

      assert.equal(result.exitCode, 1);
      assert.deepEqual(result.outputs, []);
      assert.equal(result.errors.length, 1);
      const output = result.errors[0]!;
      const diagnostic = JSON.parse(output) as Record<string, unknown>;
      assert.deepEqual(Object.keys(diagnostic).sort(), ["error", "failureStage"]);
      assert.equal(diagnostic.failureStage, scenario.stage);
      assert.equal(diagnostic.error, scenario.explanation);
      assert.equal(output.includes(checkpoint.stateDirectory), false);
      assert.equal(output.includes(checkpoint.secretDirectoryFactory.paths[0]!), false);
      assert.equal(output.includes("mocked"), false);
      assert.equal(output.includes("Error:"), false);
      assert.equal(output.includes("stack"), false);
      assert.deepEqual(checkpoint.docker.mutations, []);
      assert.deepEqual(checkpoint.docker.execCalls, []);
      assert.deepEqual(checkpoint.docker.startRequests, []);
      assert.deepEqual(checkpoint.docker.bootstrapCreatePurposes, []);
      assert.deepEqual(
        ["manifest.json", "bootstrap-state.json", "secret-state.json"].map((file) =>
          readFileSync(join(checkpoint.stateDirectory, file), "utf8")
        ),
        before,
      );
    });
  }
});

test("pre-dispatch start failure preserves a recoverable bootstrap-created checkpoint", async (t) => {
  const checkpoint = await createBootstrapCreatedCheckpoint();
  t.after(checkpoint.cleanup);
  const bootstrapContainerId = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  ).targets[0]!.bootstrapContainerId!;
  checkpoint.docker.failStartBeforeDispatch = true;

  await assert.rejects(
    () => recoverBootstrapCheckpoint(checkpoint),
    (error: unknown) =>
      error instanceof BootstrapOperationError &&
      error.stage === "bootstrap-created",
  );

  let state = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  assert.equal(state.status, "partial");
  assert.equal(state.currentStage, "bootstrap-created");
  assert.equal(state.failureStage, "bootstrap-created");
  assert.equal(state.uncertain, undefined);
  assert.equal(state.targets[0]!.bootstrapStartedAt, undefined);
  assert.deepEqual(checkpoint.docker.startRequests, []);
  const untouched = checkpoint.docker.bootstrapContainers.get(bootstrapContainerId)!;
  assert.equal(untouched.Id, bootstrapContainerId);
  assert.equal(untouched.State.Running, false);
  assert.equal(untouched.State.Status, "created");
  assert.equal(untouched.RestartCount, 0);
  const createdInspectionIndex = checkpoint.docker.bootstrapLifecycleEvents.indexOf(
    `inspect:${bootstrapContainerId}:created`,
  );
  assert.ok(createdInspectionIndex >= 0);

  const report = await recoverBootstrapCheckpoint(checkpoint);

  assert.equal(report.status, "complete");
  assert.equal(checkpoint.docker.startRequests[0], bootstrapContainerId);
  state = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  assert.ok(state.targets[0]!.bootstrapStartedAt);
});

test("created-only recovery rejects a running container when the start checkpoint was not persisted", async (t) => {
  const checkpoint = await createBootstrapCreatedCheckpoint();
  t.after(checkpoint.cleanup);
  const bootstrapContainerId = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  ).targets[0]!.bootstrapContainerId!;
  let failedCheckpointWrites = 0;

  await assert.rejects(
    () => recoverBootstrapCheckpoint(checkpoint, {
      manifestWriteObserver: (manifest) => {
        if (manifest.currentStage === "bootstrap-running") {
          failedCheckpointWrites += 1;
          throw new Error("simulated crash before start checkpoint persistence");
        }
      },
    }),
    (error: unknown) =>
      error instanceof BootstrapOperationError &&
      error.stage === "bootstrap-running",
  );

  const persisted = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  const started = checkpoint.docker.bootstrapContainers.get(bootstrapContainerId)!;
  assert.equal(failedCheckpointWrites, 2);
  assert.equal(persisted.status, "partial");
  assert.equal(persisted.currentStage, "bootstrap-created");
  assert.equal(persisted.failureStage, "bootstrap-created");
  assert.equal(persisted.targets[0]!.bootstrapStartedAt, undefined);
  assert.equal(started.State.Running, true);
  assert.equal(started.State.Status, "running");
  assert.equal(checkpoint.docker.startRequests.length, 1);
  assert.ok(
    checkpoint.docker.bootstrapLifecycleEvents.includes(
      `inspect:${bootstrapContainerId}:running`,
    ),
  );

  await assert.rejects(() => recoverBootstrapCheckpoint(checkpoint));
  assert.equal(checkpoint.docker.startRequests.length, 1);
  assert.equal(checkpoint.docker.bootstrapCreatePurposes.length, 0);
});

test("post-start bootstrap inspection validates lifecycle and strict configuration", async (t) => {
  const scenarios: Array<{
    name: string;
    mutate: (container: DockerContainerInspection) => void;
  }> = [
    { name: "inspected ID mismatch", mutate: (container) => { container.Id = "9".repeat(64); } },
    { name: "not running", mutate: (container) => { container.State.Running = false; } },
    { name: "wrong status", mutate: (container) => { container.State.Status = "created"; } },
    {
      name: "invalid start timestamp",
      mutate: (container) => { container.State.StartedAt = "invalid"; },
    },
    {
      name: "zero start timestamp",
      mutate: (container) => { container.State.StartedAt = "0001-01-01T00:00:00Z"; },
    },
    {
      name: "nonzero finish timestamp",
      mutate: (container) => { container.State.FinishedAt = new Date().toISOString(); },
    },
    { name: "restart count", mutate: (container) => { container.RestartCount = 1; } },
    {
      name: "configuration drift",
      mutate: (container) => { container.HostConfig.Privileged = true; },
    },
  ];

  for (const scenario of scenarios) {
    await t.test(scenario.name, async (subtest) => {
      const checkpoint = await createBootstrapCreatedCheckpoint();
      subtest.after(checkpoint.cleanup);
      checkpoint.docker.afterBootstrapStart = (_identity, container) => {
        scenario.mutate(container);
      };

      await assert.rejects(
        () => recoverBootstrapCheckpoint(checkpoint),
        (error: unknown) =>
          error instanceof BootstrapOperationError &&
          error.stage === "bootstrap-created",
      );

      const state = parseBootstrapStateManifest(
        JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
      );
      assert.equal(state.currentStage, "bootstrap-created");
      assert.equal(state.targets[0]!.bootstrapStartedAt, undefined);
      assert.equal(checkpoint.docker.startRequests.length, 1);
      assert.ok(
        checkpoint.docker.bootstrapLifecycleEvents.some((event) =>
          event.startsWith("ready:")
        ),
      );
    });
  }
});

test("ordinary bootstrap does not silently recover the partial bootstrap-created checkpoint", async (t) => {
  const checkpoint = await createBootstrapCreatedCheckpoint();
  t.after(checkpoint.cleanup);
  const before = [...checkpoint.docker.mutations];

  await assert.rejects(
    () => withExactTerminalAuthorization(
      () => bootstrapPostgresTargets(
        checkpoint.docker,
        bootstrapRecoveryOptions(checkpoint),
      ),
    ),
    /explicit recovery/i,
  );

  assert.deepEqual(checkpoint.docker.mutations, before);
  assert.deepEqual(checkpoint.docker.startRequests, []);
});

test("recover-bootstrap rejects persisted and attested resource drift before mutation", async (t) => {
  const scenarios: Array<{
    name: string;
    mutate: (checkpoint: BootstrapCreatedCheckpoint) => void;
    options?: Partial<BootstrapProvisioningOptions>;
  }> = [
    {
      name: "daemon identity mismatch",
      mutate: ({ docker }) => {
        docker.daemon = { ...safeDaemonInfo, ID: "different-daemon" };
      },
    },
    {
      name: "bootstrap-state daemon mismatch",
      mutate: ({ stateDirectory }) => {
        updateJsonFile(join(stateDirectory, "bootstrap-state.json"), (value) => {
          value.daemonId = "different-daemon";
        });
      },
    },
    {
      name: "manifest resource identity mismatch",
      mutate: ({ stateDirectory }) => {
        updateJsonFile(join(stateDirectory, "manifest.json"), (value) => {
          const targets = value.targets as Record<string, unknown>[];
          targets[0]!.containerId = "9".repeat(64);
        });
      },
    },
    {
      name: "missing bootstrap-created timestamp",
      mutate: ({ stateDirectory }) => {
        updateJsonFile(join(stateDirectory, "bootstrap-state.json"), (value) => {
          const targets = value.targets as Record<string, unknown>[];
          delete targets[0]!.bootstrapCreatedAt;
        });
      },
    },
    {
      name: "contradictory database initialization timestamp",
      mutate: ({ stateDirectory }) => {
        updateJsonFile(join(stateDirectory, "bootstrap-state.json"), (value) => {
          const targets = value.targets as Record<string, unknown>[];
          targets[0]!.databaseInitializedAt = "2026-12-12T23:54:00.000Z";
        });
      },
    },
    {
      name: "existing rehearsal bootstrap progress",
      mutate: ({ stateDirectory }) => {
        updateJsonFile(join(stateDirectory, "bootstrap-state.json"), (value) => {
          const targets = value.targets as Record<string, unknown>[];
          targets[1]!.bootstrapContainerId = "8".repeat(64);
        });
      },
    },
    {
      name: "bootstrap container inspection ID mismatch",
      mutate: ({ docker, stateDirectory }) => {
        const state = parseBootstrapStateManifest(
          JSON.parse(readFileSync(join(stateDirectory, "bootstrap-state.json"), "utf8")),
        );
        docker.bootstrapContainers.get(state.targets[0]!.bootstrapContainerId!)!.Id =
          "9".repeat(64);
      },
    },
    {
      name: "bootstrap image mismatch",
      mutate: ({ docker, stateDirectory }) => {
        const state = parseBootstrapStateManifest(
          JSON.parse(readFileSync(join(stateDirectory, "bootstrap-state.json"), "utf8")),
        );
        docker.bootstrapContainers.get(state.targets[0]!.bootstrapContainerId!)!.Image =
          `sha256:${"9".repeat(64)}`;
      },
    },
    {
      name: "bootstrap container already started",
      mutate: ({ docker, stateDirectory }) => {
        const state = parseBootstrapStateManifest(
          JSON.parse(readFileSync(join(stateDirectory, "bootstrap-state.json"), "utf8")),
        );
        const container = docker.bootstrapContainers.get(
          state.targets[0]!.bootstrapContainerId!,
        )!;
        container.State.Status = "running";
        container.State.Running = true;
        container.State.StartedAt = "2026-12-12T23:54:00.000Z";
      },
    },
    {
      name: "bootstrap container restart count",
      mutate: ({ docker, stateDirectory }) => {
        const state = parseBootstrapStateManifest(
          JSON.parse(readFileSync(join(stateDirectory, "bootstrap-state.json"), "utf8")),
        );
        docker.bootstrapContainers.get(state.targets[0]!.bootstrapContainerId!)!
          .RestartCount = 1;
      },
    },
    {
      name: "network identity drift",
      mutate: ({ docker, stateDirectory }) => {
        const manifest = parseProvisionerManifestText(
          readFileSync(join(stateDirectory, "manifest.json"), "utf8"),
        );
        docker.networks.get(manifest.targets[0]!.networkName)!.Labels![
          "com.cyberconnect.disposable-postgres.run-id"
        ] = "different-run";
      },
    },
    {
      name: "volume identity drift",
      mutate: ({ docker, stateDirectory }) => {
        const manifest = parseProvisionerManifestText(
          readFileSync(join(stateDirectory, "manifest.json"), "utf8"),
        );
        docker.volumes.get(manifest.targets[0]!.volumeName)!.CreatedAt =
          "2026-12-12T23:54:00.000Z";
      },
    },
    {
      name: "unexpected main-container state",
      mutate: ({ docker, stateDirectory }) => {
        const manifest = parseProvisionerManifestText(
          readFileSync(join(stateDirectory, "manifest.json"), "utf8"),
        );
        const container = docker.containers.get(manifest.targets[0]!.containerId)!;
        container.State.Running = true;
        container.State.Status = "running";
        container.State.StartedAt = "2026-12-12T23:54:00.000Z";
      },
    },
    {
      name: "secret-state reference mismatch",
      mutate: ({ stateDirectory }) => {
        updateJsonFile(join(stateDirectory, "secret-state.json"), (value) => {
          const targets = value.targets as Record<string, unknown>[];
          targets[0]!.bootstrapPasswordReference = {
            ...(targets[0]!.bootstrapPasswordReference as Record<string, unknown>),
            referenceId: "different-reference",
          };
        });
      },
    },
    {
      name: "unsafe secret-file mode",
      mutate: ({ secretDirectoryFactory }) => {
        chmodSync(
          join(secretDirectoryFactory.paths[0]!, "bootstrap", "bootstrap-password"),
          0o644,
        );
      },
    },
    {
      name: "secret-file symlink",
      mutate: ({ secretDirectoryFactory }) => {
        const path = join(
          secretDirectoryFactory.paths[0]!,
          "bootstrap",
          "bootstrap.sql",
        );
        rmSync(path);
        symlinkSync("bootstrap-password", path);
      },
    },
    {
      name: "secret-file hard link",
      mutate: ({ secretDirectoryFactory }) => {
        linkSync(
          join(
            secretDirectoryFactory.paths[0]!,
            "bootstrap",
            "bootstrap-password",
          ),
          join(secretDirectoryFactory.paths[0]!, "secret-hard-link"),
        );
      },
    },
    {
      name: "secret parent is not tmpfs",
      mutate: () => undefined,
      options: { mountInspector: new FakeSecretMountInspector("/dev/shm", "ext4") },
    },
  ];

  for (const scenario of scenarios) {
    await t.test(scenario.name, async (subtest) => {
      const checkpoint = await createBootstrapCreatedCheckpoint();
      subtest.after(checkpoint.cleanup);
      scenario.mutate(checkpoint);
      const persistedFiles = [
        "manifest.json",
        "bootstrap-state.json",
        "secret-state.json",
      ].map((file) => readFileSync(join(checkpoint.stateDirectory, file), "utf8"));

      await assert.rejects(() =>
        recoverBootstrapCheckpoint(checkpoint, scenario.options),
      );

      assert.deepEqual(checkpoint.docker.mutations, []);
      assert.deepEqual(checkpoint.docker.startRequests, []);
      assert.deepEqual(checkpoint.docker.bootstrapCreatePurposes, []);
      assert.deepEqual(checkpoint.docker.execCalls, []);
      assert.deepEqual(
        ["manifest.json", "bootstrap-state.json", "secret-state.json"].map((file) =>
          readFileSync(join(checkpoint.stateDirectory, file), "utf8")
        ),
        persistedFiles,
      );
    });
  }
});

test("recover-bootstrap probes for clean initialization before bootstrap SQL", async (t) => {
  const checkpoint = await createBootstrapCreatedCheckpoint();
  t.after(checkpoint.cleanup);
  checkpoint.docker.initializationProbeOutput = JSON.stringify({
    clusterIdentity: checkpoint.docker.clusterIdentity,
    currentDatabase: "postgres",
    currentUser: "postgres",
    bootstrapLoginEnabled: true,
    bootstrapPasswordPresent: true,
    expectedDatabasesAbsent: false,
    expectedRolesAbsent: true,
  });

  await assert.rejects(() => recoverBootstrapCheckpoint(checkpoint));

  assert.deepEqual(
    checkpoint.docker.startRequests,
    [parseBootstrapStateManifest(
      JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
    ).targets[0]!.bootstrapContainerId],
  );
  assert.equal(
    checkpoint.docker.execCalls.some((args) =>
      args.includes("/run/secrets/postgres/bootstrap.sql")
    ),
    false,
  );
  assert.deepEqual(checkpoint.docker.bootstrapCreatePurposes, []);
  const state = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  assert.equal(state.status, "partial");
  assert.equal(state.currentStage, "bootstrap-running");
  assert.ok(state.targets[0]!.bootstrapStartedAt);
});

test("partial bootstrap-retired state requires the pending target's retirement timestamp", async () => {
  const checkpoint = await createBootstrapCreatedCheckpoint();
  try {
    const raw = JSON.parse(
      readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8"),
    ) as Record<string, unknown>;
    raw.status = "partial";
    raw.currentStage = "bootstrap-retired";
    raw.failureStage = "bootstrap-retired";
    delete raw.uncertain;
    const targets = raw.targets as Record<string, unknown>[];
    delete targets[0]!.bootstrapRetiredAt;
    delete targets[1]!.bootstrapRetiredAt;
    assert.throws(() => parseBootstrapStateManifest(raw), /missing its retirement timestamp/i);

    targets[1]!.bootstrapRetiredAt = "2026-12-12T23:54:00.000Z";
    assert.throws(() => parseBootstrapStateManifest(raw), /missing its retirement timestamp/i);
  } finally {
    checkpoint.cleanup();
  }
});

test("recover-bootstrap persists failure checkpoints and fails closed on ambiguity", async (t) => {
  const scenarios: Array<{
    name: string;
    configure: (docker: FakeBootstrapAdapter) => void;
    stage: string;
    uncertain: boolean;
    retryMustFailClosed?: boolean;
  }> = [
    {
      name: "start failure",
      configure: (docker) => {
        docker.failAt = "bootstrap:start";
      },
      stage: "bootstrap-created",
      uncertain: false,
    },
    {
      name: "ambiguous start response",
      configure: (docker) => {
        docker.loseStartResponse = true;
      },
      stage: "bootstrap-created",
      uncertain: true,
      retryMustFailClosed: true,
    },
    {
      name: "initialization failure",
      configure: (docker) => {
        docker.failExecAt = "bootstrap:sql";
      },
      stage: "bootstrap-running",
      uncertain: false,
    },
    {
      name: "database verification failure",
      configure: (docker) => {
        docker.failExecAt = "bootstrap:verify";
      },
      stage: "database-verified",
      uncertain: false,
    },
    {
      name: "retirement SQL failure",
      configure: (docker) => {
        docker.failExecAt = "bootstrap:retire";
      },
      stage: "bootstrap-retirement-intent",
      uncertain: true,
      retryMustFailClosed: true,
    },
    {
      name: "retirement SQL assertion failure",
      configure: (docker) => {
        docker.failRetirementAssertion = true;
      },
      stage: "bootstrap-retirement-intent",
      uncertain: true,
      retryMustFailClosed: true,
    },
  ];

  for (const scenario of scenarios) {
    await t.test(scenario.name, async (subtest) => {
      const checkpoint = await createBootstrapCreatedCheckpoint();
      subtest.after(checkpoint.cleanup);
      scenario.configure(checkpoint.docker);

      await assert.rejects(
        () => recoverBootstrapCheckpoint(checkpoint),
        (error: unknown) =>
          error instanceof BootstrapOperationError &&
          error.stage === scenario.stage,
      );

      const state = parseBootstrapStateManifest(
        JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
      );
      assert.equal(state.status, "partial");
      assert.equal(state.currentStage, scenario.stage);
      assert.equal(state.uncertain ?? false, scenario.uncertain);
      assert.equal(checkpoint.docker.bootstrapCreatePurposes.length, 0);
      assert.equal(checkpoint.docker.mutations.includes("bootstrap:remove"), false);
      assert.equal(checkpoint.docker.mutations.includes("final:start"), false);
      if (scenario.retryMustFailClosed) {
        const mutations = [...checkpoint.docker.mutations];
        await assert.rejects(() => recoverBootstrapCheckpoint(checkpoint));
        assert.deepEqual(checkpoint.docker.mutations, mutations);
      }
    });
  }
});

test("isolated recovery test process exits naturally", async () => {
  const testFile = resolve("scripts/postgres-test-provisioner.test.ts");
  const childEnvironment = { ...process.env };
  delete childEnvironment.NODE_TEST_CONTEXT;
  const result = await runChildProcess(
    process.execPath,
    [
      "--import",
      "tsx",
      "--test",
      "--test-name-pattern=^recover-bootstrap persists failure checkpoints and fails closed on ambiguity$",
      testFile,
    ],
    {
      cwd: process.cwd(),
      env: childEnvironment,
      stdio: ["ignore", "pipe", "pipe"],
    },
    undefined,
    30_000,
  );

  assert.equal(result.exitCode, 0, result.output);
  assert.match(
    result.output,
    /recover-bootstrap persists failure checkpoints and fails closed on ambiguity/,
  );
  assert.match(result.output, /retirement SQL assertion failure/);
});

test("recover-bootstrap records bootstrap-retired before attempting to stop the container", async (t) => {
  const checkpoint = await createBootstrapCreatedCheckpoint();
  t.after(checkpoint.cleanup);
  let retiredWrites = 0;
  checkpoint.docker.beforeBootstrapStop = () => {
    const state = parseBootstrapStateManifest(
      JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
    );
    assert.equal(state.currentStage, "bootstrap-retired");
    assert.ok(state.targets[0]!.bootstrapRetiredAt);
    retiredWrites += 1;
  };
  let failRetiredWrite = true;

  await assert.rejects(() =>
    recoverBootstrapCheckpoint(checkpoint, {
      manifestWriteObserver: (manifest) => {
        if (manifest.currentStage === "bootstrap-retired" && failRetiredWrite) {
          failRetiredWrite = false;
          throw new Error("mocked bootstrap-retired checkpoint persistence failure");
        }
      },
    }),
  );

  const state = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  assert.equal(state.status, "partial");
  assert.equal(state.currentStage, "bootstrap-retired");
  assert.ok(state.targets[0]!.bootstrapRetiredAt);
  assert.equal(retiredWrites, 0);
  assert.equal(checkpoint.docker.mutations.includes("bootstrap:stop"), false);
  assert.equal(checkpoint.docker.mutations.includes("bootstrap:remove"), false);
});

test("retirement commit/checkpoint crash window remains explicitly ambiguous", async (t) => {
  const checkpoint = await createBootstrapCreatedCheckpoint();
  t.after(checkpoint.cleanup);
  let failRetiredWrites = 2;

  await assert.rejects(() =>
    recoverBootstrapCheckpoint(checkpoint, {
      manifestWriteObserver: (manifest) => {
        if (manifest.currentStage === "bootstrap-retired" && failRetiredWrites > 0) {
          failRetiredWrites -= 1;
          throw new Error("mocked durable checkpoint failure");
        }
      },
    }),
  );

  const state = parseBootstrapStateManifest(
    JSON.parse(readFileSync(join(checkpoint.stateDirectory, "bootstrap-state.json"), "utf8")),
  );
  assert.equal(state.currentStage, "bootstrap-retirement-intent");
  assert.equal(state.uncertain, true);
  assert.equal(state.targets[0]!.bootstrapRetiredAt, undefined);
  assert.equal(checkpoint.docker.mutations.includes("bootstrap:stop"), false);
  const mutations = [...checkpoint.docker.mutations];
  await assert.rejects(() => recoverBootstrapCheckpoint(checkpoint));
  assert.deepEqual(checkpoint.docker.mutations, mutations);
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
      stage: "bootstrap-created",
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
      name: "bootstrap credential retirement",
      failExecAt: "bootstrap:retire",
      stage: "bootstrap-retirement-intent",
      uncertain: true,
    },
    {
      name: "bootstrap retirement SQL assertion",
      failRetirementAssertion: true,
      stage: "bootstrap-retirement-intent",
      uncertain: true,
    },
    {
      name: "bootstrap stop",
      failAt: "bootstrap:stop",
      stage: "bootstrap-retired",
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
    if ("failRetirementAssertion" in scenario) docker.failRetirementAssertion = true;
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
        assert.equal(
          error.manifest.uncertain,
          scenario.uncertain ? true : undefined,
          scenario.name,
        );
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
    ["bootstrap", "--state-dir", "/tmp/state", "--identity-enumeration", "fixture"],
  ];

  errors.length = 0;

  for (const command of invalidCommands) {
    assert.equal(await runProvisionerCli(command, options), 2);
  }

  assert.equal(errors.length, invalidCommands.length);
  assert.ok(errors.every((error) => error.includes("error")));
});

test("production bootstrap CLI cannot select the test identity fixture", async () => {
  let fixtureProviderCalls = 0;
  const errors: string[] = [];
  const options = {
    docker: {} as never,
    environment: safeEnvironment(),
    identityEnumerationProvider: () => {
      fixtureProviderCalls += 1;
      return bootstrapWorkflowTestIdentityEnumeration();
    },
    writeError: (value: string) => errors.push(value),
    writeOutput: () => undefined,
  } as unknown as Parameters<typeof runProvisionerCli>[1];

  assert.equal(await productionRunProvisionerCli([
    "bootstrap",
    "--state-dir",
    "/tmp/provisioner-test-state",
    "--identity-enumeration",
    "fixture",
  ], options), 2);
  assert.equal(await productionRunProvisionerCli([
    "bootstrap",
    "--state-dir",
    "/tmp/provisioner-test-state",
  ], options), 2);
  assert.equal(fixtureProviderCalls, 0);
  assert.deepEqual(errors, [
    JSON.stringify({ error: "Unsupported provisioner command or option" }),
    JSON.stringify({ error: "Bootstrap adapter is unavailable" }),
  ]);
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
    ExitCode: 0,
    OOMKilled: false,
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
      Mounts: [
        {
          Type: "bind",
          Source: "/tmp/postgres-secret-fixture",
          Target: "/run/secrets/postgres",
          ReadOnly: true,
        },
        {
          Type: "volume",
          Source: `cyberconnect-postgres-${integrationRunId}`,
          Target: "/var/lib/postgresql",
          ReadOnly: false,
        },
      ],
      Devices: null,
      RestartPolicy: { Name: "no" },
      Privileged: false,
      NetworkMode: "bridge",
      CapAdd: null,
      GroupAdd: ["1000"],
      PortBindings: null,
    },
    NetworkSettings: { Ports: null, Networks: {} },
    Mounts: [
      {
        Type: "bind",
        Source: "/tmp/postgres-secret-fixture",
        Destination: "/run/secrets/postgres",
        RW: false,
      },
      {
        Type: "volume",
        Name: `cyberconnect-postgres-${integrationRunId}`,
        Source: `cyberconnect-postgres-${integrationRunId}`,
        Destination: "/var/lib/postgresql",
        RW: true,
      },
    ],
  };
  let response = JSON.stringify(inspection);
  const executor: DockerCommandExecutor = async () => ({ exitCode: 0, stdout: response });
  const adapter = new DockerCommandAdapter(executor, safeEnvironment());
  const identity = parseDockerContainerId("a".repeat(64));

  const parsed = await adapter.inspectContainer(identity);
  assert.equal(parsed.RestartCount, 0);
  assert.equal(parsed.State.ExitCode, 0);
  assert.equal(parsed.State.OOMKilled, false);
  assert.deepEqual(parsed.HostConfig.GroupAdd, ["1000"]);
  assert.equal("RestartCount" in parsed.State, false);
  assert.equal(parsed.Mounts[0]?.Type, "bind");
  assert.equal(parsed.Mounts[0]?.Name, undefined);
  assert.equal(parsed.Mounts[1]?.Type, "volume");
  assert.equal(
    parsed.Mounts[1]?.Type === "volume" ? parsed.Mounts[1].Name : undefined,
    `cyberconnect-postgres-${integrationRunId}`,
  );

  inspection.Mounts = [{
    Type: "bind",
    Name: "",
    Source: "/tmp/postgres-secret-fixture",
    Destination: "/run/secrets/postgres",
    RW: false,
  }];
  response = JSON.stringify(inspection);
  assert.equal((await adapter.inspectContainer(identity)).Mounts[0]?.Name, "");

  for (const invalidMount of [
    {
      Type: "volume",
      Source: `cyberconnect-postgres-${integrationRunId}`,
      Destination: "/var/lib/postgresql",
      RW: true,
    },
    {
      Type: "volume",
      Name: "",
      Source: `cyberconnect-postgres-${integrationRunId}`,
      Destination: "/var/lib/postgresql",
      RW: true,
    },
    {
      Type: "volume",
      Name: "invalid/volume",
      Source: `cyberconnect-postgres-${integrationRunId}`,
      Destination: "/var/lib/postgresql",
      RW: true,
    },
    {
      Type: "bind",
      Name: "unexpected-bind-name",
      Source: "/tmp/postgres-secret-fixture",
      Destination: "/run/secrets/postgres",
      RW: false,
    },
    {
      Type: "npipe",
      Name: "",
      Destination: "/run/secrets/postgres",
      RW: false,
    },
    {
      Type: "bind",
      Destination: "",
      RW: false,
    },
    {
      Type: "bind",
      Destination: "/run/secrets/postgres",
      RW: "false",
    },
  ]) {
    inspection.Mounts = [invalidMount];
    response = JSON.stringify(inspection);
    await assert.rejects(
      () => adapter.inspectContainer(identity),
      /container inspection is malformed/,
    );
  }

  inspection.RestartCount = undefined;
  state.RestartCount = 0;
  inspection.Mounts = [];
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
  inspection.RestartCount = 0;
  const hostConfig = inspection.HostConfig as Record<string, unknown>;
  for (const malformedGroupAdd of [[1000], "1000"]) {
    hostConfig.GroupAdd = malformedGroupAdd;
    response = JSON.stringify(inspection);
    await assert.rejects(
      () => adapter.inspectContainer(identity),
      /container inspection is malformed/,
    );
  }
  hostConfig.GroupAdd = ["1000"];
  state.ExitCode = "0";
  response = JSON.stringify(inspection);
  await assert.rejects(
    () => adapter.inspectContainer(identity),
    /container inspection is malformed/,
  );
  state.ExitCode = 0;
  state.OOMKilled = "false";
  response = JSON.stringify(inspection);
  await assert.rejects(
    () => adapter.inspectContainer(identity),
    /container inspection is malformed/,
  );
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
