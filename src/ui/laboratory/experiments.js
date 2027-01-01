export function createExperimentsController({
  labSession,
  $,
  labModel,
  scene,
  stage,
  sidebar,
  panels,
  selectPage,
  formatNumber,
  body,
  experiment,
}) {
  const sphereHints = {
    water:
      'A água chega a 20 °C. Temperatura e pressão determinam quanto permanece líquido, congela ou vira vapor.',
    co2: 'O CO₂ aumenta a pressão e reforça o efeito estufa. Avance o tempo para acompanhar o aquecimento.',
    oxygen:
      'O O₂ aumenta a pressão e enriquece o ar em oxigênio. Confira a resposta dos colonos na aba Vida.',
    nitrogen:
      'O N₂ aumenta a pressão seca. A porcentagem de O₂ cai por diluição, mas sua pressão parcial permanece igual na entrega.',
  };
  // Densidades de referência em kg/m³: água líquida e gases ideais a 20 °C e 1 bar.
  const sphereDensity = { water: 1000, co2: 1.806, oxygen: 1.313, nitrogen: 1.149 };

  function syncSphereDose() {
    const planet = body();
    if (!planet?.environment) return;
    const material = $('lab-sphere-material').value;
    const kgPerMeter = 4 * Math.PI * (planet.radius * 1000) ** 2 * sphereDensity[material];
    const layer = $('lab-sphere-layer');
    const mass = $('lab-sphere-mass');
    layer.dataset.kgPerMeter = String(kgPerMeter);
    const field = labSession.doseByLayer ? mass : layer;
    const value = labSession.doseByLayer
      ? Number(layer.value) * kgPerMeter
      : Number(mass.value) / kgPerMeter;
    field.value = Number.isFinite(value) && value > 0 ? Number(value.toPrecision(12)) : '';
    spherePreview();
  }
  function spherePreview() {
    const planet = body();
    if (!planet?.environment || planet.environment.model === 'giant') return;
    const water = $('lab-sphere-material').value === 'water';
    const mass = Number($('lab-sphere-mass').value);
    const env = planet.environment;
    $('sphere-dose-small').textContent = water ? 'Camada de 1 cm' : '+0,01 bar';
    $('sphere-dose-large').textContent = water ? 'Camada de 1 m' : '+0,1 bar';
    const output = $('sphere-dose-preview');
    if (!Number.isFinite(mass) || mass < 1 || mass > 1e30) {
      output.textContent = 'Informe uma massa de 1 a 10³⁰ kg.';
      return;
    }
    const fmt = (v) =>
      v.toLocaleString('pt-BR', {
        maximumSignificantDigits: 4,
        notation: v >= 1e8 || (v > 0 && v < 0.001) ? 'scientific' : 'standard',
      });
    const delta = water ? 0 : mass * labModel.gasBarPerKg(planet);
    const pressure = env.dry_pressure_bar + delta;
    const layer = mass / (1000 * 4 * Math.PI * (planet.radius * 1000) ** 2);
    output.textContent = water
      ? `Entrega de ${fmt(mass / 1e12)} km³ de água. Distribuída por toda a superfície de ${planet.name}, equivale a uma camada de ${fmt(layer)} m antes das mudanças de fase.`
      : `Pressão seca em ${planet.name}: ${fmt(env.dry_pressure_bar)} → ${fmt(pressure)} bar (acréscimo de ${fmt(delta)} bar).`;
    if ($('lab-sphere-material').value === 'co2' && env.temperature_k < 304.13)
      output.textContent = `Se todo o CO₂ ficar no ar, haverá um acréscimo de ${fmt(delta)} bar. A temperatura da superfície determina quanto permanece no ar.`;
    if (
      mass + (water ? env.added_water_liters : 0) > env.base_mass_kg * 0.01 ||
      (!water && pressure + (env.condensed_co2_bar || 0) > 200)
    )
      output.textContent += ' Essa dose excede o limite do modelo.';
  }
  function sphereHint() {
    $('lab-sphere-hint').textContent =
      sphereHints[$('lab-sphere-material').value] +
      ($('lab-sphere-material').value === 'water'
        ? ''
        : ' A espessura equivale ao volume do gás a 20 °C e 1 bar distribuído por toda a superfície.');
    syncSphereDose();
  }
  function setSphereDose(large) {
    const planet = body();
    if (!planet?.environment) return;
    const water = $('lab-sphere-material').value === 'water';
    labSession.doseByLayer = water;
    if (water) $('lab-sphere-layer').value = large ? 1 : 0.01;
    else
      $('lab-sphere-mass').value = Number(
        ((large ? 0.1 : 0.01) / labModel.gasBarPerKg(planet)).toPrecision(10),
      );
    syncSphereDose();
  }
  $('sphere-dose-small').onclick = () => setSphereDose(false);
  $('sphere-dose-large').onclick = () => setSphereDose(true);
  $('lab-sphere-mass').oninput = () => {
    labSession.doseByLayer = false;
    syncSphereDose();
  };
  $('lab-sphere-layer').oninput = () => {
    labSession.doseByLayer = true;
    syncSphereDose();
  };
  $('lab-sphere-action').addEventListener('toggle', spherePreview);
  $('lab-sphere-material').onchange = sphereHint;
  const metrics = scene.querySelector('.lab-metrics');
  metrics.classList.add?.('lab-telemetry');
  stage.append(metrics, $('lab-status'));
  const life = $('lab-game-panel');
  panels.life.append(life);
  const civilizationPanel = $('civilization-panel');
  panels.space.append(civilizationPanel);
  civilizationPanel.hidden = false;
  const spaceSummary = $('lab-space-summary');
  const planetaryCards = $('civilization-projects-planetary');
  const stellarCards = $('civilization-projects-stellar');
  let spaceSignature = '';
  function updateSpace(planet, state) {
    const civilization = planet && labModel.gameEnsure(planet);
    const projects = civilization ? labModel.spaceStatus(planet, state) : [];
    const signature = JSON.stringify([
      planet?.id,
      civilization?.space.active,
      labSession.busy,
      projects.map((p) => [p.reason, Math.floor(p.progress * 1000)]),
    ]);
    spaceSummary.textContent = civilization
      ? `${planet.name} · ${formatNumber(civilization.space.industry, 0)} pontos industriais · ${formatNumber(civilization.space.health * 100, 0)}% de conservação · ${labModel.spacePower(planet, state).toExponential(2)} W no espaço`
      : 'Projetos locais indisponíveis neste mundo.';
    $('civilization-project-hint').hidden = !civilization;
    if (signature === spaceSignature) return;
    spaceSignature = signature;
    planetaryCards.replaceChildren();
    stellarCards.replaceChildren();
    for (const p of projects) {
      const card = document.createElement('article');
      card.className = 'space-project';
      const title = document.createElement('strong');
      title.textContent = p.name;
      const desc = document.createElement('p');
      desc.textContent = p.description;
      const details = document.createElement('small');
      details.textContent = `K ≥ ${p.k} · ${formatNumber(p.cost, 0)} pontos · ≥ ${formatNumber(p.years, 0)} anos`;
      const progress = document.createElement('progress');
      progress.max = 1;
      progress.value = p.progress;
      progress.setAttribute('aria-label', p.name);
      const status = document.createElement('span');
      status.textContent = `${formatNumber(p.progress * 100, 1)}% · ${p.reason || 'Pronto para construir'}`;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary';
      const active = civilization.space.active === p.id;
      button.textContent = active
        ? 'Pausar construção'
        : p.progress >= 1
          ? 'Em operação'
          : p.progress > 0
            ? 'Retomar obra'
            : 'Construir';
      button.disabled = labSession.busy || (!active && !p.available);
      button.onclick = () =>
        experiment(
          { action: 'space_project', project: active ? 'pause' : p.id },
          'projeto espacial',
        );
      card.append(title, desc, details, progress, status, button);
      (p.id === 'satellites' || p.id === 'orbital' ? planetaryCards : stellarCards).append(card);
    }
  }

  const hud = document.createElement('div');
  hud.className = 'lab-scene-controls';
  hud.append(
    scene.querySelector('.lab-calendar'),
    scene.querySelector('.lab-time'),
    scene.querySelector('.lab-view-controls'),
    scene.querySelector('.impact-cinema-controls'),
    $('lab-globe-hint'),
  );
  scene.append(hud);
  // Keep errors and undo visible regardless of the active workspace.
  sidebar.append($('lab-unsupported'), $('lab-error'), $('lab-undo'));
  scene.querySelector('.lab-grid').hidden = true;
  selectPage('');
  const actions = sidebar.querySelectorAll('.lab-action');
  for (const action of actions) {
    action.open = false;
    action.addEventListener('toggle', () => {
      if (action.open) for (const other of actions) if (other !== action) other.open = false;
    });
  }

  return { sphereHint, spherePreview, updateSpace };
}
