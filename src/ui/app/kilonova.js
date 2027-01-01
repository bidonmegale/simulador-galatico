import { SOLAR_LUMINOSITY_W } from '../../core/physics/units.js';
import { neutronMassLimit, neutronOrbit, predictKilonova } from '../../domain/stars/kilonova.js';
import {
  blueComponent,
  redComponent,
  kilonovaPower,
  kilonovaScale,
} from '../../domain/stars/kilonova-light.js';
import { getBinaryProfiles } from '../../infrastructure/browser/services.js';
import {
  afterglowFrame,
  createKilonovaPainter,
  kilonovaContact,
  kilonovaDuration,
  kilonovaFrame,
} from './kilonova-frame.js';

const remnantName = (report) =>
  report.kind === 'black_hole' ? 'Buraco negro' : 'Estrela de nêutrons';

const luminosity = new Intl.NumberFormat('pt-BR', {
  notation: 'compact',
  maximumSignificantDigits: 3,
});

function lightText(watts) {
  return luminosity.format(watts / SOLAR_LUMINOSITY_W) + ' L☉';
}

export function kilonovaText(report, format) {
  return [
    'Quilonova',
    format(report.primaryMass) + ' + ' + format(report.secondaryMass) + ' M☉',
    'Ejeção de ' + format(report.ejected) + ' M☉',
    remnantName(report) + ' de ' + format(report.remaining) + ' M☉',
  ].join(' · ');
}

const markerX = (days) => 34 + (208 * days) / 14;

function plotLight(field, report) {
  const paths = { blue: '', red: '' };
  // Mais amostras nas primeiras horas. Encerrar cada traço no limite
  // inferior da escala logarítmica em vez de sugerir um brilho residual.
  for (let i = 0; i <= 180; i++) {
    const days = 14 * (i / 180) ** 2;
    const light = kilonovaPower(report.ejected, days);
    for (const band of ['blue', 'red']) {
      const value = light[band] / SOLAR_LUMINOSITY_W;
      const y = 73 - 26 * (Math.log10(Math.max(1e6, value)) - 6);
      if (value < 1e6 && paths[band]) continue;
      paths[band] += (i ? 'L' : 'M') + markerX(days).toFixed(2) + ' ' + y.toFixed(2);
    }
  }
  for (const band of ['blue', 'red']) field(band).setAttribute('d', paths[band]);
  const scale = kilonovaScale(report.ejected);
  const peak = (component) => ageText(component.peakDays * scale);
  field('chart').setAttribute(
    'aria-label',
    'Luminosidade em escala logarítmica nos primeiros 14 dias. Pico azul em ' +
      peak(blueComponent) +
      ' e vermelho em ' +
      peak(redComponent) +
      '.',
  );
  field('marker').setAttribute('d', '');
}

function ageText(days) {
  const value = days < 1 / 24 ? days * 1440 : days < 1 ? days * 24 : days;
  const unit = days < 1 / 24 ? ' min' : days < 1 ? ' h' : ' d';
  return value.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + unit;
}

function describeFrame(report, seconds, format) {
  const { stage, orbit, days, power } = kilonovaFrame(report, seconds);
  const explanations = [
    'As estrelas de nêutrons irradiam ondas gravitacionais. A órbita encolhe e o par gira cada vez mais rápido.',
    'As superfícies se tocam. Parte da matéria escapa em duas correntes que se expandem pelo espaço.',
    'O decaimento de núcleos recém-formados aquece a matéria. A luz azul escapa primeiro pela camada mais transparente.',
    'A matéria rica em lantanídeos retém a luz por mais tempo. A emissão se desloca para o vermelho e o infravermelho.',
    kilonovaText(report, format),
  ];
  const merged = !orbit;
  return {
    stage,
    description: explanations[stage - 1],
    clock: merged ? 'T + ' + ageText(days) : 'T − ' + Math.round(orbit.secondsLeft * 1000) + ' ms',
    speed: merged
      ? 'Luz · ' + lightText(power.total)
      : 'Ondas gravitacionais · ' + format(orbit.waveHz) + ' Hz',
    material: format(merged ? report.ejected : 0) + ' M☉',
    resultLabel: merged ? 'Remanescente' : 'Separação',
    result: merged ? format(report.remaining) + ' M☉' : format(orbit.separationKm) + ' km',
  };
}

