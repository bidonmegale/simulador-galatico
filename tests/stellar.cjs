const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const env = { window: {}, performance: { now: () => 0 }, console };
vm.createContext(env);
for (const file of [
  'initial-state',
  'lab-profiles',
  'lab',
  'collisions',
  'local-engine',
  'star-catalog',
  'galaxy-renderer',
  'planet-renderer',
])
  vm.runInContext(fs.readFileSync('static/' + file + '.js', 'utf8'), env);
const {
  ORBITA_STAR_CATALOG: catalog,
  OrbitaExoplanets: exo,
  OrbitaLocalSimulation: Sim,
  OrbitaLab: Lab,
} = env.window;
const hole = { mode: 'free', kind: 'black_hole' };
const solar = { mode: 'physical', kind: 'star', period: 25.05, radius: 1, temperature: 5772 };
const central = (state) => state.bodies.find((b) => b.id === 'sun');
const earth = (state) => state.bodies.find((b) => b.name === 'Terra');
const vectors = (state) => state.bodies.map((b) => [b.id, b.position, b.velocity]);
for (const extrasolar of [false, true]) {
  const experiment = new Sim();
  if (extrasolar)
    experiment.load(exo.create(catalog.planetary_systems[0].star_id, '2026-11-03T00:00:00Z'));
  const before = experiment.request('control', { paused: false, speed: 4 });
  const control = new Sim();
  control.state = JSON.parse(JSON.stringify(before));
  assert.throws(() => experiment.request('stellar', { ...hole, mode: 'physical' }));
  const after = experiment.request('stellar', hole);
  assert.equal(central(after).mass, central(before).mass);
  assert.equal(central(after).luminosity_solar, 0);
  assert.deepEqual(vectors(after), vectors(before));
  control.advance(12);
  experiment.advance(12);
  assert.deepEqual(vectors(experiment.request('state')), vectors(control.request('state')));
  const running = new Sim().request('load', experiment.request('state'));
  assert.equal(running.paused, false);
  const replay = new Sim();
  replay.request('resume', running);
  const future = replay.request('time-jump', { years: 1 });
  assert.equal(central(future).luminosity_solar, 0);
  assert.deepEqual(vectors(replay.request('stellar-undo')), vectors(before));
  experiment.request('control', { paused: true, speed: 9 });
  const reloaded = new Sim();
  const loaded = reloaded.request('load', experiment.request('state'));
  assert.equal(central(loaded).kind, 'black_hole');
  assert.equal(central(loaded).luminosity_solar, 0);
  assert.equal(loaded.paused, true);
  assert.equal(loaded.speed, 9);
  const undone = reloaded.request('stellar-undo');
  assert.deepEqual(vectors(undone), vectors(before));
  for (const key of ['time', 'speed', 'paused', 'epoch']) assert.equal(undone[key], before[key]);
  reloaded.request('stellar', { ...hole, mass: 2 });
  reloaded.advance(12);
  assert.notDeepEqual(vectors(reloaded.request('state')), vectors(control.request('state')));
  for (const kind of ['neutron_star', 'pulsar', 'magnetar']) {
    const transformed = reloaded.request('stellar', { ...hole, kind });
    assert.equal(central(new Sim().request('load', transformed)).kind, kind);
  }
  assert.deepEqual(vectors(reloaded.request('stellar-undo')), vectors(before));
}
const sim = new Sim();
const original = sim.request('state');
const flux = () => Lab.analyse(earth(sim.state), sim.state).flux;
const light = flux();
const { AU } = require('../src/domain/planets/parameters.js');
const { SOLAR_LUMINOSITY_W } = require('../src/core/physics/units.js');
const distanceMeters =
  AU * Math.hypot(...earth(original).position.map((x, i) => x - central(original).position[i]));
assert(Math.abs(light - SOLAR_LUMINOSITY_W / (4 * Math.PI * distanceMeters ** 2)) < 1e-9);
sim.request('stellar', hole);
assert.equal(flux(), 0);
sim.request('stellar-undo');
assert.throws(() => sim.request('stellar', { ...solar, period: 0.01 }), /ruptura/);
for (const activity of ['arc', 'flare', 'cme']) {
  const hot = sim.request('stellar', { ...solar, temperature: 11544, period: 1, activity });
  assert.equal(flux(), 16 * light);
  assert.equal(hot.stellar_experiment.activity, activity);
  assert.notEqual(central(hot).color, central(original).color);
  assert.equal(Lab.rotationProfile(central(hot)).period, 1);
}
const expanded = sim.request('stellar', { ...solar, radius: 250, period: 1000 });
assert(!earth(expanded));
assert(central(expanded).mass > 1);
assert(
  expanded.bodies.every(
    (b) => !b.parent || expanded.bodies.some((parent) => parent.id === b.parent),
  ),
);
sim.request('load', expanded);
assert.deepEqual(vectors(sim.request('stellar-undo')), vectors(original));
console.log(
  'Laboratório Estelar OK — órbitas, fluxo, rotação, absorção, remanescentes e restauração.',
);

