// Legacy names used by the SI calculations in the planetary models.
export {
  DAYS_PER_JULIAN_YEAR as YEAR_DAYS,
  METERS_PER_AU as AU,
  SOLAR_MASS_KG as MSUN,
  STEFAN_BOLTZMANN_SI as SIGMA,
  GRAVITATIONAL_CONSTANT_SI as G,
} from '../../core/physics/units.js';

// The lab and saved scenarios share the same cooling time bounds.
import { DAYS_PER_JULIAN_YEAR } from '../../core/physics/units.js';
export const MIN_COOLING_DAYS = DAYS_PER_JULIAN_YEAR;
export const MAX_COOLING_DAYS = DAYS_PER_JULIAN_YEAR * 1e7;

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const clone = (x) => JSON.parse(JSON.stringify(x));
function finite(v, label, min, max) {
  const n = Number(v);
  if (v === null || v === '' || typeof v === 'boolean' || !Number.isFinite(n) || n < min || n > max)
    throw new Error(`${label}: informe um valor entre ${min} e ${max}.`);
  return n;
}

export { clamp, finite, clone };
