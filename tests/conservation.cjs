const assert = require('node:assert/strict');
const { createSimulation } = require('../src/application/simulation.js');
const { G } = require('../src/core/physics/units.js');
const { collisions } = require('../src/domain/collisions/collisions.js');

function simulate(bodies) {
  const Simulation = createSimulation({
    initialState: () => ({ time: 0, bodies }),
    interstellar: { fresh: () => ({}) },
    nowMilliseconds: () => 0,
    collisions,
  });
  return new Simulation();
}

function body(id, mass, x, velocity) {
  return {
    id,
    name: id,
    kind: 'star',
    color: '#aabbcc',
    radius: 1000,
    mass,
    position: [x, 0, 0],
    velocity,
  };
}

function momentum({ state }) {
  return [0, 1, 2].map((axis) =>
    state.bodies.reduce((sum, b) => sum + b.mass * b.velocity[axis], 0),
  );
}

function near(actual, expected, tolerance, rule) {
  assert(
    Math.abs(actual - expected) <= tolerance,
    rule + ' — obtido ' + actual + ', esperado ' + expected + ' ± ' + tolerance,
  );
}

// Duas massas solares de 0,5 cada, separadas por 1 UA. O baricentro fica na origem.
const speed = Math.sqrt(G) / 2;
const orbit = simulate([body('a', 0.5, -0.5, [0, -speed, 0]), body('b', 0.5, 0.5, [0, speed, 0])]);
const periodDays = (2 * Math.PI) / Math.sqrt(G);
const energy = -G / 8;
// Verlet com passo máximo de 0,25 dia. Amostrar a volta inteira evita
// mascarar desvios periódicos. Para momento nulo usamos erro absoluto.
for (let sample = 1; sample <= 32; sample++) {
  orbit.advance(periodDays / 32);
  near(orbit.energy() / energy, 1, 1e-9, 'Órbita circular, energia relativa na amostra ' + sample);
  momentum(orbit).forEach((value, axis) =>
    near(value, 0, 1e-15, 'Órbita, momento no eixo ' + axis),
  );
}
near(orbit.state.bodies[0].position[1], 0, 3e-5, 'Retorno após uma volta, y em UA');
near(orbit.state.bodies[0].position[0], -0.5, 1e-7, 'Retorno após uma volta, x em UA');

// Fusão frontal sem ejeção. Velocidade transversal comum e momento não nulo.
// A energia cinética do movimento relativo se dissipa no contato.
const merger = simulate([
  body('a', 1e-10, -0.0001, [1, 0.1, -0.2]),
  body('b', 2e-10, 0.0001, [-1, 0.1, -0.2]),
]);
const before = momentum(merger);
const initialEnergy = merger.energy();
merger.advance(0.0003);
assert.equal(merger.state.bodies.length, 1, 'A colisão frontal deve fundir os dois corpos');
near(merger.state.bodies[0].mass, 3e-10, 1e-25, 'Massa após fusão');
momentum(merger).forEach((value, axis) =>
  near(value, before[axis], 1e-23, 'Fusão, momento no eixo ' + axis),
);
assert(merger.energy() < initialEnergy, 'A fusão deve dissipar energia mecânica');
console.log('Conservação OK em órbita circular e fusão dissipativa.');
