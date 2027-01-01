const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const env = { window: {}, performance: { now: () => 0 } };
vm.createContext(env);
for (const name of [
  'initial-state',
  'lab-profiles',
  'lab',
  'collisions',
  'local-engine',
  'time-worker-source',
])
  vm.runInContext(fs.readFileSync(`static/${name}.js`, 'utf8'), env);
const S = env.window.OrbitaLocalSimulation,
  E = new S(),
  M = env.window.OrbitaLab,
  Y = M.YEAR_DAYS;
const planet = (name) => E.state.bodies.find((b) => b.name === name),
  action = (years, target = planet('Terra').id) =>
    E.request('lab-action', { target, action: 'game_evolve', years });
// Mil anos de 365,25 dias atravessam oito dias a mais que o calendário
// gregoriano neste intervalo. Fixar a data cobre a virada de ano em qualquer execução.
E.state.epoch = '2026-12-24T00:00:00Z';
const initial = E.request('state'),
  positions = JSON.stringify(initial.bodies.map((b) => b.position));
const progress = [];
E.onTimeProgress = (p) => progress.push(p.percent);
action(1000);
assert.equal(E.state.time, 1000 * Y);
assert.notEqual(JSON.stringify(E.state.bodies.map((b) => b.position)), positions);
for (const b of E.state.bodies)
  if (b.environment) assert(Math.abs(b.environment.civilization.years - 1000) < 1e-8, b.name);
assert.equal(planet('Terra').environment.experiments.at(-1).after.game_years, 1000);
assert.equal(progress.at(-1), 100);
const futureDate = new Date(Date.parse(E.state.epoch) + E.state.time * 86400000);
assert.equal(futureDate.toISOString(), '3027-01-01T00:00:00.000Z');
const saved = E.request('state');
E.request('load', saved);
assert.equal(E.state.time, 365250);
assert.equal(planet('Marte').environment.civilization.years, 1000);
// Physics steps and all world ages use the same day/year conversion after the jump.
E.advance(1);
for (const b of E.state.bodies)
  if (b.environment)
    assert(Math.abs(b.environment.civilization.years - E.state.time / Y) < 1e-8, b.name);
// Old saves align their clocks but retain population, technology and environment.
const legacy = JSON.parse(JSON.stringify(saved));
delete legacy.clock_version;
legacy.time = 365.25 * 3;
const oldEarth = legacy.bodies.find((b) => b.name === 'Terra'),
  oldPop = oldEarth.environment.civilization.population;
oldEarth.environment.civilization.years = 9000;
E.request('load', legacy);
assert.equal(E.state.clock_version, 2);
assert.equal(planet('Terra').environment.civilization.population, oldPop);
for (const b of E.state.bodies)
  if (b.environment) assert.equal(b.environment.civilization.years, 3);
const unchanged = JSON.stringify(E.state);
for (const years of [-1, 0, 10000001, Infinity]) {
  assert.throws(() => action(years));
  assert.equal(JSON.stringify(E.state), unchanged);
}
// The worker embeds the same implementation and returns progress and a complete scenario.
const messages = [],
  worker = { performance: { now: () => 0 }, postMessage: (m) => messages.push(m) };
worker.self = worker;
vm.createContext(worker);
vm.runInContext(env.window.ORBITA_TIME_WORKER, worker);
worker.onmessage({
  data: {
    state: initial,
    data: {
      target: initial.bodies.find((b) => b.name === 'Terra').id,
      action: 'game_evolve',
      years: 1000,
    },
  },
});
assert(!messages.at(-1).error);
const remote = messages.at(-1).state;
assert.equal(remote.time, saved.time);
assert.equal(remote.paused, initial.paused);
assert(messages.some((m) => m.progress?.percent === 100));
for (const b of remote.bodies) {
  const local = saved.bodies.find((x) => x.id === b.id);
  assert(Math.hypot(...b.position.map((v, k) => v - local.position[k])) < 1e-8, b.name);
}
// Elliptic and escaping orbits remain finite; conic propagation conserves two-body energy.
const mu = 0.0002959122082855911,
  period = (2 * Math.PI) / Math.sqrt(mu),
  circular = S.driftConic([1, 0, 0], [0, Math.sqrt(mu), 0], mu, period * 1000);
assert(Math.hypot(circular.position[0] - 1, circular.position[1], circular.position[2]) < 1e-8);
const escape = S.driftConic([1, 0, 0], [0, 0.03, 0], mu, 1000);
assert(Math.hypot(...escape.position) > 10);
const energy = (orbit) =>
  orbit.velocity.reduce((n, v) => n + v * v, 0) / 2 - mu / Math.hypot(...orbit.position);
