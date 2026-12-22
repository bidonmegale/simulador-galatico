import { TAU, SOLAR_TURN_DAYS, clamp } from './coordinates.js';
import { SPIRAL_MODEL, spiralPhase, wrap } from './dynamics.js';
export function createGlowSprite() {
  const canvas =
    typeof OffscreenCanvas === 'function'
      ? new OffscreenCanvas(128, 128)
      : globalThis.window?.document?.createElement('canvas');
  if (!canvas) return null;
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const haze = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  haze.addColorStop(0, 'rgba(134,160,255,1)');
  haze.addColorStop(0.45, 'rgba(100,113,210,.466667)');
  haze.addColorStop(1, '#667bdd00');
  context.fillStyle = haze;
  context.fillRect(0, 0, 128, 128);

  return canvas;
}
export function drawStellarGlow(view, g, width, height, days, alpha) {
  if (alpha <= 0) return;
  // Diffuse starlight follows the same density-wave phase as the model stars.
  // No occlusion or illumination changes are applied to planetary materials.
  const sprite = view.stellarGlowSprite();
  if (sprite) g.globalCompositeOperation = 'lighter';
  g.globalAlpha = alpha;
  for (let arm = 0; arm < SPIRAL_MODEL.arms; arm++) {
    for (let i = 0; i < 30; i++) {
      const radius = 1800 + i * 420;
      const angle =
        spiralPhase(radius) +
        (arm * TAU) / SPIRAL_MODEL.arms +
        wrap(((TAU * days) / SOLAR_TURN_DAYS) * SPIRAL_MODEL.pattern_rate);
      const p = view.project(
        [radius * Math.cos(angle), radius * Math.sin(angle), 0],
        width,
        height,
      );
      if (!p) continue;
      const size = clamp(p.scale * (700 + radius * 0.078), 1, 125);
      const fade = Math.sin((i / 30) * Math.PI);
      if (p.x + size < 0 || p.x - size > width || p.y + size < 0 || p.y - size > height) continue;
      if (sprite) {
        g.globalAlpha = alpha * fade * 0.225;
        g.drawImage(sprite, p.x - size, p.y - size, size * 2, size * 2);
        continue;
      }
      const haze = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, size);
      haze.addColorStop(0, `rgba(134,160,255,${0.225 * fade})`);
      haze.addColorStop(0.45, `rgba(100,113,210,${0.105 * fade})`);
      haze.addColorStop(1, '#667bdd00');
      g.fillStyle = haze;
      g.fillRect(p.x - size, p.y - size, size * 2, size * 2);
    }
  }
  if (sprite) g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  const center = view.project([0, 0, 0], width, height);
  if (center) {
    const size = clamp(center.scale * 3300, 1, 300);
    const core = g.createRadialGradient(center.x, center.y, 0, center.x, center.y, size);
    core.addColorStop(0, '#ffe9b78a');
    core.addColorStop(0.16, '#f9c98b50');
    core.addColorStop(0.45, '#cf9b8b24');
    core.addColorStop(1, '#bb8bc000');
    g.fillStyle = core;
    g.fillRect(center.x - size, center.y - size, size * 2, size * 2);
  }
  g.globalAlpha = 1;
}
