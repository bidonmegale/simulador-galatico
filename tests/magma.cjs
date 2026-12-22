const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const env = { window: {}, performance, console };
vm.createContext(env);
for (const file of ['initial-state', 'lab-profiles', 'lab', 'collisions', 'local-engine'])
  vm.runInContext(fs.readFileSync('static/' + file + '.js', 'utf8'), env);
const sim = new env.window.OrbitaLocalSimulation(),
  L = env.window.OrbitaLab;
const earth = sim.state.bodies.find((b) => b.name === 'Terra'),
  moon = sim.state.bodies.find((b) => b.name === 'Lua');
sim.request('collision-launch', { source: moon.id, target: earth.id, speed: 12, angle: 25 });
sim.advance(0.05);
assert(
  earth.environment.temperature_k >= 2000 && earth.environment.temperature_k < 5000,
  'Lunar impact produces molten rock, not millions of degrees',
);
assert(earth.environment.impact_thermal.cooling_days > 365.25 * 1000);
const clone = (x) => JSON.parse(JSON.stringify(x)),
  hot = clone(earth),
  radius = earth.radius,
  mass = earth.mass;
const state = {
  time: sim.state.time,
  bodies: sim.state.bodies,
  flux_overrides: { [earth.id]: 1361 },
};
L.advance({ ...state, bodies: [earth] }, 60 * 365.25);
assert(
  earth.environment.temperature_k > hot.environment.temperature_k * 0.98,
  'Magma cannot freeze during the first decades of accretion',
);
assert.equal(earth.radius, radius);
assert.equal(earth.mass, mass, 'Cooling cannot remove planetary matter');
const saved = L.validate(clone(earth.environment));
assert.deepEqual(clone(saved.impact_thermal), clone(earth.environment.impact_thermal));
const a = clone(hot),
  b = clone(hot);
a.environment.impact_dust = b.environment.impact_dust = 0;
// Fixed equilibrium: splitting the same physical cooling interval must agree.
a.environment.greenhouse_k = b.environment.greenhouse_k = 0;
a.environment.water_liters = b.environment.water_liters = 0;
const duration = hot.environment.impact_thermal.cooling_days;
L.advance({ ...state, bodies: [a] }, duration);
for (let i = 0; i < 100; i++) L.advance({ ...state, bodies: [b] }, duration / 100);
assert(Math.abs(a.environment.temperature_k - b.environment.temperature_k) < 1e-7);
assert(a.environment.temperature_k < 1400, 'Cooling eventually solidifies the surface');
assert.equal(
  a.environment.impact_thermal.resurfaced,
  hot.environment.impact_thermal.resurfaced,
  'The new crust persists after cooling',
);
const bad = clone(saved);
bad.impact_thermal.cooling_days = -1;
assert.throws(() => L.validate(bad));
const legacy = clone(saved);
delete legacy.impact_thermal;
assert(!L.validate(legacy).impact_thermal);
const second = clone(hot),
  prior = second.environment.temperature_k;
L.impact(second, { ...sim.state.events[0], time: 1 }, state);
assert(second.environment.temperature_k > prior, 'Subsequent impacts reheat the reservoir');
const gas = clone(sim.state.bodies.find((b) => b.name === 'Júpiter'));
L.impact(gas, { ...sim.state.events[0], time: 1 }, state);
assert(!gas.environment.impact_thermal, 'Gas giants do not receive silicate oceans');
console.log(
  'Magma OK: realistic thermal scale, latent heat, long-lived melt, fixed mass/radius, cooling convergence, repeated impacts and validated persistence.',
);
