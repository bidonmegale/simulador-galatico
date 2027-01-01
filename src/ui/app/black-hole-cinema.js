import { KM_PER_AU } from '../../core/physics/units.js';
import { accretionAt } from '../../domain/stars/accretion.js';
import { getPlanetRenderer } from '../../infrastructure/browser/services.js';
import { ease } from '../genesis/timing.js';
import { ringExtent } from './apparent-size.js';
import { drawBlackHoleLight } from './black-hole-light.js';
import { drawStellarFrame } from './stellar-optics.js';

export const collapseSeconds = 8;
export const encounterSeconds = 9;
const turn = 2 * Math.PI;

// A prévia sem WebGL conserva a cor do globo e os dois lados dos anéis.
function drawFallback(ctx, body, radius, pitch) {
  const profile = getPlanetRenderer().profile(body);
  const outer = ringExtent(profile);
  const rings = (front) => {
    if (outer <= 1) return;
    const count = profile.ringCount ?? 9;
    const width = (outer - 1.18) / count;
    ctx.save();
    ctx.rotate((-profile.tilt * Math.PI) / 180);
    ctx.scale(radius, radius * (0.23 + 0.65 * Math.abs(Math.sin(pitch))));
    ctx.lineWidth = width * 0.77;
    for (let i = 0; i < count; i++) {
      ctx.strokeStyle = i % 3 ? '#ead7bcd9' : '#fff5e6';
      ctx.beginPath();
      ctx.arc(0, 0, outer - (i + 0.5) * width, front ? 0 : Math.PI, front ? Math.PI : turn);
      ctx.stroke();
    }
    ctx.restore();
  };
  rings(false);
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, turn);
  ctx.fillStyle = body.color;
  ctx.fill();
  if (profile.type === 3 || profile.type === 4) {
    ctx.clip();
    ctx.rotate((-profile.tilt * Math.PI) / 180);
    ctx.scale(radius, radius);
    for (let i = -9; i <= 9; i++) {
      ctx.fillStyle = i % 3 ? '#fff3d944' : '#fffff099';
      ctx.fillRect(-1, i / 10, 2, 0.045 + 0.025 * Math.cos(i * 2.3));
    }
  }
  ctx.restore();
  rings(true);
}

function drawMatter(ctx, body, radius, seconds, view, renderer, rgba, width, height) {
  if (radius < 0.5) return;
  const stellar = body.kind === 'star';
  const pitch = stellar ? view.pitch : view.pitch - Math.PI / 2 + 0.15;
  function surface() {
    if (!renderer.available && stellar) return false;
    ctx.save();
    if (stellar) {
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.35, 0, turn);
      ctx.clip();
    }
    const drawn = renderer.draw(ctx, body, 0, 0, radius, {
      yaw: view.yaw + seconds * 0.18,
      pitch,
      roll: 0,
      zoom: 1,
      now: seconds * 1000,
      time: 0,
      cinematic: true,
      viewport: [width, height],
    });
    ctx.restore();
    return drawn;
  }
  if (body.kind === 'star') {
    drawStellarFrame(ctx, body, rgba, 0, 0, radius, [width, height], surface, null, seconds);
    if (!renderer.available) {
      const gas = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
      gas.addColorStop(0, '#fffde4de');
      gas.addColorStop(0.78, '#ffb449aa');
      gas.addColorStop(1, '#fe6c29a8');
      ctx.fillStyle = gas;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, turn);
      ctx.fill();
    }
  } else if (!surface()) drawFallback(ctx, body, radius, pitch);
}

// Trajetórias paramétricas em espiral. O tempo é o do filme, inclusive ao
// rever o evento. A projeção da matéria não participa do teste de captura.
function swirl(ctx, radius, seconds, yaw, pitch, amount) {
  if (amount <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.rotate(-0.22);
  ctx.scale(radius, radius * (0.43 + 0.48 * Math.abs(Math.sin(pitch))));
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 2.15);
  glow.addColorStop(0, '#ffe39dc4');
  glow.addColorStop(0.28, '#ff862063');
  glow.addColorStop(0.55, '#eb47211e');
  glow.addColorStop(1, '#f73f0000');
  ctx.globalAlpha = amount;
  ctx.fillStyle = glow;
  ctx.fillRect(-2.15, -2.15, 4.3, 4.3);
  // O raio diminui enquanto o plasma gira. A dispersão angular independente
  // do raio mantém a espiral contínua ao girar a câmera.
  for (let i = 1; i <= 410; i++) {
    const u = (i * 0.754877666 + 2 - seconds * 0.19) % 1;
    const orbit = 0.38 + u * 1.85;
    const scatter = Math.sin(i * 17.58) * 0.66 + Math.sin(i * 13.277) * 0.33;
    const angle = ((i % 3) * turn) / 3 + scatter + yaw + seconds * 1.4 - 5.8 * Math.log(orbit);
    const slope = 1 + 0.14 * Math.sin(i * 23);
    const haze = i % 5 === 0;
    ctx.strokeStyle = i % 4 ? '#ff661b' : '#ffe6b2';
    ctx.lineWidth = haze ? 0.087 : 0.003 + (i % 9) * 0.0017;
    ctx.globalAlpha = amount * ease(u / 0.16) * (1 - u) ** 1.6 * (haze ? 0.11 : 0.95);
    if (ctx.globalAlpha < 0.004) continue;
    const arc = 0.96 - u * 0.75;
    const end = orbit * (0.84 + u * 0.125);
    const mid = ((orbit + end) * 0.5) / Math.cos(arc * 0.5);
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * orbit, Math.sin(angle) * orbit * slope);
    ctx.quadraticCurveTo(
      Math.cos(angle + arc * 0.5) * mid,
      Math.sin(angle + arc * 0.5) * mid * slope,
      Math.cos(angle + arc) * end,
      Math.sin(angle + arc) * end * slope,
    );
    ctx.stroke();
  }
  ctx.restore();
}

