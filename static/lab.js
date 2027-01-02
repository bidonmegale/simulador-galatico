// Gerado por build_offline.cjs a partir de src/infrastructure/browser/lab.js
(function () {
  'use strict';

  // Data can arrive after startup, including inside a simulation worker.
  const inputs = {
    profiles: () => undefined,
    catalog: () => undefined,
  };

  // Orbital state uses AU, days and solar masses. Body radii stay in km.
  // See docs/tecnica/unidades.md for reference values and compatibility rounding.
  const G = 0.0002959122082855911; // AU³ / (solar mass × day²)
  const KM_PER_AU = 149597870.7;
  const METERS_PER_AU = KM_PER_AU * 1000;
  const SECONDS_PER_DAY = 86400;
  const DAYS_PER_JULIAN_YEAR = 365.25;
  // A um bilhão de anos, dois instantes consecutivos em Float64 distam cerca de 5 s.
  const MAX_SCENARIO_DAYS = 1_000_000_000 * DAYS_PER_JULIAN_YEAR;
  const LIGHT_YEARS_PER_PARSEC = 3.26156;
  const LIGHT_KM_PER_SECOND = 299792.458;

  const EARTH_RADIUS_KM = 6371;
  const SOLAR_RADIUS_KM = 695700;
  const SOLAR_MASS_KG = 1.98847e30;
  const SOLAR_LUMINOSITY_W = 3.828e26;
  const GRAVITATIONAL_CONSTANT_SI = 6.6743e-11; // m³ / (kg × s²)
  const STEFAN_BOLTZMANN_SI = 5.670374419e-8; // W / (m² × K⁴)

  // Keep multiplication before division to preserve existing trajectories.
  /** @param {number} kmPerSecond */
  function kmPerSecondToAuPerDay(kmPerSecond) {
    return (kmPerSecond * SECONDS_PER_DAY) / KM_PER_AU;
  }

  /** @param {number} auPerDay */
  function auPerDayToKmPerSecond(auPerDay) {
    return (auPerDay * KM_PER_AU) / SECONDS_PER_DAY;
  }

  /** @param {number} degrees */
  function degreesToRadians(degrees) {
    return (degrees * Math.PI) / 180;
  }

  // Kinetic energy in joules requires m/s, including returning ejecta.
  /** @param {number} auPerDay */
  function auPerDayToMetersPerSecond(auPerDay) {
    return (auPerDay * METERS_PER_AU) / SECONDS_PER_DAY;
  }

  // Unit incoming velocity projected into the contact plane. Its magnitude is sin(incidence).
  function downrange(normal, velocity) {
    const speed = Math.hypot(...velocity);
    if (!speed) return [0, 0, 0];
    const radial = normal.reduce((sum, n, k) => sum + n * velocity[k], 0);
    return velocity.map((v, k) => (v - radial * normal[k]) / speed);
  }

  // Legacy names used by the SI calculations in the planetary models.
  const MIN_COOLING_DAYS = DAYS_PER_JULIAN_YEAR;
  const MAX_COOLING_DAYS = DAYS_PER_JULIAN_YEAR * 1e7;

  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const clone = (x) => JSON.parse(JSON.stringify(x));
  function finite(v, label, min, max) {
    const n = Number(v);
    if (v === null || v === '' || typeof v === 'boolean' || !Number.isFinite(n) || n < min || n > max)
      throw new Error(`${label}: informe um valor entre ${min} e ${max}.`);
    return n;
  }

  /** @import {CelestialBody} from '../../types/simulation' */

  const compactKinds = ['black_hole', 'neutron_star', 'pulsar', 'magnetar'];
  const solarTemperatureK = 5772;

  // O mesmo emissor térmico ilustrativo vale para um remanescente criado
  // na bancada ou adicionado à órbita sem luminosidade no cenário antigo.
  const neutronRadiusKm = 12;
  const neutronLuminosity = (neutronRadiusKm / SOLAR_RADIUS_KM) ** 2 * (1e6 / solarTemperatureK) ** 4;

  /** @param {CelestialBody} body */
  function luminositySolar(body) {
    if (body.kind === 'star') return body.luminosity_solar ?? 1;
    if (body.kind === 'black_hole' || !compactKinds.includes(body.kind)) return 0;
    return body.luminosity_solar ?? neutronLuminosity;
  }

  /** @param {CelestialBody} star
   * @param {CelestialBody} planet
   * @param {Map<string, number[]>} [positions] */
  function irradiance(star, planet, positions) {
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

  /** @import {CelestialBody, StellarExposure} from '../../types/simulation' */

  /** @param {CelestialBody} body */
  function stellarSource(body) {
    return body.kind === 'star' || compactKinds.includes(body.kind);
  }

  /** Fluxo incidente numa área perpendicular aos raios, em W/m².
   * @param {CelestialBody} world
   * @param {CelestialBody[]} sources
   * @param {{sourceId:string, byWorld:Record<string, number>}} [orbitalMean]
   * @param {Map<string, number[]>} [startPositions]
   */
  function incidentRadiation(world, sources, orbitalMean, startPositions) {
    let total = 0;
    const contributions = sources.map((source) => {
      // O salto fornece a média orbital apenas para o primário. As outras
      // fontes continuam nas posições da amostra, sem duplicar o primário.
      const mean = orbitalMean?.sourceId === source.id ? orbitalMean.byWorld[world.id] : undefined;
      let flux = mean !== undefined && Number.isFinite(mean) ? mean : irradiance(source, world);
      // Regra do trapézio nos passos orbitais. Corpos recém-formados ainda
      // não têm uma posição no início do intervalo.
      if (!Number.isFinite(mean) && startPositions?.has(world.id) && startPositions.has(source.id))
        flux = (flux + irradiance(source, world, startPositions)) / 2;
      total += flux;
      return { source, flux };
    });
    return { total, contributions };
  }

  /** @param {ReturnType<typeof incidentRadiation>} radiation
   * @param {StellarExposure} [exposure] */
  function radiationReport(radiation, exposure) {
    const remaining = new Map(exposure?.sources.map((entry) => [entry.id, entry]));
    const rows = radiation.contributions.map(({ source, flux }) => {
      const entry = remaining.get(source.id);
      const sameSource = entry?.kind === source.kind;
      if (sameSource) remaining.delete(source.id);
      return { source, flux, energy_j_m2: sameSource ? entry.energy_j_m2 : 0 };
    });
    // Uma estrela substituída não pode atribuir ao buraco negro a energia
    // que já emitiu. Agrupar as fontes antigas também limita o tamanho do JSON.
    let past = exposure?.past_j_m2 ?? 0;
    for (const entry of remaining.values()) past += entry.energy_j_m2;
    return { rows, past, total: radiation.total };
  }

  /** @param {StellarExposure} exposure
   * @param {ReturnType<typeof incidentRadiation>} radiation
   * @param {number} days */
  function accumulateRadiation(exposure, radiation, days) {
    // No instante de uma troca, atualizar só a identidade das fontes.
    if (days < 0) return;
    const { rows, past } = radiationReport(radiation, exposure);
    exposure.past_j_m2 = past;
    const seconds = days * SECONDS_PER_DAY;
    exposure.sources = rows.map(({ source, flux, energy_j_m2 }) => ({
      id: source.id,
      kind: source.kind,
      energy_j_m2: energy_j_m2 + flux * seconds,
    }));
  }

  /** @import {StellarFront} from '../../types/simulation' */

  // Duas componentes inspiradas em GW170817. Os máximos e a forma da curva
  // são aproximações bolométricas, não filtros fotométricos. A largura cresce
  // com a raiz da massa, a integral com a massa. Ver docs/astronomia/quilonova.md.
  const referenceEjecta = 0.05;
  const blueComponent = { peakDays: 0.55, peakWatts: 4.7e34 };
  const redComponent = { peakDays: 3.5, peakWatts: 6e33 };
  /** @param {number} ejected Massa total ejetada em M☉. */
  const kilonovaScale = (ejected) => Math.sqrt(ejected / referenceEjecta);
  /** @param {number} ejected */
  const lightDurationDays = (ejected) => 60 * kilonovaScale(ejected);

  /** @param {number} ejected
   * @param {number} days Idade da emissão em dias. */
  function kilonovaPower(ejected, days) {
    const scale = kilonovaScale(ejected);
    /** @param {typeof blueComponent} component */
    const power = ({ peakDays, peakWatts }) => {
      const x = days / (peakDays * scale);
      return peakWatts * scale * x * Math.exp(1 - x);
    };
    if (days <= 0 || days >= lightDurationDays(ejected)) return { blue: 0, red: 0, total: 0 };
    const blueW = power(blueComponent);
    const redW = power(redComponent);
    return { blue: blueW, red: redW, total: blueW + redW };
  }

  // Integral de x exp(1 − x) entre duas idades. Para intervalos curtos,
  // 1 − (1 + h) exp(−h) perde precisão ao subtrair números quase iguais.
  /** @param {typeof blueComponent} component
   * @param {number} scale
   * @param {number} startDays
   * @param {number} endDays */
  function componentEnergy(component, scale, startDays, endDays) {
    const width = component.peakDays * scale;
    const x = startDays / width;
    const h = (endDays - startDays) / width;
    const decay = -Math.expm1(-h);
    const rise = h < 1e-4 ? h ** 2 * (0.5 - h / 3 + h ** 2 / 8) : decay - h * Math.exp(-h);
    return (
      component.peakWatts * scale * width * SECONDS_PER_DAY * Math.exp(1 - x) * (x * decay + rise)
    );
  }

  /** @param {StellarFront} front */
  const area = (front) => 4 * Math.PI * (front.distance_au * METERS_PER_AU) ** 2;

  /** Fluxo instantâneo em W/m² com atraso de propagação até o mundo.
   * @param {StellarFront[] | undefined} fronts
   * @param {number} time */
  function kilonovaFlux(fronts, time) {
    let flux = 0;
    for (const front of fronts ?? []) {
      if (front.kind === 'kilonova')
        flux += kilonovaPower(front.ejected, time - front.radiation_at).total / area(front);
    }
    return flux;
  }

  /** Energia incidente em J/m², inclusive em saltos que atravessam os dois picos.
   * @param {StellarFront} front
   * @param {number} start
   * @param {number} end */
  function kilonovaFluence(front, start, end) {
    const scale = kilonovaScale(front.ejected);
    const from = Math.max(0, start - front.radiation_at);
    const to = Math.min(lightDurationDays(front.ejected), end - front.radiation_at);
    if (to <= from) return 0;
    return (
      (componentEnergy(blueComponent, scale, from, to) +
        componentEnergy(redComponent, scale, from, to)) /
      area(front)
    );
  }

  /** @param {Pick<import('../../types/simulation').CelestialBody, 'name'|'environment'>} body
   * @returns {import('../../types/simulation').Civilization} */
  function gameEnsure(body) {
    const environment = body.environment;
    if (!environment.civilization) {
      const earth = body.name === 'Terra' && environment.model !== 'giant';
      environment.civilization = {
        version: 1,
        years: 0,
        population: earth ? 8e9 : 0,
        technology: earth ? 4 : 0,
        biosphere: earth ? 1 : 0,
        evolution: earth ? 1 : 0,
        oxygen_percent: earth ? 21 : 0,
        habitats: 0,
        ecological_stress: 0,
        infrastructure_damage: 0,
        history: [],
      };
    }
    environment.civilization.ecological_stress ??= 0;
    environment.civilization.infrastructure_damage ??= 0;
    environment.civilization.microbial_life ??= environment.civilization.biosphere;
    environment.civilization.vegetation ??= environment.civilization.biosphere;
    environment.civilization.animals ??= environment.civilization.biosphere;
    environment.civilization.recovery_years ??= 0;
    environment.civilization.strategy ??= 'balanced';
    environment.civilization.space ??= {
      industry: environment.civilization.technology >= 4 ? 100 : 0,
      health: 1,
      active: null,
      projects: {},
    };
    return environment.civilization;
  }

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
    const density = (b.mass * SOLAR_MASS_KG) / ((4 / 3) * Math.PI * (b.radius * 1000) ** 3);
    return (
      b.radius >= 15000 &&
      b.mass * SOLAR_MASS_KG >= 10 * classificationEarthMassKg &&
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
    const density = (b.mass * SOLAR_MASS_KG) / ((4 / 3) * Math.PI * (b.radius * 1000) ** 3);
    return b.mass * SOLAR_MASS_KG < 20 * classificationEarthMassKg && density >= 1200 && density <= 20000;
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
      if (fresh) civilization.years = state.time / DAYS_PER_JULIAN_YEAR;
      return body.environment;
    }
    let profile = inputs.profiles()?.[body.name] || {
      temperature_k: clamp((absorbedFlux(flux(body, state), 0.3) / STEFAN_BOLTZMANN_SI) ** 0.25, 3, 1e7),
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
            STEFAN_BOLTZMANN_SI) **
          0.25,
      );
    }
    body.environment = {
      version: 1,
      ...clone(profile),
      added_water_liters: 0,
      base_water_liters: profile.water_liters,
      base_mass_kg: body.mass * SOLAR_MASS_KG,
      history: [],
      experiments: [],
      craters: [],
    };
    gameEnsure(body).years = state.time / DAYS_PER_JULIAN_YEAR;
    record(body, state, true);
    return body.environment;
  }
  function analyseGiant(body, state) {
    const environment = body.environment;
    const temperatureKelvin = environment.temperature_k;
    const area = 4 * Math.PI * (body.radius * 1000) ** 2;
    const surfaceGravity = (GRAVITATIONAL_CONSTANT_SI * body.mass * SOLAR_MASS_KG) / (body.radius * 1000) ** 2;
    const irradiance = flux(body, state);
    const absorbed = absorbedFlux(irradiance, environment.albedo);
    const factor = 0.5 + 0.75 * environment.optical_depth;
    const target =
      (2.725 ** 4 + (factor * (absorbed + environment.internal_flux_w_m2)) / STEFAN_BOLTZMANN_SI) ** 0.25;
    const gasConstant = 8314.462618 / environment.molecular_mass;
    const specificHeat = gasConstant * 3.5;
    const pressure = environment.probe_pressure_bar;
    const probeT = temperatureKelvin * pressure ** (2 / 7);
    const capacityArea = (1e5 / surfaceGravity) * specificHeat;
    const relaxationDays = clamp(
      (capacityArea * factor) /
        (STEFAN_BOLTZMANN_SI *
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
    const surfaceGravity = (GRAVITATIONAL_CONSTANT_SI * body.mass * SOLAR_MASS_KG) / (body.radius * 1000) ** 2;
    const temperatureKelvin = environment.temperature_k;
    const irradiance =
      flux(body, state) *
      (1 + (environment.mirror_gain_percent ?? 0) / 100) *
      (1 - (environment.sunshade_percent || 0) / 100);
    const absorbed = absorbedFlux(irradiance, environment.albedo);
    const equilibriumKelvin = (2.725 ** 4 + absorbed / STEFAN_BOLTZMANN_SI) ** 0.25;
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
        (STEFAN_BOLTZMANN_SI *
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
      game_years: environment.civilization?.years ?? state.time / DAYS_PER_JULIAN_YEAR,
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
    const capacity = body.mass * SOLAR_MASS_KG * 0.5 * 1200;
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
    const dustDays = DAYS_PER_JULIAN_YEAR * (1 + 19 * (environment.civilization?.ecological_stress || 0));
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

  const baseFor = (state, id) =>
    state.interstellar?.missions.find((m) => m.target === id && m.status === 'outpost');
  const claim = (m) =>
    m?.status === 'outpost'
      ? 0.001 * (m.base?.projects.collectors || 0) + 0.5 * (m.base?.projects.dyson || 0)
      : 0;

  const SPACE_PROJECTS = [
    {
      id: 'satellites',
      name: 'Rede de satélites',
      k: 0.7,
      cost: 100,
      years: 30,
      power: 1e12,
      requires: null,
      description: 'Comunicação e primeiros painéis solares. Abre a indústria orbital.',
    },
    {
      id: 'orbital',
      name: 'Usinas orbitais',
      k: 0.95,
      cost: 10000,
      years: 500,
      power: 1e17,
      requires: 'satellites',
      description: 'Frotas de painéis e estações de montagem em órbita do planeta.',
    },
    {
      id: 'collectors',
      name: 'Coletores estelares',
      k: 1.05,
      cost: 100000,
      years: 5000,
      fraction: 0.001,
      requires: 'orbital',
      description: 'Indústria junto à estrela: coleta até 0,1% de sua luminosidade.',
    },
    {
      id: 'dyson',
      name: 'Enxame de Dyson',
      k: 1.5,
      cost: 1000000,
      years: 50000,
      fraction: 0.5,
      requires: 'collectors',
      description:
        'Amplia os coletores para até 50% da luminosidade estelar. Energia usada no espaço.',
    },
  ];
  function spacePower(body, state) {
    const civilization = body.environment.civilization;
    if (!Object.keys(civilization.space.projects).length) return 0;
    const star = state.bodies.find((b) => b.id === 'sun' && b.kind === 'star');
    if (!star || civilization.population < 1) return 0;
    const health = civilization.space.health;
    const luminosity = (star.luminosity_solar ?? 1) * SOLAR_LUMINOSITY_W;
    const claim$1 = (x) =>
      SPACE_PROJECTS.reduce((sum, p) => sum + (p.fraction || 0) * (x?.projects?.[p.id] || 0), 0);
    const total =
      state.bodies.reduce((sum, b) => sum + claim$1(b.environment?.civilization?.space), 0) +
      (claim(baseFor(state, state.system_id || 'sun')) || 0);
    return (
      health *
      SPACE_PROJECTS.reduce(
        (sum, p) =>
          sum +
          (civilization.space.projects[p.id] || 0) *
            (p.fraction
              ? luminosity * p.fraction * Math.min(1, 0.6 / Math.max(total, 1e-12))
              : p.power * Math.min(10, Math.max(0, flux(body, state)) / 1361)),
        0,
      )
    );
  }
  function advanceSpace(body, state, elapsedYears, metrics) {
    const civilization = gameEnsure(body);
    const space = civilization.space;
    const supported =
      civilization.population >= 1000000 &&
      metrics.support > 0.5 &&
      state.bodies.some((b) => b.id === 'sun' && b.kind === 'star');
    if (supported) {
      const workforce =
        Math.min(1, civilization.population / 8e9) * (1 - civilization.infrastructure_damage);
      space.industry = Math.min(
        2000000,
        space.industry +
          elapsedYears * workforce * Math.pow(10, Math.max(0, civilization.technology - 4)),
      );
      space.health = 1 - (1 - space.health) * Math.exp((-elapsedYears * workforce) / 500);
      const project = SPACE_PROJECTS.find((p) => p.id === space.active);
      if (project) {
        space.projects[project.id] = Math.min(
          1,
          (space.projects[project.id] || 0) + (elapsedYears * workforce) / project.years,
        );
        if (space.projects[project.id] >= 1) space.active = null;
      }
    } else space.health *= Math.exp(-elapsedYears / 1000);
  }

  // Fictional sandbox rules: the percentage is a game score, not a scientific probability.
  const GAME_FACTOR_TARGETS = {
    temperature: { center: 288.15, tolerance: 3 },
    pressure: 1.1,
    water: 10000, // Liquid liters per square meter of the entire surface.
    oxygen: { center: 21, tolerance: 2 }, // Partial pressure in hundredths of a bar.
    gravity: { center: 9.81, tolerance: 1 },
  };
  const bandScore = (value, { center, tolerance }, width) =>
    Math.exp(-((Math.max(0, Math.abs(value - center) - tolerance) / width) ** 2));
  const oxygenPressure = (body, c) => c.oxygen_percent * body.environment.dry_pressure_bar;
  const liquidWaterTarget = (body) =>
    4 * Math.PI * (body.radius * 1000) ** 2 * GAME_FACTOR_TARGETS.water;
  function gameMetrics(body, state, metrics = analyse(body, state)) {
    const civilization = gameEnsure(body);
    const targets = GAME_FACTOR_TARGETS;
    const temperature = bandScore(metrics.temperature_k, targets.temperature, 45);
    const pressure = Math.exp(
      -(
        Math.max(
          0,
          Math.abs(Math.log(Math.max(metrics.pressure_bar, 1e-12))) - Math.log(targets.pressure),
        ) ** 2
      ) / 3,
    );
    const water = Math.min(1, metrics.liquid_liters / liquidWaterTarget(body));
    const oxygen = bandScore(oxygenPressure(body, civilization), targets.oxygen, 15);
    const gravity = bandScore(metrics.gravity, targets.gravity, 18);
    const life = metrics.model === 'giant' ? 0 : temperature * pressure * water * gravity;
    const habitability = life * (0.4 + 0.6 * oxygen) * (1 - 0.95 * civilization.ecological_stress);
    const support =
      Math.min(
        1,
        Math.max(habitability * oxygen, civilization.habitats * 0.75) *
          (1 + civilization.technology * 0.04),
      ) *
      (1 - civilization.infrastructure_damage * 0.3);
    const landResources = 1 - 0.65 * clamp((metrics.coverage - 0.9) / 0.1, 0, 1);
    const ecology =
      (0.18 + 0.82 * civilization.biosphere) *
      (1 - 0.6 * civilization.ecological_stress) *
      landResources;
    const capacity = Math.min(
      1e15,
      (body.radius / EARTH_RADIUS_KM) ** 2 *
        (1.6e10 * habitability ** 2 * ecology + 5e8 * civilization.habitats) *
        (1 - 0.75 * civilization.infrastructure_damage),
    );
    const stages = [
      'Pré-industrial',
      'Industrial',
      'Elétrica',
      'Digital',
      'Espacial',
      'Interplanetária',
      'Interestelar',
    ];
    const technologyLevel = Math.min(6, Math.floor(civilization.technology));
    const stage = civilization.population >= 1 ? stages[technologyLevel] : 'Sem civilização';
    let life_stage =
      civilization.population >= 1
        ? 'Vida inteligente / civilização'
        : civilization.animals >= 0.05
          ? 'Vida animal'
          : civilization.vegetation >= 0.05
            ? 'Vida vegetal e fotossintética'
            : civilization.microbial_life >= 0.001
              ? 'Vida microbiana'
              : 'Sem vida estabelecida';
    if (civilization.population >= 1 && civilization.biosphere < 0.05)
      life_stage = civilization.habitats > 0 ? 'Colônia em habitats' : 'Colônia sem biosfera';
    const tips = [];
    if (metrics.model === 'giant')
      tips.push('Gigante: construa habitats flutuantes para sustentar uma colônia.');
    else {
      if (temperature < 0.6)
        tips.push(
          metrics.temperature_k < 288.15
            ? 'Mundo frio: reduza o albedo ou aumente o efeito estufa, acompanhando o equilíbrio térmico.'
            : 'Mundo quente: aumente o albedo ou reduza o efeito estufa. Vapor de água intensifica o calor acima de 37 °C.',
        );
      if (pressure < 0.6) tips.push('Aproxime a pressão atmosférica de 1 bar.');
      if (water < 0.6) tips.push('Adicione água e mantenha condições para ela ficar líquida.');
      if (oxygen < 0.6)
        tips.push(
          'Combine oxigênio e pressão: 21% funciona perto de 1 bar; pressão excessiva também torna o oxigênio prejudicial.',
        );
      if (metrics.coverage > 0.9)
        tips.push(
          'Mundo oceânico: água mantém a vida, mas a falta de terras reduz os recursos para a população. Habitats ajudam.',
        );
    }
    if (civilization.ecological_stress > 0.05)
      tips.push(
        'O clima pode melhorar antes da biosfera: a recuperação ecológica ainda limita os recursos.',
      );
    if (civilization.infrastructure_damage > 0.05)
      tips.push(
        'A infraestrutura danificada reduz a capacidade do mundo e retarda a pesquisa; uma população sustentada consegue reconstruí-la.',
      );
    if (civilization.population > capacity)
      tips.push('População acima da capacidade: melhore o ambiente ou amplie os habitats.');
    if (!tips.length)
      tips.push('Ambiente favorável: avance os anos para acompanhar a biosfera e a civilização.');
    const technology_display =
      technologyLevel === 6
        ? 6
        : Math.min(technologyLevel + 0.99, Math.round(civilization.technology * 100) / 100);
    const power_w =
      civilization.population *
        2500 *
        Math.pow(10, (civilization.technology - 4) * 1.5) *
        (1 - civilization.infrastructure_damage) +
      spacePower(body, state);
    const kardashev = power_w > 0 ? (Math.log10(power_w) - 6) / 10 : null;
    return {
      power_w,
      kardashev,
      climate_suitability: 100 * life,
      chance: 100 * life,
      habitability: 100 * habitability,
      support,
      capacity,
      stage,
      technology_display,
      life_stage,
      tips,
      ecological_stress: civilization.ecological_stress,
      infrastructure_damage: civilization.infrastructure_damage,
      factors: { temperature, pressure, water, oxygen, gravity },
    };
  }
  function gameExplanation(body, state) {
    const civilization = gameEnsure(body);
    const metrics = gameMetrics(body, state);
    const reasons = [];
    if ((body.environment.impact_dust || 0) > 0.02)
      reasons.push(
        'Poeira do impacto bloqueia parte da luz e reduz o equilíbrio térmico; ela assenta gradualmente com o tempo.',
      );
    if (civilization.recovery_years > 1)
      reasons.push(
        `Recuperação ecológica em cerca de ${Math.ceil(civilization.recovery_years).toLocaleString('pt-BR')} anos, condicionada a clima e vida sobrevivente.`,
      );
    reasons.push(
      'Fotossíntese aumenta o oxigênio gradualmente; fauna depende de produtores e oxigênio. Evolução inteligente não é garantida na natureza.',
    );
    if (civilization.population < 1)
      reasons.push(
        civilization.microbial_life > 0.001
          ? 'Microrganismos sobrevivem, mas uma nova civilização depende da recuperação da biosfera complexa e da evolução natural.'
          : 'Sem população: condições favoráveis permitem o surgimento gradual da vida, ou você pode enviar uma colônia.',
      );
    else if (metrics.support <= 0.5) {
      const labels = {
        temperature: 'temperatura',
        pressure: 'pressão',
        water: 'água líquida',
        oxygen: 'oxigênio',
        gravity: 'gravidade',
      };
      const weakest = Object.keys(labels).sort((a, b) => metrics.factors[a] - metrics.factors[b])[0];
      reasons.push(
        'A população está caindo por falta de suporte de sobrevivência; o fator natural mais limitante é ' +
          labels[weakest] +
          '. Habitats podem ajudar.',
      );
    } else if (civilization.population > metrics.capacity)
      reasons.push(
        'A população está caindo porque supera os recursos disponíveis; a capacidade atual é menor que o número de habitantes.',
      );
    else reasons.push('O suporte permite crescimento populacional até a capacidade atual do mundo.');
    if (civilization.infrastructure_damage > 0.05)
      reasons.push(
        'Infraestrutura destruída limita recursos e pesquisa. Sobreviventes com suporte e tecnologia a reconstroem gradualmente.',
      );
    if (civilization.ecological_stress > 0.05)
      reasons.push(
        'A biosfera ainda carrega sequelas do desastre: clima favorável não significa ecossistemas recuperados.',
      );
    if (
      civilization.population >= 1 &&
      civilization.technology > 0 &&
      civilization.infrastructure_damage > 0.5
    )
      reasons.push(
        'Parte do conhecimento foi preservada, mesmo com as cidades destruídas; o nível tecnológico não representa a quantidade de cidades ativas.',
      );
    return reasons;
  }
  function recordGame(body, state, force = false, interval = 5) {
    const civilization = gameEnsure(body);
    const last = civilization.history.at(-1);
    if (!force && last && civilization.years - last.years < interval - 1e-9) return false;
    const sample = {
      years: civilization.years,
      population: civilization.population,
      technology: civilization.technology,
      habitability: gameMetrics(body, state).habitability,
    };
    const sameYear = last && Math.abs(last.years - civilization.years) < 1e-9;
    if (
      sameYear &&
      last.population === sample.population &&
      last.technology === sample.technology &&
      last.habitability === sample.habitability
    )
      return false;
    if (sameYear && !force) civilization.history[civilization.history.length - 1] = sample;
    else civilization.history.push(sample);
    civilization.history = civilization.history.slice(-120);
    return true;
  }
  function gameAdvance(body, state, years, evolveClimate = false) {
    const civilization = gameEnsure(body);
    let remaining = years;
    const interval = Math.max(5, years / 100);
    if (!civilization.history.length) recordGame(body, state, true);
    // In a long post-impact jump the orbit integrator supplies a fixed
    // climate for this interval. On unpopulated, hostile bodies all changes
    // are exponential decays. Keep the normal history cadence in closed form.
    if (!evolveClimate && years > 10 && civilization.population === 0) {
      const gameMetricsSnapshot = gameMetrics(body, state);
      const survivalChance = gameMetricsSnapshot.chance / 100;
      if (survivalChance === 0) {
        const elapsed = years * (0.45 - survivalChance);
        civilization.vegetation *= Math.exp(-elapsed / 100);
        civilization.animals *= Math.exp(-elapsed / 30);
        civilization.microbial_life *= Math.exp(
          -elapsed / (gameMetricsSnapshot.factors.temperature > 0.01 ? 3000 : 300),
        );
        civilization.oxygen_percent *= Math.exp(-years / 100000);
        civilization.biosphere = Math.sqrt(civilization.vegetation * civilization.animals);
        advanceSpace(body, state, years, gameMetricsSnapshot);
        const end = civilization.years + years;
        while (civilization.years < end - 1e-9) {
          const until = civilization.history.at(-1).years + interval - civilization.years;
          civilization.years = Math.min(
            end,
            civilization.years + Math.max(1, Math.ceil((until - 1e-9) / 10)) * 10,
          );
          if (civilization.years - civilization.history.at(-1).years >= interval - 1e-9)
            civilization.history.push({
              years: civilization.years,
              population: 0,
              technology: civilization.technology,
              habitability: 0,
            });
        }
        civilization.history = civilization.history.slice(-120);
        return;
      }
    }
    while (remaining > 1e-9) {
      const stepYears = Math.min(10, remaining);
      if (evolveClimate) relaxTemperature(body, state, stepYears * DAYS_PER_JULIAN_YEAR);
      const gameMetricsSnapshot = gameMetrics(body, state);
      const survivalChance = gameMetricsSnapshot.chance / 100;
      const s = gameMetricsSnapshot.support;
      const capacity = gameMetricsSnapshot.capacity;
      const restoration = civilization.strategy === 'ecology' ? 2 : 1;
      if (survivalChance >= 0.45) {
        const recovery = Math.max(2000, civilization.recovery_years);
        civilization.ecological_stress *= Math.exp(
          (-stepYears * survivalChance * restoration) / recovery,
        );
        civilization.recovery_years = Math.max(
          0,
          civilization.recovery_years - stepYears * survivalChance * restoration,
        );
        const health = survivalChance * (1 - civilization.ecological_stress);
        const microYears = civilization.microbial_life > 0.001 ? 200 : 200000;
        civilization.microbial_life =
          1 - (1 - civilization.microbial_life) * Math.exp((-stepYears * health) / microYears);
        if (civilization.microbial_life > 0.1)
          civilization.vegetation =
            1 -
            (1 - civilization.vegetation) *
              Math.exp(
                (-stepYears * health * civilization.microbial_life * restoration) /
                  (civilization.vegetation > 0.01 ? 3000 : 1000000),
              );
        const oxygenSupply = civilization.vegetation * health;
        civilization.oxygen_percent = clamp(
          civilization.oxygen_percent +
            (23 * oxygenSupply - civilization.oxygen_percent) * (1 - Math.exp(-stepYears / 50000)),
          0,
          100,
        );
        const animalSupport =
          health *
          civilization.vegetation *
          clamp((civilization.oxygen_percent * body.environment.dry_pressure_bar) / 10, 0, 1);
        if (
          civilization.vegetation > 0.1 &&
          civilization.oxygen_percent * body.environment.dry_pressure_bar > 2
        )
          civilization.animals =
            1 -
            (1 - civilization.animals) *
              Math.exp(
                (-stepYears * animalSupport) / (civilization.animals > 0.01 ? 10000 : 2000000),
              );
        else civilization.animals *= Math.exp(-stepYears / 500);
        if (civilization.animals > 0.3 && civilization.ecological_stress < 0.1)
          civilization.evolution = Math.min(
            1,
            civilization.evolution + (stepYears * animalSupport) / 5000000,
          );
        if (
          civilization.evolution >= 1 &&
          civilization.animals >= 0.4 &&
          civilization.population === 0
        ) {
          civilization.population = 1000;
          civilization.technology = 0;
        }
      } else {
        civilization.vegetation *= Math.exp((-stepYears * (0.45 - survivalChance)) / 100);
        civilization.animals *= Math.exp((-stepYears * (0.45 - survivalChance)) / 30);
        civilization.microbial_life *= Math.exp(
          (-stepYears * (0.45 - survivalChance)) /
            (gameMetricsSnapshot.factors.temperature > 0.01 ? 3000 : 300),
        );
        civilization.oxygen_percent *= Math.exp(-stepYears / 100000);
      }
      civilization.biosphere = Math.sqrt(civilization.vegetation * civilization.animals);
      if (civilization.population > 0) {
        if (s > 0.45) {
          const workforce = Math.min(1, Math.log10(civilization.population + 1) / 8);
          const rebuildYears =
            250 + (2000 * civilization.infrastructure_damage) / (0.35 + civilization.technology / 6);
          civilization.infrastructure_damage *= Math.exp(
            (-stepYears * workforce * (0.3 + s) * (civilization.strategy === 'rebuild' ? 2 : 1)) /
              rebuildYears,
          );
        }
        if (s > 0.5 && capacity > 0) {
          const rate = 0.025 * (2 * s - 1);
          const factor = Math.exp(-rate * stepYears);
          civilization.population =
            capacity / (1 + (capacity / civilization.population - 1) * factor);
        } else civilization.population *= Math.exp(-stepYears * (0.02 + Math.max(0, 0.5 - s) * 0.3));
        if (civilization.population < 1) {
          civilization.population = 0;
          civilization.evolution = 0;
        }
        if (civilization.population >= 1000 && s > 0.5)
          civilization.technology = Math.min(
            6,
            civilization.technology +
              stepYears *
                (civilization.strategy === 'research'
                  ? 1.8
                  : civilization.strategy === 'balanced'
                    ? 1
                    : 0.6) *
                (0.00008 + 0.00015 * s) *
                Math.min(1, Math.log10(civilization.population + 1) / 9) *
                (1 - civilization.technology / 6) *
                (1 - 0.85 * civilization.infrastructure_damage),
          );
        else if (s < 0.4)
          civilization.technology = Math.max(
            0,
            civilization.technology - stepYears * 0.003 * (0.4 - s),
          );
      }
      if (civilization.technology >= 5.995) civilization.technology = 6;
      advanceSpace(body, state, stepYears, gameMetricsSnapshot);
      civilization.years += stepYears;
      remaining -= stepYears;
      if (recordGame(body, state, false, interval) && evolveClimate) record(body, state, true);
    }
    if (evolveClimate) recordGame(body, state, true);
  }
  function gameAction(body, state, data) {
    const civilization = gameEnsure(body);
    if (data.action === 'space_project') {
      if (data.project === 'pause') {
        if (!civilization.space.active) throw new Error('Nenhuma obra ativa.');
        civilization.space.active = null;
        return 'Construção espacial pausada; progresso preservado.';
      }
      const p = spaceStatus(body, state).find((p) => p.id === data.project);
      if (!p || !p.available) throw new Error(p?.reason || 'Projeto desconhecido.');
      if (!Object.hasOwn(civilization.space.projects, p.id)) {
        civilization.space.industry -= p.cost;
        civilization.space.projects[p.id] = 0;
      }
      civilization.space.active = p.id;
      return p.name + ': construção iniciada. Avance o tempo para acompanhar.';
    }
    if (data.action === 'game_settings') {
      if (
        data.strategy != null &&
        !['balanced', 'ecology', 'rebuild', 'research'].includes(data.strategy)
      )
        throw new Error('Prioridade inválida.');
      const oxygen = finite(data.oxygen_percent, 'Oxigênio (%)', 0, 100);
      const habitats = finite(data.habitats, 'Cobertura de habitats', 0, 1);
      Object.assign(civilization, {
        oxygen_percent: oxygen,
        habitats,
        strategy: data.strategy ?? civilization.strategy,
      });
      return 'Oxigênio e habitats ajustados pelas regras do jogo; sem alteração da massa gravitacional.';
    }
    if (data.action === 'game_colonize') {
      const population = finite(data.population, 'Colonos', 1, 1e12);
      const technology = finite(data.technology, 'Tecnologia', 0, 6);
      if (civilization.population + population > 1e15)
        throw new Error('Limite de população do jogo atingido.');
      civilization.population += population;
      civilization.technology = Math.max(civilization.technology, technology);
      return 'Colônia enviada. A sobrevivência depende do ambiente e dos habitats disponíveis.';
    }
    throw new Error('Ação de jogo desconhecida.');
  }
  function gameValidate(raw) {
    if (!raw || typeof raw !== 'object' || raw.version !== 1)
      throw new Error('Civilização inválida.');
    const civilization = { version: 1 };
    for (const [key, min, max] of [
      ['years', 0, 1e15],
      ['population', 0, 1e15],
      ['technology', 0, 6],
      ['biosphere', 0, 1],
      ['evolution', 0, 1],
      ['oxygen_percent', 0, 100],
      ['habitats', 0, 1],
    ])
      civilization[key] = finite(raw[key], key, min, max);
    for (const key of ['ecological_stress', 'infrastructure_damage'])
      civilization[key] = finite(raw[key] ?? 0, key, 0, 1);
    for (const key of ['vegetation', 'animals'])
      civilization[key] = finite(raw[key] ?? civilization.biosphere, key, 0, 1);
    civilization.recovery_years = finite(raw.recovery_years ?? 0, 'Recuperação', 0, 1e8);
    civilization.strategy = raw.strategy ?? 'balanced';
    if (!['balanced', 'ecology', 'rebuild', 'research'].includes(civilization.strategy))
      throw new Error('Prioridade inválida.');
    const space = raw.space ?? {
      industry: civilization.technology >= 4 ? 100 : 0,
      health: 1,
      active: null,
      projects: {},
    };
    if (
      !space ||
      typeof space !== 'object' ||
      !space.projects ||
      typeof space.projects !== 'object' ||
      Array.isArray(space.projects)
    )
      throw new Error('Infraestrutura espacial inválida.');
    civilization.space = {
      industry: finite(space.industry, 'Indústria', 0, 2000000),
      health: finite(space.health, 'Conservação orbital', 0, 1),
      active: space.active,
      projects: {},
    };
    for (const [id, value] of Object.entries(space.projects)) {
      if (!SPACE_PROJECTS.some((p) => p.id === id)) throw new Error('Projeto salvo desconhecido.');
      civilization.space.projects[id] = finite(value, 'Progresso orbital', 0, 1);
    }
    if (
      space.active !== null &&
      (!SPACE_PROJECTS.some((p) => p.id === space.active) ||
        (civilization.space.projects[space.active] || 0) >= 1)
    )
      throw new Error('Obra ativa inválida.');
    for (const p of SPACE_PROJECTS)
      if (
        (civilization.space.projects[p.id] || space.active === p.id) &&
        p.requires &&
        (civilization.space.projects[p.requires] || 0) < 1
      )
        throw new Error('Pré-requisito orbital inválido.');
    civilization.microbial_life = finite(
      raw.microbial_life ?? civilization.biosphere,
      'Vida microbiana',
      0,
      1,
    );
    if (!Array.isArray(raw.history) || raw.history.length > 120)
      throw new Error('Histórico da civilização inválido.');
    civilization.history = raw.history.map((x) => {
      if (!x || typeof x !== 'object' || Array.isArray(x))
        throw new Error('Amostra da civilização inválida.');
      return Object.fromEntries(
        [
          ['years', 1e15],
          ['population', 1e15],
          ['technology', 6],
          ['habitability', 100],
        ].map(([key, max]) => [key, finite(x[key], key, 0, max)]),
      );
    });
    return civilization;
  }

  function spaceStatus(body, state) {
    const civilization = gameEnsure(body);
    const metrics = gameMetrics(body, state);
    const star = state.bodies.some((b) => b.id === 'sun' && b.kind === 'star');
    return SPACE_PROJECTS.map((p) => {
      const progress = civilization.space.projects[p.id] || 0;
      const reason =
        progress >= 1
          ? 'Concluído'
          : civilization.space.active === p.id
            ? 'Em construção'
            : civilization.space.active
              ? 'Outra obra em andamento'
              : !star
                ? 'Requer estrela'
                : civilization.population < 1000000
                  ? 'Requer 1 milhão de habitantes'
                  : metrics.support <= 0.5
                    ? 'Requer população sustentada'
                    : p.requires && (civilization.space.projects[p.requires] || 0) < 1
                      ? 'Conclua ' + SPACE_PROJECTS.find((x) => x.id === p.requires).name
                      : (metrics.kardashev ?? -Infinity) < p.k
                        ? 'Requer Kardashev ' + p.k
                        : !Object.hasOwn(civilization.space.projects, p.id) &&
                            civilization.space.industry < p.cost
                          ? 'Capacidade industrial insuficiente'
                          : '';
      return { ...p, progress, reason, available: !reason };
    });
  }

  function before(body, state, visual = false) {
    const climate = analyse(body, state);
    const civilization = gameEnsure(body);
    const game = gameMetrics(body, state);
    return {
      temperature_k: climate.temperature_k,
      water_liters: climate.water_liters,
      liquid_liters: climate.liquid_liters,
      impact_vapor_kg: climate.impact_vapor_kg || 0,
      pressure_bar: climate.pressure_bar,
      population: civilization.population,
      biosphere: civilization.biosphere,
      microbial_life: civilization.microbial_life,
      technology: civilization.technology,
      habitability: game.habitability,
      chance: game.chance,
      ecological_stress: civilization.ecological_stress,
      infrastructure_damage: civilization.infrastructure_damage,
      game_years: civilization.years,
      impact_dust: body.environment.impact_dust || 0,
      ...(visual ? { visual: visualSnapshot(body) } : {}),
    };
  }
  function log(body, state, type, description, prior, extra = {}) {
    body.environment.experiments.push({
      id: `lab-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      type,
      time: state.time,
      description,
      before: prior,
      after: before(body, state),
      ...extra,
    });
    body.environment.experiments = body.environment.experiments.slice(-24);
    recordGame(body, state, true);
    record(body, state, true);
  }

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
      site.game_years != null && years != null ? (years - site.game_years) * DAYS_PER_JULIAN_YEAR : 0,
    );
    const ice = (site.composition?.water || 0) / 100;
    const metal = (site.composition?.metal || 0) / 100;
    const power = -Math.expm1(-((site.energy_j / 6e22) ** 0.32));
    const coolingDays = clamp(
      0.08 + 12 * (site.diameter_km / 100) ** 1.55 * (1 + 0.9 * metal - 0.45 * ice),
      0.08,
      100 * DAYS_PER_JULIAN_YEAR,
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
      const g = (GRAVITATIONAL_CONSTANT_SI * body.mass * SOLAR_MASS_KG) / (r * r);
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
      const mass = body.mass * SOLAR_MASS_KG;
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
    const kg = packet.mass * SOLAR_MASS_KG;
    // Ballistic fallback returns at its launch speed. For the inner disk use
    // a near-surface circular speed. Mass and momentum are handled by the orbit
    // engine already. No extra explosion, water delivery or biological hit.
    const speed2 = f
      ? auPerDayToMetersPerSecond(Math.hypot(...f.launch)) ** 2
      : (GRAVITATIONAL_CONSTANT_SI * body.mass * SOLAR_MASS_KG) / (body.radius * 1000);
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
        fallback_kg: fallback.mass * SOLAR_MASS_KG,
        orbit_kg: orbit.mass * SOLAR_MASS_KG,
        escape_kg: escape.mass * SOLAR_MASS_KG,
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
    return (record.mass_solar * SOLAR_MASS_KG) / ((4 / 3) * Math.PI * (record.radius_km * 1000) ** 3);
  }

  function projectileComposition(raw, type) {
    const value =
      raw ??
      (type === 'comet'
        ? { water: 70, rock: 25, metal: 5 }
        : type === 'metal'
          ? { water: 0, rock: 10, metal: 90 }
          : { water: 0, rock: 100, metal: 0 });
    const result = {};
    for (const key of ['water', 'rock', 'metal'])
      result[key] = finite(value[key], 'Composição (%)', 0, 100);
    if (Math.abs(result.water + result.rock + result.metal - 100) > 1e-6)
      throw new Error('A composição deve somar 100%.');
    return result;
  }

  function promote(body, state) {
    if (body.catalog) {
      if (state.bodies.filter((b) => !b.catalog).length >= 60)
        throw new Error('Limite de 60 corpos dinâmicos atingido.');
      body.rotation_period_days = rotationProfile(body).period;
      delete body.catalog;
      delete body.kepler;
    }
  }
  const rotations = {
    Terra: [0.99727, 23.44],
    Lua: [27.32, 1.54],
    Mercúrio: [58.65, 0.03],
    Vênus: [243.02, 177.36],
    Marte: [1.02596, 25.19],
    Júpiter: [0.41354, 3.13],
    Saturno: [0.444, 26.73],
    Urano: [0.718, 97.77],
    Netuno: [0.671, 28.32],
  };
  function rotationProfile(body) {
    if (body.name === 'J1407b' && body.exoplanet_class === 'gas') return { period: 0.6, tilt: 25 };
    if (body.kind === 'star') return { period: body.rotation_period_days ?? 25.05, tilt: 7.25 };
    const known = rotations[body.name];
    if (known) return { period: known[0], tilt: known[1] };
    return body.kind === 'moon'
      ? { period: body.rotation_period_days || body.kepler?.period || 27, tilt: 0 }
      : { period: 1, tilt: 15 };
  }
  function surfaceNormal(body, latitude, longitude, time) {
    const rotation = rotationProfile(body);
    const period = rotation.period;
    const tiltDegrees = rotation.tilt;
    const lat = degreesToRadians(latitude);
    const lon = degreesToRadians(longitude) + (time / period) * 2 * Math.PI;
    const tilt = degreesToRadians(tiltDegrees);
    const x = Math.cos(lat) * Math.cos(lon);
    const y = Math.cos(lat) * Math.sin(lon);
    const z = Math.sin(lat);
    return [x, Math.cos(tilt) * y - Math.sin(tilt) * z, Math.sin(tilt) * y + Math.cos(tilt) * z];
  }
  function radialFlightDays(body, distance, contact, speed) {
    const mu = (GRAVITATIONAL_CONSTANT_SI * body.mass * SOLAR_MASS_KG) / 1e9;
    const dr = (distance - contact) / 256;
    let seconds = 0;
    for (let i = 0; i < 256; i++) {
      const r = contact + (i + 0.5) * dr;
      seconds += dr / Math.sqrt(speed * speed + 2 * mu * (1 / r - 1 / distance));
    }
    return seconds / SECONDS_PER_DAY;
  }
  function meteorLaunchDistance(body, state, radius) {
    let distance = Math.max(body.radius * 6, 200000, body.radius + radius + 10000);
    const parent =
      body.kind === 'moon' && state.bodies.find((b) => b.id === body.parent && b.mass > 0);
    if (parent) {
      // A 200,000 km launch can lie far outside a moon's gravitational neighborhood.
      // Keep the local experiment nearby so the parent does not steal the projectile.
      const separation =
        Math.hypot(...body.position.map((v, k) => v - parent.position[k])) * KM_PER_AU;
      const hill = separation * Math.cbrt(body.mass / (3 * parent.mass));
      distance = Math.max((body.radius + radius) * 1.5, Math.min(distance, hill * 0.2));
    }
    return distance;
  }
  function gasBarPerKg(body) {
    const radius = body.radius * 1000;
    return (GRAVITATIONAL_CONSTANT_SI * body.environment.base_mass_kg) / radius ** 2 / (4 * Math.PI * radius ** 2 * 1e5);
  }
  /** @param {import('../../types/commands').CommandData['lab-action']} data */
  function apply(state, data, advanceYears) {
    const body = state.bodies.find((b) => b.id === data.target);
    if (!body) throw new Error('Corpo não encontrado.');
    const e = ensure(body, state);
    if (!e) throw new Error('Este corpo está fora do laboratório de superfície da V1.');
    const prior = before(body, state, true);
    const metrics = analyse(body, state);
    if (data.action === 'game_evolve') {
      const years = finite(data.years, 'Anos do sistema', 1, 10000000);
      if (typeof advanceYears !== 'function')
        throw new Error('O avanço global requer o motor orbital.');
      const finish = () => {
        const current = state.bodies.find((b) => b.id === data.target);
        if (current && supported(current))
          log(
            current,
            state,
            'game_evolve',
            'Todo o sistema avançou ' +
              years +
              ' anos: calendário, órbitas aproximadas, clima e civilizações. Um ano equivale a 365,25 dias.',
            prior,
          );
        return current;
      };
      const result = advanceYears(years);
      return result && typeof result.then === 'function' ? result.then(finish) : finish();
    }
    if (['game_settings', 'game_colonize', 'space_project'].includes(data.action)) {
      const description = gameAction(body, state, data);
      log(body, state, data.action, description, prior);
      return body;
    }
    if (e.model === 'giant' && ['water', 'atmosphere', 'sphere'].includes(data.action))
      throw new Error(
        'Use os controles de atmosfera gigante; não há superfície para depositar água.',
      );
    if (data.action === 'thermal_pulse') {
      const delta = finite(data.delta_k, 'Variação térmica', -500, 500);
      const next = e.temperature_k + delta;
      if (next < 2.725 || next > 2000)
        throw new Error('O pulso deve manter a temperatura entre 2,725 e 2000 K.');
      e.temperature_k = next;
      settleCO2(body);
      log(
        body,
        state,
        'thermal_pulse',
        `Pulso térmico de ${delta} K. Energia ${(delta * metrics.capacity_j_k).toExponential(3)} J; o equilíbrio permanece o mesmo. Avance o tempo para observar a recuperação.`,
        prior,
        { thermal_energy_j: delta * metrics.capacity_j_k },
      );
    } else if (data.action === 'seed_life') {
      if (e.model === 'giant')
        throw new Error('A semeadura requer uma superfície rochosa ou gelada.');
      const amount = finite(data.amount, 'Inóculo microbiano', 0.001, 1);
      const civilization = gameEnsure(body);
      civilization.microbial_life = clamp(civilization.microbial_life + amount, 0, 1);
      log(
        body,
        state,
        'seed_life',
        'Vida microbiana introduzida pelas regras do jogo. A sobrevivência depende do ambiente; não cria população, oxigênio ou vida complexa instantaneamente.',
        prior,
      );
    } else if (data.action === 'giant_atmosphere') {
      if (e.model !== 'giant') throw new Error('Este experimento requer uma atmosfera gigante.');
      const internal = finite(data.internal_flux_w_m2, 'Fluxo interno', 0, 1000);
      const optical = finite(data.optical_depth, 'Profundidade óptica', 0, 100);
      const pressure = finite(data.probe_pressure_bar, 'Pressão da camada', 1, 100);
      const albedo = finite(data.albedo, 'Albedo', 0, 0.95);
      Object.assign(e, {
        internal_flux_w_m2: internal,
        optical_depth: optical,
        probe_pressure_bar: pressure,
        albedo,
      });
      log(
        body,
        state,
        'giant_atmosphere',
        'Atmosfera gigante ajustada. A pressão seleciona a camada; o equilíbrio térmico evolui com o tempo.',
        prior,
      );
    } else if (data.action === 'orbital_sunshade') {
      if (e.model === 'giant') throw new Error('O para-sol requer uma superfície rochosa ou gelada.');
      const blocked = finite(data.blocked_percent, 'Luz solar bloqueada', 0, 100);
      promote(body, state);
      e.sunshade_percent = blocked;
      e.condensed_co2_bar ??= 0;
      log(
        body,
        state,
        'orbital_sunshade',
        blocked
          ? 'Para-sol orbital aberto com ' + blocked + '% de bloqueio.'
          : 'Para-sol orbital recolhido.',
        prior,
      );
    } else if (data.action === 'orbital_mirrors') {
      if (e.model === 'giant')
        throw new Error('Os espelhos requerem uma superfície rochosa ou gelada.');
      const gain = finite(data.gain_percent, 'Luz adicional', 0, 400);
      promote(body, state);
      e.mirror_gain_percent = gain;
      const next = analyse(body, state);
      log(
        body,
        state,
        'orbital_mirrors',
        `Espelhos orbitais: +${gain}% de luz estelar. Temperatura de destino: ${(next.equilibrium_k - 273.15).toFixed(1)} °C. Pressão seca: ${e.dry_pressure_bar.toPrecision(3)} bar.`,
        prior,
      );
    } else if (data.action === 'sphere' && data.material !== 'water') {
      const names = { oxygen: 'O₂', nitrogen: 'N₂', co2: 'CO₂' };
      if (!Object.hasOwn(names, data.material)) throw new Error('Material de esfera desconhecido.');
      const mass = finite(data.mass_kg, 'Massa da esfera', 1, 1e30);
      const delta = mass * gasBarPerKg(body);
      const pressure = e.dry_pressure_bar + delta;
      if (pressure + (e.condensed_co2_bar || 0) > 200)
        throw new Error(
          `Lançamento recusado. Com todo o gás na atmosfera, a pressão seca chegaria a ${(pressure + (e.condensed_co2_bar || 0)).toPrecision(4)} bar. O limite é 200 bar; a atmosfera já tem ${e.dry_pressure_bar.toPrecision(4)} bar.`,
        );
      if (mass > e.base_mass_kg * 0.01)
        throw new Error(
          `Lançamento recusado. Neste mundo, use uma esfera de até ${(e.base_mass_kg * 0.01).toPrecision(3)} kg (1% da massa inicial).`,
        );
      const oldPressure = e.dry_pressure_bar;
      const civilization = gameEnsure(body);
      const oxygen =
        (civilization.oxygen_percent * e.dry_pressure_bar +
          (data.material === 'oxygen' ? 100 * delta : 0)) /
        pressure;
      promote(body, state);
      body.mass += mass / SOLAR_MASS_KG;
      e.dry_pressure_bar = pressure;
      civilization.oxygen_percent = clamp(oxygen, 0, 100);
      if (data.material === 'co2') e.added_co2_bar = (e.added_co2_bar ?? 0) + delta;
      settleCO2(body);
      const next = analyse(body, state);
      log(
        body,
        state,
        'sphere',
        `Esfera de ${names[data.material]} entregue. Pressão seca: ${oldPressure.toPrecision(4)} → ${e.dry_pressure_bar.toPrecision(4)} bar. O₂ no ar: ${civilization.oxygen_percent.toPrecision(3)}%; pressão parcial de O₂: ${((civilization.oxygen_percent * e.dry_pressure_bar) / 100).toPrecision(3)} bar. Temperatura de destino: ${metrics.equilibrium_k.toFixed(1)} → ${next.equilibrium_k.toFixed(1)} K.`,
        prior,
      );
    } else if (data.action === 'water' || data.action === 'sphere') {
      const amount = finite(
        data.action === 'sphere' ? data.mass_kg : data.liters,
        'Água em litros',
        1,
        1e30,
      );
      const temperature =
        finite(data.water_temperature_c ?? 20, 'Temperatura da água em °C', 0.01, 99) + 273.15;
      if (e.added_water_liters + amount > e.base_mass_kg * 0.01)
        throw new Error(
          'A água adicionada excederia 1% da massa inicial do corpo. Essa transformação está fora do modelo de superfície.',
        );
      promote(body, state);
      const heat = amount * 4184;
      e.temperature_k += ((temperature - e.temperature_k) * heat) / (metrics.capacity_j_k + heat);
      e.water_liters += amount;
      e.added_water_liters += amount;
      body.mass += amount / SOLAR_MASS_KG;
      body.radius = Math.cbrt(body.radius ** 3 + (3 * amount) / (4 * Math.PI * 1e12));
      settleCO2(body);
      log(
        body,
        state,
        data.action === 'sphere' ? 'sphere' : 'water',
        `Água depositada suavemente: ${amount.toExponential(3)} litros. Estado predominante: ${analyse(body, state).phase}.`,
        prior,
      );
    } else if (data.action === 'atmosphere') {
      const pressure = finite(data.pressure_bar, 'Pressão seca em bar', 0, 200);
      const greenhouse = finite(data.greenhouse_k, 'Aquecimento atmosférico de referência', 0, 2000);
      const albedo = finite(data.albedo, 'Albedo', 0, 0.95);
      promote(body, state);
      Object.assign(e, {
        dry_pressure_bar: pressure,
        greenhouse_k: greenhouse,
        added_co2_bar: 0,
        condensed_co2_bar: 0,
        native_co2_bar: 0,
        albedo,
      });
      log(
        body,
        state,
        'atmosphere',
        'Parâmetros de atmosfera e reflexão alterados; o novo equilíbrio é atingido gradualmente.',
        prior,
      );
    } else if (data.action === 'meteor') {
      const comet = data.projectile_type === 'comet';
      const composition = projectileComposition(data.composition, data.projectile_type);
      const diameter = finite(data.diameter_km, 'Diâmetro em km', 0.001, 2000);
      const density = finite(data.density, 'Densidade em kg/m³', 100, 20000);
      const speed = finite(data.speed_kms, 'Velocidade de lançamento em km/s', 0.1, 200);
      const radius = diameter / 2;
      const mass = (4 / 3) * Math.PI * (radius * 1000) ** 3 * density;
      if (mass > body.mass * SOLAR_MASS_KG * 0.01 || radius > body.radius * 0.2)
        throw new Error(
          'Este projétil é grande demais para o modelo local. Reduza seu diâmetro ou densidade.',
        );
      if (
        state.bodies.length >= 1000 ||
        state.bodies.filter((b) => !b.catalog).length + (body.catalog ? 2 : 1) > 60
      )
        throw new Error('Limite de corpos atingido.');
      const targeted = 'latitude_deg' in data || 'longitude_deg' in data;
      const latitude = targeted ? finite(data.latitude_deg, 'Latitude', -90, 90) : 0;
      const longitude = targeted ? finite(data.longitude_deg, 'Longitude', -180, 180) : 0;
      promote(body, state);
      const distance = meteorLaunchDistance(body, state, radius) / KM_PER_AU;
      const id = `meteor-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const flight = radialFlightDays(body, distance * KM_PER_AU, body.radius + radius, speed);
      const normal = targeted
        ? surfaceNormal(body, latitude, longitude, state.time + flight)
        : [1, 0, 0];
      state.bodies.push({
        id,
        composition,
        name: comet ? 'Cometa experimental' : 'Meteoro experimental',
        kind: comet ? 'comet' : 'asteroid',
        parent: body.id,
        mass: mass / SOLAR_MASS_KG,
        radius,
        color: comet ? '#a6eaff' : '#ff9858',
        position: body.position.map((v, k) => v + normal[k] * distance),
        velocity: body.velocity.map((v, k) => v - kmPerSecondToAuPerDay(normal[k] * speed)),
      });
      state.collisions = true;
      state.paused = false;
      state.speed = 0.1;
      log(
        body,
        state,
        'meteor',
        targeted
          ? `${comet ? 'Cometa' : 'Meteoro'} lançado para latitude ${latitude.toFixed(2)}°, longitude ${longitude.toFixed(2)}°. Rotação prevista na chegada; perturbações podem desviar o contato.`
          : `${comet ? 'Cometa' : 'Meteoro'} lançado. Materiais e calor serão depositados na colisão.`,
        prior,
        { projectile: id },
      );
    } else throw new Error('Experimento desconhecido.');
    return body;
  }

  /** @import { Vector3 } from '../../types/simulation' */

  /**
   * Array.map preserva as três coordenadas, mas o tipo padrão perde o tamanho da tupla.
   * @param {Vector3} vector
   * @param {(component:number, axis:number)=>number} transform
   * @returns {Vector3}
   */
  function mapVector(vector, transform) {
    return /** @type {Vector3} */ (vector.map(transform));
  }

  /** @param {readonly number[]} a
   * @param {readonly number[]} b */
  const dot = (a, b) => a.reduce((sum, component, axis) => sum + component * b[axis], 0);
  /** @param {Vector3} a
   * @param {Vector3} b
   * @returns {Vector3} */
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];

  /** @import {CelestialBody} from '../../types/simulation' */

  /** @typedef {Pick<CelestialBody, 'mass'|'position'|'velocity'>} Barycenter */

  /** @template {CelestialBody | Barycenter} T
   * @param {T} primary
   * @param {CelestialBody} companion */
  function describePair(primary, companion) {
    const mass = primary.mass + companion.mass;
    const fraction = companion.mass / mass;
    const separation = mapVector(companion.position, (x, k) => x - primary.position[k]);
    const relative = mapVector(companion.velocity, (v, k) => v - primary.velocity[k]);
    const center = {
      mass,
      position: mapVector(primary.position, (x, k) => x + fraction * separation[k]),
      velocity: mapVector(primary.velocity, (v, k) => v + fraction * relative[k]),
    };
    const distanceAu = Math.hypot(...separation);
    // O centro de um grupo não tem superfície. O contato real é sempre
    // verificado entre duas estrelas, inclusive nas órbitas externas.
    const contactAu = 'radius' in primary ? (primary.radius + companion.radius) / KM_PER_AU : 0;
    const mu = G * mass;
    const speed = Math.hypot(...relative);
    const angular = cross(separation, relative);
    const parameter = dot(angular, angular) / mu;
    const inverseAxis = distanceAu > 0 ? 2 / distanceAu - speed ** 2 / mu : 0;
    // O vetor de excentricidade evita subtrair números quase iguais no caso circular.
    const eccentricity = distanceAu
      ? Math.hypot(...cross(relative, angular).map((x, k) => x / mu - separation[k] / distanceAu))
      : 1;
    const periapsisAu = parameter / (1 + eccentricity);
    const bound = inverseAxis > 0 && periapsisAu > contactAu;
    const periodDays = bound ? (2 * Math.PI) / Math.sqrt(mu * inverseAxis ** 3) : null;
    const apoapsisAu = bound ? (1 + eccentricity) / inverseAxis : null;
    return {
      primary,
      companion,
      center,
      fraction,
      separation,
      relative,
      distanceAu,
      contactAu,
      speed,
      eccentricity,
      periapsisAu,
      apoapsisAu,
      periodDays,
    };
  }

  /** Preservar o referencial de arquivos antigos com mais de uma fonte luminosa.
   * Retornar na ordem do motor de gravidade, mesmo se a companheira vier primeiro.
   * @param {CelestialBody[]} bodies */
  function stellarMembers(bodies) {
    if (!bodies.some((body) => body.binary_companion)) return null;
    const members = bodies.filter(
      (b) => (b.id === 'sun' || b.binary_companion) && stellarSource(b) && !b.catalog && b.mass > 0,
    );
    return members.length >= 2 && members.some((b) => b.id === 'sun') ? members : null;
  }

  /** @param {string} id */
  function companionNumber(id) {
    const number = Number(/^stellar-companion-(\d+)$/.exec(id)?.[1] ?? 0);
    return Number.isSafeInteger(number) ? number : 0;
  }

  /** Coordenadas de Jacobi. Cada órbita descreve uma estrela em relação
   * ao baricentro das anteriores. A ordem é a de inclusão, mesmo quando
   * o arquivo vem reordenado ou uma companheira foi removida.
   * @param {CelestialBody[]} stars */
  function describeSystem(stars) {
    const inner = describePair(stars[0], stars[1]);
    /** @type {Array<ReturnType<typeof describePair>>} */
    const orbits = [inner];
    let center = inner.center;
    for (let i = 2; i < stars.length; i++) {
      const orbit = describePair(center, stars[i]);
      orbits.push(orbit);
      center = orbit.center;
    }
    return { stars, orbits, inner, center };
  }

  /** @param {CelestialBody[]} bodies */
  function stellarSystem(bodies) {
    const members = stellarMembers(bodies);
    if (!members) return null;
    members.sort((a, b) => {
      if (a.id === 'sun') return -1;
      if (b.id === 'sun') return 1;
      return companionNumber(a.id) - companionNumber(b.id) || a.id.localeCompare(b.id);
    });
    return describeSystem(members);
  }

  /** Referência osculante para diagnósticos e saltos keplerianos. Percorrer
   * de fora para dentro até encontrar a estrela ou o grupo mais próximo.
   * A integração em dias usa todas as atrações separadamente.
   * @param {ReturnType<typeof describePair> | ReturnType<typeof describeSystem>} system
   * @param {CelestialBody} body */
  function orbitalReference(system, body) {
    const orbits = 'orbits' in system ? system.orbits : [system];
    for (let i = orbits.length - 1; i >= 0; i--) {
      const { primary, companion, distanceAu, center } = orbits[i];
      const outer = Math.hypot(...body.position.map((x, k) => x - companion.position[k]));
      if (outer < distanceAu / 2) return companion;
      const inner = Math.hypot(...body.position.map((x, k) => x - primary.position[k]));
      if (inner >= distanceAu / 2) return center;
      if (i === 0) return primary;
    }
    return system.center;
  }

  /** @import {StellarFront} from '../../types/simulation' */

  const ejectaKmPerSecond = 10000;
  const fast = { fraction: 0.2, speed: 0.3 * LIGHT_KM_PER_SECOND };
  const slow = { fraction: 0.8, speed: 0.1 * LIGHT_KM_PER_SECOND };

  // Aproximação balística. Fixar a distância na emissão torna a previsão
  // independente dos passos orbitais, da câmera e de trocas futuras do Sol.
  /** @returns {StellarFront} */
  function stellarFront(emitted, distanceAu, ejected, kilonova) {
    const arrival = (speed) => emitted + (distanceAu * KM_PER_AU) / speed / SECONDS_PER_DAY;
    return {
      emitted,
      distance_au: distanceAu,
      ejected,
      radiation_at: arrival(LIGHT_KM_PER_SECOND),
      matter_at: arrival(kilonova ? fast.speed : ejectaKmPerSecond),
      ...(kilonova ? { kind: /** @type {const} */ ('kilonova'), slow_at: arrival(slow.speed) } : {}),
      stage: 0,
    };
  }

  function supernovaFront(emitted, distanceAu, ejected) {
    return stellarFront(emitted, distanceAu, ejected, false);
  }

  function kilonovaFront(emitted, distanceAu, ejected) {
    return stellarFront(emitted, distanceAu, ejected, true);
  }

  function frontEnergy(front, trailing = false) {
    const area = 4 * Math.PI * (front.distance_au * METERS_PER_AU) ** 2;
    const component = front.kind === 'kilonova' ? (trailing ? slow : fast) : null;
    const columnKgM2 = (front.ejected * (component?.fraction ?? 1) * SOLAR_MASS_KG) / area;
    const kineticJm2 = 0.5 * columnKgM2 * ((component?.speed ?? ejectaKmPerSecond) * 1000) ** 2;
    // Só a supernova entrega um pulso luminoso. A quilonova tem curva de luz própria.
    return { columnKgM2, kineticJm2, flashJm2: component ? 0 : kineticJm2 * 0.01 };
  }

  function arrivalsThrough(fronts, time) {
    const arrivals = [];
    for (const front of fronts) {
      if (front.stage === 0 && front.radiation_at <= time)
        arrivals.push({ time: front.radiation_at, type: 'radiation', front });
      if (front.stage < 2 && front.matter_at <= time)
        arrivals.push({ time: front.matter_at, type: 'matter', front });
      if (front.kind === 'kilonova' && front.stage < 3 && front.slow_at <= time)
        arrivals.push({ time: front.slow_at, type: 'matter', front, trailing: true });
    }
    return arrivals.sort((a, b) => a.time - b.time);
  }

  function frontPending(front, time) {
    if (front.kind !== 'kilonova') return front.stage < 2;
    return front.stage < 3 || time < front.radiation_at + lightDurationDays(front.ejected);
  }

  const maxStellarEvents = 64;

  // A energia específica no referencial do centro também distingue órbitas
  // radiais ligadas e em fuga, ambas com excentricidade igual a um.
  function stellarOrbit(world, center) {
    if (!center) return null;
    const offset = mapVector(world.position, (x, i) => x - center.position[i]);
    const distance = Math.hypot(...offset);
    if (!distance || world.kind !== 'planet') return { distance_au: distance };
    const velocity = mapVector(world.velocity, (v, i) => v - center.velocity[i]);
    const mu = G * (world.mass + center.mass);
    const potential = mu / distance;
    const energy = dot(velocity, velocity) / 2 - potential;
    const angular = cross(offset, velocity);
    return {
      distance_au: distance,
      eccentricity: Math.sqrt(Math.max(0, 1 + (2 * energy * dot(angular, angular)) / (mu * mu))),
      energy_km2_s2: energy * auPerDayToKmPerSecond(1) ** 2,
      unbound: energy > 1e-9 * potential,
    };
  }

  function worldValues(world, state, climate = analyse(world, state)) {
    const environment = world.environment;
    return {
      temperature_k: climate.temperature_k,
      pressure_bar: climate.pressure_bar,
      dry_pressure_bar: environment.dry_pressure_bar,
      liquid_liters: climate.liquid_liters,
      ice_liters: climate.ice_liters,
      vapor_liters: climate.vapor_liters,
      melt_fraction: climate.melt_fraction ?? 0,
      population: environment.civilization.population,
      habitability: gameMetrics(world, state, climate).habitability,
    };
  }

  // Só copiar as grandezas relevantes a cada marco. A série de amostras do
  // clima pode se renovar sem apagar a origem ou o instante de uma chegada.
  function stellarEvent(effects, time, type, before, after, source = undefined) {
    const changes = {};
    for (const [key, value] of Object.entries(before))
      if (Number.isFinite(value) && value !== after[key] && Number.isFinite(after[key]))
        changes[key] = [value, after[key]];
    if (!Object.keys(changes).length) return;
    const entry = { time, type, changes, ...(source ? { source } : {}) };
    const history = effects.history;
    // Um satélite pode ter recebido a frente antes de seu planeta no mesmo passo.
    const index = history.findIndex((event) => event.time > time);
    if (index === -1) history.push(entry);
    else history.splice(index, 0, entry);
    if (history.length > maxStellarEvents) history.shift();
  }

  function updateOrbit(world, orbit, time, previous = undefined) {
    if (orbit?.unbound == null) return;
    const effects = world.environment.stellar_effects;
    const escaping = effects.unbound_since !== null;
    if (orbit.unbound !== escaping) {
      effects.unbound_since = orbit.unbound ? time : null;
      stellarEvent(
        effects,
        time,
        orbit.unbound ? 'escape' : 'capture',
        { unbound: Number(escaping), energy_km2_s2: previous?.energy_km2_s2 },
        { unbound: Number(orbit.unbound), energy_km2_s2: orbit.energy_km2_s2 },
      );
    }
    if (previous)
      stellarEvent(
        effects,
        time,
        'orbit',
        { eccentricity: previous.eccentricity, energy_km2_s2: previous.energy_km2_s2 },
        orbit,
      );
  }

  function startExposure(environment, time) {
    return (environment.stellar_exposure ??= {
      since: time,
      initial_temperature_k: environment.temperature_k,
      past_j_m2: 0,
      sources: [],
    });
  }

  function startStellarEffects(world, state, orbit) {
    const environment = world.environment;
    return (environment.stellar_effects ??= {
      initial: {
        ...worldValues(world, state),
        base_water_liters: environment.base_water_liters,
        distance_au: orbit?.distance_au ?? 0,
        eccentricity: orbit?.eccentricity ?? 0,
        energy_km2_s2: orbit?.energy_km2_s2 ?? 0,
      },
      history: [],
      fronts: [],
      lost_dry_kg: 0,
      lost_water_kg: 0,
      radiation_j_m2: 0,
      matter_j_m2: 0,
      resurfaced: 0,
      unbound_since: orbit?.unbound ? state.time : null,
      rings_dispersed: false,
      fragments: [],
    });
  }

  // Algumas luas e os corpos personalizados ainda não tiveram o laboratório
  // aberto. Inicializá-los com a luz anterior evita um salto de temperatura.
  // A cópia usada por Desfazer deve conservar inclusive a ausência do ambiente.
  function trackStellarWorlds(state, previous = undefined, contact = undefined) {
    const originals = new Map(previous?.map((body) => [body.id, body]));
    const previousSources = previous?.filter(stellarSource);
    const oldCenter = originals.get('sun');
    const sources = state.bodies.filter(stellarSource);
    const center = sources.find((body) => body.id === 'sun');
    const system = stellarSystem(sources);
    const oldSystem = previousSources && stellarSystem(previousSources);
    const kilonova = previous && state.stellar_experiment.kilonova;
    const explosion = kilonova || (previous && state.stellar_experiment.supernova);
    for (const body of state.bodies) {
      if (!supported(body)) continue;
      const original = originals.get(body.id);
      if (!body.environment && original)
        body.environment = ensure(original, { ...state, bodies: previous });
      const environment = ensure(body, state);
      const exposure = startExposure(environment, state.time);
      const radiation = incidentRadiation(body, sources);
      accumulateRadiation(exposure, radiation, 0);
      const orbit = stellarOrbit(body, system ? orbitalReference(system, body) : center);
      const prior =
        original &&
        stellarOrbit(original, oldSystem ? orbitalReference(oldSystem, original) : oldCenter);
      const effects = startStellarEffects(body, state, prior ?? orbit);
      // Em órbita livre o local da fusão pode ficar longe da estrela central.
      // O evento já contém o baricentro no instante exato do toque.
      if (contact) {
        const distanceAu = Math.hypot(...body.position.map((x, k) => x - contact.position[k]));
        const ejected = contact.ejected_mass_solar;
        stellarEvent(effects, state.time, 'kilonova', { ejected: 0 }, { ejected });
        if (distanceAu > 0) effects.fronts.push(kilonovaFront(state.time, distanceAu, ejected));
        continue;
      }
      // Reabrir, retomar no worker e adicionar corpos nunca repetem uma explosão.
      if (!previous) continue;
      if (original && oldCenter && center) {
        stellarEvent(
          effects,
          state.time,
          kilonova ? 'kilonova' : explosion ? 'supernova' : 'source',
          {
            flux: incidentRadiation(original, previousSources).total,
            central_mass: oldCenter.mass,
            ...(kilonova ? { ejected: 0 } : {}),
          },
          { flux: radiation.total, central_mass: center.mass, ejected: explosion?.ejected },
        );
        updateOrbit(body, orbit, state.time, prior);
      }
      if (explosion && center) {
        const distanceAu = Math.hypot(...body.position.map((x, k) => x - center.position[k]));
        const createFront = kilonova ? kilonovaFront : supernovaFront;
        if (distanceAu > 0)
          effects.fronts.push(createFront(state.time, distanceAu, explosion.ejected));
      }
    }
  }

  // A prévia só substitui as fontes. Temperatura e energia acumulada sempre
  // pertencem ao mundo real, mesmo durante a edição dos campos da estrela.
  function stellarReading(world, state, sources = state.bodies.filter(stellarSource)) {
    const radiation = incidentRadiation(world, sources);
    const body = { ...world };
    if (!body.environment) ensure(body, state);
    const exposure = body.environment?.stellar_exposure;
    const effects = body.environment?.stellar_effects;
    const transient = kilonovaFlux(effects?.fronts, state.time);
    const total = radiation.total + transient;
    const climate = analyse(body, { ...state, flux_overrides: { [body.id]: total } });
    const system = stellarSystem(state.bodies);
    const reference = system
      ? orbitalReference(system, body)
      : state.bodies.find((source) => source.id === 'sun');
    return {
      ...radiationReport(radiation, exposure),
      total,
      transient,
      climate,
      exposure,
      effects,
      orbit: stellarOrbit(body, reference),
      orbitalReference: system ? (reference.name ?? 'baricentro') : null,
      values: climate.supported && !climate.pending ? worldValues(body, state, climate) : null,
      history: body.environment?.history ?? [],
    };
  }

  const areaMeters2 = (world) => 4 * Math.PI * (world.radius * 1000) ** 2;

  // Só a parcela gasosa escapa. O CO₂ condensado continua no solo e a
  // composição do gás restante conserva a proporção de oxigênio.
  function removeDryGas(world, fraction) {
    const env = world.environment;
    const native = env.native_co2_bar ?? inputs.profiles()?.[world.name]?.native_co2_bar ?? 0;
    const co2 = native + (env.added_co2_bar || 0);
    if (co2) {
      const gaseous = Math.max(0, co2 - (env.condensed_co2_bar || 0));
      const retained = 1 - fraction * (gaseous / co2);
      env.native_co2_bar = native * retained;
      if (env.added_co2_bar) env.added_co2_bar *= retained;
    }
    env.dry_pressure_bar *= 1 - fraction;
    if (!env.dry_pressure_bar) env.civilization.oxygen_percent = 0;
  }

  function removeWater(env, kg) {
    // Um litro de água no inventário equivale a um kg, em qualquer fase.
    const retained = 1 - kg / env.water_liters;
    env.water_liters *= retained;
    env.base_water_liters *= retained;
    env.added_water_liters *= retained;
    if (env.impact_vapor_kg) env.impact_vapor_kg *= retained;
  }

  function escapeGas(world, climate, availableJm2) {
    const env = world.environment;
    if (env.model === 'giant' || availableJm2 <= 0) return;
    const effects = env.stellar_effects;
    const area = areaMeters2(world);
    const dryKg = (env.dry_pressure_bar * 1e5 * area) / climate.gravity;
    const steamKg = climate.vapor_liters;
    if (!dryKg && !steamKg) return;
    // Energia de escape por kg = GM/R. Limitar a 5% da massa original
    // protege o núcleo em cenários livres com pressões desproporcionais.
    const bindingJkg = climate.gravity * world.radius * 1000;
    const budget = Math.min(
      (availableJm2 * area) / bindingJkg,
      0.05 * env.base_mass_kg - effects.lost_dry_kg - effects.lost_water_kg,
      world.mass * SOLAR_MASS_KG * 0.05,
    );
    if (budget <= 0) return;
    // Reservar metade para cada componente e aproveitar a sobra do outro.
    const dryLost = Math.min(dryKg, Math.max(budget / 2, budget - steamKg));
    const steamLost = Math.min(steamKg, budget - dryLost);
    if (dryLost) removeDryGas(world, dryLost / dryKg);
    if (steamLost) removeWater(env, steamLost);
    effects.lost_dry_kg += dryLost;
    effects.lost_water_kg += steamLost;
    // Escape isotrópico no referencial local, sem impulso no mundo restante.
    world.mass -= (dryLost + steamLost) / SOLAR_MASS_KG;
  }

  // Regras de sobrevivência do jogo. Habitats intactos amortecem a dose,
  // micróbios resistem mais e a reconstrução usa o modelo de civilização.
  function damageLife(env, dose) {
    if (dose <= 0) return;
    const life = env.civilization;
    const protection = 0.95 * life.habitats * (1 - life.infrastructure_damage);
    const survival = Math.exp(-dose);
    life.population *= Math.exp(-dose * (1 - protection));
    life.vegetation *= Math.exp(-0.6 * dose);
    life.animals *= survival;
    life.microbial_life *= Math.exp(-0.03 * dose);
    life.biosphere = Math.sqrt(life.vegetation * life.animals);
    life.evolution *= survival;
    life.space.health *= Math.exp(-0.2 * dose);
    life.ecological_stress = 1 - (1 - life.ecological_stress) * survival;
    life.infrastructure_damage = 1 - (1 - life.infrastructure_damage) * Math.exp(-0.2 * dose);
    life.recovery_years = Math.min(1e8, life.recovery_years + 2e5 * (1 - survival));
    if (life.population < 1) {
      life.population = 0;
      life.evolution = 0;
    }
  }

  function rememberMelt(env) {
    if (env.model === 'giant') return;
    env.stellar_effects.resurfaced = Math.max(
      env.stellar_effects.resurfaced,
      meltFraction(env.temperature_k),
    );
  }

  const maxEscapeEfficiency = 0.08;

  // Sem ar seco e com o oceano em vapor, a perda da última água remove
  // a realimentação térmica em uma fração de dia. Resolver em porções de
  // até 25% do reservatório, com piso de 1,44 minuto para o resíduo.
  function steamStepDays(world, climate) {
    const env = world.environment;
    const excess = climate.absorbed_flux_w_m2 - 400;
    if (
      env.model === 'giant' ||
      !env.water_liters ||
      env.dry_pressure_bar ||
      climate.temperature_k < 1200 ||
      excess <= 0
    )
      return Infinity;
    const lost = env.stellar_effects.lost_dry_kg + env.stellar_effects.lost_water_kg;
    if (lost >= 0.05 * env.base_mass_kg) return Infinity;
    const bindingJkg = climate.gravity * world.radius * 1000;
    const lossKgDay =
      (maxEscapeEfficiency * excess * SECONDS_PER_DAY * areaMeters2(world)) / bindingJkg;
    return Math.max(0.001, env.water_liters / (4 * lossKgDay));
  }

  function evolveSurface(world, state, days, previous) {
    const env = world.environment;
    if (env.model === 'giant') return;
    const meanKelvin = (previous.temperature_k + env.temperature_k) / 2;
    // Sem espectro XUV, usar apenas o excesso de fluxo absorvido acima
    // de 400 W/m² e ativar o escape gradualmente entre 400 e 1.200 K.
    const excess = Math.max(0, previous.absorbed_flux_w_m2 - 400);
    const efficiency = maxEscapeEfficiency * clamp((meanKelvin - 400) / 800, 0, 1);
    if (efficiency * excess > 0 && (env.dry_pressure_bar || env.water_liters))
      escapeGas(world, analyse(world, state), efficiency * excess * days * SECONDS_PER_DAY);
    damageLife(env, days * (Math.max(0, meanKelvin - 350) / 600) ** 2);
    rememberMelt(env);
  }

  function depositPulse(world, state, type, incidentJm2) {
    const env = world.environment;
    const climate = analyse(world, state);
    const light = type === 'radiation';
    // Um disco intercepta a frente, uma esfera reparte o efeito. Os fatores
    // de acoplamento são escalas jogáveis, não uma simulação hidrodinâmica.
    const meanJm2 = incidentJm2 / 4;
    const heatJm2 = meanJm2 * (light ? 2e-6 * (1 - env.albedo) : 1e-8);
    const increase = (heatJm2 * areaMeters2(world)) / climate.capacity_j_k;
    env.temperature_k = Math.min(
      1e7,
      env.model === 'giant'
        ? env.temperature_k + increase
        : rockTemperature(rockEnthalpy(env.temperature_k) + increase),
    );
    settleCO2(world);
    escapeGas(world, analyse(world, state), meanJm2 * (light ? 2e-6 : 4e-8));
    damageLife(env, heatJm2 / 1e10);
    rememberMelt(env);
  }

  function hasRings(world) {
    return (
      world.kind === 'planet' &&
      (world.name === 'Saturno' ||
        world.name === 'Urano' ||
        (world.name === 'J1407b' && world.exoplanet_class === 'gas'))
    );
  }

  function disperseRings(world, columnKgM2, time) {
    const effects = world.environment.stellar_effects;
    // Limiar do jogo para dispersão das partículas dos anéis nativos.
    if (!hasRings(world) || effects.rings_dispersed || columnKgM2 < 1e4) return;
    effects.rings_dispersed = true;
    stellarEvent(effects, time, 'rings', { rings: 1 }, { rings: 0 });
  }

  function breaksMoon(moon, state, kineticJm2) {
    if (moon.kind !== 'moon' || !moon.parent || moon.debris || moon.stream) return false;
    const radius = moon.radius * 1000;
    // Energia de ligação de uma esfera uniforme. Apenas 0,01% da energia
    // interceptada produz trabalho de fragmentação neste modelo ilustrativo.
    const binding = (3 * GRAVITATIONAL_CONSTANT_SI * (moon.mass * SOLAR_MASS_KG) ** 2) / (5 * radius);
    if (kineticJm2 * Math.PI * radius ** 2 * 1e-4 < binding) return false;
    const host = state.bodies.find((body) => body.id === moon.parent);
    // Um sistema local de fragmentos em evolução ainda depende do satélite.
    return (
      host?.kind === 'planet' &&
      host.environment?.stellar_effects &&
      !state.bodies.some((body) => body.parent === moon.id)
    );
  }

  // Resolver depois da atualização de todos os mundos para não depender
  // da ordem no catálogo. Uma faixa representa a massa inteira de cada lua.
  function formBelt(state, moon, time) {
    const planet = state.bodies.find((body) => body.id === moon.parent);
    const effects = planet.environment.stellar_effects;
    const orbit =
      moon.kepler?.a ?? Math.hypot(...moon.position.map((x, k) => x - planet.position[k]));
    const massKg = moon.mass * SOLAR_MASS_KG;
    const satellite = moon.environment.stellar_effects;
    stellarEvent(satellite, time, 'fragmentation', { moon_kg: massKg }, { moon_kg: 0 });
    effects.fragments.push({
      id: moon.id,
      name: moon.name,
      since: moon.environment.stellar_exposure.since,
      time,
      mass_kg: massKg,
      orbit_km: Math.max(planet.radius, orbit * KM_PER_AU),
      history: satellite.history,
    });
    stellarEvent(effects, time, 'belt', { debris_kg: 0 }, { debris_kg: massKg }, moon.name);
    // As luas de catálogo nunca contribuíam para a gravidade coletiva.
    // Nas dinâmicas, o monopolo do cinturão acompanha o planeta e conserva
    // o momento linear do par, sem adicionar uma partícula por fragmento.
    if (!moon.catalog) {
      const total = planet.mass + moon.mass;
      planet.velocity = planet.velocity.map(
        (v, k) => v + ((moon.velocity[k] - v) * moon.mass) / total,
      );
      planet.mass = total;
    }
    state.bodies.splice(state.bodies.indexOf(moon), 1);
  }

  function recordTransitions(world, state, previous, current) {
    const effects = world.environment.stellar_effects;
    const note = (type, fields) => {
      const before = Object.fromEntries(fields.map((key) => [key, previous[key]]));
      stellarEvent(effects, state.time, type, before, current);
    };
    const water = ['temperature_k', 'liquid_liters', 'ice_liters', 'vapor_liters'];
    if (current.ice_liters && !previous.ice_liters) note('freeze', water);
    if (previous.ice_liters && current.liquid_liters) note('thaw', water);
    const condensed = (m) => m.liquid_liters + m.ice_liters;
    if (condensed(previous) && !condensed(current)) note('evaporation', water);
    if (!condensed(previous) && condensed(current)) note('condensation', water);
    if (!previous.melt_fraction && current.melt_fraction)
      note('melting', ['temperature_k', 'melt_fraction']);
    if (previous.melt_fraction && !current.melt_fraction)
      note('solidification', ['temperature_k', 'melt_fraction']);
    if (previous.dry_pressure_bar && !current.dry_pressure_bar)
      note('airLoss', ['dry_pressure_bar', 'pressure_bar']);
    if (previous.population >= 1 && current.population < 1) {
      note('extinction', ['population', 'habitability']);
      recordGame(world, state, true);
    }
  }

  // O tempo de relaxação depende de T³. Extrapolar o valor de uma superfície
  // incandescente pelo dia inteiro faria uma explosão mais forte esfriar mais.
  // Reavaliar o balanço a cada ~2% de variação, sem alterar o passo da órbita.
  function evolveTemperature(world, state, days, initial) {
    let climate = initial;
    let remaining = days;
    for (let step = 0; remaining > 0; step++) {
      const temperature = climate.temperature_k;
      const difference = Math.abs(climate.equilibrium_k - temperature);
      const limit = 0.02 * Math.max(temperature, 30);
      const thermal = difference <= limit ? remaining : (climate.tau_days * limit) / difference;
      const interval =
        step >= 768 ? remaining : Math.min(remaining, thermal, steamStepDays(world, climate));
      relaxTemperature(world, state, interval, climate);
      evolveSurface(world, state, interval, climate);
      remaining -= interval;
      if (remaining > 0) climate = analyse(world, state);
    }
  }

  function elapsedClimate(world, state, days) {
    const env = world.environment;
    const effects = env.stellar_effects;
    const initial = analyse(world, state);
    const previous = worldValues(world, state, initial);
    const loss = effects.lost_dry_kg + effects.lost_water_kg;
    evolveTemperature(world, state, days, initial);
    gameAdvance(world, state, days / DAYS_PER_JULIAN_YEAR);
    const current = worldValues(world, state);
    if (!loss && effects.lost_dry_kg + effects.lost_water_kg)
      stellarEvent(effects, state.time, 'gasEscape', { lost_dry_kg: 0, lost_water_kg: 0 }, effects);
    recordTransitions(world, state, previous, current);
  }

  // A média orbital não inclui a luz transitória. Integrar a curva no
  // intervalo retardado evita perder um pico inteiro em um salto de anos.
  // Subdividir só a fase luminosa para o clima acompanhar o aquecimento.
  function evolveInLight(world, interval, start, end, fronts) {
    const effects = world.environment.stellar_effects;
    const baseline = interval.flux_overrides[world.id];
    while (start < end) {
      let until = end;
      for (const front of fronts) {
        const age = start - front.radiation_at;
        const duration = lightDurationDays(front.ejected);
        if (age >= 0 && age < duration)
          until = Math.min(until, start + duration / 4000 + age / 24, front.radiation_at + duration);
      }
      // Na última fração de dia a soma pode arredondar para a própria data.
      if (until <= start) until = end;
      let energy = 0;
      for (const front of fronts) energy += kilonovaFluence(front, start, until);
      if (energy) effects.kilonova_j_m2 = (effects.kilonova_j_m2 ?? 0) + energy;
      interval.time = until;
      interval.flux_overrides[world.id] = baseline + energy / ((until - start) * SECONDS_PER_DAY);
      elapsedClimate(world, interval, until - start);
      start = until;
    }
    interval.flux_overrides[world.id] = baseline;
  }

  function receiveFront(world, state, arrival) {
    const { type, front, time, trailing } = arrival;
    const effects = world.environment.stellar_effects;
    const light = type === 'radiation';
    const kilonova = front.kind === 'kilonova';
    if (kilonova && light) {
      front.stage = 1;
      stellarEvent(effects, time, type, { light_received: 0 }, { light_received: 1 }, 'Quilonova');
      return false;
    }
    const { flashJm2, kineticJm2, columnKgM2 } = frontEnergy(front, trailing);
    const energy = light ? flashJm2 : kineticJm2;
    const energyKey = light ? 'radiation_j_m2' : 'matter_j_m2';
    const measure = () => ({
      ...worldValues(world, state),
      lost_dry_kg: effects.lost_dry_kg,
      lost_water_kg: effects.lost_water_kg,
      [energyKey]: effects[energyKey],
    });
    const previous = measure();
    depositPulse(world, state, type, energy);
    effects[energyKey] += energy;
    front.stage = light ? 1 : trailing ? 3 : 2;
    const current = measure();
    const source = kilonova ? (trailing ? 'Lenta' : 'Rápida') : undefined;
    stellarEvent(effects, time, type, previous, current, source);
    recordTransitions(world, state, previous, current);
    record(world, state, true);
    recordGame(world, state, true);
    if (light) return false;
    disperseRings(world, columnKgM2, time);
    return breaksMoon(world, state, kineticJm2);
  }

  function advanceStellarWorld(world, state, start, radiation, center, landings) {
    const env = world.environment;
    let elapsed = Math.max(start, world.impact_origin?.formed ?? 0);
    const exposure = startExposure(env, elapsed);
    const orbit = stellarOrbit(world, center);
    const effects = startStellarEffects(world, state, orbit);
    const fronts = effects.fronts.filter(
      (front) =>
        front.kind === 'kilonova' && front.radiation_at < state.time && frontPending(front, start),
    );
    const interval = { ...state };
    const evolveTo = (time) => {
      interval.time = time;
      const days = time - elapsed;
      if (days <= 0) return;
      accumulateRadiation(exposure, radiation, days);
      if (fronts.length) evolveInLight(world, interval, elapsed, time, fronts);
      else elapsedClimate(world, interval, days);
      elapsed = time;
    };
    // Atravessar um pulso em um salto longo ainda registra o instante exato.
    // Calor, vida e energia incidente evoluem em ambos os lados de cada chegada.
    const events = [
      ...arrivalsThrough(effects.fronts, state.time),
      ...landings.filter((landing) => landing.host === world),
    ];
    if (events.length) {
      events.sort((a, b) => a.time - b.time);
      for (const event of events) {
        evolveTo(event.time);
        if ('host' in event) returnHeat(world, interval, event);
        else if (receiveFront(world, interval, event)) return event.time;
      }
    }
    evolveTo(state.time);
    // A emissão pode continuar por semanas após a chegada da matéria.
    if (effects.fronts.length > 1)
      effects.fronts = effects.fronts.filter(
        (front, index, all) => index === all.length - 1 || frontPending(front, state.time),
      );
    updateOrbit(world, orbit, state.time);
    record(world, state);
    return null;
  }

  function advance(state, days, landings = [], startPositions = undefined) {
    landings.sort((a, b) => a.time - b.time);
    const start = Math.max(0, state.time - days);
    const sources = state.bodies.filter(stellarSource);
    const center = sources.find((body) => body.id === 'sun');
    const system = stellarSystem(sources);
    const brokenMoons = [];
    let massChanged = false;
    // Reutilizar o mesmo fluxo nas consultas de clima, vida e projetos deste
    // intervalo. A tabela temporária não faz parte do cenário salvo.
    const interval = { ...state, flux_overrides: Object.create(null) };
    for (const body of state.bodies) {
      if (!supported(body)) continue;
      const radiation = incidentRadiation(body, sources, state.orbitalMean, startPositions);
      interval.flux_overrides[body.id] = state.flux_overrides?.[body.id] ?? radiation.total;
      ensure(body, { ...interval, time: start });
      gameEnsure(body).years = start / DAYS_PER_JULIAN_YEAR;
      if (state.stellar_experiment || body.environment.stellar_effects) {
        const mass = body.mass;
        const reference = system ? orbitalReference(system, body) : center;
        const brokenAt = advanceStellarWorld(body, interval, start, radiation, reference, landings);
        if (brokenAt != null) brokenMoons.push({ body, time: brokenAt });
        if (body.mass !== mass && !body.catalog) massChanged = true;
        continue;
      }
      let elapsed = 0;
      for (const landing of landings) {
        if (landing.host !== body) continue;
        const at = clamp(landing.time - start, elapsed, days);
        relaxTemperature(body, interval, at - elapsed);
        returnHeat(body, interval, landing);
        elapsed = at;
      }
      const coolingDays = Math.min(
        days - elapsed,
        Math.max(0, state.time - (body.impact_origin?.formed ?? 0)),
      );
      relaxTemperature(
        body,
        interval,
        body.impact_origin?.formed != null ? coolingDays : days - elapsed,
      );
      gameAdvance(body, interval, days / DAYS_PER_JULIAN_YEAR);
      record(body, interval);
    }
    brokenMoons.sort((a, b) => a.time - b.time);
    for (const { body, time } of brokenMoons) formBelt(state, body, time);
    return massChanged || brokenMoons.length > 0;
  }

  const types = new Set([
    'source',
    'supernova',
    'kilonova',
    'radiation',
    'matter',
    'escape',
    'capture',
    'orbit',
    'freeze',
    'thaw',
    'evaporation',
    'condensation',
    'melting',
    'solidification',
    'airLoss',
    'gasEscape',
    'extinction',
    'belt',
    'rings',
    'fragmentation',
  ]);
  const initialValues = {
    temperature_k: 1e7,
    pressure_bar: 1e10,
    dry_pressure_bar: 200,
    liquid_liters: 1e30,
    ice_liters: 1e30,
    vapor_liters: 1e30,
    melt_fraction: 1,
    population: 1e15,
    habitability: 100,
    base_water_liters: 1e30,
    distance_au: 4e8,
    eccentricity: 1e40,
    energy_km2_s2: 1e40,
  };
  const limits = {
    ...initialValues,
    flux: 1e50,
    central_mass: 600,
    ejected: 0.1,
    light_received: 1,
    unbound: 1,
    rings: 1,
    lost_dry_kg: 1e33,
    lost_water_kg: 1e33,
    radiation_j_m2: 1e50,
    kilonova_j_m2: 1e50,
    matter_j_m2: 1e50,
    moon_kg: 2e33,
    debris_kg: 2e33,
  };
  function measurement(key, value) {
    if (!Object.hasOwn(limits, key)) throw new Error('Grandeza estelar desconhecida.');
    const minimum = key === 'temperature_k' ? 2.725 : key === 'energy_km2_s2' ? -limits[key] : 0;
    return finite(value, key, minimum, limits[key]);
  }

  function nameOf(text, max = 40) {
    if (typeof text !== 'string' || !text || text.length > max)
      throw new Error('Origem dos detritos inválida.');
    return text;
  }

  function historyOf(history, time) {
    if (!Array.isArray(history) || history.length > maxStellarEvents)
      throw new Error('Histórico estelar inválido.');
    let last = 0;
    return history.map((event) => {
      if (
        !types.has(event?.type) ||
        !event.changes ||
        typeof event.changes !== 'object' ||
        !Object.keys(event.changes).length
      )
        throw new Error('Evento estelar inválido.');
      last = finite(event.time, 'Data do evento estelar', last, time);
      const changes = {};
      for (const [key, pair] of Object.entries(event.changes)) {
        if (!Array.isArray(pair) || pair.length !== 2)
          throw new Error('Comparação estelar inválida.');
        changes[key] = pair.map((value) => measurement(key, value));
      }
      return {
        time: last,
        type: event.type,
        changes,
        ...(event.source != null ? { source: nameOf(event.source) } : {}),
      };
    });
  }

  function frontsOf(fronts, time) {
    if (!Array.isArray(fronts) || fronts.length > 128) throw new Error('Lista de frentes inválida.');
    let emitted = 0;
    return fronts.map((item) => {
      emitted = finite(item?.emitted, 'Data da emissão', emitted, time);
      const kilonova = item.kind === 'kilonova';
      if (item.kind != null && !kilonova) throw new Error('Tipo de frente inválido.');
      const createFront = kilonova ? kilonovaFront : supernovaFront;
      const front = createFront(
        emitted,
        finite(item.distance_au, 'Distância da explosão', 1e-15, 4e8),
        finite(item.ejected, 'Massa ejetada', 0.000001, kilonova ? 0.1 : 600),
      );
      // Não permitir adiantar, adiar ou repetir os efeitos ao editar o arquivo.
      front.stage =
        kilonova && time >= front.slow_at
          ? 3
          : time >= front.matter_at
            ? 2
            : time >= front.radiation_at
              ? 1
              : 0;
      if (
        item.radiation_at !== front.radiation_at ||
        item.matter_at !== front.matter_at ||
        item.slow_at !== front.slow_at ||
        item.stage !== front.stage
      )
        throw new Error(
          kilonova ? 'Chegada da quilonova inconsistente.' : 'Chegada da supernova inconsistente.',
        );
      return front;
    });
  }

  function validateStellarEffects(raw, time) {
    if (
      typeof raw.rings_dispersed !== 'boolean' ||
      !Array.isArray(raw.fragments) ||
      raw.fragments.length > 1000
    )
      throw new Error('Cinturão de detritos inválido.');
    const ids = new Set();
    const fragments = raw.fragments.map((moon) => {
      const id = nameOf(moon?.id, 80);
      if (ids.has(id)) throw new Error('Lua fragmentada duplicada.');
      ids.add(id);
      const at = finite(moon.time, 'Data de fragmentação', 0, time);
      return {
        id,
        name: nameOf(moon.name),
        since: finite(moon.since, 'Início da medição da lua', 0, at),
        time: at,
        mass_kg: finite(moon.mass_kg, 'Massa fragmentada', Number.MIN_VALUE, 2e33),
        orbit_km: finite(moon.orbit_km, 'Órbita do cinturão', 0.001, 1e17),
        history: historyOf(moon.history, at),
      };
    });
    return {
      initial: Object.fromEntries(
        Object.keys(initialValues).map((key) => [key, measurement(key, raw.initial?.[key])]),
      ),
      history: historyOf(raw.history, time),
      fronts: frontsOf(raw.fronts, time),
      lost_dry_kg: measurement('lost_dry_kg', raw.lost_dry_kg),
      lost_water_kg: measurement('lost_water_kg', raw.lost_water_kg),
      radiation_j_m2: measurement('radiation_j_m2', raw.radiation_j_m2),
      ...(raw.kilonova_j_m2 != null
        ? { kilonova_j_m2: measurement('kilonova_j_m2', raw.kilonova_j_m2) }
        : {}),
      matter_j_m2: measurement('matter_j_m2', raw.matter_j_m2),
      resurfaced: finite(raw.resurfaced, 'Crosta fundida', 0, 1),
      unbound_since:
        raw.unbound_since === null ? null : finite(raw.unbound_since, 'Início da fuga', 0, time),
      rings_dispersed: raw.rings_dispersed,
      fragments,
    };
  }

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

  // Shared expedition clock, orbital settlements and a ledger of visited systems.

  const COST = 250000;
  const SPEED = 0.1;
  const PROJECTS = [
    { id: 'industry', name: 'Indústria orbital', cost: 10000, years: 100, requires: null },
    {
      id: 'collectors',
      name: 'Coletores estelares',
      cost: 100000,
      years: 1000,
      requires: 'industry',
    },
    { id: 'dyson', name: 'Enxame de Dyson', cost: 1000000, years: 5000, requires: 'collectors' },
  ];
  const SECTORS = Array.from({ length: 12 }, (_, i) => ({
    id: 'sector-' + i,
    name: [
      'Orion',
      'Perseu',
      'Cisne',
      'Lira',
      'Águia',
      'Sagitário',
      'Escudo',
      'Centauro',
      'Carina',
      'Vela',
      'Norma',
      'Auriga',
    ][i],
    stars: 1e9,
    years: 100000 + i * 10000,
    cost: 1500000,
  }));
  /** @returns {import('../../types/simulation').GalaxyState} */
  const fresh = () => ({
    version: 1,
    days: 0,
    systems: [],
    missions: [],
    sectors: [],
    campaign: false,
  });
  const seed = () => ({ industry: 10000, projects: {}, active: null });
  const validNumber = (v, max = 1e60) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
  const luminosity = (id) =>
    id === 'sun'
      ? 1
      : (inputs.catalog()?.planetary_systems.find((s) => s.star_id === id)?.luminosity_solar ?? 0);
  function validateNetwork(raw) {
    if (raw == null) return fresh();
    const fail = () => {
      throw new Error('Civilização interestelar inválida.');
    };
    if (
      raw.version !== 1 ||
      !validNumber(raw.days, 1e12) ||
      !Array.isArray(raw.systems) ||
      raw.systems.length > 100 ||
      !Array.isArray(raw.missions) ||
      raw.missions.length > 100
    )
      fail();
    const ids = new Set();
    const targets = new Set();
    const id = (v) => typeof v === 'string' && v.length > 0 && v.length <= 80;
    const systems = raw.systems.map((s) => {
      if (
        !s ||
        !id(s.id) ||
        ids.has(s.id) ||
        !validNumber(s.power_w) ||
        !validNumber(s.population, 1e18)
      )
        fail();
      ids.add(s.id);
      const result = { id: s.id, power_w: s.power_w, population: s.population };
      if (s.stellar_power_w != null) {
        for (const key of ['stellar_power_w', 'claim', 'healthy_claim', 'luminosity_w'])
          if (!validNumber(s[key])) fail();
        if (s.stellar_power_w > s.power_w * 1.000001 || s.healthy_claim > s.claim) fail();
        for (const key of ['stellar_power_w', 'claim', 'healthy_claim', 'luminosity_w'])
          result[key] = s[key];
      }
      return result;
    });
    const missions = raw.missions.map((m) => {
      if (
        !m ||
        !id(m.origin) ||
        !id(m.target) ||
        m.origin === m.target ||
        targets.has(m.target) ||
        !validNumber(m.departure, raw.days) ||
        !validNumber(m.arrival, 1e12) ||
        m.arrival <= m.departure ||
        !validNumber(m.distance_ly, 1e8) ||
        m.distance_ly <= 0 ||
        Math.abs(m.arrival - m.departure - (m.distance_ly / SPEED) * DAYS_PER_JULIAN_YEAR) >
          Math.max(1e-5, Number.EPSILON * m.arrival * 4) ||
        !['flight', 'outpost'].includes(m.status) ||
        (m.status === 'outpost') !== m.arrival <= raw.days
      )
        fail();
      const base = m.base ?? seed();
      if (
        !base ||
        !validNumber(base.industry, 2000000) ||
        !base.projects ||
        typeof base.projects !== 'object' ||
        Array.isArray(base.projects) ||
        !['industry', 'collectors', 'dyson', null].includes(base.active)
      )
        fail();
      const projects = {};
      for (const [key, value] of Object.entries(base.projects)) {
        if (!PROJECTS.some((p) => p.id === key) || !validNumber(value, 1)) fail();
        projects[key] = value;
      }
      for (const p of PROJECTS)
        if (
          (Object.hasOwn(projects, p.id) || base.active === p.id) &&
          p.requires &&
          projects[p.requires] !== 1
        )
          fail();
      if (
        base.active !== null &&
        (!Object.hasOwn(projects, base.active) || projects[base.active] >= 1)
      )
        fail();
      if (
        m.status === 'flight' &&
        (Object.keys(projects).length || base.active !== null || base.industry !== 10000)
      )
        fail();
      const light = m.luminosity_solar ?? luminosity(m.target);
      if (!validNumber(light, 1e8)) fail();
      targets.add(m.target);
      return {
        origin: m.origin,
        target: m.target,
        departure: m.departure,
        arrival: m.arrival,
        distance_ly: m.distance_ly,
        status: m.status,
        luminosity_solar: light,
        base: { industry: base.industry, projects, active: base.active },
      };
    });
    const sectors = raw.sectors ?? [];
    if (
      !Array.isArray(sectors) ||
      sectors.length > 12 ||
      typeof (raw.campaign ?? false) !== 'boolean'
    )
      fail();
    const seen = new Set();
    const validated = sectors.map((x) => {
      const def = SECTORS.find((d) => d.id === x?.id);
      const origin = missions.find((m) => m.target === x?.origin && m.status === 'outpost');
      if (
        !def ||
        seen.has(x.id) ||
        !origin ||
        origin.base.projects.dyson !== 1 ||
        !validNumber(x.progress, 1) ||
        !validNumber(x.started, raw.days)
      )
        fail();
      seen.add(x.id);
      return { id: x.id, origin: x.origin, progress: x.progress, started: x.started };
    });
    return {
      version: 1,
      days: raw.days,
      systems,
      missions,
      sectors: validated,
      campaign: raw.campaign ?? false,
    };
  }
  function advanceBase(mission, years) {
    const base = mission.base;
    if (mission.luminosity_solar <= 0 || years <= 0) return;
    const project = PROJECTS.find((p) => p.id === base.active);
    const before = base.projects.industry || 0;
    const factoryTime =
      project?.id === 'industry' ? Math.min(years, (1 - before) * project.years) : years;
    base.industry = Math.min(
      2000000,
      base.industry + factoryTime * (before >= 1 ? 1000 : 100) + (years - factoryTime) * 1000,
    );
    if (project) {
      base.projects[project.id] = Math.min(1, base.projects[project.id] + years / project.years);
      if (base.projects[project.id] >= 1) base.active = null;
    }
  }
  function update(state, days = 0) {
    const network = (state.interstellar ??= fresh());
    const previousDays = network.days;
    network.days += Math.max(0, days);
    const id = state.system_id || 'sun';
    const star = state.bodies.find((b) => b.id === 'sun' && b.kind === 'star');
    for (const m of network.missions) {
      m.base ??= seed();
      m.luminosity_solar ??= luminosity(m.target);
      if (m.target === id) m.luminosity_solar = star ? (star.luminosity_solar ?? 1) : 0;
      if (network.days >= m.arrival) {
        m.status = 'outpost';
        advanceBase(
          m,
          Math.max(0, network.days - Math.max(previousDays, m.arrival)) / DAYS_PER_JULIAN_YEAR,
        );
      }
    }
    network.sectors ??= [];
    for (const sector of network.sectors) {
      const origin = baseFor(state, sector.origin);
      if (origin?.luminosity_solar > 0)
        sector.progress = Math.min(
          1,
          sector.progress +
            Math.max(0, network.days - Math.max(previousDays, sector.started)) /
              DAYS_PER_JULIAN_YEAR /
              SECTORS.find((d) => d.id === sector.id).years,
        );
      if (sector.progress > 1 - 1e-12) sector.progress = 1;
    }
    let power_w = 0;
    let population = 0;
    let localClaim = 0;
    let healthy = 0;
    for (const b of state.bodies) {
      if (!b.environment?.civilization) continue;
      const civilization = gameEnsure(b);
      const p = civilization.space.projects;
      const fraction = 0.001 * (p.collectors || 0) + 0.5 * (p.dyson || 0);
      localClaim += fraction;
      if (civilization.population < 1) continue;
      population += civilization.population;
      healthy += fraction * civilization.space.health;
      power_w += gameMetrics(b, state).power_w;
    }
    const light = (star ? (star.luminosity_solar ?? 1) : 0) * SOLAR_LUMINOSITY_W;
    const scale = Math.min(1, 0.6 / Math.max(1e-12, localClaim + claim(baseFor(state, id))));
    const values = {
      power_w,
      population,
      claim: localClaim,
      healthy_claim: healthy,
      luminosity_w: light,
      stellar_power_w: light * healthy * scale,
    };
    const record = network.systems.find((s) => s.id === id);
    if (record) Object.assign(record, values);
    else network.systems.push({ id, ...values });
    return network;
  }
  function basePower(state, m) {
    if (m?.status !== 'outpost') return 0;
    const record = state.interstellar?.systems.find((s) => s.id === m.target);
    const fraction = claim(m);
    return (
      (m.luminosity_solar ?? luminosity(m.target)) *
      SOLAR_LUMINOSITY_W *
      fraction *
      Math.min(1, 0.6 / Math.max(1e-12, fraction + (record?.claim || 0)))
    );
  }
  function metrics(state) {
    const net = state.interstellar || fresh();
    let power_w = 0;
    for (const s of net.systems) {
      const fraction = claim(baseFor(state, s.id));
      const scale = Math.min(1, 0.6 / Math.max(1e-12, (s.claim || 0) + fraction));
      power_w +=
        s.stellar_power_w == null
          ? s.power_w
          : Math.max(0, s.power_w - s.stellar_power_w) + s.luminosity_w * s.healthy_claim * scale;
    }
    for (const m of net.missions) power_w += basePower(state, m);
    const sectorStars = (net.sectors || []).reduce(
      (sum, s) => sum + s.progress * SECTORS.find((d) => d.id === s.id).stars,
      0,
    );
    power_w += sectorStars * 0.501 * SOLAR_LUMINOSITY_W;
    return {
      sectorStars,
      sectors: (net.sectors || []).filter((s) => s.progress === 1).length,
      power_w,
      kardashev: power_w > 0 ? (Math.log10(power_w) - 6) / 10 : null,
      inhabited: net.systems.filter((s) => s.population >= 1).length,
      outposts: net.missions.filter((m) => m.status === 'outpost').length,
    };
  }
  function projectStatus(state, target) {
    const m = baseFor(state, target);
    return PROJECTS.map((p) => {
      const progress = m?.base.projects[p.id] || 0;
      const b = m?.base;
      const reason = !m
        ? 'Aguarde a chegada da nave.'
        : progress >= 1
          ? 'Concluído'
          : b.active === p.id
            ? 'Em construção'
            : m.luminosity_solar <= 0
              ? 'Requer estrela ativa'
              : b.active
                ? 'Outra obra em andamento'
                : p.requires && b.projects[p.requires] !== 1
                  ? 'Conclua ' + PROJECTS.find((x) => x.id === p.requires).name
                  : !Object.hasOwn(b.projects, p.id) && b.industry < p.cost
                    ? 'Indústria insuficiente'
                    : '';
      return { ...p, progress, reason };
    });
  }
  function build(state, data) {
    const m = baseFor(state, data.target);
    if (!m) throw new Error('Posto orbital não encontrado.');
    if (data.project === 'pause') {
      m.base.active = null;
      return;
    }
    const p = projectStatus(state, data.target).find((p) => p.id === data.project);
    if (!p || p.reason) throw new Error(p?.reason || 'Projeto desconhecido.');
    if (!Object.hasOwn(m.base.projects, p.id)) {
      m.base.industry -= p.cost;
      m.base.projects[p.id] = 0;
    }
    m.base.active = p.id;
  }
  function launchOrigin(state, source) {
    let best = {
      progress: -1,
      reason: 'Desenvolva um mundo com Dyson completo ou entre num sistema com um posto Dyson.',
    };
    for (const body of state.bodies) {
      if (!body.environment?.civilization || (source && body.id !== source)) continue;
      const civilization = gameEnsure(body);
      const gameMetricsSnapshot = gameMetrics(body, state);
      const gates = [
        [civilization.population >= 1e6, 'Alcance 1 milhão de habitantes'],
        [gameMetricsSnapshot.support > 0.5, 'Restaure as condições de suporte'],
        [civilization.space.projects.dyson >= 1, 'Complete o enxame de Dyson'],
        [gameMetricsSnapshot.kardashev >= 2, 'Alcance Kardashev 2'],
        [civilization.space.industry >= COST, 'Acumule 250.000 pontos industriais'],
      ];
      const missing = gates.findIndex(([passed]) => !passed);
      if (missing === -1) return { source: body.id, reason: '' };
      if (missing > best.progress)
        best = { progress: missing, reason: gates[missing][1] + ' em ' + body.name + '.' };
    }
    const base = baseFor(state, state.system_id || 'sun');
    if (base && (!source || source === 'outpost')) {
      if (base.base.projects.dyson === 1 && base.luminosity_solar > 0) {
        if (base.base.industry >= COST) return { source: 'outpost', reason: '' };
        return { reason: 'Acumule 250.000 pontos industriais no posto orbital.' };
      }
      if (best.progress < 3)
        return {
          reason:
            base.luminosity_solar <= 0
              ? 'O posto precisa de uma estrela ativa.'
              : 'Complete o enxame de Dyson no posto orbital.',
        };
    }
    return { reason: best.reason };
  }
  function quote(state, target, source) {
    const origin = state.system_id || 'sun';
    const catalog = inputs.catalog();
    const allowed = (id) => id === 'sun' || catalog?.planetary_systems.some((s) => s.star_id === id);
    const point = (id) =>
      id === 'sun' ? [0, 0, 0] : catalog?.stars.find((s) => s.id === id)?.equatorial_pc;
    const a = point(origin);
    const b = point(target);
    let reason = '';
    if (!allowed(target) || !allowed(origin) || !a || !b || target === origin)
      reason = 'Escolha outro sistema explorável.';
    else if (state.interstellar?.missions.some((m) => m.target === target))
      reason = 'Este destino já tem uma expedição ou posto.';
    else if (state.interstellar?.systems.some((s) => s.id === target && s.population >= 1))
      reason = 'Este sistema já é habitado.';
    const launch = launchOrigin(state, source);
    if (!reason) reason = launch.reason;
    const distance_ly = a && b ? Math.hypot(...a.map((v, i) => v - b[i])) * LIGHT_YEARS_PER_PARSEC : 0;
    if (!reason && distance_ly <= 0) reason = 'Distância de catálogo insuficiente para esta rota.';
    return { reason, source: launch.source, distance_ly, years: distance_ly / SPEED, cost: COST };
  }
  function launch(state, data) {
    const q = quote(state, data.target, data.source);
    if (q.reason) throw new Error(q.reason);
    const net = (state.interstellar ??= fresh());
    if (net.missions.length >= 100) throw new Error('Limite de expedições atingido.');
    if (q.source === 'outpost') baseFor(state, state.system_id || 'sun').base.industry -= COST;
    else state.bodies.find((b) => b.id === q.source).environment.civilization.space.industry -= COST;
    net.missions.push({
      origin: state.system_id || 'sun',
      target: data.target,
      departure: net.days,
      arrival: net.days + q.years * DAYS_PER_JULIAN_YEAR,
      distance_ly: q.distance_ly,
      status: 'flight',
      luminosity_solar: luminosity(data.target),
      base: seed(),
    });
  }
  // Galactic regions aggregate stars outside the individually simulated catalogue.
  function sectorStatus(state) {
    const net = state.interstellar || fresh();
    const ready = net.missions.filter(
      (m) => m.status === 'outpost' && m.base.projects.dyson === 1 && m.luminosity_solar > 0,
    );
    return SECTORS.map((d, i) => {
      const owned = net.sectors?.find((s) => s.id === d.id);
      const sources = ready.filter(
        (m) => !(net.sectors || []).some((s) => s.origin === m.target && s.progress < 1),
      );
      const source = sources.find((m) => m.base.industry >= d.cost);
      const adjacent =
        i === 0 ||
        (net.sectors || []).some(
          (s) =>
            s.progress === 1 &&
            (s.id === 'sector-' + ((i + 11) % 12) || s.id === 'sector-' + ((i + 1) % 12)),
        );
      const reason = owned
        ? owned.progress === 1
          ? 'Integrado'
          : 'Expansão em andamento'
        : ready.length < 3
          ? 'Conclua Dyson em 3 postos'
          : !adjacent
            ? 'Integre um setor vizinho'
            : !sources.length
              ? 'Estaleiros ocupados'
              : !source
                ? 'Acumule 1.500.000 pontos em um posto Dyson'
                : '';
      return {
        ...d,
        progress: owned?.progress || 0,
        owned: !!owned,
        origin: owned?.origin,
        source: source?.target,
        reason,
      };
    });
  }
  function conquer(state, data) {
    const q = sectorStatus(state).find((s) => s.id === data.target);
    if (!q || q.reason) throw new Error(q?.reason || 'Setor desconhecido.');
    baseFor(state, q.source).base.industry -= q.cost;
    (state.interstellar.sectors ??= []).push({
      id: q.id,
      origin: q.source,
      progress: 0,
      started: state.interstellar.days,
    });
  }
  function startCampaign(state) {
    const net = (state.interstellar ??= fresh());
    if (net.campaign || net.missions.length || net.sectors?.length)
      throw new Error('A expansão já começou. Continue a campanha atual.');
    if (
      (state.system_id || 'sun') !== 'sun' ||
      !state.bodies.some((b) => b.id === 'sun' && b.kind === 'star')
    )
      throw new Error('Entre no Sistema Solar com o Sol presente.');
    const earth = state.bodies.find((b) => b.name === 'Terra');
    if (!earth) throw new Error('A campanha precisa da Terra.');
    const civilization = gameEnsure(earth);
    const gameMetricsSnapshot = gameMetrics(earth, state);
    if (civilization.population < 1e6 || gameMetricsSnapshot.support <= 0.5)
      throw new Error('Restaure a população e as condições de suporte da Terra.');
    civilization.technology = 6;
    civilization.space = {
      industry: 2000000,
      health: 1,
      active: null,
      projects: { satellites: 1, orbital: 1, collectors: 1, dyson: 1 },
    };
    net.campaign = true;
  }
  function visualProjects(state, id) {
    const m = baseFor(state, id);
    return m
      ? {
          outpost: 1,
          shipyard: (state.interstellar.sectors || []).filter(
            (s) => s.origin === id && s.progress < 1,
          ).length,
          industry: m.base.projects.industry || 0,
          collectors: m.base.projects.collectors || 0,
          dyson: m.base.projects.dyson || 0,
        }
      : {};
  }
  const interstellar = {
    fresh,
    validate: validateNetwork,
    update,
    metrics,
    quote,
    launch,
    build,
    projectStatus,
    basePower,
    baseFor,
    claim,
    visualProjects,
    sectorStatus,
    conquer,
    startCampaign,
    SECTORS,
    PROJECTS,
    COST,
    SPEED,
  };

  /* Educational 0D surface and giant-atmosphere models. Physical estimates plus a separate fictional civilization game. */

  const lab = {
    impactSites,
    impactState,
    gasBarPerKg,
    formImpactMoon,
    SPACE_PROJECTS,
    spaceStatus,
    spacePower,
    projectileComposition,
    YEAR_DAYS: DAYS_PER_JULIAN_YEAR,
    GAME_FACTOR_TARGETS,
    oxygenPressure,
    liquidWaterTarget,
    gameExplanation,
    visualSnapshot,
    rotationProfile,
    surfaceNormal,
    radialFlightDays,
    gameEnsure,
    gameMetrics,
    gameAdvance,
    giant,
    supported,
    ensure,
    analyse,
    stellarReading,
    trackStellarWorlds,
    advance,
    apply,
    impact,
    validate,
  };

  inputs.profiles = () => window.ORBITA_LAB_PROFILES;
  inputs.catalog = () => window.ORBITA_STAR_CATALOG;
  window.OrbitaLab = lab;
  window.OrbitaInterstellar = interstellar;

})();
