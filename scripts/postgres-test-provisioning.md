# PostgreSQL Test Resource Provisioning

The PostgreSQL test harness does not provision resources as part of test or
migration execution. Resource creation is a separate operator-authorized
operation. Use only a trusted local Docker daemon and prevent any other Docker
client from changing resources for the duration of provisioning and subsequent
authorized use.

## Read-only inspection

The read-only commands are:

```sh
npm run test:postgres:provision -- plan
npm run test:postgres:provision -- images verify
```

`plan` inspects the active Docker context, daemon, exact local images, and
proposed resource-name collisions. It does not create Docker resources or
credentials. `images verify` inspects the two digest-pinned images and reports
missing or invalid images without pulling. The `plan` command is informational
and does not authorize creation.

## Wave 2 resource creation

The explicitly authorized creation command is:

```sh
npm run test:postgres:provision -- create \
  --state-dir /absolute/path/to/private-state
```

The state path must be absolute and free of symlink components. The command
creates or secures the directory to mode `0700` and writes its non-secret
`manifest.json` atomically with mode `0600`. It refuses an existing manifest,
resource-name collisions, unavailable or mismatched images, an unsuitable
daemon, or a daemon ID that differs from the observed identity.

The command observes the daemon ID internally and requires an interactive operator
confirmation by typing `EXCLUSIVE CONTROL`. This phrase and the daemon ID are
operator attestations, not technical proof that a local socket is exclusively
controlled. Proceed only when the operator has independently established
trusted exclusive control; do not allow any other Docker client to manipulate
the daemon during the operation.

The provisioner generates two distinct UUIDv4 run IDs and creates, for each
target, a fresh internal bridge network, a fresh local volume, and a final
PostgreSQL container. It uses only the exact pinned PostgreSQL digest, creates
the container promptly after its volume, attests labels and configuration, and
leaves the container in Docker's `created` (stopped) state. Container creation
uses Docker's `--pull never` option in addition to pre-verifying both images,
so a missing image cannot trigger an implicit pull. The two targets do not
share networks or volumes. Docker exposes a volume's name rather than a
separate opaque volume ID; the manifest records that exact unique name and the
inspected creation timestamp. Network and container IDs are recorded in full
immediately after creation.

The manifest contains resource ownership identifiers, labels, timestamps, the
observed daemon ID, and the operator confirmation state; it contains no
credentials. On any failure after creation begins, the command records the
failure stage and known resources, reports their IDs/names, and does not delete
anything. Preserve the manifest. The explicit `recover-bootstrap` command
described below is limited to one bootstrap-created pre-start checkpoint; other
partial states remain fail-closed and require separate investigation. No
automatic cleanup or broad name-based deletion is implemented.

This wave does not pull images, start containers, create passwords, inject
secrets, initialize databases or roles, run PostgreSQL, execute tests or
migrations, or clean up resources. The commands shown here are for later
operator use; this implementation task does not execute them.

## Wave 3 bootstrap lifecycle

After a complete Wave 2 manifest exists in the state directory, run:

```sh
npm run test:postgres:provision -- bootstrap \
  --state-dir /absolute/path/to/private-state
```

If that bootstrap attempt stopped at the exact supported pre-start checkpoint,
the separate recovery command is:

```sh
npm run test:postgres:provision -- recover-bootstrap \
  --state-dir /absolute/path/to/private-state
```

Recovery requires a fresh exclusive-daemon confirmation and accepts only a
partial `bootstrap-created` checkpoint with a persisted integration bootstrap
container ID. It validates all state, resources, and existing secret-file
metadata before starting that recorded ID. It never adopts or replaces the
integration bootstrap container. It starts no rehearsal bootstrap container
until integration has passed the read-only initialization probe and completed
reconciliation. During this recovery preflight only, the integration volume
must be attached to exactly the recorded main container and the independently
attested, never-started bootstrap helper. All ordinary provisioning and
rehearsal attestations retain the single-container attachment requirement.
Ordinary `bootstrap` never resumes a partial state.

To run the same recovery preflight without starting or changing anything:

```sh
npm run test:postgres:provision -- check-bootstrap-recovery \
  --state-dir /absolute/path/to/private-state
```

This command requires fresh exclusive-daemon authorization and reports only
whether the preflight is ready. It does not enter the bootstrap workflow.

Bootstrap password and SQL files use mode `0440` inside a `0710` bootstrap
directory, with their group set to the provisioner's verified primary GID.
Bootstrap containers receive exactly that supplementary group; application
credential permissions and the protected parent directory remain unchanged.

For the narrowly supported exited-helper permission failure, the separate
repair command is:

```sh
npm run test:postgres:provision -- repair-bootstrap-start-failure \
  --state-dir /absolute/path/to/private-state
```

