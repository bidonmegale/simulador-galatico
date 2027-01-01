const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {
  G,
  KM_PER_AU,
  LIGHT_KM_PER_SECOND,
  SECONDS_PER_DAY,
  SOLAR_MASS_KG,
} = require('../src/core/physics/units.js');
const {
  isKilonovaContact,
  predictKilonova,
  neutronOrbit,
} = require('../src/domain/stars/kilonova.js');
const { kilonovaPower, kilonovaFluence } = require('../src/domain/stars/kilonova-light.js');
const { schwarzschildKm } = require('../src/domain/stars/accretion.js');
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
  vm.runInContext(fs.readFileSync('static/' + file + '.js', 'utf8'), context, { filename: file });
const {
  OrbitaLocalSimulation: Simulation,
  OrbitaLab: lab,
  OrbitaExoplanets,
  ORBITA_BINARY_PROFILES: { kilonova: pair },
} = context.window;
const copy = (value) => JSON.parse(JSON.stringify(value));
const sun = (state) => state.bodies.find((body) => body.id === 'sun');
const world = (state) => state.bodies.find((body) => body.kind === 'planet');
const effects = (state) => world(state).environment.stellar_effects;
const reading = (state) => lab.stellarReading(world(state), state);
const step = (sim, days) => sim.request('lab-step', { days });
const near = (actual, expected, tolerance = 1e-11) =>
  assert(
    Math.abs(actual - expected) <= Math.max(1, Math.abs(expected)) * tolerance,
    actual + ' ≠ ' + expected,
  );
function reopen(state) {
  const sim = new Simulation();
  sim.request('load', copy(state));
  return sim;
}

const initial = new Simulation().request('control', { paused: true, speed: 7.25 });
const primary = { ...sun(initial), position: [0, 0, 0], velocity: [0, 0, 0] };
const earth = initial.bodies.find((body) => body.name === 'Terra');
const simple = {
  ...initial,
  bodies: [
    primary,
    { ...earth, position: [1, 0, 0], velocity: [0, Math.sqrt(G * (primary.mass + earth.mass)), 0] },
  ],
};
const sim = reopen(simple);
const before = copy(sim.state);
const { report, result } = predictKilonova(sun(sim.state), pair, sim.state.time);
assert.deepEqual(copy(sim.state), before);
near(result.mass, 2.65);
near(result.mass + report.ejected, pair.primaryMass + pair.secondaryMass);
near(result.radius, schwarzschildKm(result.mass));
assert.equal(result.kind, 'black_hole');
assert.equal(result.luminosity_solar, 0);
const start = neutronOrbit(report, 0);
const contact = neutronOrbit(report, 1);
assert.equal(start.separationKm, 96);
assert.equal(contact.separationKm, 24);
assert.equal(contact.secondsLeft, 0);
assert(start.secondsLeft > 0.3 && start.secondsLeft < 0.4);
near(contact.waveHz, 8 * start.waveHz);
near(neutronOrbit(report, 0.5).separationKm ** 4, (96 ** 4 + 24 ** 4) / 2);
assert.equal(kilonovaPower(pair.ejected, 0).total, 0);
const early = kilonovaPower(pair.ejected, 0.6);
const late = kilonovaPower(pair.ejected, 4);
assert(early.total > 4e34 && early.total < 6e34 && early.blue > early.red);
assert(late.blue < late.red && late.total < early.total);
assert.equal(kilonovaPower(pair.ejected, 90).total, 0);

