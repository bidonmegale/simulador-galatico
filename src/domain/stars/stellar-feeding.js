/** @import {CelestialBody} from '../../types/simulation' */
import {
  G,
  KM_PER_AU,
  DAYS_PER_JULIAN_YEAR,
  kmPerSecondToAuPerDay,
} from '../../core/physics/units.js';
import { drainDays, accretionAt, encounterLimits, schwarzschildKm } from './accretion.js';
import { stellarMembers } from './stellar-pair.js';
import { luminositySolar } from './model.js';

const windSpeed = kmPerSecondToAuPerDay(400);
const solarWindPerDay = 1e-14 / DAYS_PER_JULIAN_YEAR;

/** Aproximação instantânea de Eggleton, com q = massa da doadora / massa do receptor.
 * O contato e a ruptura completa continuam a cargo do motor de colisões.
 * @param {CelestialBody} donor
 * @param {CelestialBody} hole */
function rocheContact(donor, hole) {
  const distanceAu = Math.hypot(...donor.position.map((x, k) => x - hole.position[k]));
  const { thresholdKm } = encounterLimits(hole, donor);
  if (distanceAu * KM_PER_AU <= thresholdKm) return null;
  const root = Math.cbrt(donor.mass / hole.mass);
  const rocheFraction = (0.49 * root ** 2) / (0.6 * root ** 2 + Math.log1p(root));
  const onsetAu = donor.radius / KM_PER_AU / rocheFraction;
  const filling = onsetAu / distanceAu;
  return { donor, hole, onsetAu, filling, distanceAu };
}

/** @param {CelestialBody} donor
 * @param {CelestialBody} hole */
function feedingRate(donor, hole) {
  const contact = rocheContact(donor, hole);
  if (!contact) return null;
  const { distanceAu, filling, onsetAu } = contact;
  // Vento isotrópico de referência. Só transportamos a fração interceptada,
  // limitada à oferta da doadora mesmo quando o raio de foco é grande.
  const orbitalSpeed = Math.hypot(...donor.velocity.map((v, k) => v - hole.velocity[k]));
  const relativeSpeed = Math.hypot(windSpeed, orbitalSpeed);
  const focusAu = (2 * G * hole.mass) / relativeSpeed ** 2;
  const fraction = Math.min(1, ((focusAu / (2 * distanceAu)) ** 2 * relativeSpeed) / windSpeed);
  const wind = donor.mass * solarWindPerDay * fraction;
  // Escala de jogo para o transbordamento. A taxa cresce suavemente e
  // fica limitada a 0,1% da massa por dia até a ruptura.
  const overflow = donor.mass * Math.min(0.001, 0.01 * Math.max(0, filling - 1) ** 2);
  return { donor, hole, onsetAu, filling, rate: wind + overflow, overflow };
}

/** Cada estrela alimenta o receptor que captura mais gás, sem contar
 * o mesmo vento várias vezes num grupo com mais de um buraco negro.
 * @param {CelestialBody[]} stars */
export function stellarFeeding(stars) {
  const holes = stars.filter((b) => b.kind === 'black_hole');
  const flows = [];
  for (const donor of stars) {
    if (donor.kind !== 'star' || donor.brown_dwarf || donor.mass <= 0.001) continue;
    let strongest = null;
    for (const hole of holes) {
      const flow = feedingRate(donor, hole);
      if (flow && (!strongest || flow.rate > strongest.rate)) strongest = flow;
    }
    if (strongest) flows.push(strongest);
  }
  return flows;
}

// Aproximação de mundo rochoso. A contração mais lenta que M^(1/3)
// permite que a perda se intensifique até o limite de ruptura do motor.
const planetExponent = 0.27;

