const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const env = { window: {}, performance: { now: () => 0 } };
vm.createContext(env);
for (const name of [
  'initial-state',
  'lab-profiles',
  'lab',
  'collisions',
  'local-engine',
  'planet-renderer',
])
  vm.runInContext(fs.readFileSync(`static/${name}.js`, 'utf8'), env);
const E = new env.window.OrbitaLocalSimulation(),
  M = env.window.OrbitaLab,
  R = env.window.OrbitaPlanetRenderer,
  body = (n) => E.state.bodies.find((b) => b.name === n);
let b = body('Terra'),
  baseline = R.civilizationAppearance(b),
  equilibrium = M.analyse(b, E.state).equilibrium_k;
assert(baseline.cities > 0 && baseline.vegetation > 0.99 && baseline.dust === 0);
M.impact(b, { energy_j: 4e23, impactor_radius_km: 5, speed_kms: 20, time: 0 }, E.state);
const log = b.environment.experiments.at(-1),
  snapshot = JSON.stringify(log.before.visual),
  dust = b.environment.impact_dust,
  after = R.civilizationAppearance(b);
assert(dust > 0.4 && dust < 1);
assert(after.cities < baseline.cities);
assert(after.vegetation < baseline.vegetation);
assert(after.dust > 0);
assert(M.analyse(b, E.state).equilibrium_k < equilibrium - 10);
assert(M.gameExplanation(b, E.state).some((s) => s.includes('Poeira')));
const orbit = JSON.stringify(E.state.bodies.map((b) => b.position)),
  time = E.state.time;
// Isolate dust cooling from the brief impact heating.
b.environment.temperature_k = 288.15;
M.gameAdvance(b, E.state, 0.1, true);
assert(b.environment.temperature_k < 288.15);
assert(b.environment.impact_dust < dust);
assert.equal(JSON.stringify(log.before.visual), snapshot);
assert.equal(JSON.stringify(E.state.bodies.map((b) => b.position)), orbit);
assert.equal(E.state.time, time);
M.gameAdvance(b, E.state, 9999.9, true);
assert(b.environment.impact_dust < 1e-10);
assert.equal(M.gameMetrics(b, E.state).chance, 100);
assert(R.civilizationAppearance(b).cities > after.cities);
const saved = E.request('state');
E.request('load', saved);
b = body('Terra');
const expected = JSON.parse(snapshot);
expected.environment.impact_dust ??= 0;
assert.deepEqual(
  JSON.parse(JSON.stringify(b.environment.experiments.at(-1).before.visual)),
  expected,
);
// No recursive experiment trees may enter a comparison image.
const before = JSON.stringify(E.state),
  bad = JSON.parse(JSON.stringify(saved)),
  v = bad.bodies.find((b) => b.name === 'Terra').environment.experiments.at(-1).before.visual;
v.environment.experiments = [{ type: 'impact' }];
assert.throws(() => E.request('load', bad));
assert.equal(JSON.stringify(E.state), before);
const invalid = JSON.parse(JSON.stringify(saved));
invalid.bodies.find((b) => b.name === 'Terra').environment.impact_dust = -1;
assert.throws(() => E.request('load', invalid));
assert.equal(JSON.stringify(E.state), before);
E.request('reset');
b = body('Mercúrio');
M.impact(b, { energy_j: 4e23, impactor_radius_km: 5, speed_kms: 20, time: 0 }, E.state);
assert.equal(b.environment.impact_dust, 0);
assert.equal(R.civilizationAppearance(b).dust, 0);
b = body('Júpiter');
M.impact(b, { energy_j: 4e23, impactor_radius_km: 5, speed_kms: 20, time: 0 }, E.state);
assert.equal(b.environment.impact_dust || 0, 0);
assert.equal(R.civilizationAppearance(b).vegetation, 0);
b = body('Terra');
let c = b.environment.civilization;
c.population = 2e10;
assert(M.gameExplanation(b, E.state).some((s) => s.includes('supera os recursos')));
c.population = 8e9;
c.oxygen_percent = 0;
assert(M.gameExplanation(b, E.state).some((s) => s.includes('oxigênio')));
c.population = 0;
assert.equal(R.civilizationAppearance(b).cities, 0);
c.infrastructure_damage = 0.8;
assert(M.gameExplanation(b, E.state).some((s) => s.includes('Infraestrutura')));
console.log(
  'World story OK: lights, vegetation, temporary dust cooling/settling, shared climate clock, immutable visual snapshots, save/load, rejection of nested snapshots, vacuum/giant guards and causal explanations.',
);
