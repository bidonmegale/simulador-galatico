import { getCollisions } from '../../infrastructure/browser/services.js';
import { debrisSeed } from './seeds.js';
import { randomImpact, cross3, unit3 } from './vectors.js';
import { ease01 } from './timing.js';

// Continuous ejecta flight in host-radius units and simulation days.
// The damped correction matches launch position/velocity and converges to the
// existing Kepler ring; cooling never controls translation.
function debrisFlight(packet, time, offset = 0) {
  if (packet.launch)
    return getCollisions()
      .diskMotion(packet, time, offset)
      .position.map((x) => x * (packet.radius_scale || 1));
  const age = Math.max(0, time - packet.born);
  const meanMotion = (2 * Math.PI) / packet.period;
  const seed = packet.mean + meanMotion * packet.born;
  const phase = seed + offset;
  const dampingTime = packet.period * 0.12;
  const decay = Math.exp(-age / dampingTime);
  const normal = [
    packet.u[1] * packet.v[2] - packet.u[2] * packet.v[1],
    packet.u[2] * packet.v[0] - packet.u[0] * packet.v[2],
    packet.u[0] * packet.v[1] - packet.u[1] * packet.v[0],
  ];
  const circular = meanMotion * packet.a;
  const escape = circular * Math.sqrt(2 * packet.a);
  const radial = escape * (0.3 + 0.13 * Math.sin(seed * 4.7 + offset * 3));
  const tangent = escape * (0.55 + 0.12 * Math.cos(seed * 2.1 + offset));
  return packet.u.map((u, k) => {
    const v = packet.v[k];
    const z = normal[k];
    const start = u;
    const initial = packet.a * (u * Math.cos(phase) + v * Math.sin(phase));
    const initialVelocity = circular * (-u * Math.sin(phase) + v * Math.cos(phase));
    const bias = packet.obliquity ?? 1;
    const lateral = v * (bias + (1 - bias) * Math.cos(phase)) + z * (1 - bias) * Math.sin(phase);
    const launchVelocity =
      u * radial + lateral * tangent + z * escape * 0.12 * Math.sin(seed * 3.1 + offset * 5);
    const correction = start - initial;
    const orbit =
      packet.a *
      (u *
        Math.cos(
          phase + meanMotion * (packet.orbitTime == null ? age : packet.orbitTime - packet.born),
        ) +
        v *
          Math.sin(
            phase + meanMotion * (packet.orbitTime == null ? age : packet.orbitTime - packet.born),
          ));
    return (
      orbit +
      (correction + (launchVelocity - initialVelocity + correction / dampingTime) * age) * decay
    );
  });
}

// Representative droplets from a cooling inner packet. Age fixes which
// fractions have condensed. The display clock can slow their orbital sweep
// independently, but the last drop always lands before the packet is consumed.
function magmaDrop(packet, time, index) {
  if (!packet.lunar || packet.group || !packet.launch) return null;
  const duration = getCollisions().rainDuration(packet);
  const seed = debrisSeed(packet) + index * 67;
  const arrival = 0.55 + 0.43 * randomImpact(seed + 1);
  const span = 0.09 + 0.13 * randomImpact(seed + 2);
  const t = 1 + ((time - packet.born) / duration - arrival) / span;
  if (t <= 0 || t >= 1.12) return null;
  const offset = (randomImpact(seed + 3) - 0.5) * 3.5;
  const normal = cross3(packet.u, packet.v);
  const inclination = (randomImpact(seed + 4) - 0.5) * 0.34;
  const path = (f) => {
    const point = debrisFlight(packet, time, offset + f * (0.32 + 0.36 * f));
    const radius = Math.max(1, Math.hypot(...point));
    const distance = 1 + (radius - 1) * (1 - f * f);
    const direction = unit3(point.map((v, k) => v + normal[k] * inclination * (1 - f)));
    return direction.map((v) => v * distance);
  };
  return {
    position: path(Math.min(t, 1)),
    trail: path(Math.max(0, t - 0.12)),
    heat: ease01(t / 0.22) * (1 - ease01((t - 0.89) / 0.23)),
    flash: ease01((t - 0.955) / 0.055) * (1 - ease01((t - 1.01) / 0.11)),
    size: 0.32 + randomImpact(seed + 5) ** 3,
    progress: t,
  };
}

