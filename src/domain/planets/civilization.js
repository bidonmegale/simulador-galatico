import { EARTH_RADIUS_KM } from '../../core/physics/units.js';
import { gameEnsure } from './population.js';
import { analyse, relaxTemperature, record } from './climate.js';
import { clamp, YEAR_DAYS, finite } from './parameters.js';
import { spacePower, advanceSpace, SPACE_PROJECTS } from './space-projects.js';

// Fictional sandbox rules: the percentage is a game score, not a scientific probability.
const GAME_FACTOR_TARGETS = {
  temperature: { center: 288.15, tolerance: 3 },
  pressure: 1.1,
  water: 10000, // Liquid liters per square meter of the entire surface.
  oxygen: { center: 21, tolerance: 2 }, // Partial pressure in hundredths of a bar.
  gravity: { center: 9.81, tolerance: 1 },
};
const bandScore = (value, { center, tolerance }, width) =>
  Math.exp(-((Math.max(0, Math.abs(value - center) - tolerance) / width) ** 2));
const oxygenPressure = (body, c) => c.oxygen_percent * body.environment.dry_pressure_bar;
const liquidWaterTarget = (body) =>
  4 * Math.PI * (body.radius * 1000) ** 2 * GAME_FACTOR_TARGETS.water;
function gameMetrics(body, state) {
  const civilization = gameEnsure(body);
  const metrics = analyse(body, state);
  const targets = GAME_FACTOR_TARGETS;
  const temperature = bandScore(metrics.temperature_k, targets.temperature, 45);
  const pressure = Math.exp(
    -(
      Math.max(
        0,
        Math.abs(Math.log(Math.max(metrics.pressure_bar, 1e-12))) - Math.log(targets.pressure),
      ) ** 2
    ) / 3,
  );
  const water = Math.min(1, metrics.liquid_liters / liquidWaterTarget(body));
  const oxygen = bandScore(oxygenPressure(body, civilization), targets.oxygen, 15);
  const gravity = bandScore(metrics.gravity, targets.gravity, 18);
  const life = metrics.model === 'giant' ? 0 : temperature * pressure * water * gravity;
  const habitability = life * (0.4 + 0.6 * oxygen) * (1 - 0.95 * civilization.ecological_stress);
  const support =
    Math.min(
      1,
      Math.max(habitability * oxygen, civilization.habitats * 0.75) *
        (1 + civilization.technology * 0.04),
    ) *
    (1 - civilization.infrastructure_damage * 0.3);
  const landResources = 1 - 0.65 * clamp((metrics.coverage - 0.9) / 0.1, 0, 1);
  const ecology =
    (0.18 + 0.82 * civilization.biosphere) *
    (1 - 0.6 * civilization.ecological_stress) *
    landResources;
  const capacity = Math.min(
    1e15,
    (body.radius / EARTH_RADIUS_KM) ** 2 *
      (1.6e10 * habitability ** 2 * ecology + 5e8 * civilization.habitats) *
      (1 - 0.75 * civilization.infrastructure_damage),
  );
  const stages = [
    'Pré-industrial',
    'Industrial',
    'Elétrica',
    'Digital',
    'Espacial',
    'Interplanetária',
    'Interestelar',
  ];
  const technologyLevel = Math.min(6, Math.floor(civilization.technology));
  const stage = civilization.population >= 1 ? stages[technologyLevel] : 'Sem civilização';
  let life_stage =
    civilization.population >= 1
      ? 'Vida inteligente / civilização'
      : civilization.animals >= 0.05
        ? 'Vida animal'
        : civilization.vegetation >= 0.05
          ? 'Vida vegetal e fotossintética'
          : civilization.microbial_life >= 0.001
            ? 'Vida microbiana'
            : 'Sem vida estabelecida';
  if (civilization.population >= 1 && civilization.biosphere < 0.05)
    life_stage = civilization.habitats > 0 ? 'Colônia em habitats' : 'Colônia sem biosfera';
  const tips = [];
  if (metrics.model === 'giant')
    tips.push('Gigante: construa habitats flutuantes para sustentar uma colônia.');
  else {
    if (temperature < 0.6)
      tips.push(
        metrics.temperature_k < 288.15
          ? 'Mundo frio: reduza o albedo ou aumente o efeito estufa, acompanhando o equilíbrio térmico.'
          : 'Mundo quente: aumente o albedo ou reduza o efeito estufa. Vapor de água intensifica o calor acima de 37 °C.',
      );
    if (pressure < 0.6) tips.push('Aproxime a pressão atmosférica de 1 bar.');
    if (water < 0.6) tips.push('Adicione água e mantenha condições para ela ficar líquida.');
    if (oxygen < 0.6)
      tips.push(
        'Combine oxigênio e pressão: 21% funciona perto de 1 bar; pressão excessiva também torna o oxigênio prejudicial.',
      );
    if (metrics.coverage > 0.9)
      tips.push(
        'Mundo oceânico: água mantém a vida, mas a falta de terras reduz os recursos para a população. Habitats ajudam.',
      );
  }
  if (civilization.ecological_stress > 0.05)
    tips.push(
      'O clima pode melhorar antes da biosfera: a recuperação ecológica ainda limita os recursos.',
    );
  if (civilization.infrastructure_damage > 0.05)
    tips.push(
      'A infraestrutura danificada reduz a capacidade do mundo e retarda a pesquisa; uma população sustentada consegue reconstruí-la.',
    );
  if (civilization.population > capacity)
    tips.push('População acima da capacidade: melhore o ambiente ou amplie os habitats.');
  if (!tips.length)
    tips.push('Ambiente favorável: avance os anos para acompanhar a biosfera e a civilização.');
  const technology_display =
    technologyLevel === 6
      ? 6
      : Math.min(technologyLevel + 0.99, Math.round(civilization.technology * 100) / 100);
  const power_w =
    civilization.population *
      2500 *
      Math.pow(10, (civilization.technology - 4) * 1.5) *
      (1 - civilization.infrastructure_damage) +
    spacePower(body, state);
  const kardashev = power_w > 0 ? (Math.log10(power_w) - 6) / 10 : null;
  return {
    power_w,
    kardashev,
    climate_suitability: 100 * life,
    chance: 100 * life,
    habitability: 100 * habitability,
    support,
    capacity,
    stage,
    technology_display,
    life_stage,
    tips,
    ecological_stress: civilization.ecological_stress,
    infrastructure_damage: civilization.infrastructure_damage,
    factors: { temperature, pressure, water, oxygen, gravity },
  };
}
function gameExplanation(body, state) {
  const civilization = gameEnsure(body);
  const metrics = gameMetrics(body, state);
  const reasons = [];
  if ((body.environment.impact_dust || 0) > 0.02)
    reasons.push(
      'Poeira do impacto bloqueia parte da luz e reduz o equilíbrio térmico; ela assenta gradualmente com o tempo.',
    );
  if (civilization.recovery_years > 1)
    reasons.push(
      `Séqu​elas do impacto: escala de recuperação ecológica de ${Math.ceil(civilization.recovery_years).toLocaleString('pt-BR')} anos, condicionada a clima e vida sobrevivente.`,
    );
  reasons.push(
    'Fotossíntese aumenta o oxigênio gradualmente; fauna depende de produtores e oxigênio. Evolução inteligente não é garantida na natureza.',
  );
  if (civilization.population < 1)
    reasons.push(
      civilization.microbial_life > 0.001
        ? 'Microrganismos sobrevivem, mas uma nova civilização depende da recuperação da biosfera complexa e da evolução natural.'
        : 'Sem população: condições favoráveis permitem o surgimento gradual da vida, ou você pode enviar uma colônia.',
    );
  else if (metrics.support <= 0.5) {
    const labels = {
      temperature: 'temperatura',
      pressure: 'pressão',
      water: 'água líquida',
      oxygen: 'oxigênio',
      gravity: 'gravidade',
    };
    const weakest = Object.keys(labels).sort((a, b) => metrics.factors[a] - metrics.factors[b])[0];
    reasons.push(
      'A população está caindo por falta de suporte de sobrevivência; o fator natural mais limitante é ' +
        labels[weakest] +
        '. Habitats podem ajudar.',
    );
  } else if (civilization.population > metrics.capacity)
    reasons.push(
      'A população está caindo porque supera os recursos disponíveis; a capacidade atual é menor que o número de habitantes.',
    );
  else reasons.push('O suporte permite crescimento populacional até a capacidade atual do mundo.');
  if (civilization.infrastructure_damage > 0.05)
    reasons.push(
      'Infraestrutura destruída limita recursos e pesquisa. Sobreviventes com suporte e tecnologia a reconstroem gradualmente.',
    );
  if (civilization.ecological_stress > 0.05)
    reasons.push(
      'A biosfera ainda carrega sequelas do desastre: clima favorável não significa ecossistemas recuperados.',
    );
  if (
    civilization.population >= 1 &&
    civilization.technology > 0 &&
    civilization.infrastructure_damage > 0.5
  )
    reasons.push(
      'Parte do conhecimento foi preservada, mesmo com as cidades destruídas; o nível tecnológico não representa a quantidade de cidades ativas.',
    );
  return reasons;
}
function recordGame(body, state, force = false, interval = 5) {
  const civilization = gameEnsure(body);
  const last = civilization.history.at(-1);
  if (!force && last && civilization.years - last.years < interval - 1e-9) return false;
  const sample = {
    years: civilization.years,
    population: civilization.population,
    technology: civilization.technology,
    habitability: gameMetrics(body, state).habitability,
  };
  const sameYear = last && Math.abs(last.years - civilization.years) < 1e-9;
  if (
    sameYear &&
    last.population === sample.population &&
    last.technology === sample.technology &&
    last.habitability === sample.habitability
  )
    return false;
  if (sameYear && !force) civilization.history[civilization.history.length - 1] = sample;
  else civilization.history.push(sample);
  civilization.history = civilization.history.slice(-120);
  return true;
}
function gameAdvance(body, state, years, evolveClimate = false) {
  const civilization = gameEnsure(body);
  let remaining = years;
  const interval = Math.max(5, years / 100);
  if (!civilization.history.length) recordGame(body, state, true);
  // In a long post-impact jump the orbit integrator supplies a fixed
  // climate for this interval. On unpopulated, hostile bodies all changes
  // are exponential decays. Keep the normal history cadence in closed form.
  if (!evolveClimate && years > 10 && civilization.population === 0) {
    const gameMetricsSnapshot = gameMetrics(body, state);
    const survivalChance = gameMetricsSnapshot.chance / 100;
    if (survivalChance === 0) {
      const elapsed = years * (0.45 - survivalChance);
      civilization.vegetation *= Math.exp(-elapsed / 100);
      civilization.animals *= Math.exp(-elapsed / 30);
      civilization.microbial_life *= Math.exp(
        -elapsed / (gameMetricsSnapshot.factors.temperature > 0.01 ? 3000 : 300),
      );
      civilization.oxygen_percent *= Math.exp(-years / 100000);
      civilization.biosphere = Math.sqrt(civilization.vegetation * civilization.animals);
      advanceSpace(body, state, years, gameMetricsSnapshot);
      const end = civilization.years + years;
      while (civilization.years < end - 1e-9) {
        const until = civilization.history.at(-1).years + interval - civilization.years;
        civilization.years = Math.min(
          end,
          civilization.years + Math.max(1, Math.ceil((until - 1e-9) / 10)) * 10,
        );
        if (civilization.years - civilization.history.at(-1).years >= interval - 1e-9)
          civilization.history.push({
            years: civilization.years,
            population: 0,
            technology: civilization.technology,
            habitability: 0,
          });
      }
      civilization.history = civilization.history.slice(-120);
      return;
    }
  }
  while (remaining > 1e-9) {
    const stepYears = Math.min(10, remaining);
    if (evolveClimate) relaxTemperature(body, state, stepYears * YEAR_DAYS);
    const gameMetricsSnapshot = gameMetrics(body, state);
    const survivalChance = gameMetricsSnapshot.chance / 100;
    const s = gameMetricsSnapshot.support;
    const capacity = gameMetricsSnapshot.capacity;
    const restoration = civilization.strategy === 'ecology' ? 2 : 1;
    if (survivalChance >= 0.45) {
      const recovery = Math.max(2000, civilization.recovery_years);
      civilization.ecological_stress *= Math.exp(
        (-stepYears * survivalChance * restoration) / recovery,
      );
      civilization.recovery_years = Math.max(
        0,
        civilization.recovery_years - stepYears * survivalChance * restoration,
      );
      const health = survivalChance * (1 - civilization.ecological_stress);
      const microYears = civilization.microbial_life > 0.001 ? 200 : 200000;
      civilization.microbial_life =
        1 - (1 - civilization.microbial_life) * Math.exp((-stepYears * health) / microYears);
      if (civilization.microbial_life > 0.1)
        civilization.vegetation =
          1 -
          (1 - civilization.vegetation) *
            Math.exp(
              (-stepYears * health * civilization.microbial_life * restoration) /
                (civilization.vegetation > 0.01 ? 3000 : 1000000),
            );
      const oxygenSupply = civilization.vegetation * health;
      civilization.oxygen_percent = clamp(
        civilization.oxygen_percent +
          (23 * oxygenSupply - civilization.oxygen_percent) * (1 - Math.exp(-stepYears / 50000)),
        0,
        100,
      );
      const animalSupport =
        health *
        civilization.vegetation *
        clamp((civilization.oxygen_percent * body.environment.dry_pressure_bar) / 10, 0, 1);
      if (
        civilization.vegetation > 0.1 &&
        civilization.oxygen_percent * body.environment.dry_pressure_bar > 2
      )
        civilization.animals =
          1 -
          (1 - civilization.animals) *
            Math.exp(
              (-stepYears * animalSupport) / (civilization.animals > 0.01 ? 10000 : 2000000),
            );
      else civilization.animals *= Math.exp(-stepYears / 500);
      if (civilization.animals > 0.3 && civilization.ecological_stress < 0.1)
        civilization.evolution = Math.min(
          1,
          civilization.evolution + (stepYears * animalSupport) / 5000000,
        );
      if (
        civilization.evolution >= 1 &&
        civilization.animals >= 0.4 &&
        civilization.population === 0
      ) {
        civilization.population = 1000;
        civilization.technology = 0;
      }
    } else {
      civilization.vegetation *= Math.exp((-stepYears * (0.45 - survivalChance)) / 100);
      civilization.animals *= Math.exp((-stepYears * (0.45 - survivalChance)) / 30);
      civilization.microbial_life *= Math.exp(
        (-stepYears * (0.45 - survivalChance)) /
          (gameMetricsSnapshot.factors.temperature > 0.01 ? 3000 : 300),
      );
      civilization.oxygen_percent *= Math.exp(-stepYears / 100000);
    }
    civilization.biosphere = Math.sqrt(civilization.vegetation * civilization.animals);
    if (civilization.population > 0) {
      if (s > 0.45) {
        const workforce = Math.min(1, Math.log10(civilization.population + 1) / 8);
        const rebuildYears =
          250 + (2000 * civilization.infrastructure_damage) / (0.35 + civilization.technology / 6);
        civilization.infrastructure_damage *= Math.exp(
          (-stepYears * workforce * (0.3 + s) * (civilization.strategy === 'rebuild' ? 2 : 1)) /
            rebuildYears,
        );
      }
      if (s > 0.5 && capacity > 0) {
        const rate = 0.025 * (2 * s - 1);
        const factor = Math.exp(-rate * stepYears);
        civilization.population =
          capacity / (1 + (capacity / civilization.population - 1) * factor);
      } else civilization.population *= Math.exp(-stepYears * (0.02 + Math.max(0, 0.5 - s) * 0.3));
      if (civilization.population < 1) {
        civilization.population = 0;
        civilization.evolution = 0;
      }
      if (civilization.population >= 1000 && s > 0.5)
        civilization.technology = Math.min(
          6,
          civilization.technology +
            stepYears *
              (civilization.strategy === 'research'
                ? 1.8
                : civilization.strategy === 'balanced'
                  ? 1
                  : 0.6) *
              (0.00008 + 0.00015 * s) *
              Math.min(1, Math.log10(civilization.population + 1) / 9) *
              (1 - civilization.technology / 6) *
              (1 - 0.85 * civilization.infrastructure_damage),
        );
      else if (s < 0.4)
        civilization.technology = Math.max(
          0,
          civilization.technology - stepYears * 0.003 * (0.4 - s),
        );
    }
    if (civilization.technology >= 5.995) civilization.technology = 6;
    advanceSpace(body, state, stepYears, gameMetricsSnapshot);
    civilization.years += stepYears;
    remaining -= stepYears;
    if (recordGame(body, state, false, interval) && evolveClimate) record(body, state, true);
  }
  if (evolveClimate) recordGame(body, state, true);
}
function gameAction(body, state, data) {
  const civilization = gameEnsure(body);
  if (data.action === 'space_project') {
    if (data.project === 'pause') {
      if (!civilization.space.active) throw new Error('Nenhuma obra ativa.');
      civilization.space.active = null;
      return 'Construção espacial pausada; progresso preservado.';
    }
    const p = spaceStatus(body, state).find((p) => p.id === data.project);
    if (!p || !p.available) throw new Error(p?.reason || 'Projeto desconhecido.');
    if (!Object.hasOwn(civilization.space.projects, p.id)) {
      civilization.space.industry -= p.cost;
      civilization.space.projects[p.id] = 0;
    }
    civilization.space.active = p.id;
    return p.name + ': construção iniciada. Avance o tempo para acompanhar.';
  }
  if (data.action === 'game_settings') {
    if (
      data.strategy != null &&
      !['balanced', 'ecology', 'rebuild', 'research'].includes(data.strategy)
    )
      throw new Error('Prioridade inválida.');
    const oxygen = finite(data.oxygen_percent, 'Oxigênio (%)', 0, 100);
    const habitats = finite(data.habitats, 'Cobertura de habitats', 0, 1);
    Object.assign(civilization, {
      oxygen_percent: oxygen,
      habitats,
      strategy: data.strategy ?? civilization.strategy,
    });
    return 'Oxigênio e habitats ajustados pelas regras do jogo; sem alteração da massa gravitacional.';
  }
  if (data.action === 'game_colonize') {
    const population = finite(data.population, 'Colonos', 1, 1e12);
    const technology = finite(data.technology, 'Tecnologia', 0, 6);
    if (civilization.population + population > 1e15)
      throw new Error('Limite de população do jogo atingido.');
    civilization.population += population;
    civilization.technology = Math.max(civilization.technology, technology);
    return 'Colônia enviada. A sobrevivência depende do ambiente e dos habitats disponíveis.';
  }
  throw new Error('Ação de jogo desconhecida.');
}
function gameValidate(raw) {
  if (!raw || typeof raw !== 'object' || raw.version !== 1)
    throw new Error('Civilização inválida.');
  const civilization = { version: 1 };
  for (const [key, min, max] of [
    ['years', 0, 1e15],
    ['population', 0, 1e15],
    ['technology', 0, 6],
    ['biosphere', 0, 1],
    ['evolution', 0, 1],
    ['oxygen_percent', 0, 100],
    ['habitats', 0, 1],
  ])
    civilization[key] = finite(raw[key], key, min, max);
  for (const key of ['ecological_stress', 'infrastructure_damage'])
    civilization[key] = finite(raw[key] ?? 0, key, 0, 1);
  for (const key of ['vegetation', 'animals'])
    civilization[key] = finite(raw[key] ?? civilization.biosphere, key, 0, 1);
  civilization.recovery_years = finite(raw.recovery_years ?? 0, 'Recuperação', 0, 1e8);
  civilization.strategy = raw.strategy ?? 'balanced';
  if (!['balanced', 'ecology', 'rebuild', 'research'].includes(civilization.strategy))
    throw new Error('Prioridade inválida.');
  const space = raw.space ?? {
    industry: civilization.technology >= 4 ? 100 : 0,
    health: 1,
    active: null,
    projects: {},
  };
  if (
    !space ||
    typeof space !== 'object' ||
    !space.projects ||
    typeof space.projects !== 'object' ||
    Array.isArray(space.projects)
  )
    throw new Error('Infraestrutura espacial inválida.');
  civilization.space = {
    industry: finite(space.industry, 'Indústria', 0, 2000000),
    health: finite(space.health, 'Conservação orbital', 0, 1),
    active: space.active,
    projects: {},
  };
  for (const [id, value] of Object.entries(space.projects)) {
    if (!SPACE_PROJECTS.some((p) => p.id === id)) throw new Error('Projeto salvo desconhecido.');
    civilization.space.projects[id] = finite(value, 'Progresso orbital', 0, 1);
  }
  if (
    space.active !== null &&
    (!SPACE_PROJECTS.some((p) => p.id === space.active) ||
      (civilization.space.projects[space.active] || 0) >= 1)
  )
    throw new Error('Obra ativa inválida.');
  for (const p of SPACE_PROJECTS)
    if (
      (civilization.space.projects[p.id] || space.active === p.id) &&
      p.requires &&
      (civilization.space.projects[p.requires] || 0) < 1
    )
      throw new Error('Pré-requisito orbital inválido.');
  civilization.microbial_life = finite(
    raw.microbial_life ?? civilization.biosphere,
    'Vida microbiana',
    0,
    1,
  );
  if (!Array.isArray(raw.history) || raw.history.length > 120)
    throw new Error('Histórico da civilização inválido.');
  civilization.history = raw.history.map((x) => {
    if (!x || typeof x !== 'object' || Array.isArray(x))
      throw new Error('Amostra da civilização inválida.');
    return Object.fromEntries(
      [
        ['years', 1e15],
        ['population', 1e15],
        ['technology', 6],
        ['habitability', 100],
      ].map(([key, max]) => [key, finite(x[key], key, 0, max)]),
    );
  });
  return civilization;
}

