// Import the same source modules used in the browser, without a DOM or WebGL.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseAst } = require('rollup/parseAst');
const { placeSatellite } = require('../src/core/physics/satellites.js');
const { addBody } = require('../src/application/commands/add-body.js');
const { driftConic } = require('../src/core/physics/conics.js');
const { totalEnergy, accelerationsFor } = require('../src/core/physics/gravity.js');
const { G } = require('../src/core/physics/units.js');
const { contact } = require('../src/domain/collisions/contact.js');
const { createSimulation } = require('../src/application/simulation.js');
const { createApplicationState } = require('../src/ui/app/state.js');
const { createLabState } = require('../src/ui/laboratory/state.js');

// Enforce dependency direction even if a future change adds a working browser global.
const source = path.resolve(__dirname, '../src');
const allowed = {
  core: ['core'],
  domain: ['core', 'domain'],
  application: ['core', 'domain', 'application', 'infrastructure/persistence'],
  'infrastructure/persistence': ['core', 'domain', 'infrastructure/persistence'],
};
for (const [area, layers] of Object.entries(allowed)) {
  const base = path.join(source, area);
  for (const file of fs
    .readdirSync(base, { recursive: true })
    .filter((name) => name.endsWith('.js'))) {
    const full = path.join(base, file);
    const code = fs.readFileSync(full, 'utf8');
    for (const statement of parseAst(code).body) {
      if (!statement.source) continue;
      const imported = path
        .relative(source, path.resolve(path.dirname(full), statement.source.value))
        .split(path.sep)
        .join('/');
      assert(
        layers.some((prefix) => imported.startsWith(prefix + '/')),
        area + '/' + file + ' imports ' + imported,
      );
    }
  }
}
const bodies = [
  { id: 'a', mass: 2, radius: 1, position: [0, 0, 0], velocity: [0, 0, 0] },
  { id: 'b', mass: 3, radius: 1, position: [1, 0, 0], velocity: [0, 0, 0] },
];
assert.equal(totalEnergy(bodies), -G * 2 * 3);
assert.deepEqual(accelerationsFor(bodies), [
  [G * 3, 0, 0],
  [-G * 2, 0, 0],
]);
assert.equal(contact([0, 0, 0], [4, 0, 0], [3, 0, 0], [3, 0, 0], 1), 0.5);
const circle = driftConic([1, 0, 0], [0, Math.sqrt(G), 0], G, Math.PI / Math.sqrt(G));
assert(Math.abs(circle.position[0] + 1) < 1e-12);

assert.throws(() => placeSatellite(bodies[1], bodies[0], 0), /sem elementos orbitais/);
const orbitalState = { bodies: [{ ...bodies[0], id: 'sun' }] };
for (const partialOrbit of [{ a: 1 }, { e: 0 }]) {
  assert.throws(
    () => addBody(orbitalState, { name: 'Teste', mass: 1, radius: 1, ...partialOrbit }),
    /semieixo e excentricidade/,
  );
  assert.equal(orbitalState.bodies.length, 1);
}

const Simulation = createSimulation({
  initialState: () => ({ bodies, time: 0 }),
  interstellar: { fresh: () => ({}) },
  nowMilliseconds: () => 42,
});
const first = new Simulation();
const second = new Simulation();
first.state.bodies[0].position[0] = 5;
assert.equal(second.state.bodies[0].position[0], 0);
assert.equal(first.last, 42);
const screen = createApplicationState();
screen.sceneState.trails.set('a', []);
assert.equal(createApplicationState().sceneState.trails.size, 0);
const lab = createLabState();
lab.labSession.undo.push('experiment');
assert.equal(createLabState().labSession.undo.length, 0);
console.log(
  'Modules OK: dependency direction, physics without a browser and isolated simulation, view and laboratory state.',
);
