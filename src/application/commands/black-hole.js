/** @import {SimulationState} from '../../types/simulation' */
import { cloneJson } from '../../core/validation.js';
import { mapVector } from '../../core/math/vectors.js';
import { predictBlackHoleEncounter } from '../../domain/stars/black-hole.js';
import { finishPassage } from './stellar.js';

/** @param {SimulationState} state
 * @param {import('../../types/commands').CommandData['black-hole-encounter']} input */
export function encounterBlackHole(state, input) {
  const { center, projectile, remnant, report, path, incoming, outgoing } =
    predictBlackHoleEncounter(state.bodies, input, state.time);
  const source = input.projectile === 'existing' ? projectile : undefined;
  const previous = state.stellar_experiment;
  state.stellar_experiment = {
    before: previous?.before ?? cloneJson(state),
    mode: 'free',
    activity: null,
    captured: [...(previous?.captured ?? []), ...(report.captured ? [report.name] : [])].slice(
      -1000,
    ),
    blackHole: report,
  };
  // Como nos lançamentos estelares, a bancada impõe o vetor relativo inicial.
  // O material ejetado leva a velocidade do baricentro (sem impulso assimétrico).
  const fraction = projectile.mass / (center.mass + projectile.mass);
  center.velocity = mapVector(
    center.velocity,
    (v, k) => v + fraction * (incoming[k] - (remnant ? 0 : outgoing[k])),
  );
  if (!remnant) {
    finishPassage(state, center, source, projectile, path[path.length - 1], outgoing);
    return;
  }
  // O centro continua identificável como 'sun' mesmo quando a vítima foi a estrela.
  Object.assign(center, remnant);
  if (!source) return;
  const removed = new Set([source.id]);
  for (const body of state.bodies) {
    if (body.parent !== source.id) continue;
    if (body.catalog) removed.add(body.id);
    else delete body.parent;
  }
  state.bodies = state.bodies.filter((body) => !removed.has(body.id));
}
