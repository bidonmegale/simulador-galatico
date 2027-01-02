import { speedPercent } from './numeric-controls.js';
import { isKilonovaContact } from '../../domain/stars/kilonova.js';

export function createSimulationController({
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
  buildList,
  updateSystemNavigation,
  updateInspector,
  trailWindowDays,
  stopOrbitComparison,
  updateImpactHistory,
  enterGalaxy,
  updateGalaxyTime,
  updateCivilization,
}) {
  function recordTrailPoint(body, time, root, parent) {
    const trail = sceneState.trails.get(body.id) ?? [];
    const previous = trail.at(-1);
    if (previous?.time === time) return;
    const windowDays = trailWindowDays(body, parent);
    if (previous && time - previous.time > windowDays * 0.15) trail.length = 0;
    while (trail.length && trail[0].time < time - windowDays) trail.shift();
    trail.push({ p: [...body.position], time, root: root ? [...root.position] : null });
    if (trail.length > 180) trail.shift();
    sceneState.trails.set(body.id, trail);
  }

  function sampleSolarTrails(bodies, timeDays) {
    if (
      navigationState.viewMode !== 'solar' ||
      navigationState.systemRoot ||
      !sceneState.showOrbits
    )
      return;
    const sun = bodies.find((body) => body.id === 'sun');
    if (!sun) return;
    for (const body of bodies) {
      if (body === sun || body.parent) continue;
      const previous = sceneState.trails.get(body.id)?.at(-1);
      if (previous) {
        // Uma corda de 2,5% do raio equivale a cerca de 1,4° em órbita circular.
        // Usar distâncias ao quadrado evita raízes e alocações a cada passo.
        let radiusSquared = 0;
        let displacementSquared = 0;
        for (let k = 0; k < 3; k++) {
          radiusSquared += (body.position[k] - sun.position[k]) ** 2;
          displacementSquared += (body.position[k] - previous.p[k]) ** 2;
        }
        if (displacementSquared < 0.025 ** 2 * radiusSquared) continue;
      }
      recordTrailPoint(body, timeDays, null, sun);
    }
  }
  localSimulation.onPlaybackStep = sampleSolarTrails;

  /** @overload
   * @param {...import('../../types/commands').ScreenCommand} args
   * @returns {Promise<import('../../types/simulation').SimulationState>} */
  function api(path, data = {}, options = {}) {
    const replacing = path === 'reset' || path === 'load' || path === 'stellar-undo';
    if (replacing) {
      // Invalidate even a jump still waiting for its turn in the command queue.
      simulationSession.scenarioGeneration++;
      simulationSession.cancelTimeAdvance?.();
      clearTimeout(simulationSession.speedTimer);
    }
    const generation = simulationSession.scenarioGeneration;
    const result = simulationSession.queue.then(async () => {
      const jump = path === 'time-jump' || (path === 'lab-action' && data.action === 'game_evolve');
      const checkScenario = () => {
        if (generation !== simulationSession.scenarioGeneration)
          throw new Error('Avanço cancelado pela troca de cenário.');
      };
      if (jump) checkScenario();
      if (
        path === 'lab-action' ||
        path === 'time-jump' ||
        path === 'stellar' ||
        path === 'stellar-binary' ||
        path === 'stellar-binary-impact' ||
        path === 'black-hole-encounter' ||
        path === 'supernova' ||
        path === 'kilonova' ||
        path === 'stellar-launch'
      )
        stopOrbitComparison();
      let payload;
      if (jump) {
        const advanced = await advanceTimeInWorker(data, path);
        checkScenario();
        payload = localSimulation.request('resume', advanced);
      } else payload = localSimulation.request(path, data);
      if (path === 'collision-launch')
        planetRenderer.prepareCollision(
          payload.bodies.find((body) => body.id === data.target),
          payload.bodies.find((body) => body.id === data.source),
        );
      if (path === 'tides') planetRenderer.tideSettings = { ...localSimulation.tideSettings };
      if (path === 'stellar-binary' || path === 'stellar-binary-impact') {
        sceneState.trails.delete('sun');
        for (const star of payload.bodies.filter((b) => b.kind === 'star'))
          sceneState.trails.delete(star.id);
        sceneState.lastTrail = -Infinity;
      }
      if (path === 'black-hole-encounter' || path === 'stellar-launch') {
        // A bancada reposiciona o participante. Não ligar as duas órbitas
        // com um segmento que nunca foi percorrido.
        if (data.source) sceneState.trails.delete(data.source);
        sceneState.lastTrail = -Infinity;
      }
      if (replacing) {
        genesis.close();
        sceneState.stellarShot?.cancel?.();
        simulationSession.effectivePlaybackSpeed = null;
        stopOrbitComparison();
        if (!options.keepLabUndo) labUI.resetUndo();
        sceneState.trails.clear();
        sceneState.lastTrail = -Infinity;
        sceneState.orbitCache = [];
        sceneState.orbitStamp = -Infinity;
        sceneState.hits = [];
        navigationState.cameraTransition = null;
      }
      if (path === 'load' && options.playback)
        payload = localSimulation.request('control', options.playback);
      // A new step or speed command supersedes any close-up of the previous
      // interval. Only the dedicated formation button requests a disk replay.
      if (
        path === 'lab-step' ||
        path === 'collision-launch' ||
        (path === 'control' && 'speed' in data)
      )
        planetRenderer.stopLunarPlayback();
      acceptState(
        payload,
        jump || options.skipPresentation || replacing,
        options.replayDisk,
        replacing,
      );
      return payload;
    });
    simulationSession.queue = result.catch(() => {});
    return result;
  }
  function setConnection(value) {
    if (simulationSession.online === value && $('connection').textContent !== 'Conectando…') return;
    simulationSession.online = value;
    $('connection').textContent = value ? 'Simulação local · standalone' : 'Simulação interrompida';
    $('connection').classList.toggle('offline', !value);
  }
  async function poll() {
    // A troca solicita o estado assim que a cena estiver pronta. Enquanto
    // isso, evite clonar o catálogo e reconstruir os painéis sob o diálogo.
    if (galaxyState.switchingSystem) {
      setTimeout(poll, 55);
      return;
    }
    try {
      await api('state');
      if (galaxyState.initialGalaxyView) {
        galaxyState.initialGalaxyView = false;
        enterGalaxy();
      }
      setConnection(true);
    } catch {
      setConnection(false);
    }
    setTimeout(poll, simulationSession.online ? 55 : 1800);
  }
  function acceptState(next, suppressImpacts = false, replayDisk = false, replacing = false) {
    const newImpacts = (next.events || []).filter((e) => !comparisonState.seenImpacts.has(e.id));
    if (suppressImpacts) {
      comparisonState.seenImpacts.clear();
      comparisonState.historySignature = '';
    }
    if (simulationSession.snapshot && !suppressImpacts) {
      for (const event of newImpacts) {
        if (navigationState.selected === event.removed) navigationState.selected = event.survivor;
        if (navigationState.systemRoot === event.removed) {
          const survivor = next.bodies.find((b) => b.id === event.survivor);
          navigationState.systemRoot = survivor?.kind === 'planet' ? survivor.id : null;
          if (!navigationState.systemRoot) {
            navigationState.following = false;
            navigationState.targetDistance = 42;
          }
        }
      }
      if (newImpacts.length) {
        const e = newImpacts.at(-1);
        toast(
          isKilonovaContact(e)
            ? `Quilonova · ${e.names[0]} e ${e.names[1]} · ${number(e.ejected_mass_solar, 3)} M☉ ejetadas`
            : `${e.names[1]} colidiu com ${e.names[0]} · ${number(e.speed_kms, 1)} km/s${e.second_survivor ? ' · ambos sobreviveram' : ''}`,
        );
      }
    }
    for (const e of next.events || []) comparisonState.seenImpacts.add(e.id);
    if (comparisonState.seenImpacts.size > 200)
      comparisonState.seenImpacts = new Set((next.events || []).map((e) => e.id));
    const changed =
      replacing ||
      !simulationSession.snapshot ||
      next.revision !== simulationSession.snapshot.revision ||
      next.bodies.map((b) => b.id).join() !==
        simulationSession.snapshot.bodies.map((b) => b.id).join();
    if (simulationSession.snapshot && next.time < simulationSession.snapshot.time) {
      sceneState.trails.clear();
      sceneState.lastTrail = -Infinity;
    }
    const silent = suppressImpacts || !simulationSession.snapshot;
    planetRenderer.observeImpacts(
      next,
      silent,
      silent || genesis.active || !simulationSession.adaptiveTime,
      simulationSession.snapshot?.bodies,
      replayDisk ? simulationSession.snapshot?.time : undefined,
    );
    simulationSession.snapshot = next;
    simulationSession.lastStateAt = performance.now();
    if (changed) {
      if (!simulationSession.snapshot.bodies.some((b) => b.id === navigationState.selected)) {
        navigationState.selected = null;
        navigationState.following = false;
      }
      if (
        navigationState.systemRoot &&
        !simulationSession.snapshot.bodies.some((b) => b.id === navigationState.systemRoot)
      )
        navigationState.systemRoot = null;
      buildList();
      sceneState.orbitStamp = -Infinity;
      const ids = new Set(simulationSession.snapshot.bodies.map((b) => b.id));
      for (const id of sceneState.trails.keys()) if (!ids.has(id)) sceneState.trails.delete(id);
    }
    updateSystemNavigation();
    updateImpactHistory();
    const calendar = simulationCalendar(simulationSession.snapshot.time);
    $('sim-date').textContent = calendar.date;
    $('sim-date').dateTime = calendar.iso;
    $('sim-date').title =
      `Início do cenário: ${simulationCalendar(0).date}. Posições orbitais aproximadas.`;
    $('sim-clock').textContent = calendar.clock;
    $('sim-time').textContent = `Dia ${number(simulationSession.snapshot.time, 1)} da simulação`;
    $('pause').textContent = simulationSession.snapshot.paused ? '▶' : 'Ⅱ';
    $('pause').setAttribute(
      'aria-label',
      simulationSession.snapshot.paused ? 'Retomar simulação' : 'Pausar simulação',
    );
    $('speed-value').textContent = `${number(simulationSession.snapshot.speed, 1)} dias / s`;
    if (document.activeElement !== $('speed'))
      $('speed').value = speedPercent(simulationSession.snapshot.speed);
    updateAdaptiveTime();
    $('engine').textContent = simulationSession.snapshot.engine;
    $('energy').textContent = `ΔE/E ${simulationSession.snapshot.energy_error.toExponential(1)}`;
    $('energy').title =
      'Variação relativa da energia dos corpos dinâmicos. A referência é redefinida após edições e fusões; energia de impacto é dissipada.';
    updateInspector();
    labUI.update();
    updateGalaxyTime();
    updateCivilization();
    if (comparisonState.orbitComparison) {
      $('comparison-status').textContent = simulationSession.snapshot.paused
        ? 'Simulação pausada: retome o tempo para acumular o efeito.'
        : 'O desvio cresce com o tempo. As elipses solares pontilhadas são apenas referência.';
      comparisonState.orbitComparison.model.update(simulationSession.snapshot);
    }
    const now = performance.now();
    if (now - sceneState.lastTrail > 90 && !simulationSession.snapshot.paused) {
      const root = next.bodies.find((body) => body.id === navigationState.systemRoot);
      for (const body of next.bodies) recordTrailPoint(body, next.time, root);
      sceneState.lastTrail = now;
    }
  }

  return { acceptState, api, poll };
}
