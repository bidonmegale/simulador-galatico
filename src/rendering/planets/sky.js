import { randomImpact } from './vectors.js';
import { skyProfile } from './sky-regions.js';

// Bake a small, seamless-in-time layer once. The grain and dust stay fixed
// to the sky rather than following a planet's spin or the simulation clock.
const textures = new Map();

function skyTexture(profile) {
  // Keep the current system and one other view (e.g. comparison or genesis).
  const key = profile.region + profile.seed;
  if (!textures.has(key)) {
    if (textures.size >= 2) textures.delete(textures.keys().next().value);
    textures.set(key, bakeSky(profile));
  }
  return textures.get(key);
}

export function prepareSky(host) {
  const profile = skyProfile(host);
  if (profile.region !== 'outer') skyTexture(profile);
}

function skyCanvas(w, h) {
  const canvas =
    typeof OffscreenCanvas === 'function'
      ? new OffscreenCanvas(w, h)
      : window.document?.createElement('canvas');
  if (!canvas) return null;
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function bakeSky({ region, seed }) {
  const w = 800;
  const h = 500;
  const center = region === 'center';
  const young = region === 'young';
  const nebula = region === 'nebula';
  const offset = seed % 65536;
  const slope = seed ? 0.49 + randomImpact(offset) * 0.45 : 0.71;
  const intercept = 0.43 + slope / 2;
  const canvas = skyCanvas(w, h);
  if (!canvas) return null;
  const context = canvas.getContext('2d');
  const image = context?.createImageData?.(w, h);
  if (!image?.data) return null;
  const grid = new Float32Array(256 * 256);
  for (let i = 0; i < grid.length; i++) grid[i] = randomImpact(i + 29 + offset) - 0.5;
  function sample(x, y) {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const a = i & 255;
    const b = (i + 1) & 255;
    const c = (j & 255) * 256;
    const d = ((j + 1) & 255) * 256;
    let u = x - i;
    let v = y - j;
    u *= u * (3 - 2 * u);
    v *= v * (3 - 2 * v);
    return (
      (grid[c + a] * (1 - u) + grid[c + b] * u) * (1 - v) +
      (grid[d + a] * (1 - u) + grid[d + b] * u) * v
    );
  }
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = i / w;
      const y = j / h;
      const t = y + slope * x - intercept;
      let u = x * 7;
      let v = t * 8;
      let gas = 0;
      const warp = sample(u, v);
      v += warp * 1.7;
      for (let k = 0, weight = 0.55; k < 7; k++, weight *= 0.69) {
        gas += weight * sample(u, v);
        const next = 1.78 * u - 1.04 * v;
        v = 1.04 * u + 1.78 * v;
        u = next;
      }
      const lane = t + 0.09 * warp + 0.08 * gas;
      const cloud = Math.exp(-lane * lane * 19);
      const dust = 0.86 * Math.exp(-Math.pow((lane + 0.038 * gas) / 0.04, 2));
      const grain = grid[(i + j * w) & 65535];
      const light = cloud * (1 - dust) * Math.max(0, 0.56 + gas * 2.6 + grain * 0.23);
      const p = (j * w + i) * 4;
      if (nebula || young) {
        // Turbulence bends the narrow emission fronts along the cloud edges.
        const ridge = lane + 0.14 * gas + 0.045 * warp;
        const wisps = Math.exp(-ridge * ridge * 175) * (0.7 + 0.6 * warp + grain * 0.14);
        const knot = Math.exp(-((x - 0.72) ** 2) * 18);
        const emission = light * (0.56 + knot * 0.56);
        image.data[p] = emission * (young ? 24 : 65) + wisps * (young ? 76 : 18);
        image.data[p + 1] = emission * (young ? 48 : 16) + wisps * 47;
        image.data[p + 2] = emission * (young ? 69 : 43) + wisps * (young ? 26 : 96);
      } else if (center) {
        const bulge = Math.exp(-((x - 0.64) ** 2) * 8);
        const gold = light * (0.6 + bulge * 0.5) + cloud * bulge * 0.25;
        image.data[p] = gold * 84;
        image.data[p + 1] = gold * 56;
        image.data[p + 2] = gold * 30 + light * 6;
      } else {
        const warm = Math.exp(-((x - 0.18) ** 2) * 9);
        image.data[p] = light * (15 + warm * 18);
        image.data[p + 1] = light * (23 + warm * 4);
        image.data[p + 2] = light * (39 - warm * 16);
      }
      image.data[p + 3] = 255;
    }
  context.putImageData(image, 0, 0);
  // Unresolved stars concentrate along the band. These are decorative only.
  for (let i = offset; i < offset + (center ? 13500 : 4400); i++) {
    const x = randomImpact(i + 96);
    const spread = randomImpact(i + 8300) + randomImpact(i + 16200) - 1;
    const y = intercept - slope * x + spread * 0.31;
    context.fillStyle = i % 4 && !center ? '#bfdcff' : '#ffdfc4';
    context.globalAlpha = (0.04 + 0.38 * randomImpact(i + 5290) ** 4) * (1 - Math.abs(spread));
    context.fillRect(x * w, y * h, center ? 0.87 : 0.68, center ? 0.87 : 0.68);
  }

  return canvas;
}

