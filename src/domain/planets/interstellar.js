import {
  LIGHT_YEARS_PER_PARSEC as PC_LY,
  SOLAR_LUMINOSITY_W,
  DAYS_PER_JULIAN_YEAR,
} from '../../core/physics/units.js';
import { inputs } from './inputs.js';
import { baseFor, claim } from './outposts.js';
import { gameEnsure } from './population.js';
import { gameMetrics } from './civilization.js';

// Shared expedition clock, orbital settlements and a ledger of visited systems.

const COST = 250000;
const SPEED = 0.1;
const PROJECTS = [
  { id: 'industry', name: 'Indústria orbital', cost: 10000, years: 100, requires: null },
  {
    id: 'collectors',
    name: 'Coletores estelares',
    cost: 100000,
    years: 1000,
    requires: 'industry',
  },
  { id: 'dyson', name: 'Enxame de Dyson', cost: 1000000, years: 5000, requires: 'collectors' },
];
const SECTORS = Array.from({ length: 12 }, (_, i) => ({
  id: 'sector-' + i,
  name: [
    'Orion',
    'Perseu',
    'Cisne',
    'Lira',
    'Águia',
    'Sagitário',
    'Escudo',
    'Centauro',
    'Carina',
    'Vela',
    'Norma',
    'Auriga',
  ][i],
  stars: 1e9,
  years: 100000 + i * 10000,
  cost: 1500000,
}));
/** @returns {import('../../types/simulation').GalaxyState} */
const fresh = () => ({
  version: 1,
  days: 0,
  systems: [],
  missions: [],
  sectors: [],
  campaign: false,
});
const seed = () => ({ industry: 10000, projects: {}, active: null });
const validNumber = (v, max = 1e60) =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
const luminosity = (id) =>
  id === 'sun'
    ? 1
    : (inputs.catalog()?.planetary_systems.find((s) => s.star_id === id)?.luminosity_solar ?? 0);
