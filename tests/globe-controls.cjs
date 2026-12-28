/* Navigation regressions: real controller math, no browser/GPU dependency. */
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const env = {
  window: {},
  document: { createElement: () => ({}) },
  performance: { now: () => 1000 },
};
vm.createContext(env);
vm.runInContext(fs.readFileSync('static/planet-renderer.js', 'utf8'), env);
const R = env.window.OrbitaPlanetRenderer;
function setup(radius = 100, inertia = true) {
  let view = { yaw: 0, pitch: 0, zoom: 1 },
    taps = 0;
  const handlers = {},
    canvas = {
      addEventListener: (type, fn) => (handlers[type] = fn),
      focus() {},
      setPointerCapture() {},
      classList: { add() {}, remove() {} },
    };
  const controls = new R.GlobeControls(canvas, {
    view: () => view,
    change: (v) => (view = v),
    radius: () => radius * view.zoom,
    inertia: () => inertia,
    tap: () => taps++,
    reset: () => {
      controls.stop();
      view = { yaw: 0, pitch: 0, zoom: 1 };
    },
  });
  const emit = (type, x, y, id = 1, time = 1000) =>
    handlers[type]({
      pointerId: id,
      clientX: x,
      clientY: y,
      timeStamp: time,
      button: 0,
      preventDefault() {},
      stopPropagation() {},
    });
  return {
    controls,
    handlers,
    emit,
    get view() {
      return view;
    },
    get taps() {
      return taps;
    },
  };
}
const first = setup();
first.emit('pointerdown', 0, 0);
first.emit('pointermove', 25, 20, 1, 1016);
assert(first.view.yaw < 0);
assert(first.view.pitch > 0);
const marker = R.surfaceProjection({ name: 'Lua' }, 0, 90, {
  time: 0,
  yaw: first.view.yaw,
  pitch: first.view.pitch,
});
assert(
  marker[0] > 0 && marker[1] < 0,
  'Dragging right/down must carry a surface landmark right/down.',
);
const larger = setup(200);
larger.emit('pointerdown', 0, 0);
larger.emit('pointermove', 50, 40, 1, 1016);
assert.equal(larger.view.yaw, first.view.yaw);
assert.equal(
  larger.view.pitch,
  first.view.pitch,
  'Sensitivity must follow displayed CSS radius, including resized/retina canvases.',
);
first.emit('pointerup', 25, 20, 1, 1020);
assert.equal(first.taps, 0);
assert(first.controls.moving);
const end = first.view.yaw;
for (let t = 1016; t < 2200; t += 16) first.controls.update(t);
assert(first.view.yaw < end);
assert(Math.abs(first.view.yaw - end) < 0.16);
assert(!first.controls.moving, 'Inertia must settle promptly.');
const precision = setup(100, false);
precision.emit('pointerdown', 10, 10);
precision.emit('pointermove', 60, 10, 1, 1016);
precision.emit('pointerup', 60, 10, 1, 1020);
assert(!precision.controls.moving);
precision.emit('pointerdown', 10, 10);
precision.emit('pointerup', 11, 11);
assert.equal(precision.taps, 1);
// Pinch zoom cannot select an impact point; lifting one finger must not jump.
const touch = setup();
touch.emit('pointerdown', 0, 0, 1);
touch.emit('pointerdown', 100, 0, 2);
touch.emit('pointermove', 200, 0, 2, 1016);
assert.equal(touch.view.zoom, 2);
assert.equal(touch.view.yaw, 0);
touch.emit('pointerup', 200, 0, 2, 1020);
touch.emit('pointermove', 1, 0, 1, 1025);
assert(Math.abs(touch.view.yaw) < 0.01);
touch.emit('pointerup', 1, 0, 1, 1030);
assert.equal(touch.taps, 0);
assert(!touch.controls.moving);
touch.handlers.wheel({ deltaY: -100, deltaMode: 0, preventDefault() {} });
assert(touch.view.zoom > 2);
for (let i = 0; i < 50; i++) touch.controls.zoomBy(1.2);
assert.equal(touch.view.zoom, 12);
for (let i = 0; i < 50; i++) touch.controls.zoomBy(0.8);
assert.equal(touch.view.zoom, 1);
const key = (key) => touch.handlers.keydown({ key, preventDefault() {}, stopPropagation() {} });
key('ArrowRight');
assert(touch.view.yaw < 0);
key('+');
assert(touch.view.zoom > 1);
key('Home');
assert.equal(touch.view.zoom, 1);
assert.equal(touch.view.yaw, 0);
touch.emit('pointerdown', 1, 1);
touch.emit('pointercancel', 1, 1);
assert(!touch.controls.dragging && !touch.controls.moving);
touch.emit('pointerdown', 1, 1);
touch.emit('lostpointercapture', 1, 1);
assert(!touch.controls.dragging);
// Home framing brings Jupiter's spot forward even after physical rotation.
for (const time of [0, 0.05, 20]) {
  const body = { name: 'Júpiter', kind: 'planet' },
    view = R.homeView(body, time),
    point = R.surfaceProjection(body, (-0.37 * 180) / Math.PI, -180 / Math.PI, { ...view, time });
  assert(point[2] > 0.95);
}
// The projected minor axis is the ring radius times the pole's depth.
// Leave room to distinguish the bands while crossing the front of Saturn.
const saturn = { name: 'Saturno', kind: 'planet' };
const northPole = R.surfaceProjection(saturn, 90, 0, R.homeView(saturn));
assert(northPole[2] > 0.25, 'Northern jet and open rings should be visible on entry');
assert(2.34 * northPole[2] < 0.95, 'The near arc should cross the globe, clear of its limb');
console.log(
  'Globe controls OK: drag direction, CSS/retina scaling, bounded inertia, precise targeting, pinch transition, zoom limits, keyboard, reset/cancel and feature framing.',
);

