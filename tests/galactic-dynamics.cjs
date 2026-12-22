const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const env = { window: {} };
vm.createContext(env);
for (const name of ['star-catalog', 'galaxy-renderer'])
  vm.runInContext(fs.readFileSync(`static/${name}.js`, 'utf8'), env);
const R = env.window.OrbitaGalaxyRenderer,
  renderer = new R(),
  M = R.SPIRAL_MODEL,
  TAU = Math.PI * 2,
  period = R.SOLAR_TURN_DAYS;
const disk = renderer.structural.filter(
  (s) => s.orbit.population === 'disk' && s.orbit.radius >= 3000,
);
function morphology(turns, stars = disk, material = false) {
  let real = 0,
    imag = 0,
    arm = 0,
    gap = 0;
  for (const s of stars) {
    const p = material
        ? (() => {
            const b = renderer.position(s, 0),
              a = turns * TAU * R.orbitFrequencies(s.orbit.radius).omega;
            return [
              b[0] * Math.cos(a) - b[1] * Math.sin(a),
              b[0] * Math.sin(a) + b[1] * Math.cos(a),
            ];
          })()
        : renderer.position(s, turns * period),
      theta = Math.atan2(p[1], p[0]),
      r = Math.hypot(p[0], p[1]);
    const phase = M.arms * (theta - R.spiralPhase(r) - turns * TAU * M.pattern_rate),
      c = Math.cos(phase);
    real += c;
    imag += Math.sin(phase);
    if (c > 0.7) arm++;
    if (c < -0.7) gap++;
  }
  return {
    coherence: Math.hypot(real, imag) / stars.length,
    alignment: real / stars.length,
    contrast: arm / Math.max(1, gap),
  };
}
const initial = morphology(0);
assert(initial.coherence > 0.28 && initial.contrast > 2);
for (const turns of [0.5, 1, 1.7, 2, 5, 20, 100, 10000]) {
  const shape = morphology(turns);
  assert(shape.coherence > initial.coherence * 0.8, `Arms wound away after ${turns} solar turns`);
  assert(
    shape.alignment > 0.27,
    'The density peak must follow the specified pattern, not an unrelated rotating clump.',
  );
  assert(shape.contrast > 2);
}
const sheared = morphology(2, disk, true);
assert(
  sheared.coherence < initial.coherence * 0.5,
  'Control case should reproduce the old material-arm winding bug.',
);
for (const [lo, hi] of [
  [3000, 5000],
  [5000, 8000],
  [8000, 13000],
])
  for (const turns of [0, 2, 20])
    assert(
      morphology(
        turns,
        disk.filter((s) => s.orbit.radius >= lo && s.orbit.radius < hi),
      ).alignment > 0.24,
      `Spiral coherence was lost in radial bin ${lo}-${hi}`,
    );
// Stars flow through the arms; the persistent pattern is not a rigidly rotated picture.
const traveler = disk.find((s) => s.orbit.radius > 4500 && s.orbit.radius < 6000);
let closest = 1,
  farthest = -1;
for (let i = 0; i <= 200; i++) {
  const time = (i * period) / 100,
    p = renderer.position(traveler, time),
    angle =
      M.arms *
      (Math.atan2(p[1], p[0]) -
        R.spiralPhase(Math.hypot(p[0], p[1])) -
        ((TAU * time) / period) * M.pattern_rate),
    c = Math.cos(angle);
  closest = Math.min(closest, c);
  farthest = Math.max(farthest, c);
}
assert(closest < -0.9 && farthest > 0.9, 'A fixed star must visit arms and inter-arm regions.');
const snapshot = JSON.stringify(renderer.structural);
for (const s of renderer.structural)
  for (const turns of [0, 0.123, 2, 100, 1e6]) {
    const p = renderer.position(s, turns * period),
      r = Math.hypot(p[0], p[1]),
      o = s.orbit;
    assert(p.every(Number.isFinite));
    assert(
      r >= o.radius * (1 - o.radial_eccentricity) - 1e-7 &&
        r <= o.radius * (1 + o.radial_eccentricity) + 1e-7,
    );
    assert(Math.abs(p[2]) <= o.vertical_amplitude + 1e-9);
  }
assert.equal(
  JSON.stringify(renderer.structural),
  snapshot,
  'Advancing time must not rebuild or respawn stars.',
);
const target = renderer.position(traveler, 100 * period);
for (let day = 0; day < period; day += 13) renderer.position(traveler, day);
assert.deepEqual(
  renderer.position(traveler, 100 * period),
  target,
  'Direct jumps and intermediate samples must give the same state.',
);
const a = renderer.position(traveler, period - 1e-6),
  b = renderer.position(traveler, period + 1e-6);
assert(
  Math.hypot(...a.map((v, k) => v - b[k])) < 0.001,
  'Phase wrapping must not teleport a star.',
);
const frequencies = R.orbitFrequencies(8200);
assert(Math.abs(frequencies.omega - 1) < 1e-12);
assert(R.orbitFrequencies(3000).omega > R.orbitFrequencies(12000).omega);
assert(frequencies.kappa > frequencies.omega && frequencies.kappa < 2 * frequencies.omega);
const sun = renderer.get('sun'),
  sirius = renderer.catalog.find((s) => s.name === 'Sirius');
for (const turns of [0, 2, 20]) {
  const distance = Math.hypot(
    ...renderer
      .position(sirius, turns * period)
      .map((v, k) => v - renderer.position(sun, turns * period)[k]),
  );
  assert(Math.abs(distance - sirius.distance_pc) < 1e-8);
}
console.log(
  `Galactic dynamics OK: spiral coherence ${initial.coherence.toFixed(3)} initially, ${morphology(2).coherence.toFixed(3)} after two turns, ${morphology(10000).coherence.toFixed(3)} after 10000; material-arm control ${sheared.coherence.toFixed(3)}. Stellar arm crossings, bounded epicycles, radial bins, continuity, direct jumps and real catalogue distances passed.`,
);

// A trailing arm lags the direction of rotation as radius increases.
const slope = (R.spiralPhase(8100) - R.spiralPhase(8000)) / Math.log(8100 / 8000);
assert(slope * M.pattern_rate < 0, 'Arms must trail the pattern rotation.');
for (const pitch of [-1.56, 1.56]) {
  Object.assign(renderer.camera, { pitch, yaw: 0.35, center: [0, 0, 0], distance: 42000 });
  const center = renderer.project([0, 0, 0], 1440, 900),
    point = (radius, theta) =>
      renderer.project([radius * Math.cos(theta), radius * Math.sin(theta), 0], 1440, 900);
  const screenAngle = (p) => Math.atan2(p.y - center.y, p.x - center.x),
    delta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const inner = point(8000, R.spiralPhase(8000)),
    outer = point(8100, R.spiralPhase(8100)),
    advanced = point(8000, R.spiralPhase(8000) + 0.01 * M.pattern_rate);
  assert(
    delta(screenAngle(outer), screenAngle(inner)) *
      delta(screenAngle(advanced), screenAngle(inner)) <
      0,
    'Trailing relation must survive viewing the disk from either side.',
  );
}
console.log(
  'Spiral handedness OK: arms trail the rotation in world space and from either side of the 3D disk.',
);
