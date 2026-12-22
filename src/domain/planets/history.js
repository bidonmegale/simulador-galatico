import { analyse, visualSnapshot, record } from './climate.js';
import { gameEnsure } from './population.js';
import { gameMetrics, recordGame } from './civilization.js';

function before(body, state, visual = false) {
  const climate = analyse(body, state);
  const civilization = gameEnsure(body);
  const game = gameMetrics(body, state);
  return {
    temperature_k: climate.temperature_k,
    water_liters: climate.water_liters,
    liquid_liters: climate.liquid_liters,
    impact_vapor_kg: climate.impact_vapor_kg || 0,
    pressure_bar: climate.pressure_bar,
    population: civilization.population,
    biosphere: civilization.biosphere,
    microbial_life: civilization.microbial_life,
    technology: civilization.technology,
    habitability: game.habitability,
    chance: game.chance,
    ecological_stress: civilization.ecological_stress,
    infrastructure_damage: civilization.infrastructure_damage,
    game_years: civilization.years,
    impact_dust: body.environment.impact_dust || 0,
    ...(visual ? { visual: visualSnapshot(body) } : {}),
  };
}
function log(body, state, type, description, prior, extra = {}) {
  body.environment.experiments.push({
    id: `lab-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    type,
    time: state.time,
    description,
    before: prior,
    after: before(body, state),
    ...extra,
  });
  body.environment.experiments = body.environment.experiments.slice(-24);
  recordGame(body, state, true);
  record(body, state, true);
}

export { before, log };
