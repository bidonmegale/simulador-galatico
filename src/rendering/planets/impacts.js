import {
  KM_PER_AU,
  GRAVITATIONAL_CONSTANT_SI,
  SOLAR_MASS_KG,
  EARTH_RADIUS_KM,
  G,
} from '../../core/physics/units.js';
import { driftConic } from '../../core/physics/conics.js';
import { getCollisions } from '../../infrastructure/browser/services.js';
import { unit3, dot3, impactBasis, randomImpact, cross3 } from './vectors.js';
import { ease01, IMPACT_DURATION } from './timing.js';
import { worldToSurface } from './coordinates.js';
import { surfaceClimate } from './climate.js';
import { debrisSeed } from './seeds.js';
import { debrisFlight } from './debris.js';

function shockCloudSample(point, source, age, scale, power, air = 1, material = 0) {
  const original = unit3(point);
  const normal = unit3(source);
  const empty = { point: original, compression: 0, clearing: 0, displacement: 0 };
  if (power <= 0 || age < 0 || air < 0.01 || material > 2.5) return empty;
  const cosine = Math.max(-1, Math.min(1, dot3(original, normal)));
  const angle = Math.acos(cosine);
  const front = scale * (1 + 5 * Math.sqrt(age + 0.001));
  const width = Math.max(0.008, scale * 0.8);
  const smooth = (a, b, x) => ease01((x - a) / (b - a));
  const envelope =
    (1 - Math.exp(-age * 4)) *
    Math.exp(-age * 0.12) *
    (1 - smooth(11, 18, age)) *
    Math.min(1, power) *
    air;
  const compression = Math.exp(-(((angle - front) / width) ** 2)) * envelope;
  const wake = (1 - smooth(front - width, front + width, angle)) * envelope;
  const clearing = (1 - smooth(front * 0.55, front + width, angle)) * wake * 0.94;
  const displacement = scale * (2.8 * compression + 1.15 * wake);
  const back = Math.max(0, angle - displacement);
  const tangent = original.map((v, k) => v - normal[k] * cosine);
  const length = Math.hypot(...tangent);
  return {
    point:
      length < 0.00001
        ? original
        : unit3(normal.map((v, k) => v * Math.cos(back) + (tangent[k] / length) * Math.sin(back))),
    compression,
    clearing,
    displacement,
  };
}

function impactEnvelope(body, event) {
  const giant =
    (event.ejected_mass_solar || 0) > 0 ||
    (event.impactor_radius_km || 0) / Math.max(1, body.radius) >= 0.08;
  const energy = Math.max(0, event.energy_j || 0);
  const relativeSize = EARTH_RADIUS_KM / Math.max(1, body.radius);
  const power = Math.max(0.15, Math.min(1.5, Math.pow(Math.max(1, energy) / 1e25, 0.12)));
  const crater = (event.crater_km || 0) / (2 * Math.max(1, body.radius));
  const flash = 0.015 * Math.pow(Math.max(1, energy) / 1e25, 0.18) * Math.pow(relativeSize, 0.65);
  const scale = Math.max(0.004, Math.min(0.24, Math.max(crater * 0.85, flash)));
  const duration = Math.min(IMPACT_DURATION, 10000 + 4000 * Math.log10(1 + energy / 1e22));
  const gravity =
    (GRAVITATIONAL_CONSTANT_SI * body.mass * SOLAR_MASS_KG) / (body.radius * 1000) ** 2;
  // sqrt(R/g) sets a gravity response scale, compressed for presentation.
  // Binding energy limits the response to glancing/low-energy encounters.
  const binding =
    (0.6 * GRAVITATIONAL_CONSTANT_SI * (body.mass * SOLAR_MASS_KG) ** 2) /
    Math.max(1, body.radius * 1000);
  const energyRatio = energy / Math.max(1, binding);
  const relaxation = Math.max(
    0.7,
    Math.min(1.65, Math.sqrt(Math.max(1, body.radius * 1000) / Math.max(0.01, gravity)) / 805),
  );
  const strength = Math.min(1, Math.pow(Math.max(0, energyRatio), 0.28) * 2.4);
  return {
    giant,
    contactScale: Math.min(
      1,
      Math.max(0.02, (event.impactor_radius_km || 0) / Math.max(1, body.radius)),
    ),
    power,
    scale,
    duration,
    gravity,
    relaxation,
    strength,
  };
}
/**
 * @typedef {object} ImpactFrame
 * @property {import('../../types/simulation').CollisionEvent} event
 * @property {number} born
 * @property {number} [presentedMs] Tempo visual já exibido, sem as pausas entre quadros.
 * @property {number[]} point
 * @property {number[]} tangent
 * @property {number} [obliquity]
 * @property {ReturnType<typeof surfaceClimate> | null} contactClimate
 * @property {number[] | null} [airChange]
 * @property {string} [bodyId]
 * @property {boolean} [grazing]
 * @property {ReturnType<typeof impactArmPaths>} [armPaths]
 * @property {string} [crustTint]
 * @property {{kind:string, composition:unknown}} [sourceMaterial]
 * @property {number[]} [streamDirection]
 * @property {import('../../types/simulation').CelestialBody} [projectile]
 * @property {ReturnType<typeof surfaceClimate>} [projectileClimate]
 */

