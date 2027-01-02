const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { G, KM_PER_AU, SOLAR_RADIUS_KM } = require('../src/core/physics/units.js');
const {
  predictBinary,
  stellarPair,
  stellarSystem,
  stellarEncounters,
  innerPerturbation,
} = require('../src/domain/stars/stellar-pair.js');
const { donorStructure, overflowPerDay, stellarClass } = require('../src/domain/stars/donor.js');
const { stellarFeeding, advanceStellarFeeding } = require('../src/domain/stars/stellar-feeding.js');
const { irradiance, stellarValues } = require('../src/domain/stars/model.js');
const { currentStarLabel } = require('../src/ui/app/donor-description.js');
const { binaryTracks } = require('../src/ui/app/binary-view.js');

const context = { window: {}, performance: { now: () => 0 }, console };
vm.createContext(context);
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
  ORBITA_BINARY_PROFILES: presets,
} = context.window;
const input = {
  name: 'Companheira',
  ...presets.profiles[0],
  separationAu: presets.separationAu,
  speedRatio: presets.speedRatio,
  phaseDegrees: presets.phaseDegrees,
};
const copy = (value) => JSON.parse(JSON.stringify(value));
const star = (state) => state.bodies.find((b) => b.id === 'sun');
const pairOf = (state) => stellarPair(state.bodies);
const world = (state, name) => state.bodies.find((b) => b.name === name);
const vectors = (state) =>
  copy(state.bodies.map(({ id, mass, position, velocity }) => [id, mass, position, velocity]));
const stored = (state) => new Simulation().request('load', copy(state));
const near = (actual, expected, tolerance = 1e-10) =>
  assert(Math.abs(actual - expected) <= tolerance, actual + ' ≠ ' + expected);
const nearVector = (actual, expected, tolerance = 1e-10) =>
  actual.forEach((value, k) => near(value, expected[k], tolerance));

const solar = new Simulation();
const original = solar.request('control', { paused: true, speed: 7 });
const host = star(original);
const preview = predictBinary(original.bodies, input);
assert.deepEqual(original, solar.request('state'));
assert.equal(preview.companion.radius, input.radius * SOLAR_RADIUS_KM);
near(
  preview.periodDays,
  2 * Math.PI * Math.sqrt(input.separationAu ** 3 / (G * (host.mass + input.mass))),
);
nearVector(preview.center.position, host.position);
nearVector(preview.center.velocity, host.velocity);
near(preview.eccentricity, 0);
for (const invalid of [
  { mass: -1 },
  { radius: '' },
  { temperature: 0 },
  { mass: 600 },
  { name: ' ' },
  { name: 'Sol' },
  { phaseDegrees: Infinity },
  { separationAu: 0.001 },
  { speedRatio: 2.1 },
  { speedRatio: 0 },
  { compactKind: 'planet' },
  { speedRatio: '' },
  { phaseDegrees: NaN },
])
  assert.throws(() => solar.request('stellar-binary', { ...input, ...invalid }));
