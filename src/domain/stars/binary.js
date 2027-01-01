/** @import {CelestialBody, Vector3} from '../../types/simulation' */
import { mapVector, dot, cross } from '../../core/math/vectors.js';
import { G, KM_PER_AU } from '../../core/physics/units.js';
import { driftConic } from '../../core/physics/conics.js';
import { stellarMembers } from './stellar-pair.js';
import { encounterLimits } from './accretion.js';
import { neutronKind } from './kilonova.js';

/** @param {CelestialBody[]} bodies */
export function closestBinary(bodies) {
  const holes = bodies.filter((body) => body.kind === 'black_hole' && body.mass > 0);
  const neutrons = bodies.filter((body) => neutronKind(body.kind) && body.mass > 0);
  // Prioridade aos pares compactos, que exigem passos muito menores. Manter a
  // ordem dos corpos usada pela gravidade e pela detecção de contato.
  const candidates =
    holes.length >= 2 ? holes : neutrons.length >= 2 ? neutrons : stellarMembers(bodies);
  if (!candidates || candidates.length === 2) return candidates;
  // Só a interação mútua do par de menor tempo dinâmico sai da soma
  // de acelerações. As demais, inclusive as perturbações sobre ele, ficam.
  let fastest = Infinity;
  let pair = null;
  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const first = candidates[i],
        second = candidates[j];
      const distance = Math.hypot(...first.position.map((x, k) => x - second.position[k]));
      const timescaleSquared = distance ** 3 / (first.mass + second.mass);
      if (timescaleSquared < fastest) {
        fastest = timescaleSquared;
        pair = [first, second];
      }
    }
  }
  return pair;
}

// Nas passagens de poucos quilômetros, um passo comum de Verlet pode inverter
// o sinal da energia. Aplicar meio impulso externo, propagar a órbita relativa
// e transportar o baricentro. O integrador aplica o outro meio impulso ao fim.
/** @param {CelestialBody[]} binary
 * @param {CelestialBody[]} bodies
 * @param {Vector3[]} external Acelerações sem a interação mútua do par.
 * @param {number} days */
export function binaryDrift(binary, bodies, external, days) {
  const [a, b] = binary;
  const total = a.mass + b.mass;
  const mu = G * total;
  const [va, vb] = binary.map((body) => {
    const acceleration = external[bodies.indexOf(body)];
    return mapVector(body.velocity, (v, k) => v + days * 0.5 * acceleration[k]);
  });
  const position = mapVector(b.position, (x, k) => x - a.position[k]);
  const velocity = mapVector(vb, (v, k) => v - va[k]);
  const distance = Math.hypot(...position);
  // Não saltar a travessia do limite de ruptura mesmo sem contato direto.
  const contact =
    (a.kind === 'black_hole' || b.kind === 'black_hole'
      ? encounterLimits(a, b).thresholdKm
      : a.radius + b.radius) / KM_PER_AU;
  if (distance <= contact) return null;
  const momentum = cross(position, velocity);
  const parameter = dot(momentum, momentum) / mu;
  const inverseAxis = 2 / distance - dot(velocity, velocity) / mu;
  const eccentricity = Math.sqrt(Math.max(0, 1 - parameter * inverseAxis));
  // Se houver contato, preservar a detecção varrida e a hora da fusão.
  if (parameter / (1 + eccentricity) <= contact) return null;
  const relative = driftConic(position, velocity, mu, days);
  const offset = b.mass / total;
  const speed = mapVector(va, (v, k) => v + offset * (vb[k] - v));
  const center = mapVector(a.position, (x, k) => x + offset * position[k] + days * speed[k]);
  return [-offset, 1 - offset].map((weight) => ({
    position: mapVector(center, (x, k) => x + weight * relative.position[k]),
    velocity: mapVector(speed, (v, k) => v + weight * relative.velocity[k]),
  }));
}
