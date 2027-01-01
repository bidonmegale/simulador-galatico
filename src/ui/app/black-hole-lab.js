import { EARTH_MASS_IN_SOLAR_MASSES } from '../../core/physics/units.js';
import { accretionAt } from '../../domain/stars/accretion.js';
import { predictBlackHoleEncounter, canApproach } from '../../domain/stars/black-hole.js';
import { predictExperiment } from '../../domain/stars/model.js';
import {
  drawCollapse,
  drawBlackHoleEncounter,
  collapseSeconds,
  encounterSeconds,
} from './black-hole-cinema.js';

const outcomes = {
  capture: 'Captura direta',
  disruption: 'Fragmentação por marés',
  merger: 'Fusão de buracos negros',
  flyby: 'Passagem próxima · órbita ligada',
  escape: 'Ejeção · trajetória de escape',
};
const mergerModel =
  'Fusão aproximada ao toque dos horizontes. Somamos as massas e o momento, sem perdas por ondas gravitacionais.';

function massText(value, format) {
  return value > 0 && value < 0.01
    ? format(value / EARTH_MASS_IN_SOLAR_MASSES) + ' M⊕'
    : format(value) + ' M☉';
}

function distanceKm(value) {
  return value.toLocaleString('pt-BR', { maximumFractionDigits: value < 10 ? 5 : 2 }) + ' km';
}

export function blackHoleText(report, format) {
  const label = report.name + ' · ' + outcomes[report.outcome];
  if (report.outcome === 'merger') return label + ' · ' + mergerModel;
  if (!report.captured && !report.ejected) return label + ' · Sem transferência de massa';
  return (
    label +
    ' · Capturada ' +
    massText(report.captured, format) +
    ' · Ejetada ' +
    massText(report.ejected, format)
  );
}

