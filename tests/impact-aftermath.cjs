// Exercise launched objects, the calendar and scenario files together.
const fs = require('node:fs'),
  vm = require('node:vm'),
  assert = require('node:assert/strict');
const env = { window: {}, performance: { now: () => 0 } };
vm.createContext(env);
for (const file of [
  'initial-state',
  'lab-profiles',
  'lab',
  'collisions',
  'local-engine',
  'planet-renderer',
])
  vm.runInContext(fs.readFileSync('static/' + file + '.js', 'utf8'), env);
const { OrbitaLocalSimulation: Sim, OrbitaLab: L } = env.window;
function hit(name, type, lat = 40, lon = 80, speed = 20, angle = 25) {
  const sim = new Sim(),
    state = sim.state,
    body = state.bodies.find((b) => b.name === name),
    target = body.id;
  const source = state.bodies.find((b) => b.id === type || b.name === type);
  if (source) sim.request('collision-launch', { source: source.id, target, speed, angle });
  else {
    sim.request('lab-action', {
      target,
      action: 'meteor',
      diameter_km: 10,
      density: type === 'comet' ? 600 : 3000,
      projectile_type: type,
      speed_kms: speed,
      latitude_deg: lat,
      longitude_deg: lon,
    });
    assert.equal(state.bodies.at(-1).kind, type === 'comet' ? 'comet' : 'asteroid');
  }
  for (let i = 0; i < 50 && !state.events.length; i++) sim.advance(0.01);
  const event = state.events.at(-1),
    site = L.impactSites(body).at(-1);
  assert(site && site.event_id === event.id);
  const saved = new Sim();
  saved.load(JSON.parse(JSON.stringify(state)));
  const loaded = saved.state.bodies.find((b) => b.id === target);
  assert.deepEqual(structuredClone(L.impactSites(loaded).at(-1)), structuredClone(site));
  return {
    sim,
    state,
    body,
    site,
    event,
    source,
    e: body.environment,
    at: (d) => L.impactState(body, site, site.time + d),
  };
}
const land = hit('Terra', 'meteor'),
  ocean = hit('Terra', 'meteor', 0, -140);
assert.equal(ocean.site.material, 'water');
assert.equal(land.site.material, 'rock');
assert(land.e.impact_dust > ocean.e.impact_dust && ocean.e.impact_dust > 0);
assert(
  ocean.at(0.2).distance > ocean.at(0.05).distance && ocean.at(0.2).wave < ocean.at(0.05).wave,
);
assert.equal(ocean.at(3).wave, 0);
assert(ocean.site.vapor_kg > 0);
assert(land.at(1).heat > land.at(90).heat);
const ice = hit('Marte', 'comet'),
  inventory = ice.e.water_liters,
  water = ice.site.water_kg;
assert.equal(ice.site.composition.water, 70);
assert(water > 0 && ice.site.vapor_kg > 0);
const before = L.analyse(ice.body, ice.state);
ice.sim.advance(12);
const after = L.analyse(ice.body, ice.state);
assert(after.ice_liters > before.ice_liters && after.impact_vapor_kg < before.impact_vapor_kg);
assert.equal(ice.e.water_liters, inventory);
assert.equal(ice.e.added_water_liters, water);
const invalid = JSON.parse(JSON.stringify(ice.state));
invalid.bodies.find((b) => b.id === ice.body.id).environment.impact_vapor_kg = -1;
assert.throws(() => ice.sim.load(invalid));
assert.equal(ice.sim.state, ice.state);
const gas = hit('Júpiter', 'comet');
assert.equal(gas.event.crater_km, 0);
assert.equal(gas.e.craters.length, 0);
assert.equal(gas.site.material, 'gas');
assert(gas.at(1).storm > gas.at(30).storm && gas.at(365).storm < 0.01);
const halley = hit('Terra', 'halley');
assert(halley.site.water_kg > 0 && !halley.site.ejecta);
const graze = hit('Terra', 'Lua', 0, 0, 30, 37);
const other = L.impactSites(graze.source).at(-1);
assert(graze.site.grazing && other.grazing);
assert.equal(graze.site.energy_j + other.energy_j, graze.event.energy_j);
assert(graze.site.normal.every((x, k) => x === -other.normal[k]));
const fusion = hit('Terra', 'Lua', 0, 0, 12, 25),
  budget = fusion.site.ejecta,
  t0 = fusion.e.temperature_k;
assert(budget.fallback_kg > 0 && budget.returned_kg === 0);
fusion.sim.advance(4);
assert(budget.returned_kg >= budget.fallback_kg * 0.9999 && budget.rain_kg > 0);
assert(budget.heat_j > 0 && budget.heat_j <= 0.02 * fusion.site.energy_j);
assert(fusion.e.temperature_k > t0);
const saved = new Sim();
saved.load(fusion.state);
const restored = saved.state.bodies.find((b) => b.name === 'Terra');
assert.deepEqual(L.impactSites(restored).at(-1).ejecta, budget);
console.log(
  'Aftermath OK: ocean waves, dry dust, icy comet, Halley, giant storm, paired glancing hits, hot fallback, disk rain and save/load.',
);