const { EARTH_MASS_IN_SOLAR_MASSES } = require('../src/core/physics/units.js');
const jupiter = original.bodies.find((b) => b.name === 'Júpiter');
const moons = original.bodies.filter((b) => b.parent === jupiter.id);
assert(moons.length > 0);
const shot = {
  mode: 'physical',
  source: jupiter.id,
  mass: jupiter.mass / EARTH_MASS_IN_SOLAR_MASSES,
  radius: jupiter.radius,
  material: 'gas',
  direction: 160,
  angle: 25,
  speed: 400,
  clearance: 0,
};
const launch = new Sim();
launch.request('control', { speed: 365, paused: false });
const beforeShot = launch.request('state');
assert.throws(() => launch.request('stellar-launch', { ...shot, speed: 0 }));
assert.deepEqual(vectors(launch.request('state')), vectors(beforeShot));
const impact = launch.request('stellar-launch', shot);
const report = impact.stellar_experiment.encounter;
assert(report.fragmented && report.energy > 0 && report.ejected > 0);
assert(Math.abs(report.incorporated + report.ejected - jupiter.mass) < 1e-16);
assert.equal(report.distanceKm, central(original).radius + jupiter.radius);
assert.equal(central(impact).mass, central(original).mass + report.incorporated);
assert.notDeepEqual(central(impact).velocity, central(original).velocity);
assert(!impact.bodies.some((b) => b.id === jupiter.id || b.parent === jupiter.id));
assert.deepEqual(launch.request('load', impact).stellar_experiment.encounter, report);
assert.deepEqual(vectors(launch.request('stellar-undo')), vectors(beforeShot));
const miss = launch.request('stellar-launch', { ...shot, clearance: 2 });
const pass = miss.stellar_experiment.encounter;
assert.equal(pass.energy + pass.incorporated + pass.ejected, 0);
assert(!pass.fragmented);
assert.equal(miss.bodies.filter((b) => b.id === jupiter.id).length, 1);
assert.equal(miss.bodies.filter((b) => b.parent === jupiter.id).length, moons.length);
assert.notDeepEqual(miss.bodies.find((b) => b.id === jupiter.id).velocity, jupiter.velocity);
assert.deepEqual(vectors(launch.request('stellar-undo')), vectors(beforeShot));
const extra = new Sim();
extra.load(exo.create(catalog.planetary_systems[0].star_id, '2026-11-03T00:00:00Z'));
const old = extra.request('state');
const created = extra.request('stellar-launch', { ...shot, source: '', clearance: 2, speed: 2000 });
assert.equal(created.bodies.length, old.bodies.length + 1);
assert.deepEqual(vectors(extra.request('stellar-undo')), vectors(old));
console.log('Lançamento estelar OK — contato, passagem, luas, relatório e novo projétil.');

const { predictEncounter } = require('../src/domain/stars/encounter.js');
for (const angle of [0, 45, 90]) {
  const prediction = predictEncounter(original.bodies, { ...shot, angle, speed: 10000 });
  const end = prediction.path.at(-1);
  assert(Math.abs(Math.hypot(end.x, end.y) * (AU / 1000) - report.distanceKm) < 1e-6);
  assert(prediction.path.slice(0, -1).every((point) => point.r > end.r));
  assert(prediction.report.energy > report.energy);
}
assert.throws(() =>
  launch.request('load', {
    ...impact,
    stellar_experiment: { ...impact.stellar_experiment, encounter: { ...report, ejected: -1 } },
  }),
);

