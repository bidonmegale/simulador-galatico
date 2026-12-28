import { breakupDays } from '../../domain/stars/model.js';
// Approximate stellar bloom in screen space. Draw before the disk to preserve
// sunspots and use screen blending so the light cannot darken other surfaces.
function drawStellarOptics(context, color, rgba, x, y, radius, viewport) {
  const [width, height] = viewport;
  if (radius <= 0) return;
  const coverage = radius / Math.min(width, height);
  const detail = Math.min(1, coverage * 6);
  const exposure = 1 / (1 + 4 * coverage * coverage);
  const reach = radius * (7 - 4.7 * detail);
  context.save();
  context.globalCompositeOperation = 'screen';
  const halo = context.createRadialGradient(x, y, radius * 0.96, x, y, reach);
  halo.addColorStop(0, rgba(color, 0.31 + detail * 0.29));
  halo.addColorStop(0.09, rgba(color, 0.15 + detail * 0.09));
  halo.addColorStop(0.32, rgba(color, 0.06 + detail * 0.026));
  halo.addColorStop(1, rgba(color, 0));
  context.fillStyle = halo;
  context.fillRect(x - reach, y - reach, reach * 2, reach * 2);

  // Lens reflections lie along the line through the optical centre. Suppress
  // them for map markers, centred stars and sources outside the viewport.
  const dx = width / 2 - x;
  const dy = height / 2 - y;
  const edge = Math.min(x, width - x, y, height - y);
  const offset = Math.min(1, Math.hypot(dx, dy) / (width * 0.22));
  const strength = exposure * detail * offset * Math.min(1, edge / radius);
  if (strength > 0.01) {
    for (const [distance, scale] of [
      [1.54, 0.17],
      [1.88, 0.048],
      [2.42, 0.32],
    ]) {
      const cx = x + dx * distance;
      const cy = y + dy * distance;
      const size = radius * scale;
      const ghost = context.createRadialGradient(cx, cy, 0, cx, cy, size);
      ghost.addColorStop(0, rgba(color, strength * 0.024));
      ghost.addColorStop(0.84, rgba(color, strength * 0.06));
      ghost.addColorStop(1, rgba(color, 0));
      context.fillStyle = ghost;
      context.fillRect(cx - size, cy - size, size * 2, size * 2);
    }
  }
  context.restore();
}

export function drawStellarFrame(
  ctx,
  star,
  rgba,
  x,
  y,
  radius,
  viewport,
  drawSurface,
  activity,
  seconds,
) {
  const spin = Math.min(
    1,
    breakupDays(star.radius, star.mass) / (star.rotation_period_days ?? 25.05),
  );
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 1 - 0.23 * spin ** 2);
  ctx.translate(-x, -y);
  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0.08, (star.luminosity_solar ?? 1) ** 0.35));
  drawStellarOptics(ctx, star.color, rgba, x, y, radius, viewport);
  ctx.restore();
  if (!drawSurface()) {
    ctx.fillStyle = star.color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.translate(x, y);
  ctx.scale(radius, radius);
  ctx.globalCompositeOperation = 'screen';
  const light = Math.log10(star.luminosity_solar ?? 1);
  if (light > 0 || spin > 0.05) {
    ctx.fillStyle = rgba(star.color, Math.min(0.55, Math.max(0, light * 0.13) + spin * 0.24));
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
  }
  if (activity || spin > 0.15) drawPlasma(ctx, star.color, rgba, activity, seconds, spin);
  ctx.restore();
}

// O plasma é ilustrativo. A animação nunca altera o relógio orbital.
function drawPlasma(ctx, color, rgba, activity, seconds, spin) {
  ctx.rotate(-0.55);
  const phase = seconds * 1.6;
  const arcs = Math.floor(spin * 12) + (activity === 'arc' ? 1 : 0);
  for (let i = 0; i < arcs; i++) {
    const height =
      (i === 0 && activity === 'arc' ? 0.91 : 0.24 * spin) * (1 + 0.13 * Math.sin(phase + i));
    ctx.save();
    ctx.rotate(i * 2.4);
    for (let strand = 0; strand < 12; strand++) {
      ctx.lineWidth = 0.011;
      ctx.strokeStyle = strand === 5 ? '#fff7de' : rgba(color, 0.32);
      ctx.beginPath();
      ctx.moveTo(0.88, -0.25);
      ctx.bezierCurveTo(
        1 + height,
        -0.65 + strand * 0.03,
        1 + height * 0.8,
        0.63 - strand * 0.02,
        0.9,
        0.22,
      );
      ctx.stroke();
    }
    ctx.restore();
  }
  if (activity === 'flare' || activity === 'cme') {
    const size = 0.58 + 0.15 * Math.sin(phase * 2);
    const glow = ctx.createRadialGradient(0.91, 0, 0, 0.91, 0, size);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.22, '#fff1ac');
    glow.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0.91 - size, -size, 2 * size, 2 * size);
    for (let i = 0; i < 110; i++) {
      const u = (i * 0.618 + seconds * 0.29) % 1;
      const angle = Math.sin(i * 37) * 0.52;
      const length = activity === 'cme' ? 1.32 : 0.52;
      ctx.strokeStyle = rgba(color, (1 - u) * 0.85);
      ctx.lineWidth = 0.006 + (i % 5) * 0.002;
      ctx.beginPath();
      for (const t of [u, u + 0.12])
        ctx.lineTo(0.91 + length * t * Math.cos(angle), t * Math.sin(angle) * 1.25);
      ctx.stroke();
    }
  }
}