function validateNetwork(raw) {
  if (raw == null) return fresh();
  const fail = () => {
    throw new Error('Civilização interestelar inválida.');
  };
  if (
    raw.version !== 1 ||
    !validNumber(raw.days, 1e12) ||
    !Array.isArray(raw.systems) ||
    raw.systems.length > 100 ||
    !Array.isArray(raw.missions) ||
    raw.missions.length > 100
  )
    fail();
  const ids = new Set();
  const targets = new Set();
  const id = (v) => typeof v === 'string' && v.length > 0 && v.length <= 80;
  const systems = raw.systems.map((s) => {
    if (
      !s ||
      !id(s.id) ||
      ids.has(s.id) ||
      !validNumber(s.power_w) ||
      !validNumber(s.population, 1e18)
    )
      fail();
    ids.add(s.id);
    const result = { id: s.id, power_w: s.power_w, population: s.population };
    if (s.stellar_power_w != null) {
      for (const key of ['stellar_power_w', 'claim', 'healthy_claim', 'luminosity_w'])
        if (!validNumber(s[key])) fail();
      if (s.stellar_power_w > s.power_w * 1.000001 || s.healthy_claim > s.claim) fail();
      for (const key of ['stellar_power_w', 'claim', 'healthy_claim', 'luminosity_w'])
        result[key] = s[key];
    }
    return result;
  });
  const missions = raw.missions.map((m) => {
    if (
      !m ||
      !id(m.origin) ||
      !id(m.target) ||
      m.origin === m.target ||
      targets.has(m.target) ||
      !validNumber(m.departure, raw.days) ||
      !validNumber(m.arrival, 1e12) ||
      m.arrival <= m.departure ||
      !validNumber(m.distance_ly, 1e8) ||
      m.distance_ly <= 0 ||
      Math.abs(m.arrival - m.departure - (m.distance_ly / SPEED) * DAYS_PER_JULIAN_YEAR) >
        Math.max(1e-5, Number.EPSILON * m.arrival * 4) ||
      !['flight', 'outpost'].includes(m.status) ||
      (m.status === 'outpost') !== m.arrival <= raw.days
    )
      fail();
    const base = m.base ?? seed();
    if (
      !base ||
      !validNumber(base.industry, 2000000) ||
      !base.projects ||
      typeof base.projects !== 'object' ||
      Array.isArray(base.projects) ||
      !['industry', 'collectors', 'dyson', null].includes(base.active)
    )
      fail();
    const projects = {};
    for (const [key, value] of Object.entries(base.projects)) {
      if (!PROJECTS.some((p) => p.id === key) || !validNumber(value, 1)) fail();
      projects[key] = value;
    }
    for (const p of PROJECTS)
      if (
        (Object.hasOwn(projects, p.id) || base.active === p.id) &&
        p.requires &&
        projects[p.requires] !== 1
      )
        fail();
    if (
      base.active !== null &&
      (!Object.hasOwn(projects, base.active) || projects[base.active] >= 1)
    )
      fail();
    if (
      m.status === 'flight' &&
      (Object.keys(projects).length || base.active !== null || base.industry !== 10000)
    )
      fail();
    const light = m.luminosity_solar ?? luminosity(m.target);
    if (!validNumber(light, 1e8)) fail();
    targets.add(m.target);
    return {
      origin: m.origin,
      target: m.target,
      departure: m.departure,
      arrival: m.arrival,
      distance_ly: m.distance_ly,
      status: m.status,
      luminosity_solar: light,
      base: { industry: base.industry, projects, active: base.active },
    };
  });
  const sectors = raw.sectors ?? [];
  if (
    !Array.isArray(sectors) ||
    sectors.length > 12 ||
    typeof (raw.campaign ?? false) !== 'boolean'
  )
    fail();
  const seen = new Set();
  const validated = sectors.map((x) => {
    const def = SECTORS.find((d) => d.id === x?.id);
    const origin = missions.find((m) => m.target === x?.origin && m.status === 'outpost');
    if (
      !def ||
      seen.has(x.id) ||
      !origin ||
      origin.base.projects.dyson !== 1 ||
      !validNumber(x.progress, 1) ||
      !validNumber(x.started, raw.days)
    )
      fail();
    seen.add(x.id);
    return { id: x.id, origin: x.origin, progress: x.progress, started: x.started };
  });
  return {
    version: 1,
    days: raw.days,
    systems,
    missions,
    sectors: validated,
    campaign: raw.campaign ?? false,
  };
}
function advanceBase(mission, years) {
  const base = mission.base;
  if (mission.luminosity_solar <= 0 || years <= 0) return;
  const project = PROJECTS.find((p) => p.id === base.active);
  const before = base.projects.industry || 0;
  const factoryTime =
    project?.id === 'industry' ? Math.min(years, (1 - before) * project.years) : years;
  base.industry = Math.min(
    2000000,
    base.industry + factoryTime * (before >= 1 ? 1000 : 100) + (years - factoryTime) * 1000,
  );
  if (project) {
    base.projects[project.id] = Math.min(1, base.projects[project.id] + years / project.years);
    if (base.projects[project.id] >= 1) base.active = null;
  }
}
function update(state, days = 0) {
  const network = (state.interstellar ??= fresh());
  const previousDays = network.days;
  network.days += Math.max(0, days);
  const id = state.system_id || 'sun';
  const star = state.bodies.find((b) => b.id === 'sun' && b.kind === 'star');
  for (const m of network.missions) {
    m.base ??= seed();
    m.luminosity_solar ??= luminosity(m.target);
    if (m.target === id) m.luminosity_solar = star ? (star.luminosity_solar ?? 1) : 0;
    if (network.days >= m.arrival) {
      m.status = 'outpost';
      advanceBase(
        m,
        Math.max(0, network.days - Math.max(previousDays, m.arrival)) / DAYS_PER_JULIAN_YEAR,
      );
    }
  }
  network.sectors ??= [];
  for (const sector of network.sectors) {
    const origin = baseFor(state, sector.origin);
    if (origin?.luminosity_solar > 0)
      sector.progress = Math.min(
        1,
        sector.progress +
          Math.max(0, network.days - Math.max(previousDays, sector.started)) /
            DAYS_PER_JULIAN_YEAR /
            SECTORS.find((d) => d.id === sector.id).years,
      );
    if (sector.progress > 1 - 1e-12) sector.progress = 1;
  }
  let power_w = 0;
  let population = 0;
  let localClaim = 0;
  let healthy = 0;
  for (const b of state.bodies) {
    if (!b.environment?.civilization) continue;
    const civilization = gameEnsure(b);
    const p = civilization.space.projects;
    const fraction = 0.001 * (p.collectors || 0) + 0.5 * (p.dyson || 0);
    localClaim += fraction;
    if (civilization.population < 1) continue;
    population += civilization.population;
    healthy += fraction * civilization.space.health;
    power_w += gameMetrics(b, state).power_w;
  }
  const light = (star ? (star.luminosity_solar ?? 1) : 0) * SOLAR_LUMINOSITY_W;
  const scale = Math.min(1, 0.6 / Math.max(1e-12, localClaim + claim(baseFor(state, id))));
  const values = {
    power_w,
    population,
    claim: localClaim,
    healthy_claim: healthy,
    luminosity_w: light,
    stellar_power_w: light * healthy * scale,
  };
  const record = network.systems.find((s) => s.id === id);
  if (record) Object.assign(record, values);
  else network.systems.push({ id, ...values });
  return network;
}
function basePower(state, m) {
  if (m?.status !== 'outpost') return 0;
  const record = state.interstellar?.systems.find((s) => s.id === m.target);
  const fraction = claim(m);
  return (
    (m.luminosity_solar ?? luminosity(m.target)) *
    SOLAR_LUMINOSITY_W *
    fraction *
    Math.min(1, 0.6 / Math.max(1e-12, fraction + (record?.claim || 0)))
  );
}
function metrics(state) {
  const net = state.interstellar || fresh();
  let power_w = 0;
  for (const s of net.systems) {
    const fraction = claim(baseFor(state, s.id));
    const scale = Math.min(1, 0.6 / Math.max(1e-12, (s.claim || 0) + fraction));
    power_w +=
      s.stellar_power_w == null
        ? s.power_w
        : Math.max(0, s.power_w - s.stellar_power_w) + s.luminosity_w * s.healthy_claim * scale;
  }
  for (const m of net.missions) power_w += basePower(state, m);
  const sectorStars = (net.sectors || []).reduce(
    (sum, s) => sum + s.progress * SECTORS.find((d) => d.id === s.id).stars,
    0,
  );
  power_w += sectorStars * 0.501 * SOLAR_LUMINOSITY_W;
  return {
    sectorStars,
    sectors: (net.sectors || []).filter((s) => s.progress === 1).length,
    power_w,
    kardashev: power_w > 0 ? (Math.log10(power_w) - 6) / 10 : null,
    inhabited: net.systems.filter((s) => s.population >= 1).length,
    outposts: net.missions.filter((m) => m.status === 'outpost').length,
  };
}
function projectStatus(state, target) {
  const m = baseFor(state, target);
  return PROJECTS.map((p) => {
    const progress = m?.base.projects[p.id] || 0;
    const b = m?.base;
    const reason = !m
      ? 'Aguarde a chegada da nave.'
      : progress >= 1
        ? 'Concluído'
        : b.active === p.id
          ? 'Em construção'
          : m.luminosity_solar <= 0
            ? 'Requer estrela ativa'
            : b.active
              ? 'Outra obra em andamento'
              : p.requires && b.projects[p.requires] !== 1
                ? 'Conclua ' + PROJECTS.find((x) => x.id === p.requires).name
                : !Object.hasOwn(b.projects, p.id) && b.industry < p.cost
                  ? 'Indústria insuficiente'
                  : '';
    return { ...p, progress, reason };
  });
}
function build(state, data) {
  const m = baseFor(state, data.target);
  if (!m) throw new Error('Posto orbital não encontrado.');
  if (data.project === 'pause') {
    m.base.active = null;
    return;
  }
  const p = projectStatus(state, data.target).find((p) => p.id === data.project);
  if (!p || p.reason) throw new Error(p?.reason || 'Projeto desconhecido.');
  if (!Object.hasOwn(m.base.projects, p.id)) {
    m.base.industry -= p.cost;
    m.base.projects[p.id] = 0;
  }
  m.base.active = p.id;
}
function launchOrigin(state, source) {
  let best = {
    progress: -1,
    reason: 'Desenvolva um mundo com Dyson completo ou entre num sistema com um posto Dyson.',
  };
  for (const body of state.bodies) {
    if (!body.environment?.civilization || (source && body.id !== source)) continue;
    const civilization = gameEnsure(body);
    const gameMetricsSnapshot = gameMetrics(body, state);
    const gates = [
      [civilization.population >= 1e6, 'Alcance 1 milhão de habitantes'],
      [gameMetricsSnapshot.support > 0.5, 'Restaure as condições de suporte'],
      [civilization.space.projects.dyson >= 1, 'Complete o enxame de Dyson'],
      [gameMetricsSnapshot.kardashev >= 2, 'Alcance Kardashev 2'],
      [civilization.space.industry >= COST, 'Acumule 250.000 pontos industriais'],
    ];
    const missing = gates.findIndex(([passed]) => !passed);
    if (missing === -1) return { source: body.id, reason: '' };
    if (missing > best.progress)
      best = { progress: missing, reason: gates[missing][1] + ' em ' + body.name + '.' };
  }
  const base = baseFor(state, state.system_id || 'sun');
  if (base && (!source || source === 'outpost')) {
    if (base.base.projects.dyson === 1 && base.luminosity_solar > 0) {
      if (base.base.industry >= COST) return { source: 'outpost', reason: '' };
      return { reason: 'Acumule 250.000 pontos industriais no posto orbital.' };
    }
    if (best.progress < 3)
      return {
        reason:
          base.luminosity_solar <= 0
            ? 'O posto precisa de uma estrela ativa.'
            : 'Complete o enxame de Dyson no posto orbital.',
      };
  }
  return { reason: best.reason };
}
function quote(state, target, source) {
  const origin = state.system_id || 'sun';
  const catalog = inputs.catalog();
  const allowed = (id) => id === 'sun' || catalog?.planetary_systems.some((s) => s.star_id === id);
  const point = (id) =>
    id === 'sun' ? [0, 0, 0] : catalog?.stars.find((s) => s.id === id)?.equatorial_pc;
  const a = point(origin);
  const b = point(target);
  let reason = '';
  if (!allowed(target) || !allowed(origin) || !a || !b || target === origin)
    reason = 'Escolha outro sistema explorável.';
  else if (state.interstellar?.missions.some((m) => m.target === target))
    reason = 'Este destino já tem uma expedição ou posto.';
  else if (state.interstellar?.systems.some((s) => s.id === target && s.population >= 1))
    reason = 'Este sistema já é habitado.';
  const launch = launchOrigin(state, source);
  if (!reason) reason = launch.reason;
  const distance_ly = a && b ? Math.hypot(...a.map((v, i) => v - b[i])) * PC_LY : 0;
  if (!reason && distance_ly <= 0) reason = 'Distância de catálogo insuficiente para esta rota.';
  return { reason, source: launch.source, distance_ly, years: distance_ly / SPEED, cost: COST };
}
function launch(state, data) {
  const q = quote(state, data.target, data.source);
  if (q.reason) throw new Error(q.reason);
  const net = (state.interstellar ??= fresh());
  if (net.missions.length >= 100) throw new Error('Limite de expedições atingido.');
  if (q.source === 'outpost') baseFor(state, state.system_id || 'sun').base.industry -= COST;
  else state.bodies.find((b) => b.id === q.source).environment.civilization.space.industry -= COST;
  net.missions.push({
    origin: state.system_id || 'sun',
    target: data.target,
    departure: net.days,
    arrival: net.days + q.years * DAYS_PER_JULIAN_YEAR,
    distance_ly: q.distance_ly,
    status: 'flight',
    luminosity_solar: luminosity(data.target),
    base: seed(),
  });
}
// Galactic regions aggregate stars outside the individually simulated catalogue.
function sectorStatus(state) {
  const net = state.interstellar || fresh();
  const ready = net.missions.filter(
    (m) => m.status === 'outpost' && m.base.projects.dyson === 1 && m.luminosity_solar > 0,
  );
  return SECTORS.map((d, i) => {
    const owned = net.sectors?.find((s) => s.id === d.id);
    const sources = ready.filter(
      (m) => !(net.sectors || []).some((s) => s.origin === m.target && s.progress < 1),
    );
    const source = sources.find((m) => m.base.industry >= d.cost);
    const adjacent =
      i === 0 ||
      (net.sectors || []).some(
        (s) =>
          s.progress === 1 &&
          (s.id === 'sector-' + ((i + 11) % 12) || s.id === 'sector-' + ((i + 1) % 12)),
      );
    const reason = owned
      ? owned.progress === 1
        ? 'Integrado'
        : 'Expansão em andamento'
      : ready.length < 3
        ? 'Conclua Dyson em 3 postos'
        : !adjacent
          ? 'Integre um setor vizinho'
          : !sources.length
            ? 'Estaleiros ocupados'
            : !source
              ? 'Acumule 1.500.000 pontos em um posto Dyson'
              : '';
    return {
      ...d,
      progress: owned?.progress || 0,
      owned: !!owned,
      origin: owned?.origin,
      source: source?.target,
      reason,
    };
  });
}
function conquer(state, data) {
  const q = sectorStatus(state).find((s) => s.id === data.target);
  if (!q || q.reason) throw new Error(q?.reason || 'Setor desconhecido.');
  baseFor(state, q.source).base.industry -= q.cost;
  (state.interstellar.sectors ??= []).push({
    id: q.id,
    origin: q.source,
    progress: 0,
    started: state.interstellar.days,
  });
}
function startCampaign(state) {
  const net = (state.interstellar ??= fresh());
  if (net.campaign || net.missions.length || net.sectors?.length)
    throw new Error('A expansão já começou. Continue a campanha atual.');
  if (
    (state.system_id || 'sun') !== 'sun' ||
    !state.bodies.some((b) => b.id === 'sun' && b.kind === 'star')
  )
    throw new Error('Entre no Sistema Solar com o Sol presente.');
  const earth = state.bodies.find((b) => b.name === 'Terra');
  if (!earth) throw new Error('A campanha precisa da Terra.');
  const civilization = gameEnsure(earth);
  const gameMetricsSnapshot = gameMetrics(earth, state);
  if (civilization.population < 1e6 || gameMetricsSnapshot.support <= 0.5)
    throw new Error('Restaure a população e as condições de suporte da Terra.');
  civilization.technology = 6;
  civilization.space = {
    industry: 2000000,
    health: 1,
    active: null,
    projects: { satellites: 1, orbital: 1, collectors: 1, dyson: 1 },
  };
  net.campaign = true;
}
function visualProjects(state, id) {
  const m = baseFor(state, id);
  return m
    ? {
        outpost: 1,
        shipyard: (state.interstellar.sectors || []).filter(
          (s) => s.origin === id && s.progress < 1,
        ).length,
        industry: m.base.projects.industry || 0,
        collectors: m.base.projects.collectors || 0,
        dyson: m.base.projects.dyson || 0,
      }
    : {};
}
const interstellar = {
  fresh,
  validate: validateNetwork,
  update,
  metrics,
  quote,
  launch,
  build,
  projectStatus,
  basePower,
  baseFor,
  claim,
  visualProjects,
  sectorStatus,
  conquer,
  startCampaign,
  SECTORS,
  PROJECTS,
  COST,
  SPEED,
};
export { interstellar };
