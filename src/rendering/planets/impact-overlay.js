import { visualNow, glowDisc, drawMeteorHead, entryStrength, projectileMix } from './meteors.js';
import { viewMatrix, worldToSurface } from './coordinates.js';
import { dot3, impactBasis, randomImpact } from './vectors.js';
import { mergingFrame } from './tides.js';
import { impactAge, impactElapsed, ease01 } from './timing.js';
import {
  isVisiblePoint,
  giantSolidEjecta,
  ejectaPosition,
  ejectaLanding,
  impactFront,
  drawEjectaCurtain,
  ejectaGravity,
} from './ejecta.js';
import { contactView, drawContactSpray } from './contact.js';

function drawImpactOverlay(renderer, context, body, x, y, radius, options) {
  const now = options.now ?? visualNow();
  const time = options.time || 0;
  const spinTime = options.rotationTime ?? renderer.rotationTime(body, time);
  const cameraMatrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
  const zoom = options.zoom || 1;
  const offset = options.center || [0, 0];
  const effects = renderer.sceneImpacts(body, options);
  if (!effects.length) return;
  const rows = [0, 3, 6].map((i) => worldToSurface(body, cameraMatrix.slice(i, i + 3), spinTime));
  const project = (point) => rows.map((row) => dot3(row, point));
  const merging =
    !renderer.reducedMotion && mergingFrame(effects.at(-1), body, now, renderer.tideSettings);
  if (merging) radius *= merging.radius / body.radius;
  const screen = (q) => [
    x + (q[0] - offset[0]) * radius * zoom,
    y - (q[1] - offset[1]) * radius * zoom,
  ];
  for (const effect of effects) {
    if (effect.grazing || (!renderer.available && !effect.event.removed?.startsWith('meteor-')))
      continue;
    const age = impactAge(effect, now);
    const power = effect.power;
    const material = renderer.impactMaterial(body, effect.point, effect.event);
    const surface = project(effect.point);
    const visibleContact = isVisiblePoint(surface);
    const [sx, sy] = screen(surface);
    const base = effect.scale * radius * zoom;
    if (effect.giant) {
      // The actual body already reached the contact. Never replay a meteor head,
      // local plume or crater close-up over a planetary collision.
      const seconds = impactElapsed(effect, now) / 1000;
      const view =
        merging && effect === effects.at(-1)
          ? contactView(merging, surface, project(effect.tangent))
          : null;
      const exposed = view?.visible || isVisiblePoint;
      const solid = giantSolidEjecta(effect, material);
      if (view && options.giantVapor !== false) {
        drawContactSpray(
          context,
          merging,
          view,
          screen,
          radius * zoom,
          effect,
          solid,
          renderer.qualityLevel === 2,
        );
      }
      if (!view && visibleContact && seconds >= 0 && seconds < 4.5) {
        const size = radius * zoom * effect.contactScale;
        const flash = (1 - Math.exp(-seconds * 38)) * Math.exp(-seconds * 1.7);
        context.save();
        context.globalCompositeOperation = 'lighter';
        glowDisc(
          context,
          sx,
          sy,
          Math.max(2, size * (0.48 + 0.85 * ease01(seconds / 0.8))),
          flash * (renderer.reducedMotion ? 0.06 : 0.32),
        );
        context.restore();
      }
      if (seconds > 0 && seconds < 11 && !renderer.reducedMotion && solid) {
        const blast = { ...effect, scale: Math.max(0.12, effect.contactScale * 0.9) };
        const fade =
          (view ? ease01((merging.phase - 0.16) / 0.55) : 1 - Math.exp(-seconds * 5)) *
          Math.exp(-seconds * 0.32);
        context.save();
        context.globalCompositeOperation = 'lighter';
        // Hot fragments with exposure along their own trajectory, not radial screen lines.
        for (let j = 12; j < (renderer.qualityLevel === 2 ? 40 : 100); j++) {
          const piece = ejectaPosition(blast, seconds * 0.75, j);
          if (!piece) continue;
          const q = project(piece.position);
          if (!exposed(q)) continue;
          const [px, py] = screen(q);
          const prior = ejectaPosition(blast, Math.max(0.001, seconds * 0.75 - 0.018), j);
          const size = Math.max(0.6, radius * zoom * (0.0015 + 0.006 * piece.seed));
          if (prior) {
            const pq = project(prior.position);
            if (exposed(pq)) {
              context.strokeStyle = `rgba(255,169,87,${fade * 0.6})`;
              context.lineWidth = size * 0.7;
              const [ox, oy] = screen(pq);
              const exposure = Math.min(
                1,
                (8 * size) / Math.max(0.1, Math.hypot(px - ox, py - oy)),
              );
              context.beginPath();
              context.moveTo(px + (ox - px) * exposure, py + (oy - py) * exposure);
              context.lineTo(px, py);
              context.stroke();
            }
          }
          context.fillStyle = `rgba(255,227,174,${fade})`;
          context.beginPath();
          if (size < 1.4) context.arc(px, py, size, 0, Math.PI * 2);
          else {
            // A tumbling slab shows its incandescent seam as it turns.
            const angle = piece.seed * 8 + seconds * (piece.seed - 0.5) * 3;
            const ux = Math.cos(angle) * size;
            const uy = Math.sin(angle) * size;
            const thickness = 0.32 + 0.48 * Math.abs(Math.cos(angle * 1.6));
            const vx = -uy * thickness;
            const vy = ux * thickness;
            context.moveTo(px - ux, py - uy);
            context.lineTo(px + vx, py + vy);
            context.lineTo(px + ux * 1.4, py + uy * 1.4);
            context.lineTo(px - vx * 0.6, py - vy * 0.6);
            context.closePath();
            context.fillStyle = `rgba(232,131,67,${fade})`;
            context.fill();
            context.beginPath();
            context.moveTo(px - ux, py - uy);
            context.lineTo(px + vx, py + vy);
            context.lineTo(px + ux, py + uy);
            context.fillStyle = `rgba(255,232,174,${fade})`;
          }
          context.fill();
        }
        context.restore();
      }
      if (seconds > 0 && seconds < 18 && !renderer.reducedMotion && solid) {
        const returning = { ...effect, scale: Math.max(0.12, effect.contactScale * 0.9) };
        context.save();
        context.globalCompositeOperation = 'lighter';
        for (let j = 0; j < (renderer.qualityLevel === 2 ? 16 : 40); j++) {
          const landing = ejectaLanding(returning, j);
          const since = seconds * 0.75 - landing.age;
          if (since < 0 || since > 0.42) continue;
          const q = project(landing.position);
          if (!exposed(q)) continue;
          const p = screen(q);
          const fade = Math.sin((Math.PI * since) / 0.42) * (1 - seconds / 18);
          glowDisc(
            context,
            p[0],
            p[1],
            Math.max(1, radius * zoom * (0.012 + landing.seed * 0.018) * (1 + since * 3)),
            fade * 0.35,
          );
        }
        context.restore();
      }
      continue;
    }
    if (age < 0) {
      // Um RAF anterior à publicação do contato não deve repetir a queda.
      if (effect.event.removed?.startsWith('meteor-')) continue;
      if (!renderer.reducedMotion) {
        const drift = effect.obliquity || 0;
        const radial = Math.sqrt(Math.max(0, 1 - drift * drift));
        const point = effect.point.map(
          (n, k) => n * (1 - age * 1.7 * radial) + age * 1.7 * drift * (effect.tangent?.[k] || 0),
        );
        const q = project(point);
        if (isVisiblePoint(q)) {
          const head = screen(q);
          const altitude = (Math.hypot(...point) - 1) * body.radius;
          drawMeteorHead(
            context,
            head[0],
            head[1],
            sx - head[0],
            sy - head[1],
            Math.max(2, base * 0.12),
            now,
            false,
            entryStrength(body, altitude, effect.event.speed_kms),
            effect.sourceMaterial || effect.event.pre_contact?.projectile,
          );
        }
      }
      continue;
    }
    if (visibleContact && age < 0.45) {
      context.save();
      context.globalCompositeOperation = 'lighter';
      glowDisc(
        context,
        sx,
        sy,
        base * (2.5 + age * 7),
        Math.exp(-age * 10) * power * (renderer.reducedMotion ? 0.16 : 0.85),
      );
      context.restore();
    }
    // Curved pressure front: luminous rim plus soft condensation, never a screen ring.
    const air =
      material === 'gas'
        ? 1
        : 1 -
          Math.exp(-(body.environment?.dry_pressure_bar ?? (body.name === 'Terra' ? 1 : 0)) / 0.05);
    if (!renderer.reducedMotion && age > 0.03 && age < 15 && air > 0.01) {
      const fade = (1 - Math.exp(-age * 5)) * Math.exp(-age * 0.28) * Math.min(1, power) * air;
      const segments = renderer.qualityLevel === 2 ? 48 : 96;
      context.save();
      context.globalCompositeOperation = 'lighter';
      for (let layer = 0; layer < 2; layer++) {
        context.strokeStyle = layer
          ? `rgba(213,236,255,${fade * 0.44})`
          : `rgba(147,197,238,${fade * 0.12})`;
        context.lineWidth = Math.max(0.6, base * (layer ? 0.045 : 0.28));
        context.beginPath();
        let connected = false;
        for (let j = 0; j <= segments; j++) {
          const local = impactFront(effect, age, (j / segments) * Math.PI * 2);
          const q = project(local);
          if (!isVisiblePoint(q)) {
            connected = false;
            continue;
          }
          const [px, py] = screen(q);
          if (connected) context.lineTo(px, py);
          else context.moveTo(px, py);
          connected = true;
        }
        context.stroke();
      }
      context.restore();
    }
    // Local incandescent fireball fades into the plume; no full-screen flash.
    if (visibleContact && age < 3 && !renderer.reducedMotion) {
      context.save();
      context.globalCompositeOperation = 'lighter';
      const cooling = material === 'water' ? 6 : 1.8;
      glowDisc(
        context,
        sx,
        sy,
        base * (1.1 + Math.sqrt(age) * 1.7),
        Math.exp(-age * cooling) * Math.min(1, power) * 0.4,
      );
      context.restore();
    }
    if (!renderer.reducedMotion && material !== 'gas' && base >= 1 && age > 0 && age < 3.8) {
      drawEjectaCurtain(
        context,
        effect,
        age,
        material,
        base,
        project,
        screen,
        renderer.qualityLevel === 2,
      );
    }
    // Splashes flatten toward the limb. Dry sites kick up a few secondary grains.
    if (!renderer.reducedMotion && material !== 'gas' && age > 0.4 && age < 13) {
      context.save();
      const count = renderer.qualityLevel === 2 ? 24 : 72;
      for (let j = 0; j < count; j++) {
        const landing = ejectaLanding(effect, j);
        const t = age - landing.age;
        if (t < 0 || t > 1.1) continue;
        const q = project(landing.position.map((v) => v * 1.003));
        if (!isVisiblePoint(q)) continue;
        const p = screen(q);
        const fade = (1 - t / 1.1) * (0.3 + landing.seed * 0.4);
        if (material === 'water') {
          context.strokeStyle = `rgba(201,239,255,${fade})`;
          context.lineWidth = Math.max(0.5, base * 0.025);
          const ripple = Math.max(0.5, base * (0.025 + t * 0.18));
          context.beginPath();
          context.ellipse(
            p[0],
            p[1],
            ripple,
            ripple * Math.min(1, Math.abs(q[2])),
            Math.atan2(q[0], q[1]),
            0,
            Math.PI * 2,
          );
          context.stroke();
        } else {
          const frame = impactBasis(landing.position);
          context.fillStyle = `rgba(193,181,163,${fade})`;
          for (let grain = 0; grain < 4; grain++) {
            const bearing = 2 * Math.PI * randomImpact(j * 4 + grain);
            const lift = t * (0.75 + landing.seed - t * ejectaGravity(effect));
            if (lift <= 0) continue;
            const dust = project(
              frame.normal.map(
                (n, k) =>
                  n * (1 + effect.scale * lift) +
                  effect.scale *
                    t *
                    0.9 *
                    (frame.tangent[k] * Math.cos(bearing) + frame.across[k] * Math.sin(bearing)),
              ),
            );
            if (!isVisiblePoint(dust)) continue;
            const [px, py] = screen(dust);
            context.beginPath();
            context.arc(px, py, Math.max(0.45, Math.min(2, base * 0.022)), 0, Math.PI * 2);
            context.fill();
          }
        }
      }
      context.restore();
    }
    const [, metal] = projectileMix(effect.sourceMaterial || effect.event.pre_contact?.projectile);
    // Actual 3D ballistic arcs with curvature and planet occlusion.
    if (!renderer.reducedMotion && material !== 'gas')
      for (
        let j = 0;
        j < Math.min(renderer.qualityLevel === 2 ? 48 : 240, Math.round(80 + 110 * power));
        j++
      ) {
        const debris = ejectaPosition(effect, age, j);
        if (!debris) continue;
        const q = project(debris.position);
        if (!isVisiblePoint(q)) continue;
        const [px, py] = screen(q);
        const water = material === 'water';
        const size = Math.max(0.45, Math.min(4, base * (0.01 + debris.seed ** 3 * 0.055)));
        // Only a fraction of rocky ejecta is melt. Fine droplets cool first.
        const heat = water
          ? 0
          : randomImpact(j + 230) * Math.exp(-age / (0.32 + debris.seed * 1.3 + metal * 0.94));
        context.save();
        if (heat > 0.17 || water) {
          context.globalCompositeOperation = water ? 'source-over' : 'lighter';
          context.strokeStyle = water
            ? `rgba(211,232,239,${0.32 * (1 - debris.progress)})`
            : `rgba(255,171,88,${heat * 0.72})`;
          context.lineWidth = Math.max(0.45, size * 0.65);
          const past = ejectaPosition(effect, age - (water ? 0.025 : 0.1 * heat), j);
          if (past) {
            const tail = project(past.position);
            if (isVisiblePoint(tail)) {
              context.beginPath();
              context.moveTo(...screen(tail));
              context.lineTo(px, py);
              context.stroke();
            }
          }
        }
        context.globalCompositeOperation = 'source-over';
        context.globalAlpha = 0.62 + 0.32 * debris.seed;
        const mineral = 120 + Math.floor(debris.seed * 57);
        context.fillStyle = water
          ? '#cfe8ed'
          : heat > 0.3
            ? '#ffbc79'
            : `rgb(${mineral + 12},${mineral + 4},${mineral - 6})`;
        context.beginPath();
        if (water || size < 1.15) context.arc(px, py, size, 0, Math.PI * 2);
        else {
          const spin = debris.seed * 8 + age * (debris.seed - 0.5) * 3;
          const dx = Math.cos(spin) * size;
          const dy = Math.sin(spin) * size;
          context.moveTo(px - dx - dy * 0.32, py - dy + dx * 0.32);
          context.lineTo(px + dx * 0.45 - dy * 0.56, py + dy * 0.45 + dx * 0.56);
          context.lineTo(px + dx, py + dy);
          context.lineTo(px + dy * 0.55, py - dx * 0.55);
          context.closePath();
        }
        context.fill();
        context.restore();
      }
  }
}

export { drawImpactOverlay };
