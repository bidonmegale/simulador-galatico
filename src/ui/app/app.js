import { isCentauri } from './centauri.js';
import { installNumericControls } from './numeric-controls.js';
import { setupStellarLab } from './stellar-lab.js';
import {
  createGalaxyRenderer,
  createGenesis,
  createLab,
  createLocalSimulation,
  createPlanetRenderer,
  getExoplanets,
} from '../../infrastructure/browser/services.js';
import {
  KM_PER_AU as AU,
  EARTH_MASS_IN_SOLAR_MASSES as EARTH,
  G,
} from '../../core/physics/units.js';
import { formatSimulationDate } from './calendar.js';
import { createDiagnostics } from './diagnostics.js';
import { createApplicationState } from './state.js';
import { createClockController } from './clock.js';
import { createSimulationController } from './simulation.js';
import { createNavigationController } from './navigation.js';
import { createProjectionController } from './projection.js';
import { createObservatoryController } from './observatory.js';
import { createBodiesController } from './bodies.js';
import { createComparisonController } from './comparison.js';
import { createSceneController } from './scene.js';
import { createGalaxyController } from './galaxy.js';
import { createCivilizationController } from './civilization.js';
import { createCreationController } from './creation.js';

export function startApplication() {
  const stateGroups = createApplicationState();
  const {
    navigationState,
    surfaceState,
    sceneState,
    simulationSession,
    galaxyState,
    comparisonState,
  } = stateGroups;
  const localSimulation = createLocalSimulation();
  const diagnostics = window.location?.search?.split(/[?&]/).includes('diagnostico=1')
    ? createDiagnostics(simulationSession)
    : undefined;
  if (diagnostics) localSimulation.recordTiming = diagnostics.record;
  const $ = (id) => document.getElementById(id);
  const canvas = /** @type {HTMLCanvasElement} */ ($('universe'));
  const ctx = canvas.getContext('2d');
  const planetRenderer = createPlanetRenderer({ deferGraphics: true });
  const galaxyRenderer = createGalaxyRenderer();

  const skyHost = () => galaxyRenderer.get(simulationSession.snapshot?.system_id || 'sun');
  const visitedSystems = new Map();

  const galaxyDays = () => (simulationSession.snapshot?.time || 0) + galaxyState.galaxyTimeOffset;
  const exoplanetSystem = (id) => getExoplanets()?.get(id);
  const currentSystemName = () =>
    isCentauri(simulationSession.snapshot)
      ? 'Alfa Centauri'
      : exoplanetSystem(simulationSession.snapshot?.system_id)?.name;
  const galaxyViewOptions = { labels: true, orbits: false };

  const number = (n, digits = 2) =>
    new Intl.NumberFormat('pt-BR', { maximumFractionDigits: digits }).format(n);
  const simulationCalendar = (days, epoch = simulationSession.snapshot?.epoch) =>
    formatSimulationDate(days, epoch);
  const compact = (n) =>
    n !== 0 && Math.abs(n) < 0.001
      ? n.toExponential(1).replace('.', ',')
      : number(n, n < 1 ? 4 : 1);
  const kinds = {
    neutron_star: 'Estrela de nêutrons',
    black_hole: 'Buraco negro',
    pulsar: 'Pulsar',
    magnetar: 'Magnetar',
    star: 'Estrela',
    planet: 'Planeta',
    comet: 'Cometa',
    asteroid: 'Asteroide',
    moon: 'Satélite natural',
  };

  const camera = { center: [0, 0, 0], focal: 1, sx: 0, sy: 0 };
  const genesis = createGenesis({
    getState: () => simulationSession.snapshot,
    api: /** @type {typeof api} */ ((...args) => api(...args)),
    renderer: planetRenderer,
  });
  const stellarLab = setupStellarLab({
    genesis,
    renderer: planetRenderer,
    rgba: (color, alpha) => rgba(color, alpha),
    $,
    simulationSession,
    api: /** @type {typeof api} */ ((...args) => api(...args)),
    sceneState,
    navigationState,
    kinds,
    home: () => home(),
  });
  const labUI = createLab({
    stellarLab,
    getState: () => simulationSession.snapshot,
    api: /** @type {typeof api} */ ((...args) => api(...args)),
    renderer: planetRenderer,
    drawSphere: (...args) => drawSphere(...args),
    toast: (...args) => toast(...args),
    calendar: () => simulationCalendar(simulationSession.snapshot?.time || 0),
    selected: () => navigationState.selected,
    updateCivilization: (...args) => updateCivilization(...args),
    observeSite: (...args) => observeSite(...args),
    orbitalView: () => ({
      yaw: navigationState.yaw,
      pitch: navigationState.pitch,
      roll: navigationState.roll,
    }),
    showCollision: genesis.start,
  });

  const reducedEffects = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || false;

  const smoothRange = (low, high, value) => {
    const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
    return t * t * (3 - 2 * t);
  };

  const { updateAdaptiveTime, toast, advanceTimeInWorker, adaptiveSpeedLimit } =
    createClockController({
      simulationSession,
      galaxyState,
      navigationState,
      surfaceState,
      sceneState,
      localSimulation,
      $,
      planetRenderer,
      AU,
      number,
      genesis,
      labUI,
      smoothRange,
      acceptState: (...args) => acceptState(...args),
      cross: (...args) => cross(...args),
      bodyVisualRadius: (...args) => bodyVisualRadius(...args),
    });

  const { acceptState, api, poll } = createSimulationController({
    simulationSession,
    galaxyState,
    comparisonState,
    navigationState,
    sceneState,
    localSimulation,
    $,
    planetRenderer,
    number,
    simulationCalendar,
    genesis,
    labUI,
    updateAdaptiveTime,
    toast,
    advanceTimeInWorker,
    buildList: () => buildList(),
    updateSystemNavigation: () => updateSystemNavigation(),
    updateInspector: () => updateInspector(),
    trailWindowDays: (...args) => trailWindowDays(...args),
    stopOrbitComparison: () => stopOrbitComparison(),
    updateImpactHistory: () => updateImpactHistory(),
    enterGalaxy: () => enterGalaxy(),
    updateGalaxyTime: () => updateGalaxyTime(),
    updateCivilization: (...args) => updateCivilization(...args),
  });

  const {
    buildList,
    updateSystemNavigation,
    updateInspector,
    viewBodies,
    sceneOrigin,
    navigationSpeed,
    beginCameraTransition,
    selectBody,
    systemDistance,
    enterSystem,
  } = createNavigationController({
    simulationSession,
    navigationState,
    sceneState,
    $,
    exoplanetSystem,
    currentSystemName,
    AU,
    EARTH,
    number,
    compact,
    kinds,
    camera,
    reducedEffects,
    toast,
    api,
    home: () => home(),
    selectGalaxyStar: (...args) => selectGalaxyStar(...args),
  });

  const {
    cross,
    trailWindowDays,
    rgba,
    bodyLight,
    project,
    line,
    orbitPoints,
    background,
    drawSphere,
    resize,
  } = createProjectionController({
    skyHost,
    planetRenderer,
    sceneState,
    navigationState,
    simulationSession,
    canvas,
    ctx,
    G,
    camera,
    bodyVisualRadius: (...args) => bodyVisualRadius(...args),
    bodyDisplayPosition: (...args) => bodyDisplayPosition(...args),
  });

  const { renderSurface, ringExtent, observeSite, observatoryFrame } = createObservatoryController({
    sceneState,
    skyHost,
    surfaceState,
    simulationSession,
    navigationState,
    $,
    planetRenderer,
    AU,
    EARTH,
    number,
    compact,
    labUI,
    viewBodies,
    updateInspector,
    rgba,
    bodyLight,
  });

  const {
    bodyVisualRadius,
    projectSceneBody,
    drawTrail,
    drawBodyLabels,
    drawBody,
    drawBodies,
    bodyDisplayPosition,
    placeBodyLabels,
  } = createBodiesController({
    navigationState,
    sceneState,
    simulationSession,
    ctx,
    planetRenderer,
    AU,
    project,
    line,
    rgba,
    bodyLight,
    ringExtent,
  });

  const {
    stopOrbitComparison,
    updateImpactHistory,
    drawOrbitComparison,
    updateGraphicsStatus,
    startOrbitComparison,
  } = createComparisonController({
    comparisonState,
    simulationSession,
    navigationState,
    $,
    ctx,
    planetRenderer,
    galaxyRenderer,
    number,
    simulationCalendar,
    toast,
    api,
    sceneOrigin,
    updateSystemNavigation,
    project,
    line,
    home: () => home(),
  });

  const { home, zoom, render } = createSceneController({
    diagnostics,
    simulationSession,
    navigationState,
    galaxyState,
    sceneState,
    surfaceState,
    $,
    canvas,
    ctx,
    planetRenderer,
    galaxyRenderer,
    galaxyDays,
    currentSystemName,
    galaxyViewOptions,
    AU,
    number,
    simulationCalendar,
    camera,
    genesis,
    labUI,
    buildList,
    sceneOrigin,
    viewBodies,
    updateSystemNavigation,
    navigationSpeed,
    beginCameraTransition,
    selectBody,
    updateInspector,
    project,
    line,
    orbitPoints,
    background,
    rgba,
    renderSurface,
    bodyVisualRadius,
    projectSceneBody,
    drawTrail,
    drawBodyLabels,
    drawBodies,
    drawOrbitComparison,
    updateGraphicsStatus,
    selectGalaxyStar: (...args) => selectGalaxyStar(...args),
    updateGalaxyTime: () => updateGalaxyTime(),
    updateCivilization: (...args) => updateCivilization(...args),
  });

  const { enterGalaxy, updateGalaxyTime, selectGalaxyStar, leaveGalaxy, openPlanetarySystem } =
    createGalaxyController({
      simulationSession,
      navigationState,
      sceneState,
      galaxyState,
      $,
      canvas,
      planetRenderer,
      galaxyRenderer,
      visitedSystems,
      galaxyDays,
      exoplanetSystem,
      currentSystemName,
      galaxyViewOptions,
      AU,
      number,
      simulationCalendar,
      labUI,
      updateAdaptiveTime,
      toast,
      api,
      buildList,
      systemDistance,
      navigationSpeed,
      beginCameraTransition,
      enterSystem,
      updateInspector,
      startOrbitComparison,
      zoom,
      home,
    });

  const { updateCivilization, returnToCivilization, strategyAction } = createCivilizationController(
    {
      simulationSession,
      galaxyState,
      navigationState,
      $,
      galaxyRenderer,
      exoplanetSystem,
      AU,
      number,
      labUI,
      toast,
      api,
      beginCameraTransition,
      selectBody,
      updateInspector,
      enterGalaxy,
      leaveGalaxy,
      openPlanetarySystem,
      selectGalaxyStar,
      choosePreset: (...args) => choosePreset(...args),
    },
  );

  const { choosePreset, presets, orbitPreviewPoint, updateFriendlyOrbit } =
    createCreationController({
      simulationSession,
      navigationState,
      sceneState,
      galaxyState,
      $,
      galaxyRenderer,
      AU,
      G,
      number,
      genesis,
      toast,
      api,
      enterSystem,
      selectBody,
      zoom,
      home,
      returnToCivilization,
    });

  installNumericControls($);
  poll();

  return {
    stateGroups,
    actions: {
      updateAdaptiveTime,
      toast,
      advanceTimeInWorker,
      adaptiveSpeedLimit,
      acceptState,
      api,
      poll,
      buildList,
      updateSystemNavigation,
      updateInspector,
      viewBodies,
      sceneOrigin,
      navigationSpeed,
      beginCameraTransition,
      selectBody,
      systemDistance,
      enterSystem,
      cross,
      trailWindowDays,
      rgba,
      bodyLight,
      project,
      line,
      orbitPoints,
      background,
      drawSphere,
      resize,
      renderSurface,
      ringExtent,
      observeSite,
      observatoryFrame,
      bodyVisualRadius,
      projectSceneBody,
      drawTrail,
      drawBodyLabels,
      drawBody,
      bodyDisplayPosition,
      placeBodyLabels,
      stopOrbitComparison,
      updateImpactHistory,
      drawOrbitComparison,
      updateGraphicsStatus,
      startOrbitComparison,
      home,
      zoom,
      render,
      enterGalaxy,
      updateGalaxyTime,
      selectGalaxyStar,
      leaveGalaxy,
      openPlanetarySystem,
      updateCivilization,
      returnToCivilization,
      strategyAction,
      choosePreset,
      presets,
      orbitPreviewPoint,
      updateFriendlyOrbit,
    },
    resources: {
      diagnostics,
      localSimulation,
      $,
      canvas,
      ctx,
      planetRenderer,
      galaxyRenderer,
      visitedSystems,
      galaxyDays,
      galaxyViewOptions,
      AU,
      number,
      simulationCalendar,
      camera,
      genesis,
      labUI,
    },
  };
}
