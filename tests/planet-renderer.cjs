const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const calls = [],
  constants = new Map();
const gl = new Proxy(
  {},
  {
    get: (target, key) => {
      if (/^[A-Z0-9_]+$/.test(key)) {
        if (!constants.has(key)) constants.set(key, constants.size + 1);
        return constants.get(key);
      }
      if (key === 'getShaderParameter' || key === 'getProgramParameter') return () => true;
      if (key === 'getUniformLocation') return (_, name) => name;
      if (key === 'getAttribLocation') return () => 0;
      if (String(key).startsWith('create')) return () => ({});
      return (...args) => {
        calls.push([key, ...args]);
      };
    },
  },
);
const contextEvents = {};
const canvas = {
  width: 0,
  height: 0,
  getContext: () => gl,
  addEventListener(name, handler) {
    contextEvents[name] ??= handler;
  },
};
const env = {
  window: { devicePixelRatio: 1, ORBITA_PLANET_ASSETS: { earth: 'data:image/png;base64,example' } },
  document: { createElement: () => canvas },
  WebGLRenderingContext: function () {},
  Image: class {
    set src(value) {
      this.onload();
    }
  },
};
vm.createContext(env);
for (const file of ['collisions', 'planet-renderer'])
  vm.runInContext(fs.readFileSync('static/' + file + '.js', 'utf8'), env);
const R = env.window.OrbitaPlanetRenderer,
  renderer = new R();
assert(renderer.available);
assert(renderer.earthReady);
let images = 0;
const target = {
  drawImage(...args) {
    images++;
    assert(args.slice(1).every(Number.isFinite));
  },
};
for (const name of [
  'Terra',
  'Lua',
  'Júpiter',
  'Saturno',
  'Marte',
  'Vênus',
  'Urano',
  'Netuno',
  'Sol',
]) {
  const body = {
    name,
    color: '#aabbcc',
    kind: name === 'Sol' ? 'star' : name === 'Lua' ? 'moon' : 'planet',
  };
  assert(
    renderer.draw(target, body, 100, 100, 80, { time: 10, yaw: 0.3, pitch: 0.5, light: [1, 0, 0] }),
  );
  const m = R.viewMatrix(0.3, 0.5);
  for (let c = 0; c < 3; c++)
    assert(Math.abs(Math.hypot(...m.slice(c * 3, c * 3 + 3)) - 1) < 1e-12);
}
assert.equal(images, 9);
assert(calls.some((call) => call[0] === 'uniform1f' && call[1] === 'uHasSun' && call[2] === 1));
renderer.draw(target, { name: 'Terra', kind: 'planet', color: '#aabbcc' }, 0, 0, 50, {
  time: 0,
  light: null,
});
assert(calls.some((call) => call[0] === 'uniform1f' && call[1] === 'uHasSun' && call[2] === 0));
assert.equal(renderer.draw(target, { name: 'Terra' }, 0, 0, 1), false);
const fallback = { window: {}, document: { createElement: () => canvas } };
vm.createContext(fallback);
vm.runInContext(fs.readFileSync('static/planet-renderer.js', 'utf8'), fallback);
assert.equal(new fallback.window.OrbitaPlanetRenderer().available, false);
// Canvas fallback must retain both pixel buffers on the renderer after image callbacks.
{
  const assets = { earth: 'land', earthClouds: 'clouds' };
  const pixels = {
    window: { ORBITA_PLANET_ASSETS: assets },
    Image: class {
      width = 1;
      height = 1;
      set src(value) {
        this.value = value;
        this.onload();
      }
    },
    document: {
      createElement() {
        let image;
        return {
          getContext: () => ({
            drawImage(source) {
              image = source;
            },
            getImageData: () => ({ data: image.value }),
          }),
        };
      },
    },
  };
  vm.runInNewContext(fs.readFileSync('static/planet-renderer.js', 'utf8'), pixels);
  const globe = new pixels.window.OrbitaPlanetRenderer({ deferGraphics: true });
  assert.equal(globe.earthPixels.data, assets.earth);
  assert.equal(globe.cloudPixels.data, assets.earthClouds);
}
console.log(
  'Planet renderer OK: all nine profiles, matrices, texture upload, lighting, no-Sun mode, LOD and WebGL unavailability. (Mock WebGL API.)',
);
for (const file of ['initial-state', 'lab-profiles', 'lab'])
  vm.runInContext(fs.readFileSync(`static/${file}.js`, 'utf8'), env);
