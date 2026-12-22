const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const env = { window: {}, performance: { now: () => 0 } };
vm.createContext(env);
for (const n of ['initial-state', 'lab-profiles', 'lab', 'collisions', 'local-engine'])
  vm.runInContext(fs.readFileSync(`static/${n}.js`, 'utf8'), env);
const engine = new env.window.OrbitaLocalSimulation(),
  M = env.window.OrbitaLab;
const earth = () => engine.state.bodies.find((b) => b.name === 'Terra');
let b = earth();
M.impact(b, { energy_j: 5e25, impactor_radius_km: 25, speed_kms: 20, time: 0 }, engine.state);
let c = b.environment.civilization,
  entry = b.environment.experiments.at(-1);
assert.equal(entry.before.population, 8e9);
assert(entry.after.population < entry.before.population);
assert(entry.after.biosphere < entry.before.biosphere);
assert(entry.after.technology < entry.before.technology);
assert(c.ecological_stress > 0.5 && c.infrastructure_damage > 0.5);
const initialBio = c.biosphere,
  initialDamage = c.infrastructure_damage;
// A recovered climate is deliberately not a healed biosphere or rebuilt society.
b.environment.temperature_k = 288.15;
assert(M.gameMetrics(b, engine.state).habitability < 20);
assert(c.biosphere < 0.6);
const depressed = M.gameMetrics(b, engine.state).capacity;
M.gameAdvance(b, engine.state, 100, true);
assert(c.biosphere < 0.8);
assert(c.ecological_stress > 0.5);
assert(c.infrastructure_damage <= initialDamage && c.infrastructure_damage > 0.2);
assert(M.gameMetrics(b, engine.state).capacity < 1.6e10);
const immediate = JSON.parse(JSON.stringify(entry.after));
M.gameAdvance(b, engine.state, 1000, true);
assert.deepEqual(
  JSON.parse(JSON.stringify(entry.after)),
  immediate,
  'The immediate report must not be overwritten by later recovery.',
);
const saved = engine.request('state');
engine.request('load', saved);
b = earth();
assert.deepEqual(JSON.parse(JSON.stringify(b.environment.experiments.at(-1).after)), immediate);
assert(b.environment.civilization.ecological_stress > 0);
const before = JSON.stringify(engine.state);
for (const key of ['ecological_stress', 'infrastructure_damage']) {
  const bad = JSON.parse(JSON.stringify(saved));
  bad.bodies.find((b) => b.name === 'Terra').environment.civilization[key] = 2;
  assert.throws(() => engine.request('load', bad));
  assert.equal(JSON.stringify(engine.state), before);
}
const badReport = JSON.parse(JSON.stringify(saved));
badReport.bodies.find((b) => b.name === 'Terra').environment.experiments.at(-1).after.population =
  -1;
assert.throws(() => engine.request('load', badReport));
assert.equal(JSON.stringify(engine.state), before);
// Old valid scenarios have neither recovery fields nor detailed report samples.
const old = JSON.parse(JSON.stringify(saved));
for (const body of old.bodies)
  if (body.environment) {
    const civilization = body.environment.civilization;
    if (civilization) {
      delete civilization.ecological_stress;
      delete civilization.infrastructure_damage;
    }
    for (const log of body.environment.experiments) {
      delete log.after;
      for (const key of [
        'population',
        'biosphere',
        'technology',
        'habitability',
        'chance',
        'ecological_stress',
        'infrastructure_damage',
        'game_years',
      ])
        delete log.before[key];
    }
  }
engine.request('load', old);
assert.equal(earth().environment.civilization.ecological_stress, 0);
assert(!earth().environment.experiments.at(-1).after);
console.log(
  'Consequences OK: separated climate/ecology/infrastructure recovery, immutable immediate reports, persistence, atomic validation and legacy scenarios.',
);
engine.request('reset');
b = earth();
engine.request('lab-action', {
  target: b.id,
  action: 'meteor',
  diameter_km: 50,
  density: 3000,
  speed_kms: 20,
});
engine.advance(0.5);
const collision = engine.state.events.at(-1),
  report = b.environment.experiments.at(-1);
assert(Math.abs(report.time - collision.time) < 1e-12);
assert(Math.abs(report.after.game_years - collision.time / 365.25) < 1e-8);
assert(Math.abs(b.environment.civilization.years - 0.5 / 365.25) < 1e-8);
assert(
  report.before.population > 8e9,
  'Life evolves up to contact before impact losses are applied.',
);
assert(report.after.population < report.before.population);
console.log(
  'Impact chronology OK: pre-contact evolution, immediate report time and post-contact recovery use distinct intervals.',
);
