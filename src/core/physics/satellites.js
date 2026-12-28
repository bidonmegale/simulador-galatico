import { mapVector } from '../math/vectors.js';
import { G, DAYS_PER_JULIAN_YEAR } from './units.js';
// Playback uses the same instantaneous orbit on its own display copy.
// For impact moons the accumulated angle includes tidal recession.
/** @param {import('../../types/simulation').CelestialBody} body
 * @param {import('../../types/simulation').PhysicalBody} parent
 * @param {number} time */
export function placeSatellite(body, parent, time) {
  const orbit = body.kepler;
  if (!orbit) throw new Error('Satélite sem elementos orbitais.');
  let phase = orbit.mean + (2 * Math.PI * time) / orbit.period;
  const origin = body.impact_origin;
  if (origin?.birth_a) {
    const age = Math.max(0, time - origin.formed);
    // Constant-Q tidal approximation: a^(13/2) grows linearly with time.
    const tau = DAYS_PER_JULIAN_YEAR * 5000;
    const log = Math.log1p(age / tau);
    const birthPeriod = 2 * Math.PI * Math.sqrt(origin.birth_a ** 3 / (G * parent.mass));
    phase =
      orbit.mean +
      ((2 * Math.PI) / birthPeriod) * (origin.formed + tau * 1.3 * Math.expm1(log / 1.3));
    orbit.a = origin.birth_a * Math.exp((2 * log) / 13);
    orbit.period = birthPeriod * Math.exp((3 * log) / 13);
  }
  const mean = ((phase % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  let eccentric = orbit.e < 0.8 ? mean : Math.PI;
  for (let i = 0; i < 30; i++) {
    const correction =
      (eccentric - orbit.e * Math.sin(eccentric) - mean) / (1 - orbit.e * Math.cos(eccentric));
    eccentric -= correction;
    if (Math.abs(correction) < 1e-13) break;
  }
  const x = orbit.a * (Math.cos(eccentric) - orbit.e);
  const y = orbit.a * Math.sqrt(1 - orbit.e * orbit.e) * Math.sin(eccentric);
  const n = (2 * Math.PI) / orbit.period;
  const vx = (-orbit.a * n * Math.sin(eccentric)) / (1 - orbit.e * Math.cos(eccentric));
  const vy =
    (orbit.a * n * Math.sqrt(1 - orbit.e * orbit.e) * Math.cos(eccentric)) /
    (1 - orbit.e * Math.cos(eccentric));
  body.position = mapVector(orbit.u, (u, k) => parent.position[k] + x * u + y * orbit.v[k]);
  body.velocity = mapVector(orbit.u, (u, k) => parent.velocity[k] + vx * u + vy * orbit.v[k]);
}
