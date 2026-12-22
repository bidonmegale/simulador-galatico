/* The same flow drives the catalogue and the picture. Check the whole path,
   including the transition from a pressure-supported torus to surface rain. */
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const context = { window: {}, performance: { now: () => 0 } };
vm.createContext(context);
for (const name of [
  'initial-state',
  'lab-profiles',
  'lab',
  'collisions',
  'local-engine',
  'planet-renderer',
])
  vm.runInContext(fs.readFileSync('static/' + name + '.js', 'utf8'), context);
const {
  OrbitaLocalSimulation: Simulation,
  OrbitaCollisions: C,
  OrbitaPlanetRenderer: R,
} = context.window;
const distance = (x, y) => Math.hypot(...x.map((v, k) => v - y[k]));
for (const [name, speed, angle] of [
  ['Lua', 12, 25],
  ['Marte', 12, 25],
  ['Lua', 45, 20],
]) {
  const sim = new Simulation();
  const [target, source] = ['Terra', name].map((n) => sim.state.bodies.find((b) => b.name === n));
  sim.request('collision-launch', { source: source.id, target: target.id, speed, angle });
  for (let i = 0; i < 20 && !sim.state.collision_count; i++) sim.advance(0.01);
  const event = sim.state.events.at(-1),
    disk = target.impact_disk;
  const energy = (event.ejected_mass_solar * 1.98847e30 * (event.speed_kms * 1350) ** 2) / 6;
  assert(energy <= event.energy_j * 0.82000001, 'Ejection has an energy budget');
  if (speed === 45) assert(energy > event.energy_j * 0.819, 'Fast impact reaches the cap');
  assert.equal(disk.length, 24);
  for (const p of disk) {
    const { born, period } = p,
      m = C.diskMotion(p, born);
    assert(distance(m.position, p.u) < 1e-10);
    assert(distance(m.velocity, p.launch) < 1e-8);
    const b = sim.state.bodies.find((body) => body.id === p.body_id);
    const local = b.position.map(
      (v, k) => ((v - target.position[k]) * 149597870.7) / target.radius,
    );
    assert(
      distance(local, R.debrisFlight(p, sim.state.time)) < 1e-8,
      'Renderer tracks the real packet',
    );
    for (let i = 0; i <= 128; i++) {
      const t = born + (period * i) / 128;
      assert(
        Math.hypot(...C.diskMotion(p, t).position) >= 1 - 1e-10,
        'No chords through the planet',
      );
    }
    for (const f of [0.03, 0.16, 0.39, 0.8]) {
      const t = born + period * f,
        h = period * 1e-6;
      const a = C.diskMotion(p, t - h),
        b = C.diskMotion(p, t + h),
        instant = C.diskMotion(p, t);
      const numerical = b.position.map((v, k) => (v - a.position[k]) / (2 * h));
      assert(distance(numerical, instant.velocity) < 1e-5, 'Velocity matches the path');
    }
    if (p.group) {
      assert.equal(R.magmaDrop(p, born + 1, 0), null);
      continue;
    }
    const duration = C.rainDuration(p);
    const grown = { ...p, radius_scale: 0.965 };
    assert(
      Math.abs(Math.hypot(...R.debrisFlight(grown, born + duration)) - 1) < 1e-7,
      'Contact follows the growing host',
    );
    let landed = false;
    for (let i = 0; i <= 200; i++) {
      const t = born + (duration * i) / 200,
        drop = R.magmaDrop(p, t, 0);
      if (!drop) continue;
      assert.deepEqual(R.magmaDrop(p, t, 0), drop);
      const r = Math.hypot(...drop.position);
      assert(r >= 1 - 1e-9 && drop.heat >= 0 && drop.heat <= 1);
      if (drop.progress >= 1) {
        landed = true;
        assert(Math.abs(r - 1) < 1e-8);
      }
    }
    assert(landed);
  }
}
console.log(
  'Ejecta flow OK: energy cap, contact velocity, exterior flight, catalogue agreement and deterministic surface rain.',
);
