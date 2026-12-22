/** @import {CelestialBody,SimulationState} from '../types/simulation' */
/** @typedef {{host:CelestialBody,packet:CelestialBody,time:number}} Landing */
import { mapVector } from '../core/math/vectors.js';
import { KM_PER_AU } from '../core/physics/units.js';
import { driftConic } from '../core/physics/conics.js';
import { placeSatellite } from '../core/physics/satellites.js';
/**
 * @param {SimulationState} state
 * @param {Landing[] | undefined} landings
 * @param {typeof import('../domain/collisions/collisions.js').collisions} collisions
 */
export function updateCatalog(state, landings, collisions) {
  // Balance each impact family's inertial momentum across the ballistic
  // drift, fallback and condensation, including steps that skip a landing.
  const balances = new Map();
  const tracked = (b) => b.catalog && (b.stream || b.debris?.launch || b.impact_origin);
  for (const b of state.bodies.filter(tracked)) {
    const family = balances.get(b.parent) || { momentum: [0, 0, 0], members: [] };
    b.velocity.forEach((v, k) => (family.momentum[k] += v * b.mass));
    balances.set(b.parent, family);
  }
  const hosts = new Map(state.bodies.map((b) => [b.id, b]));
  for (const [id, family] of balances) {
    const host = hosts.get(id);
    if (host) host.velocity.forEach((v, k) => (family.momentum[k] += v * host.mass));
  }
  state.bodies = state.bodies.filter((b) => {
    const f = b.stream;
    const host = hosts.get(b.parent);
    if (f?.fate !== 'fallback' || !host || state.time - f.born < f.duration) return true;
    landings?.push({ host, packet: b, time: f.born + f.duration });
    host.mass += b.mass;
    host.radius = Math.cbrt(host.radius ** 3 + b.radius ** 3);
    state.revision++;
    return false;
  });
  collisions.evolve(state, landings);
  const byId = new Map(state.bodies.map((b) => [b.id, b]));
  for (const b of state.bodies) {
    delete b.impact_disk;
    delete b.impact_streams;
  }
  for (const b of state.bodies) {
    if (!b.catalog) continue;
    const parent = byId.get(b.parent);
    if (!parent) continue;
    if (tracked(b)) balances.get(b.parent)?.members.push(b);
    if (b.stream) {
      const f = b.stream;
      const local = driftConic(f.start, f.launch, f.mu, Math.max(0, state.time - f.born));
      b.position = mapVector(local.position, (x, k) => parent.position[k] + x);
      b.velocity = mapVector(local.velocity, (x, k) => parent.velocity[k] + x);
      (parent.impact_streams ??= []).push(f);
      continue;
    }
    if (b.debris) {
      const d = b.debris;
      const o = b.kepler;
      const unit = d.launch_radius || parent.radius / KM_PER_AU;
      /** @type {import('../types/simulation').DiskPacket} */
      const packet = {
        ...d,
        body_id: b.id,
        rotation_period_days: b.rotation_period_days,
        chunk_radius: b.radius / parent.radius,
        a: o.a / unit,
        period: o.period,
        mean: o.mean,
        u: o.u,
        v: o.v,
      };
      (parent.impact_disk ??= []).push(packet);
      if (d.launch) {
        packet.radius_scale = (unit * KM_PER_AU) / parent.radius;
        const local = collisions.diskMotion(packet, state.time);
        b.position = mapVector(local.position, (x, k) => parent.position[k] + x * unit);
        b.velocity = mapVector(local.velocity, (x, k) => parent.velocity[k] + x * unit);
        continue;
      }
    }
    placeSatellite(b, parent, state.time);
  }
  for (const [id, { momentum, members }] of balances) {
    const host = byId.get(id);
    if (!host) continue;
    const family = [host, ...members];
    const mass = family.reduce((sum, b) => sum + b.mass, 0);
    for (let k = 0; k < 3; k++) {
      const impulse = momentum[k] - family.reduce((sum, b) => sum + b.mass * b.velocity[k], 0);
      for (const b of family) b.velocity[k] += impulse / mass;
    }
  }
}
