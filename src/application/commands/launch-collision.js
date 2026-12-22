import { mapVector } from '../../core/math/vectors.js';
import { validateNumber } from '../../core/validation.js';
import {
  EARTH_MASS_IN_SOLAR_MASSES,
  KM_PER_AU,
  SECONDS_PER_DAY,
} from '../../core/physics/units.js';
/** @param {import('../../types/simulation').SimulationState} state
 * @param {import('../../types/commands').CommandData['collision-launch']} data */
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
  const speed =
    (validateNumber(data.speed ?? 12, 'Velocidade', 1, 100) * SECONDS_PER_DAY) / KM_PER_AU;
  const angle = (validateNumber(data.angle ?? 25, 'Ângulo', 0, 65) * Math.PI) / 180;
  if (
    state.bodies.length > 974 ||
    state.bodies.filter((b) => !b.catalog).length +
      (source.catalog ? 1 : 0) +
      (target.catalog ? 1 : 0) >
      60
  )
    throw new Error('Não há espaço para o experimento e seus detritos.');
  updateCatalog();
  const distance = ((target.radius + source.radius) * 1.6) / KM_PER_AU;
  for (const b of [source, target]) {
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
      planet.velocity[0] - (20 * SECONDS_PER_DAY) / KM_PER_AU,
      planet.velocity[1],
      planet.velocity[2],
    ],
  });
  state.collisions = true;
  state.paused = false;
  state.speed = 0.1;
}