This command requires fresh exclusive-daemon authorization and accepts only
the recorded integration helper with exit code 1, no OOM kill or restart, and
the exact bootstrap-password permission-denied diagnostic. It re-attests
ownership, image, security, mount, main-container, network, volume, and secret
metadata before persisting a repair-intent checkpoint. It removes only that
helper ID, corrects the protected bootstrap-file metadata, and creates and
attests a replacement helper. The replacement remains unstarted; the command
does not execute SQL or modify the main container, network, or volume. An
interrupted repair-intent checkpoint is fail-closed and is not automatically
retried.

The bootstrap command performs fresh daemon inspection and the same internal
interactive `EXCLUSIVE CONTROL` authorization gate. It does not accept a
caller-supplied daemon ID or authorization callback. It verifies the exact
PostgreSQL image and its `POSTGRES_PASSWORD_FILE` entrypoint handling, creates
independent protected secret directories on verified tmpfs, initializes each
database/role independently, retires the bootstrap login and verifies its
catalog state in the same authenticated PostgreSQL session, durably records
the `bootstrap-retired` checkpoint, removes only the exact bootstrap container,
retains only the application credential reference, and starts each final
target independently.

There is an unavoidable ambiguity window after PostgreSQL commits the
retirement transaction but before the `bootstrap-retired` checkpoint is
persisted. A crash in this interval leaves the durable state at
`bootstrap-retirement-intent`, marked uncertain before the SQL request; do not
infer that retirement completed or automatically replay the operation.
Recovery must treat this state as ambiguous and fail closed.

The command writes two separate atomic state files:

- `bootstrap-state.json` — nonsecret lifecycle and resource ownership state.
- `secret-state.json` — nonsecret references to the protected temporary
  application credential and bootstrap source files.

Neither file contains passwords or database URLs. The application credential
file remains in the protected tmpfs directory and is referenced by
`secret-state.json`. A future authorized operator must read the protected
credential file only through the approved test-runner secret-state mechanism;
do not print or copy its contents into terminal output.

On an invocation that finds complete persistent state, the provisioner
revalidates the state directory and all three manifests, rechecks the approved
tmpfs mount, and verifies both retained application credential files before
reporting completion. It also read-only inspects both final containers by
persisted full ID, checks the current Docker daemon identity, and re-attests
the pinned image, exact resource labels, internal network, exclusive volume
mount, running/healthy state, and absence of published ports or unsafe
configuration. Recovery does not run temporary containers.

The test runner performs the same filesystem validation before it returns
either target for use. Its existing host preflight then inspects both live
targets, reads each cluster identity, compares it with the identity recorded
during bootstrap, and verifies database identity, role privileges, access
boundaries, and (where required) catalog emptiness. Both targets must pass
before migration or tests execute. If any resource or secret is missing or unsafe, or persisted and live
identities disagree, test preflight fails closed. It does not recreate
credentials or bootstrap sources, adopt resources, or mutate Docker or
PostgreSQL. Preserve the state and do not treat a failed validation as a new
provisioning run.

The current Codespaces host cannot establish the exact-image runtime
compatibility or trusted exclusive daemon control required for execution.
The lifecycle is implemented and tested with deterministic mock adapters.
Runtime verification remains blocked until a dedicated approved Linux host has
the exact image and trusted exclusive daemon control.

## Database targets

Use the approved `linux/amd64` PostgreSQL image:

`docker.io/library/postgres@sha256:e7213419f07ddec4185ba84d357ab644cf19c52e7ef95ac59ff37cb6c8e1c763`

The container must use that exact canonical image reference. For Docker's
`RepoDigests`, the guard accepts exactly one of the equivalent official
references `docker.io/library/postgres@sha256:<digest>` or
`postgres@sha256:<digest>`, with the exact digest above. Extra, missing, or
unexpected repository references are rejected.

Provision two independent targets, each with a fresh UUIDv4 run ID, a distinct
container, a newly created empty local volume, and a distinct Docker internal
bridge network. Do not restore, reuse, or seed either volume. Each database
container must be attached only to its own internal network, and each network
must contain only that target's database container except while its
single-target runner is executing. Do not publish any database port:
`HostConfig.PortBindings` must be empty and `NetworkSettings.Ports` must show
no binding. Host-loopback publishing is not supported.

For each target, use the deterministic alias
`cyberconnect-postgres-<run-id>` and set it as a network alias. Set the
container label `com.cyberconnect.disposable-postgres.network-alias` to the
same value. Configure the database URL with that exact alias and PostgreSQL's
internal port `5432`; loopback, arbitrary remote hostnames, host-address
overrides, and URL connection overrides are rejected.

Create a new local volume named `cyberconnect-postgres-<run-id>` with the
following labels:

- `com.cyberconnect.disposable-postgres=true`
- `com.cyberconnect.disposable-postgres.run-id=<run-id>`
- `com.cyberconnect.disposable-postgres.purpose=postgres-data`
- `com.cyberconnect.disposable-postgres.managed-by=cyberconnect-test-provisioner`

