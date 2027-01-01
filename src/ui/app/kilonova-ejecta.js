import { blueComponent, redComponent } from '../../domain/stars/kilonova-light.js';
import { ease } from '../genesis/timing.js';

const turn = 2 * Math.PI;
const knotsPerStream = 38;

// Ventos polares azuis e duas caudas de maré avermelhadas no plano do
// par. A geometria é ilustrativa. Inclinação e azimute só mudam a vista.
function buildCloud(polar) {
  let seed = polar ? 19482 : 5297;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const knots = [];
  for (let i = 0; i < 120; i++) {
    const sign = i % 2 ? 1 : -1;
    const angle = turn * random();
    const speed = 0.62 + 0.42 * random();
    const latitude = random() - 0.5;
    const ripple = random() * turn;
    const density = 0.55 + random() * 0.9;
    const length = 0.31 + random() * 0.69;
    for (let j = 0; j < knotsPerStream; j++) {
      const s = (j / (knotsPerStream - 1)) * length;
      const turbulence = 0.048 * Math.sin(13 * s + ripple) + 0.02 * Math.sin(34 * s + angle);
      const radius = polar
        ? speed * (0.26 + 0.37 * Math.sin(s * Math.PI) + latitude * 0.28)
        : speed * (0.35 + 0.76 * s);
      const theta = polar
        ? angle + sign * s + turbulence
        : (i % 2) * Math.PI - 3.8 * s + latitude * 1.1 + turbulence * 2;
      const z = polar
        ? sign * speed * (0.23 + s) * (1 + turbulence)
        : (latitude * 0.4 + turbulence + 0.09 * Math.sin(8 * s + angle)) * radius;
      const width = random();
      const hot = random() < 0.17;
      const size = 0.012 + 0.13 * width ** 2;
      const distance = radius + turbulence + (random() - 0.5) * size;
      knots.push({
        x: distance * Math.cos(theta),
        y: distance * Math.sin(theta),
        z: z + (random() - 0.5) * size,
        size,
        density,
        hot,
        projectedX: 0,
        projectedY: 0,
        alpha: (0.09 + 0.45 * (1 - width) ** 3) * (hot ? 1 : 0.78) * (1.15 - s * 0.58),
      });
    }
  }
  return knots;
}

// Manter alguns fios e grumos brilhantes na resolução da tela. Os pontos
// são as projeções da mesma corrente que alimenta o volume difuso.
function drawFilaments(ctx, knots, polar, radius, intensity) {
  ctx.save();
  ctx.scale(radius, radius);
  ctx.strokeStyle = polar ? '#86e7ff' : '#ffe2a8';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(0.7 / radius, 0.003);
  for (let start = 0; start < knots.length; start += 5 * knotsPerStream) {
    const first = knots[start];
    ctx.beginPath();
    ctx.moveTo(first.projectedX, first.projectedY);
    for (let j = 1; j < knotsPerStream - 2; j += 2) {
      const a = knots[start + j];
      const b = knots[start + j + 2];
      ctx.quadraticCurveTo(
        a.projectedX,
        a.projectedY,
        (a.projectedX + b.projectedX) / 2,
        (a.projectedY + b.projectedY) / 2,
      );
    }
    ctx.globalAlpha = 0.105 * intensity * first.density;
    ctx.stroke();
  }
  ctx.fillStyle = ctx.strokeStyle;
  ctx.globalAlpha = 0.55 * intensity;
  for (const knot of knots) {
    if (!knot.hot) continue;
    const diameter = Math.max(0.8 / radius, 0.004 + knot.alpha * 0.006);
    ctx.fillRect(
      knot.projectedX - diameter / 2,
      knot.projectedY - diameter / 2,
      diameter,
      diameter,
    );
  }
  ctx.restore();
}

// Acumular a densidade antes de convertê-la em cor. Somar milhares de
// imagens diretamente em 8 bits satura o centro e apaga os filamentos.
// A tabela de emissão mantém as regiões densas distintas nas duas bandas.
function emissionTable(polar) {
  const table = new Uint8ClampedArray(4096 * 4);
  for (let i = 0; i < 4096; i++) {
    const column = i / 255;
    const faint = 1 - Math.exp(-1.55 * column);
    const warm = 1 - Math.exp(-0.65 * column);
    const bright = 1 - Math.exp(-0.16 * column);
    table[4 * i] = polar ? 38 * faint + 175 * bright : 252 * faint;
    table[4 * i + 1] = polar ? 220 * warm + 31 * bright : 103 * warm + 117 * bright;
    table[4 * i + 2] = polar ? 252 * faint : 48 * faint + 65 * bright ** 2;
    table[4 * i + 3] = 255;
  }
  return new Uint32Array(table.buffer);
}

