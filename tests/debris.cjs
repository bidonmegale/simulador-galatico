const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const env = { window: {}, performance: { now: () => 0 } };
vm.createContext(env);
for (const file of [
  'initial-state.js',
  'lab-profiles.js',
  'lab.js',
  'collisions.js',
  'local-engine.js',
])
  vm.runInContext(fs.readFileSync('static/' + file, 'utf8'), env);
const sim = new env.window.OrbitaLocalSimulation(),
  earth = sim.state.bodies.find((b) => b.name === 'Terra'),
  moon = sim.state.bodies.find((b) => b.name === 'Lua');
const total = () => sim.state.bodies.reduce((n, b) => n + b.mass, 0),
  before = total(),
  earthMass = earth.mass;
sim.request('collision-launch', { source: moon.id, target: earth.id, speed: 12, angle: 25 });
assert(!moon.catalog);
assert(moon.disruptive);
for (let i = 0; i < 10 && !sim.state.collision_count; i++) sim.advance(0.05);
assert.equal(sim.state.collision_count, 1);
assert(!sim.state.bodies.some((b) => b.id === moon.id));
assert.equal(sim.state.bodies.filter((b) => b.debris).length, 24);
assert(
  earthMass + moon.mass - sim.state.events.at(-1).ejected_mass_solar < earthMass,
  'Initial excavation includes target material before fallback',
);
assert(Math.abs(total() - before) < 1e-14, 'Mass must survive ejection');
assert(earth.impact_disk.length === 24);
assert(earth.environment.craters.at(-1).fracture_radius > 0.3);
assert(
  earth.environment.craters.at(-1).diameter_km > earth.radius * 0.2,
  'Giant impact leaves a visible excavation basin',
);
const saved = sim.request('state');
sim.request('load', saved);
assert.equal(sim.state.bodies.filter((b) => b.debris).length, 24);
assert(
  sim.state.bodies.find((b) => b.id === earth.id).environment.craters.at(-1).fracture_radius > 0.3,
);
const bad = JSON.parse(JSON.stringify(saved));
bad.bodies.find((b) => b.debris).debris.settle = 0;
assert.throws(() => sim.request('load', bad));
sim.advanceYears(100);
const contacts = sim.state.bodies.find((b) => b.id === earth.id).lunar_contacts;
assert.equal(contacts.length, 7, 'Eight outer condensates produce seven secondary impacts');
assert(contacts.every((c) => c.radius > 0 && Math.hypot(...c.position) > 1));

assert.equal(sim.state.bodies.filter((b) => b.debris).length, 0);
assert.equal(sim.state.bodies.filter((b) => b.name.startsWith('Lua de impacto')).length, 1);
for (const moon of sim.state.bodies.filter((b) => b.impact_origin)) {
  assert(
    moon.impact_origin.birth_a * 149597870.7 > 18000 &&
      moon.impact_origin.birth_a * 149597870.7 < 22000,
  );
  assert(moon.kepler.a > moon.impact_origin.birth_a, 'Tides expand the orbit');
  const e = moon.environment;
  assert.equal(e.history[0].temperature_k, 2200);
  assert.equal(e.history[0].time, moon.impact_origin.formed);
  assert(e.temperature_k < 2200);
  assert(e.impact_thermal.cooling_days >= 365.25);
}
assert(Math.abs(total() - before) < 1e-14, 'Mass must survive accretion');
assert(
  sim.state.bodies.every((b) =>
    [...b.position, ...b.velocity, b.mass, b.radius].every(Number.isFinite),
  ),
);
sim.request('load', sim.request('state'));
assert.equal(sim.state.bodies.filter((b) => b.debris).length, 0);
assert.throws(() => sim.request('collision-launch', { source: earth.id, target: earth.id }));
// Test instantaneous ejection momentum independent of later Kepler approximation.
const C = env.window.OrbitaCollisions,
  host = {
    id: 'h',
    name: 'Host',
    kind: 'planet',
    mass: 3e-6,
    radius: 6371,
    color: '#aabbcc',
    position: [0, 0, 0],
    velocity: [0.001, 0, 0],
  },
  projectile = {
    id: 'p',
    name: 'Moon',
    kind: 'moon',
    mass: 3.7e-8,
    radius: 1737,
    color: '#aabbcc',
    position: [0.00004, 0, 0],
    velocity: [-0.006, 0, 0],
    disruptive: true,
  };
