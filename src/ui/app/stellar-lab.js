import { currentStarLabel } from './donor-description.js';
import { stellarAdjustments } from '../../domain/stars/adjustments.js';
import { getMainSequence } from '../../infrastructure/browser/services.js';
import { predictAging, agingTrackPoint } from '../../domain/stars/aging.js';
import { setupLaunch, encounterText } from './stellar-launch.js';
import { setupBlackHoleLab, blackHoleText } from './black-hole-lab.js';
import { createStellarPlayer } from './stellar-player.js';
import { setupStellarEnergy } from './stellar-energy.js';
import { setupStellarBinary } from './stellar-binary.js';
import { setupKilonova, kilonovaText } from './kilonova.js';

import { systemSpan } from './binary-view.js';
import {
  photosphereLuminosity,
  stellarValues,
  predictExperiment,
  luminositySolar,
} from '../../domain/stars/model.js';
import { KM_PER_AU, SOLAR_RADIUS_KM } from '../../core/physics/units.js';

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
  let target = 'sun';
  const targetStar = (snapshot) => snapshot.bodies.find((body) => body.id === target);
  // Uma companheira criada na bancada pode não existir no cenário anterior.
  const originalStar = () =>
    targetStar(state().stellar_experiment?.before ?? state()) ?? targetStar(state());
  const targetExperiment = () => {
    const experiment = state().stellar_experiment;
    return (experiment?.target ?? 'sun') === target ? experiment : null;
  };
  const format = (value) =>
    value == null
      ? '—'
      : value.toLocaleString('pt-BR', {
          maximumSignificantDigits: 5,
          notation: value !== 0 && (value < 0.001 || value >= 1e6) ? 'scientific' : 'standard',
        });
  let lastReading = 0;
  let editing = false;
  const timeline = field('progress');
  const appliedProgress = () => targetExperiment()?.progress ?? 0;
  const aging = () => Number(timeline.value) > appliedProgress();
  let playing = false;
  function stopPlayback() {
    playing = false;
    field('play').textContent = 'Acelerar prévia';
  }
  function previewAge() {
    if (!aging()) return refresh();
    editing = true;
    field('fields').hidden = true;
    if (Number(timeline.value) >= 100) stopPlayback();
    update();
  }
  timeline.oninput = () => {
    stopPlayback();
    previewAge();
  };
  field('play').onclick = () => {
    if (playing) return stopPlayback();
    playing = true;
    field('play').textContent = 'Pausar prévia';
    timeline.value = Math.min(100, Number(timeline.value) + 2);
    previewAge();
  };
  field('reset').onclick = () => refresh();
  field('aging').ontoggle = () => {
    if (!field('aging').open) stopPlayback();
  };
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
    if (aging())
      return {
        kind: /** @type {const} */ ('star'),
        mode: /** @type {const} */ ('free'),
        progress: Number(timeline.value),
        activity: null,
      };
    const kind = field('kind').value;
    return {
      kind,
      mode: /** @type {const} */ ('free'),
      mass: field('mass').value,
      temperature: field('temperature').value,
      radius: field('radius').value,
      period: field('period').value,
      activity: kind === 'star' ? field('activity').value || null : null,
    };
  }
  function stellarType(body, predicting, stage) {
    if (body.kind !== 'star') return kinds[body.kind];
    if (body.brown_dwarf) return 'Anã marrom';
    if (predicting ? aging() : appliedProgress() > 0 && !body.giant_initial_mass)
      return stage.phase;
    return currentStarLabel(body, state(), predicting);
  }
  let renderOverview;
  function showOverview(body, values, predicting, stage) {
    const horizon = body.kind === 'black_hole';
    const rows = [
      ['Tipo', stellarType(body, predicting, stage)],
      ['Massa', format(values.mass) + ' M☉'],
      [horizon ? 'Horizonte' : 'Raio', format(values.radius) + ' R☉'],
      ['Raio em km', format(body.radius) + ' km'],
    ];
    if (!horizon) {
      rows.push(
        ['Temperatura', format(values.temperature) + ' K'],
        ['Luminosidade', format(values.luminosity) + ' L☉'],
      );
    }
    if (body.kind === 'star') rows.push(['Rotação', format(values.period) + ' dias']);
    renderOverview?.(body.name, rows, [predicting ? 'Previsão dos ajustes' : 'Estado atual']);
  }
  function showValues(preview, captured, predicting, stage) {
    const original = originalStar();
    const before = stellarValues(original);
    const after = stellarValues(preview);
    showOverview(preview, after, predicting, stage);
    field('column').textContent = predicting ? 'Previsão' : 'Agora';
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
    sceneState.stellarPreview.world = showEnergy(preview, captured, predicting);
  }
  const linkedProperties = ['mass', 'radius', 'temperature', 'luminosity'];
  let adjustments;
  let dragStart;
  function showAdjustments() {
    const enabled = adjustments && field('kind').value === 'star';
    field('link-hint').hidden = !enabled;
    const radius = Number(field('radius').value);
    const temperature = Number(field('temperature').value);
    const luminosity = photosphereLuminosity(radius, temperature);
    field('luminosity').textContent = radius > 0 && temperature > 0 ? format(luminosity) : '—';
    for (const key of linkedProperties) {
      const slider = field(key + '-range');
      slider.hidden = !enabled && key === 'luminosity';
      if (slider.hidden) continue;
      const fallback = {
        mass: [0.001, 600],
        radius: [1e-6, 1e9 / SOLAR_RADIUS_KM],
        temperature: [1, 1e7],
      };
      slider.min = enabled ? adjustments.min(key) : Math.log10(fallback[key][0]);
      slider.max = enabled ? adjustments.max(key) : Math.log10(fallback[key][1]);
      const value = key === 'luminosity' ? luminosity : Number(field(key).value);
      if (value > 0) slider.value = Math.log10(value);
      slider.setAttribute('aria-valuetext', format(value));
    }
  }
  function update() {
    const star = targetStar(state());
    if (!star) return;
    reportExperiment(star);
    field('aging').hidden = star.kind !== 'star' || star.brown_dwarf || star.mass < 0.075;
    const progress = Number(timeline.value);
    const stage = agingTrackPoint(star.mass, progress);
    field('phase').textContent =
      stage.phase + ' · +' + format(stage.millionYears) + ' milhões de anos';
    field('play').disabled = progress >= 100;
    field('reset').disabled = !aging();
    timeline.disabled = appliedProgress() >= 100;
    field('photosphere').hidden = field('kind').value !== 'star';
    showAdjustments();
    field('guide').textContent =
      'Gravidade newtoniana. Plasma, deformação e discos ilustrativos. Nos remanescentes, a emissão é estimada e a rotação não é modelada.';
    const data = inputs();
    let preview = star;
    let captured = [];
    let invalid = '';
    if (editing) {
      try {
        ({ result: preview, captured } = aging()
          ? predictAging(star, state().bodies, appliedProgress(), progress)
          : predictExperiment(star, state().bodies, data, state().time));
      } catch (error) {
        invalid = error.message;
      }
    }
    sceneState.stellarPreview = {
      body: preview,
      editing,
      activity: invalid ? targetExperiment()?.activity : data.activity,
    };
    showValues(preview, captured, editing && !invalid, stage);
    field('warning').textContent = captured.length
      ? 'A expansão absorverá ' +
        captured.length +
        ' corpos, incluindo ' +
        captured
          .slice(0, 5)
          .map((b) => b.name)
          .join(', ') +
        '.'
      : invalid;
    if (invalid) {
      stopPlayback();
      field('steps').hidden = true;
      field('energy-note').textContent = 'Dados atuais. Corrija os ajustes para ver a previsão.';
    }
    field('apply').disabled = !!invalid || (!editing && appliedProgress() > 0);
    holes.inventory(preview);
    if (aging()) field('apply').textContent = 'Aplicar evolução';
    if (target === 'sun') {
      binary.update();
      kilonova.update();
    } else $('kilo-action').hidden = true;
  }
  function reportExperiment(star) {
    const experiment = targetExperiment();
    const original = originalStar();
    field('host').textContent = star.name + ' · ' + kinds[star.kind];
    field('undo').disabled = !state().stellar_experiment;
    field('undo').textContent = experiment?.beforeBinaryImpact
      ? '↶ Desfazer colisão'
      : '↶ Desfazer experimento';
    field('follow').hidden = !experiment || !!sceneState.stellarShot;
    let text = experiment
      ? kinds[original.kind] +
        ' → ' +
        kinds[star.kind] +
        ' · ' +
        format(original.mass) +
        ' → ' +
        format(star.mass) +
        ' M☉ · ' +
        format(luminositySolar(original)) +
        ' → ' +
        format(luminositySolar(star)) +
        ' L☉'
      : '';
    if (experiment?.captured.length) {
      const names = experiment.captured;
      // O resumo do último encontro já cita o doador.
      if (names.length > 1 || names[0] !== experiment.blackHole?.name)
        text +=
          ' · Capturas (' +
          names.length +
          ') · ' +
          (names.length > 4 ? '… ' : '') +
          names.slice(-4).join(', ');
    }
    if (experiment?.supernova) {
      const { intensity, ejected } = experiment.supernova;
      text += ' · Supernova · ' + intensity + '% · Ejetada ' + format(ejected) + ' M☉';
    }
    if (experiment?.encounter) text += ' · ' + encounterText(experiment.encounter, format);
    if (experiment?.kilonova) text += ' · ' + kilonovaText(experiment.kilonova, format);
    if (experiment?.blackHole) text += ' · ' + blackHoleText(experiment.blackHole, format);
    if (field('report').textContent !== text) field('report').textContent = text;
  }
  function refresh() {
    stopPlayback();
    timeline.min = appliedProgress();
    timeline.value = appliedProgress();
    field('fields').hidden = false;
    editing = false;
    const experiment = state().stellar_experiment;
    const star = targetStar(state());
    const original = originalStar();
    const values = stellarValues(star.kind === 'star' ? star : original);
    adjustments = stellarAdjustments(values, getMainSequence());
    field('kind').value = star.kind;
    field('mass').value = star.mass;
    dragStart = null;
    for (const key of ['temperature', 'radius', 'period']) field(key).value = values[key];
    field('activity').value = targetExperiment()?.activity ?? '';
    player.showActions();
    if (
      experiment?.supernova ||
      experiment?.kilonova ||
      experiment?.blackHole ||
      sceneState.stellarShot?.sequence
    ) {
      navigationState.cameraTransition = null;
      navigationState.distance = navigationState.targetDistance = stellarDistance(star);
    }
    update();
  }
  const player = createStellarPlayer({
    $,
    state,
    isPrimary: () => target === 'sun',
    sceneState,
    genesis,
    renderer,
    refresh,
  });
  async function advance(days, buttons = field('steps')) {
    const status = field('step-status');
    status.textContent = '';
    try {
      const start = state().time;
      const result = await api('lab-step', { days });
      if (sceneState.stellarPreview) refresh();
      if (result.time - start < days - 1e-5)
        status.textContent =
          'Avanço parcial de ' +
          format(result.time - start) +
          ' dias. Uma órbita curta atingiu o limite de passos.';
    } catch (error) {
      status.textContent = error.message;
    }
    if (status.textContent) {
      buttons.after(status);
      status.scrollIntoView({ block: 'nearest' });
    }
  }
  const showEnergy = setupStellarEnergy({ field, state, row, update, advance, kinds });
  const controls = { $, state, api, refresh, format, renderer, rgba, sceneState, player };
  const kilonova = setupKilonova({ ...controls, advance });
  setupLaunch({ ...controls, genesis });
  const holes = setupBlackHoleLab({ ...controls, inputs, advance });
  const binary = setupStellarBinary({
    ...controls,
    advance,
    frameSystem(system) {
      scene.close();
      home();
      navigationState.targetDistance = Math.max(0.0001, 3.8 * systemSpan(system));
    },
  });
  field('tab').onclick = () => {
    const workspace = field('workspace');
    workspace.hidden = !workspace.hidden;
    if (workspace.hidden) player.close();
    scene.dataset.area = workspace.hidden ? '' : 'stellar';
    field('tab').setAttribute('aria-expanded', String(!workspace.hidden));
  };
  field('fields').onchange = () => {
    dragStart = null;
  };
  field('fields').oninput = (event) => {
    const property = linkedProperties.find((key) => event?.target === field(key + '-range'));
    if (property && (!adjustments || field('kind').value !== 'star')) {
      field(property).value = Number((10 ** Number(event.target.value)).toPrecision(10));
      dragStart = null;
    } else if (adjustments && property) {
      // Voltar com o mouse ao ponto inicial deve desfazer também as correções.
      if (dragStart?.property !== property) {
        dragStart = { property };
        for (const key of ['mass', 'radius', 'temperature'])
          dragStart[key] = Number(field(key).value) || stellarValues(targetStar(state()))[key];
      }
      const values = adjustments.adjust(property, 10 ** Number(event.target.value), dragStart);
      for (const [key, value] of Object.entries(values))
        field(key).value = Number(value.toPrecision(10));
    } else dragStart = null;
    editing = true;
    update();
  };
  field('orbit').onclick = () => {
    scene.close();
    home();
  };
  async function run(undo) {
    stopPlayback();
    try {
      const restorePair = undo && state().stellar_experiment?.beforeBinaryImpact;
      if (!restorePair) player.close();
      field('step-status').textContent = '';
      if (undo) await api('stellar-undo');
      else await api('stellar', { ...inputs(), target });
      if (!sceneState.stellarPreview) return;
      if (!targetStar(state())) return scene.close();
      // Reenquadrar apenas ao aplicar. A prévia nunca desloca o sistema físico.
      navigationState.cameraTransition = null;
      navigationState.distance = navigationState.targetDistance = stellarDistance(
        targetStar(state()),
      );
      refresh();
      if (restorePair) {
        $('binary-action').open = true;
        $('binary-action').scrollIntoView({ block: 'start' });
      }
      if (field('energy').open && field('settings').open)
        field('energy').scrollIntoView({ block: 'start' });
    } catch (error) {
      field('warning').textContent = error.message;
    }
  }
  field('apply').onclick = () => run(false);
  field('undo').onclick = () => run(true);

  return {
    get canAdvance() {
      const shot = sceneState.stellarShot;
      return !editing && (!shot || shot.afterglow || (shot.binary && !shot.draft));
    },
    open(showPanel, id = 'sun') {
      target = id;
      renderOverview = showPanel;
      field('step-status').textContent = '';
      field('workspace').hidden = true;
      field('tab').setAttribute('aria-expanded', 'false');
      scene.dataset.area = '';
      $('binary-action').open = false;
      if (target !== 'sun') field('settings').open = true;
      refresh();
    },
    update() {
      for (const name of ['day', 'month', 'quarter-hour'])
        field(name).disabled = !!simulationSession.cancelTimeAdvance;
      const now = performance.now();
      if (now - lastReading > 400) {
        lastReading = now;
        if (playing) {
          if (!field('settings').open || field('workspace').hidden) stopPlayback();
          else {
            timeline.value = Math.min(100, Number(timeline.value) + 2);
            return previewAge();
          }
        }
        update();
      }
    },
    close() {
      renderOverview = null;
      stopPlayback();
      player.close();
      $('nova-armed').checked = false;
      sceneState.stellarPreview = null;
    },
  };
}