const gasBody = env.window.ORBITA_INITIAL.bodies.find((b) => b.name === 'Júpiter');
gasBody.environment.probe_pressure_bar = 100;
calls.length = 0;
assert(renderer.draw(target, gasBody, 100, 100, 80, { time: 0, light: [1, 0, 0] }));
assert(calls.some((c) => c[0] === 'uniform1f' && c[1] === 'uLabSteam' && c[2] === 0));
console.log(
  'Giant probe rendering OK: consulting a deep layer does not create a surface vapor overlay.',
);
let visualClock = 1000;
env.performance = { now: () => visualClock };
const earthVisual = env.window.ORBITA_INITIAL.bodies.find((b) => b.name === 'Terra');
const event = {
  id: 'visual-1',
  survivor: earthVisual.id,
  normal: [0, 1, 0],
  time: 0,
  energy_j: 1e25,
};
renderer.observeImpacts({ bodies: [earthVisual], events: [] }, true);
renderer.observeImpacts({ bodies: [earthVisual], events: [event] });
assert(renderer.hasActiveEffects(earthVisual.id));
visualClock = 1500;
calls.length = 0;
earthVisual.environment.craters = [
  { time: 0, diameter_km: 300, energy_j: 1e25, normal: [0, 1, 0] },
  { time: 0, diameter_km: 200, energy_j: 1e24, normal: [1, 0, 0] },
];
renderer.draw(target, earthVisual, 100, 100, 80, { time: 0, yaw: 0, pitch: 0 });
assert(calls.some((c) => c[0] === 'uniform1f' && c[1] === 'uBlastPower' && c[2] > 0));
const sites = calls.find((c) => c[0] === 'uniform4fv' && c[1] === 'uCraterSites[0]')[2];
assert(sites[3] > 0 && sites[7] > 0);
assert.equal(sites.length, 32);
let overlayCalls = 0;
const graphics = new Proxy(
  {},
  {
    get: (_, key) =>
      key === 'createRadialGradient' || key === 'createLinearGradient'
        ? () => ({ addColorStop() {} })
        : (...args) => {
            overlayCalls++;
            for (const arg of args) if (typeof arg === 'number') assert(Number.isFinite(arg));
          },
    set: () => true,
  },
);
renderer.drawImpactOverlay(graphics, earthVisual, 100, 100, 80, { time: 0, yaw: 0, pitch: 0 });
assert(overlayCalls > 0);
overlayCalls = 0;
renderer.drawImpactOverlay(graphics, earthVisual, 100, 100, 80, {
  time: 0,
  yaw: Math.PI,
  pitch: 0,
});
assert.equal(overlayCalls, 0, 'Far-side explosions must not shine through the planet.');
renderer.observeImpacts({ bodies: [earthVisual], events: [event] });
assert.equal(renderer.activeImpacts(earthVisual.id).length, 1);
renderer.observeImpacts({ bodies: [earthVisual], events: [event] }, true);
assert(!renderer.hasActiveEffects(earthVisual.id));
renderer.observeImpacts({ bodies: [earthVisual], events: [event] });
assert(!renderer.hasActiveEffects(earthVisual.id));
renderer.observeImpacts({ bodies: [earthVisual], events: [{ ...event, id: 'visual-2' }] });
visualClock += R.IMPACT_DURATION + 1000;
assert(!renderer.hasActiveEffects(earthVisual.id));
console.log(
  'Impact visuals OK: multiple saved crater sites, surface blast uniforms, finite overlay geometry, far-side occlusion, wall-clock expiry, event deduplication and no replay after load.',
);

// A historical globe must never replay the live impact animation.
calls.length = 0;
renderer.draw(target, earthVisual, 100, 100, 80, { time: 0, comparison: true });
assert(calls.some((c) => c[0] === 'uniform1f' && c[1] === 'uBlastPower' && c[2] === 0));
for (const key of ['uBiosphere', 'uCities', 'uDust', 'uCivilDamage'])
  assert(calls.some((c) => c[0] === 'uniform1f' && c[1] === key && Number.isFinite(c[2])));
console.log('Persistent visual uniforms and impact-free comparison rendering OK.');