// A deterministic Voronoi partition of the projectile image. Irregular plates
// meet exactly before separation, avoiding repeated triangular wheel spokes.
const PROJECTILE_CELLS = Array.from({ length: 12 }, (_, i) => {
  const angle = i * 2.399963 + 0.27;
  const r = Math.sqrt((i + 0.5) / 12) * 0.88;
  return [Math.cos(angle) * r, Math.sin(angle) * r];
}).map((point, index, seeds) => {
  let polygon = [
    [-1.1, -1.1],
    [1.1, -1.1],
    [1.1, 1.1],
    [-1.1, 1.1],
  ];
  for (const [other, q] of seeds.entries()) {
    if (other === index) continue;
    const normal = [q[0] - point[0], q[1] - point[1]];
    const bound = (q[0] ** 2 + q[1] ** 2 - point[0] ** 2 - point[1] ** 2) / 2;
    const output = [];
    const distance = (p) => p[0] * normal[0] + p[1] * normal[1] - bound;
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i];
      const b = polygon[(i + 1) % polygon.length];
      const da = distance(a);
      const db = distance(b);
      if (da <= 0) output.push(a);
      if (da <= 0 !== db <= 0) {
        const t = da / (da - db);
        output.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    polygon = output;
  }
  return polygon;
});

// Presentation-only fragments of the destroyed projectile. Deterministic in
// seconds, bounded, and tied to the real contact frame; no extra physical mass.
function giantShard(normal, tangent, ratio, seconds, index, obliquity = 1) {
  const across = unit3(cross3(normal, tangent));
  const seed = randomImpact(index + 400);
  const angle = ((index + 0.5) / 12) * Math.PI * 2;
  const t = Math.max(0, seconds);
  const fade = 1 - ease01((t - 0.3) / 2.2);
  const drift = (0.12 + seed * 0.5) * t;
  const position = normal.map(
    (v, k) =>
      v * (1 + ratio - ratio * t * 0.75) +
      ratio *
        (tangent[k] * (Math.cos(angle) * drift + t * 0.5 * obliquity) +
          across[k] * Math.sin(angle) * drift),
  );
  return {
    position,
    fade,
    spin: (seed - 0.5) * t * 0.7,
    angle,
    seed,
    polygon: PROJECTILE_CELLS[index % 12],
  };
}

function debrisAccretion(packet, disk, time) {
  const members = packet.group
    ? disk.filter((p) => p.batch === packet.batch && p.group === packet.group)
    : [packet];
  const progress = packet.group
    ? Math.max(0, Math.min(1, (time - packet.born) / packet.condense))
    : 0;
  const t = Math.max(0, Math.min(1, (progress - 0.15) / 0.85));
  const fraction = t * t * (3 - 2 * t);
  return {
    leader: members[0],
    fraction,
    radius: Math.cbrt(
      members.reduce((sum, p) => sum + (p.chunk_radius || 0.07) ** 3, 0) * fraction,
    ),
  };
}

