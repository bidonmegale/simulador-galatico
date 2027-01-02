import { getPlanetRenderer } from '../../infrastructure/browser/services.js';
export function createProjectionController({
  skyHost,
  planetRenderer,
  sceneState,
  navigationState,
  simulationSession,
  canvas,
  ctx,
  G,
  camera,
  bodyVisualRadius,
  bodyDisplayPosition,
}) {
  function resize() {
    sceneState.width = window.innerWidth;
    sceneState.height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // Reatribuir a mesma dimensão também apaga o quadro pausado do cinema.
    const width = Math.floor(sceneState.width * dpr);
    const height = Math.floor(sceneState.height * dpr);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();
  function project(point, center = camera.center) {
    const x = point[0] - center[0];
    const y = point[1] - center[1];
    const z = point[2] - center[2];
    const horizontal = Math.cos(navigationState.yaw) * x - Math.sin(navigationState.yaw) * y;
    const ry = Math.sin(navigationState.yaw) * x + Math.cos(navigationState.yaw) * y;
    const vertical = Math.cos(navigationState.pitch) * z - Math.sin(navigationState.pitch) * ry;
    const rx =
      Math.cos(navigationState.roll) * horizontal - Math.sin(navigationState.roll) * vertical;
    const up =
      Math.sin(navigationState.roll) * horizontal + Math.cos(navigationState.roll) * vertical;
    const depth =
      navigationState.distance -
      (Math.cos(navigationState.pitch) * ry + Math.sin(navigationState.pitch) * z);
    if (depth <= navigationState.distance * 0.005) return null;
    const scale = camera.focal / depth;
    return { x: camera.sx + rx * scale, y: camera.sy - up * scale, scale, depth };
  }
  function drawSphere(body, material, progress, mass, lane) {
    const screen = project(bodyDisplayPosition(body));
    if (!screen) return;
    const radius = bodyVisualRadius(body, screen);
    const remaining = 1 - progress;
    const x = screen.x - radius * 0.32 - remaining * Math.min(sceneState.width * 0.45, 380);
    const y =
      screen.y -
      radius * 0.22 -
      remaining * Math.min(sceneState.height * 0.33, 240) * (1 - lane * 0.35);
    ctx.save();
    ctx.fillStyle = { water: '#67caff', co2: '#ffc17c', oxygen: '#99f5ea', nitrogen: '#c6adff' }[
      material
    ];
    ctx.globalAlpha = Math.min(1, remaining * 8);
    ctx.beginPath();
    ctx.arc(x, y, (2 + 0.055 * Math.log10(mass) ** 2) * (1 + 0.3 * remaining), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  function line(points, color, lineWidth = 1, origin = null) {
    const center = origin ? camera.center.map((value, k) => value - origin[k]) : camera.center;
    ctx.beginPath();
    let started = false;
    for (const p of points) {
      const screen = project(p, center);
      if (
        !screen ||
        Math.abs(screen.x) > sceneState.width * 15 ||
        Math.abs(screen.y) > sceneState.height * 15
      ) {
        started = false;
        continue;
      }
      if (!started) {
        ctx.moveTo(screen.x, screen.y);
        started = true;
      } else ctx.lineTo(screen.x, screen.y);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  const dot = (a, b) => a.reduce((s, x, k) => s + x * b[k], 0);
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  // Keep less than one revolution, even when simulated years pass rapidly.
  function trailWindowDays(
    body,
    parent = simulationSession.snapshot.bodies.find((b) => b.id === (body.parent || 'sun')),
  ) {
    if (!parent || parent.id === body.id) return 365;
    if (body.catalog && body.kepler?.period) return Math.min(36500, body.kepler.period * 0.7);
    const r = Math.hypot(...body.position.map((v, k) => v - parent.position[k]));
    const v2 = body.velocity.reduce((sum, v, k) => sum + (v - parent.velocity[k]) ** 2, 0);
    const mu = G * (parent.mass + body.mass);
    const inverseA = 2 / r - v2 / mu;
    if (!(inverseA > 0) || !Number.isFinite(inverseA)) return 365;
    const period = 2 * Math.PI * Math.sqrt((1 / inverseA) ** 3 / mu);
    return Math.min(36500, period * 0.7);
  }
  function orbitPoints(body, sun, origin = sun?.position) {
    if (!sun) return [];
    if (body.catalog && body.kepler) {
      const o = body.kepler;
      const result = [];
      for (let j = 0; j <= 64; j++) {
        const angle = (j / 64) * 2 * Math.PI;
        const x = o.a * (Math.cos(angle) - o.e);
        const y = o.a * Math.sqrt(1 - o.e * o.e) * Math.sin(angle);
        result.push(o.u.map((u, k) => origin[k] + x * u + y * o.v[k]));
      }
      return result;
    }
    const relativePosition = body.position.map((v, k) => v - sun.position[k]);
    const relativeVelocity = body.velocity.map((x, k) => x - sun.velocity[k]);
    const radius = Math.hypot(...relativePosition);
    const angularMomentum = cross(relativePosition, relativeVelocity);
    const momentumMagnitude = Math.hypot(...angularMomentum);
    const gravitationalParameter = G * (sun.mass + body.mass);
    if (radius < 1e-8 || momentumMagnitude < 1e-12) return [];
    const velocityCrossMomentum = cross(relativeVelocity, angularMomentum);
    const eccentricityVector = velocityCrossMomentum.map(
      (x, k) => x / gravitationalParameter - relativePosition[k] / radius,
    );
    const eccentricity = Math.hypot(...eccentricityVector);
    if (eccentricity >= 0.999 || !Number.isFinite(eccentricity)) return [];
    const periapsisAxis =
      eccentricity > 1e-6
        ? eccentricityVector.map((x) => x / eccentricity)
        : relativePosition.map((x) => x / radius);
    const normal = angularMomentum.map((x) => x / momentumMagnitude);
    const transverseAxis = cross(normal, periapsisAxis);
    const semiLatusRectum = (momentumMagnitude * momentumMagnitude) / gravitationalParameter;
    const result = [];
    for (let j = 0; j <= 240; j++) {
      const angle = (j / 240) * 2 * Math.PI;
      const rr = semiLatusRectum / (1 + eccentricity * Math.cos(angle));
      result.push(
        periapsisAxis.map(
          (x, k) => origin[k] + rr * (x * Math.cos(angle) + transverseAxis[k] * Math.sin(angle)),
        ),
      );
    }
    return result;
  }
  function background() {
    ctx.fillStyle = '#080c15';
    ctx.fillRect(0, 0, sceneState.width, sceneState.height);
    const glow = ctx.createRadialGradient(
      sceneState.width * 0.64,
      sceneState.height * 0.44,
      0,
      sceneState.width * 0.64,
      sceneState.height * 0.44,
      sceneState.width * 0.65,
    );
    glow.addColorStop(0, '#0b1426');
    glow.addColorStop(0.6, '#060b18');
    glow.addColorStop(1, '#030610');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, sceneState.width, sceneState.height);
    getPlanetRenderer().drawStarfield(
      ctx,
      sceneState.width,
      sceneState.height,
      planetRenderer.reducedMotion ? 0 : navigationState.yaw,
      planetRenderer.reducedMotion ? 0 : navigationState.pitch,
      1,
      true,
      skyHost(),
    );
  }
  function rgba(hex, alpha) {
    return `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${alpha})`;
  }
  function bodyLight(body) {
    const sun = simulationSession.snapshot?.bodies.find((b) => b.id === 'sun');
    if (!sun || sun.id === body.id) return null;
    const direction = sun.position.map((v, k) => v - body.position[k]);
    const length = Math.hypot(...direction);
    return length > 1e-12 ? direction.map((v) => v / length) : null;
  }

  return {
    cross,
    trailWindowDays,
    rgba,
    bodyLight,
    project,
    line,
    orbitPoints,
    background,
    drawSphere,
    resize,
  };
}