// Restoration must rebuild GPU objects without losing live impacts or spin locks.
renderer.freezeRotation(earthVisual, 5, 'lab');
const lockedTime = renderer.rotationTime(earthVisual, 20);
const originalProgram = renderer.program;
let prevented = false;
contextEvents.webglcontextlost({
  preventDefault() {
    prevented = true;
  },
});
assert(prevented);
assert.equal(renderer.available, false);
assert.equal(renderer.earthReady, false);
assert.equal(renderer.draw(target, earthVisual, 0, 0, 100), false);
contextEvents.webglcontextrestored();
assert(renderer.available && renderer.earthReady);
assert.notEqual(renderer.program, originalProgram);
assert.equal(renderer.rotationTime(earthVisual, 20), lockedTime);
assert.equal(
  renderer.activeImpacts(earthVisual.id).length,
  0,
  'Restoration must not replay old impacts.',
);
const moonTypes = new Set();
for (const name of [
  'Io',
  'Europa',
  'Ganymede',
  'Callisto',
  'Titan',
  'Enceladus',
  'Iapetus',
  'Triton',
]) {
  calls.length = 0;
  const body = { id: name, name, kind: 'moon', color: '#c6cbd4', mass: 1e-8, radius: 1500 };
  assert(renderer.draw(target, body, 0, 0, 100, { time: 0, light: [1, 0, 0] }));
  const p = R.profile(body);
  moonTypes.add(p.type);
  assert(calls.some((c) => c[0] === 'uniform1f' && c[1] === 'uType' && c[2] === p.type));
  assert(
    calls.some((c) => c[0] === 'uniform1f' && c[1] === 'uSurfaceSeed' && Number.isFinite(c[2])),
  );
}
assert(moonTypes.size >= 5);
assert.notEqual(R.profile({ name: 'Mercúrio' }).type, R.profile({ name: 'Lua' }).type);
assert.notEqual(
  R.profile({ name: 'Phobos', kind: 'moon' }).seed,
  R.profile({ name: 'Deimos', kind: 'moon' }).seed,
);
assert.equal(
  R.profile({ name: 'Titã', kind: 'moon' }).type,
  R.profile({ name: 'Titan', kind: 'moon' }).type,
);
console.log(
  'Surface materials and GPU recovery OK: distinct moon families/seeds, aliases, Mercury material, rebuilt resources and preserved rotation lock.',
);

const crops = [],
  output = {
    drawImage(...args) {
      crops.push(args.slice(1));
    },
  };
const world = { id: 'buffer-test', name: 'Marte', kind: 'planet', color: '#bb6644' };
renderer.draw(output, world, 0, 0, 240, { time: 0 });
const allocated = canvas.width;
renderer.draw(output, world, 50, 50, 10, { time: 0 });
assert.equal(
  canvas.width,
  allocated,
  'Drawing a small moon must reuse the existing GPU allocation.',
);
const crop = crops.at(-1);
assert.equal(crop.length, 8);
assert(crop[2] < allocated);
assert.equal(
  crop[1] + crop[3],
  canvas.height,
  'Source crop must follow WebGL bottom-left viewport coordinates.',
);
for (let i = 0; i < 30; i++) renderer.recordDrawCost(45);
renderer.draw(output, world, 0, 0, 240, { time: 0 });
assert(crops.at(-1)[2] <= 384, 'Expensive surface views must also receive adaptive resolution.');
console.log(
  'GPU buffer regression OK: shared allocation, viewport crop and adaptive resolution outside impacts.',
);

// Cached materials upload once, invalidate paused previews and recover with GL.
env.window.ORBITA_PLANET_ASSETS.surfaces = Object.fromEntries(
  ['Lua', 'Mercúrio', 'Ganymede', 'Callisto', 'Vênus', 'Titan'].map((name) => [
    name,
    'data:image/png;base64,material',
  ]),
);
const materialBody = {
  id: 'cached-moon',
  name: 'Lua',
  kind: 'moon',
  radius: 1737,
  color: '#aaaaaa',
};
calls.length = 0;
const beforeMaterial = renderer.materialRevision;
renderer.draw(target, materialBody, 100, 100, 100, { time: 0 });
assert(calls.some((c) => c[0] === 'uniform1f' && c[1] === 'uSurfaceReady' && c[2] === 1));
assert.equal(calls.filter((c) => c[0] === 'generateMipmap').length, 1);
assert(
  renderer.materialRevision > beforeMaterial,
  'A loaded map must refresh a paused inspection.',
);
for (let i = 0; i < 8; i++)
  renderer.draw(target, materialBody, 100, 100, 100, { time: 0, yaw: i * 0.1 });
