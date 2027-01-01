const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { G, DAYS_PER_JULIAN_YEAR } = require('../src/core/physics/units.js');
const { cross } = require('../src/core/math/vectors.js');
const { closestBinary } = require('../src/domain/stars/binary.js');
const {
  binaryMembers,
  stellarSystem,
  predictBinary,
  orbitalReference,
} = require('../src/domain/stars/stellar-pair.js');
const { irradiance } = require('../src/domain/stars/model.js');
const { binaryTracks, componentLabel } = require('../src/ui/app/binary-view.js');
const { separateStellarMarkers } = require('../src/ui/app/apparent-size.js');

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
const copy = (value) => JSON.parse(JSON.stringify(value));
const systemOf = (state) => stellarSystem(state.bodies);
const bodyNamed = (state, name) => state.bodies.find((body) => body.name === name);
const vectors = (bodies) =>
  copy(bodies.map(({ id, mass, position, velocity }) => [id, mass, position, velocity]));
const offset = (a, b) => a.map((x, i) => x - b[i]);
function near(actual, expected, tolerance = 1e-10) {
  assert(Math.abs(actual - expected) <= tolerance, actual + ' ≠ ' + expected);
}
function nearVector(actual, expected, tolerance) {
  actual.forEach((value, i) => near(value, expected[i], tolerance));
}
function reopen(snapshot) {
  const sim = new Simulation();
  sim.request('load', copy(snapshot));
  return sim;
}
function companion(index) {
  const model = presets.outer[index - 1];
  return {
    name: model?.name ?? 'Companheira',
    ...presets.profiles[model?.profile ?? 0],
    separationAu: presets.separationAu * presets.separationFactor ** index,
    speedRatio: 1,
    phaseDegrees: model?.phaseDegrees ?? presets.phaseDegrees,
  };
}
const solar = new Simulation();
const original = solar.request('control', { paused: true, speed: 7 });
const sun = { ...bodyNamed(original, 'Sol'), position: [1, 2, 3], velocity: [0.01, 0.02, -0.01] };
const onlySun = { ...original, bodies: [sun] };

// Construir de dentro para fora sem deslocar o baricentro nem deformar as
// órbitas já existentes. Toda a prévia deve poder ser descartada.
const isolated = reopen(onlySun);
const binary = isolated.request('stellar-binary', companion(0));
assert.equal(binaryMembers(binary.bodies).length, 2);
const preview = predictBinary(binary.bodies, companion(1));
assert.deepEqual(isolated.request('state'), binary);
assert.equal(preview.stars.length, 3);
nearVector(preview.center.position, sun.position);
nearVector(preview.center.velocity, sun.velocity);
nearVector(preview.inner.relative, systemOf(binary).inner.relative);
nearVector(preview.inner.separation, systemOf(binary).inner.separation);
near(preview.distanceAu, 0.6);
near(preview.speed, Math.sqrt((G * 2.6) / 0.6));
near(preview.periodDays, 2 * Math.PI * Math.sqrt(0.6 ** 3 / (G * 2.6)));
for (const invalid of [
  { name: 'companheira' },
  { mass: 599 },
  { radius: -1 },
  { speedRatio: 0 },
  { phaseDegrees: NaN },
  { separationAu: 0.075, phaseDegrees: -15 }, // B
  { separationAu: 0.045, phaseDegrees: 165 }, // A
])
  assert.throws(() => isolated.request('stellar-binary', { ...companion(1), ...invalid }));
