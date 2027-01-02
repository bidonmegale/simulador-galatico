import { DAYS_PER_JULIAN_YEAR } from '../../core/physics/units.js';
import { indexCatalog, searchCatalog } from './galaxy-catalog.js';
import { describeStar } from './galaxy-description.js';
import { canChooseDestination } from './selection.js';
import {
  getGalaxyRenderer,
  getStarCatalog,
  getLab,
} from '../../infrastructure/browser/services.js';
export function createGalaxyPanel({
  $,
  galaxyRenderer,
  galaxyDays,
  number,
  exoplanetSystem,
  galaxyState,
  simulationSession,
  selectGalaxyStar,
}) {
  function updateGalaxyInspector() {
    const star = galaxyRenderer.get(galaxyRenderer.selected);
    $('galaxy-inspector').hidden = !star;
    document.body.classList.toggle('galaxy-star-selected', !!star);
    document.body.classList.toggle('galaxy-black-hole-selected', star?.kind === 'black_hole');
    if (!star) return;
    const blackHole = star.kind === 'black_hole';
    $('galaxy-black-hole-details').hidden = !blackHole;
    let distancePc = star.distance_pc;
    if (!star.catalog) {
      const days = galaxyDays();
      const sun = galaxyRenderer.position(galaxyRenderer.get('sun'), days);
      distancePc = Math.hypot(...galaxyRenderer.position(star, days).map((v, k) => v - sun[k]));
    }
    const description = describeStar(star, distancePc, getGalaxyRenderer().PC_LY, number);
    $('centauri-enter').hidden = !star.centauriComponent;
    if (star.centauriComponent) {
      description.kind =
        'Alfa Centauri ' + star.centauriComponent + ' · Sistema triplo · ' + description.kind;
      description.note =
        'Rigil Kentaurus (A) e Toliman (B) formam o par interno. Próxima (C) tem dois planetas, b e d. ' +
        description.note;
    }
    $('galaxy-object-name').textContent = description.name;
    $('galaxy-object-kind').textContent = description.kind;
    $('galaxy-object-distance').textContent = description.distance;
    $('galaxy-object-spectrum').textContent = description.spectrum;
    $('galaxy-object-position').textContent = description.position;
    $('galaxy-object-note').textContent = description.note;
    $('galaxy-focus').textContent = description.focus;
    if (blackHole) {
      $('galaxy-black-hole-mass').textContent = number(star.mass_solar, 0) + ' massas solares';
      $('galaxy-horizon-radius').textContent =
        number(star.schwarzschild_radius_km, 0) + ' km · raio de Schwarzschild aproximado';
      $('galaxy-black-hole-source').href = star.source_url;
    }
    const sample = exoplanetSystem(star.id);
    if (sample?.components) {
      $('galaxy-object-kind').textContent =
        (sample.components.C ? 'Sistema trino' : 'Sistema duplo') + ' · ' + description.kind;
      $('galaxy-object-note').textContent = sample.note;
    }
    $('galaxy-choose-destination').hidden = !canChooseDestination(
      galaxyState.civilizationMap,
      star.id,
      simulationSession.snapshot?.system_id,
      sample?.components && !sample.planets.length ? null : sample,
    );
    const mission = simulationSession.snapshot?.interstellar?.missions.find(
      (m) => m.target === star.id,
    );
    $('galaxy-expedition-status').textContent = mission
      ? mission.status === 'outpost'
        ? 'Posto orbital da sua civilização'
        : 'Nave-semente em viagem · ' +
          number(
            Math.max(0, mission.arrival - simulationSession.snapshot.interstellar.days) /
              DAYS_PER_JULIAN_YEAR,
            1,
          ) +
          ' anos restantes'
      : '';
    $('galaxy-enter-system').hidden = !!star.centauriComponent || (star.id !== 'sun' && !sample);
    $('galaxy-enter-system').textContent = sample?.components
      ? 'Explorar ' + sample.name + ' ↗'
      : sample
        ? `Explorar ${sample.name} · ${sample.planets.length} planetas ↗`
        : 'Entrar no Sistema Solar ↗';
    $('galaxy-system-details').hidden = !sample;
    $('galaxy-system-source').textContent = sample?.components
      ? 'Fonte das órbitas ↗'
      : 'Fonte dos planetas ↗';
    $('galaxy-system-summary').textContent = sample?.components
      ? Object.values(sample.components)
          .map((star) => star.name)
          .join(' · ') +
        ' · Período A+B de ' +
        number(sample.inner_ab.period_years, 2) +
        ' anos.' +
        sample.planets.map((p) => ' ' + p.name + ' (' + number(p.period_days, 2) + ' d).').join('')
      : sample
        ? sample.planets.map((p) => `${p.name} (${number(p.period_days, 2)} d)`).join(' · ') +
          '. ' +
          sample.note +
          ' Raios ou massas ausentes são estimados. Cores, fases, planos orbitais e ambientes são ilustrativos.'
        : '';
    $('galaxy-system-source').href = sample?.source_url || '#';
    $('galaxy-research-links').replaceChildren();
    for (const [i, url] of (sample?.source_urls || []).entries()) {
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent =
        ['Coordenadas · AAVSO ↗', 'Estrela · estudo de 2020 ↗', 'Não detecção · estudo de 2025 ↗'][
          i
        ] || 'Pesquisa ↗';
      const row = document.createElement('p');
      row.append(link);
      $('galaxy-research-links').append(row);
    }
  }
  const multiplicity = $('galaxy-multiplicity');
  const spectrum = $('galaxy-spectrum');
  const count = $('galaxy-planet-count');
  const type = $('galaxy-planet-type');
  const systems = getStarCatalog().planetary_systems;
  const maxPlanets = systems.reduce((max, system) => Math.max(max, system.planets.length), 8);
  for (const minimum of [true, false]) {
    const group = document.createElement('optgroup');
    group.label = minimum ? 'No mínimo' : 'Exatamente';
    for (let amount = 1; amount <= maxPlanets; amount++) {
      const option = document.createElement('option');
      option.value = String(amount) + (minimum ? '+' : '');
      option.textContent = (minimum ? 'Pelo menos ' : 'Exatamente ') + amount;
      group.append(option);
    }
    count.append(group);
  }
  let galaxyCatalogPage = 0;
  let galaxyCatalogEntries = null;
  function buildGalaxyList() {
    $('galaxy-star-list').replaceChildren();
    galaxyCatalogEntries ??= indexCatalog(
      galaxyRenderer.catalog,
      galaxyRenderer.blackHole,
      exoplanetSystem,
      getLab()?.giant,
    );
    const filters = {
      multiplicity: multiplicity.value,
      spectrum: spectrum.value,
      count: count.value,
      type: type.value,
    };
    const active = Object.values(filters).filter(Boolean).length;
    $('galaxy-filter-title').textContent = active ? `Filtros (${active})` : 'Filtros';
    const { pages, currentPage, total, rows } = searchCatalog(
      galaxyCatalogEntries,
      $('galaxy-search').value,
      galaxyCatalogPage,
      filters,
    );
    galaxyCatalogPage = currentPage;
    for (const { star, planets } of rows) {
      const button = document.createElement('button');
      button.className = 'body-row' + (star.id === galaxyRenderer.selected ? ' active' : '');
      button.setAttribute('aria-label', 'Localizar ' + star.name);
      const dot = document.createElement('span');
      dot.className = 'body-dot';
      dot.style.background = star.color;
      const name = document.createElement('span');
      name.className = 'name';
      const triple = star.centauriComponent === 'C';
      const grouped = filters.multiplicity === 'triple';
      const displayName = triple
        ? 'Alfa Centauri'
        : grouped
          ? (exoplanetSystem(star.id)?.name ?? star.name)
          : star.name;
      name.textContent = displayName;
      if (star.centauriComponent && !grouped) {
        const component = document.createElement('small');
        component.className = 'system-badge';
        component.textContent = triple
          ? 'Sistema triplo · Próxima (C)'
          : 'Alfa Centauri ' + star.centauriComponent + ' · Triplo';
        name.append(component);
      }
      if (star.multiplicity && !star.centauriComponent && !planets.count) {
        const badge = document.createElement('small');
        badge.className = 'system-badge';
        badge.textContent =
          star.multiplicity === 'binary'
            ? 'Sistema duplo · Explorável'
            : 'Sistema trino · Explorável';
        name.append(badge);
        button.setAttribute('aria-label', 'Localizar ' + star.name + ', ' + badge.textContent);
      }
      if (planets.count) {
        const badge = document.createElement('small');
        badge.className = 'system-badge';
        badge.textContent =
          (star.multiplicity === 'binary'
            ? 'Duplo · '
            : star.multiplicity === 'triple' && (grouped || !star.centauriComponent)
              ? 'Trino · '
              : '◉ Explorável · ') +
          planets.count +
          (planets.count === 1 ? ' planeta' : ' planetas');
        name.append(badge);
        button.setAttribute(
          'aria-label',
          'Localizar ' +
            (grouped
              ? displayName + ', sistema trino'
              : triple
                ? 'Alfa Centauri, sistema triplo, Próxima'
                : star.name) +
            ', sistema explorável',
        );
      }
      const distance = document.createElement('span');
      distance.className = 'mass';
      distance.textContent =
        star.kind === 'black_hole'
          ? 'Centro galáctico'
          : number(star.distance_pc * getGalaxyRenderer().PC_LY, 1) + ' a.l.';
      button.append(dot, name, distance);
      button.onclick = () => selectGalaxyStar(star.id, true);
      $('galaxy-star-list').append(button);
    }
    $('galaxy-catalog-count').textContent =
      galaxyRenderer.catalog.length +
      ' estrelas · ' +
      (systems.length +
        (getStarCatalog().multiple_systems?.filter((system) => !system.planet_host).length ?? 0)) +
      ' sistemas extrasolares · ' +
      systems.reduce((n, s) => n + s.planets.length, 0) +
      ' planetas extrasolares · ' +
      total +
      ' resultados · página ' +
      (galaxyCatalogPage + 1) +
      '/' +
      pages;
    if (!total) {
      const empty = document.createElement('p');
      empty.textContent = 'Nenhum resultado. Altere a busca ou limpe os filtros.';
      $('galaxy-star-list').append(empty);
    }
    if (pages > 1) {
      const navigation = document.createElement('div');
      navigation.className = 'catalog-pagination';
      for (const [label, delta] of /** @type {Array<[string,number]>} */ ([
        ['← Anterior', -1],
        ['Próxima →', 1],
      ])) {
        const button = document.createElement('button');
        button.textContent = label;
        button.disabled = galaxyCatalogPage + delta < 0 || galaxyCatalogPage + delta >= pages;
        button.onclick = () => {
          galaxyCatalogPage += delta;
          buildGalaxyList();
          $('galaxy-star-list').scrollTop = 0;
        };
        navigation.append(button);
      }
      $('galaxy-star-list').append(navigation);
    }
  }
  function refreshResults() {
    galaxyCatalogPage = 0;
    buildGalaxyList();
    $('galaxy-star-list').scrollTop = 0;
  }
  $('galaxy-search').oninput = refreshResults;
  for (const control of [multiplicity, spectrum, count, type]) control.onchange = refreshResults;
  $('galaxy-clear').onclick = () => {
    for (const control of [$('galaxy-search'), multiplicity, spectrum, count, type])
      control.value = '';
    refreshResults();
  };
  return { buildGalaxyList, updateGalaxyInspector };
}
