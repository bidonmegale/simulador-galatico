const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const env = { window: {}, document: { createElement: () => ({ width: 0, height: 0 }) } };
vm.createContext(env);
vm.runInContext(fs.readFileSync('static/planet-renderer.js', 'utf8'), env);
const R = env.window.OrbitaPlanetRenderer,
  renderer = new R();
vm.runInContext(fs.readFileSync('static/collisions.js', 'utf8'), env);
// Equal-sized worlds expose any jump from the original target to the barycenter.
{
  const source = { mass: 1, radius: 4000 },
    host = { mass: 2, radius: 4000 * Math.cbrt(2) };
  const effect = {
    projectile: source,
    born: 100,
    event: { speed_kms: 12, pre_contact: { target: { mass_solar: 1, radius_km: 4000 } } },
  };
  const start = R.mergingFrame(effect, host, 100);
  assert.equal(start.radius, 4000);
  assert.equal(start.offset, 4000);
  assert.equal(start.shape[0] * start.radius - start.offset, 4000);
  const middle = R.mergingFrame(effect, host, 1800);
  assert(middle.offset < start.offset && middle.radius > start.radius);
  assert(middle.shape[2] < middle.shape[3]);
  assert.equal(middle.shape[1], 0);
  assert(R.mergingFrame({ ...effect, obliquity: 0.7 }, host, 1800).shape[1] > 0);
  assert.equal(R.mergingFrame(effect, host, 4200), null);
  const oblique = { ...effect, giant: true, obliquity: 0.6, contactScale: 0.8, strength: 1 };
  assert.equal(R.mergingFrame(oblique, host, 99), null);
  const first = R.mergingFrame(oblique, host, 100),
    frame = R.mergingFrame(oblique, host, 450);
  assert(first.pulse > 0 && frame.pulse > first.pulse);
  assert.equal(R.mergingFrame(oblique, host, 2800).pulse, 0);
  const [h, d, r, tilt] = frame.rim,
    [normal, drift, axial, radial] = frame.shape;
  const hostAxis = 1 - frame.strain;
  for (const sign of [-1, 1]) {
    const x = h - sign * r * Math.sin(tilt),
      y = d + sign * r * Math.cos(tilt);
    assert(Math.abs((x / hostAxis) ** 2 + y * y * hostAxis - 1) < 0.001);
    assert(Math.abs(((x - normal) / axial) ** 2 + ((y - drift) / radial) ** 2 - 1) < 0.001);
  }
  const view = R.contactView(frame, [1, 0, 0], [0, 1, 0]);
  assert(!view.visible(view.center));
  assert(!view.visible([0, 0, -1]));
  assert(view.visible([normal, drift, radial + 0.01]));
  const { contactBounds } = require('../src/rendering/planets/contact.js');
  for (const yaw of [0, 0.7, Math.PI, -Math.PI / 2]) {
    const axis = [Math.cos(yaw), Math.sin(yaw), 0];
    const tangent = [-axis[1], axis[0], 0];
    const projected = R.contactView(first, axis, tangent);
    const bounds = contactBounds(first, projected, oblique, 0, 1.12);
    const radius = Math.max(first.shape[2], first.shape[3]);
    const [x, y] = projected.center;
    assert(bounds.left <= x - radius && bounds.right >= x + radius);
    assert(bounds.bottom <= y - radius && bounds.top >= y + radius);
    assert(bounds.right - bounds.left < 6 && bounds.top - bounds.bottom < 6);
  }
  const slabs = new Float32Array([4, 5, 0, 0.1]);
  const rings = contactBounds(frame, view, oblique, 0.35, 2.55, slabs, (p) => p);
  assert(rings.left <= -2.55 && rings.bottom <= -2.55, 'O recorte conserva os anéis');
  assert(rings.right > 4.1 && rings.top > 5.1, 'O recorte inclui os fragmentos ejetados');
  console.log(
    'Contact OK: intersecting spheroids, immediate flash, decay and occlusion by both worlds.',
  );
}
const earth = { id: 'earth', name: 'Terra', kind: 'planet', mass: 3e-6, radius: 6371 },
  gas = { ...earth, name: 'Júpiter', environment: { model: 'giant' } };
{
  const live = new R();
  let clock = 1000;
  env.performance = { now: () => clock };
  const event = {
    id: 'first',
    survivor: earth.id,
    removed: 'moon',
    time: 0,
    impactor_radius_km: 1737,
    normal: [1, 0, 0],
    energy_j: 1e30,
  };
  const state = { bodies: [earth], events: [event], time: 0 };
  const source = { id: 'moon', kind: 'moon', name: 'Lua', mass: 3.7e-8, radius: 1737 };
  live.observeImpacts(state, false, false, [earth, source]);
  const effect = live.activeImpacts(earth.id)[0];
  live.beginImpactFrame(clock - 10);
  assert.equal(R.impactAge(effect, clock - 10), 0, 'O RAF pode anteceder o contato publicado');
  assert(R.mergingFrame(effect, earth, clock - 10), 'O primeiro quadro mostra os dois corpos');
  clock += 4100;
  live.observeImpacts(state);
  live.beginImpactFrame(clock);
  assert.equal(clock - effect.born, 100);
  live.beginImpactFrame(clock);
  assert.equal(clock - effect.born, 100, 'Duas vistas no mesmo quadro compartilham o instante');
  live.observeImpacts({ ...state, paused: true });
  clock += 5200;
  live.beginImpactFrame(clock);
  assert.equal(effect.pausedAt - effect.born, 100);
  live.observeImpacts(state);
  clock += 16;
  live.beginImpactFrame(clock);
  assert.equal(clock - effect.born, 116, 'Retomar não reinicia nem desconta a pausa duas vezes');
  live.observeImpacts(state, true);
  live.beginImpactFrame(clock);
  assert.equal(live.impactVisuals.size, 0, 'Carregar o cenário não reencena impactos');
  delete env.performance;
}
renderer.earthPixels = {
  width: 2,
  height: 1,
  data: new Uint8Array([120, 150, 50, 255, 10, 45, 110, 255]),
};
assert.equal(renderer.impactMaterial(earth, [0, -1, 0]), 'rock');
assert.equal(renderer.impactMaterial(earth, [1, 0, 0]), 'water');
assert.equal(renderer.impactMaterial(gas, [0, -1, 0]), 'gas');
assert.equal(
  renderer.impactMaterial(
    { ...earth, name: 'Lua', environment: { dry_pressure_bar: 0 } },
    [0, 1, 0],
  ),
  'vacuum',
);
const effect = {
  point: [0, 1, 0],
  scale: 0.045,
  gravity: 9.81,
  power: 1,
  born: 1000,
  event: { survivor: 'earth', time: 0, energy_j: 1e25 },
};
for (let i = 0; i < 92; i++) {
  assert.equal(R.ejectaPosition(effect, 0, i), null);
  assert.equal(R.ejectaPosition(effect, 20, i), null);
  const debris = R.ejectaPosition(effect, 1, i);
  if (!debris) continue;
  assert(debris.height > 0);
  assert(Math.abs(Math.hypot(...debris.position) - (1 + debris.height)) < 1e-10);
  assert(debris.position.every(Number.isFinite));
  assert(debris.progress > 0 && debris.progress < 1);
  const later = R.ejectaPosition(effect, 1.05, i);
  if (later) assert(later.progress > debris.progress);
}
const moon = { ...effect, gravity: 1.62 };
assert(
  R.ejectaPosition(moon, 2, 15).height > R.ejectaPosition(effect, 2, 15)?.height ||
    !R.ejectaPosition(effect, 2, 15),
);
assert(R.isVisiblePoint([0, 0, 1]));
assert(!R.isVisiblePoint([0, 0, -1]));
assert(R.isVisiblePoint([1.1, 0, 0.2]));
renderer.impactVisuals.set('event', effect);
renderer.freezeRotation(earth, 0, 'lab');
const first = renderer.impactView(earth, 1000),
  growing = renderer.impactView(earth, 5500);
