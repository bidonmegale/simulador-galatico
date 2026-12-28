const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
let uploads = 0;
const env = {
  window: {},
  document: {
    createElement() {
      return {
        getContext() {
          return {
            createImageData(w, h) {
              return { data: new Uint8ClampedArray(w * h * 4) };
            },
            putImageData(image) {
              uploads++;
              assert(image.data.some((v, i) => i % 4 === 3 && v > 0));
              assert.equal(image.data[3], 0);
            },
          };
        },
      };
    },
  },
  performance: { now: () => 0 },
};
vm.createContext(env);
vm.runInContext(fs.readFileSync('static/planet-renderer.js', 'utf8'), env);
const R = env.window.OrbitaPlanetRenderer,
  renderer = new R();
const hot = renderer.debrisDustSprite(true),
  cold = renderer.debrisDustSprite(false);
assert.notEqual(hot, cold);
assert.equal(renderer.debrisDustSprite(true), hot);
assert.equal(renderer.debrisDustSprite(false), cold);
assert.equal(uploads, 2, 'Dust materials upload once, never per frame');
const crust = renderer.lunarCrust(17);
assert.equal(renderer.lunarCrust(17), crust);
assert.notEqual(crust[0], crust[1]);
assert.equal(uploads, 4, 'Mineral texture and hot fissures are cached together');
const disk = Array.from({ length: 24 }, (_, i) => ({
  batch: 'visual',
  group: Math.floor(i / 8),
  born: 0,
  condense: 100,
  settle: 2,
  period: 0.4,
  a: [2.1, 3.8, 5.6][Math.floor(i / 8)],
  chunk_radius: 0.08,
  mean: ((i % 8) * Math.PI) / 4,
  u: [1, 0, 0],
  v: [0, 1, 0],
}));
const body = { id: 'host', impact_disk: disk, radius: 6371 };
function capture(time, quality, front) {
  renderer.qualityLevel = quality;
  const samples = [];
  const context = {
    globalAlpha: 1,
    save() {},
    restore() {},
    translate(x, y) {
      this.xy = [x, y];
    },
    rotate(angle) {
      this.angle = angle;
    },
    drawImage(sprite, ...coordinates) {
      assert(coordinates.every(Number.isFinite));
      assert(coordinates[2] > 0 && coordinates[3] > 0);
      assert(this.globalAlpha >= 0 && this.globalAlpha <= 1);
      samples.push([
        sprite === hot ? 'hot' : 'cold',
        this.globalAlpha,
        ...this.xy,
        this.angle,
        ...coordinates,
      ]);
    },
  };
  renderer.drawDebrisStreams(context, body, 500, 350, 80, { time, yaw: 0.7, pitch: 0.5 }, front);
  return samples;
}
assert.equal(
  capture(0, 0, false).length + capture(0, 0, true).length,
  0,
  'Dust emerges continuously from actual contact',
);
for (const time of [0.001, 0.2, 1, 25, 65, 99.999, 100, 200]) {
  const front = capture(time, 0, true),
    back = capture(time, 0, false);
  assert.deepEqual(
    front,
    capture(time, 0, true),
    'Paused and saved times reproduce the same density',
  );
  const high = front.length + back.length,
    low = capture(time, 2, true).length + capture(time, 2, false).length;
  assert(high < 8000, 'Bounded full-quality dust budget');
  assert(low < high && low < 2500, 'Low tier meaningfully reduces dust work');
}
console.log(
  'Debris dust OK: cached mineral texture, finite density, deterministic replay, continuous birth and adaptive sample budgets.',
);

// Repeated collisions retain old rings; a moon uses its batch, never its duplicate name.
const draws = [];
renderer.draw = (g, b, x, y, r, options) => {
  draws.push({ b, options });
  return true;
};
renderer.drawImpactOverlay = () => {};
const context = new Proxy(
  {},
  {
    get: (_, key) => (key === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}),
    set: () => true,
  },
);
const packet = { ...disk[8], batch: 'new' };
const oldMoon = {
  id: 'old-8',
  name: 'Lua de impacto 1',
  parent: 'host',
  radius: 10,
  impact_origin: { batch: 'old', group: 1 },
  position: [0.001, 0, 0],
};
const newMoon = { ...oldMoon, id: 'new-8', radius: 100, impact_origin: { batch: 'new', group: 1 } };
renderer.drawGenesis(
  context,
  { ...body, position: [0, 0, 0], impact_disk: [disk[0]] },
  [oldMoon, newMoon],
  0,
  0,
  100,
  { time: 100, orbitTime: 0.7, disk: [packet] },
);
assert(
  draws.some((d) => d.b.id === 'new-8' && d.options.time === 0.7),
  'Final moon uses current batch and slow presentation rotation',
);
assert(
  draws.find((d) => d.b.id === 'host').b.impact_disk.some((p) => p.batch === 'visual'),
  'Previous inner rings remain visible',
);
assert.equal(
  draws.find((d) => d.b.id === 'new-8').options.fragmentHeat,
  0.16,
  'Formation has no abrupt white flash at completion',
);
console.log(
  'Moon presentation OK: repeated-impact identity, persistent previous rings, slow rotation and continuous completion heat.',
);

