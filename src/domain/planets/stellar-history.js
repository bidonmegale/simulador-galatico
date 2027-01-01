import { cross, dot, mapVector } from '../../core/math/vectors.js';
import { auPerDayToKmPerSecond, G } from '../../core/physics/units.js';
import { gameMetrics } from './civilization.js';
import { analyse } from './climate.js';

export const maxStellarEvents = 64;

// A energia específica no referencial do centro também distingue órbitas
// radiais ligadas e em fuga, ambas com excentricidade igual a um.
export function stellarOrbit(world, center) {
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

export function worldValues(world, state, climate = analyse(world, state)) {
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
export function stellarEvent(effects, time, type, before, after, source = undefined) {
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

export function updateOrbit(world, orbit, time, previous = undefined) {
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
