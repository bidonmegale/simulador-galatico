import { KM_PER_AU, EARTH_RADIUS_KM } from '../../core/physics/units.js';
import { driftConic } from '../../core/physics/conics.js';

import { viewMatrix } from './coordinates.js';
import { visualNow, glowDisc } from './meteors.js';
import { dot3, randomImpact, cross3, unit3 } from './vectors.js';
import {
  debrisFlight,
  debrisStructure,
  condensationShares,
  condensationOffset,
  condensationAngles,
  lunarFlow,
  DEBRIS_GRAINS,
  debrisGrain,
} from './debris.js';
import { ease01 } from './timing.js';
import { drawStellarBelt } from './stellar-belt.js';

function drawDebris(renderer, target, body, x, y, radius, options, front, cloud) {
  const stellar = body.environment?.stellar_effects;
  if (stellar && (stellar.fragments.length || !renderer.available))
    drawStellarBelt(renderer, target, body, x, y, radius, options, front);
  if (
    !cloud?.parcels.length &&
    !body.impact_disk?.length &&
    !body.impact_streams?.length &&
    !body.lunar_contacts?.length
  )
    return;
  const cameraMatrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
  const scale = radius * (options.zoom || 1);
  const time = options.time || 0;
  x -= (options.center?.[0] || 0) * scale;
  y += (options.center?.[1] || 0) * scale;
  target.save();
  const encounter = options.lunarSequence?.flash;
  for (const flash of renderer.lunarFlashes?.values() || []) {
    if (flash.host !== body.id || (options.lunarSequence && flash.contact.survivor)) continue;
    const t = ((options.now ?? visualNow()) - flash.start) / 1800;
    if (t < 0 || t >= 1) continue;
    const c = flash.contact;
    if (c.survivor) {
      renderer.drawLunarContact(target, c, t, cameraMatrix, x, y, scale, front);
      continue;
    }
    const q = [0, 1, 2].map((k) => dot3(c.position, cameraMatrix.slice(k * 3, k * 3 + 3)));
    if (q[2] >= 0 !== front) continue;
    const cx = x + q[0] * scale;
    const cy = y - q[1] * scale;
    const size = Math.max(3, scale * c.radius);
    target.save();
    target.globalCompositeOperation = 'lighter';
    glowDisc(target, cx, cy, size * (renderer.reducedMotion ? 2 : 3 + 4 * t), (1 - t) ** 2);
    if (!renderer.reducedMotion) {
      target.strokeStyle = '#ffb66b';
      target.lineWidth = Math.max(1, size * 0.17);
      for (let j = 0; j < 16; j++) {
        const angle = j * 2.39996 + c.time;
        const reach = size * (1 + t * 6) * (0.5 + randomImpact(j));
        const dx = Math.cos(angle) * reach;
        const dy = Math.sin(angle) * reach;
        target.globalAlpha = (1 - t) ** 2;
        target.beginPath();
        target.moveTo(cx + dx * 0.72, cy + dy * 0.72);
        target.lineTo(cx + dx, cy + dy);
        target.stroke();
      }
    }
    target.restore();
  }
  for (const f of body.impact_streams || []) {
    const age = time - f.born;
    if (age <= 0 || age >= f.duration) continue;
    const crossing = Math.hypot(...f.start) / Math.hypot(...f.launch);
    // A short exposure of one packet on its own conic, in simulation days.
    const trail = Math.min(
      age,
      crossing * 1.6,
      f.duration == null ? Infinity : (f.duration - age) * 3,
    );
    const units = KM_PER_AU / body.radius;
    const sample = (t) => driftConic(f.start, f.launch, f.mu, t).position.map((v) => v * units);
    const head = sample(age);
    if (Math.hypot(...head) > 44) continue;
    const count = renderer.qualityLevel > 1 ? 12 : 24;
    let last;
    const dust =
      scale >= 12 && target.drawImage && renderer.debrisDustSprite?.(f.fate === 'escape');
    target.fillStyle = f.fate === 'escape' ? '#ffcb91' : '#d7b69a';
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const point = i === 0 ? head : sample(age - t * trail);
      const q = [0, 1, 2].map((k) => dot3(point, cameraMatrix.slice(k * 3, k * 3 + 3)));
      if (q[2] >= 0 !== front || (front && options.contactVisible && !options.contactVisible(q))) {
        last = null;
        continue;
      }
      const width = Math.min(1, age / crossing) * scale * (0.003 + 0.014 * t);
      const px = x + q[0] * scale + Math.cos(i * 2.4) * width * t;
      const py = y - q[1] * scale + Math.sin(i * 2.4) * width * t;
      if (dust && last) {
        const dx = px - last.x;
        const dy = py - last.y;
        const h = Math.max(0.65, scale * (0.005 + 0.014 * t));
        const l = Math.hypot(dx, dy) * 0.95 + h;
        target.save();
        target.translate((px + last.x) / 2, (py + last.y) / 2);
        target.rotate(Math.atan2(dy, dx));
        target.globalAlpha = 0.52 * (1 - t) ** 1.5 * Math.min(1, age / (crossing * 0.06));
        target.drawImage(dust, -l, -h, l * 2, h * 2);
        target.restore();
      }
      last = { x: px, y: py };
      if (dust && i % 3 === 0) {
        const size = Math.max(1, scale * (0.018 + 0.025 * t));
        target.globalAlpha = 0.28 * (1 - 0.8 * t);
        target.drawImage(dust, px - size, py - size, size * 2, size * 2);
      }
      target.globalAlpha =
        (dust && i ? 0.24 : 1) * (1 - 0.84 * t) * Math.min(1, age / (crossing * 0.06));
      target.beginPath();
      target.arc(px, py, Math.max(0.7, scale * (i === 0 ? 0.015 : 0.008)), 0, Math.PI * 2);
      target.fill();
    }
    target.globalAlpha = 1;
  }
  renderer.drawDebrisStreams?.(target, body, x, y, scale, options, front, cloud);
  const diskTime = options.debrisTime ?? time;
  let visibleDisk = body.impact_disk || [];
  if (encounter) {
    const line = cameraMatrix.slice(6, 9);
    const ordered = visibleDisk.map((p) => ({
      p,
      depth: dot3(debrisFlight(p, diskTime), line),
    }));
    visibleDisk = ordered.sort((a, b) => a.depth - b.depth).map((item) => item.p);
  }
  for (const packet of visibleDisk) {
    const time = diskTime;
    const age = Math.max(0, time - packet.born);
    const cool = Math.min(1, age / packet.settle);
    const seed = packet.mean + (2 * Math.PI * packet.born) / packet.period;
    const aggregation = debrisStructure(packet, body.impact_disk, time);
    if (packet.lunar && packet.group && !options.lunarSequence && !renderer.reducedMotion) {
      const hit = body.lunar_contacts?.findLast(
        (c) => c.survivor === packet.body_id && c.time <= time,
      );
      if (hit) aggregation.mergerHeat = 1 - ease01((time - hit.time) / (0.08 * packet.period));
    }
    if (
      packet.lunar &&
      !packet.group &&
      packet.launch &&
      !renderer.reducedMotion &&
      scale >= 24 &&
      target.createRadialGradient
    ) {
      renderer.drawMagmaRain?.(target, packet, time, cameraMatrix, x, y, scale, front);
    }
    const chunk = debrisFlight({ ...packet, mean: aggregation.mean }, time);
    const cq = [0, 1, 2].map((k) =>
      chunk.reduce((sum, v, j) => sum + v * cameraMatrix[k * 3 + j], 0),
    );
    const gathering =
      packet.lunar && packet.group && aggregation.fraction > 0 && aggregation.fraction < 1;
    if (gathering) {
      target.globalAlpha = 1;
      const f = aggregation.fraction;
      const first = condensationShares[1] * (1 - ease01((f - 0.65) / 0.11));
      const second = condensationShares[2] * (1 - ease01((f - 0.89) / 0.11));
      const shares = [1 - first - second, first, second];
      const normal = cross3(packet.u, packet.v);
      const heat = Math.exp(-(((f - 0.7) / 0.05) ** 2)) + Math.exp(-(((f - 0.94) / 0.04) ** 2));
      const rocks = [];
      for (let j = 0; j < shares.length; j++) {
        const size = scale * aggregation.radius * Math.cbrt(shares[j]);
        if (size < 0.25) continue;
        let point = chunk;
        if (j) {
          const spread = condensationOffset(j, f);
          point = debrisFlight(packet, time, spread);
          // The two smaller knots curl into the main seed from opposite
          // sides, with an out-of-plane component that decays at capture.
          const capture = renderer.reducedMotion ? 0 : ease01((f - 0.22) / 0.28);
          const turn = capture * (1 - spread / condensationAngles[j]) * 4.5;
          const radial = unit3(chunk);
          const tangent = cross3(normal, radial);
          const reach = Math.hypot(...point.map((v, k) => v - chunk[k])) * Math.sign(spread);
          point = point.map(
            (v, k) =>
              v +
              capture *
                (chunk[k] -
                  v +
                  reach *
                    (tangent[k] * Math.cos(turn) +
                      radial[k] * Math.sin(turn) +
                      normal[k] * 0.18 * Math.sin(turn * 0.75))),
          );
        }
        const q = [0, 1, 2].map((k) => dot3(point, cameraMatrix.slice(k * 3, k * 3 + 3)));
        const localHeat =
          j === 0
            ? heat
            : j === 1
              ? Math.exp(-(((f - 0.7) / 0.05) ** 2))
              : Math.exp(-(((f - 0.94) / 0.04) ** 2));
        if (q[2] >= 0 === front) rocks.push({ q, j, size, localHeat });
      }
      for (const { q, j, size, localHeat } of rocks.sort((a, b) => a.q[2] - b.q[2])) {
        const px = x + q[0] * scale;
        const py = y - q[1] * scale;
        renderer.drawLunarMineral(
          target,
          (packet.body_id || packet.batch) + (j ? '-' + j : ''),
          px,
          py,
          size,
          renderer.reducedMotion ? 0 : 800 + 950 * (1 - f) + 750 * localHeat,
        );
      }
    } else if (aggregation.radius > 1e-6 && cq[2] >= 0 === front) {
      const size = scale * aggregation.radius;
      const cx = x + cq[0] * scale;
      const cy = y - cq[1] * scale;
      const spin = seed * 3 + age * 1.7;
      target.globalAlpha = 1;
      if (packet.fall && target.createRadialGradient && !renderer.reducedMotion) {
        const dust = target.drawImage && renderer.debrisDustSprite(true);
        target.save();
        target.globalCompositeOperation = 'lighter';
        if (dust)
          for (let j = 0; j < 32; j++) {
            const t = j / 32;
            const back = Math.max(0, packet.fall - t * 0.27);
            const point = debrisFlight(
              {
                ...packet,
                a: packet.a + 2.1 * (packet.fall - back),
                mean: packet.mean + 3.7 * (back ** 2 - packet.fall ** 2),
              },
              time,
            );
            const q = [0, 1, 2].map((k) => dot3(point, cameraMatrix.slice(k * 3, k * 3 + 3)));
            if (q[2] >= 0 !== front) continue;
            const w = size * (1.4 + t * 1.8);
            target.globalAlpha = packet.fall * (1 - t) * 0.48;
            target.drawImage(dust, x + q[0] * scale - w, y - q[1] * scale - w, 2 * w, 2 * w);
          }
        target.restore();
      }
      if (target.createRadialGradient && aggregation.mergerHeat > 0.01 && !renderer.reducedMotion) {
        target.save();
        target.globalCompositeOperation = 'lighter';
        glowDisc(target, cx, cy, Math.max(size * 3.5, 5), aggregation.mergerHeat * 0.3);
        // An irregular expanding veil replaces the hard geometric merger ring.
        const dust = target.drawImage && renderer.debrisDustSprite?.(true);
        const count = renderer.qualityLevel > 1 ? 20 : 36;
        if (dust)
          for (let j = 0; j < count; j++) {
            const angle = (j / count) * Math.PI * 2;
            const reach =
              aggregation.radius *
              (1.3 + aggregation.mergerWave * 4.5) *
              (0.9 + 0.16 * Math.sin(angle * 5 + seed));
            const world = chunk.map(
              (v, k) => v + reach * (packet.u[k] * Math.cos(angle) + packet.v[k] * Math.sin(angle)),
            );
            const q = [0, 1, 2].map((k) => dot3(world, cameraMatrix.slice(k * 3, k * 3 + 3)));
            if (q[2] < 0 && Math.hypot(q[0], q[1]) < 1) continue;
            const width = Math.max(1.5, size * (0.28 + aggregation.mergerWave * 0.8));
            target.globalAlpha = aggregation.mergerHeat * (0.1 + 0.1 * randomImpact(j + 13));
            target.drawImage(
              dust,
              x + q[0] * scale - width,
              y - q[1] * scale - width,
              width * 2,
              width * 2,
            );
          }
        target.restore();
      }
      const screen = options.viewport;
      if (
        screen &&
        (cx + size < 0 || cy + size < 0 || cx - size > screen[0] || cy - size > screen[1])
      )
        continue;
      const spinTime = options.orbitTime ?? packet.orbitTime ?? time;
      const period = packet.rotation_period_days || packet.period;
      if (renderer.available && size >= 2) {
        const fragment = {
          lunarPacket: !!packet.body_id && packet.lunar,
          id: packet.body_id || 'fragment-' + packet.batch + '-' + packet.mean,
          name:
            packet === aggregation.leader
              ? 'Lua de impacto ' + packet.group
              : 'Aglomerado ' + packet.batch + ' ' + packet.mean,
          kind: 'moon',
          radius: Math.max(1, (body.radius || EARTH_RADIUS_KM) * aggregation.radius),
          mass: 1e-12,
          color: '#d7c5b1',
          rotation_period_days: period,
          position: [0, 0, 0],
          velocity: [0, 0, 0],
        };
        // Real spherical terrain and cached moon materials, using the same shader
        // and resolution policy as the parent. No atmosphere or directional shadows.
        renderer.draw(target, fragment, cx, cy, size, {
          time: spinTime,
          yaw: options.yaw || 0,
          pitch: options.pitch || 0,
          roll: options.roll || 0,
          fragmentAxis: packet.axis,
          fragmentStrain: packet.strain,
          pixelRatio: options.pixelRatio,
          light: options.light,
          fragmentHeat: Math.max(
            (packet.contactHeat || 0) * 0.68,
            packet.fall || 0,
            1 - cool,
            0.16 * aggregation.fraction,
            (aggregation.mergerHeat || 0) * 0.75,
          ),
          comparison: true,
        });
      } else if (packet.lunar && packet.body_id) {
        if (packet.strain && target.rotate) {
          const dx = dot3(packet.axis, cameraMatrix.slice(0, 3));
          const dy = -dot3(packet.axis, cameraMatrix.slice(3, 6));
          const axial = 1 - 0.18 * packet.strain;
          const radial = 1 / Math.sqrt(axial);
          const angle = Math.atan2(dy, dx);
          target.save();
          target.translate(cx, cy);
          target.rotate(angle);
          target.scale(
            Math.hypot(
              axial * Math.hypot(dx, dy),
              radial * dot3(packet.axis, cameraMatrix.slice(6, 9)),
            ),
            radial,
          );
          target.rotate(-angle);
          target.translate(-cx, -cy);
        }
        renderer.drawLunarMineral(
          target,
          packet.body_id,
          cx,
          cy,
          size,
          Math.max(
            2200 * (packet.fall || 0),
            1580 * (packet.contactHeat || 0),
            1750 * aggregation.mergerHeat,
          ),
          (spinTime / period) * 2 * Math.PI,
        );
        if (packet.strain && target.rotate) target.restore();
      } else {
        // Stable material detail, independent of lighting: no dark hemisphere.
        const heat = 1 - cool;
        const rounding = Math.min(1, age / Math.max(1, packet.condense));
        const rock = (px, py, r, seedOffset, fill) => {
          target.fillStyle = fill;
          target.beginPath();
          for (let j = 0; j < 28; j++) {
            const a = spin + (j * Math.PI * 2) / 28;
            const edge =
              1 +
              (0.1 - 0.045 * rounding) * Math.sin((j * Math.PI * 6) / 28 + seedOffset) +
              0.045 * Math.sin((j * Math.PI * 14) / 28 + seedOffset * 3);
            const vx = px + Math.cos(a) * r * edge;
            const vy = py + Math.sin(a) * r * edge;
            if (!j) target.moveTo(vx, vy);
            else target.lineTo(vx, vy);
          }
          target.closePath();
          target.fill();
        };
        target.globalAlpha = 1;
        rock(cx, cy, size, seed, cool < 0.5 ? '#dca476' : '#c7b8a1');
        // Mineral grains and cooling islands stay inside the silhouette.
        for (let j = 0; j < 65; j++) {
          const h = (Math.sin(j * 127.1 + seed * 311.7) * 43758.5453) % 1;
          const angle = j * 2.399963 + seed;
          const dist = Math.sqrt(Math.abs(h)) * 0.82 * size;
          const px = cx + Math.cos(angle + spin) * dist;
          const py = cy + Math.sin(angle + spin) * dist;
          const grain = size * (0.025 + 0.065 * Math.abs(Math.sin(j * 13.7 + seed)));
          rock(px, py, grain, j + seed, ['#e5d5bd', '#b4a58f', '#d5c4a7', '#edc399'][j % 4]);
        }
        // Narrow bright fissures, distributed across the whole exposed material.
        if (heat > 0.08)
          for (let j = 0; j < 11; j++) {
            const a = spin + j * 2.39996;
            const dist = size * (0.15 + 0.55 * Math.abs(Math.sin(j * 7.1 + seed)));
            const px = cx + Math.cos(a) * dist;
            const py = cy + Math.sin(a) * dist;
            target.globalAlpha = heat * 0.8;
            rock(px, py, size * (0.025 + 0.045 * heat), j, '#ffe2a6');
          }
        target.globalAlpha = 1;
      }
    }
    const project = (world) =>
      [0, 1, 2].map((k) => world.reduce((sum, v, j) => sum + v * cameraMatrix[k * 3 + j], 0));
    if (aggregation.fraction >= 1) continue;
    const flow = renderer.reducedMotion ? null : lunarFlow(packet, aggregation, time);
    const previousTime = Math.max(packet.born, time - packet.period * 0.002);
    const previousPacket =
      packet.orbitTime == null
        ? packet
        : { ...packet, orbitTime: packet.orbitTime - packet.period * 0.002 };
    const previousFlow = flow && lunarFlow(previousPacket, aggregation, previousTime);
    for (let i = 0; i < DEBRIS_GRAINS; i++) {
      const grain = debrisGrain(packet, aggregation, time, i, flow);
      const q = project(grain.world);
      grain.remaining *=
        (packet.visibility ?? 1) * (packet.lunar ? ease01(age / (packet.period * 0.24)) : 1);
      if (
        q[2] >= 0 !== front ||
        grain.remaining < 0.001 ||
        (front && options.contactVisible && !options.contactVisible(q))
      )
        continue;
      const px = x + q[0] * scale;
      const py = y - q[1] * scale;
      const solid = packet.lunar ? Math.min(1.18, (packet.chunk_radius || 0.07) / 0.095) : 1;
      const size = packet.lunar
        ? Math.max(0.29, Math.min(4, scale * 0.009 * solid * grain.size))
        : Math.max(0.22, Math.min(2.2, scale * 0.004 * grain.size));
      if (
        !renderer.reducedMotion &&
        packet.lunar &&
        !packet.launch &&
        !packet.group &&
        age > packet.settle * (packet.rain || 1) * 0.65 &&
        i % 5 === 0
      ) {
        // Condensed droplets leave short incandescent trails toward the surface.
        const trail = 0.04 * scale;
        const dist = Math.max(0.1, Math.hypot(q[0], q[1]));
        target.globalAlpha = grain.remaining;
        target.strokeStyle = '#ffad62';
        target.lineWidth = Math.max(0.65, size);
        target.beginPath();
        target.moveTo(px, py);
        target.lineTo(px + (q[0] * trail) / dist, py - (q[1] * trail) / dist);
        target.stroke();
      }
      // Fine dust supplies the bulk of the stream; only rare large grains read as rocks.
      if (i % (renderer.qualityLevel > 1 ? 8 : 4) === 0 && target.drawImage && scale > 35) {
        const dust = renderer.debrisDustSprite?.(grain.heat > 0.25);
        if (dust) {
          const haze = Math.max(1.3, scale * (0.012 + 0.016 * grain.heat) * solid);
          target.globalAlpha = grain.remaining * (0.12 + 0.08 * grain.heat);
          target.drawImage(dust, px - haze, py - haze, haze * 2, haze * 2);
        }
      }
      // A short exposure along the actual path; length bounded at any zoom.
      const previous = project(
        debrisGrain(previousPacket, aggregation, previousTime, i, previousFlow).world,
      );
      const dx = (q[0] - previous[0]) * scale;
      const dy = -(q[1] - previous[1]) * scale;
      const length = Math.hypot(dx, dy);
      const factor = Math.min(1, 12 / Math.max(1, length));
      if (length > 0.7 && grain.heat > 0.08 && !renderer.reducedMotion) {
        target.globalAlpha = grain.remaining * grain.heat * 0.25;
        target.fillStyle = '#efad73';
        const nx = (-dy / length) * size * 0.45;
        const ny = (dx / length) * size * 0.45;
        target.beginPath();
        target.moveTo(px + nx, py + ny);
        target.lineTo(px - dx * factor, py - dy * factor);
        target.lineTo(px - nx, py - ny);
        target.closePath();
        target.fill();
      }
      target.globalAlpha = (0.32 + 0.43 * grain.seed) * grain.remaining * solid;
      target.fillStyle =
        grain.heat > 0.65
          ? '#f7d4a4'
          : grain.heat > 0.25
            ? '#dca574'
            : ['#c7bbaa', '#a99e8f', '#dbcebc'][i % 3];
      target.beginPath();
      if (size > 1.3) {
        for (let corner = 0; corner < 5; corner++) {
          const angle = (corner * Math.PI * 2) / 5 + grain.seed * 6;
          const edge = size * (0.65 + randomImpact(i + corner) * 0.5);
          if (corner) target.lineTo(px + Math.cos(angle) * edge, py + Math.sin(angle) * edge);
          else target.moveTo(px + Math.cos(angle) * edge, py + Math.sin(angle) * edge);
        }
        target.closePath();
      } else target.arc(px, py, size, 0, Math.PI * 2);
      target.fill();
      if (size > 1.8) {
        target.globalAlpha *= 0.7;
        target.fillStyle = '#f2e5cf';
        target.beginPath();
        target.moveTo(px - size * 0.6, py - size * 0.1);
        target.lineTo(px + size * 0.15, py - size * 0.55);
        target.lineTo(px + size * 0.4, py + size * 0.25);
        target.closePath();
        target.fill();
      }
    }
  }
  if (encounter && encounter.progress > 0.46)
    renderer.drawLunarContact(
      target,
      encounter,
      encounter.progress,
      cameraMatrix,
      x,
      y,
      scale,
      front,
    );
  target.restore();
}

export { drawDebris };
