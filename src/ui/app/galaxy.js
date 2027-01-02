import { speedPercent, speedFromPercent } from './numeric-controls.js';
import { createDestination, isCentauri, systemNavigationSpeed } from './centauri.js';
import { stellarDistance } from './stellar-lab.js';
import { DAYS_PER_JULIAN_YEAR, MAX_SCENARIO_DAYS } from '../../core/physics/units.js';
import { createGalaxyPanel } from './galaxy-panel.js';
import {
  createLocalSimulation,
  getExoplanets,
  getInitial,
  getStarCatalog,
} from '../../infrastructure/browser/services.js';
export function createGalaxyController({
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
}) {
  const { buildGalaxyList, updateGalaxyInspector } = createGalaxyPanel({
    $,
    galaxyRenderer,
    galaxyDays,
    number,
    exoplanetSystem,
    galaxyState,
    simulationSession,
    selectGalaxyStar,
  });
  function enterGalaxy() {
    if (!simulationSession.snapshot) return;
    galaxyRenderer.overview(true);
    navigationState.viewMode = 'galaxy';
    sceneState.pointers.clear();
    sceneState.drag = null;
    sceneState.pinched = false;
    sceneState.hits = [];
    document.body.classList.toggle('galaxy-mode', true);
    $('galaxy-view').hidden = false;
    $('open-galaxy').hidden = true;
    $('help').hidden = true;
    const brand = /** @type {HTMLElement} */ (document.querySelector('.brand'));
    if (brand) brand.inert = true;
    $('galaxy-return-civilization').hidden = !galaxyState.civilizationMap;
    $('universe').setAttribute(
      'aria-label',
      'Galáxia 3D. Arraste para girar, use a roda para aproximar e selecione uma estrela.',
    );
    $('galaxy-sun-action').textContent =
      !simulationSession.snapshot.system_id &&
      !simulationSession.snapshot.bodies.some((b) => b.id === 'sun')
        ? 'Abrir cenário sem Sol ↗'
        : 'Entrar no Sistema Solar ↗';
    $('galaxy-catalog-box').open = sceneState.width >= 760;
    buildGalaxyList();
    updateGalaxyInspector();
    updateGalaxyTime();
    $('galaxy-neighborhood').focus?.();
  }
  function leaveGalaxy(resumeCivilization = false) {
    if (navigationState.viewMode !== 'galaxy') return;
    if (planetRenderer.graphicsDeferred) planetRenderer.initializeGL();
    if (galaxyState.civilizationMap && !resumeCivilization) labUI.navigation(null, false, true);
    galaxyState.civilizationMap = null;
    navigationState.viewMode = 'solar';
    document.body.classList.toggle('galaxy-mode', false);
    $('galaxy-view').hidden = true;
    $('open-galaxy').hidden = true;
    $('help').hidden = false;
    const brand = /** @type {HTMLElement} */ (document.querySelector('.brand'));
    if (brand) brand.inert = false;
    if (!resumeCivilization) {
      if (!simulationSession.snapshot.stellar_experiment)
        navigationSpeed(systemNavigationSpeed(simulationSession));
      navigationState.selected = null;
      navigationState.systemRoot = null;
      navigationState.following = false;
      navigationState.lastCameraFrame = 0;
      home();
    }
    $('universe').setAttribute(
      'aria-label',
      (currentSystemName() || 'Sistema Solar') +
        ' tridimensional interativo. Arraste para girar e use a roda para aproximar.',
    );
    $('back-solar').focus?.();
  }
  async function openPlanetarySystem(id) {
    if (galaxyState.switchingSystem || galaxyState.galaxyBusy || !simulationSession.snapshot)
      return;
    if (id !== 'sun' && !exoplanetSystem(id)) return;
    galaxyState.switchingSystem = true;
    try {
      if (planetRenderer.graphicsDeferred || planetRenderer.graphicsPreparation) {
        await window.preparePlanetTextures?.();
        const stages = {
          overview: 'Preparando a visão geral…',
          exploration: 'Preparando as superfícies dos planetas…',
          impact: 'Preparando os efeitos de colisão…',
          recovering: 'Restabelecendo a conexão com a placa de vídeo…',
        };
        const progress = $('loading-progress');
        await planetRenderer.prepareSystem(galaxyRenderer.get(id), (stage) => {
          $('loading-label').textContent = stages[stage];
          progress.value = stage === 'recovering' ? 0 : Object.keys(stages).indexOf(stage) + 1;
        });
        progress.value = progress.max;
      }
      const before = await api('state');
      const current = before.system_id || 'sun';
      if (id !== current) {
        visitedSystems.set(current, before);
        const next = JSON.parse(
          JSON.stringify(
            visitedSystems.get(id) ||
              (id === 'sun'
                ? getInitial()
                : createDestination(getExoplanets(), id, before.epoch, galaxyRenderer.catalog)),
          ),
        );
        next.interstellar = before.interstellar;
        await api('load', next, { playback: { paused: before.paused, speed: before.speed } });
        galaxyState.galaxyTimeOffset += before.time - simulationSession.snapshot.time;
      }
      leaveGalaxy();
      sceneState.trails.clear();
      sceneState.orbitStamp = -Infinity;
      const sample = exoplanetSystem(id);
      if (isCentauri(simulationSession.snapshot)) {
        toast(
          sceneState.realScale
            ? 'Alfa Centauri · Desative a escala real para distinguir o par na visão geral.'
            : 'Alfa Centauri · Par A+B ampliado. Aproxime sobre Próxima para ver os planetas.',
        );
      } else if (sample?.components) {
        toast(sample.name + ' · ' + sample.note);
      } else if (sample) {
        navigationState.targetDistance =
          Math.max(
            0.08,
            ...simulationSession.snapshot.bodies
              .filter((b) => b.kind === 'planet')
              .map((b) => Math.hypot(...b.position)),
          ) * 3.6;
        navigationState.distance = navigationState.targetDistance;
        toast(sample.name + ' · planetas reais; superfícies e ambientes ilustrativos.');
      }
    } catch (error) {
      toast(error.message);
    } finally {
      galaxyState.switchingSystem = false;
      if ($('galaxy-loading').open) $('galaxy-loading').close();
    }
  }
  function selectGalaxyStar(id, focus = false) {
    if (!galaxyRenderer.get(id)) return;
    if (id !== galaxyRenderer.selected) $('galaxy-inspector').scrollTop = 0;
    galaxyRenderer.selected = id;
    if (focus) galaxyRenderer.focus(id);
    buildGalaxyList();
    updateGalaxyInspector();
  }
  $('galaxy-labels').onchange = (e) => (galaxyViewOptions.labels = e.target.checked);
  $('galaxy-orbits').onchange = (e) => (galaxyViewOptions.orbits = e.target.checked);
  $('galaxy-overview').onclick = () => galaxyRenderer.overview();
  $('galaxy-neighborhood').onclick = () => {
    galaxyRenderer.neighborhood();
    updateGalaxyInspector();
  };
  $('galaxy-center').onclick = () => selectGalaxyStar('sagittarius-a-star', true);
  $('galaxy-horizon-guide').onchange = (e) => (galaxyRenderer.horizonGuide = e.target.checked);
  $('galaxy-top').onclick = () => galaxyRenderer.top();
  $('galaxy-zoom-in').onclick = () => galaxyRenderer.zoom(0.7);
  $('galaxy-zoom-out').onclick = () => galaxyRenderer.zoom(1.4);
  $('galaxy-focus').onclick = () => {
    if (galaxyRenderer.selected) galaxyRenderer.focus(galaxyRenderer.selected);
  };
  $('galaxy-close-inspector').onclick = () => {
    galaxyRenderer.releaseFocus();
    galaxyRenderer.selected = null;
    updateGalaxyInspector();
  };
  $('centauri-enter').onclick = () =>
    openPlanetarySystem(getStarCatalog().alpha_centauri.components.C.id);
  $('galaxy-enter-system').onclick = () => openPlanetarySystem(galaxyRenderer.selected);

  canvas.addEventListener('contextmenu', (e) => {
    if (navigationState.viewMode === 'galaxy') e.preventDefault();
  });
  function updateGalaxyTime() {
    if (!simulationSession.snapshot) return;
    if (navigationState.viewMode === 'galaxy') updateGalaxyInspector();
    const date = simulationCalendar(simulationSession.snapshot.time);
    $('galaxy-date').textContent = date.date;
    $('galaxy-date').dateTime = date.iso;
    $('galaxy-clock').textContent = date.clock;
    $('galaxy-elapsed').textContent =
      number(simulationSession.snapshot.time / DAYS_PER_JULIAN_YEAR, 2) +
      ' anos decorridos · ' +
      number(simulationSession.snapshot.speed, 1) +
      ' dias/s';
    $('galaxy-pause').textContent = simulationSession.snapshot.paused ? '▶ Retomar' : 'Ⅱ Pausar';
    $('galaxy-pause').disabled = galaxyState.galaxyBusy;
    $('galaxy-speed').disabled = galaxyState.galaxyBusy;
    $('galaxy-years').disabled = galaxyState.galaxyBusy;
    $('galaxy-step').disabled = galaxyState.galaxyBusy;
    $('galaxy-sun').disabled = galaxyState.galaxyBusy;
    if (document.activeElement !== $('galaxy-speed'))
      $('galaxy-speed').value = speedPercent(simulationSession.snapshot.speed);
  }
  $('galaxy-pause').onclick = () => {
    if (simulationSession.snapshot && !galaxyState.galaxyBusy)
      return api('control', { paused: !simulationSession.snapshot.paused }).catch((e) =>
        toast(e.message),
      );
  };
  $('galaxy-speed').oninput = (e) => {
    if (!galaxyState.galaxyBusy)
      return api('control', { speed: speedFromPercent(Number(e.target.value)) }).catch((e) =>
        toast(e.message),
      );
  };
  $('galaxy-step').onclick = async () => {
    if (galaxyState.galaxyBusy) return;
    galaxyState.galaxyBusy = true;
    updateGalaxyTime();
    $('galaxy-step').textContent = 'Avançando todo o sistema…';
    try {
      const years = Number($('galaxy-years').value);
      await api('time-jump', { years });
      toast(
        'Galáxia e sistema ativo atualizados: ' +
          number(years, 0) +
          ' anos no calendário compartilhado.',
      );
    } catch (error) {
      toast(error.message);
    } finally {
      galaxyState.galaxyBusy = false;
      $('galaxy-step').textContent = 'Avançar tempo';
      updateGalaxyTime();
    }
  };
  $('open-galaxy').onclick = enterGalaxy;
  $('galaxy-sun').onclick = () => openPlanetarySystem('sun');
  $('collision-evolve').onclick = async () => {
    try {
      const before = simulationSession.snapshot.time;
      await api('lab-step', { days: 30 }, { replayDisk: true });
      const packets = simulationSession.snapshot.bodies.filter((b) => b.debris);
      const moons = simulationSession.snapshot.bodies.filter((b) =>
        b.name.startsWith('Lua de impacto'),
      );
      $('collision-feedback').textContent =
        `${number(simulationSession.snapshot.time - before, 2)} dias avançados · ${packets.length} pacotes de detritos · ${moons.length} luas formadas. O passo avança todo o sistema; encontros próximos podem limitar o tempo alcançado.`;
    } catch (error) {
      $('collision-feedback').textContent = error.message;
    }
  };
  $('body-search').oninput = buildList;
  $('fit-moons').onclick = () => {
    const root = simulationSession.snapshot?.bodies.find(
      (b) => b.id === navigationState.systemRoot,
    );
    if (root) {
      navigationState.targetDistance = systemDistance(root, true);
      navigationState.following = false;
      updateInspector();
    }
  };
  $('back-solar').onclick = () => (navigationState.systemRoot ? home() : enterGalaxy());
  $('open-system').onclick = () =>
    navigationState.selected && enterSystem(navigationState.selected);
  $('home').onclick = home;
  $('top').onclick = () => {
    navigationState.cameraTransition = null;
    navigationState.pitch = 1.56;
    navigationState.roll = 0;
  };
  $('zoom-in').onclick = () => zoom(0.7);
  $('zoom-out').onclick = () => zoom(1.4);
  $('orbits').onchange = (e) => (sceneState.showOrbits = e.target.checked);
  $('labels').onchange = (e) => (sceneState.showLabels = e.target.checked);
  $('real-scale').onchange = (e) => {
    sceneState.realScale = e.target.checked;
    if (sceneState.realScale) toast('Escala real: aproxime para enxergar os planetas.');
  };
  $('close-inspector').onclick = () => {
    navigationState.selected = null;
    navigationState.following = false;
    buildList();
    updateInspector();
  };
  $('explore-close').onclick = () => {
    const body = simulationSession.snapshot?.bodies.find((b) => b.id === navigationState.selected);
    if (
      navigationState.viewMode !== 'solar' ||
      !body ||
      (body.id !== 'sun' && !body.binary_companion && !['planet', 'moon'].includes(body.kind))
    )
      return;
    // Re-arm proximity controls after a manual dismissal; they open on arrival.
    labUI.navigation(null, false, true);
    navigationState.following = true;
    navigationState.targetDistance =
      body.id === 'sun' || body.binary_companion
        ? stellarDistance(body)
        : Math.max(0.000002, (body.radius / AU) * 4);
    beginCameraTransition(body.position, navigationState.yaw, navigationState.pitch);
    updateInspector();
  };
  $('stellar-simple').onclick = () => {
    if (!simulationSession.snapshot?.bodies.some((b) => b.id === 'sun')) return;
    // A prévia 2D pula a preparação de WebGL. Carregar só os mapas locais
    // em segundo plano e preservar a superfície simples se faltarem arquivos.
    if (!planetRenderer.earthPixels)
      window
        .preparePlanetTextures?.({ background: true })
        .then(() => planetRenderer.loadEarthPixels())
        .catch(() => toast('Mapa terrestre indisponível. Usando superfície simplificada.'));
    leaveGalaxy();
    navigationState.systemRoot = null;
    navigationState.selected = 'sun';
    $('explore-close').onclick();
  };
  $('follow').onclick = () => {
    navigationState.cameraTransition = null;
    navigationState.following = !navigationState.following;
    if (navigationState.following) {
      const b = simulationSession.snapshot.bodies.find((b) => b.id === navigationState.selected);
      navigationState.targetDistance = navigationState.systemRoot
        ? systemDistance(
            simulationSession.snapshot.bodies.find((x) => x.id === navigationState.systemRoot),
          )
        : b.kind === 'star'
          ? 7
          : Math.max(0.04, (b.radius / AU) * 120);
    }
    updateInspector();
  };
  $('pause').onclick = () =>
    simulationSession.snapshot &&
    api('control', { paused: !simulationSession.snapshot.paused }).catch((e) => toast(e.message));
  $('adaptive-time').onchange = (e) => {
    simulationSession.adaptiveTime = e.target.checked;
    simulationSession.effectivePlaybackSpeed = null;
    if (!simulationSession.adaptiveTime) planetRenderer.stopLunarPlayback();
    updateAdaptiveTime();
  };

  $('speed').oninput = (e) => {
    if (simulationSession.adaptiveTime) return;
    const speed = speedFromPercent(Number(e.target.value));
    $('speed-value').textContent = `${number(speed, 1)} dias / s`;
    clearTimeout(simulationSession.speedTimer);
    simulationSession.speedTimer = setTimeout(
      () => api('control', { speed }).catch((e) => toast(e.message)),
      100,
    );
  };
  $('reset').onclick = async () => {
    if (!confirm('Reiniciar o Sistema Solar? Salve antes se quiser manter suas alterações.'))
      return;
    try {
      await api('reset');
      galaxyState.galaxyTimeOffset = 0;
      visitedSystems.clear();
      home();
      toast('Sistema Solar reiniciado.');
    } catch (e) {
      toast(e.message);
    }
  };
  $('remove').onclick = async () => {
    if (
      !navigationState.selected ||
      !confirm(
        navigationState.selected === 'sun'
          ? 'Remover a estrela central? Os planetas manterão suas posições e velocidades, sob a gravidade dos corpos restantes.'
          : simulationSession.snapshot.bodies.some((b) => b.parent === navigationState.selected)
            ? 'Remover este planeta e suas luas do cenário?'
            : 'Remover este corpo do cenário?',
      )
    )
      return;
    const id = navigationState.selected;
    try {
      const before = await api('state');
      const removed = before.bodies.find((b) => b.id === id);
      const after = await api('remove', { id });
      home();
      if (removed && ['planet', 'star'].includes(removed.kind) && removed.mass > 0)
        startOrbitComparison(before, after, removed);
      toast(
        'Corpo removido. A gravidade foi recalculada; as posições mudam conforme o tempo avança.',
      );
    } catch (e) {
      toast(e.message);
    }
  };
  $('save').onclick = async () => {
    try {
      const snapshot = { ...(await api('state')) };
      snapshot.exploration = {
        version: 1,
        galaxy_days: galaxyDays(),
        systems: [...visitedSystems]
          .filter(([id]) => id !== (snapshot.system_id || 'sun'))
          .map(([id, scenario]) => ({ id, scenario })),
      };
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `galaxy-simulator-dia-${Math.floor(snapshot.time)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('Cenário exportado em JSON.');
    } catch (e) {
      toast(e.message);
    }
  };
  $('load').onclick = () => $('file').click();
  $('file').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 10000000) throw new Error('O arquivo deve ter até 10 MB.');
      const data = JSON.parse(await file.text());
      const restored = new Map();
      if (data.exploration) {
        if (
          data.exploration.version !== 1 ||
          !Array.isArray(data.exploration.systems) ||
          data.exploration.systems.length >
            getStarCatalog().planetary_systems.length +
              (getStarCatalog().multiple_systems?.filter((system) => !system.planet_host).length ??
                0) +
              1
        )
          throw new Error('Arquivo de exploração inválido.');
        for (const entry of data.exploration.systems) {
          if (
            (entry.id !== 'sun' && !exoplanetSystem(entry.id)) ||
            restored.has(entry.id) ||
            (entry.scenario.system_id || 'sun') !== entry.id
          )
            throw new Error('Sistema salvo inválido.');
          const validator = createLocalSimulation();
          restored.set(entry.id, validator.request('load', entry.scenario));
        }
      }
      const savedGalaxyDays = data.exploration?.galaxy_days;
      if (
        savedGalaxyDays != null &&
        (!Number.isFinite(savedGalaxyDays) ||
          savedGalaxyDays < 0 ||
          savedGalaxyDays > MAX_SCENARIO_DAYS)
      )
        throw new Error('Tempo galáctico inválido.');
      await api('load', data);
      galaxyState.galaxyTimeOffset =
        savedGalaxyDays == null ? 0 : savedGalaxyDays - simulationSession.snapshot.time;
      visitedSystems.clear();
      for (const [id, scenario] of restored) visitedSystems.set(id, scenario);
      const snapshot = simulationSession.snapshot;
      if (snapshot.stellar_experiment && snapshot.bodies.some((body) => body.id === 'sun')) {
        // Abrir diretamente no centro evita que a navegação de uma lua
        // substitua a velocidade gravada no experimento.
        if (navigationState.viewMode === 'galaxy')
          await openPlanetarySystem(snapshot.system_id || 'sun');
        navigationState.systemRoot = null;
        navigationState.selected = 'sun';
      }
      home();
      toast(
        simulationSession.snapshot.paused
          ? 'Cenário carregado e pausado.'
          : 'Cenário carregado em execução.',
      );
    } catch (err) {
      toast(err instanceof SyntaxError ? 'Arquivo JSON inválido.' : err.message);
    } finally {
      e.target.value = '';
    }
  };

  return { enterGalaxy, updateGalaxyTime, selectGalaxyStar, leaveGalaxy, openPlanetarySystem };
}
