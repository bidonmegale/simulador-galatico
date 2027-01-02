import { clamp, TAU } from './coordinates.js';
// Deixe uma margem de um raio do marcador solar. No mapa distante, o Sol
// cruza o eixo do foco a cada volta sem precisar trocar o nome de lado.
export function solarLabelAbove(sunY, height) {
  return sunY > 225 && sunY < height * 0.44 - 12;
}

export function drawGalaxyLabels(
  context,
  { width, height, selected, distance, sun, blackHole, labels, visible, hits },
) {
  // Prefer resolved systems. Crowded neighbourhoods get short leaders and
  // a bounded set of labels, while every star keeps its original hit target.
  const mobile = width < 760;
  const markers = [];
  const reserved = [];
  const anchors = [];
  const top = mobile ? 152 : 172;
  const bottom = Math.max(top + 28, height - (mobile ? (selected ? 364 : 205) : 166));
  const left = mobile ? 8 : Math.min(286, width * 0.3);
  const right = width - (selected && !mobile ? Math.min(306, width * 0.27) : 10);
  const overview = distance >= 2500;
  const limit = clamp(
    Math.floor(((right - left) * (bottom - top)) / (overview ? 18000 : 28500)),
    2,
    mobile ? 5 : overview ? 24 : 12,
  );
  if (blackHole)
    reserved.push({
      x: blackHole.x - blackHole.r * 1.5,
      y: blackHole.y - blackHole.r,
      w: blackHole.r * 3,
      h: blackHole.r * 2,
    });
  if (sun && sun.y >= 90 && sun.y <= height - 180) {
    const above = solarLabelAbove(sun.y, height);
    reserved.push({ x: sun.x - 84, y: sun.y - (above ? 72 : 13), w: 168, h: 86 });
  }
  const clear = (box) =>
    box.x >= left &&
    box.x + box.w <= right &&
    box.y >= top &&
    box.y + box.h <= bottom &&
    !reserved.some(
      (b) =>
        box.x < b.x + b.w + 6 &&
        box.x + box.w + 6 > b.x &&
        box.y < b.y + b.h + 6 &&
        box.y + box.h + 6 > b.y,
    );
  const chosen = (s) => Number(s.star.id === selected);
  const showNames = labels && !(blackHole && distance < 100);
  // Reserve os nomes do sistema em foco antes dos marcadores de outras estrelas.
  // A e B têm a mesma posição arredondada no HYG. Separar os alvos
  // dos nomes mantém a posição física do catálogo intacta.
  const centauriFocused =
    showNames &&
    !overview &&
    visible.some(({ star }) => star.centauriComponent && star.id === selected);
  if (centauriFocused) {
    context.font = '12px system-ui';
    for (const { star, p } of visible) {
      if (!['A', 'B'].includes(star.centauriComponent)) continue;
      const label = star.centauriComponent + ' · ' + star.name;
      const w = (context.measureText(label)?.width ?? label.length * 7) + 18;
      const h = 24;
      const x = clamp(p.x - w - 18, left, right - w);
      // A distância entre linhas é exatamente a altura mais a margem.
      // Alinhe a origem ao pixel para evitar colisões por erro de arredondamento.
      const rowOrigin = Math.round(p.y);
      for (const offset of [-14, 16, -44, 46, -74, 76]) {
        const box = { x, y: rowOrigin + offset - h / 2, w, h };
        if (!clear(box)) continue;
        reserved.push(box);
        context.fillStyle = star.id === selected ? '#364460' : '#101b2df5';
        context.fillRect(x, box.y, w, h);
        context.fillStyle = '#ffdfad';
        context.fillText(label, x + 9, box.y + 16);
        hits.push({
          id: star.id,
          x: x + w / 2,
          y: box.y + h / 2,
          w,
          h,
          r: 10,
          priority: 2,
          depth: p.depth,
        });
        break;
      }
    }
  }
  const explorers = showNames
    ? visible
        .filter((s) => s.star.explorable)
        .sort(
          (a, b) =>
            chosen(b) - chosen(a) ||
            Number(b.star.id === 'sun') - Number(a.star.id === 'sun') ||
            a.p.depth - b.p.depth,
        )
    : [];
  const rows = overview ? [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5] : [0, -1, 1, -2, 2, -3, 3];
  context.font = '11px system-ui';
  for (const { star, p } of explorers) {
    if (markers.length >= limit) break;
    if (star.id === 'sun' && explorers.length > 1 && sun && sun.y >= 90 && sun.y <= height - 180)
      continue;
    if (star.id !== selected && (p.x < left || p.x > right || p.y < top || p.y > bottom)) continue;
    if (anchors.some((a) => Math.hypot(a.x - p.x, a.y - p.y) < (overview ? 33 : 52))) continue;
    const w = clamp(
      (context.measureText(star.name)?.width ?? star.name.length * 7) + 31,
      72,
      Math.min(170, right - left),
    );
    const h = 23;
    let box;
    for (const row of rows) {
      for (const side of [1, -1]) {
        const candidate = {
          x: Math.round(p.x + (side > 0 ? 15 : -w - 15)),
          y: Math.round(p.y - h / 2 + row * 29),
          w,
          h,
        };
        if (star.id === selected || !markers.length) {
          candidate.x = clamp(candidate.x, left, right - w);
          candidate.y = clamp(candidate.y, top, bottom - h);
        }
        if (clear(candidate)) {
          box = candidate;
          break;
        }
      }
      if (box) break;
    }
    if (!box) continue;
    reserved.push(box);
    anchors.push(p);
    markers.push({ ...box, id: star.id });
    context.strokeStyle = '#9de4ce';
    context.lineWidth = 1.25;
    context.beginPath();
    context.arc(p.x, p.y, 8, 0, TAU);
    context.stroke();
    context.strokeStyle = '#9de4ce88';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(p.x, p.y);
    context.lineTo(clamp(p.x, box.x, box.x + w), box.y + h / 2);
    context.stroke();
    context.fillStyle = star.id === selected ? '#28394d' : '#0b1726f5';
    context.fillRect(box.x, box.y, w, h);
    context.strokeStyle = '#9de4ce70';
    context.strokeRect(box.x + 0.5, box.y + 0.5, w - 1, h - 1);
    context.fillStyle = '#b9f4df';
    context.fillText('◉ ' + star.name, box.x + 7, box.y + 16, w - 12);
    hits.push({
      id: star.id,
      x: box.x + w / 2,
      y: box.y + h / 2,
      w,
      h,
      r: 10,
      priority: 2,
      depth: p.depth,
    });
  }
  if (showNames) {
    context.font = '12px system-ui';
    const named = visible.filter(
      (s) =>
        !s.star.explorable &&
        !(centauriFocused && s.star.centauriComponent) &&
        (chosen(s) || (s.star.catalog && distance < 2500)),
    );
    named.sort(
      (a, b) => chosen(b) - chosen(a) || (a.star.magnitude || 0) - (b.star.magnitude || 0),
    );
    let count = 0;
    for (const { star, p } of named) {
      const box = { x: p.x + 10, y: p.y - 17, w: Math.max(48, star.name.length * 7), h: 17 };
      if (!clear(box)) continue;
      reserved.push(box);
      context.fillStyle = star.id === selected ? '#e2d8ff' : '#c8d4e5';
      context.fillText(star.name, box.x, box.y + 12);
      if (++count >= limit) break;
    }
  }

  return markers;
}