const state = { bodies: [host, projectile], time: 0, collision_count: 0 },
  momentum = host.mass * host.velocity[0] + projectile.mass * projectile.velocity[0];
C.fuse(state, new Map(state.bodies.map((b) => [b.id, [...b.position]])), 0.01);
assert(!state.bodies.some((b) => b.debris), 'Head-on impact lacks a bound orbital band');
assert(state.bodies.some((b) => b.stream?.fate === 'fallback'));
for (let k = 0; k < 3; k++)
  assert(
    Math.abs(
      state.bodies.reduce((n, b) => n + b.mass * b.velocity[k], 0) - (k === 0 ? momentum : 0),
    ) < 1e-22,
  );
console.log(
  'Debris OK: lunar launch, excavation, mass/momentum at ejection, disk cleanup, one moon, save/load, validation and long jumps.',
);

// Resolving many short steps or one long step must select the same encounters.
{
  const run = (step) => {
    const system = new env.window.OrbitaLocalSimulation();
    system.request('load', saved);
    for (let days = 0; days < 36525; days += step) {
      system.state.time += step;
      system.updateCatalog();
      const result = system.state.bodies.find((b) => b.impact_origin?.birth_a);
      if (result) return result;
    }
    assert.fail('Expected a lunar remnant');
  };
  const daily = run(1),
    jump = run(36525);
  assert.equal(daily.mass, jump.mass);
  assert(Math.abs(daily.impact_origin.formed - jump.impact_origin.formed) < 1e-6);
  assert(Math.abs(daily.impact_origin.birth_a - jump.impact_origin.birth_a) < 1e-12);
}
// Compare the actual +30-day advance with daily steps from the same launch.
{
  const run = (step) => {
    const system = new env.window.OrbitaLocalSimulation();
    system.request('load', saved);
    for (let days = 0; days < 30; days += step) system.advance(step);
    const log = system.state.bodies.find((b) => b.id === earth.id).lunar_contacts;
    const masses = Object.fromEntries(
      system.state.bodies.filter((b) => b.debris || b.impact_origin).map((b) => [b.id, b.mass]),
    );
    system.request('load', system.request('state'));
    assert.deepEqual(system.state.bodies.find((b) => b.id === earth.id).lunar_contacts, log);
    return { log, masses };
  };
  const daily = run(1),
    jump = run(30);
  assert.deepEqual(daily.masses, jump.masses);
  assert(jump.log.length >= 2);
  assert.equal(daily.log.length, jump.log.length);
  for (const [i, c] of jump.log.entries()) {
    assert.equal(c.id, daily.log[i].id);
    assert.equal(c.survivor, daily.log[i].survivor);
    assert(Math.abs(c.time - daily.log[i].time) < 1e-6);
  }
  const [first, second] = jump.log;
  assert.equal(first.survivor, second.survivor);
  assert(
    Math.abs(Math.cbrt(first.radius ** 3 + first.survivor_radius ** 3) - second.survivor_radius) <
      1e-9,
  );
}
// Conjunction alone is insufficient when the pair cannot bind.
{
  const system = new env.window.OrbitaLocalSimulation();
  system.request('load', saved);
  const host = system.state.bodies.find((b) => b.id === earth.id);
  const pair = system.state.bodies.filter((b) => b.debris?.group === 1).slice(0, 2);
  const state = { time: 365250, bodies: [host, ...pair], revision: 0 };
  for (const packet of pair) packet.mass = 1e-30;
  env.window.OrbitaCollisions.evolve(state);
  assert.equal(state.bodies.filter((b) => b.debris).length, 2);
  assert.equal(host.lunar_contacts?.length ?? 0, 0);
  assert(!state.bodies.some((b) => b.impact_origin));
  // The same packets crossing the Roche boundary return to the planet.
  const originalMass = host.mass;
  for (const packet of pair) {
    packet.mass = 1e-10;
    packet.kepler.a = (2.7 * host.radius) / 149597870.7;
  }
  env.window.OrbitaCollisions.evolve(state);
  assert.equal(state.bodies.length, 1);
  assert(Math.abs(host.mass - originalMass - 2e-10) < 1e-20);
}
// A formed moon can become the projectile of a second impact.
{
  const repeated = new env.window.OrbitaLocalSimulation();
  repeated.request('load', sim.request('state'));
  const target = repeated.state.bodies.find((b) => b.name === 'Terra'),
    launched = repeated.state.bodies.find((b) => b.name === 'Lua de impacto 1');
  const oldBatch = launched.impact_origin.batch;
  const sum = () => repeated.state.bodies.reduce((n, b) => n + b.mass, 0),
    mass = sum();
  assert.equal(launched.impact_origin.group, 1);
  repeated.request('collision-launch', {
    source: launched.id,
    target: target.id,
    speed: 12,
    angle: 25,
  });
  for (let i = 0; i < 20 && repeated.state.collision_count < 2; i++) repeated.advance(0.05);
  assert.equal(repeated.state.collision_count, 2);
  const newerBatch = target.impact_disk.find((p) => p.group === 1).batch;
  assert.notEqual(newerBatch, oldBatch);
  repeated.advanceYears(100);
  repeated.request('load', repeated.request('state'));
  const twins = repeated.state.bodies.filter(
    (b) => b.parent === target.id && b.name === 'Lua de impacto 1',
  );
  assert.equal(twins.length, 1);

  assert(twins.some((b) => b.impact_origin.batch === newerBatch));
  assert(Math.abs(sum() - mass) < 1e-14, 'Repeated impacts preserve mass');
  const current = repeated.request('state'),
    invalid = JSON.parse(JSON.stringify(current));
  invalid.bodies.find((b) => b.impact_origin).impact_origin.group = 9;
  assert.throws(() => repeated.request('load', invalid));
  const legacy = JSON.parse(JSON.stringify(current));
  for (const b of legacy.bodies) delete b.impact_origin;
  repeated.request('load', legacy);
  assert.equal(
    repeated.state.bodies.filter((b) => b.name === 'Lua de impacto 1').length,
    1,
    'Legacy saves without origin remain readable',
  );
  console.log(
    'Repeated impact identity OK: distinct batches, stable IDs, mass, serialization, validation and legacy saves.',
  );
}