export function setupBlackHoleLab({
  $,
  state,
  api,
  format,
  player,
  renderer,
  rgba,
  sceneState,
  inputs,
  advance,
}) {
  const field = (name) => $('hole-' + name);
  const center = () => state().bodies.find((body) => body.id === 'sun');
  const action = field('action');
  const source = field('source-body');
  let view;

  function inventory(body) {
    const collapse = field('collapse');
    collapse.hidden = body.kind !== 'black_hole' || center().kind !== 'star';
    collapse.disabled = $('stellar-apply').disabled;
    $('stellar-apply').textContent = collapse.hidden
      ? 'Aplicar experimento'
      : 'Aplicar instantaneamente';
    field('inventory').hidden = body.kind !== 'black_hole' || body !== center();
    if (field('inventory').hidden) return;
    const { core, stream, disk } = accretionAt(body, state().time);
    field('source').textContent = body.accretion
      ? 'Última captura · ' + body.accretion.source
      : 'Sem matéria no disco';
    field('core').textContent = format(core) + ' M☉';
    field('disk').textContent = massText(disk, format);
    field('stream').textContent = massText(stream, format);
    field('radius').textContent = format(body.radius) + ' km';
    field('steps').hidden = !body.accretion;
  }
  field('step').onclick = () => advance(10, field('steps'));
  field('drain').onclick = () => advance(60, field('steps'));

  field('collapse').onclick = () => {
    try {
      const data = inputs();
      const star = center();
      const { result } = predictExperiment(star, state().bodies, data, state().time);
      const mass = format(result.mass) + ' M☉';
      player.play({
        title: star.name + ' · Colapso em buraco negro',
        yaw: 0,
        view: { yaw: 0, pitch: 0.88, zoom: 1 },
        cinema: true,
        duration: collapseSeconds,
        contactAt: null,
        commitAt: collapseSeconds,
        commit: () => api('stellar', data),
        draw: (ctx, width, height, seconds, camera) =>
          drawCollapse(ctx, width, height, seconds, camera, star, renderer, rgba),
        describe: (seconds, done) => ({
          stage: done ? 5 : seconds < 2 ? 1 : seconds < 4 ? 2 : seconds < 6 ? 3 : 4,
          description: done
            ? 'Horizonte de ' +
              format(result.radius) +
              ' km · Emissão estelar nula. A posição e a velocidade foram preservadas.'
            : 'O plasma acompanha a contração. A luz de fundo se curva junto ao horizonte.',
          speed: 'Massa final · ' + mass,
          material: '0 M☉',
          resultLabel: 'Horizonte',
          result: format(result.radius) + ' km',
        }),
        replayLabel: 'Rever colapso',
        finishedLabel: 'Colapso concluído',
      });
    } catch (error) {
      $('stellar-warning').textContent = error.message;
    }
  };

  function settings() {
    const projectile = source.value.startsWith('body:') ? 'existing' : source.value;
    return {
      projectile,
      ...(projectile === 'existing' ? { source: source.value.slice(5) } : {}),
      ...(projectile === 'black_hole' ? { mass: field('mass').value } : {}),
      periapsis: field('periapsis').value,
      speedRatio: field('speed').value,
      direction: field('direction').value,
    };
  }
  function aim() {
    const data = settings();
    field('mass-field').hidden = data.projectile !== 'black_hole';
    try {
      const scene = predictBlackHoleEncounter(state().bodies, data, state().time);
      const { report, limits } = scene;
      field('deep').textContent = limits.binary ? 'Fusão' : 'Captura';
      field('tidal').hidden = limits.tidalKm <= limits.contactKm;
      field('tidal').onclick = () => {
        // No meio da faixa de ruptura e à velocidade de escape, metade
        // da distribuição ilustrativa de energia permanece ligada.
        field('periapsis').value = (1 + limits.contactKm / limits.tidalKm) / 2;
        field('speed').value = 1;
        aim();
      };
      field('outcome').textContent = outcomes[report.outcome];
      field('balance').textContent = scene.remnant
        ? limits.binary
          ? 'Massa final · ' + format(scene.remnant.mass) + ' M☉'
          : 'Capturada ' +
            massText(report.captured, format) +
            ' · Ejetada ' +
            massText(report.ejected, format)
        : report.outcome === 'escape'
          ? 'O participante deixa o par sem transferir massa.'
          : 'Os dois corpos seguem ligados pela gravidade.';
      const threshold = limits.binary
        ? 'Soma dos horizontes'
        : limits.tidalKm > limits.contactKm
          ? 'Limite de maré'
          : 'Contato';
      field('scale').textContent =
        threshold +
        ' · ' +
        distanceKm(report.thresholdKm) +
        ' · Periastro ' +
        distanceKm(report.periapsisKm) +
        ' · Entrada ' +
        format(report.speedKms) +
        ' km/s';
      field('guide').textContent = limits.binary
        ? mergerModel
        : 'O círculo pontilhado marca o limite de contato ou ruptura. Fora dele, o corpo escapa a partir de 1× a velocidade de escape. A mira usa distâncias em escala logarítmica e tamanhos ilustrativos.';
      field('fire').disabled = field('normal').disabled = false;
      const time = state().time;
      sceneState.stellarShot = {
        view,
        cancel: player.close,
        render(ctx, width, height, now, camera, normal) {
          drawBlackHoleEncounter(
            ctx,
            width,
            height,
            null,
            camera,
            normal,
            scene,
            time,
            renderer,
            rgba,
          );
        },
      };
      return { scene, data, time };
    } catch (error) {
      field('outcome').textContent = error.message;
      field('balance').textContent = field('scale').textContent = field('guide').textContent = '';
      field('fire').disabled = field('normal').disabled = true;
      sceneState.stellarShot = null;
      return null;
    }
  }
  action.ontoggle = () => {
    if (!action.open) {
      if (sceneState.stellarShot?.view === view && !sceneState.stellarShot?.sequence)
        sceneState.stellarShot = null;
      return;
    }
    view = { yaw: 0, pitch: Math.PI / 2, zoom: 1 };
    const primary = center();
    const bodies = state().bodies.filter((body) => canApproach(primary, body));
    const options = [new Option('Novo buraco negro', 'black_hole')];
    if (primary.kind === 'black_hole') options.push(new Option('Estrela solar', 'star'));
    source.replaceChildren(
      ...options,
      ...bodies.map((body) => new Option(body.name, 'body:' + body.id)),
    );
    if (primary.kind === 'black_hole') {
      const planet =
        bodies.find((body) => body.name === 'Júpiter') ??
        bodies.find((body) => body.kind === 'planet');
      source.value = planet ? 'body:' + planet.id : 'star';
    }
    aim();
    action.scrollIntoView?.({ block: 'start' });
  };
  field('fields').oninput = aim;
  for (const [name, periapsis, speed] of [
    ['deep', 0, 0.85],
    ['pass', 1.6, 0.85],
    ['escape', 1.6, 1.25],
  ]) {
    field(name).onclick = () => {
      field('periapsis').value = periapsis;
      field('speed').value = speed;
      aim();
    };
  }
  function launch(cinema) {
    const preview = aim();
    if (!preview) return;
    const { scene, data, time } = preview;
    const { report, projectile, center: primary, limits, remnant } = scene;
    const summary = blackHoleText(report, format);
    player.play({
      title: projectile.name + ' → ' + primary.name,
      yaw: -scene.path[0].theta + 0.2,
      view,
      cinema,
      duration: encounterSeconds,
      contactAt: null,
      commitAt: encounterSeconds,
      commit: () => api('black-hole-encounter', data),
      onFinish() {
        $('stellar-settings').open = true;
        $('stellar-report').scrollIntoView?.({ block: 'start' });
      },
      draw: (ctx, width, height, seconds, camera, normal) =>
        drawBlackHoleEncounter(
          ctx,
          width,
          height,
          seconds,
          camera,
          normal,
          scene,
          time,
          renderer,
          rgba,
        ),
      describe: (seconds, done) => ({
        stage: done ? 5 : seconds < 2 ? 1 : seconds < 4 ? 2 : seconds < 6 ? 3 : 4,
        description: done
          ? summary
          : limits.binary
            ? mergerModel
            : remnant
              ? 'A matéria ligada alimenta o disco. Avance os dias na bancada para acompanhar a acreção.'
              : 'A gravidade desvia o movimento. Os dois corpos sobrevivem ao encontro.',
        speed: format(report.speedKms) + ' km/s · entrada',
        material: massText(report.ejected, format),
        resultLabel: limits.binary ? 'Massa central' : 'Capturada',
        result: massText(limits.binary ? (remnant?.mass ?? primary.mass) : report.captured, format),
      }),
      replayLabel: 'Rever encontro',
      finishedLabel: 'Encontro concluído',
    });
  }
  field('fire').onclick = () => launch(true);
  field('normal').onclick = () => launch(false);
  field('cancel').onclick = player.close;
  return { inventory };
}
