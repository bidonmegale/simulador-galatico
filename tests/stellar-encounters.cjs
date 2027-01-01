const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {
  G,
  KM_PER_AU,
  SOLAR_MASS_KG,
  SOLAR_RADIUS_KM,
  auPerDayToKmPerSecond,
} = require('../src/core/physics/units.js');
const { predictEncounter } = require('../src/domain/stars/encounter.js');
const { stellarValues, irradiance } = require('../src/domain/stars/model.js');
const { stellarPair } = require('../src/domain/stars/stellar-pair.js');

const context = vm.createContext({ window: {}, performance: { now: () => 0 }, console });
for (const file of [
  'initial-state',
  'lab-profiles',
  'lab',
  'collisions',
  'local-engine',
  'time-worker-source',
  'star-catalog',
  'galaxy-renderer',
])
  vm.runInContext(fs.readFileSync('static/' + file + '.js', 'utf8'), context);
const {
  OrbitaLocalSimulation: Simulation,
  OrbitaExoplanets,
  OrbitaLab: lab,
  ORBITA_BINARY_PROFILES: { profiles },
} = context.window;
const copy = (value) => JSON.parse(JSON.stringify(value));
const central = (state) => state.bodies.find((body) => body.id === 'sun');
const clock = ({ time, speed, paused, epoch }) => ({ time, speed, paused, epoch });
const vectors = (state) =>
  copy(state.bodies.map(({ id, mass, position, velocity }) => [id, mass, position, velocity]));
const near = (actual, expected, tolerance = 1e-11) =>
  assert(
    Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)),
    actual + ' ≠ ' + expected,
  );

function reopen(snapshot) {
  const sim = new Simulation();
  sim.request('load', copy(snapshot));
  return sim;
}

function launch(id) {
  const { label, mass, radius, temperature, brownDwarf, encounter } = profiles.find(
    (item) => item.encounter?.id === id,
  );
  const { speed, angle, clearance } = encounter;
  return {
    source: '',
    mode: 'free',
    speed,
    angle,
    clearance,
    direction: 160,
    companion: { name: label, mass, radius, temperature, ...(brownDwarf ? { brownDwarf } : {}) },
  };
}

const solar = launch('solar');
const dwarf = launch('brown-dwarf');
const supernova = { kind: 'pulsar', intensity: 80 };
const initial = new Simulation().request('control', { paused: true, speed: 7.25 });
const proxima = new Simulation();
proxima.request('load', OrbitaExoplanets.create('simbad-proxima-centauri', initial.epoch));
const extrasolar = proxima.request('control', { paused: false, speed: 11 });

function checkRestore(sim, original) {
  const restored = sim.request('stellar-undo');
  assert.equal(restored.stellar_experiment, null);
  assert.deepEqual(clock(restored), clock(original));
  assert.deepEqual(vectors(restored), vectors(original));
  assert.deepEqual(copy(restored.events), copy(original.events));
}

