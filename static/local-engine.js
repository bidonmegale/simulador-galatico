// Gerado por build_offline.cjs a partir de src/infrastructure/browser/local-engine.js
(function () {
  'use strict';

  /** @import { Vector3 } from '../../types/simulation' */

  /**
   * Array.map preserva as três coordenadas, mas o tipo padrão perde o tamanho da tupla.
   * @param {Vector3} vector
   * @param {(component:number, axis:number)=>number} transform
   * @returns {Vector3}
   */
  function mapVector(vector, transform) {
    return /** @type {Vector3} */ (vector.map(transform));
  }

  /** @param {readonly number[]} a
   * @param {readonly number[]} b */
  const dot = (a, b) => a.reduce((sum, component, axis) => sum + component * b[axis], 0);
  /** @param {Vector3} a
   * @param {Vector3} b
   * @returns {Vector3} */
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];

  /** @import {Vector3} from '../../types/simulation' */
  /** @typedef {{position: Vector3, velocity: Vector3, solarDistance?: {a:number,e:number}}} OrbitStep */
  function advanceEllipse(
    {
      position,
      gravitationalParameter,
      inverseSemiMajorAxis,
      eccentricity,
      periapsisAxis,
      transverseAxis,
    },
    days,
  ) {
    const semiMajorAxis = 1 / inverseSemiMajorAxis;
    const minorAxisRatio = Math.sqrt(1 - eccentricity * eccentricity);
    const meanMotion = Math.sqrt(
      gravitationalParameter / (semiMajorAxis * semiMajorAxis * semiMajorAxis),
    );
    const initialAnomaly = Math.atan2(
      dot(position, transverseAxis) / (semiMajorAxis * minorAxisRatio),
      dot(position, periapsisAxis) / semiMajorAxis + eccentricity,
    );
    const meanAnomaly =
      (((initialAnomaly - eccentricity * Math.sin(initialAnomaly) + meanMotion * days) %
        (2 * Math.PI)) +
        2 * Math.PI) %
      (2 * Math.PI);
    let eccentricAnomaly = eccentricity < 0.8 ? meanAnomaly : Math.PI;

    // Solve Kepler’s equation with Newton iterations.
    for (let iteration = 0; iteration < 40; iteration++) {
      const step =
        (eccentricAnomaly - eccentricity * Math.sin(eccentricAnomaly) - meanAnomaly) /
        (1 - eccentricity * Math.cos(eccentricAnomaly));
      eccentricAnomaly -= step;
      if (Math.abs(step) < 1e-13) break;
    }
    const anomalyRate = meanMotion / (1 - eccentricity * Math.cos(eccentricAnomaly));
    const x = semiMajorAxis * (Math.cos(eccentricAnomaly) - eccentricity);
    const y = semiMajorAxis * minorAxisRatio * Math.sin(eccentricAnomaly);
    const vx = -semiMajorAxis * Math.sin(eccentricAnomaly) * anomalyRate;
    const vy = semiMajorAxis * minorAxisRatio * Math.cos(eccentricAnomaly) * anomalyRate;
    return { x, y, vx, vy };
  }

  function advanceHyperbola(
    { position, gravitationalParameter, inverseSemiMajorAxis, eccentricity, transverseAxis },
    days,
  ) {
    const semiMajorAxis = -1 / inverseSemiMajorAxis;
    const minorAxisRatio = Math.sqrt(eccentricity * eccentricity - 1);
    const meanMotion = Math.sqrt(
      gravitationalParameter / (semiMajorAxis * semiMajorAxis * semiMajorAxis),
    );
    const initialAnomaly = Math.asinh(
      dot(position, transverseAxis) / (semiMajorAxis * minorAxisRatio),
    );
    const meanAnomaly = eccentricity * Math.sinh(initialAnomaly) - initialAnomaly + meanMotion * days;
    let hyperbolicAnomaly = Math.asinh(meanAnomaly / eccentricity);

    // Solve Kepler’s equation with Newton iterations.
    for (let iteration = 0; iteration < 50; iteration++) {
      const step =
        (eccentricity * Math.sinh(hyperbolicAnomaly) - hyperbolicAnomaly - meanAnomaly) /
        (eccentricity * Math.cosh(hyperbolicAnomaly) - 1);
      hyperbolicAnomaly -= Math.max(-1, Math.min(1, step));
      if (Math.abs(step) < 1e-13) break;
    }
    const anomalyRate = meanMotion / (eccentricity * Math.cosh(hyperbolicAnomaly) - 1);
    const x = semiMajorAxis * (eccentricity - Math.cosh(hyperbolicAnomaly));
    const y = semiMajorAxis * minorAxisRatio * Math.sinh(hyperbolicAnomaly);
    const vx = -semiMajorAxis * Math.sinh(hyperbolicAnomaly) * anomalyRate;
    const vy = semiMajorAxis * minorAxisRatio * Math.cosh(hyperbolicAnomaly) * anomalyRate;
    return { x, y, vx, vy };
  }

  // Long jumps and debris trajectories use two-body motion. Regular steps use Verlet.
  /** @param {Vector3} position Posição relativa em UA.
   * @param {Vector3} velocity Velocidade relativa em UA por dia.
   * @param {number} gravitationalParameter Parâmetro gravitacional em UA³ por dia².
   * @param {number} days
   * @returns {OrbitStep} */
  function driftConic(position, velocity, gravitationalParameter, days) {
    const distance = Math.hypot(...position);
    const speedSquared = dot(velocity, velocity);
    const angularMomentum = cross(position, velocity);
    const angularMomentumMagnitude = Math.hypot(...angularMomentum);
    /** @returns {OrbitStep} */
    const linearMotion = () => ({
      position: mapVector(position, (component, axis) => component + velocity[axis] * days),
      velocity: [...velocity],
    });
    if (gravitationalParameter <= 0 || distance < 1e-12 || angularMomentumMagnitude < 1e-14)
      return linearMotion();
    const eccentricityVector = mapVector(
      cross(velocity, angularMomentum),
      (component, axis) => component / gravitationalParameter - position[axis] / distance,
    );
    const eccentricity = Math.hypot(...eccentricityVector);
    const inverseSemiMajorAxis = 2 / distance - speedSquared / gravitationalParameter;
    if (Math.abs(inverseSemiMajorAxis) < 1e-12 || Math.abs(eccentricity - 1) < 1e-9)
      return linearMotion();
    // The first axis points to periapsis. Circular orbits use the current radius.
    const periapsisAxis =
      eccentricity > 1e-9
        ? mapVector(eccentricityVector, (component) => component / eccentricity)
        : mapVector(position, (component) => component / distance);
    const normal = mapVector(angularMomentum, (component) => component / angularMomentumMagnitude);
    const transverseAxis = cross(normal, periapsisAxis);

    const orbit = {
      position,
      gravitationalParameter,
      inverseSemiMajorAxis,
      eccentricity,
      periapsisAxis,
      transverseAxis,
    };
    let orbitalState;
    if (inverseSemiMajorAxis > 0 && eccentricity < 1) {
      orbitalState = advanceEllipse(orbit, days);
    } else if (inverseSemiMajorAxis < 0 && eccentricity > 1) {
      orbitalState = advanceHyperbola(orbit, days);
    } else return linearMotion();

    // Project the in-plane solution back into the original 3D frame.
    const { x, y, vx, vy } = orbitalState;
    const result = {
      position: mapVector(
        periapsisAxis,
        (component, axis) => x * component + y * transverseAxis[axis],
      ),
      velocity: mapVector(
        periapsisAxis,
        (component, axis) => vx * component + vy * transverseAxis[axis],
      ),
    };
    if (![...result.position, ...result.velocity].every(Number.isFinite))
      throw new Error('Não foi possível calcular este salto orbital.');
    if (inverseSemiMajorAxis > 0 && eccentricity < 1)
      result.solarDistance = { a: 1 / inverseSemiMajorAxis, e: eccentricity };
    return result;
  }

  // Positions in AU, velocities in AU/day, masses in solar masses and radii in km.
  const G = 0.0002959122082855911; // AU³ / (solar mass × day²)
  const EARTH_MASS_IN_SOLAR_MASSES = 3.0034896e-6;
  const KM_PER_AU = 149597870.7;
  const SECONDS_PER_DAY = 86400;

  /** @import {CelestialBody} from '../types/simulation' */
  /**
   * @param {InstanceType<ReturnType<typeof import('./simulation.js').createSimulation>>} simulation
   * @param {number} days
   * @param {typeof import('../domain/planets/lab.js').lab} lab
   * @param {typeof import('../domain/collisions/collisions.js').collisions} collisions
   */
  function integrate(simulation, days, lab, collisions) {
    let remaining = days;
    let steps = 0;
    let accelerations = simulation.acceleration();
    let bodies = simulation.state.bodies.filter((b) => !b.catalog);
    const tides = collisions;
    let labTime = simulation.state.time;
    const evolveEnvironmentTo = (time, landings) => {
      const elapsed = time - labTime;
      if (elapsed <= 1e-12) return;
      const previous = simulation.state.time;
      try {
        simulation.state.time = time;
        lab?.advance(simulation.state, elapsed, landings);
      } finally {
        simulation.state.time = previous;
      }
      labTime = time;
    };
    const applyContact = (event, host, other) => {
      const atContact = { ...simulation.state, time: event.time };
      lab?.impact(host, event, atContact);
      if (other) lab?.impact(other, event, atContact);
    };
    while (remaining > 1e-12 && steps < 1600) {
      const starts = new Map(bodies.map((b) => [b.id, [...b.position]]));
      let stepDays = Math.min(0.25, remaining);
      /** @type {Array<[CelestialBody,CelestialBody,number]>} */
      const encounters = [];
      for (let i = 0; i < bodies.length; i++)
        for (let j = i + 1; j < bodies.length; j++) {
          const firstBody = bodies[i];
          const secondBody = bodies[j];
          const separation = Math.hypot(
            ...firstBody.position.map((x, k) => x - secondBody.position[k]),
          );
          const combinedMass = firstBody.mass + secondBody.mass;
          if (combinedMass > 0 && separation > 1e-9)
            stepDays = Math.min(
              stepDays,
              Math.max(
                1e-5,
                0.025 * Math.sqrt((separation * separation * separation) / (G * combinedMass)),
              ),
            );
          if (
            (firstBody.kind === 'planet' || firstBody.kind === 'moon') &&
            (secondBody.kind === 'planet' || secondBody.kind === 'moon')
          ) {
            const onset =
              (tides.tideSettings.startRadii * Math.max(firstBody.radius, secondBody.radius)) /
              KM_PER_AU;
            if (
              separation < onset * 1.1 ||
              separation - onset <
                stepDays *
                  Math.hypot(
                    firstBody.velocity[0] - secondBody.velocity[0],
                    firstBody.velocity[1] - secondBody.velocity[1],
                    firstBody.velocity[2] - secondBody.velocity[2],
                  )
            )
              encounters.push([firstBody, secondBody, separation * KM_PER_AU]);
          }
        }
      for (let i = 0; i < bodies.length; i++)
        for (let k = 0; k < 3; k++) {
          bodies[i].velocity[k] += 0.5 * stepDays * accelerations[i][k];
          bodies[i].position[k] += stepDays * bodies[i].velocity[k];
        }
      // Integrate in simulated seconds, independently of cameras and render cadence.
      const strongest = new Map();
      for (const [a, b, start] of encounters) {
        const end = KM_PER_AU * Math.hypot(...a.position.map((x, k) => x - b.position[k]));
        const outer = Math.min(start, tides.tideSettings.startRadii * Math.max(a.radius, b.radius));
        const inner = Math.max(end, a.radius + b.radius);
        if (outer <= inner) continue;
        const seconds = (stepDays * SECONDS_PER_DAY * (outer - inner)) / (start - end);
        for (const [body, other] of [
          [a, b],
          [b, a],
        ]) {
          const stress = tides.tideStress(body, other, (outer + inner) / 2);
          if (stress > (strongest.get(body)?.stress || 0))
            strongest.set(body, { source: other.id, stress, seconds });
        }
      }
      for (const body of bodies) {
        const tide = strongest.get(body);
        if (tide) {
          const heat = body.tidal_heating?.source === tide.source ? body.tidal_heating.heat : 0;
          body.tidal_heating = {
            source: tide.source,
            heat: tides.heatAfterTide(heat, tide.stress, tide.seconds),
          };
        } else if (body.tidal_heating) delete body.tidal_heating;
      }
      const impacts = simulation.state.collisions
        ? tides.fuse(simulation.state, starts, stepDays, evolveEnvironmentTo, applyContact)
        : [];
      if (impacts.length) {
        simulation.state.events = [...simulation.state.events, ...impacts].slice(-24);
        simulation.state.collision_count += impacts.length;
        simulation.state.revision++;
        bodies = simulation.state.bodies.filter((b) => !b.catalog);
      }
      accelerations = simulation.acceleration();
      for (let i = 0; i < bodies.length; i++)
        for (let k = 0; k < 3; k++) bodies[i].velocity[k] += 0.5 * stepDays * accelerations[i][k];
      if (impacts.length) simulation.referenceEnergy = simulation.energy();
      simulation.state.time += stepDays;
      remaining -= stepDays;
      steps++;
    }
    const landings = [];
    simulation.updateCatalog(landings);
    evolveEnvironmentTo(simulation.state.time, landings);
    return days - remaining;
  }

  /** @import {Vector3} from '../types/simulation' */
  /**
   * @param {InstanceType<ReturnType<typeof import('./simulation.js').createSimulation>>} simulation
   * @param {number} days
   * @param {import('./catalog.js').Landing[]} [landings]
   */
  function jumpOrbits(simulation, days, landings) {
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
            ((primary.luminosity_solar ?? 1) * 3.828e26) /
            (4 * Math.PI * (a * 149597870700) ** 2 * Math.sqrt(1 - e * e));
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
  function* advanceYearSteps(simulation, years, lab, nowMilliseconds) {
    const days = years * 365.25;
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

  // Playback uses the same instantaneous orbit on its own display copy.
  // For impact moons the accumulated angle includes tidal recession.
  /** @param {import('../../types/simulation').CelestialBody} body
   * @param {import('../../types/simulation').PhysicalBody} parent
   * @param {number} time */
  function placeSatellite(body, parent, time) {
    const orbit = body.kepler;
    let phase = orbit.mean + (2 * Math.PI * time) / orbit.period;
    if (body.impact_origin?.birth_a) {
      const origin = body.impact_origin;
      const age = Math.max(0, time - origin.formed);
      // Constant-Q tidal approximation: a^(13/2) grows linearly with time.
      const tau = 365.25 * 5000;
      const log = Math.log1p(age / tau);
      const birthPeriod = 2 * Math.PI * Math.sqrt(origin.birth_a ** 3 / (G * parent.mass));
      phase =
        orbit.mean +
        ((2 * Math.PI) / birthPeriod) * (origin.formed + tau * 1.3 * Math.expm1(log / 1.3));
      orbit.a = origin.birth_a * Math.exp((2 * log) / 13);
      orbit.period = birthPeriod * Math.exp((3 * log) / 13);
    }
    const mean = ((phase % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    let eccentric = orbit.e < 0.8 ? mean : Math.PI;
    for (let i = 0; i < 30; i++) {
      const correction =
        (eccentric - orbit.e * Math.sin(eccentric) - mean) / (1 - orbit.e * Math.cos(eccentric));
      eccentric -= correction;
      if (Math.abs(correction) < 1e-13) break;
    }
    const x = orbit.a * (Math.cos(eccentric) - orbit.e);
    const y = orbit.a * Math.sqrt(1 - orbit.e * orbit.e) * Math.sin(eccentric);
    const n = (2 * Math.PI) / orbit.period;
    const vx = (-orbit.a * n * Math.sin(eccentric)) / (1 - orbit.e * Math.cos(eccentric));
    const vy =
      (orbit.a * n * Math.sqrt(1 - orbit.e * orbit.e) * Math.cos(eccentric)) /
      (1 - orbit.e * Math.cos(eccentric));
    body.position = mapVector(orbit.u, (u, k) => parent.position[k] + x * u + y * orbit.v[k]);
    body.velocity = mapVector(orbit.u, (u, k) => parent.velocity[k] + vx * u + vy * orbit.v[k]);
  }

  /** @import {CelestialBody,SimulationState} from '../types/simulation' */
  /** @typedef {{host:CelestialBody,packet:CelestialBody,time:number}} Landing */
  /**
   * @param {SimulationState} state
   * @param {Landing[] | undefined} landings
   * @param {typeof import('../domain/collisions/collisions.js').collisions} collisions
   */
  function updateCatalog(state, landings, collisions) {
    // Balance each impact family's inertial momentum across the ballistic
    // drift, fallback and condensation, including steps that skip a landing.
    const balances = new Map();
    const tracked = (b) => b.catalog && (b.stream || b.debris?.launch || b.impact_origin);
    for (const b of state.bodies.filter(tracked)) {
      const family = balances.get(b.parent) || { momentum: [0, 0, 0], members: [] };
      b.velocity.forEach((v, k) => (family.momentum[k] += v * b.mass));
      balances.set(b.parent, family);
    }
    const hosts = new Map(state.bodies.map((b) => [b.id, b]));
    for (const [id, family] of balances) {
      const host = hosts.get(id);
      if (host) host.velocity.forEach((v, k) => (family.momentum[k] += v * host.mass));
    }
    state.bodies = state.bodies.filter((b) => {
      const f = b.stream;
      const host = hosts.get(b.parent);
      if (f?.fate !== 'fallback' || !host || state.time - f.born < f.duration) return true;
      landings?.push({ host, packet: b, time: f.born + f.duration });
      host.mass += b.mass;
      host.radius = Math.cbrt(host.radius ** 3 + b.radius ** 3);
      state.revision++;
      return false;
    });
    collisions.evolve(state, landings);
    const byId = new Map(state.bodies.map((b) => [b.id, b]));
    for (const b of state.bodies) {
      delete b.impact_disk;
      delete b.impact_streams;
    }
    for (const b of state.bodies) {
      if (!b.catalog) continue;
      const parent = byId.get(b.parent);
      if (!parent) continue;
      if (tracked(b)) balances.get(b.parent)?.members.push(b);
      if (b.stream) {
        const f = b.stream;
        const local = driftConic(f.start, f.launch, f.mu, Math.max(0, state.time - f.born));
        b.position = mapVector(local.position, (x, k) => parent.position[k] + x);
        b.velocity = mapVector(local.velocity, (x, k) => parent.velocity[k] + x);
        (parent.impact_streams ??= []).push(f);
        continue;
      }
      if (b.debris) {
        const d = b.debris;
        const o = b.kepler;
        const unit = d.launch_radius || parent.radius / KM_PER_AU;
        /** @type {import('../types/simulation').DiskPacket} */
        const packet = {
          ...d,
          body_id: b.id,
          rotation_period_days: b.rotation_period_days,
          chunk_radius: b.radius / parent.radius,
          a: o.a / unit,
          period: o.period,
          mean: o.mean,
          u: o.u,
          v: o.v,
        };
        (parent.impact_disk ??= []).push(packet);
        if (d.launch) {
          packet.radius_scale = (unit * KM_PER_AU) / parent.radius;
          const local = collisions.diskMotion(packet, state.time);
          b.position = mapVector(local.position, (x, k) => parent.position[k] + x * unit);
          b.velocity = mapVector(local.velocity, (x, k) => parent.velocity[k] + x * unit);
          continue;
        }
      }
      placeSatellite(b, parent, state.time);
    }
    for (const [id, { momentum, members }] of balances) {
      const host = byId.get(id);
      if (!host) continue;
      const family = [host, ...members];
      const mass = family.reduce((sum, b) => sum + b.mass, 0);
      for (let k = 0; k < 3; k++) {
        const impulse = momentum[k] - family.reduce((sum, b) => sum + b.mass * b.velocity[k], 0);
        for (const b of family) b.velocity[k] += impulse / mass;
      }
    }
  }

  /** @template T
   * @param {T} value
   * @returns {T} */
  function cloneJson(value) {
    return JSON.parse(JSON.stringify(value));
  }

  /** @param {unknown} value
   * @param {string} label
   * @param {number} min
   * @param {number} max */
  const validateNumber = (value, label, min, max) => {
    const n = Number(value);
    if (
      value === null ||
      value === '' ||
      typeof value === 'boolean' ||
      !Number.isFinite(n) ||
      n < min ||
      n > max
    )
      throw new Error(`${label}: valor fora do intervalo ${min} a ${max}.`);
    return n;
  };
  const validateVector = (v, label, max) => {
    if (!Array.isArray(v) || v.length !== 3) throw new Error(`${label}: informe três coordenadas.`);
    return /** @type {import('../types/simulation').Vector3} */ (
      v.map((x) => validateNumber(x, label, -max, max))
    );
  };
  const isHexColor = (x) => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x);

  function migrateClock(environment, oldYears, newYears) {
    const convert = (value) => Math.max(0, newYears - Math.max(0, oldYears - value) / 3652.5);
    const civilization = environment.civilization;
    if (civilization) {
      civilization.history.forEach((x) => (x.years = convert(x.years)));
      civilization.years = newYears;
    }
    for (const x of [...environment.history, ...environment.craters])
      if (x.game_years != null) x.game_years = convert(x.game_years);
    for (const log of environment.experiments)
      for (const sample of [log.before, log.after])
        if (sample) {
          if (sample.game_years != null) sample.game_years = convert(sample.game_years);
          if (sample.visual)
            migrateClock(
              sample.visual.environment,
              sample.visual.environment.civilization?.years || 0,
              Math.min(newYears, log.time / 365.25),
            );
        }
  }
  function parseScenario(data, { collisions, lab, expeditions }) {
    if (
      !data ||
      data.version !== 1 ||
      !Array.isArray(data.bodies) ||
      data.bodies.length < 0 ||
      data.bodies.length > 1000
    )
      throw new Error('Cenário inválido.');
    const ids = new Set();
    const bodies = data.bodies.map((b, index) => {
      if (!b || typeof b !== 'object') throw new Error('Corpo inválido.');
      const id = String(b.id || '').slice(0, 80);
      const name = String(b.name || '')
        .trim()
        .slice(0, 40);
      const mass = validateNumber(b.mass, 'Massa solar', 0, 600);
      if (
        !id ||
        ids.has(id) ||
        !name ||
        !isHexColor(b.color) ||
        ![
          'star',
          'planet',
          'comet',
          'asteroid',
          'moon',
          'neutron_star',
          'black_hole',
          'pulsar',
          'magnetar',
        ].includes(b.kind)
      )
        throw new Error('Corpo inválido.');
      if (id === 'sun' && (b.kind !== 'star' || mass <= 0))
        throw new Error('Um corpo identificado como Sol deve ser uma estrela de massa positiva.');
      let catalogFields = {};
      if (b.catalog && b.stream) catalogFields = { catalog: true };
      else if (b.catalog) {
        const o = b.kepler;
        if (b.kind !== 'moon' || !o || typeof o !== 'object')
          throw new Error('Órbita de catálogo inválida.');
        catalogFields = {
          catalog: true,
          radius_unknown: !!b.radius_unknown,
          mass_unknown: !!b.mass_unknown,
          kepler: {
            a: validateNumber(o.a, 'a', 1e-10, 100),
            e: validateNumber(o.e, 'e', 0, 0.999),
            mean: validateNumber(o.mean, 'M', -1e8, 1e8),
            period: validateNumber(o.period, 'P', 0.001, 1e8),
            u: validateVector(o.u, 'u', 1),
            v: validateVector(o.v, 'v', 1),
          },
        };
      }
      const rotation =
        b.rotation_period_days != null
          ? {
              rotation_period_days: validateNumber(
                b.rotation_period_days,
                'Período de rotação',
                0.001,
                1e8,
              ),
            }
          : {};
      const stellar =
        b.kind === 'star' && b.luminosity_solar != null
          ? { luminosity_solar: validateNumber(b.luminosity_solar, 'Luminosidade solar', 0, 1e8) }
          : {};
      const exoplanet =
        b.kind === 'planet' && ['gas', 'rock'].includes(b.exoplanet_class)
          ? { exoplanet_class: b.exoplanet_class }
          : {};
      ids.add(id);
      return {
        ...collisions.validateBody(b),
        ...(b.composition != null ? { composition: lab.projectileComposition(b.composition) } : {}),
        ...exoplanet,
        ...stellar,
        ...(b.environment != null ? { environment: lab.validate(b.environment) } : {}),
        ...catalogFields,
        ...rotation,
        ...(b.parent != null ? { parent: String(b.parent).slice(0, 80) } : {}),
        id,
        name,
        mass,
        radius: validateNumber(b.radius, 'Raio', 0.001, 1e9),
        color: b.color,
        kind: b.kind,
        position: validateVector(b.position, 'Posição', 1e8),
        velocity: validateVector(b.velocity, 'Velocidade', 1e4),
      };
    });
    if (bodies.filter((b) => !b.catalog).length > 60)
      throw new Error('O cenário excede 60 corpos dinâmicos.');
    for (const b of bodies)
      if (b.parent && (!ids.has(b.parent) || b.parent === b.id))
        throw new Error('Corpo principal do satélite inválido.');
    const time = validateNumber(data.time, 'Tempo', 0, 1e10);
    const speed = validateNumber(data.speed ?? 35, 'Velocidade', 0.1, 365);
    const epoch = data.epoch ?? '2000-01-01T12:00:00Z';
    if (
      typeof epoch !== 'string' ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(epoch) ||
      !Number.isFinite(Date.parse(epoch)) ||
      new Date(epoch).toISOString().replace('.000Z', 'Z') !== epoch
    )
      throw new Error('Data inicial inválida.');
    const collisionsEnabled = data.collisions ?? true;
    if (typeof collisionsEnabled !== 'boolean') throw new Error('Estado de colisões inválido.');
    let reference_frame = data.reference_frame ?? null;
    if (reference_frame !== null) {
      if (typeof reference_frame !== 'object' || Array.isArray(reference_frame))
        throw new Error('Referencial do cenário inválido.');
      reference_frame = {
        position: validateVector(reference_frame.position, 'Origem', 1e8),
        velocity: validateVector(reference_frame.velocity, 'Velocidade da origem', 1e4),
        time: validateNumber(reference_frame.time, 'Época da origem', 0, 1e10),
      };
    }
    if (data.clock_version != null && data.clock_version !== 2)
      throw new Error('Versão do relógio inválida.');
    if (data.clock_version !== 2)
      for (const b of bodies)
        if (b.environment)
          migrateClock(b.environment, b.environment.civilization?.years || 0, time / 365.25);
    const history = collisions.validate(data);
    const system_id = typeof data.system_id === 'string' ? data.system_id.slice(0, 80) : null;
    const interstellar = expeditions.validate(data.interstellar);
    return {
      interstellar,
      system_id,
      bodies,
      time,
      speed,
      epoch,
      collisions: true,
      reference_frame,
      ...history,
      clock_version: 2,
      paused: true,
    };
  }

  /** @import { PhysicalBody, Vector3 } from '../../types/simulation' */
  /** @param {readonly PhysicalBody[]} allBodies */
  function totalEnergy(allBodies) {
    const bodies = allBodies.filter((body) => !body.catalog);
    let energy = 0;
    for (let i = 0; i < bodies.length; i++) {
      const firstBody = bodies[i];
      energy +=
        0.5 *
        firstBody.mass *
        firstBody.velocity.reduce((sum, component) => sum + component * component, 0);
      for (let j = i + 1; j < bodies.length; j++) {
        const secondBody = bodies[j];
        const distance = Math.hypot(
          ...firstBody.position.map((component, axis) => component - secondBody.position[axis]),
        );
        if (distance > 1e-12) energy -= (G * firstBody.mass * secondBody.mass) / distance;
      }
    }
    return energy;
  }

  /** @param {readonly PhysicalBody[]} allBodies */
  function accelerationsFor(allBodies) {
    const bodies = allBodies.filter((body) => !body.catalog);
    /** @type {Vector3[]} */
    const accelerations = bodies.map(() => [0, 0, 0]);
    for (let i = 0; i < bodies.length; i++)
      for (let j = i + 1; j < bodies.length; j++) {
        const firstBody = bodies[i];
        const secondBody = bodies[j];
        const displacement = secondBody.position.map(
          (component, axis) => component - firstBody.position[axis],
        );
        // Limit acceleration when bodies overlap during a collision.
        const minimumDistance = Math.max(
          ((firstBody.radius + secondBody.radius) / KM_PER_AU) * 0.1,
          1e-9,
        );
        const distanceSquared = Math.max(
          displacement.reduce((sum, component) => sum + component * component, 0),
          minimumDistance * minimumDistance,
        );
        const gravityFactor = G / (distanceSquared * Math.sqrt(distanceSquared));
        for (let axis = 0; axis < 3; axis++) {
          accelerations[i][axis] += gravityFactor * secondBody.mass * displacement[axis];
          accelerations[j][axis] -= gravityFactor * firstBody.mass * displacement[axis];
        }
      }
    return accelerations;
  }

  /** @param {import('../../types/simulation').SimulationState} state
   * @param {import('../../types/commands').AddBody} data */
  function addBody(state, data) {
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
    /** @type {PhysicalBody & {id?:string}} */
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
        (x, k) => (x * SECONDS_PER_DAY) / KM_PER_AU + sun.velocity[k],
      );
    } else {
      if (data.mode && data.mode !== 'orbital') throw new Error('Modo de criação inválido.');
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
      const inc = (validateNumber(data.inclination ?? 0, 'Inclinação', 0, 180) * Math.PI) / 180;
      const mean = (validateNumber(data.phase ?? 0, 'Fase', 0, 360) * Math.PI) / 180;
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
      const node = (validateNumber(data.node ?? 0, 'Nó ascendente', 0, 360) * Math.PI) / 180;
      const arg = (validateNumber(data.arg ?? 0, 'Argumento de periélio', 0, 360) * Math.PI) / 180;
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

  /** @param {import('../../types/simulation').SimulationState} state
   * @param {import('../../types/commands').CommandData['collision-launch']} data */
  function launchCollision(state, data, { lab, updateCatalog }) {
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

  function launchDemoImpact(state, id) {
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

  /** @import {SimulationState, SavedScenario, InitialState} from '../types/simulation' */
  /** @import {SimulationCommand, CommandData} from '../types/commands' */
  /** @typedef {{percent:number,time:number}} TimeProgress */
  /* Standalone browser engine: adaptive Velocity Verlet. */

  /**
   * @param {object} dependencies
   * @param {() => InitialState} dependencies.initialState
   * @param {typeof import('../domain/planets/lab.js').lab} dependencies.lab
   * @param {typeof import('../domain/collisions/collisions.js').collisions} dependencies.collisions
   * @param {typeof import('../domain/planets/lab.js').interstellar} dependencies.interstellar
   * @param {() => number} dependencies.nowMilliseconds
   */
  function createSimulation({
    initialState,
    lab,
    collisions,
    interstellar: expeditions,
    nowMilliseconds,
  }) {
    class LocalSimulation {
      constructor() {
        /** @type {SimulationState} */
        this.state;
        /** @type {(state: SimulationState, seconds:number) => number} */
        this.playbackSpeed;
        /** @type {(progress: TimeProgress) => void} */
        this.onTimeProgress;
        this.reset();
      }

      reset() {
        this.state = Object.assign(cloneJson(initialState()), {
          interstellar: expeditions.fresh(),
          collisions: true,
          events: [],
          collision_count: 0,
          clock_version: 2,
        });
        const today = new Date();
        this.state.epoch = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()))
          .toISOString()
          .replace('.000Z', 'Z');
        this.state.engine = 'N-corpos + luas keplerianas';
        this.referenceEnergy = this.energy();
        this.last = nowMilliseconds();
      }

      energy() {
        return totalEnergy(this.state.bodies);
      }
      acceleration() {
        return accelerationsFor(this.state.bodies);
      }

      /** @param {number} days */
      advance(days) {
        return integrate(this, days, lab, collisions);
      }
      jumpOrbits(days, landings) {
        return jumpOrbits(this, days, landings);
      }
      /** @param {number} years
       * @param {(progress: TimeProgress) => void} [onProgress] */
      advanceYears(years, onProgress) {
        const steps = this.advanceYearSteps(years);
        let step;
        do {
          step = steps.next();
          if (step.done === false && step.value.percent % 10 === 0) onProgress?.(step.value);
        } while (!step.done);
        return step.value;
      }
      advanceYearSteps(years) {
        return advanceYearSteps(this, years, lab, nowMilliseconds);
      }
      async replayYears(path, data, onFrame) {
        if (path !== 'time-jump' && !(path === 'lab-action' && data.action === 'game_evolve'))
          throw new Error('Reprodução de tempo inválida.');
        const years = validateNumber(data.years, 'Anos do sistema', 1, 10000000);
        const previousTime = this.state.time;
        const run = async () => {
          for (const progress of this.advanceYearSteps(years)) {
            const frame = cloneJson(this.state);
            expeditions.update(frame, frame.time - previousTime);
            await onFrame({ progress, state: frame });
          }
        };
        try {
          if (path === 'lab-action') await lab.apply(this.state, data, run);
          else await run();
          expeditions.update(this.state, this.state.time - previousTime);
          this.edit();
          this.state.energy_error = this.referenceEnergy
            ? Math.abs((this.energy() - this.referenceEnergy) / this.referenceEnergy)
            : 0;
          this.last = nowMilliseconds();
          return cloneJson(this.state);
        } finally {
          this.last = nowMilliseconds();
        }
      }
      static placeSatellite(body, parent, time) {
        return placeSatellite(body, parent, time);
      }

      updateCatalog(landings) {
        return updateCatalog(this.state, landings, collisions);
      }

      /** @param {CommandData['add']} data */
      add(data) {
        addBody(this.state, data);
        this.edit();
      }

      edit() {
        this.state.revision++;
        this.referenceEnergy = this.energy();
      }

      /** @param {SavedScenario} data */
      load(data) {
        const restored = parseScenario(data, { collisions, lab, expeditions });
        Object.assign(this.state, restored);
        this.updateCatalog();
        this.edit();
      }

      /** @param {CommandData['collision-launch']} data */
      launchCollision(data) {
        launchCollision(this.state, data, { lab, updateCatalog: () => this.updateCatalog() });
        this.edit();
      }
      demoImpact(id) {
        launchDemoImpact(this.state, id);
        this.edit();
      }

      /** @param {SimulationCommand} args
       * @returns {SimulationState} */
      request(...args) {
        const [path, data] = args;
        const now = nowMilliseconds();
        const elapsed = Math.min((now - this.last) / 1000, 0.15);
        this.last = now;
        const previousTime = this.state.time;
        switch (path) {
          case 'state': {
            // A view may slow playback without changing the saved/manual speed or
            // the shared physical clock. Explicit steps and time jumps bypass it.
            const requested =
              this.playbackSpeed?.(this.state, Math.max(0, elapsed)) ?? this.state.speed;
            const speed = Number.isFinite(requested)
              ? Math.max(0, Math.min(this.state.speed, requested))
              : this.state.speed;
            if (!this.state.paused) this.advance(Math.max(0, elapsed) * speed);
            break;
          }
          case 'control': {
            const controls = data ?? {};
            const speed =
              'speed' in controls
                ? validateNumber(controls.speed, 'Velocidade', 0.1, 365)
                : this.state.speed;
            if ('paused' in controls && typeof controls.paused !== 'boolean')
              throw new Error('Estado de pausa inválido.');
            this.state.speed = speed;
            if ('paused' in controls) this.state.paused = controls.paused;
            break;
          }
          case 'campaign-start':
            expeditions.startCampaign(this.state);
            this.edit();
            break;
          case 'sector-conquer':
            expeditions.conquer(this.state, data);
            this.edit();
            break;
          case 'interstellar-build':
            expeditions.build(this.state, data);
            this.edit();
            break;
          case 'interstellar-launch':
            expeditions.launch(this.state, data);
            this.edit();
            break;
          case 'lab-open': {
            const body = this.state.bodies.find((b) => b.id === data.target);
            if (!body) throw new Error('Corpo não encontrado.');
            lab.ensure(body, this.state);
            break;
          }
          case 'lab-action':
            lab.apply(this.state, data, (years) => this.advanceYears(years, this.onTimeProgress));
            this.edit();
            break;
          case 'time-jump':
            this.advanceYears(
              validateNumber(data.years, 'Anos do sistema', 1, 10000000),
              this.onTimeProgress,
            );
            this.edit();
            break;
          case 'lab-step':
            this.advance(validateNumber(data.days, 'Dias', 0.01, 365));
            break;
          case 'collision-launch':
            this.launchCollision(data);
            break;
          case 'impact-demo':
            this.demoImpact(data.target);
            break;
          case 'add':
            this.add(data);
            break;
          case 'remove': {
            if (data.id === 'sun') {
              const sun = this.state.bodies.find((b) => b.id === 'sun');
              if (sun)
                this.state.reference_frame = {
                  position: [...sun.position],
                  velocity: [...sun.velocity],
                  time: this.state.time,
                };
            }
            if (!this.state.bodies.some((b) => b.id === data.id))
              throw new Error('Corpo não encontrado.');
            const removed = new Set([data.id]);
            if (data.id === 'sun') {
              for (const b of this.state.bodies) if (b.parent === 'sun') delete b.parent;
            } else
              for (let i = 0; i < this.state.bodies.length; i++)
                for (const b of this.state.bodies) if (removed.has(b.parent)) removed.add(b.id);
            this.state.bodies = this.state.bodies.filter((b) => !removed.has(b.id));
            this.edit();
            break;
          }
          case 'reset':
            this.reset();
            break;
          case 'load':
            this.load(data);
            break;
          default:
            throw new Error('Operação desconhecida.');
        }
        expeditions.update(
          this.state,
          ['load', 'reset'].includes(path) ? 0 : this.state.time - previousTime,
        );
        this.state.energy_error = this.referenceEnergy
          ? Math.abs((this.energy() - this.referenceEnergy) / this.referenceEnergy)
          : 0;
        return cloneJson(this.state);
      }
    }
    LocalSimulation.driftConic = driftConic;
    return LocalSimulation;
  }

  window.OrbitaLocalSimulation = createSimulation({
    initialState: () => window.ORBITA_INITIAL,
    lab: window.OrbitaLab,
    collisions: window.OrbitaCollisions,
    interstellar: window.OrbitaInterstellar,
    nowMilliseconds: () => performance.now(),
  });

})();