assert(Math.abs(energy(escape) - (0.03 ** 2 / 2 - mu)) < 1e-12);

// An inclined ellipse reaches the opposite apsis after half a period.
// With a = 1 AU and e = 0.5, the apsis distances are 0.5 and 1.5 AU.
{
  const periapsisSpeed = Math.sqrt(3 * mu);
  const apoapsis = S.driftConic(
    [0.5, 0, 0],
    [0, 0.6 * periapsisSpeed, 0.8 * periapsisSpeed],
    mu,
    period / 2,
  );
  const [x, y, z] = apoapsis.position;
  assert(Math.hypot(x + 1.5, y, z) < 1e-12);
  const [vx, vy, vz] = apoapsis.velocity;
  const apoapsisSpeed = periapsisSpeed / 3;
  assert(Math.hypot(vx, vy + 0.6 * apoapsisSpeed, vz + 0.8 * apoapsisSpeed) < 1e-12);
  assert(Math.abs(apoapsis.solarDistance.a - 1) < 1e-12);
  assert(Math.abs(apoapsis.solarDistance.e - 0.5) < 1e-12);
}

// Uma parábola com parâmetro 2 alcança anomalia verdadeira de 90° em
// 4√2/3 dias quando μ = 1. A propagação inversa deve recuperar o periastro.
{
  const days = (4 * Math.SQRT2) / 3;
  const parabola = S.driftConic([1, 0, 0], [0, Math.SQRT2, 0], 1, days);
  assert(Math.hypot(parabola.position[0], parabola.position[1] - 2) < 1e-12);
  const back = S.driftConic(parabola.position, parabola.velocity, 1, -days);
  assert(Math.hypot(back.position[0] - 1, back.position[1]) < 1e-12);
  assert(Math.hypot(back.velocity[0], back.velocity[1] - Math.SQRT2) < 1e-12);
}

// Radial motion has no orbital plane. Preserve the linear fallback.
{
  const radial = S.driftConic([1, 0, 0], [0.25, 0, 0], mu, 2);
  assert.deepEqual([...radial.position], [1.5, 0, 0]);
  assert.deepEqual([...radial.velocity], [0.25, 0, 0]);
}

// A meteor already approaching its planet resolves actual contact before advancing centuries.
E.request('reset');
const target = planet('Terra');
E.request('lab-action', {
  target: target.id,
  action: 'meteor',
  diameter_km: 10,
  density: 3000,
  speed_kms: 20,
});
action(100);
assert(E.state.collision_count > 0);
assert.equal(E.state.time, 100 * Y);
assert(!E.state.bodies.some((b) => b.kind === 'asteroid' && b.parent === target.id));
assert(E.state.events.at(-1).time < 1);
assert.equal(planet('Marte').environment.civilization.years, 100);
E.request('reset');
E.request('remove', { id: 'sun' });
action(100);
assert.equal(E.state.time, 100 * Y);
assert(E.state.bodies.every((b) => [...b.position, ...b.velocity].every(Number.isFinite)));
console.log(
  'Shared time OK: 1000 calendar years, all worlds, moving orbits/moons, continuous steps, old-save migration, atomic invalid requests, worker parity/progress, ellipse/hyperbola, meteor contact and no-Sun jump.',
);

// Global time controls do not depend on having a laboratory target or even a planet.
E.request('load', { ...initial, bodies: [] });
E.request('time-jump', { years: 100 });
assert.equal(E.state.time, 100 * Y);
assert.equal(E.state.bodies.length, 0);
const emptySaved = JSON.stringify(E.state);
assert.throws(() => E.request('time-jump', { years: 0 }));
assert.equal(JSON.stringify(E.state), emptySaved);
console.log('Global time endpoint OK without a selected planet or any remaining bodies.');

// Io's ejecta must not turn orbital-frame changes into repeated planetary kicks.
E.request('reset');
const ioEarth = planet('Terra'),
  io = planet('Io');
E.request('collision-launch', { target: ioEarth.id, source: io.id, speed: 12, angle: 25 });
for (let jump = 0; jump < 5; jump++) {
  E.request('time-jump', { years: 1000 });
  const earthNow = planet('Terra'),
    sunNow = planet('Sol');
  assert(earthNow, 'Earth survives repeated millennium jumps after Io impact');
  const distance = Math.hypot(...earthNow.position.map((v, k) => v - sunNow.position[k]));
  assert(distance > 0.9 && distance < 1.1, `Earth orbit after jump ${jump + 1}: ${distance} AU`);
  E.advance(0.01); // Normal playback resumes between explicit jumps.
  E.request('load', E.request('state')); // Worker round trips also refresh the catalog.
}
console.log('Io impact OK: five millennium jumps preserve Earth and its solar orbit.');
