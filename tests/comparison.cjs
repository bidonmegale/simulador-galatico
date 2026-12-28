const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const env = { window: {}, document: {}, performance: { now: () => 0 } };
vm.createContext(env);
for (const file of [
  'initial-state.js',
  'lab-profiles.js',
  'lab.js',
  'collisions.js',
  'local-engine.js',
  'comparison-worker.js',
  'comparison.js',
])
  vm.runInContext(fs.readFileSync('static/' + file, 'utf8'), env);
module.exports = (async () => {
  const actual = new env.window.OrbitaLocalSimulation(),
    before = actual.request('state');
  const jupiter = actual.state.bodies.find((b) => b.name === 'Júpiter');
  const dynamic = actual.state.bodies.filter((b) => !b.catalog),
    previous = new Map(dynamic.map((b, i) => [b.id, actual.acceleration()[i]]));
  actual.request('remove', { id: jupiter.id });
  const newDynamic = actual.state.bodies.filter((b) => !b.catalog),
    acc = actual.acceleration();
  for (let i = 0; i < newDynamic.length; i++) {
    const b = newDynamic[i],
      r = jupiter.position.map((v, k) => v - b.position[k]),
      r3 = Math.hypot(...r) ** 3;
    for (let k = 0; k < 3; k++)
      assert(
        Math.abs(
          previous.get(b.id)[k] - acc[i][k] - (0.0002959122082855911 * jupiter.mass * r[k]) / r3,
        ) < 1e-18,
        'Removing Jupiter must remove its acceleration contribution.',
      );
    const original = before.bodies.find((x) => x.id === b.id);
    assert.deepEqual(b.position, original.position);
    assert.deepEqual(b.velocity, original.velocity);
  }
  let last;
  const comparison = new env.window.OrbitaComparison(before, (result) => (last = result));
  comparison.update(actual.request('state'));
  await new Promise(setImmediate);
  assert(last.ready);
  assert(last.differences.every((b) => b.km === 0));
  actual.advance(30);
  comparison.update(actual.request('state'));
  await new Promise(setImmediate);
  assert(last.ready);
  const saturn = last.differences.find((b) => b.name === 'Saturno');
  assert(saturn.km > 1000 && saturn.km < 3000);
  const sourceEnv = { window: {} };
  vm.runInNewContext(fs.readFileSync('static/comparison-worker-source.js', 'utf8'), sourceEnv);
  let workerResult;
  const worker = { performance: { now: () => 0 }, postMessage: (r) => (workerResult = r) };
  worker.self = worker;
  vm.createContext(worker);
  vm.runInContext(sourceEnv.window.ORBITA_COMPARISON_WORKER, worker);
  const filtered = { ...before, bodies: before.bodies.filter((b) => !b.catalog) };
  worker.onmessage({ data: { initial: filtered, actual: actual.request('state') } });
  assert(workerResult.ready);
  const workerSaturn = workerResult.differences.find((b) => b.name === 'Saturno');
  assert(
    Math.abs(workerSaturn.km - saturn.km) < 1e-6,
    'Embedded worker and fallback should compute the same reference.',
  );
  comparison.stop();
  assert(comparison.stopped);

  // The browser may already have queued a message before termination.
  env.window.ORBITA_COMPARISON_WORKER = sourceEnv.window.ORBITA_COMPARISON_WORKER;
  env.Blob = Blob;
  env.URL = URL;
  let pendingWorker;
  let terminations = 0;
  env.Worker = class {
    constructor() {
      pendingWorker = this;
    }
    postMessage(message) {
      this.sent = message;
    }
    terminate() {
      terminations++;
    }
  };
  vm.runInContext(fs.readFileSync('static/comparison.js', 'utf8'), env);
  const pending = new env.window.OrbitaComparison(before, () => assert.fail('Late result'), {
    rigidity: 2,
  });
  pending.update(before);
  pending.update(actual.request('state'));
  assert.equal(pendingWorker.sent.tideSettings.rigidity, 2);
  pending.stop();
  pendingWorker.onmessage({ data: workerResult });
  pendingWorker.onerror();
  assert.equal(pending.pending, null);
  assert.equal(terminations, 1);
  console.log(
    `Comparison OK: unchanged instantaneous positions, correct acceleration change, matched times, Saturn Δ=${saturn.km.toFixed(1)} km after 30 days, standalone worker parity.`,
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