vm.runInContext(fs.readFileSync('static/planet-renderer.js', 'utf8'), env);
const draw = env.window.OrbitaPlanetRenderer.prototype.drawDebris,
  points = [];
const context = {
  moveTo(...v) {
    assert(v.every(Number.isFinite));
  },
  lineTo(...v) {
    assert(v.every(Number.isFinite));
  },
  closePath() {},
  save() {},
  restore() {},
  beginPath() {},
  fill() {},
  arc(...args) {
    assert(args.every(Number.isFinite));
    points.push(args);
  },
};
const parent = sim.state.bodies.find((b) => b.id === earth.id);
for (const front of [false, true])
  draw.call(
    {},
    context,
    parent,
    200,
    200,
    40,
    { time: sim.state.time, yaw: 0.4, pitch: 0.7 },
    front,
  );
assert.equal(
  points.length,
  0 * env.window.OrbitaPlanetRenderer.DEBRIS_GRAINS,
  'Every persistent ring particle must appear in exactly one depth pass',
);
console.log('Debris rendering OK: finite geometry and complementary front/back passes.');

// The launcher moves only the projectile, even when its satellite family
// exceeds the number of dynamic slots available in a saved scenario.
for (const [projectileName, targetName] of [
  ['Marte', 'Terra'],
  ['Saturno', 'Júpiter'],
]) {
  const launch = new env.window.OrbitaLocalSimulation();
  launch.advance(0.1);
  const [projectile, target] = [projectileName, targetName].map((name) =>
    launch.state.bodies.find((b) => b.name === name),
  );
  const moons = launch.state.bodies.filter((b) => b.parent === projectile.id);
  const beforeLaunch = structuredClone(moons);
  const originalSatellites = launch.state.bodies.filter((b) => b.parent === target.id);
  if (projectileName === 'Marte')
    assert.deepEqual(beforeLaunch.map((b) => b.name).sort(), ['Deimos', 'Phobos']);
  launch.request('collision-launch', {
    source: projectile.id,
    target: target.id,
    speed: 12,
    angle: 25,
  });
  launch.updateCatalog();
  for (const [index, moon] of moons.entries()) {
    for (const key of ['position', 'velocity']) {
      assert(
        Math.hypot(...moon[key].map((x, k) => x - beforeLaunch[index][key][k])) < 1e-10,
        moon.name + ' ' + key,
      );
    }
    if (projectileName === 'Marte') assert(!moon.catalog && !moon.kepler && !moon.parent);
    else assert(!moon.parent || moon.parent === 'sun');
  }
  assert(launch.state.bodies.filter((b) => !b.catalog).length <= 60);
  if (projectileName === 'Marte') {
    launch.advance(0.02);
    assert.equal(launch.state.events.at(-1).removed, projectile.id);
  }
  launch.request('load', launch.request('state'));
  const restored = new Map(launch.state.bodies.map((b) => [b.id, b]));
  for (const moon of moons) {
    const savedMoon = restored.get(moon.id);
    assert.equal(savedMoon.parent, moon.parent);
    assert(Math.hypot(...savedMoon.position.map((x, k) => x - target.position[k])) > 1);
  }
  for (const moon of originalSatellites) assert.equal(restored.get(moon.id).parent, target.id);
}