Use the local volume driver and scope, no driver options, and create the
volume no more than 60 seconds before its container. The volume must be
attached only to its matching container with Docker's `volume-nocopy` option.
The single writable named-volume mount must cover the image's configured
`PGDATA` (`/var/lib/postgresql/18/docker`) at the declared parent volume path
(`/var/lib/postgresql`). Bind mounts, anonymous volumes, extra mounts, and
other mount destinations are rejected.

Required container labels:

- `com.cyberconnect.disposable-postgres=true`
- `com.cyberconnect.disposable-postgres.run-id=<run-id>`
- `com.cyberconnect.disposable-postgres.volume-name=cyberconnect-postgres-<run-id>`
- `com.cyberconnect.disposable-postgres.network-alias=cyberconnect-postgres-<run-id>`
- `com.cyberconnect.disposable-postgres.managed-by=cyberconnect-test-provisioner`

Provide the corresponding URL, full container ID, and run ID through
`CYBERCONNECT_PG_TEST_DATABASE_URL`, `CYBERCONNECT_PG_TEST_CONTAINER_ID`,
`CYBERCONNECT_PG_TEST_RUN_ID` and
`CYBERCONNECT_PG_MIGRATION_DATABASE_URL`,
`CYBERCONNECT_PG_MIGRATION_CONTAINER_ID`,
`CYBERCONNECT_PG_MIGRATION_RUN_ID`. Keep the credentials temporary, distinct,
least-privilege, and limited to their own database. The harness writes only
the current target's runner environment to a mode-0400 temporary file outside
the repository; it mounts that file read-only into one runner and removes it
on success or failure. Do not print URLs or credentials.

## Runner topology and execution

The harness host process performs Docker image, container, volume, and network
attestation. It verifies the local Docker endpoint, pinned image, exact target
network/alias/address, exclusive volume attachment, cluster system identifier,
and unchanged container proof before each runner. Database queries and all
application database work run inside a separate, short-lived test runner
attached to exactly one target's internal network. A runner never joins both
networks, and the runner is removed before the next operation. The network must
contain only the attested database and that one runner while it runs.

The required runner is the official Node 24 image pinned to this
`linux/amd64` digest:

`docker.io/library/node@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8`

The runner is never pulled by the harness. Provisioning must make this exact
image available locally before execution. The runner has no host networking,
published ports, Docker socket, Docker daemon environment, privileged mode,
or added capabilities. It drops all capabilities, enables no-new-privileges,
runs as UID/GID `1000:1000`, uses a read-only root filesystem, mounts staged
source and dependencies read-only, and has only a bounded no-exec `/tmp`
tmpfs plus explicitly limited 64 MiB shared memory. CPU, memory, process count,
and operation time are bounded. Source
staging excludes `.git`, dependencies, build output, `.env*` files, common
key/certificate formats, files ending in `credential(s)`, and ZIP archives.

Run the dedicated no-mutation two-target check:

```sh
npm run test:postgres:preflight
```

It starts two separate runners sequentially, one on each database network. Each
independently verifies database/server identity, empty catalog state,
least-privilege role properties, and effective CONNECT boundaries. Only after
both runner results have been collected does the host compare the identities.
Different clusters may have equal database OIDs; targets on the same cluster
must have different database OIDs and names. Missing or ambiguous cluster
identity fails closed. The preflight performs no SQL writes, fixtures, schema
changes, or migrations.

`npm run test:postgres` repeats both preflights immediately before its first
migration, then launches separate integration-migration and integration-test
runners on the integration network. The first migration is unreachable unless
both target preflights and the separation checks succeed.
`npm run test:postgres:migrations` independently preflights both targets,
requiring the rehearsal target to be empty, then runs the populated rehearsal
only in a separate runner on the rehearsal network. It applies migrations
0000-0009, inserts synthetic legacy rows, then applies and verifies migration
0010 and the application system-audit writer. The two-target preflight in that
workflow allows the already-migrated integration target but still verifies its
identity and privileges.

## Abort and cleanup conditions

Abort before any migration on any unexpected image, container, volume, network,
mount, database identity, alias/address, cluster identity, existing application
object, migration journal, role privilege, CONNECT boundary, or runner
configuration. Also abort if the Docker daemon cannot be exclusively
controlled, the volumes cannot be established as newly created and empty, or
the Node runner image is unavailable at the exact digest.

The host runner orchestrator removes only the runner container it created and
always removes that runner's temporary secret file. After the authorized
execution, clean up only the exact disposable database containers, networks,
and named volumes created for these run IDs; verify their labels and IDs before
removal. Preserve all unrelated Docker resources.

Docker metadata cannot prove that a newly named volume has no restored data,
and CLI inspection alone cannot prevent an independent Docker client from
attaching or changing resources after a check. Those controls require a trusted
provisioner and exclusive daemon access; if either guarantee is unavailable,
do not execute the PostgreSQL workflow.
