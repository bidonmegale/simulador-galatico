const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {
  G,
  METERS_PER_AU,
  SECONDS_PER_DAY,
  SOLAR_LUMINOSITY_W,
  DAYS_PER_JULIAN_YEAR,
} = require('../src/core/physics/units.js');
const { irradiance } = require('../src/domain/stars/model.js');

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
  'planet-renderer',
])
  vm.runInContext(fs.readFileSync('static/' + file + '.js', 'utf8'), context);
const { OrbitaLocalSimulation: Simulation, OrbitaLab: lab, OrbitaExoplanets } = context.window;
const world = (state, name = 'Terra') => state.bodies.find((body) => body.name === name);
const reading = (state, name) => lab.stellarReading(world(state, name), state);
const copy = (value) => JSON.parse(JSON.stringify(value));
const hole = { kind: 'black_hole', mode: 'free' };
const solar = { kind: 'star', mode: 'free', temperature: 5772, radius: 1, period: 25 };
const step = (sim, days) => sim.request('lab-step', { days });
const fluxAtOneAu = SOLAR_LUMINOSITY_W / (4 * Math.PI * METERS_PER_AU ** 2);

function near(actual, expected, tolerance = 1e-11) {
  assert(
    Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)),
    actual + ' ≠ ' + expected,
  );
}

// Duas fontes em eixos diferentes, a uma e duas UA. A cor do corpo, o
// nome do sistema e uma luminosidade espúria de buraco negro não contam.
const fixture = new Simulation().request('control', { paused: true, speed: 7 });
const sun = { ...world(fixture, 'Sol'), position: [0, 0, 0], velocity: [0, 0, 0] };
const earth = {
  ...world(fixture),
  position: [1, 0, 0],
  velocity: [0, Math.sqrt(G * (1 + world(fixture).mass)), 0],
};
const companion = {
  ...sun,
  id: 'second',
  name: 'Companheira',
  mass: 0.1,
  luminosity_solar: 0.5,
  position: [1, 0, 2],
  velocity: [0, 0.01, 0],
};
const dark = { ...companion, id: 'hole', kind: 'black_hole', luminosity_solar: 7 };
const field = { bodies: [earth, companion, dark, sun], time: 0 };
const initial = reading(field);
near(initial.total, 1.125 * fluxAtOneAu);
near(initial.climate.flux, initial.total);
near(initial.climate.absorbed_flux_w_m2, (initial.total * (1 - earth.environment.albedo)) / 4);
assert.equal(initial.rows.length, 3);
near(initial.rows[0].flux, fluxAtOneAu / 8);
assert.equal(initial.rows[1].flux, 0);
assert.equal(irradiance(earth, sun), 0);
assert.equal(irradiance(sun, sun), 0);
assert.equal(reading({ bodies: [earth], time: 0 }).total, 0);
near(reading({ bodies: [earth, companion], time: 0 }).total, fluxAtOneAu / 8);
for (const kind of ['neutron_star', 'magnetar', 'pulsar']) {
  const remnant = { ...companion, kind, radius: 12 };
  const restored = new Simulation().request('load', { ...fixture, bodies: [earth, sun, remnant] });
  near(reading(restored).total, initial.total);
  delete remnant.luminosity_solar;
  const expected = new Simulation().request('stellar', { ...hole, kind }).bodies[0]
    .luminosity_solar;
  near(irradiance(remnant, earth), (expected * fluxAtOneAu) / 4);
}

// Um intervalo de posição fixa distingue energia incidente da fração
// realmente absorvida após espelhos, para-sol e albedo.
const fixed = new Simulation();
fixed.request('load', { ...fixture, bodies: [sun, earth, companion] });
fixed.request('stellar', solar);
fixed.request('lab-action', { target: earth.id, action: 'orbital_sunshade', blocked_percent: 75 });
fixed.request('lab-action', { target: earth.id, action: 'orbital_mirrors', gain_percent: 100 });
fixed.state.time += 2;
lab.advance(fixed.state, 2);
const intercepted = reading(fixed.state);
near(intercepted.total, initial.total);
near(intercepted.climate.flux, initial.total / 2);
near(intercepted.climate.absorbed_flux_w_m2, initial.climate.absorbed_flux_w_m2 / 2);
near(intercepted.rows[0].energy_j_m2, 2 * SECONDS_PER_DAY * fluxAtOneAu);
near(intercepted.rows[1].energy_j_m2, (2 * SECONDS_PER_DAY * fluxAtOneAu) / 8);
const darkened = reading(fixed.request('stellar', hole));
near(darkened.total, fluxAtOneAu / 8);
near(darkened.past, intercepted.rows[0].energy_j_m2);
assert.equal(darkened.rows[0].energy_j_m2, 0);
near(darkened.rows[1].energy_j_m2, intercepted.rows[1].energy_j_m2);
const relit = reading(fixed.request('stellar', solar));
assert.equal(relit.rows[0].energy_j_m2, 0);
near(relit.past, darkened.past);
assert.deepEqual(
  reading(new Simulation().request('load', copy(fixed.state))).exposure,
  relit.exposure,
);

