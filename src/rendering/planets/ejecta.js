import { getLab } from '../../infrastructure/browser/services.js';
import { randomImpact, dot3, impactBasis, unit3 } from './vectors.js';
import { ease01 } from './timing.js';

function ejectaGravity(effect) {
  return Math.max(0.5, Math.min(2, Math.sqrt((effect?.gravity || 9.81) / 9.81)));
}
function ejectaPosition(effect, age, index) {
  const scale = effect.scale || 0.035;
  const seed = randomImpact(index);
  const delay = 0.05 + randomImpact(index + 70) * 0.35;
  const t = age - delay;
  if (t <= 0) return null;
  const gravity = scale * 4 * ejectaGravity(effect);
  const upward = scale * (3 + seed * 7);
  const flow = index >= 12 && index % 3 === 0 && effect.streamDirection;
  const radial = flow ? dot3(flow, effect.point) : 1;
  const sideways = flow
    ? upward / Math.max(0.01, radial)
    : scale * (1.5 + randomImpact(index + 20) * 4);
  const height = upward * t - 0.5 * gravity * t * t;
  if (height <= 0) return null;
  const frame = impactBasis(effect.point);
  const azimuth = index * 2.399963 + seed * 0.4;
  const drift = effect.obliquity || 0;
  const lateral = flow
    ? flow.map((v, k) => v - frame.normal[k] * radial)
    : frame.tangent.map(
        (v, k) =>
          v * Math.cos(azimuth) +
          frame.across[k] * Math.sin(azimuth) +
          (effect.tangent?.[k] || 0) * drift * 1.6,
      );
  const length = Math.hypot(...lateral);
  const angle = sideways * t * length;
  const tangent = lateral.map((v) => v / (length || 1));
  // A lifted clast slows its angular sweep as the lever arm grows. Bound
  // fragments should fall back near the fan, never draw several revolutions.
  const arc = effect.giant ? 1.88 * Math.atan(angle / 1.88) : angle;
  const altitude = effect.giant ? 1.55 * Math.log1p(height / 1.55) : height;
  const direction = frame.normal.map((v, k) => v * Math.cos(arc) + tangent[k] * Math.sin(arc));
  return {
    position: direction.map((v) => v * (1 + altitude)),
    height: altitude,
    progress: t / ((2 * upward) / gravity),
    seed,
  };
}
function giantSolidEjecta(effect, material) {
  if (!(effect.event.ejected_mass_solar > 0)) return false;
  if (material !== 'gas') return true;
  if (effect.projectile) return !getLab().giant(effect.projectile);
  const source = effect.event.pre_contact?.projectile;
  if (!source) return false;
  return !getLab().giant({
    kind: 'planet',
    radius: source.radius_km,
    mass: source.mass_solar,
    exoplanet_class: source.composition,
  });
}

// As mesmas posições delimitam o recorte visível e alimentam o shader.
export function ejectaSlabs(effect, age, material, plates = []) {
  const count = 12;
  const slabs = new Float32Array(count * 4);
  for (const { slot, position, axis } of plates)
    slabs.set([...position, Math.hypot(...axis)], 4 * slot);
  const mineral = material === 'gas' ? 0.55 : material === 'water' ? 0.85 : 1;
  const scale = effect.contactScale * (0.85 + 0.35 * effect.strength) * mineral;
  // Os blocos maiores acompanham o material mais lento perto da origem.
  const blast = { ...effect, scale: scale * 0.24 };
  const first = effect.armPaths?.some((path) => path.plate) ? 2 : 0;
  for (let i = first; i < count; i++) {
    const piece = ejectaPosition(blast, age * 0.72, i);
    if (!piece) continue;
    const size =
      scale * (0.065 + 0.065 * piece.seed) * ease01(age / 0.48) * (1 - ease01((age - 6) / 4));
    slabs.set([...piece.position, size], 4 * i);
  }
  return slabs;
}

