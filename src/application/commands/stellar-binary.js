/** @import {SimulationState} from '../../types/simulation' */
import { cloneJson } from '../../core/validation.js';
import { predictBinary, stellarSystem, headOnApproach } from '../../domain/stars/stellar-pair.js';

/** @param {SimulationState} state
 * @param {import('../../types/commands').CommandData['stellar-binary']} input */
export function createStellarBinary(state, input) {
  const { stars, companion } = predictBinary(state.bodies, input);
  const experiment = state.stellar_experiment;
  state.stellar_experiment = {
    before: experiment?.before ?? cloneJson(state),
    beforeBinaryImpact: experiment?.beforeBinaryImpact,
    mode: 'free',
    activity: experiment?.activity ?? null,
    captured: experiment?.captured ?? [],
  };
  const updated = new Map(stars.map((star) => [star.id, star]));
  state.bodies = state.bodies.map((body) => updated.get(body.id) ?? body);
  state.bodies.push(companion);
}

/** @param {SimulationState} state */
export function directBinaryImpact(state) {
  const pair = stellarSystem(state.bodies)?.inner;
  if (!pair) throw new Error('Crie o sistema binário antes de provocar a colisão.');
  if (!state.collisions) throw new Error('Ative as colisões no cenário.');
  const { speeds, days } = headOnApproach(pair);
  // Um único nível adicional, sem copiar recursivamente o experimento original.
  const checkpoint = cloneJson({ ...state, stellar_experiment: null });
  if (state.stellar_experiment) {
    state.stellar_experiment.beforeBinaryImpact ??= checkpoint;
  } else {
    state.stellar_experiment = { before: checkpoint, mode: 'free', activity: null, captured: [] };
  }
  [pair.primary.velocity, pair.companion.velocity] = speeds;
  return days;
}

/** @param {SimulationState} state */
export function undoStellarExperiment(state) {
  const experiment = state.stellar_experiment;
  if (!experiment) throw new Error('Não há experimento estelar para desfazer.');
  const { beforeBinaryImpact, ...original } = experiment;
  Object.assign(state, beforeBinaryImpact ?? experiment.before, {
    revision: state.revision,
    stellar_experiment: beforeBinaryImpact ? original : null,
  });
}
