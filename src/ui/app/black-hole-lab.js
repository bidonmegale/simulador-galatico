import { EARTH_MASS_IN_SOLAR_MASSES } from '../../core/physics/units.js';
import { accretionAt } from '../../domain/stars/accretion.js';
import { predictExperiment } from '../../domain/stars/model.js';
import { drawCollapse, collapseSeconds } from './black-hole-cinema.js';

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
  inputs,
  advance,
}) {
  const field = (name) => $('hole-' + name);
  const center = () => state().bodies.find((body) => body.id === 'sun');
  function inventory(body) {
    const collapse = field('collapse');
    collapse.hidden = body.id !== 'sun' || body.kind !== 'black_hole' || center().kind !== 'star';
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

  return { inventory };
}