// Colisões livres não precisam de uma intervenção nem acontecem
// necessariamente no Sol. O par começa em queda radial a 3 UA do Sol.
function compactPair(separationKm, massA, massB, orbital = false) {
  const total = massA + massB;
  const distance = separationKm / KM_PER_AU;
  const speed = orbital ? Math.sqrt((G * total) / distance) : 0;
  return [-massB / total, massA / total].map((weight, i) => ({
    id: 'neutron-' + i,
    kind: i ? 'magnetar' : 'pulsar',
    color: '#aaccff',
    name: 'N' + i,
    radius: 12,
    mass: i ? massB : massA,
    position: [3 + weight * distance, 0, 0],
    velocity: [0, 0.002 + weight * speed, 0],
  }));
}
const freePair = compactPair(96, pair.primaryMass, pair.secondaryMass);
const free = reopen({ ...simple, collisions: true, bodies: [...simple.bodies, ...freePair] });
free.advance(0.001);
const impact = free.state.events.at(-1);
assert(isKilonovaContact(impact));
assert(impact.time > 0);
assert.equal(free.state.stellar_experiment, null);
assert.equal(free.state.bodies.length, 3);
assert.equal(sun(free.state).kind, 'star');
const survivor = free.state.bodies.find((body) => body.id === impact.survivor);
assert.equal(survivor.kind, result.kind);
near(survivor.mass, result.mass);
near(survivor.radius, result.radius);
near(impact.ejected_mass_solar + survivor.mass, pair.primaryMass + pair.secondaryMass);
near(impact.position[0], 3);
near(impact.velocity[1], 0.002);
const freeFront = effects(free.state).fronts[0];
assert.equal(freeFront.kind, 'kilonova');
near(freeFront.distance_au, 2);
near(freeFront.emitted, impact.time);
assert.equal(freeFront.stage, 0);
const freeDay = step(reopen(free.state), 1);
assert.equal(effects(freeDay).fronts[0].stage, 3);
near(effects(freeDay).kilonova_j_m2, kilonovaFluence(freeFront, 0, freeDay.time));
assert(isKilonovaContact(reopen(freeDay).state.events.at(-1)));
const circular = compactPair(96, 1.1, 1.1, true);
const binary = reopen({ ...simple, collisions: true, bodies: circular });
const period = 2 * Math.PI * Math.sqrt((96 / KM_PER_AU) ** 3 / (G * 2.2));
binary.advance(5.5 * period);
assert.equal(binary.state.events.length, 0);
near(
  Math.abs(binary.state.bodies[0].position[0] - binary.state.bodies[1].position[0]) * KM_PER_AU,
  96,
  1e-7,
);
const lightContact = reopen({ ...simple, collisions: true, bodies: compactPair(24, 1.1, 1.1) });
lightContact.advance(0.001);
assert.equal(lightContact.state.bodies.length, 1);
assert.equal(lightContact.state.bodies[0].kind, 'neutron_star');
near(lightContact.state.bodies[0].mass, 2.2 * 0.98);

for (const invalid of [
  { primaryMass: null },
  { primaryMass: true },
  { secondaryMass: 0.99 },
  { primaryMass: 2.31 },
  { ejected: 0 },
  { ejected: 'NaN' },
  { ejected: 0.101 },
]) {
  assert.throws(() => sim.request('kilonova', { ...pair, ...invalid }));
  assert.deepEqual(copy(sim.state), before);
}
const origin = sim.request('kilonova', pair);
assert.deepEqual(copy(origin.stellar_experiment.kilonova), report);
assert.deepEqual(sim.request('state'), origin);
assert.equal(origin.bodies.length, before.bodies.length);
assert.equal(effects(origin).history[0].type, 'kilonova');
const front = effects(origin).fronts[0];
const delay = KM_PER_AU / LIGHT_KM_PER_SECOND / SECONDS_PER_DAY;
near(front.radiation_at, delay);
near(front.matter_at, delay / 0.3);
near(front.slow_at, delay / 0.1);
assert.equal(reading(origin).total, 0);
sim.advance(delay * 0.99);
assert.equal(reading(sim.state).total, 0);
assert.equal(effects(sim.state).fronts[0].stage, 0);
const light = step(sim, 0.01);
assert.equal(effects(light).fronts[0].stage, 1);
assert(reading(light).total > 0);
assert.equal(effects(light).matter_j_m2, 0);
assert(reading(light).values.temperature_k > reading(origin).values.temperature_k);
const fast = step(reopen(light), 0.012);
assert.equal(effects(fast).fronts[0].stage, 2);
const kinetic = (fraction, velocity) =>
  (0.5 * fraction * pair.ejected * SOLAR_MASS_KG * (velocity * LIGHT_KM_PER_SECOND * 1000) ** 2) /
  (4 * Math.PI * (KM_PER_AU * 1000) ** 2);
