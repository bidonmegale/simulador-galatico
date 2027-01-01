/** @import {CelestialBody} from '../../types/simulation' */
import { validateNumber } from '../../core/validation.js';
import { predictExperiment, stellarValues } from './model.js';

/** Fração do percurso didático, sem relação com a data orbital.
 * @param {unknown} value */
export function stellarProgress(value) {
  return validateNumber(value, 'Evolução estelar (%)', 0, 100);
}

/** @param {number} mass
 * @param {number} progress */
export function agingTrackPoint(mass, progress) {
  // O catálogo não informa a idade. Partimos da estrela atual e reservamos
  // os últimos 30% do controle para explorar em detalhe as fases rápidas.
  const main = Math.min(progress / 70, 1);
  const late = Math.max(0, (progress - 70) / 30);
  const dwarf = mass < 0.35;
  const giant = mass >= 8 ? 'Supergigante vermelha' : 'Gigante vermelha';
  const phase =
    progress < 70
      ? 'Sequência principal'
      : dwarf
        ? late < 2 / 3
          ? 'Aquecimento da anã'
          : 'Anã azul hipotética'
        : late < 2 / 3
          ? 'Expansão'
          : giant;
  // Multiplicadores ilustrativos contínuos. As anãs de baixa massa
  // aquecem sem passar pela expansão de uma gigante solar.
  const radius = 1.2 ** main * (dwarf ? 0.9 : 100) ** late;
  const temperature = 1.04 ** main * (dwarf ? 2 : 0.6) ** late;
  const millionYears = Math.max(3, 5000 * mass ** -2.5) * (main + 0.1 * late);
  return { phase, radius, temperature, millionYears };
}

/** @param {CelestialBody} star
 * @param {CelestialBody[]} bodies
 * @param {number} previous
 * @param {number} progress */
export function predictAging(star, bodies, previous, progress) {
  if (star.kind !== 'star' || star.brown_dwarf || star.mass < 0.075)
    throw new Error('Escolha uma estrela em fusão para acompanhar a evolução.');
  if (stellarProgress(progress) <= previous) throw new Error('Escolha uma fase posterior.');
  const current = stellarValues(star);
  const from = agingTrackPoint(star.mass, previous);
  const to = agingTrackPoint(star.mass, progress);
  // Usar razões evita reaplicar a expansão já salva ao retomar o percurso.
  return predictExperiment(star, bodies, {
    kind: 'star',
    mode: 'free',
    radius: current.radius * (to.radius / from.radius),
    temperature: current.temperature * (to.temperature / from.temperature),
    period: current.period,
  });
}
