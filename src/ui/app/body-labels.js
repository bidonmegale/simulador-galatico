export function bodyLabel(body, selected) {
  return !body.catalog || body.id === selected || (!body.radius_unknown && body.radius >= 100)
    ? body.name
    : null;
}
// Allocate labels after depth sorting, so even the farthest name avoids
// foreground bodies. Never move the actual projected position or hit target.
export function placeBodyLabels(items, w, h, focus, measure) {
  const boxes = items.map(({ x, y, r }) => ({
    x: x - r - 2,
    y: y - r - 2,
    w: 2 * r + 4,
    h: 2 * r + 4,
  }));
  const rank = (item) =>
    item.id === focus
      ? 0
      : item.kind === 'star'
        ? 1
        : item.kind === 'planet'
          ? 2
          : item.kind === 'moon'
            ? 3
            : 4;
  const result = [];
  for (const item of items.slice().sort((a, b) => rank(a) - rank(b) || b.r - a.r)) {
    if (!item.label) continue;
    const { x, y, r } = item;
    const bw = measure(item) + 8;
    const bh = 17;
    for (const [side, row] of [
      ...(item.vertical ? [[0, item.vertical]] : []),
      [1, 0],
      [-1, 0],
      [1, -1],
      [1, 1],
      [-1, -1],
      [-1, 1],
      [1, -2],
      [1, 2],
      [-1, -2],
      [-1, 2],
      [1, -3],
      [-1, 3],
    ]) {
      const bx = x + (side === 0 ? -bw / 2 : side > 0 ? r + 5 : -r - 5 - bw);
      const by = y + row * (side === 0 ? r + 15 : 19) - bh / 2;
      if (bx < 3 || bx + bw > w - 3 || by < 3 || by + bh > h - 3) continue;
      if (
        boxes.some(
          (b) => bx < b.x + b.w + 2 && bx + bw + 2 > b.x && by < b.y + b.h + 1 && by + bh + 1 > b.y,
        )
      )
        continue;
      const box = { x: bx, y: by, w: bw, h: bh };
      boxes.push(box);
      result.push({ ...box, item, side, row });
      break;
    }
  }
  return result;
}
export function paintBodyLabels(ctx, items, sceneState, rgba, selected) {
  const font = (item) => (item.id === selected ? '600 12px system-ui' : '11px system-ui');
  const boxes = placeBodyLabels(items, sceneState.width, sceneState.height, selected, (item) => {
    ctx.font = font(item);
    return ctx.measureText(item.label)?.width ?? item.label.length * 7;
  });
  ctx.save();
  for (const { x, y, w, h, item, side, row } of boxes) {
    const focused = item.id === selected;
    if (row) {
      ctx.strokeStyle = rgba(item.color, focused ? 0.85 : 0.5);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(item.x + side * (item.r + 1), item.y);
      ctx.lineTo(side > 0 ? x : x + w, y + h / 2);
      ctx.stroke();
    }
    ctx.font = font(item);
    ctx.fillStyle = focused ? '#ffe6ac' : '#d0dbea';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#030711d9';
    ctx.lineJoin = 'round';
    ctx.strokeText(item.label, x + 4, y + 12);
    ctx.fillText(item.label, x + 4, y + 12);
  }
  ctx.restore();
}
