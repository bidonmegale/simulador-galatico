import { SOLAR_LUMINOSITY_W } from '../../core/physics/units.js';
import { baseFor, claim as outpostClaim } from './outposts.js';
import { flux } from './climate.js';
import { gameEnsure } from './population.js';

const SPACE_PROJECTS = [
  {
    id: 'satellites',
    name: 'Rede de satélites',
    k: 0.7,
    cost: 100,
    years: 30,
    power: 1e12,
    requires: null,
    description: 'Comunicação e primeiros painéis solares. Abre a indústria orbital.',
  },
  {
    id: 'orbital',
    name: 'Usinas orbitais',
    k: 0.95,
    cost: 10000,
    years: 500,
    power: 1e17,
    requires: 'satellites',
    description: 'Frotas de painéis e estações de montagem em órbita do planeta.',
  },
  {
    id: 'collectors',
    name: 'Coletores estelares',
    k: 1.05,
    cost: 100000,
    years: 5000,
    fraction: 0.001,
    requires: 'orbital',
    description: 'Indústria junto à estrela: coleta até 0,1% de sua luminosidade.',
  },
  {
    id: 'dyson',
    name: 'Enxame de Dyson',
    k: 1.5,
    cost: 1000000,
    years: 50000,
    fraction: 0.5,
    requires: 'collectors',
    description:
      'Amplia os coletores para até 50% da luminosidade estelar. Energia usada no espaço.',
  },
];
function spacePower(body, state) {
  const civilization = body.environment.civilization;
  if (!Object.keys(civilization.space.projects).length) return 0;
  const star = state.bodies.find((b) => b.id === 'sun' && b.kind === 'star');
  if (!star || civilization.population < 1) return 0;
  const health = civilization.space.health;
  const luminosity = (star.luminosity_solar ?? 1) * SOLAR_LUMINOSITY_W;
  const claim = (x) =>
    SPACE_PROJECTS.reduce((sum, p) => sum + (p.fraction || 0) * (x?.projects?.[p.id] || 0), 0);
  const total =
    state.bodies.reduce((sum, b) => sum + claim(b.environment?.civilization?.space), 0) +
    (outpostClaim(baseFor(state, state.system_id || 'sun')) || 0);
  return (
    health *
    SPACE_PROJECTS.reduce(
      (sum, p) =>
        sum +
        (civilization.space.projects[p.id] || 0) *
          (p.fraction
            ? luminosity * p.fraction * Math.min(1, 0.6 / Math.max(total, 1e-12))
            : p.power * Math.min(10, Math.max(0, flux(body, state)) / 1361)),
      0,
    )
  );
}
function advanceSpace(body, state, elapsedYears, metrics) {
  const civilization = gameEnsure(body);
  const space = civilization.space;
  const supported =
    civilization.population >= 1000000 &&
    metrics.support > 0.5 &&
    state.bodies.some((b) => b.id === 'sun' && b.kind === 'star');
  if (supported) {
    const workforce =
      Math.min(1, civilization.population / 8e9) * (1 - civilization.infrastructure_damage);
    space.industry = Math.min(
      2000000,
      space.industry +
        elapsedYears * workforce * Math.pow(10, Math.max(0, civilization.technology - 4)),
    );
    space.health = 1 - (1 - space.health) * Math.exp((-elapsedYears * workforce) / 500);
    const project = SPACE_PROJECTS.find((p) => p.id === space.active);
    if (project) {
      space.projects[project.id] = Math.min(
        1,
        (space.projects[project.id] || 0) + (elapsedYears * workforce) / project.years,
      );
      if (space.projects[project.id] >= 1) space.active = null;
    }
  } else space.health *= Math.exp(-elapsedYears / 1000);
}

export { spacePower, advanceSpace, SPACE_PROJECTS };
