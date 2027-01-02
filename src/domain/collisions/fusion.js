import { auPerDayToKmPerSecond } from '../../core/physics/units.js';
import { brownDwarfMass, stellarMerger } from '../stars/merger.js';
import { neutronContact } from '../stars/kilonova.js';
import { cross, dot } from '../../core/math/vectors.js';
import { accretingRemnant, encounterLimits, massTransfer } from '../stars/accretion.js';
import { inputs } from './inputs.js';
import { G, AU, contact, SOLAR } from './contact.js';
import { bodyRecord, contactMaterial } from './materials.js';
import { eject } from './ejection.js';

function captureInOrbit(first, second, separation, incoming, time) {
  const limits = encounterLimits(first, second);
  const mu = G * (first.mass + second.mass);
  const distance = Math.max(1e-15, Math.hypot(...separation));
  const specificEnergy = dot(incoming, incoming) / 2 - mu / distance;
  // Estimar o periastro osculante na primeira travessia do limite de maré.
  const angularMomentum = cross(separation, incoming);
  const parameter = dot(angularMomentum, angularMomentum) / mu;
  const eccentricity = Math.sqrt(Math.max(0, 1 + (2 * specificEnergy * parameter) / mu));
  const periapsisKm = Math.min(distance, parameter / (1 + eccentricity)) * AU;
  const captured = massTransfer(limits, periapsisKm, specificEnergy);
  const remnant = accretingRemnant(limits, captured, time);
  return { remnant, captured, name: limits.other.name, ejected: limits.other.mass - captured };
}

