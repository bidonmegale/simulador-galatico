/** @import {TimeJump, Evolve} from '../../types/commands' */
import { pairMagnification } from './stellar-views.js';
import { stellarViewSystem } from './centauri.js';
import { orbitalReference } from '../../domain/stars/stellar-pair.js';
import {
  createLocalSimulation,
  createTimePlayback,
  getPlanetRenderer,
  getTimeWorker,
} from '../../infrastructure/browser/services.js';
import { sceneFlows } from './feeding-scene.js';
import { speedPercent } from './numeric-controls.js';
import { G, SECONDS_PER_DAY } from '../../core/physics/units.js';
const minimumOrbitSeconds = 24;

export function createClockController({
  simulationSession,
  galaxyState,
  navigationState,
  surfaceState,
  sceneState,
  localSimulation,
  $,
  planetRenderer,
  AU,
  number,
  genesis,
  labUI,
  smoothRange,
  acceptState,
  cross,
  bodyVisualRadius,
}) {
  function stellarSpeedLimit(snapshot, system, center, scale, cameraDistance) {
    if (!system) return snapshot.speed;
    const shot = sceneState.stellarShot;
    const liveView = shot?.binary && !shot.draft;
    if (!liveView && !system.stars.includes(center)) return snapshot.speed;

    const magnification =
      !sceneState.stellarPreview &&
      !navigationState.following &&
      navigationState.stellarView === 'all' &&
      !sceneState.realScale
        ? pairMagnification(system)
        : 1;
    let limit = snapshot.speed;
    for (const orbit of system.orbits) {
      const { distanceAu, periodDays, separation, relative } = orbit;
      if (!(distanceAu > 0)) continue;
      // A bancada enquadra o sistema com câmera própria, independente do zoom orbital.
      const apparentDistance = distanceAu * (orbit === system.inner ? magnification : 1);
      const visibility = liveView
        ? 1
        : smoothRange(4, 20, apparentDistance * scale) *
          (1 - smoothRange(0.5, 1.2, apparentDistance / cameraDistance));
      if (visibility <= 0) continue;
      // O período protege a volta inteira. A velocidade angular também limita
      // a passagem pelo periastro e as trajetórias abertas, sem período.
      const angularSpeed = Math.hypot(...cross(separation, relative)) / distanceAu ** 2;
      const daysPerTurn = Math.min(periodDays ?? Infinity, (2 * Math.PI) / angularSpeed);
      limit = Math.min(limit, daysPerTurn / (minimumOrbitSeconds * visibility));
    }
    return limit;
  }

  function surfaceWorld(snapshot) {
    if (
      !$('surface-dialog').open ||
      surfaceState.impactRotation != null ||
      !snapshot.bodies.some((body) => body.binary_companion)
    )
      return null;
    return snapshot.bodies.find(
      (body) => body.id === surfaceState.surfaceBody && ['planet', 'moon'].includes(body.kind),
    );
  }
  function adaptiveSpeedLimit(snapshot) {
    const base = snapshot.speed;
    const world = surfaceWorld(snapshot);
    if (world && simulationSession.adaptiveTime && navigationState.viewMode === 'solar')
      return Math.min(base, Math.abs(getPlanetRenderer().profile(world).period) / 60);
    if (
      !simulationSession.adaptiveTime ||
      navigationState.viewMode !== 'solar' ||
      ($('surface-dialog').open && surfaceState.impactRotation == null)
    )
      return base;
    const root = snapshot.bodies.find((b) => b.id === navigationState.systemRoot);
    const focus =
      (navigationState.following &&
        snapshot.bodies.find((b) => b.id === navigationState.selected)) ||
      root;
    const center =
      focus ||
      snapshot.bodies.find((b) => b.id === navigationState.stellarView && b.kind === 'star') ||
      snapshot.bodies.find((b) => b.id === 'sun');
    if (!center) return base;
    // Brake for the destination before arriving; accelerate only as the camera
    // actually moves away. The same distance serves wheel, pinch and buttons.
    const cameraDistance = Math.max(
      1e-9,
      Math.min(navigationState.distance, navigationState.targetDistance),
    );
    const focal = Math.max(1, Math.min(sceneState.width, sceneState.height)) * 1.16;
    const scale = focal / cameraDistance;
    const system = stellarViewSystem(snapshot);
    let limit = stellarSpeedLimit(snapshot, system, center, scale, cameraDistance);
    const tripleOverview =
      system &&
      !focus &&
      !sceneState.stellarPreview &&
      navigationState.stellarView === 'all' &&
      system.tertiaryHost;
    // Na bancada a distância da câmera do horizonte não indica o tamanho
    // do par. Proteger também a queda radial e a cauda após uma ruptura.
    if (snapshot.bodies.some((b) => b.kind === 'black_hole')) {
      for (const { donor, hole, overflow } of sceneFlows(snapshot)) {
        if (!overflow || (!sceneState.stellarPreview && center !== hole && center !== donor))
          continue;
        const distance = Math.hypot(...donor.position.map((x, k) => x - hole.position[k]));
        const visibility = sceneState.stellarShot?.binary
          ? 1
          : smoothRange(4, 20, distance * scale);
        if (!visibility) continue;
        const period =
          2 * Math.PI * Math.sqrt(distance ** 3 / (G * (hole.mass + (donor.mass ?? 0))));
        limit = Math.min(limit, period / (minimumOrbitSeconds * visibility));
      }
    }
    if (center.kind === 'star' || (focus && ['planet', 'moon'].includes(focus.kind))) {
      // Stars also center the system without explicit tracking. Ignore the
      // enlarged map marker so distant stars never slow the overview.
      const radius =
        center.kind === 'star' ? (center.radius / AU) * scale : bodyVisualRadius(center, { scale });
      const detail = smoothRange(8, 120, radius);
      for (const stream of center.impact_streams || []) {
        if (stream.fate === 'fallback' && detail > 0)
          limit = Math.min(limit, stream.duration / (9 * detail));
      }
      const period = Math.abs(getPlanetRenderer().profile(center).period);
      // A detailed globe takes at least a minute per revolution.
      if (detail > 0 && period > 0) limit = Math.min(limit, period / (60 * detail));
    }
    // Give a launched world several seconds to traverse one target radius.
    // This caps the shared playback clock only while the pair is closing.
    for (const source of snapshot.bodies) {
      const small = source.parent && ['asteroid', 'comet'].includes(source.kind);
      // O brilho acompanha o voo sem frear o relógio do laboratório.
      if (small && source.id.startsWith('meteor-')) continue;
      if (!small && (!source.disruptive || !['planet', 'moon'].includes(source.kind))) continue;
      const host = snapshot.bodies.find((b) => b.id === source.parent);
      if (!host || !(focus?.id === host.id || focus?.id === source.id)) continue;
      const offset = source.position.map((v, k) => v - host.position[k]);
      const velocity = source.velocity.map((v, k) => v - host.velocity[k]);
      const radii = (Math.hypot(...offset) * AU) / Math.max(host.radius, source.radius);
      if (
        offset.reduce((sum, v, k) => sum + v * velocity[k], 0) < 0 &&
        radii < (small ? 3 : planetRenderer.tideSettings.startRadii)
      ) {
        // Give a nearby projectile a visible approach without slowing a distant orbit.
        const seconds = small ? 2 * smoothRange(8, 90, bodyVisualRadius(host, { scale })) : 5;
        if (seconds > 0)
          limit = Math.min(limit, host.radius / (AU * Math.hypot(...velocity) * seconds));
      }
    }
    for (const body of snapshot.bodies) {
      if (
        root
          ? body.parent !== root.id || body.kind !== 'moon'
          : body.parent || body.kind !== 'planet'
      )
        continue;
      if (body.id === center.id) continue;
      // Medir o tamanho da órbita a partir da hospedeira. A separação
      // entre as estrelas não torna visíveis os planetas de Próxima.
      const reference = tripleOverview ? orbitalReference(system, body) : center;
      const offset = body.position.map((v, k) => v - reference.position[k]);
      const radius = Math.hypot(...offset);
      const pixels = radius * scale;
      // Smooth visibility weights avoid rate jumps at the edge of the view and
      // keep distant catalogue moons from governing a close-up of the planet.
      const visibility =
        smoothRange(4, 20, pixels) * (1 - smoothRange(0.5, 1.2, radius / cameraDistance));
      if (visibility <= 0) continue;
      const velocity = body.velocity.map((v, k) => v - reference.velocity[k]);
      const screenSpeed = Math.hypot(...velocity) * scale;
      const angularSpeed =
        radius > 0 ? Math.hypot(...cross(offset, velocity)) / (radius * radius) : 0;
      if (screenSpeed > 0) limit = Math.min(limit, 100 / (screenSpeed * visibility));
      if (angularSpeed > 0)
        limit = Math.min(limit, (2 * Math.PI) / (minimumOrbitSeconds * angularSpeed * visibility));
    }
    return limit;
  }
  localSimulation.playbackSpeed = (snapshot, elapsed) => {
    // A compilação no primeiro acesso pode durar vários segundos. Desconte
    // a espera do relógio automático sem mudar a pausa ou a velocidade salva.
    if (galaxyState.switchingSystem) return 0;
    if (genesis.active) return genesis.rate(snapshot);
    if (sceneState.stellarShot?.playing) return 0;
    const limit = adaptiveSpeedLimit(snapshot);
    const bypass =
      !simulationSession.adaptiveTime ||
      navigationState.viewMode !== 'solar' ||
      ($('surface-dialog').open && surfaceState.impactRotation == null && !surfaceWorld(snapshot));
    // Braking is immediate to prevent a fast spin on arrival. Recovery is gradual
    // and multiplicative, so going back from minutes/s to days/s feels continuous.
    if (
      bypass ||
      simulationSession.effectivePlaybackSpeed === null ||
      limit <= simulationSession.effectivePlaybackSpeed
    )
      simulationSession.effectivePlaybackSpeed = limit;
    else if (!snapshot.paused)
      simulationSession.effectivePlaybackSpeed = Math.exp(
        Math.log(simulationSession.effectivePlaybackSpeed) +
          (Math.log(limit) - Math.log(simulationSession.effectivePlaybackSpeed)) *
            (1 - Math.exp(-elapsed / 1.2)),
      );
    return simulationSession.effectivePlaybackSpeed;
  };
  function updateSpeedSlider(actual, formatted) {
    const slider = $('speed');
    const adaptive = simulationSession.adaptiveTime;
    if (slider.disabled !== adaptive) {
      slider.disabled = adaptive;
      slider.step = adaptive ? 'any' : '1';
    }
    if (adaptive) {
      // A escala manual começa em 0,1 dia/s. O logaritmo em segundos
      // mantém visíveis as velocidades menores e inclui zero na escala.
      const maximum = simulationSession.snapshot.speed;
      slider.value =
        (100 * Math.log1p(actual * SECONDS_PER_DAY)) / Math.log1p(maximum * SECONDS_PER_DAY);
      slider.ariaValueText = formatted;
    } else {
      slider.ariaValueText = null;
      if (document.activeElement !== slider) slider.value = speedPercent(actual);
    }
  }

  function updateAdaptiveTime() {
    if (!simulationSession.snapshot) return;
    const limit = adaptiveSpeedLimit(simulationSession.snapshot);
    const speed = Math.min(limit, simulationSession.effectivePlaybackSpeed ?? limit);
    const active =
      simulationSession.adaptiveTime &&
      navigationState.viewMode === 'solar' &&
      (!$('surface-dialog').open || !!surfaceWorld(simulationSession.snapshot));
    const actual = active ? speed : simulationSession.snapshot.speed;
    const formatted =
      actual < 1 / 24
        ? `${number(actual * 1440, 1)} min/s`
        : actual < 1
          ? `${number(actual * 24, 1)} h/s`
          : `${number(actual, 1)} dias/s`;
    updateSpeedSlider(actual, formatted);
    $('adaptive-time').checked = simulationSession.adaptiveTime;
    $('effective-speed').textContent = simulationSession.snapshot.paused
      ? 'Pausado'
      : `Efetiva: ${formatted}`;
    $('effective-speed').title = active
      ? 'O zoom e o movimento dos corpos limitam o avanço de todo o sistema.'
      : 'Velocidade manual. A adaptação está desligada ou suspensa nesta vista.';
  }

  let toastTimer;
  function toast(message) {
    $('toast').textContent = message;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($('toast').hidden = true), 4200);
  }
  /**
   * @param {[data: TimeJump, path: 'time-jump'] | [data: Evolve, path?: 'lab-action']} args
   */
  async function advanceTimeInWorker(...args) {
    const [data, command] = args;
    const path = command ?? 'lab-action';
    const seconds = data.replaySeconds ?? 0;
    if (!Number.isFinite(seconds) || seconds < 0 || seconds > 3600 || (seconds > 0 && seconds < 1))
      throw new Error('A reprodução deve durar de 1 segundo a 60 minutos.');
    const replay = seconds > 0;
    const snapshot = localSimulation.request('state');
    let worker;
    let url;
    let timer;
    let release;
    const releaseFrame = () => release?.();
    let closed = false;
    let rejectWorker;
    const cancellation = new Error('Avanço cancelado pela troca de cenário.');
    simulationSession.cancelTimeAdvance = () => {
      closed = true;
      rejectWorker?.(cancellation);
      releaseFrame();
    };
    let skip = false;
    let previousPercent = 0;
    const fields = ['game-years', 'game-time-mode', 'game-replay-duration', 'game-replay-unit'];
    const disabled = fields.map((id) => $(id).disabled);
    fields.forEach((id) => ($(id).disabled = true));
    $('game-time-progress').hidden = false;
    $('game-time-bar').value = 0;
    $('game-time-status').textContent = replay ? 'Preparando evolução…' : 'Calculando avanço…';
    $('game-time-skip').hidden = !replay;
    $('game-time-skip').onclick = () => {
      skip = true;
      simulationSession.timePlayback = null;
      planetRenderer.playbackRotation = null;
      clearTimeout(timer);
      releaseFrame();
      $('game-time-skip').hidden = true;
    };
    const progress = (value) => {
      $('game-time-bar').value = value.percent;
      if (value.percent % 10 === 0)
        $('game-time-status').textContent =
          `${number(value.percent, 0)}% · ${number((data.years * value.percent) / 100, 0)} de ${number(data.years, 0)} anos`;
      if (path === 'time-jump')
        $('galaxy-step').textContent = `Avançando · ${number(value.percent, 0)}%`;
      else labUI.progress(value);
    };
    const showFrame = async (frame, ready = () => {}) => {
      if (closed) throw cancellation;
      if (skip) {
        ready();
        progress(frame.progress);
        return;
      }
      if (!simulationSession.timePlayback)
        simulationSession.timePlayback = createTimePlayback(
          snapshot,
          data.years,
          seconds,
          getPlanetRenderer().profile,
          planetRenderer.reducedMotion,
        );
      const duration = seconds * 10 * (frame.progress.percent - previousPercent);
      previousPercent = frame.progress.percent;
      acceptState(
        simulationSession.timePlayback.begin(frame.state, performance.now(), duration),
        true,
      );
      planetRenderer.playbackRotation = simulationSession.timePlayback.rotation;
      // Calculate the following snapshot while the current transition is drawn.
      ready();
      await new Promise((resolve) => {
        release = resolve;
        timer = setTimeout(resolve, duration);
      });
      release = null;
      if (closed) throw cancellation;
      if (!skip && simulationSession.timePlayback) {
        simulationSession.timePlayback.sample(simulationSession.timePlayback.started + duration);
        simulationSession.snapshot = simulationSession.timePlayback.finish();
      }
      progress(frame.progress);
    };
    try {
      if (typeof Worker !== 'undefined' && getTimeWorker()) {
        try {
          url = URL.createObjectURL(new Blob([getTimeWorker()], { type: 'text/javascript' }));
          worker = new Worker(url);
        } catch {
          if (url) URL.revokeObjectURL(url);
          url = null;
        }
      }
      if (!worker) {
        // Use an isolated engine so failures preserve the original scenario here too.
        const simulation = createLocalSimulation();
        simulation.request('resume', snapshot);
        simulation.request('tides', localSimulation.tideSettings);
        simulation.onTimeProgress = progress;
        if (replay) return await simulation.replayYears(path, data, showFrame);
        if (command === 'time-jump') return simulation.request('time-jump', data);
        return simulation.request('lab-action', data);
      }
      return await new Promise((resolve, reject) => {
        rejectWorker = reject;
        const record = !replay && localSimulation.recordTiming;
        let frames = Promise.resolve();
        worker.onmessage = async (event) => {
          if (closed) return;
          const result = event.data;
          try {
            if (result.frame) {
              frames = frames.then(() =>
                showFrame(result.frame, () => worker.postMessage({ nextFrame: true })),
              );
              frames.catch(reject);
              return;
            }
            if (result.progress) {
              progress(result.progress);
              return;
            }
            if (result.error) reject(new Error(result.error));
            else {
              if (record && Number.isFinite(result.workerMs)) {
                record('worker', result.workerMs);
                // Includes startup, queueing and structured cloning in both directions.
                record('transfer', Math.max(0, performance.now() - sent - result.workerMs));
              }
              await frames;
              resolve(result.state);
            }
          } catch (error) {
            reject(error);
          }
        };
        worker.onerror = () =>
          reject(
            new Error(
              'Não foi possível concluir o avanço do tempo. O cenário anterior foi preservado.',
            ),
          );
        const sent = record ? performance.now() : 0;
        worker.postMessage({
          ...(record && { measure: true }),
          state: snapshot,
          data,
          path,
          replay,
          tideSettings: localSimulation.tideSettings,
        });
      });
    } catch (error) {
      acceptState(snapshot, true);
      throw error;
    } finally {
      closed = true;
      simulationSession.cancelTimeAdvance = null;
      releaseFrame();
      clearTimeout(timer);
      worker?.terminate();
      if (url) URL.revokeObjectURL(url);
      simulationSession.timePlayback = null;
      planetRenderer.playbackRotation = null;
      fields.forEach((id, i) => ($(id).disabled = disabled[i]));
      $('game-time-progress').hidden = true;
      $('game-time-skip').onclick = null;
      if (path === 'time-jump') $('galaxy-step').textContent = 'Avançar tempo';
    }
  }

  return { updateAdaptiveTime, toast, advanceTimeInWorker, adaptiveSpeedLimit };
}
