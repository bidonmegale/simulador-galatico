import { KM_PER_AU } from '../../core/physics/units.js';
import { getLab, getLabProfiles } from '../../infrastructure/browser/services.js';
import { visualNow } from './meteors.js';
import {
  contactClipSeconds,
  maxContactStepSeconds,
  ease01,
  IMPACT_LEAD,
  impactElapsed,
  impactTiming,
  impactAge,
} from './timing.js';
import { impactEffect } from './impacts.js';
import { worldToSurface, surfaceToWorld, viewMatrix } from './coordinates.js';
import { unit3, dot3 } from './vectors.js';
import { surfaceClimate, surfaceFlood } from './climate.js';
import { profile } from './profiles.js';

// A física pode publicar o encontro entre dois quadros. O instante do RAF
// também pode anteceder a publicação. Apresente o contato no quadro zero e
// preserve a compressão mesmo se o driver demorar a devolver um quadro.
function beginImpactFrame(renderer, now) {
  if (renderer.reducedMotion) return;
  for (const effect of renderer.impactVisuals.values()) {
    if (!effect.giant || impactElapsed(effect, now) >= impactTiming(effect)) continue;
    const previous = effect.presentedMs;
    const stepMs = previous < contactClipSeconds * 1000 ? maxContactStepSeconds * 1000 : 500;
    const maximum = previous == null ? 0 : previous + stepMs;
    const instant = effect.pausedAt ?? now;
    effect.presentedMs = Math.max(previous ?? 0, Math.min(instant - effect.born, maximum));
    effect.born = instant - effect.presentedMs;
  }
}

