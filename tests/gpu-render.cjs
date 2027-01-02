/* Optional real GLSL validation. Python's standard ctypes calls system EGL/GLES;
   the game and the normal test runner have no Python or GPU-tool dependency.
   Usage: bash tests/gpu-render.sh [/tmp/orbita-renders] */
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm'),
  zlib = require('node:zlib');
const root = path.resolve(__dirname, '..');
const { decode } = require('../tools/png.cjs');
function decodeEarth() {
  const image = decode(fs.readFileSync(path.join(root, 'static/assets/earth-geography.png')), true);
  return { ...image, pixels: image.pixels.toString('base64') };
}
const materials = JSON.parse(
  fs.readFileSync(path.join(root, 'static/assets/surfaces/manifest.json')),
);
function loadSurface(name) {
  const file = path.join(root, 'static/assets/surfaces', materials.maps[name]);
  const image = decode(fs.readFileSync(file), true);
  return { ...image, pixels: image.pixels.toString('base64') };
}
function pngImage(width, height, pixels) {
  const crc = (buffer) => {
    let n = 0xffffffff;
    for (const byte of buffer) {
      n ^= byte;
      for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
    }
    return (n ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]),
      out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  const rows = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y++)
    pixels.copy(
      rows,
      y * (width * 4 + 1) + 1,
      (height - 1 - y) * width * 4,
      (height - y) * width * 4,
    );
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
let recorded = [],
  frameResolution = 256;
const gl = new Proxy(
  {},
  {
    get: (_, key) => {
      if (/^[A-Z0-9_]+$/.test(key)) return 1;
      if (key === 'getShaderParameter' || key === 'getProgramParameter') return () => true;
      if (key === 'getUniformLocation') return (_, name) => name;
      if (key === 'getAttribLocation') return () => 0;
      if (key === 'viewport')
        return (x, y, width) => {
          frameResolution = width;
        };
      if (String(key).startsWith('create')) return () => ({});
      if (String(key).startsWith('uniform'))
        return (name, ...args) =>
          recorded.push({
            name,
            kind: key,
            value: ArrayBuffer.isView(args.at(-1)) ? Array.from(args.at(-1)) : args.at(-1),
          });
      return () => {};
    },
  },
);
const atlasContext = {
  createImageData(w, h) {
    return { data: new Uint8ClampedArray(w * h * 4) };
  },
  putImageData() {},
};
const canvas = {
  width: 0,
  height: 0,
  getContext: (kind) => (kind === '2d' ? atlasContext : gl),
  addEventListener() {},
};
const target = new Proxy({}, { get: () => () => {} });
const env = {
  window: {
    devicePixelRatio: 1,
    ORBITA_PLANET_ASSETS: {
      earth: 'earth-geography',
      earthClouds: 'earth-clouds',
      surfaces: Object.fromEntries(
        Object.keys(materials.maps).map((name) => [name, 'baked-material']),
      ),
    },
  },
  document: { createElement: () => ({ ...canvas }) },
  WebGLRenderingContext: function () {},
  Image: class {
    set src(v) {
      this.onload();
    }
  },
  performance: { now: () => 1000 },
};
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
  vm.runInContext(fs.readFileSync(path.join(root, `static/${file}.js`), 'utf8'), env);
const R = env.window.OrbitaPlanetRenderer,
  renderer = new R(),
  frames = [];
for (const name of Object.keys(materials.maps))
  renderer.surfaceTextures.set(name, { ready: true, texture: {} });
const earthTexture = decodeEarth(),
  flipped = Buffer.from(earthTexture.pixels, 'base64'),
  geography = Buffer.alloc(flipped.length);
for (let y = 0; y < earthTexture.height; y++)
  flipped.copy(
    geography,
    y * earthTexture.width * 4,
    (earthTexture.height - 1 - y) * earthTexture.width * 4,
    (earthTexture.height - y) * earthTexture.width * 4,
  );
renderer.earthPixels = { width: earthTexture.width, height: earthTexture.height, data: geography };
const capture = (name, body, options = {}, radius = 200) => {
  recorded = [];
  assert(
    renderer.draw(target, body, 0, 0, radius, {
      time: 0,
      yaw: 0.35,
      pitch: 0.75,
      light: [0.52, 0.72, 0.46],
      now: 3000,
      ...options,
    }),
  );
  frames.push({ name, size: frameResolution, surface: bodyTexture(body), uniforms: recorded });
};
function bodyTexture(body) {
  const key = materials.maps[body.name]
    ? body.name
    : ['Lua', 'Mercúrio', 'Callisto', 'Ganymede'][Math.floor(R.profile(body).seed * 16) % 4];
  return body.exoplanet_class === 'gas' ||
    body.name === 'Terra' ||
    ['Vênus', 'Titan'].includes(body.name)
    ? null
    : materials.maps[key]
      ? key
      : null;
}
// Fast focused cloud render avoids traversing the exoplanet catalog.
if (process.argv[2] === 'earth-clouds') {
  const earth = env.window.ORBITA_INITIAL.bodies.find((b) => b.name === 'Terra');
  for (const [name, opts] of [
    ['Terra', {}],
    ['Pacifico', { yaw: 3.5 }],
    ['polo-norte', { pitch: 1.5 }],
    ['polo-sul', { pitch: -1.5 }],
    ['emenda', { yaw: Math.PI }],
    ['tempo-30', { now: 30000 }],
  ])
    capture(name, earth, opts);
  const base = frames[0],
    solid = (value) => ({
      width: 1,
      height: 1,
      pixels: Buffer.from([0, value, 0, 255]).toString('base64'),
    });
  for (const [name, air, green] of [
    ['limpa', 1, 0],
    ['densa', 1, 255],
    ['vacuo', 0, 255],
    ['vacuo-limpa', 0, 0],
  ])
    frames.push({
      ...base,
      name,
      clouds: solid(green),
      uniforms: base.uniforms.map((u) => (u.name === 'uAir' ? { ...u, value: air } : u)),
    });
  const a = decode(fs.readFileSync(path.join(root, 'static/assets/earth-clouds.png')), true);
  fs.writeFileSync(
    path.join(process.argv[3], 'input.json'),
    JSON.stringify({
      vertex: R.vertexShader,
      fragment: R.fragmentShader,
      earth: earthTexture,
      clouds: { ...a, pixels: a.pixels.toString('base64') },
      surfaces: {},
      frames,
    }),
  );
  return;
}
function captureStars() {
  const sun = env.window.ORBITA_INITIAL.bodies.find((b) => b.name === 'Sol');
  for (const seconds of [0, 12]) capture('Sol-' + seconds, sun, { now: seconds * 1000 });
  capture('estrela-azul', { ...sun, color: '#9bbcff' }, { now: 0 });
  capture('estrela-rubra', { ...sun, color: '#ff845b' }, { now: 0 });
  capture('Sol-orbital', sun, { now: 0, pixelRatio: 0.1 });
  capture('Sol-girado', sun, { now: 0, roll: Math.PI / 2 });
  renderer.reducedMotion = true;
  capture('Sol-reduzido-0', sun, { now: 0 });
  capture('Sol-reduzido-12', sun, { now: 12000 });
  renderer.reducedMotion = false;
  const stellarPoint = R.worldToSurface(sun, R.viewMatrix(0.35, 0.75).slice(6, 9), 0);
  renderer.impactVisuals.set('stellar-test', {
    born: 1000,
    point: stellarPoint,
    power: 1,
    scale: 0.045,
    duration: 20000,
    gravity: 274,
    event: { survivor: sun.id, time: 0, energy_j: 1e25 },
  });
  capture('Sol-impacto', sun, { now: 3000 });
  frames.push({
    name: 'Sol-impacto-referencia',
    size: frameResolution,
    surface: null,
    uniforms: recorded.map((u) => (u.name === 'uBlastPower' ? { ...u, value: 0 } : u)),
  });
  renderer.impactVisuals.clear();
}

function checkStars(images) {
  // Stellar activity changes real pixels, while reduced motion freezes it.
  assert.deepEqual(images.get('Sol-reduzido-0').pixels, images.get('Sol-reduzido-12').pixels);
  const firstSun = images.get('Sol-0'),
    laterSun = images.get('Sol-12');
  let activity = 0,
    corona = 0,
    outerActivity = 0;
  for (let y = 0; y < firstSun.size; y++)
    for (let x = 0; x < firstSun.size; x++) {
      const at = (y * firstSun.size + x) * 4,
        r = Math.hypot(
          (((x + 0.5) / firstSun.size) * 2 - 1) * 1.6,
          (((y + 0.5) / firstSun.size) * 2 - 1) * 1.6,
        );
      if (r < 0.9 && Math.abs(firstSun.pixels[at + 1] - laterSun.pixels[at + 1]) > 3) activity++;
      if (r > 1.03 && r < 1.25 && firstSun.pixels[at + 3] > 8) corona++;
      if (r > 1.4 && r < 1.58 && Math.abs(firstSun.pixels[at + 3] - laterSun.pixels[at + 3]) > 32)
        outerActivity++;
      if (r > 1.59)
        assert.equal(
          firstSun.pixels[at + 3],
          0,
          'Stellar corona must fade before the sprite boundary',
        );
    }
  assert(activity > firstSun.size ** 2 * 0.03, 'Stellar convection must animate');
  assert(corona > firstSun.size ** 2 * 0.01, 'Stellar corona must extend beyond the photosphere');
  assert(
    outerActivity > firstSun.size ** 2 * 0.001,
    'Eruptions must animate beyond the former texture boundary',
  );
  // A quarter turn of the camera must rotate the plasma loops along with the disk.
  const rolled = images.get('Sol-girado'),
    blue = images.get('estrela-azul'),
    red = images.get('estrela-rubra');
  let rotatedError = 0,
    coronalFlux = 0,
    warmth = 0,
    coolness = 0,
    samples = 0;
  for (let y = 0, n = firstSun.size; y < n; y++)
    for (let x = 0; x < n; x++) {
      const r = (Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) * 3.2) / n,
        at = (y * n + x) * 4;
      if (r > 1.02 && r < 1.35) {
        const rotated = ((n - 1 - x) * n + y) * 4;
        rotatedError += Math.abs(rolled.pixels[at + 3] - firstSun.pixels[rotated + 3]);
        coronalFlux += firstSun.pixels[rotated + 3];
      }
      if (r < 0.9) {
        warmth += red.pixels[at] - red.pixels[at + 2];
        coolness += blue.pixels[at + 2] - blue.pixels[at];
        samples++;
      }
    }
  assert(rotatedError < coronalFlux * 0.025, 'Coronal loops must not be fixed to the screen');
  assert(
    warmth > samples * 35 && coolness > samples * 25,
    'Stellar colors must retain their identity',
  );
  const orbital = images.get('Sol-orbital');
  assert(
    orbital.size <= 64 &&
      orbital.pixels[((orbital.size / 2) * orbital.size + orbital.size / 2) * 4 + 3] === 255,
    'Small stars need an opaque disk',
  );
  assert.notDeepEqual(
    images.get('Sol-impacto').pixels,
    images.get('Sol-impacto-referencia').pixels,
    'Stellar finish must retain volumetric impact effects',
  );
  console.log(
    'Stellar GLSL OK: eruption, rotation, reduced motion, colors, orbital disk and impact.',
  );
}

