const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const env = { window: {}, performance: { now: () => 0 } };
vm.createContext(env);
for (const name of [
  'initial-state',
  'lab-profiles',
  'lab',
  'collisions',
  'local-engine',
  'planet-renderer',
  'impact-comparison',
])
  vm.runInContext(fs.readFileSync('static/' + name + '.js', 'utf8'), env);
const {
  OrbitaImpactComparison: study,
  OrbitaPlanetRenderer: R,
  OrbitaCollisions: C,
  OrbitaLocalSimulation: Sim,
} = env.window;
const initial = JSON.stringify(env.window.ORBITA_INITIAL),
  distance = (a, b) => Math.hypot(...a.map((v, k) => v - b[k]));
for (const planetary of [false, true]) {
  const front = study.encounter(planetary, 0),
    grazing = study.encounter(planetary, 65);
  assert.equal(front.effect.giant, planetary);
  assert(front.effect.obliquity < 1e-6);
  assert(Math.abs(grazing.effect.obliquity - Math.sin((65 * Math.PI) / 180)) < 1e-5);
  assert(Math.abs(front.event.speed_kms - grazing.event.speed_kms) < 0.001);
  assert(distance(front.event.normal, grazing.event.normal) < 1e-8);
  assert(distance(front.path.at(-1), grazing.path.at(-1)) > 0.2);
  for (const shot of [front, grazing]) {
    assert.equal(R.impactAge(shot.effect, 0), 0);
    const diskMass = shot.event.ejected_mass_solar;
    assert(Math.abs(shot.before.mass + shot.source.mass - shot.after.mass - diskMass) < 1e-18);
    assert(
      Math.abs(Math.hypot(...shot.path[0]) - (1 + shot.source.radius / shot.before.radius)) < 1e-8,
    );
    assert.deepEqual(
      C.validate({ events: [shot.event] }).events[0].incoming_kms,
      shot.event.incoming_kms,
    );
  }
  if (planetary) {
    const frontal = R.mergingFrame(front.effect, front.after, 300),
      oblique = R.mergingFrame(grazing.effect, grazing.after, 300);
    assert(frontal.pulse > oblique.pulse && oblique.pulse > 0);
    assert(frontal.shape[1] < 1e-6 && oblique.shape[1] > 0);
    assert(R.impactStrain(grazing.effect, 1) < R.impactStrain(front.effect, 1));
    assert.equal(front.event.ejecta_budget.orbit.mass, 0);
    assert(grazing.event.ejecta_budget.orbit.mass > 0);
    const arm = study.encounter(true, 25);
    assert(
      front.effect.armPaths.every((path) => path.kind === 'escape' || path.kind === 'fallback'),
      'Frontal ejection follows recorded streams without an orbital arm',
    );
    const orbit = arm.effect.armPaths.find((p) => p.kind === 'orbit');
    assert(orbit && orbit.points.every((q) => q.every(Number.isFinite)));
    assert(distance(orbit.points[0], arm.effect.point) < 0.03);
    assert(
      orbit.points.some((q) => q.reduce((n, v, k) => n + v * arm.effect.point[k], 0) < 0),
      'Bound arm curves around the host in the contact frame',
    );
  } else {
    assert(
      distance(
        R.ejectaPosition(front.effect, 1, 6).position,
        R.ejectaPosition(grazing.effect, 1, 6).position,
      ) > 0.03,
    );
  }
}
assert.equal(JSON.stringify(env.window.ORBITA_INITIAL), initial);
const sim = new Sim(),
  earth = sim.state.bodies.find((b) => b.name === 'Terra'),
  moon = sim.state.bodies.find((b) => b.name === 'Lua');
sim.request('collision-launch', { target: earth.id, source: moon.id, angle: 25, speed: 12 });
sim.advance(0.05);
const snapshot = sim.request('state'),
  velocity = snapshot.events[0].incoming_kms,
  drift = earth.environment.craters.at(-1).downrange;