assert.throws(() => solar.request('stellar-binary-impact'));
assert.deepEqual(solar.request('state'), original);
// A previsão usa os mesmos raios e limites de ruptura da integração livre.
const compactInput = (kind, speedRatio = 1) => ({
  ...input,
  ...presets.profiles.find((profile) => profile.compactKind === kind),
  name: kind,
  speedRatio,
});
// No par destacado o vento é mensurável em kg, mas a massa recebida em
// um dia ainda é menor que a resolução numérica da massa solar.
for (const [mass, closeAu] of [
  [11, 0.019],
  [100, 0.04],
]) {
  for (const separationAu of [0.06, closeAu]) {
    const run = new Simulation();
    const setup = run.request('stellar-binary', {
      ...compactInput('black_hole'),
      mass,
      separationAu,
    });
    const [flow] = stellarFeeding(stellarSystem(setup.bodies).stars);
    assert(flow.onsetAu > closeAu && flow.onsetAu < 0.06);
    assert.equal(flow.overflow > 0, separationAu === closeAu);
    assert(flow.rate > 0 && !flow.hole.accretion);
    const result = run.request('lab-step', { days: 1 });
    const { primary, companion } = pairOf(result);
    const gas = companion.accretion;
    assert(gas.disk > 0 && gas.fed >= gas.disk);
    near(primary.mass + companion.mass, 1 + mass, 1e-11);
    if (flow.overflow) {
      assert(primary.mass < 1 && primary.radius < host.radius);
      near(1 - primary.mass, gas.fed, 1e-11);
      near(companion.mass - mass, gas.fed, 1e-11);
    } else {
      assert(gas.fed < 1e-15);
      assert.equal(primary.radius, host.radius);
    }
    assert.deepEqual(copy(pairOf(stored(result)).companion.accretion), copy(gas));
    assert.deepEqual(vectors(run.request('stellar-undo')), vectors(original));
  }
}
// Após a contração, o vento continua abaixo da precisão do painel.
{
  const run = new Simulation();
  const orange = { ...host, mass: 0.75977, radius: 558430, luminosity_solar: 0.33323 };
  run.request('load', copy({ ...original, bodies: [orange] }));
  run.request('stellar-binary', { ...compactInput('black_hole'), mass: 100, separationAu: 0.06 });
  for (let step = 0; step < 3; step++) run.request('time-jump', { years: 10000000 });
  const result = stored(run.request('state'));
  assert.equal(result.time, 30000000 * 365.25);
  const { primary, companion } = pairOf(result);
  assert.equal(stellarClass(primary), 'Anã laranja · K');
  assert.equal(stellarFeeding([primary, companion])[0].overflow, 0);
  assert(primary.mass < orange.mass && primary.mass.toFixed(5) === '0.75977');
  assert(companion.accretion.fed > 0);
}

// O transbordamento ativo continua depois do antigo teto de 10 bilhões de dias.
{
  const run = new Simulation();
  run.request('load', copy({ ...original, bodies: [host] }));
  run.request('stellar-binary', { ...compactInput('black_hole'), mass: 100, separationAu: 0.026 });
  for (let step = 0; step < 3; step++) run.request('time-jump', { years: 10000000 });
  const atThirty = stored(run.request('state'));
  assert.equal(currentStarLabel(star(atThirty), atThirty), 'Anã laranja · K');
  run.request('load', atThirty);
  const atForty = run.request('time-jump', { years: 10000000 });
  assert(star(atForty).mass < star(atThirty).mass);
  assert(star(atForty).radius < star(atThirty).radius);
  assert.equal(currentStarLabel(star(atForty), atForty), 'Anã laranja · K');
}

// A escala térmica solar é de cerca de 31 milhões de anos.
assert.equal(overflowPerDay(host, 1), 0);
const thermalYears = host.mass / overflowPerDay(host, 2) / 365.25;
assert(thermalYears > 30e6 && thermalYears < 32e6);
for (const [mass, separationAu] of [
  [100, 0.04],
  [147.56, 0.04811],
]) {
  const run = new Simulation();
  run.request('load', copy({ ...original, bodies: [host] }));
  const setup = run.request('stellar-binary', {
    ...compactInput('black_hole'),
    mass,
    separationAu,
  });
  const [flow] = stellarFeeding(stellarSystem(setup.bodies).stars);
  const future = run.request('time-jump', { years: 1000 });
  const { primary, companion } = pairOf(future);
  assert(primary.mass > 0.99996 && primary.mass < 1);
  near(1 - primary.mass, flow.rate * 365250, 1e-9);
  near(primary.mass + companion.mass, 1 + mass);
  assert(stellarValues(primary).temperature < stellarValues(host).temperature);
  assert(primary.luminosity_solar < 1);
}

