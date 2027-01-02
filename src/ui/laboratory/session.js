import { degreesToRadians } from '../../core/physics/units.js';
import { getPlanetRenderer } from '../../infrastructure/browser/services.js';
export function createSessionController({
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
