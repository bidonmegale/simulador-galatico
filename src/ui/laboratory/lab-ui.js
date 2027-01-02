import { getLab } from '../../infrastructure/browser/services.js';
import { createLabState } from './state.js';
import { createCollisionControlsController } from './collision-controls.js';
import { createExperimentsController } from './experiments.js';
import { createSessionController } from './session.js';
import { createHabitabilityController } from './habitability.js';
import { createImpactReportController } from './impact-report.js';
import { createDashboardController } from './dashboard.js';
import { createGlobeController } from './globe.js';

/* Planetary laboratory UI; state-changing experiments use the existing API. */
export function createLabUI({
  stellarLab,
  getState,
  api,
  renderer,
  drawSphere,
  toast,
  calendar,
  selected,
  updateCivilization,
  observeSite,
  orbitalView,
  showCollision,
}) {
  const stateGroups = createLabState();
  const { labSession, previewState } = stateGroups;
  const $ = (id) => document.getElementById(id);
  const evolveButton = /** @type {HTMLButtonElement} */ ($('game-evolve-submit'));
  const labModel = getLab();

  const scene =
    /** @type {HTMLElement & {showScene:()=>void,close:()=>void,readonly open:boolean}} */ (
      $('lab-dialog')
    );
  scene.hidden = true;
  const sphereFlights = [];

  scene.classList.toggle('lab-overlay', true);
  Object.defineProperty(scene, 'open', { get: () => !scene.hidden });
  let returnFocus = null;
  scene.showScene = () => {
    returnFocus = document.activeElement;
    const stellar = labSession.stellar;
    scene.classList.toggle('stellar-active', stellar);
    overview.setAttribute(
      'aria-label',
      stellar ? 'Informações e evolução da estrela' : 'Informações e evolução do planeta',
    );
    overviewLabel.textContent = stellar ? 'EVOLUÇÃO DA ESTRELA' : 'EVOLUÇÃO DO PLANETA';
    reportSlot.hidden = stellar;
    overview.scrollTop = 0;
    delete overview.dataset.snapshot;
    overviewTitle.textContent = '';
    overviewStats.replaceChildren();
    $('stellar-info').hidden = !stellar;
    $('stellar-controls').hidden = !stellar;
    scene.hidden = false;
    if (stellar) {
      // Limpar a telemetria e as ações do último planeta antes de trocar a bancada.
      updatePlanet();
      $('lab-name').textContent = 'Laboratório Estelar';
      stellarLab.open(renderOverview, labSession.target);
    }
    document.body.classList.toggle('lab-active', true);
  };
  scene.close = () => {
    stellarLab?.close();
    scene.classList.toggle('stellar-active', false);
    sphereFlights.length = 0;
    const hadFocus = scene.contains?.(document.activeElement);
    scene.hidden = true;
    labSession.dismissed = labSession.target;
    document.body.classList.toggle('lab-active', false);
    if (!labSession.busy && !labSession.timeJumpBusy) evolveButton.disabled = false;
    scene.dispatchEvent(new Event('close'));
    if (hadFocus) returnFocus?.focus?.();
  };
  $('lab-back').onclick = () => scene.close();
  scene.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      scene.close();
    }
  });
  // A persistent observation bench and an independently scrolling experiment workspace.
  const stage = document.createElement('div');
  stage.className = 'lab-stage';
  stage.append($('lab-canvas'));
  scene.append(stage);
  const overview = document.createElement('aside');
  overview.className = 'lab-planet-overview';
  scene.append(overview);
  const overviewLabel = document.createElement('span');
  const overviewTitle = document.createElement('h3');
  const overviewStats = document.createElement('div');
  overviewLabel.className = 'eyebrow';
  const reportSlot = document.createElement('div');
  const report = $('impact-report');
  reportSlot.append(report);
  overview.append(overviewLabel, overviewTitle, reportSlot, overviewStats);
  function renderOverview(name, rows, notes) {
    const snapshot = JSON.stringify([name, rows, notes]);
    if (overview.dataset.snapshot === snapshot) return;
    overview.dataset.snapshot = snapshot;
    overviewTitle.textContent = name;
    const list = document.createElement('dl');
    for (const [label, value] of rows) {
      const term = document.createElement('dt');
      const detail = document.createElement('dd');
      term.textContent = label;
      detail.textContent = value;
      list.append(term, detail);
    }
    const hints = notes.map((text) => {
      const note = document.createElement('p');
      note.className = 'field-hint';
      note.textContent = text;
      return note;
    });
    overviewStats.replaceChildren(list, ...hints);
  }
  const sidebar = document.createElement('aside');
  sidebar.className = 'lab-interactions';
  sidebar.innerHTML =
    '<span class="eyebrow">BANCADA EXPERIMENTAL</span><h3>Transforme. Observe. Compare.</h3><p class="field-hint">Prepare uma intervenção, aplique e avance o tempo para testar sua hipótese.</p>';
  scene.append(sidebar);
  const nav = document.createElement('nav');
  nav.className = 'lab-tabs';
  nav.setAttribute('aria-label', 'Áreas do laboratório');
  sidebar.append(nav);
  const panels = {};
  for (const [key, label, icon] of [
    ['life', 'Vida', '🌱'],
    ['space', 'Civilização', '🏛️'],
    ['experiments', 'Experimentos', '🧪'],
  ]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = icon + ' ' + label;
    button.setAttribute('aria-label', label);
    button.id = 'lab-tab-' + key;
    button.setAttribute('aria-controls', 'lab-page-' + key);
    nav.append(button);
    const panel = document.createElement('div');
    panel.id = 'lab-page-' + key;
    panel.className = 'lab-workspace';
    nav.append(panel);
    panels[key] = panel;
    button.onclick = () => selectPage(scene.dataset.area === key ? '' : key);
  }
  function selectPage(key) {
    scene.dataset.area = key;
    for (const [name, panel] of Object.entries(panels)) {
      panel.hidden = name !== key;
      $('lab-tab-' + name).setAttribute('aria-expanded', String(name === key));
    }
    if (key === 'space') updateCivilization(true);
  }
  panels.experiments.append($('lab-experiments'));

  const { updateCollision } = createCollisionControlsController({
    renderer,
    labSession,
    getState,
    api,
    showCollision,
    $,
    body: () => body(),
    update: () => update(),
  });

  const { sphereHint, spherePreview, updateSpace } = createExperimentsController({
    labSession,
    $,
    labModel,
    scene,
    stage,
    sidebar,
    panels,
    selectPage,
    formatNumber: (...args) => formatNumber(...args),
    body: () => body(),
    experiment: (...args) => experiment(...args),
  });

  const {
    body,
    formatNumber,
    big,
    temperature,
    controls,
    defaults,
    open,
    experiment,
    setAim,
    pickMode,
  } = createSessionController({
    labSession,
    previewState,
    getState,
    api,
    renderer,
    toast,
    orbitalView,
    $,
    scene,
    sphereFlights,
    selectPage,
    sphereHint,
    update: () => update(),
    homeView: (...args) => homeView(...args),
    getGlobeControls: () => globeControls,
  });

  const { gameUpdate, populationText } = createHabitabilityController({
    labSession,
    $,
    labModel,
    updateSpace,
    formatNumber,
    big,
  });

  const { updateImpact, leaveImpact } = createImpactReportController({
    labSession,
    getState,
    api,
    observeSite,
    $,
    labModel,
    overview,
    reportSlot,
    report,
    formatNumber,
    body,
    update: () => update(),
  });

  const { update: updatePlanet } = createDashboardController({
    labSession,
    getState,
    renderer,
    calendar,
    $,
    labModel,
    renderOverview,
    updateCollision,
    spherePreview,
    updateSpace,
    formatNumber,
    big,
    temperature,
    body,
    controls,
    defaults,
    gameUpdate,
    populationText,
    updateImpact,
    shadePreview: () => shadePreview(),
    mirrorPreview: () => mirrorPreview(),
  });

  sidebar.append($('stellar-controls'));
  function update() {
    if (scene.open && labSession.stellar) {
      // A estrela não tem o painel de superfície que habilita o avanço
      // dos planetas. O formulário usa diretamente o relógio do sistema.
      evolveButton.disabled = labSession.busy || labSession.timeJumpBusy || !stellarLab.canAdvance;
      stellarLab.update();
    } else updatePlanet();
  }

  const { homeView, globeControls, shadePreview, mirrorPreview, render, navigation, pickSpace } =
    createGlobeController({
      labSession,
      previewState,
      getState,
      api,
      renderer,
      drawSphere,
      toast,
      $,
      labModel,
      scene,
      sphereFlights,
      formatNumber,
      temperature,
      body,
      controls,
      open,
      experiment,
      setAim,
      pickMode,
      update,
    });

  return {
    open,
    update,
    render,
    navigation,
    pickSpace,
    leaveImpact,
    get target() {
      return labSession.target;
    },
    get civilizationOpen() {
      return scene.open && scene.dataset.area === 'space';
    },
    progress(value) {
      evolveButton.textContent = `${formatNumber(value.percent, 0)}%`;
      $('lab-error').textContent = '';
    },
    resetUndo() {
      sphereFlights.length = 0;
      labSession.undo = [];
      labSession.lastFormTarget = null;
      previewState.previewKey = '';
    },
  };
}
