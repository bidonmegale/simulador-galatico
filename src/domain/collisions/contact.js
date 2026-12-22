import { G, KM_PER_AU as AU } from '../../core/physics/units.js';
const tideSettings = { rigidity: 1, maxStretch: 0.34, startRadii: 3 };
// Near/far differential acceleration in units of the world's own surface gravity.
function tideStress(body, other, separation, settings = tideSettings) {
  const radius = body.radius;
  const contact = radius + other.radius;
  const onset = settings.startRadii * Math.max(radius, other.radius);
  if (!(body.mass > 0 && other.mass > 0 && separation > contact && separation < onset)) return 0;
  const gradient =
    ((other.mass / body.mass) * 4 * (radius / separation) ** 3) /
    (1 - (radius / separation) ** 2) ** 2;
  const approachFraction = Math.min(1, (onset - separation) / (0.25 * (onset - contact)));
  return (
    (approachFraction * approachFraction * (3 - 2 * approachFraction) * gradient) /
    (Math.max(0.001, settings.rigidity) + gradient)
  );
}
// Bounded visual exposure. The response time is tuned for the game's close encounters.
function heatAfterTide(heat, stress, seconds) {
  // Opening vents takes time even when the companion pulls very strongly.
  const rate = stress / (24 + 200 * stress);
  return heat + (1 - heat) * -Math.expm1(-seconds * rate);
}
// Solve |relativePosition + t * relativeDisplacement|² = radius².
// The smaller root gives the first contact within this time step (0 ≤ t ≤ 1).
/** @param {number[]} firstStart
 * @param {number[]} firstEnd
 * @param {number[]} secondStart
 * @param {number[]} secondEnd
 * @param {number} radius
 * @returns {number|null} */
function contact(firstStart, firstEnd, secondStart, secondEnd, radius) {
  const relativePosition = firstStart.map((x, k) => x - secondStart[k]);
  const relativeDisplacement = firstEnd.map(
    (x, k) => x - firstStart[k] - (secondEnd[k] - secondStart[k]),
  );
  const distanceSquaredMinusRadiusSquared =
    relativePosition.reduce((s, x) => s + x * x, 0) - radius * radius;
  if (distanceSquaredMinusRadiusSquared <= 0) return 0;
  const motionSquared = relativeDisplacement.reduce((s, x) => s + x * x, 0);
  const linearCoefficient =
    2 * relativePosition.reduce((s, x, k) => s + x * relativeDisplacement[k], 0);
  const discriminant =
    linearCoefficient * linearCoefficient - 4 * motionSquared * distanceSquaredMinusRadiusSquared;
  if (motionSquared <= 1e-40 || linearCoefficient >= 0 || discriminant < 0) return null;
  const denominator = -linearCoefficient + Math.sqrt(discriminant);
  const contactFraction = denominator
    ? (2 * distanceSquaredMinusRadiusSquared) / denominator
    : null;
  return contactFraction !== null && contactFraction >= 0 && contactFraction <= 1
    ? contactFraction
    : null;
}

const SOLAR = 1.98847e30;
// Fluid Roche distance in AU, expressed directly in terms of primary mass.
const silicateDensity = 3300;
function rocheDistance(host) {
  return (
    (2.44 * Math.cbrt((3 * host.mass * SOLAR) / (4 * Math.PI * silicateDensity))) / (1000 * AU)
  );
}
// Unit incoming velocity projected into the contact plane. Its magnitude is sin(incidence).
function downrange(normal, velocity) {
  const speed = Math.hypot(...velocity);
  if (!speed) return [0, 0, 0];
  const radial = normal.reduce((sum, n, k) => sum + n * velocity[k], 0);
  return velocity.map((v, k) => (v - radial * normal[k]) / speed);
}

export {
  AU,
  G,
  rocheDistance,
  tideSettings,
  tideStress,
  heatAfterTide,
  contact,
  downrange,
  SOLAR,
  silicateDensity,
};