const stellarOnly = process.env.ORBITA_STELLAR_ONLY === '1';
const lightingOnly = process.env.ORBITA_LIGHTING_ONLY === '1';
const lighting = require('./gpu-lighting.cjs');
const aftermathOnly = process.env.ORBITA_AFTERMATH_ONLY === '1';
if ((stellarOnly || lightingOnly || aftermathOnly) && process.argv[2] === 'check') {
  const output = JSON.parse(fs.readFileSync(path.join(process.argv[3], 'output.json'), 'utf8'));
  const destination = path.resolve(process.argv[4] || '/tmp/orbita-renders'),
    images = new Map();
  fs.mkdirSync(destination, { recursive: true });
  for (const { name, size, pixels } of output.frames) {
    const data = Buffer.from(pixels, 'base64');
    assert.equal(data.length, size * size * 4);
    images.set(name, { pixels: data, size });
    fs.writeFileSync(path.join(destination, name + '.png'), pngImage(size, size, data));
  }
  if (stellarOnly) checkStars(images);
  else if (lightingOnly) lighting.check(images);
  else require('./gpu-aftermath.cjs').check(images);
  return;
}
if (stellarOnly || lightingOnly || aftermathOnly || process.argv[2] === 'planet-catalog') {
  const directory = process.argv[3];
  if (stellarOnly) captureStars();
  else if (lightingOnly) lighting.scenes(env.window, capture);
  else if (aftermathOnly) {
    require('./gpu-aftermath.cjs').scenes(env.window, capture);
    for (const frame of frames) frame.size = 512;
  } else {
    const initial = env.window.ORBITA_INITIAL.bodies;
    const bodies = initial.filter((body) => body.kind === 'planet');
    for (const system of env.window.ORBITA_STAR_CATALOG.planetary_systems) {
      const scenario = env.window.OrbitaExoplanets.create(system.star_id, '2026-11-03T00:00:00Z');
      for (const body of scenario.bodies.filter((body) => body.kind === 'planet')) {
        const category = body.name === 'J1407b' ? 'J1407b' : body.exoplanet_class;
        if (!bodies.some((entry) => entry.category === category))
          bodies.push({ ...body, category });
      }
      if (
        bodies.some((b) => b.category === 'gas') &&
        bodies.some((b) => b.category === 'rock') &&
        bodies.some((b) => b.category === 'J1407b')
      )
        break;
    }
    assert.deepEqual(
      new Set(bodies.map((b) => b.category).filter(Boolean)),
      new Set(['rock', 'gas', 'J1407b']),
    );
    bodies.push({
      id: 'custom-planet',
      kind: 'planet',
      name: 'Novo planeta',
      color: '#b9a2ff',
      mass: 3.003e-6,
      radius: 6371,
    });
    for (const body of bodies) capture(body.name, body);
  }
  const used = new Set(
    frames
      .filter((frame) => frame.uniforms.some((u) => u.name === 'uSurfaceReady' && u.value === 1))
      .map((frame) => frame.surface),
  );
  // For the aftermath scenes, leave an existing mipmapped texture bound
  // when uSurfaceReady is zero. This avoids recompiling the entire program
  // on software GLES just to swap an unused sampler for a 1 × 1 texture.
  for (const frame of frames)
    if (!used.has(frame.surface)) frame.surface = aftermathOnly ? 'Lua' : null;
  const surfaces = Object.fromEntries([...used].map((name) => [name, loadSurface(name)]));
  fs.writeFileSync(
    path.join(directory, 'input.json'),
    JSON.stringify({
      vertex: R.vertexShader,
      fragment: R.fragmentShader,
      earth: earthTexture,
      clouds: (() => {
        const a = decode(fs.readFileSync(path.join(root, 'static/assets/earth-clouds.png')), true);
        return { ...a, pixels: a.pixels.toString('base64') };
      })(),
      surfaces,
      frames,
    }),
  );
  return;
}
const surfaceImages = Object.fromEntries(
  Object.keys(materials.maps).map((name) => [name, loadSurface(name)]),
);
captureStars();
for (const system of env.window.ORBITA_STAR_CATALOG.planetary_systems) {
  const scenario = env.window.OrbitaExoplanets.create(system.star_id, '2026-11-03T00:00:00Z');
  capture('exoplaneta-' + system.name, scenario.bodies[1]);
}
for (const name of [
  'Terra',
  'Lua',
  'Mercúrio',
  'Vênus',
  'Marte',
  'Júpiter',
  'Saturno',
  'Urano',
  'Netuno',
  'Io',
  'Europa',
  'Titan',
  'Ganymede',
  'Callisto',
  'Enceladus',
  'Iapetus',
  'Triton',
]) {
  const body = env.window.ORBITA_INITIAL.bodies.find((b) => b.name === name);
  assert(body, name);
  capture(name, body);
}
for (const name of ['Lua', 'Júpiter', 'Saturno', 'Enceladus']) {
  const body = env.window.ORBITA_INITIAL.bodies.find((b) => b.name === name);
  capture('laboratorio-' + name, body, R.homeView(body, 0));
}
for (const name of ['Phobos', 'Deimos']) {
  const body = env.window.ORBITA_INITIAL.bodies.find((b) => b.name === name);
  capture(name, body);
}
capture(
  'Terra-sem-Sol',
  env.window.ORBITA_INITIAL.bodies.find((b) => b.name === 'Terra'),
  { light: null },
);
for (const name of [
  'Lua',
  'Mercúrio',
  'Vênus',
  'Marte',
  'Júpiter',
  'Saturno',
  'Urano',
  'Netuno',
  'Io',
  'Europa',
  'Titan',
  'Ganymede',
  'Callisto',
  'Enceladus',
  'Iapetus',
  'Triton',
])
  capture(
    name + '-Sol-oposto',
    env.window.ORBITA_INITIAL.bodies.find((b) => b.name === name),
    { light: [-0.52, -0.72, -0.46] },
  );
for (const name of ['Titan', 'Vênus']) {
  const body = JSON.parse(
    JSON.stringify(env.window.ORBITA_INITIAL.bodies.find((b) => b.name === name)),
  );
  if (name === 'Titan') {
    assert.equal(body.environment.temperature_k, 94);
    assert.equal(body.environment.dry_pressure_bar, 1.5);
  }
  body.environment.dry_pressure_bar = 0;
  capture(name + '-sem-atmosfera', body);
}
capture(
  'Saturno-rasante',
  env.window.ORBITA_INITIAL.bodies.find((b) => b.name === 'Saturno'),
  { pitch: Math.atan(Math.tan((26.73 * Math.PI) / 180) * Math.cos(0.35)) + 0.02 },
);
for (const [name, material, yaw, pitch] of [
  ['Terra', 'rock', 0.35, 0.75],
  ['Terra', 'water', -2.6, 0.3],
  ['Júpiter', 'gas', 0.35, 0.75],
  ['Lua', 'vacuum', 0.35, 0.75],
]) {
  const body = structuredClone(env.window.ORBITA_INITIAL.bodies.find((b) => b.name === name)),
    coordinate = R.pickSurface(body, 0.7, 0.1, { time: 0, yaw, pitch });
  const normal = R.worldToSurface(
    body,
    env.window.OrbitaLab.surfaceNormal(body, coordinate.latitude, coordinate.longitude, 0),
    0,
  );
  if (material === 'rock' || material === 'vacuum') {
    body.environment = {
      ...body.environment,
      craters: [
        {
          normal: R.surfaceToWorld(body, normal, 0),
          time: 0,
          diameter_km: body.radius * 0.09,
          energy_j: 1e25,
        },
      ],
    };
  }
  assert.equal(
    renderer.impactMaterial(body, normal),
    material,
    'Actual surface classification for ' + material,
  );
  const gravity = R.impactEnvelope(body, {}).gravity;
  renderer.impactVisuals.set('gpu-impact', {
    born: 1000,
    point: normal,
    power: 1,
    scale: 0.045,
    duration: 20000,
    gravity,
    event: { survivor: body.id, time: 0, energy_j: 1e25 },
  });
  capture('impacto-' + material, body, {
    yaw,
    pitch,
    light: R.surfaceToWorld(body, normal, 0),
    zoom: 4,
    center: [0.68, 0.08],
  });
  frames.push({
    name: 'referencia-' + material,
    size: frameResolution,
    surface: bodyTexture(body),
    uniforms: recorded.map((u) => (u.name === 'uBlastPower' ? { ...u, value: 0 } : u)),
  });
  for (const age of [0.4, 2, 5, 10, 17]) {
    const now = 1000 + 550 + (age * (20000 - 550)) / 19;
    capture((material === 'rock' ? 'pluma-' : 'pluma-' + material + '-') + age, body, {
      yaw,
      pitch,
      now,
      zoom: 3,
      center: [0.6, 0.08],
    });
    // Freeze weather so the sequence shows the blast, not ordinary wind.
    frames.at(-1).uniforms = frames
      .at(-1)
      .uniforms.map((u) => (u.name === 'uWeatherTime' ? { ...u, value: 0 } : u));
  }
  if (material === 'rock') {
    for (const [id, composition] of [
      ['cometa', { water: 70, rock: 25, metal: 5 }],
      ['metal', { metal: 90, rock: 10, water: 0 }],
    ]) {
      renderer.impactVisuals.get('gpu-impact').event.pre_contact = {
        material,
        projectile: { composition },
      };
      for (const age of [0.4, 2]) {
        capture('pluma-' + id + '-' + age, body, {
          yaw,
          pitch,
          now: 1550 + (age * 19450) / 19,
          zoom: 3,
          center: [0.6, 0.08],
        });
        frames.at(-1).uniforms = frames
          .at(-1)
          .uniforms.map((u) => (u.name === 'uWeatherTime' ? { ...u, value: 0 } : u));
      }
    }
  }
  renderer.impactVisuals.clear();
}
// Isolate atmospheric color from the flash, moving weather and ejecta.
const airSim = new env.window.OrbitaLocalSimulation(),
  airBody = airSim.state.bodies.find((b) => b.name === 'Terra');
