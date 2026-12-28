import { KM_PER_AU as AU, EARTH_RADIUS_KM, SOLAR_RADIUS_KM } from '../../core/physics/units.js';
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
