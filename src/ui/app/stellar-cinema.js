import { KM_PER_AU, EARTH_MASS_IN_SOLAR_MASSES } from '../../core/physics/units.js';
import { drawStellarFrame } from './stellar-optics.js';
import { drawCompanionEncounter } from './stellar-merger.js';

export const encounterSeconds = 8.2;
export const contactFraction = 0.64;

function circle(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fill();
}

function plasma(ctx, radius, phase, scale) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 1 - phase;
  const reach = radius * scale;
  const flare = ctx.createRadialGradient(0, 0, 0, 0, 0, reach * 0.8);
  flare.addColorStop(0, '#fffce6');
  flare.addColorStop(0.22, '#ffba47b0');
  flare.addColorStop(1, '#ff480000');
  circle(ctx, 0, 0, reach * 0.8, flare);
  for (let i = 0; i < 180; i++) {
    const t = (i * 0.618034) % 1;
    const spread = Math.sin(i * 37) * 0.64;
    const length = reach * (0.15 + Math.sin(phase * Math.PI) * 1.3) * (0.18 + t);
    ctx.strokeStyle = i % 6 ? '#ff822b36' : '#fff1a480';
    ctx.lineWidth = 1 + reach * 0.026 * (1 - t);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(
      length * 0.65,
      spread * length * 0.4,
      length * (1 - 0.6 * phase),
      spread * length,
    );
    ctx.stroke();
  }
  circle(ctx, 0, 0, reach * 0.3 * (1 - phase), '#fffadc');
  ctx.beginPath();
  ctx.arc(-radius, 0, radius, 0, 2 * Math.PI);
  ctx.clip();
  for (let i = 0; i < 3; i++) {
    const wave = phase - i * 0.12;
    if (wave < 0) continue;
    ctx.beginPath();
    ctx.arc(0, 0, reach * wave * 2, 0, 2 * Math.PI);
    ctx.lineWidth = 3 + i * 2;
    ctx.strokeStyle = '#ffe7a7aa';
    ctx.stroke();
  }
  ctx.restore();
}

