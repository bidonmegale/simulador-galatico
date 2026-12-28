import { setupLaunch, encounterText } from './stellar-launch.js';
import { stellarValues, predictExperiment, irradiance } from '../../domain/stars/model.js';
import { KM_PER_AU } from '../../core/physics/units.js';

// Um remanescente de poucos quilômetros usa uma escala visual ampliada na bancada.
export function stellarDistance(body) {
  return Math.max(0.00001, (body.radius / KM_PER_AU) * 6.5);
}

export function setupStellarLab({
  $,
  genesis,
  renderer,
  rgba,
  simulationSession,
  api,
  sceneState,
  navigationState,
  kinds,
  home,
}) {
  const field = (name) => $('stellar-' + name);
  const scene = $('lab-dialog');
  const state = () => simulationSession.snapshot;
  const center = (snapshot) => snapshot.bodies.find((body) => body.id === 'sun');
  const format = (value) =>
    value == null
      ? '—'
      : value.toLocaleString('pt-BR', {
          maximumSignificantDigits: 5,
          notation: value !== 0 && (value < 0.001 || value >= 1e6) ? 'scientific' : 'standard',
        });
  let lastReading = 0;
  let editing = false;
  function row(label, before, after) {
    const tr = document.createElement('tr');
    for (const value of [label, format(before), format(after)]) {
      const td = document.createElement('td');
      td.textContent = value;
      tr.append(td);
    }
    return tr;
  }
  function inputs() {
    const kind = field('kind').value;
    return {
      kind,
      mode: field('mode').value,
      mass: field('keep').checked ? undefined : field('mass').value,
      temperature: field('temperature').value,
      radius: field('radius').value,
      period: field('period').value,
      activity: kind === 'star' ? field('activity').value || null : null,
    };
  }
  function update() {
    const star = center(state());
    if (!star) return;
    field('column').textContent = editing ? 'Previsão' : 'Agora';
    const physical = field('mode').value === 'physical';
    if (physical) field('kind').value = 'star';
    field('kind').disabled = physical;
    field('photosphere').hidden = field('kind').value !== 'star';
    field('mass').disabled = field('keep').checked;
    if (field('keep').checked) field('mass').value = star.mass;
    field('guide').textContent =
      (physical
        ? 'O modo físico limita a rotação. Para trocar a estrela sem aguardar sua evolução, escolha Livre.'
        : 'Emissão estimada e rotação não modelada nos remanescentes.') +
      ' Gravidade newtoniana. Plasma, deformação e discos ilustrativos.';
    try {
      const data = inputs();
      const { result, captured } = editing
        ? predictExperiment(star, state().bodies, data)
        : { result: star, captured: [] };
      const preview = result;
      sceneState.stellarPreview = { body: preview, activity: data.activity };
      const baseline = state().stellar_experiment?.before ?? state();
      const original = center(baseline);
      const before = stellarValues(original);
      const after = stellarValues(preview);
      field('values').replaceChildren(
        ...Object.entries({
          mass: 'Massa · M☉',
          radius: 'Raio · R☉',
          temperature: 'Temp. · K',
          luminosity: 'Luminosidade · L☉',
          period: 'Rotação · d',
        }).map(([key, label]) =>
          row(
            label,
            key === 'period' && original.kind !== 'star' ? null : before[key],
            key === 'period' && preview.kind !== 'star' ? null : after[key],
          ),
        ),
      );
      field('flux').replaceChildren(
        ...state()
          .bodies.filter((b) => b.kind === 'planet')
          .map((b) => {
            const previous = baseline.bodies.find((world) => world.id === b.id);
            return row(
              b.name,
              previous ? irradiance(original, previous) : null,
              captured.includes(b) ? null : irradiance(preview, b),
            );
          }),
      );
      field('warning').textContent = captured.length
        ? 'A expansão absorverá ' +
          captured.length +
          ' corpos, incluindo ' +
          captured
            .slice(0, 5)
            .map((b) => b.name)
            .join(', ') +
          '.'
        : '';
      field('apply').disabled = false;
    } catch (error) {
      sceneState.stellarPreview = {
        body: center(state()),
        activity: state().stellar_experiment?.activity,
      };
      field('warning').textContent = error.message;
      field('apply').disabled = true;
    }
  }
  function refresh() {
    editing = false;
    const experiment = state().stellar_experiment;
    const star = center(state());
    const original = experiment ? center(experiment.before) : star;
    const values = stellarValues(star.kind === 'star' ? star : original);
    field('host').textContent = star.name + ' · ' + kinds[star.kind];
    field('mode').value = experiment?.mode ?? (star.kind === 'star' ? 'physical' : 'free');
    field('kind').value = star.kind;
    field('keep').checked = true;
    for (const key of ['temperature', 'radius', 'period']) field(key).value = values[key];
    field('activity').value = experiment?.activity ?? '';
    $('shot-action').hidden = star.kind !== 'star';
    field('undo').disabled = !experiment;
    field('report').textContent = experiment
      ? 'Modo ' +
        (experiment.mode === 'free' ? 'livre' : 'físico') +
        ' · ' +
        kinds[original.kind] +
        ' → ' +
        kinds[star.kind] +
        ' · ' +
        format(original.mass) +
        ' → ' +
        format(star.mass) +
        ' M☉ · ' +
        format(original.luminosity_solar ?? 1) +
        ' → ' +
        format(star.luminosity_solar ?? 1) +
        ' L☉' +
        (experiment.captured.length ? ' · Corpos absorvidos: ' + experiment.captured.length : '')
      : '';
    if (experiment?.encounter)
      field('report').textContent += ' · ' + encounterText(experiment.encounter, format);
    update();
  }
  const launch = setupLaunch({
    $,
    state,
    api,
    refresh,
    format,
    renderer,
    rgba,
    sceneState,
    genesis,
  });
  field('tab').onclick = () => {
    const workspace = field('workspace');
    workspace.hidden = !workspace.hidden;
    if (workspace.hidden) launch.close();
    scene.dataset.area = workspace.hidden ? '' : 'stellar';
    field('tab').setAttribute('aria-expanded', String(!workspace.hidden));
  };
  field('fields').oninput = () => {
    editing = true;
    update();
  };
  field('orbit').onclick = () => {
    scene.close();
    home();
  };
  async function run(undo) {
    try {
      launch.close();
      if (undo) await api('stellar-undo');
      else await api('stellar', inputs());
      if (!sceneState.stellarPreview) return;
      // Reenquadrar apenas ao aplicar. A prévia nunca desloca o sistema físico.
      navigationState.cameraTransition = null;
      navigationState.distance = navigationState.targetDistance = stellarDistance(center(state()));
      refresh();
    } catch (error) {
      field('warning').textContent = error.message;
    }
  }
  field('apply').onclick = () => run(false);
  field('undo').onclick = () => run(true);

  return {
    open() {
      field('workspace').hidden = true;
      field('tab').setAttribute('aria-expanded', 'false');
      refresh();
    },
    update() {
      const now = performance.now();
      if (now - lastReading > 400) {
        lastReading = now;
        update();
      }
    },
    close() {
      launch.close();
      sceneState.stellarPreview = null;
    },
  };
}
