const fs = require('node:fs'),
  vm = require('node:vm'),
  assert = require('node:assert/strict');
const ctx = { window: {}, performance: { now: () => 0 } };
vm.createContext(ctx);
for (const name of [
  'initial-state',
  'star-catalog',
  'lab-profiles',
  'lab',
  'collisions',
  'local-engine',
])
  vm.runInContext(fs.readFileSync(`static/${name}.js`, 'utf8'), ctx);
const { OrbitaLocalSimulation: S, OrbitaInterstellar: I } = ctx.window;
const advance = (sim, years) => {
  sim.state.time += years * 365.25;
  I.update(sim.state, years * 365.25);
};
const sim = new S();
sim.request('control', { paused: true });
assert.throws(() => sim.request('sector-conquer', { target: 'sector-0' }));
sim.request('campaign-start');
assert(I.metrics(sim.state).kardashev >= 2);
assert.throws(() => sim.request('campaign-start'));
const destinations = ctx.window.ORBITA_STAR_CATALOG.planetary_systems
  .slice(0, 3)
  .map((s) => s.star_id);
let arrival = 0;
for (const target of destinations) {
  const q = I.quote(sim.state, target);
  assert.equal(q.reason, '');
  arrival = Math.max(arrival, q.years);
  sim.request('interstellar-launch', { target });
}
advance(sim, Math.ceil(arrival) + 1);
for (const target of destinations)
  sim.request('interstellar-build', { target, project: 'industry' });
advance(sim, 300);
for (const target of destinations)
  sim.request('interstellar-build', { target, project: 'collectors' });
advance(sim, 1000);
for (const target of destinations) sim.request('interstellar-build', { target, project: 'dyson' });
advance(sim, 5000);
assert.equal(I.sectorStatus(sim.state)[0].reason, '');
assert.throws(() => sim.request('sector-conquer', { target: 'sector-4' }));
const source = I.sectorStatus(sim.state)[0].source,
  before = I.baseFor(sim.state, source).base.industry;
sim.request('sector-conquer', { target: 'sector-0' });
assert.equal(I.baseFor(sim.state, source).base.industry, before - 1500000);
assert.throws(() => sim.request('sector-conquer', { target: 'sector-0' }));
assert.equal(I.visualProjects(sim.state, source).shipyard, 1);
const snap = sim.request('state'),
  whole = new S(),
  split = new S();
whole.request('load', snap);
split.request('load', snap);
advance(whole, 100000);
for (let i = 0; i < 10; i++) advance(split, 10000);
assert(
  Math.abs(
    whole.state.interstellar.sectors[0].progress - split.state.interstellar.sectors[0].progress,
  ) < 1e-10,
);
advance(sim, 50000);
assert.equal(sim.state.interstellar.sectors[0].progress, 0.5);
assert(I.metrics(sim.state).sectorStars === 5e8);
advance(sim, 50000);
assert.equal(I.visualProjects(sim.state, source).shipyard, 0);
for (let i = 1; i < 6; i++) {
  assert.equal(I.sectorStatus(sim.state)[i].reason, '');
  sim.request('sector-conquer', { target: 'sector-' + i });
  advance(sim, I.SECTORS[i].years);
}
assert(I.metrics(sim.state).kardashev >= 3);
assert.equal(I.metrics(sim.state).sectors, 6);
const saved = sim.request('state'),
  loaded = new S();
loaded.request('load', saved);
assert.deepEqual(loaded.state.interstellar, sim.state.interstellar);
for (const mutate of [
  (n) => (n.sectors[0].progress = 2),
  (n) => n.sectors.push(n.sectors[0]),
  (n) => (n.sectors[0].origin = 'missing'),
  (n) => (n.sectors[0].started = -1),
  (n) => (n.campaign = 'yes'),
]) {
  const bad = JSON.parse(JSON.stringify(saved));
  mutate(bad.interstellar);
  const previous = JSON.stringify(loaded.state);
  assert.throws(() => loaded.request('load', bad));
  assert.equal(JSON.stringify(loaded.state), previous);
}
loaded.request('reset');
assert.equal(loaded.state.interstellar.sectors.length, 0);
console.log(
  'Galactic strategy OK: playable Type II → III, three stellar colonies, costs, adjacency, partial production, shipyards, partitioning, atomic saves and reset.',
);
