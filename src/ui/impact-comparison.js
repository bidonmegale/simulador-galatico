import { SECONDS_PER_DAY } from '../core/physics/units.js';
import { simulateEncounter } from '../application/impact-encounter.js';
import {
  createLocalSimulation,
  getCollisions,
  getPlanetRenderer,
} from '../infrastructure/browser/services.js';

const approachSeconds = 3;
const endSeconds = 17;
function encounter(planetary, degrees) {
  const shot = simulateEncounter(createLocalSimulation, planetary, degrees);
  const { after, event, source } = shot;
  const effect = getPlanetRenderer().impactEffect(after, event, 0);
  if (planetary) {
    effect.crustTint = source.color;
    if (!event.second_survivor) effect.projectile = source;
  }
  // Small-impact visuals include a short synthetic lead on the normal game clock.
  // Here the approach is already sampled and zero on the slider means contact.
  const lead = getPlanetRenderer().IMPACT_LEAD * 1000;
  if (!planetary) effect.born = -lead;
  return { ...shot, effect };
}
// Reconstruct exposure along the sampled incoming trajectory. Scrubbing and
// replaying the same instant must give the same surface on both canvases.
function approachFrame(shot, index) {
  const { before, source, path, stepSeconds } = shot;
  const tides = getCollisions();
  const i = Math.floor(index);
  const q = path[i].map((v, k) => v + ((path[i + 1] || path[i])[k] - v) * (index - i));
  const offset = q.map((v) => v * before.radius);
  function response(body, other, delta) {
    const tide = getPlanetRenderer().tidalResponse(body, other, delta);
    if (!tide) return null;
    let heat = 0;
    for (let j = path.length - 1; j > index; j--) {
      const next = j - 1 < index ? q : path[j - 1];
      const fraction = Math.min(1, j - index);
      const d = (Math.hypot(...path[j]) + Math.hypot(...next)) * 0.5 * before.radius;
      heat = tides.heatAfterTide(heat, tides.tideStress(body, other, d), stepSeconds * fraction);
    }
    return { ...tide, heat };
  }
  return {
    q,
    targetTide: response(before, source, offset),
    sourceTide: response(
      source,
      before,
      offset.map((v) => -v),
    ),
  };
}
function create(renderer) {
  const $ = (id) => document.getElementById(id);
  const pairSelector = /** @type {HTMLSelectElement} */ ($('study-pair'));
  const dialog = /** @type {HTMLDialogElement} */ ($('impact-study'));
  const canvases = [$('study-front'), $('study-grazing')];
  const slider = /** @type {HTMLInputElement} */ ($('study-time'));
  const play = $('study-play');
  const cache = new Map();
  let pair;
  let planetary = false;
  let seconds = -approachSeconds;
  let playing = false;
  let last = null;
  let lastFrame = '';
  function select() {
    planetary = pairSelector.value === 'planet';
    if (!cache.has(planetary))
      cache.set(planetary, [encounter(planetary, 0), encounter(planetary, 65)]);
    pair = cache.get(planetary);
    seconds = -approachSeconds;
    playing = !renderer.reducedMotion;
    last = null;
    lastFrame = '';
    $('study-parameters').textContent = planetary
      ? 'Lua → Terra · 12 km/s no contato'
      : 'Meteoro rochoso de 10 km → Lua · 20 km/s no contato';
  }
  function paint(canvas, shot) {
    const w = Math.max(1, Math.round(canvas.clientWidth));
    const h = Math.max(1, Math.round(canvas.clientHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const context = canvas.getContext('2d');
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.fillStyle = '#090f18';
    context.fillRect(0, 0, w, h);
    const planetGraphics = getPlanetRenderer();
    planetGraphics.drawStarfield(context, w, h, 0, 0, 0.35);
    const r = planetary ? Math.min(w * 0.36, h * 0.39) : Math.max(w, h) * 0.49;
    const zoom = planetary ? 1 : 3.6;
    const center = planetary ? [0, 0] : [0.6, 0];
    const x = w * (planetary ? 0.44 : 0.5);
    const y = h * 0.51;
    const post = seconds >= 0;
    const body = post ? shot.after : shot.before;
    const options = {
      yaw: 0,
      pitch: 0,
      zoom,
      center,
      time: post ? shot.event.time + seconds * (planetary ? 0.004 : 1 / SECONDS_PER_DAY) : 0,
      now: seconds * 1000,
      pixelRatio: Math.min(dpr, 1),
      light: [0.5, 0.8, 0.3],
      comparison: !post,
    };
    options.rotationTime = shot.event.time;
    if (post) {
      options.replayImpact = shot.effect;
      if (planetary)
        renderer.drawGenesis(context, body, [], x, y, r, {
          ...options,
          viewport: [w, h],
          contactSeconds: seconds,
          projectile: shot.source,
          contactNormal: shot.event.normal,
        });
      else {
        renderer.draw(context, body, x, y, r, options);
        renderer.drawImpactOverlay(context, body, x, y, r, options);
      }
    } else {
      const { q, targetTide, sourceTide } = approachFrame(
        shot,
        (-seconds / approachSeconds) * (shot.path.length - 1),
      );
      renderer.draw(context, body, x, y, r, { ...options, tide: targetTide });
      renderer.draw(
        context,
        shot.source,
        x + (q[0] - center[0]) * r * zoom,
        y - (q[2] - center[1]) * r * zoom,
        Math.max(2.3, (r * zoom * shot.source.radius) / body.radius),
        { ...options, tide: sourceTide, center: [0, 0], zoom: 1 },
      );
    }
  }
  function render(now) {
    if (playing && last !== null)
      seconds = Math.min(endSeconds, seconds + Math.min(0.25, Math.max(0, (now - last) / 1000)));
    last = now;
    if (seconds >= endSeconds) playing = false;
    slider.value = String(seconds);
    const value = (seconds > 0 ? '+' : '') + seconds.toFixed(1).replace('.', ',') + ' s';
    $('study-clock').textContent = value;
    slider.setAttribute('aria-valuetext', value + ' de reprodução');
    play.textContent = playing ? 'Pausar' : seconds >= endSeconds ? 'Repetir' : 'Reproduzir';
    $('study-availability').hidden = renderer.available;
    const key = [
      planetary,
      seconds,
      canvases[0].clientWidth,
      canvases[0].clientHeight,
      renderer.materialRevision,
      renderer.earthReady,
      renderer.available,
      window.devicePixelRatio,
    ].join('/');
    if (key !== lastFrame && renderer.available) {
      canvases.forEach((canvas, i) => paint(canvas, pair[i]));
    }
    lastFrame = key;
  }
  pairSelector.onchange = select;
  slider.oninput = () => {
    seconds = Number(slider.value);
    playing = false;
  };
  play.onclick = () => {
    if (seconds >= endSeconds) seconds = -approachSeconds;
    playing = !playing;
    last = null;
  };
  $('study-restart').onclick = () => {
    seconds = -approachSeconds;
    playing = !renderer.reducedMotion;
    last = null;
  };
  dialog.addEventListener('close', () => {
    playing = false;
  });
  return {
    open() {
      dialog.showModal();
      select();
    },
    render,
  };
}
export { encounter, approachFrame, create };
