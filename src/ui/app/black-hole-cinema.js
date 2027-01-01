import { ease } from '../genesis/timing.js';
import { drawBlackHoleLight } from './black-hole-light.js';
import { drawStellarFrame } from './stellar-optics.js';

export const collapseSeconds = 8;
const turn = 2 * Math.PI;

function drawMatter(ctx, body, radius, seconds, view, renderer, rgba, width, height) {
  if (radius < 0.5) return;
  const pitch = view.pitch;
  function surface() {
    if (!renderer.available) return false;
    ctx.save();

    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.35, 0, turn);
    ctx.clip();
    const drawn = renderer.draw(ctx, body, 0, 0, radius, {
      yaw: view.yaw + seconds * 0.18,
      pitch,
      roll: 0,
      zoom: 1,
      now: seconds * 1000,
      time: 0,
      cinematic: true,
      viewport: [width, height],
    });
    ctx.restore();
    return drawn;
  }

  drawStellarFrame(ctx, body, rgba, 0, 0, radius, [width, height], surface, null, seconds);
  if (!renderer.available) {
    const gas = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    gas.addColorStop(0, '#fffde4de');
    gas.addColorStop(0.78, '#ffb449aa');
    gas.addColorStop(1, '#fe6c29a8');
    ctx.fillStyle = gas;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, turn);
    ctx.fill();
  }
}

// Trajetórias paramétricas em espiral. O tempo é o do filme, inclusive ao
// rever o evento. A projeção da matéria não participa do teste de captura.
function swirl(ctx, radius, seconds, yaw, pitch, amount) {
  if (amount <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.rotate(-0.22);
  ctx.scale(radius, radius * (0.43 + 0.48 * Math.abs(Math.sin(pitch))));
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 2.15);
  glow.addColorStop(0, '#ffe39dc4');
  glow.addColorStop(0.28, '#ff862063');
  glow.addColorStop(0.55, '#eb47211e');
  glow.addColorStop(1, '#f73f0000');
  ctx.globalAlpha = amount;
  ctx.fillStyle = glow;
  ctx.fillRect(-2.15, -2.15, 4.3, 4.3);
  // O raio diminui enquanto o plasma gira. A dispersão angular independente
  // do raio mantém a espiral contínua ao girar a câmera.
  for (let i = 1; i <= 410; i++) {
    const u = (i * 0.754877666 + 2 - seconds * 0.19) % 1;
    const orbit = 0.38 + u * 1.85;
    const scatter = Math.sin(i * 17.58) * 0.66 + Math.sin(i * 13.277) * 0.33;
    const angle = ((i % 3) * turn) / 3 + scatter + yaw + seconds * 1.4 - 5.8 * Math.log(orbit);
    const slope = 1 + 0.14 * Math.sin(i * 23);
    const haze = i % 5 === 0;
    ctx.strokeStyle = i % 4 ? '#ff661b' : '#ffe6b2';
    ctx.lineWidth = haze ? 0.087 : 0.003 + (i % 9) * 0.0017;
    ctx.globalAlpha = amount * ease(u / 0.16) * (1 - u) ** 1.6 * (haze ? 0.11 : 0.95);
    if (ctx.globalAlpha < 0.004) continue;
    const arc = 0.96 - u * 0.75;
    const end = orbit * (0.84 + u * 0.125);
    const mid = ((orbit + end) * 0.5) / Math.cos(arc * 0.5);
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * orbit, Math.sin(angle) * orbit * slope);
    ctx.quadraticCurveTo(
      Math.cos(angle + arc * 0.5) * mid,
      Math.sin(angle + arc * 0.5) * mid * slope,
      Math.cos(angle + arc) * end,
      Math.sin(angle + arc) * end * slope,
    );
    ctx.stroke();
  }
  ctx.restore();
}

export function drawCollapse(ctx, width, height, seconds, camera, star, renderer, rgba) {
  const { y, radius: base, yaw, pitch } = camera;
  const shrink = ease((seconds - 0.6) / 4.6);
  const reveal = ease((seconds - 4.1) / 1.6);
  const plasma = ease(seconds / 2.9) * (1 - ease((seconds - 5.1) / 2.9));
  ctx.save();
  ctx.translate(width / 2, y);
  const radius = base * (1 - 0.98 * shrink);
  if (reveal < 1) {
    ctx.save();
    ctx.rotate(-shrink * seconds * 0.4);
    drawMatter(ctx, star, radius, seconds, camera, renderer, rgba, width, height);
    ctx.restore();
  }
  swirl(ctx, base * (1 - 0.29 * shrink), seconds, yaw, pitch, plasma);
  if (reveal > 0) {
    const core = base * 0.51 * reveal;
    ctx.save();
    ctx.scale(core, core);
    // O anel transitório usa plasma da própria estrela. Ao fim, não sobra disco.
    drawBlackHoleLight(ctx, core, seconds, star.mass * 0.02 * plasma ** 8, yaw, pitch);
    ctx.restore();
  }
  ctx.restore();
  return seconds < 2
    ? 'Contração da estrela'
    : seconds < 4
      ? 'Rotação do plasma'
      : seconds < 6
        ? 'Distorção da luz'
        : seconds < collapseSeconds
          ? 'Formação do horizonte'
          : 'Buraco negro';
}