near(effects(fast).matter_j_m2, kinetic(0.2, 0.3));
const day = step(reopen(fast), 1 - fast.time);
assert.equal(effects(day).fronts[0].stage, 3);
near(effects(day).matter_j_m2, kinetic(0.2, 0.3) + kinetic(0.8, 0.1));
assert.equal(effects(day).radiation_j_m2, 0);
const arrivals = effects(day).history.filter((event) =>
  ['radiation', 'matter'].includes(event.type),
);
assert.deepEqual(copy(arrivals.map((event) => event.time)), [
  front.radiation_at,
  front.matter_at,
  front.slow_at,
]);
assert.deepEqual(copy(effects(reopen(day).state)), copy(effects(day)));
const fine = reopen(origin);
for (let i = 0; i < 100; i++) fine.advance(0.01);
const coarse = step(reopen(origin), 1);
near(effects(coarse).kilonova_j_m2, effects(fine.state).kilonova_j_m2);
near(effects(coarse).kilonova_j_m2, effects(day).kilonova_j_m2);
near(reading(coarse).values.temperature_k, reading(fine.state).values.temperature_k, 0.001);
const done = step(reopen(day), 90);
assert.equal(reading(done).total, 0);
near(effects(done).kilonova_j_m2, kilonovaFluence(front, 0, 100));
const joules = effects(done).kilonova_j_m2 * 4 * Math.PI * (KM_PER_AU * 1000) ** 2;
assert(joules > 1e40 && joules < 1.2e40);
const lightPair = { primaryMass: '1.15', secondaryMass: 1.2, ejected: 0.05 };
const lighter = reopen(simple);
const neutron = lighter.request('kilonova', lightPair);
assert.equal(sun(neutron).kind, 'neutron_star');
near(sun(neutron).mass, 2.3);
assert.equal(sun(neutron).radius, 12);
assert(reading(neutron).total > 0);
const second = lighter.request('kilonova', pair);
assert.equal(effects(second).fronts.length, 2);
near(effects(step(lighter, 1)).kilonova_j_m2, effects(day).kilonova_j_m2 * 2);
assert.throws(() => lighter.request('kilonova', pair), /centro/);
const changed = reopen(fast);
changed.request('stellar', { kind: 'pulsar', mode: 'free' });
const continued = step(changed, 1 - fast.time);
assert.equal(effects(continued).fronts.length, 1);
near(effects(continued).kilonova_j_m2, effects(day).kilonova_j_m2);
near(effects(continued).matter_j_m2, effects(day).matter_j_m2);
for (const damage of [
  (s) => (s.stellar_experiment.kilonova.emitted = 2),
  (s) => (s.stellar_experiment.kilonova.remaining = 4),
  (s) => (s.stellar_experiment.kilonova.kind = 'neutron_star'),
  (s) => (effects(s).kilonova_j_m2 = -1),
  (s) => (effects(s).fronts[0].kind = 'inventado'),
  (s) => (effects(s).fronts[0].stage = 3),
  (s) => (effects(s).fronts[0].slow_at = 1),
]) {
  const broken = copy(fast);
  damage(broken);
  assert.throws(() => sim.request('load', broken));
  assert.deepEqual(sim.request('state'), light);
}

module.exports = (async () => {
  for (const system of [
    simple,
    OrbitaExoplanets.create('simbad-proxima-centauri', initial.epoch),
  ]) {
    const direct = reopen(system);
    const original = direct.request('control', { paused: false, speed: 11 });
    const event = direct.request('kilonova', pair);
    for (const key of ['position', 'velocity'])
      assert.deepEqual(sun(event)[key], sun(original)[key]);
    const data = { years: 1 };
    const jumped = direct.request('time-jump', data);
    const replay = reopen(event);
    let frames = 0;
    const viewed = await replay.replayYears('time-jump', data, async () => frames++);
    assert.equal(frames, 100);
    let last;
    const worker = { performance: context.performance, postMessage: (message) => (last = message) };
    worker.self = worker;
    vm.runInNewContext(context.window.ORBITA_TIME_WORKER, worker);
    await worker.onmessage({ data: { path: 'time-jump', data, state: event } });
    assert(!last.error, last.error);
    for (const variant of [viewed, last.state, reopen(jumped).state])
      assert.deepEqual(copy(effects(variant)), copy(effects(jumped)));
    if (system === simple) near(effects(jumped).kilonova_j_m2, effects(done).kilonova_j_m2);
    const reset = reopen(jumped).request('stellar-undo');
    assert.equal(reset.stellar_experiment, null);
    for (const key of ['time', 'speed', 'paused', 'epoch', 'bodies'])
      assert.deepEqual(copy(reset[key]), copy(original[key]));
  }
  console.log(
    'Quilonova OK — espiral, balanço de massa, luz, duas frentes, arquivo, reprodução, worker e desfazer.',
  );
})();
