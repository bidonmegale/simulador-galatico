import { companionDirection, companionView, planetaryViews } from './stellar-views.js';
import { isCentauri } from './centauri.js';
import { currentStarLabel } from './donor-description.js';
import { auPerDayToKmPerSecond } from '../../core/physics/units.js';
import { stellarSystem, orbitalReference } from '../../domain/stars/stellar-pair.js';
import { componentLabel } from './binary-view.js';
export function createNavigationController({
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
  home,
  selectGalaxyStar,
}) {
  function normalizeSearch(value) {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('pt-BR')
      .trim();
  }
  function buildList() {
    $('body-list').replaceChildren();
    const query = normalizeSearch($('body-search').value);
    const bodies = query
      ? (simulationSession.snapshot?.bodies || []).filter((b) =>
          normalizeSearch(b.name).includes(query),
        )
      : viewBodies();
    $('body-search-status').hidden = !query;
    $('body-search-status').textContent = query
      ? bodies.length
        ? number(bodies.length, 0) +
          ' ' +
          (bodies.length === 1 ? 'resultado' : 'resultados') +
          ' em todo o sistema estelar'
        : 'Nenhum corpo encontrado. Tente outro nome ou limpe a busca.'
      : '';
    for (const b of bodies) {
      const row = document.createElement('button');
      row.className = 'body-row' + (b.id === navigationState.selected ? ' active' : '');
      row.setAttribute('aria-label', `Selecionar ${b.name}`);
      const dot = document.createElement('span');
      dot.className = 'body-dot';
      dot.style.background = b.color;
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = b.name;
      if (query) {
        const parent = simulationSession.snapshot.bodies.find((body) => body.id === b.parent);
        const detail = document.createElement('small');
        detail.className = 'body-search-context';
        detail.textContent = parent ? 'Lua de ' + parent.name : kinds[b.kind] || 'Corpo celeste';
        name.append(detail);
        row.setAttribute('aria-label', 'Selecionar ' + b.name + ', ' + detail.textContent);
      }
      const mass = document.createElement('span');
      mass.className = 'mass';
      mass.textContent = b.mass_unknown ? '—' : compact(b.mass / EARTH);
      row.append(dot, name, mass);
      row.onclick = () => selectBody(b.id);
      $('body-list').append(row);
    }
  }
  function sceneOrigin(snapshot = simulationSession.snapshot) {
    const sun = snapshot?.bodies.find((b) => b.id === 'sun');
    if (sun) return sun.position;
    const frame = snapshot?.reference_frame;
    return frame
      ? frame.position.map((p, k) => p + frame.velocity[k] * (snapshot.time - frame.time))
      : [0, 0, 0];
  }
  function viewBodies() {
    if (!simulationSession.snapshot) return [];
    if (!navigationState.systemRoot)
      return simulationSession.snapshot.bodies.filter((b) => !b.parent || b.impact_origin?.birth_a);
    const root = simulationSession.snapshot.bodies.find((b) => b.id === navigationState.systemRoot);
    const departing = new Set(
      (simulationSession.snapshot.events || [])
        .filter((e) => e.survivor === navigationState.systemRoot && e.second_survivor)
        .map((e) => e.second_survivor),
    );
    return simulationSession.snapshot.bodies.filter(
      (b) =>
        b.id === navigationState.systemRoot ||
        b.parent === navigationState.systemRoot ||
        (root &&
          departing.has(b.id) &&
          Math.hypot(...b.position.map((x, k) => x - root.position[k])) <
            2 * navigationState.distance),
    );
  }
  function updateSystemNavigation() {
    const root = simulationSession.snapshot?.bodies.find(
      (b) => b.id === navigationState.systemRoot,
    );
    $('system-nav').hidden = false;
    $('fit-moons').hidden = !root;
    const triple =
      isCentauri(simulationSession.snapshot) ||
      exoplanetSystem(simulationSession.snapshot.system_id)?.planet_host === 'C';
    const selector = $('stellar-view');
    const system = stellarSystem(simulationSession.snapshot.bodies);
    const views = planetaryViews(system, simulationSession.snapshot.bodies);
    selector.hidden = !!root || !system || (!views.size && system.stars.length < 3);
    if (!selector.hidden) {
      const options = [['all', 'Visão geral']];
      if (system.stars.length > 2) options.push(['pair', 'Par A + B']);
      for (const { host, planets } of views.values())
        options.push([
          host.id,
          host.name + ' · ' + planets.length + (planets.length === 1 ? ' planeta' : ' planetas'),
        ]);
      const key = JSON.stringify(options);
      if (key !== selector.dataset.options) {
        selector.dataset.options = key;
        selector.replaceChildren(
          ...options.map(([value, label]) => {
            const option = document.createElement('option');
            option.value = value;
            option.textContent = label;
            return option;
          }),
        );
      }
      if (!options.some(([value]) => value === navigationState.stellarView))
        navigationState.stellarView = 'all';
      selector.value = navigationState.stellarView;
    }
    $('scene-title').hidden = true;
    $('system-title').textContent = root
      ? root.name === 'Terra'
        ? 'Sistema da Terra'
        : `Sistema de ${root.name}`
      : currentSystemName()
        ? `Sistema de ${currentSystemName()}`
        : simulationSession.snapshot.bodies.some((b) => b.id === 'sun')
          ? 'Sistema Solar'
          : 'Cenário sem Sol';
    const multiple = exoplanetSystem(simulationSession.snapshot.system_id)?.components;
    $('scene-subtitle').textContent = multiple
      ? (multiple.C ? 'Sistema trino' : 'Sistema duplo') + ' · Órbitas estelares'
      : currentSystemName()
        ? 'Exoplanetas reais · aparência e ambiente ilustrativos'
        : simulationSession.snapshot.bodies.some((b) => b.id === 'sun')
          ? 'Um sistema. Infinitas possibilidades.'
          : 'Sem Sol · gravidade apenas dos corpos restantes';
    $('back-solar').textContent = !root
      ? '← Galáxia'
      : currentSystemName()
        ? `← ${currentSystemName()}`
        : simulationSession.snapshot.bodies.some((b) => b.id === 'sun')
          ? '← Sistema Solar'
          : '← Visão geral';
    $('count').textContent = root
      ? `${viewBodies().length} corpos`
      : `${simulationSession.snapshot.bodies.length} corpos`;
    $('open-add').textContent = root ? '＋ Adicionar lua' : '＋ Adicionar corpo';
    if (!root) {
      $('system-name').textContent = currentSystemName()
        ? `Sistema de ${currentSystemName()}`
        : simulationSession.snapshot.bodies.some((b) => b.id === 'sun')
          ? 'Sistema Solar'
          : 'Cenário sem Sol';
      $('system-description').textContent = triple
        ? 'Sistema triplo · gravidade mútua'
        : simulationSession.snapshot.bodies.filter((b) => b.kind === 'planet').length +
          ' planetas · explorar sistema';
    }
    if (root) {
      const moons = viewBodies().filter((b) => b.parent === root.id).length;
      $('system-name').textContent =
        root.name === 'Terra' ? 'Sistema da Terra' : `Sistema de ${root.name}`;
      $('system-description').textContent =
        moons === 0
          ? 'Sem luas · adicione a primeira'
          : `${moons} ${moons === 1 ? 'satélite natural' : 'satélites naturais'}`;
    }
  }
  function systemDistance(root, all = false) {
    const distances = simulationSession.snapshot.bodies
      .filter(
        (b) => b.parent === root.id && (all || !b.catalog || b.kepler?.a * AU < root.radius * 100),
      )
      .map((b) => Math.hypot(...b.position.map((v, k) => v - root.position[k])));
    return (
      Math.max(0.0004, (root.radius / AU) * 90, ...distances.map((r) => r * 4.2)) *
      (sceneState.width < 760 ? 1.2 : 1)
    );
  }
  function navigationSpeed(speed) {
    clearTimeout(simulationSession.speedTimer);
    if (simulationSession.snapshot)
      api('control', { speed }).catch((error) => toast(error.message));
  }
  function beginCameraTransition(target, toYaw, toPitch) {
    const angle = Math.atan2(
      Math.sin(toYaw - navigationState.yaw),
      Math.cos(toYaw - navigationState.yaw),
    );
    navigationState.cameraTransition = {
      started: performance.now(),
      distance: Math.max(0.0001, navigationState.distance),
      offset: camera.center.map((v, k) => v - target[k]),
      yaw: navigationState.yaw,
      pitch: navigationState.pitch,
      angle,
      toPitch,
    };
    if (reducedEffects) {
      camera.center = [...target];
      navigationState.distance = navigationState.targetDistance;
      navigationState.yaw += angle;
      navigationState.pitch = toPitch;
      navigationState.cameraTransition = null;
    }
  }
  function enterSystem(id) {
    if (navigationState.viewMode === 'galaxy') return;
    const root = simulationSession.snapshot.bodies.find((b) => b.id === id);
    if (!root) return;
    if (navigationState.systemRoot !== id) navigationSpeed(2);
    $('body-search').value = '';
    navigationState.systemRoot = id;
    navigationState.selected = id;
    navigationState.following = false;
    navigationState.targetDistance = systemDistance(root);
    // Follow the moving reference frame exactly at lunar scale.
    const group = stellarSystem(simulationSession.snapshot.bodies);
    const direction = group && companionDirection(group, root);
    if (direction) {
      const view = companionView(direction);
      navigationState.roll = view.roll;
      beginCameraTransition(root.position, view.yaw, view.pitch);
    } else beginCameraTransition(root.position, 0.35, 0.7);
    sceneState.trails.clear();
    sceneState.lastTrail = -Infinity;
    sceneState.orbitStamp = -Infinity;
    updateSystemNavigation();
    buildList();
    updateInspector();
  }
  function showBodies(open) {
    document.body.classList.toggle('bodies-open', open);
    $('toggle-bodies').setAttribute('aria-expanded', String(open));
  }
  $('toggle-bodies').onclick = () =>
    showBodies($('toggle-bodies').getAttribute('aria-expanded') !== 'true');
  function selectBody(id) {
    showBodies(false);
    if (navigationState.viewMode === 'galaxy') {
      selectGalaxyStar(id);
      return;
    }
    const body = simulationSession.snapshot.bodies.find((b) => b.id === id);
    if (!body) return;
    if (body.kind === 'planet' && navigationState.systemRoot !== id) {
      enterSystem(id);
      return;
    }
    if (body.parent && body.parent !== navigationState.systemRoot) enterSystem(body.parent);
    else if (
      navigationState.systemRoot &&
      body.id !== navigationState.systemRoot &&
      body.parent !== navigationState.systemRoot
    ) {
      home();
    }
    navigationState.selected = id;
    navigationState.following = false;
    buildList();
    updateSystemNavigation();
    updateInspector();
  }
  function updateInspector() {
    const b = simulationSession.snapshot?.bodies.find((b) => b.id === navigationState.selected);
    $('inspector').hidden = !b;
    if (!b) return;
    const group = stellarSystem(simulationSession.snapshot.bodies);
    const sun =
      simulationSession.snapshot.bodies.find((x) => x.id === b.parent) ||
      (group && !group.stars.includes(b) ? orbitalReference(group, b) : null) ||
      simulationSession.snapshot.bodies.find((x) => x.id === 'sun');
    const system = b.id === 'sun' || b.binary_companion ? group : null;
    const origin = system?.center.position || sun?.position || sceneOrigin();
    const velocity = system?.center.velocity ||
      sun?.velocity ||
      simulationSession.snapshot.reference_frame?.velocity || [0, 0, 0];
    const radius = Math.hypot(...b.position.map((v, k) => v - origin[k]));
    const speed = auPerDayToKmPerSecond(Math.hypot(...b.velocity.map((v, k) => v - velocity[k])));
    $('object-name').textContent = b.name;
    $('object-kind').textContent = b.catalog
      ? 'Lua · órbita kepleriana de catálogo'
      : kinds[b.kind] || 'Corpo celeste';
    if (b.impact_origin?.birth_a)
      $('object-kind').textContent =
        'Lua de impacto · formação no dia ' + number(b.impact_origin.formed, 2);
    if (system)
      $('object-kind').textContent = b.binary_companion
        ? (b.brown_dwarf ? 'Anã marrom' : kinds[b.kind]) +
          ' ' +
          componentLabel(system.stars.indexOf(b)) +
          ' · Companheira'
        : kinds[b.kind] + ' A · Primária';
    else if (b.kind === 'star')
      $('object-kind').textContent = 'Estrela · ' + currentStarLabel(b, simulationSession.snapshot);
    $('object-dot').style.background = b.color;
    const values = [
      [
        'Massa',
        system
          ? compact(b.mass) + ' M☉'
          : b.mass_unknown
            ? 'Não catalogada'
            : `${compact(b.mass / EARTH)} Terras`,
      ],
      ['Raio físico', b.radius_unknown ? 'Não catalogado' : `${number(b.radius, 1)} km`],
      [
        system
          ? 'Distância ao baricentro'
          : b.parent
            ? 'Distância ao planeta'
            : sun
              ? sun.name
                ? `Distância a ${sun.name}`
                : 'Distância ao baricentro'
              : 'Distância à origem',
        b.parent ? `${number(radius * AU, 0)} km` : `${number(radius, 3)} UA`,
      ],
      ['Velocidade relativa', `${number(speed, 2)} km/s`],
    ];
    $('object-data').replaceChildren(
      ...values.map(([label, value]) => {
        const row = document.createElement('div');
        const dt = document.createElement('dt');
        const dd = document.createElement('dd');
        dt.textContent = label;
        dd.textContent = value;
        row.append(dt, dd);
        return row;
      }),
    );
    $('open-system').hidden = !(b.kind === 'planet' && !navigationState.systemRoot);
    $('open-system').textContent = `◉ Explorar sistema de ${b.name}`;
    $('remove').hidden = false;
    $('remove').textContent =
      b.id === 'sun' && b.kind === 'star' && !currentSystemName()
        ? '☀ Remover o Sol'
        : b.kind === 'star'
          ? '☀ Remover estrela'
          : 'Remover corpo';
    const sample = exoplanetSystem(simulationSession.snapshot.system_id);
    const record = sample?.planets.find((p) => p.name === b.name);
    if (record) {
      const row = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = 'Dados de referência';
      dd.textContent =
        `Período: ${number(record.period_days, 3)} dias · massa ${record.mass_kind === 'minimum' ? 'mínima' : record.mass_kind === 'estimated' ? 'estimada' : 'medida'} · raio ${record.radius_kind === 'estimated' ? 'estimado' : 'medido'}. Cores, superfície e ambiente ilustrativos.` +
        (record.note ? ' ' + record.note : '');
      row.append(dt, dd);
      $('object-data').append(row);
    }
    $('explore-planets').hidden =
      !system || !planetaryViews(system, simulationSession.snapshot.bodies).has(b.id);
    const labButton = $('explore-close');
    labButton.textContent =
      b.id === 'sun' || system || b.kind === 'star'
        ? '☀ Laboratório Estelar'
        : '⊕ Laboratório Planetário';
    labButton.hidden = !system && b.id !== 'sun' && !['planet', 'moon'].includes(b.kind);
    $('follow').textContent = navigationState.following
      ? '◎ Acompanhando · parar'
      : '◎ Acompanhar corpo';
  }

  // Perspective projection of actual XYZ coordinates; scene scale never changes the physics.

  return {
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
  };
}