export function drawEncounter(ctx, width, height, scene, progress, renderer, rgba, camera, normal) {
  if (scene.companion)
    return drawCompanionEncounter(
      ctx,
      width,
      height,
      scene,
      progress,
      contactFraction,
      encounterSeconds,
      renderer,
      rgba,
      camera,
      normal,
    );
  const { path, star, source, material, radius, mass, report, rocheKm } = scene;

  const aiming = progress === null;
  const contact = report.incorporated > 0;
  const flight = aiming ? 0 : Math.min(1, progress / (contact ? contactFraction : 1));
  const sample = flight * (path.length - 1);
  const a = path[Math.floor(sample)],
    b = path[Math.ceil(sample)];
  const blend = sample % 1;
  const distance = a.r + (b.r - a.r) * blend;
  const starAU = star.radius / KM_PER_AU;
  const yaw = camera?.yaw ?? normal.yaw;
  const pitch = camera?.pitch ?? normal.pitch;
  const theta = a.theta + (b.theta - a.theta) * blend + yaw;
  const dx = Math.cos(theta),
    dy = -Math.sin(theta) * Math.sin(pitch);
  const bearing = Math.atan2(dy, dx);
  let scale, cx, cy;
  if (camera) {
    // Enquadrar os dois corpos na aproximação e aproximar a câmera da
    // fotosfera à medida que a separação diminui.
    const fit = Math.min(width * 0.82, height * 0.52) / (distance + starAU);
    scale = Math.min(
      camera.radius / starAU,
      (fit * camera.radius) / Math.min(width * 0.197, height * 0.251),
    );
    cx = camera.x - dx * (distance - starAU) * scale * 0.34;
    cy = camera.y - dy * (distance - starAU) * scale * 0.42;
  } else {
    const [left, right, bottom, top] = path.reduce(
      (box, p) => [
        Math.min(box[0], p.x),
        Math.max(box[1], p.x),
        Math.min(box[2], p.y),
        Math.max(box[3], p.y),
      ],
      [-starAU, starAU, -starAU, starAU],
    );
    const space = width <= 760 ? width * 0.81 : Math.max(100, (normal.focal / 1.98) * 0.85);
    scale = Math.min(
      space / (right - left),
      (height * (width <= 760 ? 0.15 : 0.43)) / (top - bottom),
    );
    cx = normal.sx - ((left + right) / 2) * scale;
    cy = normal.sy + ((top + bottom) / 2) * scale;
    // Manter a estrela no lugar ao ampliar ou girar a órbita.
    scale *= normal.zoom;
  }
  const r = starAU * scale;
  const options = {
    yaw,
    pitch,
    roll: 0,
    zoom: 1,
    now: (progress ?? 0) * encounterSeconds * 1000,
    time: 0,
    cinematic: true,
    viewport: [width, height],
  };
  ctx.save();
  drawStellarFrame(
    ctx,
    star,
    rgba,
    cx,
    cy,
    r,
    [width, height],
    () => renderer.available && renderer.draw(ctx, star, cx, cy, r, options),
    null,
    (progress ?? 0) * encounterSeconds,
  );
  if (aiming) {
    function projectOrbit(point) {
      const angle = point.theta + yaw;
      return [
        cx + point.r * scale * Math.cos(angle),
        cy - point.r * scale * Math.sin(angle) * Math.sin(pitch),
      ];
    }
    ctx.beginPath();
    for (const point of path) ctx.lineTo(...projectOrbit(point));
    ctx.setLineDash([8, 7]);
    ctx.strokeStyle = '#8afbf1';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);
    circle(ctx, ...projectOrbit(path[120]), 6, '#ffffff');
  }
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bearing);
  const offset = distance * scale * Math.hypot(dx, dy);
  ctx.translate(offset, 0);
  const size = Math.max(
    camera ? Math.min(width, height) * 0.026 : 6,
    Math.min(r * 0.55, (radius / KM_PER_AU) * scale),
  );
  const heat = aiming ? 0 : Math.max(0, Math.min(1, (4 - distance / starAU) / 3));
  const split = !aiming && distance * KM_PER_AU < rocheKm;
  let caption = aiming
    ? 'MIRA  /  PLANO ORBITAL'
    : flight > 0.5 && !contact
      ? 'Passagem próxima'
      : 'Encontro de mundos';
  if (contact && flight === 1) {
    const phase = (progress - contactFraction) / (1 - contactFraction);
    caption =
      phase < 0.4
        ? 'Pluma de impacto'
        : phase < 0.85
          ? 'Ondas na fotosfera'
          : 'Absorção pela estrela';
    ctx.translate(r * Math.hypot(dx, dy) - offset, 0);
    plasma(
      ctx,
      r,
      phase,
      Math.max(0.15, Math.min(1.2, 0.52 * (mass / EARTH_MASS_IN_SOLAR_MASSES) ** 0.17)),
    );
  } else {
    if (material !== 'rock' && heat > 0) {
      caption = 'Escape atmosférico';
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 90; i++) {
        const t = (i * 0.618034 + flight * 1.5) % 1;
        const drift = Math.sin(i * 13);
        const length = t * size * 10 * heat;
        ctx.strokeStyle = rgba('#ffab52', (1 - t) * heat * 0.45);
        ctx.lineWidth = size * (1 - t) * 0.13;
        ctx.beginPath();
        ctx.moveTo(0, drift * size);
        ctx.quadraticCurveTo(
          length * 0.38,
          drift * size * (1 + t),
          length,
          drift * size * (1 + 0.5 * t) + size * 0.3 * Math.sin(5 * t + flight * 10),
        );
        ctx.stroke();
      }
      ctx.restore();
    }
    const breakup = split
      ? Math.min(1, (rocheKm - distance * KM_PER_AU) / Math.max(1, rocheKm - report.distanceKm))
      : 0;
    if (split) {
      caption = 'Fragmentação por marés';
      for (let i = 0; i < 100; i++) {
        const spread = Math.sin(i * 23 + flight * 2);
        const fragment = size * (0.025 + (i % 9) * 0.013) * breakup;
        ctx.fillStyle = i % 3 ? '#ffad50' : '#fff5bf';
        ctx.beginPath();
        ctx.ellipse(
          spread * size * (1 + breakup * 2.5),
          Math.cos(i * 7) * size * (1 + breakup * 0.4),
          fragment * 1.9,
          fragment,
          spread * 0.25,
          0,
          2 * Math.PI,
        );
        ctx.fill();
      }
    }
    const core = size * (1 - breakup ** 3);
    if (core > 0.5) {
      ctx.scale(1 + breakup * 0.6, 1 - breakup * 0.22);
      ctx.rotate(-bearing);
      if (!source || !renderer.available || !renderer.draw(ctx, source, 0, 0, core, options))
        circle(ctx, 0, 0, core, source?.color ?? (material === 'gas' ? '#e6b486' : '#a4cbdf'));
      if (material !== 'gas' && heat > 0) {
        if (!split && heat > 0.42) caption = 'Fusão da superfície';
        circle(ctx, 0, 0, core, rgba('#ff6723', heat * 0.85));
      }
    }
  }
  ctx.restore();
  ctx.restore();
  return caption;
}
