import { getLab, getPlanetRenderer } from '../../infrastructure/browser/services.js';
import { incidentRadiation, stellarSource } from '../../domain/stars/radiation.js';
import { kilonovaFlux } from '../../domain/stars/kilonova-light.js';
import { setupStellarEffects } from './stellar-effects.js';

const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const signed = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
});
const compact = new Intl.NumberFormat('pt-BR', {
  notation: 'scientific',
  maximumFractionDigits: 2,
});

function measure(value) {
  return Math.abs(value) >= 1e5 || (value && Math.abs(value) < 0.01)
    ? compact.format(value)
    : decimal.format(value);
}
const temperature = (kelvin) => measure(kelvin - 273.15) + ' °C';
const duration = (days) => {
  const value = measure(days);
  return value + (value === '1' ? ' dia' : ' dias');
};

function drawHistory(field, reading, time) {
  const { history, exposure, climate } = reading;
  const since = exposure?.since ?? history[0]?.time ?? time;
  const samples = history.filter((sample) => sample.time >= since && sample.time < time);
  // O histórico climático é circular. Evitar uma reta entre o início do
  // experimento e o primeiro ponto que sobreviveu à janela de 180 amostras.
  if (
    exposure &&
    since < time &&
    (!samples.length || samples[0].time > since) &&
    (history.length < 180 || history[0].time < since)
  )
    samples.unshift({ time: since, temperature_k: exposure.initial_temperature_k });
  const chart = field('curve');
  chart.toggleAttribute('hidden', !samples.length);
  if (!samples.length) return;
  samples.push({ time, temperature_k: climate.temperature_k });
  const span = time - samples[0].time;
  const values = samples.map((sample) => sample.temperature_k);
  const maximum = Math.max(...values);
  const minimum = Math.min(...values);
  // Manter pelo menos um décimo de grau no eixo para que o arredondamento
  // não transforme uma variação imperceptível numa diagonal de ponta a ponta.
  const padding = Math.max(0, 0.1 - (maximum - minimum)) / 2;
  const high = maximum + padding;
  const low = minimum - padding;
  const y = (value) => 8 + (50 * (high - value)) / (high - low);
  const line = samples
    .map((sample) => {
      const x = 4 + (177 * (sample.time - samples[0].time)) / span;
      return x.toFixed(2) + ' ' + y(sample.temperature_k).toFixed(2);
    })
    .join(' L');
  field('line').setAttribute('d', 'M' + line);
  field('area').setAttribute('d', 'M' + line + ' V63 H4 Z');
  field('last').setAttribute('cy', y(climate.temperature_k));
  field('high').textContent = temperature(high);
  field('low').textContent = temperature(low);
  field('window').textContent = 'Há ' + duration(span);
  chart.setAttribute(
    'aria-label',
    'Temperatura em ' +
      duration(span) +
      ', de ' +
      temperature(values[0]) +
      ' a ' +
      temperature(climate.temperature_k) +
      '. Mínima de ' +
      temperature(minimum) +
      ' e máxima de ' +
      temperature(maximum) +
      '.',
  );
}

function showTemperature(field, reading, time, editing) {
  const { climate, exposure } = reading;
  const current = climate.temperature_k;
  const difference = climate.equilibrium_k - current;
  const steady = Math.abs(difference) < 0.01;
  field('temperature-card').dataset.trend = steady ? 'steady' : difference > 0 ? 'hot' : 'cold';
  field('current').textContent = temperature(current);
  field('trend').textContent = steady
    ? 'Estável'
    : difference > 0
      ? editing
        ? 'Vai aquecer'
        : 'Aquecendo'
      : editing
        ? 'Vai resfriar'
        : 'Resfriando';
  field('change').textContent = exposure
    ? temperature(exposure.initial_temperature_k) +
      ' no início · ' +
      signed.format(current - exposure.initial_temperature_k) +
      ' °C em ' +
      duration(time - exposure.since)
    : climate.model === 'giant'
      ? 'Temperatura atual a 1 bar'
      : 'Temperatura média atual';
  field('target-label').textContent = editing ? 'Equilíbrio previsto' : 'Equilíbrio';
  field('equilibrium').textContent = temperature(climate.equilibrium_k);
  field('absorbed').textContent = measure(climate.absorbed_flux_w_m2) + ' W/m²';
  field('interior').hidden = climate.model !== 'giant';
  if (climate.model === 'giant')
    field('internal').textContent = measure(climate.internal_flux_w_m2) + ' W/m²';
  drawHistory(field, reading, time);
}

