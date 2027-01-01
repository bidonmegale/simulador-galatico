import { stellarFeeding } from '../../domain/stars/stellar-feeding.js';
import { G, KM_PER_AU } from '../../core/physics/units.js';
import { instantaneousOrbit } from '../../core/physics/conics.js';
import { createCompactBodyPainter } from './compact-body.js';
import { drawStellarFrame } from './stellar-optics.js';
import { placeBodyLabels } from './body-labels.js';

const orbitColors = ['#ffd28d', '#9ad4ff', '#f6a8d2', '#b5ee99', '#c6b5ff', '#ffac8a'];

export function componentColor(index) {
  return orbitColors[index % orbitColors.length];
}

// O cenário admite até 60 corpos dinâmicos. Depois de Z usar AA, AB...
export function componentLabel(index) {
  const prefix = index >= 26 ? String.fromCharCode(64 + Math.floor(index / 26)) : '';
  return prefix + String.fromCharCode(65 + (index % 26));
}

// Uma elipse relativa dá as duas trajetórias no referencial do baricentro.
// Amostrar a anomalia excêntrica mantém resolução nas duas extremidades.
export function binaryTracks(pair, index = 0) {
  if (!pair.periodDays) return [];
  const orbit = instantaneousOrbit(pair.separation, pair.relative, G * pair.center.mass);
  if (!orbit) return [];
  const { eccentricity, periapsisAxis, transverseAxis, inverseSemiMajorAxis } = orbit;
  const axis = 1 / inverseSemiMajorAxis;
  const minor = axis * Math.sqrt(1 - eccentricity ** 2);
  const tracks = [
    {
      star: pair.primary,
      weight: -pair.fraction,
      color: index ? '#a4f5df' : componentColor(0),
      group: index > 0,
      points: [],
    },
    {
      star: pair.companion,
      weight: 1 - pair.fraction,
      color: componentColor(index + 1),
      points: [],
    },
  ];
  for (let i = 0; i <= 160; i++) {
    const angle = (2 * Math.PI * i) / 160;
    const x = axis * (Math.cos(angle) - eccentricity);
    const y = minor * Math.sin(angle);
    for (const track of tracks)
      track.points.push(
        pair.center.position.map(
          (v, k) => v + track.weight * (x * periapsisAxis[k] + y * transverseAxis[k]),
        ),
      );
  }
  return tracks;
}

export function systemSpan(system) {
  return Math.max(...system.orbits.map((orbit) => orbit.apoapsisAu ?? orbit.distanceAu));
}

export function markBarycenter(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#a4f5df';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, 2 * Math.PI);
  for (let i = 0; i < 4; i++) {
    ctx.moveTo(6, 0);
    ctx.lineTo(10, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawStellarComponent(
  ctx,
  star,
  position,
  radius,
  view,
  time,
  renderer,
  rgba,
  viewport,
  activity,
) {
  const { x, y } = position;
  if (star.kind !== 'star') {
    const paint = createCompactBodyPainter(rgba);
    paint(ctx, star, x, y, radius, time, time, view.yaw, view.pitch);
    return;
  }
  function surface() {
    if (renderer.available) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, radius * 1.38, 0, 2 * Math.PI);
      ctx.clip();
      const drawn = renderer.draw(ctx, star, x, y, radius, {
        time,
        now: time * 1000,
        yaw: view.yaw,
        pitch: view.pitch,
        roll: 0,
        zoom: 1,
        cinematic: true,
        viewport,
        pixelRatio: Math.min(1.6, 160 / radius),
      });
      ctx.restore();
      if (drawn) return true;
    }
    // Alternativa em Canvas 2D para a bancada sem WebGL.
    const disk = ctx.createRadialGradient(x, y, 0, x, y, radius);
    disk.addColorStop(0, star.brown_dwarf ? '#ffb677' : '#fffbe8');
    disk.addColorStop(0.68, star.color);
    disk.addColorStop(1, rgba(star.color, 0.85));
    ctx.fillStyle = disk;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fill();
    return true;
  }
  drawStellarFrame(ctx, star, rgba, x, y, radius, viewport, surface, activity, time);
}

function drawSystemLabels(ctx, discs, view, portrait, available, width, height, rgba) {
  // Reservar a faixa entre a navegação e a bancada. O mesmo posicionador
  // da cena principal evita que A, B e o baricentro disputem o mesmo espaço.
  const { sx, sy } = view;
  const left = portrait ? 0 : Math.max(0, sx - available * 0.75);
  const right = portrait ? width : Math.min(width, sx + available * 0.55);
  const top = portrait ? 128 : 64;
  const bottom = height * (portrait ? 0.43 : 0.82);
  const items = discs.map(({ id, star, point, radius, color }) => {
    const name = star.name.length > 19 ? star.name.slice(0, 17) + '…' : star.name;
    return {
      id,
      color,
      label: id + ' · ' + name,
      x: point.x - left,
      y: point.y - top,
      r: radius,
      vertical: point.y < sy ? -1 : 1,
    };
  });
  items.push({
    id: 'center',
    color: '#acf3e0',
    label: 'Baricentro',
    x: sx - left,
    y: sy - top,
    r: 10,
    vertical: 1,
  });
  const font = (item) =>
    item.id === 'center' ? '500 11px system-ui' : '600 ' + (portrait ? 11 : 13) + 'px system-ui';
  const labels = placeBodyLabels(items, right - left, bottom - top, 'center', (item) => {
    ctx.font = font(item);
    return ctx.measureText(item.label).width;
  });
  ctx.translate(left, top);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const { x, y, w, h, item, side, row } of labels) {
    if (row && side) {
      ctx.strokeStyle = rgba(item.color, 0.65);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(item.x + side * (item.r + 1), item.y);
      ctx.lineTo(side > 0 ? x : x + w, y + h / 2);
      ctx.stroke();
    }
    ctx.font = font(item);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#060d18c9';
    ctx.strokeText(item.label, x + w / 2, y + h / 2);
    ctx.fillStyle = item.color;
    ctx.fillText(item.label, x + w / 2, y + h / 2);
  }
}

