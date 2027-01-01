import { predictSupernova } from '../../domain/stars/supernova.js';
import { drawEncounter, encounterSeconds, contactFraction } from './stellar-cinema.js';
import { createSupernovaFrame, flashSeconds, novaSeconds } from './supernova-frame.js';

export function setupSupernova({ $, state, api, player, format, renderer, rgba }) {
  const field = (name) => $('nova-' + name);
  const settings = () => ({
    kind: field('kind').value,
    intensity: Number(field('intensity').value),
  });
  const star = () => state().bodies.find((body) => body.id === 'sun');
  const summary = (report) =>
    'Ejetada ' + format(report.ejected) + ' M☉ · Restante ' + format(report.remaining) + ' M☉';
  function preview() {
    field('aim').hidden = !field('armed').checked;
    try {
      field('preview').textContent = summary(predictSupernova(star(), settings()).report);
      field('fire').disabled = false;
    } catch (error) {
      field('preview').textContent = error.message;
      field('fire').disabled = true;
    }
  }
  field('action').ontoggle = () => {
    if (!field('action').open) return;
    preview();
    field('action').scrollIntoView?.({ block: 'nearest' });
  };
  field('fields').oninput = preview;
  field('aim').onclick = () => {
    $('shot-action').open = true;
  };
  function armed() {
    return field('armed').checked;
  }
  function play(encounter, data, cinema) {
    const input = settings();
    const original = encounter?.result ?? star();
    const explosion = predictSupernova(original, input);
    const planets = state().bodies.filter(
      (body) =>
        body.kind === 'planet' &&
        body.id !== encounter?.source?.id &&
        !encounter?.captured.includes(body),
    );
    const draw = createSupernovaFrame(original, explosion, renderer, rgba, planets);
    const arrival = encounter ? encounterSeconds * contactFraction + 0.45 : 0;
    const duration = arrival + novaSeconds;
    const kind = field('kind').selectedOptions[0].textContent;
    player.play({
      title: (encounter ? encounter.report.name + ' → ' : '') + original.name + ' · Supernova',
      yaw: encounter ? -encounter.path[0].theta + 0.15 : 0,
      view: { yaw: 0, pitch: Math.PI / 2, zoom: 1 },
      cinema,
      duration,
      contactAt: arrival,
      commitAt: arrival + flashSeconds,
      commit: () =>
        encounter ? api('stellar-launch', { ...data, supernova: input }) : api('supernova', input),
      draw: (ctx, width, height, seconds, camera, normal) =>
        seconds < arrival
          ? drawEncounter(
              ctx,
              width,
              height,
              encounter,
              seconds / encounterSeconds,
              renderer,
              rgba,
              camera,
              normal,
            )
          : draw(ctx, width, height, seconds - arrival, camera, normal),
      describe: (seconds, done) => ({
        stage:
          seconds < arrival
            ? 1
            : seconds < arrival + 2
              ? 2
              : seconds < arrival + flashSeconds
                ? 3
                : done
                  ? 5
                  : 4,
        description: done
          ? kind + ' · ' + summary(explosion.report)
          : 'Supernova no impacto · ' + kind,
        speed: 'Intensidade ' + input.intensity + '%',
        material: format(seconds >= arrival + flashSeconds ? explosion.report.ejected : 0) + ' M☉',
        resultLabel: 'Incorporado',
        result: format(encounter && seconds >= arrival ? encounter.report.incorporated : 0) + ' M☉',
      }),
      replayLabel: 'Rever supernova',
      finishedLabel: 'Supernova concluída',
    });
  }
  field('fire').onclick = () => play(null, null, false);
  return { armed, play, settings };
}
