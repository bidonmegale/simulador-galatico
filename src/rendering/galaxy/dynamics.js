import { degreesToRadians } from '../../core/physics/units.js';
import {
  clamp,
  TAU,
  rotate,
  SOLAR_TURN_DAYS,
  rotationRate,
  randomSeed,
  colors,
} from './coordinates.js';

// Prescribed density-wave kinematics, not self-consistent N-body gravity.
// A logarithmic potential supplies finite circular and epicyclic frequencies.
const SPIRAL_MODEL = Object.freeze({
  arms: 4,
  pitch_degrees: 15,
  pattern_rate: 0.7,
  core_pc: 1125,
  solar_radius_pc: 8200,
  strength: 0.82,
  vertical_flattening: 0.85,
});
const smooth = (a, b, x) => {
  const u = clamp((x - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};
const wrap = (angle) => ((angle % TAU) + TAU) % TAU;
function orbitFrequencies(radius) {
  const { core_pc: core, solar_radius_pc: sun, vertical_flattening: q } = SPIRAL_MODEL;
  const radiusSquared = radius * radius;
  const coreSquared = core * core;
  const omega = Math.sqrt(sun * sun + coreSquared) / Math.sqrt(radiusSquared + coreSquared);
  return {
    omega,
    kappa:
      omega * Math.sqrt((2 * (radiusSquared + 2 * coreSquared)) / (radiusSquared + coreSquared)),
    nu: omega / q,
  };
}
function spiralPhase(radius) {
  return (
    -Math.log(Math.max(100, radius) / 2200) / Math.tan(degreesToRadians(SPIRAL_MODEL.pitch_degrees))
  );
}
function armStrength(radius) {
  return (
    SPIRAL_MODEL.strength * smooth(1400, 3000, radius) * (1 - 0.35 * smooth(10000, 15000, radius))
  );
}
const orbitConstants = new WeakMap();
function modelPosition(star, days) {
  const orbit = star.orbit;
  if (!orbit)
    return rotate(
      star.position,
      wrap(
        ((TAU * days) / SOLAR_TURN_DAYS) *
          rotationRate(Math.hypot(...star.position.slice(0, 2)) / 15000),
      ),
    );
  let constants = orbitConstants.get(orbit);
  if (!constants || constants.radius !== orbit.radius) {
    constants = {
      ...orbitFrequencies(orbit.radius),
      radius: orbit.radius,
      strength: armStrength(orbit.radius),
      spiral: spiralPhase(orbit.radius),
    };
    orbitConstants.set(orbit, constants);
  }
  const time = (TAU * days) / SOLAR_TURN_DAYS;
  const { omega, kappa, nu } = constants;
  const pattern = SPIRAL_MODEL.pattern_rate;
  const radial = orbit.radial_eccentricity * Math.cos(wrap(orbit.radial_phase + kappa * time));
  const radius = orbit.radius * (1 + radial);
  let angle;
  if (orbit.population === 'bulge') angle = wrap(orbit.phase + omega * time);
  else {
    const phase = wrap(orbit.phase + (omega - pattern) * time);
    const strength = constants.strength;
    // d(theta)/d(phase)=1-A*cos(m*phase)>0: stars crowd into arms and flow out
    // continuously. The phase map preserves particle IDs and never resets orbits.
    angle = wrap(
      pattern * time +
        constants.spiral +
        phase -
        (strength / SPIRAL_MODEL.arms) * Math.sin(SPIRAL_MODEL.arms * phase),
    );
  }
  angle -=
    ((2 * omega) / kappa) *
    orbit.radial_eccentricity *
    Math.sin(wrap(orbit.radial_phase + kappa * time));
  return [
    radius * Math.cos(angle),
    radius * Math.sin(angle),
    orbit.vertical_amplitude * Math.cos(wrap(orbit.vertical_phase + nu * time)),
  ];
}
function generateStars(count = 6500) {
  const random = randomSeed(735182);
  const normal = () => random() + random() + random() + random() + random() + random() - 3;
  const result = [];
  for (let i = 0; i < count; i++) {
    const bulge = i % 7 === 0;
    const r = bulge
      ? Math.max(40, Math.abs(normal()) * 1600)
      : 700 + Math.sqrt(-Math.log(1 - random() * 0.98)) * 6100;
    const orbit = {
      population: bulge ? 'bulge' : 'disk',
      radius: r,
      phase: random() * TAU,
      radial_phase: random() * TAU,
      radial_eccentricity: bulge ? 0.04 : 0.005 + random() * 0.02,
      vertical_amplitude: Math.abs(normal()) * (bulge ? 700 : 110),
      vertical_phase: random() * TAU,
    };
    const spectral = bulge ? 'K' : ['B', 'A', 'F', 'G', 'K', 'M'][Math.floor(random() * 6)];
    const star = {
      id: 'galactic-model-' + i,
      name: 'Estrela ilustrativa ' + (i + 1),
      kind: 'star',
      catalog: false,
      orbit,
      color: colors[spectral],
      spectral_class: spectral,
      brightness: 0.35 + random() * 0.65,
    };
    star.position = modelPosition(star, 0);
    result.push(star);
  }
  return result;
}
// Cast a ray in the density-wave frame. Distances in this pass are in kpc.
// The same camera basis projects the 3D stars and the luminous disk.
// Only rasterize the far wall of a loose enclosing ellipsoid. This bounds
// the expensive gas shader even when seen edge-on or from inside the disk.

export {
  generateStars,
  wrap,
  modelPosition,
  smooth,
  SPIRAL_MODEL,
  spiralPhase,
  orbitFrequencies,
  armStrength,
};
