export function isBodyVisible(body, selected, bodies, diskClips, kmPerAu) {
  if (body.debris) return false;
  // The last surviving seed already represents this moon during the handoff.
  if (
    body.impact_origin &&
    diskClips?.get(body.parent)?.moon?.id === body.id &&
    selected !== body.id
  )
    return false;
  if (body.stream) {
    const host = bodies.find((p) => p.id === body.parent);
    if (
      host &&
      Math.hypot(...body.position.map((x, k) => x - host.position[k])) * kmPerAu <= 40 * host.radius
    )
      return false;
  }
  return true;
}