assert.equal(first.stage, 'APROXIMAÇÃO');
assert(first.zoom > growing.zoom);
assert(first.center.every(Number.isFinite));
assert(first.zoom >= 2.4 && first.zoom <= 10);
assert.equal(renderer.impactView(earth, 25000), null);
const shader = R.fragmentShader;
assert(shader.includes('impactVolume'));
assert(shader.includes('surfaceZ'));
assert(shader.includes('uBlastMaterial'));
assert(shader.includes('uViewOffset'));
console.log(
  'Impact cinema OK: material classification, ballistic 3D ejecta, gravity scaling, ground occlusion, camera stages/zoom and volume shader contract.',
);

for (const normal of [
  [0, 1, 0],
  [0, 0, 1],
  [0, 0, -1],
]) {
  const blast = { ...effect, point: normal };
  assert.equal(R.impactFront(blast, -1, 0), null);
  assert.equal(R.impactFront(blast, 18, 0), null);
  for (const age of [0.01, 0.5, 2, 10])
    for (let i = 0; i <= 96; i++) {
      const p = R.impactFront(blast, age, (i / 96) * Math.PI * 2);
      assert(p.every(Number.isFinite));
      assert(Math.hypot(...p) > 1 && Math.hypot(...p) < 1.01);
    }
  const start = R.impactFront(blast, 2, 0),
    end = R.impactFront(blast, 2, 2 * Math.PI);
  assert(Math.hypot(...start.map((v, k) => v - end[k])) < 1e-12);
}
assert(!fs.readFileSync('static/index.html', 'utf8').includes('id="lab-open"'));
console.log(
  'Impact front OK: spherical geometry, polar stability, closed seam, finite lifetime and zoom-only laboratory entry.',
);

