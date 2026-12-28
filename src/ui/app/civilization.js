import { DAYS_PER_JULIAN_YEAR } from '../../core/physics/units.js';
import { getInterstellar, getLab, getStarCatalog } from '../../infrastructure/browser/services.js';
export function createCivilizationController({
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
  choosePreset,
}) {
  function interstellarName(id) {
    return id === 'sun' ? 'Sistema Solar' : exoplanetSystem(id)?.name || id;
  }
  const civilizationStages = ['planetary', 'stellar', 'galactic'];
  let recommendedCivilizationStage = '';
  let expeditionSystem = '';
  let missionListSignature = '';
  let sectorMapSignature = '';
  function updateCivilization(resetStage = false) {
    if (!simulationSession.snapshot || !labUI.civilizationOpen || galaxyState.civilizationMap)
      return;
    const network = simulationSession.snapshot.interstellar;
    const interstellar = getInterstellar();
    const metrics = interstellar.metrics(simulationSession.snapshot);
    $('civilization-summary').textContent =
      'K global: ' +
      (metrics.kardashev === null ? '—' : number(metrics.kardashev, 3)) +
      ' · ' +
      metrics.power_w.toExponential(3) +
      ' W · ' +
      metrics.outposts +
      (metrics.outposts === 1 ? ' posto' : ' postos');
    const origin = simulationSession.snapshot.system_id || 'sun';
    if (expeditionSystem !== origin) {
      expeditionSystem = origin;
      const select = $('expedition-target');
      const destinations = [
        'sun',
        ...getStarCatalog().planetary_systems.map((s) => s.star_id),
      ].filter((id) => id !== origin);
      select.replaceChildren();
      for (const id of destinations) {
        const option = document.createElement('option');
        option.value = id;
        option.textContent = interstellarName(id);
        select.append(option);
      }
      select.value =
        destinations.find(
          (id) =>
            !network.missions.some((m) => m.target === id) &&
            !network.systems.some((s) => s.id === id && s.population >= 1),
        ) || destinations[0];
      $('civilization-feedback').textContent = '';
    }
    const quote = interstellar.quote(simulationSession.snapshot, $('expedition-target').value);
    const source = simulationSession.snapshot.bodies.find((b) => b.id === quote.source);
    $('civilization-origin').textContent =
      'Origem: ' +
      interstellarName(origin) +
      (source ? ' · ' + source.name : quote.source === 'outpost' ? ' · posto orbital' : '');
    $('expedition-quote').textContent =
      quote.distance_ly > 0
        ? number(quote.distance_ly, 2) +
          ' anos-luz · ' +
          number(quote.years, 1) +
          ' anos a 0,1 c · ' +
          number(quote.cost, 0) +
          ' pontos industriais'
        : 'Selecione um destino explorável.';
    $('expedition-reason').textContent = quote.reason || 'Pronta para lançar.';
    $('expedition-launch').disabled = !!quote.reason || interstellarBusy;
    const routes = network.missions.map(
      (m) =>
        interstellarName(m.origin) +
        ' → ' +
        interstellarName(m.target) +
        ' · ' +
        (m.status === 'outpost'
          ? 'Posto orbital estabelecido'
          : number(Math.max(0, m.arrival - network.days) / DAYS_PER_JULIAN_YEAR, 1) +
            ' anos até a chegada'),
    );
    const missionKey = routes.join('|');
    if (missionListSignature !== missionKey) {
      missionListSignature = missionKey;
      $('expedition-list').replaceChildren(
        ...routes.map((text) => {
          const row = document.createElement('p');
          row.className = 'expedition-row';
          row.textContent = text;
          return row;
        }),
      );
    }
    updateOutpost();
    const dysons = updateStrategy(metrics);
    const world = simulationSession.snapshot.bodies.find(
      (b) => b.id === labUI.target && b.environment?.civilization,
    );
    const projects = world?.environment.civilization.space?.projects || {};
    const count = (ids) => ids.filter((id) => projects[id] === 1).length;
    const planetary = count(['satellites', 'orbital']);
    const stellar = count(['collectors', 'dyson']);
    const k = world ? getLab().gameMetrics(world, simulationSession.snapshot).kardashev : null;
    $('planetary-stage-status').textContent = world
      ? planetary + '/2 obras' + (k >= 1 ? ' · K ≥ 1' : '')
      : 'Obras locais indisponíveis';
    $('stellar-stage-status').textContent = quote.source
      ? 'Origem apta a lançar'
      : stellar + '/2 obras' + (k >= 2 ? ' · K ≥ 2' : '');
    $('galactic-stage-status').textContent =
      metrics.kardashev >= 3
        ? 'Tipo III alcançado'
        : dysons >= 3
          ? metrics.sectors + '/12 setores integrados'
          : dysons + '/3 postos com Dyson';
    const next =
      metrics.outposts > dysons || dysons >= 3 || network.sectors?.length
        ? 'galactic'
        : quote.source || network.missions.length || planetary === 2
          ? 'stellar'
          : 'planetary';
    if (resetStage || next !== recommendedCivilizationStage) {
      recommendedCivilizationStage = next;
      for (const stage of civilizationStages)
        $('civilization-stage-' + stage).open = stage === next;
    }
  }
  function updateStrategy(m) {
    const M = getInterstellar();
    const net = simulationSession.snapshot.interstellar;
    const dysons = net.missions.filter(
      (x) => x.status === 'outpost' && x.base.projects.dyson === 1 && x.luminosity_solar > 0,
    ).length;
    $('strategy-objective').textContent =
      m.kardashev >= 3
        ? 'Tipo III alcançado · civilização galáctica'
        : dysons < 3
          ? 'Objetivo: desenvolver ' + dysons + '/3 postos com Dyson'
          : 'Objetivo: integrar setores até Kardashev III';
    $('strategy-next').hidden = dysons >= 3 || m.outposts > 0;
    $('strategy-next').textContent = net.missions.length
      ? 'Aguarde a chegada das naves para desenvolver os postos.'
      : 'Lance expedições no Tipo II para estabelecer os primeiros postos.';
    $('strategy-progress').value = Math.min(1, m.power_w / 1e36);
    $('strategy-energy').textContent =
      number(Math.min(100, m.power_w / 1e34), 2) +
      '% de 10³⁶ W · ' +
      number(m.sectorStars, 0) +
      ' estrelas integradas · ' +
      m.sectors +
      '/12 setores completos';
    $('strategy-start').hidden =
      net.campaign ||
      net.missions.length > 0 ||
      (!!simulationSession.snapshot.system_id && simulationSession.snapshot.system_id !== 'sun');
    $('strategy-start-hint').hidden = $('strategy-start').hidden;
    $('strategy-start').disabled = interstellarBusy;
    const sectors = M.sectorStatus(simulationSession.snapshot);
    const signature = JSON.stringify([
      interstellarBusy,
      sectors.map((q) => [q.reason, q.origin, Math.floor(q.progress * 100)]),
    ]);
    if (signature === sectorMapSignature) return dysons;
    sectorMapSignature = signature;
    $('sector-map').replaceChildren();
    for (const q of sectors) {
      const button = document.createElement('button');
      button.className =
        'sector-card ' + (q.owned ? (q.progress === 1 ? 'integrated' : 'expanding') : '');
      button.textContent =
        q.name +
        ' · ' +
        (q.owned ? number(q.progress * 100, 1) + '%' : number(q.years / 1000, 0) + ' mil anos') +
        (!q.reason ? ' · Conquistar' : '');
      button.title = q.reason || 'Conquistar por 1.500.000 pontos industriais';
      button.disabled = interstellarBusy;
      button.onclick = () => {
        $('sector-detail').textContent =
          q.name +
          ' · ' +
          (q.reason || 'Expansão disponível') +
          ' · ' +
          (q.origin
            ? 'Estaleiro: ' + interstellarName(q.origin)
            : '1 bilhão de estrelas · coleta de 50,1% da potência solar média') +
          '.';
        if (!q.reason) strategyAction('sector-conquer', { target: q.id });
      };
      $('sector-map').append(button);
    }
    return dysons;
  }
  async function strategyAction(path, data = {}) {
    if (interstellarBusy) return;
    interstellarBusy = true;
    updateCivilization();
    try {
      await api(path, data);
      $('civilization-feedback').textContent =
        path === 'campaign-start'
          ? 'Era interestelar iniciada. Escolha seu primeiro destino e lance a nave-semente.'
          : 'Frota de expansão enviada. Avance o tempo para integrar o setor e gerar energia.';
    } catch (error) {
      $('civilization-feedback').textContent = error.message;
    } finally {
      interstellarBusy = false;
      updateCivilization();
    }
  }
  $('strategy-start').onclick = () => strategyAction('campaign-start');
  function openCivilizationMap(mode) {
    galaxyState.civilizationMap = mode;
    enterGalaxy();
    if (mode === 'destination') selectGalaxyStar($('expedition-target').value, true);
  }
  function returnToCivilization(destination) {
    const button = $(
      galaxyState.civilizationMap === 'destination' ? 'expedition-map-view' : 'strategy-map-view',
    );
    if (destination) $('expedition-target').value = destination;
    leaveGalaxy(true);
    updateCivilization();
    button.focus();
  }
  $('expedition-map-view').onclick = () => openCivilizationMap('destination');
  $('strategy-map-view').onclick = () => openCivilizationMap('territories');
  $('galaxy-return-civilization').onclick = () => returnToCivilization();
  $('galaxy-choose-destination').onclick = () => returnToCivilization(galaxyRenderer.selected);
  let interstellarBusy = false;
  let outpostOptionsKey = '';
  function updateOutpost() {
    const M = getInterstellar();
    const posts =
      simulationSession.snapshot.interstellar?.missions.filter((m) => m.status === 'outpost') || [];
    $('outpost-manager').hidden = !posts.length;
    const key = posts.map((m) => m.target).join('|');
    if (key !== outpostOptionsKey) {
      const previous = $('outpost-target').value;
      outpostOptionsKey = key;
      $('outpost-target').replaceChildren();
      for (const m of posts) {
        const option = document.createElement('option');
        option.value = m.target;
        option.textContent = interstellarName(m.target);
        $('outpost-target').append(option);
      }
      $('outpost-target').value = posts.some((m) => m.target === previous)
        ? previous
        : posts[0]?.target || '';
    }
    const target = $('outpost-target').value;
    const m = M.baseFor(simulationSession.snapshot, target);
    if (!m) return;
    $('outpost-summary').textContent =
      number(m.base.industry, 0) +
      ' pontos industriais · ' +
      (m.luminosity_solar > 0 ? (m.base.projects.industry === 1 ? '1.000' : '100') : '0') +
      '/ano · ' +
      M.basePower(simulationSession.snapshot, m).toExponential(3) +
      ' W';
    for (const p of M.projectStatus(simulationSession.snapshot, target)) {
      $('outpost-' + p.id + '-status').textContent =
        p.name +
        ' · ' +
        number(p.progress * 100, 1) +
        '% · ' +
        number(p.cost, 0) +
        ' pontos · ' +
        number(p.years, 0) +
        ' anos de obra';
      $('outpost-' + p.id + '-progress').value = p.progress;
      const button = $('outpost-' + p.id + '-build');
      button.disabled = !!p.reason || interstellarBusy;
      button.textContent =
        p.reason ||
        (Object.hasOwn(m.base.projects, p.id) ? 'Retomar ' + p.name : 'Construir ' + p.name);
    }
    $('outpost-pause').disabled = !m.base.active || interstellarBusy;
    $('outpost-view').disabled = interstellarBusy;
  }
  $('outpost-target').onchange = updateOutpost;
  async function buildOutpost(project) {
    if (interstellarBusy) return;
    interstellarBusy = true;
    updateCivilization();
    try {
      await api('interstellar-build', { target: $('outpost-target').value, project });
      $('civilization-feedback').textContent =
        project === 'pause'
          ? 'Obra pausada. A indústria continua acumulando.'
          : 'Obra iniciada. Avance o tempo para acompanhar.';
    } catch (error) {
      $('civilization-feedback').textContent = error.message;
    } finally {
      interstellarBusy = false;
      updateCivilization();
    }
  }
  for (const id of ['industry', 'collectors', 'dyson'])
    $('outpost-' + id + '-build').onclick = () => buildOutpost(id);
  $('outpost-pause').onclick = () => buildOutpost('pause');
  $('outpost-view').onclick = async () => {
    const target = $('outpost-target').value;
    if (!getInterstellar().baseFor(simulationSession.snapshot, target)) return;
    $('lab-dialog').close();
    await openPlanetarySystem(target);
    if ((simulationSession.snapshot.system_id || 'sun') !== target) return;
    const star = simulationSession.snapshot.bodies.find((b) => b.id === 'sun' && b.kind === 'star');
    if (!star) {
      toast('A estrela foi removida deste cenário.');
      return;
    }
    selectBody(star.id);
    navigationState.following = true;
    navigationState.targetDistance = Math.max(0.00002, (star.radius / AU) * 12);
    beginCameraTransition(star.position, 0.35, 0.4);
    updateInspector();
  };
  $('expedition-target').onchange = () => updateCivilization();
  $('expedition-launch').onclick = async () => {
    if (interstellarBusy) return;
    interstellarBusy = true;
    updateCivilization();
    try {
      await api('interstellar-launch', { target: $('expedition-target').value });
      $('civilization-feedback').textContent =
        'Nave-semente lançada. Avance o tempo para acompanhar a viagem.';
    } catch (error) {
      $('civilization-feedback').textContent = error.message;
    } finally {
      interstellarBusy = false;
      updateCivilization();
    }
  };
  $('civilization-save').onclick = () => $('save').onclick();
  $('help').onclick = () => $('help-dialog').showModal();
  $('open-add').onclick = () => {
    $('form-error').textContent = '';
    const addOption = document.createElement('option');
    addOption.value = '';
    addOption.textContent = 'Adicionar novo corpo';
    $('replace-select').replaceChildren(addOption);
    for (const planet of simulationSession.snapshot.bodies.filter((b) => b.kind === 'planet')) {
      const option = document.createElement('option');
      option.value = planet.id;
      option.textContent = `Substituir ${planet.name}`;
      $('replace-select').append(option);
    }
    $('replace-select').value = '';
    $('replace-field').hidden = !!navigationState.systemRoot;
    $('replace-select').disabled = !!navigationState.systemRoot;
    document
      .querySelectorAll('[data-preset]')
      .forEach(
        /** @param {HTMLElement} b */ (b) =>
          (b.hidden = !!navigationState.systemRoot && b.dataset.preset !== 'moon'),
      );
    choosePreset(navigationState.systemRoot ? 'moon' : 'planet');
    $('add-dialog').showModal();
  };
  document
    .querySelectorAll('.close-dialog')
    .forEach(
      /** @param {HTMLElement} button */ (button) =>
        (button.onclick = () => button.closest('dialog').close()),
    );
  document.querySelectorAll('dialog').forEach((dialog) =>
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) {
        const r = dialog.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
          dialog.close();
      }
    }),
  );

  return { updateCivilization, returnToCivilization, strategyAction };
}