export function drawCollapse(ctx, width, height, seconds, camera, star, renderer, rgba) {
  const { y, radius: base, yaw, pitch } = camera;
  const shrink = ease((seconds - 0.6) / 4.6);
  const reveal = ease((seconds - 4.1) / 1.6);
  const plasma = ease(seconds / 2.9) * (1 - ease((seconds - 5.1) / 2.9));
  ctx.save();
  ctx.translate(width / 2, y);
  const radius = base * (1 - 0.98 * shrink);
  if (reveal < 1) {
    ctx.save();
    ctx.rotate(-shrink * seconds * 0.4);
    drawMatter(ctx, star, radius, seconds, camera, renderer, rgba, width, height);
    ctx.restore();
  }
  swirl(ctx, base * (1 - 0.29 * shrink), seconds, yaw, pitch, plasma);
  if (reveal > 0) {
    const core = base * 0.51 * reveal;
    ctx.save();
    ctx.scale(core, core);
    // O anel transitório usa plasma da própria estrela. Ao fim, não sobra disco.
    drawBlackHoleLight(ctx, core, seconds, star.mass * 0.02 * plasma ** 8, yaw, pitch);
    ctx.restore();
  }
  ctx.restore();
  return seconds < 2
    ? 'Contração da estrela'
    : seconds < 4
      ? 'Rotação do plasma'
      : seconds < 6
        ? 'Distorção da luz'
        : seconds < collapseSeconds
          ? 'Formação do horizonte'
          : 'Buraco negro';
}

function drawStream(ctx, dx, dy, radius, seconds, strength, report) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // Curvar o jato de matéria entre a estrela e a borda interna do disco.
  const length = Math.max(1, Math.hypot(dx, dy));
  ctx.rotate(Math.atan2(dy, dx));
  const ejectedFraction = report.ejected / (report.captured + report.ejected);
  for (let i = 1; i <= 410; i++) {
    const u = (i * 0.618034 + seconds * 0.37) % 1;
    const spread = Math.sin(i * 32.41) * Math.cos(i * 1.11);
    const escape = (i * 0.75487766) % 1 < ejectedFraction;
    ctx.strokeStyle = escape ? '#a6dfff' : i % 4 ? '#ff842b' : '#fff6c3';
    ctx.lineWidth = radius * (0.006 + 0.004 * (i % 6));
    ctx.globalAlpha = strength * Math.sin(u * Math.PI) ** 0.5 * (i % 3 ? 0.23 : 0.6);
    ctx.beginPath();
    for (let j = 0; j <= 7; j++) {
      const t = Math.min(1, u + j * 0.012);
      const r = length * (1 - t) + radius * t * 1.23;
      const angle = t * t * 3.7;
      const width = radius * (0.44 * (1 - t) ** 2 + 0.06);
      if (escape) ctx.lineTo(length + t * radius * 3, spread * radius * (0.3 + t) + radius * t * t);
      else ctx.lineTo(r * Math.cos(angle), r * Math.sin(angle) * 0.85 + spread * width);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// A faixa logarítmica mantém visíveis a entrada em UA e o periastro em km,
// mesmo no encontro de dois horizontes com poucos quilômetros de raio.
function projectOrbit(scene, view, unit, fraction) {
  const { path, center, limits } = scene;
  const index = fraction * (path.length - 1);
  const a = path[Math.floor(index)],
    b = path[Math.ceil(index)];
  const theta =
    a.theta + (b.theta - a.theta) * (index % 1) + view.yaw + (center === limits.hole ? 0 : Math.PI);
  const distance = a.r + (b.r - a.r) * (index % 1);
  const limit = limits.thresholdKm / KM_PER_AU;
  const span = Math.log(path[0].r / limit);
  const projected = unit * (1 + (1.09 * Math.log(distance / limit)) / span);
  return [Math.cos(theta) * projected, -Math.sin(theta) * projected * Math.sin(view.pitch)];
}

function drawTrajectory(ctx, scene, view, unit, partial) {
  ctx.save();
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = partial === null ? '#8afbf1' : '#93e5ff88';
  ctx.lineWidth = partial === null ? 2 : 1.2;
  ctx.beginPath();
  const n = scene.path.length - 1;
  const end = partial === null ? n : Math.floor(n * partial);
  for (let i = 0; i <= end; i++) ctx.lineTo(...projectOrbit(scene, view, unit, i / n));
  ctx.stroke();
  if (partial === null) {
    ctx.fillStyle = '#ffce8e';
    ctx.beginPath();
    ctx.arc(...projectOrbit(scene, view, unit, 120 / n), 4, 0, turn);
    ctx.fill();
  }
  ctx.restore();
}

function drawLimit(ctx, unit, pitch) {
  ctx.save();
  ctx.strokeStyle = '#ffce8e90';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 5]);
  ctx.beginPath();
  ctx.ellipse(0, 0, unit, unit * Math.abs(Math.sin(pitch)), 0, 0, turn);
  ctx.stroke();
  ctx.restore();
}