function spaceStatus(body, state) {
  const civilization = gameEnsure(body);
  const metrics = gameMetrics(body, state);
  const star = state.bodies.some((b) => b.id === 'sun' && b.kind === 'star');
  return SPACE_PROJECTS.map((p) => {
    const progress = civilization.space.projects[p.id] || 0;
    const reason =
      progress >= 1
        ? 'Concluído'
        : civilization.space.active === p.id
          ? 'Em construção'
          : civilization.space.active
            ? 'Outra obra em andamento'
            : !star
              ? 'Requer estrela'
              : civilization.population < 1000000
                ? 'Requer 1 milhão de habitantes'
                : metrics.support <= 0.5
                  ? 'Requer população sustentada'
                  : p.requires && (civilization.space.projects[p.requires] || 0) < 1
                    ? 'Conclua ' + SPACE_PROJECTS.find((x) => x.id === p.requires).name
                    : (metrics.kardashev ?? -Infinity) < p.k
                      ? 'Requer Kardashev ' + p.k
                      : !Object.hasOwn(civilization.space.projects, p.id) &&
                          civilization.space.industry < p.cost
                        ? 'Capacidade industrial insuficiente'
                        : '';
    return { ...p, progress, reason, available: !reason };
  });
}

export {
  gameAction,
  gameMetrics,
  spaceStatus,
  GAME_FACTOR_TARGETS,
  oxygenPressure,
  liquidWaterTarget,
  gameExplanation,
  gameAdvance,
  gameValidate,
  recordGame,
};
