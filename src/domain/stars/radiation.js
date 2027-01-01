/** @import {CelestialBody, StellarExposure} from '../../types/simulation' */
import { SECONDS_PER_DAY } from '../../core/physics/units.js';
import { compactKinds, irradiance } from './model.js';

/** @param {CelestialBody} body */
export function stellarSource(body) {
  return body.kind === 'star' || compactKinds.includes(body.kind);
}

/** Fluxo incidente numa área perpendicular aos raios, em W/m².
 * @param {CelestialBody} world
 * @param {CelestialBody[]} sources
 * @param {{sourceId:string, byWorld:Record<string, number>}} [orbitalMean]
 * @param {Map<string, number[]>} [startPositions]
 */
export function incidentRadiation(world, sources, orbitalMean, startPositions) {
  let total = 0;
  const contributions = sources.map((source) => {
    // O salto fornece a média orbital apenas para o primário. As outras
    // fontes continuam nas posições da amostra, sem duplicar o primário.
    const mean = orbitalMean?.sourceId === source.id ? orbitalMean.byWorld[world.id] : undefined;
    let flux = mean !== undefined && Number.isFinite(mean) ? mean : irradiance(source, world);
    // Regra do trapézio nos passos orbitais. Corpos recém-formados ainda
    // não têm uma posição no início do intervalo.
    if (!Number.isFinite(mean) && startPositions?.has(world.id) && startPositions.has(source.id))
      flux = (flux + irradiance(source, world, startPositions)) / 2;
    total += flux;
    return { source, flux };
  });
  return { total, contributions };
}

/** @param {ReturnType<typeof incidentRadiation>} radiation
 * @param {StellarExposure} [exposure] */
export function radiationReport(radiation, exposure) {
  const remaining = new Map(exposure?.sources.map((entry) => [entry.id, entry]));
  const rows = radiation.contributions.map(({ source, flux }) => {
    const entry = remaining.get(source.id);
    const sameSource = entry?.kind === source.kind;
    if (sameSource) remaining.delete(source.id);
    return { source, flux, energy_j_m2: sameSource ? entry.energy_j_m2 : 0 };
  });
  // Uma estrela substituída não pode atribuir ao buraco negro a energia
  // que já emitiu. Agrupar as fontes antigas também limita o tamanho do JSON.
  let past = exposure?.past_j_m2 ?? 0;
  for (const entry of remaining.values()) past += entry.energy_j_m2;
  return { rows, past, total: radiation.total };
}

/** @param {StellarExposure} exposure
 * @param {ReturnType<typeof incidentRadiation>} radiation
 * @param {number} days */
export function accumulateRadiation(exposure, radiation, days) {
  // No instante de uma troca, atualizar só a identidade das fontes.
  if (days < 0) return;
  const { rows, past } = radiationReport(radiation, exposure);
  exposure.past_j_m2 = past;
  const seconds = days * SECONDS_PER_DAY;
  exposure.sources = rows.map(({ source, flux, energy_j_m2 }) => ({
    id: source.id,
    kind: source.kind,
    energy_j_m2: energy_j_m2 + flux * seconds,
  }));
}
