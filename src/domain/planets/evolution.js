import { supported, ensure, relaxTemperature, record } from './climate.js';
import { gameEnsure } from './population.js';
import { YEAR_DAYS, clamp } from './parameters.js';
import { returnHeat } from './impacts.js';
import { gameAdvance } from './civilization.js';

function advance(state, days, landings = []) {
  landings.sort((a, b) => a.time - b.time);
  for (const body of state.bodies) {
    if (!supported(body)) continue;
    const start = Math.max(0, state.time - days);
    ensure(body, { ...state, time: start });
    gameEnsure(body).years = start / YEAR_DAYS;
    let elapsed = 0;
    for (const landing of landings) {
      if (landing.host !== body) continue;
      const at = clamp(landing.time - start, elapsed, days);
      relaxTemperature(body, state, at - elapsed);
      returnHeat(body, state, landing);
      elapsed = at;
    }
    const coolingDays = Math.min(
      days - elapsed,
      Math.max(0, state.time - (body.impact_origin?.formed ?? 0)),
    );
    relaxTemperature(
      body,
      state,
      body.impact_origin?.formed != null ? coolingDays : days - elapsed,
    );
    gameAdvance(body, state, days / YEAR_DAYS);
    record(body, state);
  }
}

export { advance };
