import { incidentRadiation, stellarSource } from '../stars/radiation.js';
import { kilonovaFlux } from '../stars/kilonova-light.js';
import { SECONDS_PER_DAY } from '../../core/physics/units.js';
import { inputs } from './inputs.js';
import {
  MSUN,
  YEAR_DAYS,
  MIN_COOLING_DAYS,
  MAX_COOLING_DAYS,
  SIGMA,
  clone,
  G,
  clamp,
} from './parameters.js';
import { gameEnsure } from './population.js';

// Preserve the rounded mass at the historical density classification boundaries.
const classificationEarthMassKg = 5.972e24;
function giant(b) {
  if (!b || b.kind !== 'planet' || b.mass <= 0 || b.radius <= 0) return false;
  if (
    b.exoplanet_class === 'gas' ||
    b.environment?.model === 'giant' ||
    inputs.profiles()?.[b.name]?.model === 'giant'
  )
    return true;
  const density = (b.mass * MSUN) / ((4 / 3) * Math.PI * (b.radius * 1000) ** 3);
  return (
    b.radius >= 15000 &&
    b.mass * MSUN >= 10 * classificationEarthMassKg &&
    density >= 100 &&
    density <= 3000
  );
}
function supported(b) {
  if (!b || !['planet', 'moon'].includes(b.kind) || b.mass <= 0 || b.radius_unknown) return false;
  // O catálogo já escolheu um perfil didático, inclusive para estimativas
  // fora dos limites de massa e densidade usados nos corpos personalizados.
  if (giant(b) || (b.exoplanet_class === 'rock' && b.radius > 0)) return true;
  if (b.kind === 'moon' || ['Terra', 'Marte', 'Mercúrio', 'Vênus'].includes(b.name)) return true;
  const density = (b.mass * MSUN) / ((4 / 3) * Math.PI * (b.radius * 1000) ** 3);
  return b.mass * MSUN < 20 * classificationEarthMassKg && density >= 1200 && density <= 20000;
}
function flux(body, state) {
  if (state.flux_overrides && Number.isFinite(state.flux_overrides[body.id]))
    return state.flux_overrides[body.id];
  return (
    incidentRadiation(body, state.bodies.filter(stellarSource)).total +
    kilonovaFlux(body.environment?.stellar_effects?.fronts, state.time)
  );
}

// Relação entre o disco que intercepta a radiação e a área da esfera.
function absorbedFlux(irradiance, albedo) {
  return (irradiance * (1 - albedo)) / 4;
}
/** @param {import('../../types/simulation').CelestialBody} body
 * @param {Pick<import('../../types/simulation').SimulationState,'bodies'|'time'>} state
 * @returns {import('../../types/simulation').PlanetEnvironment|null} */
