const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
let clock = 1000;
const calls = [],
  gl = new Proxy(
    {},
    {
      get: (_, key) => {
        if (/^[A-Z0-9_]+$/.test(key)) return 1;
        if (key === 'getShaderParameter' || key === 'getProgramParameter') return () => true;
        if (key === 'getUniformLocation') return (_, name) => name;
        if (key === 'getAttribLocation') return () => 0;
        if (String(key).startsWith('create')) return () => ({});
        return (...args) => calls.push([key, ...args]);
      },
    },
  );
const canvas = { width: 0, height: 0, getContext: () => gl, addEventListener() {} };
const env = {
  window: {},
  document: { createElement: () => canvas },
  performance: { now: () => clock },
  WebGLRenderingContext: function () {},
  Image: class {
    set src(v) {
      this.onload();
    }
  },
};
vm.createContext(env);
for (const file of [
  'initial-state',
  'lab-profiles',
  'lab',
  'collisions',
  'local-engine',
  'planet-renderer',
])
  vm.runInContext(fs.readFileSync(`static/${file}.js`, 'utf8'), env);
const engine = new env.window.OrbitaLocalSimulation(),
  R = env.window.OrbitaPlanetRenderer,
  renderer = new R(),
  earth = engine.state.bodies.find((b) => b.name === 'Terra');
renderer.freezeRotation(earth, 0, 'lab');
const originalTime = engine.state.time;
engine.request('lab-action', {
  target: earth.id,
  action: 'meteor',
  diameter_km: 10,
  density: 3000,
  speed_kms: 20,
  latitude_deg: -23.5,
  longitude_deg: -46.6,
});
renderer.observeImpacts(engine.state);
const projectile = engine.state.bodies.at(-1),
  initialPosition = [...projectile.position];
engine.advance(0.05);
renderer.observeImpacts(engine.state);
assert(engine.state.time > originalTime);
assert(projectile.position.some((v, k) => v !== initialPosition[k]));
const target = { drawImage() {} };
renderer.draw(target, earth, 0, 0, 100, { time: engine.state.time, yaw: 0, pitch: 0 });
assert.equal(calls.filter((c) => c[0] === 'uniform1f' && c[1] === 'uRotation').at(-1)[2], 0);
const options = {
  time: engine.state.time,
  rotationTime: renderer.rotationTime(earth, engine.state.time),
  yaw: 0.5,
  pitch: 0.4,
};
const first = R.pickSurface(earth, 0, 0, options),
  later = R.pickSurface(earth, 0, 0, { ...options, time: options.time + 1 });
assert(Math.abs(first.latitude - later.latitude) < 1e-10);
assert(Math.abs(first.longitude - later.longitude) < 1e-10);
engine.advance(0.2);
renderer.observeImpacts(engine.state);
assert(
  engine.state.events.length > 0,
  'The collision must still happen while the globe is visually frozen.',
);
assert(renderer.hasActiveEffects(earth.id));
renderer.resumeRotation(earth.id, 'lab');
assert.equal(
  renderer.rotationTime(earth, engine.state.time),
  0,
  'Meteor lock keeps the impact visible after closing the lab.',
);
clock += R.IMPACT_DURATION + 1000;
renderer.observeImpacts(engine.state);
assert.equal(renderer.rotationTime(earth, engine.state.time), engine.state.time);
renderer.draw(target, earth, 0, 0, 100, { time: engine.state.time, yaw: 0, pitch: 0 });
assert.notEqual(calls.filter((c) => c[0] === 'uniform1f' && c[1] === 'uRotation').at(-1)[2], 0);
const before = JSON.stringify(engine.state);
renderer.draw(target, earth, 0, 0, 100, { time: engine.state.time });
assert.equal(JSON.stringify(engine.state), before);
console.log(
  'Rotation lock OK: fixed globe and target, physical flight/contact continue, impact lock expires, rendering never changes the simulation.',
);

// The last condensate and the new moon share an ID. A replay started before
// birth must never give the satellite the condensate's slowed material clock.
vm.runInContext(fs.readFileSync('static/time-playback.js', 'utf8'), env);
const snapshot = (stage) =>
  JSON.parse(fs.readFileSync('tests/fixtures/lua-' + stage + '.json', 'utf8'));
const birth = snapshot('depois'),
  newMoon = birth.bodies.find((b) => b.impact_origin?.birth_a);
const system = new env.window.OrbitaLocalSimulation();
system.request('load', birth);
const century = system.request('time-jump', { years: 100 });
const position = (frame, id) => {
  const b = frame.bodies.find((b) => b.id === id),
    p = frame.bodies.find((p) => p.id === b.parent);
  return b.position.map((x, k) => x - p.position[k]);
};
for (const start of [snapshot('antes'), birth]) {
  const original = JSON.stringify([start, century]);
  const film = new env.window.OrbitaTimePlayback(start, 100, 30, R.profile);
  if (start.time < birth.time) {
    film.begin(birth, 0, 1000);
    for (const t of [250, 750, 250, 1000]) {
      const frame = film.sample(t),
        formed = frame.time >= newMoon.impact_origin.formed;
      const host = frame.bodies.find((b) => b.id === newMoon.parent);
      assert.equal(frame.bodies.filter((b) => b.impact_origin).length, formed ? 1 : 0);
      assert.equal(frame.bodies.filter((b) => b.debris).length, formed ? 0 : 2);
      assert.equal(
        host.impact_disk?.length ?? 0,
        formed ? 0 : 2,
        'No shadow copy of the disk after birth',
      );
    }
    film.finish();
  }
  film.begin(century, 0, 30000);
  renderer.playbackRotation = film.rotation;
  for (const fraction of [0, 0.125, 0.5, 0.875, 1]) {
    const frame = film.sample(30000 * fraction),
      moon = frame.bodies.find((b) => b.id === newMoon.id);
    const expected = ((frame.time / moon.rotation_period_days) * 2 * Math.PI) % (2 * Math.PI);
    renderer.draw(target, moon, 0, 0, 80, { time: frame.time });
    const angle = calls.filter((c) => c[0] === 'uniform1f' && c[1] === 'uRotation').at(-1)[2];
    assert(
      Math.abs(angle - expected) < 1e-9,
      'The shader uses the displayed date throughout the jump',
    );
    const reference = new env.window.OrbitaLocalSimulation();
    reference.request('load', birth);
    if (fraction) reference.advanceYears(100 * fraction);
    const a = position(frame, moon.id),
      b = position(reference.state, moon.id);
    assert(
      Math.hypot(...a.map((v, k) => v - b[k])) < 1e-10,
      'Sampled orbit includes the actual tidal motion',
    );
  }
  assert.equal(JSON.stringify([start, century]), original);
}
renderer.playbackRotation = null;
console.log(
  'Impact moon clock OK: saved condensates, birth, tidal orbit and rotation uniform during a 100-year replay.',
);
