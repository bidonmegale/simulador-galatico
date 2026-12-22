import { randomImpact } from './vectors.js';

// Bake a small, seamless-in-time layer once. The grain and dust stay fixed
// to the sky rather than following a planet's spin or the simulation clock.
let dustSky;

function skyTexture() {
  if (dustSky !== undefined) return dustSky;
  dustSky = null;
  const w = 1024;
  const h = 640;
  const canvas =
    typeof OffscreenCanvas === 'function'
      ? new OffscreenCanvas(w, h)
      : window.document?.createElement('canvas');
  if (!canvas) return null;
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext('2d');
  const image = context?.createImageData?.(w, h);
  if (!image?.data) return null;
  const grid = new Float32Array(256 * 256);
  for (let i = 0; i < grid.length; i++) grid[i] = randomImpact(i + 29) - 0.5;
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
      const t = y + 0.71 * x - 0.78;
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
      const warm = Math.exp(-Math.pow((x - 0.18) * 3, 2));
      const light =
        cloud * (1 - dust) * Math.max(0, 0.56 + gas * 2.6 + grid[(i + j * w) & 65535] * 0.23);
      const p = (j * w + i) * 4;
      image.data[p] = light * (15 + warm * 18);
      image.data[p + 1] = light * (23 + warm * 4);
      image.data[p + 2] = light * (39 - warm * 16);
      image.data[p + 3] = 255;
    }
  context.putImageData(image, 0, 0);
  // Unresolved stars concentrate along the band. These are decorative only.
  for (let i = 0; i < 5200; i++) {
    const x = randomImpact(i + 96);
    const spread = randomImpact(i + 8300) + randomImpact(i + 16200) - 1;
    const y = 0.78 - 0.71 * x + spread * 0.31;
    context.fillStyle = i % 4 ? '#bfdcff' : '#ffdfc4';
    context.globalAlpha = (0.04 + 0.38 * randomImpact(i + 5290) ** 4) * (1 - Math.abs(spread));
    context.fillRect(x * w, y * h, 0.78, 0.78);
  }
  dustSky = canvas;
  return canvas;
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
function drawStarfield(context, width, height, yaw = 0, pitch = 0, density = 1, deepSky = true) {
  const colors = ['167,202,255', '222,236,255', '255,229,198', '187,211,255'];
  const amount = Math.min(1, Math.sqrt((width * height) / 950000));
  const dx = 0.023 * Math.sin(yaw);
  const dy = 0.026 * Math.sin(pitch);
  context.save();
  const dust = deepSky && skyTexture();
  if (dust) {
    context.globalCompositeOperation = 'lighter';
    context.globalAlpha = 0.72 * density;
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
    const rgb = colors[group % 4];
    const points = starGroups[group];
    const count = Math.min(points.length, Math.ceil(points.length * amount * density));
    context.fillStyle = `rgba(${rgb},${[0.39, 0.57, 0.94][tier]})`;
    context.beginPath();
    for (let i = 0; i < count; i++) {
      const s = points[i];
      const x = ((s.x + 1 + dx) % 1) * width;
      const y = ((s.y + 1 + dy) % 1) * height;
      context.moveTo(x + s.radius, y);
      context.arc(x, y, s.radius, 0, Math.PI * 2);
    }
    context.fill();
    if (tier !== 2) continue;
    for (let i = 0; i < count; i++) {
      const s = points[i];
      const x = ((s.x + 1 + dx) % 1) * width;
      const y = ((s.y + 1 + dy) % 1) * height;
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

function drawBackdrop(g, width, height) {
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
  drawStarfield(g, width, height, 0, 0, 0.82);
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