const sim = new Simulation();
// Neste sistema um lote de 1.600 passos cobre aproximadamente 0,71 dia.
const shortOrbit = new Simulation();
shortOrbit.request('load', OrbitaExoplanets.create('nasa-25cea66fc65c7c73', fixture.epoch));
shortOrbit.request('stellar', hole);
const shortMonth = step(shortOrbit, 30);
near(shortMonth.time, 30);
assert(shortMonth.paused);
const shortReading = reading(shortMonth, 'ZTF J1828+2308 b');
assert(shortReading.climate.temperature_k < shortReading.exposure.initial_temperature_k);

// Uma leitura diária no periastro superestimaria a energia desta órbita de
// um dia. Em 30 voltas completas a média analítica independe da fase inicial.
const eccentricity = 0.4;
const mu = G * (sun.mass + earth.mass);
const semimajorAu = Math.cbrt(mu / (2 * Math.PI) ** 2);
const periapsisAu = semimajorAu * (1 - eccentricity);
const closePlanet = {
  ...earth,
  position: [periapsisAu, 0, 0],
  velocity: [0, Math.sqrt((mu * (1 + eccentricity)) / periapsisAu), 0],
};
const expectedEnergy =
  (30 * SECONDS_PER_DAY * fluxAtOneAu) / (semimajorAu ** 2 * Math.sqrt(1 - eccentricity ** 2));
for (const days of [30, 1]) {
  const orbit = new Simulation();
  orbit.request('load', { ...fixture, bodies: [sun, closePlanet] });
  orbit.request('stellar', solar);
  for (let t = 0; t < 30; t += days) step(orbit, days);
  near(orbit.state.time, 30);
  near(reading(orbit.state).rows[0].energy_j_m2, expectedEnergy, 0.002);
}

const start = sim.request('control', { paused: true, speed: 9 });
const moon = world(start, 'Io');
assert(!moon.environment);
const beforeMoon = reading(start, 'Io').climate.temperature_k;
assert(!moon.environment, 'Consultar a temperatura não pode criar um ambiente no estado');
const changed = sim.request('stellar', hole);
assert.equal(reading(changed).total, 0);
assert.equal(reading(changed).climate.temperature_k, 288.15);
near(reading(changed, 'Io').climate.temperature_k, beforeMoon);
assert.deepEqual(sim.request('state'), changed);
const cold = step(sim, 30);
assert.equal(cold.paused, true);
assert.equal(cold.speed, 9);
assert.equal(cold.time, 30);
assert(reading(cold, 'Io').climate.temperature_k < beforeMoon);
assert(reading(cold, 'Júpiter').climate.equilibrium_k > 2.725);
const earthAfter = reading(cold);
near(earthAfter.climate.temperature_k, 283.86032, 1e-7);
assert.equal(earthAfter.rows[0].energy_j_m2, 0);
assert.equal(earthAfter.history.length, 31);
assert(
  earthAfter.history
    .slice(1)
    .every((point, i) => point.temperature_k < earthAfter.history[i].temperature_k),
);
const daily = new Simulation();
daily.request('resume', changed);
for (let i = 0; i < 30; i++) daily.advance(1);
assert.deepEqual(reading(daily.state).history, earthAfter.history);
const restored = new Simulation();
const saved = copy(cold);
assert.deepEqual(reading(restored.request('load', saved)).history, earthAfter.history);
assert.deepEqual(reading(step(restored, 1)).exposure, reading(step(sim, 1)).exposure);
const undone = restored.request('stellar-undo');
assert.equal(world(undone).environment.temperature_k, 288.15);
assert(!world(undone).environment.stellar_exposure);
assert(!world(undone, 'Io').environment);
assert.equal(undone.time, start.time);

