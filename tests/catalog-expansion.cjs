const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const env = { window: {}, performance: { now: () => 0 }, console };
vm.createContext(env);
for (const file of [
  'initial-state',
  'lab-profiles',
  'lab',
  'collisions',
  'local-engine',
  'star-catalog',
  'galaxy-renderer',
])
  vm.runInContext(fs.readFileSync('static/' + file + '.js', 'utf8'), env);
const { ORBITA_STAR_CATALOG: c, OrbitaExoplanets: exo, OrbitaLocalSimulation: Sim } = env.window;
assert.equal(new Set(c.stars.map((s) => s.id)).size, c.stars.length);
assert.equal(new Set(c.planetary_systems.map((s) => s.star_id)).size, c.planetary_systems.length);
const names = new Set();
let systems = 0,
  planets = 0;
for (const s of c.planetary_systems.filter((s) => s.import_batch)) {
  const star = c.stars.find((st) => st.id === s.star_id);
  assert(star?.explorable);
  assert(Math.abs(Math.hypot(...star.equatorial_pc) / star.distance_pc - 1) < 0.02);
  const scenario = exo.create(s.star_id, '2026-11-16T00:00:00Z'),
    sim = new Sim();
  sim.load(scenario);
  const group = c.multiple_systems.find((group) => group.star_id === s.star_id);
  const stars = sim.state.bodies.filter((body) => body.kind === 'star');
  const worlds = sim.state.bodies.filter((body) => body.kind === 'planet');
  assert.equal(stars.length, group ? Object.keys(group.components).length : 1);
  assert.equal(worlds.length, s.planets.length);
  if (group)
    assert.deepEqual(
      Array.from(stars, (star) => star.name),
      Array.from(Object.values(group.components), (star) => star.name),
    );
  const sun = group?.planet_host === 'C' ? stars[2] : stars[0];
  for (const [i, p] of s.planets.entries()) {
    assert(!names.has(p.name));
    names.add(p.name);
    assert.equal(p.source_parameters.pl_controv_flag, 0);
    assert(p.semimajor_au > 0 && p.period_days > 0 && p.eccentricity >= 0 && p.eccentricity < 1);
    assert(p.mass_earth > 0 && p.radius_earth > 0);
    if (p.source_parameters.pl_bmasselim) assert.equal(p.mass_kind, 'estimated');
    if (p.source_parameters.pl_radelim) assert.equal(p.radius_kind, 'estimated');
    const b = worlds[i];
    const { total, climate } = env.window.OrbitaLab.stellarReading(b, sim.state);
    assert(climate.supported && Number.isFinite(climate.temperature_k), p.name);
    assert(total > 0 && total === climate.flux, p.name);
    const r = Math.hypot(...b.position.map((v, k) => v - sun.position[k]));
    assert(r * 149597870.7 > sun.radius + b.radius);
    const v2 = b.velocity.reduce((n, v, k) => n + (v - sun.velocity[k]) ** 2, 0);
    const a = 1 / (2 / r - v2 / (0.0002959122082855911 * (sun.mass + b.mass)));
    assert(Math.abs(a / p.semimajor_au - 1) < 1e-7, p.name);
  }
  sim.advance(Math.min(0.001, ...s.planets.map((p) => p.period_days / 1000)));
  assert(
    sim.state.bodies.every((b) => [...b.position, ...b.velocity].every(Number.isFinite)),
    s.name,
  );
  assert.equal(sim.state.bodies.length, scenario.bodies.length, s.name + ' initial overlap');
  const copy = new Sim();
  copy.load(sim.request('state'));
  assert.equal(copy.state.system_id, s.star_id);
  systems++;
  planets += s.planets.length;
}
assert.equal(systems, 4763);
assert.equal(planets, 6277);
console.log(
  `Catalog expansion OK: ${systems} new systems / ${planets} planets, unique IDs, provenance, physical orbits, load, integration and save/load.`,
);
