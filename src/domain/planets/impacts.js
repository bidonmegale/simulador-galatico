import { auPerDayToMetersPerSecond, SECONDS_PER_DAY } from '../../core/physics/units.js';
import { downrange } from '../collisions/contact.js';
import { YEAR_DAYS, MIN_COOLING_DAYS, MAX_COOLING_DAYS, clamp, G, MSUN } from './parameters.js';
import {
  vaporDays,
  rockTemperature,
  rockEnthalpy,
  settleCO2,
  meltFraction,
  analyse,
  supported,
  ensure,
} from './climate.js';
import { before, log } from './history.js';
import { gameEnsure } from './population.js';

// Impact ages always use simulated days. The renderer and the workbench
// share the same local cooling, wave travel and atmospheric mixing clocks.
function impactSites(body) {
  const environment = body.environment;
  return (environment?.model === 'giant' ? environment.impact_storms : environment?.craters) || [];
}
function impactState(body, site, time) {
  const environment = body.environment;
  const years = environment?.civilization?.years;
  const age = Math.max(
    0,
    time - site.time,
    site.game_years != null && years != null ? (years - site.game_years) * YEAR_DAYS : 0,
  );
  const ice = (site.composition?.water || 0) / 100;
  const metal = (site.composition?.metal || 0) / 100;
  const power = -Math.expm1(-((site.energy_j / 6e22) ** 0.32));
  const coolingDays = clamp(
    0.08 + 12 * (site.diameter_km / 100) ** 1.55 * (1 + 0.9 * metal - 0.45 * ice),
    0.08,
    100 * YEAR_DAYS,
  );
  const heat = site.material
    ? power * Math.exp(-age / coolingDays)
    : Math.min(1, site.energy_j / 1e24) * Math.exp(-age / 10);
  const mist = Math.exp(-age / vaporDays(environment));
  const stormDays = 4 + 65 * power;
  const storm = site.material === 'gas' ? power * Math.exp(-age / stormDays) : 0;
  // Shallow-water wave on a sphere with a representative, uniform depth.
  // Stop at the antipode: there is no model for coastal run-up or reflection.
  let wave = 0;
  let distance = 0;
  if (site.material === 'water' && !site.planetary) {
    const r = body.radius * 1000;
    const g = (G * body.mass * MSUN) / (r * r);
    const depth = Math.min(3800, environment.water_liters / (4000 * Math.PI * r * r));
    distance = (age * SECONDS_PER_DAY * Math.sqrt(g * depth)) / r;
    wave = power * Math.exp(-distance * 0.65) * clamp((Math.PI - distance) / 0.32, 0, 1);
  }
  return { age, ice, metal, power, coolingDays, heat, mist, stormDays, storm, wave, distance };
}
function heatImpact(body, m, q) {
  const environment = body.environment;
  if (environment.model !== 'giant') {
    // At high specific energy entrain progressively deeper rock. Match the
    // deep-shell model at 3% of the remnant and cap it at 70% by mass.
    const mass = body.mass * MSUN;
    const fullMelt = 1200 * 2500 + 400000;
    const depth = Math.min(1, Math.sqrt(q / (mass * 0.03 * fullMelt)));
    const rise = 850 + (fullMelt / 1200 - 850) * depth;
    const capacity = Math.min(mass * 0.7 * 1200, q / rise);
    if (capacity > m.capacity_j_k) {
      const area = 4 * Math.PI * (body.radius * 1000) ** 2;
      const blanket = -Math.expm1(
        -environment.dry_pressure_bar / 10 - environment.water_liters / (area * 10000),
      );
      const loss = 30000 * (1 - blanket) + 280 * blanket;
      environment.impact_thermal = {
        capacity_j_k: capacity,
        cooling_days: clamp(
          (capacity * 2500) / (area * loss) / SECONDS_PER_DAY,
          MIN_COOLING_DAYS,
          MAX_COOLING_DAYS,
        ),
        resurfaced: environment.impact_thermal?.resurfaced || 0,
      };
    }
  }
  const thermalState = environment.impact_thermal;
  environment.temperature_k = clamp(
    thermalState
      ? rockTemperature(rockEnthalpy(environment.temperature_k) + q / thermalState.capacity_j_k)
      : environment.temperature_k + q / m.capacity_j_k,
    2.725,
    1e7,
  );
  settleCO2(body);
  if (thermalState)
    thermalState.resurfaced = Math.max(
      thermalState.resurfaced,
      meltFraction(environment.temperature_k),
    );
}
function returnHeat(body, state, { packet, time }) {
  const f = packet.stream;
  const batch = (f || packet.debris).batch;
  const site = impactSites(body).find((s) => s.ejecta?.batch === batch);
  if (!site) return;
  const budget = site.ejecta;
  const kg = packet.mass * MSUN;
  // Ballistic fallback returns at its launch speed. For the inner disk use
  // a near-surface circular speed. Mass and momentum are handled by the orbit
  // engine already. No extra explosion, water delivery or biological hit.
  const speed2 = f
    ? auPerDayToMetersPerSecond(Math.hypot(...f.launch)) ** 2
    : (G * body.mass * MSUN) / (body.radius * 1000);
  const share = kg / Math.max(kg, budget.fallback_kg + budget.orbit_kg);
  const q = Math.min(0.03 * 0.5 * kg * speed2, 0.02 * site.energy_j * share);
  budget[f ? 'returned_kg' : 'rain_kg'] += kg;
  budget.heat_j += q;
  budget.last_day = time;
  heatImpact(body, analyse(body, state), q);
}
function impact(body, event, state) {
  if (!supported(body) || !(event.energy_j > 0)) return;
  const second = !!event.second_survivor && event.second_survivor === body.id;
  const contact = event.pre_contact;
  const original = second ? contact?.projectile : contact?.target;
  const projectile = second ? contact?.target : contact?.projectile;
  const normal = (event.normal || [1, 0, 0]).map((v) => (second ? -v : v));
  const incoming = event.incoming_kms?.map((v) => (second ? -v : v));
  const drift = incoming ? downrange(normal, incoming) : null;
  const incidence = Math.min(1, drift ? Math.hypot(...drift) : 0);
  const grazing = !!event.second_survivor;
  // Equal shares of the dissipated normal energy, never two full impacts.
  const energy = event.energy_j * (grazing ? 0.5 : 1);
  const environment = ensure(body, state);
  const giant = environment.model === 'giant';
  const intact = original
    ? { ...body, mass: original.mass_solar, radius: original.radius_km }
    : body;
  const prior = before(intact, state, true);
  const material = giant
    ? 'gas'
    : (second ? contact?.second_material : contact?.material) || 'rock';
  const mixture = typeof projectile?.composition === 'object' ? projectile.composition : null;
  const wet = material === 'water' || material === 'ice';
  const ice = (mixture?.water || 0) / 100;
  const water = grazing || giant ? 0 : event.delivered_water_kg || 0;
  if (water > 0) {
    environment.water_liters += water;
    environment.added_water_liters += water;
  }
  const metrics = analyse(body, state);
  const impactRadius = projectile?.radius_km ?? event.impactor_radius_km;
  const planetary = !giant && (event.ejected_mass_solar > 0 || impactRadius >= body.radius * 0.08);
  heatImpact(body, metrics, energy * 0.1);
  const civilization = gameEnsure(body);
  const area = 4 * Math.PI * (body.radius * 1000) ** 2;
  // Population and complex ecosystems are more fragile than sheltered microbes or knowledge.
  const dose = energy / Math.max(1e18, area * 2e10);
  const globalDamage = -Math.expm1(-dose);
  civilization.population *= Math.exp(
    -dose * (1 - 0.8 * civilization.habitats * (1 - civilization.infrastructure_damage)),
  );
  civilization.vegetation *= Math.exp(-dose * 0.6);
  civilization.animals *= Math.exp(-dose);
  civilization.biosphere = Math.sqrt(civilization.vegetation * civilization.animals);
  civilization.evolution *= Math.exp(-dose);
  civilization.space.health *= Math.exp(-dose * 0.1);
  civilization.recovery_years = Math.min(
    1e8,
    civilization.recovery_years + 200000 * globalDamage + 500000 * Math.log1p(dose),
  );
  civilization.microbial_life *= Math.exp(-energy / Math.max(1e18, area * 3e12));
  civilization.technology = Math.max(
    0,
    civilization.technology - globalDamage * (0.2 + 0.8 * globalDamage),
  );
  civilization.ecological_stress = 1 - (1 - civilization.ecological_stress) * (1 - globalDamage);
  civilization.infrastructure_damage =
    1 - (1 - civilization.infrastructure_damage) * (1 - globalDamage * 0.95);
  if (civilization.population < 1) {
    civilization.population = 0;
    civilization.evolution = 0;
  }
  let vapor = 0;
  if (!giant) {
    // The liquid/icy target and the projectile both control the plume.
    const air = -Math.expm1(-environment.dry_pressure_bar / 0.05);
    const minerals = (1 - 0.65 * ice) * (wet ? 0.22 : 1) * (1 - 0.35 * incidence ** 2);
    const injection = -Math.expm1((-energy * minerals) / (area * 1e9)) * air;
    environment.impact_dust = 1 - (1 - (environment.impact_dust || 0)) * (1 - injection);
    if (wet || water > 0) {
      const hot = analyse(body, state);
      const available = hot.liquid_liters + hot.ice_liters;
      const budget = (energy * (wet ? 0.045 : 0.025)) / (hot.ice_liters ? 2.834e6 : 2.5e6);
      vapor = Math.min(available, budget, wet ? Infinity : water);
      if (vapor > 0) environment.impact_vapor_kg = (environment.impact_vapor_kg || 0) + vapor;
    }
  }
  /** @type {import('../../types/simulation').ImpactSite} */
  const site = {
    time: event.time,
    game_years: civilization.years,
    normal,
    energy_j: energy,
    material,
    planetary,
    grazing,
    source: event.names?.[second ? 0 : 1] || 'Projétil',
    speed_kms: event.speed_kms,
    water_kg: water,
    vapor_kg: vapor,
    ...(event.id ? { event_id: event.id } : {}),
    ...(mixture ? { composition: { ...mixture } } : {}),
    ...(drift ? { downrange: drift } : {}),
  };
  if (event.ejecta_batch && event.ejecta_budget) {
    const { fallback, orbit, escape } = event.ejecta_budget;
    site.ejecta = {
      batch: event.ejecta_batch,
      fallback_kg: fallback.mass * MSUN,
      orbit_kg: orbit.mass * MSUN,
      escape_kg: escape.mass * MSUN,
      returned_kg: 0,
      rain_kg: 0,
      heat_j: 0,
    };
  }
  if (giant) {
    event.crater_km = 0;
    site.diameter_km = body.radius * clamp(0.12 * (energy / 1e23) ** 0.16, 0.018, 0.58);
    (environment.impact_storms ??= []).push(site);
    environment.impact_storms = environment.impact_storms.slice(-8);
    log(
      body,
      state,
      'impact',
      'O choque aqueceu a coluna de gás. A mancha de vapor e partículas se espalha pelas faixas de nuvens.',
      prior,
      { energy_j: energy, crater_km: 0 },
    );
    return;
  }
  const diameter = impactRadius * 2;
  const velocity = event.speed_kms * 1000;
  const density = second ? originalDensity(projectile) : event.impactor_density || 3000;
  const crater =
    (1.3 *
      1.161 *
      (density / 3000) ** (1 / 3) *
      (diameter * 1000) ** 0.78 *
      velocity ** 0.44 *
      Math.max(metrics.gravity, 0.001) ** -0.22) /
    1000;
  const scar =
    event.ejected_mass_solar > 0
      ? body.radius *
        Math.min(
          0.9,
          2 * Math.cbrt(event.ejected_mass_solar / (body.mass + event.ejected_mass_solar)),
        )
      : 0;
  // Oblique strikes disperse material downrange instead of digging as deeply.
  site.diameter_km = scar || Math.min(crater, body.radius * 0.9) * (1 - 0.45 * incidence ** 2);
  if (!second) event.crater_km = site.diameter_km;
  if (scar) site.fracture_radius = clamp((scar / body.radius) * 1.3, 0.32, 0.85);
  environment.craters.push(site);
  environment.craters = environment.craters.slice(-16);
  const damage =
    globalDamage < 0.001
      ? 'Efeito local'
      : globalDamage < 0.15
        ? 'Efeito regional'
        : globalDamage < 0.7
          ? 'Catástrofe global'
          : 'Impacto extremo';
  const result = grazing
    ? 'Contato rasante. Os dois mundos sobreviveram e dividiram o calor do choque.'
    : planetary
      ? 'A rocha aquecida esfria gradualmente.'
      : wet
        ? 'Vapor e material ejetado retornam à superfície conforme a temperatura.'
        : 'O material ejetado assenta e a rocha esfria.';
  log(
    body,
    state,
    'impact',
    damage +
      '. ' +
      result +
      (water ? ' Água incorporada de ' + water.toExponential(3) + ' kg.' : ''),
    prior,
    { energy_j: energy, crater_km: site.diameter_km },
  );
}
function originalDensity(record) {
  return (record.mass_solar * MSUN) / ((4 / 3) * Math.PI * (record.radius_km * 1000) ** 3);
}

export { impactSites, impactState, impact, returnHeat };
