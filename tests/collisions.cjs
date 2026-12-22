const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const env = { window: {}, performance: { now: () => 0 } };
vm.createContext(env);
for (const file of [
  'initial-state.js',
  'lab-profiles.js',
  'lab.js',
  'collisions.js',
  'local-engine.js',
])
  vm.runInContext(fs.readFileSync('static/' + file, 'utf8'), env);
const C = env.window.OrbitaCollisions;
assert.equal(C.contact([-10, 0, 0], [10, 0, 0], [0, 0, 0], [0, 0, 0], 1), 0.45);
assert.equal(C.contact([-10, 2, 0], [10, 2, 0], [0, 0, 0], [0, 0, 0], 1), null);
const body = (id, mass, x, v, radius = 1000) => ({
  id,
  name: id,
  mass,
  radius,
  color: '#aabbcc',
  kind: id === 'sun' ? 'star' : 'planet',
  position: [x, 0, 0],
  velocity: [v, 0, 0],
});
function scenario() {
  const sim = new env.window.OrbitaLocalSimulation();
  sim.state.bodies = [
    body('sun', 1, 1000, 0, 695700),
    body('a', 1e-10, -0.0001, 1),
    body('b', 2e-10, 0.0001, -1),
  ];
  sim.referenceEnergy = sim.energy();
  return sim;
}
let sim = scenario();
const momentum = sim.state.bodies.reduce((s, b) => s + b.mass * b.velocity[0], 0);
sim.advance(0.0003);
assert.equal(sim.state.collision_count, 1);
assert.equal(sim.state.bodies.length, 2);
assert(
  Math.abs(sim.state.bodies.reduce((s, b) => s + b.mass * b.velocity[0], 0) - momentum) < 1e-20,
);
assert(Math.abs(sim.state.bodies[1].mass - 3e-10) < 1e-25);
assert(Math.abs(sim.state.bodies[1].radius - Math.cbrt(2e9)) < 1e-8);
const saved = sim.request('state');
sim.request('load', saved);
assert.equal(sim.state.events.length, 1);
const malformed = JSON.parse(JSON.stringify(saved));
malformed.events[0].position[0] = NaN;
assert.throws(() => sim.request('load', malformed));
sim = scenario();
sim.request('load', { ...sim.request('state'), collisions: false });
sim.request('control', { collisions: false });
assert.equal(sim.state.collisions, true);
sim.advance(0.0003);
assert.equal(sim.state.collision_count, 1);
assert.equal(sim.state.bodies.length, 2);
sim = scenario();
sim.state.bodies[1].mass = 0;
sim.advance(0.0003);
assert.equal(sim.state.bodies[1].radius, 1000);
sim = new env.window.OrbitaLocalSimulation();
const earth = sim.state.bodies.find((b) => b.name === 'Terra');
sim.request('impact-demo', { target: earth.id });
sim.advance(0.5);
assert.equal(sim.state.collision_count, 1);
assert.equal(sim.state.events[0].survivor, earth.id);
const impact = sim.request('state');
sim.request('load', impact);
assert.equal(sim.state.collision_count, 1);
console.log(
  'Collision engine OK: swept contact, near miss, mass/momentum, zero-mass tracer, legacy collision settings, Earth demo, history save/load.',
);
// Launch through the laboratory entry point and follow the same two bodies after contact.
const grazing = new env.window.OrbitaLocalSimulation();
const target = grazing.state.bodies.find((b) => b.name === 'Terra'),
  source = grazing.state.bodies.find((b) => b.name === 'Lua');
grazing.request('collision-launch', { target: target.id, source: source.id, angle: 37, speed: 30 });
grazing.state.bodies = [target, source]; // Isolate the pair for the momentum check.
const masses = [target.mass, source.mass];
const relativeVelocity = () => source.velocity.map((v, k) => v - target.velocity[k]);
const separation = () => source.position.map((x, k) => x - target.position[k]);
const totalMomentum = () =>
  target.velocity.map((v, k) => v * target.mass + source.velocity[k] * source.mass);
const initialMomentum = totalMomentum(),
  distanceAtLaunch = Math.hypot(...separation());
grazing.advance(0.02);
const encounter = grazing.state.events[0];
assert.equal(encounter.second_survivor, source.id);
assert.equal(encounter.removed, '');
assert.equal(encounter.ejected_mass_solar, 0);
assert.equal(encounter.delivered_water_kg, 0);
assert.deepEqual([target.mass, source.mass], masses);
const radial = (v, n) => v.reduce((sum, x, k) => sum + x * n[k], 0);
assert(radial(encounter.incoming_kms, encounter.normal) < 0);
assert(radial(relativeVelocity(), separation()) > 0);
assert(Math.hypot(...separation()) > distanceAtLaunch);
const afterContact = Math.hypot(...separation());
grazing.advance(0.05);
assert(Math.hypot(...separation()) > afterContact);
assert.equal(grazing.state.collision_count, 1);
assert.equal(grazing.state.bodies.length, 2);
totalMomentum().forEach((v, k) => assert(Math.abs(v - initialMomentum[k]) < 1e-20));
const reopened = new env.window.OrbitaLocalSimulation();
reopened.request('load', JSON.parse(JSON.stringify(grazing.request('state'))));
assert.equal(reopened.state.events[0].second_survivor, source.id);
assert.deepEqual(
  Array.from(reopened.state.bodies, (b) => b.mass),
  masses,
);