const family = new env.window.OrbitaLocalSimulation(),
  jupiter = family.state.bodies.find((b) => b.name === 'Júpiter'),
  terrestrial = family.state.bodies.find((b) => b.name === 'Terra');
const satellite = family.state.bodies.find((b) => b.name === 'Lua'),
  familyMass = family.state.bodies.reduce((n, b) => n + b.mass, 0);
family.request('collision-launch', {
  source: terrestrial.id,
  target: jupiter.id,
  speed: 50,
  angle: 0,
});
for (let i = 0; i < 20 && !family.state.collision_count; i++) family.advance(0.05);
assert(family.state.collision_count > 0);
assert(family.state.bodies.some((b) => b.id === satellite.id && !b.parent && !b.catalog));
assert(Math.abs(family.state.bodies.reduce((n, b) => n + b.mass, 0) - familyMass) < 1e-14);
family.request('load', family.request('state'));
console.log('Planet launch OK: original satellites survive independently and retain their mass.');

// Flight begins at contact with finite nonzero velocity, independent of cooling.
const flight = env.window.OrbitaPlanetRenderer.debrisFlight;
for (let j = 0; j < 8; j++) {
  const packet = {
    born: 7,
    period: 0.4,
    mean: (j * Math.PI) / 4 - (2 * Math.PI * 7) / 0.4,
    a: 3.8,
    u: [1, 0, 0],
    v: [0, 1, 0],
    settle: 2,
  };
  const start = flight(packet, 7),
    dt = 1e-7,
    next = flight(packet, 7 + dt);
  assert(Math.hypot(start[0] - 1, start[1], start[2]) < 1e-12);
  const velocity = next.map((x, k) => (x - start[k]) / dt);
  assert(velocity[0] > 0 && velocity[1] > 0, 'Immediate outward and tangential launch');
  for (let i = 0; i <= 200; i++) {
    const time = 7 + i * 0.004,
      p = flight(packet, time);
    assert(p.every(Number.isFinite));
    assert.deepEqual(
      p,
      flight({ ...packet, settle: 200 }, time),
      'Cooling cannot delay trajectory',
    );
  }
  const age = packet.period * 8,
    p = flight(packet, 7 + age),
    phase = packet.mean + (2 * Math.PI * (7 + age)) / packet.period;
  assert(
    Math.hypot(p[0] - packet.a * Math.cos(phase), p[1] - packet.a * Math.sin(phase), p[2]) < 1e-8,
    'Flight joins its catalog orbit',
  );
}
console.log(
  'Ejecta flight OK: immediate velocity, continuous finite motion, cooling independence and orbital convergence.',
);

