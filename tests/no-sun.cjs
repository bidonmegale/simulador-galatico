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
])
  vm.runInContext(fs.readFileSync('static/' + file, 'utf8'), env);
const sim = new env.window.OrbitaLocalSimulation(),
  before = sim.request('state'),
  sun = before.bodies.find((b) => b.id === 'sun');
const removed = sim.request('remove', { id: 'sun' });
assert.equal(removed.bodies.length, before.bodies.length - 1);
assert(!removed.bodies.some((b) => b.id === 'sun'));
assert.deepEqual(removed.reference_frame.position, sun.position);
for (const b of removed.bodies) {
  const previous = before.bodies.find((p) => p.id === b.id);
  assert.deepEqual(b.position, previous.position);
  assert.deepEqual(b.velocity, previous.velocity);
}
const reference = new env.window.OrbitaLocalSimulation();
reference.load(before);
let result = env.window.orbitaReferenceStep(reference, removed);
assert(result.ready);
assert(result.differences.every((b) => b.km === 0));
sim.advance(30);
result = env.window.orbitaReferenceStep(reference, sim.request('state'));
assert(result.ready);
assert(result.differences.find((b) => b.name === 'Terra').km > 1e6);
const saved = sim.request('state'),
  restored = new env.window.OrbitaLocalSimulation();
restored.request('load', saved);
assert.deepEqual(restored.state.reference_frame, saved.reference_frame);
assert.equal(restored.state.bodies.length, saved.bodies.length);
assert.throws(() =>
  restored.request('add', { name: 'No sun orbit', mass: 1, radius: 1, a: 1, e: 0 }),
);
restored.request('add', {
  name: 'Free body',
  kind: 'asteroid',
  mass: 0,
  radius: 1,
  mode: 'cartesian',
  position: [2, 0, 0],
  velocity: [0, 20, 0],
});
const earth = restored.state.bodies.find((b) => b.name === 'Terra');
restored.request('add', {
  name: 'Moon without Sun',
  kind: 'moon',
  parent: earth.id,
  mass: 0.001,
  radius: 1000,
  a: 384400 / 149597870.7,
  e: 0,
});
assert.equal(restored.state.bodies.at(-1).parent, earth.id);
restored.request('load', { ...saved, bodies: [] });
restored.advance(1);
assert.equal(restored.state.bodies.length, 0);
restored.request('add', {
  name: 'One body',
  kind: 'planet',
  mass: 1,
  radius: 1000,
  mode: 'cartesian',
  position: [0, 0, 0],
  velocity: [0, 1, 0],
});
assert.equal(restored.state.bodies.length, 1);
restored.request('reset');
assert(restored.state.bodies.some((b) => b.id === 'sun'));
assert.equal(restored.state.reference_frame, null);
const sourceEnv = { window: {} };
vm.runInNewContext(fs.readFileSync('static/comparison-worker-source.js', 'utf8'), sourceEnv);
let workerResult;
const worker = { performance: { now: () => 0 }, postMessage: (r) => (workerResult = r) };
worker.self = worker;
vm.createContext(worker);
vm.runInContext(sourceEnv.window.ORBITA_COMPARISON_WORKER, worker);
worker.onmessage({
  data: {
    initial: { ...before, bodies: before.bodies.filter((b) => !b.catalog) },
    actual: sim.request('state'),
  },
});
assert(workerResult.ready);
assert(workerResult.differences.find((b) => b.name === 'Terra').km > 1e6);
console.log(
  'No-Sun engine OK: preserves positions/velocities, remaining gravity, inertial comparison, save/load, creation, empty scene, reset and embedded worker.',
);