sim.request('load', snapshot);
assert.deepEqual(sim.state.events[0].incoming_kms, velocity);
assert.deepEqual(
  sim.state.bodies.find((b) => b.id === earth.id).environment.craters.at(-1).downrange,
  drift,
);
const invalid = JSON.parse(JSON.stringify(snapshot));
invalid.events[0].incoming_kms = [1, 2];
assert.throws(() => sim.request('load', invalid));
for (const change of [
  (r) => (r.target.radius_km = -1),
  (r) => (r.projectile.mass_solar = null),
  (r) => (r.material = 'invalid'),
]) {
  const bad = JSON.parse(JSON.stringify(snapshot));
  change(bad.events[0].pre_contact);
  assert.throws(() => sim.request('load', bad));
}
delete snapshot.events[0].pre_contact;
delete snapshot.events[0].incoming_kms;
for (const b of snapshot.bodies) {
  for (const c of b.environment?.craters || []) delete c.downrange;
  if (b.debris) delete b.debris.obliquity;
}
sim.request('load', snapshot);
// Strike two sites from opposite local east/west directions on a rotating Earth.
const pair = new Sim(),
  target = pair.state.bodies.find((b) => b.name === 'Terra');
pair.state.bodies = [target];
target.position = [0, 0, 0];
target.velocity = [0, 0, 0];
const expectedScars = [],
  AU = 149597870.7;
for (const [lat, lon, sign, material] of [
  [0, -140, 1, 'water'],
  [50, 80, -1, 'rock'],
]) {
  pair.advance(0.17);
  const local = (latitude, longitude) =>
    env.window.OrbitaLab.surfaceNormal(target, latitude, longitude, 0);
  const center = R.worldToSurface(target, local(lat, lon), 0);
  const east = R.worldToSurface(target, local(0, lon + 90), 0);
  const normal = R.surfaceToWorld(target, center, pair.state.time);
  const tangent = R.surfaceToWorld(target, east, pair.state.time);
  const mass = 1e-18,
    radius = 1,
    composition = { water: 20, rock: 75, metal: 5 };
  const previousMass = target.mass,
    previousRadius = target.radius;
  pair.state.bodies.push({
    id: 'test-' + sign,
    name: 'Meteoro',
    kind: 'asteroid',
    mass,
    radius,
    composition,
    color: '#cccccc',
    position: normal.map(
      (n, k) => target.position[k] + (n * (previousRadius + radius) * 0.999999) / AU,
    ),
    velocity: normal.map((n, k) => target.velocity[k] + (-n + sign * tangent[k]) * 0.01),
  });
  pair.advance(1e-7);
  const event = pair.state.events.at(-1),
    record = event.pre_contact;
  assert.equal(record.target.mass_solar, previousMass);
  assert.equal(record.target.radius_km, previousRadius);
  assert.equal(record.projectile.mass_solar, mass);
  assert.equal(record.projectile.radius_km, radius);
  assert.equal(record.material, material);
  assert.deepEqual({ ...record.projectile.composition }, composition);
  expectedScars.push({ center, drift: east.map((v) => (sign * v) / Math.sqrt(2)) });
}
pair.advance(0.23);
const reopened = new Sim();
reopened.request('load', JSON.parse(JSON.stringify(pair.request('state'))));
const rotated = reopened.state.bodies.find((b) => b.id === target.id);
assert.deepEqual(
  structuredClone(reopened.state.events.map((e) => e.pre_contact)),
  structuredClone(pair.state.events.map((e) => e.pre_contact)),
);
assert.equal(rotated.environment.craters.length, 2);
for (const [i, scar] of rotated.environment.craters.entries()) {
  for (const [field, expected] of [
    ['normal', expectedScars[i].center],
    ['downrange', expectedScars[i].drift],
  ]) {
    const actual = R.worldToSurface(rotated, scar[field], scar.time);
    assert(distance(actual, expected) < 1e-5);
    const now = reopened.state.time;
    assert(
      distance(R.surfaceToWorld(rotated, actual, now), R.surfaceToWorld(rotated, expected, now)) <
        1e-5,
    );
    assert(distance(R.surfaceToWorld(rotated, actual, now), scar[field]) > 0.1);
  }
}
console.log(
  'Impact comparison OK: four isolated encounters, equal contact point/speed, radial and grazing flight, deposition, mass and legacy saves.',
);

