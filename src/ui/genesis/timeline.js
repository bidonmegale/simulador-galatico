import { DAYS_PER_JULIAN_YEAR } from '../../core/physics/units.js';
import { maxContactStepSeconds } from '../../rendering/planets/timing.js';
import { clipDuration, slowMotion, clamp, ease, clipTime } from './timing.js';
// The engine can resolve several conjunctions in one time step. Keep
// presentation copies at the slow orbital clock until each pair has met.
function lunarSequence(sequence, body, time, stepDays, moon, empty, reducedMotion, planetGraphics) {
  const seeds = sequence.disk.filter((p) => p.lunar && p.group);
  if (!seeds.length || reducedMotion || (!sequence.evolving && !sequence.finished)) return null;
  const tracks = (sequence.tracks ??= new Map(seeds.map((p) => [p.body_id, { ...p }])));
  const pair = (body.lunar_contacts || []).find((c) => tracks.has(c.id) && tracks.has(c.survivor));
  if (!pair && empty && tracks.size) {
    // A merger inside the Roche limit can return all its mass to the
    // planet. Finish the recorded encounters before showing the fallback.
    sequence.fallback = Math.min(1, (sequence.fallback || 0) + stepDays / 3.6);
    const disk = [];
    for (const p of tracks.values()) {
      if (p.body_id === moon?.id) {
        disk.push(p);
        continue;
      }
      const t = ease(sequence.fallback);
      if (t === 1) {
        tracks.delete(p.body_id);
        continue;
      }
      disk.push({
        ...p,
        a: p.a * (1 - t) + 0.97 * t,
        mean: p.mean + 3.7 * t * t,
        chunk_radius: p.chunk_radius * (1 - t ** 4),
        fall: t,
      });
    }
    return { disk, returning: disk.some((p) => p.fall != null) };
  }
  if (!pair || time < pair.time) return { disk: [...tracks.values()] };
  const a = tracks.get(pair.survivor);
  const b = tracks.get(pair.id);
  const phase = (p) => p.mean + (2 * Math.PI * sequence.orbitTime) / p.period;
  const gap = phase(b) - phase(a);
  const arc = Math.atan2(Math.sin(gap), Math.cos(gap));
  const contact = 2 * Math.asin(Math.min(1, (a.chunk_radius + b.chunk_radius) / (a.a + b.a)));
  const shot = (sequence.encounter ??= { elapsed: 0, arc });
  shot.elapsed += stepDays;
  const hero = tracks.size === seeds.length || tracks.size === 2;
  const t = Math.min(1, shot.elapsed / (hero ? 5.3 : 2.65));
  const approach = ease(t / 0.56);
  const transfer = ease((t - 0.63) / 0.25);
  const volume = a.chunk_radius ** 3 + b.chunk_radius ** 3;
  const share = b.chunk_radius ** 3 / volume;
  const distance = arc - 2 * Math.PI * Math.round((arc - shot.arc) / (2 * Math.PI));
  const compression = ease((t - 0.56) / 0.09);
  const strain = compression * (1 - ease((t - 0.66) / 0.28));
  const delta =
    (distance * (1 - approach) + (Math.sign(shot.arc) || 1) * contact * approach) *
    (1 - 0.2 * compression) *
    (1 - transfer);
  const heat = ease((t - 0.56) / 0.04) * (1 - ease((t - 0.64) / 0.36));
  const common = a.a + (b.a - a.a) * share;
  const left = {
    ...a,
    a: a.a + (common - a.a) * approach,
    strain,
    contactHeat: heat,
    mean: a.mean + share * (distance - delta),
    chunk_radius: Math.cbrt(volume * (1 - share + share * transfer)),
  };
  const right = {
    ...b,
    a: b.a + (common - b.a) * approach,
    strain,
    contactHeat: heat,
    mean: b.mean - (1 - share) * (distance - delta),
    chunk_radius: b.chunk_radius * Math.cbrt(1 - transfer),
  };
  const disk = [...tracks.values()].filter((p) => p !== a && p !== b);
  disk.push(left);
  if (right.chunk_radius > 0) disk.push(right);
  const position = planetGraphics.debrisFlight({ ...left, orbitTime: sequence.orbitTime }, time);
  const tangent = a.v.map((v, k) => v * Math.cos(phase(left)) - a.u[k] * Math.sin(phase(left)));
  left.axis = right.axis = tangent;
  const flash = {
    ...pair,
    position,
    tangent,
    approach_sign: -(Math.sign(shot.arc) || 1),
    attached: true,
    merge: transfer,
    progress: 0.46 + ((t - 0.56) * 0.54) / 0.44,
  };
  if (t === 1) {
    tracks.set(pair.survivor, left);
    tracks.delete(pair.id);
    sequence.encounter = null;
  }
  return {
    disk,
    flash,
    focus: [left, right],
    weight: (hero ? 1 : 0.18) * ease(t / 0.51) * (1 - ease((t - 0.76) / 0.24)),
  };
}