assert.deepEqual(isolated.request('state'), binary);
const triple = isolated.request('stellar-binary', companion(1));
assert.deepEqual(vectors(triple.bodies), vectors(preview.stars));
assert.equal(binaryMembers(triple.bodies), null);
const group = systemOf(triple);
assert.equal(orbitalReference(group, group.stars[2]), group.stars[2]);
assert.equal(
  orbitalReference(group, {
    position: group.inner.center.position.map((x, k) => x + (k === 2 ? 0.15 : 0)),
  }),
  group.inner.center,
);
assert.equal(orbitalReference(group, { position: [10, 20, 30] }), group.center);
const quadruple = isolated.request('stellar-binary', companion(2));
const initial = systemOf(quadruple);
assert.equal(initial.orbits.length, 3);
near(initial.center.mass, 3.2);
nearVector(initial.center.position, sun.position);
nearVector(initial.center.velocity, sun.velocity);
for (const [i, orbit] of group.orbits.entries()) {
  nearVector(initial.orbits[i].relative, orbit.relative);
  nearVector(initial.orbits[i].separation, orbit.separation);
}
const tracks = initial.orbits.flatMap(binaryTracks);
assert.equal(tracks.length, 6);
assert.equal(tracks.filter((track) => track.group).length, 2);
for (const track of tracks) for (const point of track.points) assert(point.every(Number.isFinite));
assert.equal(componentLabel(26), 'AA');
const markers = initial.stars.map((body, i) => ({
  body,
  projection: { x: 100 + i * 10, y: 150, scale: 100 },
  radius: 20,
}));
separateStellarMarkers(markers);
assert(markers.every((item) => item.radius < 5 && item.hitLimit === 5));

// Comparar os vetores de cada componente com uma soma newtoniana independente.
// Omitir uma estrela ou contabilizar o par kepleriano duas vezes quebra o teste.
function acceleration(stars, target) {
  const result = [0, 0, 0];
  for (const star of stars) {
    if (target === star) continue;
    const delta = offset(star.position, target.position);
    const gravity = (G * star.mass) / Math.hypot(...delta) ** 3;
    for (let k = 0; k < 3; k++) result[k] += gravity * delta[k];
  }
  return result;
}
function checkForces(snapshot) {
  const sim = reopen(snapshot);
  const start = systemOf(snapshot).stars;
  const dt = 1e-4;
  near(sim.advance(dt), dt);
  const end = systemOf(sim.state).stars;
  for (let i = 0; i < start.length; i++) {
    const before = acceleration(start, start[i]);
    const after = acceleration(end, end[i]);
    const measured = offset(end[i].velocity, start[i].velocity).map((v) => v / dt);
    nearVector(
      measured,
      before.map((a, k) => (a + after[k]) / 2),
      2e-10,
    );
  }
}
checkForces(triple);
checkForces(quadruple);
const reversed = copy(quadruple);
reversed.bodies.reverse();
assert.deepEqual(vectors(systemOf(reversed).stars), vectors(initial.stars));
assert.deepEqual(
  closestBinary(reversed.bodies).map((star) => star.id),
  ['stellar-companion-1', 'sun'],
);
checkForces(reversed);
const changedPair = copy(triple);
changedPair.bodies[2].position = changedPair.bodies[1].position.map(
  (x, k) => x + [0.04, 0.02, 0.03][k],
);
assert.deepEqual(closestBinary(changedPair.bodies), changedPair.bodies.slice(1));
checkForces(changedPair);
function angularMomentum(stars) {
  return stars.reduce(
    (total, star) => {
      const local = cross(star.position, star.velocity);
      return total.map((x, k) => x + star.mass * local[k]);
    },
    [0, 0, 0],
  );
}
const duration = group.orbits[1].periodDays;
for (const start of [triple, quadruple, reversed]) {
  const sim = reopen(start);
  const advanced = sim.request('lab-step', { days: duration });
  near(advanced.time - start.time, duration);
  const final = systemOf(advanced);
  assert.equal(advanced.collision_count, 0);
  nearVector(final.center.velocity, sun.velocity);
  nearVector(
    final.center.position,
    sun.position.map((x, k) => x + duration * sun.velocity[k]),
  );
  nearVector(angularMomentum(advanced.bodies), angularMomentum(start.bodies));
  assert(advanced.energy_error < 1e-5, advanced.energy_error);
  // A órbita interna começava circular. A perturbação muda sua separação.
  assert(Math.abs(final.inner.distanceAu - group.inner.distanceAu) > 1e-4);
}

