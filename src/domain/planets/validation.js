import { MAX_SCENARIO_DAYS } from '../../core/physics/units.js';
import { finite, MIN_COOLING_DAYS, MAX_COOLING_DAYS } from './parameters.js';
import { projectileComposition } from './composition.js';
import { gameValidate } from './civilization.js';
import { stellarSource } from '../stars/radiation.js';
import { validateStellarEffects } from './stellar-validation.js';

function validateExposure(raw, time) {
  // Há no máximo 60 corpos dinâmicos. As fontes extintas já estão somadas
  // em past_j_m2 e não precisam de um registro novo por evento.
  if (!Array.isArray(raw.sources) || raw.sources.length > 60)
    throw new Error('Lista de fontes estelares inválida.');
  const ids = new Set();
  const sources = raw.sources.map((source) => {
    const id = source?.id;
    if (typeof id !== 'string' || !id || id.length > 80 || ids.has(id) || !stellarSource(source))
      throw new Error('Fonte estelar inválida.');
    ids.add(id);
    return {
      id,
      kind: source.kind,
      energy_j_m2: finite(
        source.energy_j_m2,
        'Energia incidente',
        0,
        source.kind === 'black_hole' ? 0 : 1e50,
      ),
    };
  });
  return {
    since: finite(raw.since, 'Início da medição', 0, time),
    initial_temperature_k: finite(raw.initial_temperature_k, 'Temperatura inicial', 2.725, 1e7),
    past_j_m2: finite(raw.past_j_m2, 'Energia de fontes anteriores', 0, 1e50),
    sources,
  };
}

