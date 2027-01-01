const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { G, KM_PER_AU, SECONDS_PER_DAY, SOLAR_MASS_KG } = require('../src/core/physics/units.js');
const { stellarOrbit } = require('../src/domain/planets/stellar-history.js');
const { frontEnergy } = require('../src/domain/stars/front.js');
const context = { window: {}, performance: { now: () => 0 }, console };
vm.createContext(context);
for (const name of [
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
  vm.runInContext(fs.readFileSync('static/' + name + '.js', 'utf8'), context);
const { OrbitaLocalSimulation: Simulation, OrbitaLab: lab, OrbitaExoplanets } = context.window;
const body = (state, name = 'Terra') => state.bodies.find((world) => world.name === name);
const effects = (state, name) => body(state, name).environment.stellar_effects;
const reading = (state, name) => lab.stellarReading(body(state, name), state);
const copy = (value) => JSON.parse(JSON.stringify(value));
const step = (simulation, days) => simulation.request('lab-step', { days });
const events = (state, name) => Array.from(effects(state, name).history, (event) => event.type);
const hole = { kind: 'black_hole', mode: 'free' };
const star = { kind: 'star', mode: 'free', temperature: 5772, radius: 1, period: 25 };
const nova = { kind: 'black_hole', intensity: 80 };
function near(actual, expected, tolerance = 1e-10) {
  assert(
    Math.abs(actual - expected) <= Math.max(1, Math.abs(expected)) * tolerance,
    actual + ' ≠ ' + expected,
  );
}
function reopen(state) {
  const simulation = new Simulation();
  simulation.request('load', copy(state));
  return simulation;
}
const initial = new Simulation().request('control', { paused: true, speed: 11 });
const center = { ...body(initial, 'Sol'), position: [0, 0, 0], velocity: [0, 0, 0] };
const earth = {
  ...body(initial),
  position: [1, 0, 0],
  velocity: [0, Math.sqrt(G * (center.mass + body(initial).mass)), 0],
};
const simple = { ...initial, bodies: [center, earth] };
const temperatures = [];
for (const intensity of [20, 50, 80]) {
  const simulation = reopen(simple);
  const start = simulation.request('supernova', { ...nova, intensity });
  const front = effects(start).fronts[0];
  near(front.radiation_at, KM_PER_AU / 299792.458 / SECONDS_PER_DAY);
  near(front.matter_at, KM_PER_AU / 10000 / SECONDS_PER_DAY);
  assert.equal(front.stage, 0);
  const cold = reading(start).climate.temperature_k;
  assert.equal(cold, 288.15);
  assert.deepEqual(simulation.request('state'), start, 'A pausa deve incluir as frentes');
  simulation.advance(front.radiation_at - 1e-6);
  assert.equal(effects(simulation.state).radiation_j_m2, 0);
  simulation.advance(1e-6);
  assert.equal(effects(simulation.state).fronts[0].stage, 1);
  assert.equal(effects(simulation.state).matter_j_m2, 0);
  assert(reading(simulation.state).climate.temperature_k > cold);
  const hot = step(simulation, 1 - front.radiation_at);
  const measured = effects(hot);
  assert.equal(measured.fronts[0].stage, 2);
  near(measured.radiation_j_m2, frontEnergy(front).flashJm2);
  near(measured.matter_j_m2, frontEnergy(front).kineticJm2);
  const one = reopen(start),
    fine = reopen(start);
  const afterDay = reading(step(one, 1)).climate.temperature_k;
  for (let tick = 0; tick < 100; tick++) fine.advance(0.01);
  near(afterDay, reading(fine.state).climate.temperature_k, 0.01);
  temperatures.push(afterDay);
}
assert(temperatures[0] < temperatures[1] && temperatures[1] < temperatures[2]);

// Sem pulso, separar mudança de fase e perda irreversível de inventário.
const cooling = reopen(simple);
cooling.request('stellar', hole);
const winter = step(cooling, 210);
const frozen = reading(winter);
assert.equal(frozen.climate.liquid_liters, 0);
assert(frozen.climate.ice_liters > 1e21);
assert.equal(frozen.effects.lost_water_kg + frozen.effects.lost_dry_kg, 0);
assert.equal(frozen.values.habitability, 0);
assert(frozen.values.population < 8e9);
assert(events(winter).includes('freeze'));
assert.equal(frozen.effects.unbound_since, null);
assert.equal(frozen.history.length, 180);
assert.deepEqual(copy(effects(reopen(winter).state)), copy(frozen.effects));
const thaw = reopen(winter);
thaw.request('stellar', { ...star, temperature: 7500 });
const spring = step(thaw, 365);
assert(reading(spring).values.liquid_liters > 1e21);
assert(events(spring).includes('thaw'));
assert.equal(reading(spring).climate.water_liters, earth.environment.water_liters);
const abandoned = cooling.request('time-jump', { years: 200 });
assert.equal(reading(abandoned).values.population, 0);
assert(events(abandoned).includes('extinction'));
const sheltered = reopen(simple);
sheltered.request('lab-action', {
  target: earth.id,
  action: 'game_settings',
  habitats: 1,
  oxygen_percent: 21,
});
sheltered.request('stellar', hole);
assert(reading(sheltered.request('time-jump', { years: 200 })).values.population >= 1);

const heating = reopen(simple);
heating.request('lab-action', { target: earth.id, action: 'water', liters: 1e19 });
const original = body(heating.state);
const originalMass = original.mass,
  water = original.environment.water_liters;
heating.request('stellar', { ...star, temperature: 30000 });
const summer = step(heating, 30);
const hot = reading(summer);
assert(hot.climate.melt_fraction > 0 && hot.climate.melt_fraction < 1);
assert.equal(hot.climate.vapor_liters, hot.climate.water_liters);
assert.equal(hot.climate.liquid_liters, 0);
assert(hot.effects.lost_water_kg > 0 && hot.effects.lost_dry_kg > 0);
near(hot.climate.water_liters + hot.effects.lost_water_kg, water);
near(
  body(summer).mass * SOLAR_MASS_KG + hot.effects.lost_dry_kg + hot.effects.lost_water_kg,
  originalMass * SOLAR_MASS_KG,
);
assert(hot.values.dry_pressure_bar < 1);
assert.equal(hot.values.population, 0);
assert.equal(hot.values.habitability, 0);
for (const type of ['gasEscape', 'evaporation', 'melting', 'extinction'])
  assert(events(summer).includes(type));
const cooled = reopen(summer);
cooled.request('stellar', hole);
const crust = step(cooled, 365);
assert.equal(reading(crust).climate.melt_fraction, 0);
assert.equal(effects(crust).resurfaced, hot.effects.resurfaced);
assert(reading(crust).values.liquid_liters > 0);
for (const type of ['solidification', 'condensation']) assert(events(crust).includes(type));
assert.equal(effects(crust).lost_water_kg, hot.effects.lost_water_kg);
const restored = reopen(crust).request('stellar-undo');
assert.equal(body(restored).environment.water_liters, water);
assert.equal(body(restored).mass, originalMass);
assert(!body(restored).environment.stellar_effects);
assert.equal(body(restored).environment.civilization.population, 8e9);
assert.equal(restored.speed, 11);
assert(restored.paused && restored.time === 0);

// Os pulsos avançam pelo relógio físico. Salvar entre as chegadas,
// recarregar e mudar a fonte não emite outro pulso nem cancela o anterior.
const solar = reopen(initial);
const blast = solar.request('supernova', nova);
const planets = blast.bodies.filter((item) => item.kind === 'planet');
const byDistance = planets.map((item) => item.name);
const frontOf = (s, name) => effects(s, name).fronts[0];
assert.equal(effects(blast).unbound_since, 0);
assert(events(blast).includes('escape'));
assert(!effects(blast, 'Saturno').rings_dispersed);
const between = step(solar, 0.01);
assert.equal(frontOf(between).stage, 1);
assert.equal(frontOf(between, 'Júpiter').stage, 0);
const afterReload = reopen(between);
const firstDay = step(afterReload, 1);
assert.equal(frontOf(firstDay, 'Júpiter').stage, 2);
assert.equal(frontOf(firstDay, 'Saturno').stage, 1);
assert(!effects(firstDay, 'Saturno').rings_dispersed);
assert(body(firstDay, 'Titan'));
const late = step(afterReload, 6);
const continued = step(solar, 1);
assert.deepEqual(copy(effects(firstDay)), copy(effects(continued)));
for (const key of ['radiation_at', 'matter_at']) {
  const ordered = [...byDistance].sort((a, b) => frontOf(late, a)[key] - frontOf(late, b)[key]);
  assert.deepEqual(ordered, Array.from(byDistance));
  for (const name of byDistance) {
    const type = key === 'matter_at' ? 'matter' : 'radiation';
    const recorded = effects(late, name).history.filter((event) => event.type === type);
    assert.equal(recorded.length, 1);
    assert.equal(recorded[0].time, frontOf(late, name)[key]);
    assert(recorded[0].changes[type + '_j_m2'][1] > 0);
  }
}
assert(effects(late).radiation_j_m2 > effects(late, 'Júpiter').radiation_j_m2);
assert(effects(late, 'Saturno').rings_dispersed && effects(late, 'Urano').rings_dispersed);
assert(events(late, 'Saturno').includes('rings'));
assert(!body(late, 'Lua'));
const lunarBelt = effects(late).fragments[0];
assert.equal(lunarBelt.name, 'Lua');
near(lunarBelt.mass_kg, body(initial, 'Lua').mass * SOLAR_MASS_KG);
assert.equal(lunarBelt.history.at(-1).type, 'fragmentation');
assert(lunarBelt.history.some((event) => event.type === 'radiation'));
assert(
  late.bodies.every(
    (world) => !world.parent || late.bodies.some((parent) => parent.id === world.parent),
  ),
);
assert(!effects(late, 'Saturno').resurfaced, 'Gigantes não têm crosta');
assert(body(late, 'Titan'), 'A lua maior pode resistir à onda');
const snapshot = reopen(late);
for (const world of late.bodies.filter((w) => w.environment?.stellar_effects))
  assert.deepEqual(
    copy(effects(snapshot.state, world.name)),
    copy(world.environment.stellar_effects),
  );
const wandering = snapshot.request('time-jump', { years: 4 });
assert(effects(wandering).unbound_since === 0);
assert(reading(wandering).orbit.distance_au > reading(late).orbit.distance_au);
assert(reading(wandering).values.temperature_k < reading(late).values.temperature_k);
assert.equal(events(wandering).filter((type) => type === 'matter').length, 1);
const undone = snapshot.request('stellar-undo');
assert.equal(undone.bodies.length, initial.bodies.length);
for (const key of ['time', 'speed', 'paused', 'epoch']) assert.equal(undone[key], initial[key]);
assert(body(undone, 'Lua') && !body(undone, 'Saturno').environment.stellar_effects);

const secondary = reopen(between);
const rebound = secondary.request('stellar', { ...star, mass: 1 });
assert.equal(effects(rebound).unbound_since, null);
assert(events(rebound).includes('capture'));
const repeated = secondary.request('supernova', { ...nova, intensity: 20 });
assert.equal(effects(repeated).fronts.length, 2);
const twice = step(secondary, 1);
assert.equal(events(twice).filter((t) => t === 'radiation').length, 2);
assert.equal(events(twice).filter((t) => t === 'matter').length, 2);
assert.equal(effects(twice).fronts.length, 1);
assert.equal(effects(twice).fragments.length, 1);

const orbitVelocity = Math.sqrt(G * (earth.mass + center.mass));
assert.equal(stellarOrbit({ ...earth, velocity: [orbitVelocity, 0, 0] }, center).unbound, false);
assert.equal(stellarOrbit({ ...earth, velocity: [2 * orbitVelocity, 0, 0] }, center).unbound, true);

// Uma lua dinâmica converte sua massa gravitante no monopolo do cinturão.
const dynamic = reopen(simple);
const host = body(dynamic.state);
dynamic.request('add', {
  kind: 'moon',
  name: 'Pequena',
  parent: host.id,
  mass: 1e-8,
  radius: 15,
  a: 0.003,
  e: 0,
});
const withMoon = dynamic.request('supernova', nova);
const afterMoon = step(dynamic, 1);
assert(!body(afterMoon, 'Pequena'));
assert.equal(effects(afterMoon).fragments.length, 1);
near(
  body(afterMoon).mass * SOLAR_MASS_KG +
    effects(afterMoon).lost_dry_kg +
    effects(afterMoon).lost_water_kg,
  (body(withMoon).mass + body(withMoon, 'Pequena').mass) * SOLAR_MASS_KG,
);
assert(body(reopen(afterMoon).request('stellar-undo'), 'Pequena'));

const earlier = copy(between);
for (const world of earlier.bodies) if (world.environment) delete world.environment.stellar_effects;
const legacy = reopen(earlier);
assert.equal(effects(legacy.state).history.length, 0);
assert(!events(step(legacy, 1)).includes('matter'));
const current = JSON.stringify(afterReload.state);
for (const edit of [
  (effect) => (effect.lost_water_kg = -1),
  (effect) => (effect.resurfaced = 2),
  (effect) => (effect.fronts[0].matter_at = 0),
  (effect) => (effect.fronts[0].stage = 0),
  (effect) => (effect.fronts[0].distance_au = 0),
  (effect) => (effect.history[1].time = -1),
  (effect) => (effect.history[0].type = 'inventado'),
  (effect) => (effect.history[0].changes.flux = [0, Infinity]),
  (effect) => (effect.fragments[0].mass_kg = -1),
  (effect) => effect.fragments.push(effect.fragments[0]),
  (effect) => (effect.rings_dispersed = 1),
  (effect) => (effect.unbound_since = late.time + 1),
]) {
  const damaged = copy(late);
  edit(effects(damaged));
  assert.throws(() => afterReload.request('load', damaged));
  assert.equal(JSON.stringify(afterReload.state), current);
}

module.exports = (async () => {
  for (const [baseline, target] of [
    [simple, 'Terra'],
    [OrbitaExoplanets.create('simbad-proxima-centauri', initial.epoch), 'Proxima Centauri b'],
  ]) {
    const direct = reopen(baseline);
    const origin = direct.request('supernova', nova);
    const data = { years: 1 };
    const result = direct.request('time-jump', data);
    const replay = reopen(origin);
    let frames = 0;
    const viewed = await replay.replayYears('time-jump', data, async ({ state }) => {
      assert.equal(frontOf(state, target).stage, 2);
      frames++;
    });
    assert.equal(frames, 100);
    let last;
    const worker = {
      performance: context.performance,
      postMessage: (message) => {
        last = message;
      },
    };
    worker.self = worker;
    vm.runInNewContext(context.window.ORBITA_TIME_WORKER, worker);
    await worker.onmessage({ data: { path: 'time-jump', data, state: origin } });
    assert(!last.error, last.error);
    for (const variant of [viewed, last.state, reopen(result).state]) {
      assert.deepEqual(copy(effects(variant, target)), copy(effects(result, target)));
      assert.equal(body(variant, target).mass, body(result, target).mass);
    }
    const reset = reopen(result).request('stellar-undo');
    assert.equal(reset.time, baseline.time);
    assert(!body(reset, target).environment.stellar_effects);
  }
  console.log(
    'Consequências estelares OK — fases, escape, pulsos, órbitas, detritos, vida, histórico, reprodução e worker.',
  );
})();
