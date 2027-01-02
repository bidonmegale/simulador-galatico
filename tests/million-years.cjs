const assert = require('node:assert/strict'),
  fs = require('fs'),
  vm = require('vm');
const ctx = { window: {}, performance: { now: () => 0 } };
vm.createContext(ctx);
for (const n of ['initial-state', 'lab-profiles', 'lab', 'collisions', 'local-engine'])
  vm.runInContext(fs.readFileSync(`static/${n}.js`, 'utf8'), ctx);
const sim = new ctx.window.OrbitaLocalSimulation();
const before = sim.state.time;
assert.throws(() => sim.request('time-jump', { years: 10000001 }));
assert.equal(sim.state.time, before);
const target = sim.state.bodies.find((b) => b.name === 'Terra').id;
assert.throws(() => sim.request('lab-action', { target, action: 'game_evolve', years: 10000001 }));
let progress = 0;
sim.onTimeProgress = (p) => (progress = p.percent);
sim.request('lab-action', { target, action: 'game_evolve', years: 10000000 });
assert.equal(sim.state.time - before, 3652500000);
assert.equal(progress, 100);
for (const b of sim.state.bodies) {
  assert(b.position.every(Number.isFinite));
  if (b.environment) assert(Math.abs(b.environment.civilization.years - 10000000) < 0.01);
}
sim.request('load', sim.request('state'));
assert.equal(sim.state.time - before, 3652500000);
// A data acumulada é independente do limite por salto.
const oldSystem = sim.request('state');
oldSystem.time = 990000000 * 365.25;
sim.request('load', oldSystem);
const atLimit = sim.request('time-jump', { years: 10000000 });
assert.equal(atLimit.time, 1000000000 * 365.25);
sim.request('load', atLimit);
assert.throws(() => sim.request('time-jump', { years: 1 }), /limite acumulado/);
assert.equal(sim.state.time, atLimit.time);
const { formatSimulationDate } = require('../src/ui/app/calendar.js');
const result = formatSimulationDate(3652500000, '2000-01-01T12:00:00Z');
assert(result.date.includes('10002205'));
assert(result.iso.startsWith('+10002205-'));
console.log(
  'Ten-million-year jump OK: bounds, shared clock, finite orbits, progress, save/load and extended Gregorian calendar.',
);
