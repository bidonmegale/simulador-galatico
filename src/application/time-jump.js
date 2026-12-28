/** @import {Vector3} from '../types/simulation' */
import { dot, mapVector } from '../core/math/vectors.js';
import { driftConic } from '../core/physics/conics.js';
import {
  G,
  DAYS_PER_JULIAN_YEAR,
  METERS_PER_AU,
  SOLAR_LUMINOSITY_W,
} from '../core/physics/units.js';
/**
 * @param {InstanceType<ReturnType<typeof import('./simulation.js').createSimulation>>} simulation
 * @param {number} days
 * @param {import('./catalog.js').Landing[]} [landings]
 */
export function jumpOrbits(simulation, days, landings) {
  const bodies = simulation.state.bodies.filter((b) => !b.catalog);
  const primary = bodies.reduce((a, b) => (!a || b.mass > a.mass ? b : a), null);
  for (const b of bodies) if (b.tidal_heating) delete b.tidal_heating;
  if (!primary || primary.mass <= 0) {
    for (const b of bodies) b.position = mapVector(b.position, (v, k) => v + b.velocity[k] * days);
    simulation.state.time += days;
    simulation.updateCatalog();
    return {};
  }
  const totalMass = bodies.reduce((n, b) => n + b.mass, 0);
  const centerPosition = [0, 1, 2].map(
    (k) => bodies.reduce((n, b) => n + b.mass * b.position[k], 0) / totalMass,
  );
  const centerVelocity = [0, 1, 2].map(
    (k) => bodies.reduce((n, b) => n + b.mass * b.velocity[k], 0) / totalMass,
  );
  const previousVelocities = new Map(bodies.map((b) => [b.id, [...b.velocity]]));
  const bodiesById = new Map(bodies.map((b) => [b.id, b]));
  /** @type {Map<string,ReturnType<typeof driftConic>>} */
  const relativeOrbits = new Map();
  const parents = new Map();
  for (const b of bodies) {
    if (b === primary) continue;
    const parent = bodiesById.get(b.parent) || primary;
    parents.set(b.id, parent.id);
    relativeOrbits.set(
      b.id,
      driftConic(
        mapVector(b.position, (v, k) => v - parent.position[k]),
        mapVector(b.velocity, (v, k) => v - parent.velocity[k]),
        G * (parent.mass + b.mass),
        days,
      ),
    );
  }
  /** @type {Map<string, {position:Vector3,velocity:Vector3}>} */
  const resolvedOrbits = new Map([[primary.id, { position: [0, 0, 0], velocity: [0, 0, 0] }]]);
  const resolve = (id, visiting = new Set()) => {
    if (resolvedOrbits.has(id)) return resolvedOrbits.get(id);
    if (visiting.has(id)) throw new Error('O cenário contém um ciclo entre corpos principais.');
    visiting.add(id);
    const parent = resolve(parents.get(id), visiting);
    const local = relativeOrbits.get(id);
    const result = {
      position: local.position.map((v, k) => v + parent.position[k]),
      velocity: local.velocity.map((v, k) => v + parent.velocity[k]),
    };
    resolvedOrbits.set(id, result);
    return result;
  };
  for (const b of bodies) resolve(b.id);
  const offset = [0, 1, 2].map(
    (k) =>
      bodies.reduce((n, b) => n + b.mass * resolvedOrbits.get(b.id).position[k], 0) / totalMass,
  );
  const drift = [0, 1, 2].map(
    (k) =>
      bodies.reduce((n, b) => n + b.mass * resolvedOrbits.get(b.id).velocity[k], 0) / totalMass,
  );
  for (const b of bodies) {
    const orbit = resolvedOrbits.get(b.id);
    b.position = mapVector(
      orbit.position,
      (v, k) => v + centerPosition[k] + centerVelocity[k] * days - offset[k],
    );
    b.velocity = mapVector(orbit.velocity, (v, k) => v + centerVelocity[k] - drift[k]);
  }
  // Transport cached debris velocities with their host's new orbital frame.
  // Otherwise updateCatalog mistakes the host's Keplerian velocity change
  // for lost ejecta momentum and repeatedly kicks the planet off its orbit.
  for (const b of simulation.state.bodies) {
    if (!b.catalog || !(b.stream || b.debris?.launch || b.impact_origin)) continue;
    const host = bodiesById.get(b.parent);
    if (!host) continue;
    const oldVelocity = previousVelocities.get(host.id);
    b.velocity = mapVector(b.velocity, (v, k) => v + host.velocity[k] - oldVelocity[k]);
  }
  simulation.state.time += days;
  simulation.updateCatalog(landings);
  const overrides = {};
  if (primary.id === 'sun') {
    for (const [id, orbit] of relativeOrbits)
      if (parents.get(id) === 'sun' && orbit.solarDistance) {
        const { a, e } = orbit.solarDistance;
        overrides[id] =
          ((primary.luminosity_solar ?? 1) * SOLAR_LUMINOSITY_W) /
          (4 * Math.PI * (a * METERS_PER_AU) ** 2 * Math.sqrt(1 - e * e));
      }
    for (let i = 0; i < 3; i++)
      for (const b of simulation.state.bodies)
        if (b.parent && overrides[b.parent] != null) overrides[b.id] = overrides[b.parent];
  }
  return overrides;
}
// Both playback and direct jumps consume exactly the same physical steps.
/**
 * @param {InstanceType<ReturnType<typeof import('./simulation.js').createSimulation>>} simulation
 * @param {number} years
 * @param {typeof import('../domain/planets/lab.js').lab} lab
 * @param {() => number} nowMilliseconds
 */
export function* advanceYearSteps(simulation, years, lab, nowMilliseconds) {
  const days = years * DAYS_PER_JULIAN_YEAR;
  const end = simulation.state.time + days;
  if (end > 1e10) throw new Error('O salto ultrapassa o limite de tempo do cenário.');
  const incoming = () =>
    simulation.state.bodies.some(
      (b) =>
        (b.kind === 'asteroid' || b.kind === 'comet' || b.disruptive) &&
        b.parent &&
        simulation.state.bodies.some(
          (p) =>
            p.id === b.parent &&
            dot(
              b.position.map((v, k) => v - p.position[k]),
              b.velocity.map((v, k) => v - p.velocity[k]),
            ) < 0,
        ),
    );
  // Resolve incoming local projectiles with real contact timing before the long jump.
  let attempts = 0;
  while (incoming() && simulation.state.time < end && attempts++ < 2000) {
    const elapsed = simulation.advance(Math.min(1, end - simulation.state.time));
    if (elapsed < 1e-12) break;
  }
  if (incoming() && simulation.state.time < end)
    throw new Error('O encontro em andamento exige mais tempo de simulação normal antes do salto.');
  const start = simulation.state.time;
  const intervals = 100;
  for (let i = 0; i < intervals; i++) {
    const until = start + ((end - start) * (i + 1)) / intervals;
    const dt = until - simulation.state.time;
    if (dt <= 1e-10) continue;
    const landings = [];
    const flux_overrides = simulation.jumpOrbits(dt, landings);
    // Average orbital flux prevents century-size samples aliasing one season forever.
    lab?.advance({ ...simulation.state, flux_overrides }, dt, landings);
    yield { percent: i + 1, time: simulation.state.time };
  }
  simulation.state.time = end;
  simulation.state.clock_version = 2;
  simulation.state.engine = 'N-corpos · saltos longos com órbitas aproximadas';
  simulation.referenceEnergy = simulation.energy();
  simulation.last = nowMilliseconds();
  return days;
}
