const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {
  schwarzschildKm,
  accretionAt,
  encounterLimits,
} = require('../src/domain/stars/accretion.js');
const { canApproach, predictBlackHoleEncounter } = require('../src/domain/stars/black-hole.js');
const { G, KM_PER_AU } = require('../src/core/physics/units.js');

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
const { OrbitaLocalSimulation: Simulation, OrbitaExoplanets, ORBITA_STAR_CATALOG } = env.window;
const center = (state) => state.bodies.find((body) => body.id === 'sun');
const hole = { mode: 'free', kind: 'black_hole' };
const encounter = {
  projectile: 'black_hole',
  mass: 5,
  periapsis: 0.35,
  speedRatio: 0.85,
  direction: 160,
};
const run = (sim, options = {}) =>
  sim.request('black-hole-encounter', { ...encounter, ...options });
const near = (a, b, tolerance = 1e-12) => assert(Math.abs(a - b) <= tolerance, a + ' ≠ ' + b);
const vectors = (state) => state.bodies.map((b) => [b.id, b.mass, b.position, b.velocity]);
const inventory = (state) => accretionAt(center(state), state.time);

for (const extra of [false, true]) {
  const sim = new Simulation();
  if (extra)
    sim.load(
      OrbitaExoplanets.create(
        ORBITA_STAR_CATALOG.planetary_systems[0].star_id,
        '2026-11-01T00:00:00Z',
      ),
    );
  const initial = sim.request('control', { paused: true, speed: 12 });
  const star = center(initial);
  const captured = run(sim, { periapsis: 0 });
  assert.equal(captured.stellar_experiment.blackHole.outcome, 'capture');
  assert.equal(center(captured).name, star.name);
  assert.equal(center(captured).kind, 'black_hole');
  assert.equal(center(captured).luminosity_solar, 0);
  assert.equal(center(captured).accretion.source, star.name);
  near(center(captured).mass, 5 + star.mass);
  near(inventory(captured).core, 5);
  near(center(captured).radius, schwarzschildKm(5));
  near(inventory(captured).stream, 0.9 * star.mass);
  near(inventory(captured).disk, 0.1 * star.mass);
  assert.deepEqual(sim.request('state'), captured, 'A pausa deve deter também a acreção');
  const partial = sim.request('lab-step', { days: 5 });
  assert(inventory(partial).stream < inventory(captured).stream);
  assert(inventory(partial).disk > inventory(captured).disk);
  assert(inventory(partial).core > inventory(captured).core);
  assert(center(partial).radius > center(captured).radius);
  const resumed = new Simulation();
  const loaded = resumed.request('load', partial);
  assert.deepEqual(inventory(loaded), inventory(partial));
  assert.deepEqual(loaded.stellar_experiment.blackHole, captured.stellar_experiment.blackHole);
  const later = resumed.request('lab-step', { days: 5 });
  const whole = new Simulation();
  whole.request('resume', captured);
  const once = whole.request('lab-step', { days: 10 });
  for (const key of ['core', 'stream', 'disk']) near(inventory(later)[key], inventory(once)[key]);
  const year = resumed.request('time-jump', { years: 1 });
  assert(inventory(year).disk < inventory(partial).disk);
  // O recuo do par pode levar também os planetas internos de Proxima ao limite de maré.
  const secondaryMass = year.events.reduce(
    (sum, event) => sum + event.pre_contact.projectile.mass_solar - event.ejected_mass_solar,
    center(year).accretion.fed ?? 0, // Transferência anterior ao contato.
  );
  near(
    inventory(year).core + inventory(year).stream + inventory(year).disk,
    5 + star.mass + secondaryMass,
  );
  const drained = resumed.request('time-jump', { years: 4 });
  assert(!center(drained).accretion);
  near(center(drained).radius, schwarzschildKm(5 + star.mass + secondaryMass));
  const undone = resumed.request('stellar-undo');
  assert.deepEqual(vectors(undone), vectors(initial));
  for (const key of ['paused', 'speed', 'time', 'epoch']) assert.equal(undone[key], initial[key]);
}

