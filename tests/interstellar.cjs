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
const { OrbitaLocalSimulation: Simulation, OrbitaLab: L, OrbitaInterstellar: I } = ctx.window;
const sim = new Simulation(),
  target = 'simbad-proxima-centauri';
sim.request('control', { paused: true });
assert(I.quote(sim.state, target).reason);
let earth = sim.state.bodies.find((b) => b.name === 'Terra'),
  c = L.gameEnsure(earth);
c.population = 8e9;
c.technology = 6;
c.space.health = 1;
c.space.projects = { satellites: 1, orbital: 1, collectors: 1, dyson: 1 };
c.space.industry = 1000000;
sim.request('state');
assert.equal(I.quote(sim.state, target).reason, '');
assert(I.metrics(sim.state).kardashev >= 2);
const q = I.quote(sim.state, target),
  before = c.space.industry;
sim.request('interstellar-launch', { target });
assert.equal(c.space.industry, before - I.COST);
assert.throws(() => sim.request('interstellar-launch', { target }));
assert.equal(c.space.industry, before - I.COST);
assert.throws(() => sim.request('interstellar-launch', { target: 'sagittarius-a-star' }));
let snap = sim.request('state');
assert.equal(snap.interstellar.days, 0);
assert.equal(snap.interstellar.missions[0].status, 'flight');
assert(Math.abs(q.years - q.distance_ly / 0.1) < 1e-10);
const copy = new Simulation();
copy.request('load', snap);
assert.deepEqual(copy.state.interstellar, sim.state.interstellar);
copy.request('time-jump', { years: 1 });
assert.equal(copy.state.interstellar.days, 365.25);
assert.equal(copy.state.interstellar.missions[0].status, 'flight');
copy.request('time-jump', { years: Math.ceil(q.years) });
assert.equal(copy.state.interstellar.missions[0].status, 'outpost');
assert.equal(I.metrics(copy.state).outposts, 1);
const power = I.metrics(copy.state).power_w;
copy.request('state');
assert.equal(
  I.metrics(copy.state).power_w,
  power,
  'Post does not produce energy or duplicate a system ledger entry.',
);
const restored = new Simulation();
restored.request('load', copy.request('state'));
assert.equal(restored.state.interstellar.missions[0].status, 'outpost');
const old = sim.request('state');
delete old.interstellar;
restored.request('load', old);
assert.equal(restored.state.interstellar.missions.length, 0);
for (const mutate of [
  (x) => (x.version = 9),
  (x) => (x.days = -1),
  (x) => x.missions.push({ ...x.missions[0] }),
  (x) => (x.missions[0].arrival = -1),
  (x) => (x.systems[0].power_w = Infinity),
  (x) => (x.missions[0].status = 'outpost'),
]) {
  const bad = JSON.parse(JSON.stringify(snap));
  mutate(bad.interstellar);
  const original = JSON.stringify(sim.state);
  assert.throws(() => sim.request('load', bad));
  assert.equal(JSON.stringify(sim.state), original);
}
const net = I.validate(snap.interstellar);
net.systems.push({ id: target, power_w: 1e26, population: 1e6 });
const total = net.systems.reduce((s, x) => s + x.power_w, 0),
  m = I.metrics({ interstellar: net });
assert.equal(m.power_w, total);
assert.equal(m.kardashev, (Math.log10(total) - 6) / 10);
// Transfer the shared clock to a scenario with a different local date.
const destination = JSON.parse(JSON.stringify(snap));
destination.system_id = target;
destination.time = 9000;
destination.interstellar = copy.request('state').interstellar;
const days = destination.interstellar.days;
restored.request('load', destination);
assert.equal(restored.state.interstellar.days, days);
restored.request('lab-step', { days: 30 });
assert.equal(restored.state.interstellar.days, days + 30);
restored.request('reset');
assert.equal(restored.state.interstellar.missions.length, 0);
console.log(
  'Interstellar OK: gates, cost once, catalogue distances, arrivals, global power, shared clock, migration and atomic validation.',
);
let workerResult;
const worker = {
  performance: { now: () => 0 },
  postMessage: (r) => {
    if (r.state) workerResult = r.state;
    if (r.error) throw new Error(r.error);
  },
};
worker.self = worker;
vm.createContext(worker);
vm.runInContext('self.window=self;', worker);
for (const name of ['lab-profiles', 'lab', 'collisions', 'local-engine', 'time-worker'])
  vm.runInContext(fs.readFileSync(`static/${name}.js`, 'utf8'), worker);
worker.onmessage({ data: { state: snap, path: 'time-jump', data: { years: 100 } } });
assert.equal(workerResult.interstellar.days, 36525);
assert.equal(workerResult.interstellar.missions[0].status, 'outpost');
console.log(
  'Interstellar worker OK: global clock and mission arrival survive background time jumps.',
);

