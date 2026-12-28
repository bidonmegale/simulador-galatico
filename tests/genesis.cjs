const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const elements = new Map(),
  element = (id) => {
    if (!elements.has(id))
      elements.set(id, {
        hidden: false,
        value: 0,
        textContent: '',
        classList: { toggle() {} },
        addEventListener() {},
        setAttribute() {},
        focus() {},
      });
    return elements.get(id);
  };
const env = {
  window: {},
  document: { getElementById: element, body: element('body'), createElement: () => ({}) },
  performance: { now: () => 0 },
  Intl,
  console,
};
vm.createContext(env);
for (const file of [
  'initial-state',
  'lab-profiles',
  'lab',
  'collisions',
  'local-engine',
  'planet-renderer',
  'genesis',
])
  vm.runInContext(fs.readFileSync('static/' + file + '.js', 'utf8'), env);
module.exports = (async () => {
  const sim = new env.window.OrbitaLocalSimulation(),
    R = env.window.OrbitaPlanetRenderer,
    renderer = new R();
  const samples = [],
    frames = [];
  renderer.drawGenesis = (g, body, bodies, x, y, r, options) => {
    assert(r > 0);
    assert([x, y, r, options.time].every(Number.isFinite));
    samples.push(options);
    frames.push({ x, y, r, options });
  };
  const earth = sim.state.bodies.find((b) => b.name === 'Terra'),
    moon = sim.state.bodies.find((b) => b.name === 'Lua');
  const mass = sim.state.bodies.reduce((n, b) => n + b.mass, 0);
  sim.request('collision-launch', { source: moon.id, target: earth.id, speed: 12, angle: 25 });
  const api = async (path, data) => sim.request(path, data),
    director = env.window.createOrbitaGenesis({ getState: () => sim.state, api, renderer });
  director.start(earth.id, moon.id);
  assert(director.active);
  assert(director.rate(sim.state) < 0.1);
  let now = 0;
  const context = {};
  const frame = () => {
    now += 100;
    director.render(context, 1440, 960, now);
  };
  frame();
  assert.equal(element('genesis-phase').textContent, 'Encontro de mundos');
  const beforeContact = structuredClone(sim.state.bodies);
  for (let i = 0; i < 100 && !sim.state.collision_count; i++) sim.advance(0.01);
  renderer.observeImpacts(sim.state, false, false, beforeContact);
  now += 3100;
  frame();
  assert.equal(samples.at(-1).contactSeconds, 0);
  now += 3800;
  frame();
  assert.equal(samples.at(-1).contactSeconds, 0.1, 'Um quadro lento não pula a compressão');
  assert.equal(element('genesis-phase').textContent, 'O instante da ruptura');
  assert(element('genesis-replay').hidden);
  const pausedTime = sim.state.time;
  sim.state.paused = true;
  const beforePause = frames.length;
  for (let i = 0; i < 100; i++) frame();
  assert.equal(sim.state.time, pausedTime);
  assert.equal(frames.length, beforePause + 1, 'Em pausa basta desenhar uma vez');
  renderer.materialRevision++;
  frame();
  assert.equal(frames.length, beforePause + 2, 'Uma textura pronta atualiza o quadro pausado');
  element('genesis-camera').onclick();
  frame();
  assert.equal(frames.length, beforePause + 3, 'A câmera manual responde durante a pausa');
  element('genesis-camera').onclick();
  assert.equal(element('genesis-phase').textContent, 'O instante da ruptura');
  sim.state.paused = false;
  for (let i = 0; i < 160; i++) frame();
  assert.equal(element('genesis-evolve').disabled, false);
  const live = frames.at(-1),
    scrub = element('genesis-scrub'),
    replay = element('genesis-replay');
  assert(!replay.hidden);
  sim.state.paused = true;
  const saved = JSON.stringify(sim.state);
  replay.onclick();
  frame();
  assert(!scrub.hidden && element('genesis-evolve').hidden);
  assert.equal(director.rate(sim.state), 0);
  assert.equal(samples.at(-1).contactSeconds, 0);
  assert(frames.at(-1).r > live.r * 1.5);
  for (let i = 0; i < 20; i++) frame();
  assert(Math.abs(samples.at(-1).contactSeconds - 0.5) < 1e-10);
  scrub.value = '.54';
  scrub.oninput();
  frame();
  const frozen = frames.at(-1);
  for (let i = 0; i < 10; i++) frame();
  assert.equal(frames.at(-1), frozen, 'O replay parado reutiliza o desenho');
  scrub.value = '3';
  scrub.oninput();
  frame();
  assert.equal(samples.at(-1).contactSeconds, 3);
  element('genesis-pause').onclick();
  frame();
  assert.equal(samples.at(-1).contactSeconds, 0);
  replay.onclick();
  frame();
  assert(scrub.hidden && !element('genesis-evolve').hidden);
  assert.deepEqual(frames.at(-1), live);
  assert.equal(JSON.stringify(sim.state), saved);
  sim.state.paused = false;
  console.log(
    'Impact replay OK: quarter speed, seeking, close-up, paused frame, restart and unmodified live scene.',
  );
  await element('genesis-evolve').onclick();
  assert.equal(director.rate(sim.state), 0);
  let sawGather = false;
  for (let i = 0; i < 1800; i++) {
    frame();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    if (element('genesis-phase').textContent === 'A gravidade reúne') sawGather = true;
    if (element('genesis-evolve').textContent === 'Formação concluída') break;
  }
  assert(
    samples.some((frame) => {
      const seeds = frame.disk.filter((p) => p.group).length;
      return seeds > 1 && seeds < 8;
    }),
    'Cinematic evolution shows intermediate mergers',
  );
  assert(sawGather);
  assert.equal(element('genesis-moons').textContent, '1 / 1');
  const encounters = samples.filter((o) => o.lunarSequence?.flash);
  assert.equal(
    new Set(encounters.map((o) => o.lunarSequence.flash.id)).size,
    7,
    'Every recorded conjunction plays once',
  );
  const volume = (o) => o.disk.filter((p) => p.group).reduce((n, p) => n + p.chunk_radius ** 3, 0);
  for (const o of encounters)
    assert(Math.abs(volume(o) - volume(encounters[0])) < 1e-10, 'Continuous volume transfer');
  assert.equal(samples.at(-1).disk.filter((p) => p.group).length, 1);
  const finaleTime = sim.state.time;
  for (let i = 0; i < 50; i++) {
    frame();
    await Promise.resolve();
  }
  assert.equal(sim.state.time, finaleTime, 'The finale cannot advance the physical calendar');
  assert(sim.state.paused);
  assert(Math.abs(sim.state.bodies.reduce((n, b) => n + b.mass, 0) - mass) < 1e-14);
  assert.equal(sim.state.bodies.filter((b) => b.debris).length, 0);
  const last = frames.at(-1),
    finalMoon = sim.state.bodies.find((b) => b.impact_origin?.birth_a);
  assert.equal(last.options.newborn.body.id, finalMoon.id);
  assert.equal(last.options.newborn.blend, 1);
  assert.equal(last.options.newborn.push, 1);
  assert.equal(
    last.options.newborn.body.environment.temperature_k,
    finalMoon.environment.temperature_k,
  );
  assert(last.r > 240 && last.y - last.r > 100, 'Final camera has room for the clock and caption');
  const end = samples.at(-1).orbitTime;
  frame();
  assert.equal(samples.at(-1).orbitTime, end, 'Completed observation remains still');
  sim.request('load', sim.request('state'));
  assert.equal(sim.state.bodies.filter((b) => b.name.startsWith('Lua de impacto')).length, 1);
  element('genesis-exit').onclick();
  assert(!director.active);
  assert.equal(director.rate(sim.state), null);
  console.log(
    'Genesis OK: approach pacing, actual contact, paused choreography, accelerated whole-system evolution, one moon, mass conservation, persistence and exit.',
  );
  // Mars at this angle returns the condensations to Earth. It must
  // never keep jumping the calendar in search of a nonexistent satellite.
  const marsSim = new env.window.OrbitaLocalSimulation();
  const [host, source] = ['Terra', 'Marte'].map((name) =>
    marsSim.state.bodies.find((b) => b.name === name),
  );
  marsSim.request('collision-launch', { source: source.id, target: host.id, speed: 12, angle: 25 });
  const marsDirector = env.window.createOrbitaGenesis({
    getState: () => marsSim.state,
    api: async (path, data) => marsSim.request(path, data),
    renderer,
  });
  marsDirector.start(host.id, source.id);
  while (!marsSim.state.collision_count) marsSim.advance(0.01);
  const marsFrame = () => marsDirector.render({}, 1440, 960, (now += 100));
  for (let i = 0; i < 155; i++) marsFrame();
  await element('genesis-evolve').onclick();
  let pausedPair = false,
    sawReturn = false;
  for (let i = 0; i < 900; i++) {
    marsFrame();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    const shot = samples.at(-1).lunarSequence;
    if (shot?.flash && !pausedPair) {
      marsSim.state.paused = true;
      marsFrame();
      marsFrame();
      assert.deepEqual(samples.at(-1).lunarSequence, samples.at(-2).lunarSequence);
      marsSim.state.paused = false;
      pausedPair = true;
    }
    if (shot?.returning) sawReturn = true;
    if (element('genesis-evolve').textContent === 'Sem lua em órbita') break;
  }
  assert(pausedPair && sawReturn);
  assert.equal(element('genesis-phase').textContent, 'O material retorna ao planeta');
  assert.equal(samples.at(-1).disk.length, 0);
  assert(marsSim.state.time < 30);
  console.log(
    'Mars fallback OK: paused pair, return to Earth and finite ending without a satellite.',
  );
  // The shared giant overlay must render finite geometry throughout its lifetime.
  const g = new Proxy(
    {},
    {
      get: (_, key) =>
        key.startsWith('create')
          ? () => ({ addColorStop() {} })
          : (...args) => {
              for (const a of args) if (typeof a === 'number') assert(Number.isFinite(a), key);
            },
      set: () => true,
    },
  );
  renderer.available = true;
  const effect = {
    giant: true,
    born: 0,
    contactScale: 0.27,
    scale: 0.2,
    power: 1,
    gravity: 9.81,
    point: [0, 1, 0],
    event: { survivor: 'host', time: 0 },
  };
  renderer.impactVisuals.set('giant', effect);
  for (const reduced of [false, true])
    for (const quality of [0, 2])
      for (const seconds of [0, 0.02, 0.5, 2, 4, 7, 10, 12]) {
        renderer.reducedMotion = reduced;
        renderer.qualityLevel = quality;
        renderer.drawImpactOverlay(
          g,
          { id: 'host', name: 'Terra', kind: 'planet', mass: 3e-6, radius: 6371 },
          0,
          0,
          200,
          { now: seconds * 1000 },
        );
      }
  console.log(
    'Genesis overlay OK: giant crowns and ballistic shards, all phases, quality tiers and reduced motion.',
  );
})();