const supernova = { kind: 'magnetar', intensity: 50 };
const terra = earth(original);
const collision = {
  ...shot,
  mode: 'free',
  source: terra.id,
  radius: terra.radius,
  mass: terra.mass / EARTH_MASS_IN_SOLAR_MASSES,
  material: 'air',
  supernova,
};
const nova = new Sim();
const initial = nova.request('state');
for (const invalid of [
  { kind: 'star', intensity: 50 },
  { ...supernova, intensity: 100 },
]) {
  assert.throws(() => nova.request('stellar-launch', { ...collision, supernova: invalid }));
  assert.deepEqual(vectors(nova.request('state')), vectors(initial));
}
const flyby = nova.request('stellar-launch', { ...collision, clearance: 1 });
assert.equal(central(flyby).kind, 'star');
assert(!flyby.stellar_experiment.supernova);
nova.request('stellar-undo');
const result = nova.request('stellar-launch', collision);
const balance = result.stellar_experiment.supernova;
assert.equal(central(result).mass, balance.initialMass / 2);
assert.equal(central(result).kind, 'magnetar');
assert(!earth(result));
assert(
  Math.abs(
    central(result).mass +
      balance.ejected +
      result.stellar_experiment.encounter.ejected -
      central(initial).mass -
      terra.mass,
  ) < 1e-14,
);
assert.throws(() => nova.request('supernova', supernova));
assert.deepEqual(nova.request('load', result).stellar_experiment.supernova, balance);
assert.deepEqual(vectors(nova.request('stellar-undo')), vectors(initial));
for (const simulation of [nova, extra]) {
  const baseline = simulation.request('state');
  const after = simulation.request('supernova', { kind: 'black_hole', intensity: 80 });
  assert.deepEqual(vectors(after), vectors(baseline));
  assert.equal(central(after).mass, central(baseline).mass * 0.2);
  const reference = new Sim();
  reference.load(baseline);
  reference.advance(12);
  simulation.advance(12);
  assert.notDeepEqual(vectors(simulation.request('state')), vectors(reference.request('state')));
  assert.deepEqual(vectors(simulation.request('stellar-undo')), vectors(baseline));
}
console.log(
  'Supernova OK — disparo direto, impacto terrestre, passagem, massa, órbitas e restauração.',
);

const { agingTrackPoint } = require('../src/domain/stars/aging.js');
const { stellarValues } = require('../src/domain/stars/model.js');
assert.equal(agingTrackPoint(1, 70).phase, 'Expansão');
assert.equal(agingTrackPoint(10, 100).phase, 'Supergigante vermelha');
for (const extrasolar of [false, true]) {
  const system = new Sim();
  if (extrasolar) system.load(exo.create('simbad-proxima-centauri', '2026-11-03T00:00:00Z'));
  const baseline = system.request('control', { paused: false, speed: 4 });
  const initialStar = central(baseline);
  const world = extrasolar
    ? baseline.bodies.find((body) => body.kind === 'planet')
    : earth(baseline);
  const fluxAtWorld = (state) =>
    Lab.analyse(
      state.bodies.find((body) => body.id === world.id),
      state,
    ).flux;
  const age = (engine, progress) =>
    engine.request('stellar', { mode: 'free', kind: 'star', progress });
  for (const invalid of [-1, 0, 101, NaN]) assert.throws(() => age(system, invalid));
  const middle = age(system, 70);
  assert.equal(middle.time, baseline.time);
  assert.deepEqual(vectors(middle), vectors(baseline));
  assert(fluxAtWorld(middle) > fluxAtWorld(baseline));
  assert(stellarValues(central(middle)).temperature > stellarValues(initialStar).temperature);
  const restored = new Sim();
  assert.equal(restored.request('load', middle).stellar_experiment.progress, 70);
  assert.throws(() => age(restored, 69));
  const end = age(restored, 100);
  assert.equal(
    agingTrackPoint(initialStar.mass, 100).phase,
    extrasolar ? 'Anã azul hipotética' : 'Gigante vermelha',
  );
  assert(central(end).radius > initialStar.radius);
  assert(fluxAtWorld(end) > fluxAtWorld(middle));
  assert.equal(
    stellarValues(central(end)).temperature > stellarValues(initialStar).temperature,
    extrasolar,
  );
  if (!extrasolar) assert(end.stellar_experiment.captured.includes('Mercúrio'));
  restored.advance(1);
  const undone = restored.request('stellar-undo');
  assert.deepEqual(vectors(undone), vectors(baseline));
  assert.deepEqual(stellarValues(central(undone)), stellarValues(initialStar));
  assert.equal(fluxAtWorld(undone), fluxAtWorld(baseline));
  for (const key of ['time', 'speed', 'paused', 'epoch']) assert.equal(undone[key], baseline[key]);
  const direct = age(restored, 100);
  for (const key of ['radius', 'luminosity_solar'])
    assert(Math.abs(central(end)[key] / central(direct)[key] - 1) < 1e-12);
}
console.log('Evolução estelar OK — Sol e Proxima Centauri, fluxo, fases, retomada e desfazer.');