export function advanceTimeline({
  scene,
  replay,
  state,
  body,
  now,
  renderer,
  planetGraphics,
  collisions,
  api,
  getState,
  isCurrent,
  fail,
}) {
  const dt = scene.last ? clamp((now - scene.last) / 1000, 0, 0.5) : 0;
  scene.last = now;
  if (replay) {
    if (scene.playing)
      scene.contactSeconds = Math.min(clipDuration, scene.contactSeconds + dt * slowMotion);
    if (scene.contactSeconds >= clipDuration) scene.playing = false;
    scene.seconds = scene.clip.start + scene.contactSeconds;
    scene.orbitTime = clipTime(scene.clip, scene.contactSeconds);
    state = { ...state, paused: !scene.playing, time: scene.orbitTime, bodies: [body] };
  } else if (!state.paused) {
    // Preserve the first compression even when a slow GPU misses frames.
    const step =
      scene.effect?.giant && scene.contactSeconds < clipDuration && !renderer.reducedMotion
        ? Math.min(dt, maxContactStepSeconds)
        : dt;
    scene.seconds += step;
    if (scene.event) scene.contactSeconds += step;
  }
  if (!scene.event) {
    const event = state.events.find(
      (e) =>
        e.survivor === scene.target &&
        (e.removed === scene.source || e.second_survivor === scene.source) &&
        e.time >= scene.born,
    );
    if (event) {
      scene.event = event;
      scene.spinTime = event.time;
      scene.disk = (body.impact_disk || [])
        .filter((p) => p.batch === event.ejecta_batch)
        .map((p) => ({ ...p }));
      scene.effect = renderer.activeImpacts(body.id).find((e) => e.event.id === event.id);
      scene.orbitTime = state.time;
      if (scene.effect?.projectile && !event.second_survivor && !renderer.reducedMotion) {
        scene.clip = {
          body: JSON.parse(JSON.stringify(body)),
          start: scene.seconds,
          frames: [{ seconds: 0, time: event.time }],
        };
      }
    }
  }
  if (!replay && scene.clip) {
    const last = scene.clip.frames.at(-1);
    if (
      last.seconds < clipDuration &&
      (scene.contactSeconds - last.seconds >= 1 / 120 || scene.contactSeconds >= clipDuration)
    ) {
      scene.clip.frames.push({ seconds: scene.contactSeconds, time: state.time });
    }
  }
  if (scene.evolving && !scene.encounter && !state.paused) {
    scene.blend = Math.min(1, scene.blend + dt / 0.7);
    scene.displayTime = scene.fromTime + (scene.toTime - scene.fromTime) * ease(scene.blend);
  }
  const lunar = scene.disk.some((p) => p.lunar);
  const moon = lunar && state.bodies.find((b) => b.impact_origin?.batch === scene.disk[0].batch);
  const empty =
    lunar &&
    scene.blend >= 1 &&
    !body.impact_disk?.some((p) => p.batch === scene.disk[0].batch && p.group);
  // While decades pass, angular motion is deliberately slowed so mergers can be read.
  if (!state.paused && !scene.finished)
    scene.orbitTime = scene.evolving
      ? scene.orbitTime + dt * (scene.disk[0]?.period || 1) * 0.035
      : state.time;
  const sequence = lunarSequence(
    scene,
    body,
    scene.displayTime,
    state.paused ? 0 : dt,
    moon,
    empty,
    renderer.reducedMotion,
    planetGraphics,
  );
  if (scene.evolving && !sequence?.flash && !sequence?.returning) {
    const end = moon
      ? moon.impact_origin.formed
      : Math.max(...scene.disk.filter((p) => p.group).map((p) => p.born + p.condense));
    if (empty || (!lunar && scene.displayTime >= end)) {
      scene.returned = empty && !moon;
      scene.evolving = false;
      scene.finished = true;
      scene.finale = 0;
      scene.displayTime = state.time;
    } else if (!state.paused && !scene.pending && scene.blend >= 1) {
      const elapsed = state.time - scene.event.time;
      const settle = scene.disk.find((p) => p.group)?.settle || 0;
      const packets = state.bodies.filter(
        (p) => p.debris?.batch === scene.disk[0].batch && p.debris.group,
      );
      const next = collisions.nextConjunction(packets);
      // Resolve the rain and cooling first. Then step to the actual next
      // conjunction rather than searching the calendar in fixed increments.
      if (lunar && elapsed >= 2 * settle && !next) {
        scene.stable = true;
        scene.evolving = false;
        scene.finished = true;
        scene.finale = 0;
      } else {
        scene.pending = true;
        scene.fromTime = scene.displayTime;
        const step =
          elapsed < 2 * settle && !renderer.reducedMotion
            ? settle / 11
            : (next?.at ?? end) - state.time + 0.00001;
        const jump =
          step <= 365
            ? api('lab-step', { days: clamp(step, 0.01, 365) })
            : api('time-jump', { years: clamp(step / DAYS_PER_JULIAN_YEAR, 1, 100) });
        jump
          .then(() => {
            scene.toTime = getState().time;
            scene.blend = 0;
          })
          .catch((error) => {
            if (isCurrent(scene)) {
              scene.evolving = false;
              fail(error);
            }
          })
          .finally(() => (scene.pending = false));
      }
    }
  }
  if (scene.finished && !state.paused) {
    scene.finale += dt;
    if (scene.finale >= 4 && !scene.endPaused) {
      scene.endPaused = true;
      api('control', { paused: true }).catch(fail);
    }
  }
  const time = scene.evolving ? scene.displayTime : state.time;
  const age = scene.event ? Math.max(0, time - scene.event.time) : 0;
  let currentDisk = lunar
    ? (body.impact_disk || []).filter((p) => p.batch === scene.disk[0].batch)
    : scene.disk;
  if (sequence) {
    // The next snapshot can already have removed a whole stream. Keep its
    // presentation copy until the interpolated clock reaches the landing.
    const inner = scene.disk.filter((p) => !p.group && age < collisions.rainDuration(p));
    currentDisk = [...inner, ...sequence.disk];
  }
  const initialSeeds = scene.disk.filter((p) => p.group).length;
  const progress =
    lunar && initialSeeds
      ? clamp(
          (initialSeeds - currentDisk.filter((p) => p.group).length) /
            Math.max(1, initialSeeds - 1),
          0,
          1,
        )
      : scene.disk.length
        ? clamp(age / Math.max(...scene.disk.map((p) => p.condense)), 0, 1)
        : 0;
  if ((scene.evolving || scene.finished) && !state.paused)
    scene.diskReveal = Math.min(1, (scene.diskReveal || 0) + dt / 7);

  return { scene, replay, state, body, lunar, moon, sequence, time, age, currentDisk, progress };
}
