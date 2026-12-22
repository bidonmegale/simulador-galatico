const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const env = { window: {}, performance: { now: () => 0 } };
vm.createContext(env);
for (const name of ['initial-state', 'lab-profiles', 'lab', 'collisions', 'local-engine'])
  vm.runInContext(fs.readFileSync(`static/${name}.js`, 'utf8'), env);
const E = new env.window.OrbitaLocalSimulation(),
  M = env.window.OrbitaLab,
  earth = () => E.state.bodies.find((b) => b.name === 'Terra');
function strike(diameter) {
  E.request('reset');
  const b = earth(),
    energy = ((4 / 3) * Math.PI * (diameter * 500) ** 3 * 3000 * 20000 ** 2) / 2;
  M.impact(
    b,
    {
      energy_j: energy,
      impactor_radius_km: diameter / 2,
      impactor_density: 3000,
      speed_kms: 20,
      time: 0,
    },
    E.state,
  );
  const c = b.environment.civilization;
  return {
    loss: 1 - c.population / 8e9,
    bio: c.biosphere,
    microbes: c.microbial_life,
    technology: c.technology,
  };
}
const small = strike(1),
  medium = strike(10),
  large = strike(50);
assert(small.loss < 0.001);
assert(medium.loss > 0.02 && medium.loss < 0.1);
assert(large.loss > 0.95);
assert(medium.loss > small.loss * 500);
assert(large.loss > medium.loss * 20);
assert(large.bio < 0.1 && large.microbes > 0.9);
assert(large.technology >= 3);
const b = earth(),
  c = b.environment.civilization;
c.population = 0;
M.gameAdvance(b, E.state, 100, true);
assert.equal(c.population, 0, 'Microbial survivors must not instantly rebuild a civilization.');
assert(c.microbial_life > c.biosphere);
E.request('load', E.request('state'));
assert.equal(earth().environment.civilization.microbial_life, c.microbial_life);
const old = E.request('state');
delete old.bodies.find((b) => b.name === 'Terra').environment.civilization.microbial_life;
E.request('load', old);
assert.equal(
  earth().environment.civilization.microbial_life,
  earth().environment.civilization.biosphere,
);
const bad = E.request('state');
bad.bodies.find((b) => b.name === 'Terra').environment.civilization.microbial_life = 2;
const unchanged = JSON.stringify(E.state);
assert.throws(() => E.request('load', bad));
assert.equal(JSON.stringify(E.state), unchanged);
E.request('reset');
let world = earth(),
  e = world.environment;
const normal = M.gameMetrics(world, E.state);
assert.equal(normal.habitability, 100);
e.dry_pressure_bar = 10;
assert(
  M.gameMetrics(world, E.state).factors.oxygen < 0.01,
  '21% oxygen is harmful at excessive total pressure.',
);
e.civilization.oxygen_percent = 2.1;
assert.equal(M.gameMetrics(world, E.state).factors.oxygen, 1);
e.dry_pressure_bar = 1;
e.civilization.oxygen_percent = 21;
const capacity = M.gameMetrics(world, E.state).capacity;
e.water_liters *= 10;
assert.equal(M.gameMetrics(world, E.state).chance, 100);
assert(
  M.gameMetrics(world, E.state).capacity < capacity * 0.4,
  'Ocean life remains possible while terrestrial resources decline.',
);
e.temperature_k = 330;
const wetTarget = M.analyse(world, E.state).equilibrium_k;
e.water_liters = 0;
assert(
  wetTarget > M.analyse(world, E.state).equilibrium_k,
  'Hot water-rich worlds gain vapor feedback.',
);
e.temperature_k = 260;
const dryTarget = M.analyse(world, E.state).equilibrium_k;
e.water_liters = 1e21;
assert.equal(M.analyse(world, E.state).equilibrium_k, dryTarget);
console.log(
  `Balance OK: population losses at 20 km/s, 3000 kg/m³: 1 km ${(small.loss * 100).toFixed(3)}%, 10 km ${(medium.loss * 100).toFixed(1)}%, 50 km ${(large.loss * 100).toFixed(1)}%; microbial survival, knowledge retention, delayed rebuilding, partial oxygen pressure, ocean resources, vapor feedback and save migration.`,
);
