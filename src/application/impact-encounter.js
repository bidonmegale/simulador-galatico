import { mapVector } from '../core/math/vectors.js';
import {
  KM_PER_AU as AU,
  kmPerSecondToAuPerDay,
  degreesToRadians,
  SECONDS_PER_DAY,
  SOLAR_MASS_KG,
} from '../core/physics/units.js';
// Paired, isolated two-body encounters. The angle is specified at first contact.

/** @type {import('../types/simulation').Vector3} */
const normal = [0.6, 0.8, 0];
const tangent = [0.64, -0.48, 0.6];
const copy = (value) => JSON.parse(JSON.stringify(value));
/** @param {() => InstanceType<ReturnType<typeof import('./simulation.js').createSimulation>>} createSimulation */
export function simulateEncounter(createSimulation, planetary, degrees) {
  const sim = createSimulation();
  const target = sim.state.bodies.find((b) => b.name === (planetary ? 'Terra' : 'Lua'));
  /** @type {import('../types/simulation').CelestialBody} */
  const projectile = planetary
    ? sim.state.bodies.find((b) => b.name === 'Lua')
    : {
        id: 'sample-rock',
        name: 'Meteoro rochoso',
        kind: 'asteroid',
        position: [0, 0, 0],
        velocity: [0, 0, 0],
        radius: 5,
        mass: (((4 * Math.PI) / 3) * 5000 ** 3 * 3000) / SOLAR_MASS_KG,
        color: '#c4b7a8',
      };
  for (const body of [target, projectile]) {
    delete body.kepler;
    delete body.catalog;
    delete body.parent;
  }
  target.id = 'comparison-' + (planetary ? 'earth-' : 'moon-') + degrees;
  target.position = [0, 0, 0];
  target.velocity = [0, 0, 0];
  const speed = kmPerSecondToAuPerDay(planetary ? 12 : 20);
  const angle = degreesToRadians(degrees);
  projectile.position = mapVector(normal, (v) => (v * (target.radius + projectile.radius)) / AU);
  projectile.velocity = mapVector(
    normal,
    (n, k) => speed * (-n * Math.cos(angle) + tangent[k] * Math.sin(angle)),
  );
  projectile.parent = target.id;
  sim.state.bodies = [target, projectile];
  sim.state.time = 0;
  const before = copy(target);
  const source = copy(projectile);
  // Integrate outward from contact with reversed velocities to sample both
  // approach paths with identical contact point, speed and gravitational model.
  sim.state.collisions = false;
  projectile.velocity = source.velocity.map((v) => -v);
  const path = [];
  const interval = (planetary ? 440 : 24) / SECONDS_PER_DAY / 32;
  for (let i = 0; i <= 32; i++) {
    path.push(projectile.position.map((v, k) => ((v - target.position[k]) * AU) / before.radius));
    if (i < 32) sim.advance(interval);
  }
  sim.state.bodies = [copy(before), copy(source)];
  sim.state.time = 0;
  sim.state.collisions = true;
  sim.advance(1e-7);
  const after = sim.state.bodies[0];
  const event = sim.state.events[0];
  return { before, after, source, event, path, stepSeconds: interval * SECONDS_PER_DAY };
}
