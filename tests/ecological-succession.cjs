const assert = require('node:assert/strict'),
  fs = require('fs'),
  vm = require('vm');
const ctx = { window: {}, performance: { now: () => 0 } };
vm.createContext(ctx);
for (const n of ['initial-state', 'lab-profiles', 'lab', 'collisions', 'local-engine'])
  vm.runInContext(fs.readFileSync(`static/${n}.js`, 'utf8'), ctx);
const sim = new ctx.window.OrbitaLocalSimulation(),
  M = ctx.window.OrbitaLab,
  earth = () => sim.state.bodies.find((b) => b.name === 'Terra');
let b = earth(),
  c = M.gameEnsure(b);
assert(Math.abs(M.gameMetrics(b, sim.state).kardashev - 0.73) < 0.01);
sim.request('lab-action', {
  target: b.id,
  action: 'meteor',
  diameter_km: 100,
  density: 3000,
  speed_kms: 20,
});
sim.advance(0.5);
M.gameAdvance(b, sim.state, 20, true);
assert(c.population < 1);
assert(c.ecological_stress > 0.95);
assert(c.animals < 0.01);
assert(c.recovery_years > 1e5);
assert(M.gameMetrics(b, sim.state).habitability < 10);
sim.request('load', sim.request('state'));
assert(earth().environment.civilization.recovery_years > 1e5);
sim.request('reset');
b = earth();
c = M.gameEnsure(b);
Object.assign(c, {
  population: 0,
  oxygen_percent: 0,
  animals: 0,
  biosphere: 0,
  vegetation: 0.8,
  evolution: 0,
});
M.gameAdvance(b, sim.state, 1000, false);
assert(c.oxygen_percent > 0);
assert(c.animals === 0);
assert(c.population === 0);
Object.assign(c, { oxygen_percent: 21, vegetation: 1, animals: 0.2 });
M.gameAdvance(b, sim.state, 1000, false);
assert(c.animals > 0.2);
assert(c.population === 0);
const k = M.gameMetrics(b, sim.state).kardashev;
assert.equal(k, null);
c.population = 8e9;
c.infrastructure_damage = 0;
const healthy = M.gameMetrics(b, sim.state).kardashev;
c.infrastructure_damage = 0.9;
assert(M.gameMetrics(b, sim.state).kardashev < healthy);
const saved = sim.request('state');
saved.bodies.find((b) => b.name === 'Terra').environment.civilization.animals = 2;
assert.throws(() => sim.request('load', saved));
console.log(
  'Succession OK: 100 km impact cannot recover in 20 years; photosynthesis, oxygen gate, no spontaneous civilization, Kardashev energy and persistence.',
);
