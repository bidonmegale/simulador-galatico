import { getCollisions } from '../../infrastructure/browser/services.js';
import { randomImpact, dot3, unit3, cross3 } from './vectors.js';
import { ease01 } from './timing.js';
import { glowDisc } from './meteors.js';
import { magmaDrop } from './debris.js';
import { isVisiblePoint } from './ejecta.js';

// Stable relief and melt channels share the same mineral boundaries.
// Cache both layers so cooling only changes their blend.
function lunarCrust(renderer, seed) {
  renderer.crusts ??= new Map();
  const key = seed % 24;
  if (renderer.crusts.has(key)) return renderer.crusts.get(key);
  const size = 128;
  const layers = [0, 1].map(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    return { canvas, ctx, image: ctx.createImageData(size, size) };
  });
  const field = Float32Array.from({ length: 4096 }, (_, i) => randomImpact(i + key * 4096));
  function noise(x, y) {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const u = ease01(x - i);
    const v = ease01(y - j);
    const k = i + j * 61;
    return (
      (field[k & 4095] * (1 - u) + field[(k + 1) & 4095] * u) * (1 - v) +
      (field[(k + 61) & 4095] * (1 - u) + field[(k + 62) & 4095] * u) * v
    );
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x - 63.5) / 57;
      const v = (y - 63.5) / 57;
      const d = Math.hypot(u, v);
      const rock = noise(u * 4, v * 4);
      const grain = noise(u * 15, v * 15);
      const fleck = noise(x * 0.53, y * 0.53);
      const edge = 0.99 + 0.15 * (rock - 0.5) + 0.055 * (grain - 0.5) + 0.024 * (fleck - 0.5);
      if (d > edge) continue;
      const seam = Math.abs(
        noise(u * 3.8 + 0.55 * grain, v * 3.8 + 0.45 * rock) - 0.5 + 0.054 * (fleck - 0.5),
      );
      const vein = Math.exp(-seam * 38);
      const albedo =
        89 + rock * 79 + grain * 48 + fleck * 48 + field[(x + 137 * y) & 4095] * 38 - 39 * vein;
      const at = (x + y * size) * 4;
      layers[0].image.data.set([albedo, albedo * 0.93, albedo * 0.85, 255], at);
      layers[1].image.data.set(
        [
          255,
          83 + vein * 156,
          28 + vein * 107,
          255 * Math.min(1, 0.24 + vein * 1.7 + 0.46 * grain),
        ],
        at,
      );
    }
  for (const layer of layers) layer.ctx.putImageData(layer.image, 0, 0);
  const sprites = layers.map((layer) => layer.canvas);
  renderer.crusts.set(key, sprites);
  return sprites;
}
function drawLunarMineral(renderer, context, id, cx, cy, r, temperature, rotation) {
  let seed = 0;
  for (const ch of id) seed = (31 * seed + ch.charCodeAt(0)) >>> 0;
  const heat = ease01((temperature - 750) / 1450);
  if (r >= 3 && context.drawImage && renderer.lunarCrust) {
    if (heat > 0.02 && context.createRadialGradient && !renderer.reducedMotion) {
      context.save();
      context.globalCompositeOperation = 'lighter';
      glowDisc(context, cx, cy, r * 2.55, heat * 0.52);
      context.restore();
    }
    const [rock, melt] = renderer.lunarCrust(seed);
    const w = (r * 64) / 57;
    if (rotation) {
      context.save();
      context.translate(cx, cy);
      context.rotate(-rotation);
      cx = cy = 0;
    }
    context.drawImage(rock, cx - w, cy - w, 2 * w, 2 * w);
    if (heat > 0) {
      context.save();
      context.globalAlpha *= heat;
      context.drawImage(melt, cx - w, cy - w, 2 * w, 2 * w);
      context.restore();
    }
    if (rotation) context.restore();
    return;
  }
  context.fillStyle = '#c5b49e';
  context.beginPath();
  for (let j = 0; j < 12; j++) {
    const angle = (j * Math.PI) / 6;
    const edge = r * (0.9 + 0.18 * randomImpact((seed % 4096) + j));
    const px = cx + Math.cos(angle) * edge;
    const py = cy + Math.sin(angle) * edge;
    if (j) context.lineTo(px, py);
    else context.moveTo(px, py);
  }
  context.closePath();
  context.fill();
  // Mineral facets keep the same shape and position as the survivor grows.
  for (let j = 0; j < 25; j++) {
    const phase = randomImpact((seed % 4096) + j * 3) * Math.PI * 2;
    const d = 0.72 * r * Math.sqrt(randomImpact(j + (seed % 997)));
    const px = cx + d * Math.cos(phase);
    const py = cy + d * Math.sin(phase);
    const width = r * (0.05 + 0.19 * randomImpact(j + 7));
    const angle = phase * 0.4 + (seed % 7);
    const dx = width * Math.cos(angle);
    const dy = width * Math.sin(angle);
    context.fillStyle = ['#a99b8d', '#d6c9b8', '#b4a391', '#e0d4c0'][j % 4];
    context.beginPath();
    context.moveTo(px - dx, py - dy);
    context.lineTo(px - dy * 0.46, py + dx * 0.46);
    context.lineTo(px + dx, py + dy);
    context.lineTo(px + dy * 0.22, py - dx * 0.22);
    context.closePath();
    context.fill();
    const opening = heat * ease01((heat - randomImpact((seed % 4096) + j + 57) * 0.65) / 0.35);
    if (opening > 0) {
      context.save();
      context.globalAlpha *= opening;
      context.fillStyle = '#ffcb71';
      context.fill();
      context.strokeStyle = '#ffad54';
      context.lineWidth = r * 0.018 * opening;
      context.beginPath();
      context.moveTo(px - dx, py - dy);
      context.lineTo(px + 0.3 * dy, py - 0.3 * dx);
      context.lineTo(px + 1.45 * dx, py + 1.45 * dy);
      context.stroke();
      context.restore();
    }
  }
}
function drawLunarContact(renderer, g, c, t, m, x, y, scale, front) {
  // Short presentation of a recorded conjunction, in host-radius units.
  const a = c.survivor_radius;
  const b = c.radius;
  const volume = a ** 3 + b ** 3;
  const share = b ** 3 / volume;
  const transfer = renderer.reducedMotion ? 1 : (c.merge ?? ease01((t - 0.46) / 0.22));
  const approach = Math.min(1, t / 0.46);
  const separation = (a + b) * (1 + 3.4 * (1 - approach ** 1.45)) * (1 - transfer) ** 2;
  const distance = Math.hypot(...c.position);
  const travel = renderer.reducedMotion || c.attached ? 0 : (a + b) * (t - 0.46) * 1.6;
  const project = (offset) => {
    const angle = (travel + offset) / distance;
    const point = c.position.map(
      (v, k) => v * Math.cos(angle) + distance * c.tangent[k] * Math.sin(angle),
    );
    return [0, 1, 2].map((k) => dot3(point, m.slice(k * 3, k * 3 + 3)));
  };
  const drawRock = (id, offset, radius) => {
    const q = project(offset);
    if (q[2] >= 0 !== front || radius <= 0) return;
    const cx = x + q[0] * scale;
    const cy = y - q[1] * scale;
    const r = radius * scale;
    const residual = renderer.reducedMotion
      ? 0
      : ease01((t - 0.46) / 0.05) * Math.exp(-Math.max(0, t - 0.51) * 3.6);
    renderer.drawLunarMineral(g, id, cx, cy, r, 720 + 1350 * residual);
  };
  const offset = c.approach_sign * separation;
  g.save();
  g.globalAlpha = 1 - ease01((t - 0.86) / 0.14);
  if (!c.attached) drawRock(c.survivor, share * offset, Math.cbrt(a ** 3 + b ** 3 * transfer));
  if (!c.attached) drawRock(c.id, -(1 - share) * offset, b * Math.cbrt(1 - transfer));
  if (t > 0.46 && !renderer.reducedMotion && g.createRadialGradient) {
    const age = (t - 0.46) / 0.54;
    const fade = (1 - age) ** 2;
    const ignition = ease01(age / 0.065);
    const contact = c.attached
      ? -a * (1 - transfer) * (0.98 - 0.2 * ease01(age / 0.2))
      : share * (a + b) - a;
    const origin = project(c.approach_sign * contact);
    const normal = unit3(cross3(c.position, c.tangent));
    const radial = unit3(cross3(c.tangent, normal));
    const r = Math.min(a, b);
    const dust = g.drawImage && renderer.debrisDustSprite(true);
    g.globalCompositeOperation = 'lighter';
    if (origin[2] >= 0 === front) {
      const px = x + origin[0] * scale;
      const py = y - origin[1] * scale;
      glowDisc(g, px, py, Math.max(3, r * scale * (1.15 + age * 2.4)), ignition * fade * 0.65);
      // An incandescent seam widens perpendicular to the approach. Hot
      // material is concentrated at the join, not across both hemispheres.
      if (dust && g.rotate) {
        const tangent = project(c.approach_sign * contact + r);
        const angle = Math.atan2(origin[1] - tangent[1], tangent[0] - origin[0]);
        g.save();
        g.translate(px, py);
        g.rotate(angle);
        for (let n = -9; n <= 9; n++) {
          const u = n / 9;
          const w = r * scale * (0.11 + 0.27 * age) * (0.74 + 0.49 * randomImpact(n + 11 + c.time));
          g.globalAlpha = ignition * fade * (0.57 - 0.38 * u * u);
          g.drawImage(
            dust,
            w * (0.67 * Math.sin(n * 1.4 + age * 7) - 1) +
              r * scale * u * u * 0.43 * c.approach_sign,
            u * r * scale * (0.18 + 1.1 * ease01(age / 0.31)) - 1.8 * w,
            2 * w,
            3.6 * w,
          );
        }
        g.restore();
      }
    }
    // A thin, torn curtain leaves the contact plane. Slower folds curl
    // back towards the merged body as the incandescent edge cools.
    if (dust && scale * r > 2) {
      const count = renderer.qualityLevel > 1 ? 32 : 96;
      for (let j = 0; j < count; j++) {
        const angle = (j * 2 * Math.PI) / count;
        const fold = Math.sin(angle * 5 + c.time) + 0.56 * Math.sin(angle * 11);
        const velocity = 4.1 + fold + 1.2 * Math.cos(2 * angle - c.time);
        const reach = r * (0.27 + age * (velocity - 2.7 * age));
        const bend = r * age * (fold * 0.46 + 0.78 * Math.sin(angle * 2 + age * 5));
        const q = origin.slice();
        for (let k = 0; k < 3; k++) {
          const d =
            reach *
              (radial[k] * Math.cos(angle + age * 0.7) + normal[k] * Math.sin(angle + age * 0.7)) +
            bend * c.tangent[k];
          for (let n = 0; n < 3; n++) q[n] += d * m[n * 3 + k];
        }
        if (q[2] >= 0 !== front) continue;
        const w = r * scale * (0.19 + 0.47 * age) * (0.9 + 0.23 * fold);
        g.globalAlpha = ignition * fade * (0.18 + 0.15 * randomImpact(j + c.time)) * (96 / count);
        g.drawImage(dust, x + q[0] * scale - w, y - q[1] * scale - w, 2 * w, 2 * w);
      }
    }
    // Two unequal fans of melt expand across the contact plane. Slow
    // droplets curve back toward the remnant as the fast ones escape.
    const count = renderer.qualityLevel > 1 ? 36 : 96;
    for (let j = 0; j < count; j++) {
      const speed = randomImpact(j + 91 + c.time);
      const fan = j % 2 ? 1 : -1;
      const launch = age - 0.11 * randomImpact(j + 78 + c.time);
      if (launch <= 0) continue;
      const angle =
        c.time * 2.1 + (fan < 0 ? Math.PI : 0) + (randomImpact(j + 35 + c.time) - 0.5) * 1.62;
      const roll = angle + launch * (1 - speed) * 1.1;
      const reach = r * launch * (3.2 + speed * 7.3 - 5.3 * launch) * (fan > 0 ? 1 : 0.73);
      if (reach <= 0) continue;
      const q = origin.slice();
      for (let k = 0; k < 3; k++) {
        const d =
          radial[k] * Math.cos(roll) +
          normal[k] * Math.sin(roll) +
          c.tangent[k] * c.approach_sign * (0.28 - speed * 0.55);
        for (let n = 0; n < 3; n++) q[n] += reach * d * m[n * 3 + k];
      }
      if (q[2] >= 0 !== front) continue;
      const px = x + scale * q[0];
      const py = y - scale * q[1];
      const size = Math.max(0.36, r * scale * (0.014 + 0.046 * speed));
      g.globalAlpha = fade * ignition;
      if (dust && j % 5 > 1) {
        const h = size * (7 + launch * 18);
        g.globalAlpha *= 0.24;
        g.drawImage(dust, px - h, py - h, h * 2, h * 2);
      } else if (g.lineTo && g.rotate) {
        const theta = Math.atan2(origin[1] - q[1], q[0] - origin[0]);
        g.save();
        g.translate(px, py);
        g.rotate(theta);
        g.fillStyle = speed > 0.6 ? '#ffe6a1' : '#ff8e3e';
        g.beginPath();
        g.moveTo(-size * (2.6 + speed * 3), 0);
        g.lineTo(0, -size * 0.62);
        g.lineTo(size, 0);
        g.lineTo(0, size * 0.62);
        g.fill();
        g.restore();
      } else {
        g.fillStyle = '#ff9844';
        g.beginPath();
        g.arc(px, py, size, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  g.restore();
}
function drawMagmaRain(renderer, context, packet, time, cameraMatrix, x, y, scale, front) {
  const phase = (time - packet.born) / getCollisions().rainDuration(packet);
  if (phase < 0.33 || phase > 1) return;
  const project = (p) =>
    [0, 3, 6].map(
      (i) => cameraMatrix[i] * p[0] + cameraMatrix[i + 1] * p[1] + cameraMatrix[i + 2] * p[2],
    );
  context.save();
  context.globalCompositeOperation = 'lighter';
  for (let i = 0; i < (renderer.qualityLevel === 2 ? 14 : 36); i++) {
    const drop = magmaDrop(packet, time, i);
    if (!drop) continue;
    const q = project(drop.position);
    if (q[2] >= 0 !== front || (front && !isVisiblePoint(q))) continue;
    const px = x + q[0] * scale;
    const py = y - q[1] * scale;
    const r = Math.max(0.5, scale * 0.008 * drop.size);
    context.globalAlpha = Math.min(1, (packet.visibility ?? 1) * (0.5 + 0.45 * drop.size));
    if (drop.flash > 0)
      glowDisc(context, px, py, Math.max(3, scale * 0.053 * drop.size), drop.flash * 0.8);
    if (drop.progress >= 1) continue;
    const prev = project(drop.trail);
    const dx = (q[0] - prev[0]) * scale;
    const dy = (prev[1] - q[1]) * scale;
    const size = Math.hypot(dx, dy) || 1;
    const tx = (-dy / size) * r;
    const ty = (dx / size) * r;
    context.globalAlpha *= drop.heat;
    context.fillStyle = '#ff6526';
    context.beginPath();
    context.moveTo(px - dx, py - dy);
    context.lineTo(px + tx, py + ty);
    context.lineTo(px - tx, py - ty);
    context.closePath();
    context.fill();
    glowDisc(context, px, py, r * 4.5, 0.5);
    context.fillStyle = '#ffe7a1';
    context.beginPath();
    context.arc(px, py, r, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

export { lunarCrust, drawLunarMineral, drawLunarContact, drawMagmaRain };