for (const [mass, radius, luminosity, type, remnant] of [
  [0.2, 0.24, 0.005, 'redDwarf'],
  [2.1, 1.8, 20, 'intermediate'],
  [12, 5, 20000, 'massive'],
  [1, 80, 1500, 'giant', 'heliumCore'],
  [4, 80, 3000, 'giant', 'heliumStar'],
  [12, 400, 100000, 'supergiant', 'massiveCore'],
]) {
  const run = new Simulation();
  const setup = copy(
    run.request('stellar-binary', { ...compactInput('black_hole'), mass: 100, separationAu: 0.04 }),
  );
  const { primary, companion } = pairOf(setup);
  Object.assign(primary, { mass, radius: radius * SOLAR_RADIUS_KM, luminosity_solar: luminosity });
  const distanceAu = (primary.radius / KM_PER_AU) * Math.cbrt(companion.mass / mass) * 1.2;
  companion.position = primary.position.map((x, k) => x + (k === 0 ? distanceAu : 0));
  assert.equal(donorStructure(primary).type, type);
  const [flow] = stellarFeeding([primary, companion]);
  assert(flow.overflow > 0);
  const days = (mass / flow.rate) * 0.01;
  advanceStellarFeeding(setup.bodies, days, days);
  assert(primary.radius < radius * SOLAR_RADIUS_KM);
  if (!remnant) {
    assert(primary.luminosity_solar < luminosity);
    continue;
  }
  setup.time = days;
  const restored = stored(setup);
  const pair = pairOf(restored);
  assert.equal(pair.primary.giant_initial_mass, mass);
  advanceStellarFeeding(restored.bodies, days * 201, days * 200);
  assert.equal(donorStructure(pair.primary).type, remnant);
  assert(stellarValues(pair.primary).temperature > 19000);
  near(pair.primary.mass + pair.companion.mass, 100 + mass);
  restored.time = days * 201;
  assert.equal(donorStructure(star(stored(restored))).type, remnant);
}
const compactSystem = new Simulation();
const blackHole = compactSystem.request('stellar-binary', compactInput('black_hole'));
const darkPair = pairOf(stored(blackHole));
assert.equal(darkPair.companion.kind, 'black_hole');
assert.equal(darkPair.companion.luminosity_solar, 0);
assert(darkPair.companion.radius > 14 && darkPair.companion.radius < 15);
assert.equal(stellarEncounters(stellarSystem(blackHole.bodies).stars).length, 0);
const triple = compactSystem.request('stellar-binary', {
  ...compactInput('neutron_star'),
  separationAu: 0.8,
  phaseDegrees: 120,
});
const components = stellarSystem(stored(triple).bodies).stars;
assert.deepEqual(
  Array.from(components, (b) => b.kind),
  ['star', 'black_hole', 'neutron_star'],
);
assert.equal(components[2].radius, 12);
assert(innerPerturbation(components) > 0);
assert.equal(innerPerturbation(components.slice(0, 2)), 0);
// Um encontro entre B e C independe da distância até o baricentro de AB.
const aimed = copy(components);
aimed[2].position = aimed[1].position.map((x, k) => x + (k === 0 ? 0.001 : 0));
aimed[2].velocity = aimed[1].velocity.map((x, k) => x - (k === 0 ? 2 : 0));
assert(
  stellarEncounters(aimed).some(
    (risk) => risk.i === 1 && risk.j === 2 && risk.outcome === 'capture',
  ),
);
aimed[2].velocity[0] += 4;
assert(!stellarEncounters(aimed).some((risk) => risk.i === 1 && risk.j === 2));
nearVector(stellarSystem(triple.bodies).inner.relative, darkPair.relative);
assert.deepEqual(vectors(compactSystem.request('stellar-undo')), vectors(original));
const escaping = predictBinary(original.bodies, compactInput('black_hole', 1.6));
assert.equal(escaping.periodDays, null);
assert(escaping.eccentricity > 1);
assert.equal(stellarEncounters(escaping.stars).length, 0);
for (const [kind, ratio, outcome] of [
  ['black_hole', 0.32, 'tides'],
  ['black_hole', 0.2, 'capture'],
  ['neutron_star', 0.2, 'collision'],
]) {
  const run = new Simulation();
  const setup = run.request('stellar-binary', compactInput(kind, ratio));
  const [risk] = stellarEncounters(stellarSystem(setup.bodies).stars);
  assert.equal(risk.outcome, outcome);
  const result = run.request('lab-step', { days: 2 });
  assert.equal(result.events.at(-1).removed, 'stellar-companion-1');
  const survivor = star(stored(result));
  if (kind === 'black_hole') {
    assert.equal(survivor.kind, kind);
    near(survivor.mass, 5 + risk.transfer.captured, 0.002);
    assert.equal(survivor.accretion.source, 'Sol');
    if (outcome === 'tides') assert(survivor.mass > 5 && survivor.mass < 6);
    else near(survivor.mass, 6);
  } else near(survivor.mass, 2.4);
  assert.deepEqual(vectors(run.request('stellar-undo')), vectors(original));
}
const created = solar.request('stellar-binary', input);
const pair = pairOf(created);
assert.equal(created.bodies.length, original.bodies.length + 1);
assert.deepEqual(vectors(created).slice(1, -1), vectors(original).slice(1));
nearVector(pair.companion.position, preview.companion.position);
nearVector(pair.primary.velocity, preview.primary.velocity);
assert.throws(() => solar.request('stellar-binary', input), /outra estrela/);
assert.deepEqual(solar.request('state'), created);
for (const name of ['Terra', 'Lua', 'Júpiter']) {
  const planet = world(created, name);
  const reading = lab.stellarReading(planet, created);
  near(reading.total, irradiance(pair.primary, planet) + irradiance(pair.companion, planet));
  assert.equal(reading.rows.length, 2);
  assert(reading.rows.every((row) => row.flux > 0 && row.energy_j_m2 === 0));
}
assert.equal(lab.stellarReading(world(created, 'Terra'), created).orbit.unbound, false);
const quarter = solar.request('lab-step', { days: pair.periodDays / 4 });
const rotated = pairOf(quarter);
near(rotated.distanceAu, pair.distanceAu, 1e-6);
nearVector(rotated.separation, [-pair.separation[1], pair.separation[0], 0], 1e-6);
assert(
  world(quarter, 'Terra').environment.stellar_exposure.sources.every(
    (item) => item.energy_j_m2 > 0,
  ),
);
assert.equal(quarter.speed, 7);
assert(quarter.paused);
assert.deepEqual(vectors(stored(quarter)), vectors(quarter));
const collision = solar.request('stellar-binary-impact');
const event = collision.events.at(-1);
assert.equal(event.removed, pair.companion.id);
assert.equal(event.survivor, 'sun');
assert(event.time > quarter.time && event.time <= collision.time);
assert.equal(star(collision).mass, pair.center.mass);
near(star(collision).luminosity_solar, 1 + pair.companion.luminosity_solar);
assert.equal(pairOf(collision), null);
const saved = new Simulation();
saved.request('load', copy(collision));
const restored = saved.request('stellar-undo');
assert.deepEqual(vectors(restored), vectors(quarter));
assert.deepEqual(restored.events, quarter.events);
for (const key of ['time', 'paused', 'speed', 'epoch']) assert.equal(restored[key], quarter[key]);
assert.deepEqual(
  world(restored, 'Terra').environment.stellar_exposure,
  world(quarter, 'Terra').environment.stellar_exposure,
);
const undone = saved.request('stellar-undo');
assert.deepEqual(vectors(undone), vectors(original));
assert.equal(undone.time, original.time);
assert.equal(undone.stellar_experiment, null);
for (const invalid of [
  { time: collision.time + 1 },
  { bodies: original.bodies },
  { stellar_experiment: {} },
  { system_id: 'other' },
]) {
  const broken = copy(collision);
  Object.assign(broken.stellar_experiment.beforeBinaryImpact, invalid);
  assert.throws(() => stored(broken));
}
for (const corrupt of [false, 'true', 1]) {
  const broken = copy(created);
  broken.bodies.at(-1).binary_companion = corrupt;
  assert.throws(() => stored(broken));
}
const legacy = copy(created);
delete legacy.bodies.at(-1).binary_companion;
assert.equal(pairOf(stored(legacy)), null);