// Landings meet their ballistic trajectories continuously, including polar impacts.
for (const normal of [
  [0, 1, 0],
  [0, 0, 1],
  [0, 0, -1],
])
  for (const gravity of [1.62, 9.81, 24.79]) {
    const blast = { ...effect, point: normal, gravity };
    for (let i = 0; i < 72; i++) {
      const landing = R.ejectaLanding(blast, i),
        before = R.ejectaPosition(blast, landing.age - 1e-5, i);
      assert(landing.age > 0 && landing.age < 13);
      assert(before);
      assert(Math.abs(Math.hypot(...landing.position) - 1) < 1e-12);
      assert(Math.hypot(...landing.position.map((v, k) => v - before.position[k])) < 1e-4);
      assert.equal(R.ejectaPosition(blast, landing.age + 1e-5, i), null);
    }
    for (const age of [0.01, 0.5, 1.5, 3.7]) {
      const start = R.ejectaCurtain(blast, age, 0),
        end = R.ejectaCurtain(blast, age, 2 * Math.PI);
      assert(Math.hypot(...start.map((v, k) => v - end[k])) < 1e-12);
      for (let i = 0; i < 96; i++) {
        const p = R.ejectaCurtain(blast, age, (i / 96) * Math.PI * 2);
        assert(p.every(Number.isFinite));
        assert(Math.hypot(...p) >= 1 - 1e-12);
        const foot = R.ejectaCurtain(blast, age, (i / 96) * Math.PI * 2, 0);
        assert(
          Math.abs(Math.hypot(...foot) - 1) < 1e-12,
          'The base of the sheet stays on the surface',
        );
      }
    }
    assert.equal(R.ejectaCurtain(blast, 0, 0), null);
    assert.equal(R.ejectaCurtain(blast, 4, 0), null);
  }
assert(
  Math.hypot(...R.ejectaCurtain(moon, 1, 0.3)) > Math.hypot(...R.ejectaCurtain(effect, 1, 0.3)),
  'The lip rises higher in lower gravity',
);
console.log(
  'Impact choreography OK: continuous ballistic landings, gravity, polar crowns, closed seams and finite lifetimes.',
);

// Exercise every Canvas phase and adaptive tier, not just the approach frame.
renderer.available = true;
const commands = [];
const graphics = new Proxy(
  {},
  {
    get: (_, key) =>
      key === 'createRadialGradient' || key === 'createLinearGradient'
        ? () => ({ addColorStop() {} })
        : (...args) => {
            for (const value of args)
              if (typeof value === 'number')
                assert(Number.isFinite(value), key + ' must have finite coordinates');
            commands.push([key, ...args]);
          },
    set: () => true,
  },
);
for (const quality of [0, 2])
  for (const age of [0.1, 0.8, 2, 4, 7, 12, 17]) {
    renderer.qualityLevel = quality;
    const now = effect.born + 550 + (age * (R.impactTiming(effect) - 550)) / 19;
    commands.length = 0;
    renderer.drawImpactOverlay(graphics, earth, 0, 0, 300, { now, yaw: 0, pitch: 0 });
    const expected = JSON.stringify(commands);
    commands.length = 0;
    renderer.drawImpactOverlay(graphics, earth, 0, 0, 300, { now, yaw: 0, pitch: 0 });
    assert.equal(JSON.stringify(commands), expected, 'Effects must not depend on frame history');
  }
