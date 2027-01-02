/** @import {CelestialBody} from '../types/simulation' */
import { G, KM_PER_AU, SECONDS_PER_DAY } from '../core/physics/units.js';
import { accelerationsFor } from '../core/physics/gravity.js';
import { advanceStellarFeeding } from '../domain/stars/stellar-feeding.js';
import { advanceAccretion } from '../domain/stars/accretion.js';
import { binaryDrift, closestBinary } from '../domain/stars/binary.js';
import { luminositySolar } from '../domain/stars/model.js';
import { isKilonovaContact } from '../domain/stars/kilonova.js';
/**
 * @param {InstanceType<ReturnType<typeof import('./simulation.js').createSimulation>>} simulation
 * @param {number} days
 * @param {typeof import('../domain/planets/lab.js').lab} lab
 * @param {typeof import('../domain/collisions/collisions.js').collisions} collisions
 * @param {(bodies: CelestialBody[], timeDays: number) => void} [onStep]
 */
export function integrate(simulation, days, lab, collisions, onStep) {
  let remaining = days;
  let steps = 0;
  let bodies = simulation.state.bodies.filter((b) => !b.catalog);
  let binary = closestBinary(bodies);
  let accelerations = binary ? accelerationsFor(bodies, binary) : simulation.acceleration();
  const tides = collisions;
  let labTime = simulation.state.time;
  let changedMass = false;
  let measuring =
    !!simulation.state.stellar_experiment ||
    simulation.state.bodies.some((body) => body.environment?.stellar_effects);
  /** @type {Map<string, number[]> | undefined} */
  let startPositions;
  const evolveEnvironmentTo = (time, landings) => {
    const elapsed = time - labTime;
    if (elapsed <= 1e-12) return;
    const previous = simulation.state.time;
    try {
      simulation.state.time = time;
      if (lab?.advance(simulation.state, elapsed, landings, startPositions)) {
        changedMass = true;
        bodies = simulation.state.bodies.filter((body) => !body.catalog);
        simulation.state.revision++;
      }
      startPositions = undefined;
    } finally {
      simulation.state.time = previous;
    }
    labTime = time;
  };
  const applyContact = (event, host, other) => {
    const atContact = { ...simulation.state, time: event.time };
    if (isKilonovaContact(event)) {
      measuring = true;
      lab?.trackStellarWorlds(atContact, undefined, event);
    }
    lab?.impact(host, event, atContact);
    if (other) lab?.impact(other, event, atContact);
  };
  const sampleWorlds = () => {
    const landings = [];
    simulation.updateCatalog(landings);
    evolveEnvironmentTo(simulation.state.time, landings);
    // Retorno de matéria, escape de gás e ruptura de luas alteram as massas.
    if ((landings.length || changedMass) && remaining > 1e-12)
      accelerations = binary ? accelerationsFor(bodies, binary) : simulation.acceleration();
    if (changedMass) simulation.referenceEnergy = simulation.energy();
    changedMass = false;
  };
  while (remaining > 1e-12 && steps < 1600) {
    const starts = new Map(bodies.map((b) => [b.id, [...b.position]]));
    if (measuring && !startPositions) {
      startPositions = starts;
      for (const body of simulation.state.bodies)
        if (body.catalog && body.environment?.stellar_exposure)
          startPositions.set(body.id, [...body.position]);
    }
    let sampleDays = 1;
    let stepDays = Math.min(0.25, remaining);
    let binaryStep = stepDays;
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
        if (binary && firstBody === binary[0] && secondBody === binary[1]) {
          // Resolver o contato até escalas menores que um segundo, mesmo
          // quando a separação for inferior ao piso dos passos planetários.
          if (separation > 0)
            binaryStep = Math.max(1e-13, 0.025 * Math.sqrt(separation ** 3 / (G * combinedMass)));
          if (
            (firstBody.kind === 'star' ||
              firstBody.binary_companion ||
              secondBody.binary_companion) &&
            bodies.length > 2
          ) {
            // Com outra estrela, resolver a perturbação sobre a órbita
            // interna a cada ~0,05 rad de fase circular. A amostragem da
            // iluminação mantém o limite de ~0,2 rad usado no par isolado.
            const perturbed = bodies.some(
              (body) =>
                (body.kind === 'star' || body.binary_companion) &&
                body !== firstBody &&
                body !== secondBody,
            );
            const phaseStep = Math.max(1e-5, binaryStep * (perturbed ? 2 : 8));
            stepDays = Math.min(stepDays, phaseStep);
            sampleDays = Math.min(sampleDays, Math.max(1e-5, binaryStep * 8));
          }
        } else if (combinedMass > 0 && separation > 1e-9) {
          const pairStep = Math.max(
            1e-5,
            0.025 * Math.sqrt((separation * separation * separation) / (G * combinedMass)),
          );
          stepDays = Math.min(stepDays, pairStep);
          // Quatro passos locais correspondem a cerca de 0,1 rad numa
          // órbita circular. Evita medir sempre a mesma fase em órbitas
          // curtas e resolve a passagem pelo periastro nas excêntricas.
          if (
            measuring &&
            pairStep * 4 < sampleDays &&
            ((firstBody.environment?.stellar_exposure && luminositySolar(secondBody)) ||
              (secondBody.environment?.stellar_exposure && luminositySolar(firstBody)))
          )
            sampleDays = pairStep * 4;
        }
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
    const drift = binary && binaryDrift(binary, bodies, accelerations, stepDays);
    if (binary && !drift) {
      // A fração capturada depende da energia na travessia do limite de maré.
      // Reduzir o erro do impulso de meio passo nas aproximações com gás.
      const tidalCapture =
        binary.some((b) => b.kind === 'black_hole') && binary.some((b) => b.kind === 'star');
      stepDays = Math.min(stepDays, tidalCapture ? binaryStep / 5 : binaryStep);
      accelerations = simulation.acceleration();
    }
    for (let i = 0; i < bodies.length; i++)
      for (let k = 0; k < 3; k++) {
        bodies[i].velocity[k] += 0.5 * stepDays * accelerations[i][k];
        bodies[i].position[k] += stepDays * bodies[i].velocity[k];
      }
    if (binary && drift) {
      Object.assign(binary[0], drift[0]);
      Object.assign(binary[1], drift[1]);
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
      ? tides.fuse(
          simulation.state,
          starts,
          stepDays,
          evolveEnvironmentTo,
          applyContact,
          drift ? binary : null,
        )
      : [];
    if (impacts.length) {
      simulation.state.events = [...simulation.state.events, ...impacts].slice(-24);
      simulation.state.collision_count += impacts.length;
      simulation.state.revision++;
      bodies = simulation.state.bodies.filter((b) => !b.catalog);
    }
    advanceStellarFeeding(
      bodies,
      simulation.state.time + stepDays,
      stepDays,
      simulation.state.collisions,
    );
    accelerations = binary && drift ? accelerationsFor(bodies, binary) : simulation.acceleration();
    for (let i = 0; i < bodies.length; i++)
      for (let k = 0; k < 3; k++) bodies[i].velocity[k] += 0.5 * stepDays * accelerations[i][k];
    if (impacts.length) simulation.referenceEnergy = simulation.energy();
    if (binary || impacts.length) {
      const next = closestBinary(bodies);
      if (!drift || next?.[0] !== binary?.[0] || next?.[1] !== binary?.[1])
        accelerations = next ? accelerationsFor(bodies, next) : simulation.acceleration();
      binary = next;
    }
    simulation.state.time += stepDays;
    advanceAccretion(bodies, simulation.state.time);
    remaining -= stepDays;
    steps++;
    // O catálogo só é atualizado em sampleWorlds. Observar apenas os corpos integrados.
    onStep?.(bodies, simulation.state.time);
    // Amostrar nos limites dos passos sem alterar a trajetória gravitacional.
    if (measuring && remaining > 1e-12 && simulation.state.time - labTime >= sampleDays)
      sampleWorlds();
  }
  sampleWorlds();
  return days - remaining;
}
