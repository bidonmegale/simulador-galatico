const assert = require('node:assert/strict'),
  fs = require('fs'),
  vm = require('vm');
const context = { window: {}, performance: { now: () => 0 } };
vm.createContext(context);
for (const name of ['initial-state', 'lab-profiles', 'lab', 'collisions', 'local-engine'])
  vm.runInContext(fs.readFileSync(`static/${name}.js`, 'utf8'), context);
const engine = new context.window.OrbitaLocalSimulation(),
  model = context.window.OrbitaLab;
let earth = () => engine.state.bodies.find((b) => b.name === 'Terra');
const act = (action, params) =>
  engine.request('lab-action', { target: earth().id, action, ...params });
const mass = earth().mass;
act('water', { liters: 1e18 });
assert(Math.abs(((earth().mass - mass) * 1.98847e30) / 1e18 - 1) < 1e-8);
assert(Math.abs(model.analyse(earth(), engine.state).added_layer_m - 1.96) < 0.01);
const saved = engine.request('state');
engine.request('load', saved);
assert.equal(earth().environment.added_water_liters, 1e18);
act('meteor', { diameter_km: 10, density: 3000, speed_kms: 20 });
assert.equal(earth().environment.craters.length, 0);
engine.advance(0.5);
assert.equal(earth().environment.craters.length, 1);
assert(engine.state.events.at(-1).energy_j > 1e23);
assert(engine.state.events.at(-1).crater_km > 0);
const bad = JSON.parse(JSON.stringify(engine.request('state')));
bad.bodies.find((b) => b.name === 'Terra').environment.history = [null];
assert.throws(() => engine.request('load', bad));
assert.throws(() => act('water', { liters: 1e30 }));
engine.request('remove', { id: 'sun' });
const t = earth().environment.temperature_k;
engine.advance(30);
assert(earth().environment.temperature_k < t);
console.log(
  'Planetary model OK: water mass/volume, persistence validation, physical meteor contact, crater energy and cooling without Sun.',
);

engine.request('reset');
const giants = ['Júpiter', 'Saturno', 'Urano', 'Netuno'];
for (const name of giants) {
  const b = engine.state.bodies.find((b) => b.name === name),
    m = model.analyse(b, engine.state);
  assert.equal(m.model, 'giant');
  assert(m.density_kg_m3 > 0);
  assert.equal(m.coverage, 0);
  assert(Math.abs(m.temperature_k - m.equilibrium_k) < 5);
}
const jupiter = engine.state.bodies.find((b) => b.name === 'Júpiter');
const giantAct = (params) =>
  engine.request('lab-action', {
    target: jupiter.id,
    action: 'giant_atmosphere',
    ...Object.fromEntries(
      ['probe_pressure_bar', 'internal_flux_w_m2', 'optical_depth', 'albedo'].map((k) => [
        k,
        jupiter.environment[k],
      ]),
    ),
    ...params,
  });
let original = model.analyse(jupiter, engine.state);
giantAct({ probe_pressure_bar: 10 });
let metrics = model.analyse(jupiter, engine.state);
assert.equal(metrics.temperature_k, original.temperature_k);
assert.equal(metrics.capacity_j_k, original.capacity_j_k);
assert(Math.abs(metrics.probe_temperature_k / original.temperature_k - 10 ** (2 / 7)) < 1e-12);
assert(metrics.density_kg_m3 > original.density_kg_m3);
giantAct({ internal_flux_w_m2: 30 });
assert(model.analyse(jupiter, engine.state).equilibrium_k > original.equilibrium_k);
model.advance(engine.state, 30);
assert(jupiter.environment.temperature_k > original.temperature_k);
for (const params of [
  { probe_pressure_bar: 0.1 },
  { probe_pressure_bar: 101 },
  { internal_flux_w_m2: -1 },
  { optical_depth: NaN },
  { albedo: 1 },
]) {
  const before = JSON.stringify(jupiter.environment);
  assert.throws(() => giantAct(params));
  assert.equal(JSON.stringify(jupiter.environment), before);
}
assert.throws(() =>
  engine.request('lab-action', { target: jupiter.id, action: 'water', liters: 1e18 }),
);
engine.request('remove', { id: 'sun' });
metrics = model.analyse(jupiter, engine.state);
assert.equal(metrics.flux, 0);
assert(metrics.equilibrium_k > 2.725);
giantAct({ internal_flux_w_m2: 0 });
assert.equal(model.analyse(jupiter, engine.state).equilibrium_k, 2.725);
const giantSaved = engine.request('state');
engine.request('load', giantSaved);
assert.equal(
  engine.state.bodies.find((b) => b.name === 'Júpiter').environment.probe_pressure_bar,
  10,
);
engine.request('reset');
const impactTarget = engine.state.bodies.find((b) => b.name === 'Júpiter');
engine.request('lab-action', {
  target: impactTarget.id,
  action: 'meteor',
  diameter_km: 10,
  density: 3000,
  speed_kms: 20,
});
engine.advance(0.5);
assert.equal(engine.state.events.at(-1).crater_km, 0);
assert.equal(impactTarget.environment.craters.length, 0);
assert(impactTarget.environment.experiments.some((e) => e.type === 'impact'));
metrics = model.analyse(impactTarget, engine.state);
model.impact(impactTarget, { energy_j: 1e26 }, engine.state);
assert(
  Math.abs(
    impactTarget.environment.temperature_k - metrics.temperature_k - 1e25 / metrics.capacity_j_k,
  ) < 1e-10,
);
console.log(
  'Giant atmospheres OK: four profiles, adiabatic probe, internal heat, validation, no Sun, save/load and atmospheric impacts without craters.',
);
