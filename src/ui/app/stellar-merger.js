import { KM_PER_AU } from '../../core/physics/units.js';
import { ease } from '../genesis/timing.js';
import { drawStellarComponent } from './binary-view.js';

// A cônica é relativa. Mostrar os dois movimentos no referencial do baricentro,
// com uma única escala para distâncias e raios, inclusive no primeiro contato.
function encounterFrame(scene, progress, contactFraction, width, height, camera, normal) {
  const { star, companion, merger, path } = scene;
  const { yaw, pitch } = camera ?? normal;
  const fraction = companion.mass / (star.mass + companion.mass);
  const lengthKm = star.radius + companion.radius;
  const first = star.radius / lengthKm;
  const second = companion.radius / lengthKm;
  const flight = Math.min(1, (progress ?? 0) / (merger ? contactFraction : 1));
  const sample = flight * (path.length - 1);
  const start = path[Math.floor(sample)];
  const end = path[Math.ceil(sample)];
  const phase = merger ? Math.max(0, (progress - contactFraction) / (1 - contactFraction)) : 0;
  const joined = ease(phase / 0.52);
  const project = ({ r, theta }) => {
    const distance = (r * KM_PER_AU) / lengthKm;
    const along = Math.sin(theta + yaw) * distance;
    return {
      x: Math.cos(theta + yaw) * distance,
      y: -along * Math.sin(pitch),
      z: along * Math.cos(pitch),
    };
  };
  const r = start.r + (end.r - start.r) * (sample % 1);
  const theta = start.theta + (end.theta - start.theta) * (sample % 1);
  const direction = project({ r, theta });
  const relative = {
    x: direction.x * (1 - joined),
    y: direction.y * (1 - joined),
    z: direction.z * (1 - joined),
  };
  // Alargar a fotosfera à medida que o volume da companheira se incorpora.
  const radiusA = Math.cbrt(first ** 3 + second ** 3 * joined);
  const radiusB = second * Math.cbrt(1 - joined);
  const discs = [
    { body: joined > 0.5 ? merger : star, weight: -fraction, radius: radiusA },
    { body: companion, weight: 1 - fraction, radius: radiusB },
  ];
  const tracks = progress == null ? path.map(project) : null;
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const point of tracks ?? [relative]) {
    for (const { weight, radius } of discs) {
      left = Math.min(left, weight * point.x - radius);
      right = Math.max(right, weight * point.x + radius);
      top = Math.min(top, weight * point.y - radius);
      bottom = Math.max(bottom, weight * point.y + radius);
    }
  }
  const portrait = width <= 760 && height > width;
  const space = camera || portrait ? width : Math.max(140, normal.focal / 1.98);
  const size = camera ? height * 0.48 : height * (portrait ? 0.187 : 0.43);
  const zoom = camera ? camera.radius / Math.min(width * 0.197, height * 0.251) : normal.zoom;
  const scale = Math.min((space * 0.81) / (right - left), size / (bottom - top)) * zoom;
  const x = (camera ? width * 0.5 : normal.sx) - ((left + right) * scale) / 2;
  const y = (camera ? camera.y : normal.sy) - ((top + bottom) * scale) / 2;
  const pointAt = (point, weight) => ({
    x: x + point.x * weight * scale,
    y: y + point.y * weight * scale,
    z: point.z * weight,
  });
  const [a, b] = discs.map(({ body, weight, radius }) => ({
    body,
    ...pointAt(relative, weight),
    radius: radius * scale,
    track: tracks?.map((point) => pointAt(point, weight)),
  }));
  // O eixo do clarão permanece definido quando os centros coincidem.
  const angle = Math.atan2(direction.y, direction.x);
  return { a, b, phase, joined, scale, yaw, pitch, angle, distance: (r * KM_PER_AU) / lengthKm };
}

function drawTrack(ctx, disc, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.7;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  for (const point of disc.track) ctx.lineTo(point.x, point.y);
  ctx.stroke();
  ctx.setLineDash([]);
  const nearest = disc.track[120];
  ctx.beginPath();
  ctx.arc(nearest.x, nearest.y, disc.radius, 0, Math.PI * 2);
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.6;
  ctx.stroke();
  ctx.restore();
}

function drawName(ctx, disc, other, color, width) {
  const name = disc.body.name;
  const label = name.length > 20 ? name.slice(0, 18) + '…' : name;
  ctx.save();
  ctx.font = '600 ' + (width < 760 ? 11 : 13) + 'px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const edge = 12 + ctx.measureText(label).width / 2;
  const x = Math.max(edge, Math.min(width - edge, disc.x));
  const y = disc.y + (disc.y < other.y ? -1 : 1) * (disc.radius + 16);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#060d18da';
  ctx.strokeText(label, x, y);
  ctx.fillStyle = color;
  ctx.fillText(label, x, y);
  ctx.restore();
}