// Hierarchical aggregation: eight seeds gather into four, two, then one.
// All stages are derived from saved simulation time; no frame-dependent state.
/** @returns {ReturnType<typeof debrisAccretion> & {mean:number,mergerHeat?:number,mergerWave?:number}} */
function debrisStructure(packet, disk, time) {
  const base = debrisAccretion(packet, disk, time);
  if (packet.lunar) {
    const cooling = (time - packet.born) / packet.settle;
    const fraction = packet.group ? ease01((cooling - 0.24) / 1.76) : 0;
    return {
      ...base,
      mean: packet.mean,
      fraction,
      radius: (packet.chunk_radius || 0) * Math.cbrt(fraction),
      mergerHeat: 0,
      mergerWave: 0,
    };
  }
  if (!packet.group) return { ...base, radius: 0, mean: packet.mean };
  const members = disk.filter((p) => p.batch === packet.batch && p.group === packet.group);
  const index = members.indexOf(packet);
  const progress = Math.max(0, Math.min(1, (time - packet.born) / packet.condense));
  let volume = (packet.chunk_radius || 0.07) ** 3;
  let mean = packet.mean;
  let mergerHeat = 0;
  let mergerWave = 0;
  const levels = Math.ceil(Math.log2(members.length));
  for (let level = 0; level < levels; level++) {
    const width = 2 ** level;
    const start = 0.3 + (level * 0.7) / Math.max(1, levels);
    const end = 0.3 + ((level + 1) * 0.7) / Math.max(1, levels);
    const block = Math.floor(index / (width * 2)) * width * 2;
    const receiver = members[block];
    const variation = 0.5 + 0.5 * Math.sin(block * 12.7 + packet.group * 4.3);
    const from = start + (end - start) * 0.16 * variation;
    const to = end - (end - start) * 0.08 * (1 - variation);
    const t = Math.max(0, Math.min(1, (progress - from) / (to - from)));
    const merge = ease01(t / 0.72);
    const transfer = ease01((t - 0.65) / 0.35);
    if (index === block || index === block + width) {
      const heat = Math.sin(Math.PI * transfer) * 0.7;
      if (heat > mergerHeat) {
        mergerHeat = heat;
        mergerWave = transfer;
      }
    }
    if (index === block) {
      const incoming = members
        .slice(block + width, block + width * 2)
        .reduce((sum, p) => sum + (p.chunk_radius || 0.07) ** 3, 0);
      volume += incoming * transfer;
    } else if (index >= block + width) {
      const delta = Math.atan2(Math.sin(receiver.mean - mean), Math.cos(receiver.mean - mean));
      mean += delta * merge;
      if (index === block + width) volume *= 1 - transfer;
    }
  }
  return {
    ...base,
    mean,
    mergerHeat,
    mergerWave,
    radius: Math.cbrt(Math.max(0, volume) * base.fraction),
  };
}

// Three condensations share the solid volume of each exterior packet. Their
// along-track separation closes as the surrounding grains settle onto them.
const condensationShares = [0.55, 0.29, 0.16];
const condensationAngles = [0, 0.3, -0.44];
function condensationOffset(index, fraction) {
  const end = index === 1 ? 0.76 : 1;
  return condensationAngles[index] * (1 - ease01((fraction - 0.3) / (end - 0.3)));
}

