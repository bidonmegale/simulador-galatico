import { validateNumber } from '../../core/validation.js';
import { compactKinds, predictExperiment } from './model.js';

/** @param {number} initialMass
 * @param {unknown} percent */
export function massBalance(initialMass, percent) {
  const intensity = validateNumber(percent, 'Intensidade (%)', 1, 99);
  // No modo livre a intensidade é a fração de massa expulsa isotropicamente.
  // A massa inicial já inclui o material incorporado no contato.
  const remaining = initialMass * ((100 - intensity) / 100);
  if (remaining < 0.001) throw new Error('Reduza a intensidade para preservar ao menos 0,001 M☉.');
  return { initialMass, intensity, ejected: initialMass - remaining, remaining };
}

/** @param {import('../../types/simulation').CelestialBody} star
 * @param {import('../../types/commands').CommandData['supernova']} input
 * @param {number} [incorporated] */
export function predictSupernova(star, input, incorporated = 0) {
  if (star.kind !== 'star' || !compactKinds.includes(input.kind))
    throw new Error('A supernova exige uma estrela e um remanescente compacto.');
  const report = massBalance(star.mass + incorporated, input.intensity);
  const { result } = predictExperiment(star, [], {
    mode: 'free',
    kind: input.kind,
    mass: report.remaining,
  });
  return { report, result };
}
