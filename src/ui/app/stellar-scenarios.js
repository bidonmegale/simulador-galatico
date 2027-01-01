import { availableCompanionName } from '../../domain/stars/stellar-pair.js';
import { getBinaryProfiles } from '../../infrastructure/browser/services.js';
import { contactFraction, drawEncounter, encounterSeconds } from './stellar-cinema.js';

export function companionText(report, format) {
  const { kind, speedKms, beforeK, afterK } = report.stellar;
  const speed = format(speedKms) + ' km/s';
  if (!report.incorporated)
    return [
      report.name,
      'Passagem próxima',
      'Periastro a ' +
        report.distanceKm.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) +
        ' km',
      speed,
      'Sem transferência de massa',
    ].join(' · ');
  return [
    report.name,
    kind === 'brown-dwarf'
      ? afterK > beforeK
        ? 'Absorção e aquecimento ilustrativo'
        : 'Absorção'
      : 'Fusão estelar',
    speed + ' no contato',
    'Massa incorporada de ' + format(report.incorporated) + ' M☉',
    format(beforeK) + ' → ' + format(afterK) + ' K',
    format(report.energy) + ' J',
  ].join(' · ');
}

export function setupStellarScenarios({
  $,
  field,
  state,
  aim,
  api,
  player,
  format,
  renderer,
  rgba,
}) {
  const buttons = field('scenarios').querySelectorAll('button');
  const projectileHint = field('hint').textContent;
  const trajectory = ['speed', 'angle', 'clearance'];
  let projectileSettings;
  let companion;

  function select(id) {
    const profile = getBinaryProfiles().profiles.find((item) => item.encounter?.id === id);
    for (const button of buttons)
      button.setAttribute('aria-pressed', String(button.dataset.scenario === id));
    field('source-field').hidden = field('projectile').hidden = field('model').hidden = !!profile;
    field('profile').hidden = !profile;
    field('more-title').textContent = profile
      ? 'Direção do encontro'
      : 'Material, massa, raio e direção';
    if (profile) {
      if (!companion)
        projectileSettings = Object.fromEntries(trajectory.map((key) => [key, field(key).value]));
      const { label, mass, radius, temperature, brownDwarf } = profile;
      const name = availableCompanionName(state().bodies, label);
      companion = { name, mass, radius, temperature, ...(brownDwarf ? { brownDwarf: true } : {}) };
      field('pair').textContent = name;
      field('properties').textContent =
        format(mass) + ' M☉ · ' + format(radius) + ' R☉ · ' + format(temperature) + ' K';
      for (const key of trajectory) field(key).value = profile.encounter[key];
      field('more').open = false;
      field('fire').before(field('status'));
    } else {
      if (companion) for (const key of trajectory) field(key).value = projectileSettings[key];
      companion = undefined;
      field('more').open = !field('source').value;
      field('cancel').after(field('status'));
    }
    aim();
  }
  for (const button of buttons) button.onclick = () => select(button.dataset.scenario);
  for (const [name, clearance] of [
    ['contact', 0],
    ['pass', 2],
  ]) {
    field(name).onclick = () => {
      field('clearance').value = clearance;
      aim();
    };
  }

  function update(passing) {
    field('contact').setAttribute('aria-pressed', String(!passing));
    field('pass').setAttribute('aria-pressed', String(passing));
    field('hint').hidden = !!companion && !passing;
    field('hint').textContent = companion
      ? 'Após a passagem, a companheira segue em movimento e contribui para o fluxo nos mundos.'
      : projectileHint;
  }

  function play(encounter, data, view, cinema) {
    const { report, star, path, merger } = encounter;
    const contactAt = merger ? encounterSeconds * contactFraction : null;
    const summary = companionText(report, format);
    const heating = report.stellar.afterK > report.stellar.beforeK;
    const dwarfExplanation = heating
      ? 'A absorção da anã marrom aquece a estrela. O ganho térmico é ilustrativo.'
      : 'A luminosidade aumenta. Com a expansão da superfície emissora, a temperatura efetiva pode cair.';
    player.play({
      title: star.name + ' + ' + report.name,
      yaw: -path[0].theta + 0.15,
      view,
      cinema,
      duration: encounterSeconds,
      contactAt,
      commitAt: contactAt ?? encounterSeconds,
      disarm: !!merger,
      commit: () => api('stellar-launch', data),
      onFinish() {
        const panel = $(merger ? 'stellar-settings' : 'binary-action');
        panel.open = true;
        // Durante leaveCinema a bancada ainda está oculta. Esperar o retorno
        // da cena para posicionar a leitura abaixo da aba fixa.
        requestAnimationFrame(() => {
          if (panel.open) (merger ? $('stellar-report') : panel).scrollIntoView({ block: 'start' });
        });
      },
      draw: (ctx, width, height, seconds, camera, normal) =>
        drawEncounter(
          ctx,
          width,
          height,
          encounter,
          seconds / encounterSeconds,
          renderer,
          rgba,
          camera,
          normal,
        ),
      describe(seconds, done) {
        const merged = merger && seconds >= contactAt;
        return {
          stage: done ? 5 : seconds < 2 ? 1 : seconds < 4 ? 2 : seconds < 6 ? 3 : 4,
          description: done
            ? summary
            : !merger
              ? 'A trajetória se curva com a atração mútua. As superfícies ficam separadas.'
              : report.stellar.kind === 'brown-dwarf'
                ? dwarfExplanation
                : 'As fotosferas se unem. A fusão conserva a massa e o momento do par.',
          speed:
            format(report.stellar.speedKms) + (merger ? ' km/s · contato' : ' km/s · periastro'),
          material: '0 M☉',
          resultLabel: 'Massa central',
          result: format(merged ? merger.mass : star.mass) + ' M☉',
        };
      },
      replayLabel: merger ? 'Rever impacto' : 'Rever passagem',
      finishedLabel: 'Encontro concluído',
    });
  }

  return {
    select,
    update,
    play,
    get companion() {
      return companion;
    },
  };
}
