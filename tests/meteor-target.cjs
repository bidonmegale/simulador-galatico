const assert = require('node:assert/strict'),
  fs = require('fs'),
  vm = require('vm');
const { showsOrbitalTrack } = require('../src/ui/app/scene.js');
assert(showsOrbitalTrack({ id: 'ceres', kind: 'asteroid' }));
const env = { window: {}, performance: { now: () => 0 } };
vm.createContext(env);
for (const name of [
  'initial-state',
  'lab-profiles',
  'lab',
  'collisions',
  'local-engine',
  'planet-renderer',
])
  vm.runInContext(fs.readFileSync(`static/${name}.js`, 'utf8'), env);
const R = env.window.OrbitaPlanetRenderer,
  M = env.window.OrbitaLab,
  engine = new env.window.OrbitaLocalSimulation();
const cases = [
  ['Terra', -23.5, -46.6],
  ['Terra', 70, 170],
  ['Marte', -45, 40],
  ['Júpiter', 25, -80],
  ['Urano', 60, 80],
];
for (const [name, latitude, longitude] of cases) {
  engine.request('reset');
  let body = engine.state.bodies.find((b) => b.name === name);
  const lat = (latitude * Math.PI) / 180,
    lon = (longitude * Math.PI) / 180,
    normal = [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
  for (const time of [0, 0.1, 37.25]) {
    const world = R.surfaceToWorld(body, normal, time),
      physical = M.surfaceNormal(body, latitude, longitude, time);
    assert(world.every((v, k) => Math.abs(v - physical[k]) < 1e-10));
    const coords = R.surfaceCoordinates(body, world, time);
    assert(Math.abs(coords.latitude - latitude) < 1e-10);
    assert(Math.abs(coords.longitude - longitude) < 1e-10);
  }
  const options = { time: 12.5, yaw: 0.8, pitch: 0.3 };
  for (let j = 0; j < 40; j++) {
    const x = Math.sin(j * 0.7) * 0.6,
      y = Math.cos(j * 1.3) * 0.6,
      coords = R.pickSurface(body, x, y, options),
      point = R.surfaceProjection(body, coords.latitude, coords.longitude, options);
    assert(Math.abs(point[0] - x) < 1e-10);
    assert(Math.abs(point[1] - y) < 1e-10);
    assert(point[2] > 0);
  }
  assert.equal(R.pickSurface(body, 1, 1, options), null);
  engine.request('lab-action', {
    target: body.id,
    action: 'meteor',
    diameter_km: 10,
    density: 3000,
    speed_kms: 20,
    latitude_deg: latitude,
    longitude_deg: longitude,
  });
  const projectile = engine.state.bodies.at(-1),
    saved = engine.request('state');
  engine.request('load', saved);
  assert(engine.state.bodies.some((b) => b.id === projectile.id));
  assert.equal(showsOrbitalTrack(engine.state.bodies.find((b) => b.id === projectile.id)), false);
  assert(showsOrbitalTrack(body));
  engine.advance(0.5);
  body = engine.state.bodies.find((b) => b.name === name);
  const event = engine.state.events.find((e) => e.survivor === body.id),
    expected = M.surfaceNormal(body, latitude, longitude, event.time);
  const error =
    (Math.acos(
      Math.max(
        -1,
        Math.min(
          1,
          expected.reduce((sum, v, k) => sum + v * event.normal[k], 0),
        ),
      ),
    ) *
      180) /
    Math.PI;
  assert(error < 0.1, `${name} error ${error}°`);
}
engine.request('reset');
const earth = engine.state.bodies.find((b) => b.name === 'Terra'),
  before = JSON.stringify(engine.state);
for (const coords of [
  { latitude_deg: 91, longitude_deg: 0 },
  { latitude_deg: 0, longitude_deg: -181 },
  { latitude_deg: 20 },
  { latitude_deg: NaN, longitude_deg: 0 },
]) {
  assert.throws(() =>
    engine.request('lab-action', {
      target: earth.id,
      action: 'meteor',
      diameter_km: 10,
      density: 3000,
      speed_kms: 20,
      ...coords,
    }),
  );
  assert.equal(JSON.stringify(engine.state), before);
}
console.log(
  'Meteor targeting OK: globe picking roundtrips, renderer/physics orientation parity, five targeted collisions within 0.1°, save/load and atomic validation.',
);

// A catalogue moon must keep its spin when an experiment promotes it to N-body.
// Previously the renderer used its orbital period while targeting assumed 27 days,
// then promotion deleted the only record of that original period.
let moonError = 0;
for (const name of ['Io', 'Europa', 'Titan', 'Triton', 'Phobos', 'Lua']) {
  engine.request('reset');
  engine.state.time = 20;
  engine.updateCatalog();
  let moon = engine.state.bodies.find((b) => b.name === name);
  const period = M.rotationProfile(moon).period,
    latitude = 25,
    longitude = -55,
    time = 37.25;
  const local = [
    Math.cos((latitude * Math.PI) / 180) * Math.cos((longitude * Math.PI) / 180),
    Math.cos((latitude * Math.PI) / 180) * Math.sin((longitude * Math.PI) / 180),
    Math.sin((latitude * Math.PI) / 180),
  ];
  const check = (body) => {
    assert.equal(M.rotationProfile(body).period, period);
    assert.equal(R.profile(body).period, period);
    const visual = R.surfaceToWorld(body, local, time),
      physical = M.surfaceNormal(body, latitude, longitude, time);
    assert(
      visual.every((v, k) => Math.abs(v - physical[k]) < 1e-10),
      name + ' visual/physical spin mismatch',
    );
  };
  check(moon);
  engine.request('lab-action', {
    target: moon.id,
    action: 'meteor',
    diameter_km: name === 'Phobos' ? 0.1 : 1,
    density: 3000,
    speed_kms: 20,
    latitude_deg: latitude,
    longitude_deg: longitude,
  });
  moon = engine.state.bodies.find((b) => b.name === name);
  assert(!moon.catalog && !moon.kepler);
  assert.equal(moon.rotation_period_days, period);
  check(moon);
  engine.request('load', engine.request('state'));
  moon = engine.state.bodies.find((b) => b.name === name);
  check(moon);
  const snapshot = engine.request('state'),
    invalid = JSON.parse(JSON.stringify(snapshot));
  invalid.bodies.find((b) => b.id === moon.id).rotation_period_days = 0;
  assert.throws(() => engine.request('load', invalid));
  assert.equal(JSON.stringify(engine.request('state')), JSON.stringify(snapshot));
  engine.advance(0.5);
  moon = engine.state.bodies.find((b) => b.name === name);
  const event = engine.state.events.find((e) => e.survivor === moon.id);
  assert(event, name + ' meteor missed the moon');
  const expected = M.surfaceNormal(moon, latitude, longitude, event.time);
  const error =
    (Math.acos(
      Math.max(
        -1,
        Math.min(
          1,
          expected.reduce((sum, v, k) => sum + v * event.normal[k], 0),
        ),
      ),
    ) *
      180) /
    Math.PI;
  assert(error < 0.01, name + ' contact error ' + error + '°');
  moonError = Math.max(moonError, error);
}
console.log(
  `Moon impacts OK: six contacts, maximum aim error ${moonError.toFixed(6)}°, renderer/target spin parity, promotion, save/load and atomic invalid-period rejection.`,
);

engine.request('reset');
function entry(name, altitude, speed) {
  const target = engine.state.bodies.find((b) => b.name === name),
    radius = 1;
  const position = [...target.position],
    velocity = [...target.velocity];
  position[0] += (target.radius + radius + altitude) / 149597870.7;
  velocity[0] += (speed * 86400) / 149597870.7;
  return R.incomingStrength(target, { position, velocity, radius });
}
const surfaceEntry = entry('Terra', 0, 20);
assert(surfaceEntry > entry('Terra', 30, 20));
assert(surfaceEntry > entry('Terra', 0, 10));
assert(surfaceEntry > entry('Marte', 0, 20));
assert.equal(entry('Lua', 0, 70), 0);
assert.equal(entry('Terra', 0, 0), 0);
