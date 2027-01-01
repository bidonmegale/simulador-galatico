/** @import {StellarFront} from '../../types/simulation' */
import { METERS_PER_AU, SECONDS_PER_DAY } from '../../core/physics/units.js';

// Duas componentes inspiradas em GW170817. Os máximos e a forma da curva
// são aproximações bolométricas, não filtros fotométricos. A largura cresce
// com a raiz da massa, a integral com a massa. Ver docs/astronomia/quilonova.md.
export const referenceEjecta = 0.05;
export const blueComponent = { peakDays: 0.55, peakWatts: 4.7e34 };
export const redComponent = { peakDays: 3.5, peakWatts: 6e33 };
/** @param {number} ejected Massa total ejetada em M☉. */
export const kilonovaScale = (ejected) => Math.sqrt(ejected / referenceEjecta);
/** @param {number} ejected */
export const lightDurationDays = (ejected) => 60 * kilonovaScale(ejected);

/** @param {number} ejected
 * @param {number} days Idade da emissão em dias. */
export function kilonovaPower(ejected, days) {
  const scale = kilonovaScale(ejected);
  /** @param {typeof blueComponent} component */
  const power = ({ peakDays, peakWatts }) => {
    const x = days / (peakDays * scale);
    return peakWatts * scale * x * Math.exp(1 - x);
  };
  if (days <= 0 || days >= lightDurationDays(ejected)) return { blue: 0, red: 0, total: 0 };
  const blueW = power(blueComponent);
  const redW = power(redComponent);
  return { blue: blueW, red: redW, total: blueW + redW };
}

// Integral de x exp(1 − x) entre duas idades. Para intervalos curtos,
// 1 − (1 + h) exp(−h) perde precisão ao subtrair números quase iguais.
/** @param {typeof blueComponent} component
 * @param {number} scale
 * @param {number} startDays
 * @param {number} endDays */
function componentEnergy(component, scale, startDays, endDays) {
  const width = component.peakDays * scale;
  const x = startDays / width;
  const h = (endDays - startDays) / width;
  const decay = -Math.expm1(-h);
  const rise = h < 1e-4 ? h ** 2 * (0.5 - h / 3 + h ** 2 / 8) : decay - h * Math.exp(-h);
  return (
    component.peakWatts * scale * width * SECONDS_PER_DAY * Math.exp(1 - x) * (x * decay + rise)
  );
}

/** @param {StellarFront} front */
const area = (front) => 4 * Math.PI * (front.distance_au * METERS_PER_AU) ** 2;

/** Fluxo instantâneo em W/m² com atraso de propagação até o mundo.
 * @param {StellarFront[] | undefined} fronts
 * @param {number} time */
export function kilonovaFlux(fronts, time) {
  let flux = 0;
  for (const front of fronts ?? []) {
    if (front.kind === 'kilonova')
      flux += kilonovaPower(front.ejected, time - front.radiation_at).total / area(front);
  }
  return flux;
}

/** Energia incidente em J/m², inclusive em saltos que atravessam os dois picos.
 * @param {StellarFront} front
 * @param {number} start
 * @param {number} end */
export function kilonovaFluence(front, start, end) {
  const scale = kilonovaScale(front.ejected);
  const from = Math.max(0, start - front.radiation_at);
  const to = Math.min(lightDurationDays(front.ejected), end - front.radiation_at);
  if (to <= from) return 0;
  return (
    (componentEnergy(blueComponent, scale, from, to) +
      componentEnergy(redComponent, scale, from, to)) /
    area(front)
  );
}
