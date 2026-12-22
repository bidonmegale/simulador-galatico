import { inputs } from './inputs.js';
import { rainDuration, torusRadius } from './ejection.js';
import { AU, G, rocheDistance } from './contact.js';

/** @param {import('../../types/simulation').DiskPacket} packet
 * @param {number} time
 * @param {number} [offset] */
function diskMotion(packet, time, offset = 0) {
  const { u, v, period, born, launch } = packet;
  const meanMotion = (2 * Math.PI) / period;
  const age = Math.max(0, time - born);
  const clock = packet.orbitTime ?? time;
  const inner = packet.lunar && !packet.group;
  // Damped expansion in cylindrical coordinates. Blending Cartesian
  // positions used to take chords through the host and out the other side.
  // The outward, transverse and vertical launch velocities are matched
  // separately. The returned velocity is the derivative in simulation days.
  const dampingTime = period * (inner ? 0.08 : 0.094);
  const x = age / dampingTime;
  const decay = Math.exp(-x);
  const spread = 1 - (1 + x) * decay;
  const ds = (x * decay) / dampingTime;
  const flight = age * decay;
  const df = (1 - x) * decay;
  const radialSpeed = launch[0] * u[0] + launch[1] * u[1] + launch[2] * u[2];
  const tangentialSpeed = launch[0] * v[0] + launch[1] * v[1] + launch[2] * v[2];
  const angle = packet.mean + meanMotion * (born % period);
  // Unwrap the phase before adding neighboring grains, keeping a continuous arm.
  const phase = angle - 2 * Math.PI * Math.floor((angle + 0.55) / (2 * Math.PI)) + offset;
  const theta =
    meanMotion * (clock - born) + phase * spread + (tangentialSpeed - meanMotion) * flight;
  const omega = meanMotion + phase * ds + (tangentialSpeed - meanMotion) * df;
  let target = packet.a;
  let drift = 0;
  if (inner) {
    const duration = rainDuration(packet);
    const t = Math.min(1, age / duration);
    const surface = 1 / (packet.radius_scale || 1);
    const thickness = torusRadius(packet.rain || 1) - 1;
    target = surface * (1 + thickness * (1 - t ** 3));
    drift = t < 1 ? (-3 * surface * thickness * t * t) / duration : 0;
  }
  const r = 1 + (target - 1) * spread + radialSpeed * flight;
  const radialRate = (target - 1) * ds + drift * spread + radialSpeed * df;
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  /** @type {import('../../types/simulation').Vector3} */
  const position = [0, 0, 0];
  /** @type {import('../../types/simulation').Vector3} */
  const velocity = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const radial = c * u[k] + s * v[k];
    const transverse = c * v[k] - s * u[k];
    const vertical = launch[k] - radialSpeed * u[k] - tangentialSpeed * v[k];
    position[k] = r * radial + vertical * flight;
    velocity[k] = radialRate * radial + omega * r * transverse + vertical * df;
  }
  return { position, velocity };
}
// Both playback and the integrator use the same prediction. Only evolve()
// can actually consume a packet and write the contact to the catalogue.
function nextConjunction(outer) {
  let hit = null;
  for (let i = 0; i < outer.length; i++)
    for (let j = i + 1; j < outer.length; j++) {
      const a = outer[i];
      const b = outer[j];
      const x = a.kepler;
      const y = b.kepler;
      const start = Math.max(
        a.debris.ready ?? a.debris.born + a.debris.settle * 2,
        b.debris.ready ?? b.debris.born + b.debris.settle * 2,
      );
      const nx = (2 * Math.PI) / x.period;
      const ny = (2 * Math.PI) / y.period;
      const dn = nx - ny;
      if (!dn || Math.abs(x.a - y.a) > (a.radius + b.radius) / AU) continue;
      if (
        Math.abs(nx * x.a - ny * y.a) >
        Math.sqrt((2 * G * (a.mass + b.mass) * AU) / (a.radius + b.radius))
      )
        continue;
      const turn = (y.mean - x.mean - dn * start) * Math.sign(dn);
      const at = start + (((turn % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) / Math.abs(dn);
      if (!hit || at < hit.at) hit = { a, b, at };
    }
  return hit;
}
function evolve(state, landings) {
  const batches = new Map();
  const removed = new Set();
  for (const b of state.bodies) {
    if (!b.debris?.lunar) continue;
    const key = b.debris.batch;
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(b);
  }
  for (const packets of batches.values()) {
    const host = state.bodies.find((b) => b.id === packets[0].parent);
    if (!host) continue;
    const outer = [];
    for (const b of packets) {
      const d = b.debris;
      if (d.group && b.kepler.a >= rocheDistance(host)) {
        outer.push(b);
        continue;
      }
      const condensed = d.born + rainDuration(d);
      if (state.time < condensed) continue;
      landings?.push({ host, packet: b, time: condensed });
      host.mass += b.mass;
      host.radius = Math.cbrt(host.radius ** 3 + b.radius ** 3);
      removed.add(b.id);
    }
    // Advance to exact conjunctions so a time jump cannot skip encounters.
    while (outer.length > 1) {
      const hit = nextConjunction(outer);
      if (!hit || hit.at > state.time) break;
      const { at } = hit;
      const [a, b] = hit.a.mass >= hit.b.mass ? [hit.a, hit.b] : [hit.b, hit.a];
      const x = a.kepler;
      const y = b.kepler;
      const combinedMass = a.mass + b.mass;
      const angle = x.mean + (2 * Math.PI * (at % x.period)) / x.period;
      const distance = (((x.a * a.mass + y.a * b.mass) / combinedMass) * AU) / host.radius;
      const position = x.u.map(
        (v, k) => distance * (v * Math.cos(angle) + x.v[k] * Math.sin(angle)),
      );
      const tangent = x.u.map((v, k) => -v * Math.sin(angle) + x.v[k] * Math.cos(angle));
      (host.lunar_contacts ??= []).push({
        id: b.id,
        survivor: a.id,
        time: at,
        position,
        tangent,
        radius: b.radius / host.radius,
        survivor_radius: a.radius / host.radius,
        approach_sign: Math.sign(1 / y.period - 1 / x.period),
      });
      if (host.lunar_contacts.length > 32) host.lunar_contacts.shift();
      // Mass-weighted tangential momenta at contact set the circularized orbit.
      const specificJ =
        ((a.mass * 2 * Math.PI * x.a ** 2) / x.period +
          (b.mass * 2 * Math.PI * y.a ** 2) / y.period) /
        combinedMass;
      x.a = specificJ ** 2 / (G * host.mass);
      x.period = 2 * Math.PI * Math.sqrt(x.a ** 3 / (G * host.mass));
      x.mean = (angle - (2 * Math.PI * (at % x.period)) / x.period) % (2 * Math.PI);
      a.mass = combinedMass;
      a.radius = Math.cbrt(a.radius ** 3 + b.radius ** 3);
      a.debris.ready = at;
      removed.add(b.id);
      outer.splice(outer.indexOf(b), 1);
      if (x.a < rocheDistance(host)) {
        // Tidal disruption returns the merged mass to the inner debris flow.
        outer.splice(outer.indexOf(a), 1);
        a.debris.group = 0;
        delete a.debris.ready;
        if (state.time >= a.debris.born + a.debris.settle * (a.debris.rain || 1)) {
          landings?.push({ host, packet: a, time: at });
          host.mass += a.mass;
          host.radius = Math.cbrt(host.radius ** 3 + a.radius ** 3);
          removed.add(a.id);
        }
      }
    }
    if (outer.length === 1 && outer[0].debris.ready != null) {
      const moon = outer[0];
      const d = moon.debris;
      moon.impact_origin = { batch: d.batch, group: 1, formed: d.ready, birth_a: moon.kepler.a };
      moon.name = 'Lua de impacto 1';
      moon.color = '#b8b6b4';
      delete moon.debris;
      inputs.lab()?.formImpactMoon(moon, state);
    }
  }
  if (removed.size) {
    state.bodies = state.bodies.filter((b) => !removed.has(b.id));
    state.revision++;
  }
  const groups = new Map();
  for (const b of state.bodies)
    if (
      !b.debris?.lunar &&
      b.debris?.group > 0 &&
      state.time - b.debris.born >= b.debris.condense
    ) {
      const key = b.parent + ':' + b.debris.batch + ':' + b.debris.group;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(b);
    }
  for (const packets of groups.values()) {
    const first = packets[0];
    first.mass = packets.reduce((n, b) => n + b.mass, 0);
    first.radius = Math.cbrt(packets.reduce((n, b) => n + b.radius ** 3, 0));
    // The name is a label, not an identity: successive impacts can each form
    // a "Lua de impacto 1". Keep the parent batch after the packets disappear.
    first.impact_origin = {
      batch: first.debris.batch,
      group: first.debris.group,
      formed: first.debris.born + first.debris.condense,
    };
    first.name = `Lua de impacto ${first.debris.group}`;
    first.color = '#d7c5b1';
    delete first.debris;
    inputs.lab()?.formImpactMoon(first, state);
    const removed = new Set(packets.slice(1).map((b) => b.id));
    state.bodies = state.bodies.filter((b) => !removed.has(b.id));
    state.revision++;
  }
}

export { nextConjunction, diskMotion, evolve };
