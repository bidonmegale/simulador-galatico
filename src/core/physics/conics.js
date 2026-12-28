/** @import {Vector3} from '../../types/simulation' */
/** @typedef {{position: Vector3, velocity: Vector3, solarDistance?: {a:number,e:number}}} OrbitStep */
import { dot, cross, mapVector } from '../math/vectors.js';
/**
 * @typedef {object} ConicOrbit
 * @property {Vector3} position UA
 * @property {number} gravitationalParameter UA³/dia²
 * @property {number} inverseSemiMajorAxis 1/UA
 * @property {number} eccentricity
 * @property {Vector3} periapsisAxis
 * @property {Vector3} transverseAxis
 */

/** @param {ConicOrbit} orbit
 * @param {number} days */
function advanceEllipse(
  {
    position,
    gravitationalParameter,
    inverseSemiMajorAxis,
    eccentricity,
    periapsisAxis,
    transverseAxis,
  },
  days,
) {
  const semiMajorAxis = 1 / inverseSemiMajorAxis;
  const minorAxisRatio = Math.sqrt(1 - eccentricity * eccentricity);
  const meanMotion = Math.sqrt(
    gravitationalParameter / (semiMajorAxis * semiMajorAxis * semiMajorAxis),
  );
  const initialAnomaly = Math.atan2(
    dot(position, transverseAxis) / (semiMajorAxis * minorAxisRatio),
    dot(position, periapsisAxis) / semiMajorAxis + eccentricity,
  );
  const meanAnomaly =
    (((initialAnomaly - eccentricity * Math.sin(initialAnomaly) + meanMotion * days) %
      (2 * Math.PI)) +
      2 * Math.PI) %
    (2 * Math.PI);
  let eccentricAnomaly = eccentricity < 0.8 ? meanAnomaly : Math.PI;

  // Solve Kepler’s equation with Newton iterations.
  for (let iteration = 0; iteration < 40; iteration++) {
    const step =
      (eccentricAnomaly - eccentricity * Math.sin(eccentricAnomaly) - meanAnomaly) /
      (1 - eccentricity * Math.cos(eccentricAnomaly));
    eccentricAnomaly -= step;
    if (Math.abs(step) < 1e-13) break;
  }
  const anomalyRate = meanMotion / (1 - eccentricity * Math.cos(eccentricAnomaly));
  const x = semiMajorAxis * (Math.cos(eccentricAnomaly) - eccentricity);
  const y = semiMajorAxis * minorAxisRatio * Math.sin(eccentricAnomaly);
  const vx = -semiMajorAxis * Math.sin(eccentricAnomaly) * anomalyRate;
  const vy = semiMajorAxis * minorAxisRatio * Math.cos(eccentricAnomaly) * anomalyRate;
  return { x, y, vx, vy };
}

/** @param {ConicOrbit} orbit
 * @param {number} days */
function advanceHyperbola(
  { position, gravitationalParameter, inverseSemiMajorAxis, eccentricity, transverseAxis },
  days,
) {
  const semiMajorAxis = -1 / inverseSemiMajorAxis;
  const minorAxisRatio = Math.sqrt(eccentricity * eccentricity - 1);
  const meanMotion = Math.sqrt(
    gravitationalParameter / (semiMajorAxis * semiMajorAxis * semiMajorAxis),
  );
  const initialAnomaly = Math.asinh(
    dot(position, transverseAxis) / (semiMajorAxis * minorAxisRatio),
  );
  const meanAnomaly = eccentricity * Math.sinh(initialAnomaly) - initialAnomaly + meanMotion * days;
  let hyperbolicAnomaly = Math.asinh(meanAnomaly / eccentricity);

  // Solve Kepler’s equation with Newton iterations.
  for (let iteration = 0; iteration < 50; iteration++) {
    const step =
      (eccentricity * Math.sinh(hyperbolicAnomaly) - hyperbolicAnomaly - meanAnomaly) /
      (eccentricity * Math.cosh(hyperbolicAnomaly) - 1);
    hyperbolicAnomaly -= Math.max(-1, Math.min(1, step));
    if (Math.abs(step) < 1e-13) break;
  }
  const anomalyRate = meanMotion / (eccentricity * Math.cosh(hyperbolicAnomaly) - 1);
  const x = semiMajorAxis * (eccentricity - Math.cosh(hyperbolicAnomaly));
  const y = semiMajorAxis * minorAxisRatio * Math.sinh(hyperbolicAnomaly);
  const vx = -semiMajorAxis * Math.sinh(hyperbolicAnomaly) * anomalyRate;
  const vy = semiMajorAxis * minorAxisRatio * Math.cosh(hyperbolicAnomaly) * anomalyRate;
  return { x, y, vx, vy };
}