// A transferência para o novo referencial não move os mundos nem apaga
// a energia que as estrelas anteriores já entregaram.
solar.request('stellar-binary', companion(0));
const measuredPair = solar.request('lab-step', { days: 1 });
const three = solar.request('stellar-binary', companion(1));
const four = solar.request('stellar-binary', companion(2));
const planetsAndMoons = (snapshot) => vectors(snapshot.bodies.filter((b) => b.kind !== 'star'));
assert.deepEqual(planetsAndMoons(four), planetsAndMoons(measuredPair));
for (const name of ['Terra', 'Lua', 'Júpiter']) {
  const old = bodyNamed(measuredPair, name).environment.stellar_exposure;
  for (const snapshot of [three, four]) {
    const world = bodyNamed(snapshot, name);
    const stars = systemOf(snapshot).stars;
    const reading = lab.stellarReading(world, snapshot);
    assert.equal(reading.rows.length, stars.length);
    near(
      reading.total,
      stars.reduce((sum, star) => sum + irradiance(star, world), 0),
    );
    assert.deepEqual(world.environment.stellar_exposure.sources.slice(0, 2), old.sources);
    assert(reading.rows.slice(2).every((row) => row.energy_j_m2 === 0 && row.flux > 0));
  }
}
assert.equal(lab.stellarReading(bodyNamed(three, 'Terra'), three).orbitalReference, 'baricentro');
const advanced = solar.request('lab-step', { days: 1 });
const exposure = bodyNamed(advanced, 'Terra').environment.stellar_exposure;
assert(exposure.sources.length === 4 && exposure.sources.every((entry) => entry.energy_j_m2 > 0));
assert.deepEqual(vectors(reopen(advanced).state.bodies), vectors(advanced.bodies));
// Trocar a estrela mais recente sem avançar o relógio não pode creditar
// a ela a energia já emitida pela antecessora.
const exchange = reopen(advanced);
exchange.request('remove', { id: exposure.sources.at(-1).id });
const replacedSource = exchange.request('stellar-binary', { ...companion(2), name: 'Outra' });
const nextExposure = bodyNamed(replacedSource, 'Terra').environment.stellar_exposure;
assert.equal(nextExposure.sources.at(-1).energy_j_m2, 0);
assert.equal(nextExposure.past_j_m2, exposure.sources.at(-1).energy_j_m2);
const collision = solar.request('stellar-binary-impact');
assert.equal(collision.events.at(-1).removed, systemOf(advanced).stars[1].id);
assert.equal(systemOf(collision).stars.length, 3);
assert.deepEqual(
  vectors(systemOf(collision).stars).map((row) => row[0]),
  ['sun', 'stellar-companion-2', 'stellar-companion-3'],
);
const reopened = reopen(collision);
const restored = reopened.request('stellar-undo');
assert.deepEqual(vectors(restored.bodies), vectors(advanced.bodies));
assert.deepEqual(bodyNamed(restored, 'Terra').environment.stellar_exposure, exposure);
for (const key of ['time', 'paused', 'speed', 'events', 'epoch'])
  assert.deepEqual(restored[key], advanced[key]);
const undone = reopened.request('stellar-undo');
assert.deepEqual(vectors(undone.bodies), vectors(original.bodies));
assert.equal(undone.time, original.time);
assert.equal(undone.stellar_experiment, null);

for (const invalid of [
  { binary_companion: false },
  { kind: 'planet' },
  { parent: 'sun' },
  { catalog: true },
  { mass: 0 },
  { id: 'stellar-companion-1' },
]) {
  const broken = copy(three);
  Object.assign(broken.bodies.at(-1), invalid);
  assert.throws(() => reopen(broken));
}
const unmarked = copy(binary);
delete unmarked.bodies[1].binary_companion;
assert.equal(systemOf(unmarked), null);
assert.throws(() => reopen(unmarked).request('stellar-binary', companion(1)), /fora do grupo/);
const fewer = reopen(quadruple);
fewer.request('remove', { id: 'stellar-companion-1' });
const replaced = fewer.request('stellar-binary', {
  ...companion(2),
  name: 'Nova',
  separationAu: 12,
});
assert.equal(systemOf(replaced).stars.at(-1).id, 'stellar-companion-4');
const full = copy(triple);
while (full.bodies.length < 60) {
  const id = 'test-' + full.bodies.length;
  full.bodies.push({ ...sun, id, name: id, kind: 'asteroid', mass: 0 });
}
assert.throws(() => reopen(full).request('stellar-binary', companion(2)), /espaço/);

