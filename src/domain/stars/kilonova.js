/** @import {BodyKind, CelestialBody, CollisionEvent} from '../../types/simulation' */
/** @import {CommandData} from '../../types/commands' */
import {
  GRAVITATIONAL_CONSTANT_SI,
  LIGHT_KM_PER_SECOND,
  SOLAR_MASS_KG,
} from '../../core/physics/units.js';
import { validateNumber } from '../../core/validation.js';
import { referenceEjecta } from './kilonova-light.js';
import { neutronRadiusKm, predictStar } from './model.js';

// Limiar didático para o resultado final, sem prever o tempo de colapso,
// a equação de estado nuclear ou as perdas de massa por ondas e neutrinos.
export const neutronMassLimit = 2.3;

/** @param {BodyKind | undefined} kind */
export function neutronKind(kind) {
  return kind === 'neutron_star' || kind === 'pulsar' || kind === 'magnetar';
}

/** @param {CollisionEvent} event */
export function isKilonovaContact(event) {
  return (
    (event.ejected_mass_solar ?? 0) > 0 &&
    neutronKind(event.pre_contact?.target.kind) &&
    neutronKind(event.pre_contact?.projectile.kind)
  );
}

/** @param {number} primaryMass Massa A em M☉.
 * @param {number} secondaryMass Massa B em M☉.
 * @param {number} ejected Massa ejetada em M☉.
 * @param {number} emitted Dias do cenário no contato. */
function remnantBalance(primaryMass, secondaryMass, ejected, emitted) {
  const remaining = primaryMass + secondaryMass - ejected;
  // Evitar mudar de classe por um erro de arredondamento na soma decimal.
  /** @type {'black_hole' | 'neutron_star'} */
  const kind = remaining > neutronMassLimit + 4 * Number.EPSILON ? 'black_hole' : 'neutron_star';
  return { primaryMass, secondaryMass, ejected, remaining, kind, emitted };
}

/** @param {CommandData['kilonova']} input
 * @param {number} emitted Dias do cenário no contato. */
export function kilonovaBalance(input, emitted) {
  const primaryMass = validateNumber(input.primaryMass, 'Massa A (M☉)', 1, neutronMassLimit);
  const secondaryMass = validateNumber(input.secondaryMass, 'Massa B (M☉)', 1, neutronMassLimit);
  const ejected = validateNumber(input.ejected, 'Massa ejetada (M☉)', 0.001, 0.1);
  return remnantBalance(primaryMass, secondaryMass, ejected, emitted);
}

/** @param {CelestialBody} center
 * @param {ReturnType<typeof remnantBalance>} report */
function neutronRemnant(center, report) {
  const result = predictStar(
    center,
    { mode: 'free', kind: report.kind, mass: report.remaining },
    report.emitted,
  );
  return { report, result };
}

// No contato em órbita livre não há ajuste de ejeção. Limitar o perfil
// de referência a 2% da massa do par, inclusive para corpos personalizados.
// Traçadores e massas fora da faixa do modelo livre usam a fusão genérica.
/** @param {CelestialBody} first
 * @param {CelestialBody} second
 * @param {number} time */
export function neutronContact(first, second, time) {
  if (!neutronKind(first.kind) || !neutronKind(second.kind)) return null;
  const total = first.mass + second.mass;
  if (Math.min(first.mass, second.mass) < 0.001 || total > 600) return null;
  const ejected = Math.min(referenceEjecta, 0.02 * total);
  return neutronRemnant(first, remnantBalance(first.mass, second.mass, ejected, time));
}

/** O par de laboratório tem o baricentro e o movimento da estrela original.
 * A ejeção é simétrica nesse referencial. Não há impulso residual.
 * @param {CelestialBody | undefined} center
 * @param {CommandData['kilonova']} input
 * @param {number} time */
export function predictKilonova(center, input, time) {
  if (!center || (center.kind !== 'star' && !neutronKind(center.kind)))
    throw new Error('Escolha uma estrela ou uma estrela de nêutrons no centro do sistema.');
  return neutronRemnant(center, kilonovaBalance(input, time));
}

/** Espiral quase circular na aproximação de quadrupolo. A separação a
 * satisfaz da/dt = -K/a³. Integrar a frequência kepleriana dá uma fase
 * proporcional a a₀^(5/2) − a^(5/2). Encerrar ao toque dos raios adotados.
 * @param {ReturnType<typeof kilonovaBalance>} report
 * @param {number} fraction Fração do intervalo até o contato. */
export function neutronOrbit(report, fraction) {
  const primaryKg = report.primaryMass * SOLAR_MASS_KG;
  const secondaryKg = report.secondaryMass * SOLAR_MASS_KG;
  const mu = GRAVITATIONAL_CONSTANT_SI * (primaryKg + secondaryKg);
  const decay =
    (64 * GRAVITATIONAL_CONSTANT_SI ** 2 * primaryKg * secondaryKg * mu) /
    (5 * (LIGHT_KM_PER_SECOND * 1000) ** 5);
  const contactM = 2 * neutronRadiusKm * 1000;
  const initialM = 4 * contactM;
  const span = initialM ** 4 - contactM ** 4;
  const remaining = 1 - Math.min(1, Math.max(0, fraction));
  const separationM = (contactM ** 4 + remaining * span) ** 0.25;
  return {
    separationKm: separationM / 1000,
    secondsLeft: (remaining * span) / (4 * decay),
    waveHz: Math.sqrt(mu / separationM ** 3) / Math.PI,
    phaseFraction: (initialM ** 2.5 - separationM ** 2.5) / (initialM ** 2.5 - contactM ** 2.5),
  };
}