function observeImpacts(renderer, state, silent, silentContacts, previousBodies, replayFrom) {
  if (silent) {
    renderer.impactVisuals.clear();
    renderer.knownImpacts.clear();
    renderer.rotationLocks.clear();
    renderer.entryDistances.clear();
  }
  const now = visualNow();
  const incoming = state.bodies.filter(
    (b) => (b.kind === 'asteroid' || b.kind === 'comet') && b.parent,
  );
  const pending = new Set(incoming.map((b) => b.parent));
  if (silentContacts) renderer.stopLunarPlayback();
  const contacts = new Set();
  for (const host of state.bodies) {
    let clip = renderer.diskClips.get(host.id);
    if (clip) {
      if (state.paused && !clip.manual) clip.pausedAt ??= now;
      if (!state.paused) {
        if (clip.pausedAt != null) {
          clip.start += now - clip.pausedAt;
          delete clip.pausedAt;
        }
        clip.manual = false;
      }
      if (
        (clip.pausedAt ?? now) - clip.start >=
        (clip.opening + clip.interval * clip.contacts.length + 2.5) * 1000
      ) {
        renderer.diskClips.delete(host.id);
        clip = null;
      }
    }
    if (
      !silent &&
      !silentContacts &&
      !renderer.reducedMotion &&
      replayFrom != null &&
      host.kind === 'planet'
    ) {
      const old = previousBodies?.find((p) => p.id === host.id)?.impact_disk;
      const seed = old?.findLast((p) => p.lunar && p.group && p.launch);
      const fresh = host.lunar_contacts?.some(
        (c) => c.survivor && !renderer.knownContacts.has(host.id + '/' + c.id + '/' + c.time),
      );
      if (
        seed &&
        (!clip || clip.batch !== seed.batch) &&
        (fresh || state.time - replayFrom > seed.settle)
      ) {
        const opening = 14 * ease01((2 - (replayFrom - seed.born) / seed.settle) / 1.7);
        clip = {
          batch: seed.batch,
          packets: old.filter((p) => p.batch === seed.batch),
          start: now,
          manual: state.paused,
          from: replayFrom,
          to: state.time,
          contacts: [],
          opening,
          interval: 2.65,
        };
        renderer.diskClips.set(host.id, clip);
      }
    }
    if (clip) {
      const moon = state.bodies.find((b) => b.impact_origin?.batch === clip.batch);
      if (moon)
        clip.moon = {
          id: moon.id,
          period: moon.kepler.period,
          radius: moon.radius / host.radius,
          position: moon.position.map((v, k) => ((v - host.position[k]) * KM_PER_AU) / host.radius),
        };
    }
    let nextStart = now;
    for (const f of renderer.lunarFlashes.values())
      if (f.host === host.id)
        nextStart = Math.max(nextStart, f.start + (f.contact.survivor ? 1800 : 180));
    for (const contact of [...(host.lunar_contacts || [])].sort((a, b) => a.time - b.time)) {
      const key = host.id + '/' + contact.id + '/' + contact.time;
      contacts.add(key);
      if (!silentContacts && !renderer.knownContacts.has(key)) {
        if (clip && contact.survivor && clip.packets.some((p) => p.body_id === contact.id)) {
          clip.contacts.push(contact);
          delete clip.handoffTime;
          continue;
        }
        // The live disk already draws the survivor. A second pair at the old
        // longitude would appear to trail it when the clock is accelerated.
        if (contact.survivor && previousBodies?.some((b) => b.id === contact.id)) continue;
        renderer.lunarFlashes.set(key, { host: host.id, contact, start: nextStart });
        nextStart += contact.survivor ? 1800 : 180;
      }
    }
  }
  renderer.knownContacts = contacts;
  for (const [key, f] of renderer.lunarFlashes)
    if (now - f.start > 1800) renderer.lunarFlashes.delete(key);
  for (const id of pending) {
    const body = state.bodies.find((b) => b.id === id);
    if (body) renderer.freezeRotation(body, state.time, 'meteor');
  }
  for (const event of state.events || []) {
    if (renderer.knownImpacts.has(event.id)) continue;
    renderer.knownImpacts.add(event.id);
    const body = state.bodies.find((b) => b.id === event.survivor);
    if (!silent && body) {
      if (!event.second_survivor) renderer.freezeRotation(body, event.time, 'meteor');
      const effect = impactEffect(body, event, now);
      const source = previousBodies?.find((b) => b.id === event.removed);
      if (source?.kind === 'comet')
        effect.sourceMaterial = { kind: source.kind, composition: source.composition };
      if (effect.giant && !effect.grazing && ['planet', 'moon'].includes(body.kind)) {
        const stream = body.impact_streams?.find((f) => f.born === event.time);
        if (stream) effect.streamDirection = worldToSurface(body, unit3(stream.launch), event.time);
        if (source && ['planet', 'moon'].includes(source.kind)) {
          effect.projectile = source;
          effect.projectileClimate = surfaceClimate(source);
        }
      }
      if (
        !effect.giant &&
        (renderer.incomingIds?.has(event.removed) || event.removed?.startsWith('meteor-'))
      )
        effect.born -= IMPACT_LEAD * 1000;
      renderer.impactVisuals.set(event.id, effect);
      if (event.second_survivor) {
        const departing = state.bodies.find((b) => b.id === event.second_survivor);
        if (departing)
          renderer.impactVisuals.set(
            event.id + '/' + departing.id,
            impactEffect(departing, event, now),
          );
      }
    }
  }
  renderer.incomingIds = new Set(incoming.map((b) => b.id));
  for (const id of renderer.entryDistances.keys())
    if (!renderer.incomingIds.has(id)) renderer.entryDistances.delete(id);
  for (const [id, effect] of renderer.impactVisuals) {
    if (state.paused) effect.pausedAt ??= now;
    else if (effect.pausedAt != null) {
      effect.born += now - effect.pausedAt;
      delete effect.pausedAt;
    }
    if (
      impactElapsed(effect, now) > impactTiming(effect) ||
      (effect.event.ejected_mass_solar > 0 && state.time - effect.event.time > 1)
    )
      renderer.impactVisuals.delete(id);
  }
  for (const id of renderer.rotationLocks.keys()) {
    if (!state.bodies.some((b) => b.id === id)) {
      renderer.rotationLocks.delete(id);
      continue;
    }
    if (!pending.has(id) && !renderer.activeImpacts(id, now).length)
      renderer.resumeRotation(id, 'meteor');
  }
  if (renderer.knownImpacts.size > 100)
    renderer.knownImpacts = new Set((state.events || []).map((e) => e.id));
}
function activeImpacts(renderer, id, now) {
  return [...renderer.impactVisuals.values()].filter(
    (e) => (e.bodyId ?? e.event.survivor) === id && impactElapsed(e, now) < impactTiming(e),
  );
}
function sceneImpacts(renderer, body, options) {
  if (options.comparison) return [];
  const now = options.now ?? visualNow();
  if (options.replayImpact) {
    const effect = options.replayImpact;
    if (now - effect.born >= impactTiming(effect)) return [];
    return [effect.pausedAt == null ? effect : { ...effect, pausedAt: null }];
  }
  return renderer.activeImpacts(body.id, now);
}
function hasActiveEffects(renderer, id) {
  return (
    renderer.diskClips.has(id) ||
    renderer.activeImpacts(id).length > 0 ||
    [...renderer.lunarFlashes.values()].some((f) => f.host === id && visualNow() - f.start < 1800)
  );
}
function impactMaterial(renderer, body, point, event) {
  const recorded = event?.pre_contact?.material;
  if (recorded === 'water' || recorded === 'gas') return recorded;
  const airless =
    (body.environment?.dry_pressure_bar ??
      getLabProfiles()?.[body.name]?.dry_pressure_bar ??
      (['asteroid', 'comet', 'moon'].includes(body.kind) ? 0 : 1)) < 0.02;
  if (['rock', 'metal', 'ice', 'mixed'].includes(recorded)) return airless ? 'vacuum' : 'rock';
  if (body.environment?.model === 'giant' || [3, 4, 7, 8].includes(profile(body).type))
    return 'gas';
  if (body.environment && getLab()) {
    const metrics = getLab().analyse(body, { time: 0, bodies: [] });
    if (metrics.supported && !metrics.pending && surfaceFlood(body, metrics) >= 0.9999)
      return 'water';
  }
  if (body.name === 'Terra' && renderer.earthPixels) {
    const { width, height, data } = renderer.earthPixels;
    const p = unit3(point);
    const x = Math.min(
      width - 1,
      Math.max(0, Math.floor((Math.atan2(p[1], p[0]) / (2 * Math.PI) + 0.5) * width)),
    );
    const y = Math.min(
      height - 1,
      Math.max(
        0,
        Math.floor((0.5 - Math.asin(Math.max(-1, Math.min(1, p[2]))) / Math.PI) * height),
      ),
    );
    const i = (y * width + x) * 4;
    return data[i + 2] > data[i + 1] * 1.18 ? 'water' : 'rock';
  }
  if (airless) return 'vacuum';
  return 'rock';
}
function impactView(renderer, body, now, projectile) {
  const effects = renderer.activeImpacts(body.id, now);
  const effect = (projectile ? effects.filter((e) => e.event.removed === projectile) : effects).at(
    -1,
  );
  if (!effect || effect.giant) return null;
  const normal = surfaceToWorld(body, effect.point, renderer.rotationTime(body, effect.event.time));
  const yaw = Math.atan2(normal[0], normal[1]);
  const pitch = Math.asin(Math.max(-1, Math.min(1, normal[2]))) - 1.05;
  const cameraMatrix = viewMatrix(yaw, pitch);
  const centre = [
    dot3(normal, cameraMatrix.slice(0, 3)),
    dot3(normal, cameraMatrix.slice(3, 6)) + 0.085,
  ];
  const age = impactAge(effect, now);
  const stage =
    age < 0
      ? 'APROXIMAÇÃO'
      : age < 0.22
        ? 'CONTATO'
        : age < 1.5
          ? 'ESCAVAÇÃO E EJEÇÃO'
          : age < 7
            ? renderer.impactMaterial(body, effect.point, effect.event) === 'vacuum'
              ? 'EJEÇÃO E EXPANSÃO DO VAPOR'
              : 'ASCENSÃO DA PLUMA'
            : age < 14
              ? 'QUEDA DO MATERIAL'
              : 'CRATERA E RESÍDUOS';
  return {
    effect,
    yaw,
    pitch,
    center: centre,
    zoom: Math.max(2.4, Math.min(10, 0.24 / effect.scale) / (1 + 0.6 * ease01(age / 6))),
    stage,
    age,
  };
}

export {
  beginImpactFrame,
  observeImpacts,
  activeImpacts,
  sceneImpacts,
  hasActiveEffects,
  impactMaterial,
  impactView,
};
