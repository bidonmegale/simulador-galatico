import { supported, ensure, relaxTemperature, record } from './climate.js';
import { gameEnsure } from './population.js';
import { YEAR_DAYS, clamp } from './parameters.js';
import { returnHeat } from './impacts.js';
import { gameAdvance } from './civilization.js';
import { incidentRadiation, stellarSource } from '../stars/radiation.js';
import { stellarSystem, orbitalReference } from '../stars/stellar-pair.js';
import { advanceStellarWorld } from './stellar-evolution.js';
import { formBelt } from './stellar-debris.js';

function advance(state, days, landings = [], startPositions = undefined) {
  landings.sort((a, b) => a.time - b.time);
  const start = Math.max(0, state.time - days);
  const sources = state.bodies.filter(stellarSource);
  const center = sources.find((body) => body.id === 'sun');
  const system = stellarSystem(sources);
  const brokenMoons = [];
  let massChanged = false;
  // Reutilizar o mesmo fluxo nas consultas de clima, vida e projetos deste
  // intervalo. A tabela temporária não faz parte do cenário salvo.
  const interval = { ...state, flux_overrides: Object.create(null) };
  for (const body of state.bodies) {
    if (!supported(body)) continue;
    const radiation = incidentRadiation(body, sources, state.orbitalMean, startPositions);
    interval.flux_overrides[body.id] = state.flux_overrides?.[body.id] ?? radiation.total;
    ensure(body, { ...interval, time: start });
    gameEnsure(body).years = start / YEAR_DAYS;
    if (state.stellar_experiment || body.environment.stellar_effects) {
      const mass = body.mass;
      const reference = system ? orbitalReference(system, body) : center;
      const brokenAt = advanceStellarWorld(body, interval, start, radiation, reference, landings);
      if (brokenAt != null) brokenMoons.push({ body, time: brokenAt });
      if (body.mass !== mass && !body.catalog) massChanged = true;
      continue;
    }
    let elapsed = 0;
    for (const landing of landings) {
      if (landing.host !== body) continue;
      const at = clamp(landing.time - start, elapsed, days);
      relaxTemperature(body, interval, at - elapsed);
      returnHeat(body, interval, landing);
      elapsed = at;
    }
    const coolingDays = Math.min(
      days - elapsed,
      Math.max(0, state.time - (body.impact_origin?.formed ?? 0)),
    );
    relaxTemperature(
      body,
      interval,
      body.impact_origin?.formed != null ? coolingDays : days - elapsed,
    );
    gameAdvance(body, interval, days / YEAR_DAYS);
    record(body, interval);
  }
  brokenMoons.sort((a, b) => a.time - b.time);
  for (const { body, time } of brokenMoons) formBelt(state, body, time);
  return massChanged || brokenMoons.length > 0;
}

export { advance };
