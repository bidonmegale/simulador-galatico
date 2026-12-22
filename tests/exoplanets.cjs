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
  'planet-renderer',
])
  vm.runInContext(fs.readFileSync('static/' + file + '.js', 'utf8'), env);
const {
  ORBITA_STAR_CATALOG: catalog,
  OrbitaExoplanets: exo,
  OrbitaLocalSimulation: Sim,
  OrbitaLab: Lab,
  OrbitaPlanetRenderer: Renderer,
} = env.window;
assert.equal(catalog.planetary_systems.length, 4783);
assert.equal(catalog.stars.filter((s) => s.explorable).length, 4783);
assert.equal(
  catalog.planetary_systems.reduce((n, s) => n + s.planets.length, 0),
  6330,
);
const G = 0.0002959122082855911,
  AU = 149597870700;
for (const system of catalog.planetary_systems.filter((s) => !s.import_batch)) {
  const scenario = exo.create(system.star_id, '2026-11-03T00:00:00Z'),
    sim = new Sim();
  sim.load(scenario);
  assert.equal(sim.state.system_id, system.star_id);
  assert.equal(sim.state.bodies.length, system.planets.length + 1);
  const star = sim.state.bodies[0];
  assert.equal(star.luminosity_solar, system.luminosity_solar);
  for (const [i, p] of system.planets.entries()) {
    const body = sim.state.bodies[i + 1];
    assert(Lab.supported(body), p.name + ' must support exploration / lab');
    const r = Math.hypot(...body.position.map((v, k) => v - star.position[k])),
      v2 = body.velocity.reduce((n, v, k) => n + (v - star.velocity[k]) ** 2, 0);
    const a = 1 / (2 / r - v2 / (G * (star.mass + body.mass)));
    assert(Math.abs(a / p.semimajor_au - 1) < 1e-8, 'Orbit must match documented semimajor axis');
    assert(
      Math.abs(
        Lab.analyse(body, sim.state).flux /
          ((star.luminosity_solar * 3.828e26) / (4 * Math.PI * (r * AU) ** 2)) -
          1,
      ) < 1e-8,
      'Flux must use host luminosity',
    );
    if (body.exoplanet_class === 'gas') {
      assert(Lab.giant(body));
      assert.equal(Renderer.profile(body).type, 3);
    } else assert(!Lab.giant(body));
  }
  const energy = sim.energy();
  sim.advance(2);
  assert(sim.state.bodies.every((b) => [...b.position, ...b.velocity].every(Number.isFinite)));
  assert.equal(
    sim.state.bodies.length,
    scenario.bodies.length,
    'Initial planets must not intersect their star or one another',
  );
  assert(
    Math.abs((sim.energy() - energy) / energy) < 0.003,
    'Two-day integration must conserve energy',
  );
  const saved = sim.request('state'),
    copy = new Sim();
  copy.load(JSON.parse(JSON.stringify(saved)));
  assert.equal(copy.state.system_id, system.star_id);
  assert.equal(copy.state.bodies[0].luminosity_solar, star.luminosity_solar);
  assert.equal(copy.state.bodies[1].exoplanet_class, sim.state.bodies[1].exoplanet_class);
  copy.advanceYears(1);
  assert(copy.state.bodies.every((b) => b.position.every(Number.isFinite)));
  assert(system.source_url.startsWith('https://'));
  assert(catalog.stars.some((s) => s.id === system.star_id));
}
const proxima = catalog.planetary_systems.find((s) => s.name === 'Proxima Centauri');
assert.equal(proxima.planets.length, 2);
assert(proxima.planets.every((p) => !p.name.endsWith(' c')));
const invalid = new Sim(),
  data = exo.create(proxima.star_id, '2026-11-03T00:00:00Z');
data.bodies[0].luminosity_solar = -1;
assert.throws(() => invalid.load(data), /Luminosidade/);
console.log(
  'Exoplanets OK: 20 hosts / 53 planets including one hypothetical reconstruction, physical orbits, host flux, gas/rock materials, laboratory support, integration, year jumps and save/load.',
);

for (const name of ['GJ 1214', 'GJ 436', 'HD 189733', 'HD 219134', 'Kepler-11', 'Kepler-20']) {
  const system = catalog.planetary_systems.find((s) => s.name === name);
  assert(system);
  const star = catalog.stars.find((s) => s.id === system.star_id);
  assert(Math.abs(Math.hypot(...star.equatorial_pc) - star.distance_pc) < 1e-6);
  for (const p of system.planets) {
    assert.equal(p.source_parameters.pl_controv_flag, 0);
    if (p.source_parameters.pl_bmasselim === 1) {
      assert.equal(p.mass_earth, null);
      assert.equal(p.mass_kind, 'estimated');
    }
    if (p.source_parameters.pl_rade_reflink.includes('CALCULATED_VALUE'))
      assert.equal(p.radius_kind, 'estimated');
  }
}

const jSystem = exo.get('aavso-v1400-centauri'),
  jStar = catalog.stars.find((s) => s.id === jSystem.star_id);
assert.equal(jSystem.status, 'hypothetical');
assert(jSystem.note.includes('não confirmados'));
const ra = (jStar.ra_deg * Math.PI) / 180,
  dec = (jStar.dec_deg * Math.PI) / 180;
assert(
  Math.abs(Math.atan2(jStar.equatorial_pc[1], jStar.equatorial_pc[0]) + 2 * Math.PI - ra) < 1e-8,
);
assert(Math.abs(Math.asin(jStar.equatorial_pc[2] / jStar.distance_pc) - dec) < 1e-8);
const jSim = new Sim();
jSim.load(exo.create(jSystem.star_id, '2026-11-03T00:00:00Z'));
const jBody = jSim.state.bodies.find((b) => b.name === 'J1407b');
assert.equal(Renderer.profile(jBody).ringCount, 30);
const jCopy = new Sim();
jCopy.load(jSim.request('state'));
assert.equal(Renderer.profile(jCopy.state.bodies[1]).ringCount, 30);
assert(jStar.aliases.includes('J1407b'));
assert.equal(jSystem.planets[0].ring_model.literature_bands, 37);
console.log(
  'J1407b OK: sourced sky coordinates, explicit hypothetical model, 30-ring material and save/load.',
);