// Existing saves acquire buildable seed stations without losing their routes.
const legacy = JSON.parse(JSON.stringify(copy.request('state')));
for (const m of legacy.interstellar.missions) {
  delete m.base;
  delete m.luminosity_solar;
}
const colony = new Simulation();
colony.request('load', legacy);
let post = I.baseFor(colony.state, target);
assert.equal(post.base.industry, 10000);
assert.equal(post.luminosity_solar, 0.00151);
const construct = (project) => colony.request('interstellar-build', { target, project });
assert.throws(() => construct('dyson'));
assert.throws(() => construct('collectors'));
construct('industry');
assert.equal(post.base.industry, 0);
assert.throws(() => construct('industry'));
assert.equal(post.base.industry, 0);
colony.request('time-jump', { years: 50 });
assert.equal(post.base.projects.industry, 0.5);
construct('pause');
const partial = post.base.projects.industry;
colony.request('time-jump', { years: 50 });
assert.equal(post.base.projects.industry, partial);
const funds = post.base.industry;
construct('industry');
assert.equal(post.base.industry, funds);
colony.request('time-jump', { years: 100 });
assert.equal(post.base.projects.industry, 1);
assert.equal(post.base.industry, funds + 50 * 100 + 50 * 1000);
assert.throws(() => construct('collectors'));
colony.request('time-jump', { years: 100 });
construct('collectors');
const oldPower = I.metrics(colony.state).power_w;
colony.request('time-jump', { years: 500 });
assert.equal(post.base.projects.collectors, 0.5);
assert(I.basePower(colony.state, post) > 0);
assert(I.metrics(colony.state).power_w > oldPower);
colony.request('time-jump', { years: 500 });
assert.equal(post.base.projects.collectors, 1);
construct('dyson');
colony.request('time-jump', { years: 5000 });
assert.equal(post.base.projects.dyson, 1);
assert(I.basePower(colony.state, post) > 0.5 * 0.00151 * 3.828e26);
const completed = colony.request('state');
const roundtrip = new Simulation();
roundtrip.request('load', completed);
assert.equal(
  JSON.stringify(roundtrip.state.interstellar.missions),
  JSON.stringify(colony.state.interstellar.missions),
);
// Jump partitioning must not change industrial income across completion.
const whole = new Simulation(),
  split = new Simulation();
whole.request('load', legacy);
split.request('load', legacy);
for (const engine of [whole, split])
  engine.request('interstellar-build', { target, project: 'industry' });
whole.request('time-jump', { years: 150 });
for (let i = 0; i < 3; i++) split.request('time-jump', { years: 50 });
assert.deepEqual(I.baseFor(whole.state, target).base, I.baseFor(split.state, target).base);
// A completed orbital base can launch again without a planetary civilization.
const onward = JSON.parse(JSON.stringify(completed));
onward.system_id = target;
onward.bodies = onward.bodies.filter((b) => b.kind === 'star');
onward.bodies[0].luminosity_solar = 0.00151;
roundtrip.request('load', onward);
const nextTarget = ctx.window.ORBITA_STAR_CATALOG.planetary_systems.find(
  (s) => s.star_id !== target,
).star_id;
assert.equal(I.quote(roundtrip.state, nextTarget).source, 'outpost');
const baseFunds = I.baseFor(roundtrip.state, target).base.industry;
roundtrip.request('interstellar-launch', { target: nextTarget });
assert.equal(I.baseFor(roundtrip.state, target).base.industry, baseFunds - I.COST);
roundtrip.request('remove', { id: 'sun' });
assert.equal(I.basePower(roundtrip.state, I.baseFor(roundtrip.state, target)), 0);
const stalled = I.baseFor(roundtrip.state, target).base.industry;
roundtrip.request('time-jump', { years: 100 });
assert.equal(I.baseFor(roundtrip.state, target).base.industry, stalled);
for (const mutate of [
  (b) => (b.industry = -1),
  (b) => (b.projects.dyson = 2),
  (b) => (b.projects.industry = 0),
  (b) => (b.active = 'unknown'),
]) {
  const bad = JSON.parse(JSON.stringify(completed));
  mutate(bad.interstellar.missions[0].base);
  assert.throws(() => colony.request('load', bad));
}
// Local Dyson and the outpost share one 60% stellar collection limit.
const shared = JSON.parse(JSON.stringify(completed));
shared.system_id = target;
shared.bodies.find((b) => b.id === 'sun').luminosity_solar = 0.00151;
const combined = new Simulation();
combined.request('load', shared);
const record = combined.state.interstellar.systems.find((s) => s.id === target),
  postPower = I.basePower(combined.state, I.baseFor(combined.state, target));
assert(record.stellar_power_w + postPower <= 0.6 * 0.00151 * 3.828e26 * 1.000001);
const energy = I.metrics(combined.state).power_w;
combined.request('state');
assert.equal(I.metrics(combined.state).power_w, energy);
console.log(
  'Orbital colonies OK: migration, staged construction, pause/resume, exact income, remote production, energy cap, onward launches and persistence.',
);
