const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const context = { window: {}, performance: { now: () => 0 } };
vm.createContext(context);
for (const name of ['initial-state', 'lab-profiles', 'lab', 'collisions', 'local-engine'])
  vm.runInContext(fs.readFileSync(`static/${name}.js`, 'utf8'), context);
const E = new context.window.OrbitaLocalSimulation(),
  M = context.window.OrbitaLab;
const body = (name) => E.state.bodies.find((b) => b.name === name),
  act = (name, action, data) => E.request('lab-action', { target: body(name).id, action, ...data });
const original = E.request('state'),
  earth = body('Terra'),
  m = M.analyse(earth, E.state),
  mass = earth.mass;
act('Terra', 'thermal_pulse', { delta_k: 30 });
assert.equal(earth.environment.temperature_k, m.temperature_k + 30);
assert.equal(earth.mass, mass);
assert.equal(earth.environment.experiments.at(-1).thermal_energy_j, 30 * m.capacity_j_k);
assert.equal(earth.environment.experiments.at(-1).before.temperature_k, m.temperature_k);
const hot = E.request('state');
E.request('lab-step', { days: 30 });
assert(body('Terra').environment.temperature_k < m.temperature_k + 30);
E.request('load', hot);
assert.equal(body('Terra').environment.temperature_k, m.temperature_k + 30);
assert.equal(body('Terra').environment.experiments.at(-1).type, 'thermal_pulse');
act('Terra', 'thermal_pulse', { delta_k: -30 });
assert.equal(body('Terra').environment.temperature_k, m.temperature_k);
const unchanged = JSON.stringify(E.request('state'));
for (const delta_k of [501, -501, NaN, -500])
  assert.throws(() => act('Terra', 'thermal_pulse', { delta_k }));
assert.equal(JSON.stringify(E.request('state')), unchanged);
const mars = body('Marte'),
  c = mars.environment.civilization,
  pop = c.population,
  bio = c.biosphere,
  micro = c.microbial_life;
act('Marte', 'seed_life', { amount: 0.1 });
assert.equal(c.microbial_life, Math.min(1, micro + 0.1));
assert.equal(c.population, pop);
assert.equal(c.biosphere, bio);
act('Marte', 'seed_life', { amount: 1 });
assert.equal(c.microbial_life, 1);
assert.throws(() => act('Júpiter', 'seed_life', { amount: 0.1 }));
assert.throws(() => act('Marte', 'seed_life', { amount: 0 }));
const saved = E.request('state');
E.request('load', saved);
assert.equal(body('Marte').environment.civilization.microbial_life, 1);
act('Júpiter', 'thermal_pulse', { delta_k: 20 });
assert.equal(body('Júpiter').environment.experiments.at(-1).type, 'thermal_pulse');
E.request('load', original);
assert.equal(body('Terra').environment.temperature_k, m.temperature_k);
assert.equal(body('Terra').environment.experiments.length, 0);
console.log(
  'Research lab OK: thermal recovery, signed energy, microbe seeding, bounds, giant compatibility, snapshots and persistence.',
);

for (const material of ['co2', 'oxygen', 'nitrogen']) {
  E.request('load', original);
  const planet = body('Terra'),
    env = planet.environment,
    oldPressure = env.dry_pressure_bar;
  const oldOxygen = env.civilization.oxygen_percent,
    oldGreenhouse = env.greenhouse_k;
  act('Terra', 'sphere', { material, mass_kg: 1e18 });
  assert(env.dry_pressure_bar > oldPressure);
  assert(
    material === 'oxygen'
      ? env.civilization.oxygen_percent > oldOxygen
      : env.civilization.oxygen_percent < oldOxygen,
  );
  assert.equal(env.greenhouse_k, oldGreenhouse);
  assert.equal((env.added_co2_bar ?? 0) > 0, material === 'co2');
  E.request('load', E.request('state'));
  assert.equal(body('Terra').environment.experiments.at(-1).type, 'sphere');
}
assert.throws(() => act('Júpiter', 'sphere', { material: 'oxygen', mass_kg: 1e18 }));
console.log(
  'Esferas OK: pressão, mistura de oxigênio, efeito estufa, persistência e restrição de superfície.',
);

