/** @import {CelestialBody} from '../../types/simulation' */
import {
  G,
  KM_PER_AU,
  SOLAR_RADIUS_KM,
  SOLAR_LUMINOSITY_W,
  METERS_PER_AU,
} from '../../core/physics/units.js';
import { validateNumber } from '../../core/validation.js';
import { stellarColor } from './color.js';
import { accretionAt, schwarzschildKm } from './accretion.js';

export const compactKinds = ['black_hole', 'neutron_star', 'pulsar', 'magnetar'];
export const activities = ['flare', 'arc', 'cme'];
const solarTemperatureK = 5772;
/** @param {number} radiusSolar
 * @param {number} temperatureK */
export function photosphereLuminosity(radiusSolar, temperatureK) {
  return radiusSolar ** 2 * (temperatureK / solarTemperatureK) ** 4;
}

// O mesmo emissor térmico ilustrativo vale para um remanescente criado
// na bancada ou adicionado à órbita sem luminosidade no cenário antigo.
export const neutronRadiusKm = 12;
const neutronLuminosity = (neutronRadiusKm / SOLAR_RADIUS_KM) ** 2 * (1e6 / solarTemperatureK) ** 4;

/** @param {CelestialBody} body */
export function luminositySolar(body) {
  if (body.kind === 'star') return body.luminosity_solar ?? 1;
  if (body.kind === 'black_hole' || !compactKinds.includes(body.kind)) return 0;
  return body.luminosity_solar ?? neutronLuminosity;
}

/** @param {CelestialBody} body */
export function stellarValues(body) {
  const luminosity = luminositySolar(body);
  const radius = body.radius / SOLAR_RADIUS_KM;
  return {
    mass: body.mass,
    radius,
    luminosity,
    temperature: solarTemperatureK * (luminosity / radius ** 2) ** 0.25,
    period: body.rotation_period_days ?? 25.05,
  };
}

/** @param {CelestialBody} star
 * @param {CelestialBody} planet
 * @param {Map<string, number[]>} [positions] */
export function irradiance(star, planet, positions) {
  const luminosity = luminositySolar(star);
  if (!luminosity || star === planet) return 0;
  const [x, y, z] = positions?.get(planet.id) ?? planet.position;
  const center = positions?.get(star.id) ?? star.position;
  const distanceMeters = Math.hypot(x - center[0], y - center[1], z - center[2]) * METERS_PER_AU;
  if (!distanceMeters) return 0;
  // Um passo pode terminar dentro da fotosfera antes de resolver o contato.
  const radiusMeters = Math.max(distanceMeters, star.radius * 1000);
  return (luminosity * SOLAR_LUMINOSITY_W) / (4 * Math.PI * radiusMeters * radiusMeters);
}

// Período orbital na superfície, sem correções por pressão ou relatividade.
/** @param {number} radiusKm
 * @param {number} mass */
export function breakupDays(radiusKm, mass) {
  return 2 * Math.PI * Math.sqrt((radiusKm / KM_PER_AU) ** 3 / (G * mass));
}

/** @param {CelestialBody} star
 * @param {import('../../types/commands').CommandData['stellar']} input
 * @param {number} time */
