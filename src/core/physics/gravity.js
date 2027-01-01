/** @import { PhysicalBody, Vector3 } from '../../types/simulation' */
import { G, KM_PER_AU } from './units.js';
/** @param {readonly PhysicalBody[]} allBodies */
export function totalEnergy(allBodies) {
  const bodies = allBodies.filter((body) => !body.catalog);
  let energy = 0;
  for (let i = 0; i < bodies.length; i++) {
    const firstBody = bodies[i];
    energy +=
      0.5 *
      firstBody.mass *
      firstBody.velocity.reduce((sum, component) => sum + component * component, 0);
    for (let j = i + 1; j < bodies.length; j++) {
      const secondBody = bodies[j];
      const distance = Math.hypot(
        ...firstBody.position.map((component, axis) => component - secondBody.position[axis]),
      );
      if (distance > 1e-12) energy -= (G * firstBody.mass * secondBody.mass) / distance;
    }
  }
  return energy;
}

/** @param {readonly PhysicalBody[]} allBodies
 * @param {readonly PhysicalBody[]} [binary] Par cuja atração mútua já é integrada por Kepler. */
export function accelerationsFor(allBodies, binary) {
  const bodies = allBodies.filter((body) => !body.catalog);
  /** @type {Vector3[]} */
  const accelerations = bodies.map(() => [0, 0, 0]);
  for (let i = 0; i < bodies.length; i++)
    for (let j = i + 1; j < bodies.length; j++) {
      const firstBody = bodies[i];
      const secondBody = bodies[j];
      if (binary && firstBody === binary[0] && secondBody === binary[1]) continue;
      const displacement = secondBody.position.map(
        (component, axis) => component - firstBody.position[axis],
      );
      // Limit acceleration when bodies overlap during a collision.
      const minimumDistance = Math.max(
        ((firstBody.radius + secondBody.radius) / KM_PER_AU) * 0.1,
        1e-9,
      );
      const distanceSquared = Math.max(
        displacement.reduce((sum, component) => sum + component * component, 0),
        minimumDistance * minimumDistance,
      );
      const gravityFactor = G / (distanceSquared * Math.sqrt(distanceSquared));
      for (let axis = 0; axis < 3; axis++) {
        accelerations[i][axis] += gravityFactor * secondBody.mass * displacement[axis];
        accelerations[j][axis] -= gravityFactor * firstBody.mass * displacement[axis];
      }
    }
  return accelerations;
}
