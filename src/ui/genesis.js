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
  function start(target, source) {
    const state = getState();
    const host = state.bodies.find((b) => b.id === target);
    const projectile = state.bodies.find((b) => b.id === source);
    if (!host || !projectile) return;
    replay = null;
    const gap = Math.max(
      0,
      Math.hypot(...projectile.position.map((v, k) => v - host.position[k])) -
        (host.radius + projectile.radius) / 149597870.7,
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

    $('genesis-replay').hidden = true;
    scrubber.hidden = true;
    $('genesis').hidden = false;
    document.body.classList.toggle('genesis-active', true);
    $('genesis-title').textContent = shot.title;
    $('genesis').focus?.();
  }
  function close() {
    if (!shot) return;
    const focus = shot.returnFocus;
    renderer.projectileSprite = null;
    pointer = null;
    shot = null;
    replay = null;
    $('genesis').hidden = true;
    document.body.classList.toggle('genesis-active', false);
    focus?.focus?.({ preventScroll: true });
  }
  $('genesis-exit').onclick = close;
  function leaveReplay() {
    replay = null;
    pointer = null;
    shot.last = 0;
    $('genesis-replay').focus?.({ preventScroll: true });
  }
  $('genesis-replay').onclick = () => {
    if (replay) {
      leaveReplay();
      return;
    }
    if (!shot?.clip || shot.evolving || shot.finished || shot.contactSeconds < clipDuration) return;
    pointer = null;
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
    if (!manual) {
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
    pointer = null;
    $('genesis-camera').setAttribute('aria-pressed', String(!manual));
  }
  $('genesis-camera').onclick = () => {
    if (shot) cameraMode(!(replay || shot).manual);
  };
  $('genesis-pause').onclick = () => {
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
  let pointer = null;
  $('genesis').addEventListener('pointerdown', (e) => {
    if (e.target !== $('genesis') || !shot) return;
    if (!(replay || shot).manual) cameraMode(true);
    pointer = { x: e.clientX, y: e.clientY };
    $('genesis').setPointerCapture?.(e.pointerId);
  });
  $('genesis').addEventListener('pointermove', (e) => {
    if (!pointer || !shot) return;
    const scene = replay || shot;
    scene.yaw += (e.clientX - pointer.x) * 0.004;
    scene.pitch = clamp(scene.pitch + (e.clientY - pointer.y) * 0.004, -1.3, 1.3);
    pointer = { x: e.clientX, y: e.clientY };
  });
  $('genesis').addEventListener('pointerup', () => (pointer = null));
  $('genesis').addEventListener('pointercancel', () => (pointer = null));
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
    return playbackRate(shot, replay, snapshot);
  }
  function render(context, width, height, now) {
    if (!shot) return false;
    const scene = replay || shot;
    const state = getState();
    const body = replay ? scene.clip.body : state.bodies.find((b) => b.id === scene.target);
    if (!body) {
      close();
      return false;
    }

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
    close,
    rate,
    render,
    get active() {
      return !!shot;
    },
  };
}
