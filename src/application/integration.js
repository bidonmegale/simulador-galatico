/** @import {CelestialBody} from '../types/simulation' */
import { G, KM_PER_AU, SECONDS_PER_DAY } from '../core/physics/units.js';
/**
 * @param {InstanceType<ReturnType<typeof import('./simulation.js').createSimulation>>} simulation
 * @param {number} days
 * @param {typeof import('../domain/planets/lab.js').lab} lab
 * @param {typeof import('../domain/collisions/collisions.js').collisions} collisions
 */
export function integrate(simulation, days, lab, collisions) {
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
            (simulation.tideSettings.startRadii * Math.max(firstBody.radius, secondBody.radius)) /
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
      const outer = Math.min(
        start,
        simulation.tideSettings.startRadii * Math.max(a.radius, b.radius),
      );
      const inner = Math.max(end, a.radius + b.radius);
      if (outer <= inner) continue;
      const seconds = (stepDays * SECONDS_PER_DAY * (outer - inner)) / (start - end);
      for (const [body, other] of [
        [a, b],
        [b, a],
      ]) {
        const stress = tides.tideStress(body, other, (outer + inner) / 2, simulation.tideSettings);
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