function validateSite(x, gas = false) {
  if (!x || !Array.isArray(x.normal) || x.normal.length !== 3)
    throw new Error('Normal do impacto inválida.');
  const site = {
    time: finite(x.time, 'Tempo', 0, MAX_SCENARIO_DAYS),
    normal: x.normal.map((v) => finite(v, 'Normal', -1, 1)),
    diameter_km: finite(x.diameter_km, 'Extensão do impacto', 0, 1e9),
    energy_j: finite(x.energy_j, 'Energia', 0, 1e50),
  };
  if (x.game_years != null) site.game_years = finite(x.game_years, 'Anos de jogo', 0, 1e15);
  if (x.fracture_radius != null)
    site.fracture_radius = finite(x.fracture_radius, 'Fratura', 0.01, 0.95);
  if (x.downrange != null) {
    if (
      !Array.isArray(x.downrange) ||
      x.downrange.length !== 3 ||
      !x.downrange.every(Number.isFinite) ||
      Math.hypot(...x.downrange) > 1.000001
    )
      throw new Error('Direção do impacto inválida.');
    site.downrange = [...x.downrange];
  }
  // Old crater records lack a material and retain the original cooling law.
  if (x.material == null && !gas) return site;
  if (
    !(gas
      ? x.material === 'gas'
      : ['rock', 'water', 'ice', 'metal', 'mixed'].includes(x.material)) ||
    typeof x.planetary !== 'boolean' ||
    typeof x.grazing !== 'boolean' ||
    Math.abs(Math.hypot(...site.normal) - 1) > 1e-5
  )
    throw new Error('Marca de impacto inválida.');
  Object.assign(site, {
    material: x.material,
    planetary: x.planetary,
    grazing: x.grazing,
    source: String(x.source || 'Projétil').slice(0, 40),
    speed_kms: finite(x.speed_kms, 'Velocidade de impacto', 0, 1e12),
    water_kg: finite(x.water_kg, 'Água entregue', 0, 1e30),
    vapor_kg: finite(x.vapor_kg, 'Vapor do impacto', 0, 1e30),
  });
  if (x.composition != null) site.composition = projectileComposition(x.composition);
  if (x.event_id != null) site.event_id = String(x.event_id).slice(0, 80);
  if (x.ejecta != null) {
    const d = x.ejecta;
    if (typeof d.batch !== 'string' || !d.batch || d.batch.length > 80)
      throw new Error('Lote de ejeção inválido.');
    /** @type {Partial<import('../../types/simulation').Ejecta>} */
    const budget = (site.ejecta = { batch: d.batch });
    for (const name of ['fallback_kg', 'orbit_kg', 'escape_kg'])
      budget[name] = finite(d[name], 'Massa ejetada', 0, 1e33);
    budget.returned_kg = finite(
      d.returned_kg,
      'Massa que retornou',
      0,
      budget.fallback_kg * 1.000001,
    );
    budget.rain_kg = finite(d.rain_kg, 'Chuva de magma', 0, budget.orbit_kg * 1.000001);
    budget.heat_j = finite(d.heat_j, 'Calor da reentrada', 0, 0.020001 * site.energy_j);
    if (d.last_day != null)
      budget.last_day = finite(d.last_day, 'Última reentrada', site.time, MAX_SCENARIO_DAYS);
  }
  return site;
}
function validate(raw, time = MAX_SCENARIO_DAYS) {
  if (!raw || raw.version !== 1) throw new Error('Estado ambiental inválido.');
  const e = { version: 1, impact_dust: finite(raw.impact_dust ?? 0, 'Poeira de impacto', 0, 1) };
  if (raw.stellar_exposure != null)
    e.stellar_exposure = validateExposure(raw.stellar_exposure, time);
  if (raw.stellar_effects != null)
    e.stellar_effects = validateStellarEffects(raw.stellar_effects, time);
  if (raw.impact_thermal != null) {
    const t = raw.impact_thermal;
    if (!t || typeof t !== 'object' || raw.model === 'giant')
      throw new Error('Reservatório de magma inválido.');
    e.impact_thermal = {
      capacity_j_k: finite(t.capacity_j_k, 'Capacidade da rocha', 1, 1e40),
      cooling_days: finite(
        t.cooling_days,
        'Resfriamento da rocha',
        MIN_COOLING_DAYS,
        MAX_COOLING_DAYS,
      ),
      resurfaced: finite(t.resurfaced, 'Crosta refundida', 0, 1),
    };
  }
  if (raw.added_co2_bar != null)
    e.added_co2_bar = finite(raw.added_co2_bar, 'CO₂ adicionado em bar', 0, 200);
  for (const [key, max] of [
    ['native_co2_bar', 200],
    ['condensed_co2_bar', 200],
    ['sunshade_percent', 100],
  ])
    if (raw[key] != null) e[key] = finite(raw[key], key, 0, max);
  if (raw.mirror_gain_percent != null)
    e.mirror_gain_percent = finite(raw.mirror_gain_percent, 'Luz adicional', 0, 400);
  if (raw.civilization != null) e.civilization = gameValidate(raw.civilization);
  if (raw.model != null && raw.model !== 'giant') throw new Error('Modelo ambiental inválido.');
  if (raw.model === 'giant') {
    e.model = 'giant';
    for (const [key, min, max] of [
      ['internal_flux_w_m2', 0, 1000],
      ['optical_depth', 0, 100],
      ['probe_pressure_bar', 1, 100],
      ['molecular_mass', 2, 5],
    ])
      e[key] = finite(raw[key], key, min, max);
    e.family = String(raw.family || 'Gigante').slice(0, 60);
    e.composition = String(raw.composition || 'H₂ / He').slice(0, 160);
  }
  for (const [key, min, max] of [
    ['temperature_k', 2.725, 1e7],
    ['dry_pressure_bar', 0, 200],
    ['greenhouse_k', 0, 2000],
    ['albedo', 0, 0.95],
    ['water_liters', 0, 1e30],
    ['added_water_liters', 0, 1e30],
    ['base_water_liters', 0, 1e30],
    ['base_mass_kg', 1, 1e33],
  ])
    e[key] = finite(raw[key], key, min, max);
  if (
    e.condensed_co2_bar &&
    (e.model === 'giant' ||
      e.dry_pressure_bar + e.condensed_co2_bar > 200.000001 ||
      e.condensed_co2_bar > (e.native_co2_bar ?? 200) + (e.added_co2_bar || 0) + 1e-8)
  )
    throw new Error('Reservatório de CO₂ inválido.');
  if (e.added_water_liters > e.water_liters || e.base_water_liters > e.water_liters)
    throw new Error('Reservatório de água inválido.');
  if (raw.impact_vapor_kg != null)
    e.impact_vapor_kg = finite(raw.impact_vapor_kg, 'Vapor excedente', 0, e.water_liters);
  if (raw.impact_storms != null) {
    if (e.model !== 'giant' || !Array.isArray(raw.impact_storms) || raw.impact_storms.length > 8)
      throw new Error('Manchas atmosféricas inválidas.');
    e.impact_storms = raw.impact_storms.map((s) => validateSite(s, true));
  }
  if (
    !Array.isArray(raw.history) ||
    raw.history.length > 180 ||
    !Array.isArray(raw.experiments) ||
    raw.experiments.length > 24 ||
    !Array.isArray(raw.craters) ||
    raw.craters.length > 16
  )
    throw new Error('Histórico ambiental inválido.');
  if (
    [...raw.history, ...raw.experiments, ...raw.craters].some(
      (x) => !x || typeof x !== 'object' || Array.isArray(x),
    )
  )
    throw new Error('Entrada ambiental inválida.');
  const sample = (x) => {
    if (!x || typeof x !== 'object' || Array.isArray(x))
      throw new Error('Amostra ambiental inválida.');
    const value = {
      temperature_k: finite(x.temperature_k, 'Temperatura', 2.725, 1e7),
      water_liters: finite(x.water_liters, 'Água', 0, 1e30),
      pressure_bar: finite(x.pressure_bar, 'Pressão', 0, 1e10),
    };
    for (const key of ['liquid_liters', 'impact_vapor_kg'])
      if (x[key] != null) value[key] = finite(x[key], key, 0, value.water_liters);
    for (const [key, max] of [
      ['population', 1e15],
      ['biosphere', 1],
      ['microbial_life', 1],
      ['technology', 6],
      ['habitability', 100],
      ['chance', 100],
      ['impact_dust', 1],
      ['ecological_stress', 1],
      ['infrastructure_damage', 1],
      ['game_years', 1e15],
    ])
      if (x[key] != null) value[key] = finite(x[key], key, 0, max);
    if (x.visual != null) {
      const v = x.visual;
      if (
        !v ||
        !v.environment ||
        !Array.isArray(v.environment.experiments) ||
        v.environment.experiments.length ||
        !Array.isArray(v.environment.history) ||
        v.environment.history.length
      )
        throw new Error('Comparação visual inválida.');
      value.visual = {
        radius: finite(v.radius, 'Raio anterior', 0.001, 1e9),
        mass: finite(v.mass, 'Massa anterior', 1e-30, 1e5),
        environment: validate(v.environment),
      };
    }
    return value;
  };
  e.history = raw.history.map((x) => ({
    time: finite(x.time, 'Tempo', 0, MAX_SCENARIO_DAYS),
    ...(x.game_years != null ? { game_years: finite(x.game_years, 'Anos de jogo', 0, 1e15) } : {}),
    ...sample(x),
  }));
  e.experiments = raw.experiments.map((x) => {
    if (
      ![
        'orbital_sunshade',
        'orbital_mirrors',
        'sphere',
        'water',
        'atmosphere',
        'giant_atmosphere',
        'meteor',
        'impact',
        'game_evolve',
        'game_settings',
        'game_colonize',
        'thermal_pulse',
        'seed_life',
        'space_project',
      ].includes(x.type)
    )
      throw new Error('Experimento salvo inválido.');
    /** @type {import('../../types/simulation').Experiment} */
    const result = {
      id: String(x.id || '').slice(0, 100),
      type: x.type,
      time: finite(x.time, 'Tempo', 0, MAX_SCENARIO_DAYS),
      description: String(x.description || '').slice(0, 500),
      before: sample(x.before),
      ...(x.after != null ? { after: sample(x.after) } : {}),
    };
    for (const key of ['energy_j', 'crater_km'])
      if (x[key] != null) result[key] = finite(x[key], key, 0, 1e50);
    if (x.thermal_energy_j != null)
      result.thermal_energy_j = finite(x.thermal_energy_j, 'Energia térmica', -1e50, 1e50);
    if (x.projectile) result.projectile = String(x.projectile).slice(0, 100);
    return result;
  });
  e.craters = raw.craters.map((x) => validateSite(x));
  return e;
}

export { validate };
