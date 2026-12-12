import assert from "node:assert/strict";
import test from "node:test";
import {
  runConcurrentOperationsAtPostgresBarrier,
  type PostgresRaceBarrierController,
} from "./postgres-test-barrier";

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

function createBarrierController(options: {
  waitForCompetitors?: (signal: AbortSignal) => Promise<number[]>;
  rollbackReleases?: boolean;
} = {}) {
  const releaseGate = deferred<void>();
  const observedPids = [7101, 7102];
  const state = {
    acquired: false,
    released: false,
    rolledBack: false,
    cancelled: false,
    closed: false,
  };
  const barrier: PostgresRaceBarrierController = {
    async acquire() {
      state.acquired = true;
    },
    waitForCompetitors(signal) {
      if (options.waitForCompetitors) return options.waitForCompetitors(signal);
      return Promise.resolve(observedPids);
    },
    async release() {
      state.released = true;
      releaseGate.resolve();
    },
    async rollback() {
      state.rolledBack = true;
      if (options.rollbackReleases !== false) releaseGate.resolve();
    },
    observedBackendPids() {
      return observedPids;
    },
    async cancelOperations() {
      state.cancelled = true;
      releaseGate.resolve();
    },
    async close() {
      state.closed = true;
    },
  };
  return { barrier, releaseGate, state, observedPids };
}

test("PostgreSQL barrier waits for distinct independent backends before release", async () => {
  const { barrier, releaseGate, state, observedPids } = createBarrierController();
  const result = await runConcurrentOperationsAtPostgresBarrier(
    barrier,
    2,
    () => [
      releaseGate.promise.then(() => "first"),
      releaseGate.promise.then(() => "second"),
    ],
    { timeoutMs: 100 },
  );

  assert.deepEqual(result.results, ["first", "second"]);
  assert.deepEqual(result.backendPids, observedPids);
  assert.equal(new Set(result.backendPids).size, 2);
  assert.equal(state.released, true);
  assert.equal(state.rolledBack, false);
  assert.equal(state.closed, true);
});

test("PostgreSQL barrier timeout rolls back, cancels blocked work, and closes the controller", async () => {
  const { barrier, releaseGate, state } = createBarrierController({
    rollbackReleases: false,
    waitForCompetitors: (signal) => new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(new Error("barrier wait aborted")), { once: true });
    }),
  });
  await assert.rejects(
    runConcurrentOperationsAtPostgresBarrier(
      barrier,
      2,
      () => [
        releaseGate.promise.then(() => "first"),
        releaseGate.promise.then(() => "second"),
      ],
      { timeoutMs: 10 },
    ),
    /Timed out waiting for independent PostgreSQL operations/,
  );

  assert.equal(state.rolledBack, true);
  assert.equal(state.cancelled, true);
  assert.equal(state.closed, true);
});

test("PostgreSQL barrier failure before release cleans up blocked operations", async () => {
  const { barrier, releaseGate, state } = createBarrierController();
  await assert.rejects(
    runConcurrentOperationsAtPostgresBarrier(
      barrier,
      2,
      () => [
        releaseGate.promise.then(() => "first"),
        releaseGate.promise.then(() => "second"),
      ],
      {
        timeoutMs: 100,
        beforeRelease: async () => {
          throw new Error("synthetic release failure");
        },
      },
    ),
    /synthetic release failure/,
  );

  assert.equal(state.rolledBack, true);
  assert.equal(state.cancelled, false);
  assert.equal(state.closed, true);
});

test("PostgreSQL barrier rejects duplicate backend identities and cancels pending operations", async () => {
  const { barrier, releaseGate, state } = createBarrierController({
    waitForCompetitors: async () => [7101, 7101],
  });
  await assert.rejects(
    runConcurrentOperationsAtPostgresBarrier(
      barrier,
      2,
      () => [
        releaseGate.promise.then(() => "first"),
        releaseGate.promise.then(() => "second"),
      ],
      { timeoutMs: 100 },
    ),
    /did not observe distinct competing backends/,
  );

  assert.equal(state.rolledBack, true);
  assert.equal(state.cancelled, false);
  assert.equal(state.closed, true);
});
