import { kilonovaPower, kilonovaScale } from '../../domain/stars/kilonova-light.js';
import { neutronOrbit } from '../../domain/stars/kilonova.js';
import { ease } from '../genesis/timing.js';
import { createCompactBodyPainter } from './compact-body.js';
import { drawBurst, drawRays } from './supernova-light.js';
import { drawNeutronOrbit } from './kilonova-orbit.js';
import { createKilonovaEjecta } from './kilonova-ejecta.js';

export const kilonovaContact = 5;
export const kilonovaDuration = 15;

export function afterglowFrame(report, days) {
  const power = kilonovaPower(report.ejected, days);
  const blue = power.blue > power.red;
  const stage = power.total === 0 ? 5 : blue ? 3 : 4;
  return {
    days,
    power,
    stage,
    caption: stage === 5 ? 'Remanescente' : blue ? 'Quilonova azul' : 'Quilonova vermelha',
    joined: 1,
    progress: 1,
    elapsed: null,
    orbit: null,
    preview: false,
  };
}

// Segundos do filme, milissegundos da espiral e dias de emissão são
// relógios distintos. O avanço do sistema nunca depende do cinema.
export function kilonovaFrame(report, seconds) {
  const elapsed = (seconds ?? 0) - kilonovaContact;
  const progress = Math.min(1, (seconds ?? 0) / kilonovaContact);
  if (elapsed < 0)
    return {
      stage: 1,
      caption: 'Órbita em espiral',
      orbit: neutronOrbit(report, 1 - (1 - progress) ** 1.32),
      preview: seconds == null,
      progress,
      elapsed,
      joined: 0,
      days: 0,
      power: null,
    };
  const fraction = elapsed / (kilonovaDuration - kilonovaContact);
  const days = 18 * kilonovaScale(report.ejected) * fraction ** 2.4;
  const frame = afterglowFrame(report, days);
  frame.elapsed = elapsed;
  frame.joined = ease(elapsed / 0.52);
  if (elapsed < 0.78) {
    frame.stage = 2;
    frame.caption = 'Fusão de estrelas de nêutrons';
  } else if (fraction >= 1) {
    frame.stage = 5;
    frame.caption = 'Remanescente da fusão';
  }
  return frame;
}

function frameSize(width, height, camera, normal) {
  if (camera) return Math.min(width * 0.41, height * 0.28) * (camera.zoom ?? 1);
  const portrait = width <= 760 && height > width;
  const available = portrait ? width * 0.44 : normal.focal * 0.237;
  return Math.max(40, Math.min(available, height * (portrait ? 0.17 : 0.25))) * normal.zoom;
}

export function createKilonovaPainter(rgba) {
  const compact = createCompactBodyPainter(rgba);
  let ejecta;
  return function draw(ctx, width, height, report, frame, camera, normal) {
    const view = camera ?? normal;
    const { yaw, pitch } = view;
    const size = frameSize(width, height, camera, normal);
    const { joined, elapsed, days } = frame;
    ctx.save();
    ctx.translate(camera ? width / 2 : normal.sx, camera ? camera.y : normal.sy);
    if (joined < 1) {
      const orbit = frame.orbit ?? neutronOrbit(report, 1);
      drawNeutronOrbit(ctx, report, { ...frame, orbit }, view, size, compact);
    }
    if (elapsed != null && elapsed >= -0.2 && elapsed <= 2.4) {
      if (elapsed >= 0) drawRays(ctx, size * (0.42 + elapsed * 0.68), 0.35 + elapsed * 1.8, yaw);
      drawBurst(ctx, size * 0.42, elapsed * 2.6, report.ejected * 10);
    }
    if (joined > 0) {
      if (frame.power.total > 0) {
        ejecta ??= createKilonovaEjecta();
        ejecta(ctx, frame, size, yaw, pitch);
      }
      // Ampliar o remanescente quando o gás se dissipa. A câmera pode
      // atravessar as camadas sem alterar a massa nem a temperatura.
      const blackHole = report.kind === 'black_hole';
      const body = { kind: report.kind, color: '#a6eaff' };
      const reveal = elapsed == null ? 1 : ease((elapsed - 0.34) / 1.6);
      const radius = size * (0.065 + 0.2 * (1 - Math.min(1, (frame.power.total / 5e33) ** 0.28)));
      ctx.globalAlpha = reveal;
      if (reveal)
        compact(
          ctx,
          body,
          0,
          0,
          Math.max(3, radius * (blackHole ? 1 : 0.82)),
          days,
          report.emitted,
          yaw,
          pitch,
        );
    }
    ctx.restore();
    return frame.caption;
  };
}