export function predictStar(star, input, time) {
  const { mode, kind, activity } = input;
  if (!['physical', 'free'].includes(mode)) throw new Error('Modo estelar inválido.');
  const mass = validateNumber(input.mass ?? star.mass, 'Massa solar', 0.001, 600);
  if (star.kind !== 'star' && mode !== 'free')
    throw new Error('Para trocar um remanescente, use o modo livre ou desfaça o experimento.');
  if (kind !== 'star') {
    if (mode !== 'free' || !compactKinds.includes(kind) || activity)
      throw new Error(
        'Escolha o modo livre para transformar a estrela. Atividade solar exige uma estrela.',
      );
    const blackHole = kind === 'black_hole';
    // Raio de Schwarzschild em km. Remanescentes de nêutrons usam um raio
    // ilustrativo fixo e emissão térmica de corpo negro, sem aquecimento por feixes.
    let accretion = blackHole ? star.accretion : undefined;
    // Alterar a massa atua no núcleo atual. Registrar o gás restante na data
    // da edição evita salvar mais matéria inicial do que a nova massa total.
    if (accretion && mass !== star.mass) {
      const { stream, disk } = accretionAt(star, time);
      accretion = { ...accretion, since: time, stream, disk };
    }
    const coreMass = accretion ? accretionAt({ ...star, mass, accretion }, time).core : mass;
    if (coreMass < 0.001 - Number.EPSILON * mass)
      throw new Error('Reserve ao menos 0,001 M☉ para o núcleo além da matéria em trânsito.');
    const radius = blackHole ? schwarzschildKm(coreMass) : neutronRadiusKm;
    const luminosity_solar = blackHole ? 0 : neutronLuminosity;
    return {
      ...star,
      accretion,
      kind,
      mass,
      radius,
      luminosity_solar,
      rotation_period_days: undefined,
      color: blackHole ? '#ffb653' : kind === 'magnetar' ? '#ff99c7' : '#9ae6ff',
    };
  }
  if (activity && !activities.includes(activity)) throw new Error('Atividade desconhecida.');
  const physical = mode === 'physical';
  const radius = validateNumber(
    input.radius,
    'Raio em R☉',
    physical ? 0.01 : 0.000001,
    1e9 / SOLAR_RADIUS_KM,
  );
  const temperature = validateNumber(
    input.temperature,
    'Temperatura em K',
    physical ? 1500 : 1,
    physical ? 100000 : 1e7,
  );
  const period = validateNumber(input.period, 'Rotação em dias', 0.001, 1e8);
  const radiusKm = radius * SOLAR_RADIUS_KM;
  const minimum = breakupDays(radiusKm, mass);
  if (physical && period < minimum)
    throw new Error(
      'Rotação acima do limite de ruptura. Use pelo menos ' +
        Math.ceil(minimum * 1000) / 1000 +
        ' dias ou escolha o modo livre.',
    );
  const luminosity_solar = validateNumber(
    photosphereLuminosity(radius, temperature),
    'Luminosidade solar',
    0,
    1e8,
  );
  return {
    ...star,
    accretion: undefined,
    kind,
    mass,
    radius: radiusKm,
    rotation_period_days: period,
    luminosity_solar,
    color:
      star.kind === 'star' && temperature === stellarValues(star).temperature
        ? star.color
        : stellarColor('', luminosity_solar, radius, star.color),
  };
}

/** @param {CelestialBody} star
 * @param {CelestialBody[]} bodies */
function engulfedBodies(star, bodies) {
  const swallowed = new Set();
  for (const body of bodies) {
    if (body.id === star.id) continue;
    const distanceKm = KM_PER_AU * Math.hypot(...body.position.map((x, i) => x - star.position[i]));
    if (distanceKm <= star.radius + body.radius) swallowed.add(body.id);
  }
  // As órbitas de catálogo dependem do hospedeiro e deixam o cenário com ele.
  let previous;
  do {
    previous = swallowed.size;
    for (const body of bodies) if (swallowed.has(body.parent)) swallowed.add(body.id);
  } while (previous !== swallowed.size);
  return bodies.filter((body) => swallowed.has(body.id));
}

/** @param {CelestialBody} star
 * @param {CelestialBody[]} bodies
 * @param {import('../../types/commands').CommandData['stellar']} input
 * @param {number} [time] */
export function predictExperiment(star, bodies, input, time = 0) {
  return predictExpansion(star, bodies, predictStar(star, input, time));
}

/** A fotosfera pode crescer por edição direta ou pela fusão de duas estrelas.
 * @param {CelestialBody} star
 * @param {CelestialBody[]} bodies
 * @param {CelestialBody} candidate */
export function predictExpansion(star, bodies, candidate) {
  const result = { ...candidate };
  const captured =
    result.kind === 'star' && result.radius > star.radius ? engulfedBodies(result, bodies) : [];
  // Expansão instantânea com absorção inelástica dos corpos dinâmicos.
  // A troca isolada preserva exatamente os vetores do centro.
  for (const body of captured) {
    if (body.catalog || !body.mass) continue;
    const total = result.mass + body.mass;
    for (const key of /** @type {const} */ (['velocity', 'position'])) {
      result[key] = /** @type {import('../../types/simulation').Vector3} */ (
        result[key].map((x, i) => (x * result.mass + body[key][i] * body.mass) / total)
      );
    }
    result.mass = total;
  }
  if (result.mass > 600) throw new Error('A absorção ultrapassaria 600 massas solares.');
  return { result, captured };
}