export function setupKilonova({ $, state, api, player, format, rgba, sceneState, advance }) {
  const field = (name) => $('kilo-' + name);
  const action = field('action');
  const center = () => state().bodies.find((body) => body.id === 'sun');
  const report = () => state().stellar_experiment?.kilonova;
  const draw = createKilonovaPainter(rgba);
  let view;
  let lastTime;

  function update() {
    const event = report();
    if (!event || !action.open || !sceneState.stellarShot?.afterglow || lastTime === state().time)
      return;
    lastTime = state().time;
    const days = lastTime - event.emitted;
    const power = kilonovaPower(event.ejected, days);
    const x = markerX(days);
    field('marker').setAttribute('d', days <= 14 ? 'M' + x + ' 6V74' : '');
    field('phase').textContent = 'Desde a fusão · ' + ageText(days);
    field('title').textContent =
      days === 0
        ? 'Início da emissão'
        : power.total === 0
          ? 'Fim da emissão'
          : power.blue > power.red
            ? 'Predomínio azul'
            : 'Predomínio vermelho';
    field('detail').textContent = 'Luz da quilonova · ' + lightText(power.total);
  }

  function preview() {
    const input = {
      primaryMass: field('primary').value,
      secondaryMass: field('secondary').value,
      ejected: field('ejected').value,
    };
    try {
      const { report: prediction } = predictKilonova(center(), input, state().time);
      const start = neutronOrbit(prediction, 0);
      const contact = neutronOrbit(prediction, 1);
      field('phase').textContent = 'Previsão da fusão';
      field('title').textContent =
        remnantName(prediction) + ' · ' + format(prediction.remaining) + ' M☉';
      field('detail').textContent =
        start.separationKm +
        ' → ' +
        contact.separationKm +
        ' km · ' +
        Math.round(start.secondsLeft * 1000) +
        ' ms até o contato';
      plotLight(field, prediction);
      field('warning').textContent = '';
      field('card').hidden = field('fire').disabled = field('normal').disabled = false;
      sceneState.stellarShot = {
        view,
        cancel: player.close,
        render(ctx, width, height, now, camera, normal) {
          draw(ctx, width, height, prediction, kilonovaFrame(prediction, null), camera, normal);
        },
      };
      return { prediction, input };
    } catch (error) {
      field('warning').textContent = error.message;
      field('card').hidden = field('fire').disabled = field('normal').disabled = true;
      sceneState.stellarShot = null;
      return null;
    }
  }

  function configure() {
    view = { yaw: 0, pitch: 0.72, zoom: 1 };
    const event = report();
    field('setup').hidden = field('start').hidden = !!event;
    field('result').hidden = !event;
    field('warning').textContent = '';
    if (event) {
      field('card').hidden = false;
      field('balance').textContent = kilonovaText(event, format);
      plotLight(field, event);
      lastTime = undefined;
      sceneState.stellarShot = {
        view,
        afterglow: true,
        cancel: player.close,
        render(ctx, width, height, now, camera, normal) {
          const frame = afterglowFrame(event, state().time - event.emitted);
          draw(ctx, width, height, event, frame, camera, normal);
        },
      };
      update();
      return;
    }
    const preset = getBinaryProfiles().kilonova;
    const star = center();
    const reuse = star.kind !== 'star' && star.mass >= 1 && star.mass <= neutronMassLimit;
    field('primary').value = reuse ? star.mass : preset.primaryMass;
    field('secondary').value = preset.secondaryMass;
    field('ejected').value = preset.ejected;
    field('intro').textContent =
      'O par de estrelas de nêutrons substitui ' +
      (star.name === 'Sol' ? 'o Sol' : star.name) +
      '.';
    field('guide').textContent =
      'O jogo forma um buraco negro acima de ' +
      format(neutronMassLimit) +
      ' M☉ restantes. O limite e a curva de luz são ilustrativos. A letra c indica a velocidade da luz.';
    preview();
  }

  action.ontoggle = () => {
    if (!action.open) {
      if (sceneState.stellarShot?.view === view && !sceneState.stellarShot?.sequence)
        sceneState.stellarShot = null;
      return;
    }
    configure();
    action.scrollIntoView({ block: 'start' });
  };

  function play(cinema) {
    const past = report();
    const prepared = past ? null : preview();
    if (!past && !prepared) return;
    const event = past ?? prepared.prediction;
    player.play({
      title:
        'Quilonova · ' + format(event.primaryMass) + ' + ' + format(event.secondaryMass) + ' M☉',
      yaw: 0,
      view,
      cinema,
      duration: kilonovaDuration,
      contactAt: kilonovaContact,
      commitAt: kilonovaContact,
      replayOnly: !!past,
      commit: () => api('kilonova', prepared.input),
      onFinish() {
        action.open = true;
        requestAnimationFrame(() => {
          if (action.open) action.scrollIntoView({ block: 'start' });
        });
      },
      draw: (ctx, width, height, seconds, camera, normal) =>
        draw(ctx, width, height, event, kilonovaFrame(event, seconds), camera, normal),
      describe: (seconds) => describeFrame(event, seconds, format),
      replayLabel: 'Rever quilonova',
      finishedLabel: 'Fusão concluída',
    });
  }

  field('fields').oninput = preview;
  field('cancel').onclick = player.close;
  field('fire').onclick = field('replay').onclick = () => play(true);
  field('normal').onclick = () => play(false);
  field('worlds').onclick = () => $('stellar-follow').click();
  for (const [name, days] of [
    ['minute', 15 / 1440],
    ['day', 1],
    ['week', 7],
  ])
    field(name).onclick = () => advance(days, field('steps'));
  return { update };
}
