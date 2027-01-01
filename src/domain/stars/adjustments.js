import { photosphereLuminosity } from './model.js';

// Interpolação logarítmica entre dois tipos vizinhos, reversível em cada grandeza.
function interpolate(points, input, value, output) {
  const upper = points.findIndex((point) => point[input] >= value);
  if (upper < 0) return points.at(-1)[output];
  if (upper === 0) return points[0][output];
  const before = points[upper - 1];
  const after = points[upper];
  const fraction = Math.log(value / before[input]) / Math.log(after[input] / before[input]);
  return before[output] * (after[output] / before[output]) ** fraction;
}

export function stellarAdjustments(reference, sequence) {
  // Inclua a estrela atual sem saltos e descarte vizinhas que inverteriam uma barra.
  // Uma gigante pode ter raio maior que o de toda a sequência principal.
  const points = [reference];
  for (const [mass, radius, temperature] of sequence) {
    const smaller =
      mass < reference.mass && radius < reference.radius && temperature < reference.temperature;
    const larger =
      mass > reference.mass && radius > reference.radius && temperature > reference.temperature;
    if (smaller || larger)
      points.push({
        mass,
        radius,
        temperature,
        luminosity: photosphereLuminosity(radius, temperature),
      });
  }
  if (points.length < 2 || !(reference.luminosity > 0)) return null;
  points.sort((a, b) => a.mass - b.mass);
  // Margens de jogabilidade em torno da curva, sem pretensão de limites físicos.
  const radiusFactor = 1.6;
  const temperatureFactor = 1.25;
  const factors = {
    radius: radiusFactor,
    temperature: temperatureFactor,
    luminosity: radiusFactor ** 2 * temperatureFactor ** 4,
  };
  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }
  function adjust(key, value, current) {
    // Desloque a massa só até a borda da faixa compatível com o pedido.
    const mass =
      key === 'mass'
        ? value
        : clamp(
            current.mass,
            interpolate(points, key, value / factors[key], 'mass'),
            interpolate(points, key, value * factors[key], 'mass'),
          );
    const typicalRadius = interpolate(points, 'mass', mass, 'radius');
    const typicalTemperature = interpolate(points, 'mass', mass, 'temperature');
    const minTemperature = typicalTemperature / temperatureFactor;
    const maxTemperature = typicalTemperature * temperatureFactor;
    let minRadius = typicalRadius / radiusFactor;
    let maxRadius = typicalRadius * radiusFactor;
    if (key === 'luminosity') {
      // Mantenha o raio se a temperatura sozinha puder fornecer a luz pedida.
      minRadius = Math.max(minRadius, Math.sqrt(value / photosphereLuminosity(1, maxTemperature)));
      maxRadius = Math.min(maxRadius, Math.sqrt(value / photosphereLuminosity(1, minTemperature)));
    }
    const radius = key === 'radius' ? value : clamp(current.radius, minRadius, maxRadius);
    let temperature = clamp(current.temperature, minTemperature, maxTemperature);
    if (key === 'temperature') temperature = value;
    if (key === 'luminosity')
      temperature =
        typicalTemperature * (value / photosphereLuminosity(radius, typicalTemperature)) ** 0.25;
    return { mass, radius, temperature };
  }
  return {
    min: (key) => Math.log10(points[0][key]),
    max: (key) => Math.log10(points.at(-1)[key]),
    adjust,
  };
}