/**
 * @param {import('../../types/simulation').CollisionEvent} event
 * @param {number} born
 * @returns {ReturnType<typeof impactEnvelope> & ImpactFrame}
 */
function impactEffect(body, event, born) {
  const departing = !!event.second_survivor && event.second_survivor === body.id;
  const normal = (event.normal || [1, 0, 0]).map((n) => (departing ? -n : n));
  const point = worldToSurface(body, normal, event.time);
  const incoming = event.incoming_kms?.map((v) => (departing ? -v : v));
  const drift = incoming ? getCollisions().downrange(normal, incoming) : null;
  const obliquity = drift ? Math.min(1, Math.hypot(...drift)) : undefined;
  const tangent =
    obliquity > 1e-7 ? worldToSurface(body, unit3(drift), event.time) : impactBasis(point).tangent;
  const envelope = impactEnvelope(body, event);
  const env = body.environment;
  const report = env?.experiments?.find(
    (entry) =>
      entry.type === 'impact' &&
      entry.time === event.time &&
      entry.energy_j === event.energy_j * (event.second_survivor ? 0.5 : 1),
  );
  let contactClimate = null;
  const prior = report?.before?.visual;
  const record = departing ? event.pre_contact?.projectile : event.pre_contact?.target;
  if (envelope.giant && prior) {
    const host = {
      ...body,
      ...prior,
      radius: record?.radius_km ?? prior.radius,
      mass: record?.mass_solar ?? prior.mass,
    };
    contactClimate = surfaceClimate(host);
  }
  if (event.second_survivor)
    return {
      event,
      bodyId: body.id,
      born,
      point,
      tangent,
      obliquity,
      contactClimate,
      ...envelope,
      giant: true,
      grazing: true,
      duration: 5200,
    };
  let airChange = null;
  if (report?.after && env.model !== 'giant') {
    const pressure = env.dry_pressure_bar;
    const air = 1 - Math.exp(-pressure / 0.05);
    const steam = (sample) => Math.max(0, Math.min(1, (sample.pressure_bar - pressure) / 5));
    const dust = ((report.after.impact_dust || 0) - (report.before.impact_dust || 0)) * air;
    const vapor = steam(report.after) - steam(report.before);
    if (dust || vapor) airChange = [dust, vapor];
  }
  /** @type {ReturnType<typeof impactEffect>} */
  const effect = { event, born, point, tangent, obliquity, airChange, contactClimate, ...envelope };
  if (envelope.giant && event.ejected_mass_solar > 0 && obliquity != null) {
    effect.armPaths = impactArmPaths(body, event);
  }
  return effect;
}
// Sample the recorded ejecta once in the rotating contact frame. The presentation
// clock is measured in local dynamical times so the bend scales with the world.
function impactArmPaths(body, event) {
  const disk = (body.impact_disk || []).filter((p) => p.born === event.time && p.launch);
  const streams = (body.impact_streams || []).filter((p) => p.born === event.time);
  const paths = [];
  const radius = body.radius / KM_PER_AU;
  const bound = disk.find((p) => p.group && p.a > 1) || disk[0];
  const daysPerSecond = bound
    ? bound.period * 0.05
    : 0.42 * Math.sqrt(radius ** 3 / (G * body.mass));
  function trace(kind, packet, position, duration = Infinity) {
    const points = [];
    for (let i = 0; i <= 56; i++) {
      const days = i * 0.25 * daysPerSecond;
      if (days >= duration) break;
      points.push(worldToSurface(body, position(days), event.time));
    }
    if (points.length > 1) {
      const seed = debrisSeed(packet);
      paths.push({ kind, points, seed, profile: streamProfile(seed) });
    }
  }
  if (bound) {
    trace('orbit', bound, (days) => debrisFlight(bound, event.time + days));
    // The interior ribbon overtakes the slower outer plume.
    const interior = disk.filter((p) => !p.group && p.period < bound.period);
    const direction = unit3(bound.launch);
    const inner = interior.find((p) => dot3(direction, unit3(p.launch)) < 0.975) || interior[0];
    if (inner) trace('inner', inner, (days) => debrisFlight(inner, event.time + days));
  }
  for (const f of streams) {
    trace(
      f.fate,
      f,
      (days) => driftConic(f.start, f.launch, f.mu, days).position.map((v) => v / radius),
      f.duration,
    );
  }
  // Prefer the exterior, then a second packet with its own launch velocity.
  const featured = ['orbit', 'inner', 'escape', 'fallback']
    .filter((kind) => paths.some((p) => p.kind === kind))
    .slice(0, 2);
  for (const path of paths) {
    const slot = featured.indexOf(path.kind);
    if (slot < 0) continue;
    path.plate = {
      slot,
      rank: (slot ? 0.23 : 0.07) + 0.035 * randomImpact(path.seed + 3),
      spin: (slot ? -0.72 : 0.91) * (0.9 + 0.24 * randomImpact(path.seed + 2)),
      phase: randomImpact(path.seed + 4) * Math.PI,
    };
  }
  return paths;
}

