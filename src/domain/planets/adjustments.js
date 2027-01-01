import { EARTH_RADIUS_KM } from '../../core/physics/units.js';
// Margem de jogo para corpos comuns. A densidade relativa à Terra varia
// com massa / raio³. Só deslocamos a outra barra ao sair dessa faixa.
export function adjustBodySize(key, value, start, limits) {
  const clamp = (number, low, high) => Math.max(low, Math.min(high, number));
  const margin = 16;
  if (key === 'radius') {
    if (start.mass === 0) return { mass: 0 };
    const volume = (value / EARTH_RADIUS_KM) ** 3;
    return {
      mass: clamp(
        clamp(start.mass, volume / margin, volume * margin),
        limits.minMass,
        limits.maxMass,
      ),
    };
  }
  if (value === 0) return { radius: start.radius };
  const radius = EARTH_RADIUS_KM * Math.cbrt(value);
  const factor = Math.cbrt(margin);
  return {
    radius: clamp(clamp(start.radius, radius / factor, radius * factor), 0.001, limits.maxRadius),
  };
}

export function adjustComposition(key, value, start) {
  const [first, second] = Object.keys(start).filter((name) => name !== key);
  const total = start[first] + start[second];
  const remaining = 100 - value;
  const share = total > 0 ? start[first] / total : 0.5;
  const portion = Number((remaining * share).toFixed(6));
  return { [first]: portion, [second]: Number((remaining - portion).toFixed(6)) };
}
