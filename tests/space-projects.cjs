const assert = require('node:assert/strict'),
  fs = require('fs'),
  vm = require('vm');
const ctx = { window: {}, performance: { now: () => 0 } };
vm.createContext(ctx);
for (const n of ['initial-state', 'lab-profiles', 'lab', 'collisions', 'local-engine'])
  vm.runInContext(fs.readFileSync(`static/${n}.js`, 'utf8'), ctx);
const sim = new ctx.window.OrbitaLocalSimulation(),
  M = ctx.window.OrbitaLab;
let b = sim.state.bodies.find((b) => b.name === 'Terra'),
  c = M.gameEnsure(b);
const act = (project) =>
  sim.request('lab-action', { target: b.id, action: 'space_project', project });
assert.throws(() => act('dyson'));
act('satellites');
assert.equal(c.space.industry, 0);
act('pause');
act('satellites');
assert.equal(c.space.industry, 0);
M.gameAdvance(b, sim.state, 50);
assert.equal(c.space.projects.satellites, 1);
assert(M.spacePower(b, sim.state) > 0);
assert.throws(() => act('orbital'));
c.technology = 6;
c.population = 1.6e10;
c.space.industry = 2000000;
act('orbital');
M.gameAdvance(b, sim.state, 100);
const progress = c.space.projects.orbital;
act('pause');
M.gameAdvance(b, sim.state, 100);
assert.equal(c.space.projects.orbital, progress);
act('orbital');
M.gameAdvance(b, sim.state, 600);
assert.equal(c.space.projects.orbital, 1);
assert(M.gameMetrics(b, sim.state).kardashev > 1.1);
act('collectors');
M.gameAdvance(b, sim.state, 6000);
assert.equal(c.space.projects.collectors, 1);
assert(M.gameMetrics(b, sim.state).kardashev > 1.5);
act('dyson');
M.gameAdvance(b, sim.state, 60000);
assert.equal(c.space.projects.dyson, 1);
assert(M.gameMetrics(b, sim.state).kardashev > 2);
const power = M.spacePower(b, sim.state);
c.population = 0;
c.evolution = 0;
M.gameAdvance(b, sim.state, 100);
assert(c.space.health < 1);
assert.equal(M.spacePower(b, sim.state), 0);
c.population = 1.6e10;
sim.request('load', sim.request('state'));
b = sim.state.bodies.find((b) => b.name === 'Terra');
c = M.gameEnsure(b);
assert.equal(c.space.projects.dyson, 1);
const bad = sim.request('state');
bad.bodies.find((b) => b.name === 'Terra').environment.civilization.space.projects.dyson = 2;
assert.throws(() => sim.request('load', bad));
sim.request('remove', { id: 'sun' });
assert.equal(M.spacePower(b, sim.state), 0);
assert(power > 1e26);
console.log(
  'Space projects OK: gates, industry cost once, pause/resume, construction, Kardashev II, abandonment, no Sun and persistence.',
);