airSim.request('lab-action', {
  target: airBody.id,
  action: 'meteor',
  diameter_km: 100,
  density: 3000,
  speed_kms: 20,
});
airSim.advance(0.5);
const airEvent = airSim.state.events.find((e) => e.survivor === airBody.id);
const airEffect = R.impactEffect(airBody, airEvent, 1000);
assert(airEffect.airChange[0] > 0.5);
renderer.impactVisuals.set(airEvent.id, airEffect);
const airView = renderer.impactView(airBody, 1000);
for (const age of [-0.1, 0, 2, 6, 13]) {
  const now = airEffect.born + 550 + (age * (airEffect.duration - 550)) / 19;
  capture('impacto-atmosfera-' + age, airBody, {
    time: airEvent.time,
    yaw: airView.yaw,
    pitch: airView.pitch,
    now,
  });
  const frame = frames.at(-1);
  frame.size = 256;
  frame.uniforms = frame.uniforms.map((u) =>
    ['uBlastPower', 'uWeatherTime'].includes(u.name) ? { ...u, value: 0 } : u,
  );
}
renderer.impactVisuals.clear();
// Same lunar contact and camera, before and after cooling.
const detailMoon = structuredClone(env.window.ORBITA_INITIAL.bodies.find((b) => b.name === 'Lua'));
const closeView = { yaw: 0.35, pitch: 0.75, zoom: 8, comparison: true, time: 0 };
const contactNormal = R.viewMatrix(closeView.yaw, closeView.pitch).slice(6, 9);
detailMoon.environment.craters = [
  {
    normal: contactNormal,
    time: 0,
    diameter_km: detailMoon.radius * 0.24,
    energy_j: 1e25,
    game_years: 0,
  },
];
for (const [phase, years] of [
  ['quente', 0],
  ['fria', 1],
]) {
  detailMoon.environment.civilization = { ...detailMoon.environment.civilization, years };
  capture('impacto-cratera-' + phase, detailMoon, closeView);
}
// Track the same cooled lunar scar through zoom, rotation and the return to orbit.
const craterPath = [
  [1, 0],
  [2, 0],
  [4, 0],
  [4.002, 0.0002],
  [4, 0.65],
  [2, 0.65],
  [1, 0],
];
const lunarScar = detailMoon.environment.craters;
for (const [i, [zoom, turn]] of craterPath.entries()) {
  const yaw = closeView.yaw + turn,
    matrix = R.viewMatrix(yaw, closeView.pitch);
  const center = [0, 3].map((offset) =>
    contactNormal.reduce((sum, v, k) => sum + v * matrix[offset + k], 0),
  );
  const view = { ...closeView, yaw, zoom, center };
  capture('impacto-percurso-' + i, detailMoon, view);
  detailMoon.environment.craters = [];
  capture('referencia-percurso-' + i, detailMoon, view);
  detailMoon.environment.craters = lunarScar;
}
// Permanent scars from consecutive real launches must affect the rendered pixels.
const repeated = new env.window.OrbitaLocalSimulation();
renderer.observeImpacts(repeated.state, true);
const repeatedBody = repeated.state.bodies.find((b) => b.name === 'Marte');
renderer.freezeRotation(repeatedBody, 0, 'lab');
for (let i = 0; i < 3; i++) {
  repeated.request('lab-action', {
    target: repeatedBody.id,
    action: 'meteor',
    diameter_km: i === 2 ? 100 : 10,
    density: 3000,
    speed_kms: 20,
    latitude_deg: -20 + i * 20,
    longitude_deg: -50 + i * 30,
  });
  const projectile = repeated.state.bodies.at(-1).id;
  renderer.observeImpacts(repeated.state);
  repeated.advance(0.5);
  renderer.observeImpacts(repeated.state);
  assert(repeated.state.events.some((e) => e.removed === projectile));
  assert.equal(repeatedBody.environment.craters.length, i + 1);
  const view = renderer.impactView(repeatedBody, 3000, projectile);
  assert(view);
  capture('cratera-sucessiva-' + (i + 1), repeatedBody, {
    ...view,
    time: repeated.state.time,
    comparison: true,
  });
  const saved = repeatedBody.environment.craters;
  repeatedBody.environment.craters = saved.slice(0, -1);
  capture('sem-ultima-cratera-' + (i + 1), repeatedBody, {
    ...view,
    time: repeated.state.time,
    comparison: true,
  });
  repeatedBody.environment.craters = saved;
}
for (const name of ['Terra', 'Júpiter', 'Saturno', 'Vênus', 'Titan', 'Lua']) {
  const body = env.window.ORBITA_INITIAL.bodies.find((b) => b.name === name);
  capture('tempo-0-' + name, body, { now: 0 });
  capture('tempo-60-' + name, body, { now: 60000 });
  if (name === 'Lua') capture('tempo-repetido-Lua', body, { now: 0 });
}
// Earth weather must keep coherent formations after hours of real time.
for (const seconds of [0, 600, 3600, 14400]) {
  const body = env.window.ORBITA_INITIAL.bodies.find((b) => b.name === 'Terra');
  capture('nuvens-terra-' + seconds, body, { now: seconds * 1000 });
  frames.push({
    name: 'limpa-terra-' + seconds,
    size: frameResolution,
    surface: null,
    uniforms: recorded.map((u) => (u.name === 'uAir' ? { ...u, value: 0 } : u)),
  });
}
for (const name of ['Júpiter', 'Saturno', 'Urano', 'Netuno', 'Vênus', 'Titan']) {
  const body = env.window.ORBITA_INITIAL.bodies.find((b) => b.name === name);
  capture('cinema-0-' + name, body, { ...R.homeView(body, 0), now: 0 });
  capture('cinema-3-' + name, body, { ...R.homeView(body, 0), now: 3000 });
  if (['Urano', 'Netuno', 'Vênus', 'Titan'].includes(name)) {
    const home = R.homeView(body, 0);
    capture('cinema-3600-' + name, body, { ...home, now: 3600000 });
    capture('sem-sol-' + name, body, { ...home, now: 0, light: null });
    capture('comparacao-' + name, body, { ...home, now: 26000, comparison: true });
    renderer.reducedMotion = true;
    capture('movimento-reduzido-' + name, body, { ...home, now: 26000 });
    renderer.reducedMotion = false;
  }
}
// Long-running weather must not shear apart or relocate the persistent storm.
const stormTimes = [0, 3, 30, 120, 600, 3600];
for (const seconds of stormTimes) {
  const body = env.window.ORBITA_INITIAL.bodies.find((b) => b.name === 'Júpiter');
  capture('mancha-' + seconds, body, { ...R.homeView(body, 0), now: seconds * 1000 });
}
// A fully flooded Earth must hide every continent in the actual GLSL output.
for (const yaw of [0, 1.5, 3]) {
  const body = JSON.parse(
    JSON.stringify(env.window.ORBITA_INITIAL.bodies.find((b) => b.name === 'Terra')),
  );
  body.environment.water_liters += 4 * Math.PI * (body.radius * 1000) ** 2 * 3800 * 1000;
  body.environment.dry_pressure_bar = 0;
  body.environment.temperature_k = 288.15;
  capture('Terra-inundada-' + yaw, body, { yaw, light: null });
}
// Actual collisions may leave suspended dust, but must not turn liquid oceans into rock.
for (const name of ['Terra', 'Marte', 'Lua']) {
  const engine = new env.window.OrbitaLocalSimulation(),
    body = engine.state.bodies.find((b) => b.name === name);
  engine.request('lab-action', {
    target: body.id,
    action: 'water',
    liters: 4 * Math.PI * (body.radius * 1000) ** 2 * 3800 * 1000 * 2,
    water_temperature_c: 20,
  });
  body.environment.temperature_k = 288.15;
  body.environment.dry_pressure_bar = 1;
  const reservoir = body.environment.water_liters;
  engine.request('lab-action', {
    target: body.id,
    action: 'meteor',
    diameter_km: 10,
    density: 3000,
    speed_kms: 20,
  });
  engine.advance(0.5);
  assert.equal(body.environment.water_liters, reservoir);
  assert.equal(env.window.OrbitaLab.analyse(body, engine.state).coverage, 1);
  capture('oceano-apos-impacto-' + name, body, {
    comparison: true,
    time: engine.state.time,
    light: null,
  });
}
const j1407 = env.window.OrbitaExoplanets.create('aavso-v1400-centauri', '2026-11-03T00:00:00Z')
  .bodies[1];
for (const [name, light] of [
  ['J1407b', [0.52, 0.72, 0.46]],
  ['J1407b-oposto', [-0.52, -0.72, -0.46]],
  ['J1407b-sem-estrela', null],
])
  capture(name, j1407, {
    comparison: true,
    light,
    yaw: 0,
    pitch: Math.PI / 2 + (25 * Math.PI) / 180,
  });
capture('J1407b-inclinado', j1407, { comparison: true, yaw: 0.35, pitch: 1.1 });
const fractureEarth = JSON.parse(
  JSON.stringify(env.window.ORBITA_INITIAL.bodies.find((b) => b.name === 'Terra')),
);
const fractureView = R.viewMatrix(0.35, 0.75),
  sideNormal = fractureView
    .slice(0, 3)
    .map((v, k) => v * 0.92 + fractureView[6 + k] * Math.sqrt(1 - 0.92 * 0.92));
