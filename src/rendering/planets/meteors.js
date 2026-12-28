import {
  auPerDayToKmPerSecond,
  DAYS_PER_JULIAN_YEAR,
  KM_PER_AU,
} from '../../core/physics/units.js';
import { getLab, getLabProfiles } from '../../infrastructure/browser/services.js';
import { randomImpact } from './vectors.js';

function visualNow() {
  return globalThis.performance?.now?.() || 0;
}
function craterHeat(body, crater, time) {
  if (crater.material && getLab()?.impactState)
    return getLab().impactState(body, crater, time).heat;
  const elapsed = Math.max(
    0,
    time - crater.time,
    crater.game_years == null
      ? 0
      : ((body.environment?.civilization?.years ?? crater.game_years) - crater.game_years) *
          DAYS_PER_JULIAN_YEAR,
  );
  return Math.exp(-elapsed / 10) * Math.min(1, crater.energy_j / 1e24);
}
function glowDisc(context, x, y, r, alpha, hot = true) {
  const glow = context.createRadialGradient(x, y, 0, x, y, Math.max(0.1, r));
  glow.addColorStop(0, `rgba(255,${hot ? 242 : 156},${hot ? 202 : 74},${Math.min(1, alpha)})`);
  glow.addColorStop(0.23, `rgba(255,151,51,${alpha * 0.65})`);
  glow.addColorStop(0.6, `rgba(235,61,17,${alpha * 0.23})`);
  glow.addColorStop(1, 'rgba(130,24,9,0)');
  context.fillStyle = glow;
  context.fillRect(x - r, y - r, r * 2, r * 2);
}
// Isothermal atmosphere for the entry visual. Heights in km, speed in km/s.
function entryStrength(body, altitude, speed) {
  const air = body.environment || getLabProfiles()?.[body.name];
  if (!air?.dry_pressure_bar || !(speed > 0)) return 0;
  const gasConstant = 8314.46 / (air.molecular_mass || 29);
  const thermal = gasConstant * air.temperature_k;
  const gravity = ((1.3271244e11 * body.mass) / (body.radius * body.radius)) * 1000;
  const density =
    ((air.dry_pressure_bar * 1e5) / thermal) *
    Math.exp((-Math.max(0, altitude) * 1000 * gravity) / thermal);
  return -Math.expm1(-Math.sqrt(density / 1.225) * (speed / 20) ** 2);
}
function incomingStrength(body, meteor) {
  const distance = Math.hypot(...meteor.position.map((v, k) => v - body.position[k])) * KM_PER_AU;
  const speed = auPerDayToKmPerSecond(
    Math.hypot(...meteor.velocity.map((v, k) => v - body.velocity[k])),
  );
  return entryStrength(body, distance - body.radius - meteor.radius, speed);
}
function projectileMix(source) {
  const mix = source?.composition;
  return [
    (mix?.water ?? (source?.kind === 'comet' ? 70 : 0)) / 100,
    (mix?.metal ?? (source?.kind === 'comet' ? 5 : 0)) / 100,
  ];
}
function drawMeteorHead(
  context,
  x,
  y,
  dx,
  dy,
  size,
  now = 0,
  reduced = false,
  strength = 1,
  source,
) {
  const [ice, metal] = projectileMix(source);
  const icy = ice > 0.25;
  // The diffuse coma persists above the atmosphere. Plasma below still
  // follows air density, even when the nucleus is a mixture of ice and rock.
  if (ice > 0) {
    context.save();
    context.globalCompositeOperation = 'lighter';
    const r = size * (4 + ice * 5);
    const mist = context.createRadialGradient(x, y, 0, x, y, r);
    mist.addColorStop(0, '#e4ffff');
    mist.addColorStop(0.24, '#6eeaff91');
    mist.addColorStop(1, '#438cff00');
    context.globalAlpha *= ice * (reduced ? 0.45 : 0.85);
    context.fillStyle = mist;
    context.fillRect(x - r, y - r, 2 * r, 2 * r);
    context.restore();
  }
  context.save();
  context.translate(x, y);
  context.rotate(reduced ? 0.3 : now * 0.00048);
  context.scale(size, size);
  context.fillStyle = icy ? '#9abeca' : metal > 0.5 ? '#b5b9c7' : '#aca49a';
  context.beginPath();
  context.moveTo(-1.12, -0.23);
  context.lineTo(-0.65, -0.78);
  context.lineTo(0.14, -0.89);
  context.lineTo(0.88, -0.46);
  context.lineTo(1.05, 0.27);
  context.lineTo(0.54, 0.72);
  context.lineTo(-0.31, 0.86);
  context.lineTo(-0.92, 0.46);
  context.closePath();
  context.fill();
  if (size > 2) {
    context.fillStyle = icy ? '#e2ffff' : '#c9c0af';
    context.beginPath();
    context.moveTo(-0.65, -0.78);
    context.lineTo(0.14, -0.89);
    context.lineTo(0.42, -0.31);
    context.lineTo(-0.38, -0.12);
    context.closePath();
    context.fill();
    context.fillStyle = '#91897e';
    context.beginPath();
    context.moveTo(-0.92, 0.46);
    context.lineTo(-0.38, -0.12);
    context.lineTo(0.33, 0.39);
    context.lineTo(-0.31, 0.86);
    context.closePath();
    context.fill();
  }
  context.restore();
  if (!(strength > 0.001)) return;
  const norm = Math.hypot(dx, dy);
  if (norm < 0.0001) {
    context.save();
    context.globalCompositeOperation = 'lighter';
    glowDisc(context, x, y, size * 4, 0.65 * strength);
    context.restore();
    return;
  }
  dx /= norm;
  dy /= norm;
  const length = size * (reduced ? 7 : 20) * Math.sqrt(strength);
  const tailX = x - dx * length;
  const tailY = y - dy * length;
  context.save();
  context.globalCompositeOperation = 'lighter';
  context.globalAlpha *= strength;
  const tail = context.createLinearGradient(x, y, tailX, tailY);
  tail.addColorStop(0, '#fffcef');
  tail.addColorStop(0.12, icy ? '#b4faffed' : metal > 0.5 ? '#fff3b5ed' : '#ffc16dd9');
  tail.addColorStop(0.5, icy ? '#4cbfff88' : '#f7612c70');
  tail.addColorStop(1, icy ? '#425fff00' : '#a22d1500');
  // A textured, widening wake. The same traveling eddies bend the
  // hot core and the cooler gas around it at different amplitudes.
  const wave = (t, phase) =>
    Math.sin(t * 13 - now * 0.006 + phase) + 0.43 * Math.sin(t * 29 - now * 0.01 + phase * 2);
  const steps = reduced ? 6 : 24;
  for (let layer = reduced ? 0 : 2; layer >= 0; layer--) {
    context.save();
    context.globalAlpha *= [0.82, 0.26, 0.12][layer];
    context.fillStyle = tail;
    context.beginPath();
    for (const side of [-1, 1])
      for (let k = 0; k <= steps; k++) {
        const t = side < 0 ? k / steps : 1 - k / steps;
        const ripple = reduced ? 0 : wave(t, side + layer) * t;
        const width = (0.79 + t * (1.2 + ice) + layer * (0.33 + 1.65 * t)) * (1 - t ** 1.6);
        const bend =
          size * (side * width * (1 + 0.36 * ripple) + (reduced ? 0 : 0.41 * t * wave(t, 0.4)));
        const px = x - dx * length * t - dy * bend;
        const py = y - dy * length * t + dx * bend;
        if (side < 0 && !k) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
    context.closePath();
    context.fill();
    context.restore();
  }
  if (!reduced) {
    for (let strand = 0; strand < 7; strand++) {
      context.strokeStyle = tail;
      context.lineWidth = Math.max(0.35, size * (strand < 2 ? 0.12 : 0.19));
      context.beginPath();
      for (let k = 0; k <= 18; k++) {
        const t = k / 18;
        const envelope = Math.sin(t * Math.PI);
        const bend =
          (strand - 3) * size * t * (0.65 + 0.42 * ice) +
          wave(t, strand * 1.8) * size * 0.57 * envelope;
        const px = x - dx * length * t - dy * bend;
        const py = y - dy * length * t + dx * bend;
        if (k) context.lineTo(px, py);
        else context.moveTo(px, py);
      }
      context.stroke();
    }
    // Bow-shaped ionized air around the leading edge, aligned with flight.
    context.strokeStyle = 'rgba(180,222,255,.55)';
    context.lineWidth = Math.max(0.5, size * 0.12);
    context.beginPath();
    context.moveTo(x - dx * size - dy * size * 1.8, y - dy * size + dx * size * 1.8);
    context.quadraticCurveTo(
      x + dx * size * 2.1,
      y + dy * size * 2.1,
      x - dx * size + dy * size * 1.8,
      y - dy * size - dx * size * 1.8,
    );
    context.stroke();
  }
  glowDisc(context, x, y, size * 5, 0.6);
  context.fillStyle = '#fff9df';
  context.beginPath();
  context.arc(x, y, size * 0.65, 0, Math.PI * 2);
  context.fill();
  if (!reduced)
    for (let i = 0; i < 9; i++) {
      const f = (i * 0.173 + now * 0.00042) % 1;
      const side = Math.sin(i * 7.3);
      const scatter = side * size * (1.1 * f + 6 * f * f);
      const lag = length * f * (0.65 + i * 0.045);
      const sx = x - dx * lag - dy * scatter;
      const sy = y - dy * lag + dx * scatter;
      const heat = Math.sin(Math.PI * f);
      const wake = size * (0.42 + 2.2 * heat) * (0.4 + randomImpact(i));
      context.strokeStyle = icy
        ? `rgba(171,240,255,${heat * 0.75})`
        : `rgba(255,${155 + i * 8},90,${heat * 0.62})`;
      context.lineWidth = Math.max(0.5, size * 0.22);
      context.beginPath();
      context.moveTo(sx, sy);
      context.lineTo(
        sx - dx * wake - dy * side * wake * 0.36,
        sy - dy * wake + dx * side * wake * 0.36,
      );
      context.stroke();
      if (!icy || i % 3 === 0) glowDisc(context, sx, sy, size * 2, heat * 0.45);
    }
  context.restore();
}

export {
  glowDisc,
  visualNow,
  craterHeat,
  projectileMix,
  drawMeteorHead,
  entryStrength,
  incomingStrength,
};
