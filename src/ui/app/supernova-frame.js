import { drawStellarFrame } from './stellar-optics.js';
import { createCompactBodyPainter } from './compact-body.js';
import { ease } from '../genesis/timing.js';
import { createGasLayers } from './supernova-gas.js';
import { createEjecta, drawBurst, drawRays } from './supernova-light.js';

export const flashSeconds = 3;
export const novaSeconds = 12;

function drawLayer(ctx, image, radius, angle, tilt, opacity) {
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.scale(1, tilt);
  ctx.rotate(angle);
  ctx.drawImage(image, -radius, -radius, 2 * radius, 2 * radius);
  ctx.restore();
}

export function createSupernovaFrame(star, explosion, renderer, rgba, planets) {
  const compact = createCompactBodyPainter(rgba);
  const strength = explosion.report.intensity / 100;
  // Escala comprimida para mostrar a frente cruzando as órbitas em poucos segundos.
  const markers = planets.map((body) => {
    const [x, y, z] = body.position.map((value, i) => value - star.position[i]);
    return { angle: Math.atan2(y, x), distance: Math.hypot(x, y, z), color: body.color };
  });
  const outer = Math.max(1e-9, ...markers.map((point) => point.distance));
  const drawEjecta = createEjecta();
  let gas;

  function drawCollapse(ctx, base, seconds, yaw, pitch, width, height) {
    const elapsed = seconds - flashSeconds;
    const contraction = Math.max(0, elapsed + 1);
    const radius =
      base *
      (1 + 0.07 * Math.sin(seconds * (7 + seconds * 1.4))) *
      (1 - 0.94 * ease(contraction ** 2));
    if (contraction)
      drawEjecta(ctx, base * (2.7 - contraction * 2.6), elapsed, yaw, pitch, strength);
    drawStellarFrame(
      ctx,
      star,
      rgba,
      0,
      0,
      radius,
      [width, height],
      () => {
        if (!renderer.available) return false;
        // A textura WebGL pode manter pixels da resolução anterior nas
        // bordas do recorte durante a contração rápida da estrela.
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, radius * 1.32, 0, 2 * Math.PI);
        ctx.clip();
        const drawn = renderer.draw(ctx, star, 0, 0, radius, {
          yaw,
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
      },
      'arc',
      seconds,
    );
    ctx.fillStyle = '#92341790';
    for (let i = 0; i < 12; i++) {
      const angle = i * 2.4 + seconds * 0.16 + yaw;
      const distance = radius * (0.3 + 0.05 * i);
      ctx.beginPath();
      ctx.ellipse(
        distance * Math.cos(angle),
        distance * Math.sin(angle),
        radius * 0.046,
        radius * 0.022,
        angle,
        0,
        2 * Math.PI,
      );
      ctx.fill();
    }
    drawBurst(ctx, base, elapsed, strength);
    return contraction ? 'Colapso' : 'Instabilidade';
  }

  function drawOrbits(ctx, scale, elapsed, yaw, pitch) {
    if (elapsed >= 4) return;
    ctx.save();
    ctx.globalAlpha = ease(elapsed / 0.65) * (1 - ease((elapsed - 2.4) / 1.6));
    for (const marker of markers) {
      const orbit = scale * (1.8 + 2.5 * (marker.distance / outer) ** 0.35);
      ctx.strokeStyle = '#c1dbff23';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, orbit, orbit * Math.abs(Math.sin(pitch)), 0, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.fillStyle = marker.color;
      ctx.beginPath();
      ctx.arc(
        orbit * Math.cos(marker.angle + yaw),
        orbit * Math.sin(marker.angle + yaw) * Math.sin(pitch),
        3,
        0,
        2 * Math.PI,
      );
      ctx.fill();
    }
    ctx.restore();
  }

  return function draw(ctx, width, height, seconds, camera, normal) {
    const { yaw, pitch } = camera ?? normal;
    const base =
      camera?.radius ??
      Math.max(
        30,
        Math.min(
          width <= 760 ? width * 0.23 : normal.focal * 0.085,
          height * (width <= 760 ? 0.083 : 0.18),
        ),
      ) * normal.zoom;
    ctx.save();
    ctx.translate(camera?.x ?? normal.sx, camera?.y ?? normal.sy);
    const elapsed = seconds - flashSeconds;
    if (seconds < novaSeconds) {
      gas ??= createGasLayers(width <= 760 ? 384 : camera ? 768 : 640);
      if (elapsed >= 0) gas.finish();
    }
    if (elapsed < 0) {
      const phase = drawCollapse(ctx, base, seconds, yaw, pitch, width, height);
      ctx.restore();
      return phase;
    }
    // Recuo gradual da câmera, independente das coordenadas orbitais.
    // No celular, o painel inferior reduz a área livre para a nebulosa.
    const retreat = camera ? 1.12 : width <= 760 ? 1.24 : 0.56;
    const scale = base / (1 + elapsed * retreat);
    const reach = scale * (0.1 + elapsed * (1.61 + strength * 0.88));
    drawOrbits(ctx, scale, elapsed, yaw, pitch);
    ctx.globalCompositeOperation = 'lighter';
    const fade = ease((novaSeconds - seconds) / 3.2);
    const tilt = Math.abs(Math.sin(pitch));
    const expansion = ease(elapsed / 5);
    const intensity = fade * (0.67 + 0.33 * strength);
    if (fade > 0) {
      // A face distante da nuvem permanece visível no interior da cavidade.
      drawLayer(
        ctx,
        gas.outer,
        reach * (0.32 + expansion * 0.36),
        yaw + 2.1,
        0.8 + 0.2 * tilt,
        intensity * 0.18 * expansion,
      );
      drawLayer(
        ctx,
        gas.outer,
        reach * (0.94 + 0.18 * expansion),
        yaw + 0.08 * expansion,
        0.84 + 0.16 * tilt,
        intensity * ease(elapsed / 2.2),
      );
      drawLayer(
        ctx,
        gas.inner,
        reach * (0.94 + 0.29 * expansion),
        yaw - 0.06 * expansion,
        0.91 + 0.09 * tilt,
        intensity,
      );
      const shock = 1 - ease((elapsed - 1.3) / 3.2);
      if (shock) drawLayer(ctx, gas.shock, reach * 1.25, yaw, 1, shock * (0.66 + 0.4 * strength));
      drawRays(ctx, reach * 1.94, elapsed, yaw);
      drawEjecta(ctx, reach * (1.01 + expansion * 0.31), elapsed, yaw, pitch, strength);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = ease((elapsed - 1.8) / 2.2);
    if (ctx.globalAlpha > 0)
      compact(ctx, explosion.result, 0, 0, Math.max(3, base * (0.05 + 0.14 * (1 - fade))), seconds);
    drawBurst(ctx, base / (1 + elapsed * 0.22), elapsed, strength);
    ctx.restore();
    return elapsed < 1.4
      ? 'Explosão'
      : elapsed < 4
        ? 'Onda de choque'
        : elapsed < 7
          ? 'Nebulosa'
          : 'Remanescente';
  };
}
