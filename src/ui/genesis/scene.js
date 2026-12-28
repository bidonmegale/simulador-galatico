import { KM_PER_AU } from '../../core/physics/units.js';
import { clamp, ease } from './timing.js';
export function genesisCamera({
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

export function drawScene(context, width, height, now, renderer, planetGraphics, frame) {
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
