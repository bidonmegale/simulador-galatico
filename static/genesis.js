// Gerado por build_offline.cjs a partir de src/infrastructure/browser/genesis.js
(function () {
  'use strict';

  // Orbital state uses AU, days and solar masses. Body radii stay in km.
  // See docs/tecnica/unidades.md for reference values and compatibility rounding.
  const KM_PER_AU = 149597870.7;
  const SECONDS_PER_DAY = 86400;
  const DAYS_PER_JULIAN_YEAR = 365.25;

  /** @param {number} auPerDay */
  function auPerDayToKmPerSecond(auPerDay) {
    return (auPerDay * KM_PER_AU) / SECONDS_PER_DAY;
  }

  // These scripts are loaded in stages. Resolve them on demand so late assets
  // and optional services work in the offline launcher and isolated render tests.
  const getCollisions = () => window.OrbitaCollisions;
  const getPlanetRenderer = () => window.OrbitaPlanetRenderer;

  // A visão normal e o cinema protegem a mesma janela de compressão que
  // pode ser revista em câmera lenta, com ao menos dez amostras por segundo.
  const contactClipSeconds = 3;
  const maxContactStepSeconds = 0.1;

  const slowMotion = 0.25;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ease = (x) => {
    x = clamp(x, 0, 1);
    return x * x * (3 - 2 * x);
  };
  // Only the host at contact and its short clock history are needed. The
  // renderer can reconstruct the material and every orbit from those inputs.
  // Never load a snapshot into the simulation or fire a second collision.
  function clipTime(clip, seconds) {
    const frames = clip.frames;
    const i = frames.findIndex((f) => f.seconds >= seconds);
    if (i < 0) return frames.at(-1).time;
    if (!i) return frames[0].time;
    const a = frames[i - 1];
    const b = frames[i];
    return a.time + ((b.time - a.time) * (seconds - a.seconds)) / (b.seconds - a.seconds);
  }
  function playbackRate(shot, replay, snapshot) {
    if (!shot) return null;
    if (replay || shot.evolving || shot.finished) return 0;
    if (!shot.event || shot.event.second_survivor) return shot.rate;
    const period = shot.disk.find((p) => p.group)?.period || 0.15;
    return Math.min(snapshot.speed, period * (0.004 + 0.038 * ease(shot.contactSeconds / 11)));
  }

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

  function advanceTimeline({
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
        scene.contactSeconds = Math.min(contactClipSeconds, scene.contactSeconds + dt * slowMotion);
      if (scene.contactSeconds >= contactClipSeconds) scene.playing = false;
      scene.seconds = scene.clip.start + scene.contactSeconds;
      scene.orbitTime = clipTime(scene.clip, scene.contactSeconds);
      state = { ...state, paused: !scene.playing, time: scene.orbitTime, bodies: [body] };
    } else if (!state.paused) {
      // Preserve the first compression even when a slow GPU misses frames.
      const step =
        scene.effect?.giant && scene.contactSeconds < contactClipSeconds && !renderer.reducedMotion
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
        last.seconds < contactClipSeconds &&
        (scene.contactSeconds - last.seconds >= 1 / 120 || scene.contactSeconds >= contactClipSeconds)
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

  function genesisCamera({
    width,
    height,
    seconds = 0,
    contact = null,
    progress = 0,
    diskReveal = 0,
    manual = false,
    yaw = 0.72,
    pitch = 0.28,
    reduced = false,
  }) {
    const reveal = contact == null ? 0 : ease(diskReveal);
    const breathe = ease((contact == null ? seconds : seconds - contact) / 7) * 0.06;
    const close = Math.min(width * 0.197, height * 0.251) * (1 + breathe);
    const wide = Math.min(width / 8.6, height / 9.8);
    const radius = close * (1 - reveal) + wide * reveal;
    const arc = contact == null ? 0 : ease(contact / 13);
    const drift =
      manual || reduced
        ? 0
        : contact == null
          ? 0.065 * ease(seconds / 7)
          : 0.065 * ease((seconds - contact) / 7) -
            0.34 * arc +
            0.16 * reveal +
            0.11 * ease(progress);
    const recoil =
      contact == null || reduced || manual
        ? 0
        : Math.exp(-contact * 3) * Math.sin(contact * 27) * Math.min(2.8, radius * 0.012);
    const base = height <= 620 ? 0.43 : width <= 760 ? 0.386 : 0.433;
    return {
      radius: reduced ? wide : radius,
      x: width * (manual || reduced ? 0.5 : 0.414 + 0.086 * reveal) + recoil,
      y: height * base + recoil * 0.4,
      yaw: yaw + drift,
      pitch: pitch + (manual || reduced ? 0 : 0.14 * arc - 0.22 * reveal),
    };
  }

  function drawScene(context, width, height, now, renderer, planetGraphics, frame) {
    const { scene, replay, state, body, moon, sequence, time, age, currentDisk, progress } = frame;
    const camera = genesisCamera({
      width,
      height,
      diskReveal: scene.diskReveal || 0,
      seconds: scene.seconds,
      contact: scene.event ? scene.contactSeconds : null,
      progress,
      manual: scene.manual,
      yaw: scene.yaw,
      pitch: scene.pitch,
      reduced: renderer.reducedMotion,
    });
    camera.radius *= scene.zoom;
    if (replay) {
      // Keep the actual collision site in the frame as the camera turns.
      const n = scene.event.normal;
      const cameraMatrix = planetGraphics.viewMatrix(camera.yaw, camera.pitch);
      const span = clamp(scene.effect.contactScale, 0.23, 0.82);
      const opening = ease((scene.contactSeconds - 0.7) / 2.3);
      camera.radius =
        (Math.min(width * 0.238, height * 0.207) * scene.zoom) / (span * (1.17 + 0.58 * opening));
      const frame = planetGraphics.mergingFrame(
        { ...scene.effect, pausedAt: null },
        body,
        scene.effect.born + scene.contactSeconds * 1000,
        renderer.tideSettings,
      );
      const anchor = ((frame?.radius ?? body.radius) / body.radius) * (1 + 0.35 * span);
      const coordinate = (i) =>
        n.reduce((sum, v, k) => sum + v * cameraMatrix[i + k], 0) * anchor * camera.radius;
      camera.x = width * 0.49 - coordinate(0);
      camera.y = height * (width <= 760 ? 0.365 : 0.43) + coordinate(3);
    }
    scene.progress = progress;
    let focusWeight = 0;
    if (scene.evolving && !scene.manual && !renderer.reducedMotion) {
      const first = ease((progress - 0.3) / 0.06) * (1 - ease((progress - 0.45) / 0.05));
      const last = ease((progress - 0.76) / 0.06) * (1 - ease((progress - 0.95) / 0.05));
      const seed = currentDisk.find((p) => p.group);
      const cooling = seed ? age / seed.settle : 0;
      const gather = sequence
        ? ease((cooling - 0.88) / 0.37) * (1 - ease((cooling - 1.49) / 0.4))
        : 0;
      const weight = sequence ? sequence.weight || gather : Math.max(first, last);
      const packet = sequence ? seed : currentDisk.find((p) => p.group === (last > first ? 2 : 1));
      camera.pitch += gather * 0.49 + (sequence?.weight || 0) * 0.52;
      if (packet && weight > 0) {
        focusWeight = weight;
        // Frame the actual growing moons, rather than forcing the parent into
        // every close-up. The minimum span prevents a zoom spike at coalescence.
        const margin = sequence?.focus ? 0.034 : 0.18;
        const cameraMatrix = planetGraphics.viewMatrix(camera.yaw, camera.pitch);
        const bounds = [
          [Infinity, -Infinity],
          [Infinity, -Infinity],
        ];
        const subjects =
          sequence?.focus ||
          (gather ? [packet] : currentDisk.filter((p) => p.group === packet.group));
        for (const part of subjects) {
          const structure = planetGraphics.debrisStructure(part, currentDisk, time);
          if (structure.radius < 0.001) continue;
          const position = planetGraphics.debrisFlight(
            { ...part, mean: structure.mean, orbitTime: scene.orbitTime },
            time,
          );
          for (let k = 0; k < 2; k++) {
            const q = position.reduce((sum, v, j) => sum + v * cameraMatrix[k * 3 + j], 0);
            bounds[k][0] = Math.min(bounds[k][0], q - structure.radius - margin);
            bounds[k][1] = Math.max(bounds[k][1], q + structure.radius + margin);
          }
        }
        if (Number.isFinite(bounds[0][0])) {
          const close = !!sequence?.focus;
          const zoom = Math.min(
            camera.radius * (close ? 29 : sequence ? 11 : width < 700 ? 2.8 : 3.8),
            (width * 0.72) / Math.max(close ? 0.35 : 0.98, bounds[0][1] - bounds[0][0]),
            (height * 0.45) /
              Math.max(close ? 0.216 : gather ? 0.87 : 1.7, bounds[1][1] - bounds[1][0]),
          );
          // Track before zooming so the encounter cannot leave the screen.
          camera.radius *= Math.pow(zoom / camera.radius, weight);
          const track = 1 - (1 - weight) ** 3;
          camera.x -= (bounds[0][0] + bounds[0][1]) * 0.5 * camera.radius * track;
          camera.y += (bounds[1][0] + bounds[1][1]) * 0.5 * camera.radius * track;
        }
      }
    }
    // Reconcile the slowed track with the satellite's true longitude before
    // moving in. The remnant and its moon then fit in the same field of view.
    let newborn;
    if (scene.finished && moon && sequence) {
      const position = moon.position.map(
        (v, k) => ((v - body.position[k]) * KM_PER_AU) / body.radius,
      );
      const [dx, dy, dz] = position;
      const plane = Math.hypot(dx, dy);
      const blend = ease(scene.finale / 2.8);
      const push = scene.manual ? 0 : ease((scene.finale - 1.25) / 2.65);
      newborn = { body: moon, position, blend, push };
      if (!scene.manual) {
        const yaw = Math.atan2(dx, dy) - Math.asin(Math.min(0.95, 1.62 / Math.max(0.001, plane)));
        const pitch = Math.atan2(dz, dx * Math.sin(yaw) + dy * Math.cos(yaw)) + 0.19;
        const turn = yaw - camera.yaw;
        camera.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * blend;
        camera.pitch += (pitch - camera.pitch) * blend;
        camera.radius += (Math.min(width * 0.21, height * 0.292) - camera.radius) * push;
        camera.x += (width * 0.265 - camera.x) * push;
        camera.y += (height * (width <= 760 ? 0.35 : 0.437) - camera.y) * push;
      }
    }
    scene.lastCamera = camera;
    const options = {
      time,
      orbitTime: scene.orbitTime,
      yaw: camera.yaw,
      pitch: camera.pitch,
      now,
      cinematic: true,
      viewport: [width, height],
      disk: currentDisk,
      lunarSequence: sequence,
      newborn,
      departing: scene.event?.second_survivor,
      projectile: scene.event?.second_survivor ? null : scene.projectile,
      thermalStart: scene.thermalStart,
      contactNormal: scene.event?.normal,
      contactSeconds: scene.event ? scene.contactSeconds : undefined,
    };
    if (scene.effect) {
      options.now = scene.effect.born + scene.contactSeconds * 1000;
      options.replayImpact = scene.effect;
    }
    if (scene.event && !scene.event.second_survivor) options.rotationTime = scene.spinTime;
    if (context.fillRect) {
      context.fillStyle = '#040915';
      context.fillRect(0, 0, width, height);
      planetGraphics.drawStarfield(context, width, height, camera.yaw, camera.pitch, 0.73);
    }
    renderer.drawGenesis(context, body, state.bodies, camera.x, camera.y, camera.radius, options);

    return focusWeight;
  }

  const fmt = (x, d = 1) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: d }).format(x);
  function updatePanel(
    { $, scrubber, evolveButton, progressBar, shot, renderer, focusWeight },
    frame,
  ) {
    const { scene, replay, state, body, lunar, moon, sequence, time, age, currentDisk, progress } =
      frame;
    const goal = lunar ? 1 : 2;
    const formed = lunar
      ? Number(!!moon && (!sequence || scene.finished))
      : scene.disk
          .filter((p) => p.group && time - p.born >= p.condense)
          .reduce((set, p) => set.add(p.group), new Set()).size;
    const missed =
      !scene.event &&
      state.bodies.some(
        (b) =>
          b.id === scene.source &&
          Math.hypot(...b.position.map((v, k) => v - body.position[k])) >
            (body.radius / KM_PER_AU) * 8,
      );
    const dispersed =
      scene.event && !scene.event.second_survivor && !scene.disk.length && scene.contactSeconds >= 9;
    const stage = scene.returned
      ? 'retorno'
      : dispersed
        ? 'disperso'
        : scene.event?.second_survivor
          ? 'rasante'
          : !scene.event
            ? '01'
            : scene.contactSeconds < 9
              ? '02'
              : (
                    scene.disk.some((p) => p.lunar)
                      ? age < (scene.disk.at(-1)?.settle || 0) * 2
                      : progress < 0.15
                  )
                ? '03'
                : formed < goal
                  ? '04'
                  : '05';
    const budget = scene.event?.ejecta_budget;
    const gas = body.environment?.model === 'giant';
    const projectile = state.bodies.find((p) => p.id === scene.source);
    const speed =
      scene.event?.speed_kms ??
      (projectile
        ? auPerDayToKmPerSecond(
            Math.hypot(...projectile.velocity.map((v, k) => v - body.velocity[k])),
          )
        : 0);
    const share = (band) => fmt((100 * budget[band].mass) / scene.event.ejected_mass_solar, 1) + '%';
    const count = currentDisk.filter((p) => p.group).length;
    const rain =
      sequence && currentDisk.some((p) => !p.group && age > getCollisions().rainDuration(p) * 0.56);
    const names = {
      retorno: 'O material retorna ao planeta',
      disperso: 'Impacto sem disco orbital',
      rasante: 'Os dois mundos se separam',
      '01': missed ? 'Passagem sem contato' : 'Encontro de mundos',
      '02':
        scene.contactSeconds < 2
          ? 'O instante da ruptura'
          : gas
            ? 'Vapor nas nuvens'
            : scene.contactSeconds < 5
              ? 'Pluma de impacto'
              : 'Material em voo',
      '03': rain
        ? 'Chuva de magma'
        : focusWeight > 0.4
          ? 'Primeiros núcleos'
          : 'Disco de rocha e vapor',
      '04': scene.stable
        ? 'Órbitas separadas'
        : sequence?.returning
          ? 'Queda dos aglomerados'
          : sequence?.flash
            ? 'Fusão de aglomerados'
            : 'A gravidade reúne',
      '05': 'Uma nova lua',
    };
    const descriptions = {
      retorno:
        'As marés dispersaram os aglomerados. A massa retornou ao planeta e nenhuma lua permaneceu em órbita.',
      disperso: budget
        ? share('fallback') +
          ' do material ejetado retorna ao planeta e ' +
          share('escape') +
          ' escapa.'
        : 'O choque não deixou um disco de detritos.',
      rasante:
        'O contato desviou as trajetórias. Os dois corpos conservam suas massas e seguem em movimento.',
      '01': missed
        ? 'O corpo passou ao largo. Tente um ângulo menor.'
        : 'Arraste para girar a câmera. Use a roda para aproximar ou afastar.',
      '02': gas
        ? 'O choque agita as camadas de gás.'
        : budget
          ? 'Da massa ejetada, ' +
            share('fallback') +
            ' retorna, ' +
            share('orbit') +
            ' entra em órbita e ' +
            share('escape') +
            ' escapa.'
          : 'A zona de contato se aquece e o material se espalha.',
      '03': rain
        ? 'O vapor condensa. Gotas de rocha fundida reentram ao longo do plano do disco.'
        : scene.evolving
          ? 'A poeira se concentra em torno de ' + count + ' núcleos além do limite de Roche.'
          : 'Parte dos detritos manteve velocidade lateral suficiente para circular em torno do planeta.',
      '04': scene.stable
        ? 'Os aglomerados restantes não se encontram em condições de fusão.'
        : sequence?.returning
          ? 'Os núcleos perderam sustentação orbital e retornam ao planeta.'
          : sequence?.flash
            ? 'O calor se concentra na junção das rochas. O núcleo maior incorpora o material da menor.'
            : count +
              ' aglomerados externos · limite de Roche a ' +
              fmt(getCollisions().rocheDistance(body) * KM_PER_AU, 0) +
              ' km do centro.',
      '05': moon
        ? fmt(moon.radius, 0) +
          ' km de raio · órbita a ' +
          fmt(moon.kepler.a * KM_PER_AU, 0) +
          ' km do centro · ' +
          fmt(moon.environment?.temperature_k || 0, 0) +
          ' K.'
        : 'A matéria ejetada formou novos satélites.',
    };
    $('genesis').setAttribute('data-phase', stage);
    $('genesis').setAttribute('data-replay', String(!!replay));
    $('genesis-replay').hidden =
      !scene.clip || shot.contactSeconds < contactClipSeconds || scene.evolving || scene.finished;
    $('genesis-replay').textContent = replay ? 'Voltar à cena' : '↺ Rever impacto';
    $('genesis-replay').setAttribute('aria-pressed', String(!!replay));
    scrubber.hidden = !replay;
    evolveButton.hidden = !!replay;
    $('genesis-camera').textContent = scene.manual ? 'Câmera livre' : 'Câmera de cinema';
    $('genesis-camera').setAttribute('aria-pressed', String(!scene.manual));
    if ($('genesis-phase').textContent !== names[stage])
      $('genesis-phase').textContent = names[stage];
    $('genesis-number').textContent =
      scene.returned || stage === 'disperso'
        ? 'Fim do encontro'
        : stage === 'rasante'
          ? 'Contato rasante'
          : stage + ' / 05';
    $('genesis-description').textContent = scene.error || descriptions[stage];
    $('genesis-clock').textContent = missed
      ? 'SEM CONTATO'
      : !scene.event
        ? 'EM APROXIMAÇÃO'
        : 'T + ' +
          (age < 1 / 24
            ? fmt(age * 1440, 1) + ' min'
            : age < 1
              ? fmt(age * 24, 2) + ' h'
              : age < DAYS_PER_JULIAN_YEAR
                ? fmt(age, 1) + ' dias'
                : fmt(age / DAYS_PER_JULIAN_YEAR, 1) + ' anos');
    $('genesis-speed').textContent = fmt(speed, 1) + ' km/s';
    $('genesis-moons').textContent = scene.finished && moon ? '1 / 1' : String(formed);
    const pre = scene.event?.pre_contact;
    const mass = pre ? pre.target.mass_solar + pre.projectile.mass_solar : body.mass;
    $('genesis-material').textContent = scene.event
      ? fmt((scene.event.ejected_mass_solar / Math.max(1e-30, mass)) * 100, 2) + '%'
      : '—';
    progressBar.value = progress;
    $('genesis-pause').textContent = state.paused
      ? scene.endPaused
        ? '▶ Retomar'
        : '▶ Continuar'
      : 'Ⅱ Pausar';
    $('genesis-pause').title = scene.endPaused ? 'Voltar ao laboratório e retomar a simulação' : '';
    const wait = renderer.reducedMotion ? 0 : Math.ceil(14 - scene.contactSeconds);
    evolveButton.disabled =
      scene.finished ||
      !scene.disk.some((p) => p.group) ||
      wait > 0 ||
      scene.evolving ||
      formed >= goal;
    evolveButton.textContent =
      scene.returned || scene.stable
        ? 'Sem lua em órbita'
        : dispersed
          ? 'Sem disco para acreção'
          : scene.evolving
            ? 'Evolução em curso…'
            : formed >= goal
              ? 'Formação concluída'
              : !scene.disk.length
                ? 'Observando a ejeção…'
                : wait > 0
                  ? 'Formação lunar em ' + wait + ' s'
                  : '▶ Assistir à formação das luas';
    $('genesis-timescale').textContent = scene.finished
      ? 'Resultado incorporado ao cenário'
      : scene.evolving
        ? 'Todo o sistema avança · órbitas em câmera lenta'
        : scene.disk.length
          ? 'Assistir à formação avança o tempo de todo o sistema'
          : 'Tempo da simulação · câmera lenta';
    if (replay) {
      const seconds = scene.contactSeconds.toFixed(2).replace('.', ',') + ' s';
      $('genesis-number').textContent = 'REPETIÇÃO';
      $('genesis-clock').textContent = seconds + ' / 3 s';
      scrubber.value = String(scene.contactSeconds);
      scrubber.setAttribute('aria-valuetext', seconds + ' de reprodução');
      $('genesis-description').textContent =
        'Arraste a barra para escolher o instante ou a cena para girar a câmera.';
      $('genesis-timescale').textContent = 'Câmera lenta · 0,25× · relógio do sistema parado';
      $('genesis-pause').textContent =
        scene.contactSeconds >= contactClipSeconds
          ? '↺ Repetir'
          : scene.playing
            ? 'Ⅱ Pausar'
            : '▶ Continuar';
      $('genesis-pause').title = 'Pausar ou retomar a reprodução (Espaço)';
    }
    for (let i = 1; i <= 5; i++)
      $('genesis-step-' + i).setAttribute('data-active', String(i <= Number(stage)));
  }

  function createGenesis({ getState, api, renderer }) {
    const $ = (id) => document.getElementById(id);
    const scrubber = /** @type {HTMLInputElement} */ ($('genesis-scrub'));
    const evolveButton = /** @type {HTMLButtonElement} */ ($('genesis-evolve'));
    const progressBar = /** @type {HTMLProgressElement} */ ($('genesis-progress'));
    const planetGraphics = getPlanetRenderer();
    let shot = null;
    let replay = null;
    let pausedFrame = null;
    function start(target, source) {
      const state = getState();
      const host = state.bodies.find((b) => b.id === target);
      const projectile = state.bodies.find((b) => b.id === source);
      if (!host || !projectile) return;
      replay = null;
      const gap = Math.max(
        0,
        Math.hypot(...projectile.position.map((v, k) => v - host.position[k])) -
          (host.radius + projectile.radius) / KM_PER_AU,
      );
      const speed = Math.hypot(...projectile.velocity.map((v, k) => v - host.velocity[k]));
      shot = {
        returnFocus: document.activeElement,
        target,
        source,
        title: projectile.name + ' → ' + host.name,
        projectile: JSON.parse(JSON.stringify(projectile)),
        thermalStart: host.environment
          ? { temperature: host.environment.temperature_k, dust: host.environment.impact_dust || 0 }
          : null,
        manual: false,
        born: state.time,
        last: 0,
        seconds: 0,
        contactSeconds: 0,
        rate: Math.max(1e-7, gap / Math.max(1e-12, speed) / 5),
        spinTime: renderer.rotationTime(host, state.time),
        yaw: 0.15,
        pitch: 0.52,
        zoom: 1,
        orbitTime: state.time,
        disk: [],
        pending: false,
        evolving: false,
      };

      openCinema();
    }
    function startStellar(stellar) {
      shot = {
        stellar,
        title: stellar.title,
        returnFocus: document.activeElement,
        manual: false,
        zoom: 1,
        yaw: stellar.yaw,
        pitch: 0.88,
        seconds: 0,
      };
      replay = null;
      openCinema();
    }
    function openCinema() {
      $('genesis').setAttribute('data-stellar', String(!!shot.stellar));
      $('genesis-result-label').textContent = shot.stellar ? 'Incorporado' : 'Luas';
      $('genesis-replay').hidden = true;
      scrubber.hidden = true;
      $('genesis').hidden = false;
      document.body.classList.toggle('genesis-active', true);
      $('genesis-title').textContent = shot.title;
      $('genesis').focus?.();
    }
    function close() {
      if (!shot) return;
      pausedFrame = null;
      const focus = shot.returnFocus;
      if (shot.stellar) $('genesis-pause').removeAttribute('disabled');
      shot.stellar?.leaveCinema();
      renderer.projectileSprite = null;
      pointers.clear();
      shot = null;
      replay = null;
      $('genesis').hidden = true;
      document.body.classList.toggle('genesis-active', false);
      focus?.focus?.({ preventScroll: true });
    }
    $('genesis-exit').onclick = close;
    function leaveReplay() {
      replay = null;
      pointers.clear();
      shot.last = 0;
      $('genesis-replay').focus?.({ preventScroll: true });
    }
    $('genesis-replay').onclick = () => {
      if (shot?.stellar) return shot.stellar.replay();
      if (replay) {
        leaveReplay();
        return;
      }
      if (!shot?.clip || shot.evolving || shot.finished || shot.contactSeconds < contactClipSeconds) return;
      pointers.clear();
      const n = shot.event.normal;
      replay = {
        ...shot,
        contactSeconds: 0,
        seconds: shot.clip.start,
        last: 0,
        lastCamera: null,
        playing: true,
        manual: false,
        zoom: 1,
        yaw: Math.atan2(-n[1], n[0]) + 0.25,
        pitch: 0.39,
      };
      scrubber.hidden = false;
      scrubber.focus?.({ preventScroll: true });
    };
    scrubber.oninput = () => {
      if (!replay) return;
      replay.playing = false;
      replay.contactSeconds = clamp(Number(scrubber.value), 0, contactClipSeconds);
    };
    function cameraMode(manual) {
      if (!shot) return;
      const scene = replay || shot;
      scene.yaw = scene.lastCamera?.yaw ?? scene.yaw;
      scene.pitch = scene.lastCamera?.pitch ?? scene.pitch;
      if (!manual && shot.stellar) {
        scene.yaw = shot.stellar.yaw;
        scene.pitch = 0.88;
        scene.zoom = 1;
      } else if (!manual) {
        const auto = genesisCamera({
          width: 1,
          height: 1,
          seconds: scene.seconds,
          contact: scene.event ? scene.contactSeconds : null,
          progress: scene.progress || 0,
          diskReveal: scene.diskReveal || 0,
          yaw: 0,
          pitch: 0,
          reduced: renderer.reducedMotion,
        });
        scene.yaw -= auto.yaw;
        scene.pitch -= auto.pitch;
        scene.zoom = 1;
      }
      scene.manual = manual;
      pointers.clear();
      $('genesis-camera').setAttribute('aria-pressed', String(!manual));
    }
    $('genesis-camera').onclick = () => {
      if (shot) cameraMode(!(replay || shot).manual);
    };
    $('genesis-pause').onclick = () => {
      if (shot?.stellar) return shot.stellar.pause();
      if (!shot) return;
      if (replay) {
        if (replay.contactSeconds >= contactClipSeconds) replay.contactSeconds = 0;
        replay.playing = !replay.playing;
        replay.last = 0;
        return;
      }
      const resume = getState().paused;
      if (shot.finished && resume && shot.endPaused) close();
      api('control', { paused: !resume }).catch(fail);
    };
    evolveButton.onclick = async () => {
      if (shot?.stellar) return shot.stellar.changeSpeed();
      if (replay || !shot?.disk.some((p) => p.group) || shot.evolving || shot.finished) return;
      const current = shot;
      current.error = null;
      current.evolving = true;
      current.displayTime = getState().time;
      current.fromTime = current.displayTime;
      current.toTime = current.displayTime;
      current.blend = 1;
      try {
        await api('control', { paused: false });
      } catch (e) {
        current.evolving = false;
        fail(e);
      }
    };
    function fail(error) {
      if (shot) shot.error = error.message;
      $('genesis-description').textContent = error.message;
    }
    // Pointer navigation is confined to the observation layer.
    const pointers = new Map();
    function pinchDistance() {
      const [first, second] = pointers.values();
      return Math.hypot(first.x - second.x, first.y - second.y);
    }
    $('genesis').addEventListener('pointerdown', (e) => {
      if (e.target !== $('genesis') || !shot) return;
      if (!(replay || shot).manual) cameraMode(true);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      $('genesis').setPointerCapture?.(e.pointerId);
    });
    $('genesis').addEventListener('pointermove', (e) => {
      const pointer = pointers.get(e.pointerId);
      if (!pointer || !shot) return;
      const scene = replay || shot;
      const before = pointers.size === 2 ? pinchDistance() : 0;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size > 1) {
        if (before > 0) scene.zoom = clamp((scene.zoom * pinchDistance()) / before, 0.35, 4);
        return;
      }
      scene.yaw += (e.clientX - pointer.x) * 0.004;
      scene.pitch = clamp(scene.pitch + (e.clientY - pointer.y) * 0.004, -1.3, 1.3);
    });
    $('genesis').addEventListener('pointerup', (e) => pointers.delete(e.pointerId));
    $('genesis').addEventListener('pointercancel', (e) => pointers.delete(e.pointerId));
    $('genesis').addEventListener(
      'wheel',
      (e) => {
        if (!shot) return;
        e.preventDefault();
        const scene = replay || shot;
        if (!scene.manual) cameraMode(true);
        scene.zoom = clamp(scene.zoom * Math.exp(-15e-4 * e.deltaY), 0.35, 4);
      },
      { passive: false },
    );
    $('genesis').addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (replay) leaveReplay();
        else close();
      }
    });
    function rate(snapshot) {
      return shot?.stellar ? 0 : playbackRate(shot, replay, snapshot);
    }
    function render(context, width, height, now) {
      if (!shot) return false;
      if (shot.stellar) {
        const scene = shot;
        const time = scene.stellar.advance(now);
        const camera = genesisCamera({
          width,
          height,
          ...time,
          manual: scene.manual,
          yaw: scene.yaw,
          pitch: scene.pitch,
          reduced: renderer.reducedMotion,
        });
        camera.radius *= scene.zoom;
        scene.lastCamera = camera;
        context.fillStyle = '#040915';
        context.fillRect(0, 0, width, height);
        planetGraphics.drawStarfield(context, width, height, camera.yaw, camera.pitch, 0.73);
        scene.stellar.render(context, width, height, now, { ...camera, zoom: scene.zoom });
        scene.stellar.panel(scene.manual);
        return true;
      }
      const scene = replay || shot;
      const state = getState();
      const body = replay ? scene.clip.body : state.bodies.find((b) => b.id === scene.target);
      if (!body) {
        close();
        return false;
      }

      // O cinema ocupa o Canvas inteiro. Em pausa, conserve o quadro nele
      // até mudar a câmera, o instante, o cenário ou uma textura assíncrona.
      const paused = replay ? !replay.playing : state.paused;
      if (paused && scene.event && !scene.evolving && !scene.pending) {
        const inputs = [
          context,
          width,
          height,
          window.devicePixelRatio,
          scene,
          scene.contactSeconds,
          scene.yaw,
          scene.pitch,
          scene.zoom,
          scene.manual,
          scene.error,
          state.time,
          state.revision,
          renderer.available,
          renderer.earthReady,
          renderer.materialRevision,
          renderer.reducedMotion,
          renderer.tideSettings,
        ];
        if (pausedFrame && inputs.every((value, index) => value === pausedFrame[index])) {
          scene.last = now;
          return true;
        }
        pausedFrame = inputs;
      } else pausedFrame = null;

      const frame = advanceTimeline({
        scene,
        replay,
        state,
        body,
        now,
        renderer,
        planetGraphics,
        collisions: getCollisions(),
        api,
        getState,
        isCurrent: (current) => shot === current,
        fail,
      });
      const focusWeight = drawScene(context, width, height, now, renderer, planetGraphics, frame);
      $('genesis').setAttribute('data-focus', String(focusWeight > 0.05));
      updatePanel({ $, scrubber, evolveButton, progressBar, shot, renderer, focusWeight }, frame);
      return true;
    }
    return {
      start,
      startStellar,
      close,
      rate,
      render,
      get active() {
        return !!shot;
      },
    };
  }

  window.OrbitaGenesisCamera = genesisCamera;
  window.createOrbitaGenesis = createGenesis;

})();
