import { mapVector } from '../../core/math/vectors.js';
/** @import {Vector3, PhysicalBody} from '../../types/simulation' */
import { validateNumber, validateVector, isHexColor } from '../../core/validation.js';
import {
  EARTH_MASS_IN_SOLAR_MASSES,
  KM_PER_AU,
  G,
  kmPerSecondToAuPerDay,
  degreesToRadians,
} from '../../core/physics/units.js';
/** @param {import('../../types/simulation').SimulationState} state
 * @param {import('../../types/commands').AddBody} data */
export function addBody(state, data) {
  const target = state.bodies.find((b) => b.id === data.replace && b.kind === 'planet');
  if (data.replace && !target) throw new Error('Escolha um planeta para substituir.');
  if (
    !target &&
    (state.bodies.length >= 1000 || state.bodies.filter((b) => !b.catalog).length >= 60)
  )
    throw new Error('Limite: 60 corpos dinâmicos e 1000 corpos totais.');
  const name = String(data.name || '')
    .trim()
    .slice(0, 40);
  if (!name) throw new Error('Informe um nome.');
  const mass = validateNumber(data.mass, 'Massa', 0, 3330000) * EARTH_MASS_IN_SOLAR_MASSES;
  const radius = validateNumber(data.radius, 'Raio', 0.001, 7000000);
  const kind = data.kind || 'planet';
  const tint = data.color || '#c0adff';
  if (
    ![
      'planet',
      'comet',
      'asteroid',
      'moon',
      'neutron_star',
      'black_hole',
      'pulsar',
      'magnetar',
    ].includes(kind) ||
    !isHexColor(tint)
  )
    throw new Error('Tipo ou cor inválido.');
  if (target) {
    if (kind === 'moon') throw new Error('Use um corpo principal para substituir um planeta.');
    state.bodies[state.bodies.indexOf(target)] = {
      id: target.id,
      name,
      mass,
      radius,
      color: tint,
      kind,
      position: [...target.position],
      velocity: [...target.velocity],
    };
    if (kind !== 'planet') state.bodies = state.bodies.filter((b) => b.parent !== target.id);

    return;
  }
  /** @type {(PhysicalBody & {id?:string}) | undefined} */
  let sun =
    kind === 'moon'
      ? state.bodies.find((b) => b.id === data.parent && b.kind === 'planet')
      : state.bodies.find((b) => b.id === 'sun');
  if (kind === 'moon' && (!sun || sun.mass <= 0))
    throw new Error('Escolha um planeta com massa positiva para a lua orbitar.');
  const hasPrimary = !!sun;
  if (!sun) {
    if (data.mode !== 'cartesian')
      throw new Error(
        'Sem o Sol, use posição e velocidade ou crie uma lua ao redor de um planeta.',
      );
    const frame = state.reference_frame;
    sun = {
      mass: 0,
      radius: 0,
      position: frame
        ? mapVector(frame.position, (v, k) => v + frame.velocity[k] * (state.time - frame.time))
        : [0, 0, 0],
      velocity: frame ? [...frame.velocity] : [0, 0, 0],
    };
  }
  let position;
  let velocity;
  if (data.mode === 'cartesian') {
    position = mapVector(
      validateVector(data.position, 'Posição', 10000),
      (x, k) => x + sun.position[k],
    );
    velocity = mapVector(
      validateVector(data.velocity, 'Velocidade', 10000),
      (x, k) => kmPerSecondToAuPerDay(x) + sun.velocity[k],
    );
  } else {
    if (data.mode && data.mode !== 'orbital') throw new Error('Modo de criação inválido.');
    if (!('a' in data) || !('e' in data)) throw new Error('Informe semieixo e excentricidade.');
    const a = validateNumber(data.a, 'Semieixo', kind === 'moon' ? 1e-8 : 0.05, 1000);
    const e = validateNumber(data.e, 'Excentricidade', 0, 0.9999);
    const minimum =
      kind === 'moon'
        ? (sun.radius + radius) / KM_PER_AU
        : Math.max(0.005, (sun.radius + radius) / KM_PER_AU);
    if (a * (1 - e) <= minimum)
      throw new Error(
        'A órbita cruza a superfície do corpo principal. Aumente a distância ou reduza a excentricidade.',
      );
    const inc = degreesToRadians(validateNumber(data.inclination ?? 0, 'Inclinação', 0, 180));
    const mean = degreesToRadians(validateNumber(data.phase ?? 0, 'Fase', 0, 360));
    let eccentric = e < 0.8 ? mean : Math.PI;
    for (let i = 0; i < 30; i++) {
      const correction =
        (eccentric - e * Math.sin(eccentric) - mean) / (1 - e * Math.cos(eccentric));
      eccentric -= correction;
      if (Math.abs(correction) < 1e-13) break;
    }
    const x = a * (Math.cos(eccentric) - e);
    const y = a * Math.sqrt(1 - e * e) * Math.sin(eccentric);
    const n = Math.sqrt((G * (sun.mass + mass)) / (a * a * a));
    const vx = (-a * n * Math.sin(eccentric)) / (1 - e * Math.cos(eccentric));
    const vy = (a * n * Math.sqrt(1 - e * e) * Math.cos(eccentric)) / (1 - e * Math.cos(eccentric));
    const node = degreesToRadians(validateNumber(data.node ?? 0, 'Nó ascendente', 0, 360));
    const arg = degreesToRadians(validateNumber(data.arg ?? 0, 'Argumento de periélio', 0, 360));
    const cO = Math.cos(node);
    const sO = Math.sin(node);
    const cw = Math.cos(arg);
    const sw = Math.sin(arg);
    const ci = Math.cos(inc);
    const si = Math.sin(inc);
    /** @type {Vector3} */
    const u = [cO * cw - sO * sw * ci, sO * cw + cO * sw * ci, sw * si];
    /** @type {Vector3} */
    const v = [-cO * sw - sO * cw * ci, -sO * sw + cO * cw * ci, cw * si];
    position = mapVector(u, (value, k) => sun.position[k] + x * value + y * v[k]);
    velocity = mapVector(u, (value, k) => sun.velocity[k] + vx * value + vy * v[k]);
  }
  if (
    hasPrimary &&
    Math.hypot(...position.map((x, k) => x - sun.position[k])) <= (sun.radius + radius) / KM_PER_AU
  )
    throw new Error('O novo corpo sobrepõe o corpo principal. Aumente a distância.');
  const id =
    globalThis.crypto?.randomUUID?.() ||
    `body-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  state.bodies.push({
    ...(kind === 'moon' ? { parent: sun.id } : {}),
    id,
    name,
    mass,
    radius,
    color: tint,
    kind,
    position,
    velocity,
  });
}
