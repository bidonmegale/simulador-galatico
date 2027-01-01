import { setupSupernova } from './supernova.js';
import { predictSupernova } from '../../domain/stars/supernova.js';
import { EARTH_MASS_IN_SOLAR_MASSES as earthMass } from '../../core/physics/units.js';
import { launchable, predictEncounter } from '../../domain/stars/encounter.js';
import { drawEncounter, encounterSeconds, contactFraction } from './stellar-cinema.js';
import { companionText, setupStellarScenarios } from './stellar-scenarios.js';

export function encounterText(report, format) {
  if (report.stellar) return companionText(report, format);
  const outcome = report.incorporated ? 'Contato e absorção' : 'Passagem próxima';
  return [
    report.name,
    outcome,
    report.fragmented ? 'Fragmentação por marés' : 'Sem fragmentação',
    'Distância mínima entre centros ' + format(report.distanceKm) + ' km',
    'Incorporada ' + format(report.incorporated / earthMass) + ' M⊕',
    'Ejetada ' + format(report.ejected / earthMass) + ' M⊕',
    'Energia ' + format(report.energy) + ' J',
  ].join(' · ');
}

export function setupLaunch({
  $,
  state,
  api,
  refresh,
  format,
  renderer,
  rgba,
  sceneState,
  genesis,
  player,
}) {
  const nova = setupSupernova({
    $,
    state,
    api,
    player,
    format,
    renderer,
    rgba,
  });
  const field = (name) => $('shot-' + name);
  const action = field('action');
  let encounter;
  // A distância orbital do laboratório controla também quando o painel fecha.
  // A mira e o voo compartilham um enquadramento independente.
  let view;
  const { close } = player;
  const scenarios = setupStellarScenarios({
    $,
    field,
    state,
    aim,
    api,
    player,
    format,
    renderer,
    rgba,
  });
  /** @returns {import('../../types/commands').CommandData['stellar-launch']} */
  function inputs() {
    const trajectory = {
      mode: /** @type {const} */ ('free'),
      speed: field('speed').value,
      direction: field('direction').value,
      angle: field('angle').value,
      clearance: field('clearance').value,
    };
    if (scenarios.companion) return { ...trajectory, source: '', companion: scenarios.companion };
    return {
      ...trajectory,
      source: field('source').value,
      material: field('material').value,
      mass: field('mass').value,
      radius: field('radius').value,
    };
  }
  function aim() {
    field('angle').disabled = Number(field('clearance').value) > 0;
    scenarios.update(field('angle').disabled);
    try {
      encounter = predictEncounter(state().bodies, inputs());
      field('status').textContent = 'Previsão · ' + encounterText(encounter.report, format);
      if (encounter.captured.length) {
        const names = encounter.captured.slice(0, 4).map((body) => body.name);
        field('status').textContent +=
          ' · A expansão também absorverá ' +
          names.join(', ') +
          (encounter.captured.length > 4 ? '…' : '');
      }
      if (nova.armed()) {
        if (encounter.report.incorporated) {
          const { report } = predictSupernova(encounter.result, nova.settings());
          field('status').textContent +=
            ' · Supernova no contato · ' + format(report.ejected) + ' M☉ ejetadas';
        } else field('status').textContent += ' · Sem disparo da supernova';
      }
      field('fire').disabled = field('normal').disabled = false;
      sceneState.stellarShot = {
        view,
        render(ctx, width, height, now, cinema, camera) {
          drawEncounter(ctx, width, height, encounter, null, renderer, rgba, cinema, camera);
        },
      };
    } catch (error) {
      field('fire').disabled = field('normal').disabled = true;
      field('status').textContent = error.message;
      sceneState.stellarShot = null;
    }
  }
  function choose() {
    const body = state().bodies.find((b) => b.id === field('source').value);
    field('mass').value = body ? body.mass / earthMass : 1;
    field('radius').value = body?.radius ?? 6371;
    field('material').value =
      body?.exoplanet_class === 'gas' || body?.radius > 20000
        ? 'gas'
        : body?.radius < 3000
          ? 'rock'
          : 'air';
  }
  action.ontoggle = () => {
    if (!action.open) {
      if (sceneState.stellarShot?.view === view && !sceneState.stellarShot?.sequence)
        sceneState.stellarShot = null;
      return;
    }
    view = { yaw: 0, pitch: Math.PI / 2, zoom: 1 };
    field('fields').hidden = field('fire').hidden = field('normal').hidden = false;
    field('cancel').textContent = 'Cancelar mira';
    const bodies = state().bodies.filter(launchable);
    field('source').replaceChildren(
      new Option('Criar projétil', ''),
      ...bodies.map((b) => new Option(b.name, b.id)),
    );
    field('source').value = bodies.find((b) => b.name === 'Júpiter')?.id ?? '';
    field('target').textContent = 'Alvo · ' + state().bodies.find((body) => body.id === 'sun').name;
    choose();
    scenarios.select('');
    action.scrollIntoView?.({ block: 'start' });
  };
  field('fields').oninput = (event) => {
    if (event.target === field('source')) {
      choose();
      if (!event.target.value) field('more').open = true;
    }
    aim();
  };
  field('cancel').onclick = close;
  function launch(cinema) {
    const data = inputs();
    const { report, star, path } = encounter;
    const hit = report.incorporated > 0;
    if (hit && nova.armed()) return nova.play(encounter, data, cinema);
    if (encounter.companion) return scenarios.play(encounter, data, view, cinema);
    const duration = encounterSeconds;
    const arrival = hit ? duration * contactFraction : duration;
    let seconds = renderer.reducedMotion ? duration : 0;
    field('status').textContent = 'Em aproximação';
    let previous = null,
      paused = false,
      slow = false,
      committed = false,
      error = '',
      caption = '';
    field('fields').hidden = field('fire').hidden = field('normal').hidden = true;
    field('cancel').textContent = 'Cancelar lançamento';
    const flight = {
      view,
      title: report.name + ' → ' + star.name,
      yaw: -path[0].theta + 0.15,
      get playing() {
        return seconds < duration;
      },
      advance(now) {
        // Uma pausa longa na renderização não deve consumir toda a aproximação.
        if (previous !== null && !paused)
          seconds = Math.min(
            duration,
            seconds + (Math.min(500, Math.max(0, now - previous)) / 1000) * (slow ? 0.25 : 1),
          );
        previous = now;
        // A câmera pode rever o encontro. Apenas o primeiro contato ou a
        // saída da trajetória autoriza a transferência de massa e momento.
        if (seconds >= arrival && !committed) {
          committed = true;
          field('cancel').textContent = 'Voltar aos experimentos';
          api('stellar-launch', data)
            .then(() => {
              if (sceneState.stellarPreview) refresh();
            })
            .catch((reason) => {
              error = reason.message;
              field('status').textContent = error;
            });
        }
        return { seconds, contact: hit && seconds >= arrival ? seconds - arrival : null };
      },
      render(ctx, width, height, now, camera, normal) {
        if (!camera) flight.advance(now);
        caption = drawEncounter(
          ctx,
          width,
          height,
          encounter,
          seconds / duration,
          renderer,
          rgba,
          camera,
          normal,
        );
        if (!camera)
          field('status').textContent =
            error || (committed ? encounterText(report, format) : caption);
      },
      leaveCinema() {
        paused = slow = false;
        previous = null;
        if (committed) close();
      },
      pause() {
        if (seconds === duration) flight.replay();
        else paused = !paused;
      },
      changeSpeed() {
        if (seconds === duration) genesis.close();
        else slow = !slow;
      },
      replay() {
        seconds = 0;
        previous = null;
        paused = false;
      },
      panel(manual) {
        const finished = seconds >= duration;
        const stage = finished
          ? 5
          : seconds >= arrival
            ? 4
            : seconds >= arrival * 0.72
              ? 3
              : seconds >= arrival * 0.36
                ? 2
                : 1;
        const put = (key, text) => {
          const element = $('genesis-' + key);
          if (element.textContent !== text) element.textContent = text;
        };
        $('genesis').setAttribute('data-phase', '0' + stage);
        $('genesis').setAttribute('data-replay', 'false');
        for (let i = 1; i <= 5; i++)
          $('genesis-step-' + i).setAttribute('data-active', String(i <= stage));
        put('number', '0' + stage + ' / 05');
        put('clock', seconds.toFixed(1).replace('.', ',') + ' s');
        put('phase', caption);
        put(
          'description',
          error ||
            (seconds >= arrival
              ? encounterText(report, format)
              : 'Arraste para girar a câmera. Use a roda para aproximar ou afastar.'),
        );
        put('speed', data.speed + ' km/s · lançamento');
        put('material', format(seconds >= arrival ? report.ejected / earthMass : 0) + ' M⊕');
        put('moons', format(seconds >= arrival ? report.incorporated / earthMass : 0) + ' M⊕');
        put('camera', manual ? 'Câmera livre' : 'Câmera de cinema');
        $('genesis-camera').setAttribute('aria-pressed', String(!manual));
        put('pause', finished ? 'Concluído' : paused ? '▶ Continuar' : 'Ⅱ Pausar');
        $('genesis-pause').disabled = finished;
        $('genesis-evolve').hidden = false;
        $('genesis-evolve').disabled = false;
        put(
          'evolve',
          finished ? 'Voltar ao laboratório' : slow ? 'Velocidade normal' : 'Câmera lenta · 0,25×',
        );
        put(
          'timescale',
          finished ? 'Encontro concluído' : slow ? 'Câmera lenta' : 'Tempo cinematográfico',
        );
        $('genesis-replay').hidden = !finished;
        put('replay', hit ? '↺ Rever impacto' : '↺ Rever passagem');
      },
    };
    sceneState.stellarShot = flight;
    if (cinema) genesis.startStellar(flight);
  }
  field('fire').onclick = () => launch(true);
  field('normal').onclick = () => launch(false);
}
