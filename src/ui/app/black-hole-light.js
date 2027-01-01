import { clamp } from '../genesis/timing.js';

const turn = Math.PI * 2;

// A lente amplia uma população fixa de pontos de fundo, alongando as imagens
// tangencialmente perto do anel. Não lemos pixels dos planetas ou da interface.
function lensedSky(ctx, radius, yaw) {
  if (radius < 10) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const count = radius > 36 ? 220 : 84;
  for (let i = 1; i <= count; i++) {
    const source = (i * 0.75487766) % 1;
    const distance = 1.025 + 1.9 * source ** 2;
    const angle = i * 2.39996 + yaw * (1.4 - source);
    const size = (0.48 + (i % 9) * 0.12) / radius;
    const arc = (size * (0.7 + 21 / (1 + 180 * source ** 2))) / distance;
    ctx.strokeStyle = i % 4 ? '#a9d9ff' : '#ffe9c9';
    ctx.globalAlpha = 0.12 + 0.72 * ((i * 0.56984) % 1) ** 3;
    ctx.lineWidth = size;
    ctx.beginPath();
    ctx.arc(0, 0, distance, angle, angle + arc);
    ctx.stroke();
  }
  ctx.restore();
}

function silhouette(ctx, radius, heat) {
  const halo = ctx.createRadialGradient(0, 0, 0.98, 0, 0, 2.5);
  halo.addColorStop(0, '#effaff');
  halo.addColorStop(0.023, heat > 0.2 ? '#ffad6292' : '#9ac9fb88');
  halo.addColorStop(0.09, heat > 0.2 ? '#fb71423b' : '#6992e537');
  halo.addColorStop(0.32, heat > 0.2 ? '#ff664616' : '#5a7abe13');
  halo.addColorStop(1, '#5369c000');
  ctx.fillStyle = halo;
  ctx.fillRect(-2.5, -2.5, 5, 5);
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, turn);
  ctx.fillStyle = '#010209';
  ctx.fill();
  ctx.strokeStyle = heat > 0.2 ? '#fff1c6' : '#c8e9ff';
  ctx.lineWidth = Math.max(0.011, 1.25 / radius);
  ctx.stroke();
}

// A metade distante do disco forma um arco acima da silhueta. A metade
// próxima cruza a imagem à frente dela. As distâncias aqui são aparentes.
function drawDisk(ctx, radius, front, phase, heat, pitch) {
  if (heat <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const opening = 0.09 + 0.28 * Math.sin(pitch) ** 2;
  const extent = 1.2 + 2.15 * heat;
  const high = radius >= 28;
  const bands = high ? 16 : 8;
  const light = ctx.createLinearGradient(-extent, 0, extent, 0);
  light.addColorStop(0, '#f65723');
  light.addColorStop(0.25, '#ffc978');
  light.addColorStop(0.38, '#fff1db');
  light.addColorStop(0.55, '#ffae57');
  light.addColorStop(0.78, '#ee5927');
  light.addColorStop(1, '#8e251b');
  ctx.strokeStyle = light;
  ctx.lineCap = 'round';
  function trace(orbit, angle, span, steps, offset) {
    for (let j = 0; j <= steps; j++) {
      const a = angle + (span * j) / steps;
      const sin = Math.sin(a);
      const x = orbit * Math.cos(a);
      const bend = front ? 0.16 : 1.08 + 0.1 * orbit;
      const lens = bend * sin * Math.exp((-x * x) / 1.35) * (1 - opening);
      ctx.lineTo(x, orbit * opening * sin + lens + offset);
    }
  }
  const start = front ? 0 : Math.PI;
  const opacity = ctx.globalAlpha * heat;
  // Preencher faixas adjacentes evita repintar a largura do halo inteiro
  // para cada órbita. Só os filamentos em rotação precisam de traços finos.
  ctx.fillStyle = light;
  const spacing = (extent - 0.76) / bands;
  for (let i = 0; i < bands; i++) {
    const u = i / bands;
    const orbit = 1.18 + i * spacing;
    const intensity = opacity * (1 - u) ** 1.5;
    ctx.globalAlpha = intensity * (0.66 + 0.18 * Math.sin(i * 23 + phase * 0.7));
    ctx.beginPath();
    trace(orbit, start, Math.PI, high ? 56 : 22, 0);
    trace(orbit + spacing * 1.32, start + Math.PI, -Math.PI, high ? 56 : 22, 0);
    ctx.fill();
  }
  if (high) {
    // Cada filamento acompanha uma órbita. Os internos giram mais depressa.
    for (let i = 1; i <= 240; i++) {
      const u = ((i * 0.75487766) % 1) ** 1.4;
      const orbit = 1.22 + u * (extent - 0.55);
      const angle = (i * 2.39996 + (phase * 3.5) / orbit ** 1.5) % turn;
      const span = 0.04 + 0.81 * ((i * 0.438447) % 1) ** 2;
      const wrapped = front && angle > Math.PI ? angle - turn : angle;
      const from = Math.max(wrapped, start),
        to = Math.min(wrapped + span, start + Math.PI);
      if (from >= to) continue;
      ctx.strokeStyle = i % 4 ? light : '#fffad9';
      ctx.lineWidth = (0.007 + 0.016 * ((i * 0.56984) % 1)) * (1 + u);
      ctx.globalAlpha = opacity * (0.25 + 0.66 * (1 - u) ** 2);
      ctx.beginPath();
      trace(orbit, from, to - from, 9, 0.049 * Math.sin(i * 13) * (1 + 0.7 * u));
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Escala em raios visuais da silhueta. A massa em M☉ regula unicamente a
// extensão e o brilho da imagem. O horizonte físico é calculado no domínio.
export function drawBlackHoleLight(ctx, radius, seconds, diskMass, yaw, pitch, feeding = false) {
  // O primeiro termo deixa visível até um disco de massa planetária. O
  // segundo mantém legível o crescimento quando uma estrela alimenta o disco.
  // A escala do vento destaca um disco muito tênue sem alterar sua massa.
  const windGlow = feeding ? Math.min(0.44, 0.12 * Math.log10(1 + diskMass * 1e20)) : 0;
  const heat = Math.max(
    windGlow,
    clamp(0.067 * Math.log10(1 + diskMass * 1e10) + 0.33 * diskMass ** 0.27, 0, 1),
  );
  ctx.save();
  ctx.rotate(-0.22 + 0.14 * Math.sin(yaw));
  lensedSky(ctx, radius, yaw);
  const phase = seconds + turn + (yaw % turn);
  drawDisk(ctx, radius, false, phase, heat, pitch);
  silhouette(ctx, radius, heat);
  if (heat > 0) {
    ctx.save();
    ctx.globalAlpha *= heat;
    ctx.scale(1, 0.17 + 0.32 * Math.abs(Math.sin(pitch)));
    const reach = 2 + 3 * heat;
    const haze = ctx.createRadialGradient(0, 0, 0, 0, 0, reach);
    haze.addColorStop(0, '#ffa55400');
    haze.addColorStop(0.31, '#ff893834');
    haze.addColorStop(0.62, '#f54e2219');
    haze.addColorStop(1, '#f54e2200');
    ctx.fillStyle = haze;
    ctx.fillRect(-reach, -reach, reach * 2, reach * 2);
    ctx.restore();
    drawDisk(ctx, radius, true, phase, heat, pitch);
  }
  ctx.restore();
}
