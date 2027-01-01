import { neutronRadiusKm } from '../../domain/stars/model.js';
import { ease } from '../genesis/timing.js';

const turn = 2 * Math.PI;
const colors = ['#75dcff', '#beaeff'];

function drawOrbitLabel(ctx, star, label, offset) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#040a18';
  ctx.fillStyle = star.color;
  ctx.strokeText(label, star.x, star.y + offset);
  ctx.fillText(label, star.x, star.y + offset);
  ctx.restore();
}

// As cristas sugerem a fase orbital. A distância entre elas não representa
// o comprimento de onda físico, muito maior que o par no início do filme.
function waveTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const scale = canvas.width / 4;
  ctx.translate(scale * 2, scale * 2);
  ctx.scale(scale, scale);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 2; i++) {
    ctx.rotate(Math.PI);
    const intensity = ctx.createRadialGradient(0, 0, 0.2, 0, 0, 1.92);
    intensity.addColorStop(0, colors[i] + '00');
    intensity.addColorStop(0.17, colors[i] + 'a0');
    intensity.addColorStop(0.56, colors[i] + '51');
    intensity.addColorStop(1, colors[i] + '00');
    ctx.strokeStyle = intensity;
    ctx.beginPath();
    for (let j = 0; j <= 480; j++) {
      const theta = (-turn * j) / 176;
      const radius = 0.25 + (1.7 * j) / 480;
      ctx.lineTo(radius * Math.cos(theta), radius * Math.sin(theta));
    }
    for (const width of [0.13, 0.048, 0.019, 0.004]) {
      ctx.globalAlpha = width > 0.02 ? 0.12 : 0.43;
      ctx.lineWidth = Math.max(1 / scale, width);
      ctx.stroke();
    }
  }
  return canvas;
}

let waves;
function drawWaves(ctx, size, angle, pitch, strength) {
  waves ??= waveTexture();
  ctx.save();
  ctx.scale(size, -size * Math.sin(pitch));
  ctx.rotate(angle);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = strength;
  ctx.drawImage(waves, -2, -2, 4, 4);
  ctx.restore();
}

function drawWake(ctx, star, pitch, size, progress, strength) {
  const { angle, radius, distance, color } = star;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  const sin = Math.sin(pitch);
  const cos = Math.cos(pitch);
  // Filamentos que se abrem para trás no plano orbital, com pequenas
  // oscilações verticais. A semente depende da fibra, não do quadro.
  for (let i = 0; i < 38; i++) {
    const strand = Math.sin(i * 17.8);
    const far = i % 5 === 0;
    const length = (1.65 + Math.cos(i * 13.57)) * (0.6 + progress * 0.65);
    const spread = 0.66 * strand;
    const vertical = Math.sin(i * 45.7 + progress * 8) * 0.38;
    const end = angle - length;
    const origin = distance + radius * (0.4 + spread);
    const reach = origin + length * size * 0.16;
    const gradient = ctx.createLinearGradient(
      star.x,
      star.y,
      Math.cos(end) * reach,
      -Math.sin(end) * reach * sin - vertical * radius * cos,
    );
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, color + '00');
    ctx.strokeStyle = gradient;
    ctx.globalAlpha = strength * (far ? 0.065 : 0.18 + 0.13 * Math.sin(i));
    ctx.lineWidth = far ? radius * 0.38 : 0.6 + radius * 0.022 * (1 + strand);
    ctx.beginPath();
    for (let j = 0; j <= 24; j++) {
      const u = j / 24;
      const theta = angle - length * u;
      const r = origin + (reach - origin) * u;
      const height = radius * (vertical + u * 0.15 * Math.sin(i + u * 8 + angle));
      ctx.lineTo(r * Math.cos(theta), -r * Math.sin(theta) * sin - height * cos);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function drawNeutronOrbit(ctx, report, frame, view, size, compact) {
  const { yaw, pitch, showLabels } = view;
  const { orbit, progress, joined, preview } = frame;
  // Comprimir o número de voltas sem trocar a separação nem a frequência
  // indicadas pelo modelo. Uma única escala para os dois raios e a órbita.
  const angle = yaw + 0.43 + 2.45 * turn * orbit.phaseFraction;
  const scale = (size * (1.28 + 0.55 * ease(progress))) / (8 * neutronRadiusKm);
  const radius = scale * neutronRadiusKm;
  const separation = orbit.separationKm * scale * (1 - joined);
  const fraction = report.secondaryMass / (report.primaryMass + report.secondaryMass);
  const stars = [-fraction, 1 - fraction].map((weight, index) => {
    const distance = Math.abs(weight) * separation;
    return {
      index,
      kind: 'neutron_star',
      color: colors[index],
      angle: angle + (index ? 0 : Math.PI),
      distance,
      radius,
      x: weight * separation * Math.cos(angle),
      y: -weight * separation * Math.sin(angle) * Math.sin(pitch),
      z: weight * separation * Math.sin(angle) * Math.cos(pitch),
    };
  });
  drawWaves(ctx, size, angle, pitch, (0.64 + progress * 0.32) * (1 - joined));
  for (const star of stars) drawWake(ctx, star, pitch, size, progress, 1 - joined);
  for (const star of stars.sort((a, b) => a.z - b.z)) {
    ctx.save();
    ctx.translate(star.x, star.y);
    // Alongamento de maré ilustrativo nos últimos instantes.
    const axis = Math.atan2(Math.sin(angle) * -Math.sin(pitch), Math.cos(angle));
    const stretch = 1 + 0.13 * ((2 * neutronRadiusKm) / orbit.separationKm) ** 3;
    ctx.rotate(axis);
    ctx.scale(stretch, 1 / Math.sqrt(stretch));
    ctx.globalAlpha = 1 - joined;
    compact(ctx, star, 0, 0, radius, progress * 7 + star.index * 2);
    ctx.restore();
  }
  if (!preview || !showLabels) return;
  for (const star of stars) {
    const mass = star.index ? report.secondaryMass : report.primaryMass;
    const label = (star.index ? 'B' : 'A') + ' · ' + mass.toLocaleString('pt-BR') + ' M☉';
    const sign = star.y === 0 ? (star.index ? -1 : 1) : Math.sign(star.y);
    drawOrbitLabel(ctx, star, label, sign * (radius + 22));
  }
}
