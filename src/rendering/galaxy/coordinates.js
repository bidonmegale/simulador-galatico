const TAU = Math.PI * 2;
const SOLAR_TURN_DAYS = 900;
const PC_LY = 3.26156;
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
  schwarzschild_radius_km: (2 * 6.6743e-11 * 4e6 * 1.98847e30) / 299792458 ** 2 / 1000,
  source_url:
    'https://eventhorizontelescope.org/publications/first-sagittarius-event-horizon-telescope-results-i-shadow-supermassive-black-hole',
  aliases: ['Sagitário A*', 'Sgr A*', 'buraco negro', 'centro galáctico', 'horizonte de eventos'],
});
const colors = {
  O: '#a6c8ff',
  B: '#bfd8ff',
  A: '#e5edff',
  F: '#fff0ce',
  G: '#ffdf9d',
  K: '#ffc18b',
  M: '#f49c82',
};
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
// Use the recorded class first. For an unclassified host, interpolate
// only its display color from the relative temperature; keep its label.
function stellarColor(spectral, luminosity, radius, fallback) {
  if (colors[spectral]) return colors[spectral];
  if (!(luminosity > 0 && radius > 0)) return fallback;
  const temperatureRatio = (luminosity / (radius * radius)) ** 0.25;
  /** @type {Array<[number,string]>} */
  const stops = [
    [0.45, '#f47a59'],
    [0.65, colors.M],
    [0.83, colors.K],
    [1, colors.G],
    [1.15, colors.F],
    [1.38, colors.A],
    [1.8, colors.B],
    [3, colors.O],
  ];
  for (let i = 1; i < stops.length; i++) {
    const [end, b] = stops[i];
    const [start, a] = stops[i - 1];
    if (temperatureRatio > end) continue;
    const f = clamp((temperatureRatio - start) / (end - start), 0, 1);
    return (
      '#' +
      [1, 3, 5]
        .map((k) =>
          Math.round(
            parseInt(a.slice(k, k + 2), 16) * (1 - f) + parseInt(b.slice(k, k + 2), 16) * f,
          )
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')
    );
  }
  return colors.O;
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