// Ilustração do gás ligado. O vento é difuso e o transbordamento forma
// um filamento curvo. A posição das partículas segue o relógio simulado.
function drawFeeding(ctx, discs, flows, time) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const { donor, hole, overflow, filling } of flows) {
    const source = discs.find((item) => item.star === donor);
    const target = discs.find((item) => item.star === hole);
    const dx = target.point.x - source.point.x,
      dy = target.point.y - source.point.y;
    const separation = Math.hypot(dx, dy);
    if (separation < source.radius + target.radius + 3) continue;
    ctx.save();
    ctx.translate(source.point.x, source.point.y);
    ctx.rotate(Math.atan2(dy, dx));
    const width = Math.min(separation * 0.13, source.radius);
    const count = overflow ? 280 : 85;
    for (let i = 0; i < count; i++) {
      const phase = (i * 0.61803398875 + time * 3) % 1;
      const x = source.radius + (separation - source.radius) * phase;
      const spread = width * (overflow ? 0.085 : 0.75) * (1 - phase) * Math.sin(i * 41);
      const y = spread + width * Math.sin(phase * Math.PI) * (overflow ? 1.15 : 0.5);
      ctx.globalAlpha = (overflow ? 0.56 : Math.min(0.32, filling * 0.48)) * (0.5 + phase / 2);
      ctx.fillStyle = phase > 0.72 ? '#fff4d5' : '#ffad61';
      ctx.beginPath();
      ctx.arc(x, y, overflow ? 1.6 : 1, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

// A bancada mostra a órbita no plano da câmera em projeção ortográfica. Só o
// diâmetro aparente é ampliado, sem alterar separações ou limites de contato.
export function drawBinaryView(
  ctx,
  width,
  height,
  system,
  tracks,
  view,
  state,
  renderer,
  rgba,
  scene,
) {
  const { sx, sy, yaw, pitch, zoom } = view;
  const portrait = width <= 760 && height > width;
  const available = portrait
    ? width
    : height <= 600
      ? Math.min(width * 0.5, height)
      : view.focal / 1.98;
  const { stars, orbits, center } = system;
  const outer = orbits.at(-1);
  const extent = Math.max(
    Math.max(outer.fraction, 1 - outer.fraction) * (outer.apoapsisAu ?? outer.distanceAu),
    ...stars.map((star) => Math.hypot(...star.position.map((x, k) => x - center.position[k]))),
  );
  const span = Math.min(available * 0.355, height * (portrait ? 0.122 : 0.22));
  const scale = (span * zoom) / Math.max(1e-12, extent);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const tilt = Math.sin(pitch);
  const depth = Math.cos(pitch);
  function project(point) {
    const [x, y, z] = point.map((v, k) => (v - center.position[k]) * scale);
    const along = x * sin + y * cos;
    return {
      x: sx + x * cos - y * sin,
      y: sy + along * tilt - z * depth,
      z: along * depth + z * tilt,
    };
  }
  const largest = Math.max(...stars.map((star) => star.radius));
  const discs = stars.map((star, i) => {
    const physical = (scale * star.radius) / KM_PER_AU;
    // Limitar a ampliação pela vizinha mais próxima. Sem isso, uma órbita
    // externa larga transforma o par interno em um único disco aparente.
    const nearest = Math.min(
      ...stars.map((other) =>
        star === other
          ? Infinity
          : Math.hypot(...star.position.map((x, k) => x - other.position[k])),
      ),
    );
    const enlarged =
      Math.min(span * 0.29 * zoom, nearest * scale * (stars.length > 2 ? 0.32 : 0.19)) *
      (star.kind === 'star' ? Math.sqrt(star.radius / largest) : 0.32);
    return {
      star,
      point: project(star.position),
      radius: Math.max(0.5, physical, scene.realScale ? 0 : enlarged),
      color: componentColor(i),
      id: componentLabel(i),
    };
  });
  ctx.save();
  if (scene.showOrbits) {
    ctx.save();
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = '#bfd7ec70';
    ctx.beginPath();
    for (const orbit of orbits) {
      const start = project(orbit.primary.position);
      const end = project(orbit.companion.position);
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
    }
    ctx.stroke();
    ctx.restore();
    for (const { color, points, group } of tracks) {
      ctx.setLineDash(group ? [4, 5] : []);
      ctx.beginPath();
      for (const point of points) {
        const screen = project(point);
        ctx.lineTo(screen.x, screen.y);
      }
      ctx.strokeStyle = rgba(color, 0.59);
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  drawFeeding(ctx, discs, stellarFeeding(system.stars), state.time);
  for (const { star, point, radius } of discs.sort((a, b) => a.point.z - b.point.z))
    drawStellarComponent(
      ctx,
      star,
      point,
      radius,
      view,
      state.time,
      renderer,
      rgba,
      [width, height],
      star === stars[0] ? state.stellar_experiment?.activity : null,
    );
  markBarycenter(ctx, sx, sy);
  if (scene.showLabels)
    drawSystemLabels(ctx, discs, view, portrait, available, width, height, rgba);
  ctx.restore();
}
