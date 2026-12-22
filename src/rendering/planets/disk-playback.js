import { getCollisions } from '../../infrastructure/browser/services.js';
import { ease01 } from './timing.js';
import { randomImpact, dot3 } from './vectors.js';
import { debrisSeed } from './seeds.js';
import { debrisFlight } from './debris.js';

const shortArc = (x) => Math.atan2(Math.sin(x), Math.cos(x));
function diskPlayback(host, clip, time, now) {
  const seconds = Math.max(0, ((clip.pausedAt ?? now) - clip.start) / 1000);
  const { packets, from, opening, batch, contacts } = clip;
  const seed = packets.find((p) => p.group);
  const born = seed.born;
  const f = opening ? ease01(seconds / opening) : 1;
  const end = Math.max(from, Math.min(clip.to, born + seed.settle * 2.04));
  // Spend the first part of the shot on launch, where a fraction of an
  // orbit matters. Linear interpolation of days skips the entire plume.
  const unit = seed.period * 0.025;
  const age = (from - born + unit) * Math.pow((end - born + unit) / (from - born + unit), f) - unit;
  const clock = born + age;
  const tracks = new Map();
  for (const p of packets) {
    const elapsed = Math.max(0, age - (from - born));
    const drift =
      p.period * 0.11 * (1 - Math.exp(-elapsed / (p.period * 0.11))) + seconds * p.period * 0.055;
    const orbitTime = from + drift;
    const settle = ease01(age / (p.period * 0.48));
    const part = { ...p, orbitTime: clock + (orbitTime - clock) * settle };
    if (!p.group) {
      part.visibility = 1 - ease01((age / getCollisions().rainDuration(p) - 0.84) / 0.16);
      if (part.visibility < 0.001) continue;
    }
    tracks.set(p.body_id, part);
  }
  const phase = (p) => p.mean + (2 * Math.PI * p.orbitTime) / p.period;
  let flash;
  for (let i = 0; i < contacts.length; i++) {
    const c = contacts[i];
    const a = tracks.get(c.survivor);
    const b = tracks.get(c.id);
    const t = (seconds - opening - i * clip.interval) / clip.interval;
    if (t <= 0) break;
    if (!a || !b) continue;
    const total = a.chunk_radius ** 3 + b.chunk_radius ** 3;
    const share = b.chunk_radius ** 3 / total;
    const gap = shortArc(phase(b) - phase(a));
    const sign = Math.sign(gap) || 1;
    const radii = a.chunk_radius + b.chunk_radius;
    // A small radial offset produces a glancing contact. Keep the actual
    // centre distance at first touch equal to the sum of both radii.
    const offset = (randomImpact(debrisSeed(b) + 7) - 0.5) * 1.08;
    const limit =
      2 * Math.asin(Math.min(1, (radii * Math.sqrt(1 - offset * offset)) / (a.a + b.a)));
    // Slow the presentation near contact without bringing either rock
    // to a stop just before the two surfaces meet.
    const approach = Math.min(1, t / 0.48);
    const brake = Math.min(0.65, radii / Math.max(radii, a.a * Math.abs(gap)));
    const touch = ease01(approach) * (1 - brake) + approach * approach * brake;
    const compression = ease01((t - 0.48) / 0.1);
    const merge = ease01((t - 0.53) / 0.3);
    const separation =
      (gap * (1 - touch) + sign * limit * touch) * (1 - 0.23 * compression) * (1 - merge);
    a.mean += share * (gap - separation);
    b.mean -= (1 - share) * (gap - separation);
    const radius = a.a + (b.a - a.a) * share;
    const miss = offset * radii * touch * (1 - merge);
    a.a += (radius - a.a) * touch - share * miss;
    b.a += (radius - b.a) * touch + (1 - share) * miss;
    a.chunk_radius = Math.cbrt(total * (1 - share + share * merge));
    b.chunk_radius = Math.cbrt(total * share * (1 - merge));
    if (merge >= 1) tracks.delete(b.body_id);
    if (t >= 1) continue;
    const theta = phase(a);
    const tangent = a.v.map(
      (v, k) =>
        (v * Math.cos(theta) - a.u[k] * Math.sin(theta)) * Math.sqrt(1 - offset * offset) +
        sign * offset * (a.u[k] * Math.cos(theta) + v * Math.sin(theta)),
    );
    const position = debrisFlight(a, clock);
    const progress = 0.46 + ((t - 0.48) * 0.54) / 0.52;
    flash = { ...c, position, tangent, approach_sign: -sign, progress, attached: true, merge };
    const heat = ease01((t - 0.48) / 0.05) * (1 - ease01((t - 0.55) / 0.45));
    a.contactHeat = heat;
    b.contactHeat = heat;
    a.strain = b.strain =
      (compression - 0.26 * ease01((t - 0.57) / 0.1)) * (1 - ease01((t - 0.63) / 0.32));
    a.axis = b.axis = tangent;
    break;
  }
  const handoff = ease01((seconds - opening - contacts.length * clip.interval) / 2.5);
  const live = host.impact_disk || [];
  if (handoff > 0 && clip.handoffTime == null) {
    clip.handoffTime = time;
    clip.handoffSeconds = seconds;
  }
  if (handoff > 0)
    for (const p of tracks.values()) {
      const target = live.find((q) => q.body_id === p.body_id);
      const destination = target
        ? debrisFlight(target, time)
        : clip.moon?.id === p.body_id
          ? clip.moon.position
          : null;
      if (!destination) {
        p.a += (0.96 - p.a) * handoff;
        p.mean += 3 * handoff ** 2;
        p.fall = handoff;
        p.chunk_radius *= 1 - handoff ** 4;
        continue;
      }
      const theta = Math.atan2(dot3(destination, p.v), dot3(destination, p.u));
      // Unwrap the destination across the angular seam as the physical
      // catalogue advances independently of the slow presentation.
      const travel =
        2 *
        Math.PI *
        ((time - clip.handoffTime) / (target?.period || clip.moon.period) -
          (seconds - clip.handoffSeconds) * 0.055);
      p.mean += (shortArc(theta - phase(p) - travel) + travel) * handoff;
      p.a += (Math.hypot(...destination) / (p.radius_scale || 1) - p.a) * handoff;
      p.chunk_radius += ((target?.chunk_radius || clip.moon.radius) - p.chunk_radius) * handoff;
    }
  return {
    disk: [...live.filter((p) => p.batch !== batch), ...tracks.values()],
    clock,
    flash,
    done: handoff >= 1,
  };
}

export { diskPlayback, shortArc };