const contacts = [1, 2].map((id) => ({
  id: String(id),
  time: id,
  radius: 0.08,
  position: [2, 0, 0],
}));
const merged = { id: 'planet', lunar_contacts: contacts },
  snapshot = { bodies: [merged] };
renderer.observeImpacts(snapshot, true, false);
assert.equal(renderer.lunarFlashes.size, 2);
const starts = [...renderer.lunarFlashes.values()].map((f) => f.start);
assert(starts[1] > starts[0]);
let sparks = 0;
const flashContext = new Proxy(
  {},
  {
    get: (_, key) =>
      key === 'createRadialGradient'
        ? () => ({ addColorStop() {} })
        : key === 'stroke'
          ? () => sparks++
          : () => {},
    set: () => true,
  },
);
for (const front of [false, true])
  renderer.drawDebris(flashContext, merged, 0, 0, 50, { now: starts[0] + 50 }, front);
assert.equal(sparks, 16, 'First contact remains visible after the disk disappears');
renderer.observeImpacts(snapshot);
assert.deepEqual(
  [...renderer.lunarFlashes.values()].map((f) => f.start),
  starts,
);
renderer.observeImpacts(snapshot, true);
assert.equal(renderer.lunarFlashes.size, 0);

// Replay a batch delivered in separate updates while the first encounter is on screen.
const pair = {
  id: 'p20',
  survivor: 'p19',
  time: 9.83,
  position: [0, 2, 0],
  tangent: [1, 0, 0],
  radius: 0.05,
  survivor_radius: 0.05,
  approach_sign: 1,
};
const follow = { ...pair, id: 'p21', time: 9.84, survivor_radius: Math.cbrt(2) * 0.05 };
const accreting = { id: 'host', lunar_contacts: [pair] };
renderer.observeImpacts({ bodies: [accreting] });
accreting.lunar_contacts.push(follow);
renderer.observeImpacts({ bodies: [accreting] });
const encounters = [...renderer.lunarFlashes.values()];
assert.equal(encounters[1].start - encounters[0].start, 1800);
function countRocks(progress, light) {
  const rocks = [],
    ctx = {
      save() {},
      restore() {},
      beginPath() {},
      moveTo(x, y) {
        this.first = [x, y];
      },
      lineTo() {},
      closePath() {},
      stroke() {},
      arc() {},
      fill() {
        if (this.fillStyle === '#c5b49e') rocks.push(this.first);
      },
    };
  for (const front of [false, true])
    renderer.drawDebris(ctx, accreting, 0, 0, 100, { now: progress * 1800, light }, front);
  return rocks;
}
assert.equal(countRocks(0.1).length, 2);
assert.equal(countRocks(0.8).length, 1);
assert.deepEqual(countRocks(0.1, [1, 0, 0]), countRocks(0.1, [-1, 0, 0]));
const encounterFrame = (t) => {
  const rocks = [],
    drops = [],
    r = new R();
  r.drawLunarMineral = (_, id, x, y, radius, temp) => rocks.push({ radius, temp });
  const g = {
    save() {},
    restore() {},
    fillRect() {},
    fill() {},
    beginPath() {},
    arc(...v) {
      drops.push(v);
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
  };
  for (const front of [false, true])
    r.drawLunarContact(g, pair, t, R.viewMatrix(0, 0.3), 0, 0, 100, front);
  assert(Math.abs(rocks.reduce((sum, p) => sum + p.radius ** 3, 0) - 250) < 1e-8);
  return { rocks, drops };
};
assert.equal(encounterFrame(0.45).drops.length, 0);
assert(encounterFrame(0.55).drops.length > 0);
assert.deepEqual(encounterFrame(0.55), encounterFrame(0.55));
assert(encounterFrame(0.55).rocks[0].temp > encounterFrame(0.8).rocks[0].temp);
renderer.observeImpacts({ bodies: [accreting] }, true);
assert.equal(renderer.lunarFlashes.size, 0, 'Loading a save does not replay old encounters');

const directed = { point: [1, 0, 0], streamDirection: [0.6, 0.8, 0], scale: 0.12 };
const grainIndex = 18;
const landing = R.ejectaLanding(directed, grainIndex);
const delaySeed = Math.sin((grainIndex + 70) * 127.1 + 311.7) * 43758.5453;
const launchDelay = 0.05 + (delaySeed - Math.floor(delaySeed)) * 0.35;
const start = R.ejectaPosition(directed, launchDelay + 1e-6, grainIndex).position;
assert(Math.abs(start[1] / (start[0] - 1) - 0.8 / 0.6) < 1e-4);
assert(landing.position.every(Number.isFinite));
assert.equal(R.ejectaPosition(directed, landing.age + 1e-6, grainIndex), null);

const datedImpact = { id: 'early', survivor: 'planet', time: 1, ejected_mass_solar: 1e-8 };
renderer.impactVisuals.set(datedImpact.id, { event: datedImpact, born: 0 });
renderer.knownImpacts.add(datedImpact.id);
renderer.observeImpacts({ time: 31, bodies: [merged], events: [datedImpact] });
assert.equal(
  renderer.activeImpacts('planet', 0).length,
  0,
  'A calendar jump shows the current disk without replaying the contact',
);

// Exterior condensations share the packet's growing solid volume throughout capture.
{
  const packet = { ...disk[8], lunar: true, body_id: 'seed', chunk_radius: 0.08 };
  const host = { ...body, impact_disk: [packet] },
    r = new R(),
    scale = 100;
  r.drawDebrisStreams = () => {};
  for (const cooling of [0.4, 1, 1.55, 1.9, 2]) {
    const time = packet.born + packet.settle * cooling,
      rocks = [];
    r.drawLunarMineral = (_, id, x, y, radius) => rocks.push({ id, x, y, radius });
    for (const front of [false, true]) r.drawDebris(context, host, 0, 0, scale, { time }, front);
    const solid = R.debrisStructure(packet, [packet], time).radius * scale;
    assert(Math.abs(rocks.reduce((sum, p) => sum + p.radius ** 3, 0) - solid ** 3) < 0.05);
    if (cooling === 1) {
      assert.equal(rocks.length, 3);
      assert(Math.hypot(rocks[1].x - rocks[2].x, rocks[1].y - rocks[2].y) > solid);
    }
    if (cooling === 1.55)
      assert.equal(rocks.length, 2, 'The first satellite joins before the second');
    if (cooling === 2) assert.equal(rocks.length, 1);
  }
}

// Follow the same recorded Mars parcels through the volume, the arm and pause.
for (const file of ['initial-state', 'lab-profiles', 'lab', 'collisions', 'local-engine'])
  vm.runInContext(fs.readFileSync('static/' + file + '.js', 'utf8'), env);
{
  const sim = new env.window.OrbitaLocalSimulation(),
    r = new R();
  const earth = sim.state.bodies.find((b) => b.name === 'Terra'),
    mars = sim.state.bodies.find((b) => b.name === 'Marte');
  const previous = [earth, mars];
  let clock = 0;
  env.performance.now = () => clock;
  sim.request('collision-launch', { source: mars.id, target: earth.id, speed: 12, angle: 25 });
  sim.advance(0.04);
  sim.state.paused = false;
  r.observeImpacts(sim.state, false, false, previous);
  r.available = true;
  const effect = [...r.impactVisuals.values()][0],
    event = effect.event,
    orbit = effect.armPaths.find((p) => p.kind === 'orbit');
  assert.equal(effect.armPaths.filter((p) => p.plate).length, 2);
  const yaw = Math.atan2(-event.normal[1], event.normal[0]) + 0.33;
  const view = (s, turn = 0) => ({
    now: 1000 * s,
    time: event.time,
    rotationTime: event.time,
    yaw: yaw + turn,
    pitch: 1.48 - turn * 0.68,
  });
  const cloud = (s, turn = 0) => r.impactCloud(earth, view(s, turn), [effect], 42);
  const hero = (c) => c.parcels.find((item) => item.piece?.slot === 0);
  const early = 0.12 + orbit.plate.rank * 6.2 + 0.8;
  const transition = cloud(early),
    gpu = transition.plates.find((p) => p.slot === 0),
    canvas = hero(transition);
  assert(gpu.handoff > 0 && gpu.handoff < 1);
  assert.equal(canvas.piece, gpu);
  assert.equal(canvas.opacity, gpu.handoff);
  assert.deepEqual(canvas.q, gpu.q);
  const material = gpu.atlas;
  assert(
    material.pixels.some(
      (v, i) => i % 4 === 0 && v > material.pixels[i + 2] + 40 && material.pixels[i + 3] === 255,
    ),
  );
  for (const turn of [0, (54 * Math.PI) / 180]) {
    for (const s of [3, 6]) {
      r.qualityLevel = 0;
      const high = cloud(s, turn),
        slab = hero(high);
      assert.equal(slab.piece.atlas, material);
      assert.equal(slab.opacity, 1);
      assert.equal(high.plates.length, 0);
      assert(
        high.parcels.every((item, i) => !i || item.q[2] >= high.parcels[i - 1].q[2]),
        'Crossing streams are drawn in depth order',
      );
      const { axis, cross } = slab.piece,
        faceWidth =
          (84 * Math.abs(axis[0] * cross[1] - axis[1] * cross[0])) / Math.hypot(axis[0], axis[1]);
      assert(faceWidth > 3, 'A finite rocky edge remains legible at phone scale');
      r.qualityLevel = 2;
      const low = cloud(s, turn);
      assert.deepEqual(hero(low), slab);
      assert(low.parcels.length < high.parcels.length * 0.6);
    }
  }
  r.qualityLevel = 0;
  const bandAt = (s, project) => {
    const parcels = [];
    r.drawImpactArm(
      { ...effect, armPaths: [orbit] },
      s,
      42,
      1,
      [0, 0],
      project,
      false,
      parcels,
      [],
    );
    return parcels.filter((item) => !item.piece);
  };
  const j = Math.round(orbit.profile.gap * 96),
    distance = (a, b) => Math.hypot(...a.q.map((v, k) => v - b.q[k]));
  const six = bandAt(6, (p) => p),
    nine = bandAt(9, (p) => p),
    side = bandAt(9, ([x, y, z]) => [z, y, -x]);
  assert(nine[j].opacity < nine[j + 9].opacity * 0.12);
  assert(distance(nine[j - 9], nine[j + 9]) > distance(six[j - 9], six[j + 9]) * 1.3);
  assert(distance(six[j - 9], nine[j - 9]) > 0.2 && distance(six[j + 9], nine[j + 9]) > 0.2);
  assert.equal(nine[j].opacity, side[j].opacity);
  assert(Math.abs(distance(nine[j - 9], nine[j + 9]) - distance(side[j - 9], side[j + 9])) < 1e-8);
  assert(
    nine.some((p, i) => Math.abs(p.long - side[i].long) > 1e-3),
    'The same parcel foreshortens along the line of sight',
  );
  // Pause longer than the entire effect, then resume without losing its identity.
  clock = 6000;
  sim.state.paused = true;
  r.observeImpacts(sim.state);
  const paused = cloud(6);
  clock = 60000;
  r.observeImpacts(sim.state);
  assert.equal(r.activeImpacts(earth.id).length, 1);
  assert.deepEqual(cloud(60), paused);
  sim.state.paused = false;
  r.observeImpacts(sim.state);
  assert.deepEqual(cloud(60), paused);
  assert.notDeepEqual(hero(cloud(61)).q, hero(paused).q);
  r.available = false;
  assert.equal(hero(cloud(60)).piece.atlas, material);
  r.reducedMotion = true;
  assert.equal(hero(cloud(60)), undefined);
}
console.log(
  'Crust and arm OK: shared emissive-volume and Canvas pose, phone-scale thickness, growing material gaps, depth, detail tiers, pause and reduced motion.',
);

// The current lunar packets must feed their seed along coherent 3-D arms.
{
  const r = new R(),
    packet = { ...disk[8], lunar: true, orbitTime: 0.2 },
    host = { impact_disk: [packet] };
  const arms = (time = 2) =>
    r.impactCloud(host, { time, pitch: 0.84 }, [], 120).parcels.filter((p) => p.vortex);
  const high = arms();
  assert(high.length > 100);
  assert(high.every((p) => p.thread.offset.every(Number.isFinite) && p.thread.heat >= 0));
  assert(
    high.some((p) => p.thread.heat > 0.7),
    'A hot filament feeds the seed',
  );
  assert.deepEqual(high, arms());
  assert.equal(arms(0).length + arms(4).length, 0);
  assert(high.every((p) => p.q.every(Number.isFinite) && p.long >= p.short && p.opacity >= 0));
  packet.orbitTime += 0.02;
  assert.notDeepEqual(high, arms());
  r.qualityLevel = 2;
  assert(arms().length < high.length);
  r.reducedMotion = true;
  assert.equal(arms().length, 0);
  console.log(
    'Lunar spirals OK: orbital motion, adaptive detail, pause, expiry and reduced motion.',
  );
}

// Exercise the renderer bundled in the normal solar view after +30 days.
for (const name of ['Lua', 'Marte']) {
  let now = 1000;
  env.performance.now = () => now;
  const sim = new env.window.OrbitaLocalSimulation(),
    r = new R();
  const [earth, source] = ['Terra', name].map((n) => sim.state.bodies.find((b) => b.name === n));
  sim.request('collision-launch', { source: source.id, target: earth.id, speed: 12, angle: 25 });
  const before = sim.request('lab-step', { days: 0.01 });
  r.observeImpacts(before);
  const after = sim.request('lab-step', { days: 30 }),
    host = after.bodies.find((b) => b.id === earth.id);
  after.paused = false;
  r.observeImpacts(after, false, false, before.bodies, before.time);
  const clip = r.diskClips.get(host.id),
    at = (s) => R.diskPlayback(host, clip, after.time, now + s * 1000);
  assert(clip.opening > 0 && clip.contacts.length >= 4);
  assert.equal(r.lunarFlashes.size, 0, 'No second set of rocks at the catalogue position');
  const start = at(0);
  assert.equal(start.disk.length, 24);
  assert(Math.abs(start.clock - before.time) < 1e-10);
  const old = before.bodies.find((b) => b.id === host.id).impact_disk;
  const volume = (parts) =>
    parts.filter((p) => p.group).reduce((a, p) => a + p.chunk_radius ** 3, 0);
  const original = volume(old),
    snapshot = JSON.stringify(host);
  for (const packet of start.disk) {
    const p = old.find((o) => o.body_id === packet.body_id);
    const x = R.debrisFlight(packet, start.clock),
      y = R.debrisFlight(p, before.time);
    assert(Math.hypot(...x.map((v, k) => v - y[k])) < 1e-8);
  }
  for (let i = 0; i < clip.contacts.length; i++) {
    const contact = clip.contacts[i],
      t = clip.opening + (i + 0.48) * clip.interval;
    const scene = at(t),
      rocks = [contact.survivor, contact.id].map((id) => scene.disk.find((p) => p.body_id === id));
    const [a, b] = rocks.map((p) => R.debrisFlight(p, scene.clock));
    const distance = Math.hypot(...a.map((v, k) => v - b[k]));
    const radius = rocks.reduce((sum, p) => sum + p.chunk_radius * p.radius_scale, 0);
    assert(Math.abs(distance - radius) < radius * 0.005, 'Surface contact before compression');
    for (const delta of [-0.1, 0, 0.2, 0.45, 0.8]) {
      const frame = at(t + delta);
      assert(Math.abs(volume(frame.disk) - original) < 1e-10);
      assert.deepEqual(frame, at(t + delta));
    }
  }
  const final = at(clip.opening + clip.interval * clip.contacts.length + 2.51);
  assert(final.done);
  assert.equal(JSON.stringify(host), snapshot);
  now += (clip.opening + 0.5) * 1000;
  after.paused = true;
  r.observeImpacts(after);
  const frozen = at(0);
  now += 15000;
  r.observeImpacts(after);
  assert.deepEqual(at(0), frozen);
  after.paused = false;
  r.observeImpacts(after);
  assert.deepEqual(at(0), frozen);
  r.observeImpacts(after, true);
  assert.equal(r.diskClips.size, 0);
}
console.log(
  'Live disk playback OK: launch continuity, surface contact, volume, pause, resume and load.',
);

// Without WebGL the mineral and molten layers rotate together on the same clock.
{
  const r = new R(),
    moon = JSON.parse(fs.readFileSync('tests/fixtures/lua-depois.json', 'utf8')).bodies.find(
      (b) => b.impact_origin?.birth_a,
    );
  const rotations = [],
    g = {
      save() {},
      restore() {},
      translate() {},
      drawImage() {},
      rotate(a) {
        rotations.push(a);
      },
    };
  r.available = false;
  const time = moon.impact_origin.formed;
  for (const t of [time, time, time + moon.rotation_period_days / 4])
    r.draw(g, moon, 20, 20, 12, { time: t });
  assert.equal(rotations.length, 3);
  assert.equal(rotations[0], rotations[1]);
  assert(Math.abs(rotations[2] - rotations[1] + Math.PI / 2) < 1e-9);
  console.log(
    'Canvas impact moon OK: identical paused frames and a quarter turn on the simulation clock.',
  );
}