E.request('load', original);
const air = body('Terra').environment,
  partialOxygen = () => (air.dry_pressure_bar * air.civilization.oxygen_percent) / 100;
const startingOxygen = partialOxygen();
for (let i = 0; i < 32; i++) {
  const previous = air.dry_pressure_bar;
  act('Terra', 'sphere', { material: 'nitrogen', mass_kg: 1e18 });
  assert(air.dry_pressure_bar > previous);
  assert(Math.abs(partialOxygen() - startingOxygen) < 1e-12);
}

E.request('load', original);
const marsMirror = body('Marte'),
  baseline = M.analyse(marsMirror, E.state);
act('Marte', 'orbital_mirrors', { gain_percent: 250 });
const reflected = M.analyse(marsMirror, E.state);
assert(reflected.equilibrium_k > 273.15);
assert.equal(reflected.temperature_k, baseline.temperature_k);
assert.equal(reflected.pressure_bar, baseline.pressure_bar);
E.request('load', E.request('state'));
assert.equal(body('Marte').environment.mirror_gain_percent, 250);
E.request('lab-step', { days: 30 });
assert(body('Marte').environment.temperature_k > baseline.temperature_k);
act('Marte', 'orbital_mirrors', { gain_percent: 0 });
assert.throws(() => act('Marte', 'orbital_mirrors', { gain_percent: 401 }));

function deliverMarsCO2(parts) {
  E.request('load', original);
  for (let i = 0; i < parts; i++) {
    act('Marte', 'sphere', { material: 'co2', mass_kg: 5e18 / parts });
    if (i === Math.floor(parts / 2)) E.request('load', E.request('state'));
  }
  const planet = body('Marte');
  return [
    planet.environment.dry_pressure_bar,
    planet.environment.added_co2_bar,
    M.analyse(planet, E.state).equilibrium_k,
  ];
}
const singleDelivery = deliverMarsCO2(1),
  splitDelivery = deliverMarsCO2(10);
assert(singleDelivery[2] > baseline.equilibrium_k);
singleDelivery.forEach((value, i) => assert(Math.abs(value - splitDelivery[i]) < 1e-9));
console.log(
  'Marte: uma entrega e dez entregas equivalentes mantêm pressão e equilíbrio térmico, inclusive após recarregar.',
);

E.request('load', original);
const venus = () => body('Vênus'),
  shade = (blocked_percent) => act('Vênus', 'orbital_sunshade', { blocked_percent });
shade(99);
assert.equal(M.analyse(venus(), E.state).pressure_bar, 92);
assert.throws(() => shade(-1));
assert.throws(() => shade(101));
assert.throws(() => act('Júpiter', 'orbital_sunshade', { blocked_percent: 50 }));
const evolveVenus = () => E.request('time-jump', { years: 1000 });
evolveVenus();
const cold = M.analyse(venus(), E.state),
  deposit = venus().environment.condensed_co2_bar;
assert(deposit > 1 && cold.pressure_bar > 2);
assert(Math.abs(cold.pressure_bar + deposit - 92) < 1e-8);
E.request('load', E.request('state'));
assert.equal(venus().environment.sunshade_percent, 99);
assert.equal(venus().environment.condensed_co2_bar, deposit);
shade(0);
assert.equal(venus().environment.condensed_co2_bar, deposit);
evolveVenus();
assert(Math.abs(M.analyse(venus(), E.state).pressure_bar - 92) < 1e-8);
console.log(
  'Para-sol em Vênus: resfriamento, condensação, conservação de massa, persistência e retorno do CO₂.',
);
