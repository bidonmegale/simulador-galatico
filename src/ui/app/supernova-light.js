import { ease } from '../genesis/timing.js';

function radiance(ctx, radius, stops) {
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  for (const [position, color] of stops) gradient.addColorStop(position, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(-radius, -radius, 2 * radius, 2 * radius);
}

// A luz se concentra pouco antes do ressalto. O brilho horizontal decai
// mais depressa que o halo, sem pulsos de tela inteira.
export function drawBurst(ctx, base, elapsed, strength) {
  const luminosity = (0.7 + strength * 0.42) * Math.exp(-Math.max(0, elapsed) * 1.35);
  const rise = ease((elapsed + 0.52) / 0.52);
  if (!rise || elapsed > 6) return;
  const flash = elapsed < 0 ? 0.22 * rise : 1;
  const spread = elapsed < 0 ? 0.7 : 1 + 0.4 * ease(elapsed);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, luminosity * flash);
  radiance(ctx, base * (3.1 + strength) * spread, [
    [0, '#fffded'],
    [0.08, '#fff9dc'],
    [0.2, '#ffc15ec0'],
    [0.47, '#ff641547'],
    [1, '#f5350300'],
  ]);
  ctx.globalAlpha = rise * (elapsed < 0 ? 0.65 : Math.exp(-elapsed * 1.65));
  ctx.scale(base, base);
  ctx.save();
  ctx.scale(1, 0.037);
  radiance(ctx, 5.5, [
    [0, '#ffffff'],
    [0.34, '#81cdff80'],
    [0.72, '#479cff29'],
    [1, '#296eff00'],
  ]);
  ctx.scale(1, 0.14);
  radiance(ctx, 4, [
    [0, '#ffffff'],
    [0.46, '#fff9ccaa'],
    [1, '#fff9cc00'],
  ]);
  ctx.restore();
  ctx.globalAlpha = rise * (elapsed < 0 ? 0.6 : 1 - ease(elapsed / 3.3));
  radiance(ctx, elapsed < 0 ? 0.38 : 1.36 - 0.94 * ease(elapsed / 1.9), [
    [0, '#ffffff'],
    [0.13, '#ffffff'],
    [0.31, '#fff7cdaa'],
    [0.63, '#ff8b1848'],
    [1, '#ff611000'],
  ]);
  if (elapsed > 0) {
    ctx.globalAlpha = ease(elapsed / 1.9) * (1 - ease((elapsed - 2.2) / 3.8));
    radiance(ctx, 1.34, [
      [0, '#e5fcff'],
      [0.07, '#90dbffab'],
      [0.24, '#508eff53'],
      [0.57, '#7434be20'],
      [1, '#6a48c800'],
    ]);
  }
  ctx.restore();
}

// Raios finos atravessam o gás enquanto o núcleo ainda está exposto.
export function drawRays(ctx, radius, elapsed, yaw) {
  const fade = 1 - ease((elapsed - 0.35) / 2.7);
  if (!fade) return;
  ctx.save();
  ctx.rotate(yaw);
  ctx.scale(radius, radius);
  const beam = ctx.createLinearGradient(0, 0, 1, 0);
  beam.addColorStop(0, '#ffecd6a0');
  beam.addColorStop(0.36, '#ffc67a4a');
  beam.addColorStop(0.75, '#ffb06420');
  beam.addColorStop(1, '#ffb06400');
  ctx.fillStyle = beam;
  for (let i = 0; i < 168; i++) {
    ctx.rotate(2.399963);
    const length = 0.52 + 0.62 * ((i * 0.754877666) % 1);
    const width = 0.002 + 0.031 * ((i * 0.56984) % 1) ** 4;
    ctx.globalAlpha = fade * (0.23 + 0.73 * ((i * 0.41421) % 1));
    ctx.save();
    ctx.scale(length, width);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(1, -1);
    ctx.lineTo(1, 1);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

// Direções em uma esfera, com velocidades e rastros independentes.
// O tempo absoluto preserva a trajetória ao pausar e rever o filme.
export function createEjecta() {
  const particles = Array.from({ length: 1050 }, (_, i) => {
    const z = 2 * ((i * 0.56984029) % 1) - 1;
    const angle = i * 2.399963;
    const speed = 0.44 + 0.66 * ((i * 0.754877666) % 1) ** 2;
    return {
      x: Math.sqrt(1 - z * z) * Math.cos(angle) * speed,
      y: Math.sqrt(1 - z * z) * Math.sin(angle) * speed,
      z: z * speed,
      tail: 0.035 + 0.34 * ((i * 0.32517) % 1) ** 3,
      size: 0.4 + 1.5 * ((i * 0.41421) % 1) ** 4,
      color: ['#ffe6b3', '#ff8839', '#fff8e9', '#83dcff'][i % 4],
    };
  });

  return function drawEjecta(ctx, radius, elapsed, yaw, pitch, strength) {
    const sinYaw = Math.sin(yaw);
    const cosYaw = Math.cos(yaw);
    const sinPitch = Math.sin(pitch);
    const cosPitch = Math.cos(pitch);
    const fade = ease(1 + elapsed) * (1 - ease((elapsed - 3.4) / 5.6)) * (0.5 + strength * 0.5);
    const blur = 1 - ease(elapsed / 3.8);
    const expanding = elapsed >= 0;
    const count = expanding ? particles.length : 240;
    const pixelScale = Math.min(1.6, Math.max(0.6, radius / 250));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const p = particles[i];
      const lateral = p.x * sinYaw + p.y * cosYaw;
      const depth = lateral * cosPitch - p.z * sinPitch;
      const scale = radius / (1 - depth * 0.19);
      const x = (p.x * cosYaw - p.y * sinYaw) * scale;
      const y = (lateral * sinPitch + p.z * cosPitch) * scale;
      const tail = p.tail * blur + 0.001;
      ctx.globalAlpha = fade * (0.56 + depth * 0.34);
      ctx.lineWidth = p.size * pixelScale;
      ctx.strokeStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(x * (1 - tail), y * (1 - tail));
      ctx.lineTo(x, y);
      ctx.stroke();
      if (p.size > 1.3) {
        ctx.globalAlpha *= 0.1;
        ctx.lineWidth *= 2.6;
        ctx.stroke();
      }
    }
    ctx.restore();
  };
}