fractureEarth.environment.craters = [];
capture('fratura-intacta', fractureEarth, { comparison: true });
fractureEarth.environment.craters = [
  { time: 0, diameter_km: 0, energy_j: 1e30, normal: sideNormal, fracture_radius: 0.65 },
];
capture('fratura-lateral', fractureEarth, { comparison: true });
capture('fratura-luz-invertida', fractureEarth, { comparison: true, light: [-0.52, -0.72, -0.46] });
capture('fratura-sem-estrela', fractureEarth, { comparison: true, light: null });
fractureEarth.environment.craters[0].normal = fractureView.slice(6, 9);
capture('fratura-frontal', fractureEarth, { comparison: true });
fractureEarth.environment.craters[0].normal = fractureView.slice(6, 9).map((v) => -v);
capture('fratura-posterior', fractureEarth, { comparison: true });
fractureEarth.environment.craters = [
  sideNormal,
  fractureView.slice(6, 9),
  fractureView.slice(0, 3).map((v) => -v),
].map((normal) => ({ time: 0, diameter_km: 0, energy_j: 1e30, normal, fracture_radius: 0.85 }));
capture('fratura-multipla', fractureEarth, { comparison: true });
const scarMoon = JSON.parse(
  JSON.stringify(env.window.ORBITA_INITIAL.bodies.find((b) => b.name === 'Lua')),
);
scarMoon.environment.craters = fractureEarth.environment.craters;
for (const [name, light] of [
  ['fratura-mineral', [1, 0, 0]],
  ['fratura-mineral-oposta', [-1, 0, 0]],
  ['fratura-mineral-sem-sol', null],
])
  capture(name, scarMoon, { comparison: true, light });
const collisionScene = new env.window.OrbitaLocalSimulation(),
  impactEarth = collisionScene.state.bodies.find((b) => b.name === 'Terra'),
  impactMoon = collisionScene.state.bodies.find((b) => b.name === 'Lua');
collisionScene.request('collision-launch', {
  source: impactMoon.id,
  target: impactEarth.id,
  speed: 12,
  angle: 25,
});
collisionScene.advance(0.05);
const impactGlobe = JSON.parse(JSON.stringify(impactEarth));
delete impactGlobe.impact_disk;
delete impactGlobe.impact_streams;
capture('fratura-lua-terra', impactGlobe, {
  comparison: true,
  time: collisionScene.state.time,
  yaw: (-25 * Math.PI) / 360,
  pitch: 0.5,
});
const fragment = {
  id: 'fragment-preview',
  name: 'Fragmento de acreção',
  kind: 'moon',
  radius: 700,
  mass: 1e-10,
  color: '#c7b8a1',
};
capture('fragmento-quente', fragment, { comparison: true, fragmentHeat: 1, light: null });
capture('fragmento-frio', fragment, { comparison: true, fragmentHeat: 0, light: null });
renderer.impactVisuals.clear();
renderer.knownImpacts.clear();
renderer.observeImpacts(collisionScene.state);
for (const [name, now] of [
  ['contato-0', 1000],
  ['contato-1', 2500],
  ['contato-2', 7000],
  ['contato-recuperado', 23000],
])
  capture(name, impactGlobe, {
    time: collisionScene.state.time,
    now,
    yaw: (-25 * Math.PI) / 360,
    pitch: 0.5,
    giantVapor: false,
  });
// Isolate geometry above, then exercise the emitted volume, its lifetime and lighting.
for (const [name, extra] of [
  ['vapor-ativo', {}],
  ['vapor-referencia', { giantVapor: false }],
  ['vapor-invertido', { light: [-0.52, -0.72, -0.46] }],
  ['vapor-sem-estrela', { light: null }],
  ['vapor-extinto', { now: 25000 }],
  ['vapor-extinto-base', { now: 25000, giantVapor: false }],
])
  capture(name, impactGlobe, {
    time: collisionScene.state.time,
    now: 6500,
    yaw: 0.72,
    pitch: 0.28,
    ...extra,
  });
// The removed moon remains visible only where its surface is in front of
// Earth. Isolate that surface from the existing vapor and the host's strain.
const collision = collisionScene.state.events[0],
  normal = collision.normal;
renderer.observeImpacts({ bodies: [impactEarth, impactMoon], events: [] }, true);
renderer.observeImpacts(collisionScene.state, false, false, [impactEarth, impactMoon]);
const sideYaw = Math.atan2(-normal[1], normal[0]);
const rearView = { yaw: sideYaw - Math.PI / 2, pitch: -Math.asin(normal[2]) };
// Compare the first contact and the exposed jet with identical tides,
// crust, weather and regular vapor. Only the pressure pulse is toggled.
for (const [name, ms, view] of [
  ['toque', 0, {}],
  ['jato', 340, {}],
  ['verso', 340, rearView],
]) {
  capture('contato-pulso-' + name, impactGlobe, {
    time: collision.time,
    rotationTime: collision.time,
    now: 1000 + ms,
    yaw: sideYaw,
    pitch: 0,
    ...view,
  });
  const frame = frames.at(-1);
  frame.size = 512;
  frame.surface = 'Lua';
  frame.uniforms = frame.uniforms.map((u) =>
    u.name === 'uImpactorMap'
      ? { ...u, value: 1 }
      : u.name === 'uExtent'
        ? { ...u, value: 1.87 }
        : u,
  );
  assert(frame.uniforms.find((u) => u.name === 'uContactPulse').value[1] > 0);
  frames.push({
    ...frame,
    name: frame.name + '-base',
    uniforms: frame.uniforms.map((u) => (u.name === 'uContactPulse' ? { ...u, value: [0, 0] } : u)),
  });
  if (name === 'jato') frames.push({ ...frame, name: frame.name + '-pausa' });
}
for (const [name, ms, view] of [
  ['borda', 0, {}],
  ['comprimida', 950, {}],
  ['oculta', 500, rearView],
  ['incorporada', 4300, {}],
]) {
  capture('contato-mundo-' + name, impactGlobe, {
    time: collision.time,
    now: 1000 + ms,
    yaw: sideYaw,
    pitch: 0,
    giantVapor: false,
    ...view,
  });
  const frame = frames.at(-1);
  // Earth uses unit 0; the native harness can supply lunar albedo on unit 1.
  frame.size = 512;
  frame.surface = 'Lua';
  frame.uniforms = frame.uniforms.map((u) => (u.name === 'uImpactorMap' ? { ...u, value: 1 } : u));
  frames.push({
    ...frame,
    name: frame.name + '-base',
    uniforms: frame.uniforms.map((u) =>
      u.name === 'uImpactorShape' ? { ...u, value: [0, 0, 0, 0] } : u,
    ),
  });
}
// Sample a real tracked plate while the shared Canvas copy is emerging.
{
  const effect = renderer.impactVisuals.get(collision.id);
  const path = effect.armPaths.find((p) => p.plate?.slot === 0);
  const seconds = 0.12 + path.plate.rank * 6.2 + 0.8;
  capture('vapor-placa', impactGlobe, {
    time: collision.time,
    rotationTime: collision.time,
    now: effect.born + seconds * 1000,
    yaw: sideYaw + 0.33,
    pitch: 1.48,
  });
  const frame = frames.at(-1),
    atlas = renderer.uploadedCrust;
  assert(frame.uniforms.find((u) => u.name === 'uCrustCount').value > 0);
  frame.size = 512;
  frame.surface = {
    width: atlas.canvas.width,
    height: atlas.canvas.height,
    pixels: Buffer.from(atlas.pixels).toString('base64'),
  };
  frame.uniforms = frame.uniforms.map((u) => (u.name === 'uCrustMap' ? { ...u, value: 1 } : u));
  frames.push({
    ...frame,
    name: 'vapor-placa-base',
    uniforms: frame.uniforms.map((u) => {
      if (u.name !== 'uEjectaSlabs[0]') return u;
      const values = u.value.slice();
      values.fill(0, 0, 8);
      return { ...u, value: values };
    }),
  });
}
// Use the launch and observation paths for Mars on both sides of a collision.
for (const launched of [false, true]) {
  const sim = new env.window.OrbitaLocalSimulation(),
    planet = (name) => sim.state.bodies.find((b) => b.name === name);
  const mars = planet('Marte'),
    host = launched ? planet('Terra') : mars,
    source = launched ? mars : planet('Lua');
  Object.assign(mars.environment, {
    temperature_k: 288,
    dry_pressure_bar: 1,
    water_liters: 4 * Math.PI * (mars.radius * 1000) ** 2 * 3800 * 1000 * 0.51,
  });
  Object.assign(env.window.OrbitaLab.gameEnsure(mars), { vegetation: 1, animals: 1, biosphere: 1 });
  sim.request('collision-launch', { source: source.id, target: host.id, speed: 12, angle: 0 });
  const previous = structuredClone(sim.state.bodies);
  sim.advance(0.1);
  const event = sim.state.events.at(-1);
  assert.equal(event?.survivor, host.id);
  assert.equal(event.removed, source.id);
  renderer.observeImpacts({ events: [], bodies: previous }, true);
  renderer.observeImpacts(sim.state, false, false, previous);
  const label = 'contato-marte-' + (launched ? 'lancado' : 'alvo');
  capture(
    label,
    { ...host, impact_disk: [], impact_streams: [] },
    {
      time: event.time,
      rotationTime: event.time,
      now: 1000,
      yaw: Math.atan2(-event.normal[1], event.normal[0]) + 0.32,
      pitch: 0.18,
    },
  );
  const frame = frames.at(-1),
    uniform = launched ? 'uImpactorClimate' : 'uContactClimate';
  // Isolate the Martian surface on unit 1. Earth uses unit 0.
  frame.size = 640;
  frame.surface = 'Marte';
  frame.uniforms = frame.uniforms.map((u) =>
    !launched && u.name === 'uImpactorShape'
      ? { ...u, value: [0, 0, 0, 0] }
      : u.name === 'uImpactorMap'
        ? { ...u, value: 1 }
        : u,
  );
  const climate = frame.uniforms.find((u) => u.name === uniform).value;
  assert(
    climate[0] > 0.45 && climate[0] < 0.6 && climate[2] > 0.7,
    label + ' must receive the terraformed surface: ' + climate,
  );
  for (const [suffix, channel] of [
    ['sem-mar', 0],
    ['sem-verde', 2],
  ]) {
    frames.push({
      ...frame,
      name: label + '-' + suffix,
      uniforms: frame.uniforms.map((u) =>
        u.name === uniform ? { ...u, value: u.value.map((v, i) => (i === channel ? 0 : v)) } : u,
      ),
    });
  }
}
// Hold shape and weather fixed to isolate moving melt on an intact surface.
const flowMoon = JSON.parse(JSON.stringify(scarMoon)),
  flowNormal = R.viewMatrix(0.35, 0.75).slice(6, 9);