// Distributed material becomes one nucleus per group, preserving visual volume.
const aggregate = env.window.OrbitaPlanetRenderer.debrisAccretion;
const disk = Array.from({ length: 8 }, (_, i) => ({
  batch: 'test',
  group: 1,
  born: 0,
  condense: 100,
  chunk_radius: 0.1,
  mean: (i * Math.PI) / 4,
}));
for (const t of [0, 10])
  assert.equal(aggregate(disk[0], disk, t).radius, 0, 'No finished moon at impact');
let previous = 0;
for (const time of [20, 40, 60, 80, 99, 100]) {
  const a = aggregate(disk[0], disk, time);
  assert(a.radius >= previous);
  previous = a.radius;
  assert(Math.abs(a.radius ** 3 + 8 * 0.1 ** 3 * (1 - a.fraction) - 8 * 0.1 ** 3) < 1e-12);
  assert.equal(a.leader, disk[0]);
}
assert(Math.abs(previous - 0.2) < 1e-12, 'Final radius matches physical merger');
assert.equal(
  aggregate({ ...disk[0], group: 0 }, disk, 10000).radius,
  0,
  'Inner ring stays particulate',
);
assert.equal(aggregate({ ...disk[0], batch: 'other' }, disk, 0).fraction, 0);
console.log(
  'Accretion OK: debris-only onset, progressive nucleus, conserved volume and persistent inner ring.',
);

const structure = env.window.OrbitaPlanetRenderer.debrisStructure;
const stages = [
  [25, 8],
  [54, 4],
  [77, 2],
  [100, 1],
];
for (const [time, count] of stages) {
  const parts = disk.map((p) => structure(p, disk, time));
  assert.equal(parts.filter((p) => p.radius > 1e-6).length, count, 'Hierarchical nucleus count');
  const mass = parts.reduce((sum, p) => sum + p.radius ** 3, 0);
  assert(
    Math.abs(mass - 8 * 0.1 ** 3 * aggregate(disk[0], disk, time).fraction) < 1e-12,
    'Merger conserves volume',
  );
}
for (let t = 0; t <= 100; t += 0.5) {
  const parts = disk.map((p) => structure(p, disk, t));
  const total = parts.reduce((sum, p) => sum + p.radius ** 3, 0);
  assert(Math.abs(total - 8 * 0.1 ** 3 * aggregate(disk[0], disk, t).fraction) < 1e-12);
  for (const p of disk) {
    const left = structure(p, disk, t - 1e-6),
      right = structure(p, disk, t + 1e-6);
    assert(Math.abs(left.mean - right.mean) < 1e-5, 'No position jump at merger boundaries');
  }
}
for (const p of disk)
  assert(
    Math.abs(structure(p, disk, 100).mean - disk[0].mean) < 1e-12,
    'Dust converges to final moon',
  );
console.log(
  'Hierarchical accretion OK: 8 → 4 → 2 → 1, continuous mergers, conserved volume, shared final orbit.',
);

const grainSample = env.window.OrbitaPlanetRenderer.debrisGrain;
const packet = { ...disk[0], a: 3.8, period: 0.4, settle: 2, u: [1, 0, 0], v: [0, 1, 0] };
const phase = { mean: packet.mean, fraction: 0 };
const cloud = Array.from({ length: 72 }, (_, i) => grainSample(packet, phase, 0.1, i));
assert(cloud.every((g) => g.world.every(Number.isFinite)));
assert(new Set(cloud.map((g) => g.size)).size > 60, 'Distinct grain sizes');
assert(
  Math.max(...cloud.map((g) => g.world[2])) - Math.min(...cloud.map((g) => g.world[2])) > 0.05,
  'Plume has depth',
);
for (let i = 0; i < 72; i++) {
  assert.deepEqual(
    grainSample(packet, phase, 0.1, i),
    grainSample(packet, phase, 0.1, i),
    'Paused/save replay is deterministic',
  );
  const end = grainSample(packet, { mean: 0, fraction: 1 }, 100, i);
  assert.equal(end.remaining, 0);
}
console.log(
  'Debris plume OK: diverse sizes, 3D thickness, deterministic motion and dust removal at accretion.',
);