renderer.reducedMotion = true;
commands.length = 0;
renderer.drawImpactOverlay(graphics, earth, 0, 0, 300, { now: 6000 });
assert.equal(commands.length, 0, 'Reduced motion omits particle trails, crowns and landings');
console.log(
  'Canvas choreography OK: all phases, adaptive tiers, finite geometry, deterministic scrubbing and reduced motion.',
);

// On an oblique pass the plasma trails relative velocity, even when the meteor
// projects onto the center of the globe. A head-on pass has no sideways tail.
const airTarget = {
  ...earth,
  position: [0, 0, 0],
  velocity: [0, 0, 0],
  environment: { temperature_k: 288, dry_pressure_bar: 1 },
};
const au = 149597870.7;
const incoming = {
  id: 'entry',
  parent: earth.id,
  kind: 'asteroid',
  radius: 1,
  position: [0, (earth.radius + 6) / au, 0],
  velocity: [-12, -10, 0].map((v) => (v * 86400) / au),
};
const gradients = [];
// Track the Canvas transform so alignment is checked in screen coordinates.
const transforms = [];
let pose = { x: 0, y: 0, angle: 0, scale: 1 };
function screenPoint(x, y) {
  const cos = Math.cos(pose.angle),
    sin = Math.sin(pose.angle);
  return [pose.x + pose.scale * (x * cos - y * sin), pose.y + pose.scale * (x * sin + y * cos)];
}
const pen = new Proxy(graphics, {
  get(g, key) {
    if (key === 'createLinearGradient')
      return (x, y, endX, endY) => {
        gradients.push([...screenPoint(x, y), ...screenPoint(endX, endY)]);
        return { addColorStop() {} };
      };
    return (...args) => {
      if (key === 'save') transforms.push({ ...pose });
      if (key === 'restore') pose = transforms.pop();
      if (key === 'translate') [pose.x, pose.y] = screenPoint(...args);
      if (key === 'rotate') pose.angle += args[0];
      if (key === 'scale') pose.scale *= args[0];
      return g[key](...args);
    };
  },
});
renderer.reducedMotion = false;
renderer.drawIncoming(pen, airTarget, [incoming], 0, 0, 200, { now: 400 });
assert.equal(gradients.length, 1);
assert(gradients[0][2] > gradients[0][0]);
assert(Math.abs(gradients[0][3] - gradients[0][1]) < 1e-9);
gradients.length = 0;
renderer.drawIncoming(pen, airTarget, [{ ...incoming, velocity: [0, -0.01, 0] }], 0, 0, 200, {
  now: 400,
});
assert.equal(gradients.length, 0);
commands.length = 0;
renderer.drawIncoming(
  pen,
  airTarget,
  [{ ...incoming, position: incoming.position.map((v) => -v) }],
  0,
  0,
  200,
  { now: 400 },
);
assert.equal(commands.length, 0);
renderer.observeImpacts({ bodies: [airTarget, incoming], events: [] }, true);
renderer.observeImpacts({
  bodies: [airTarget],
  events: [{ ...effect.event, id: 'landfall', removed: incoming.id }],
});
assert.equal(
  R.impactAge(renderer.activeImpacts(earth.id, 0)[0], 0),
  0,
  'A tracked meteor must not replay its approach after contact',
);
assert.equal(
  renderer.impactMaterial(airTarget, [1, 0, 0], { pre_contact: { material: 'rock' } }),
  'rock',
  'Use the material at contact even if the site later floods',
);
assert.equal(
  renderer.impactMaterial(earth, [0, -1, 0], { pre_contact: { material: 'water' } }),
  'water',
);
console.log(
  'Live entry OK: velocity-aligned wake, end-on flight, occlusion, continuity at contact and pre-impact material.',
);

