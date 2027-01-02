const assert = require('node:assert/strict');
const { centauriOrbit, centauriBodies } = require('../src/domain/stars/centauri.js');
const {
  stellarSystem,
  orbitalReference,
  tripleOrbitView,
} = require('../src/domain/stars/stellar-pair.js');
const { DAYS_PER_JULIAN_YEAR, G } = require('../src/core/physics/units.js');
const { makeCatalog } = require('../src/rendering/galaxy/catalog.js');
const { drawGalaxyLabels } = require('../src/rendering/galaxy/labels.js');
const { indexCatalog, searchCatalog } = require('../src/ui/app/galaxy-catalog.js');
const { alpha_centauri: system, ...legacy } = require('../data/star_catalog.json');
const catalog = makeCatalog({ ...legacy, alpha_centauri: system });
const members = catalog.filter((star) => star.centauriComponent);
assert.equal(members.length, 3);
const before = makeCatalog(legacy);
catalog.forEach((star, index) => {
  if (!star.centauriComponent) assert.deepEqual(star, before[index]);
});
const entries = indexCatalog(members, { name: 'Centro' }, () => null);
for (const name of ['Alfa Centauri', 'Alpha Centauri', 'Alfa Centauro', 'α Cen']) {
  assert.equal(searchCatalog(entries, name, 0).total, 3);
  for (const [letter, star] of Object.entries(system.components)) {
    assert.deepEqual(
      searchCatalog(entries, name + ' ' + letter, 0).rows.map((r) => r.star.id),
      [star.id],
    );
  }
}
const { A, B, C } = system.components;
for (const query of ['sistema trino', 'sistema triplo', 'alphacentauri']) {
  assert.deepEqual(
    searchCatalog(entries, query, 0).rows.map((row) => row.star.id),
    [C.id],
  );
}
assert.equal(
  legacy.planetary_systems.find((s) => s.star_id === C.id).stellar_mass_solar,
  C.mass_solar,
);
const hits = [];
drawGalaxyLabels(
  { measureText: () => ({ width: 100 }), fillText() {}, fillRect() {} },
  {
    width: 1440,
    height: 900,
    distance: 20,
    selected: A.id,
    labels: true,
    hits,
    visible: members
      .filter((s) => s.id !== C.id)
      .map((star) => ({ star, p: { x: 800, y: 450, depth: 20 } })),
  },
);
assert.deepEqual(
  hits.map((h) => h.id),
  [A.id, B.id],
);
assert(Math.abs(hits[0].y - hits[1].y) > hits[0].h);

const inner = centauriOrbit(system, true);
const outer = centauriOrbit(system, false);
assert(Math.abs(inner.axisAu - 23.3) < 0.02);
assert(Math.abs(outer.axisAu - 8200) < 10);
function body(index, component, state, origin) {
  const sum = (key) => state[key].map((v, k) => v + (origin?.[key][k] ?? 0));
  return {
    id: index ? 'stellar-companion-' + index : 'sun',
    kind: 'star',
    radius: 1,
    binary_companion: index > 0,
    mass: component.mass_solar,
    position: sum('position'),
    velocity: sum('velocity'),
  };
}
for (const [index, orbit] of [inner, outer].entries()) {
  const start = orbit.stateAt(0);
  assert(Math.abs(start.distanceAu - orbit.stateAt(orbit.periodYears).distanceAu) < 1e-9);
  const elements = index ? system.outer_ab_c : system.inner_ab;
  const peri = elements.periastron_year - system.epoch_year;
  for (let step = 0; step <= 100; step++) {
    const years = peri + (orbit.periodYears * step) / 100;
    const pair = inner.stateAt(years),
      trio = outer.stateAt(years);
    const model = stellarSystem([
      body(0, A, pair.primary, trio.primary),
      body(1, B, pair.companion, trio.primary),
      body(2, C, trio.companion),
    ]);
    const result = model.orbits[index];
    const mu = G * (result.primary.mass + result.companion.mass);
    const energy = result.speed ** 2 / 2 - mu / result.distanceAu;
    assert(Math.abs(energy / (-mu / (2 * orbit.axisAu)) - 1) < 1e-9);
    assert(Math.abs(result.periodDays / (orbit.periodYears * DAYS_PER_JULIAN_YEAR) - 1) < 1e-9);
    assert(Math.abs(result.eccentricity - elements.eccentricity) < 1e-9);
    if (step === 0) assert(Math.abs(result.distanceAu - result.periapsisAu) < 1e-8);
    if (step === 50) assert(Math.abs(result.distanceAu - result.apoapsisAu) < 1e-8);
  }
}
console.log('Alfa Centauri OK · catálogo, seleção, órbitas de Jacobi e energia nas duas escalas.');

