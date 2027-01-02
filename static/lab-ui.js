// Gerado por build_offline.cjs a partir de src/infrastructure/browser/lab-ui.js
(function () {
  'use strict';

  // These scripts are loaded in stages. Resolve them on demand so late assets
  // and optional services work in the offline launcher and isolated render tests.
  const getLab = () => window.OrbitaLab;
  const getPlanetRenderer = () => window.OrbitaPlanetRenderer;
  const createGlobeControls = (canvas, options) =>
    new window.OrbitaPlanetRenderer.GlobeControls(canvas, options);

  // Each instance owns its mutable state. Controllers receive only the groups they use.
  function createLabState() {
    return {
      labSession: {
        target: null,
        stellar: false,
        undo: [],
        busy: false,
        timeJumpBusy: false,
        lastFormTarget: null,
        meteorReturnSpeed: null,
        picking: false,
        pickWasPlaying: false,
        aim: { latitude: 0, longitude: 0 },
        cinemaSuppressed: false,
        cinemaProjectile: null,
        factorsKey: '',
        launchSequence: 0,
        dismissed: null,
        proximityOpened: false,
        doseByLayer: false,
      },
      previewState: {
        previewYaw: 0.7,
        previewPitch: 0.35,
        previewRoll: 0,
        previewZoom: 1,
        previewKey: '',
        previewView: null,
        lastPreviewNow: 0,
      },
    };
  }

  // Orbital state uses AU, days and solar masses. Body radii stay in km.
  // See docs/tecnica/unidades.md for reference values and compatibility rounding.
  const KM_PER_AU = 149597870.7;

  /** @param {number} degrees */
  function degreesToRadians(degrees) {
    return (degrees * Math.PI) / 180;
  }

  /** @param {number} radians */
  function radiansToDegrees(radians) {
    return (radians * 180) / Math.PI;
  }

  function createCollisionControlsController({
    renderer,
    labSession,
    getState,
    api,
    showCollision,
    $,
    body,
    update,
  }) {
    for (const [id, key, scale] of /** @type {Array<[string,string,number]>} */ ([
      ['tide-rigidity', 'rigidity', 1],
      ['tide-stretch', 'maxStretch', 100],
      ['tide-start', 'startRadii', 1],
    ])) {
      const input = $(id);
      input.onchange = async () => {
        try {
          if (input.value !== '' && input.validity.valid)
            await api('tides', { [key]: input.valueAsNumber / scale });
        } catch (error) {
          $('lab-error').textContent = error.message;
        }
        input.value = String(renderer.tideSettings[key] * scale);
      };
    }
    let collisionKey = '';
    function updateCollision() {
      const planet = body();
      const valid = planet?.kind === 'planet' && planet.mass > 0;
      const sources = valid
        ? getState().bodies.filter(
            (x) =>
              x.id !== planet.id &&
              ['planet', 'moon', 'asteroid', 'comet'].includes(x.kind) &&
              x.mass > 0 &&
              x.mass <= planet.mass &&
              !x.debris &&
              !x.stream,
          )
        : [];
      const key = JSON.stringify([planet?.id, sources.map((x) => [x.id, x.name])]);
      if (key !== collisionKey) {
        collisionKey = key;
        const select = $('collision-source');
        const previous = select.value;
        select.replaceChildren();
        for (const source of sources) {
          const option = document.createElement('option');
          option.value = source.id;
          option.textContent = source.name;
          select.append(option);
        }
        if (sources.some((x) => x.id === previous)) select.value = previous;
        else if (planet?.name === 'Terra' && sources.some((x) => x.name === 'Lua'))
          select.value = sources.find((x) => x.name === 'Lua').id;
        $('collision-feedback').textContent = valid
          ? sources.length
            ? ''
            : 'Nenhum corpo com massa compatível disponível.'
          : 'Selecione um planeta para este experimento.';
      }
      const disk = planet?.impact_disk?.filter((p) => p.lunar);
      const packet = disk?.at(-1);
      const moon = sources.findLast((x) => x.parent === planet.id && x.impact_origin?.birth_a);
      let phase = '';
      if (packet) {
        const age = getState().time - packet.born;
        phase =
          age < packet.period
            ? '1 · Espiral de ejeção'
            : age < packet.settle * 0.5
              ? '2 · Disco de rocha e vapor'
              : age < packet.settle * 2
                ? '3 · Achatamento e chuva de magma'
                : '4 · Acreção além do limite de Roche';
        if (age >= packet.settle * 0.5) {
          const count = disk.filter((p) => p.batch === packet.batch && p.group).length;
          if (count)
            phase += ' · ' + count + (count === 1 ? ' aglomerado externo' : ' aglomerados externos');
        }
      } else if (moon) {
        const hot = moon.environment?.temperature_k > 2100;
        phase =
          (hot ? '5 · Lua incandescente' : '6 · Resfriamento e afastamento') +
          ' · ' +
          Math.round(moon.kepler.a * KM_PER_AU).toLocaleString('pt-BR') +
          ' km do centro';
      }
      $('lunar-phase').textContent = phase;
      $('collision-target').textContent = planet?.name || '—';
      $('collision-launch').disabled = labSession.busy || !valid || !sources.length;
      const source = sources.find((x) => x.id === $('collision-source').value);
      const cinema = !!showCollision && ['planet', 'moon'].includes(source?.kind);
      $('collision-cinema').hidden = $('cinema-hint').hidden = !cinema;
      $('collision-cinema').disabled = labSession.busy || !cinema;
    }
    $('collision-source').onchange = updateCollision;
    async function launchWorld(cinema) {
      const planet = body();
      if (planet?.kind !== 'planet' || labSession.busy) return;
      const source = $('collision-source').value;
      labSession.busy = true;
      updateCollision();
      try {
        const snapshot = await api('state');
        await api('collision-launch', {
          target: planet.id,
          source,
          speed: Number($('collision-speed').value),
          angle: Number($('collision-angle').value),
        });
        labSession.undo.push({ snapshot, label: 'lançar corpo', target: planet.id });
        labSession.undo = labSession.undo.slice(-8);
        if (cinema) showCollision(planet.id, source);
        $('collision-feedback').textContent =
          'Corpo lançado contra ' + planet.name + '. Acompanhe o impacto e avance a evolução.';
      } catch (error) {
        $('collision-feedback').textContent = error.message;
      } finally {
        labSession.busy = false;
        update();
      }
    }
    $('collision-launch').onclick = () => launchWorld(false);
    $('collision-cinema').onclick = () => launchWorld(true);

    return { updateCollision };
  }

  function createExperimentsController({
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

  function createSessionController({
    labSession,
    previewState,
    getState,
    api,
    renderer,
    toast,
    orbitalView,
    $,
    scene,
    sphereFlights,
    selectPage,
    sphereHint,
    update,
    homeView,
    getGlobeControls,
  }) {
    const numberFormats = new Map();
    function formatNumber(value, digits = 2) {
      if (!numberFormats.has(digits))
        numberFormats.set(digits, new Intl.NumberFormat('pt-BR', { maximumFractionDigits: digits }));
      return numberFormats.get(digits).format(value);
    }
    const big = (v) =>
      Math.abs(v) >= 1e6 ? v.toExponential(3).replace('.', ',') : formatNumber(v, 3);
    const temperature = (v) =>
      v > 2000 ? `${formatNumber(v, 0)} K` : `${formatNumber(v - 273.15, 2)} °C`;
    function body() {
      return getState()?.bodies.find((b) => b.id === labSession.target);
    }
    function controls(enabled) {
      $('lab-pick-target').disabled = !enabled || labSession.busy;
      $('lab-play').disabled = labSession.picking || labSession.busy;
      for (const id of [
        'lab-shade-submit',
        'lab-mirror-submit',
        'lab-sphere-submit',
        'lab-meteor-submit',
        'lab-giant-submit',
        'game-evolve-submit',
        'lab-step',
      ])
        $(id).disabled = !enabled || labSession.busy;
      $('lab-undo').disabled = !labSession.undo.length || labSession.busy;
      if (labSession.picking) $('lab-step').disabled = true;
    }
    function defaults(b) {
      if (!b.environment || labSession.lastFormTarget === b.id) return;
      labSession.lastFormTarget = b.id;
      $('lab-shade-percent').value = b.environment.sunshade_percent || 0;
      $('lab-mirror-gain').value = b.environment.mirror_gain_percent ?? 0;
      labSession.doseByLayer = false;
      $('lab-sphere-material').value = 'water';
      $('lab-sphere-mass').value = 1e18;
      sphereHint();
      const view = orbitalView?.() || {
        yaw: previewState.previewYaw,
        roll: previewState.previewRoll,
        pitch: previewState.previewPitch,
      };
      const initial = getPlanetRenderer().pickSurface(b, 0, 0, {
        time: getState().time,
        rotationTime: renderer.rotationTime(b, getState().time),
        ...view,
      });
      if (initial) setAim(initial.latitude, initial.longitude);
      $('lab-projectile-type').value = 'meteor';
      $('lab-water-fraction').value = 0;
      $('lab-rock-fraction').value = 100;
      $('lab-metal-fraction').value = 0;
      $('lab-diameter').value = 10;
      $('lab-density').value = 3000;
      $('lab-speed').value = 20;
      if (b.environment?.model === 'giant') {
        const environment = b.environment;
        $('lab-probe-pressure').value = environment.probe_pressure_bar;
        $('lab-internal-flux').value = environment.internal_flux_w_m2;
        $('lab-optical-depth').value = environment.optical_depth;
        $('lab-giant-albedo').value = environment.albedo;
      }
    }
    async function open(id, fromProximity = false) {
      if (scene.open && labSession.target === id) return;
      if (scene.open) scene.close();
      labSession.proximityOpened = fromProximity;
      getGlobeControls().reset();
      previewState.previewZoom = 1;
      labSession.target = id;
      labSession.lastFormTarget = null;
      previewState.previewKey = '';
      previewState.previewView = null;
      previewState.lastPreviewNow = 0;
      $('lab-error').textContent = '';
      selectPage('');
      const planet = body();
      if (!planet) return;
      labSession.stellar = id === 'sun' || !!planet.binary_companion;
      if (labSession.stellar) {
        scene.showScene();
        return;
      }
      homeView(planet);
      labSession.cinemaSuppressed = false;
      labSession.cinemaProjectile = null;
      $('lab-cinema').checked = !renderer.reducedMotion;
      $('lab-zoom-value').textContent = '1×';
      $('lab-dialog').showScene();
      try {
        await api('state');
        if (!$('lab-dialog').open) return;
        if ($('lab-dialog').open) await api('lab-open', { target: id });
      } catch (error) {
        $('lab-error').textContent = error.message;
      }
      update();
    }
    async function experiment(data, label) {
      if (labSession.busy) return;
      labSession.busy = true;
      $('lab-error').textContent = '';
      controls(false);
      if (data.action === 'game_evolve') $('game-evolve-submit').textContent = 'Avançando…';
      try {
        const snapshot = { ...(await api('state')) };
        if (!$('lab-dialog').open) return;
        if (labSession.picking && labSession.pickWasPlaying) snapshot.paused = false;
        if (data.action === 'meteor' && labSession.meteorReturnSpeed === null)
          labSession.meteorReturnSpeed = snapshot.speed;
        const result = await api('lab-action', { target: labSession.target, ...data });
        if (data.action === 'sphere' && !renderer.reducedMotion)
          sphereFlights.push({
            target: labSession.target,
            start: null,
            material: data.material,
            mass: data.mass_kg,
            lane: labSession.launchSequence++ % 5,
          });
        if (data.action === 'meteor') {
          // Direct globe navigation dismisses one shot; the checkbox controls future shots.
          getGlobeControls().reset();
          labSession.cinemaSuppressed = false;
          const launched = result?.bodies?.find((b) => b.id === labSession.target) || body();
          labSession.cinemaProjectile = launched?.environment?.experiments.at(-1)?.projectile || null;
          pickMode(false, false);
        }
        labSession.undo.push({ snapshot, label, target: labSession.target });
        labSession.undo = labSession.undo.slice(-8);
        previewState.previewKey = '';
        toast(
          data.action === 'meteor'
            ? 'Meteoro lançado. Acompanhe o impacto e o relatório.'
            : data.action === 'game_evolve'
              ? `Todo o sistema avançou ${formatNumber(data.years, 0)} anos. Data e outros mundos atualizados.`
              : 'Experimento aplicado. Observe a evolução do ambiente.',
        );
      } catch (error) {
        $('lab-error').textContent = error.message;
      } finally {
        labSession.busy = false;
        $('game-evolve-submit').textContent = 'Avançar';
        update();
      }
    }
    function setAim(latitude, longitude, writeFields = true) {
      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        Math.abs(latitude) > 90 ||
        Math.abs(longitude) > 180
      )
        return;
      labSession.aim = { latitude, longitude };
      if (writeFields) {
        $('lab-target-lat').value = latitude.toFixed(3);
        $('lab-target-lon').value = longitude.toFixed(3);
      }
      $('lab-target-label').textContent =
        `${formatNumber(Math.abs(latitude), 2)}° ${latitude < 0 ? 'S' : 'N'} · ${formatNumber(Math.abs(longitude), 2)}° ${longitude < 0 ? 'O' : 'L'}`;
      previewState.previewKey = '';
    }
    function pickMode(enabled, resume = true) {
      if (enabled === labSession.picking) return;
      labSession.picking = enabled;
      previewState.previewKey = '';
      $('lab-pick-target').textContent = enabled ? '✓ Concluir seleção' : '◎ Escolher no globo';
      $('lab-pick-target').setAttribute('aria-expanded', String(enabled));
      $('universe').style.cursor = enabled ? 'crosshair' : '';
      $('lab-globe-hint').textContent = enabled
        ? 'CLIQUE NA SUPERFÍCIE PARA MARCAR · ARRASTE PARA GIRAR'
        : 'Arraste para girar · roda ou pinça para aproximar';
      $('lab-target-status').textContent = enabled
        ? 'Tempo pausado para mirar. Clique no planeta; arraste para escolher o outro lado.'
        : 'Mira definida. Você pode ajustar as coordenadas ou escolher outro ponto.';
      if (enabled) {
        labSession.pickWasPlaying = !getState().paused;
        $('lab-meteor-action').open = true;
        api('control', { paused: true }).catch((error) => toast(error.message));
      } else {
        const restore = labSession.pickWasPlaying;
        labSession.pickWasPlaying = false;
        if (restore && resume)
          api('control', { paused: false }).catch((error) => toast(error.message));
      }
      update();
    }
    $('lab-pick-target').onclick = () => pickMode(!labSession.picking);
    for (const id of ['lab-target-lat', 'lab-target-lon'])
      $(id).oninput = () => {
        if ($('lab-target-lat').value !== '' && $('lab-target-lon').value !== '')
          setAim(Number($('lab-target-lat').value), Number($('lab-target-lon').value), false);
      };
    $('lab-center-target').onclick = () => {
      const planet = body();
      if (!planet) return;
      const world = getPlanetRenderer().surfaceToWorld(
        planet,
        [
          Math.cos(degreesToRadians(labSession.aim.latitude)) *
            Math.cos(degreesToRadians(labSession.aim.longitude)),
          Math.cos(degreesToRadians(labSession.aim.latitude)) *
            Math.sin(degreesToRadians(labSession.aim.longitude)),
          Math.sin(degreesToRadians(labSession.aim.latitude)),
        ],
        renderer.rotationTime(planet, getState().time),
      );
      getGlobeControls().stop();
      previewState.previewYaw = Math.atan2(world[0], world[1]);
      previewState.previewPitch = Math.asin(Math.max(-1, Math.min(1, world[2])));
      previewState.previewRoll = 0;
      previewState.previewKey = '';
    };

    return {
      body,
      formatNumber,
      big,
      temperature,
      controls,
      defaults,
      open,
      experiment,
      setAim,
      pickMode,
    };
  }

  function createHabitabilityController({
    labSession,
    $,
    labModel,
    updateSpace,
    formatNumber,
    big,
  }) {
    function updateLifeFactors(planet, climate, civilization, scores) {
      const panel = $('game-factors');
      const giant = climate.model === 'giant';
      const targets = labModel.GAME_FACTOR_TARGETS;
      const band = ({ center, tolerance }, scale = 1, offset = 0) => [
        (center - tolerance) / scale - offset,
        (center + tolerance) / scale - offset,
      ];
      const readings = [
        [
          'temperature',
          'Temperatura',
          climate.temperature_c,
          band(targets.temperature, 1, 273.15),
          '°C',
          1,
          'Muito frio.',
          'Muito quente.',
        ],
        [
          'pressure',
          'Pressão atmosférica',
          climate.pressure_bar,
          [1 / targets.pressure, targets.pressure],
          'bar',
          4,
          'Pressão muito baixa.',
          'Pressão muito alta.',
        ],
        [
          'oxygen',
          'Pressão parcial de oxigênio',
          labModel.oxygenPressure(planet, civilization) / 100,
          band(targets.oxygen, 100),
          'bar',
          4,
          'Oxigênio disponível insuficiente.',
          'Oxigênio sob pressão excessiva.',
        ],
        [
          'gravity',
          'Gravidade',
          climate.gravity,
          band(targets.gravity),
          'm/s²',
          2,
          'Gravidade muito baixa.',
          'Gravidade muito alta.',
        ],
      ];
      const rows = (giant ? readings.slice(-1) : readings).map(
        ([key, label, value, [min, max], unit, digits, tooLow, tooHigh]) => {
          const score = scores[key];
          let reason = 'Dentro da faixa ideal.';
          if (value < min) reason = score < 0.4 ? tooLow : 'Abaixo da faixa ideal.';
          if (value > max) reason = score < 0.4 ? tooHigh : 'Acima da faixa ideal.';
          return [
            score,
            `${label} · ${formatNumber(value, digits)} ${unit}`,
            `${reason} Meta do jogo de ${formatNumber(min, 2)} a ${formatNumber(max, 2)} ${unit}.`,
          ];
        },
      );
      if (!giant) {
        const idealDepth = targets.water / 1000;
        const depth = (climate.liquid_liters / labModel.liquidWaterTarget(planet)) * idealDepth;
        let waterReason = 'Água líquida suficiente.';
        if (!climate.water_liters)
          waterReason =
            'Sem reservatório de água. Adicione água em condições que permitam a fase líquida.';
        else if (climate.ice_liters > 0)
          waterReason = 'Há gelo e vapor. Aqueça o planeta para derreter o gelo.';
        else if (!climate.liquid_liters)
          waterReason =
            'Toda a água está na atmosfera. Para obter água líquida, ajuste a temperatura ou aumente o reservatório.';
        else if (scores.water < 1)
          waterReason = 'Há pouca água líquida. Aumente a quantidade mantida nessa fase.';
        rows.splice(2, 0, [
          scores.water,
          `Água líquida · ${big(climate.liquid_liters)} L`,
          `${waterReason} Meta do jogo de pelo menos ${formatNumber(idealDepth)} m de água líquida em média sobre toda a superfície (agora ${formatNumber(depth, 2)} m).`,
        ]);
      }

      const indicators = rows.map(([score, title, detail]) => {
        const [style, status] =
          score >= 0.75
            ? ['good', 'favorável']
            : score >= 0.4
              ? ['warning', 'limitante']
              : ['danger', 'crítico'];
        return [style, `${title} · ${formatNumber(score * 100, 0)}% ${status}`, detail];
      });
      const signature = JSON.stringify([giant, indicators]);
      if (signature === labSession.factorsKey) return;
      labSession.factorsKey = signature;
      panel.replaceChildren(
        ...indicators.map(([style, title, detail]) => {
          const row = document.createElement('p');
          const heading = document.createElement('strong');
          const description = document.createElement('span');
          row.className = `game-factor factor-${style}`;
          heading.textContent = title;
          description.textContent = detail;
          row.append(heading, description);
          return row;
        }),
      );
      if (giant) {
        const note = document.createElement('p');
        note.className = 'field-hint';
        note.textContent =
          'Este gigante não tem superfície sólida. Habitats flutuantes podem sustentar uma colônia.';
        panel.prepend(note);
      }
    }
    function gameUpdate(planet, state, climate) {
      updateSpace(planet, state);
      const civilization = labModel.gameEnsure(planet);
      const gameMetricsSnapshot = labModel.gameMetrics(planet, state);
      $('game-age').textContent =
        `${formatNumber(state.time / labModel.YEAR_DAYS, 2)} anos decorridos`;
      $('game-life-stage').textContent = gameMetricsSnapshot.life_stage;
      $('game-chance').textContent = `${formatNumber(gameMetricsSnapshot.chance, 1)}%`;
      $('game-chance-meter').value = gameMetricsSnapshot.chance;
      $('game-habitability').textContent = `${formatNumber(gameMetricsSnapshot.habitability, 1)}%`;
      $('game-habitability-meter').value = gameMetricsSnapshot.habitability;
      $('game-population').textContent = formatNumber(Math.floor(civilization.population), 0);
      $('game-technology').textContent =
        gameMetricsSnapshot.kardashev === null
          ? 'Sem civilização energética'
          : `Kardashev ${formatNumber(gameMetricsSnapshot.kardashev, 3)} · ${gameMetricsSnapshot.power_w.toExponential(2)} W`;
      $('game-capacity').textContent =
        `Capacidade do mundo: ${formatNumber(Math.floor(gameMetricsSnapshot.capacity), 0)} habitantes · vegetação: ${formatNumber(civilization.vegetation * 100, 1)}% · fauna: ${formatNumber(civilization.animals * 100, 1)}% · O₂: ${formatNumber(civilization.oxygen_percent, 2)}% · sequelas: ${formatNumber(civilization.ecological_stress * 100, 1)}% · vida microbiana: ${formatNumber(civilization.microbial_life * 100, 1)}% · evolução natural: ${formatNumber(civilization.evolution * 100, 1)}%`;
      $('game-trend').textContent =
        gameMetricsSnapshot.climate_suitability > 75 &&
        (civilization.ecological_stress > 0.08 || civilization.infrastructure_damage > 0.08)
          ? 'Clima favorável, recuperação incompleta: biosfera e infraestrutura ainda limitam os recursos e a pesquisa.'
          : civilization.population < 1
            ? gameMetricsSnapshot.chance >= 45
              ? 'Mundo fértil: a vida poderá evoluir com o tempo.'
              : 'Mundo vazio. Experimente transformar o ambiente para favorecer a evolução da vida.'
            : gameMetricsSnapshot.support > 0.5
              ? civilization.population > gameMetricsSnapshot.capacity
                ? 'Recursos insuficientes: a população tende a cair até a capacidade do mundo.'
                : 'População sustentada: crescimento e avanço tecnológico possíveis.'
              : 'Colônia em risco: população em declínio. Melhore as condições de sobrevivência.';
      updateLifeFactors(planet, climate, civilization, gameMetricsSnapshot.factors);
    }
    function populationText(value) {
      const absolute = Math.abs(value);
      for (const [
        unit,
        scale,
        singular,
        plural,
      ] of /** @type {Array<[string,number,string,string]>} */ ([
        ['trillion', 1e12, 'trilhão', 'trilhões'],
        ['billion', 1e9, 'bilhão', 'bilhões'],
        ['million', 1e6, 'milhão', 'milhões'],
        ['thousand', 1e3, 'mil', 'mil'],
      ]))
        if (absolute >= scale) {
          const amount = absolute / scale;
          return `${formatNumber(amount, 2)} ${Math.abs(amount - 1) < 0.000001 ? singular : plural}`;
        }
      return formatNumber(Math.floor(absolute), 0);
    }

    return { gameUpdate, populationText };
  }

  function createImpactReportController({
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

  function createDashboardController({
    labSession,
    getState,
    renderer,
    calendar,
    $,
    labModel,
    renderOverview,
    updateCollision,
    spherePreview,
    updateSpace,
    formatNumber,
    big,
    temperature,
    body,
    controls,
    defaults,
    gameUpdate,
    populationText,
    updateImpact,
    shadePreview,
    mirrorPreview,
  }) {
    function update() {
      updateCollision();
      if (!$('lab-dialog').open) return;
      const planet = body();
      $('lab-name').textContent = planet ? `Laboratório · ${planet.name}` : 'Corpo removido';
      $('lab-undo').textContent = labSession.undo.length
        ? `↶ Desfazer: ${labSession.undo.at(-1).label}`
        : '↶ Desfazer experimento';
      const state = getState();
      const date = calendar();
      $('lab-date').textContent = date.date;
      $('lab-date').dateTime = date.iso;
      $('lab-clock').textContent = date.clock;
      $('lab-elapsed').textContent =
        `${formatNumber(state.time / labModel.YEAR_DAYS, 2)} anos desde o início · ${formatNumber(state.speed, 1)} dias/s`;
      $('lab-play').textContent = state?.paused ? '▶ Retomar tempo' : 'Ⅱ Pausar tempo';
      if (!planet) {
        updateImpact(null, state);
        updateSpace(null, state);
        $('lab-game-panel').hidden = true;
        $('lab-status').textContent = 'O corpo foi removido do cenário.';
        for (const id of [
          'lab-temperature',
          'lab-equilibrium',
          'lab-pressure',
          'lab-water',
          'lab-phase',
          'lab-layer',
        ])
          $(id).textContent = '—';
        $('lab-water-detail').textContent = '';
        controls(false);
        return;
      }
      // The orbital scene owns rotation; opening controls must not freeze it.
      defaults(planet);
      const climate = labModel.analyse(planet, state);
      const valid = climate.supported && !climate.pending;
      updateImpact(planet, state, climate);
      $('lab-game-panel').hidden = !valid;
      $('lab-unsupported').hidden = valid;
      $('lab-experiments').hidden = !valid;
      if (!valid) {
        updateSpace(null, state);
        $('lab-unsupported').textContent = climate.reason || 'Preparando o modelo de superfície…';
        $('lab-status').textContent = 'Habitabilidade não avaliada';
        for (const id of [
          'lab-temperature',
          'lab-equilibrium',
          'lab-pressure',
          'lab-water',
          'lab-phase',
          'lab-layer',
        ])
          $(id).textContent = '—';
        $('lab-water-detail').textContent = '';
        controls(false);
        return;
      }
      if (!labSession.picking) {
        const incoming = state.bodies.find(
          (p) => p.parent === planet.id && (p.kind === 'asteroid' || p.kind === 'comet'),
        );
        if (incoming) {
          const altitude = Math.max(
            0,
            Math.hypot(...incoming.position.map((v, k) => v - planet.position[k])) * KM_PER_AU -
              planet.radius,
          );
          $('lab-target-status').textContent =
            `${incoming.kind === 'comet' ? 'Cometa' : 'Meteoro'} em aproximação · ${formatNumber(altitude, 0)} km acima do raio do planeta.`;
        } else if (renderer.hasActiveEffects(planet.id))
          $('lab-target-status').textContent =
            planet.environment.model === 'giant'
              ? 'Impacto confirmado na atmosfera.'
              : 'Impacto confirmado na superfície.';
      }
      gameUpdate(planet, state, climate);
      const giant = climate.model === 'giant';
      const evolutionRows = [
        [
          giant ? 'Temperatura atual a 1 bar' : 'Temperatura atual',
          temperature(climate.temperature_k),
        ],
        ['Pressão', formatNumber(climate.pressure_bar, 4) + ' bar'],
        ['Gravidade', formatNumber(climate.gravity) + ' m/s²'],
        ['Estado da água', giant ? 'Sem superfície sólida' : climate.phase],
        ['Água líquida', giant ? 'Não se aplica' : big(climate.liquid_liters) + ' L'],
        ['Tempo de evolução', formatNumber(planet.environment.civilization.years, 1) + ' anos'],
        ['População', populationText(planet.environment.civilization.population)],
      ];
      if (planet.environment.sunshade_percent || planet.environment.condensed_co2_bar)
        evolutionRows.splice(
          2,
          0,
          ['Luz solar bloqueada', formatNumber(planet.environment.sunshade_percent || 0) + '%'],
          [
            'CO₂ condensado',
            formatNumber(planet.environment.condensed_co2_bar || 0, 3) + ' bar equivalentes',
          ],
        );
      const reference = {
        Terra: [
          'Crosta e manto de silicatos; núcleo metálico de ferro e níquel.',
          'Predomínio de nitrogênio e oxigênio.',
        ],
        Marte: [
          'Rochas de silicatos, óxidos de ferro e núcleo metálico.',
          'Predomínio de dióxido de carbono; atmosfera tênue.',
        ],
        Vênus: [
          'Manto rochoso de silicatos e núcleo metálico.',
          'Predomínio de dióxido de carbono e nitrogênio.',
        ],
        Mercúrio: ['Grande núcleo metálico e camada externa de rochas.', 'Exosfera muito tênue.'],
        Lua: ['Rochas de silicatos e pequeno núcleo metálico.', 'Exosfera muito tênue.'],
        Titan: ['Gelo de água e rochas.', 'Predomínio de nitrogênio, com metano.'],
        Júpiter: ['Predomínio de hidrogênio e hélio; interior sob alta pressão.'],
        Saturno: ['Predomínio de hidrogênio e hélio; interior sob alta pressão.'],
        Urano: [
          'Hidrogênio e hélio nas camadas externas; interior rico em materiais como água, amônia e metano.',
        ],
        Netuno: [
          'Hidrogênio e hélio nas camadas externas; interior rico em materiais como água, amônia e metano.',
        ],
      }[planet.name];
      evolutionRows.push(
        ['Composição · referência', reference?.[0] || 'Composição interna não cadastrada.'],
        [
          'Atmosfera · referência',
          planet.environment.composition ||
            reference?.[1] ||
            'Mistura de gases não especificada no modelo.',
        ],
        [
          'Oxigênio · modo jogo',
          formatNumber(planet.environment.civilization.oxygen_percent, 1) + '%',
        ],
      );
      renderOverview(planet.name, evolutionRows, [
        climate.status,
        'Composição de referência: não muda com os experimentos. O modelo acompanha pressão, temperatura e oxigênio do jogo, sem simular a química dos gases.',
      ]);

      $('lab-shade-action').hidden = giant;
      if (!giant && $('lab-shade-action').open) shadePreview();
      $('lab-sphere-action').hidden = giant;
      $('lab-mirror-action').hidden = giant;
      if (!giant && $('lab-sphere-action').open) spherePreview();
      if (!giant && $('lab-mirror-action').open) mirrorPreview();
      $('lab-giant-action').hidden = !giant;
      for (const [id, rocky, gas] of [
        ['temperature', 'Temperatura agora', 'Temperatura a 1 bar'],
        ['equilibrium', 'Temperatura de destino', 'Temperatura de destino a 1 bar'],
        ['pressure', 'Pressão do ar', 'Pressão da camada consultada'],
        ['water', 'Água na superfície', 'Densidade na camada'],
        ['phase', 'Estado da água', 'Composição da atmosfera'],
        ['layer', 'Profundidade da água adicionada', 'Variação da pressão com a altura'],
      ])
        $(`lab-${id}-label`).textContent = giant ? gas : rocky;
      const help = giant
        ? {
            temperature:
              'Temperatura de referência onde a pressão é parecida com a da superfície terrestre.',
            equilibrium: 'Temperatura de destino dessa região se as condições continuarem.',
            pressure:
              'A profundidade escolhida na atmosfera: valores maiores indicam regiões mais profundas.',
            water: 'Quantidade de gás em cada metro cúbico da região observada.',
            phase: 'Os gases que formam as camadas externas deste mundo.',
            layer: 'Distância aproximada em que a pressão cai para cerca de um terço.',
          }
        : {
            temperature: 'labModelédia do planeta; cada região pode ser diferente.',
            equilibrium: 'Para onde a temperatura tende se as condições atuais continuarem.',
            pressure: 'Na Terra, a pressão ao nível do mar é cerca de 1 bar.',
            water: 'Toda a água disponível, incluindo gelo e vapor.',
            phase: 'Veja se a água pode permanecer líquida.',
            layer: 'Profundidade equivalente se a água adicionada cobrisse o planeta inteiro.',
          };
      for (const [key, value] of Object.entries(help)) $(`lab-${key}-help`).textContent = value;
      $('lab-temperature').textContent = temperature(climate.temperature_k);
      $('lab-equilibrium').textContent = temperature(climate.equilibrium_k);
      $('lab-pressure').textContent =
        `${formatNumber(climate.pressure_bar, climate.pressure_bar < 0.1 ? 6 : 3)} bar`;
      $('lab-water').textContent = `${big(climate.water_liters)} L`;
      $('lab-phase').textContent = climate.phase;
      $('lab-layer').textContent =
        `${formatNumber(climate.added_layer_m, climate.added_layer_m < 1 ? 4 : 2)} m`;
      $('lab-status').textContent = climate.status;
      $('lab-status').classList.toggle('is-good', !climate.outside && climate.liquid_liters > 0);
      $('lab-water-detail').textContent =
        `Líquido: ${big(climate.liquid_liters)} L · gelo: ${big(climate.ice_liters)} L · vapor: ${big(climate.vapor_liters)} L`;
      if (giant) {
        $('lab-water').textContent = `${formatNumber(climate.density_kg_m3, 4)} kg/m³`;
        $('lab-layer').textContent = `${formatNumber(climate.scale_height_km)} km`;
        $('lab-status').textContent = climate.outside
          ? 'Fora da faixa térmica do modelo'
          : climate.status;
        $('lab-water-detail').textContent =
          `Temperatura a ${formatNumber(climate.pressure_bar)} bar: ${temperature(climate.probe_temperature_k)} (${formatNumber(climate.probe_temperature_k)} K) · composição aproximada em volume: ${planet.environment.composition}`;
      }
      const latest = planet.environment.experiments.at(-1);
      $('lab-sphere-result').textContent = latest?.type === 'sphere' ? latest.description : '';
      controls(true);
    }

    return { update };
  }

  function createGlobeController({
    labSession,
    previewState,
    getState,
    api,
    renderer,
    drawSphere,
    toast,
    $,
    labModel,
    scene,
    sphereFlights,
    formatNumber,
    temperature,
    body,
    controls,
    open,
    experiment,
    setAim,
    pickMode,
    update,
  }) {
    function render(now = performance.now()) {
      if (!$('lab-dialog').open || !labSession.target) return;
      const current = body();
      for (let i = sphereFlights.length - 1; i >= 0; i--) {
        const flight = sphereFlights[i];
        flight.start ??= now;
        const progress = Math.max(0, (now - flight.start) / 900);
        if (!current || current.id !== flight.target || progress >= 1) sphereFlights.splice(i, 1);
        else drawSphere(current, flight.material, progress, flight.mass, flight.lane);
      }
    }
    $('lab-meteor-action').addEventListener('toggle', () => {
      previewState.previewKey = '';
    });
    $('lab-cinema').checked = !renderer.reducedMotion;
    $('lab-cinema').onchange = () => {
      labSession.cinemaSuppressed = false;
      previewState.previewKey = '';
    };
    $('lab-cinema-exit').onclick = () => {
      labSession.cinemaSuppressed = true;
      previewState.previewKey = '';
    };
    $('lab-dialog').addEventListener('close', () => {
      globeControls.reset();
      pickMode(false);
      renderer.resumeRotation(labSession.target, 'lab');
      const speed = labSession.meteorReturnSpeed;
      labSession.meteorReturnSpeed = null;
      if (speed !== null && getState().speed !== speed)
        api('control', { speed }).catch((error) => toast(error.message));
    });
    $('game-time-mode').onchange = () => {
      const replay = $('game-time-mode').value === 'replay';
      $('game-replay-options').hidden = !replay;
      $('game-replay-duration').required = replay;
      $('game-replay-duration').disabled = !replay;
      $('game-replay-unit').disabled = !replay;
    };
    $('game-replay-unit').onchange = () => {
      const minutes = $('game-replay-unit').value === '60';
      $('game-replay-duration').max = minutes ? '60' : '3600';
      $('game-replay-duration').min = minutes ? String(1 / 60) : '1';
    };
    $('game-evolve-form').onsubmit = async (e) => {
      e.preventDefault();
      const years = Number($('game-years').value);
      const replaySeconds =
        $('game-time-mode').value === 'replay'
          ? Number($('game-replay-duration').value) * Number($('game-replay-unit').value)
          : 0;
      if (!Number.isFinite(years) || years < 1 || years > 10000000) {
        toast('Escolha de 1 a 10.000.000 de anos.');
        return;
      }
      if (
        $('game-time-mode').value === 'replay' &&
        (!Number.isFinite(replaySeconds) || replaySeconds < 1 || replaySeconds > 3600)
      ) {
        toast('A reprodução deve durar de 1 segundo a 60 minutos.');
        return;
      }
      if (labSession.timeJumpBusy || labSession.busy) return;
      if (scene.open && !labSession.stellar)
        return experiment({ action: 'game_evolve', years, replaySeconds }, 'evoluir civilização');
      labSession.timeJumpBusy = true;
      $('game-evolve-submit').disabled = true;
      $('game-evolve-submit').textContent = 'Avançando…';
      try {
        await api('time-jump', { years, replaySeconds });
        toast(
          `Todo o sistema avançou ${formatNumber(years, 0)} anos. Data e outros mundos atualizados.`,
        );
      } catch (error) {
        toast(error.message);
      } finally {
        labSession.timeJumpBusy = false;
        $('game-evolve-submit').disabled = false;
        $('game-evolve-submit').textContent = 'Avançar';
      }
    };
    $('lab-giant-form').onsubmit = (e) => {
      e.preventDefault();
      return experiment(
        {
          action: 'giant_atmosphere',
          probe_pressure_bar: Number($('lab-probe-pressure').value),
          internal_flux_w_m2: Number($('lab-internal-flux').value),
          optical_depth: Number($('lab-optical-depth').value),
          albedo: Number($('lab-giant-albedo').value),
        },
        'ajustar atmosfera gigante',
      );
    };
    function shadePreview() {
      const planet = body();
      const input = $('lab-shade-percent');
      if (!planet?.environment || planet.environment.model === 'giant') return;
      const blocked = Number(input.value);
      const projected =
        input.value !== '' &&
        blocked >= 0 &&
        blocked <= 100 &&
        labModel.analyse(
          { ...planet, environment: { ...planet.environment, sunshade_percent: blocked } },
          getState(),
        );
      $('lab-shade-preview').textContent = projected
        ? `Temperatura de destino nas condições atuais: ${temperature(projected.equilibrium_k)} · CO₂ já condensado: ${formatNumber(planet.environment.condensed_co2_bar || 0, 3)} bar equivalentes.`
        : 'Escolha de 0 a 100%.';
    }
    $('lab-shade-percent').oninput = shadePreview;
    $('lab-shade-action').addEventListener('toggle', shadePreview);
    $('lab-shade-form').onsubmit = (e) => {
      e.preventDefault();
      return experiment(
        { action: 'orbital_sunshade', blocked_percent: Number($('lab-shade-percent').value) },
        'ajustar para-sol orbital',
      );
    };
    function mirrorPreview() {
      const planet = body();
      const input = $('lab-mirror-gain');
      const gain = Number(input.value);
      if (!planet?.environment || planet.environment.model === 'giant') return;
      const valid = input.value !== '' && Number.isFinite(gain) && gain >= 0 && gain <= 400;
      const projected = valid
        ? labModel.analyse(
            { ...planet, environment: { ...planet.environment, mirror_gain_percent: gain } },
            getState(),
          )
        : null;
      $('lab-mirror-preview').textContent = projected
        ? `Temperatura de destino prevista: ${temperature(projected.equilibrium_k)} · pressão seca: ${formatNumber(planet.environment.dry_pressure_bar, 4)} bar`
        : 'Escolha de 0 a 400%.';
    }
    $('lab-mirror-gain').oninput = mirrorPreview;
    $('lab-mirror-action').addEventListener('toggle', mirrorPreview);
    $('lab-mirror-form').onsubmit = (e) => {
      e.preventDefault();
      return experiment(
        { action: 'orbital_mirrors', gain_percent: Number($('lab-mirror-gain').value) },
        'ajustar espelhos orbitais',
      );
    };
    $('lab-sphere-form').onsubmit = (e) => {
      e.preventDefault();
      return experiment(
        {
          action: 'sphere',
          material: $('lab-sphere-material').value,
          mass_kg: Number($('lab-sphere-mass').value),
        },
        'lançar esfera',
      );
    };
    $('lab-projectile-type').onchange = () => {
      const type = $('lab-projectile-type').value;
      const values =
        type === 'comet'
          ? [70, 25, 5, 600]
          : type === 'metal'
            ? [0, 10, 90, 7800]
            : [0, 100, 0, 3000];
      ['lab-water-fraction', 'lab-rock-fraction', 'lab-metal-fraction', 'lab-density'].forEach(
        (id, i) => ($(id).value = values[i]),
      );
    };
    $('lab-meteor-form').onsubmit = (e) => {
      e.preventDefault();
      return experiment(
        {
          action: 'meteor',
          projectile_type: $('lab-projectile-type').value,
          composition: {
            water: Number($('lab-water-fraction').value),
            rock: Number($('lab-rock-fraction').value),
            metal: Number($('lab-metal-fraction').value),
          },
          latitude_deg: Number($('lab-target-lat').value),
          longitude_deg: Number($('lab-target-lon').value),
          diameter_km: Number($('lab-diameter').value),
          density: Number($('lab-density').value),
          speed_kms: Number($('lab-speed').value),
        },
        'lançar meteoro',
      );
    };
    $('lab-play').onclick = () =>
      api('control', { paused: !getState().paused }).catch((error) => toast(error.message));
    $('lab-step').onclick = async () => {
      if (labSession.busy) return;
      labSession.busy = true;
      controls(false);
      try {
        const start = getState().time;
        await api('lab-step', { days: 30 });
        toast(`Evolução calculada: ${formatNumber(getState().time - start, 2)} dias.`);
      } catch (error) {
        $('lab-error').textContent = error.message;
      } finally {
        labSession.busy = false;
        update();
      }
    };
    $('lab-undo').onclick = async () => {
      if (labSession.busy || !labSession.undo.length) return;
      sphereFlights.length = 0;
      const entry = labSession.undo.pop();
      labSession.busy = true;
      try {
        pickMode(false, false);
        await api('load', entry.snapshot, {
          keepLabUndo: true,
          playback: { paused: entry.snapshot.paused, speed: entry.snapshot.speed },
        });
        labSession.target = entry.target;
        labSession.lastFormTarget = null;
        previewState.previewKey = '';
        toast('Cenário e tempo restaurados ao instante anterior ao experimento.');
      } catch (error) {
        labSession.undo.push(entry);
        $('lab-error').textContent = error.message;
      } finally {
        labSession.busy = false;
        update();
      }
    };
    function homeView(b = body()) {
      if (!b) return;
      globeControls.stop();
      const view = getPlanetRenderer().homeView(b, renderer.rotationTime(b, getState().time));
      previewState.previewYaw = view.yaw;
      previewState.previewPitch = view.pitch;
      previewState.previewRoll = 0;
      previewState.previewZoom = 1;
      previewState.previewKey = '';
      labSession.cinemaSuppressed = true;
    }
    function pickOnGlobe(e) {
      if (!labSession.picking) return;
      const canvas = $('lab-canvas');
      const rect = canvas.getBoundingClientRect();
      const planet = body();
      if (!planet || rect.width <= 0 || rect.height <= 0) return;
      const surfaceProfile = getPlanetRenderer().profile(planet);
      const rings = [4, 7].includes(surfaceProfile.type);
      const radius =
        previewState.previewView?.radius ??
        (surfaceProfile.ringCount
          ? Math.min(canvas.width, canvas.height) / (2 * surfaceProfile.extent + 0.5)
          : Math.min(canvas.width / (rings ? 5.8 : 2.5), canvas.height * 0.4));
      const view = previewState.previewView || {
        yaw: previewState.previewYaw,
        roll: previewState.previewRoll,
        pitch: previewState.previewPitch,
        zoom: previewState.previewZoom,
        center: [0, 0],
      };
      const x =
        (((e.clientX - rect.left) * canvas.width) / rect.width - canvas.width / 2) /
          (radius * view.zoom) +
        view.center[0];
      const y =
        (canvas.height / 2 - ((e.clientY - rect.top) * canvas.height) / rect.height) /
          (radius * view.zoom) +
        view.center[1];
      const point = getPlanetRenderer().pickSurface(planet, x, y, {
        time: getState().time,
        rotationTime: renderer.rotationTime(planet, getState().time),
        yaw: view.yaw,
        roll: view.roll || 0,
        pitch: view.pitch,
      });
      if (point) {
        setAim(point.latitude, point.longitude);
        $('lab-target-status').textContent = 'Ponto marcado. Conclua a seleção ou lance o meteoro.';
      } else
        $('lab-target-status').textContent =
          'Clique dentro do disco do planeta; o espaço e os anéis não são alvos.';
    }
    const globeControls = createGlobeControls($('lab-canvas'), {
      view: () => ({
        yaw: previewState.previewYaw,
        roll: previewState.previewRoll,
        pitch: previewState.previewPitch,
        zoom: previewState.previewZoom,
      }),
      change: (view) => {
        previewState.previewYaw = view.yaw;
        previewState.previewPitch = view.pitch;
        previewState.previewRoll = view.roll || 0;
        previewState.previewZoom = view.zoom;
        previewState.previewKey = '';
        $('lab-zoom-value').textContent = formatNumber(previewState.previewZoom, 1) + '×';
      },
      radius: () => {
        const canvas = $('lab-canvas');
        const rect = canvas.getBoundingClientRect();
        const planet = body();
        const p = planet && getPlanetRenderer().profile(planet);
        const rings = p && [4, 7].includes(p.type);
        return (
          ((previewState.previewView?.radius ??
            (p?.ringCount
              ? Math.min(canvas.width, canvas.height) / (2 * p.extent + 0.5)
              : Math.min(canvas.width / (rings ? 5.8 : 2.5), canvas.height * 0.4))) *
            previewState.previewZoom *
            rect.width) /
          canvas.width
        );
      },
      inertia: () => !labSession.picking && !renderer.reducedMotion,
      picking: () => labSession.picking,
      tap: pickOnGlobe,
      start: () => {
        if (previewState.previewView?.moving) {
          previewState.previewYaw = previewState.previewView.yaw;
          previewState.previewPitch = previewState.previewView.pitch;
          previewState.previewRoll = previewState.previewView.roll || 0;
          previewState.previewZoom = previewState.previewView.zoom;
        }
        if (
          !labSession.cinemaSuppressed &&
          $('lab-cinema').checked &&
          body() &&
          renderer.impactView(body(), undefined, labSession.cinemaProjectile)
        ) {
          previewState.previewYaw = previewState.previewView?.yaw ?? previewState.previewYaw;
          previewState.previewPitch = previewState.previewView?.pitch ?? previewState.previewPitch;
          previewState.previewRoll = previewState.previewView?.roll || 0;
          labSession.cinemaSuppressed = true;
          previewState.previewKey = '';
        }
      },
      reset: () => {
        homeView();
        $('lab-zoom-value').textContent = '1×';
      },
    });
    $('lab-zoom-in').onclick = () => globeControls.zoomBy(1.25);
    $('lab-zoom-out').onclick = () => globeControls.zoomBy(0.8);
    $('lab-view-reset').onclick = () => {
      homeView();
      $('lab-zoom-value').textContent = '1×';
    };
    function navigation(id, near, far) {
      if (!id || far) {
        labSession.dismissed = null;
        if (scene.open && (!id || labSession.proximityOpened || labSession.target !== id))
          scene.close();
        labSession.dismissed = null;
        return;
      }
      if (scene.open && labSession.target !== id) scene.close();
      if (near && labSession.dismissed !== id && !scene.open) open(id, true);
    }
    function pickSpace(x, y, view) {
      if (!scene.open || !labSession.picking) return false;
      const planet = body();
      if (!planet) return false;
      const point = getPlanetRenderer().pickSurface(planet, x, y, {
        time: getState().time,
        rotationTime: renderer.rotationTime(planet, getState().time),
        ...view,
      });
      if (point) {
        setAim(point.latitude, point.longitude);
        $('lab-target-status').textContent = 'Ponto marcado. Conclua a seleção ou lance o meteoro.';
      } else
        $('lab-target-status').textContent =
          'Clique dentro do disco do planeta; o espaço e os anéis não são alvos.';
      return true;
    }

    return { homeView, globeControls, shadePreview, mirrorPreview, render, navigation, pickSpace };
  }

  /* Planetary laboratory UI; state-changing experiments use the existing API. */
  function createLabUI({
    stellarLab,
    getState,
    api,
    renderer,
    drawSphere,
    toast,
    calendar,
    selected,
    updateCivilization,
    observeSite,
    orbitalView,
    showCollision,
  }) {
    const stateGroups = createLabState();
    const { labSession, previewState } = stateGroups;
    const $ = (id) => document.getElementById(id);
    const evolveButton = /** @type {HTMLButtonElement} */ ($('game-evolve-submit'));
    const labModel = getLab();

    const scene =
      /** @type {HTMLElement & {showScene:()=>void,close:()=>void,readonly open:boolean}} */ (
        $('lab-dialog')
      );
    scene.hidden = true;
    const sphereFlights = [];

    scene.classList.toggle('lab-overlay', true);
    Object.defineProperty(scene, 'open', { get: () => !scene.hidden });
    let returnFocus = null;
    scene.showScene = () => {
      returnFocus = document.activeElement;
      const stellar = labSession.stellar;
      scene.classList.toggle('stellar-active', stellar);
      overview.setAttribute(
        'aria-label',
        stellar ? 'Informações e evolução da estrela' : 'Informações e evolução do planeta',
      );
      overviewLabel.textContent = stellar ? 'EVOLUÇÃO DA ESTRELA' : 'EVOLUÇÃO DO PLANETA';
      reportSlot.hidden = stellar;
      overview.scrollTop = 0;
      delete overview.dataset.snapshot;
      overviewTitle.textContent = '';
      overviewStats.replaceChildren();
      $('stellar-info').hidden = !stellar;
      $('stellar-controls').hidden = !stellar;
      scene.hidden = false;
      if (stellar) {
        // Limpar a telemetria e as ações do último planeta antes de trocar a bancada.
        updatePlanet();
        $('lab-name').textContent = 'Laboratório Estelar';
        stellarLab.open(renderOverview, labSession.target);
      }
      document.body.classList.toggle('lab-active', true);
    };
    scene.close = () => {
      stellarLab?.close();
      scene.classList.toggle('stellar-active', false);
      sphereFlights.length = 0;
      const hadFocus = scene.contains?.(document.activeElement);
      scene.hidden = true;
      labSession.dismissed = labSession.target;
      document.body.classList.toggle('lab-active', false);
      if (!labSession.busy && !labSession.timeJumpBusy) evolveButton.disabled = false;
      scene.dispatchEvent(new Event('close'));
      if (hadFocus) returnFocus?.focus?.();
    };
    $('lab-back').onclick = () => scene.close();
    scene.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        scene.close();
      }
    });
    // A persistent observation bench and an independently scrolling experiment workspace.
    const stage = document.createElement('div');
    stage.className = 'lab-stage';
    stage.append($('lab-canvas'));
    scene.append(stage);
    const overview = document.createElement('aside');
    overview.className = 'lab-planet-overview';
    scene.append(overview);
    const overviewLabel = document.createElement('span');
    const overviewTitle = document.createElement('h3');
    const overviewStats = document.createElement('div');
    overviewLabel.className = 'eyebrow';
    const reportSlot = document.createElement('div');
    const report = $('impact-report');
    reportSlot.append(report);
    overview.append(overviewLabel, overviewTitle, reportSlot, overviewStats);
    function renderOverview(name, rows, notes) {
      const snapshot = JSON.stringify([name, rows, notes]);
      if (overview.dataset.snapshot === snapshot) return;
      overview.dataset.snapshot = snapshot;
      overviewTitle.textContent = name;
      const list = document.createElement('dl');
      for (const [label, value] of rows) {
        const term = document.createElement('dt');
        const detail = document.createElement('dd');
        term.textContent = label;
        detail.textContent = value;
        list.append(term, detail);
      }
      const hints = notes.map((text) => {
        const note = document.createElement('p');
        note.className = 'field-hint';
        note.textContent = text;
        return note;
      });
      overviewStats.replaceChildren(list, ...hints);
    }
    const sidebar = document.createElement('aside');
    sidebar.className = 'lab-interactions';
    sidebar.innerHTML =
      '<span class="eyebrow">BANCADA EXPERIMENTAL</span><h3>Transforme. Observe. Compare.</h3><p class="field-hint">Prepare uma intervenção, aplique e avance o tempo para testar sua hipótese.</p>';
    scene.append(sidebar);
    const nav = document.createElement('nav');
    nav.className = 'lab-tabs';
    nav.setAttribute('aria-label', 'Áreas do laboratório');
    sidebar.append(nav);
    const panels = {};
    for (const [key, label, icon] of [
      ['life', 'Vida', '🌱'],
      ['space', 'Civilização', '🏛️'],
      ['experiments', 'Experimentos', '🧪'],
    ]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = icon + ' ' + label;
      button.setAttribute('aria-label', label);
      button.id = 'lab-tab-' + key;
      button.setAttribute('aria-controls', 'lab-page-' + key);
      nav.append(button);
      const panel = document.createElement('div');
      panel.id = 'lab-page-' + key;
      panel.className = 'lab-workspace';
      nav.append(panel);
      panels[key] = panel;
      button.onclick = () => selectPage(scene.dataset.area === key ? '' : key);
    }
    function selectPage(key) {
      scene.dataset.area = key;
      for (const [name, panel] of Object.entries(panels)) {
        panel.hidden = name !== key;
        $('lab-tab-' + name).setAttribute('aria-expanded', String(name === key));
      }
      if (key === 'space') updateCivilization(true);
    }
    panels.experiments.append($('lab-experiments'));

    const { updateCollision } = createCollisionControlsController({
      renderer,
      labSession,
      getState,
      api,
      showCollision,
      $,
      body: () => body(),
      update: () => update(),
    });

    const { sphereHint, spherePreview, updateSpace } = createExperimentsController({
      labSession,
      $,
      labModel,
      scene,
      stage,
      sidebar,
      panels,
      selectPage,
      formatNumber: (...args) => formatNumber(...args),
      body: () => body(),
      experiment: (...args) => experiment(...args),
    });

    const {
      body,
      formatNumber,
      big,
      temperature,
      controls,
      defaults,
      open,
      experiment,
      setAim,
      pickMode,
    } = createSessionController({
      labSession,
      previewState,
      getState,
      api,
      renderer,
      toast,
      orbitalView,
      $,
      scene,
      sphereFlights,
      selectPage,
      sphereHint,
      update: () => update(),
      homeView: (...args) => homeView(...args),
      getGlobeControls: () => globeControls,
    });

    const { gameUpdate, populationText } = createHabitabilityController({
      labSession,
      $,
      labModel,
      updateSpace,
      formatNumber,
      big,
    });

    const { updateImpact, leaveImpact } = createImpactReportController({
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
      update: () => update(),
    });

    const { update: updatePlanet } = createDashboardController({
      labSession,
      getState,
      renderer,
      calendar,
      $,
      labModel,
      renderOverview,
      updateCollision,
      spherePreview,
      updateSpace,
      formatNumber,
      big,
      temperature,
      body,
      controls,
      defaults,
      gameUpdate,
      populationText,
      updateImpact,
      shadePreview: () => shadePreview(),
      mirrorPreview: () => mirrorPreview(),
    });

    sidebar.append($('stellar-controls'));
    function update() {
      if (scene.open && labSession.stellar) {
        // A estrela não tem o painel de superfície que habilita o avanço
        // dos planetas. O formulário usa diretamente o relógio do sistema.
        evolveButton.disabled = labSession.busy || labSession.timeJumpBusy || !stellarLab.canAdvance;
        stellarLab.update();
      } else updatePlanet();
    }

    const { homeView, globeControls, shadePreview, mirrorPreview, render, navigation, pickSpace } =
      createGlobeController({
        labSession,
        previewState,
        getState,
        api,
        renderer,
        drawSphere,
        toast,
        $,
        labModel,
        scene,
        sphereFlights,
        formatNumber,
        temperature,
        body,
        controls,
        open,
        experiment,
        setAim,
        pickMode,
        update,
      });

    return {
      open,
      update,
      render,
      navigation,
      pickSpace,
      leaveImpact,
      get target() {
        return labSession.target;
      },
      get civilizationOpen() {
        return scene.open && scene.dataset.area === 'space';
      },
      progress(value) {
        evolveButton.textContent = `${formatNumber(value.percent, 0)}%`;
        $('lab-error').textContent = '';
      },
      resetUndo() {
        sphereFlights.length = 0;
        labSession.undo = [];
        labSession.lastFormTarget = null;
        previewState.previewKey = '';
      },
    };
  }

  window.createOrbitaLabUI = createLabUI;

})();
