import { KM_PER_AU, auPerDayToKmPerSecond } from '../../core/physics/units.js';
import { viewMatrix, surfaceToWorld, worldToSurface } from './coordinates.js';
import { dot3, impactBasis, unit3 } from './vectors.js';
import { debrisFlight, giantShard } from './debris.js';
import { shortArc } from './disk-playback.js';
import { ease01 } from './timing.js';
import { glowDisc, visualNow, drawMeteorHead, incomingStrength, entryStrength } from './meteors.js';
import { isVisiblePoint } from './ejecta.js';

function projectileImage(renderer, body, options) {
  if (renderer.projectileSprite?.id === body.id) return renderer.projectileSprite;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext?.('2d');
  if (!context || !renderer.available) return null;
  renderer.draw(context, { ...body, impact_disk: [] }, 128, 128, 112, {
    ...options,
    comparison: true,
    fragmentHeat: 0,
    pixelRatio: 1,
  });
  renderer.projectileSprite = { id: body.id, canvas };
  return renderer.projectileSprite;
}
function drawGenesis(renderer, context, body, bodies, x, y, radius, options) {
  options = { ...options, encounter: true };
  const cameraMatrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
  const project = (p) => [0, 1, 2].map((k) => dot3(p, cameraMatrix.slice(k * 3, k * 3 + 3)));
  const disk = options.disk || body.impact_disk || [];
  const time = options.time || 0;
  const batches = new Set(disk.map((p) => p.batch));
  const oldDisk = (body.impact_disk || []).filter((p) => !batches.has(p.batch));
  const displayed = {
    ...body,
    impact_disk: [...oldDisk, ...disk]
      .filter((p) => p.lunar || !p.group || time - p.born < p.condense)
      .map((p) => ({ ...p, orbitTime: options.orbitTime })),
  };
  const companions = [];
  const shards = [];
  const age = options.contactSeconds;
  if (options.newborn) {
    const { body: moon, position, blend, push } = options.newborn;
    const i = displayed.impact_disk.findIndex((p) => p.body_id === moon.id);
    if (i >= 0) {
      // Replace only the presentation copy. Interpolating along the orbital
      // plane keeps the hot satellite above the surface during the handoff.
      const [p] = displayed.impact_disk.splice(i, 1);
      const start = debrisFlight(p, time);
      const angle = (q) => Math.atan2(dot3(q, p.v), dot3(q, p.u));
      const delta = angle(position) - angle(start);
      const phase = angle(start) + shortArc(delta) * blend;
      const distance = Math.hypot(...start) * (1 - blend) + Math.hypot(...position) * blend;
      const q = project(
        blend === 1
          ? position
          : p.u.map((v, k) => distance * (v * Math.cos(phase) + p.v[k] * Math.sin(phase))),
      );
      const perspective = 1 / (1 - (push * Math.min(q[2], 4)) / 8);
      q[0] *= perspective;
      q[1] *= perspective;
      const heat = Math.max(0, Math.min(1, ((moon.environment?.temperature_k || 0) - 900) / 1400));
      companions.push({
        body: moon,
        q,
        size: ((radius * moon.radius) / body.radius) * perspective,
        heat: heat * 0.63,
      });
    }
  }
  if (age == null) options = { ...options, approachBodies: bodies };
  if (
    options.thermalStart &&
    body.environment &&
    !body.environment.impact_thermal &&
    age >= 0 &&
    age < 10
  ) {
    const t = ease01(age / 10);
    displayed.environment = {
      ...body.environment,
      temperature_k: Math.exp(
        Math.log(Math.max(1, options.thermalStart.temperature)) * (1 - t) +
          Math.log(Math.max(1, body.environment.temperature_k)) * t,
      ),
      impact_dust:
        options.thermalStart.dust +
        ((body.environment.impact_dust || 0) - options.thermalStart.dust) * t,
    };
  }
  for (const source of bodies.filter(
    (b) =>
      b.id === options.departing ||
      (b.parent === body.id &&
        !b.debris &&
        (b.disruptive ||
          (b.impact_origin && (b.impact_origin.birth_a || !batches.has(b.impact_origin.batch))))),
  )) {
    // During accelerated playback the final satellite follows the last
    // displayed nucleus. Its physical longitude belongs to a different clock.
    if (options.lunarSequence?.disk.some((p) => p.batch === source.impact_origin?.batch)) continue;
    const q = project(
      source.position.map((v, k) => ((v - body.position[k]) * KM_PER_AU) / body.radius),
    );
    companions.push({ body: source, q, size: (radius * source.radius) / body.radius });
  }
  if (
    options.projectile &&
    !renderer.sceneImpacts(body, options).at(-1)?.projectile &&
    age >= 0 &&
    age < 2.5 &&
    !renderer.reducedMotion
  ) {
    const image = renderer.projectileImage(options.projectile, options);
    if (image) {
      const normal = options.contactNormal || [1, 0, 0];
      const effect = renderer.sceneImpacts(body, options).at(-1);
      const tangent = effect?.tangent
        ? surfaceToWorld(body, effect.tangent, effect.event.time)
        : disk[0]?.v || impactBasis(normal).tangent;
      for (let i = 0; i < 12; i++) {
        const piece = giantShard(
          normal,
          tangent,
          options.projectile.radius / body.radius,
          age,
          i,
          effect?.obliquity,
        );
        shards.push({
          ...piece,
          index: i,
          q: project(piece.position),
          image: image.canvas,
          size: ((radius * options.projectile.radius) / body.radius) * (1 - ease01(age / 3) * 0.55),
        });
      }
    }
  } else renderer.projectileSprite = null;
  const formedGroups = new Map();
  for (const packet of disk)
    if (packet.group && !formedGroups.has(packet.batch + ':' + packet.group))
      formedGroups.set(packet.batch + ':' + packet.group, packet);
  for (const packet of formedGroups.values()) {
    const group = packet.group;
    if (packet.lunar || time - packet.born < packet.condense) continue;
    const moon = bodies.find(
      (b) =>
        b.parent === body.id &&
        !b.debris &&
        (b.impact_origin
          ? b.impact_origin.batch === packet.batch && b.impact_origin.group === group
          : b.id === packet.batch + '-' + group * 8),
    );
    if (!moon) continue;
    const heat = moon.environment?.impact_thermal
      ? Math.max(0, Math.min(1, (moon.environment.temperature_k - 1400) / 600))
      : 0.16 *
        Math.exp(-(time - packet.born - packet.condense) / Math.max(1, packet.condense * 0.08));
    companions.push({
      body: { ...moon, rotation_period_days: packet.period },
      q: project(debrisFlight({ ...packet, orbitTime: options.orbitTime }, time)),
      size: (radius * moon.radius) / body.radius,
      heat,
      materialTime: options.orbitTime ?? time,
    });
  }
  const paint = (c) => {
    const cx = x + c.q[0] * radius;
    const cy = y - c.q[1] * radius;
    if (c.heat > 0.02 && !renderer.reducedMotion) {
      context.save();
      context.globalCompositeOperation = 'lighter';
      glowDisc(context, cx, cy, Math.max(4, c.size * 4), c.heat * 0.5);
      context.restore();
    }
    renderer.draw(context, c.body, cx, cy, Math.max(2, c.size), {
      ...options,
      time: c.materialTime ?? time,
      rotationTime: undefined,
      comparison: c.body.id !== options.departing,
      replayImpact: undefined,
      fragmentHeat: c.body.environment?.impact_thermal ? 0 : c.heat || 0,
      disk: undefined,
      lunarSequence: undefined,
    });
  };
  const shatter = (c) => {
    const cx = x + c.q[0] * radius;
    const cy = y - c.q[1] * radius;
    context.save();
    context.translate(cx, cy);
    context.rotate(c.spin);
    context.globalAlpha = c.fade;
    const path = () => {
      context.beginPath();
      c.polygon.forEach((p, i) =>
        i
          ? context.lineTo(p[0] * c.size, p[1] * c.size)
          : context.moveTo(p[0] * c.size, p[1] * c.size),
      );
      context.closePath();
    };
    path();
    context.clip();
    context.beginPath();
    context.arc(0, 0, c.size, 0, Math.PI * 2);
    context.clip();
    const extent = (c.size * 256) / 112;
    context.drawImage(c.image, -extent / 2, -extent / 2, extent, extent);
    context.globalCompositeOperation = 'lighter';
    context.strokeStyle = `rgba(255,172,81,${Math.min(0.5, age * 0.8)})`;
    context.lineWidth = Math.max(0.55, c.size * 0.015);
    path();
    context.stroke();
    context.restore();
  };
  for (const c of companions.filter((c) => c.q[2] < 0)) paint(c);
  for (const c of shards.filter((c) => c.q[2] < 0)) shatter(c);
  renderer.draw(context, displayed, x, y, radius, options);
  for (const c of companions.filter((c) => c.q[2] >= 0)) paint(c);
  for (const c of shards.filter((c) => c.q[2] >= 0)) shatter(c);
  renderer.drawImpactOverlay(context, body, x, y, radius, options);
  context.save();
  context.font = '11px system-ui';
  context.fillStyle = '#d9e4e9';
  if (!options.cinematic && (age == null || age > 12))
    for (const c of companions) {
      if (c.q[2] < 0 && Math.hypot(c.q[0], c.q[1]) < 1) continue;
      const px = x + c.q[0] * radius + c.size + 10;
      context.textAlign = px > x * 1.65 ? 'right' : 'left';
      context.fillText(
        c.body.name,
        px > x * 1.65 ? x + c.q[0] * radius - c.size - 10 : px,
        y - c.q[1] * radius + 4,
      );
    }
  context.restore();
}
// Uma única projeção para a rocha e o plasma. A escala da distância fica
// fixa durante todo o lançamento, inclusive quando começa a incandescência.
function meteorFrame(renderer, body, meteor, options) {
  const time = options.time || 0;
  const spin = options.rotationTime ?? renderer.rotationTime(body, time);
  const camera = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
  const relative = meteor.position.map((v, k) => v - body.position[k]);
  const velocity = meteor.velocity.map((v, k) => v - body.velocity[k]);
  const project = (offset, at) => {
    const world = surfaceToWorld(body, worldToSurface(body, offset, at), spin);
    return [0, 3, 6].map((i) => dot3(world, camera.slice(i, i + 3)));
  };
  const speed = Math.hypot(...velocity);
  if (!meteor.id?.startsWith('meteor-') || !body.environment?.dry_pressure_bar || !speed) {
    const point = project(
      relative.map((v) => (v * KM_PER_AU) / body.radius),
      time,
    );
    return {
      point,
      direction: project(unit3(velocity), time),
      strength: incomingStrength(body, meteor),
      visible: isVisiblePoint(point),
    };
  }

  // Um segundo de voo na velocidade inicial corresponde a um raio na tela.
  // O relógio e os vetores da simulação permanecem intactos.
  if (!renderer.entryDistances.has(meteor.id)) {
    const daysPerSecond = Math.min(0.1, options.daysPerSecond || 0.1);
    renderer.entryDistances.set(meteor.id, Math.max(1, speed * KM_PER_AU * daysPerSecond));
  }
  const distanceScaleKm = renderer.entryDistances.get(meteor.id);
  const gapKm = (offset) =>
    Math.max(0, Math.hypot(...offset) * KM_PER_AU - body.radius - meteor.radius);
  const projectFlight = (offset, at) => {
    const distance = 1 + gapKm(offset) / distanceScaleKm;
    return project(unit3(offset), at).map((v) => v * distance);
  };
  const altitudeKm = gapKm(relative);
  const speedKms = auPerDayToKmPerSecond(speed);
  const ignition = dot3(relative, velocity) < 0 ? ease01(1 - altitudeKm / distanceScaleKm) : 0;
  const strength = Math.max(
    entryStrength(body, altitudeKm, speedKms),
    ignition * entryStrength(body, 0, speedKms),
  );
  const point = projectFlight(relative, time);
  // Diferenciar a mesma projeção inclui a rotação aparente no globo travado.
  const stepDays = Math.min(1e-6, (0.001 * distanceScaleKm) / (speed * KM_PER_AU));
  const previous = projectFlight(
    relative.map((v, k) => v - velocity[k] * stepDays),
    time - stepDays,
  );
  const direction = unit3(point.map((v, k) => v - previous[k]));
  return { point, direction, strength, visible: isVisiblePoint(point) };
}

function drawIncoming(renderer, context, body, bodies, x, y, radius, options) {
  const now = options.now ?? visualNow();
  const scale = radius * (options.zoom || 1);
  const center = options.center || [0, 0];
  for (const meteor of bodies.filter(
    (b) => b.parent === body.id && (b.kind === 'asteroid' || b.kind === 'comet'),
  )) {
    const { point: q, direction, strength, visible } = meteorFrame(renderer, body, meteor, options);
    if (Math.hypot(...q) > 80 || !visible) continue;
    drawMeteorHead(
      context,
      x + (q[0] - center[0]) * scale,
      y - (q[1] - center[1]) * scale,
      direction[0],
      -direction[1],
      Math.max(1.4, (scale * meteor.radius) / body.radius),
      now,
      renderer.reducedMotion,
      strength,
      meteor,
    );
  }
}

export { projectileImage, drawGenesis, drawIncoming, meteorFrame };