/** @param {CelestialBody[]} bodies */
export function planetaryFeeding(bodies) {
  const holes = bodies.filter((b) => b.kind === 'black_hole' && b.mass > 0 && !b.catalog);
  const flows = [];
  for (const donor of bodies) {
    if (
      !['planet', 'moon'].includes(donor.kind) ||
      donor.catalog ||
      donor.debris ||
      !(donor.mass > 0)
    )
      continue;
    let strongest = null;
    for (const hole of holes) {
      if (hole.mass <= donor.mass) continue;
      const contact = rocheContact(donor, hole);
      if (!contact || contact.filling <= 1) continue;
      // Taxa ilustrativa por tempo dinâmico local. Começa em zero no lóbulo.
      const dynamicalDays = Math.sqrt(contact.distanceAu ** 3 / (G * hole.mass));
      const rate = (donor.mass * (contact.filling - 1) ** 2) / dynamicalDays;
      if (!strongest || rate > strongest.rate) strongest = { ...contact, rate, overflow: rate };
    }
    if (strongest) flows.push(strongest);
  }
  return flows;
}

/** @param {CelestialBody[]} bodies
 * @param {number} time Fim do passo em dias
 * @param {number} days
 * @param {boolean} [includePlanets] */
export function advanceStellarFeeding(bodies, time, days, includePlanets = true) {
  if (!(days > 0) || !bodies.some((b) => b.kind === 'black_hole')) return;
  const stars = stellarMembers(bodies);
  const flows = stars ? stellarFeeding(stars) : [];
  if (includePlanets) flows.push(...planetaryFeeding(bodies));
  for (const { donor, hole, rate, overflow, filling } of flows) {
    const planet = donor.kind !== 'star';
    const minimum = planet
      ? donor.mass * Math.max(Number.EPSILON, (0.001 / donor.radius) ** (1 / planetExponent))
      : 0.001;
    const quantum = 2 ** (Math.floor(Math.log2(Math.max(hole.mass, donor.mass))) - 52);
    // Reservar apenas incrementos representáveis. Sem este limite, uma
    // lua menor que o último bit do receptor poderia abastecê-lo sem encolher.
    const capacity =
      Math.floor(Math.min(donor.mass - minimum, 600 - hole.mass) / quantum) * quantum;
    // Nos saltos, limitar a perda à contração necessária para encerrar o
    // transbordamento. A resposta R ∝ M^0,8 é apenas ilustrativa.
    const available = Math.min(
      capacity,
      !planet && overflow ? donor.mass * (1 - filling ** (-1 / 0.8)) : donor.mass,
    );
    const supplied = Math.min(
      available,
      planet ? -donor.mass * Math.expm1((-rate * days) / donor.mass) : rate * days,
    );
    if (!(supplied > 0)) continue;
    const gas = accretionAt(hole, time);
    // Em passos de minutos o vento pode ficar abaixo de um ulp de M☉.
    // Registrar o gás já no disco e acumular a fração até que a mesma
    // quantidade seja representável nas duas massas gravitacionais.
    const credit = supplied + (hole.accretion?.pending ?? 0);
    const amount = Math.floor(Math.min(credit, capacity) / quantum) * quantum;
    if (amount > 0) {
      const ratio = (donor.mass - amount) / donor.mass;
      for (let k = 0; k < 3; k++)
        hole.velocity[k] +=
          ((donor.velocity[k] - hole.velocity[k]) * amount) / (hole.mass + amount);
      hole.mass += amount;
      donor.mass -= amount;
      if (planet) {
        donor.radius = Math.max(0.001, donor.radius * ratio ** planetExponent);
      } else if (overflow) {
        donor.radius = Math.max(0.001, donor.radius * ratio ** 0.8);
        donor.luminosity_solar = luminositySolar(donor) * ratio ** 1.6;
      }
    }
    // Aproximar a oferta como contínua durante o intervalo. A parcela
    // que já drenou participa do núcleo, inclusive em saltos longos.
    const disk = gas.disk + (supplied * drainDays * -Math.expm1(-days / drainDays)) / days;
    hole.accretion = {
      source: donor.name,
      since: time,
      stream: gas.stream,
      disk,
      pending: credit - amount,
      fed: (hole.accretion?.fed ?? 0) + supplied,
    };
    hole.radius = schwarzschildKm(hole.mass - gas.stream - disk);
  }
}