// Follow an isolated impact in an inertial frame, including a save in mid-flight.
{
  const sim = new env.window.OrbitaLocalSimulation();
  const host = sim.state.bodies.find((b) => b.name === 'Terra'),
    moon = sim.state.bodies.find((b) => b.name === 'Lua');
  sim.state.bodies = [host, moon];
  host.position = [0, 0, 0];
  host.velocity = [0.001, -0.002, 0.0003];
  delete moon.catalog;
  delete moon.kepler;
  moon.position = [(host.radius + moon.radius) / 149597870.7, 0, 0];
  moon.velocity = host.velocity.map((v, k) => v + [-0.006, 0.003, 0.0007][k]);
  moon.disruptive = true;
  const momentum = (bodies) =>
    [0, 1, 2].map((k) => bodies.reduce((sum, b) => sum + b.mass * b.velocity[k], 0));
  const before = momentum(sim.state.bodies),
    mass = host.mass + moon.mass;
  const close = (a, b, tol = 1e-20) => assert(Math.abs(a - b) < tol, `${a} differs from ${b}`);
  sim.advance(1e-9);
  const event = sim.state.events[0],
    budget = event.ejecta_budget;
  const group = (fate) =>
    sim.state.bodies.filter((b) => (fate === 'orbit' ? b.debris : b.stream?.fate === fate));
  for (const fate of ['fallback', 'orbit', 'escape']) {
    const band = budget[fate],
      packets = group(fate);
    assert(band.mass > 0);
    close(
      band.mass,
      packets.reduce((n, b) => n + b.mass, 0),
    );
    momentum(packets).forEach((p, k) => close(p, band.momentum[k], 1e-16));
    // At contact the group and remnant vectors reconstruct the input momentum.
    before.forEach((p, k) =>
      close(
        p,
        event.velocity[k] * (mass - event.ejected_mass_solar) +
          Object.values(budget).reduce((n, g) => n + g.momentum[k], 0),
      ),
    );
  }
  close(
    Object.values(budget).reduce((n, b) => n + b.mass, 0),
    event.ejected_mass_solar,
  );
  const returning = group('fallback')[0],
    escaping = group('escape')[0],
    disk = group('orbit')[0];
  const trajectory = (f, t) =>
    env.window.OrbitaLocalSimulation.driftConic(f.start, f.launch, f.mu, t);
  const f = returning.stream,
    duration = f.duration,
    r = Math.hypot(...f.start);
  assert(Math.hypot(...trajectory(f, duration / 2).position) > r);
  close(Math.hypot(...trajectory(f, duration).position), r, 1e-14);
  const visibleSamples = (t) => {
    const points = [],
      ctx = {
        ...context,
        arc(x, y, r) {
          assert([x, y, r].every(Number.isFinite));
          points.push({ color: ctx.fillStyle, x, y });
        },
      };
    const body = { radius: host.radius, impact_streams: [f, escaping.stream] };
    for (const front of [false, true])
      draw.call({}, ctx, body, 100, 100, 40, { time: f.born + t }, front);
    return points;
  };
  const airborne = visibleSamples(duration / 2),
    landed = visibleSamples(duration * 1.05);
  assert.equal(new Set(airborne.map((p) => p.color)).size, 2);
  assert.equal(new Set(landed.map((p) => p.color)).size, 1);
  assert.equal(landed.length, airborne.length / 2);
  // At zero yaw and pitch, screen X is world X and screen up is world Z.
  const escapeHead = trajectory(escaping.stream, duration / 2).position;
  const headX = 100 + ((escapeHead[0] * 149597870.7) / host.radius) * 40;
  const headY = 100 - ((escapeHead[2] * 149597870.7) / host.radius) * 40;
  const wake = airborne.filter((p) => p.color === landed[0].color);
  assert(
    wake.some((p) => Math.hypot(p.x - headX, p.y - headY) < 1e-8),
    'Escape trail starts at the physical packet',
  );
  assert(
    wake.some((p) => Math.hypot(p.x - headX, p.y - headY) > 6),
    'Dust resolves the path behind the packet',
  );
  const initialHost = host.mass;
  sim.advance(duration / 2);
  const snapshot = sim.request('state');
  sim.request('load', snapshot);
  assert.deepEqual(sim.state.events[0].ejecta_budget, budget);
  const target = sim.state.bodies.find((b) => b.id === host.id);
  const checkBalance = () => {
    close(
      sim.state.bodies.reduce((n, b) => n + b.mass, 0),
      mass,
    );
    momentum(sim.state.bodies).forEach((p, k) => close(p, before[k]));
  };
  checkBalance();
  sim.advance(duration * 0.6);
  assert(!sim.state.bodies.some((b) => b.id === returning.id));
  close(target.mass, initialHost + budget.fallback.mass);
  const distance = (id) =>
    Math.hypot(
      ...sim.state.bodies.find((b) => b.id === id).position.map((x, k) => x - target.position[k]),
    );
  const escaped = distance(escaping.id);
  sim.jumpOrbits(12);
  checkBalance();
  assert(distance(escaping.id) > escaped * 2);
  assert(!sim.state.bodies.some((b) => b.id === disk.id), 'Inner disk rains onto the host');
  sim.advanceYears(100);
  checkBalance();
  assert.equal(sim.state.bodies.filter((b) => b.impact_origin).length, 1);
  console.log(
    'Three ejecta trajectories OK: launch budget, surface return, bound orbit, escape, save/load and momentum through accretion.',
  );
}

