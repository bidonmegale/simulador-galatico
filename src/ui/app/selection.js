// Solar bodies are drawn back to front. Galaxy markers take precedence over stars.
export function pickBody(hits, x, y) {
  return hits.findLast((h) => Math.hypot(h.x - x, h.y - y) < h.r);
}
export function pickGalaxyObject(hits, x, y) {
  const candidates = hits.filter((h) =>
    h.w
      ? Math.abs(h.x - x) < h.w / 2 && Math.abs(h.y - y) < h.h / 2
      : Math.hypot(h.x - x, h.y - y) < h.r,
  );
  candidates.sort(
    (a, b) =>
      b.priority - a.priority ||
      Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y) ||
      a.depth - b.depth,
  );
  return candidates[0];
}
export function canChooseDestination(mode, id, currentSystem, sample) {
  return mode === 'destination' && (id === 'sun' || !!sample) && id !== (currentSystem || 'sun');
}