// Par isolado de massas desiguais em movimento nas três direções.
// Inverter a ordem do arquivo não pode duplicar a aceleração mútua.
const isolated = new Simulation();
const center = { ...host, position: [1, 2, 3], velocity: [0.01, 0.02, -0.01] };
isolated.request('load', { ...original, bodies: [center] });
const ellipse = isolated.request('stellar-binary', { ...input, mass: 1.2, speedRatio: 0.8 });
const initial = pairOf(ellipse);
near(initial.eccentricity, 0.36);
const paths = binaryTracks(initial);
assert.equal(paths.length, 2);
for (const { points, weight } of paths) {
  const distances = points.map(
    (point) => Math.hypot(...point.map((v, k) => v - center.position[k])) / Math.abs(weight),
  );
  near(Math.max(...distances), initial.apoapsisAu);
  near(Math.min(...distances), initial.periapsisAu);
}
ellipse.bodies.reverse();
isolated.request('load', ellipse);
const turns = 5;
const duration = initial.periodDays * turns;
const orbit = isolated.request('lab-step', { days: duration });
near(orbit.energy_error, 0, 1e-8);
nearVector(pairOf(orbit).separation, initial.separation, 1e-8);
nearVector(pairOf(orbit).center.velocity, center.velocity);
nearVector(
  pairOf(orbit).center.position,
  center.position.map((x, k) => x + duration * center.velocity[k]),
);
const merged = isolated.request('stellar-binary-impact');
nearVector(star(merged).velocity, center.velocity);
const expectedSpeed =
  (Math.sqrt((2 * G * initial.center.mass) / initial.contactAu) * KM_PER_AU) / 86400;
