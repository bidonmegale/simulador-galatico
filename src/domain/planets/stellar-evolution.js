import { SECONDS_PER_DAY } from '../../core/physics/units.js';
import { arrivalsThrough, frontEnergy, frontPending } from '../stars/front.js';
import { kilonovaFluence, lightDurationDays } from '../stars/kilonova-light.js';
import { accumulateRadiation } from '../stars/radiation.js';
import { analyse, record, relaxTemperature } from './climate.js';
import { gameAdvance, recordGame } from './civilization.js';
import { returnHeat } from './impacts.js';
import { YEAR_DAYS } from './parameters.js';
import { startExposure, startStellarEffects } from './stellar-energy.js';
import { stellarEvent, stellarOrbit, updateOrbit, worldValues } from './stellar-history.js';
import { depositPulse, evolveSurface, steamStepDays } from './stellar-surface.js';
import { breaksMoon, disperseRings } from './stellar-debris.js';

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
  gameAdvance(world, state, days / YEAR_DAYS);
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

export function advanceStellarWorld(world, state, start, radiation, center, landings) {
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
