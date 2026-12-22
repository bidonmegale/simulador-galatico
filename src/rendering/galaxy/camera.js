import { clamp, rotate } from './coordinates.js';
export function createCamera() {
  return {
    yaw: 0.35,
    pitch: 0.66,
    distance: 42000,
    targetDistance: 42000,
    center: [0, 0, 0],
    target: [0, 0, 0],
    anchor: null,
    frameRotation: 0,
    frameActive: false,
    anchorAngle: 0,
    panOffset: [0, 0, 0],
  };
}
// Precompute trigonometry once per stellar pass.
export function createProjection(c, width, height, blackHoleSelected) {
  const yaw = c.yaw + c.frameRotation;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(c.pitch);
  const sp = Math.sin(c.pitch);
  const focal = Math.min(width, height) * 1.16;
  const screenX = width * (width < 760 ? 0.53 : 0.58);
  const screenY = height * (width < 760 && blackHoleSelected ? 0.34 : 0.44);
  return (point) => {
    const x = point[0] - c.center[0];
    const y = point[1] - c.center[1];
    const z = point[2] - c.center[2];
    const rx = cy * x - sy * y;
    const ry = sy * x + cy * y;
    const depth = c.distance - (cp * ry + sp * z);
    if (depth <= Math.max(0.0001, c.distance * 0.005)) return null;
    const scale = focal / depth;
    return { x: screenX + rx * scale, y: screenY - (cp * z - sp * ry) * scale, depth, scale };
  };
}
export function overview(camera, immediate = false) {
  const defaults = createCamera();
  if (!immediate) {
    defaults.center = camera.center;
    defaults.distance = camera.distance;
  }
  Object.assign(camera, defaults);
}

export function releaseFocus(c) {
  c.yaw += c.frameRotation;
  c.frameRotation = 0;
  c.frameActive = false;
  c.anchor = null;
  c.anchorAngle = 0;
  c.panOffset = [0, 0, 0];
}

export function focus(c, star, point, distance) {
  releaseFocus(c);
  c.frameActive = c.distance < 900;
  c.anchor = star.id;
  c.anchorAngle = Math.atan2(point[1], point[0]);
  c.target = point;
  c.targetDistance = clamp(
    distance ?? (star.kind === 'black_hole' ? 2 : star.catalog ? 35 : 600),
    2,
    150000,
  );
}
export function zoom(c, factor) {
  c.targetDistance = clamp(c.targetDistance * factor, 2, 150000);
  // An overview must not keep chasing a star around the galactic center.
  if (factor > 1 && c.targetDistance >= 2500 && c.anchor) {
    releaseFocus(c);
    c.target = [0, 0, 0];
  }
}

export function orbit(camera, dx, dy) {
  camera.yaw += dx * 0.005;
  camera.pitch += dy * 0.005;
}

export function pan(c, dx, dy, width, height) {
  const yaw = c.yaw + c.frameRotation;
  const scale = c.distance / (Math.min(width, height) * 1.16);
  const right = [Math.cos(yaw), -Math.sin(yaw), 0];
  const up = [
    -Math.sin(c.pitch) * Math.sin(yaw),
    -Math.sin(c.pitch) * Math.cos(yaw),
    Math.cos(c.pitch),
  ];
  const displacement = right.map((n, k) => -dx * scale * n + dy * scale * up[k]);
  if (c.anchor) {
    const local = rotate(displacement, c.frameRotation);
    c.panOffset = c.panOffset.map((n, k) => n + local[k]);
  }
  c.target = c.target.map((n, k) => n + displacement[k]);
}

export function updateCamera(c, anchorPosition, now, lastNow) {
  const dt = lastNow == null ? 1 / 60 : clamp((now - lastNow) / 1000, 1 / 240, 0.1);
  const blend = 1 - Math.exp(-dt * 10);

  if (anchorPosition) {
    c.target = anchorPosition;
    const angle = Math.atan2(c.target[1], c.target[0]);
    // Stabilize only the local neighborhood, before the galactic structure appears.
    // Carry the current orientation and pan into the inertial frame when zooming out.
    const local = c.distance < 900 && c.targetDistance < 900;
    if (!local || !c.frameActive) {
      c.yaw += c.frameRotation;
      c.panOffset = rotate(c.panOffset, -c.frameRotation);
      c.frameRotation = 0;
      c.anchorAngle = angle;
    }
    c.frameActive = local;
    const delta = angle - c.anchorAngle;
    // Co-rotate the viewing frame with the target instead of spinning its neighborhood.
    // User yaw/pitch remain independent; wrapping is geometrically continuous.
    if (local) c.frameRotation = -Math.atan2(Math.sin(delta), Math.cos(delta));
    const offset = rotate(c.panOffset, -c.frameRotation);
    c.target = c.target.map((n, k) => n + offset[k]);
  }
  // Follow a moving stellar reference exactly; smooth only user panning and zoom.
  c.center = c.anchor ? [...c.target] : c.center.map((n, k) => n + (c.target[k] - n) * blend);
  c.distance += (c.targetDistance - c.distance) * blend;
}
