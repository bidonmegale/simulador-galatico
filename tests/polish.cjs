const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const env = { window: {}, document: { createElement: () => ({}) }, performance: { now: () => 0 } };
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
const R = env.window.OrbitaPlanetRenderer,
  M = env.window.OrbitaLab,
  engine = new env.window.OrbitaLocalSimulation();
const earth = () => engine.state.bodies.find((b) => b.name === 'Terra');
const small = R.impactEnvelope(earth(), { energy_j: 4e23, crater_km: 100 }),
  large = R.impactEnvelope(earth(), { energy_j: 5e25, crater_km: 349 });
assert(large.scale > small.scale * 2);
assert(large.power > small.power);
assert(large.duration > small.duration);
const giant = R.impactEnvelope({ ...earth(), radius: 69911 }, { energy_j: 5e25, crater_km: 349 });
assert(giant.scale < large.scale);
const effect = { ...large, born: 1000 };
assert.equal(R.impactAge(effect, 1550), 0);
assert(Math.abs(R.impactAge(effect, 1000 + large.duration) - 19) < 1e-10);
const start = { yaw: Math.PI - 0.02, pitch: 0.3, zoom: 1, center: [0, 0], radius: 160 },
  end = { yaw: -Math.PI + 0.02, pitch: -0.6, zoom: 6, center: [0, 0.7], radius: 180 };
const simulate = (fps) => {
  let view = start;
  for (let i = 0; i < fps; i++) view = R.blendView(view, end, 1 / fps);
  return view;
};
const thirty = simulate(30),
  sixty = simulate(60);
for (const key of ['yaw', 'pitch', 'zoom', 'radius'])
  assert(Math.abs(thirty[key] - sixty[key]) < 1e-10, key);
assert(thirty.zoom > 1 && thirty.zoom <= 6);
assert(
  Math.abs(thirty.yaw - start.yaw) < 0.05,
  'Camera must take the short path across the longitude seam.',
);
let view = sixty;
for (let i = 0; i < 180; i++) view = R.blendView(view, end, 1 / 60);
assert.equal(view.moving, false);
assert.equal(view.zoom, 6);
let c = earth().environment.civilization;
c.technology = 5.999;
assert.equal(M.gameMetrics(earth(), engine.state).technology_display, 5.99);
assert.equal(M.gameMetrics(earth(), engine.state).stage, 'Interplanetária');
M.gameAdvance(earth(), engine.state, 10);
assert.equal(c.technology, 6);
assert.equal(M.gameMetrics(earth(), engine.state).stage, 'Interestelar');
engine.request('reset');
c = earth().environment.civilization;
for (let i = 0; i < 200; i++) M.gameAdvance(earth(), engine.state, 0.01);
assert(c.history.length < 5, 'Short polling intervals must not wipe out long-term history.');
engine.request('lab-action', { target: earth().id, action: 'game_evolve', years: 1000 });
assert(c.history.length > 50 && c.history.length <= 120);
const thermal = earth().environment.history;
assert(thermal.length > 50);
assert(thermal.every((p) => Number.isFinite(p.game_years)));
assert(thermal.at(-1).game_years - thermal[0].game_years > 900);
const saved = engine.request('state');
engine.request('load', saved);
assert.deepEqual(
  JSON.parse(JSON.stringify(earth().environment.history)),
  JSON.parse(JSON.stringify(thermal)),
);
function damage(energy) {
  engine.request('reset');
  const b = earth(),
    before = b.environment.civilization.population;
  M.impact(b, { energy_j: energy, impactor_radius_km: 5, speed_kms: 20, time: 0 }, engine.state);
  return {
    fraction: 1 - b.environment.civilization.population / before,
    technology: b.environment.civilization.technology,
  };
}
const light = damage(4e23),
  heavy = damage(5e25);
assert(heavy.fraction > light.fraction * 20);
assert(heavy.technology < light.technology);
engine.request('reset');
const b = earth();
M.impact(b, { energy_j: 6e24, impactor_radius_km: 5, speed_kms: 20, time: 0 }, engine.state);
const crater = b.environment.craters.at(-1);
assert(R.craterHeat(b, crater, 0) > 0.9);
engine.request('lab-action', { target: b.id, action: 'game_evolve', years: 10000 });
assert(R.craterHeat(b, crater, 0) < 1e-10);
const rebuilt = engine.request('state');
engine.request('load', rebuilt);
assert.equal(earth().environment.craters.at(-1).game_years, crater.game_years);
assert.equal(
  R.craterHeat(earth(), { time: 0, energy_j: 1e24 }, 0),
  1,
  'Old crater snapshots remain readable.',
);
console.log(
  'Polish OK: impact scale/duration, frame-rate-independent camera, coherent technology milestones, retained history, game-time thermal charts/cooling, proportional damage and save/load.',
);
