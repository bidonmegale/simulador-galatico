/** @type {Record<string,string>} */
const colors = {
  O: '#a6c8ff',
  B: '#bfd8ff',
  A: '#e5edff',
  F: '#fff0ce',
  G: '#ffdf9d',
  K: '#ffc18b',
  M: '#f49c82',
};
// Use the recorded class first. For an unclassified host, interpolate
// only its display color from the relative temperature; keep its label.
/** @param {string} spectral
 * @param {number} luminosity
 * @param {number} radius
 * @param {string} fallback */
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
    const f = Math.max(0, Math.min(1, (temperatureRatio - start) / (end - start)));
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

export { colors, stellarColor };
