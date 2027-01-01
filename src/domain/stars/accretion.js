/** @import {CelestialBody, Accretion} from '../../types/simulation' */
import {
  G,
  KM_PER_AU,
  GRAVITATIONAL_CONSTANT_SI,
  SOLAR_MASS_KG,
} from '../../core/physics/units.js';

/** @param {number} massSolar */
export function schwarzschildKm(massSolar) {
  return (2 * GRAVITATIONAL_CONSTANT_SI * SOLAR_MASS_KG * massSolar) / 299792458 ** 2 / 1000;
}

// Tempos ilustrativos em dias de simulação. A massa em trânsito já gravita
// no centro. Só o material que chegou ao núcleo altera o raio do horizonte.
const returnDays = 10;
export const drainDays = 60;

/** @param {CelestialBody} body
 * @param {number} time */
export function accretionAt(body, time) {
  const supply = body.accretion;
  if (!supply) return { stream: 0, disk: 0, core: body.mass };
  const elapsed = Math.max(0, time - supply.since);
  // Solução analítica de S' = -S/T e D' = S/T - D/U. Saltos e passos
  // curtos consultam a mesma origem, sem acumular erro a cada quadro.
  const returning = Math.exp(-elapsed / returnDays);
  const draining = Math.exp(-elapsed / drainDays);
  const stream = supply.stream * returning;
  const disk =
    supply.disk * draining +
    (supply.stream * drainDays * (draining - returning)) / (drainDays - returnDays);
  return { stream, disk, core: body.mass - (stream + disk) };
}

/** @param {CelestialBody[]} bodies
 * @param {number} time */
export function advanceAccretion(bodies, time) {
  for (const body of bodies) {
    if (!body.accretion) continue;
    // Após 20 tempos de drenagem resta menos de três bilionésimos da oferta.
    if (time - body.accretion.since >= 20 * drainDays) delete body.accretion;
    body.radius = schwarzschildKm(accretionAt(body, time).core);
  }
}

/** @param {CelestialBody} first
 * @param {CelestialBody} second */
export function encounterLimits(first, second) {
  const hole = first.kind === 'black_hole' ? first : second;
  const other = first === hole ? second : first;
  const binary = other.kind === 'black_hole';
  const contactKm = first.radius + second.radius;
  // Escala de ruptura por marés. Ignora resistência, rotação e estrutura interna.
  const tidalKm = binary || !other.mass ? 0 : other.radius * Math.cbrt(hole.mass / other.mass);
  return { hole, other, binary, contactKm, tidalKm, thresholdKm: Math.max(contactKm, tidalKm) };
}

/** @param {ReturnType<typeof encounterLimits>} limits
 * @param {number} captured Massa ligada, em M☉.
 * @param {number} time
 * @returns {Accretion | undefined} */
function combinedSupply({ hole, other, binary }, captured, time) {
  const current = accretionAt(hole, time);
  // Uma fusão soma os reservatórios já presentes sem criar gás dos horizontes.
  const incoming = binary ? accretionAt(other, time) : null;
  const stellarStream = other.kind === 'star' ? captured * 0.9 : 0;
  const stream = current.stream + (incoming?.stream ?? stellarStream);
  const disk = current.disk + (incoming?.disk ?? captured - stellarStream);
  if (!(stream + disk > 0)) return undefined;
  const source = binary
    ? (hole.accretion?.source ?? other.accretion?.source)
    : captured
      ? other.name
      : hole.accretion?.source;
  const fed = (hole.accretion?.fed ?? 0) + (binary ? (other.accretion?.fed ?? 0) : 0);
  return { since: time, stream, disk, source: source ?? other.name, ...(fed ? { fed } : {}) };
}

/** @param {ReturnType<typeof encounterLimits>} limits
 * @param {number} captured
 * @param {number} time */
export function accretingRemnant(limits, captured, time) {
  const { hole } = limits;
  const mass = hole.mass + captured;
  const accretion = combinedSupply(limits, captured, time);
  const core = mass - ((accretion?.disk ?? 0) + (accretion?.stream ?? 0));
  return {
    kind: /** @type {const} */ ('black_hole'),
    mass,
    radius: schwarzschildKm(core),
    luminosity_solar: 0,
    rotation_period_days: undefined,
    color: hole.color,
    accretion,
  };
}

/** @param {ReturnType<typeof encounterLimits>} limits
 * @param {number} periapsisKm
 * @param {number} specificEnergy Energia orbital relativa em UA²/dia². */
export function massTransfer(limits, periapsisKm, specificEnergy) {
  const { hole, other, binary, contactKm, tidalKm } = limits;
  if (binary || periapsisKm <= contactKm) return other.mass;
  // Na ruptura sem contato, distribuir a massa uniformemente em energia
  // entre ε - Δε e ε + Δε. A parte com energia negativa fica ligada.
  const spread = (G * hole.mass * other.radius * KM_PER_AU) / tidalKm ** 2;
  const bound = Math.min(1, Math.max(0, 0.5 - specificEnergy / (2 * spread)));
  return other.mass * bound;
}