function checkLaunch(original, data) {
  const sim = reopen(original);
  // A reabertura de um cenário comum pausa o relógio. Verificar também um voo com ele em marcha.
  const before = sim.request('control', { paused: original.paused });
  const snapshot = copy(before);
  const { companion, path, report, incoming, outgoing } = predictEncounter(before.bodies, data);
  assert.deepEqual(copy(before), snapshot);
  const host = central(before);
  const mass = host.mass + companion.mass;
  const hit = data.clearance === 0;
  const contactKm = host.radius + data.companion.radius * SOLAR_RADIUS_KM;
  near(report.distanceKm, contactKm + host.radius * data.clearance);
  near(path[120].r * KM_PER_AU, report.distanceKm);
  assert(path.every((p, i) => i === 120 || p.r > path[120].r));
  assert.equal(report.fragmented, false);
  assert.equal(report.ejected, 0);
  assert.equal(report.incorporated, hit ? companion.mass : 0);
  const accelerationTerm =
    2 * G * mass * (KM_PER_AU / report.distanceKm - KM_PER_AU / (6 * contactKm));
  const speedKms = Math.hypot(data.speed, auPerDayToKmPerSecond(Math.sqrt(accelerationTerm)));
  near(report.stellar.speedKms, speedKms);
  const reducedMass = (host.mass * companion.mass) / mass;
  near(report.energy, hit ? 0.5 * reducedMass * SOLAR_MASS_KG * (speedKms * 1000) ** 2 : 0);
  const state = sim.request('stellar-launch', data);
  const star = central(state);
  assert.deepEqual(clock(state), clock(before));
  assert.deepEqual(copy(state.stellar_experiment.encounter), report);
  assert.deepEqual(vectors(state).slice(1, before.bodies.length), vectors(before).slice(1));
  assert.equal(state.bodies.length, before.bodies.length + (hit ? 0 : 1));
  assert.equal(star.mass, host.mass + report.incorporated);
  near(stellarValues(star).temperature, report.stellar.afterK);
  const pair = stellarPair(state.bodies);
  for (let k = 0; k < 3; k++) {
    const beforeMomentum = mass * host.velocity[k] + companion.mass * incoming[k];
    const afterMomentum =
      star.mass * star.velocity[k] + (pair ? companion.mass * pair.companion.velocity[k] : 0);
    near(afterMomentum, beforeMomentum);
    if (pair) near(pair.relative[k], outgoing[k]);
  }
  const planet = state.bodies.find(
    (b) => b.name === (original === initial ? 'Terra' : 'Proxima Centauri b'),
  );
  const reading = lab.stellarReading(planet, state);
  if (hit) {
    assert.equal(pair, null);
    near(star.radius ** 3, host.radius ** 3 + companion.radius ** 3);
    assert(report.stellar.afterK > report.stellar.beforeK);
    const combined = stellarValues(host).luminosity + companion.luminosity_solar;
    if (data.companion.brownDwarf)
      assert(star.luminosity_solar > combined && star.luminosity_solar <= 1.5 * combined);
    else near(star.luminosity_solar, combined);
    near(reading.total, irradiance(star, planet));
    assert.equal(reading.rows.length, 1);
  } else {
    assert(!state.stellar_experiment.supernova);
    assert.deepEqual(stellarValues(star), stellarValues(host));
    assert.equal(pair.companion.kind, 'star');
    assert.equal(pair.companion.brown_dwarf, data.companion.brownDwarf);
    assert.equal(pair.companion.name, data.companion.name);
    near(pair.periapsisAu * KM_PER_AU, report.distanceKm);
    near(pair.distanceAu * KM_PER_AU, 6 * contactKm);
    assert.equal(reading.rows.length, 2);
    assert(reading.rows.every((row) => row.flux > 0));
    near(reading.total, irradiance(star, planet) + irradiance(pair.companion, planet));
  }
  const saved = reopen(state);
  const loaded = saved.request('state');
  assert.deepEqual(copy(loaded.stellar_experiment.encounter), report);
  assert.deepEqual(clock(loaded), clock(state));
  assert.deepEqual(vectors(loaded), vectors(state));
  const tomorrow = saved.request('lab-step', { days: 1 });
  near(tomorrow.time, state.time + 1);
  if (pair) assert(stellarPair(tomorrow.bodies).distanceAu > pair.distanceAu);
  const sources = tomorrow.bodies.find((b) => b.id === planet.id).environment.stellar_exposure
    .sources;
  assert(sources.every((source) => source.energy_j_m2 > 0));
  checkRestore(reopen(tomorrow), before);
  return state;
}

for (const origin of [initial, extrasolar]) {
  for (const scenario of [solar, dwarf]) {
    checkLaunch(origin, scenario);
    checkLaunch(origin, { ...scenario, clearance: 2, supernova });
  }
}

const sim = reopen(initial);
const start = sim.request('state');
for (const invalid of [
  { mode: 'physical' },
  { source: initial.bodies[1].id },
  { companion: null },
  { speed: 0 },
  { supernova: { kind: 'star', intensity: 50 } },
  ...[
    { mass: 0.001 },
    { mass: 0.1 },
    { brownDwarf: 1 },
    { radius: 0 },
    { temperature: 0 },
    { name: 'Sol' },
  ].map((changes) => ({ companion: { ...dwarf.companion, ...changes } })),
]) {
  assert.throws(() => sim.request('stellar-launch', { ...dwarf, ...invalid }));
  assert.deepEqual(sim.request('state'), start);
}
const fast = predictEncounter(initial.bodies, { ...dwarf, speed: 10000 });
near(fast.merger.luminosity_solar, 1.5 * (1 + fast.companion.luminosity_solar));
const nova = sim.request('stellar-launch', { ...solar, supernova });
assert.equal(central(nova).kind, 'pulsar');
near(central(nova).mass + nova.stellar_experiment.supernova.ejected, 2);
checkRestore(reopen(nova), start);

