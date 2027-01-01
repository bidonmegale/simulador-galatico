/** @import {CelestialBody,Vector3} from '../../types/simulation' */
import { validateNumber } from '../../core/validation.js';
import { mapVector } from '../../core/math/vectors.js';
import { checkMergerLimits, newCompanion } from './stellar-pair.js';
import { stellarMerger } from './merger.js';
import { predictExpansion, stellarValues } from './model.js';
import {
  G,
  KM_PER_AU,
  SOLAR_MASS_KG,
  EARTH_MASS_IN_SOLAR_MASSES,
  degreesToRadians,
  kmPerSecondToAuPerDay,
  auPerDayToKmPerSecond,
  auPerDayToMetersPerSecond,
} from '../../core/physics/units.js';

/** @param {CelestialBody} body */
export function launchable(body) {
  return (
    ['planet', 'moon', 'asteroid', 'comet'].includes(body.kind) &&
    !body.debris &&
    !body.stream &&
    body.mass > 0
  );
}

/** @typedef {import('../../types/commands').CommandData['stellar-launch']} Launch */

/** As entradas planetárias usam M⊕ e km. Os perfis da bancada usam M☉ e R☉.
 * @param {CelestialBody[]} bodies
 * @param {Launch} input */
function prepareProjectile(bodies, input) {
  if ('companion' in input) {
    if (input.source !== '' || input.mode !== 'free' || !input.companion)
      throw new Error('Escolha uma nova companheira no modo livre.');
    const companion = newCompanion(bodies, input.companion);
    checkMergerLimits([...bodies.filter((body) => body.kind === 'star'), companion]);
    return {
      source: undefined,
      companion,
      mass: companion.mass,
      radius: companion.radius,
      material: 'star',
    };
  }
  const source = bodies.find((b) => b.id === input.source);
  if (input.source !== '' && (!source || !launchable(source)))
    throw new Error('Projétil indisponível.');
  if (
    !['physical', 'free'].includes(input.mode) ||
    !['rock', 'air', 'gas'].includes(input.material)
  )
    throw new Error('Modo ou material inválido.');
  const mass =
    validateNumber(input.mass, 'Massa terrestre', 1e-15, 4000) * EARTH_MASS_IN_SOLAR_MASSES;
  const radius = validateNumber(input.radius, 'Raio em km', 0.001, 200000);
  return { source, companion: undefined, mass, radius, material: input.material };
}

/** @param {CelestialBody[]} bodies
 * @param {Launch} input */
