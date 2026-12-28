const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const env = { window: {}, performance: { now: () => 0 } };
vm.createContext(env);
for (const file of [
  'initial-state.js',
  'lab-profiles.js',
  'lab.js',
  'collisions.js',
  'local-engine.js',
])
  vm.runInContext(fs.readFileSync(`static/${file}`, 'utf8'), env);
// An inactive probe must not even read the timer around integration or cloning.
{
  let reads = 0;
  env.performance.now = () => {
    reads++;
    return 10;
  };
  const normal = new env.window.OrbitaLocalSimulation();
  const measured = new env.window.OrbitaLocalSimulation();
  const metrics = [];
  measured.recordTiming = (key) => metrics.push(key);
  reads = 0;
  const snapshot = normal.request('lab-step', { days: 0.01 });
  assert.equal(reads, 1);
  assert.deepEqual(measured.request('lab-step', { days: 0.01 }), snapshot);
  assert.deepEqual(metrics, ['physics', 'copy']);
  assert.deepEqual(measured.state, normal.state);
  env.performance.now = () => 0;
}
const engine = new env.window.OrbitaLocalSimulation();
const initial = engine.request('state');
assert.equal(initial.bodies.length, 469);
const moon = initial.bodies.find((b) => b.kind === 'moon');
assert.equal(initial.bodies.find((b) => b.id === moon.parent).name, 'Terra');
const catalogue = initial.bodies.filter((b) => b.catalog);
assert.equal(catalogue.length, 455);
assert.equal(new Set(initial.bodies.map((b) => b.id)).size, initial.bodies.length);
const counts = {};
for (const b of catalogue) {
  const parent = initial.bodies.find((x) => x.id === b.parent);
  counts[parent.name] = (counts[parent.name] || 0) + 1;
}
assert.deepEqual(counts, { Terra: 1, Marte: 2, Júpiter: 115, Saturno: 292, Urano: 29, Netuno: 16 });
const halley = initial.bodies.find((b) => b.id === 'halley');
assert(halley.position[0] * halley.velocity[1] - halley.position[1] * halley.velocity[0] < 0);
const energy = engine.energy();
for (let i = 0; i < 12; i++) assert(Math.abs(engine.advance(30) - 30) < 1e-8);
assert(Math.abs((engine.energy() - energy) / energy) < 2e-5);
assert(Math.abs(engine.state.time - 360) < 1e-7);
engine.request('add', {
  name: 'Cometa',
  kind: 'comet',
  mass: 1e-10,
  radius: 5,
  a: 12,
  e: 0.85,
  inclination: 35,
  phase: 0,
  color: '#a0e9ee',
});
assert.equal(engine.state.bodies.length, 470);
const saved = engine.request('state');
const identifier = saved.bodies.at(-1).id;
engine.request('remove', { id: identifier });
assert.equal(engine.state.bodies.length, 469);
engine.request('load', saved);
assert.equal(engine.state.bodies.length, 470);
assert.equal(engine.state.paused, true);
assert.equal(engine.state.bodies.find((b) => b.kind === 'moon').parent, moon.parent);
const badOrbit = JSON.parse(JSON.stringify(saved));
badOrbit.bodies.find((b) => b.catalog).kepler.period = 0;
assert.throws(() => engine.request('load', badOrbit));
const before = JSON.stringify(engine.state);
const bad = JSON.parse(JSON.stringify(saved));
bad.bodies[4].mass = -1;
assert.throws(() => engine.request('load', bad));
assert.equal(JSON.stringify(engine.state), before);
assert.throws(() => engine.request('remove', { id: 'missing-body' }));
engine.request('add', {
  name: 'Escape',
  kind: 'asteroid',
  mass: 0,
  radius: 1,
  mode: 'cartesian',
  position: [2, 0, 0],
  velocity: [0, 100, 0],
});
assert.equal(engine.state.bodies.length, 471);
engine.request('reset');
assert.equal(engine.state.bodies.length, 469);
assert.equal(engine.state.time, 0);
engine.request('remove', { id: engine.state.bodies.find((b) => b.name === 'Terra').id });
assert(!engine.state.bodies.some((b) => b.parent === moon.parent));
console.log(
  'Offline engine OK: one year, energy conservation, creation, removal, save/load, validation, reset.',
);