function streamProfile(seed) {
  return {
    gap: 0.34 + 0.13 * randomImpact(seed),
    width: 0.12 + 0.03 * randomImpact(seed + 11),
    knot: 0.65 + 0.16 * randomImpact(seed + 31),
  };
}
// Rank labels the same material at every time and in every camera.
function streamBand(profile, rank) {
  const d = (rank - profile.gap) / profile.width;
  const gap = ease01(1 - Math.abs(d));
  const ridge = Math.exp(-(((rank - profile.knot) / 0.085) ** 2));
  return { lead: 1 - ease01((d + 1) / 2), density: (0.53 + 0.47 * ridge) * (1 - 0.985 * gap), gap };
}
function armFlight(lag, lead) {
  return (
    lag * (0.84 + 0.09 * lead) + Math.max(0, lag - 2) * ease01((lag - 2) / 3) * (0.36 * lead - 0.08)
  );
}
function armSample(path, flight) {
  const sample = flight * 4;
  const index = Math.floor(sample);
  const points = path.points;
  if (index < 0 || index + 1 >= points.length) return null;
  const a = points[index];
  const b = points[index + 1];
  const t = sample - index;
  // Interpolate local tangents across sample boundaries for continuous tumbling.
  const prev = points[Math.max(0, index - 1)];
  const next = points[Math.min(index + 2, points.length - 1)];
  const position = a.map((v, k) => v + (b[k] - v) * t);
  const tangent = unit3(b.map((v, k) => (v - prev[k]) * (1 - t) + (next[k] - a[k]) * t));
  return { position, tangent };
}
function crustPose(path, seconds, contactScale) {
  const { rank, spin, phase, slot } = path.plate;
  const lag = seconds - 0.12 - rank * 6.2;
  const flight = armFlight(lag, streamBand(path.profile, rank).lead);
  const sample = armSample(path, flight);
  if (!sample) return null;
  const axis = sample.tangent;
  const normal = unit3(cross3(sample.position, axis));
  const side = cross3(axis, normal);
  const roll = phase + flight * spin;
  const size = (slot ? 0.65 : 1) * Math.min(0.19, 0.36 * contactScale) * ease01(lag / 0.52);
  return {
    position: sample.position,
    axis: axis.map((v) => v * size),
    cross: normal.map(
      (v, k) => (v * Math.cos(roll) + side[k] * Math.sin(roll)) * size * (slot ? 0.42 : 0.67),
    ),
    thickness: normal.map((v, k) => (-v * Math.sin(roll) + side[k] * Math.cos(roll)) * size * 0.27),
    flight,
    handoff: ease01((flight - 0.4) / 0.85),
    slot,
  };
}