// Cross both poles repeatedly, including keyboard and inertia, without clipping.
const free = setup(100, false);
free.emit('pointerdown', 0, 0);
for (let i = 1; i <= 80; i++) {
  free.emit('pointermove', 0, i * 20, 1, 1000 + i * 16);
  assert(Math.abs(free.view.pitch - i * 0.2) < 1e-10);
}
for (let i = 79; i >= -80; i--) {
  free.emit('pointermove', 0, i * 20, 1, 4000 + (80 - i) * 16);
  assert(Math.abs(free.view.pitch - i * 0.2) < 1e-10);
}
free.emit('pointerup', 0, -1600);
for (let i = 0; i < 160; i++) free.handlers.keydown({ key: 'ArrowDown', preventDefault() {} });
assert(free.view.pitch > Math.PI * 4);
const polar = setup();
polar.controls.change({ ...polar.view, pitch: Math.PI / 2 - 0.01 });
polar.emit('pointerdown', 0, 0);
polar.emit('pointermove', 0, 4, 1, 1016);
polar.emit('pointermove', 0, 6, 1, 1032);
polar.emit('pointerup', 0, 6, 1, 1040);
polar.controls.update(1050);
assert(polar.view.pitch > Math.PI / 2 + 0.02);
// Projection and picking stay inverse even on the far side of each pole.
for (const pitch of [-7, -Math.PI, -1.6, 1.6, Math.PI, 7]) {
  const body = { name: 'Lua' },
    opts = { yaw: 0.4, pitch, time: 0 };
  const point = R.pickSurface(body, 0.2, -0.3, opts);
  const projected = R.surfaceProjection(body, point.latitude, point.longitude, opts);
  assert(Math.abs(projected[0] - 0.2) < 1e-10);
  assert(Math.abs(projected[1] + 0.3) < 1e-10);
}
// A landmark at the center must follow the hand at either pole, with any roll.
for (const pitch of [Math.PI / 2, -Math.PI / 2, Math.PI / 2 - 0.001, 2.3])
  for (const roll of [0, 0.7, -2]) {
    for (const [dx, dy] of [
      [20, 0],
      [-20, 0],
      [0, 20],
      [0, -20],
    ]) {
      const polarDrag = setup(100, false),
        body = { name: 'Lua' };
      polarDrag.controls.change({ ...polarDrag.view, yaw: 0.4, pitch, roll });
      const center = R.pickSurface(body, 0, 0, polarDrag.view);
      polarDrag.emit('pointerdown', 0, 0);
      polarDrag.emit('pointermove', dx, dy, 1, 1016);
      const point = R.surfaceProjection(body, center.latitude, center.longitude, polarDrag.view);
      assert(
        Math.abs(point[0] - Math.sin(dx / 100)) < 1e-9,
        'Horizontal drag must carry the center sideways at the poles.',
      );
      assert(
        Math.abs(point[1] + Math.sin(dy / 100)) < 1e-9,
        'Vertical drag must carry the center up/down regardless of roll.',
      );
      const picked = R.pickSurface(body, point[0], point[1], polarDrag.view);
      const back = R.surfaceProjection(body, picked.latitude, picked.longitude, polarDrag.view);
      assert(Math.hypot(...point.map((v, i) => v - back[i])) < 1e-9);
    }
  }
// Mixed drags and exact reversal preserve orientation without accumulating skew.
let mixed = { yaw: 0.4, pitch: Math.PI / 2, roll: 0.6 },
  initial = R.viewMatrix(mixed.yaw, mixed.pitch, mixed.roll);
for (let i = 0; i < 500; i++) mixed = R.rotateView(mixed, -0.013, 0.017);
for (let i = 0; i < 500; i++) mixed = R.rotateView(mixed, 0.013, -0.017);
const restored = R.viewMatrix(mixed.yaw, mixed.pitch, mixed.roll);
assert(Math.hypot(...restored.map((v, i) => v - initial[i])) < 1e-7);
console.log(
  'Screen-space rotation OK: horizontal/vertical drags at both poles, rolled views, accurate picking and reversible mixed turns.',
);