assert.equal(
  calls.filter((c) => c[0] === 'generateMipmap').length,
  1,
  'Camera motion must not rebuild surface textures.',
);
for (const name of ['Júpiter', 'Saturno', 'Urano', 'Netuno', 'Vênus', 'Titan']) {
  calls.length = 0;
  renderer.draw(
    target,
    { name, kind: name === 'Titan' ? 'moon' : 'planet', color: '#bb9977' },
    100,
    100,
    100,
    { time: 0 },
  );
  assert(
    calls.some((c) => c[0] === 'uniform1f' && c[1] === 'uSurfaceReady' && c[2] === 0),
    'The live atmosphere shader must not be bypassed by a cached ' + name + ' haze.',
  );
}
contextEvents.webglcontextlost({ preventDefault() {} });
contextEvents.webglcontextrestored();
assert.equal(renderer.surfaceTextures.size, 0);
calls.length = 0;
renderer.draw(target, materialBody, 100, 100, 100, { time: 0 });
assert.equal(calls.filter((c) => c[0] === 'generateMipmap').length, 1);
console.log(
  'Albedo cache OK: one upload per material, no regeneration while rotating, paused-view invalidation, live Venus/Titan haze and context restoration.',
);
// Atmospheric time remains independent of locked terrain and deterministic in comparisons.
const weatherBody = { id: 'weather-earth', name: 'Terra', kind: 'planet', color: '#88aaff' };
renderer.freezeRotation(weatherBody, 7);
assert.equal(renderer.rotationTime(weatherBody, 99), 7);
assert.equal(renderer.weatherTime(weatherBody, { now: 60000 }), 60);
assert.equal(renderer.weatherTime(weatherBody, { now: 60000, comparison: true }), 0);
assert.equal(renderer.weatherTime(weatherBody, { now: 60000, bake: true }), 0);
assert(renderer.weatherFrame(weatherBody, 1000) !== renderer.weatherFrame(weatherBody, 2000));
assert.equal(renderer.weatherFrame({ name: 'Lua' }, 2000), 0);
assert.notEqual(
  renderer.weatherFrame({ name: 'Sol', kind: 'star' }, 1000),
  renderer.weatherFrame({ name: 'Sol', kind: 'star' }, 2000),
  'Stellar activity must invalidate stationary close-up frames',
);
renderer.reducedMotion = true;
assert.equal(renderer.weatherTime(weatherBody, { now: 60000 }), 0);
assert.equal(renderer.weatherFrame(weatherBody, 2000), 0);
renderer.reducedMotion = false;
// Exercise the same projected sizes and wheel limits as the live exploration scene.
const { createApplicationState } = require('../src/ui/app/state.js');
const { projectedBodyRadius } = require('../src/ui/app/apparent-size.js');
const { zoomScene } = require('../src/ui/app/zoom.js');
const { KM_PER_AU } = require('../src/core/physics/units.js');
const { navigationState, sceneState, simulationSession } = createApplicationState();
Object.assign(navigationState, {
  systemRoot: 'earth',
  selected: 'earth',
  viewMode: 'system',
  targetDistance: 0.1,
});
Object.assign(sceneState, { width: 1440, height: 900 });
simulationSession.snapshot = { bodies: [{ id: 'earth', radius: 6371 }] };
const earthBody = { kind: 'planet', radius: 6371 };
const distant = projectedBodyRadius(earthBody, { scale: 10000 }, navigationState, sceneState),
  near = projectedBodyRadius(earthBody, { scale: 15000000 }, navigationState, sceneState);
assert(
  near > 400 && near > distant * 5,
  'Exploration must permit a screen-filling planet beyond the old 65px cap.',
);
zoomScene(1e-9, { navigationState, simulationSession });
assert(
  navigationState.targetDistance >= 6371 / KM_PER_AU && navigationState.targetDistance < 0.0001,
  'Close zoom respects the focused physical radius.',
);
console.log(
  'Weather and close exploration OK: independent animation, comparison, reduced motion, projected size and camera bounds.',
);