// One small albedo atlas per impact. WebGL and Canvas read the same chipped
// outline, broken vein and grain, including when only a few pixels cover it.
const PLATE_TILE = 64;
const crustAtlases = new WeakMap();
function crustAtlas(effect) {
  const cached = crustAtlases.get(effect.armPaths);
  if (cached) return cached;
  const n = PLATE_TILE;
  const w = n * 2;
  const pixels = new Uint8ClampedArray(w * n * 4);
  const source = effect.projectile;
  const composition = effect.event.pre_contact?.projectile?.composition;
  const tint =
    source?.color ||
    effect.crustTint ||
    (composition === 'ice' ? '#b4ced5' : composition === 'metal' ? '#bab3a6' : '#ba9480');
  const rgb = [1, 3, 5].map((i) => parseInt(tint.slice(i, i + 2), 16));
  for (const path of effect.armPaths) {
    if (!path.plate) continue;
    const { slot } = path.plate;
    const chip = 0.5 + 0.55 * randomImpact(path.seed + 8);
    const bend = 0.13 + 0.18 * randomImpact(path.seed + 17);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const u = ((x + 0.5) * 2) / n - 1;
        const v = ((y + 0.5) * 2) / n - 1;
        const grain = randomImpact(path.seed + x + y * n);
        const angle = Math.atan2(v, u);
        const ridges =
          0.1 * Math.sin(5 * angle + chip) +
          0.06 * Math.cos(9 * angle - 0.5) +
          0.042 * Math.sin(17 * angle + bend);
        const edge = Math.max(
          Math.hypot(u * 0.87, v * 1.06) + ridges,
          u + v - 1 + chip,
          -u + v - 0.48,
          u - v - 0.6,
          -u - v - 0.52,
        );
        const alpha = ease01((0.926 - edge + 0.067 * (grain - 0.5)) / 0.05);
        const seam =
          v -
          0.19 * u +
          bend * Math.abs(u + 0.23) +
          0.082 * Math.sin(7 * u + chip) +
          0.039 * Math.sin(19 * u + v);
        const fracture = Math.min(
          Math.abs(seam),
          Math.abs(u + v * 0.39 + 0.072 * Math.sin(11 * v) + 0.22) * 1.7,
        );
        const vein = 1 - ease01((fracture - 0.021) / 0.09);
        const strata =
          0.59 +
          0.1 * Math.sin(v * 10 + u * 7 + bend) +
          0.23 * grain +
          0.15 * Number(seam > 0.1) +
          0.06 * Math.cos(19 * u - v * 7);
        const offset = 4 * (y * w + x + n * slot);
        for (let k = 0; k < 3; k++) {
          const mineral = rgb[k] * strata + [92, 21, 3][k] * (0.23 + grain * 0.38 + 0.32 * edge);
          pixels[offset + k] =
            mineral * (1 - vein) + [255, 112 + 108 * vein, 44 + 87 * vein][k] * vein;
        }
        pixels[offset + 3] = Math.round(255 * alpha);
      }
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = n;
  const context = canvas.getContext('2d');
  if (context?.putImageData && context.createImageData) {
    const image = context.createImageData(w, n);
    image.data.set(pixels);
    context.putImageData(image, 0, 0);
  }
  const atlas = { canvas, pixels };
  crustAtlases.set(effect.armPaths, atlas);
  return atlas;
}

export {
  crustPose,
  crustAtlas,
  streamBand,
  armFlight,
  armSample,
  streamProfile,
  PLATE_TILE,
  impactEffect,
  shockCloudSample,
  impactEnvelope,
};
