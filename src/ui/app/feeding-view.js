import { streamOrbit } from '../../domain/stars/stream-orbit.js';
import { G } from '../../core/physics/units.js';

function drawFilament(ctx, path, project, phase, width, intensity, outer, wind = false) {
  const points = path.map((sample) => project(sample.position));
  const count = points.length - 1;
  if (count < 1) return;
  // Um véu amplo e fios mais finos compartilham a mesma órbita. A cor
  // acompanha a aproximação ao centro, inclusive nas passagens de escape.
  for (let i = 1; !wind && i <= count; i++) {
    const a = points[i - 1],
      b = points[i];
    if (!a || !b) continue;
    const fraction = i / count;
    const heat = Math.max(0, 1 - path[i].radius);
    const color =
      heat > 0.82 ? '#d6f5ff' : heat > 0.52 ? '#fff0bf' : heat > 0.18 ? '#ffac54' : '#ef6035';
    const fade = Math.min(1, (1 - fraction) * 8) * (outer ? 0.45 * (1 - fraction) : 1);
    const power = intensity * fade;
    const thickness = width * (0.4 + 0.6 * path[i].radius);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = color;
    ctx.globalAlpha = power * 0.08;
    ctx.lineWidth = thickness * 3;
    ctx.stroke();
    ctx.globalAlpha = power * 0.34;
    ctx.lineWidth = Math.max(0.65, thickness * 0.42);
    ctx.stroke();
  }
  for (let i = 0; i < (wind ? 85 : outer ? 65 : 330); i++) {
    const t = ((i * 0.61803398875 + phase) % 1) * count;
    const index = Math.floor(t);
    const a = points[index],
      b = points[index + 1];
    if (!a || !b) continue;
    const u = t - index;
    const r = path[index].radius;
    const spread = width * (0.25 + 0.6 * r) * Math.sin(i * 41);
    const x = a.x + (b.x - a.x) * u + spread * Math.cos(i * 7);
    const y = a.y + (b.y - a.y) * u + spread * Math.sin(i * 7);
    ctx.globalAlpha = intensity * (outer ? 0.38 : 0.72) * Math.min(1, (1 - t / count) * 6);
    ctx.fillStyle = r < 0.42 ? '#fffbea' : '#ffb475';
    ctx.beginPath();
    ctx.arc(x, y, 0.48 + 0.64 * Math.cos(i) ** 2, 0, 2 * Math.PI);
    ctx.fill();
  }
}

export function drawFeeding(ctx, items, flows, time, project) {
  if (!flows.length) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const flow of flows) {
    const { donor, hole, overflow, filling } = flow;
    const source = items.find(
      (item) => item.body === donor || (donor.id && item.body.id === donor.id),
    );
    const target = items.find(
      (item) => item.body === hole || (hole.id && item.body.id === hole.id),
    );
    if (!target && !source) continue;
    // Mesmo em conjunção ou com a doadora fora do quadro, o arco
    // projetado pode atravessar boa parte da tela.
    const origin = target?.projection ?? project(hole.position);
    const from = source?.projection ?? project(donor.position);
    const distance = Math.hypot(...donor.position.map((x, k) => x - hole.position[k]));
    const period = 2 * Math.PI * Math.sqrt(distance ** 3 / (G * hole.mass));
    const phase = (time / period) % 1;
    const separation = from && origin ? Math.hypot(from.x - origin.x, from.y - origin.y) : 0;
    const span = Math.max(separation, distance * (origin?.scale ?? from?.scale ?? 0));
    if (span < 3) continue;
    const width = Math.max(1.4, Math.min(8, span * 0.024, (source?.radius ?? 12) * 0.45));
    const age = flow.age ?? 0;
    const intensity = Math.min(1, 0.32 + 3 * (filling - 1)) * (1 - age) ** 2;
    const path = streamOrbit(flow);
    if (!overflow) {
      // O vento capturado continua difuso e segue a mesma órbita do gás.
      drawFilament(
        ctx,
        path,
        project,
        phase,
        width * 3,
        Math.min(0.45, filling * 0.68),
        false,
        true,
      );
      continue;
    }
    if (filling > 1.1)
      drawFilament(
        ctx,
        streamOrbit(flow, true),
        project,
        phase,
        width,
        Math.min(1, 5 * (filling - 1.1)) * (1 - age) ** 4,
        true,
      );
    drawFilament(
      ctx,
      age ? path.slice(Math.floor(age * path.length)) : path,
      project,
      phase,
      width,
      intensity,
      false,
    );
  }
  ctx.restore();
}
