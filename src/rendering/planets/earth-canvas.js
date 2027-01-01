import { getPlanetAssets } from '../../infrastructure/browser/services.js';
import { impactAge } from './timing.js';
import { visualNow } from './meteors.js';
import { spinVector } from './coordinates.js';
import { stellarColor, stellarMaterial, surfaceFrame } from './stellar-canvas.js';
import { unit3 } from './vectors.js';

function loadEarthPixels(renderer) {
  if (typeof Image === 'undefined') return;
  for (const [key, field] of [
    ['earth', 'earthPixels'],
    ['earthClouds', 'cloudPixels'],
  ]) {
    const url = getPlanetAssets()?.[key];
    if (!url || renderer[field]) continue;
    const image = new Image();
    image.onload = () => {
      try {
        if (!(image.naturalWidth || image.width)) return;
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth || image.width;
        canvas.height = image.naturalHeight || image.height;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        context.drawImage(image, 0, 0);
        renderer[field] = {
          width: canvas.width,
          height: canvas.height,
          data: context.getImageData(0, 0, canvas.width, canvas.height).data,
        };
        renderer.cpuEarthKey = null;
      } catch {}
    };
    image.src = url;
  }
}
function drawEarthCanvas(renderer, target, body, x, y, radius, options) {
  if (!renderer.earthPixels) return false;
  const scale = radius * (options.zoom || 1);
  const size = Math.max(32, Math.min(384, Math.ceil(scale * 2)));
  const time = renderer.weatherTime(body, options);
  const spin = options.rotationTime ?? renderer.rotationTime(body, options.time || 0);
  const impact = renderer.sceneImpacts(body, options).at(-1);
  const age = impact ? impactAge(impact, options.now ?? visualNow()) : -1;
  const air = 1 - Math.exp(-(body.environment?.dry_pressure_bar ?? 1) / 0.05);
  const key = JSON.stringify([
    size,
    options.yaw,
    options.pitch,
    options.roll,
    spin,
    Math.floor(time * 8),
    air,
    body.environment,
    body.craters,
    impact?.point,
    Math.floor(age * 8),
  ]);
  if (renderer.cpuEarthKey !== key) {
    const c = (renderer.cpuEarthCanvas ??= document.createElement('canvas'));
    c.width = c.height = size;
    const context = c.getContext('2d');
    const image = context.createImageData(size, size);
    const coordinates = surfaceFrame(body, options, spin);
    const material = stellarMaterial(body, options.time || 0);
    const sample = (map, p) => {
      const u = (Math.atan2(p[1], p[0]) / (2 * Math.PI) + 0.5) * map.width - 0.5;
      const v = Math.max(
        0,
        Math.min(
          map.height - 1,
          (0.5 - Math.asin(Math.max(-1, Math.min(1, p[2]))) / Math.PI) * map.height - 0.5,
        ),
      );
      const x = Math.floor(u);
      const y = Math.floor(v);
      const fx = u - x;
      const fy = v - y;
      const a = 4 * (y * map.width + ((x + map.width) % map.width));
      const b = 4 * (y * map.width + ((x + 1) % map.width));
      const stride = y < map.height - 1 ? map.width * 4 : 0;
      const data = map.data;
      return [0, 1, 2].map(
        (k) =>
          ((data[a + k] * (1 - fx) + data[b + k] * fx) * (1 - fy) +
            (data[a + stride + k] * (1 - fx) + data[b + stride + k] * fx) * fy) /
          255,
      );
    };
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const nx = ((i + 0.5) / size) * 2 - 1;
        const ny = 1 - ((j + 0.5) / size) * 2;
        const r2 = nx * nx + ny * ny;
        if (r2 > 1) continue;
        const b = coordinates(nx, ny, Math.sqrt(1 - r2));
        let color = stellarColor(sample(renderer.earthPixels, b), b, material, true);
        let cloudBody = b;
        let response = air * (1 - (material?.dry || 0) * 0.77);
        if (impact && age >= 0 && air > 0.01 && impact.material <= 2.5) {
          const source = unit3(impact.point);
          const cosine = Math.max(
            -1,
            Math.min(
              1,
              b.reduce((sum, v, k) => sum + v * source[k], 0),
            ),
          );
          const angle = Math.acos(cosine);
          const front = impact.scale * (1 + 5 * Math.sqrt(age + 0.001));
          const width = Math.max(0.008, impact.scale * 0.8);
          const smooth = (a, z, t) => {
            const f = Math.max(0, Math.min(1, (t - a) / (z - a)));
            return f * f * (3 - 2 * f);
          };
          const envelope =
            (1 - Math.exp(-age * 4)) *
            Math.exp(-age * 0.12) *
            (1 - smooth(11, 18, age)) *
            Math.min(1, impact.power) *
            air;
          const compression = Math.exp(-(((angle - front) / width) ** 2)) * envelope;
          const wake = (1 - smooth(front - width, front + width, angle)) * envelope;
          const clearing = (1 - smooth(front * 0.55, front + width, angle)) * wake * 0.94;
          const tangent = b.map((v, k) => v - source[k] * cosine);
          const length = Math.hypot(...tangent);
          const original = Math.max(0, angle - impact.scale * (2.8 * compression + 1.15 * wake));
          if (length > 0.00001)
            cloudBody = source.map(
              (v, k) => v * Math.cos(original) + (tangent[k] / length) * Math.sin(original),
            );
          response *= (1 + 1.8 * compression) * (1 - clearing);
        }
        if (renderer.cloudPixels && response > 0) {
          const lat = Math.asin(Math.max(-1, Math.min(1, b[2])));
          const jets = Math.sin(lat * 9) * 0.55 + Math.sin(lat * 21) * 0.12;
          const drift = time * 0.012 + jets * 0.1 * Math.sin(time * 0.025);
          const p = spinVector(cloudBody, drift);
          const density = sample(renderer.cloudPixels, p);
          const high = sample(
            renderer.cloudPixels,
            spinVector(p, 0.025 * Math.sin(time * 0.018) * (1 - p[2] * p[2])),
          );
          density[2] = high[2];
          const depth = density[0] * 1.2 + density[1] * 3.5 + density[2] * 0.45;
          const blend = Math.max(0, Math.min(1, (depth - 0.105) / 0.435));
          response *= 0.09 + 0.91 * blend * blend * (3 - 2 * blend);
          const whites = [
            [0.9, 0.94, 0.97],
            [0.99, 0.99, 0.98],
            [0.95, 0.97, 1],
          ];
          for (let channel = 0; channel < 3; channel++) {
            const a = 1 - Math.exp(-density[channel] * [1.2, 3.5, 0.45][channel] * response);
            color = color.map((v, k) => v * (1 - a) + whites[channel][k] * a);
          }
        }
        const at = (j * size + i) * 4;
        for (let k = 0; k < 3; k++) image.data[at + k] = Math.round(color[k] * 255);
        image.data[at + 3] = 255 * Math.min(1, 0.5 + (1 - Math.sqrt(r2)) * size * 0.5);
      }
    context.putImageData(image, 0, 0);
    renderer.cpuEarthKey = key;
  }
  target.drawImage(
    renderer.cpuEarthCanvas,
    x - (options.center?.[0] || 0) * scale - scale,
    y + (options.center?.[1] || 0) * scale - scale,
    scale * 2,
    scale * 2,
  );
  return true;
}

export { loadEarthPixels, drawEarthCanvas };
