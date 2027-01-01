import { KM_PER_AU } from '../core/physics/units.js';
import { getCollisions, getPlanetRenderer } from '../infrastructure/browser/services.js';
/* Gênese: an observation director. All mass and accretion changes belong to the engine. */
import { advanceTimeline } from './genesis/timeline.js';
import { drawScene, genesisCamera } from './genesis/scene.js';
import { clamp, clipDuration, playbackRate } from './genesis/timing.js';
import { updatePanel } from './genesis/panel.js';
export { genesisCamera };
export function createGenesis({ getState, api, renderer }) {
  const $ = (id) => document.getElementById(id);
  const scrubber = /** @type {HTMLInputElement} */ ($('genesis-scrub'));
  const evolveButton = /** @type {HTMLButtonElement} */ ($('genesis-evolve'));
  const progressBar = /** @type {HTMLProgressElement} */ ($('genesis-progress'));
  const planetGraphics = getPlanetRenderer();
  let shot = null;
  let replay = null;
  let pausedFrame = null;
  function start(target, source) {
    const state = getState();
    const host = state.bodies.find((b) => b.id === target);
    const projectile = state.bodies.find((b) => b.id === source);
    if (!host || !projectile) return;
    replay = null;
    const gap = Math.max(
      0,
      Math.hypot(...projectile.position.map((v, k) => v - host.position[k])) -
        (host.radius + projectile.radius) / KM_PER_AU,
    );
    const speed = Math.hypot(...projectile.velocity.map((v, k) => v - host.velocity[k]));
    shot = {
      returnFocus: document.activeElement,
      target,
      source,
      title: projectile.name + ' → ' + host.name,
      projectile: JSON.parse(JSON.stringify(projectile)),
      thermalStart: host.environment
        ? { temperature: host.environment.temperature_k, dust: host.environment.impact_dust || 0 }
        : null,
      manual: false,
      born: state.time,
      last: 0,
      seconds: 0,
      contactSeconds: 0,
      rate: Math.max(1e-7, gap / Math.max(1e-12, speed) / 5),
      spinTime: renderer.rotationTime(host, state.time),
      yaw: 0.15,
      pitch: 0.52,
      zoom: 1,
      orbitTime: state.time,
      disk: [],
      pending: false,
      evolving: false,
    };

    openCinema();
  }
  function startStellar(stellar) {
    shot = {
      stellar,
      title: stellar.title,
      returnFocus: document.activeElement,
      manual: false,
      zoom: 1,
      yaw: stellar.yaw,
      pitch: 0.88,
      seconds: 0,
    };
    replay = null;
    openCinema();
  }
  function openCinema() {
    $('genesis').setAttribute('data-stellar', String(!!shot.stellar));
    $('genesis-result-label').textContent = shot.stellar ? 'Incorporado' : 'Luas';
    $('genesis-replay').hidden = true;
    scrubber.hidden = true;
    $('genesis').hidden = false;
    document.body.classList.toggle('genesis-active', true);
    $('genesis-title').textContent = shot.title;
    $('genesis').focus?.();
  }
  function close() {
    if (!shot) return;
    pausedFrame = null;
    const focus = shot.returnFocus;
    if (shot.stellar) $('genesis-pause').removeAttribute('disabled');
    shot.stellar?.leaveCinema();
    renderer.projectileSprite = null;
    pointers.clear();
    shot = null;
    replay = null;
    $('genesis').hidden = true;
    document.body.classList.toggle('genesis-active', false);
    focus?.focus?.({ preventScroll: true });
  }
  $('genesis-exit').onclick = close;
  function leaveReplay() {
    replay = null;
    pointers.clear();
    shot.last = 0;
    $('genesis-replay').focus?.({ preventScroll: true });
  }
  $('genesis-replay').onclick = () => {
    if (shot?.stellar) return shot.stellar.replay();
    if (replay) {
      leaveReplay();
      return;
    }
    if (!shot?.clip || shot.evolving || shot.finished || shot.contactSeconds < clipDuration) return;
    pointers.clear();
    const n = shot.event.normal;
    replay = {
      ...shot,
      contactSeconds: 0,
      seconds: shot.clip.start,
      last: 0,
      lastCamera: null,
      playing: true,
      manual: false,
      zoom: 1,
      yaw: Math.atan2(-n[1], n[0]) + 0.25,
      pitch: 0.39,
    };
    scrubber.hidden = false;
    scrubber.focus?.({ preventScroll: true });
  };
  scrubber.oninput = () => {
    if (!replay) return;
    replay.playing = false;
    replay.contactSeconds = clamp(Number(scrubber.value), 0, clipDuration);
  };
  function cameraMode(manual) {
    if (!shot) return;
    const scene = replay || shot;
    scene.yaw = scene.lastCamera?.yaw ?? scene.yaw;
    scene.pitch = scene.lastCamera?.pitch ?? scene.pitch;
    if (!manual && shot.stellar) {
      scene.yaw = shot.stellar.yaw;
      scene.pitch = 0.88;
      scene.zoom = 1;
    } else if (!manual) {
      const auto = genesisCamera({
        width: 1,
        height: 1,
        seconds: scene.seconds,
        contact: scene.event ? scene.contactSeconds : null,
        progress: scene.progress || 0,
        diskReveal: scene.diskReveal || 0,
        yaw: 0,
        pitch: 0,
        reduced: renderer.reducedMotion,
      });
      scene.yaw -= auto.yaw;
      scene.pitch -= auto.pitch;
      scene.zoom = 1;
    }
    scene.manual = manual;
    pointers.clear();
    $('genesis-camera').setAttribute('aria-pressed', String(!manual));
  }
  $('genesis-camera').onclick = () => {
    if (shot) cameraMode(!(replay || shot).manual);
  };
  $('genesis-pause').onclick = () => {
    if (shot?.stellar) return shot.stellar.pause();
    if (!shot) return;
    if (replay) {
      if (replay.contactSeconds >= clipDuration) replay.contactSeconds = 0;
      replay.playing = !replay.playing;
      replay.last = 0;
      return;
    }
    const resume = getState().paused;
    if (shot.finished && resume && shot.endPaused) close();
    api('control', { paused: !resume }).catch(fail);
  };
  evolveButton.onclick = async () => {
    if (shot?.stellar) return shot.stellar.changeSpeed();
    if (replay || !shot?.disk.some((p) => p.group) || shot.evolving || shot.finished) return;
    const current = shot;
    current.error = null;
    current.evolving = true;
    current.displayTime = getState().time;
    current.fromTime = current.displayTime;
    current.toTime = current.displayTime;
    current.blend = 1;
    try {
      await api('control', { paused: false });
    } catch (e) {
      current.evolving = false;
      fail(e);
    }
  };
  function fail(error) {
    if (shot) shot.error = error.message;
    $('genesis-description').textContent = error.message;
  }
  // Pointer navigation is confined to the observation layer.
  const pointers = new Map();
  function pinchDistance() {
    const [first, second] = pointers.values();
    return Math.hypot(first.x - second.x, first.y - second.y);
  }
  $('genesis').addEventListener('pointerdown', (e) => {
    if (e.target !== $('genesis') || !shot) return;
    if (!(replay || shot).manual) cameraMode(true);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    $('genesis').setPointerCapture?.(e.pointerId);
  });
  $('genesis').addEventListener('pointermove', (e) => {
    const pointer = pointers.get(e.pointerId);
    if (!pointer || !shot) return;
    const scene = replay || shot;
    const before = pointers.size === 2 ? pinchDistance() : 0;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size > 1) {
      if (before > 0) scene.zoom = clamp((scene.zoom * pinchDistance()) / before, 0.35, 4);
      return;
    }
    scene.yaw += (e.clientX - pointer.x) * 0.004;
    scene.pitch = clamp(scene.pitch + (e.clientY - pointer.y) * 0.004, -1.3, 1.3);
  });
  $('genesis').addEventListener('pointerup', (e) => pointers.delete(e.pointerId));
  $('genesis').addEventListener('pointercancel', (e) => pointers.delete(e.pointerId));
  $('genesis').addEventListener(
    'wheel',
    (e) => {
      if (!shot) return;
      e.preventDefault();
      const scene = replay || shot;
      if (!scene.manual) cameraMode(true);
      scene.zoom = clamp(scene.zoom * Math.exp(-0.0015 * e.deltaY), 0.35, 4);
    },
    { passive: false },
  );
  $('genesis').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (replay) leaveReplay();
      else close();
    }
  });
  function rate(snapshot) {
    return shot?.stellar ? 0 : playbackRate(shot, replay, snapshot);
  }
  function render(context, width, height, now) {
    if (!shot) return false;
    if (shot.stellar) {
      const scene = shot;
      const time = scene.stellar.advance(now);
      const camera = genesisCamera({
        width,
        height,
        ...time,
        manual: scene.manual,
        yaw: scene.yaw,
        pitch: scene.pitch,
        reduced: renderer.reducedMotion,
      });
      camera.radius *= scene.zoom;
      scene.lastCamera = camera;
      context.fillStyle = '#040915';
      context.fillRect(0, 0, width, height);
      planetGraphics.drawStarfield(context, width, height, camera.yaw, camera.pitch, 0.73);
      scene.stellar.render(context, width, height, now, { ...camera, zoom: scene.zoom });
      scene.stellar.panel(scene.manual);
      return true;
    }
    const scene = replay || shot;
    const state = getState();
    const body = replay ? scene.clip.body : state.bodies.find((b) => b.id === scene.target);
    if (!body) {
      close();
      return false;
    }

    // O cinema ocupa o Canvas inteiro. Em pausa, conserve o quadro nele
    // até mudar a câmera, o instante, o cenário ou uma textura assíncrona.
    const paused = replay ? !replay.playing : state.paused;
    if (paused && scene.event && !scene.evolving && !scene.pending) {
      const inputs = [
        context,
        width,
        height,
        window.devicePixelRatio,
        scene,
        scene.contactSeconds,
        scene.yaw,
        scene.pitch,
        scene.zoom,
        scene.manual,
        scene.error,
        state.time,
        state.revision,
        renderer.available,
        renderer.earthReady,
        renderer.materialRevision,
        renderer.reducedMotion,
        renderer.tideSettings,
      ];
      if (pausedFrame && inputs.every((value, index) => value === pausedFrame[index])) {
        scene.last = now;
        return true;
      }
      pausedFrame = inputs;
    } else pausedFrame = null;

    const frame = advanceTimeline({
      scene,
      replay,
      state,
      body,
      now,
      renderer,
      planetGraphics,
      collisions: getCollisions(),
      api,
      getState,
      isCurrent: (current) => shot === current,
      fail,
    });
    const focusWeight = drawScene(context, width, height, now, renderer, planetGraphics, frame);
    $('genesis').setAttribute('data-focus', String(focusWeight > 0.05));
    updatePanel({ $, scrubber, evolveButton, progressBar, shot, renderer, focusWeight }, frame);
    return true;
  }
  return {
    start,
    startStellar,
    close,
    rate,
    render,
    get active() {
      return !!shot;
    },
  };
}