// Reproduce the Earth reservoir ceiling through the real intervention and draw path.
{
  const Lab = env.window.OrbitaLab,
    earth = JSON.parse(
      JSON.stringify(env.window.ORBITA_INITIAL.bodies.find((b) => b.name === 'Terra')),
    );
  const state = { time: 0, bodies: [earth] },
    area = 4 * Math.PI * (earth.radius * 1000) ** 2;
  const waterUniform = () => {
    calls.length = 0;
    renderer.draw(target, earth, 0, 0, 80, { time: 0 });
    return calls.find((c) => c[0] === 'uniform1f' && c[1] === 'uLabWater')[2];
  };
  assert(waterUniform() < 0.001, 'Original Earth keeps its geographic continents');
  const baseline = Lab.analyse(earth, state).coverage;
  Lab.apply(state, {
    target: earth.id,
    action: 'water',
    liters: area * 3800 * 1000 * (1 - baseline) * 0.5,
    water_temperature_c: 20,
  });
  const partial = waterUniform();
  assert(partial > 0.45 && partial < 0.55, 'Added water fills the remaining dry fraction');
  Lab.apply(state, {
    target: earth.id,
    action: 'water',
    liters: area * 3800 * 1000,
    water_temperature_c: 20,
  });
  assert.equal(Lab.analyse(earth, state).coverage, 1);
  assert.equal(waterUniform(), 1, 'Continents can all flood');
  assert.equal(renderer.impactMaterial(earth, [1, 0, 0]), 'water');
  earth.environment.temperature_k = 700;
  assert.equal(waterUniform(), 0, 'Vapor must not paint a liquid ocean');
  earth.environment.temperature_k = 250;
  assert.equal(waterUniform(), 0, 'Frozen water must not paint a liquid ocean');
  earth.environment.temperature_k = 288.15;
  earth.environment.dry_pressure_bar = 0;
  console.log(
    'Earth flood OK: original continents, progressive inundation, full ocean, water impacts and phase changes.',
  );
}

// Back fragments must be copied before drawing the host into the shared canvas.
{
  const order = [],
    originalDebris = renderer.drawDebris;
  renderer.drawDebris = function (ctx, b, x, y, r, o, front) {
    if (b.id !== 'host') return;
    if (!front)
      this.draw(
        ctx,
        { id: 'fragment', name: 'Fragmento', kind: 'moon', color: '#c7b8a1' },
        0,
        0,
        15,
        { comparison: true, fragmentHeat: 0.8 },
      );
    order.push(front ? 'front' : 'back');
  };
  calls.length = 0;
  renderer.draw(
    {
      drawImage() {
        order.push('copy');
      },
    },
    { id: 'host', name: 'Terra', kind: 'planet', color: '#ffffff' },
    0,
    0,
    80,
    { comparison: true },
  );
  renderer.drawDebris = originalDebris;
  assert.deepEqual(order, ['copy', 'back', 'copy', 'front']);
  const heat = calls
    .filter((c) => c[0] === 'uniform1f' && c[1] === 'uFragmentHeat')
    .map((c) => c[2]);
  assert.deepEqual(heat, [0.8, 0], 'Fragment heat must not leak into parent');
  console.log('Fragment GPU composition OK: back/host/front order and isolated molten material.');
}