function ensure(body, state) {
  if (!supported(body)) return null;
  if (body.environment) {
    const fresh = !body.environment.civilization;
    const civilization = gameEnsure(body);
    if (fresh) civilization.years = state.time / YEAR_DAYS;
    return body.environment;
  }
  let profile = inputs.profiles()?.[body.name] || {
    temperature_k: clamp((absorbedFlux(flux(body, state), 0.3) / SIGMA) ** 0.25, 3, 1e7),
    dry_pressure_bar: 0,
    greenhouse_k: 0,
    albedo: 0.3,
    water_liters: 0,
  };
  if (giant(body) && profile.model !== 'giant') {
    profile = clone(inputs.profiles()['Júpiter']);
    profile.family = 'Gigante personalizado';
    profile.temperature_k = Math.min(
      1e7,
      (2.725 ** 4 +
        ((0.5 + 0.75 * profile.optical_depth) *
          (absorbedFlux(flux(body, state), profile.albedo) + profile.internal_flux_w_m2)) /
          SIGMA) **
        0.25,
    );
  }
  body.environment = {
    version: 1,
    ...clone(profile),
    added_water_liters: 0,
    base_water_liters: profile.water_liters,
    base_mass_kg: body.mass * MSUN,
    history: [],
    experiments: [],
    craters: [],
  };
  gameEnsure(body).years = state.time / YEAR_DAYS;
  record(body, state, true);
  return body.environment;
}
function analyseGiant(body, state) {
  const environment = body.environment;
  const temperatureKelvin = environment.temperature_k;
  const area = 4 * Math.PI * (body.radius * 1000) ** 2;
  const surfaceGravity = (G * body.mass * MSUN) / (body.radius * 1000) ** 2;
  const irradiance = flux(body, state);
  const absorbed = absorbedFlux(irradiance, environment.albedo);
  const factor = 0.5 + 0.75 * environment.optical_depth;
  const target =
    (2.725 ** 4 + (factor * (absorbed + environment.internal_flux_w_m2)) / SIGMA) ** 0.25;
  const gasConstant = 8314.462618 / environment.molecular_mass;
  const specificHeat = gasConstant * 3.5;
  const pressure = environment.probe_pressure_bar;
  const probeT = temperatureKelvin * pressure ** (2 / 7);
  const capacityArea = (1e5 / surfaceGravity) * specificHeat;
  const relaxationDays = clamp(
    (capacityArea * factor) /
      (SIGMA *
        (temperatureKelvin + target) *
        (temperatureKelvin * temperatureKelvin + target * target)) /
      SECONDS_PER_DAY,
    0.1,
    1e6,
  );
  return {
    supported: true,
    model: 'giant',
    temperature_k: temperatureKelvin,
    temperature_c: temperatureKelvin - 273.15,
    equilibrium_k: target,
    pressure_bar: pressure,
    probe_temperature_k: probeT,
    density_kg_m3: (pressure * 1e5) / (gasConstant * probeT),
    scale_height_km: (gasConstant * probeT) / surfaceGravity / 1000,
    gravity: surfaceGravity,
    flux: irradiance,
    absorbed_flux_w_m2: absorbed,
    internal_flux_w_m2: environment.internal_flux_w_m2,
    capacity_j_k: capacityArea * area,
    tau_days: relaxationDays,
    water_liters: 0,
    liquid_liters: 0,
    ice_liters: 0,
    vapor_liters: 0,
    coverage: 0,
    ice_coverage: 0,
    added_layer_m: 0,
    phase: environment.family,
    status: 'Atmosfera sem superfície sólida',
    outside: temperatureKelvin > 2000 || probeT > 2000,
  };
}
// Effective silicate enthalpy / cp. The melting interval includes 400 kJ/kg
// of latent heat; this is an educational shell reservoir, not mantle dynamics.
const meltFraction = (T) => clamp((T - 1400) / 600, 0, 1);
const rockEnthalpy = (T) => T + (400000 / 1200) * meltFraction(T);
function rockTemperature(h) {
  return h <= 1400
    ? h
    : h < 2000 + 400000 / 1200
      ? 1400 + (h - 1400) / (1 + 400000 / 1200 / 600)
      : h - 400000 / 1200;
}
// Reservoirs are expressed as the surface pressure their mass would exert as gas.
function co2Inventory(body) {
  const environment = body.environment;
  const added = environment.added_co2_bar || 0;
  const total = environment.dry_pressure_bar + (environment.condensed_co2_bar || 0);
  const native = environment.native_co2_bar ?? inputs.profiles()?.[body.name]?.native_co2_bar ?? 0;
  return Math.min(total, native + added);
}
function settleCO2(body) {
  const environment = body.environment;
  const T = environment.temperature_k;
  const old = environment.condensed_co2_bar || 0;
  if (environment.model === 'giant') return;
  const inventory = co2Inventory(body);
  if (!inventory && !old) return;
  // Approximate solid/vapor and liquid/vapor curves meet at the triple point.
  const saturation =
    T >= 304.13 ? Infinity : 5.185 * Math.exp((T < 216.59 ? 3130 : 2000) * (1 / 216.59 - 1 / T));
  const condensed = Math.max(0, inventory - saturation);
  if (condensed === old) return;
  const dry = Math.max(0, environment.dry_pressure_bar + (old - condensed));
  const c = environment.civilization;
  if (c)
    c.oxygen_percent = dry
      ? clamp((c.oxygen_percent * environment.dry_pressure_bar) / dry, 0, 100)
      : 0;
  environment.dry_pressure_bar = dry;
  environment.condensed_co2_bar = condensed;
}
function analyse(body, state) {
  if (!supported(body))
    return {
      supported: false,
      reason:
        body?.kind === 'star'
          ? 'Estrelas são plasma: este laboratório de superfície não modela sua estrutura nem intervenções.'
          : 'Sem superfície sólida conhecida neste modelo. O laboratório atende corpos rochosos, gelados e gigantes com massa e raio disponíveis.',
    };
  const environment = body.environment;
  if (!environment) return { supported: true, pending: true };
  if (environment.model === 'giant') return analyseGiant(body, state);
  const area = 4 * Math.PI * (body.radius * 1000) ** 2;
  const surfaceGravity = (G * body.mass * MSUN) / (body.radius * 1000) ** 2;
  const temperatureKelvin = environment.temperature_k;
  const irradiance =
    flux(body, state) *
    (1 + (environment.mirror_gain_percent ?? 0) / 100) *
    (1 - (environment.sunshade_percent || 0) / 100);
  const absorbed = absorbedFlux(irradiance, environment.albedo);
  const equilibriumKelvin = (2.725 ** 4 + absorbed / SIGMA) ** 0.25;
  // Water vapor amplifies an already hot atmosphere; cold, dry worlds gain little.
  const gasFraction = environment.condensed_co2_bar
    ? clamp(1 - environment.condensed_co2_bar / co2Inventory(body), 0, 1)
    : 1;
  const nativeGreenhouse =
    (environment.native_co2_bar ?? inputs.profiles()?.[body.name]?.native_co2_bar)
      ? environment.greenhouse_k * Math.sqrt(gasFraction)
      : environment.greenhouse_k;
  const greenhouse = Math.min(
    2000,
    nativeGreenhouse + 30 * Math.log1p((environment.added_co2_bar || 0) * gasFraction),
  );
  const pressureFactor = 1 - Math.exp(-environment.dry_pressure_bar / 0.1);
  const steamFeedback =
    1 +
    0.18 *
      clamp((temperatureKelvin - 310) / 100, 0, 1) *
      Math.min(1, environment.water_liters / (area * 10000));
  const target =
    equilibriumKelvin *
    (1 + (greenhouse / 255) * pressureFactor) *
    steamFeedback *
    (1 - 0.18 * (environment.impact_dust || 0));
  let saturation =
    611.657 *
    Math.exp(
      clamp(
        ((temperatureKelvin < 273.16 ? 2.834e6 : 2.5e6) / 461.5) *
          (1 / 273.16 - 1 / temperatureKelvin),
        -100,
        100,
      ),
    );
  // Impact steam is temporarily out of equilibrium. It is a subset of the
  // water inventory, never a second source of water or gravitational mass.
  const saturated =
    temperatureKelvin >= 647.096
      ? environment.water_liters
      : Math.min(environment.water_liters, (saturation * area) / Math.max(surfaceGravity, 1e-9));
  const impactVapor = Math.min(
    environment.impact_vapor_kg || 0,
    environment.water_liters - saturated,
  );
  const vapor = saturated + impactVapor;
  const condensed = Math.max(0, environment.water_liters - vapor);
  const ice = temperatureKelvin < 273.16 ? condensed : 0;
  const liquid = temperatureKelvin >= 273.16 && temperatureKelvin < 647.096 ? condensed : 0;
  const pressure = environment.dry_pressure_bar + (vapor * surfaceGravity) / area / 1e5;
  const coverage = clamp(liquid / 1000 / (area * 3800), 0, 1);
  const iceCoverage = clamp(ice / 1000 / (area * 3800), 0, 1);
  const capacityArea =
    1e7 +
    ((environment.dry_pressure_bar * 1e5) / Math.max(surfaceGravity, 1e-9)) * 1000 +
    Math.min(50, environment.water_liters / 1000 / area) *
      1000 *
      (temperatureKelvin < 273.16 ? 2100 : 4184);
  const relaxationDays = clamp(
    capacityArea /
      (SIGMA *
        (Math.max(temperatureKelvin, 30) + Math.max(target, 3)) *
        (Math.max(temperatureKelvin, 30) ** 2 + Math.max(target, 3) ** 2)) /
      SECONDS_PER_DAY,
    0.1,
    1e6,
  );
  const outside =
    temperatureKelvin > 2000 ||
    pressure > 200 ||
    environment.added_water_liters > environment.base_mass_kg * 0.010001;
  let status = outside
    ? 'Fora da faixa do modelo'
    : temperatureKelvin < 273.16
      ? 'Frio para água líquida'
      : temperatureKelvin >= 647.096
        ? 'Quente demais para água líquida'
        : !environment.water_liters
          ? 'Sem água superficial no modelo'
          : liquid > 0 && pressure >= 0.00611657
            ? 'Água líquida possível'
            : 'Água líquida não sustentada';
  const phase = !environment.water_liters
    ? 'Sem reservatório'
    : temperatureKelvin >= 647.096
      ? pressure >= 220.64
        ? 'Supercrítico / fora do modelo'
        : 'Vapor quente'
      : ice > 0
        ? 'Gelo + vapor'
        : liquid > 0
          ? 'Líquido + vapor'
          : 'Vapor';
  const thermal = environment.impact_thermal;
  if (thermal && temperatureKelvin >= 1400)
    status =
      temperatureKelvin >= 2000
        ? 'Oceano de magma · resfriamento lento'
        : 'Crosta em formação · magma residual';
  else if (environment.stellar_effects && temperatureKelvin > 1400)
    status = temperatureKelvin >= 2000 ? 'Oceano de magma' : 'Superfície parcialmente fundida';
  return {
    supported: true,
    temperature_k: temperatureKelvin,
    temperature_c: temperatureKelvin - 273.15,
    equilibrium_k: target,
    pressure_bar: pressure,
    water_liters: environment.water_liters,
    liquid_liters: liquid,
    ice_liters: ice,
    vapor_liters: vapor,
    melt_fraction: meltFraction(temperatureKelvin),
    impact_vapor_kg: impactVapor,
    coverage,
    ice_coverage: iceCoverage,
    phase,
    status,
    outside,
    gravity: surfaceGravity,
    flux: irradiance,
    absorbed_flux_w_m2: absorbed,
    capacity_j_k: thermal ? thermal.capacity_j_k : capacityArea * area,
    tau_days: thermal ? thermal.cooling_days : relaxationDays,
    added_layer_m: environment.added_water_liters / 1000 / area,
  };
}
function record(body, state, force = false) {
  const environment = body.environment;
  if (!environment) return;
  const last = environment.history.at(-1);
  if (!force && last && state.time - last.time < 0.25) return;
  const climate = analyse(body, state);
  const sample = {
    time: state.time,
    temperature_k: environment.temperature_k,
    water_liters: environment.water_liters,
    pressure_bar: climate.pressure_bar,
    game_years: environment.civilization?.years ?? state.time / YEAR_DAYS,
  };
  if (last && Object.keys(sample).every((key) => last[key] === sample[key])) return;
  environment.history.push(sample);
  environment.history = environment.history.slice(-180);
}
function formImpactMoon(body, state) {
  // The surviving packet is now a new body with the combined mass.
  delete body.environment;
  const birth = { ...state, time: body.impact_origin.formed };
  const e = ensure(body, birth);
  const capacity = body.mass * MSUN * 0.5 * 1200;
  const area = 4 * Math.PI * (body.radius * 1000) ** 2;
  e.temperature_k = 2200;
  if (body.impact_origin?.birth_a) body.color = '#fff1ae';
  e.impact_thermal = {
    capacity_j_k: capacity,
    cooling_days: clamp(
      (capacity * 2500) / (area * 30000) / SECONDS_PER_DAY,
      MIN_COOLING_DAYS,
      MAX_COOLING_DAYS,
    ),
    resurfaced: 1,
  };
  e.history = [];
  record(body, birth, true);
}
const vaporDays = (e) => 1 + 9 * -Math.expm1(-e.dry_pressure_bar / 0.3);
function relaxTemperature(body, state, days, climate = analyse(body, state)) {
  const environment = body.environment;
  const dust = environment.impact_dust || 0;
  const dustDays = YEAR_DAYS * (1 + 19 * (environment.civilization?.ecological_stress || 0));
  const settle = Math.exp(-days / dustDays);
  const fraction = Math.exp(-days / climate.tau_days);
  environment.impact_dust = dust * settle;
  if (environment.impact_vapor_kg)
    environment.impact_vapor_kg =
      climate.impact_vapor_kg * Math.exp(-days / vaporDays(environment));
  // Convolve the decaying dust column with the thermal response. Using just
  // the final dust level would skip the impact winter during a long step.
  const clear = climate.equilibrium_k / (1 - 0.18 * dust);
  const ratio = climate.tau_days / dustDays;
  const response =
    Math.abs(1 - ratio) < 1e-6
      ? (fraction * days) / climate.tau_days
      : (settle - fraction) / (1 - ratio);
  const cooling = (clear - climate.equilibrium_k) * response;
  environment.temperature_k = clamp(
    environment.impact_thermal || (environment.stellar_effects && environment.model !== 'giant')
      ? rockTemperature(
          rockEnthalpy(clear) +
            (rockEnthalpy(climate.temperature_k) - rockEnthalpy(clear)) * fraction -
            cooling,
        )
      : clear + (climate.temperature_k - clear) * fraction - cooling,
    2.725,
    1e7,
  );
  settleCO2(body);
  if (body.impact_origin?.birth_a) {
    /** @type {Array<[number,number[]]>} */
    const stops = [
      [300, [171, 170, 168]],
      [850, [29, 27, 26]],
      [1250, [161, 32, 13]],
      [1750, [255, 122, 29]],
      [2200, [255, 241, 174]],
    ];
    const i = stops.findIndex(([t]) => environment.temperature_k <= t);
    const hi = stops[i < 0 ? 4 : i];
    const lo = stops[Math.max(0, (i < 0 ? 4 : i) - 1)];
    const t = clamp((environment.temperature_k - lo[0]) / (hi[0] - lo[0] || 1), 0, 1);
    body.color =
      '#' +
      hi[1]
        .map((v, k) =>
          Math.round(lo[1][k] + (v - lo[1][k]) * t)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('');
  }
}
function visualSnapshot(body) {
  const environment = body.environment;
  return {
    radius: body.radius,
    mass: body.mass,
    environment: clone({
      ...environment,
      stellar_exposure: undefined,
      stellar_effects: environment.stellar_effects
        ? {
            ...environment.stellar_effects,
            history: [],
            fronts: [],
            fragments: environment.stellar_effects.fragments.map((moon) => ({
              ...moon,
              history: [],
            })),
          }
        : undefined,
      history: [],
      experiments: [],
      civilization: { ...environment.civilization, history: [] },
    }),
  };
}

export {
  analyse,
  relaxTemperature,
  record,
  ensure,
  supported,
  settleCO2,
  vaporDays,
  rockTemperature,
  rockEnthalpy,
  meltFraction,
  formImpactMoon,
  visualSnapshot,
  giant,
  flux,
};