near(merged.events.at(-1).speed_kms / expectedSpeed, 1, 0.02);

module.exports = (async () => {
  const sim = new Simulation();
  sim.request('load', OrbitaExoplanets.create('simbad-proxima-centauri', original.epoch));
  const start = sim.request('control', { paused: true, speed: 2 });
  const binary = sim.request('stellar-binary', {
    ...input,
    ...presets.profiles[1],
    separationAu: 0.008,
  });
  const data = { years: 1 };
  const future = sim.request('time-jump', data);
  near(pairOf(future).distanceAu, 0.008);
  const planet = (snapshot) => world(snapshot, 'Proxima Centauri b');
  const energy = planet(future).environment.stellar_exposure;
  assert(energy.sources.length === 2 && energy.sources.every((source) => source.energy_j_m2 > 0));
  const replay = new Simulation();
  replay.request('resume', binary);
  let frames = 0;
  const result = await replay.replayYears('time-jump', data, async () => {
    frames++;
  });
  assert.equal(frames, 100);
  assert.deepEqual(vectors(result), vectors(future));
  assert.deepEqual(planet(result).environment.stellar_exposure, energy);
  let message;
  const worker = {
    performance: context.performance,
    postMessage: (value) => {
      message = value;
    },
  };
  worker.self = worker;
  vm.runInNewContext(context.window.ORBITA_TIME_WORKER, worker);
  await worker.onmessage({ data: { path: 'time-jump', state: binary, data } });
  assert(!message.error, message.error);
  assert.deepEqual(vectors(message.state), vectors(future));
  assert.deepEqual(copy(planet(message.state).environment.stellar_exposure), copy(energy));
  assert.deepEqual(vectors(sim.request('stellar-undo')), vectors(start));
  console.log(
    'Sistema binário OK — órbitas, baricentro, duas fontes, fusão, desfazer, salto, reprodução e worker.',
  );
})();