function ejectaLanding(effect, index) {
  const scale = effect.scale || 0.035;
  const seed = randomImpact(index);
  const gravity = scale * 4 * ejectaGravity(effect);
  const flight = (2 * scale * (3 + seed * 7)) / gravity;
  const delay = 0.05 + randomImpact(index + 70) * 0.35;
  const sample = ejectaPosition(effect, delay + flight - 1e-6, index);
  return { age: delay + flight, position: unit3(sample.position), seed };
}
// Thin ejecta curtains follow ballistic motion on the sphere, with ragged fingers.
function ejectaCurtain(effect, age, phase, layer = 1, frame = impactBasis(effect.point)) {
  if (age <= 0 || age >= 3.8) return null;
  const scale = effect.scale || 0.035;
  const azimuth = frame.tangent.map(
    (v, k) => v * Math.cos(phase) + frame.across[k] * Math.sin(phase),
  );
  const bias = effect.tangent ? dot3(azimuth, effect.tangent) * (effect.obliquity || 0) : 0;
  const fold =
    0.5 + 0.5 * Math.sin(phase * 11 + 1.9 * Math.sin(phase * 3) + 0.7 * Math.cos(phase * 7));
  const angle = scale * (0.48 + age * (1.05 + layer * (1.32 + 0.55 * fold))) * (1 + bias * 0.65);
  const height =
    scale * layer * Math.max(0, age * (2.6 + 2.6 * fold - 1.45 * ejectaGravity(effect) * age));
  return frame.normal.map(
    (v, k) => (1 + height) * (v * Math.cos(angle) + azimuth[k] * Math.sin(angle)),
  );
}
function clipToHorizon(hidden, exposed) {
  // Clip the strip where it emerges from behind the globe's horizon.
  let lo = 0;
  let hi = 1;
  for (let step = 0; step < 6; step++) {
    const t = (lo + hi) * 0.5;
    if (isVisiblePoint(hidden.map((v, k) => v + (exposed[k] - v) * t))) hi = t;
    else lo = t;
  }
  for (let k = 0; k < 3; k++) hidden[k] += (exposed[k] - hidden[k]) * hi;
}
// Sort the translucent folds from back to front in the current view.
function drawEjectaCurtain(context, effect, age, material, base, project, screen, lowDetail) {
  const count = lowDetail ? 64 : 144;
  const frame = impactBasis(effect.point);
  const fade = ease01(age / 0.18) * (1 - ease01((age - 1.25) / 2.55)) * Math.min(1, effect.power);
  const water = material === 'water';
  const airless = material === 'vacuum';
  const panels = [];
  let previous;
  for (let j = 0; j <= count; j++) {
    const phase = (j / count) * Math.PI * 2;
    const foot = project(ejectaCurtain(effect, age, phase, 0, frame));
    const lip = project(ejectaCurtain(effect, age, phase, 1, frame));
    // Once a fold lands its projected lip can still be far from the
    // foot. Fade by physical height before clipping to avoid flat wedges.
    const lift = ease01((Math.hypot(...lip) - 1) / (effect.scale * 0.75));
    const footVisible = isVisiblePoint(foot);
    const lipVisible = isVisiblePoint(lip);
    if (footVisible && !lipVisible) clipToHorizon(lip, foot);
    if (lipVisible && !footVisible) clipToHorizon(foot, lip);
    const section = {
      foot: screen(foot),
      lip: screen(lip),
      z: lip[2],
      visible: footVisible || lipVisible,
      lift,
    };
    if (previous?.visible && section.visible && previous.lift && section.lift)
      panels.push({ a: previous, b: section, depth: previous.z + section.z, phase });
    previous = section;
  }
  panels.sort((a, b) => a.depth - b.depth);
  context.save();
  context.lineJoin = 'round';
  context.lineCap = 'round';
  const hot = Math.exp(-age * 1.8);
  context.fillStyle = water ? '#a3daea' : airless ? '#b8aa99' : '#c49a74';
  context.strokeStyle = water
    ? '#e2fbff'
    : `rgb(255,${Math.round(183 + 43 * hot)},${Math.round(121 + 32 * hot)})`;
  context.lineWidth = Math.max(0.5, Math.min(2, base * 0.035));
  for (const { a, b, phase } of panels) {
    const rib = 0.5 + 0.5 * Math.cos(phase * 19 + 1.6 * Math.sin(phase * 5));
    const opacity = fade * Math.min(a.lift, b.lift) * (1 - ease01((age - 1.25) / 1.5));
    context.globalAlpha = opacity * (0.04 + 0.19 * rib);
    context.beginPath();
    context.moveTo(...a.foot);
    context.lineTo(...a.lip);
    context.lineTo(...b.lip);
    context.lineTo(...b.foot);
    context.closePath();
    context.fill();
    context.globalAlpha = opacity * (water ? 0.48 : 0.18 + 0.34 * hot) * rib;
    context.beginPath();
    context.moveTo(...a.lip);
    context.lineTo(...b.lip);
    context.stroke();
  }
  context.restore();
}
// Great-circle front: used by the GPU scene overlay.
function impactFront(effect, age, phase) {
  if (age < 0 || age >= 18) return null;
  const frame = impactBasis(effect.point);
  const scale = effect.scale || 0.035;
  const angle = Math.min(Math.PI * 0.85, scale * (1 + 5 * Math.sqrt(age + 0.001)));
  const ripple = 1 + 0.018 * Math.sin(phase * 13 + age * 0.7) + 0.012 * Math.sin(phase * 23 - age);
  const a = angle * ripple;
  const height = 1.002 + scale * 0.025 * Math.exp(-age * 0.5);
  return frame.normal.map(
    (v, k) =>
      height *
      (v * Math.cos(a) +
        (frame.tangent[k] * Math.cos(phase) + frame.across[k] * Math.sin(phase)) * Math.sin(a)),
  );
}
function isVisiblePoint(q) {
  const r2 = q[0] * q[0] + q[1] * q[1];
  return r2 >= 1 || q[2] >= Math.sqrt(1 - r2) - 0.003;
}

// Cached geography already includes the initial oceans. Flood only the remaining
// dry fraction, so full liquid coverage can still submerge every continent.

export {
  giantSolidEjecta,
  isVisiblePoint,
  ejectaPosition,
  ejectaGravity,
  ejectaLanding,
  impactFront,
  drawEjectaCurtain,
  ejectaCurtain,
};
