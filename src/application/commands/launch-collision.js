import { catalogOrbit } from '../../core/physics/conics.js';
import { mapVector } from '../../core/math/vectors.js';
import { validateNumber } from '../../core/validation.js';
import {
  EARTH_MASS_IN_SOLAR_MASSES,
  G,
  KM_PER_AU,
  kmPerSecondToAuPerDay,
  degreesToRadians,
} from '../../core/physics/units.js';
/** @import {SimulationState, CelestialBody} from '../../types/simulation' */
/** @param {SimulationState} state
 * @param {CelestialBody} source
 * @param {CelestialBody} target
 * @param {number} available
 * @param {(moon:CelestialBody)=>number} rotationPeriod */
function releaseMoons(state, source, target, available, rotationPeriod) {
  // Only the selected projectile moves. Release its moons at their current
  // inertial positions and velocities before changing the projectile's frame.
  const moons = state.bodies.filter(
    (b) => b.parent === source.id && b !== target && b.kind === 'moon' && !b.debris && !b.stream,
  );
  const released = [];
  const catalogMoons = moons.filter((b) => b.catalog);
  // Large systems (e.g. Saturn) exceed the dynamic body limit. Keep bound
  // moons on heliocentric ellipses and reserve dynamic slots for escapees.
  const sun = state.bodies.find((b) => b.id === 'sun');
  const useSolarOrbits = catalogMoons.length > available && sun;
  const solarOrbits = new Map();
  for (const moon of catalogMoons) {
    const orbit =
      useSolarOrbits &&
      !moon.impact_origin &&
      catalogOrbit(
        mapVector(moon.position, (x, k) => x - sun.position[k]),
        mapVector(moon.velocity, (v, k) => v - sun.velocity[k]),
        G * sun.mass,
        state.time,
      );
    if (orbit) solarOrbits.set(moon, orbit);
    else released.push(moon);
  }
  if (released.length > available)
    throw new Error('Não há espaço para liberar as luas do projétil.');
  for (const moon of moons) delete moon.parent;
  for (const [moon, orbit] of solarOrbits) {
    moon.rotation_period_days = rotationPeriod(moon);
    moon.parent = 'sun';
    moon.kepler = orbit;
  }
  if (target.parent === source.id) delete target.parent;
  return released;
}

/** @param {SimulationState} state
 * @param {import('../../types/commands').CommandData['collision-launch']} data
 * @param {{lab: {rotationProfile(body: CelestialBody): {period: number}}, updateCatalog(): void}} services */
export function launchCollision(state, data, { lab, updateCatalog }) {
  const target = state.bodies.find((b) => b.id === data.target);
  const source = state.bodies.find((b) => b.id === data.source);
  if (
    !target ||
    !source ||
    target === source ||
    !['planet', 'moon'].includes(target.kind) ||
    !['planet', 'moon', 'asteroid', 'comet'].includes(source.kind) ||
    source.debris ||
    source.stream ||
    target.mass <= 0 ||
    source.mass <= 0 ||
    source.mass > target.mass
  )
    throw new Error('Escolha um alvo maior e um projétil diferente, ambos com massa.');
  const speed = kmPerSecondToAuPerDay(validateNumber(data.speed ?? 12, 'Velocidade', 1, 100));
  const angle = degreesToRadians(validateNumber(data.angle ?? 25, 'Ângulo', 0, 65));
  const available =
    60 -
    state.bodies.filter((b) => !b.catalog).length -
    Number(!!source.catalog) -
    Number(!!target.catalog);
  if (state.bodies.length > 974 || available < 0)
    throw new Error('Não há espaço para o experimento e seus detritos.');
  updateCatalog();

  const released = releaseMoons(
    state,
    source,
    target,
    available,
    (moon) => lab.rotationProfile(moon).period,
  );
  const distance = ((target.radius + source.radius) * 1.6) / KM_PER_AU;
  for (const b of [source, target, ...released]) {
    if (b.catalog) b.rotation_period_days = lab.rotationProfile(b).period;
    delete b.catalog;
    delete b.kepler;
    delete b.tidal_heating;
  }
  source.position = mapVector(target.position, (x, k) => x + (k === 0 ? distance : 0));
  source.velocity = mapVector(
    target.velocity,
    (x, k) => x + speed * (k === 0 ? -Math.cos(angle) : k === 1 ? Math.sin(angle) : 0),
  );
  source.parent = target.id;
  // A local projectile must not trigger a world-scale debris disk just
  // because it was selected from the list of existing bodies.
  source.disruptive =
    ['planet', 'moon'].includes(source.kind) || source.radius >= target.radius * 0.08;
  state.collisions = true;
  state.paused = false;
  state.speed = 0.1;
}

/** @param {SimulationState} state
 * @param {string} id */
export function launchDemoImpact(state, id) {
  const planet = state.bodies.find((b) => b.id === id && b.kind === 'planet' && b.mass > 0);
  if (!planet) throw new Error('Escolha um planeta para testar o impacto.');
  if (state.bodies.filter((b) => !b.catalog).length >= 60 || state.bodies.length >= 1000)
    throw new Error('Limite de corpos atingido.');
  const distance = Math.max(planet.radius * 6, 200000) / KM_PER_AU;
  state.bodies.push({
    id:
      globalThis.crypto?.randomUUID?.() ||
      `demo-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name: 'Asteroide de teste',
    kind: 'asteroid',
    parent: id,
    mass: EARTH_MASS_IN_SOLAR_MASSES * 1e-8,
    radius: 10,
    color: '#ffb078',
    position: [planet.position[0] + distance, planet.position[1], planet.position[2]],
    velocity: [
      planet.velocity[0] - kmPerSecondToAuPerDay(20),
      planet.velocity[1],
      planet.velocity[2],
    ],
  });
  state.collisions = true;
  state.paused = false;
  state.speed = 0.1;
}
