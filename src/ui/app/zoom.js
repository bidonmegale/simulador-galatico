import { stellarDistance } from './stellar-lab.js';
import { KM_PER_AU as AU } from '../../core/physics/units.js';
export function zoomScene(factor, { navigationState, simulationSession, galaxyRenderer, $ }) {
  if (navigationState.viewMode === 'galaxy') {
    galaxyRenderer.zoom(factor);
    return;
  }
  if (navigationState.cameraTransition) {
    navigationState.cameraTransition = null;
    navigationState.targetDistance = navigationState.distance;
  }
  const focus = simulationSession.snapshot?.bodies.find(
    (b) =>
      b.id ===
      (navigationState.following
        ? navigationState.selected
        : navigationState.systemRoot ||
          (navigationState.stellarView === 'all' || navigationState.stellarView === 'pair'
            ? 'sun'
            : navigationState.stellarView)),
  );
  const minimum =
    focus?.id === 'sun' && focus.kind !== 'star' && navigationState.following
      ? stellarDistance(focus) * 0.48
      : focus?.kind === 'star'
        ? Math.max(0.000002, (focus.radius / AU) * 3)
        : navigationState.systemRoot
          ? Math.max(0.000002, ((focus?.radius || 1) / AU) * 1.08)
          : 0.0001;
  navigationState.targetDistance = Math.max(
    minimum,
    Math.min(
      simulationSession.snapshot?.bodies.some((b) => b.binary_companion) ? 100000 : 15000,
      navigationState.targetDistance * factor,
    ),
  );
  if (
    factor > 1 &&
    $('lab-dialog').open &&
    navigationState.targetDistance >
      (focus?.id === 'sun'
        ? stellarDistance(focus) * 1.45
        : Math.max(0.000008, ((focus?.radius || 1) / AU) * 8)) *
        1.35
  )
    $('lab-dialog').close();
}