{
  const body = {
    id: 'giant-target',
    name: 'Terra',
    kind: 'planet',
    radius: 6371,
    mass: 3e-6,
    color: '#6598c4',
  };
  const event = {
    id: 'giant-event',
    survivor: body.id,
    removed: 'moon',
    normal: [1, 0, 0],
    time: 0,
    energy_j: 1e30,
    impactor_radius_km: 1737,
    ejected_mass_solar: 1e-8,
  };
  const effect = { event, born: 1000, point: [1, 0, 0], ...R.impactEnvelope(body, event) };
  assert(effect.giant);
  assert.equal(R.impactAge(effect, 1000), 0, 'Giant impact has no replayed approach');
  assert(
    Math.abs(effect.contactScale - 1737 / 6371) < 1e-12,
    'Contact flash follows projectile radius',
  );
  renderer.impactVisuals.set(event.id, effect);
  assert.equal(renderer.impactView(body, 1100), null, 'No meteor close-up on giant collision');
  calls.length = 0;
  renderer.draw(target, body, 0, 0, 80, { now: 1100, time: 0 });
  assert(
    calls.some((c) => c[0] === 'uniform1f' && c[1] === 'uBlastPower' && c[2] > 0),
    'Excavation and shock remain animated',
  );
  assert(
    calls.some((c) => c[0] === 'uniform1f' && c[1] === 'uGiantImpact' && c[2] === 1),
    'Giant collisions use their own volume model',
  );
  assert(
    calls.some(
      (c) => c[0] === 'uniform1f' && c[1] === 'uBlastScale' && Math.abs(c[2] - 1737 / 6371) < 1e-12,
    ),
  );
  assert(calls.some((c) => c[0] === 'uniform1f' && c[1] === 'uGiantVapor' && c[2] === 1));
  // Uma aproximação lenta pode deixar o limite adaptativo em apenas 128 px.
  const previousLimit = renderer.encounterResolution;
  renderer.recordDrawCost(550, 512);
  // Only the visible rectangle is shaded, even with an off-screen origin.
  calls.length = 0;
  let copy;
  renderer.draw(
    {
      drawImage(...args) {
        copy = args;
      },
    },
    body,
    -80,
    120,
    400,
    { now: 1100, time: 0, viewport: [640, 360] },
  );
  assert.equal(copy[3], 640, 'O contato Lua–Terra mantém a resolução do recorte visível');
  renderer.encounterResolution = previousLimit;
  const offset = calls.find((c) => c[1] === 'uViewOffset')[2];
  assert(Math.abs(offset[0] - 1) < 1e-6 && Math.abs(offset[1] + 0.15) < 1e-6);
  assert.deepEqual(copy.slice(-4), [0, -140, 640, 640]);
  const scissor = calls.findIndex((c) => c[0] === 'scissor');
  const disable = calls.findIndex((c) => c[0] === 'disable' && c[1] === gl.SCISSOR_TEST);
  assert(scissor >= 0 && disable > scissor);
  assert.deepEqual(
    calls
      .slice(scissor, disable)
      .filter(([name]) => name === 'drawArrays' || name === 'bindFramebuffer')
      .map(([name, target, framebuffer]) => (name === 'bindFramebuffer' ? framebuffer : name)),
    [renderer.impactTarget.framebuffer, 'drawArrays', null, 'drawArrays'],
    'A superfície e o vapor respeitam o mesmo recorte, primeiro na textura e depois no canvas',
  );
  renderer.reducedMotion = true;
  calls.length = 0;
  renderer.draw(target, body, 0, 0, 80, { now: 1100, time: 0 });
  assert(
    calls.some((c) => c[0] === 'uniform1f' && c[1] === 'uGiantVapor' && c[2] === 0),
    'Reduced motion omits transient planetary vapor',
  );
  renderer.reducedMotion = false;
  const meteor = R.impactEnvelope(body, { energy_j: 1e22, impactor_radius_km: 2 });
  assert.equal(meteor.giant, false);
  assert(
    R.impactAge({ ...meteor, born: 1000 }, 1000) < 0,
    'Small meteors retain their cinematic approach',
  );
  assert(
    R.impactEnvelope(body, { impactor_radius_km: 1000 }).giant,
    'Large historical events without ejecta metadata are recognized',
  );
  renderer.impactVisuals.delete(event.id);
  console.log(
    'Giant collision OK: radius-scaled contact, separate planetary vapor, reduced motion, no meteor replay/close-up and small meteor behavior preserved.',
  );
}