// The normalized force is the near/far acceleration difference in units of g.
{
  const { before: earth, source: moon } = study.encounter(true, 0),
    settings = R.tideSettings;
  const sample = (body, other, d, params) => R.tidalResponse(body, other, [d, 0, 0], params);
  const onset = 3 * earth.radius,
    contact = earth.radius + moon.radius;
  assert.equal(sample(moon, earth, onset), null);
  assert.equal(sample(moon, earth, contact), null);
  assert(sample(moon, earth, onset - 0.001).stress < 1e-10);
  let previous = 0;
  for (let d = onset - 1; d > contact; d -= 100) {
    const t = sample(moon, earth, d);
    assert(t.stress > previous && t.stretch < settings.maxStretch);
    previous = t.stress;
  }
  const d = contact + 1,
    t = sample(moon, earth, d);
  const difference =
    (earth.mass / moon.mass) *
    moon.radius ** 2 *
    (1 / (d - moon.radius) ** 2 - 1 / (d + moon.radius) ** 2);
  assert(Math.abs(t.stress - difference / (1 + difference)) < 1e-12);
  assert(t.shedding > 0 && t.stretch > sample(earth, moon, d).stretch);
  assert(sample(moon, earth, d, { ...settings, rigidity: 2 }).stretch < t.stretch);
  assert.equal(sample(moon, earth, d, { ...settings, maxStretch: 0 }).stretch, 0);
  assert.equal(sample(moon, earth, 2.6 * earth.radius, { ...settings, startRadii: 2.5 }), null);
  assert.deepEqual(Array.from(sample(earth, moon, -d).axis), [-1, 0, 0]);
  assert.equal(sample(earth, study.encounter(false, 0).source, d), null);
}

// Incoming worlds retain their exposure through pause and a saved scenario.
{
  const sim = new Sim(),
    earth = sim.state.bodies.find((b) => b.name === 'Terra'),
    moon = sim.state.bodies.find((b) => b.name === 'Lua');
  sim.launchCollision({ target: earth.id, source: moon.id, angle: 0, speed: 12 });
  sim.advance(90 / 86400);
  const saved = sim.request('control', { paused: true });
  const restored = new Sim();
  restored.load(saved);
  const lunarHeat = (state) => state.bodies.find((b) => b.id === moon.id).tidal_heating.heat;
  assert(earth.tidal_heating.heat > 0 && moon.tidal_heating.heat > earth.tidal_heating.heat);
  assert.equal(lunarHeat(restored.request('state')), lunarHeat(saved));
  sim.advance(20 / 86400);
  restored.advance(20 / 86400);
  assert.equal(lunarHeat(restored.state), lunarHeat(sim.state));
  const partitioned = new Sim();
  partitioned.load(saved);
  for (let i = 0; i < 20; i++) partitioned.advance(1 / 86400);
  assert(Math.abs(lunarHeat(partitioned.state) - lunarHeat(sim.state)) < 0.002);
  sim.advance(0.05);
  assert(sim.state.events.length > 0);
  assert.equal(earth.tidal_heating, undefined);
  const shot = study.encounter(true, 0);
  const at = (index) => study.approachFrame(shot, index);
  assert.equal(at(32).sourceTide.heat, 0);
  const early = at(21.5);
  assert(at(2).targetTide.heat > early.targetTide.heat);
  assert.deepEqual(at(21.5), early);
}
