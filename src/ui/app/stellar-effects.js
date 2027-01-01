import { SECONDS_PER_DAY } from '../../core/physics/units.js';

const events = {
  source: 'Alteração da fonte',
  supernova: 'Supernova',
  kilonova: 'Fusão de estrelas de nêutrons',
  radiation: 'Chegada da radiação',
  matter: 'Frente de matéria',
  escape: 'Expulsão da órbita',
  capture: 'Retorno à órbita',
  orbit: 'Mudança orbital',
  freeze: 'Água congelada',
  thaw: 'Degelo',
  evaporation: 'Evaporação da água',
  condensation: 'Condensação da água',
  melting: 'Fusão da crosta',
  solidification: 'Solidificação da crosta',
  gasEscape: 'Início da perda de gases',
  airLoss: 'Perda do ar seco',
  extinction: 'Extinção da civilização',
  rings: 'Anéis dispersos',
  belt: 'Cinturão de detritos',
  fragmentation: 'Lua fragmentada',
};
const labels = {
  temperature_k: 'Temperatura',
  pressure_bar: 'Pressão total',
  dry_pressure_bar: 'Pressão seca',
  liquid_liters: 'Líquido',
  ice_liters: 'Gelo',
  vapor_liters: 'Vapor',
  melt_fraction: 'Rocha fundida',
  habitability: 'Habitabilidade',
  population: 'População',
  distance_au: 'Distância',
  central_mass: 'Massa central',
  ejected: 'Massa ejetada',
  light_received: 'Luz da quilonova',
  flux: 'Fluxo',
  eccentricity: 'Excentricidade',
  energy_km2_s2: 'Energia orbital por massa',
  unbound: 'Órbita',
  rings: 'Anéis',
  lost_dry_kg: 'Gás perdido',
  lost_water_kg: 'Água perdida',
  radiation_j_m2: 'Radiação',
  matter_j_m2: 'Energia da frente',
  debris_kg: 'Detritos',
  moon_kg: 'Massa da lua',
};
const units = {
  pressure_bar: 'bar',
  dry_pressure_bar: 'bar',
  liquid_liters: 'L',
  ice_liters: 'L',
  vapor_liters: 'L',
  distance_au: 'UA',
  central_mass: 'M☉',
  ejected: 'M☉',
  flux: 'W/m²',
  energy_km2_s2: 'km²/s²',
  radiation_j_m2: 'J/m²',
  matter_j_m2: 'J/m²',
  lost_dry_kg: 'kg',
  lost_water_kg: 'kg',
  debris_kg: 'kg',
  moon_kg: 'kg',
};
function item(tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

function surfaceState(reading) {
  const { climate, effects } = reading;
  if (climate.model === 'giant') return climate.phase;
  if (climate.melt_fraction >= 1) return 'Oceano de magma';
  if (climate.melt_fraction > 0) return 'Fusão parcial';
  if (climate.ice_liters) return 'Água congelada';
  if (climate.liquid_liters) return 'Água líquida';
  if (climate.vapor_liters) return 'Água em vapor';
  if (effects.lost_water_kg) return 'Água perdida';
  return effects.resurfaced ? 'Crosta solidificada' : 'Superfície seca';
}

const population = new Intl.NumberFormat('pt-BR', {
  notation: 'compact',
  maximumFractionDigits: 2,
});

export function setupStellarEffects({ field, update, measure, temperature }) {
  const modes = ['climate', 'effects', 'history'];
  let mode = 'climate';
  const archive = field('history-world');
  let archiveKey;
  let timelineKey;
  const duration = (days) => {
    const seconds = days * SECONDS_PER_DAY;
    if (seconds < 60) return measure(seconds) + ' s';
    if (seconds < 3600) return measure(seconds / 60) + ' min';
    if (days < 1) return measure(seconds / 3600) + ' h';
    return measure(days) + ' d';
  };
  function value(key, n) {
    if (key === 'temperature_k') return temperature(n);
    if (key === 'unbound') return n ? 'Em fuga' : 'Ligada';
    if (key === 'light_received') return n ? 'Chegou' : 'Em trânsito';
    if (key === 'rings') return n ? 'Intactos' : 'Dispersos';
    if (key === 'melt_fraction') return measure(n * 100) + '%';
    if (key === 'habitability') return measure(n) + '%';
    if (key === 'population') return population.format(Math.floor(n));
    return measure(n) + (units[key] ? ' ' + units[key] : '');
  }

  for (const name of modes)
    field(name + '-tab').onclick = () => {
      mode = name;
      update();
      field('measurement').scrollIntoView({ block: 'start' });
    };
  archive.onchange = update;

  function showHistory(world, reading) {
    const { effects, exposure } = reading;
    const { fragments } = effects;
    field('archive').hidden = !fragments.length;
    const key = JSON.stringify([world.id, ...fragments.map((moon) => moon.id)]);
    if (key !== archiveKey) {
      const chosen = archive.value;
      archiveKey = key;
      archive.replaceChildren(
        new Option(world.name, world.id),
        ...fragments.map((moon) => new Option(moon.name + ' · fragmentada', moon.id)),
      );
      if (fragments.some((moon) => moon.id === chosen)) archive.value = chosen;
    }
    const target = fragments.find((moon) => moon.id === archive.value) ?? effects;
    // Não fechar uma comparação expandida enquanto o relógio atualiza o painel.
    const since = target.since ?? exposure.since;
    const nextKey = JSON.stringify([archive.value, since, target.history]);
    if (timelineKey === nextKey) return;
    timelineKey = nextKey;
    field('history-hint').textContent = target.history.length
      ? 'Tempo desde o início da medição. Abra um evento para comparar os valores.'
      : 'Ainda não houve mudanças registradas.';
    const open = new Set(
      Array.from(field('events').querySelectorAll('details[open]'), (entry) => entry.dataset.key),
    );
    const entries = target.history.map((event) => {
      const li = document.createElement('li');
      li.dataset.event = event.type;
      const details = document.createElement('details');
      details.dataset.key = JSON.stringify([archive.value, event.time, event.type, event.source]);
      details.open = open.has(details.dataset.key);
      const summary = document.createElement('summary');
      summary.append(
        item('strong', events[event.type] + (event.source ? ' · ' + event.source : '')),
        item('span', '+' + duration(Math.max(0, event.time - since))),
      );
      details.append(summary);
      for (const [key, [before, after]] of Object.entries(event.changes)) {
        const change = document.createElement('div');
        change.append(
          item('span', labels[key]),
          item('span', value(key, before) + ' → ' + value(key, after)),
        );
        details.append(change);
      }
      li.append(details);
      return li;
    });
    field('events').replaceChildren(...entries);
  }

  function showFronts(world, reading, snapshot) {
    const front = reading.effects.fronts.at(-1);
    field('arrivals').hidden = field('quarter-hour').hidden = !front;
    field('front-detail').textContent = '';
    if (!front) return;
    const kilonova = front.kind === 'kilonova';
    field('arrival-title').textContent = kilonova
      ? 'Chegadas da quilonova'
      : 'Chegadas da supernova';
    field('arrival-matter').textContent = kilonova ? 'Rápida' : 'Matéria';
    field('arrival-slow').hidden = !kilonova;
    const time = snapshot.time;
    const phase = (at, passed) =>
      passed ? '✓ há ' + duration(Math.max(0, time - at)) : 'em ' + duration(at - time);
    field('front-detail').textContent =
      'Luz ' +
      phase(front.radiation_at, front.stage >= 1) +
      (kilonova ? ' · Rápida ' : ' · Matéria ') +
      phase(front.matter_at, front.stage >= 2) +
      (kilonova ? ' · Lenta ' + phase(front.slow_at, front.stage === 3) : '');
    const rows = snapshot.bodies
      .filter((body) => body.kind === 'planet' || body === world)
      .map((body) => ({ body, arrival: body.environment?.stellar_effects?.fronts.at(-1) }))
      .filter(({ arrival }) => arrival?.emitted === front.emitted && arrival.kind === front.kind)
      .sort((a, b) => a.arrival.matter_at - b.arrival.matter_at)
      .map(({ body, arrival }) => {
        const row = document.createElement('tr');
        row.append(item('td', body.name));
        const times = [arrival.radiation_at, arrival.matter_at];
        if (kilonova) times.push(arrival.slow_at);
        for (const at of times) {
          const cell = item('td', (at <= time ? '✓ ' : '') + duration(at - arrival.emitted));
          if (at <= time) cell.dataset.arrived = 'true';
          row.append(cell);
        }
        return row;
      });
    field('arrival-note').textContent = kilonova
      ? 'Tempo desde a fusão. A matéria viaja a 30% e 10% da velocidade da luz. ✓ indica que já chegou.'
      : 'Tempo desde a explosão, pela distância na emissão. ✓ indica que já chegou.';
    field('fronts').replaceChildren(...rows);
  }

  function showWorld(world, reading, time) {
    const { climate, orbit, effects, values } = reading;
    const giant = climate.model === 'giant';
    field('surface-state').textContent = surfaceState(reading);
    field('world-temp').textContent = temperature(values.temperature_k);
    const orbitDescription =
      world.kind === 'moon'
        ? 'Lua'
        : effects.unbound_since !== null
          ? 'Mundo errante há ' + duration(time - effects.unbound_since)
          : 'Órbita ligada';
    const reference = reading.orbitalReference;
    const origin = !reference
      ? 'do centro'
      : reference === 'baricentro'
        ? 'do baricentro'
        : 'de ' + reference;
    field('orbit-state').textContent =
      orbitDescription + (orbit ? ' · ' + measure(orbit.distance_au) + ' UA ' + origin : '');
    field('water').hidden = !climate.water_liters;
    if (climate.water_liters) {
      const shares = [values.liquid_liters, values.ice_liters, values.vapor_liters].map(
        (amount) => (100 * amount) / climate.water_liters,
      );
      shares.forEach(
        (percent, index) => (field('water-bar').children[index].style.width = percent + '%'),
      );
      field('water-key').replaceChildren(
        ...['Líquido', 'Gelo', 'Vapor'].map((label, i) =>
          item('span', label + ' ' + Math.round(shares[i]) + '%'),
        ),
      );
    }
    const life =
      values.population >= 1
        ? 'População · ' + value('population', values.population)
        : effects.initial.population >= 1 ||
            effects.history.some((event) => event.type === 'extinction')
          ? 'Civilização extinta'
          : 'Sem civilização';
    field('life').textContent =
      life + ' · Habitabilidade ' + value('habitability', values.habitability);
    const count = effects.fragments.length;
    const mass = effects.fragments.reduce((sum, moon) => sum + moon.mass_kg, 0);
    field('belt').textContent = [
      effects.rings_dispersed ? 'Anéis dispersos' : '',
      count
        ? 'Cinturão de ' + count + (count === 1 ? ' lua' : ' luas') + ' · ' + measure(mass) + ' kg'
        : '',
    ]
      .filter(Boolean)
      .join(' · ');
    if (mode === 'history') return;
    field('limits').hidden = !climate.outside;
    const fields = ['temperature_k'];
    if (!giant) fields.push('dry_pressure_bar', 'pressure_bar', 'melt_fraction');
    if (!giant && (climate.water_liters || effects.lost_water_kg))
      fields.push('liquid_liters', 'ice_liters', 'vapor_liters');
    fields.push('habitability', 'population');
    if (orbit) fields.push('distance_au');
    if (orbit?.eccentricity != null) fields.push('eccentricity', 'energy_km2_s2');
    const rows = fields.map((key) => {
      const row = document.createElement('tr');
      const current = values[key] ?? orbit?.[key];
      row.append(
        item('td', labels[key]),
        item('td', value(key, effects.initial[key])),
        item('td', value(key, current)),
      );
      return row;
    });
    field('world-values').replaceChildren(...rows);
    field('escape').textContent =
      effects.lost_dry_kg || effects.lost_water_kg
        ? 'Perda para o espaço · ' +
          measure(effects.lost_dry_kg) +
          ' kg de ar seco e ' +
          measure(effects.lost_water_kg) +
          ' kg de água.'
        : '';
  }

  return function show(world, reading, snapshot, editing) {
    if (!snapshot.stellar_experiment && !reading?.effects) mode = 'climate';
    const available = !editing && !!reading?.effects;
    const selected = available ? mode : 'climate';
    field('views').hidden = !available;
    for (const name of modes)
      field(name + '-tab').setAttribute('aria-pressed', String(selected === name));
    const focused = selected !== 'climate';
    field('temperature-card').hidden = focused;
    field('world-report').hidden = !focused;
    field('effects').hidden = selected !== 'effects';
    field('history').hidden = selected !== 'history';
    field('planet-table').hidden = focused;
    if (available) showFronts(world, reading, snapshot);
    else field('arrivals').hidden = field('quarter-hour').hidden = true;
    if (focused) showWorld(world, reading, snapshot.time);
    if (selected === 'history') showHistory(world, reading);
    return focused;
  };
}
