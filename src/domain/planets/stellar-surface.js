import { SECONDS_PER_DAY } from '../../core/physics/units.js';
import { inputs } from './inputs.js';
import { clamp, MSUN } from './parameters.js';
import { analyse, meltFraction, rockEnthalpy, rockTemperature, settleCO2 } from './climate.js';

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
    world.mass * MSUN * 0.05,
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
  world.mass -= (dryLost + steamLost) / MSUN;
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
export function steamStepDays(world, climate) {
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

export function evolveSurface(world, state, days, previous) {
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

export function depositPulse(world, state, type, incidentJm2) {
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