function drawHole(ctx, radius, seconds, disk, view) {
  if (radius < 0.5) return;
  ctx.save();
  ctx.scale(radius, radius);
  drawBlackHoleLight(ctx, radius, seconds, disk, view.yaw, view.pitch);
  ctx.restore();
}

export function drawBlackHoleEncounter(
  ctx,
  width,
  height,
  seconds,
  camera,
  normal,
  scene,
  time,
  renderer,
  rgba,
) {
  const { limits, remnant, report } = scene;
  const { hole, other, binary } = limits;
  const view = camera ?? normal;
  const aiming = seconds === null;
  const clock = seconds ?? 0;
  const phase = clock / encounterSeconds;
  const approach = remnant ? Math.min(1, phase / 0.46) : phase;
  const feeding = remnant ? ease((phase - 0.32) / 0.56) : 0;
  const mobile = width <= 760 && height > width;
  const unit = camera
    ? camera.radius * (mobile ? 1.32 : 1)
    : Math.min(mobile ? width * 0.21 : normal.focal * 0.115, height * (mobile ? 0.084 : 0.17)) *
      normal.zoom;
  const [x, y] = projectOrbit(scene, view, unit, approach);
  const merger = binary && remnant ? ease((phase - 0.46) / 0.39) : 0;
  const compression = binary ? 1 - merger : 1 - feeding ** 3;
  // Espiral ilustrativa até a união das silhuetas. A decisão de fundir é
  // sempre a do encontro físico, inclusive quando a câmera vê uma sobreposição.
  const angle = turn * 1.35 * merger ** 1.4;
  const dx = (x * Math.cos(angle) - y * Math.sin(angle)) * compression,
    dy = (x * Math.sin(angle) + y * Math.cos(angle)) * compression;
  const centerX = camera ? width / 2 : normal.sx;
  const centerY = camera?.y ?? normal.sy;
  const radius = unit * (0.28 + 0.21 * (binary ? merger ** 2 : feeding));
  const disk = accretionAt(hole, time).disk;
  const finalDisk = remnant ? accretionAt(remnant, time).disk : disk;
  ctx.save();
  ctx.translate(centerX - dx * 0.43, centerY - dy * 0.43);
  if (aiming) drawLimit(ctx, unit, view.pitch);
  if (aiming || !remnant) drawTrajectory(ctx, scene, view, unit, aiming ? null : approach);
  const outer = other.kind === 'planet' ? ringExtent(getPlanetRenderer().profile(other)) : 1;
  const initialRadius = binary ? 0.24 : other.kind === 'star' ? 0.42 : Math.min(0.3, 0.56 / outer);
  const size = unit * initialRadius * (1 - (binary ? merger ** 5 : feeding ** 1.18));
  if (size > 0.5) {
    ctx.save();
    ctx.translate(dx, dy);
    if (binary) drawHole(ctx, size, clock, accretionAt(other, time).disk, view);
    else {
      const stretch = 0.46 * ease((phase - 0.22) / 0.36) * (remnant ? 1 : 0);
      const bearing = Math.atan2(dy, dx);
      ctx.rotate(bearing);
      ctx.scale(1 + stretch, 1 - stretch * 0.56);
      ctx.rotate(-bearing);
      drawMatter(ctx, other, size, clock, view, renderer, rgba, width, height);
    }
    ctx.restore();
  }
  if (remnant && !binary) {
    const strength = ease((phase - 0.24) / 0.27) * (1 - ease((phase - 0.73) / 0.21));
    if (strength > 0) drawStream(ctx, dx, dy, radius, clock, strength, report);
  }
  drawHole(ctx, radius, clock, disk + (finalDisk - disk) * (binary ? merger : feeding ** 3), view);
  ctx.restore();
  if (aiming) return 'Mira';
  if (phase < 0.22) return 'Aproximação';
  if (!remnant)
    return phase < 0.64
      ? 'Passagem próxima'
      : report.outcome === 'escape'
        ? 'Ejeção'
        : 'Órbita ligada';
  if (binary)
    return phase < 0.55
      ? 'Aproximação dos horizontes'
      : phase < 0.9
        ? 'Fusão aproximada'
        : 'Buraco negro resultante';
  if (phase < 0.46) return 'Deformação por marés';
  if (phase < 0.68)
    return report.outcome === 'disruption' ? 'Fragmentação por marés' : 'Captura de matéria';
  return report.captured > 0 ? 'Disco de acreção' : 'Dispersão dos fragmentos';
}