flowMoon.environment.craters = [
  { time: 0, diameter_km: 0, energy_j: 1e30, normal: flowNormal, fracture_radius: 0.65 },
];
renderer.impactVisuals.clear();
renderer.impactVisuals.set('molten-flow', {
  giant: true,
  born: 0,
  duration: 19000,
  point: R.worldToSurface(flowMoon, flowNormal, 0),
  power: 1,
  scale: 0.04,
  contactScale: 0.25,
  event: { survivor: flowMoon.id, time: 0 },
});
for (const [name, age] of [
  ['1', 1],
  ['4', 4],
  ['repetido', 4],
  ['final', 14],
  ['base', 14],
]) {
  capture('contato-fluxo-' + name, flowMoon, { now: age * 1000, giantVapor: false });
  frames.at(-1).uniforms = recorded.map((u) =>
    u.name === 'uImpactShape'
      ? { ...u, value: [1, 0, 0, 0] }
      : u.name === 'uWeatherTime'
        ? { ...u, value: 0 }
        : u.name === 'uGiantImpact' && name === 'base'
          ? { ...u, value: 2 }
          : u,
  );
}
renderer.impactVisuals.clear();
const contactOnly = process.env.ORBITA_CONTACT_ONLY === '1';
// A real grazing launch heats paired tracks on the two surviving surfaces.
const grazingScene = new env.window.OrbitaLocalSimulation();
const pair = ['Terra', 'Lua'].map((name) => grazingScene.state.bodies.find((b) => b.name === name));
grazingScene.request('collision-launch', {
  source: pair[1].id,
  target: pair[0].id,
  speed: 30,
  angle: 37,
});
grazingScene.advance(0.02);
const graze = grazingScene.state.events.at(-1);
assert.equal(graze.second_survivor, pair[1].id);
renderer.knownImpacts.clear();
renderer.observeImpacts(grazingScene.state);
for (const [i, body] of pair.entries()) {
  const normal = graze.normal.map((v) => (i ? -v : v)),
    yaw = Math.atan2(normal[0], normal[1]),
    pitch = Math.asin(normal[2]);
  const view = { yaw, pitch, rotationTime: graze.time, now: 1700 };
  const effect = renderer.activeImpacts(body.id, 1700).at(-1);
  assert(effect?.grazing);
  assert.equal(!!effect.airChange, false);
  assert(
    R.surfaceToWorld(body, effect.point, graze.time).every(
      (v, k) => Math.abs(v - normal[k]) < 1e-9,
    ),
  );
  for (const [side, orientation] of [
    ['frente', view],
    ['verso', { ...view, yaw: yaw + Math.PI, pitch: -pitch }],
  ]) {
    const name = 'contato-rasante-' + body.name + '-' + side;
    capture(name, body, orientation);
    frames.at(-1).size = 384;
    frames.push({
      ...frames.at(-1),
      name: name + '-base',
      uniforms: recorded.map((u) => (u.name === 'uGrazing' ? { ...u, value: 0 } : u)),
    });
  }
  assert.equal(renderer.activeImpacts(body.id, 7000).length, 0);
}
renderer.impactVisuals.clear();
const tideOnly = process.env.ORBITA_TIDE_ONLY === '1';
// Compare actual radial launches at the same separation and camera orientation.
for (const [label, speed] of [
  ['rapida', 80],
  ['lenta', 1],
]) {
  const sim = new env.window.OrbitaLocalSimulation();
  const earth = sim.state.bodies.find((b) => b.name === 'Terra'),
    moon = sim.state.bodies.find((b) => b.name === 'Lua');
  sim.launchCollision({ target: earth.id, source: moon.id, angle: 0, speed });
  sim.state.bodies = [earth, moon];
  const distance = 1.02 * (earth.radius + moon.radius);
  while (Math.hypot(...moon.position.map((v, k) => v - earth.position[k])) * 149597870.7 > distance)
    sim.advance(1 / 86400);
  assert.equal(sim.state.events.length, 0);
  for (const [world, other, sign] of [
    [earth, moon, 1],
    [moon, earth, -1],
  ]) {
    const tide = R.tidalResponse(world, other, [sign * distance, 0, 0]);
    const view = {
      comparison: true,
      light: null,
      yaw: 0.35,
      pitch: 0.3,
      tide: { ...tide, shedding: 0 },
    };
    capture('mare-' + world.name + '-' + label, world, view);
    frames.at(-1).size = 512;
    if (label === 'lenta') {
      capture('mare-' + world.name + '-fria', world, { ...view, tide: { ...view.tide, heat: 0 } });
      frames.at(-1).size = 512;
    }
  }
}
// Same physical remnant and fixed projection: isolate heating, crust and radius.
const magmaGlobe = JSON.parse(JSON.stringify(impactGlobe));
renderer.observeImpacts(collisionScene.state, true);
renderer.knownImpacts.clear();
renderer.observeImpacts(collisionScene.state);
for (const age of [0, 2, 5, 10]) {
  capture('magma-' + age, magmaGlobe, {
    now: 1000 + age * 1000,
    giantVapor: false,
    yaw: 0.72,
    pitch: 0.28,
  });
  frames.at(-1).size = 512;
  frames.at(-1).uniforms = recorded.map((u) =>
    u.name === 'uImpactShape'
      ? { ...u, value: [1, 0, 0, 0] }
      : u.name === 'uWeatherTime'
        ? { ...u, value: 0 }
        : u,
  );
}
for (const [name, temperature, light] of [
  ['quente', 2788, null],
  ['oposto', 2788, [-0.52, -0.72, -0.46]],
  ['crosta', 1700, null],
  ['frio', 1000, null],
]) {
  magmaGlobe.environment.temperature_k = temperature;
  capture('magma-' + name, magmaGlobe, {
    now: 11000,
    giantVapor: false,
    yaw: 0.72,
    pitch: 0.28,
    light,
  });
  frames.at(-1).size = 512;
  frames.at(-1).uniforms = recorded.map((u) =>
    u.name === 'uImpactShape'
      ? { ...u, value: [1, 0, 0, 0] }
      : u.name === 'uWeatherTime'
        ? { ...u, value: 0 }
        : u,
  );
}
lighting.scenes(env.window, capture);
const magmaOnly = process.env.ORBITA_MAGMA_ONLY === '1';
const fragmentOnly = process.env.ORBITA_FRAGMENT_ONLY === '1';
const fractureOnly = process.env.ORBITA_FRACTURE_ONLY === '1';
const j1407Only = process.env.ORBITA_J1407_ONLY === '1';
const impactOnly = process.env.ORBITA_IMPACT_ONLY === '1';
const directory = path.resolve(process.argv[3] || '/tmp/orbita-gpu');
if (process.argv[2] === 'prepare') {
  fs.mkdirSync(directory, { recursive: true });
  // Optional smaller framebuffer for software GLES on constrained machines.
  const sizeLimit = Number(process.env.ORBITA_GPU_SIZE);
  if (sizeLimit >= 256) for (const frame of frames) frame.size = Math.min(frame.size, sizeLimit);
  // The catalogue smoke check measures nonempty area as a fraction of the
  // frame. Keep all systems when their full-size RGBA output exceeds Node's
  // JSON string limit, independently of the resolution of impact comparisons.
  const catalogLimit = Number(process.env.ORBITA_GPU_CATALOG_SIZE);
  if (catalogLimit >= 32)
    for (const frame of frames)
      if (frame.name.startsWith('exoplaneta-')) frame.size = Math.min(frame.size, catalogLimit);
  fs.writeFileSync(
    path.join(directory, 'input.json'),
    JSON.stringify({
      vertex: R.vertexShader,
      fragment: R.fragmentShader,
      earth: earthTexture,
      clouds: (() => {
        const a = decode(fs.readFileSync(path.join(root, 'static/assets/earth-clouds.png')), true);
        return { ...a, pixels: a.pixels.toString('base64') };
      })(),
      surfaces: surfaceImages,
      frames: tideOnly
        ? frames.filter((f) => f.name.startsWith('mare-'))
        : magmaOnly
          ? frames.filter((f) => /^magma-/.test(f.name))
          : contactOnly
            ? frames.filter((f) => /^(contato-|vapor-)/.test(f.name))
            : fragmentOnly
              ? frames.filter((f) => /^fragmento-/.test(f.name))
              : fractureOnly
                ? frames.filter((f) => /^fratura-/.test(f.name))
                : j1407Only
                  ? frames.filter(
                      (f) =>
                        /^J1407b/.test(f.name) ||
                        ['Saturno', 'Saturno-Sol-oposto', 'Urano', 'Urano-Sol-oposto'].includes(
                          f.name,
                        ),
                    )
                  : impactOnly
                    ? frames.filter((f) => /^(impacto-|referencia-|pluma-)/.test(f.name))
                    : frames,
    }),
  );
} else {
  assert.equal(process.argv[2], 'check', 'Use bash tests/gpu-render.sh [output-directory].');
  const output = JSON.parse(fs.readFileSync(path.join(directory, 'output.json'), 'utf8'));
  const destination = path.resolve(process.argv[4] || '/tmp/orbita-renders');
  const images = new Map();
  fs.mkdirSync(destination, { recursive: true });
  for (const frame of output.frames) {
    const pixels = Buffer.from(frame.pixels, 'base64');
    let visible = 0;
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 100) visible++;
    assert(visible > frame.size ** 2 * 0.03, frame.name + ' empty render');
    images.set(frame.name, { pixels, size: frame.size });
    fs.writeFileSync(
      path.join(destination, frame.name + '.png'),
      pngImage(frame.size, frame.size, pixels),
    );
  }
  if (
    !tideOnly &&
    !magmaOnly &&
    !contactOnly &&
    !fragmentOnly &&
    !fractureOnly &&
    !j1407Only &&
    !impactOnly
  )
    lighting.check(images);
  if (images.has('vapor-placa')) {
    const plate = images.get('vapor-placa').pixels,
      base = images.get('vapor-placa-base').pixels;
    let visible = 0;
    for (let i = 0; i < base.length; i += 4)
      if (
        Math.abs(plate[i] - base[i]) +
          Math.abs(plate[i + 1] - base[i + 1]) +
          Math.abs(plate[i + 2] - base[i + 2]) >
        20
      )
        visible++;
    assert(visible > 2, 'The recorded slab is visible through the volume during handoff');
  }
  if (tideOnly || images.has('mare-Lua-fria')) {
    for (const world of ['Terra', 'Lua']) {
      const cold = images.get('mare-' + world + '-fria').pixels;
      const changed = (label) => {
        const pixels = images.get('mare-' + world + '-' + label).pixels;
        let incandescent = 0,
          unchanged = 0,
          surface = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          assert.equal(pixels[i + 3], cold[i + 3], 'Tidal heat preserves the silhouette');
          if (pixels[i + 3] < 250) continue;
          surface++;
          if (pixels[i] - cold[i] > 25 && pixels[i] > pixels[i + 1] + 30) incandescent++;
          if (Math.abs(pixels[i] - cold[i]) < 4) unchanged++;
        }
        assert(unchanged > surface * 0.45, 'Local volcanism preserves the surrounding terrain');
        return incandescent;
      };
      const fast = changed('rapida'),
        slow = changed('lenta');
      assert(slow > fast + 150, world + ' must show more lava after a slower approach');
      console.log('Tidal lava pixels', world, { fast, slow });
    }
    if (tideOnly) process.exit(0);
  }
  if (magmaOnly) {
    const hotPixels = (image) => {
      let n = 0;
      for (let i = 0; i < image.pixels.length; i += 4)
        if (
          image.pixels[i + 3] > 240 &&
          image.pixels[i] > 180 &&
          image.pixels[i] - image.pixels[i + 1] > 40
        )
          n++;
      return n;
    };
    const heating = [0, 2, 5, 10].map((t) => hotPixels(images.get('magma-' + t)));
    assert(heating[3] > heating[0] + 2000, 'Heat must spread from contact over the globe');
    assert(heating[1] < heating[2] && heating[2] < heating[3], 'Incandescence must grow gradually');
    assert(hotPixels(images.get('magma-quente')) > hotPixels(images.get('magma-crosta')) + 1000);
    assert(hotPixels(images.get('magma-crosta')) > hotPixels(images.get('magma-frio')) + 1000);
    const hot = images.get('magma-quente'),
      opposite = images.get('magma-oposto');
    for (const name of [
      'magma-0',
      'magma-2',
      'magma-5',
      'magma-10',
      'magma-crosta',
      'magma-frio',
    ]) {
      const im = images.get(name);
      for (let i = 3; i < im.pixels.length; i += 4)
        assert.equal(
          im.pixels[i],
          hot.pixels[i],
          'Heating and cooling must preserve the entire silhouette',
        );
    }
    // Ignore atmospheric rim; the material itself cannot depend on a star.
    for (let y = 230; y < 282; y++)
      for (let x = 230; x < 282; x++) {
        const i = (y * 512 + x) * 4;
        for (let k = 0; k < 3; k++)
          assert(Math.abs(hot.pixels[i + k] - opposite.pixels[i + k]) <= 1);
      }
    console.log(
      'Magma GPU OK: gradual spread, cooling crust, unchanged silhouette and fully illuminated material.',
      heating,
    );
    process.exit(0);
  }
  if (images.has('contato-rasante-Terra-frente')) {
    for (const name of ['Terra', 'Lua']) {
      const prefix = 'contato-rasante-' + name + '-';
      const { pixels, size } = images.get(prefix + 'frente'),
        base = images.get(prefix + 'frente-base').pixels;
      let changed = 0;
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i] - base[i] > 12) changed++;
      assert(
        changed > 20 && changed < size * size * 0.08,
        name + ' needs a localized contact track',
      );
      assert(
        images.get(prefix + 'verso').pixels.equals(images.get(prefix + 'verso-base').pixels),
        'The track must stay on the struck hemisphere',
      );
    }
    console.log('Grazing contact GPU OK: two localized tracks, rear-side occlusion and expiry.');
  }
  if (contactOnly) {
    const pulse = (name) => images.get('contato-pulso-' + name).pixels;
    const changedPixels = (name, offGlobe) => {
      const a = pulse(name),
        base = pulse(name + '-base');
      let changed = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (
          offGlobe
            ? base[i + 3] < 10 && a[i + 3] > 28
            : base[i + 3] > 240 && a[i + 1] > base[i + 1] + 15
        )
          changed++;
      }
      return changed;
    };
    assert(changedPixels('toque', false) > 10, 'The hot seam must be visible on the first frame');
    assert(changedPixels('jato', true) > 60, 'The early sheet must emerge beyond both limbs');
    assert(pulse('jato').equals(pulse('jato-pausa')), 'The ray samples must stay fixed on pause');
    assert(
      pulse('verso').equals(pulse('verso-base')),
      'No emission through the opposite hemisphere',
    );
    console.log(
      'First contact GPU OK: instantaneous seam, expanding jet, deterministic pause and occlusion.',
    );
    for (const role of ['lancado', 'alvo']) {
      const name = 'contato-marte-' + role,
        wet = images.get(name).pixels;
      for (const layer of ['sem-mar', 'sem-verde']) {
        const control = images.get(name + '-' + layer).pixels;
        let changed = 0;
        for (let i = 0; i < wet.length; i += 4)
          if (
            wet[i + 3] > 240 &&
            Math.abs(wet[i] - control[i]) + Math.abs(wet[i + 2] - control[i + 2]) > 10
          )
            changed++;
        assert(
          changed > 30,
          name + ' must visibly retain ' + layer + ' control difference: ' + changed,
        );
      }
    }
    const outsideMoon = (name) => {
      const moon = images.get('contato-mundo-' + name).pixels,
        base = images.get('contato-mundo-' + name + '-base').pixels;
      let outside = 0;
      for (let i = 3; i < moon.length; i += 4) if (moon[i] > 220 && base[i] < 15) outside++;
      return outside;
    };
    const firstContact = outsideMoon('borda'),
      compressed = outsideMoon('comprimida');
    assert(
      firstContact > 250 && compressed > 40 && compressed < firstContact,
      'The visible lunar limb must compress into the survivor',
    );
    for (const phase of ['oculta', 'incorporada'])
      assert(
        images
          .get('contato-mundo-' + phase)
          .pixels.equals(images.get('contato-mundo-' + phase + '-base').pixels),
        'Buried and far-side material must stay occluded',
      );
    console.log(
      'Merging worlds GPU OK: textured limb, compression, depth occlusion and complete incorporation.',
      firstContact,
      compressed,
    );
    const counts = ['contato-0', 'contato-1', 'contato-2'].map((name) => {
      const image = images.get(name);
      let n = 0;
      for (let i = 3; i < image.pixels.length; i += 4) if (image.pixels[i] > 240) n++;
      return n;
    });
    const initial = images.get('contato-0'),
      settled = images.get('contato-recuperado');
    const alpha = (image) =>
      Buffer.from(
        Array.from({ length: image.pixels.length / 4 }, (_, i) => image.pixels[i * 4 + 3]),
      );
    assert(
      !alpha(images.get('contato-1')).equals(alpha(initial)),
      'Contact must temporarily deform the globe',
    );
    assert(
      alpha(settled).equals(alpha(initial)),
      'The globe must fully recover its circular silhouette',
    );
    for (const name of ['contato-0', 'contato-1', 'contato-2', 'contato-recuperado']) {
      const im = images.get(name);
      for (let y = 0; y < im.size; y++) {
        let first = -1,
          last = -1;
        for (let x = 0; x < im.size; x++)
          if (im.pixels[(y * im.size + x) * 4 + 3] > 240) {
            if (first < 0) first = x;
            last = x;
          }
        for (let x = first; x >= 0 && x <= last; x++)
          assert(
            im.pixels[(y * im.size + x) * 4 + 3] > 240,
            'The surviving globe cannot have a hole or a missing wedge',
          );
      }
    }
    const flow = images.get('contato-fluxo-4'),
      early = images.get('contato-fluxo-1');
    let moving = 0;
    for (let i = 0; i < flow.pixels.length; i += 4)
      if (flow.pixels[i + 3] > 240 && Math.abs(flow.pixels[i] - early.pixels[i]) > 12) moving++;
    assert(moving > 500, 'Molten material must visibly flow with fixed globe geometry');
    assert(
      flow.pixels.equals(images.get('contato-fluxo-repetido').pixels),
      'Paused material must remain deterministic',
    );
    assert(
      images.get('contato-fluxo-final').pixels.equals(images.get('contato-fluxo-base').pixels),
      'Flow must settle exactly into the persistent surface',
    );
    console.log(
      'Molten flow GPU OK: changing channels, deterministic pause and exact final material.',
      moving,
    );
    const vapor = images.get('vapor-ativo'),
      reference = images.get('vapor-referencia');
    let outside = 0;
    for (let i = 0; i < vapor.pixels.length; i += 4) {
      if (reference.pixels[i + 3] < 10 && vapor.pixels[i + 3] > 30) outside++;
      if (reference.pixels[i + 3] < 10)
        for (const name of ['vapor-invertido', 'vapor-sem-estrela'])
          assert.deepEqual(
            vapor.pixels.subarray(i, i + 4),
            images.get(name).pixels.subarray(i, i + 4),
            'Vapor emission cannot depend on stellar lighting',
          );
    }
    assert(
      outside > vapor.size * vapor.size * 0.003,
      'Planetary vapor must occupy visible volume beyond the surface',
    );
    assert.deepEqual(
      images.get('vapor-extinto').pixels,
      images.get('vapor-extinto-base').pixels,
      'Vapor must fully dissolve',
    );
    console.log(
      'Giant vapor GPU OK: visible off-surface emission, lighting invariance and finite lifetime.',
      outside,
    );
    console.log(
      'Giant contact GPU OK: smooth deformation, no holes and complete silhouette recovery.',
      counts,
    );
    process.exit(0);
  }
  if (fragmentOnly) {
    const hot = images.get('fragmento-quente'),
      cold = images.get('fragmento-frio');
    let changed = 0;
    for (let i = 0; i < hot.pixels.length; i += 4)
      if (hot.pixels[i + 3] > 240 && Math.abs(hot.pixels[i] - cold.pixels[i]) > 10) changed++;
    assert(changed > hot.size * hot.size * 0.02, 'Molten veins must visibly change the terrain');
    console.log('Fragment GPU OK: textured hot/cold surfaces, actual GLSL rendered.');
    process.exit(0);
  }
  if (fractureOnly) {
    const original = images.get('fratura-intacta'),
      cut = images.get('fratura-lateral');
    let changed = 0;
    for (const name of [
      'fratura-lateral',
      'fratura-frontal',
      'fratura-posterior',
      'fratura-multipla',
    ]) {
      const im = images.get(name);
      for (let i = 3; i < im.pixels.length; i += 4)
        assert.equal(
          im.pixels[i],
          original.pixels[i],
          'Saved impacts must preserve the entire circular silhouette',
        );
    }
    for (let i = 0; i < cut.pixels.length; i += 4)
      if (cut.pixels[i + 3] > 240 && Math.abs(cut.pixels[i] - original.pixels[i]) > 10) changed++;
    assert(changed > 500, 'Impact melt must remain visible on the complete surface');
    assert(
      images.get('fratura-posterior').pixels.equals(original.pixels),
      'Far-side scars must not shine through the globe',
    );
    for (const name of ['fratura-mineral-oposta', 'fratura-mineral-sem-sol'])
      assert(
        images.get('fratura-mineral').pixels.equals(images.get(name).pixels),
        'Impact minerals must remain fully lit',
      );
    console.log(
      `Impact recovery GLSL OK: complete saved silhouettes, ${changed} scar pixels, multiple impacts, far-side occlusion and lighting invariance.`,
    );
    process.exit(0);
  }
  if (j1407Only) {
    const face = images.get('J1407b');
    assert.deepEqual(
      face.pixels,
      images.get('J1407b-oposto').pixels,
      'Ring system must not acquire a night side',
    );
    assert.deepEqual(
      face.pixels,
      images.get('J1407b-sem-estrela').pixels,
      'Ring system stays illuminated without a star',
    );
    for (const name of ['Saturno', 'Urano'])
      assert.deepEqual(images.get(name).pixels, images.get(name + '-Sol-oposto').pixels);
    const y = Math.floor(face.size / 2);
    let bands = 0,
      inside = false;
    for (let x = Math.ceil(face.size / 2 + ((1.35 / 6.1) * face.size) / 2); x < face.size; x++) {
      const on = face.pixels[(y * face.size + x) * 4 + 3] > 45;
      if (on && !inside) bands++;
      inside = on;
    }
    assert.equal(bands, 30, 'Thirty separate annuli must be resolved in actual pixels');
    assert.notDeepEqual(face.pixels, images.get('J1407b-inclinado').pixels);
    console.log(
      'J1407b GLSL OK: 30 resolved rings, tilted geometry, no shadows with reversed/absent star; Saturn and Uranus unchanged by illumination.',
    );
    process.exit(0);
  }
  if (images.has('impacto-cratera-quente')) {
    const contrasts = craterPath.map(([zoom], i) => {
      const { size, pixels } = images.get('impacto-percurso-' + i),
        base = images.get('referencia-percurso-' + i).pixels;
      // The camera follows the projected contact. Sample inside the crater floor.
      const radius = Math.floor(size * 0.012 * zoom);
      let contrast = 0,
        count = 0;
      for (let y = -radius; y <= radius; y++)
        for (let x = -radius; x <= radius; x++) {
          const k = 4 * ((size / 2 + y) * size + size / 2 + x);
          contrast += Math.abs(pixels[k] - base[k]);
          count++;
        }
      return contrast / count;
    });
    assert(
      contrasts.every((value) => value > 10),
      'Crater must stay visible at its projected position throughout the camera path',
    );
    const close = images.get('impacto-percurso-2'),
      adjacent = images.get('impacto-percurso-3');
    let unstable = 0,
      samples = 0;
    for (let y = close.size / 4; y < (close.size * 3) / 4; y++)
      for (let x = close.size / 4; x < (close.size * 3) / 4; x++) {
        const k = 4 * (y * close.size + x);
        if (Math.abs(close.pixels[k] - adjacent.pixels[k]) > 10) unstable++;
        samples++;
      }
    assert(
      unstable < samples * 0.01,
      'Subpixel camera motion must preserve resolved crater details',
    );
    assert(
      images.get('impacto-percurso-0').pixels.equals(images.get('impacto-percurso-6').pixels),
      'Returning to orbit must reproduce the original scar',
    );
    const hot = images.get('impacto-cratera-quente'),
      cold = images.get('impacto-cratera-fria');
    let cooled = 0;
    for (let i = 0; i < hot.pixels.length; i += 4)
      if (hot.pixels[i] - cold.pixels[i] > 30) cooled++;
    assert(
      cooled > hot.size ** 2 * 0.01,
      'Lunar melt must visibly cool in the saved contact patch',
    );
  }
  if (images.has('impacto-atmosfera-0')) {
    const baseline = images.get('impacto-atmosfera--0.1').pixels;
    assert(
      baseline.equals(images.get('impacto-atmosfera-0').pixels),
      'Air must retain its pre-contact color through contact',
    );
    for (const [label, minAlpha, maxAlpha] of [
      ['surface', 240, 255],
      ['halo', 2, 180],
    ]) {
      const areas = [2, 6, 13].map((age) => {
        const image = images.get('impacto-atmosfera-' + age);
        let changed = 0;
        for (let i = 0; i < baseline.length; i += 4) {
          const alpha = baseline[i + 3];
          if (alpha >= minAlpha && alpha <= maxAlpha && Math.abs(image.pixels[i] - baseline[i]) > 3)
            changed++;
        }
        return changed;
      });
      assert(
        areas[0] > 0 && areas[0] < areas[1] && areas[1] < areas[2],
        label + ' atmospheric spread: ' + areas,
      );
    }
  }
  if (impactOnly) {
    for (const material of ['rock', 'water', 'gas', 'vacuum']) {
      const a = images.get('impacto-' + material),
        b = images.get('referencia-' + material);
      assert.notDeepEqual(a.pixels, b.pixels, material + ' must change rendered pixels');
      const prefix = material === 'rock' ? 'pluma-' : 'pluma-' + material + '-';
      for (const [earlier, later] of [
        [0.4, 2],
        [2, 5],
        [5, 10],
        [10, 17],
      ]) {
        assert.notDeepEqual(
          images.get(prefix + earlier).pixels,
          images.get(prefix + later).pixels,
          material + ' must evolve through every stage',
        );
      }
    }
    for (const age of [0.4, 2]) {
      const baseline = images.get('pluma-' + age).pixels;
      for (const type of ['cometa', 'metal']) {
        const pixels = images.get('pluma-' + type + '-' + age).pixels;
        let changed = 0,
          blue = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          const delta = pixels[i + 2] - baseline[i + 2];
          if (Math.abs(delta) > 2) changed++;
          blue += delta;
        }
        assert(changed > 30 && blue > 0, type + ' must affect the plume at ' + age);
      }
    }
    console.log(
      `Impact GLSL OK: ${output.frames.length} real renders, four materials, five stages, finite volumes and changing pixels.`,
    );
    process.exit(0);
  }
  checkStars(images);
  // Atmosphere extends outside the solid limb and vanishes when removed.
  for (const name of ['Titan', 'Vênus']) {
    const full = images.get(name),
      bare = images.get(name + '-sem-atmosfera');
    let halo = 0;
    for (let y = 0; y < full.size; y++)
      for (let x = 0; x < full.size; x++) {
        const r = Math.hypot(
          (((x + 0.5) / full.size) * 2 - 1) * 1.12,
          (((y + 0.5) / full.size) * 2 - 1) * 1.12,
        );
        if (r > 1.01 && r < 1.06) {
          const a = (y * full.size + x) * 4 + 3;
          halo += full.pixels[a];
          assert.equal(bare.pixels[a], 0, 'Removed atmosphere must leave transparent space');
        }
      }
    assert(halo > 1000, name + ' must have a resolved atmospheric halo');
  }
  for (const yaw of [0, 1.5, 3]) {
    const { pixels, size } = images.get('Terra-inundada-' + yaw);
    let checked = 0;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const qx = ((x + 0.5) / size) * 2 - 1,
          qy = ((y + 0.5) / size) * 2 - 1;
        if (qx * qx + qy * qy > 0.5) continue;
        const i = (y * size + x) * 4;
        assert(
          pixels[i + 2] > pixels[i + 1] + 10 && pixels[i + 1] > pixels[i] + 10,
          'Flooded GLSL Earth must hide continental colors',
        );
        checked++;
      }
    assert(checked > 100);
  }
  for (const name of ['Terra', 'Marte', 'Lua']) {
    const { pixels, size } = images.get('oceano-apos-impacto-' + name);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const qx = ((x + 0.5) / size) * 2 - 1,
          qy = ((y + 0.5) / size) * 2 - 1;
        if (qx * qx + qy * qy > 0.5) continue;
        const i = (y * size + x) * 4;
        assert(
          pixels[i + 2] > pixels[i + 1] + 5 && pixels[i + 1] > pixels[i] + 5,
          name + ' ocean must remain blue after impact, including beneath dust and crater scars',
        );
      }
  }
  for (const [a, b] of [
    ['Phobos', 'Deimos'],
    ['Lua', 'Mercúrio'],
    ['Io', 'Europa'],
    ['Europa', 'Titan'],
    ['Urano', 'Netuno'],
    ['Terra', 'Terra-sem-Sol'],
    ['Titan', 'Titan-sem-atmosfera'],
    ['Vênus', 'Vênus-sem-atmosfera'],
    ['impacto-rock', 'impacto-water'],
    ['impacto-gas', 'impacto-vacuum'],
  ]) {
    const x = images.get(a),
      y = images.get(b);
    let difference = 0;
    for (let row = 0; row < 64; row++)
      for (let column = 0; column < 64; column++) {
        const at = (image) =>
          (Math.floor(((row + 0.5) * image.size) / 64) * image.size +
            Math.floor(((column + 0.5) * image.size) / 64)) *
          4;
        for (let channel = 0; channel < 3; channel++)
          difference += Math.abs(x.pixels[at(x) + channel] - y.pixels[at(y) + channel]);
      }
    assert(difference / (64 * 64 * 3) > 2, a + ' and ' + b + ' unexpectedly identical');
  }
  for (const material of ['rock', 'water', 'gas', 'vacuum']) {
    const a = images.get('impacto-' + material),
      b = images.get('referencia-' + material);
    assert.equal(a.size, b.size);
    let difference = 0;
    for (let i = 0; i < a.pixels.length; i += 4)
      for (let c = 0; c < 3; c++) difference += Math.abs(a.pixels[i + c] - b.pixels[i + c]);
    assert(
      difference / (a.size * a.size * 3) > 0.05,
      material + ' impact did not affect the rendered pixels',
    );
  }
  for (let i = 1; i <= 3; i++) {
    const a = images.get('cratera-sucessiva-' + i),
      b = images.get('sem-ultima-cratera-' + i);
    let changed = 0;
    for (let p = 0; p < a.pixels.length; p += 4)
      if ([0, 1, 2].some((c) => Math.abs(a.pixels[p + c] - b.pixels[p + c]) > 5)) changed++;
    assert(
      changed > 20,
      'Permanent crater ' + i + ' must remain visible after consecutive impacts.',
    );
  }
  for (const name of ['Terra', 'Júpiter', 'Saturno', 'Vênus', 'Titan', 'Lua']) {
    const a = images.get('tempo-0-' + name),
      b = images.get('tempo-60-' + name);
    if (name === 'Lua') {
      assert.deepEqual(a.pixels, b.pixels, 'Weather must not move solid terrain.');
      assert.deepEqual(
        a.pixels,
        images.get('tempo-repetido-Lua').pixels,
        'Identical frames must keep stable terrain, including the limb.',
      );
    } else {
      let changed = 0;
      for (let i = 0; i < a.pixels.length; i += 4)
        if (Math.abs(a.pixels[i] - b.pixels[i]) > 2) changed++;
      assert(changed > 100, name + ' clouds must move while the globe is stationary.');
    }
  }
  for (const name of ['Júpiter', 'Saturno']) {
    const a = images.get('cinema-0-' + name),
      b = images.get('cinema-3-' + name);
    let changed = 0,
      visible = 0;
    for (let i = 0; i < a.pixels.length; i += 4) {
      if (a.pixels[i + 3] > 200) visible++;
      if (Math.abs(a.pixels[i] - b.pixels[i]) > 3) changed++;
    }
    assert(
      changed > visible * 0.03,
      name + ' atmospheric movement must be perceptible within three seconds, with a locked globe.',
    );
  }
  for (const name of ['Netuno', 'Urano', 'Titan', 'Vênus']) {
    const first = images.get('cinema-0-' + name),
      later = images.get('cinema-3600-' + name);
    for (const prefix of ['sem-sol-', 'comparacao-', 'movimento-reduzido-']) {
      assert(
        first.pixels.equals(images.get(prefix + name).pixels),
        prefix + name + ' must keep the fully lit, fixed-time appearance',
      );
    }
    // Unbounded shear creates high-frequency horizontal stripes. Measure
    // adjacent rows inside the globe, avoiding the limb, rings and backdrop.
    const n = first.size,
      radius = n / (name === 'Urano' ? 5.1 : 2.24);
    let start = 0,
      end = 0,
      moving = 0,
      count = 0;
    const soon = images.get('cinema-3-' + name);
    for (let y = 1; y < n; y++)
      for (let x = 0; x < n; x++) {
        if (Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) > radius * 0.88) continue;
        const at = (y * n + x) * 4;
        start += Math.abs(first.pixels[at] - first.pixels[at - 4 * n]);
        end += Math.abs(later.pixels[at] - later.pixels[at - 4 * n]);
        if (Math.abs(first.pixels[at] - soon.pixels[at]) > 2) moving++;
        count++;
      }
    assert(moving > count * 0.025, name + ' cloud structures must move within three seconds');
    assert(
      end > start * 0.4 && end < start * 1.9,
      name + ' cloud detail must stay coherent after one hour',
    );
  }
  // The bright companion clouds should still skirt the Neptune vortex after
  // an hour, even though the texture within the storm keeps circulating.
  const neptune = env.window.ORBITA_INITIAL.bodies.find((b) => b.name === 'Netuno');
  const spot = R.surfaceProjection(neptune, (-0.35 * 180) / Math.PI, (0.9 * 180) / Math.PI, {
    ...R.homeView(neptune, 0),
    time: 0,
  });
  for (const seconds of [0, 3, 3600]) {
    const { pixels, size } = images.get('cinema-' + seconds + '-Netuno');
    let bright = 0,
      core = 0,
      total = 0;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const dx = ((x + 0.5) / size - 0.5) * 2.24 - spot[0],
          dy = ((y + 0.5) / size - 0.5) * 2.24 - spot[1];
        const at = (y * size + x) * 4;
        if (Math.abs(dx) < 0.31 && dy > 0.055 && dy < 0.21 && pixels[at] > 158) bright++;
        if (Math.hypot(dx, dy) < 0.05) {
          core += pixels[at + 2] - pixels[at];
          total++;
        }
      }
    assert(
      bright > size * size * 0.00032 && core > total * 60,
      'Neptune vortex lost at ' + seconds + ' seconds',
    );
  }
  console.log(
    'Stellar rotation, spectral colors, ice giant storms and long-term atmospheric motion OK.',
  );
  // Compare cloud coverage and spatial variation inside the disk, excluding its halo.
  let initialCloudRoughness;
  for (const seconds of [0, 600, 3600, 14400]) {
    const a = images.get('nuvens-terra-' + seconds),
      b = images.get('limpa-terra-' + seconds),
      n = a.size;
    let total = 0,
      covered = 0,
      roughness = 0,
      opacity = 0;
    const cloud = (x, y) => Math.max(0, a.pixels[(y * n + x) * 4] - b.pixels[(y * n + x) * 4]);
    for (let y = 1; y < n - 1; y++)
      for (let x = 1; x < n - 1; x++) {
        if (Math.hypot(x - n / 2, y - n / 2) > n * 0.36) continue;
        const value = cloud(x, y);
        total++;
        if (value > 12) covered++;
        opacity += value;
        roughness += Math.abs(value - cloud(x + 1, y)) + Math.abs(value - cloud(x, y + 1));
      }
    assert(
      covered / total > 0.01 && covered / total < 0.35,
      'Earth clouds must be sparse but visible at ' + seconds + ' seconds',
    );
    const normalized = roughness / Math.max(1, opacity);
    if (initialCloudRoughness === undefined) initialCloudRoughness = normalized;
    assert(
      normalized < initialCloudRoughness * 2,
      'Earth clouds must not stretch into thin stripes after hours',
    );
  }
  const stormBody = env.window.ORBITA_INITIAL.bodies.find((b) => b.name === 'Júpiter');
  const stormPoint = R.surfaceProjection(stormBody, (-0.37 * 180) / Math.PI, -180 / Math.PI, {
    ...R.homeView(stormBody, 0),
    time: 0,
  });
  const stormX = 0.5 + stormPoint[0] / 2.24,
    stormY = 0.5 + stormPoint[1] / 2.24;
  let initialStorm;
  for (const seconds of stormTimes) {
    const frame = images.get('mancha-' + seconds),
      n = frame.size;
    let count = 0,
      sumX = 0,
      sumY = 0,
      minX = n,
      maxX = 0,
      minY = n,
      maxY = 0;
    for (let y = Math.floor(n * (stormY - 0.08)); y < n * (stormY + 0.08); y++)
      for (let x = Math.floor(n * (stormX - 0.16)); x < n * (stormX + 0.16); x++) {
        const p = (y * n + x) * 4,
          r = frame.pixels[p],
          g = frame.pixels[p + 1],
          b = frame.pixels[p + 2];
        if (r - g > 60 && g - b > 20) {
          count++;
          sumX += x;
          sumY += y;
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        }
      }
    assert(count > n * n * 0.002, 'Great Red Spot missing at ' + seconds + ' seconds');
    const storm = {
      count,
      x: sumX / count,
      y: sumY / count,
      width: maxX - minX,
      height: maxY - minY,
    };
    if (!initialStorm) initialStorm = storm;
    assert(
      storm.count / initialStorm.count > 0.85 && storm.count / initialStorm.count < 1.15,
      'Storm area must remain coherent at ' + seconds + ' seconds',
    );
    assert(
      Math.hypot(storm.x - initialStorm.x, storm.y - initialStorm.y) < n * 0.01,
      'Storm centre must remain attached to the globe',
    );
    assert(
      Math.abs(storm.width - initialStorm.width) < n * 0.015 &&
        Math.abs(storm.height - initialStorm.height) < n * 0.015,
      'Storm oval must not shear',
    );
  }
  assert.notDeepEqual(
    images.get('mancha-0').pixels,
    images.get('mancha-3').pixels,
    'Clouds and vortex circulation must remain animated',
  );
  const stormStart = images.get('mancha-0'),
    stormLater = images.get('mancha-3');
  let movingCore = 0;
  for (
    let y = Math.floor(stormStart.size * (stormY - 0.01));
    y < stormStart.size * (stormY + 0.01);
    y++
  )
    for (
      let x = Math.floor(stormStart.size * (stormX - 0.03));
      x < stormStart.size * (stormX + 0.03);
      x++
    ) {
      const at = (y * stormStart.size + x) * 4;
      if (Math.abs(stormStart.pixels[at] - stormLater.pixels[at]) > 2) movingCore++;
    }
  assert(movingCore > 20, 'The preserved storm must still circulate internally');

  // Explicit user preference: changing the Sun must not darken either hemisphere
  // or cast shadows between Saturn and its rings.
  for (const name of [
    'Lua',
    'Mercúrio',
    'Vênus',
    'Marte',
    'Júpiter',
    'Saturno',
    'Urano',
    'Netuno',
    'Io',
    'Europa',
    'Titan',
    'Ganymede',
    'Callisto',
    'Enceladus',
    'Iapetus',
    'Triton',
  ])
    assert.deepEqual(
      images.get(name).pixels,
      images.get(name + '-Sol-oposto').pixels,
      name + ' must remain fully lit with the Sun on either side',
    );
  console.log(
    `Real GLSL OK: ${output.frames.length} renders; compilation, linking, texture upload, surface materials, rings, no-Sun and four impact materials.\n${output.version}\n${output.renderer}`,
  );
  console.log('PNG renders: ' + destination);
}
