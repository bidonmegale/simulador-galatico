import { orbitalReference } from '../../domain/stars/stellar-pair.js';
import { KM_PER_AU } from '../../core/physics/units.js';
import { getPlanetRenderer } from '../../infrastructure/browser/services.js';

export function separation(first, second) {
  return Math.hypot(...first.position.map((v, k) => v - second.position[k]));
}

// Usar a mesma referência do traçado orbital. Um planeta circumbinário
// pertence ao baricentro e não deve criar uma falsa hospedeira individual.
export function planetaryViews(system, bodies) {
  const views = new Map();
  if (!system) return views;
  for (const planet of bodies) {
    if (planet.kind !== 'planet' || planet.parent || planet.catalog) continue;
    const reference = orbitalReference(system, planet);
    const host = system.stars.find((star) => star === reference);
    if (!host) continue;
    const group = views.get(host.id) ?? {
      host,
      planets: [],
      distance: (host.radius / KM_PER_AU) * 12,
    };
    group.planets.push(planet);
    group.distance = Math.max(group.distance, separation(host, planet) * 3.8);
    views.set(host.id, group);
  }
  return views;
}

export function companionDirection(system, observer) {
  const host = system.stars.includes(observer) ? observer : orbitalReference(system, observer);
  const companions = system.stars.filter((star) => star !== host && star.kind === 'star');
  if (!companions.length) return null;
  // A direção do centro de massa continua entre os membros de um par distante.
  const delta = [0, 1, 2].map((k) =>
    companions.reduce(
      (sum, star) => sum + star.mass * (star.position[k] - observer.position[k]),
      0,
    ),
  );
  const nearest = companions.reduce((a, b) =>
    separation(a, observer) < separation(b, observer) ? a : b,
  );
  const reference = nearest.position.map((v, k) => v - observer.position[k]);
  const length = Math.hypot(...delta);
  // Companheiras em direções opostas não cabem no mesmo campo visual.
  return delta.reduce((sum, v, k) => sum + v * reference[k], 0) >
    0.95 * length * Math.hypot(...reference)
    ? delta
    : reference;
}

// A câmera olha na direção oposta ao eixo que aponta para o observador.
// Deixar o par fora do disco do alvo, sem prender o céu à câmera.
export function companionView(direction, horizontal = 0.17, vertical = 0.2) {
  const [x, y, z] = direction;
  return getPlanetRenderer().rotateView(
    {
      yaw: Math.atan2(-x, -y),
      pitch: Math.atan2(-z, Math.hypot(x, y)),
      roll: 0,
    },
    horizontal,
    vertical,
  );
}

// Somente pares pouco resolvidos na escala externa recebem ampliação.
// Usar os apoastros mantém o fator estável durante a órbita.
export function pairMagnification(system) {
  if (!system || system.orbits.length < 2) return 1;
  const inner = system.inner.apoapsisAu;
  const outer = system.orbits[1].apoapsisAu;
  // Em trios com planetas em C, separar os alvos de A e B também quando
  // a órbita externa tem apenas uma ordem de grandeza a mais que a interna.
  if (!inner || !outer || outer / inner < (system.tertiaryHost ? 10 : 30)) return 1;
  return Math.min(280, (0.85 * outer) / inner);
}

export function expandedPair(system) {
  const factor = pairMagnification(system);
  if (factor === 1) return null;
  const center = system.inner.center.position;
  return (point) => point.map((value, k) => center[k] + (value - center[k]) * factor);
}