// Projetar as nuvens difusas em grades menores. Cada grumo ocupa no
// máximo 9 × 9 amostras. Reunir as escalas por interpolação bilinear antes
// de converter a densidade em cor preserva o brilho e evita halos quadrados.
function expand(coarse, fine) {
  const width = coarse.width;
  const low = coarse.column;
  const high = fine.column;
  for (let y = 0; y < width - 1; y++) {
    let from = y * width;
    let to = 4 * y * width;
    for (let x = 0; x < width - 1; x++, from++, to += 2) {
      const a = low[from],
        b = low[from + 1];
      const c = low[from + width],
        d = low[from + width + 1];
      high[to] += a;
      high[to + 1] += 0.5 * (a + b);
      high[to + fine.width] += 0.5 * (a + c);
      high[to + fine.width + 1] += 0.25 * (a + b + c + d);
    }
  }
}

function deposit({ column, width }, cx, cy, radius, amount) {
  const left = Math.max(0, Math.ceil(cx - radius));
  const right = Math.min(width - 1, Math.floor(cx + radius));
  const top = Math.max(0, Math.ceil(cy - radius));
  const bottom = Math.min(width - 1, Math.floor(cy + radius));
  const inverse = 1 / (radius * radius);
  for (let y = top; y <= bottom; y++) {
    const line = 1 - (y - cy) ** 2 * inverse;
    const offset = y * width;
    for (let x = left; x <= right; x++) {
      const weight = line - (x - cx) ** 2 * inverse;
      if (weight > 0) {
        const square = weight * weight;
        column[offset + x] += amount * square * square * weight;
      }
    }
  }
}

function cloudRenderer(polar) {
  const knots = buildCloud(polar);
  const colors = emissionTable(polar);
  const width = 384;
  const extent = 1.62;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = width;
  const context = canvas.getContext('2d', { alpha: false });
  const image = context.createImageData(width, width);
  const pixels = new Uint32Array(image.data.buffer);
  const levels = [width, width / 2, width / 4, width / 8].map((width) => ({
    width,
    column: new Float32Array(width * width),
  }));
  const column = levels[0].column;
  let lastRotation, lastPitch;
  function project(rotation, pitch) {
    if (rotation === lastRotation && pitch === lastPitch) return;
    lastRotation = rotation;
    lastPitch = pitch;
    const sin = Math.sin(rotation),
      cos = Math.cos(rotation);
    const sinPitch = Math.sin(pitch),
      cosPitch = Math.cos(pitch);
    for (const level of levels) level.column.fill(0);
    for (const knot of knots) {
      const x = knot.x * cos - knot.y * sin;
      const along = knot.x * sin + knot.y * cos;
      const y = -along * sinPitch - knot.z * cosPitch;
      const depth = along * cosPitch - knot.z * sinPitch;
      const perspective = 1 / (1 - depth * 0.14);
      knot.projectedX = x * perspective;
      knot.projectedY = y * perspective;
      const scale = (width / (2 * extent)) * perspective;
      const radius = Math.max(1.5, scale * knot.size);
      const level = radius > 16 ? 3 : radius > 8 ? 2 : radius > 4 ? 1 : 0;
      const ratio = levels[level].width / width;
      deposit(
        levels[level],
        (width / 2 + x * scale) * ratio,
        (width / 2 + y * scale) * ratio,
        radius * ratio,
        knot.density * knot.alpha,
      );
    }
    for (let i = levels.length - 1; i > 0; i--) expand(levels[i], levels[i - 1]);
    for (let i = 0; i < column.length; i++)
      pixels[i] = colors[Math.min(4095, Math.round(column[i] * 255))];
    context.putImageData(image, 0, 0);
  }

  return function drawCloud(ctx, radius, rotation, pitch, intensity) {
    if (intensity < 0.002) return;
    project(rotation, pitch);
    const reach = radius * extent;
    ctx.globalAlpha = Math.min(1, intensity);
    ctx.drawImage(canvas, -reach, -reach, 2 * reach, 2 * reach);
    drawFilaments(ctx, knots, polar, radius, ctx.globalAlpha);
  };
}

export function createKilonovaEjecta() {
  const polar = cloudRenderer(true);
  const equatorial = cloudRenderer(false);

  return function drawKilonovaEjecta(ctx, frame, size, yaw, pitch) {
    const { days, power, joined } = frame;
    // Comprimir o raio da frente e o alcance dinâmico da luz. A energia
    // entregue aos mundos usa a velocidade e a potência sem compressão.
    const expansion = Math.log1p(days * 20);
    const blue = (power.blue / blueComponent.peakWatts) ** 0.5;
    const red = (power.red / redComponent.peakWatts) ** 0.5;
    const twist = 1.3 * ease(joined) + expansion * 0.22;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    polar(ctx, size * (0.28 + expansion * 0.25), yaw + twist, pitch, blue * 1.12);
    equatorial(ctx, size * (0.23 + expansion * 0.17), yaw + twist, pitch, red);
    ctx.restore();
  };
}