// Neste sistema a estrela inicial é menor que a órbita do planeta.
// Somar o volume da gêmea solar faz a fotosfera alcançar o mundo.
const compact = new Simulation();
const closeSystem = compact.request(
  'load',
  OrbitaExoplanets.create('nasa-25cea66fc65c7c73', initial.epoch),
);
const closeWorld = closeSystem.bodies.find((b) => b.name === 'ZTF J1828+2308 b');
const preview = predictEncounter(closeSystem.bodies, solar);
assert.deepEqual(copy(preview.captured.map((b) => b.id)), [closeWorld.id]);
const expectedMass = central(closeSystem).mass + solar.companion.mass + closeWorld.mass;
const expanded = compact.request('stellar-launch', solar);
assert(!expanded.bodies.some((b) => b.id === closeWorld.id));
near(central(expanded).mass, expectedMass);
assert.deepEqual(copy(expanded.stellar_experiment.captured), [closeWorld.name]);
checkRestore(reopen(expanded), closeSystem);
compact.request('stellar-undo');
const combined = compact.request('stellar-launch', { ...solar, supernova });
near(combined.stellar_experiment.supernova.initialMass, expectedMass);
near(central(combined).mass + combined.stellar_experiment.supernova.ejected, expectedMass);
checkRestore(reopen(combined), closeSystem);
const cool = predictEncounter(closeSystem.bodies, dwarf);
assert(cool.report.stellar.afterK < cool.report.stellar.beforeK);
assert(cool.result.luminosity_solar > central(closeSystem).luminosity_solar);

// Restaurar primeiro o par e seu relógio, depois o sistema inicial.
const paired = reopen(initial);
const beforePair = paired.request('state');
const orbit = paired.request('stellar-binary', {
  ...dwarf.companion,
  separationAu: 0.12,
  speedRatio: 1,
  phaseDegrees: -15,
});
const quarter = paired.request('lab-step', { days: stellarPair(orbit.bodies).periodDays / 4 });
const merged = reopen(quarter).request('stellar-binary-impact');
assert.equal(merged.events.at(-1).survivor, 'sun');
near(central(merged).mass, 1.05);
assert(stellarValues(central(merged)).temperature > stellarValues(central(initial)).temperature);
const saved = reopen(merged);
const restored = saved.request('stellar-undo');
assert.equal(stellarPair(restored.bodies).companion.brown_dwarf, true);
assert.deepEqual(clock(restored), clock(quarter));
assert.deepEqual(vectors(restored), vectors(quarter));
checkRestore(saved, beforePair);

const passage = proxima.request('stellar-launch', { ...dwarf, clearance: 2 });
for (const alter of [
  (s) => (s.bodies.at(-1).brown_dwarf = 'true'),
  (s) => (central(s).brown_dwarf = true),
  (s) => (s.bodies.at(-1).mass = 1),
  (s) => (s.stellar_experiment.encounter.stellar.kind = 'planet'),
  (s) => (s.stellar_experiment.encounter.stellar.speedKms = -1),
  (s) => (s.stellar_experiment.encounter.stellar.afterK = 42),
  (s) => (s.stellar_experiment.encounter.fragmented = true),
  (s) => (s.stellar_experiment.encounter.ejected = 1),
]) {
  const broken = copy(passage);
  alter(broken);
  assert.throws(() => reopen(broken));
}

module.exports = (async () => {
  const data = { years: 1 };
  const future = reopen(passage).request('time-jump', data);
  const replay = reopen(passage);
  const result = await replay.replayYears('time-jump', data, async () => {});
  assert.deepEqual(vectors(result), vectors(future));
  let message;
  const worker = {
    performance: context.performance,
    postMessage: (value) => {
      message = value;
    },
  };
  worker.self = worker;
  vm.runInNewContext(context.window.ORBITA_TIME_WORKER, worker);
  await worker.onmessage({ data: { path: 'time-jump', state: passage, data } });
  assert(!message.error, message.error);
  assert.deepEqual(vectors(message.state), vectors(future));
  checkRestore(reopen(future), extrasolar);
  console.log(
    'Encontros estelares OK — dois sóis, anã marrom, aquecimento, passagem, órbita, restauração e worker.',
  );
})();
