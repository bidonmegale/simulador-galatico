/** @import {StellarFront} from '../../types/simulation' */
import {
  KM_PER_AU,
  LIGHT_KM_PER_SECOND,
  METERS_PER_AU,
  SECONDS_PER_DAY,
  SOLAR_MASS_KG,
} from '../../core/physics/units.js';
import { lightDurationDays } from './kilonova-light.js';

const ejectaKmPerSecond = 10000;
const fast = { fraction: 0.2, speed: 0.3 * LIGHT_KM_PER_SECOND };
const slow = { fraction: 0.8, speed: 0.1 * LIGHT_KM_PER_SECOND };

// Aproximação balística. Fixar a distância na emissão torna a previsão
// independente dos passos orbitais, da câmera e de trocas futuras do Sol.
/** @returns {StellarFront} */
function stellarFront(emitted, distanceAu, ejected, kilonova) {
  const arrival = (speed) => emitted + (distanceAu * KM_PER_AU) / speed / SECONDS_PER_DAY;
  return {
    emitted,
    distance_au: distanceAu,
    ejected,
    radiation_at: arrival(LIGHT_KM_PER_SECOND),
    matter_at: arrival(kilonova ? fast.speed : ejectaKmPerSecond),
    ...(kilonova ? { kind: /** @type {const} */ ('kilonova'), slow_at: arrival(slow.speed) } : {}),
    stage: 0,
  };
}

export function supernovaFront(emitted, distanceAu, ejected) {
  return stellarFront(emitted, distanceAu, ejected, false);
}

export function kilonovaFront(emitted, distanceAu, ejected) {
  return stellarFront(emitted, distanceAu, ejected, true);
}

export function frontEnergy(front, trailing = false) {
  const area = 4 * Math.PI * (front.distance_au * METERS_PER_AU) ** 2;
  const component = front.kind === 'kilonova' ? (trailing ? slow : fast) : null;
  const columnKgM2 = (front.ejected * (component?.fraction ?? 1) * SOLAR_MASS_KG) / area;
  const kineticJm2 = 0.5 * columnKgM2 * ((component?.speed ?? ejectaKmPerSecond) * 1000) ** 2;
  // Só a supernova entrega um pulso luminoso. A quilonova tem curva de luz própria.
  return { columnKgM2, kineticJm2, flashJm2: component ? 0 : kineticJm2 * 0.01 };
}

export function arrivalsThrough(fronts, time) {
  const arrivals = [];
  for (const front of fronts) {
    if (front.stage === 0 && front.radiation_at <= time)
      arrivals.push({ time: front.radiation_at, type: 'radiation', front });
    if (front.stage < 2 && front.matter_at <= time)
      arrivals.push({ time: front.matter_at, type: 'matter', front });
    if (front.kind === 'kilonova' && front.stage < 3 && front.slow_at <= time)
      arrivals.push({ time: front.slow_at, type: 'matter', front, trailing: true });
  }
  return arrivals.sort((a, b) => a.time - b.time);
}

export function frontPending(front, time) {
  if (front.kind !== 'kilonova') return front.stage < 2;
  return front.stage < 3 || time < front.radiation_at + lightDurationDays(front.ejected);
}
