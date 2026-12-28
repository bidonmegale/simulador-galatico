import { createGlobeControls, getPlanetRenderer } from '../../infrastructure/browser/services.js';
export function createGlobeController({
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
    if (scene.open && labSession.target !== 'sun')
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