// Gameplay approximation for a grazing encounter between two solid worlds.
function grazingContact(a, b, normal, incoming) {
  if (
    ![a, b].every(
      (body) =>
        body.mass > 0 && ['planet', 'moon'].includes(body.kind) && !inputs.lab().giant(body),
    )
  )
    return null;
  const radial = incoming.reduce((sum, v, k) => sum + v * normal[k], 0);
  const speed = Math.hypot(...incoming);
  const escape = Math.sqrt((2 * G * (a.mass + b.mass) * AU) / (a.radius + b.radius));
  if (radial > 0 || -radial > speed * 0.5 || speed < 1.3 * escape) return null;
  // Keep tangential motion and return half the incoming normal speed.
  return { impulse: -1.5 * radial, lossFraction: 0.75 * (radial / speed) ** 2 };
}
function separateWorlds(a, b, ca, cb, normal, impulse, starts, f, dt) {
  const total = a.mass + b.mass;
  const radius = (a.radius + b.radius) / AU;
  const gap =
    radius * 1e-7 + 16 * Number.EPSILON * Math.max(1, ...ca.map(Math.abs), ...cb.map(Math.abs));
  const correction = radius + gap - Math.hypot(...cb.map((x, k) => x - ca[k]));
  for (const [body, center, weight] of [
    [a, ca, -b.mass / total],
    [b, cb, a.mass / total],
  ]) {
    body.velocity = body.velocity.map((v, k) => v + weight * impulse * normal[k]);
    const contactCenter = center.map((x, k) => x + weight * correction * normal[k]);
    // Extrapolate the new segment back to fraction zero for subsequent swept contacts.
    starts.set(
      body.id,
      contactCenter.map((x, k) => x - f * dt * body.velocity[k]),
    );
    body.position = contactCenter.map((x, k) => x + (1 - f) * dt * body.velocity[k]);
  }
  if (b.parent === a.id) delete b.parent;
  if (a.parent === b.id) delete a.parent;
}
function fuse(state, starts, stepDays, beforeContact, afterContact, binary = null) {
  /** @type {import('../../types/simulation').CollisionEvent[]} */
  const events = [];
  let floorFraction = 0;
  for (;;) {
    const bodies = state.bodies.filter((b) => !b.catalog);
    let best = null;
    for (let i = 0; i < bodies.length; i++)
      for (let j = i + 1; j < bodies.length; j++) {
        const firstBody = bodies[i];
        const secondBody = bodies[j];
        // A corda de uma órbita curva pode cruzar os horizontes mesmo quando
        // o periastro calculado para o passo inteiro ficou fora deles.
        if (binary && firstBody === binary[0] && secondBody === binary[1]) continue;
        const a0 = starts
          .get(firstBody.id)
          .map((v, k) => v + floorFraction * (firstBody.position[k] - v));
        const b0 = starts
          .get(secondBody.id)
          .map((v, k) => v + floorFraction * (secondBody.position[k] - v));
        const blackHole =
          (firstBody.kind === 'black_hole' && firstBody.mass > 0) ||
          (secondBody.kind === 'black_hole' && secondBody.mass > 0);
        const thresholdKm = blackHole
          ? encounterLimits(firstBody, secondBody).thresholdKm
          : firstBody.radius + secondBody.radius;
        const local = contact(a0, firstBody.position, b0, secondBody.position, thresholdKm / AU);
        const f = local === null ? null : floorFraction + (1 - floorFraction) * local;
        if (f !== null && (!best || f < best.f))
          best = { f, a: firstBody, b: secondBody, blackHole };
      }
    if (!best) break;
    let { a, b, f } = best;
    floorFraction = f;
    if (
      b.id === 'sun' ||
      (a.id !== 'sun' &&
        (best.blackHole
          ? b.kind === 'black_hole' && b.mass > 0
          : b.mass > a.mass || (b.mass === a.mass && b.radius > a.radius)))
    )
      [a, b] = [b, a];
    // Finish the preceding climate interval while both worlds still have
    // their original dimensions, reservoirs and gravity.
    beforeContact?.(state.time + f * stepDays);
    // Uma frente estelar anterior ao contato pode ter dispersado uma lua.
    if (!state.bodies.includes(a) || !state.bodies.includes(b)) continue;
    delete a.tidal_heating;
    delete b.tidal_heating;
    const oldMass = a.mass;
    const oldRadius = a.radius;
    const total = a.mass + b.mass;
    const wa = total ? a.mass / total : 0.5;
    const wb = 1 - wa;
    const ca = starts.get(a.id).map((v, k) => v + f * (a.position[k] - v));
    const cb = starts.get(b.id).map((v, k) => v + f * (b.position[k] - v));
    const position = ca.map((v, k) => wa * v + wb * cb[k]);
    const speed = auPerDayToKmPerSecond(Math.hypot(...a.velocity.map((v, k) => v - b.velocity[k])));
    const names = [a.name, b.name];
    const energy = total ? ((0.5 * a.mass * b.mass) / total) * SOLAR * (speed * 1000) ** 2 : 0;
    const impactorRadius = b.radius;
    const density = (b.mass * SOLAR) / ((4 / 3) * Math.PI * (b.radius * 1000) ** 3);
    let normal = cb.map((v, k) => v - ca[k]);
    const norm = Math.hypot(...normal);
    normal = norm ? normal.map((v) => v / norm) : [1, 0, 0];
    const incoming = b.velocity.map((x, k) => x - a.velocity[k]);
    const capture = best.blackHole
      ? captureInOrbit(
          a,
          b,
          cb.map((x, k) => x - ca[k]),
          incoming,
          state.time + f * stepDays,
        )
      : null;
    const pre_contact = {
      target: bodyRecord(a),
      projectile: bodyRecord(b),
      material: contactMaterial(a, normal, state.time + f * stepDays, state),
    };
    const grazing = norm > 0 && grazingContact(a, b, normal, incoming);
    /** @type {ReturnType<typeof eject> | undefined} */
    let ejected;
    let neutronEjecta = 0;
    if (grazing) {
      pre_contact.second_material = contactMaterial(
        b,
        normal.map((v) => -v),
        state.time + f * stepDays,
        state,
      );
      separateWorlds(a, b, ca, cb, normal, grazing.impulse, starts, f, stepDays);
    } else {
      a.position = a.position.map((v, k) => wa * v + wb * b.position[k]);
      a.velocity = a.velocity.map((v, k) => wa * v + wb * b.velocity[k]);
      starts.set(
        a.id,
        starts.get(a.id).map((v, k) => wa * v + wb * starts.get(b.id)[k]),
      );
      const merger = neutronContact(a, b, state.time + f * stepDays);
      if (capture) {
        Object.assign(a, capture.remnant);
        if (a.id === 'sun' && state.stellar_experiment && capture.captured)
          state.stellar_experiment.captured = [
            ...state.stellar_experiment.captured,
            capture.name,
          ].slice(-1000);
      } else if (merger) {
        Object.assign(a, merger.result);
        neutronEjecta = merger.report.ejected;
      } else if (a.kind === 'star' && b.kind === 'star') {
        Object.assign(a, stellarMerger(a, b, energy));
      } else {
        if ((a.mass > 0 && b.mass > 0) || total === 0)
          a.radius = Math.cbrt(a.radius ** 3 + b.radius ** 3);
        a.mass = total;
      }
      delete a.giant_initial_mass;
      if (a.brown_dwarf && !brownDwarfMass(a.mass)) delete a.brown_dwarf;
      if (a.parent === a.id || a.parent === b.id) delete a.parent;
      // Preserve a launched world's satellites instead of deleting their mass.
      if (['planet', 'moon'].includes(a.kind))
        for (const child of state.bodies.filter((m) => m.catalog && m.parent === b.id)) {
          child.parent = a.id;
          if (child.stream) continue;
          child.kepler.a = Math.max(child.kepler.a, ((a.radius + child.radius) * 3) / AU);
          child.kepler.period = 2 * Math.PI * Math.sqrt(child.kepler.a ** 3 / (G * a.mass));
        }
      const removed = new Set([
        b.id,
        ...state.bodies.filter((m) => m.catalog && m.parent === b.id).map((m) => m.id),
      ]);
      for (const child of state.bodies)
        if (!child.catalog && child.parent === b.id && child.id !== a.id) {
          if (a.kind === 'planet') child.parent = a.id;
          else delete child.parent;
        }
      state.bodies = state.bodies.filter((body) => !removed.has(body.id));
      ejected = eject(
        state,
        a,
        b,
        energy,
        normal,
        state.time + f * stepDays,
        oldMass,
        oldRadius,
        incoming,
      );
    }
    const water =
      typeof pre_contact.projectile.composition === 'object'
        ? (b.mass * SOLAR * pre_contact.projectile.composition.water) / 100
        : b.environment?.water_liters || 0;
    events.push({
      pre_contact,
      ejected_mass_solar: capture?.ejected ?? (ejected ? ejected.mass : neutronEjecta),
      ...(ejected && ejected.budget
        ? { ejecta_budget: ejected.budget, ejecta_batch: ejected.batch }
        : {}),
      id:
        globalThis.crypto?.randomUUID?.() ||
        `impact-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      type: 'collision',
      number: state.collision_count + events.length + 1,
      time: state.time + f * stepDays,
      position,
      velocity: /** @type {import('../../types/simulation').Vector3} */ ([...a.velocity]),
      delivered_water_kg: grazing ? 0 : water,
      names,
      energy_j: grazing ? energy * grazing.lossFraction : energy,
      impactor_radius_km: impactorRadius,
      impactor_density: density,
      incoming_kms: incoming.map((v) => auPerDayToKmPerSecond(v)),
      normal,
      survivor: a.id,
      ...(grazing ? { second_survivor: b.id, removed: '' } : { removed: b.id }),
      speed_kms: speed,
      color: a.color,
    });
    // Resolve this hit before searching the remainder of the swept step.
    afterContact?.(events.at(-1), a, grazing ? b : null);
  }
  return events;
}

export { fuse };
