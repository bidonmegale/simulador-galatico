import {
  KM_PER_AU,
  kmPerSecondToAuPerDay,
  degreesToRadians,
  SECONDS_PER_DAY,
} from '../../core/physics/units.js';
import { G, MSUN, finite, clamp } from './parameters.js';
import { ensure, analyse, supported, settleCO2 } from './climate.js';
import { before, log } from './history.js';
import { gameAction } from './civilization.js';
import { gameEnsure } from './population.js';
import { projectileComposition } from './composition.js';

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
  const mu = (G * body.mass * MSUN) / 1e9;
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
  return (G * body.environment.base_mass_kg) / radius ** 2 / (4 * Math.PI * radius ** 2 * 1e5);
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
    body.mass += mass / MSUN;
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
    body.mass += amount / MSUN;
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
    if (mass > body.mass * MSUN * 0.01 || radius > body.radius * 0.2)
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
      mass: mass / MSUN,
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

export { gasBarPerKg, rotationProfile, surfaceNormal, radialFlightDays, apply };