export function predictEncounter(bodies, input) {
  const star = bodies.find((b) => b.id === 'sun');
  if (!star || star.kind !== 'star')
    throw new Error('O lançamento exige uma estrela com fotosfera.');
  const { source, companion, mass, radius, material } = prepareProjectile(bodies, input);
  const speed = kmPerSecondToAuPerDay(validateNumber(input.speed, 'Velocidade em km/s', 1, 10000));
  const direction = degreesToRadians(validateNumber(input.direction, 'Direção', -360, 360));
  const angle = degreesToRadians(validateNumber(input.angle, 'Incidência', 0, 90));
  const clearance = validateNumber(input.clearance, 'Folga em raios estelares', 0, 4);
  const hit = clearance === 0;
  const distanceKm = star.radius * (1 + clearance) + radius;
  const closest = distanceKm / KM_PER_AU;
  const start = (6 * (star.radius + radius)) / KM_PER_AU;
  const mu = G * (star.mass + mass);
  // Energia específica e momento angular fixam o primeiro contato na perna
  // de entrada, inclusive na tangência. Na passagem, a mira fixa o periastro.
  const terminalSpeed = Math.sqrt(speed ** 2 + 2 * mu * (1 / closest - 1 / start));
  const momentum = closest * terminalSpeed * (hit ? Math.sin(angle) : 1);
  const { path, incoming, outgoing } = encounterArc({
    start,
    closest,
    speed,
    direction,
    mu,
    momentum,
    hit,
  });
  // O limite de Roche e a ejeção de fragmentos valem só para projéteis planetários.
  const rocheKm = companion
    ? 0
    : (material === 'gas' ? 2.44 : 1.26) * radius * Math.cbrt(star.mass / mass);
  const fragmented = rocheKm > distanceKm;
  const energy = hit
    ? ((0.5 * SOLAR_MASS_KG * mass * star.mass) / (star.mass + mass)) *
      auPerDayToMetersPerSecond(terminalSpeed) ** 2
    : 0;
  // Fração ilustrativa limitada, crescente com a energia e a incidência rasante.
  const bindingEnergy =
    mass * SOLAR_MASS_KG * auPerDayToMetersPerSecond(Math.sqrt(mu / closest)) ** 2;
  const ejected = companion
    ? 0
    : mass * Math.min(0.45, (energy / bindingEnergy) * (0.05 + 0.1 * Math.sin(angle) ** 2));
  const incorporated = hit ? mass - ejected : 0;
  if (star.mass + incorporated > 600) throw new Error('Massa final acima de 600 M☉.');
  if (
    !hit &&
    ((!source && bodies.length >= 1000) ||
      ((!source || source.catalog) && bodies.filter((b) => !b.catalog).length >= 60))
  )
    throw new Error('Sem espaço para mais um corpo dinâmico.');
  // A ejeção é isotrópica no referencial do centro de massa. Na passagem
  // o recuo compensa a deflexão do projétil na bancada.
  const velocity = mapVector(
    star.velocity,
    (v, k) => v + (mass / (star.mass + mass)) * (incoming[k] - (hit ? 0 : outgoing[k])),
  );
  const properties =
    companion && hit ? stellarMerger(star, companion, energy) : { mass: star.mass + incorporated };
  const { result, captured } = predictExpansion(star, bodies, { ...star, ...properties, velocity });
  /** @type {NonNullable<import('../../types/simulation').Scenario['stellar_experiment']>['encounter']} */
  const report = {
    name: companion?.name ?? source?.name ?? 'Projétil estelar',
    fragmented,
    distanceKm,
    incorporated,
    ejected,
    energy,
  };
  if (companion) {
    const beforeK = stellarValues(star).temperature;
    report.stellar = {
      kind: companion.brown_dwarf ? 'brown-dwarf' : 'star',
      speedKms: auPerDayToKmPerSecond(terminalSpeed),
      beforeK,
      afterK: stellarValues(result).temperature,
    };
  }
  return {
    star,
    source,
    companion,
    result,
    captured,
    merger: companion && hit ? result : undefined,
    mass,
    radius,
    path,
    report,
    rocheKm,
    material,
    incoming,
    outgoing,
  };
}

/** @param {{start:number,closest:number,speed:number,direction:number,mu:number,momentum:number,hit:boolean}} orbit */
export function encounterArc({ start, closest, speed, direction, mu, momentum, hit }) {
  if (momentum >= start * speed)
    throw new Error('Aumente a velocidade ou reduza a folga ou o ângulo.');
  const parameter = momentum ** 2 / mu;
  const eccentricity = Math.hypot(
    parameter / start - 1,
    (momentum * Math.sqrt(speed ** 2 - (momentum / start) ** 2)) / mu,
  );
  /** @param {number} r */
  const anomaly = (r) => Math.acos(Math.max(-1, Math.min(1, (parameter / r - 1) / eccentricity)));
  const initial = anomaly(start);
  // Amostrar em raio concentra pontos no periastro sem singularidade no tiro radial.
  const path = [];
  for (let i = 0; i <= (hit ? 120 : 240); i++) {
    const u = Math.abs(i - 120) / 120;
    // Entre dois horizontes a faixa de distâncias pode cobrir muitas ordens de grandeza.
    const r =
      start > closest * 100
        ? closest * (start / closest) ** u
        : closest + (start - closest) * u ** 2;
    const theta = direction + initial + (i > 120 ? 1 : -1) * anomaly(r);
    path.push({ x: r * Math.cos(theta), y: r * Math.sin(theta), r, theta });
  }
  /** @param {number} theta @param {number} sign @returns {Vector3} */
  function velocity(theta, sign) {
    const tangent = momentum / start;
    const radial = sign * Math.sqrt(speed ** 2 - tangent ** 2);
    return [
      radial * Math.cos(theta) - tangent * Math.sin(theta),
      radial * Math.sin(theta) + tangent * Math.cos(theta),
      0,
    ];
  }
  return {
    path,
    incoming: velocity(direction, -1),
    outgoing: velocity(path[path.length - 1].theta, 1),
  };
}
