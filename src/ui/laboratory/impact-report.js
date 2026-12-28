import { radiansToDegrees } from '../../core/physics/units.js';
import { getPlanetRenderer } from '../../infrastructure/browser/services.js';
export function createImpactReportController({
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
  update,
}) {
  // Keep the selected contact and the open comparison stable through polling,
  // time jumps and the move between the lab and the observatory.
  let siteKey = '';
  let siteIndex = 0;
  let observing = false;
  let eraYears = 0;
  const shortValue = (v) =>
    v !== 0 && (Math.abs(v) < 0.001 || Math.abs(v) >= 10000)
      ? v.toExponential(1).replace('.', ',')
      : formatNumber(v, Math.abs(v) < 1 ? 4 : 1);
  const percent = (v) => formatNumber(v * 100, 1) + '%';
  const elapsedLabel = (d) =>
    d < 1 / 24
      ? formatNumber(d * 1440, 0) + ' min'
      : d < 1
        ? formatNumber(d * 24, 1) + ' h'
        : d < labModel.YEAR_DAYS - 1e-8
          ? formatNumber(d, 1) + ' d'
          : Math.abs(d / labModel.YEAR_DAYS - 1) < 0.05
            ? '1 ano'
            : formatNumber(d / labModel.YEAR_DAYS, d < 10 * labModel.YEAR_DAYS ? 1 : 0) + ' anos';
  function recentSites(planet) {
    return labModel.impactSites(planet).slice(-8).reverse();
  }
  function selectedSite() {
    const planet = body();
    return planet && recentSites(planet)[siteIndex];
  }
  function phaseOf(planet, site, impactState, m) {
    const environment = planet.environment;
    const ejecta = site.ejecta;
    const temp = formatNumber(m.temperature_k, 0) + ' K';
    const dust = environment.impact_dust || 0;
    const thermal = environment.impact_thermal;
    if (m.model === 'giant') {
      const mixing = impactState.age / impactState.stormDays;
      return [
        mixing < 0.25
          ? 'Mancha nas nuvens'
          : impactState.storm > 0.01
            ? 'Dispersão nas correntes'
            : 'Mancha dissipada',
        'Atmosfera a 1 bar · ' + temp + '. Sem cratera sólida.',
        'Intensidade da mancha',
        impactState.storm,
      ];
    }
    if (ejecta && ejecta.returned_kg < ejecta.fallback_kg * 0.99999)
      return [
        'Detritos em retorno',
        temp + ' · O material ejetado ainda está em voo.',
        'Retorno balístico',
        ejecta.returned_kg / ejecta.fallback_kg,
      ];
    if (thermal && m.temperature_k > 1400) {
      const molten = Math.min(1, (m.temperature_k - 1400) / 600);
      const falling = ejecta && ejecta.rain_kg > 0 && getState().time - ejecta.last_day < 0.8;
      const phase = falling
        ? 'Chuva de magma'
        : molten >= 1
          ? 'Oceano de magma'
          : 'Formação de crosta';
      return [
        phase,
        temp +
          ' · ' +
          (site.grazing
            ? 'Os dois mundos sobreviveram.'
            : m.vapor_liters > 0
              ? 'Toda a água está em fase de vapor.'
              : 'A rocha perde calor lentamente.'),
        'Fração fundida',
        molten,
      ];
    }
    if (thermal && m.temperature_k > 850)
      return [
        'Crosta incandescente',
        temp + ' · O calor retido na rocha mantém os veios ativos.',
        'Calor residual',
        Math.min(1, (m.temperature_k - 850) / 550),
      ];
    if (
      site.material === 'water' &&
      !site.planetary &&
      m.liquid_liters > 0 &&
      impactState.wave > 0.01
    ) {
      return [
        'Ondas em propagação',
        'A frente percorreu ' +
          formatNumber(impactState.distance * planet.radius, 0) +
          ' km sobre a esfera. A água preencheu a cavidade.',
        'Força das ondas',
        impactState.wave,
      ];
    }
    if (site.vapor_kg && m.impact_vapor_kg > site.vapor_kg * 0.005) {
      const cold = m.temperature_k < 273.16;
      return [
        cold ? 'Deposição de gelo' : 'Condensação do vapor',
        shortValue(m.impact_vapor_kg) +
          ' kg de vapor excedente no planeta. ' +
          (cold ? 'O vapor forma gelo.' : 'A água retorna como líquido.'),
        'Vapor local restante',
        impactState.mist,
      ];
    }
    if (site.grazing)
      return [
        'Rastro do encontro',
        'Ambos sobreviveram. O calor se dissipa ao longo da faixa de contato.',
        'Calor local',
        impactState.heat,
      ];
    if (impactState.heat > 0.015 && !site.planetary && site.material !== 'water') {
      const metal = impactState.metal > 0.5;
      const cold = impactState.ice > 0.2 && m.ice_liters > 0;
      return [
        cold ? 'Gelo sobre a cratera' : metal ? 'Metal em resfriamento' : 'Rocha em resfriamento',
        'Cratera de ' +
          shortValue(site.diameter_km) +
          ' km. ' +
          (dust > 0.02
            ? 'Poeira em suspensão · ' + percent(dust) + '.'
            : cold
              ? 'O vapor deixou depósitos de gelo.'
              : metal
                ? 'A mistura metálica retém calor por mais tempo.'
                : 'Os canais de rocha fundida estão solidificando.'),
        'Calor local',
        impactState.heat,
      ];
    }
    if (dust > 0.02)
      return [
        m.temperature_k < 273.16 ? 'Resfriamento e gelo' : 'Poeira em suspensão',
        'A poeira reduz a temperatura de equilíbrio para ' +
          formatNumber(m.equilibrium_k, 1) +
          ' K.',
        'Carga de poeira',
        dust,
      ];
    const civilization = environment.civilization;
    if (civilization.ecological_stress > 0.005 && civilization.recovery_years > 1)
      return [
        'Recuperação ambiental',
        (m.liquid_liters > 0 ? 'Há água líquida. ' : '') +
          (civilization.population >= 1
            ? 'A reconstrução depende do clima e dos sobreviventes.'
            : 'Sem população. A recuperação depende de condições favoráveis.'),
        'Estresse ecológico',
        civilization.ecological_stress,
      ];
    if (thermal?.resurfaced > 0)
      return [
        'Crosta solidificada',
        temp +
          ' · ' +
          (m.liquid_liters > 0
            ? 'A água voltou às bacias.'
            : 'As regiões refundidas conservam a marca do choque.'),
        'Superfície refundida',
        thermal.resurfaced,
      ];
    if (site.material === 'water')
      return [
        'Ondas dissipadas',
        'A água voltou a cobrir o ponto de contato.',
        'Força das ondas',
        0,
      ];
    return [
      'Cicatriz mineral',
      'A superfície preserva os depósitos em torno da cratera.',
      'Calor local',
      impactState.heat,
    ];
  }
  function changeTable(b, site, m) {
    const environment = b.environment;
    const entry = environment.experiments.findLast(
      (x) => x.type === 'impact' && x.time === site.time && x.energy_j === site.energy_j,
    );
    $('impact-comparison').hidden = !entry?.after;
    if (!entry?.after) return;
    const current = {
      ...m,
      ...environment.civilization,
      impact_dust: environment.impact_dust || 0,
    };
    /** @type {Array<[string,string,(value:number)=>string]>} */
    const rows = [['Temp. (K)', 'temperature_k', (v) => formatNumber(v, v > 999 ? 0 : 1)]];
    if (m.model !== 'giant') {
      rows.push(['Ar (bar)', 'pressure_bar', shortValue], ['Poeira', 'impact_dust', percent]);
      if (m.water_liters > 0) rows.push(['Líquido (L)', 'liquid_liters', shortValue]);
    }
    if (entry.before.population || current.population)
      rows.push(
        ['População', 'population', (v) => shortValue(Math.floor(v))],
        ['Danos', 'infrastructure_damage', percent],
      );
    if (entry.before.biosphere || current.biosphere)
      rows.push(['Biosfera', 'biosphere', percent], ['Micróbios', 'microbial_life', percent]);
    const formatted = rows.map(([label, key, format]) => [
      label,
      ...[entry.before, entry.after, current].map((x) => (x[key] == null ? '—' : format(x[key]))),
    ]);
    const changes = $('impact-changes');
    const signature = JSON.stringify(formatted);
    if (changes.dataset.key === signature) return;
    changes.dataset.key = signature;
    changes.replaceChildren(
      ...formatted.map((values) => {
        const tr = document.createElement('tr');
        values.forEach((value, i) => {
          const cell = document.createElement(i ? 'td' : 'th');
          if (!i) cell.scope = 'row';
          cell.textContent = value;
          tr.append(cell);
        });
        return tr;
      }),
    );
  }
  function impactInventory(b, site, state, m) {
    const items = [];
    const budget = site.ejecta;
    const point = getPlanetRenderer().surfaceCoordinates(b, site.normal, site.time);
    const angle = radiansToDegrees(Math.asin(Math.min(1, Math.hypot(...(site.downrange || [])))));
    $('impact-location').textContent =
      formatNumber(point.latitude, 2) +
      '° lat · ' +
      formatNumber(point.longitude, 2) +
      '° lon' +
      (site.speed_kms != null ? ' · ' + formatNumber(site.speed_kms, 1) + ' km/s' : '') +
      (site.downrange ? ' · ' + formatNumber(angle, 1) + '° da normal' : '');
    items.push(
      (site.grazing ? 'Energia neste mundo' : 'Energia') + ' · ' + shortValue(site.energy_j) + ' J',
    );
    if (site.material !== 'gas')
      items.push(
        (site.material === 'water' && !site.planetary
          ? 'Cavidade'
          : site.grazing
            ? 'Faixa'
            : site.planetary
              ? 'Bacia'
              : 'Cratera') +
          ' · ' +
          shortValue(site.diameter_km) +
          ' km',
      );
    if (site.composition)
      items.push(
        formatNumber(site.composition.water) +
          '% gelo · ' +
          formatNumber(site.composition.rock) +
          '% rocha · ' +
          formatNumber(site.composition.metal) +
          '% metal',
      );
    if (site.water_kg) items.push('Água entregue · ' + shortValue(site.water_kg) + ' kg');
    if (site.vapor_kg) items.push('Vapor extra no contato · ' + shortValue(site.vapor_kg) + ' kg');
    if (m.water_liters > 0) items.push('Água agora · ' + m.phase);
    if (budget) {
      const mass = budget.fallback_kg + budget.orbit_kg + budget.escape_kg;
      const share = (amount) => percent(amount / Math.max(mass, 1e-30));
      items.push(
        'Massa ejetada · ' + shortValue(mass) + ' kg',
        'Retorno balístico · ' + share(budget.returned_kg) + ' de ' + share(budget.fallback_kg),
        'Chuva do disco · ' + share(budget.rain_kg),
        'Escape · ' + share(budget.escape_kg),
        'Calor de reentrada · ' + shortValue(budget.heat_j) + ' J',
      );
      const fragments = state.bodies.filter((body) => body.debris?.batch === budget.batch);
      const moon = state.bodies.find((body) => body.impact_origin?.batch === budget.batch);
      if (fragments.length) items.push('Disco · ' + fragments.length + ' pacotes em órbita');
      if (moon) items.push(moon.name + ' · ' + formatNumber(moon.radius, 1) + ' km de raio');
    }
    const inventory = $('impact-inventory');
    const key = items.join('|');
    if (inventory.dataset.key !== key) {
      inventory.dataset.key = key;
      inventory.replaceChildren(
        ...items.map((item) => {
          const paragraph = document.createElement('p');
          paragraph.textContent = item;
          return paragraph;
        }),
      );
    }
  }
  function updateImpact(planet, state, m) {
    const sites = planet?.environment && m?.supported && !m.pending ? recentSites(planet) : [];
    report.hidden = !sites.length;
    if (!sites.length) {
      siteKey = '';
      return;
    }
    const key = JSON.stringify([planet.id, sites.map((s) => s.event_id || s.time)]);
    const picker = $('impact-site');
    if (siteKey !== key) {
      siteKey = key;
      siteIndex = 0;
      overview.scrollTop = 0;
      picker.hidden = sites.length < 2;
      picker.replaceChildren(
        ...sites.map((site, i) => {
          const option = document.createElement('option');
          option.value = String(i);
          option.textContent =
            (i ? 'Anterior ' + i : 'Mais recente') + ' · ' + (site.source || 'Impacto');
          return option;
        }),
      );
      picker.value = '0';
      $('impact-notice').textContent = '';
    }
    const site = sites[siteIndex];
    const impactState = labModel.impactState(planet, site, state.time);
    const [phase, description, indicator, measure] = phaseOf(planet, site, impactState, m);
    const material = {
      water: 'oceano',
      ice: 'gelo',
      rock: 'rocha',
      gas: 'atmosfera',
      mixed: 'solo misto',
      metal: 'metal',
    }[site.material];
    report.dataset.medium = site.material || 'rock';
    $('impact-elapsed').textContent = elapsedLabel(impactState.age);
    $('impact-source').textContent = [site.source || 'Impacto', site.grazing ? 'rasante' : material]
      .filter(Boolean)
      .join(' · ');
    $('impact-phase').textContent = phase;
    $('impact-outcome').textContent = description;
    $('impact-indicator').textContent = indicator;
    $('impact-measure').textContent = percent(measure);
    $('impact-meter').value = measure;
    $('impact-focus').hidden = !observeSite;
    $('impact-focus').textContent = observing ? 'Reenquadrar local' : 'Ampliar local';
    $('impact-play').textContent = state.paused ? '▶ Retomar' : 'Ⅱ Pausar';
    eraYears =
      planet.environment.impact_thermal && m.temperature_k > 500
        ? Math.min(1e7, Math.max(2, Math.round(m.tau_days / (2 * labModel.YEAR_DAYS))))
        : 0;
    $('impact-era').hidden = !eraYears;
    $('impact-era').textContent = eraYears
      ? '+ ' + formatNumber(eraYears, 0) + ' anos · resfriamento'
      : '';
    $('impact-undo').hidden =
      labSession.undo.at(-1)?.target !== planet.id || !labSession.undo.at(-1)?.impactStep;
    for (const id of ['play', 'hour', 'day', 'month', 'year', 'era', 'site', 'focus', 'undo'])
      $('impact-' + id).disabled = labSession.busy || labSession.timeJumpBusy || labSession.picking;
    if ($('impact-details').open) {
      changeTable(planet, site, m);
      impactInventory(planet, site, state, m);
    }
  }
  function leaveImpact() {
    if (!observing) return;
    observing = false;
    reportSlot.append(report);
    $('surface-dialog').classList.toggle('observing-impact', false);
    $('impact-focus').textContent = 'Ampliar local';
  }
  function focusImpact() {
    const planet = body();
    const site = selectedSite();
    if (!planet || !site || !observeSite) return;
    const dialog = $('surface-dialog');
    observeSite(planet, site);
    if (!dialog.open) return;
    observing = true;
    dialog.classList.toggle('observing-impact', true);
    dialog.append(report);
    $('impact-focus').textContent = 'Reenquadrar local';
  }
  $('impact-focus').onclick = focusImpact;
  $('impact-site').onchange = () => {
    siteIndex = Number($('impact-site').value) || 0;
    update();
    if (observing) focusImpact();
  };
  $('impact-details').addEventListener('toggle', update);
  $('surface-dialog').addEventListener('close', () => {
    if (!$('surface-dialog').open) leaveImpact();
  });
  $('impact-play').onclick = () =>
    api('control', { paused: !getState().paused }).catch(
      (error) => ($('impact-notice').textContent = error.message),
    );
  async function stepImpact(days, years) {
    if (labSession.busy || labSession.picking || labSession.timeJumpBusy || !body()) return;
    const notice = $('impact-notice');
    const id = labSession.target;
    labSession.busy = true;
    notice.textContent = 'Calculando…';
    update();
    try {
      const snapshot = await api('state');
      const result = years
        ? await api('time-jump', { years })
        : await api('lab-step', { days }, { skipPresentation: true });
      labSession.undo.push({
        snapshot,
        label: 'avançar pós-impacto',
        target: id,
        impactStep: true,
      });
      labSession.undo = labSession.undo.slice(-8);
      if (observing && selectedSite()?.material === 'water') focusImpact();
      notice.textContent =
        'Sistema avançou ' + elapsedLabel((result || getState()).time - snapshot.time) + '.';
    } catch (error) {
      notice.textContent = error.message;
    } finally {
      labSession.busy = false;
      update();
    }
  }
  $('impact-hour').onclick = () => stepImpact(1 / 24);
  $('impact-day').onclick = () => stepImpact(1);
  $('impact-month').onclick = () => stepImpact(30);
  $('impact-year').onclick = () => stepImpact(0, 1);
  $('impact-era').onclick = () => eraYears && stepImpact(0, eraYears);
  $('impact-undo').onclick = async () => {
    if (!labSession.undo.at(-1)?.impactStep) return;
    await $('lab-undo').onclick();
    $('impact-notice').textContent = '';
    if (observing && selectedSite()?.material === 'water') focusImpact();
  };

  return { updateImpact, leaveImpact };
}
