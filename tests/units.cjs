const assert = require('node:assert/strict');
const units = require('../src/core/physics/units.js');
const parameters = require('../src/domain/planets/parameters.js');
const { addBody } = require('../src/application/commands/add-body.js');
const { jumpOrbits } = require('../src/application/time-jump.js');
const { radialFlightDays } = require('../src/domain/planets/experiments.js');
const { ensure } = require('../src/domain/planets/climate.js');
const { returnHeat } = require('../src/domain/planets/impacts.js');
const { createTimePlayback } = require('../src/application/time-playback.js');

function near(actual, expected, label, tolerance = 2e-15) {
  assert(
    Math.abs(actual - expected) <= tolerance * Math.abs(expected),
    label + ' — obtido ' + actual + ', esperado ' + expected,
  );
}

assert.equal(parameters.AU, 149597870700);
assert.equal(units.KM_PER_AU, 149597870.7);
assert.equal(parameters.MSUN, 1.98847e30);
assert.equal(parameters.G, 6.6743e-11);
assert.equal(units.G, 0.0002959122082855911);
assert.equal(units.MILLISECONDS_PER_DAY, 86400000);
assert.equal(parameters.YEAR_DAYS, 365.25);
assert.equal(units.degreesToRadians(180), Math.PI);
near(units.auPerDayToKmPerSecond(1), 1731.4568368055556, '1 UA/dia em km/s');
near(units.auPerDayToMetersPerSecond(1), 1731456.8368055555, 'Retorno de detritos em m/s');

const Playback = createTimePlayback(() => null);
for (const value of [0, 1e-8, 0.25, 1, 384400, 1e6]) {
  near(
    (value * units.EARTH_MASS_IN_SOLAR_MASSES) / units.EARTH_MASS_IN_SOLAR_MASSES,
    value,
    'Massas terrestres',
  );
  near(((value / units.KM_PER_AU) * parameters.AU) / 1000, value, 'km → UA → m → km');
  const playback = new Playback({ bodies: [] }, value, 1, () => ({}));
  near(playback.days / parameters.YEAR_DAYS, value, 'Anos do replay');
}
for (const value of [-10000, -0.1, 0, 1e-8, 29.78, 10000]) {
  near(
    units.auPerDayToKmPerSecond(units.kmPerSecondToAuPerDay(value)),
    value,
    'Velocidade em km/s',
  );
  near(units.radiansToDegrees(units.degreesToRadians(value)), value, 'Ângulo em graus');
}

// Reference output recorded before consolidating the constants. No catalog or wall clock.
const state = {
  time: 0,
  bodies: [
    { id: 'sun', kind: 'star', mass: 1, radius: 695700, position: [0, 0, 0], velocity: [0, 0, 0] },
  ],
};
addBody(state, {
  name: 'Terra',
  mass: 1,
  radius: 6371,
  position: [1, 0, 0],
  velocity: [0, 29.78, -0.1],
  mode: 'cartesian',
});
const earth = state.bodies[1];
earth.id = 'earth';
assert.equal(earth.mass, 3.0034896e-6);
near(earth.velocity[1], 0.017199389188899735, 'Velocidade cartesiana em UA/dia');
near(radialFlightDays(earth, 200000, 6376, 20), 0.1107151938245639, 'Voo radial em dias', 1e-12);
const flux = jumpOrbits({ state, updateCatalog() {} }, 365.25);
near(flux.earth, 1362.0017481078298, 'Fluxo médio em W/m²', 1e-12);
near(earth.position[0], 0.9999961336900814, 'Posição após um ano em UA', 1e-12);
near(earth.velocity[1], 0.01719932269073064, 'Velocidade após um ano em UA/dia', 1e-12);

// One kilogram returns at 1 km/s. The 3% heat fraction is below the event cap.
const ejecta = { batch: 'test', fallback_kg: 1, orbit_kg: 0, returned_kg: 0, heat_j: 0 };
ensure(earth, state).craters.push({ energy_j: 1e9, ejecta });
const packet = {
  mass: 1 / 1.98847e30,
  stream: { batch: 'test', launch: [86400 / 149597870.7, 0, 0] },
};
returnHeat(earth, state, { packet, time: state.time });
near(ejecta.heat_j, 15000, 'Calor de retorno em joules');
console.log('Unidades, conversões e cenário orbital de referência OK');