// Giant impacts relax to a sphere; historical crater metadata cannot cut it open.
const giantShape = {
  giant: true,
  contactScale: 0.27,
  scale: 0.2,
  power: 1,
  point: [1, 0, 0],
  born: 0,
  duration: 28000,
  event: { survivor: earthVisual.id, time: 0 },
};
assert.equal(R.impactStrain(giantShape, 0), 0);
assert(R.impactStrain(giantShape, 1) > 0);
assert(R.impactStrain(giantShape, 3) < 0, 'A weaker rebound follows the compression');
for (let age = 0; age <= 19; age += 0.1) {
  const strain = R.impactStrain(giantShape, age);
  assert(Number.isFinite(strain) && Math.abs(strain) < 0.13);
  const axial = 1 - strain,
    radial = 1 / Math.sqrt(axial);
  assert(
    Math.abs(axial * radial * radial - 1) < 1e-12,
    'Shape relaxation preserves the surviving volume',
  );
  assert.equal(R.impactStrain(giantShape, age, true), 0, 'Reduced motion keeps a spherical globe');
}
for (const age of [14, 19, 100]) assert.equal(R.impactStrain(giantShape, age), 0);
assert.equal(R.impactStrain({ ...giantShape, giant: false }, 1), 0);
renderer.impactVisuals.clear();
renderer.impactVisuals.set('relaxation', giantShape);
earthVisual.environment.craters = [
  { time: 0, diameter_km: 0, energy_j: 1e30, normal: [1, 0, 0], fracture_radius: 0.85 },
];
function shapeAt(options) {
  calls.length = 0;
  renderer.draw(target, earthVisual, 0, 0, 80, { time: 0, ...options });
  return Array.from(calls.find((c) => c[1] === 'uImpactShape')[2]);
}
const deformed = shapeAt({ now: 2000 });
assert(deformed[3] > 0);
assert.deepEqual(
  shapeAt({ now: 2000 }),
  deformed,
  'A frozen presentation clock preserves the shape',
);
assert.equal(shapeAt({ now: 23000 })[3], 0);
assert.equal(shapeAt({ now: 29000 })[3], 0, 'Expiry must not reopen saved scars');
assert.equal(shapeAt({ now: 2000, comparison: true })[3], 0);
renderer.observeImpacts({ bodies: [earthVisual], events: [] }, true);
assert.equal(
  shapeAt({ now: 2000 })[3],
  0,
  'Loading an old fractured world restores a complete globe',
);
console.log(
  'Impact relaxation OK: bounded compression/rebound, volume preservation, pause, reduced motion, comparison, expiry and legacy scars.',
);

const gentle = R.impactEnvelope(earthVisual, { energy_j: 1e26, impactor_radius_km: 1700 });
const violent = R.impactEnvelope(earthVisual, { energy_j: 1e31, impactor_radius_km: 1700 });
assert(violent.strength > gentle.strength, 'Contact energy controls the deformation');
const dense = R.impactEnvelope(
  { ...earthVisual, mass: earthVisual.mass * 4 },
  { energy_j: 1e31, impactor_radius_km: 1700 },
);
assert(dense.relaxation < violent.relaxation, 'Stronger gravity shortens the recovery time');
let switches = 0,
  lastSign = 1;
for (let age = 0.05; age < 14; age += 0.05) {
  const sign = Math.sign(R.impactStrain(giantShape, age));
  if (sign && sign !== lastSign) {
    switches++;
    lastSign = sign;
  }
}
assert.equal(switches, 1, 'A single weak rebound replaces repeated elastic oscillation');
renderer.impactVisuals.set('gentle-motion', giantShape);
renderer.reducedMotion = true;
shapeAt({ now: 2000 });
assert(
  calls.some((c) => c[1] === 'uGiantImpact' && c[2] === 2),
  'Reduced motion disables advection without replaying the meteor plume',
);
renderer.reducedMotion = false;
console.log(
  'Fluid recovery OK: energy sensitivity, gravity timing, single rebound and reduced-motion material state.',
);

// Live orbital draws resolve a separate world-space tide for each participant.
{
  const host = {
    id: 'host',
    name: 'Terra',
    color: '#4477aa',
    kind: 'planet',
    mass: 3e-6,
    radius: 6371,
    position: [0, 0, 0],
    velocity: [0, 0, 0],
  };
  const moon = {
    id: 'incoming',
    name: 'Lua',
    color: '#aaaaaa',
    kind: 'moon',
    mass: 3.7e-8,
    radius: 1737,
    position: [10000 / 149597870.7, 0, 0],
    velocity: [-0.001, 0, 0],
  };
  const canvas2d = new Proxy({}, { get: () => () => {}, set: () => true });
  const tide = (body) => {
    calls.length = 0;
    renderer.draw(canvas2d, body, 0, 0, 100, { approachBodies: [host, moon] });
    return calls.find((c) => c[1] === 'uTide')[2];
  };
  const large = tide(host),
    small = tide(moon);
  assert.equal(large[0], 1);
  assert.equal(small[0], -1);
  assert(small[3] > large[3] && large[3] > 0);
  moon.velocity[0] *= -1;
  assert.equal(tide(host)[3], 0);
  assert.equal(tide(moon)[3], 0);
}
