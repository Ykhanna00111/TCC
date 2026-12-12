import assert from "node:assert/strict";
import {
  chmodSync,
  lstatSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
  ProvisioningOperationError,
  assertDistinctRunIds,
  createProvisioningPlan,
  createPostgresResources,
  findResourceNameCollisions,
  makePlannedPostgresTargets,
  parseDockerContainerId,
  parseDockerContainerName,
  parseDockerNetworkId,
  parseDockerNetworkName,
  parseDockerVolumeName,
  parseProvisionerRunId,
  runProvisionerCli,
  inspectDockerDaemon,
  verifyNodeRunnerImage,
  verifyPostgresImage,
  verifyImagesReadOnly,
  type DockerCommandExecutor,
  type DockerDaemonReport,
  type DockerProvisioningAdapter,
  type DockerExecutionOptions,
  type DockerExecutionResult,
  parseProvisionerManifestText,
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
  readonly manifestSnapshots: string[] = [];
  readonly images = new Map<string, DockerImageInspection | null>([
    [postgresReference, postgresImage()],
    [nodeReference, nodeImage()],
  ]);
  readonly networks = new Map<string, DockerNetworkInspection>();
  readonly volumes = new Map<string, DockerVolumeInspection>();
  readonly containers = new Map<string, DockerContainerInspection>();
  context = safeContext;
  daemon: unknown = safeDaemonInfo;
  failAt: string | undefined;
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
    return [...this.inventory.containerNames];
  }

  async listVolumeNames(): Promise<string[]> {
    this.calls.push("listVolumeNames");
    return [...this.inventory.volumeNames];
  }

  async listNetworkNames(): Promise<string[]> {
    this.calls.push("listNetworkNames");
    return [...this.inventory.networkNames];
  }

  async createNetwork(target: ReturnType<typeof makePlannedPostgresTargets>[0]): Promise<string> {
    const operation = `${target.purpose}:network-create`;
    this.mutations.push(operation);
    this.fail(operation);
    const id = `c${String(this.nextNetworkId++).padStart(63, "0")}`;
    this.networks.set(target.networkName, {
      Id: id,
      Name: target.networkName,
      Driver: "bridge",
      Scope: "local",
      Internal: true,
      Labels: { ...target.networkLabels },
      Containers: {},
    });
    this.afterMutation?.(operation);
    return id;
  }

  async inspectNetwork(identity: string): Promise<DockerNetworkInspection> {
    this.observeManifest();
    const network = [...this.networks.values()].find((item) =>
      item.Id === identity || item.Name === identity
    );
    if (!network) throw new Error("network not found");
    return network;
  }

  async createVolume(target: ReturnType<typeof makePlannedPostgresTargets>[0]): Promise<string> {
    const operation = `${target.purpose}:volume-create`;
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
    return target.volumeName;
  }

  async inspectVolume(name: string): Promise<DockerVolumeInspection> {
    this.observeManifest();
    const volume = this.volumes.get(name);
    if (!volume) throw new Error("volume not found");
    return volume;
  }

  async createContainer(target: ReturnType<typeof makePlannedPostgresTargets>[0]): Promise<string> {
    const operation = `${target.purpose}:container-create`;
    this.mutations.push(operation);
    this.fail(operation);
    const id = `${String.fromCharCode(96 + this.nextContainerId++)}${"a".repeat(63)}`;
    const network = this.networks.get(target.networkName);
    if (!network) throw new Error("network missing");
    const container: DockerContainerInspection = {
      Id: id,
      Image: `sha256:${"a".repeat(64)}`,
      Created: new Date().toISOString(),
      State: {
        Running: this.invalidContainerState,
        Status: this.invalidContainerState ? "running" : "created",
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
            NetworkID: network.Id,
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
    network.Containers = { [id]: { Name: target.containerName } };
    this.afterMutation?.(operation);
    return id;
  }

  async inspectContainer(identity: string): Promise<DockerContainerInspection> {
    this.observeManifest();
    const container = this.containers.get(identity);
    if (!container) throw new Error("container not found");
    return container;
  }

  async listContainersUsingVolume(name: string): Promise<string[]> {
    return [...this.containers.values()]
      .filter((container) => container.Mounts.some((mount) => mount.Name === name))
      .map((container) => container.Id);
  }

  private fail(operation: string): void {
    if (this.failAt === operation) {
      throw new Error("mocked Docker failure containing SECRET_OUTPUT");
    }
  }

  private observeManifest(): void {
    if (this.manifestPathToObserve) {
      this.manifestSnapshots.push(readFileSync(this.manifestPathToObserve, "utf8"));
    }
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

function fixtureRunIds(): readonly [string, string] {
  return [integrationRunId, rehearsalRunId];
}

function createOptions(stateDirectory: string) {
  return {
    environment: safeEnvironment(),
    stateDirectory,
    confirmedDaemonId: "daemon-identity-1234",
    runIds: fixtureRunIds(),
    confirmExclusiveDaemonControl: async () => true,
  };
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

test("pinned PostgreSQL image verifies exact digest, platform, PGDATA, and volume configuration", () => {
  assert.doesNotThrow(() => verifyPostgresImage(postgresImage()));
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

  const report = await createPostgresResources(docker, createOptions(stateDirectory));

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

test("create CLI requires the observed daemon ID and a separate explicit exclusivity confirmation", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();
  let confirmations = 0;
  const errors: string[] = [];
  const options = {
    docker,
    environment: safeEnvironment(),
    runIdFactory: (() => {
      let index = 0;
      const ids = fixtureRunIds();
      return () => ids[index++ % ids.length]!;
    })(),
    confirmExclusiveDaemonControl: async () => {
      confirmations += 1;
      return true;
    },
    writeError: (value: string) => errors.push(value),
    writeOutput: () => undefined,
  };

  assert.equal(await runProvisionerCli([
    "create",
    "--state-dir",
    stateDirectory,
    "--confirm-daemon-id",
    "different-daemon",
  ], options), 1);
  assert.equal(confirmations, 0);
  assert.deepEqual(docker.mutations, []);
  assert.equal(errors.some((error) => error.includes("different-daemon")), false);

  const report: string[] = [];
  assert.equal(await runProvisionerCli([
    "create",
    "--state-dir",
    stateDirectory,
    "--confirm-daemon-id",
    "daemon-identity-1234",
  ], {
    ...options,
    writeOutput: (value) => report.push(value),
  }), 0);
  assert.equal(confirmations, 1);
  assert.equal(JSON.parse(report[0] ?? "{}").command, "create");
  assert.equal(docker.mutations.length, 6);
});

test("create rejects wrong or missing images and resource-name collisions before mutation", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();

  docker.images.set(postgresReference, null);
  await assert.rejects(
    () => createPostgresResources(docker, createOptions(stateDirectory)),
    /exact digest-pinned images/,
  );
  assert.deepEqual(docker.mutations, []);

  docker.images.set(postgresReference, postgresImage());
  docker.images.set(nodeReference, null);
  await assert.rejects(
    () => createPostgresResources(docker, createOptions(stateDirectory)),
    /exact digest-pinned images/,
  );
  docker.images.set(nodeReference, nodeImage({ Architecture: "arm64" }));
  await assert.rejects(
    () => createPostgresResources(docker, createOptions(stateDirectory)),
    /exact digest-pinned images/,
  );
  assert.deepEqual(docker.mutations, []);

  docker.images.set(nodeReference, nodeImage());
  docker.images.set(postgresReference, postgresImage({
    RepoDigests: [`docker.io/library/postgres@sha256:${"f".repeat(64)}`],
  }));
  await assert.rejects(
    () => createPostgresResources(docker, createOptions(stateDirectory)),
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
      () => createPostgresResources(docker, createOptions(stateDirectory)),
      /resource names already exist/,
    );
  }
  assert.deepEqual(docker.mutations, []);
});

test("create fails closed before mutation for unsuitable daemon or declined exclusivity", async (t) => {
  const wrongDaemonDirectory = createStateDirectory();
  const declinedDirectory = createStateDirectory();
  t.after(() => rmSync(wrongDaemonDirectory, { recursive: true, force: true }));
  t.after(() => rmSync(declinedDirectory, { recursive: true, force: true }));
  const wrongDaemon = new FakeDockerAdapter();
  wrongDaemon.daemon = { ...safeDaemonInfo, ID: "other-daemon" };
  await assert.rejects(
    () => createPostgresResources(wrongDaemon, createOptions(wrongDaemonDirectory)),
    /does not match the confirmed daemon identity/,
  );
  assert.deepEqual(wrongDaemon.mutations, []);

  const declined = new FakeDockerAdapter();
  await assert.rejects(
    () => createPostgresResources(declined, {
      ...createOptions(declinedDirectory),
      confirmExclusiveDaemonControl: async () => false,
    }),
    /was not confirmed/,
  );
  assert.deepEqual(declined.mutations, []);
});

test("create CLI reports partial ownership without leaking Docker output", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();
  docker.failAt = "integration:volume-create";
  const errors: string[] = [];
  let index = 0;
  const runIds = fixtureRunIds();

  assert.equal(await runProvisionerCli([
    "create",
    "--state-dir",
    stateDirectory,
    "--confirm-daemon-id",
    "daemon-identity-1234",
  ], {
    docker,
    environment: safeEnvironment(),
    runIdFactory: () => runIds[index++ % runIds.length]!,
    confirmExclusiveDaemonControl: async () => true,
    writeOutput: () => undefined,
    writeError: (value) => errors.push(value),
  }), 1);

  const report = JSON.parse(errors[0] ?? "{}") as {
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
  assert.equal(errors.join("").includes("SECRET_OUTPUT"), false);
  assert.equal(docker.mutations.length, 2);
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
    () => createPostgresResources(docker, createOptions(stateDirectory)),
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
      () => createPostgresResources(docker, createOptions(stateDirectory)),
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

test("final attestation rejects a running container and preserves its full ID", async (t) => {
  const stateDirectory = createStateDirectory();
  t.after(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const docker = new FakeDockerAdapter();
  docker.invalidContainerState = true;

  await assert.rejects(
    () => createPostgresResources(docker, createOptions(stateDirectory)),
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
    () => createPostgresResources(docker, createOptions(stateDirectory)),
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