const sim = new Simulation();
const initial = sim.request('state');
const jupiter = initial.bodies.find((b) => b.name === 'Júpiter');
const shot = { projectile: 'existing', source: jupiter.id };
const bare = sim.request('stellar', hole);
assert(!canApproach(center(initial), jupiter));
assert(canApproach(center(bare), jupiter));
assert(!canApproach(center(bare), center(bare)));
assert(!center(bare).accretion);
const split = run(sim, { ...shot, periapsis: 0.7, speedRatio: 1 });
const report = split.stellar_experiment.blackHole;
assert.equal(report.outcome, 'disruption');
near(report.captured, jupiter.mass / 2);
near(report.captured + report.ejected, jupiter.mass);
near(center(split).mass, center(initial).mass + report.captured);
near(inventory(split).disk, report.captured);
assert(!split.bodies.some((b) => b.id === jupiter.id || b.parent === jupiter.id));
assert.deepEqual([...split.stellar_experiment.captured], ['Júpiter']);
const restore = new Simulation();
restore.request('load', split);
assert.deepEqual(vectors(restore.request('stellar-undo')), vectors(initial));

// O disco já existente e as opções da câmera não entram na mira física.
const empty = new Simulation();
const sameMass = empty.request('stellar', { ...hole, mass: center(split).mass });
for (const periapsis of [0.999999, 1, 1.000001]) {
  for (const state of [split, sameMass]) {
    const earth = state.bodies.find((b) => b.name === 'Terra');
    const prediction = predictBlackHoleEncounter(
      state.bodies,
      {
        ...encounter,
        ...shot,
        source: earth.id,
        periapsis,
      },
      state.time,
    );
    assert.equal(prediction.report.outcome, periapsis > 1 ? 'flyby' : 'disruption');
    near(
      prediction.path[120].r * KM_PER_AU,
      Math.max(1, periapsis) * prediction.report.thresholdKm,
      1e-6,
    );
  }
}

// Uma edição depois de parte do consumo só precisa reservar a oferta restante.
const editing = new Simulation();
run(editing, { periapsis: 0 });
const afterFeeding = editing.request('lab-step', { days: 60 });
const gas = inventory(afterFeeding);
assert(gas.stream + gas.disk < 0.75);
assert.throws(() => editing.request('stellar', { ...hole, mass: 0.1 }));
const edited = editing.request('stellar', { ...hole, mass: 0.75 });
near(inventory(edited).stream, gas.stream);
near(inventory(edited).disk, gas.disk);
near(inventory(edited).core, 0.75 - gas.stream - gas.disk);
assert.deepEqual(inventory(editing.request('load', edited)), inventory(edited));

for (const [speedRatio, outcome] of [
  [0.85, 'flyby'],
  [1.25, 'escape'],
]) {
  const system = new Simulation();
  const before = system.request('control', { paused: true });
  system.request('stellar', hole);
  const result = run(system, { ...shot, periapsis: 1.5, speedRatio });
  assert.equal(result.stellar_experiment.blackHole.outcome, outcome);
  assert(!center(result).accretion);
  assert.equal(result.bodies.length, initial.bodies.length);
  assert.equal(result.bodies.filter((b) => b.id === jupiter.id).length, 1);
  const planet = result.bodies.find((b) => b.id === jupiter.id);
  const distance = Math.hypot(...planet.position.map((x, k) => x - center(result).position[k]));
  const speed = Math.hypot(...planet.velocity.map((v, k) => v - center(result).velocity[k]));
  near(speed / Math.sqrt((2 * G * (center(result).mass + planet.mass)) / distance), speedRatio);
  assert.deepEqual(vectors(system.request('stellar-undo')), vectors(before));
}

const binary = new Simulation();
binary.request('control', { paused: true });
binary.request('stellar', hole);
const flyby = run(binary, { periapsis: 1.01, speedRatio: 1.2 });
assert.equal(flyby.bodies.filter((b) => b.kind === 'black_hole').length, 2);
assert.equal(flyby.stellar_experiment.blackHole.outcome, 'escape');
const second = flyby.bodies.at(-1);
const merged = run(binary, { projectile: 'existing', source: second.id, periapsis: 1 });
assert.equal(merged.stellar_experiment.blackHole.outcome, 'merger');
near(center(merged).mass, 6);
near(center(merged).radius, schwarzschildKm(6));
assert(!center(merged).accretion, 'Uma fusão no vácuo não cria um disco');
assert.equal(merged.bodies.length, initial.bodies.length);
const fed = run(binary, { projectile: 'star', periapsis: 0 });
assert(inventory(fed).stream > 0);
const secondMerger = run(binary);
near(inventory(secondMerger).core, 11);
near(inventory(secondMerger).stream, inventory(fed).stream);
near(inventory(secondMerger).disk, inventory(fed).disk);

