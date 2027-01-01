import { G, KM_PER_AU } from '../../core/physics/units.js';
import { viewMatrix, worldToSurface } from './coordinates.js';
import { profile } from './profiles.js';
import { randomImpact } from './vectors.js';

const turn = 2 * Math.PI;

// Projeção ortográfica do plano equatorial. A troca de passe ocorre quando
// a profundidade muda de sinal, mesmo ao olhar o polo sul ou girar a câmera.
function nativeRings(context, surface, axes, scale, front) {
  if (surface.ringsDispersed) return;
  const outer = surface.ringCount ? 5.8 : surface.type === 4 ? 2.34 : surface.type === 7 ? 1.82 : 0;
  if (!outer) return;
  const [right, up, depth] = axes;
  const node = Math.atan2(-depth[0], depth[1]) + (front ? 0 : Math.PI);
  const count = surface.ringCount || (surface.type === 4 ? 40 : 9);
  const width = (outer - 1.22) / count;
  context.save();
  context.scale(scale, scale);
  context.transform(right[0], -up[0], right[1], -up[1], 0, 0);
  for (let i = 0; i < count; i++) {
    if (surface.type === 4 && i >= 12 && i <= 13) continue;
    context.strokeStyle = surface.type === 7 ? '#aedbea' : i % 3 ? '#efd7b5' : '#fff6dc';
    context.globalAlpha *= 0.5 + 0.5 * randomImpact(i);
    context.lineWidth = width * (surface.type === 7 ? 0.25 : 0.93);
    context.beginPath();
    context.arc(0, 0, outer - width * (i + 0.5), node, node + Math.PI);
    context.stroke();
    context.globalAlpha = 1;
  }
  context.restore();
}

const minerals = ['#e3b990', '#c8dcf0', '#efdfce', '#fff6dc', '#aec5de'];
function fragments(context, body, axes, scale, front, time, quality) {
  const moons = body.environment.stellar_effects.fragments;
  const [right, up, depth] = axes;
  const samples = Math.ceil(Math.min(2100, 18 * scale) / (quality > 1 ? 2 : 1));
  // Comprima só o raio desenhado para enquadrar as faixas junto do globo.
  // A fase orbital usa a órbita da lua em UA e o relógio simulado em dias.
  const bands = moons.map((moon) => ({
    radius: 1.34 + 0.99 * Math.tanh(Math.log(moon.orbit_km / body.radius) / 3),
    phase: (time - moon.time) * Math.sqrt((G * body.mass) / (moon.orbit_km / KM_PER_AU) ** 3),
  }));
  for (let i = 0; i < samples; i++) {
    const band = bands[i % bands.length];
    const spread = randomImpact(i * 7) + randomImpact(i * 7 + 1) - 1;
    const radius = band.radius + spread * 0.19;
    const angle = turn * randomImpact(i * 7 + 2) + band.phase * (band.radius / radius) ** 1.5;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    const z = (randomImpact(i * 7 + 3) - 0.5) * (0.04 + 0.1 * Math.abs(spread));
    if (depth[0] * x + depth[1] * y + depth[2] * z >= 0 !== front) continue;
    const px = (right[0] * x + right[1] * y + right[2] * z) * scale;
    const py = -(up[0] * x + up[1] * y + up[2] * z) * scale;
    const grain = randomImpact(i * 7 + 4);
    const size = Math.max(0.65, scale * (0.004 + 0.025 * grain ** 8));
    context.globalAlpha = (0.23 + 0.77 * grain) * Math.min(1, scale / 30);
    context.fillStyle = minerals[i % minerals.length];
    if (size < 1.7) context.fillRect(px - size * 0.5, py - size * 0.5, size, size);
    else {
      context.beginPath();
      context.ellipse(px, py, size * 0.79, size * 0.47, angle * 3, 0, turn);
      context.fill();
    }
  }
}

export function drawStellarBelt(renderer, context, body, x, y, radius, options, front) {
  const scale = radius * (options.zoom || 1);
  if (scale < 2) return;
  const surface = profile(body);
  const belt = surface.belt;
  if (!belt && (surface.ringsDispersed || !(surface.ringCount || [4, 7].includes(surface.type))))
    return;
  const matrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
  const axes = [0, 3, 6].map((i) => worldToSurface(body, matrix.slice(i, i + 3), 0));
  context.save();
  context.translate(x - (options.center?.[0] || 0) * scale, y + (options.center?.[1] || 0) * scale);
  if (!renderer.available) nativeRings(context, surface, axes, scale, front);
  if (belt) fragments(context, body, axes, scale, front, options.time || 0, renderer.qualityLevel);
  context.restore();
}
