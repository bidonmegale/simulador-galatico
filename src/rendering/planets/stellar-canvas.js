import { getLab } from '../../infrastructure/browser/services.js';
import { viewMatrix, worldToSurface } from './coordinates.js';
import { profile } from './profiles.js';
import { ease01 } from './timing.js';

// Os três eixos são constantes por quadro. A textura gira com a superfície,
// sem usar o ângulo de incidência da luz em nenhum dos materiais.
export function surfaceFrame(body, options, spin) {
  const matrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
  const [right, up, depth] = [0, 3, 6].map((i) =>
    worldToSurface(body, matrix.slice(i, i + 3), spin),
  );
  return (x, y, z) => [0, 1, 2].map((k) => right[k] * x + up[k] * y + depth[k] * z);
}

export function stellarMaterial(body, time) {
  const effects = body.environment?.stellar_effects;
  if (!effects || body.environment.model === 'giant') return null;
  const metrics = getLab()?.analyse(body, { time, bodies: [] });
  if (!metrics?.supported || metrics.pending) return null;
  const condensed = metrics.liquid_liters + metrics.ice_liters;
  const original = effects.initial.base_water_liters;
  return {
    dry: original ? Math.max(0, 1 - condensed / original) : 0,
    ice: metrics.ice_coverage,
    melt: metrics.melt_fraction,
    renewed: effects.resurfaced,
  };
}

function mix(color, next, amount) {
  return color.map((value, i) => value + amount * (next[i] - value));
}

export function stellarColor(color, point, material, earth) {
  if (!material) return color;
  const { dry, ice, melt, renewed } = material;
  if (!renewed && !ice && dry < 0.001) return color;
  const [x, y, z] = point;
  const rock = Math.sin(11 * x + 3 * Math.sin(8 * y) + 5 * z);
  const grain = Math.cos(61 * z + Math.sin(23 * x) * 4) * Math.sin(y * 84 + rock * 4);
  const relief = rock * 0.07 + 0.05 * grain;
  const ocean = earth ? ease01((color[2] - color[0]) * 6) : 0;
  if (ocean && dry) color = mix(color, [0.68 + relief, 0.55 + relief, 0.38 + relief], ocean * dry);
  if (renewed) {
    const fissure = Math.abs(rock + 0.58 * Math.sin(18 * z + y * 11) + 0.23 * grain);
    const seam = Math.exp(-fissure * 7);
    const lava = [1, 0.43 + 0.5 * seam + relief, 0.08 + seam * 0.32];
    const crust = [0.58 + relief, 0.51 + relief, 0.48 + relief];
    const heat = ease01(melt * 1.5 + seam - 0.5 * fissure) * Math.min(1, melt * 9);
    color = mix(color, mix(crust, lava, heat), renewed * (1 - ocean * (1 - dry)));
  }
  if (ice) {
    const cover = ease01((ice - 1 + Math.abs(z) + ocean * 0.79 + relief) * 6);
    color = mix(color, [0.77 + relief, 0.9 + relief * 0.6, 1], cover * 0.91);
  }
  return color;
}

export function drawStellarSurface(renderer, target, body, x, y, radius, options, spin) {
  const surface = profile(body);
  const tint = surface.tint || body.color;
  const size = Math.min(384, Math.ceil(radius * 2));
  const material = stellarMaterial(body, options.time || 0);
  const key = JSON.stringify([
    body.id,
    tint,
    options.yaw,
    options.pitch,
    options.roll,
    spin,
    material,
    size,
    surface.tilt,
  ]);
  const canvas = (renderer.cpuStellarCanvas ??= document.createElement('canvas'));
  if (renderer.cpuStellarKey !== key) {
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d');
    const image = context.createImageData(size, size);
    const coordinates = surfaceFrame(body, options, spin);
    const base = [1, 3, 5].map((index) => parseInt(tint.slice(index, index + 2), 16) / 255);
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const u = ((i + 0.5) * 2) / size - 1;
        const v = 1 - ((j + 0.5) * 2) / size;
        const depth = 1 - u * u - v * v;
        if (depth < 0) continue;
        const point = coordinates(u, v, Math.sqrt(depth));
        const [px, py, pz] = point;
        const variation = Math.sin(19 * py + 9 * px) * Math.cos(pz * 38 + 2 * Math.sin(px * 23));
        const bands = Math.sin(31 * pz + 0.22 * variation + Math.sin(pz * 9) * 2);
        const pattern =
          body.environment.model === 'giant'
            ? 0.19 + 0.14 * bands + 0.06 * Math.cos(122 * pz + variation)
            : 0.13 + 0.09 * variation + 0.04 * Math.cos(71 * px + pz * 61);
        const color = stellarColor(mix(base, [1, 0.99, 0.94], pattern), point, material, false);
        const offset = 4 * (j * size + i);
        for (let k = 0; k < 3; k++) image.data[offset + k] = color[k] * 255;
        image.data[offset + 3] = 255 * Math.min(1, 0.5 + depth * size * 0.25);
      }
    context.putImageData(image, 0, 0);
    renderer.cpuStellarKey = key;
  }
  target.drawImage(canvas, x - radius, y - radius, radius * 2, radius * 2);
}