// Mesmo motor e mesmo formato de cenário usados pelo laboratório.
const fs = require('node:fs');
const vm = require('node:vm');
const env = vm.createContext({ window: {}, performance: { now: () => 0 }, console });
for (const file of [
  'initial-state',
  'lab-profiles',
  'lab',
  'collisions',
  'local-engine',
  'star-catalog',
  'galaxy-renderer',
]) {
  vm.runInContext(fs.readFileSync('static/' + file + '.js', 'utf8'), env);
}
const { OrbitaLocalSimulation: Simulation, OrbitaExoplanets: exo } = env.window;
const scenario = exo.create(C.id, '2027-01-01T00:00:00Z');
const original = JSON.parse(JSON.stringify(scenario));
scenario.bodies = centauriBodies(system, scenario.bodies, catalog, 2027);
const sim = new Simulation();
sim.load(scenario);
function checkTriple(snapshot) {
  const group = stellarSystem(snapshot.bodies);
  assert.equal(snapshot.bodies.length, 5);
  assert.deepEqual(
    Array.from(group.stars, (s) => s.name),
    ['Rigil Kentaurus', 'Toliman', 'Proxima Centauri'],
  );
  assert(group.inner.distanceAu > 11 && group.inner.distanceAu < 36);
  assert(group.orbits[1].distanceAu > 11000 && group.orbits[1].distanceAu < 13000);
  for (const planet of snapshot.bodies.filter((b) => b.kind === 'planet')) {
    const host = orbitalReference(group, planet);
    assert.equal(host, group.stars[2]);
    const distance = Math.hypot(...planet.position.map((v, k) => v - host.position[k]));
    assert(distance > 0.02 && distance < 0.06);
  }
}
checkTriple(sim.state);
const energy = sim.energy();
// Comparar a curva desenhada em fases diferentes de b e d, inclusive
// no periastro externo, onde o movimento reflexo mais deslocava o traçado.
const { binaryTracks } = require('../src/ui/app/binary-view.js');
function outerTrack() {
  const group = stellarSystem(sim.state.bodies);
  const planets = sim.state.bodies.filter((body) => body.kind === 'planet');
  const view = tripleOrbitView(group, planets);
  assert.equal(orbitalReference(view, planets[0]), group.stars[2]);
  return binaryTracks(view.orbits[1], 1)[1].points;
}
const initialTrack = outerTrack();
for (let day = 1; day <= 10; day++) {
  sim.advance(1);
  outerTrack().forEach((point, i) => {
    const driftAu = Math.hypot(...point.map((v, k) => v - initialTrack[i][k]));
    assert(driftAu < 0.001, 'Deslocamento da curva externa em UA: ' + driftAu);
  });
}
checkTriple(sim.state);
assert(Math.abs(sim.energy() / energy - 1) < 0.003);
const restored = new Simulation();
restored.load(JSON.parse(JSON.stringify(sim.request('state'))));
checkTriple(restored.state);
restored.advanceYears(100);
checkTriple(restored.state);
restored.request('control', { speed: 1000, paused: false });
const fastScenario = JSON.parse(JSON.stringify(restored.request('state')));
restored.load(fastScenario);
assert.equal(restored.state.speed, 1000);
assert.throws(() => restored.request('control', { speed: 1001 }));
restored.load(original);
assert.equal(restored.state.bodies.length, 3);
assert.equal(restored.state.bodies[0].name, 'Proxima Centauri');
