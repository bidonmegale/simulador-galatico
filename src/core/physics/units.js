// Orbital state uses AU, days and solar masses. Body radii stay in km.
// See docs/tecnica/unidades.md for reference values and compatibility rounding.
export const G = 0.0002959122082855911; // AU³ / (solar mass × day²)
export const EARTH_MASS_IN_SOLAR_MASSES = 3.0034896e-6;
export const KM_PER_AU = 149597870.7;
export const METERS_PER_AU = KM_PER_AU * 1000;
export const SECONDS_PER_DAY = 86400;
export const MILLISECONDS_PER_DAY = SECONDS_PER_DAY * 1000;
export const DAYS_PER_JULIAN_YEAR = 365.25;
// A um bilhão de anos, dois instantes consecutivos em Float64 distam cerca de 5 s.
export const MAX_SCENARIO_DAYS = 1_000_000_000 * DAYS_PER_JULIAN_YEAR;
export const LIGHT_YEARS_PER_PARSEC = 3.26156;
export const LIGHT_KM_PER_SECOND = 299792.458;

export const EARTH_RADIUS_KM = 6371;
export const SOLAR_RADIUS_KM = 695700;
export const SOLAR_MASS_KG = 1.98847e30;
export const SOLAR_LUMINOSITY_W = 3.828e26;
export const GRAVITATIONAL_CONSTANT_SI = 6.6743e-11; // m³ / (kg × s²)
export const STEFAN_BOLTZMANN_SI = 5.670374419e-8; // W / (m² × K⁴)

// Keep multiplication before division to preserve existing trajectories.
/** @param {number} kmPerSecond */
export function kmPerSecondToAuPerDay(kmPerSecond) {
  return (kmPerSecond * SECONDS_PER_DAY) / KM_PER_AU;
}

/** @param {number} auPerDay */
export function auPerDayToKmPerSecond(auPerDay) {
  return (auPerDay * KM_PER_AU) / SECONDS_PER_DAY;
}

/** @param {number} degrees */
export function degreesToRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

/** @param {number} radians */
export function radiansToDegrees(radians) {
  return (radians * 180) / Math.PI;
}

// Kinetic energy in joules requires m/s, including returning ejecta.
/** @param {number} auPerDay */
export function auPerDayToMetersPerSecond(auPerDay) {
  return (auPerDay * METERS_PER_AU) / SECONDS_PER_DAY;
}
