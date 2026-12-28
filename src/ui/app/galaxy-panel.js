import { DAYS_PER_JULIAN_YEAR } from '../../core/physics/units.js';
import { indexCatalog, searchCatalog } from './galaxy-catalog.js';
import { describeStar } from './galaxy-description.js';
import { canChooseDestination } from './selection.js';
import { getGalaxyRenderer, getStarCatalog } from '../../infrastructure/browser/services.js';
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
    $('galaxy-choose-destination').hidden = !canChooseDestination(
      galaxyState.civilizationMap,
      star.id,
      simulationSession.snapshot?.system_id,
      sample,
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
    $('galaxy-enter-system').hidden = star.id !== 'sun' && !sample;
    $('galaxy-enter-system').textContent = sample
      ? `Explorar ${sample.name} · ${sample.planets.length} planetas ↗`
      : 'Entrar no Sistema Solar ↗';
    $('galaxy-system-details').hidden = !sample;
    $('galaxy-system-summary').textContent = sample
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
  let galaxyCatalogPage = 0;
  let galaxyCatalogEntries = null;
  function buildGalaxyList() {
    $('galaxy-star-list').replaceChildren();
    galaxyCatalogEntries ??= indexCatalog(
      galaxyRenderer.catalog,
      galaxyRenderer.blackHole,
      exoplanetSystem,
    );
    const { pages, currentPage, total, rows } = searchCatalog(
      galaxyCatalogEntries,
      $('galaxy-search').value,
      galaxyCatalogPage,
    );
    galaxyCatalogPage = currentPage;
    for (const { star } of rows) {
      const button = document.createElement('button');
      button.className = 'body-row' + (star.id === galaxyRenderer.selected ? ' active' : '');
      button.setAttribute('aria-label', 'Localizar ' + star.name);
      const dot = document.createElement('span');
      dot.className = 'body-dot';
      dot.style.background = star.color;
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = star.name;
      const sample = exoplanetSystem(star.id);
      if (sample || star.id === 'sun') {
        const badge = document.createElement('small');
        badge.className = 'system-badge';
        badge.textContent = '◉ Explorável' + (sample ? ' · ' + sample.planets.length : '');
        name.append(badge);
        button.setAttribute('aria-label', 'Localizar ' + star.name + ', sistema explorável');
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
    const systems = getStarCatalog().planetary_systems;
    $('galaxy-catalog-count').textContent =
      galaxyRenderer.catalog.length +
      ' estrelas · ' +
      systems.length +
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
      empty.textContent =
        'Nenhum resultado. Busque uma estrela, planeta ou designação de catálogo.';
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
  $('galaxy-search').oninput = () => {
    galaxyCatalogPage = 0;
    buildGalaxyList();
  };
  return { buildGalaxyList, updateGalaxyInspector };
}
