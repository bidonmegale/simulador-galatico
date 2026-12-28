import { compactKinds, activities } from '../../domain/stars/model.js';
import { DAYS_PER_JULIAN_YEAR } from '../../core/physics/units.js';
import {
  validateSimulationSpeed,
  validateNumber,
  validateVector,
  isHexColor,
} from '../../core/validation.js';
function migrateClock(environment, oldYears, newYears) {
  const legacyYearsPerJulianYear = 3652.5;
  const convert = (value) =>
    Math.max(0, newYears - Math.max(0, oldYears - value) / legacyYearsPerJulianYear);
  const civilization = environment.civilization;
  if (civilization) {
    civilization.history.forEach((x) => (x.years = convert(x.years)));
    civilization.years = newYears;
  }
  for (const x of [...environment.history, ...environment.craters])
    if (x.game_years != null) x.game_years = convert(x.game_years);
  for (const log of environment.experiments)
    for (const sample of [log.before, log.after])
      if (sample) {
        if (sample.game_years != null) sample.game_years = convert(sample.game_years);
        if (sample.visual)
          migrateClock(
            sample.visual.environment,
            sample.visual.environment.civilization?.years || 0,
            Math.min(newYears, log.time / DAYS_PER_JULIAN_YEAR),
          );
      }
}
export function parseScenario(data, { collisions, lab, expeditions }) {
  if (
    !data ||
    data.version !== 1 ||
    !Array.isArray(data.bodies) ||
    data.bodies.length < 0 ||
    data.bodies.length > 1000
  )
    throw new Error('Cenário inválido.');
  const ids = new Set();
  const bodies = data.bodies.map((b, index) => {
    if (!b || typeof b !== 'object') throw new Error('Corpo inválido.');
    const id = String(b.id || '').slice(0, 80);
    const name = String(b.name || '')
      .trim()
      .slice(0, 40);
    const mass = validateNumber(b.mass, 'Massa solar', 0, 600);
    if (
      !id ||
      ids.has(id) ||
      !name ||
      !isHexColor(b.color) ||
      ![
        'star',
        'planet',
        'comet',
        'asteroid',
        'moon',
        'neutron_star',
        'black_hole',
        'pulsar',
        'magnetar',
      ].includes(b.kind)
    )
      throw new Error('Corpo inválido.');
    if (id === 'sun' && ((b.kind !== 'star' && !compactKinds.includes(b.kind)) || mass <= 0))
      throw new Error('O centro deve ser uma estrela ou remanescente de massa positiva.');
    let catalogFields = {};
    if (b.catalog && b.stream) catalogFields = { catalog: true };
    else if (b.catalog) {
      const o = b.kepler;
      if (b.kind !== 'moon' || !o || typeof o !== 'object')
        throw new Error('Órbita de catálogo inválida.');
      catalogFields = {
        catalog: true,
        radius_unknown: !!b.radius_unknown,
        mass_unknown: !!b.mass_unknown,
        kepler: {
          a: validateNumber(o.a, 'a', 1e-10, 100),
          e: validateNumber(o.e, 'e', 0, 0.999),
          mean: validateNumber(o.mean, 'M', -1e8, 1e8),
          period: validateNumber(o.period, 'P', 0.001, 1e8),
          u: validateVector(o.u, 'u', 1),
          v: validateVector(o.v, 'v', 1),
        },
      };
    }
    const rotation =
      b.rotation_period_days != null
        ? {
            rotation_period_days: validateNumber(
              b.rotation_period_days,
              'Período de rotação',
              0.001,
              1e8,
            ),
          }
        : {};
    const stellar =
      b.kind === 'black_hole' && id === 'sun'
        ? { luminosity_solar: 0 }
        : (b.kind === 'star' || id === 'sun') && b.luminosity_solar != null
          ? { luminosity_solar: validateNumber(b.luminosity_solar, 'Luminosidade solar', 0, 1e8) }
          : {};
    const exoplanet =
      b.kind === 'planet' && ['gas', 'rock'].includes(b.exoplanet_class)
        ? { exoplanet_class: b.exoplanet_class }
        : {};
    ids.add(id);
    return {
      ...collisions.validateBody(b),
      ...(b.composition != null ? { composition: lab.projectileComposition(b.composition) } : {}),
      ...exoplanet,
      ...stellar,
      ...(b.environment != null ? { environment: lab.validate(b.environment) } : {}),
      ...catalogFields,
      ...rotation,
      ...(b.parent != null ? { parent: String(b.parent).slice(0, 80) } : {}),
      id,
      name,
      mass,
      radius: validateNumber(b.radius, 'Raio', 0.001, 1e9),
      color: b.color,
      kind: b.kind,
      position: validateVector(b.position, 'Posição', 1e8),
      velocity: validateVector(b.velocity, 'Velocidade', 1e4),
    };
  });
  if (bodies.filter((b) => !b.catalog).length > 60)
    throw new Error('O cenário excede 60 corpos dinâmicos.');
  for (const b of bodies)
    if (b.parent && (!ids.has(b.parent) || b.parent === b.id))
      throw new Error('Corpo principal do satélite inválido.');
  const time = validateNumber(data.time, 'Tempo', 0, 1e10);
  const speed = validateSimulationSpeed(data.speed ?? 35);
  const epoch = data.epoch ?? '2000-01-01T12:00:00Z';
  if (
    typeof epoch !== 'string' ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(epoch) ||
    !Number.isFinite(Date.parse(epoch)) ||
    new Date(epoch).toISOString().replace('.000Z', 'Z') !== epoch
  )
    throw new Error('Data inicial inválida.');
  const collisionsEnabled = data.collisions ?? true;
  if (typeof collisionsEnabled !== 'boolean') throw new Error('Estado de colisões inválido.');
  let reference_frame = data.reference_frame ?? null;
  if (reference_frame !== null) {
    if (typeof reference_frame !== 'object' || Array.isArray(reference_frame))
      throw new Error('Referencial do cenário inválido.');
    reference_frame = {
      position: validateVector(reference_frame.position, 'Origem', 1e8),
      velocity: validateVector(reference_frame.velocity, 'Velocidade da origem', 1e4),
      time: validateNumber(reference_frame.time, 'Época da origem', 0, 1e10),
    };
  }
  if (data.clock_version != null && data.clock_version !== 2)
    throw new Error('Versão do relógio inválida.');
  if (data.clock_version !== 2)
    for (const b of bodies)
      if (b.environment)
        migrateClock(
          b.environment,
          b.environment.civilization?.years || 0,
          time / DAYS_PER_JULIAN_YEAR,
        );
  const history = collisions.validate(data);
  const system_id = typeof data.system_id === 'string' ? data.system_id.slice(0, 80) : null;
  const interstellar = expeditions.validate(data.interstellar);
  const experiment = data.stellar_experiment;
  let stellar_experiment = null;
  if (experiment != null) {
    const { before, mode, activity, captured } = experiment;
    if (
      !before ||
      before.stellar_experiment != null ||
      typeof before.paused !== 'boolean' ||
      !['physical', 'free'].includes(mode) ||
      (activity !== null && !activities.includes(activity)) ||
      !Array.isArray(captured) ||
      captured.length > 1000 ||
      captured.some((name) => typeof name !== 'string' || name.length > 40)
    )
      throw new Error('Experimento estelar inválido.');
    const restored = parseScenario(before, { collisions, lab, expeditions });
    if (restored.system_id !== system_id || !restored.bodies.some((body) => body.id === 'sun'))
      throw new Error('Sistema de origem inválido.');
    stellar_experiment = {
      before: { ...restored, version: 1, paused: before.paused },
      mode,
      activity,
      captured: [...captured],
      encounter: parseEncounter(experiment.encounter),
    };
  }
  return {
    stellar_experiment,
    interstellar,
    system_id,
    bodies,
    time,
    speed,
    epoch,
    collisions: true,
    reference_frame,
    ...history,
    clock_version: 2,
    paused: stellar_experiment && typeof data.paused === 'boolean' ? data.paused : true,
  };
}

function parseEncounter(report) {
  if (report == null) return undefined;
  if (
    typeof report.name !== 'string' ||
    report.name.length > 40 ||
    typeof report.fragmented !== 'boolean'
  )
    throw new Error('Relatório estelar inválido.');
  return {
    name: report.name,
    fragmented: report.fragmented,
    distanceKm: validateNumber(report.distanceKm, 'Distância', 0, 1e10),
    incorporated: validateNumber(report.incorporated, 'Massa incorporada', 0, 1),
    ejected: validateNumber(report.ejected, 'Massa ejetada', 0, 1),
    energy: validateNumber(report.energy, 'Energia', 0, 1e60),
  };
}