// O fogo nasce na própria rocha. Uma aproximação retilínea uniforme
// deve percorrer passos iguais antes e depois de acender, sem outra queda.
renderer.impactVisuals.clear();
const shot = {
  ...incoming,
  id: 'meteor-test',
  velocity: [-12, -16, 0].map((v) => (v * 86400) / au),
};
const normal = [0.6, 0.8, 0];
const daysPerSecond = 0.01;
const distanceKm = 20 * 86400 * daysPerSecond;
const samples = [];
for (let i = 0; i <= 12; i++) {
  const gap = ((12 - i) * distanceKm) / 10;
  shot.position = normal.map((n) => (n * (earth.radius + shot.radius + gap)) / au);
  const options = { daysPerSecond, now: i * 100 };
  const frame = renderer.meteorFrame(airTarget, shot, options);
  samples.push(frame);
  assert(Math.abs(frame.point[0] - 0.6 * (1 + gap / distanceKm)) < 1e-9);
  assert(Math.abs(frame.point[1]) < 1e-9);
  for (const available of [true, false]) {
    renderer.available = available;
    gradients.length = 0;
    commands.length = 0;
    renderer.drawIncoming(pen, airTarget, [shot], 0, 0, 200, options);
    const [, x, y] = commands.find(([op]) => op === 'translate');
    assert.equal(x, frame.point[0] * 200);
    if (frame.strength > 0.08) {
      const [startX, startY, tailX] = gradients[0];
      assert.equal(startX, x);
      assert.equal(startY, y);
      assert(tailX > startX);
    }
  }
}
assert.equal(samples[0].strength, 0);
assert(samples[7].strength > 0 && samples[7].strength < samples.at(-1).strength);
const entryEvent = { ...effect.event, id: 'short-entry', normal, removed: shot.id, speed_kms: 20 };
renderer.observeImpacts({ bodies: [airTarget], events: [entryEvent] });
const contact = renderer.impactVisuals.get(entryEvent.id);
assert.equal(R.impactAge(contact, 0), 0);
assert(!renderer.entryDistances.has(shot.id));
renderer.available = true;
renderer.impactVisuals.clear();
const behindLimb = R.worldToSurface(earth, [Math.sqrt(0.96), -0.2, 0], 0);
renderer.impactVisuals.set('limb', { ...effect, point: behindLimb });
commands.length = 0;
renderer.drawImpactOverlay(graphics, earth, 0, 0, 300, { now: effect.born + 1550 });
assert(
  commands.some(([op, x, y]) => op === 'arc' && Math.hypot(x, y) > 300),
  'Lofted debris can clear the horizon while its contact point remains hidden',
);

// The laboratory launches all three mixtures as asteroids. Their visible
// differences must follow composition, including before plasma ignition.
function entryPalette(composition, strength) {
  const colors = [];
  const brush = new Proxy(graphics, {
    get: (g, k) =>
      k === 'createLinearGradient' || k === 'createRadialGradient'
        ? () => ({ addColorStop: (t, color) => colors.push(color) })
        : g[k],
  });
  R.drawMeteorHead(brush, 90, 50, 1, 1, 5, 300, false, strength, { kind: 'asteroid', composition });
  return colors;
}
const icyMix = { water: 70, metal: 5, rock: 25 },
  metalMix = { metal: 90, rock: 10, water: 0 };
assert.equal(entryPalette(metalMix, 0).length, 0);
assert(entryPalette(icyMix, 0).length > 0);
assert.notDeepEqual(entryPalette(icyMix, 1), entryPalette(metalMix, 1));
assert.notDeepEqual(entryPalette(metalMix, 1), entryPalette({ rock: 100 }, 1));
assert.deepEqual(entryPalette(icyMix, 1), entryPalette(icyMix, 1));
console.log('Entry palettes OK: icy coma above the atmosphere and distinct plasma colors.');

function plasmaFrame(now, reduced) {
  commands.length = 0;
  gradients.length = 0;
  R.drawMeteorHead(pen, 90, 50, 3, -4, 5, now, reduced, 1);
  assert.equal(transforms.length, 0);
  const [x, y, endX, endY] = gradients[0];
  assert(endX < x && endY > y);
  assert(Math.abs((endX - x) * 4 + (endY - y) * 3) < 1e-8);
  return commands.filter(([op]) => op === 'translate');
}
const fullWake = plasmaFrame(400, false);
assert.notDeepEqual(fullWake, plasmaFrame(500, false));
assert.deepEqual(fullWake, plasmaFrame(400, false));
const quietWake = plasmaFrame(400, true);
assert.deepEqual(quietWake, plasmaFrame(500, true));
assert(quietWake.length < fullWake.length);
