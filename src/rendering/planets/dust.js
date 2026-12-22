/**
 * @typedef {object} DustSample
 * @property {number[]} q
 * @property {number} short
 * @property {number} opacity
 * @property {boolean} hot
 * @property {number} [angle]
 * @property {number} [long]
 * @property {number} [halo]
 * @property {{offset:number[], heat:number}} [thread]
 */
import { randomImpact, dot3, cross3 } from './vectors.js';
import { ease01, impactElapsed } from './timing.js';
import { viewMatrix, worldToSurface } from './coordinates.js';
import { visualNow } from './meteors.js';
import { giantSolidEjecta, isVisiblePoint } from './ejecta.js';
import {
  crustPose,
  crustAtlas,
  streamBand,
  armFlight,
  armSample,
  streamProfile,
  PLATE_TILE,
} from './impacts.js';
import { debrisStructure, debrisFlight, lunarFlow, lunarSpiral } from './debris.js';
import { debrisSeed } from './seeds.js';

// One small procedural sprite per material, reused for every dust parcel.
// Its opacity carries grainy, irregular density; there is no opaque fog or shadow.
function debrisDustSprite(renderer, hot) {
  const key = hot ? 'hot' : 'mineral';
  renderer.debrisSprites ??= new Map();
  if (renderer.debrisSprites.has(key)) return renderer.debrisSprites.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext?.('2d');
  if (!context?.createImageData || !context.putImageData) return null;
  const image = context.createImageData(64, 64);
  const color = hot ? [255, 168, 88] : [208, 195, 174];
  // Correlated density at three scales keeps stretched wisps from
  // looking like a row of identical feathered discs.
  const lattice = Float32Array.from({ length: 1024 }, (_, i) => randomImpact(i + (hot ? 43 : 731)));
  const cloudNoise = (u, v) => {
    const i = Math.floor(u);
    const j = Math.floor(v);
    const t = ease01(u - i);
    const s = ease01(v - j);
    const key = i + j * 31;
    const row = (k) => lattice[k & 1023] * (1 - t) + lattice[(k + 1) & 1023] * t;
    return row(key) * (1 - s) + row(key + 31) * s;
  };
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const u = (x - 31.5) / 31.5;
      const v = (y - 31.5) / 31.5;
      const r = u * u + v * v;
      const eddy = cloudNoise(u * 3, v * 3);
      const detail = cloudNoise(u * 7 + eddy * 2, v * 7 - eddy * 2);
      const cloud =
        0.24 + 0.48 * eddy + 0.47 * detail + 0.22 * cloudNoise(u * 17 - detail, v * 17 + eddy);
      const grain = 0.72 + 0.28 * randomImpact(x + y * 64 + 581);
      const alpha = Math.max(0, 1 - r) ** 2 * cloud * grain;
      const offset = (y * 64 + x) * 4;
      for (let k = 0; k < 3; k++) image.data[offset + k] = color[k];
      image.data[offset + 3] = Math.round(alpha * 255);
    }
  context.putImageData(image, 0, 0);
  renderer.debrisSprites.set(key, canvas);
  return canvas;
}
// Coordinates in this list are in projected host radii. Both Canvas passes
// share it, including the depth order where the orbital disk crosses the arm.
function impactCloud(renderer, body, options, effects, scale, frameScale) {
  const parcels = [];
  const plates = [];
  const matrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
  const project = (p) => [
    matrix[0] * p[0] + matrix[1] * p[1] + matrix[2] * p[2],
    matrix[3] * p[0] + matrix[4] * p[1] + matrix[5] * p[2],
    matrix[6] * p[0] + matrix[7] * p[1] + matrix[8] * p[2],
  ];
  if (!renderer.reducedMotion)
    for (const effect of effects) {
      const seconds = impactElapsed(effect, options.now ?? visualNow()) / 1000;
      if (
        !effect.armPaths?.length ||
        seconds <= 0 ||
        seconds >= 14 ||
        !giantSolidEjecta(effect, renderer.impactMaterial(body, effect.point, effect.event))
      )
        continue;
      const spin = options.rotationTime ?? renderer.rotationTime(body, options.time || 0);
      const rows = [0, 3, 6].map((i) => worldToSurface(body, matrix.slice(i, i + 3), spin));
      const view = (p) => rows.map((row) => dot3(row, p));
      const volume =
        renderer.available && effect === effects.at(-1) && options.giantVapor !== false;
      renderer.drawImpactArm(
        effect,
        seconds,
        scale,
        frameScale,
        options.center || [0, 0],
        view,
        volume,
        parcels,
        plates,
      );
    }
  if (body.impact_disk?.length && scale >= 12)
    renderer.orbitalDust(body, options.debrisTime ?? options.time ?? 0, scale, project, parcels);
  parcels.sort((a, b) => a.q[2] - b.q[2]);
  return { parcels, plates };
}
function drawImpactArm(
  renderer,
  effect,
  seconds,
  scale,
  frameScale,
  center,
  project,
  volume,
  parcels,
  plates,
) {
  const inHostFrame = (q) => q.map((v, k) => v * frameScale + (center[k] || 0) * (1 - frameScale));
  const strength =
    ease01((effect.obliquity - 0.02) / 0.32) *
    ease01(seconds / 1.1) *
    (1 - ease01((seconds - 9) / 5));
  const across = cross3(effect.point, effect.tangent);
  const count = renderer.qualityLevel > 1 ? 48 : 96;
  const age = ease01((seconds - 1) / 5);
  for (const path of effect.armPaths) {
    if (path.plate) {
      const pose = crustPose(path, seconds, effect.contactScale);
      if (pose) {
        const atlas = crustAtlas(effect);
        const axis = project(pose.axis);
        const face = project(pose.cross);
        const edge = project(pose.thickness);
        const q = project(pose.position);
        // The support of the elliptical cross-section retains the thickness of
        // a slab seen edge-on. Both renderers use this same projected basis.
        const f = axis[0] * face[1] - axis[1] * face[0];
        const e = axis[0] * edge[1] - axis[1] * edge[0];
        const width = Math.hypot(f, e) || 1;
        const cross = face.map((v, k) => (v * f + edge[k] * e) / width);
        const piece = { ...pose, axis, cross, q, atlas, frameScale };
        if (volume && pose.handoff < 1) plates.push(piece);
        const opacity = (volume ? pose.handoff : 1) * (1 - ease01((seconds - 10) / 4));
        if (opacity > 0) parcels.push({ q: inHostFrame(q), piece, opacity });
      }
    }
    if (!strength) continue;
    let previous;
    for (let i = 0; i < count; i++) {
      const rank = i / count;
      const band = streamBand(path.profile, rank);
      const lag = seconds - 0.12 - rank * 6.2;
      const flight = armFlight(lag, band.lead);
      const sample = armSample(path, flight);
      if (!sample) continue;
      const seed = randomImpact(path.seed + Math.round(rank * 96));
      const spread = ease01(flight / 3) * (0.035 + 0.08 * effect.contactScale);
      const rough = spread * 0.48 * Math.sin(rank * 19 + path.seed);
      const side = spread * (0.37 * Math.sin(rank * 29 + path.seed) + 0.26 * (seed - 0.5));
      const q = inHostFrame(
        project(sample.position.map((v, k) => v * (1 + rough) + across[k] * side)),
      );
      if (Math.hypot(...q) < frameScale * 0.99) continue;
      const tangent = project(sample.tangent);
      const sky = Math.hypot(tangent[0], tangent[1]);
      const follows = path.plate ? rank - path.plate.rank : 1;
      const wake = follows >= 0 && follows < 0.12 ? 1 - ease01(follows / 0.12) : 0;
      const width =
        (0.045 + 0.115 * effect.contactScale) *
        frameScale *
        (0.9 + 0.15 * seed) *
        (1 - 0.56 * wake);
      const shear = age * band.gap;
      const short = Math.max(0.65 / scale, width * (1 - 0.61 * shear));
      const long = short + sky * width * (1.15 + 1.7 * shear + 0.8 * wake);
      const opening = path.plate ? 0.12 + 0.88 * ease01(Math.abs(follows) / 0.041) : 1;
      const density = ((1 - age) * 0.77 + age * band.density) * opening;
      const opacity =
        strength *
        ease01(flight / 0.26) *
        (1 - ease01((rank - 0.88) / 0.12)) *
        density *
        (path.kind === 'orbit'
          ? 0.9
          : path.kind === 'inner'
            ? 0.55
            : path.kind === 'escape'
              ? 0.32
              : 0.6);
      // Stretch each wisp across the projected sample spacing. Keep real
      // gaps between streams and cool the grains at slightly different times.
      const item = {
        q,
        angle: Math.atan2(-tangent[1], tangent[0]),
        short,
        long,
        opacity,
        hot: flight < 1.15 + seed * 0.95,
      };
      if (previous && previous.i === i - 1) {
        const dx = q[0] - previous.item.q[0];
        const dy = q[1] - previous.item.q[1];
        const span = Math.min(width * 5, Math.hypot(dx, dy) * 1.35);
        for (const w of [previous.item, item])
          if (span > w.long) {
            w.long = span;
            w.angle = Math.atan2(-dy, dx);
          }
      }
      previous = { i, item };
      parcels.push(item);
      // A diffuse wake surrounds a much thinner stream of suspended melt.
      item.halo = short * 2.45;
      // Incandescent striae peel away from the vapor. Both transverse
      // displacements are in the collision frame before projection.
      const roll = rank * 32 + path.seed + flight * 1.6;
      const swirl = project(
        sample.position.map((v, k) => v * 0.53 * Math.cos(roll) + across[k] * Math.sin(roll)),
      );
      item.thread = {
        offset: swirl.map((v) => v * short * 0.81),
        heat: (0.42 + 0.58 * seed) * Math.exp(-flight * 0.29),
      };
      // Chunks are carried by the same parcels as the hot wake. Sample
      // persistent ranks so the largest pieces survive changes in detail.
      const rankId = Math.round(rank * 96);
      const stone = randomImpact(path.seed + rankId + 251);
      if (stone > 0.39 && rankId % 2 === 0 && opening > 0.5) {
        item.chip = width * (0.13 + 0.45 * stone ** 4);
        item.spin = stone * 12 + flight * (0.3 + seed) * (rankId % 4 ? 1 : -1);
      }
      item.short *= 0.64 + 0.33 * seed;
    }
  }
}
function orbitalDust(renderer, body, time, scale, project, parcels) {
  const samples = renderer.qualityLevel > 1 ? 20 : renderer.qualityLevel > 0 ? 30 : 44;
  const strands = renderer.qualityLevel > 1 ? 3 : 5;
  for (const packet of body.impact_disk) {
    const age = Math.max(0, time - packet.born);
    const a = debrisStructure(packet, body.impact_disk, time);
    const heat = Math.exp(-age / packet.settle);
    const remaining = 1 - a.fraction;
    const birth = 1 - Math.exp(-age / (packet.period * 0.025));
    if (remaining < 0.01 || birth < 0.01) continue;
    const turns = age / packet.period;
    const spread = 1 - Math.exp(-turns);
    const dispersion = packet.obliquity == null ? 1 : 0.2 + 0.8 * (1 - Math.exp(-turns / 0.6));
    const length =
      (packet.lunar ? 0.38 + 2.18 * Math.sqrt(spread) : 0.08 + 1.9 * spread) * remaining;
    const normal = cross3(packet.u, packet.v);
    const seed = packet.mean + (packet.born / packet.period) * 2 * Math.PI;
    const delta = Math.atan2(Math.sin(a.mean - packet.mean), Math.cos(a.mean - packet.mean));
    const collected = { ...packet, mean: packet.mean + delta * a.fraction };
    const profile = streamProfile(debrisSeed(packet));
    // Diffusion redistributes a finite amount of material. Do not brighten
    // every sample as the same packet spreads over a larger area.
    const cloud = packet.lunar ? heat * ease01(turns / 1.35) * remaining * 0.36 : 0;
    const column = packet.lunar
      ? Math.min(1.3, (packet.chunk_radius || 0.07) / 0.095) * ease01(turns / 0.32)
      : 1;
    const shear = 1 - Math.exp(-turns * 0.7);
    for (let strand = 0; strand < strands; strand++) {
      const lane = strand / (strands - 1) - 0.5;
      /** @type {DustSample[]} */
      const line = [];
      for (let j = 0; j <= samples; j++) {
        const rank = j / samples;
        const t = rank - 0.5;
        const band = streamBand(profile, rank);
        const offset = t * length;
        const laneDrift = packet.lunar ? -lane * 2.8 * shear * remaining : 0;
        const world = debrisFlight(
          collected,
          time,
          offset + laneDrift - 0.32 * spread * band.lead * remaining,
        );
        const wave = Math.sin(offset * 4 + seed * 2.3);
        const radial =
          (lane * (packet.group ? 0.12 : 0.2) * remaining + wave * 0.014) * birth +
          cloud * (lane * 0.28 + t * 0.32);
        const height =
          (Math.sin(offset * 7 + seed + strand) * 0.014 + lane * 0.034) * birth * remaining +
          cloud * (lane * 0.55 + Math.sin(offset * 3 + seed) * 0.12);
        const p = world.map((v, k) => v * (1 + radial) + normal[k] * height);
        const density =
          (0.25 + 0.75 * band.density) *
          (1 - 0.9 * band.gap * spread) *
          Math.sin((Math.PI * (j + 0.5)) / (samples + 1));
        const width =
          (0.05 + ((packet.a * length) / samples) * 0.6) *
          (1 + 0.22 * wave) *
          (packet.lunar ? 1 + 0.85 * Math.exp(-turns * 3) : 1);
        const opacity = packet.lunar
          ? 0.17 * column * birth * remaining * density * (0.8 + 0.2 * dispersion) * (5 / strands)
          : (packet.group ? 0.1 : 0.14) *
            dispersion *
            birth *
            remaining *
            density *
            (44 / samples) *
            (5 / strands);
        line.push({
          q: project(p),
          short: width * (1 - 0.48 * shear * band.gap),
          opacity,
          hot: heat > 0.12 + 0.29 * randomImpact(j + strand * 97 + seed),
        });
      }
      // Adjacent samples already include the curvature and thickness of this lane.
      // Their 3-D separation bounds the length, even when the flow points at us.
      for (let j = 0; j <= samples; j++) {
        const item = line[j];
        const prev = line[Math.max(0, j - 1)].q;
        const next = line[Math.min(samples, j + 1)].q;
        const dx = next[0] - prev[0];
        const dy = next[1] - prev[1];
        const dz = next[2] - prev[2];
        const sky = Math.hypot(dx, dy);
        item.angle = Math.atan2(-dy, dx);
        item.long =
          item.short + Math.min(sky, (item.short * 1.8 * sky) / (Math.hypot(sky, dz) || 1));
        if (packet.lunar) {
          const area = item.long * item.short;
          item.opacity *= (packet.visibility ?? 1) * Math.min(1.7, (0.014 * (44 / samples)) / area);
          // In the inner torus a thin luminous midplane remains beneath the
          // spreading vapor. Differential rotation winds the hot knots into arcs.
          if (!packet.group && strand === Math.floor(strands / 2) && turns > 0.18) {
            const phase =
              seed + (j / samples) * 9 + ((packet.orbitTime ?? time) * 2) / packet.period;
            const crest = 0.5 + 0.5 * Math.sin(phase + 0.75 * Math.sin(phase * 2.1));
            item.halo = item.short * (2.5 + crest);
            item.thread = { offset: [0, 0, 0], heat: (0.45 + 1.3 * crest ** 2) * heat };
            item.opacity *= 1 + 1.75 * heat * ease01((turns - 0.18) / 0.7);
          }
        }
        parcels.push(item);
      }
    }
    const flow = !renderer.reducedMotion && lunarFlow(packet, a, time);
    if (flow) {
      const count = samples * 2;
      for (let arm = 0; arm < 2; arm++) {
        let prev = project(lunarSpiral(packet, flow, arm, 0));
        for (let j = 1; j <= count; j++) {
          const t = j / count;
          const next = project(lunarSpiral(packet, flow, arm, t));
          const dx = next[0] - prev[0];
          const dy = next[1] - prev[1];
          const ripple = Math.sin(t * 24 + flow.phase * 1.5 + arm);
          const width = Math.max(
            0.8 / scale,
            flow.span * (0.035 + 0.093 * t) * (0.95 + 0.24 * ripple),
          );
          const fleck = randomImpact(j + arm * 131 + Math.floor(seed * 13));
          const density = flow.strength * (1 - t * t) * (0.76 + 0.22 * ripple) * (arm ? 0.72 : 1);
          // A train of knots falls inward along each arm. A thin stream
          // curls around the main strand and gets hotter near the seed.
          const pulse = 0.5 + 0.5 * Math.cos(26 * t + flow.phase * 3 + arm * 2.2);
          const filament = project(
            lunarSpiral(packet, flow, arm, t, 0.14 * Math.sin(13 * t + flow.phase + arm)),
          );
          const thread = {
            offset: filament.map((v, k) => v - next[k]),
            heat: (1 - t) * (0.35 + 0.85 * pulse ** 3),
          };
          parcels.push({
            q: next.map((x, k) => (x + prev[k]) * 0.5),
            angle: Math.atan2(-dy, dx),
            thread,
            long: width + Math.hypot(dx, dy),
            short: width,
            halo: width * 2.75,
            opacity: density * (0.55 + 0.6 * fleck),
            hot: t < 0.52 + 0.22 * fleck + 0.15 * ripple,
            vortex: true,
          });
          prev = next;
        }
      }
    }
    if (!packet.lunar && packet.group && a.radius > 0.001 && a.fraction > 0.06) {
      const center = debrisFlight({ ...packet, mean: a.mean }, time);
      const clock = (packet.orbitTime ?? time) / packet.period;
      const reach = Math.max(a.radius * 1.5, packet.a * 0.23 * remaining);
      const envelope = ease01(a.fraction / 0.2) * remaining;
      for (let arm = 0; arm < 2; arm++)
        for (let j = 0; j < samples; j++) {
          const t = (j + 0.5) / samples;
          const angle = seed + arm * Math.PI + clock * 1.7 + t * 5.8;
          const r = a.radius * 0.85 + reach * t * t;
          const vertical = Math.sin(angle * 1.4) * reach * 0.1 * t;
          const q = project(
            center.map(
              (v, k) =>
                v +
                r * (packet.u[k] * Math.cos(angle) + packet.v[k] * Math.sin(angle)) +
                normal[k] * vertical,
            ),
          );
          const size = Math.max(1 / scale, reach * (0.035 + 0.09 * t));
          parcels.push({
            q,
            long: size,
            short: size,
            angle: 0,
            opacity: 0.18 * envelope * Math.sin(Math.PI * t) * (44 / samples),
            hot: a.mergerHeat > 0.1,
          });
        }
    }
  }
}
function drawDebrisStreams(renderer, context, body, x, y, scale, options, front, cloud) {
  if (!context.drawImage || !scale) return;
  cloud ??= renderer.impactCloud(body, options, [], scale);
  if (!cloud.parcels.length) return;
  const warm = renderer.debrisDustSprite(true);
  const mineral = renderer.debrisDustSprite(false);
  context.save();
  for (const item of cloud.parcels) {
    const { q, piece, opacity } = item;
    if (q[2] >= 0 !== front || opacity <= 0.001) continue;
    if (front && !(options.contactVisible || isVisiblePoint)(q)) continue;
    const px = x + q[0] * scale;
    const py = y - q[1] * scale;
    context.save();
    context.globalAlpha = Math.min(1, opacity);
    if (piece) {
      const { axis, cross, slot, frameScale, atlas } = piece;
      const r = frameScale * scale;
      context.transform(axis[0] * r, -axis[1] * r, cross[0] * r, -cross[1] * r, px, py);
      context.drawImage(atlas.canvas, slot * PLATE_TILE, 0, PLATE_TILE, PLATE_TILE, -1, -1, 2, 2);
    } else if (warm && mineral) {
      const l = item.long * scale;
      const h = item.short * scale;
      context.translate(px, py);
      context.rotate(item.angle);
      context.drawImage(item.hot ? warm : mineral, -l, -h, 2 * l, 2 * h);
      if (item.halo) {
        const width = item.halo * scale;
        context.globalAlpha *= 0.22;
        context.drawImage(item.hot ? warm : mineral, -l, -width, 2 * l, 2 * width);
      }
      if (item.thread && h > 1.2 && renderer.qualityLevel < 2) {
        const { heat, offset } = item.thread;
        const along = scale * (offset[0] * Math.cos(item.angle) - offset[1] * Math.sin(item.angle));
        const cross =
          -scale * (offset[0] * Math.sin(item.angle) + offset[1] * Math.cos(item.angle));
        context.save();
        context.globalCompositeOperation = 'lighter';
        context.globalAlpha = Math.min(0.8, opacity * heat * 0.92);
        context.drawImage(warm, along - l, cross - h * 0.32, 2 * l, h * 0.64);
        context.globalAlpha *= 0.55;
        context.drawImage(mineral, along - l * 0.7, cross - h * 0.13, l * 1.4, h * 0.26);
        context.restore();
      }
      if (item.chip && item.chip * scale > 0.48) {
        const r = item.chip * scale;
        context.globalAlpha = Math.min(1, opacity * 1.7);
        context.rotate(item.spin);
        context.fillStyle = item.hot ? '#ffbf6c' : '#c29576';
        context.beginPath();
        context.moveTo(-r, -r * 0.22);
        context.lineTo(-0.28 * r, -0.67 * r);
        context.lineTo(0.67 * r, -0.41 * r);
        context.lineTo(r, 0.16 * r);
        context.lineTo(0.12 * r, 0.64 * r);
        context.lineTo(-0.79 * r, 0.37 * r);
        context.fill();
        context.fillStyle = item.hot ? '#fff1b8' : '#efb477';
        context.beginPath();
        context.moveTo(-r, -r * 0.22);
        context.lineTo(-0.28 * r, -0.67 * r);
        context.lineTo(0.6 * r, -0.38 * r);
        context.fill();
      }
    }
    context.restore();
  }
  context.restore();
}

export { debrisDustSprite, impactCloud, drawImpactArm, orbitalDust, drawDebrisStreams };