// Camera motion is continuous, pause-deterministic, and completely optional.
const camera = env.window.OrbitaGenesisCamera;
const before = camera({ width: 1440, height: 960, seconds: 6 }),
  contact = camera({ width: 1440, height: 960, seconds: 6, contact: 0 });
assert(Math.abs(before.radius - contact.radius) < 1e-10);
assert(Math.abs(before.yaw - contact.yaw) < 1e-10);
for (const t of [2, 6, 10, 20, 60])
  assert.equal(
    camera({ width: 1440, height: 960, seconds: 6 + t, contact: t }).radius,
    contact.radius,
    'The planet cannot visually shrink while the magma spreads',
  );
assert(
  camera({ width: 1440, height: 960, seconds: 26, contact: 20, diskReveal: 1 }).radius <
    contact.radius,
  'Reveal the disk only during requested accretion',
);
for (let t = 0; t <= 20; t += 0.05) {
  const params = { width: 390, height: 844, seconds: 6 + t, contact: t, progress: 0.4 };
  const frame = camera(params),
    next = camera({ ...params, seconds: 6 + t + 1e-5, contact: t + 1e-5 });
  for (const key of ['radius', 'x', 'y', 'yaw', 'pitch']) {
    assert(Number.isFinite(frame[key]));
    assert(Math.abs(frame[key] - next[key]) < 0.01);
  }
  assert.deepEqual(frame, camera(params));
  const free = camera({ ...params, manual: true, yaw: 0.81, pitch: 0.31 }),
    reduced = camera({ ...params, reduced: true, yaw: 0.81, pitch: 0.31 });
  assert.equal(free.yaw, 0.81);
  assert.equal(free.pitch, 0.31);
  assert.equal(reduced.yaw, 0.81);
  assert.equal(reduced.pitch, 0.31);
}
// Destroyed body plates tile the original image and only then separate.
const shard = env.window.OrbitaPlanetRenderer.giantShard;
const shards = Array.from({ length: 12 }, (_, i) => shard([1, 0, 0], [0, 1, 0], 0.27, 0, i));
let area = 0;
for (const s of shards) {
  const p = s.polygon;
  for (let i = 0; i < p.length; i++)
    area += (p[i][0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * p[i][1]) / 2;
}
assert(Math.abs(area - 4.84) < 1e-10, 'Plates cover the complete source image without lost area');
for (let i = 0; i < 12; i++)
  for (const t of [0, 0.1, 1, 2, 2.5, 4]) {
    const s = shard([1, 0, 0], [0, 1, 0], 0.27, t, i);
    assert(s.position.every(Number.isFinite));
    assert(s.fade >= 0 && s.fade <= 1);
    if (t >= 2.5) assert.equal(s.fade, 0);
    assert.deepEqual(s, shard([1, 0, 0], [0, 1, 0], 0.27, t, i));
  }
console.log(
  'Cinematic direction OK: continuous camera, manual/reduced motion, complete irregular partition, deterministic shattering and expiry.',
);

// Thermal presentation is a local copy; actual impact damage remains immediate.
{
  const renderer = new env.window.OrbitaPlanetRenderer(),
    drawn = [];
  renderer.draw = (g, body) => {
    drawn.push(body);
    return true;
  };
  renderer.drawImpactOverlay = () => {};
  const g = new Proxy({}, { get: () => () => {}, set: () => true });
  const body = { id: 'test', radius: 6371, environment: { temperature_k: 6000, impact_dust: 0.8 } };
  renderer.drawGenesis(g, body, [], 0, 0, 100, {
    contactSeconds: 0,
    thermalStart: { temperature: 288, dust: 0 },
  });
  assert(Math.abs(drawn[0].environment.temperature_k - 288) < 1e-9);
  assert.equal(body.environment.temperature_k, 6000);
  renderer.drawGenesis(g, body, [], 0, 0, 100, {
    contactSeconds: 10,
    thermalStart: { temperature: 288, dust: 0 },
  });
  assert.equal(drawn[1].environment.temperature_k, 6000);
  assert.equal(body.environment.impact_dust, 0.8);
  console.log(
    'Cinematic thermal transition OK: gradual appearance, unchanged physical heat/damage and exact final state.',
  );
}
