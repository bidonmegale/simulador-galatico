/** @param {Pick<import('../../types/simulation').CelestialBody, 'name'|'environment'>} body
 * @returns {import('../../types/simulation').Civilization} */
function gameEnsure(body) {
  const environment = body.environment;
  if (!environment.civilization) {
    const earth = body.name === 'Terra' && environment.model !== 'giant';
    environment.civilization = {
      version: 1,
      years: 0,
      population: earth ? 8e9 : 0,
      technology: earth ? 4 : 0,
      biosphere: earth ? 1 : 0,
      evolution: earth ? 1 : 0,
      oxygen_percent: earth ? 21 : 0,
      habitats: 0,
      ecological_stress: 0,
      infrastructure_damage: 0,
      history: [],
    };
  }
  environment.civilization.ecological_stress ??= 0;
  environment.civilization.infrastructure_damage ??= 0;
  environment.civilization.microbial_life ??= environment.civilization.biosphere;
  environment.civilization.vegetation ??= environment.civilization.biosphere;
  environment.civilization.animals ??= environment.civilization.biosphere;
  environment.civilization.recovery_years ??= 0;
  environment.civilization.strategy ??= 'balanced';
  environment.civilization.space ??= {
    industry: environment.civilization.technology >= 4 ? 100 : 0,
    health: 1,
    active: null,
    projects: {},
  };
  return environment.civilization;
}

export { gameEnsure };