// Filamentos ilustrativos na direção do outro corpo. As duas famílias
// se curvam em sentidos opostos e desaparecem quando resta um único disco.
function plasmaBridge(ctx, frame, seconds) {
  const { a, b, distance, joined } = frame;
  const strength = ease((2.4 - distance) / 1.4) * (1 - joined);
  if (strength <= 0) return;
  const span = Math.hypot(b.x - a.x, b.y - a.y);
  const reach = Math.min(a.radius, b.radius) * 0.68;
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(frame.angle);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 52; i++) {
    const u = i / 52;
    const side = i % 2 ? 1 : -1;
    const loop = reach * side * (0.2 + u + 0.12 * Math.sin(seconds * 6 + i));
    const twist = reach * (0.3 * Math.sin(i * 37) + 0.19 * Math.sin(4 * seconds + i * 0.32));
    ctx.strokeStyle = i % 5 ? '#ff782a' : '#fff5af';
    ctx.globalAlpha = strength * (0.24 - u * 0.15);
    ctx.lineWidth = 0.6 + reach * 0.026 * (1 - u);
    ctx.beginPath();
    ctx.moveTo(a.radius * 0.78, loop * 0.52);
    ctx.bezierCurveTo(
      a.radius + twist,
      loop * 1.45 + twist,
      span - b.radius + twist,
      -loop + twist,
      span - b.radius * 0.8,
      -loop * 0.5,
    );
    ctx.stroke();
  }
  ctx.restore();
}

function contactGlow(ctx, frame, dwarf) {
  const { a, angle, phase, joined, scale } = frame;
  if (phase <= 0 || phase >= 1) return;
  const glow = ease(phase * 12) * (1 - ease(phase));
  const radius = scale * (dwarf ? 0.51 : 0.91);
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(angle);
  ctx.translate(a.radius * (1 - joined) * 0.94, 0);
  ctx.globalCompositeOperation = 'lighter';
  const flash = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 1.5);
  flash.addColorStop(0, '#fffce6');
  flash.addColorStop(0.18, '#ffc161c9');
  flash.addColorStop(0.51, '#ff742947');
  flash.addColorStop(1, '#ed3d0000');
  ctx.fillStyle = flash;
  ctx.globalAlpha = glow;
  ctx.fillRect(-2 * radius, -2 * radius, 4 * radius, 4 * radius);
  // As frentes são mais extensas na direção perpendicular ao encontro.
  // O gradiente suaviza a extremidade das fibras em expansão.
  const reach = radius * (0.3 + 1.35 * Math.sqrt(phase));
  const front = ctx.createRadialGradient(0, 0, 0, 0, 0, reach * 1.55);
  front.addColorStop(0, '#fffbe8');
  front.addColorStop(0.42, '#ffe399');
  front.addColorStop(0.71, '#ff843376');
  front.addColorStop(1, '#fd540000');
  ctx.strokeStyle = front;
  ctx.lineCap = 'round';
  for (let i = 0; i < 200; i++) {
    const u = (i * 0.618034) % 1;
    const spread = Math.sin(i * 37);
    const direction = (dwarf ? 0 : i % 2 ? 1.55 : -1.55) + 0.82 * spread;
    const length = reach * (0.56 + u);
    const turn = (0.28 + 0.64 * phase) * Math.sin(13 * i);
    ctx.lineWidth = 0.7 + radius * (i % 6 ? 0.005 : 0.05) * (1.1 - u);
    ctx.globalAlpha = glow * (i % 6 ? 0.34 : 0.085);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(
      length * 0.48 * Math.cos(direction - turn),
      length * 0.48 * Math.sin(direction - turn),
      length * 0.83 * Math.cos(direction + turn * 0.46),
      length * 0.83 * Math.sin(direction + turn * 0.46),
      length * Math.cos(direction + turn),
      length * Math.sin(direction + turn),
    );
    ctx.stroke();
  }
  ctx.restore();
}

export function drawCompanionEncounter(
  ctx,
  width,
  height,
  scene,
  progress,
  contactFraction,
  duration,
  renderer,
  rgba,
  camera,
  normal,
) {
  const frame = encounterFrame(scene, progress, contactFraction, width, height, camera, normal);
  const { a, b, yaw, pitch, phase } = frame;
  const seconds = (progress ?? 0) * duration;
  if (progress == null) {
    drawTrack(ctx, a, '#ffd28d');
    drawTrack(ctx, b, '#8afbf1');
  }
  for (const disc of a.z < b.z ? [a, b] : [b, a]) {
    if (disc.radius < 0.4) continue;
    drawStellarComponent(
      ctx,
      disc.body,
      disc,
      disc.radius,
      { yaw, pitch },
      seconds,
      renderer,
      rgba,
      [width, height],
      null,
    );
  }
  if (progress == null) {
    if (normal?.showLabels !== false) {
      drawName(ctx, a, b, '#ffd28d', width);
      drawName(ctx, b, a, '#8afbf1', width);
    }
    return 'Prévia do encontro';
  }
  plasmaBridge(ctx, frame, seconds);
  contactGlow(ctx, frame, scene.companion.brown_dwarf);
  if (!scene.merger)
    return progress < 0.4 ? 'Aproximação' : progress < 0.6 ? 'Passagem próxima' : 'Afastamento';
  if (!phase) return frame.distance < 2.1 ? 'Ponte de plasma' : 'Aproximação';
  if (phase < 0.45) return 'Contato das fotosferas';
  if (!scene.companion.brown_dwarf) return 'Fusão estelar';
  const { beforeK, afterK } = scene.report.stellar;
  return afterK > beforeK ? 'Aquecimento da estrela' : 'Expansão da estrela';
}