// Em uma binária isolada, cruzar o periastro outra vez não pode produzir
// energia ou causar contato entre horizontes que permaneceram separados.
function isolatedPair(speedRatio) {
  const system = new Simulation();
  system.request('stellar', hole);
  const pair = run(system, { periapsis: 1.6, speedRatio });
  system.request('load', { ...pair, bodies: pair.bodies.filter((b) => b.kind === 'black_hole') });
  return system;
}
function relativeOrbit(state) {
  assert.equal(state.bodies.length, 2);
  const [a, b] = state.bodies;
  const distance = Math.hypot(...b.position.map((x, k) => x - a.position[k]));
  const speed = Math.hypot(...b.velocity.map((v, k) => v - a.velocity[k]));
  const mu = G * (a.mass + b.mass);
  return { distance, energy: speed ** 2 / 2 - mu / distance, mu };
}
for (const ratio of [0.65, 0.85]) {
  const orbiting = isolatedPair(ratio);
  const start = relativeOrbit(orbiting.request('state'));
  const axis = -start.mu / (2 * start.energy);
  const periodDays = 2 * Math.PI * Math.sqrt(axis ** 3 / start.mu);
  for (let revolution = 1; revolution <= 4; revolution++) {
    const state = orbiting.request('lab-step', { days: periodDays });
    near(state.time, revolution * periodDays, 1e-9);
    const current = relativeOrbit(state);
    near(current.distance, start.distance, 1e-6);
    near(current.energy, start.energy, 1e-9);
  }
}
for (const ratio of [0.999999, 1, 1.000001]) {
  const orbiting = isolatedPair(ratio);
  const start = relativeOrbit(orbiting.request('state'));
  const current = relativeOrbit(orbiting.request('lab-step', { days: 1 }));
  assert(current.distance > start.distance);
  near(current.energy, start.energy);
}
const headOn = isolatedPair(0.85);
const approaching = headOn.request('state');
const [firstHole, secondHole] = approaching.bodies;
firstHole.position = [0, 0, 0];
firstHole.velocity = [0, 0, 0];
secondHole.position = [((firstHole.radius + secondHole.radius) * 4) / KM_PER_AU, 0, 0];
secondHole.velocity = [-1, 0, 0];
headOn.request('load', approaching);
const single = headOn.request('lab-step', { days: 0.01 });
assert.equal(single.bodies.length, 1);
near(center(single).mass, 6);
assert(!center(single).accretion);

for (const bad of [
  { periapsis: -1 },
  { speedRatio: 2.1 },
  { mass: NaN },
  { direction: 400 },
  { mass: 600 },
  { projectile: 'existing', source: 'sun' },
  { projectile: 'existing', source: 'ausente' },
]) {
  assert.throws(() => run(binary, bad));
  assert.deepEqual(binary.request('state'), secondMerger);
}
for (const patch of [{ disk: -1 }, { stream: 20 }, { since: 1 }, { source: 'a'.repeat(41) }]) {
  const invalid = structuredClone(secondMerger);
  Object.assign(center(invalid).accretion, patch);
  assert.throws(() => binary.request('load', invalid));
  assert.deepEqual(binary.request('state'), secondMerger);
}
const invalid = structuredClone(secondMerger);
invalid.stellar_experiment.blackHole.outcome = 'escape';
assert.throws(() => binary.request('load', invalid));
assert.deepEqual(binary.request('state'), secondMerger);

