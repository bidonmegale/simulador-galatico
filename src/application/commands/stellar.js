import { predictEncounter } from '../../domain/stars/encounter.js';
import { mapVector } from '../../core/math/vectors.js';

import { cloneJson } from '../../core/validation.js';
import { predictExperiment } from '../../domain/stars/model.js';

/** @param {import('../../types/simulation').SimulationState} state
 * @param {import('../../types/commands').CommandData['stellar']} input */
export function applyStellarExperiment(state, input) {
  const star = state.bodies.find((body) => body.id === 'sun');
  if (!star) throw new Error('O sistema não tem estrela central.');
  const { result, captured } = predictExperiment(star, state.bodies, input);
  state.stellar_experiment = {
    before: state.stellar_experiment?.before ?? cloneJson(state),
    mode: input.mode,
    activity: input.activity || null,
    captured: [
      ...(state.stellar_experiment?.captured ?? []),
      ...captured.map((body) => body.name),
    ].slice(-1000),
  };
  Object.assign(star, result);
  if (captured.length) state.bodies = state.bodies.filter((body) => !captured.includes(body));
}

/** @param {import('../../types/simulation').SimulationState} state
 * @param {import('../../types/commands').CommandData['stellar-launch']} input */
export function launchAtStar(state, input) {
  const { star, source, mass, radius, path, report, incoming, outgoing } = predictEncounter(
    state.bodies,
    input,
  );
  const captured = report.incorporated > 0;
  const removed = new Set(source && captured ? [source.id] : []);
  for (const body of state.bodies)
    if (body.parent === source?.id && source && captured) removed.add(body.id);
  state.stellar_experiment = {
    before: state.stellar_experiment?.before ?? cloneJson(state),
    mode: input.mode,
    activity: null,
    captured: [
      ...(state.stellar_experiment?.captured ?? []),
      ...state.bodies.filter((b) => removed.has(b.id)).map((b) => b.name),
    ].slice(-1000),
    encounter: report,
  };
  // A ejeção é isotrópica no referencial do centro de massa. Na passagem
  // o recuo compensa a deflexão do projétil na bancada.
  star.velocity = mapVector(
    star.velocity,
    (v, k) => v + (mass / (star.mass + mass)) * (incoming[k] - (captured ? 0 : outgoing[k])),
  );
  star.mass += report.incorporated;
  if (captured) {
    state.bodies = state.bodies.filter((b) => !removed.has(b.id));
    return;
  }
  let serial = 1;
  while (state.bodies.some((b) => b.id === 'stellar-projectile-' + serial)) serial++;
  const id = 'stellar-projectile-' + serial;
  const end = path[path.length - 1];
  /** @type {import('../../types/simulation').CelestialBody} */
  const body = {
    id,
    name: report.name,
    color: '#efb780',
    kind: 'planet',
    ...source,
    mass,
    radius,
    position: mapVector(star.position, (x, k) => x + [end.x, end.y, 0][k]),
    velocity: mapVector(star.velocity, (v, k) => v + outgoing[k]),
  };
  delete body.catalog;
  delete body.kepler;
  delete body.parent;
  if (source) {
    for (const moon of state.bodies.filter((b) => b.parent === source.id)) {
      moon.position = mapVector(moon.position, (x, k) => x - source.position[k] + body.position[k]);
      moon.velocity = mapVector(moon.velocity, (v, k) => v - source.velocity[k] + body.velocity[k]);
    }
    state.bodies[state.bodies.indexOf(source)] = body;
  } else state.bodies.push(body);
}
