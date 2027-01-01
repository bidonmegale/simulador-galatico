import { KM_PER_AU as AU, EARTH_RADIUS_KM, SOLAR_RADIUS_KM } from '../../core/physics/units.js';

export function ringExtent(profile) {
  if (profile.belt && !profile.ringCount) return 2.6;
  if (profile.ringsDispersed) return 1;
  return profile.ringCount
    ? profile.extent
    : profile.type === 4
      ? 2.34
      : profile.type === 7
        ? 1.82
        : 1;
}

export function projectedBodyRadius(body, projection, navigationState, sceneState) {
  const exotic = ['neutron_star', 'black_hole', 'pulsar', 'magnetar'].includes(body.kind);
  const fakeRadius = exotic
    ? 9
    : body.kind === 'star'
      ? Math.max(6, Math.min(65, 17 * Math.pow(body.radius / SOLAR_RADIUS_KM, 0.4)))
      : Math.max(2.2, Math.pow(body.radius / EARTH_RADIUS_KM, 0.37) * 3.4);
  // Physical projection takes over continuously as we approach a planet or moon.
  const physical = (body.radius / AU) * projection.scale;
  const overview = Math.min(65, fakeRadius * Math.pow(Math.max(0.2, projection.scale / 24), 0.15));
  const close =
    body.kind === 'star' ||
    (navigationState.systemRoot && (body.kind === 'planet' || body.kind === 'moon'))
      ? Math.min(Math.min(sceneState.width, sceneState.height) * 1.5, physical)
      : 0;
  const radius = sceneState.realScale ? Math.max(0.08, physical) : Math.max(overview, close);
  return radius;
}

// Ao enquadrar uma órbita externa, os marcadores ampliados do par interno
// podem esconder um ao outro. Respeitar o tamanho físico e o centro de cada
// estrela, reduzindo somente a ampliação e a área extra de seleção.
export function separateStellarMarkers(items) {
  const stars = items.filter(
    ({ body }) => body.kind === 'star' && (body.id === 'sun' || body.binary_companion),
  );
  if (stars.length < 2) return;
  for (const item of stars) {
    const { x, y, scale } = item.projection;
    let nearest = Infinity;
    for (const other of stars)
      if (other !== item)
        nearest = Math.min(nearest, Math.hypot(x - other.projection.x, y - other.projection.y));
    const physical = (item.body.radius / AU) * scale;
    item.radius = Math.min(item.radius, Math.max(physical, 2, nearest * 0.36));
    item.hitLimit = Math.max(item.radius, nearest / 2);
  }
}