// Em órbita livre, o contato varrido precisa formar um disco sem somar volumes.
const falling = new Simulation();
const base = falling.request('stellar', hole);
const earth = base.bodies.find((b) => b.name === 'Terra');
const primary = center(base);
const { thresholdKm } = encounterLimits(primary, earth);
earth.position = [(thresholdKm * 1.01) / KM_PER_AU, 0, 0];
earth.velocity = [-0.3, 0, 0];
primary.position = [0, 0, 0];
primary.velocity = [0, 0, 0];
falling.request('load', { ...base, bodies: [primary, earth] });
const contact = falling.request('lab-step', { days: 0.01 });
assert.equal(contact.bodies.length, 1);
assert.equal(center(contact).accretion.source, earth.name);
near(center(contact).mass, 1 + earth.mass);
assert(center(contact).radius < 3);
assert.deepEqual(inventory(falling.request('load', contact)), inventory(contact));
// Terra a 0,04 UA de um buraco negro de 500 massas solares.
const {
  planetaryFeeding,
  advanceStellarFeeding,
} = require('../src/domain/stars/stellar-feeding.js');
const { streamOrbit } = require('../src/domain/stars/stream-orbit.js');
const { drawFeeding } = require('../src/ui/app/feeding-view.js');
const pair = new Simulation();
const start = pair.request('stellar', { ...hole, mass: 500 });
const receiver = center(start);
const donor = start.bodies.find((b) => b.name === 'Terra');
receiver.position = [0, 0, 0];
receiver.velocity = [0, 0, 0];
donor.position = [0.04, 0, 0];
donor.velocity = [0, 0, 0];
start.bodies = [receiver, donor];
const flows = planetaryFeeding(start.bodies);
assert.equal(flows.length, 1);
assert.equal(planetaryFeeding([receiver, { ...donor, position: [0.06, 0, 0] }]).length, 0);
const radialPath = streamOrbit(flows[0]);
assert(radialPath.every(({ position: [x, y, z] }) => x > 0 && y === 0 && z === 0));
assert(radialPath.at(-1).radius < 0.001);
const orbitalSpeed = Math.sqrt((G * receiver.mass) / 0.04);
donor.velocity[1] = orbitalSpeed;
const prograde = streamOrbit(flows[0]);
assert(prograde.some((p) => p.position[0] < 0));
assert(prograde.at(-1).radius < 0.1);
assert(streamOrbit(flows[0], true)[1].position[1] < 0);
donor.velocity[1] *= -1;
const retrograde = streamOrbit(flows[0]);
prograde.forEach((point, i) => near(point.position[1], -retrograde[i].position[1]));
donor.velocity[1] = 2 * orbitalSpeed;
assert(streamOrbit(flows[0]).at(-1).radius > 2);
donor.velocity[1] = orbitalSpeed;
const project = ([x, y]) => ({ x: x * 5000, y: y * 5000 });
function frame(time) {
  const particles = [];
  const ctx = {
    save() {},
    restore() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    fill() {},
    arc(x, y) {
      assert(Number.isFinite(x + y));
      particles.push([x, y]);
    },
  };
  drawFeeding(
    ctx,
    start.bodies.map((body) => ({ body, projection: project(body.position), radius: 6 })),
    flows,
    time,
    project,
  );
  return particles;
}
assert(frame(0).length > 300);
assert.deepEqual(frame(0), frame(0));
assert.notDeepEqual(frame(0), frame(0.001));
const isolated = structuredClone(start.bodies);
advanceStellarFeeding(isolated, 0.01, 0.01, false);
assert.deepEqual(isolated, structuredClone(start.bodies));
const tinyMoon = { ...isolated[1], kind: 'moon', mass: 1e-15, radius: 5 };
advanceStellarFeeding([isolated[0], tinyMoon], 0.01, 0.01);
assert.equal(isolated[0].accretion, undefined);
const momentum = (bodies) => bodies.reduce((total, b) => total + b.velocity[1] * b.mass, 0);
const transfer = structuredClone(start.bodies);
advanceStellarFeeding(transfer, 0.01, 0.01);
near(momentum(transfer), momentum(start.bodies), 1e-18);
pair.request('load', start);
const after = pair.request('lab-step', { days: 0.01 });
const planet = after.bodies.find((b) => b.id === donor.id);
assert(planet.mass < donor.mass);
assert(planet.radius < donor.radius);
assert(inventory(after).disk > 0);
near(center(after).mass + planet.mass, receiver.mass + donor.mass);
assert.deepEqual(inventory(pair.request('load', after)), inventory(after));

console.log(
  'Buracos negros OK — marés, passagens, captura progressiva, disco, fusão, reabertura e desfazer.',
);

const { sceneFlows, feedingFrame } = require('../src/ui/app/feeding-scene.js');
const example = require('../data/terra-buraco-negro.json');
const live = pair.request('load', example);
const [flow] = sceneFlows(live);
const [labFlow] = sceneFlows(live, [center(live)]);
assert.deepEqual(streamOrbit(flow), streamOrbit(labFlow));
const frameView = feedingFrame(
  [flow],
  { sx: 400, sy: 300, focal: 650 },
  { yaw: 0, pitch: 1, roll: 0 },
  { width: 800, height: 600 },
);
assert.equal(frameView.bodies.length, 2);
assert(frameView.project(flow.donor.position).x > 500);
pair.request('lab-step', { days: 0.6 });
const broken = pair.request('lab-step', { days: 0.42 });
assert.equal(broken.bodies.length, 1);
const [tail] = sceneFlows(broken);
assert(tail.age > 0 && tail.age < 1);
assert.equal(sceneFlows(pair.request('load', broken))[0].age, tail.age);
assert.equal(sceneFlows({ ...broken, time: 2 }).length, 0);
assert(inventory(broken).disk > 0);