const warmed = new Simulation();
warmed.request('stellar', { ...solar, temperature: 6500 });
const warm = reading(step(warmed, 30));
assert(
  warm.climate.temperature_k > 288.15 && warm.climate.temperature_k < warm.climate.equilibrium_k,
);
assert(warm.rows[0].energy_j_m2 > 0);
const afterRepeat = reading(warmed.request('stellar', { ...solar, temperature: 6000 }));
assert.deepEqual(afterRepeat.exposure, warm.exposure);
const beforeLoad = JSON.stringify(warmed.state);
for (const invalid of [
  { since: 31 },
  { past_j_m2: -1 },
  { initial_temperature_k: 0 },
  { sources: null },
  { sources: [{ id: 'bad', kind: 'planet', energy_j_m2: 1 }] },
  { sources: [{ id: 'sun', kind: 'black_hole', energy_j_m2: 1 }] },
  { sources: [{ id: 'sun', kind: 'star', energy_j_m2: Infinity }] },
  { sources: [...warm.exposure.sources, ...warm.exposure.sources] },
]) {
  const damaged = copy(warmed.state);
  Object.assign(world(damaged).environment.stellar_exposure, invalid);
  assert.throws(() => warmed.request('load', damaged));
  assert.equal(JSON.stringify(warmed.state), beforeLoad);
}
for (const body of saved.bodies) if (body.environment) delete body.environment.stellar_exposure;
const legacy = reading(new Simulation().request('load', saved));
assert.equal(legacy.exposure.since, saved.time);
assert.equal(legacy.exposure.initial_temperature_k, earthAfter.climate.temperature_k);
assert.equal(legacy.rows[0].energy_j_m2, 0);

// Descartar amostras antigas da curva não apaga a medição de energia.
const season = new Simulation();
season.request('load', { ...fixture, bodies: [sun, earth] });
season.request('stellar', solar);
const firstMonth = reading(step(season, 30));
const nextSeason = reading(step(season, 180));
assert.equal(nextSeason.history.length, 180);
assert(nextSeason.history[0].time > firstMonth.history.at(-1).time);
assert.equal(nextSeason.exposure.since, 0);
assert(nextSeason.rows[0].energy_j_m2 > 6 * firstMonth.rows[0].energy_j_m2);
const reopened = reading(new Simulation().request('load', copy(season.state)));
assert.deepEqual(reopened.history, nextSeason.history);
assert.deepEqual(reopened.exposure, nextSeason.exposure);

// A mesma medição em um sistema extrasolar e num salto por worker. A
// temperatura muda durante a reprodução, o estado final não depende dela.
module.exports = (async () => {
  const extra = new Simulation();
  const nearby = OrbitaExoplanets.create('simbad-proxima-centauri', fixture.epoch);
  extra.request('load', nearby);
  const target = 'Proxima Centauri b';
  const original = reading(extra.state, target);
  extra.request('stellar', hole);
  const cooler = reading(step(extra, 1), target);
  assert.equal(cooler.total, 0);
  assert(cooler.climate.temperature_k < original.climate.temperature_k);
  assert.equal(
    reading(extra.request('stellar-undo'), target).climate.temperature_k,
    original.climate.temperature_k,
  );
  // A supernova também apaga a fonte, mas o pulso chega antes de um dia.
  extra.request('supernova', { kind: 'black_hole', intensity: 20 });
  const shocked = reading(step(extra, 1), target);
  assert.equal(shocked.total, 0);
  assert(shocked.climate.temperature_k > original.climate.temperature_k);
  assert.equal(shocked.effects.fronts[0].stage, 2);
  assert(reading(step(extra, 364), target).climate.temperature_k < original.climate.temperature_k);
  assert.equal(
    reading(extra.request('stellar-undo'), target).climate.temperature_k,
    original.climate.temperature_k,
  );

  const direct = new Simulation();
  direct.request('load', { ...fixture, bodies: [sun, earth, companion] });
  const origin = direct.request('stellar', solar);
  const data = { years: 1 };
  const future = direct.request('time-jump', data);
  const annual = reading(future);
  near(annual.rows[0].energy_j_m2, fluxAtOneAu * SECONDS_PER_DAY * DAYS_PER_JULIAN_YEAR, 1e-10);
  assert(annual.rows[1].energy_j_m2 > 0);
  const replay = new Simulation();
  replay.request('resume', origin);
  let frames = 0,
    energy = 0;
  const end = await replay.replayYears('time-jump', data, async ({ state }) => {
    const current = reading(state).rows[1].energy_j_m2;
    assert(current > energy);
    energy = current;
    frames++;
  });
  assert.equal(frames, 100);
  assert.deepEqual(reading(end).exposure, annual.exposure);
  assert.deepEqual(reading(end).history, annual.history);
  let result;
  const worker = {
    performance: context.performance,
    postMessage: (message) => {
      result = message;
    },
  };
  worker.self = worker;
  vm.runInNewContext(context.window.ORBITA_TIME_WORKER, worker);
  await worker.onmessage({ data: { path: 'time-jump', data, state: origin } });
  assert(!result.error, result.error);
  assert.deepEqual(copy(reading(result.state).exposure), copy(annual.exposure));
  assert.deepEqual(copy(reading(result.state).history), copy(annual.history));
  console.log(
    'Energia estelar OK — fontes, absorção, aquecimento, resfriamento, saltos, reprodução e persistência.',
  );
})();