// The launch controls can also produce a strictly empty orbital band.
{
  const system = new env.window.OrbitaLocalSimulation();
  const target = system.state.bodies.find((b) => b.name === 'Terra'),
    source = system.state.bodies.find((b) => b.name === 'Lua');
  system.request('collision-launch', { source: source.id, target: target.id, speed: 12, angle: 0 });
  for (let i = 0; i < 20 && !system.state.collision_count; i++) system.advance(0.001);
  assert.equal(system.state.collision_count, 1);
  const event = system.state.events.at(-1);
  assert.equal(event.ejecta_budget.orbit.mass, 0);
  system.request('load', system.request('state'));
  system.request('lab-step', { days: 30 });
  const remnant = system.state.bodies.find((b) => b.id === target.id);
  assert(!remnant.impact_disk?.length);
  assert(
    !system.state.bodies.some((b) => b.impact_origin || b.debris || b.stream?.fate === 'fallback'),
  );
  assert(system.state.bodies.some((b) => b.stream?.fate === 'escape'));
  console.log(
    'Head-on lunar launch OK: save/load and immediate calendar advance leave only the escaping packet.',
  );
}

// Both player-loadable snapshots must converge across the final conjunction.
{
  const read = (stage) =>
    JSON.parse(fs.readFileSync('tests/fixtures/lua-' + stage + '.json', 'utf8'));
  const before = read('antes'),
    after = read('depois'),
    birth = after.bodies.find((b) => b.impact_origin?.birth_a);
  assert(before.bodies.find((b) => b.id === birth.id)?.debris?.batch === birth.impact_origin.batch);
  const atCommonDate = (snapshot) => {
    const system = new env.window.OrbitaLocalSimulation();
    system.request('load', snapshot);
    system.advance(after.time + 0.01 - system.state.time);
    system.advanceYears(5000);
    return system.state.bodies.find((b) => b.id === birth.id);
  };
  const a = atCommonDate(before),
    b = atCommonDate(after);
  assert.equal(a.mass, b.mass);
  assert.deepEqual(a.impact_origin, b.impact_origin);
  assert(Math.abs(a.environment.temperature_k - b.environment.temperature_k) < 0.05);
  assert(Math.abs(a.kepler.a - b.kepler.a) < 1e-12);
  assert(a.environment.temperature_k < 300 && a.kepler.a > birth.kepler.a);
}