export function setupStellarEnergy({ field, state, row, update, advance, kinds }) {
  const panel = field('energy');
  const select = field('world');
  const lab = getLab();
  const showEffects = setupStellarEffects({ field, update, measure, temperature });
  let optionsKey;
  let worldView;
  panel.ontoggle = () => {
    if (!panel.open) return;
    update();
    panel.scrollIntoView({ block: 'start' });
  };
  field('follow').onclick = () => {
    field('settings').open = panel.open = true;
    field('effects-tab').click();
  };
  select.onchange = update;
  field('quarter-hour').onclick = () => advance(15 / (24 * 60));
  field('day').onclick = () => advance(1);
  field('month').onclick = () => advance(30);

  function chooseWorld(bodies) {
    const worlds = bodies.filter(
      (b) => b.kind === 'planet' || (b.kind === 'moon' && lab.supported(b)),
    );
    const key = JSON.stringify(worlds.map((b) => [b.id, b.name, b.parent]));
    // Conservar o foco e a seleção nas atualizações periódicas da bancada.
    if (key !== optionsKey) {
      optionsKey = key;
      const chosen =
        worlds.find((b) => b.id === select.value) ??
        worlds.find((b) =>
          b.environment?.stellar_effects?.fragments.some((moon) => moon.id === select.value),
        ) ??
        worlds.find((b) => b.name === 'Terra') ??
        worlds[0];
      const names = new Map(bodies.map((b) => [b.id, b.name]));
      select.replaceChildren(
        ...worlds.map((b) => {
          const parent = b.kind === 'moon' && names.get(b.parent);
          return new Option(parent ? b.name + ' · ' + parent : b.name, b.id);
        }),
      );
      if (chosen) select.value = chosen.id;
    }
    return worlds.find((b) => b.id === select.value);
  }

  function showSources(reading, editing) {
    const { rows, past, total, exposure } = reading;
    const measuring = exposure && !editing;
    const energy = (joules) => (measuring ? joules / 1e6 : null);
    const lines = rows.map(({ source, flux, energy_j_m2 }) =>
      row(
        source.kind === 'star' ? source.name : source.name + ' · ' + kinds[source.kind],
        flux,
        energy(energy_j_m2),
      ),
    );
    const transientEnergy = reading.effects?.kilonova_j_m2 ?? 0;
    if (
      reading.transient ||
      transientEnergy ||
      reading.effects?.fronts.some((f) => f.kind === 'kilonova')
    )
      lines.push(row('Quilonova', reading.transient, energy(transientEnergy)));
    if (measuring && past) lines.push(row('Fontes anteriores', null, energy(past)));
    if (lines.length > 1)
      lines.push(
        row(
          'Total',
          total,
          energy(rows.reduce((sum, entry) => sum + entry.energy_j_m2, past + transientEnergy)),
        ),
      );
    field('source-caption').textContent = editing ? 'Fluxo previsto' : 'Radiação incidente';
    field('contributions').replaceChildren(...lines);
    field('energy-hint').textContent = editing
      ? 'Aplique a mudança para medir seus efeitos.'
      : measuring
        ? 'W/m² agora · MJ/m² acumulados desde o início da medição.'
        : 'A energia começa a acumular ao aplicar o experimento.';
  }

  return function showEnergy(preview, captured, editing) {
    if (!panel.open) return;
    const snapshot = state();
    const baseline = snapshot.stellar_experiment?.before ?? snapshot;
    const originals = new Map(baseline.bodies.map((b) => [b.id, b]));
    const before = baseline.bodies.filter(stellarSource);
    const sources = snapshot.bodies
      .filter((b) => stellarSource(b) && !captured.includes(b))
      .map((b) => (b.id === preview.id ? preview : b));
    field('flux-column').textContent = editing ? 'Previsão' : 'Agora';
    field('flux').replaceChildren(
      ...snapshot.bodies
        .filter((b) => b.kind === 'planet')
        .map((planet) => {
          const previous = originals.get(planet.id);
          return row(
            planet.name,
            previous
              ? incidentRadiation(previous, before).total +
                  kilonovaFlux(previous.environment?.stellar_effects?.fronts, baseline.time)
              : null,
            captured.includes(planet)
              ? null
              : incidentRadiation(planet, sources).total +
                  kilonovaFlux(planet.environment?.stellar_effects?.fronts, snapshot.time),
          );
        }),
    );
    const world = chooseWorld(snapshot.bodies);
    const absorbed = captured.includes(world);
    const reading = world && !absorbed ? lab.stellarReading(world, snapshot, sources) : null;
    const available = reading?.climate.supported;
    field('energy-note').textContent = !world
      ? 'Nenhum mundo disponível.'
      : absorbed
        ? 'A expansão absorverá este mundo.'
        : !available
          ? 'Sem modelo térmico para este corpo.'
          : editing
            ? 'Prévia do fluxo e do equilíbrio. A curva mostra as temperaturas já medidas.'
            : '';
    select.disabled = !world;
    field('thermal').hidden = !available;
    field('steps').hidden = editing || (!snapshot.stellar_experiment && !reading?.effects);
    const focused = showEffects(world, reading, snapshot, editing);
    field('sources').hidden = field('energy-hint').hidden = !reading || focused;
    if (available) showTemperature(field, reading, snapshot.time, editing);
    if (reading) showSources(reading, editing);
    if (!focused) return;
    if (worldView?.id !== world.id)
      worldView = { id: world.id, ...getPlanetRenderer().homeView(world, snapshot.time) };
    return worldView;
  };
}
