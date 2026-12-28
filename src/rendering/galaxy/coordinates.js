import { colors, stellarColor } from '../../domain/stars/color.js';
import {
  LIGHT_YEARS_PER_PARSEC as PC_LY,
  GRAVITATIONAL_CONSTANT_SI,
  SOLAR_MASS_KG,
} from '../../core/physics/units.js';
const TAU = Math.PI * 2;
const SOLAR_TURN_DAYS = 900;
// ICRS -> Galactic rotation from the Hipparcos definition (Perryman & ESA 1997).
const EQUATORIAL_TO_GALACTIC = [
  [-0.0548755604162154, -0.873437090234885, -0.483835015548713],
  [0.494109427875584, -0.444829629960011, 0.746982244497219],
  [-0.867666149019005, -0.198076373431202, 0.455983776175067],
];
const CENTRAL_BLACK_HOLE = Object.freeze({
  id: 'sagittarius-a-star',
  name: 'Sagittarius A*',
  color: '#ffb653',
  kind: 'black_hole',
  catalog: false,
  position: Object.freeze([0, 0, 0]),
  mass_solar: 4e6,
  schwarzschild_radius_km:
    (2 * GRAVITATIONAL_CONSTANT_SI * 4e6 * SOLAR_MASS_KG) / 299792458 ** 2 / 1000,
  source_url:
    'https://eventhorizontelescope.org/publications/first-sagittarius-event-horizon-telescope-results-i-shadow-supermassive-black-hole',
  aliases: ['Sagitário A*', 'Sgr A*', 'buraco negro', 'centro galáctico', 'horizonte de eventos'],
});
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function randomSeed(seed) {
  let n = seed >>> 0;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}
const rotationRate = (r) =>
  Math.sqrt(0.55 * 0.55 + 0.075 * 0.075) / Math.sqrt(r * r + 0.075 * 0.075);
const rotate = (p, a) => [
  p[0] * Math.cos(a) - p[1] * Math.sin(a),
  p[0] * Math.sin(a) + p[1] * Math.cos(a),
  p[2],
];
function toGalactic(p) {
  return EQUATORIAL_TO_GALACTIC.map((row) => row.reduce((sum, n, k) => sum + n * p[k], 0));
}
export {
  colors,
  stellarColor,
  toGalactic,
  TAU,
  clamp,
  rotate,
  SOLAR_TURN_DAYS,
  rotationRate,
  randomSeed,
  CENTRAL_BLACK_HOLE,
  PC_LY,
};
