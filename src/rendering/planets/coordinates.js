import { degreesToRadians, radiansToDegrees } from '../../core/physics/units.js';
import { profile } from './profiles.js';

function viewMatrix(yaw, pitch, roll = 0) {
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);
  const cosRoll = Math.cos(roll);
  const sinRoll = Math.sin(roll);
  return [
    cosRoll * cosYaw + sinRoll * sinPitch * sinYaw,
    -cosRoll * sinYaw + sinRoll * sinPitch * cosYaw,
    -sinRoll * cosPitch,
    sinRoll * cosYaw - cosRoll * sinPitch * sinYaw,
    -sinRoll * sinYaw - cosRoll * sinPitch * cosYaw,
    cosRoll * cosPitch,
    cosPitch * sinYaw,
    cosPitch * cosYaw,
    sinPitch,
  ];
}
// Compose rotations in screen space, so dragging keeps working at either pole.
// Euler angles are only storage; the rotation itself uses an orthogonal matrix.
function rotateView(view, yawStep, pitchStep) {
  const angle = Math.hypot(yawStep, pitchStep);
  if (!angle) return { ...view };
  if (!yawStep && !(view.roll || 0)) return { ...view, pitch: view.pitch + pitchStep, roll: 0 };
  const x = pitchStep / angle;
  const y = -yawStep / angle;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  const r = [c + x * x * t, x * y * t, y * s, x * y * t, c + y * y * t, -x * s, -y * s, x * s, c];
  const cameraMatrix = viewMatrix(view.yaw, view.pitch, view.roll || 0);
  const n = Array.from({ length: 9 }, (_, i) =>
    [0, 1, 2].reduce(
      (sum, k) => sum + r[Math.floor(i / 3) * 3 + k] * cameraMatrix[k * 3 + (i % 3)],
      0,
    ),
  );
  const pitch = Math.asin(Math.max(-1, Math.min(1, n[8])));
  const cp = Math.hypot(n[6], n[7]);
  let yaw;
  let roll;
  if (cp > 1e-9) {
    yaw = Math.atan2(n[6], n[7]);
    roll = Math.atan2(-n[2], n[5]);
  } else {
    yaw = view.yaw;
    roll = Math.atan2(n[3], n[0]) + Math.sign(n[8]) * yaw;
  }
  const near = (a, b) => b + Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const candidates = [
    [yaw, pitch, roll],
    [yaw + Math.PI, Math.PI - pitch, roll + Math.PI],
  ].map((v) => v.map((a, i) => near(a, [view.yaw, view.pitch, view.roll || 0][i])));
  candidates.sort(
    (a, b) =>
      a.reduce((sum, v, i) => sum + (v - [view.yaw, view.pitch, view.roll || 0][i]) ** 2, 0) -
      b.reduce((sum, v, i) => sum + (v - [view.yaw, view.pitch, view.roll || 0][i]) ** 2, 0),
  );
  return { ...view, yaw: candidates[0][0], pitch: candidates[0][1], roll: candidates[0][2] };
}
function spinVector(vector, angle) {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return [cosine * vector[0] - sine * vector[1], sine * vector[0] + cosine * vector[1], vector[2]];
}
function tiltVector(vector, angle) {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return [vector[0], cosine * vector[1] - sine * vector[2], sine * vector[1] + cosine * vector[2]];
}
function surfaceToWorld(body, normal, time) {
  const p = profile(body);
  return tiltVector(spinVector(normal, (time / p.period) * 2 * Math.PI), degreesToRadians(p.tilt));
}
function worldToSurface(body, normal, time) {
  const p = profile(body);
  return spinVector(
    tiltVector(normal, degreesToRadians(-p.tilt)),
    (-time / p.period) * 2 * Math.PI,
  );
}
function surfaceCoordinates(body, world, time) {
  const n = worldToSurface(body, world, time);
  return {
    latitude: radiansToDegrees(Math.asin(Math.max(-1, Math.min(1, n[2])))),
    longitude: radiansToDegrees(Math.atan2(n[1], n[0])),
  };
}
function surfaceProjection(body, latitude, longitude, options) {
  const latitudeRadians = degreesToRadians(latitude);
  const longitudeRadians = degreesToRadians(longitude);
  const worldNormal = surfaceToWorld(
    body,
    [
      Math.cos(latitudeRadians) * Math.cos(longitudeRadians),
      Math.cos(latitudeRadians) * Math.sin(longitudeRadians),
      Math.sin(latitudeRadians),
    ],
    options.rotationTime ?? options.time ?? 0,
  );
  const cameraMatrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
  return [0, 1, 2].map((k) =>
    worldNormal.reduce((sum, v, j) => sum + v * cameraMatrix[k * 3 + j], 0),
  );
}
function pickSurface(body, x, y, options) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || x * x + y * y > 1) return null;
  const view = [x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))];
  const cameraMatrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
  const world = [0, 1, 2].map((k) =>
    view.reduce((sum, v, j) => sum + v * cameraMatrix[j * 3 + k], 0),
  );
  return surfaceCoordinates(body, world, options.rotationTime ?? options.time ?? 0);
}

export {
  surfaceToWorld,
  rotateView,
  viewMatrix,
  worldToSurface,
  spinVector,
  surfaceCoordinates,
  surfaceProjection,
  pickSurface,
};
