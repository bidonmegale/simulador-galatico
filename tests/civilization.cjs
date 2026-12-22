const assert = require('node:assert/strict'),
  fs = require('fs'),
  vm = require('vm');
const env = { window: {}, performance: { now: () => 0 } };
vm.createContext(env);
for (const name of ['initial-state', 'lab-profiles', 'lab', 'collisions', 'local-engine'])
  vm.runInContext(fs.readFileSync(`static/${name}.js`, 'utf8'), env);
const engine = new env.window.OrbitaLocalSimulation(),
  M = env.window.OrbitaLab;
const body = (name) => engine.state.bodies.find((b) => b.name === name);
const act = (name, action, params) =>
  engine.request('lab-action', { target: body(name).id, action, ...params });
let earth = body('Terra'),
  c = earth.environment.civilization;
assert.equal(c.population, 8e9);
assert(M.gameMetrics(earth, engine.state).habitability > 95);
const positions = JSON.stringify(engine.state.bodies.map((b) => b.position)),
  time = engine.state.time;
act('Terra', 'game_evolve', { years: 1000 });
assert(c.population > 8e9);
assert(c.technology > 4);
assert.equal(engine.state.time - time, 365250);
assert.notEqual(JSON.stringify(engine.state.bodies.map((b) => b.position)), positions);
assert.equal(body('Marte').environment.civilization.years, c.years);
let mars = body('Marte');
assert.equal(M.gameMetrics(mars, engine.state).chance, 0);
act('Marte', 'game_evolve', { years: 1000 });
assert.equal(mars.environment.civilization.population, 0);
act('Marte', 'atmosphere', { pressure_bar: 1, greenhouse_k: 100, albedo: 0.3 });
act('Marte', 'water', { liters: 1e19 });
act('Marte', 'game_settings', { oxygen_percent: 21, habitats: 0 });
mars.environment.temperature_k = 288.15;
assert(M.gameMetrics(mars, engine.state).chance > 80);
act('Marte', 'game_evolve', { years: 10000 });
assert.equal(mars.environment.civilization.population, 0);
assert(mars.environment.civilization.microbial_life > 0);
act('Júpiter', 'game_colonize', { population: 1e6, technology: 4 });
act('Júpiter', 'game_evolve', { years: 50 });
let gas = body('Júpiter'),
  low = gas.environment.civilization.population;
assert(low > 0 && low < 1e6);
act('Júpiter', 'game_settings', { oxygen_percent: 21, habitats: 1 });
act('Júpiter', 'game_evolve', { years: 100 });
assert(gas.environment.civilization.population > low);
assert.equal(M.gameMetrics(gas, engine.state).chance, 0);
act('Júpiter', 'game_settings', { oxygen_percent: 21, habitats: 0 });
act('Júpiter', 'game_evolve', { years: 1000 });
assert.equal(gas.environment.civilization.population, 0);
for (const [action, params] of [
  ['game_evolve', { years: -1 }],
  ['game_settings', { oxygen_percent: 101, habitats: 0 }],
  ['game_colonize', { population: 1e6, technology: 7 }],
]) {
  const before = JSON.stringify(earth.environment);
  assert.throws(() => act('Terra', action, params));
  assert.equal(JSON.stringify(earth.environment), before);
}
const saved = engine.request('state');
engine.request('load', saved);
assert.deepEqual(
  JSON.parse(JSON.stringify(body('Marte').environment.civilization)),
  JSON.parse(JSON.stringify(mars.environment.civilization)),
);
const bad = JSON.parse(JSON.stringify(saved));
bad.bodies.find((b) => b.name === 'Terra').environment.civilization.technology = 7;
const before = JSON.stringify(engine.state);
assert.throws(() => engine.request('load', bad));
assert.equal(JSON.stringify(engine.state), before);
for (const b of saved.bodies) if (b.environment) delete b.environment.civilization;
engine.request('load', saved);
engine.request('lab-open', { target: body('Terra').id });
assert.equal(body('Terra').environment.civilization.population, 8e9);
engine.advance(2);
assert(Math.abs(body('Terra').environment.civilization.years - engine.state.time / 365.25) < 1e-8);
earth = body('Terra');
c = earth.environment.civilization;
const population = c.population;
M.impact(earth, { energy_j: 1e31, impactor_radius_km: 5, speed_kms: 20, time: 0 }, engine.state);
assert(c.population < population / 2);
console.log(
  'Civilization game OK: Earth growth, Mars terraforming and emergence, colony survival/extinction, impact losses, validation, old saves, persistence and shared clock.',
);

engine.request('reset');
earth = body('Terra');
assert.equal(M.gameMetrics(earth, engine.state).chance, 100);
M.impact(earth, { energy_j: 6e24, impactor_radius_km: 5, speed_kms: 20, time: 0 }, engine.state);
const hot = earth.environment.temperature_k;
assert(M.gameMetrics(earth, engine.state).chance < 100);
earth.environment.civilization.technology = 6;
const orbitPositions = JSON.stringify(engine.state.bodies.map((b) => b.position)),
  physicalTime = engine.state.time;
act('Terra', 'game_evolve', { years: 10000 });
assert(earth.environment.temperature_k < hot);
assert.equal(M.gameMetrics(earth, engine.state).chance, 100);
assert.equal(engine.state.time - physicalTime, 3652500);
assert.notEqual(JSON.stringify(engine.state.bodies.map((b) => b.position)), orbitPositions);
engine.request('load', engine.request('state'));
assert.equal(M.gameMetrics(body('Terra'), engine.state).chance, 100);
act('Terra', 'atmosphere', { pressure_bar: 1, greenhouse_k: 2000, albedo: 0.3 });
act('Terra', 'game_evolve', { years: 10000 });
assert(M.gameMetrics(body('Terra'), engine.state).chance < 1);
console.log(
  'Recovery regression OK: meteor heat dissipates during game evolution, score returns to 100%, hostile equilibrium stays hostile at technology 6.',
);