// Dust and solid grains sample the same rotating, inclined feeding arms.
// Use elapsed time relative to the impact so a late calendar date has no effect.
function lunarFlow(packet, a, time) {
  const f = a.fraction;
  if (!packet.lunar || !packet.group || f <= 0 || f >= 1) return null;
  const seed = packet.mean + (2 * Math.PI * packet.born) / packet.period;
  const key = debrisSeed(packet);
  const spin = randomImpact(key + 42);
  const spread = randomImpact(key + 14);
  const phase =
    seed +
    spin * 6.28 +
    (((packet.orbitTime ?? time) - packet.born) / packet.period) * (1.8 + spin) +
    f * (4 + spin * 3);
  const feed =
    ease01((f - 0.14 * spin) / (0.15 + 0.24 * spread)) * ease01((1 - f) / (0.22 + 0.24 * spin));
  return {
    center: debrisFlight(packet, time),
    normal: cross3(packet.u, packet.v),
    phase,
    strength: feed * (0.48 + 0.52 * spread),
    pitch: 3.4 + 2.4 * spin,
    inner: a.radius * 0.91,
    span: packet.a * (packet.radius_scale || 1) * (0.29 - 0.17 * f) * (0.55 + 0.56 * spread),
  };
}
function lunarSpiral(packet, flow, arm, t, scatter = 0) {
  const { center, normal, phase, inner, span } = flow;
  const theta =
    phase +
    arm * (2.68 + 0.32 * Math.sin(phase * 0.4)) -
    flow.pitch * Math.log1p(2.8 * t) +
    0.22 * Math.sin(8 * t + phase * 0.4) +
    scatter;
  const r = inner + span * t * (1 + 0.09 * Math.sin(3 * theta + phase));
  const u = r * Math.cos(theta);
  const v = r * Math.sin(theta);
  const z =
    r *
    (0.13 * Math.sin(theta + phase * 0.2) + 0.08 * Math.sin(2 * theta + 5 * t) + scatter * 0.28);
  return center.map((x, k) => x + packet.u[k] * u + packet.v[k] * v + normal[k] * z);
}
const DEBRIS_GRAINS = 72;
function debrisGrain(
  packet,
  aggregation,
  time,
  index,
  flow = lunarFlow(packet, aggregation, time),
) {
  const age = Math.max(0, time - packet.born);
  const remaining = 1 - aggregation.fraction;
  const seed = packet.mean + (2 * Math.PI * packet.born) / packet.period;
  const random = (n) => {
    const v = Math.sin(index * 127.1 + seed * 311.7 + n * 74.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const spread = random(1) * 2 - 1;
  const delta = Math.atan2(
    Math.sin(aggregation.mean - packet.mean),
    Math.cos(aggregation.mean - packet.mean),
  );
  const collected = { ...packet, mean: packet.mean + delta * aggregation.fraction };
  // Differential spreading of a plume into a broad orbital stream.
  const turns = age / packet.period;
  const shear = -spread * 2.8 * (1 - Math.exp(-turns * 0.7));
  const launchSpread =
    packet.obliquity == null
      ? 0
      : spread * (1.1 - 0.6 * packet.obliquity) * Math.exp(-age / (packet.period * 0.16));
  const knot =
    packet.lunar && packet.group
      ? condensationOffset(index % 3, aggregation.fraction) * aggregation.fraction
      : 0;
  const world = debrisFlight(
    collected,
    time,
    knot + ((index / DEBRIS_GRAINS - 0.5) * 0.8 + launchSpread + shear) * remaining,
  );
  const emerge = ease01(age / (packet.period * 0.12));
  // Late dust follows narrowing, three-dimensional feeding spirals around each seed.
  if (!packet.lunar && aggregation.fraction > 0.05 && packet.group) {
    const nucleus = debrisFlight({ ...packet, mean: aggregation.mean }, time);
    const gather = ease01((aggregation.fraction - 0.05) / 0.95);
    const angle = seed + index * 2.39996 + ((packet.orbitTime ?? time) / packet.period) * 6;
    const reach = packet.a * 0.24 * (1 - gather) * Math.sqrt(random(7));
    for (let k = 0; k < 3; k++)
      world[k] =
        world[k] * (1 - gather) +
        (nucleus[k] + reach * (packet.u[k] * Math.cos(angle) + packet.v[k] * Math.sin(angle))) *
          gather;
  }
  const normal = [
    packet.u[1] * packet.v[2] - packet.u[2] * packet.v[1],
    packet.u[2] * packet.v[0] - packet.u[0] * packet.v[2],
    packet.u[0] * packet.v[1] - packet.u[1] * packet.v[0],
  ];
  const vertical =
    (random(3) * 2 - 1) *
    (0.035 + (packet.lunar ? 0.12 : 0.25) * Math.exp(-age / (packet.period * 2)));
  const radial =
    spread * 0.065 +
    Math.sin(
      (((packet.orbitTime ?? time) - packet.born) / packet.period) * 2 * Math.PI + seed + index,
    ) *
      0.025;
  for (let k = 0; k < 3; k++)
    world[k] += emerge * remaining * (world[k] * radial + normal[k] * vertical);
  let heat = Math.exp(-age / (packet.settle * (0.22 + random(4) * 0.75)));
  if (flow && index % 4 !== 3) {
    // Each stream drains inward. Hide the wrap between landing and re-entry.
    const t = (random(8) + 2 - 1.65 * aggregation.fraction) % 1;
    const point = lunarSpiral(packet, flow, index % 2, t, (random(9) - 0.5) * 0.39);
    const capture = ease01(aggregation.fraction / 0.28);
    for (let k = 0; k < 3; k++) world[k] += (point[k] - world[k]) * capture;
    heat += capture * (1 - heat) * (1 - t) * 0.9;
    return {
      world,
      remaining: remaining * (1 - capture + capture * ease01(t / 0.1) * ease01((1 - t) / 0.1)),
      heat,
      size: 0.18 + 2.3 * random(5) ** 6,
      seed: random(6),
    };
  }
  return { world, remaining, heat, size: 0.18 + 2.3 * random(5) ** 6, seed: random(6) };
}
// A calendar jump delivers the final catalogue and all conjunctions together.
// Retain only the previous debris packets, never a second copy of the system.

export {
  debrisFlight,
  debrisStructure,
  condensationShares,
  condensationOffset,
  condensationAngles,
  lunarFlow,
  DEBRIS_GRAINS,
  debrisGrain,
  lunarSpiral,
  magmaDrop,
  giantShard,
  debrisAccretion,
};
