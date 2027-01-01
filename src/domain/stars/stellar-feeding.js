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
function feedingRate(donor, hole) {
  const distanceAu = Math.hypot(...donor.position.map((x, k) => x - hole.position[k]));
  const { thresholdKm } = encounterLimits(hole, donor);
  if (distanceAu * KM_PER_AU <= thresholdKm) return null;
  const root = Math.cbrt(donor.mass / hole.mass);
  const rocheFraction = (0.49 * root ** 2) / (0.6 * root ** 2 + Math.log1p(root));
  const onsetAu = donor.radius / KM_PER_AU / rocheFraction;
  const filling = onsetAu / distanceAu;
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

/** @param {CelestialBody[]} bodies
 * @param {number} time Fim do passo em dias
 * @param {number} days */
export function advanceStellarFeeding(bodies, time, days) {
  if (!(days > 0) || !bodies.some((b) => b.kind === 'black_hole')) return;
  const stars = stellarMembers(bodies);
  if (!stars) return;
  for (const { donor, hole, rate, overflow, filling } of stellarFeeding(stars)) {
    // Nos saltos, limitar a perda à contração necessária para encerrar o
    // transbordamento. A resposta R ∝ M^0,8 é apenas ilustrativa.
    const available = Math.min(
      donor.mass - 0.001,
      overflow ? donor.mass * (1 - filling ** (-1 / 0.8)) : donor.mass,
    );
    const supplied = Math.min(available, rate * days);
    if (!(supplied > 0)) continue;
    const gas = accretionAt(hole, time);
    // Em passos de minutos o vento pode ficar abaixo de um ulp de M☉.
    // Registrar o gás já no disco e acumular a fração até que a mesma
    // quantidade seja representável nas duas massas gravitacionais.
    const quantum = 2 ** (Math.floor(Math.log2(Math.max(hole.mass, donor.mass))) - 52);
    const credit = supplied + (hole.accretion?.pending ?? 0);
    const amount = Math.floor(Math.min(credit, donor.mass - 0.001) / quantum) * quantum;
    if (amount > 0) {
      const ratio = (donor.mass - amount) / donor.mass;
      for (let k = 0; k < 3; k++)
        hole.velocity[k] +=
          ((donor.velocity[k] - hole.velocity[k]) * amount) / (hole.mass + amount);
      hole.mass += amount;
      donor.mass -= amount;
      if (overflow) {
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