// A single transparent sprite serves all inclinations and distances.
let spiral;
function bakeSpiral() {
  const size = 128;
  const canvas = skyCanvas(size, size);
  const context = canvas?.getContext('2d');
  const image = context?.createImageData?.(size, size);
  if (!image?.data) return null;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (2 * i + 1) / size - 1;
      const y = (2 * j + 1) / size - 1;
      const r = Math.hypot(x, y);
      const core = Math.exp(-r * r * 52);
      const grain = randomImpact(i + j * size);
      const phase = Math.atan2(y, x) - Math.log(0.14 + r) * 2.5 + grain * 0.3;
      const arms = Math.cos(phase) ** 6 * (0.65 + grain * 0.7);
      const p = (j * size + i) * 4;
      image.data[p] = 152 + 120 * core;
      image.data[p + 1] = 176 + 62 * core;
      image.data[p + 2] = 245 - 44 * core;
      image.data[p + 3] = 160 * core + (38 + 96 * arms) * Math.max(0, 1 - r) ** 1.6;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

// Very distant objects barely shift. Draw in screen space so the projected
// disks retain their aspect ratio when a phone is rotated.
function drawDistantGalaxies(context, width, height, seed, dx, dy) {
  if (spiral === undefined) spiral = bakeSpiral();
  if (!spiral) return;
  const scale = Math.min(width, height);
  for (let i = 0; i < 12; i++) {
    const key = (seed % 65536) + i;
    const x = (i === 0 ? 0.73 : randomImpact(key)) + dx * 0.06;
    const y = (i === 0 ? 0.26 : randomImpact(key + 20)) + dy * 0.06;
    const radius = scale * (i === 0 ? 0.055 : 0.012 + 0.023 * randomImpact(key + 40));
    context.save();
    context.translate(x * width, y * height);
    context.rotate(randomImpact(key + 60) * Math.PI);
    context.scale(radius, radius * (0.19 + randomImpact(key + 80) * 0.42));
    context.drawImage(spiral, -1, -1, 2, 2);
    context.restore();
  }
}

// The background has no random work, texture uploads or allocations per star per frame.
const starGroups = Array.from({ length: 12 }, (_, group) => {
  const tier = Math.floor(group / 4);
  const count = [270, 74, 9][tier];
  return Array.from({ length: count }, (_, i) => ({
    x: randomImpact(i + group * 311),
    y: randomImpact(i + group * 311 + 4800),
    radius: [0.37, 0.61, 1.02][tier] * (0.72 + 0.55 * randomImpact(i + group * 311 + 9800)),
  }));
});
function drawStarfield(
  context,
  width,
  height,
  yaw = 0,
  pitch = 0,
  density = 1,
  deepSky = true,
  host = undefined,
) {
  const profile = skyProfile(host);
  const colors = ['167,202,255', '222,236,255', '255,229,198', '187,211,255'];
  const amount = Math.min(1, Math.sqrt((width * height) / 950000));
  const dx = 0.023 * Math.sin(yaw);
  const dy = 0.026 * Math.sin(pitch);
  context.save();
  const outer = profile.region === 'outer';
  if (outer) {
    context.fillStyle = '#02040b';
    context.fillRect(0, 0, width, height);
    drawDistantGalaxies(context, width, height, profile.seed, dx, dy);
    density *= 0.64;
  }
  const dust = deepSky && !outer && skyTexture(profile);
  if (dust) {
    context.globalCompositeOperation = 'lighter';
    context.globalAlpha = density * (profile.region === 'local' ? 0.52 : 0.84);
    context.drawImage(
      dust,
      (dx - 0.035) * width,
      (dy - 0.035) * height,
      width * 1.07,
      height * 1.07,
    );
    context.globalCompositeOperation = 'source-over';
    context.globalAlpha = 1;
  }
  for (let group = 0; group < starGroups.length; group++) {
    const tier = Math.floor(group / 4);
    // Keep the galactic map on its original single plane.
    const depth = deepSky ? [0.18, 0.46, 0.75][tier] : 1;
    const shiftX = dx * depth + (profile.seed % 997) / 997;
    const shiftY = dy * depth + (profile.seed % 991) / 991;
    const rgb = colors[group % 4];
    const points = starGroups[group];
    const count = Math.min(points.length, Math.ceil(points.length * amount * density));
    context.fillStyle = `rgba(${rgb},${[0.39, 0.57, 0.94][tier]})`;
    context.beginPath();
    for (let i = 0; i < count; i++) {
      const s = points[i];
      const x = ((s.x + 1 + shiftX) % 1) * width;
      const y = ((s.y + 1 + shiftY) % 1) * height;
      context.moveTo(x + s.radius, y);
      context.arc(x, y, s.radius, 0, Math.PI * 2);
    }
    context.fill();
    if (tier !== 2) continue;
    for (let i = 0; i < count; i++) {
      const s = points[i];
      const x = ((s.x + 1 + shiftX) % 1) * width;
      const y = ((s.y + 1 + shiftY) % 1) * height;
      const r = s.radius * 9;
      const glow = context.createRadialGradient(x, y, 0, x, y, r);
      glow.addColorStop(0, `rgba(${rgb},.54)`);
      glow.addColorStop(0.22, `rgba(${rgb},.13)`);
      glow.addColorStop(1, `rgba(${rgb},0)`);
      context.fillStyle = glow;
      context.fillRect(x - r, y - r, r * 2, r * 2);
      if (s.radius > 1.19) {
        context.fillRect(x - r, y - 0.35, r * 2, 0.7);
        context.fillRect(x - 0.35, y - r, 0.7, r * 2);
      }
    }
  }
  context.restore();
}

function drawBackdrop(g, width, height, host = undefined, yaw = 0, pitch = 0) {
  const glow = g.createRadialGradient(
    width * 0.48,
    height * 0.52,
    0,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.68,
  );
  glow.addColorStop(0, '#102039');
  glow.addColorStop(0.58, '#060e1c');
  glow.addColorStop(1, '#03060d');
  g.fillStyle = glow;
  g.fillRect(0, 0, width, height);
  g.save();
  drawStarfield(g, width, height, yaw, pitch, 0.82, true, host);
  const inset = width * 0.035;
  const length = width * 0.028;
  g.strokeStyle = '#86b6c327';
  g.lineWidth = Math.max(1, width / 700);
  for (const [x, y, dx, dy] of [
    [inset, inset, 1, 1],
    [width - inset, inset, -1, 1],
    [inset, height - inset, 1, -1],
    [width - inset, height - inset, -1, -1],
  ]) {
    g.beginPath();
    g.moveTo(x, y + dy * length);
    g.lineTo(x, y);
    g.lineTo(x + dx * length, y);
    g.stroke();
  }
  g.restore();
}

// Shared mouse/touch camera. Distances are CSS pixels and are normalized by the
// visible globe radius; a drag carries the surface in the same direction.

export { drawStarfield, drawBackdrop };
