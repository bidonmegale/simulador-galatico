import { drawFeeding } from './feeding-view.js';
import { stellarDistance } from './stellar-lab.js';
import { drawStellarFrame } from './stellar-optics.js';
import { isBodyVisible } from './body-visibility.js';
import { createCompactBodyPainter } from './compact-body.js';
import { placeBodyLabels, paintBodyLabels, bodyLabel } from './body-labels.js';
import { getInterstellar, getPlanetRenderer } from '../../infrastructure/browser/services.js';
import { projectedBodyRadius, separateStellarMarkers } from './apparent-size.js';
export function createBodiesController({
  navigationState,
  sceneState,
  simulationSession,
  ctx,
  planetRenderer,
  AU,
  project,
  line,
  rgba,
  bodyLight,
  ringExtent,
}) {
  const bodyVisualRadius = (body, projection) =>
    projectedBodyRadius(body, projection, navigationState, sceneState);
  // Use the disk's host-relative projection for its surviving body as well.
  function projectSceneBody(body, now = performance.now()) {
    if (body.id.startsWith('meteor-') && body.parent) {
      const host = simulationSession.snapshot.bodies.find((other) => other.id === body.parent);
      const center = host && project(bodyDisplayPosition(host, now));
      if (center && host.environment?.dry_pressure_bar > 0) {
        const frame = planetRenderer.meteorFrame(host, body, {
          time: simulationSession.snapshot.time,
          daysPerSecond:
            simulationSession.effectivePlaybackSpeed ?? simulationSession.snapshot.speed,
          yaw: navigationState.yaw,
          pitch: navigationState.pitch,
          roll: navigationState.roll,
        });
        if (!frame.visible) return null;
        const radius = bodyVisualRadius(host, center);
        return {
          ...center,
          x: center.x + frame.point[0] * radius,
          y: center.y - frame.point[1] * radius,
          depth: center.depth - (frame.point[2] * radius) / center.scale,
          meteorFrame: frame,
        };
      }
    }
    const point = project(bodyDisplayPosition(body, now));
    if (
      !point ||
      !body.impact_origin?.birth_a ||
      body.disruptive ||
      (navigationState.following && navigationState.selected === body.id)
    )
      return point;
    const host = simulationSession.snapshot.bodies.find((b) => b.id === body.parent);
    const center = host && project(bodyDisplayPosition(host, now));
    if (!center) return point;
    const hostRadius = bodyVisualRadius(host, center);
    const local = body.position.map((v, k) => ((v - host.position[k]) * AU) / host.radius);
    const matrix = getPlanetRenderer().viewMatrix(
      navigationState.yaw,
      navigationState.pitch,
      navigationState.roll,
    );
    const axis = (row) => local.reduce((sum, v, k) => sum + v * matrix[row * 3 + k], 0);
    return {
      ...point,
      x: center.x + axis(0) * hostRadius,
      y: center.y - axis(1) * hostRadius,
      lunarRadius: (hostRadius * body.radius) / host.radius,
    };
  }
  function bodyDisplayPosition(b, now = performance.now()) {
    if (planetRenderer.impactVisuals.size && !planetRenderer.reducedMotion) {
      const effect = planetRenderer.activeImpacts(b.id, now).at(-1);
      const frame = getPlanetRenderer().mergingFrame(effect, b, now, planetRenderer.tideSettings);
      if (frame) return b.position.map((v, k) => v - (frame.offset * effect.event.normal[k]) / AU);
    }
    const parent =
      (b.kind === 'asteroid' || b.kind === 'comet') && b.parent
        ? simulationSession.snapshot.bodies.find((p) => p.id === b.parent)
        : null;
    if (
      !parent ||
      planetRenderer.rotationTime(parent, simulationSession.snapshot.time) ===
        simulationSession.snapshot.time
    )
      return b.position;
    const planetGraphics = getPlanetRenderer();
    const relative = b.position.map((v, k) => v - parent.position[k]);
    return planetGraphics
      .surfaceToWorld(
        parent,
        planetGraphics.worldToSurface(parent, relative, simulationSession.snapshot.time),
        planetRenderer.rotationTime(parent, simulationSession.snapshot.time),
      )
      .map((v, k) => v + parent.position[k]);
  }
  const drawCompactBody = createCompactBodyPainter(rgba);
  // Draw the measured trajectory from oldest to newest. Keep the dashed
  // reference orbit distinct even where both curves coincide.
  function drawTrail(points, b) {
    if (points.length < 2) return;
    const focus = b.id === navigationState.selected;
    const steps = Math.min(points.length - 1, 9);
    ctx.save();
    for (let i = 0; i < steps; i++) {
      const start = Math.floor((i * (points.length - 1)) / steps);
      const end = Math.floor(((i + 1) * (points.length - 1)) / steps);
      const weight = (i + 1) / steps;
      const segment = points.slice(start, end + 1);
      if (focus) line(segment, rgba(b.color, 0.13 * weight), 4);
      line(
        segment,
        rgba(b.color, (focus ? 0.96 : 0.72) * weight),
        0.72 + weight * (focus ? 1.16 : 0.65),
      );
    }
    ctx.restore();
  }

  // The ion tail points away from the star. The dust fans back toward the
  // previous path, using the transverse component of the relative velocity.
  function drawComet(b, s, sunScreen, r) {
    const sun = simulationSession.snapshot.bodies.find((x) => x.id === 'sun');
    const dx = s.x - sunScreen.x;
    const dy = s.y - sunScreen.y;
    const len = Math.hypot(dx, dy);
    const range = Math.hypot(...b.position.map((v, k) => v - sun.position[k]));
    const activity = Math.min(1, 1.6 / Math.max(0.1, range));
    const length = 148 * activity;
    if (len < 0.1 || length < 3) return;
    const prev = project(b.position.map((v, k) => v - (b.velocity[k] - sun.velocity[k]) * 0.1));
    const vx = prev ? prev.x - s.x : 0;
    const vy = prev ? prev.y - s.y : 0;
    const bend = (0.35 * (dx * vy - dy * vx)) / (len * Math.max(0.00001, Math.hypot(vx, vy)));
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.sqrt(activity);
    const filament = (span, curve, color, width, alpha) => {
      const light = ctx.createLinearGradient(0, 0, span, 0);
      light.addColorStop(0, rgba(color, alpha));
      light.addColorStop(0.32, rgba(color, alpha * 0.43));
      light.addColorStop(1, rgba(color, 0));
      ctx.strokeStyle = light;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(span * 0.5, 0, span, span * curve);
      ctx.stroke();
    };
    for (let i = -6; i <= 6; i++) {
      const f = i / 6;
      filament(
        length * (0.74 - 0.16 * f * f),
        bend + f * 0.16,
        '#ffe1ae',
        1.2 + length * 0.032,
        0.065 * (1 - 0.65 * f * f),
      );
      filament(
        length * (1 - 0.28 * f * f),
        f * 0.033,
        '#7fcfff',
        1 + length * 0.009,
        0.08 * (1 - 0.76 * f * f),
      );
    }
    const size = Math.min(26, r * 3.8 + 4);
    const coma = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
    coma.addColorStop(0, '#f1fffde0');
    coma.addColorStop(0.24, '#7cf9db60');
    coma.addColorStop(1, '#68dadd00');
    ctx.fillStyle = coma;
    ctx.fillRect(-size, -size, size * 2, size * 2);
    ctx.restore();
  }

  function drawBodyLabels(items) {
    paintBodyLabels(ctx, items, sceneState, rgba, navigationState.selected);
  }
  function planBody(body, projection, now, framed = false) {
    if (
      !isBodyVisible(
        body,
        navigationState.selected,
        simulationSession.snapshot.bodies,
        planetRenderer.diskClips,
        AU,
      )
    )
      return;
    let radius = projection.lunarRadius ?? bodyVisualRadius(body, projection);
    if (!framed && body.id === 'sun' && sceneState.stellarPreview) {
      // Limitar a ampliação da prévia mantém os controles utilizáveis durante
      // a expansão. O raio físico e os vetores orbitais só mudam ao aplicar.
      const frame = (stellarDistance(body) * projection.scale) / 6.5;
      const preview = sceneState.stellarPreview.body;
      const ratio = body.kind === 'star' ? preview.radius / body.radius : 1;
      radius = frame * (preview.kind === 'star' ? Math.min(1.45, Math.max(0.3, ratio)) : 0.42);
      body = preview;
    }
    const exotic = ['neutron_star', 'black_hole', 'pulsar', 'magnetar'].includes(body.kind);
    const margin = body.kind === 'comet' ? Math.max(radius * 8, 165) : radius * 8;
    if (
      projection.x < -margin ||
      projection.x > sceneState.width + margin ||
      projection.y < -margin ||
      projection.y > sceneState.height + margin
    )
      return;
    const useDetail =
      body.kind !== 'moon' || !body.radius_unknown || body.id === navigationState.selected;
    const incoming =
      (body.kind === 'asteroid' || body.kind === 'comet') &&
      body.parent &&
      simulationSession.snapshot.bodies.find((other) => other.id === body.parent);
    const options =
      planetRenderer.available && !exotic && !incoming && useDetail && radius >= 2
        ? {
            now,
            viewport: planetRenderer.impactVisuals.size
              ? [sceneState.width, sceneState.height]
              : undefined,
            approachBodies: simulationSession.snapshot.bodies,
            time: simulationSession.snapshot.time,
            yaw: navigationState.yaw,
            pitch: navigationState.pitch,
            roll: navigationState.roll,
            light: bodyLight(body),
            spaceProjects:
              body.id === 'sun'
                ? simulationSession.snapshot.bodies.reduce(
                    (sum, world) => {
                      const p = world.environment?.civilization?.space?.projects;
                      for (const id of ['collectors', 'dyson'])
                        sum[id] = Math.min(1, (sum[id] || 0) + (p?.[id] || 0));
                      return sum;
                    },
                    getInterstellar().visualProjects(
                      simulationSession.snapshot,
                      simulationSession.snapshot.system_id || 'sun',
                    ),
                  )
                : undefined,
          }
        : undefined;
    return { body, projection, radius, exotic, useDetail, incoming, options };
  }

  function drawBodies(visible, sunScreen, now, labels, flows = [], frame = null) {
    const items = visible.map(({ b, s }) => planBody(b, s, now, !!frame)).filter(Boolean);
    if (!sceneState.realScale && (!sceneState.stellarPreview || frame))
      separateStellarMarkers(items);
    drawFeeding(ctx, items, flows, simulationSession.snapshot.time, frame?.project ?? project);
    const tiles = planetRenderer.prepareOverview(items);
    for (const item of items) paintBody(item, sunScreen, now, labels, tiles?.get(item.body));
  }

  function drawBody(body, projection, sunScreen, now, labels) {
    const item = planBody(body, projection, now);
    if (item) paintBody(item, sunScreen, now, labels);
  }

  function paintBody(item, sunScreen, now, labels, tile = undefined) {
    const { body, projection, radius, exotic, useDetail, incoming, options } = item;
    if (body.kind === 'comet' && !body.parent && sunScreen)
      drawComet(body, projection, sunScreen, radius);
    if (body.kind === 'star') {
      drawStellarFrame(
        ctx,
        body,
        rgba,
        projection.x,
        projection.y,
        radius,
        [sceneState.width, sceneState.height],
        () => {
          if (!options) return false;
          // Evitar amostrar a borda do quadro WebGL fora da coroa.
          ctx.save();
          ctx.beginPath();
          ctx.arc(projection.x, projection.y, radius * 1.39, 0, Math.PI * 2);
          ctx.clip();
          planetRenderer.drawOverview(ctx, body, projection.x, projection.y, radius, options, tile);
          ctx.restore();
          return true;
        },
        body.id !== 'sun'
          ? null
          : sceneState.stellarPreview
            ? sceneState.stellarPreview.activity
            : simulationSession.snapshot.stellar_experiment?.activity,
        sceneState.compactAnimationTime,
      );
    }
    if (exotic)
      drawCompactBody(
        ctx,
        body,
        projection.x,
        projection.y,
        radius,
        sceneState.compactAnimationTime,
        simulationSession.snapshot.time,
        navigationState.yaw,
        navigationState.pitch,
      );
    if (body.kind !== 'star' && !exotic && !incoming && planetRenderer.available) {
      // Unresolved catalogue moons remain small map markers, not substitute globes.
      if (!useDetail || radius < 2) {
        ctx.fillStyle = body.color;
        ctx.beginPath();
        ctx.arc(projection.x, projection.y, radius, 0, Math.PI * 2);
        ctx.fill();
      } else
        planetRenderer.drawOverview(ctx, body, projection.x, projection.y, radius, options, tile);
    }
    if (
      !planetRenderer.available &&
      (body.environment?.stellar_effects ||
        body.environment?.sunshade_percent > 0 ||
        body.environment?.mirror_gain_percent > 0 ||
        body.impact_origin?.birth_a ||
        body.impact_disk?.length ||
        body.impact_streams?.length ||
        body.lunar_contacts?.length ||
        planetRenderer.hasActiveEffects(body.id))
    ) {
      planetRenderer.draw(ctx, body, projection.x, projection.y, radius, {
        now,
        time: simulationSession.snapshot.time,
        yaw: navigationState.yaw,
        pitch: navigationState.pitch,
        roll: navigationState.roll,
        light: bodyLight(body),
      });
    } else if (!planetRenderer.available || radius < 2) {
      planetRenderer.drawOrbitalMirrors(ctx, body, projection.x, projection.y, radius, {
        now,
        yaw: navigationState.yaw,
        pitch: navigationState.pitch,
        roll: navigationState.roll,
      });
      if (body.environment?.sunshade_percent)
        planetRenderer.drawOrbitalSunshade(ctx, body, projection.x, projection.y, radius, {
          yaw: navigationState.yaw,
          pitch: navigationState.pitch,
          roll: navigationState.roll,
          light: bodyLight(body),
        });
    }
    if (planetRenderer.impactVisuals.size)
      planetRenderer.drawImpactOverlay(ctx, body, projection.x, projection.y, radius, {
        now,
        time: simulationSession.snapshot.time,
        yaw: navigationState.yaw,
        pitch: navigationState.pitch,
        roll: navigationState.roll,
      });
    if (projection.meteorFrame) {
      const { direction, strength } = projection.meteorFrame;
      getPlanetRenderer().drawMeteorHead(
        ctx,
        projection.x,
        projection.y,
        direction[0],
        -direction[1],
        radius,
        now,
        planetRenderer.reducedMotion,
        strength,
        body,
      );
    } else if (incoming) {
      const parent = incoming;
      const destination = project(bodyDisplayPosition(parent));
      if (destination) {
        const gap = Math.hypot(projection.x - destination.x, projection.y - destination.y);
        const planetRadius = bodyVisualRadius(parent, destination);
        if (projection.depth < destination.depth || gap > planetRadius) {
          const velocity = body.velocity.map((v, k) => v - parent.velocity[k]);
          const previous = project(
            bodyDisplayPosition({
              ...body,
              position: body.position.map((v, k) => v - velocity[k] * 0.0001),
            }),
          );
          getPlanetRenderer().drawMeteorHead(
            ctx,
            projection.x,
            projection.y,
            previous ? projection.x - previous.x : destination.x - projection.x,
            previous ? projection.y - previous.y : destination.y - projection.y,
            radius,
            now,
            planetRenderer.reducedMotion,
            getPlanetRenderer().incomingStrength(parent, body),
            body,
          );
        }
      }
    }
    // O painel já identifica o objeto. A marca de seleção atravessaria o disco.
    const framingHole =
      body.id === 'sun' && body.kind === 'black_hole' && sceneState.stellarPreview;
    if (!framingHole && body.id === navigationState.selected) {
      ctx.strokeStyle = '#d2c3ffa0';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.arc(projection.x, projection.y, Math.max(radius + 6, 9), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (!framingHole && sceneState.showLabels) {
      const label = bodyLabel(body, navigationState.selected);
      const outer = body.kind === 'planet' ? ringExtent(getPlanetRenderer().profile(body)) : 1;
      labels.push({
        x: projection.x,
        y: projection.y,
        r: radius * outer,
        id: body.id,
        kind: body.kind,
        color: body.color,
        label,
      });
    }
    sceneState.hits.push({
      id: body.id,
      x: projection.x,
      y: projection.y,
      r: Math.min(item.hitLimit ?? Infinity, Math.max(radius + 5, 13)),
    });
  }

  return {
    bodyVisualRadius,
    projectSceneBody,
    drawTrail,
    drawBodyLabels,
    drawBody,
    drawBodies,
    bodyDisplayPosition,
    placeBodyLabels,
  };
}