/** @param {Vector3} position
 * @param {Vector3} velocity
 * @param {number} gravitationalParameter */
function instantaneousOrbit(position, velocity, gravitationalParameter) {
  const distance = Math.hypot(...position);
  const speedSquared = dot(velocity, velocity);
  const angularMomentum = cross(position, velocity);
  const angularMomentumMagnitude = Math.hypot(...angularMomentum);
  if (gravitationalParameter <= 0 || distance < 1e-12 || angularMomentumMagnitude < 1e-14)
    return null;
  const eccentricityVector = mapVector(
    cross(velocity, angularMomentum),
    (component, axis) => component / gravitationalParameter - position[axis] / distance,
  );
  const eccentricity = Math.hypot(...eccentricityVector);
  const inverseSemiMajorAxis = 2 / distance - speedSquared / gravitationalParameter;
  if (Math.abs(inverseSemiMajorAxis) < 1e-12 || Math.abs(eccentricity - 1) < 1e-9) return null;
  // The first axis points to periapsis. Circular orbits use the current radius.
  const periapsisAxis =
    eccentricity > 1e-9
      ? mapVector(eccentricityVector, (component) => component / eccentricity)
      : mapVector(position, (component) => component / distance);
  const normal = mapVector(angularMomentum, (component) => component / angularMomentumMagnitude);
  const transverseAxis = cross(normal, periapsisAxis);

  return {
    position,
    gravitationalParameter,
    inverseSemiMajorAxis,
    eccentricity,
    periapsisAxis,
    transverseAxis,
  };
}

/** Convert a bound trajectory to the catalogue's mean anomaly at day zero.
 * @param {Vector3} position
 * @param {Vector3} velocity
 * @param {number} gravitationalParameter
 * @param {number} time */
export function catalogOrbit(position, velocity, gravitationalParameter, time) {
  const orbit = instantaneousOrbit(position, velocity, gravitationalParameter);
  if (!orbit || orbit.inverseSemiMajorAxis <= 0 || orbit.eccentricity >= 0.999) return null;
  const { eccentricity: e, periapsisAxis: u, transverseAxis: v } = orbit;
  const a = 1 / orbit.inverseSemiMajorAxis;
  const period = 2 * Math.PI * Math.sqrt(a ** 3 / gravitationalParameter);
  // Keep the elements within the bounds accepted by scenario files.
  if (a < 1e-10 || a > 100 || period < 0.001 || period > 1e8) return null;
  const anomaly = Math.atan2(
    dot(position, v) / (a * Math.sqrt(1 - e * e)),
    dot(position, u) / a + e,
  );
  const mean = anomaly - e * Math.sin(anomaly) - 2 * Math.PI * ((time % period) / period);
  return { a, e, period, mean, u, v };
}

// Long jumps and debris trajectories use two-body motion. Regular steps use Verlet.
/** @param {Vector3} position Posição relativa em UA.
 * @param {Vector3} velocity Velocidade relativa em UA por dia.
 * @param {number} gravitationalParameter Parâmetro gravitacional em UA³ por dia².
 * @param {number} days
 * @returns {OrbitStep} */
function driftConic(position, velocity, gravitationalParameter, days) {
  /** @returns {OrbitStep} */
  const linearMotion = () => ({
    position: mapVector(position, (component, axis) => component + velocity[axis] * days),
    velocity: [...velocity],
  });
  const orbit = instantaneousOrbit(position, velocity, gravitationalParameter);
  if (!orbit) return linearMotion();
  const { inverseSemiMajorAxis, eccentricity, periapsisAxis, transverseAxis } = orbit;
  let orbitalState;
  if (inverseSemiMajorAxis > 0 && eccentricity < 1) {
    orbitalState = advanceEllipse(orbit, days);
  } else if (inverseSemiMajorAxis < 0 && eccentricity > 1) {
    orbitalState = advanceHyperbola(orbit, days);
  } else return linearMotion();

  // Project the in-plane solution back into the original 3D frame.
  const { x, y, vx, vy } = orbitalState;
  /** @type {OrbitStep} */
  const result = {
    position: mapVector(
      periapsisAxis,
      (component, axis) => x * component + y * transverseAxis[axis],
    ),
    velocity: mapVector(
      periapsisAxis,
      (component, axis) => vx * component + vy * transverseAxis[axis],
    ),
  };
  if (![...result.position, ...result.velocity].every(Number.isFinite))
    throw new Error('Não foi possível calcular este salto orbital.');
  if (inverseSemiMajorAxis > 0 && eccentricity < 1)
    result.solarDistance = { a: 1 / inverseSemiMajorAxis, e: eccentricity };
  return result;
}

export { driftConic };
