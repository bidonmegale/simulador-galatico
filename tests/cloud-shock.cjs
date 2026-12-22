const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const env = { window: {}, document: { createElement: () => ({}) } };
vm.createContext(env);
vm.runInContext(fs.readFileSync('static/planet-renderer.js', 'utf8'), env);
const R = env.window.OrbitaPlanetRenderer,
  renderer = new R(),
  source = [0, 1, 0],
  age = 2,
  scale = 0.025,
  front = scale * (1 + 5 * Math.sqrt(age + 0.001)),
  point = [Math.sin(front), Math.cos(front), 0];
const pushed = R.shockCloudSample(point, source, age, scale, 1, 1);
assert(pushed.compression > 0.5);
assert(
  pushed.displacement > scale,
  'The front must visibly transport cloud detail, not just tint a ring.',
);
assert(
  Math.acos(pushed.point[1]) < front,
  'Backtracing must sample closer to the source so visible clouds move outward.',
);
assert(Math.abs(Math.hypot(...pushed.point) - 1) < 1e-12);
for (const args of [
  [-1, 1, 1, 0],
  [age, 0, 1, 0],
  [age, 1, 0, 0],
  [age, 1, 1, 3],
  [20, 1, 1, 0],
]) {
  const [t, power, air, material] = args,
    value = R.shockCloudSample(point, source, t, scale, power, air, material);
  assert(value.displacement === 0);
  assert(value.point.every((v, k) => Math.abs(v - point[k]) < 1e-12));
}
const wake = R.shockCloudSample(
  [Math.sin(front * 0.3), Math.cos(front * 0.3), 0],
  source,
  age,
  scale,
  1,
);
assert(wake.clearing > 0.5, 'The wake must open a visible temporary clearing.');
for (const pole of [
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
]) {
  const q = R.shockCloudSample(pole, pole, 2, 0.02, 1);
  assert(q.point.every(Number.isFinite));
}
const coast = [...point];
R.shockCloudSample(point, source, age, scale, 1);
assert.deepEqual(point, coast, 'Cloud sampling must not mutate surface geometry.');
for (let i = 0; i < 30; i++) renderer.recordDrawCost(45);
assert.equal(renderer.qualityLevel, 2);
for (let i = 0; i < 200; i++) renderer.recordDrawCost(1);
assert.equal(renderer.qualityLevel, 0);
assert(R.fragmentShader.includes('shockCloudCoordinate'));
assert(R.fragmentShader.includes('uVolumeQuality'));
console.log(
  'Cloud shock OK: radial spherical advection, compressed front, clearing wake, calm final state, no-air/no-energy guards, pole safety and adaptive quality recovery.',
);
