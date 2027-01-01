/** @import {CelestialBody, BlackHoleEncounter} from '../../types/simulation' */
/** @typedef {import('../../types/commands').CommandData['black-hole-encounter']} EncounterInput */
import { validateNumber } from '../../core/validation.js';
import {
  G,
  KM_PER_AU,
  SOLAR_RADIUS_KM,
  degreesToRadians,
  auPerDayToKmPerSecond,
} from '../../core/physics/units.js';
import { accretingRemnant, encounterLimits, massTransfer, schwarzschildKm } from './accretion.js';
import { encounterArc, launchable } from './encounter.js';

/** @param {CelestialBody} center
 * @param {CelestialBody} body */
export function canApproach(center, body) {
  if (center.id === body.id || !(body.mass > 0)) return false;
  if (body.kind === 'black_hole') return body.mass >= 0.001;
  return center.kind === 'black_hole' && (body.kind === 'star' || launchable(body));
}

/** @param {CelestialBody} center
 * @param {CelestialBody[]} bodies
 * @param {EncounterInput} input
 * @returns {CelestialBody} */
function companion(center, bodies, input) {
  if (input.projectile === 'existing') {
    const source = bodies.find((body) => body.id === input.source);
    if (!source || !canApproach(center, source))
      throw new Error('Corpo indisponível para o encontro.');
    return source;
  }
  const location = { id: '', position: center.position, velocity: center.velocity };
  if (input.projectile === 'star' && center.kind === 'black_hole')
    return {
      ...location,
      kind: 'star',
      name: 'Estrela solar',
      mass: 1,
      radius: SOLAR_RADIUS_KM,
      luminosity_solar: 1,
      color: '#ffdf9d',
    };
  if (input.projectile !== 'black_hole') throw new Error('O encontro exige um buraco negro.');
  const mass = validateNumber(input.mass, 'Massa do buraco negro', 0.001, 600);
  return {
    ...location,
    kind: 'black_hole',
    name: 'Buraco negro',
    mass,
    radius: schwarzschildKm(mass),
    luminosity_solar: 0,
    color: '#ffb653',
  };
}

/** @param {CelestialBody[]} bodies
 * @param {EncounterInput} input
 * @param {number} time */
export function predictBlackHoleEncounter(bodies, input, time) {
  const center = bodies.find((body) => body.id === 'sun');
  if (!center || !['star', 'black_hole'].includes(center.kind))
    throw new Error('Escolha uma estrela ou um buraco negro central.');
  const projectile = companion(center, bodies, input);
  const limits = encounterLimits(center, projectile);
  const { other, binary, contactKm, thresholdKm } = limits;
  const periapsisKm = thresholdKm * validateNumber(input.periapsis, 'Periastro', 0, 4);
  const speedRatio = validateNumber(input.speedRatio, 'Velocidade relativa à de escape', 0.65, 2);
  const direction = degreesToRadians(validateNumber(input.direction, 'Direção', -360, 360));
  const total = center.mass + projectile.mass;
  const mu = G * total;
  // A distância inicial mínima evita inserir um par de buracos negros na
  // órbita comum a poucos km do periastro. O trecho próximo é analítico.
  const start = Math.max((8 * thresholdKm) / KM_PER_AU, 0.08 * Math.cbrt(total));
  const speed = speedRatio * Math.sqrt((2 * mu) / start);
  const specificEnergy = ((speedRatio ** 2 - 1) * mu) / start;
  const periapsis = periapsisKm / KM_PER_AU;
  const momentum = Math.sqrt(2 * periapsis * (mu + specificEnergy * periapsis));
  const hit = periapsisKm <= thresholdKm;
  const closest = Math.max(periapsisKm, thresholdKm) / KM_PER_AU;
  const arc = encounterArc({ start, closest, speed, direction, mu, momentum, hit });
  const captured = hit ? massTransfer(limits, periapsisKm, specificEnergy) : 0;
  const remnant = hit ? accretingRemnant(limits, captured, time) : null;
  if (remnant && remnant.mass > 600) throw new Error('Massa final acima de 600 M☉.');
  if (
    !hit &&
    ((!projectile.id && bodies.length >= 1000) ||
      ((!projectile.id || projectile.catalog) && bodies.filter((b) => !b.catalog).length >= 60))
  )
    throw new Error('Sem espaço para mais um corpo dinâmico.');

  /** @type {BlackHoleEncounter} */
  const report = {
    name: hit ? other.name : projectile.name,
    outcome: !hit
      ? speedRatio >= 1
        ? 'escape'
        : 'flyby'
      : binary
        ? 'merger'
        : periapsisKm <= contactKm
          ? 'capture'
          : 'disruption',
    periapsisKm,
    thresholdKm,
    speedKms: auPerDayToKmPerSecond(speed),
    captured,
    ejected: hit ? other.mass - captured : 0,
  };
  return { center, projectile, limits, report, remnant, ...arc };
}
