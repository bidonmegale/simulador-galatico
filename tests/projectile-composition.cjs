const assert = require('node:assert/strict'),
  fs = require('fs'),
  vm = require('vm');
const c = { window: {}, performance: { now: () => 0 } };
vm.createContext(c);
for (const n of ['initial-state', 'lab-profiles', 'lab', 'collisions', 'local-engine'])
  vm.runInContext(fs.readFileSync(`static/${n}.js`, 'utf8'), c);
const sim = new c.window.OrbitaLocalSimulation(),
  earth = () => sim.state.bodies.find((b) => b.name === 'Terra');
const action = {
  target: earth().id,
  action: 'meteor',
  projectile_type: 'comet',
  diameter_km: 10,
  density: 600,
  speed_kms: 20,
  composition: { water: 70, rock: 25, metal: 5 },
};
assert.throws(() =>
  sim.request('lab-action', { ...action, composition: { water: 80, rock: 25, metal: 5 } }),
);
sim.request('lab-action', action);
const projectile = sim.state.bodies.find((b) => b.composition),
  water = earth().environment.water_liters,
  expected = projectile.mass * 1.98847e30 * 0.7;
assert.equal(earth().environment.water_liters, water);
sim.request('load', sim.request('state'));
assert.equal(sim.state.bodies.find((b) => b.composition).composition.water, 70);
sim.advance(0.5);
assert(Math.abs((earth().environment.water_liters - water) / expected - 1) < 1e-6);
assert(Math.abs(sim.state.events.at(-1).delivered_water_kg / expected - 1) < 1e-12);
sim.request('load', sim.request('state'));
assert(sim.state.events.at(-1).delivered_water_kg > 0);
console.log('Comet composition: validation, persistence and water delivered only on impact OK.');
