import { KM_PER_AU } from '../../core/physics/units.js';
import { G, MSUN } from './parameters.js';
import { stellarEvent } from './stellar-history.js';

function hasRings(world) {
  return (
    world.kind === 'planet' &&
    (world.name === 'Saturno' ||
      world.name === 'Urano' ||
      (world.name === 'J1407b' && world.exoplanet_class === 'gas'))
  );
}

export function disperseRings(world, columnKgM2, time) {
  const effects = world.environment.stellar_effects;
  // Limiar do jogo para dispersão das partículas dos anéis nativos.
  if (!hasRings(world) || effects.rings_dispersed || columnKgM2 < 1e4) return;
  effects.rings_dispersed = true;
  stellarEvent(effects, time, 'rings', { rings: 1 }, { rings: 0 });
}

export function breaksMoon(moon, state, kineticJm2) {
  if (moon.kind !== 'moon' || !moon.parent || moon.debris || moon.stream) return false;
  const radius = moon.radius * 1000;
  // Energia de ligação de uma esfera uniforme. Apenas 0,01% da energia
  // interceptada produz trabalho de fragmentação neste modelo ilustrativo.
  const binding = (3 * G * (moon.mass * MSUN) ** 2) / (5 * radius);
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
export function formBelt(state, moon, time) {
  const planet = state.bodies.find((body) => body.id === moon.parent);
  const effects = planet.environment.stellar_effects;
  const orbit =
    moon.kepler?.a ?? Math.hypot(...moon.position.map((x, k) => x - planet.position[k]));
  const massKg = moon.mass * MSUN;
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