engine.request('reset');
for (const planet of [...engine.state.bodies].filter((b) => b.kind === 'planet')) {
  const distance = Math.max(20000, planet.radius * 12);
  engine.request('add', {
    name: 'Lua de ' + planet.name,
    kind: 'moon',
    parent: planet.id,
    mass: 0.001,
    radius: 1000,
    a: distance / 149597870.7,
    e: 0.01,
    phase: 0,
  });
  const moon = engine.state.bodies.at(-1);
  assert.equal(moon.parent, planet.id);
  assert(
    Math.abs(
      Math.hypot(...moon.position.map((v, k) => v - planet.position[k])) * 149597870.7 -
        distance * 0.99,
    ) < 0.001,
  );
  assert(Math.hypot(...moon.velocity.map((v, k) => v - planet.velocity[k])) > 0);
}
const multi = engine.request('state');
engine.request('load', multi);
assert.equal(engine.state.bodies.filter((b) => b.kind === 'moon').length, 463);
const earth = engine.state.bodies.find((b) => b.name === 'Terra');
assert.throws(() =>
  engine.request('add', {
    name: 'impact',
    kind: 'moon',
    parent: earth.id,
    mass: 0,
    radius: 10,
    a: 1000 / 149597870.7,
    e: 0,
  }),
);
assert.throws(() =>
  engine.request('add', {
    name: 'invalid',
    kind: 'moon',
    parent: 'sun',
    mass: 0,
    radius: 10,
    a: 1,
    e: 0,
  }),
);
console.log(
  'Moons for all eight planets: parent association, relative position/velocity, roundtrip, invalid parent and surface intersection OK.',
);

engine.request('reset');
for (const kind of ['neutron_star', 'black_hole', 'pulsar', 'magnetar']) {
  engine.request('add', {
    name: kind,
    kind,
    mass: 466000,
    radius: 12,
    a: 20,
    e: 0,
    color: '#aabbcc',
  });
  assert.equal(engine.state.bodies.at(-1).kind, kind);
}
engine.request('load', engine.request('state'));
const replacementTarget = engine.state.bodies.find((b) => b.name === 'Terra');
const originalPosition = [...replacementTarget.position],
  originalVelocity = [...replacementTarget.velocity];
engine.request('add', {
  replace: replacementTarget.id,
  name: 'Outra Terra',
  kind: 'planet',
  mass: 2,
  radius: 7000,
});
assert(engine.state.bodies.some((b) => b.parent === replacementTarget.id));
engine.request('add', {
  replace: replacementTarget.id,
  name: 'Pulsar substituto',
  kind: 'pulsar',
  mass: 466000,
  radius: 12,
});
const replaced = engine.state.bodies.find((b) => b.id === replacementTarget.id);
assert.deepEqual([...replaced.position], originalPosition);
assert.deepEqual([...replaced.velocity], originalVelocity);
assert(!engine.state.bodies.some((b) => b.parent === replacementTarget.id));
const unchanged = JSON.stringify(engine.state);
assert.throws(() =>
  engine.request('add', { replace: replacementTarget.id, name: 'Inválido', mass: 1, radius: 1 }),
);
assert.equal(JSON.stringify(engine.state), unchanged);
console.log('Compact objects and atomic planet replacement with moon handling OK.');

{
  const first = new env.window.OrbitaLocalSimulation();
  const second = new env.window.OrbitaLocalSimulation();
  const shared = first.request('control', { paused: true });
  first.request('load', shared);
  second.request('load', shared);
  const secondBefore = JSON.stringify(second.state);
  first.request('tides', { rigidity: 3 });
  assert.throws(() => first.request('tides', { rigidity: 1, maxStretch: 1 }));
  assert.equal(first.tideSettings.rigidity, 3);
  assert.equal(second.tideSettings.rigidity, 1);
  first.request('campaign-start');
  const copy = first.request('lab-step', { days: 1 });
  copy.bodies[0].position[0] += 10;
  assert.notEqual(first.state.bodies[0].position[0], copy.bodies[0].position[0]);
  assert.equal(JSON.stringify(second.state), secondBefore);
  const firstBefore = JSON.stringify(first.state);
  second.request('lab-step', { days: 2 });
  assert.equal(JSON.stringify(first.state), firstBefore);
  assert.equal(second.state.time - first.state.time, 1);
  console.log('Independent engines OK: common save, campaign, tides, snapshots and integration.');
}
