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
  /** @overload
   * @param {...import('../../types/commands').ScreenCommand} args
   * @returns {Promise<import('../../types/simulation').SimulationState>} */
  function api(path, data = {}, options = {}) {
    const result = simulationSession.queue.then(async () => {
      if (path === 'lab-action' || path === 'time-jump') stopOrbitComparison();
      if (path === 'reset' || path === 'load') {
        genesis.close();
        simulationSession.effectivePlaybackSpeed = null;
        stopOrbitComparison();
        if (!options.keepLabUndo) labUI.resetUndo();
      }
      const jump = path === 'time-jump' || (path === 'lab-action' && data.action === 'game_evolve');
      let payload = jump ? await advanceTimeInWorker(data, path) : null;
      if (payload) {
        const paused = payload.paused;
        localSimulation.load(payload);
        localSimulation.state.paused = paused;
        localSimulation.state.engine = payload.engine;
        localSimulation.last = performance.now();
      } else payload = localSimulation.request(path, data);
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
        jump || options.skipPresentation || path === 'reset' || path === 'load',
        options.replayDisk,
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
  function acceptState(next, suppressImpacts = false, replayDisk = false) {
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
          `${e.names[1]} colidiu com ${e.names[0]} · ${number(e.speed_kms, 1)} km/s${e.second_survivor ? ' · ambos sobreviveram' : ''}`,
        );
      }
    }
    for (const e of next.events || []) comparisonState.seenImpacts.add(e.id);
    if (comparisonState.seenImpacts.size > 200)
      comparisonState.seenImpacts = new Set((next.events || []).map((e) => e.id));
    const changed =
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
      $('speed').value = (Math.log(simulationSession.snapshot.speed / 0.1) / Math.log(3650)) * 100;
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
      for (const b of simulationSession.snapshot.bodies) {
        if (!sceneState.trails.has(b.id)) sceneState.trails.set(b.id, []);
        const trail = sceneState.trails.get(b.id);
        const windowDays = trailWindowDays(b);
        const previous = trail.at(-1);
        if (previous && simulationSession.snapshot.time - previous.time > windowDays * 0.15)
          trail.length = 0;
        while (trail.length && trail[0].time < simulationSession.snapshot.time - windowDays)
          trail.shift();
        if (!previous || previous.time !== simulationSession.snapshot.time)
          trail.push({
            p: [...b.position],
            time: simulationSession.snapshot.time,
            root: navigationState.systemRoot
              ? [
                  ...simulationSession.snapshot.bodies.find(
                    (x) => x.id === navigationState.systemRoot,
                  ).position,
                ]
              : null,
          });
        if (trail.length > 180) trail.splice(0, trail.length - 180);
      }
      sceneState.lastTrail = now;
    }
  }

  return { acceptState, api, poll };
}