// Saltos longos preservam cada órbita relativa da aproximação de Jacobi.
// Conferir inclusive a volta da primária, que recebe o recuo de todos os níveis.
const jumped = reopen(reversed).request('time-jump', { years: 1 });
const later = systemOf(jumped);
near(jumped.time, reversed.time + DAYS_PER_JULIAN_YEAR);
nearVector(
  later.center.position,
  sun.position.map((x, k) => x + DAYS_PER_JULIAN_YEAR * sun.velocity[k]),
);
nearVector(later.center.velocity, sun.velocity);
for (const [index, orbit] of initial.orbits.entries()) {
  const angle = (2 * Math.PI * DAYS_PER_JULIAN_YEAR) / orbit.periodDays;
  const [x, y, z] = orbit.separation;
  nearVector(
    later.orbits[index].separation,
    [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle), z],
    1e-8,
  );
}

async function checkJump(snapshot, worldName) {
  const data = { years: 1 };
  const count = systemOf(snapshot).stars.length;
  const direct = reopen(snapshot).request('time-jump', data);
  const energy = (state) => copy(bodyNamed(state, worldName).environment.stellar_exposure);
  const measured = energy(direct);
  assert.equal(measured.sources.length, count);
  assert(measured.sources.every((source) => source.energy_j_m2 > 0));
  assert.deepEqual(vectors(reopen(direct).state.bodies), vectors(direct.bodies));
  const replay = reopen(snapshot);
  let frames = 0;
  const result = await replay.replayYears('time-jump', data, async ({ state }) => {
    assert.equal(systemOf(state).stars.length, count);
    frames++;
  });
  assert.equal(frames, 100);
  let message;
  const worker = {
    performance: context.performance,
    postMessage: (value) => {
      message = value;
    },
  };
  worker.self = worker;
  vm.runInNewContext(context.window.ORBITA_TIME_WORKER, worker);
  await worker.onmessage({ data: { path: 'time-jump', state: copy(snapshot), data } });
  assert(!message.error, message.error);
  for (const other of [result, message.state]) {
    assert.deepEqual(vectors(other.bodies), vectors(direct.bodies));
    assert.deepEqual(energy(other), measured);
    for (const key of ['time', 'speed', 'paused']) assert.equal(other[key], direct[key]);
  }
}
module.exports = (async () => {
  await checkJump(four, 'Terra');
  const sim = reopen(OrbitaExoplanets.create('simbad-proxima-centauri', original.epoch));
  const start = sim.request('control', { paused: true, speed: 2 });
  for (const [index, distance] of [0.008, 0.04].entries()) {
    sim.request('stellar-binary', {
      ...companion(index),
      ...presets.profiles[1],
      separationAu: distance,
    });
  }
  const nearby = sim.request('lab-step', { days: 0.1 });
  assert.equal(systemOf(nearby).stars.length, 3);
  assert.equal(nearby.paused, true);
  near(nearby.time, start.time + 0.1);
  await checkJump(nearby, 'Proxima Centauri b');
  const merged = sim.request('stellar-binary-impact');
  assert.equal(systemOf(merged).stars.length, 2);
  const saved = reopen(merged);
  const prior = saved.request('stellar-undo');
  assert.deepEqual(vectors(prior.bodies), vectors(nearby.bodies));
  assert.equal(prior.time, nearby.time);
  const undo = saved.request('stellar-undo');
  assert.deepEqual(vectors(undo.bodies), vectors(start.bodies));
  assert.equal(undo.time, start.time);
  console.log(
    'Sistemas múltiplos OK — forças mútuas, órbitas, luz, arquivo, colisão, desfazer e saltos nas duas vizinhanças.',
  );
})();
