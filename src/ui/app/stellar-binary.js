import { auPerDayToKmPerSecond } from '../../core/physics/units.js';
import { getBinaryProfiles } from '../../infrastructure/browser/services.js';
import {
  availableCompanionName,
  stellarSystem,
  predictBinary,
  headOnApproach,
} from '../../domain/stars/stellar-pair.js';
import { luminositySolar, stellarValues } from '../../domain/stars/model.js';
import { incidentRadiation } from '../../domain/stars/radiation.js';
import {
  binaryTracks,
  componentColor,
  componentLabel,
  drawBinaryView,
  systemSpan,
} from './binary-view.js';

function orbitLabel(index) {
  const inner =
    index < 4
      ? Array.from({ length: index + 1 }, (_, i) => componentLabel(i)).join('')
      : 'A…' + componentLabel(index);
  return inner + ' + ' + componentLabel(index + 1);
}

export function setupStellarBinary({
  $,
  state,
  api,
  refresh,
  format,
  renderer,
  rgba,
  sceneState,
  advance,
  frameSystem,
}) {
  const field = (name) => $('binary-' + name);
  const action = field('action');
  const world = field('world');
  const model = field('profile');
  const orbitSelect = field('orbit');
  const shot = {
    binary: true,
    draft: true,
    view: { yaw: 0, pitch: 0.84, zoom: 1 },
    render(ctx, width, height, now, cinema, view) {
      const current = state();
      if (!shot.draft && (current.time !== lastTime || current.revision !== lastRevision))
        setSystem(stellarSystem(current.bodies));
      if (focused)
        drawBinaryView(
          ctx,
          width,
          height,
          focused,
          tracks,
          view,
          current,
          renderer,
          rgba,
          sceneState,
        );
    },
  };
  let system, focused, tracks, lastTime, lastRevision, worldOptions, configuredFor;
  let focusId = null;
  let adding = false;
  let busy = false;

  function setSystem(next) {
    system = next;
    focused = null;
    if (!system) return;
    const index = shot.draft ? -1 : system.orbits.findIndex((o) => o.companion.id === focusId);
    const orbits = index < 0 ? system.orbits : system.orbits.slice(0, index + 1);
    focused = {
      orbits,
      center: orbits.at(-1).center,
      stars: system.stars.slice(0, orbits.length + 1),
    };
    tracks = orbits.flatMap(binaryTracks);
    lastTime = state().time;
    lastRevision = state().revision;
  }
  /** @returns {import('../../types/commands').CommandData['stellar-binary']} */
  function inputs() {
    return {
      name: field('name').value,
      ...(getBinaryProfiles().profiles[model.value]?.brownDwarf ? { brownDwarf: true } : {}),
      mass: field('mass').value,
      radius: field('radius').value,
      temperature: field('temperature').value,
      separationAu: field('separation').value,
      speedRatio: field('speed').value,
      phaseDegrees: field('phase').value,
    };
  }
  function chooseProfile() {
    const profile = getBinaryProfiles().profiles[model.value];
    if (!profile) return;
    for (const key of ['mass', 'radius', 'temperature']) field(key).value = profile[key];
  }
  function initialize(active) {
    const presets = getBinaryProfiles();
    const count = active?.stars.length ?? 1;
    const suggestion = active && presets.outer[(count - 2) % presets.outer.length];
    model.replaceChildren(
      ...presets.profiles.map((profile, i) => new Option(profile.label, String(i))),
      new Option('Personalizada', 'custom'),
    );
    model.value = String(suggestion?.profile ?? 0);
    chooseProfile();
    field('name').value = availableCompanionName(state().bodies, suggestion?.name ?? 'Companheira');
    field('separation').value = active
      ? Number(Math.min(1000, systemSpan(active) * presets.separationFactor).toPrecision(6))
      : presets.separationAu;
    field('speed').value = presets.speedRatio;
    field('phase').value = suggestion?.phaseDegrees ?? presets.phaseDegrees;
    field('reference').textContent = active
      ? 'Separação e velocidade em relação ao baricentro das ' +
        count +
        ' estrelas atuais. A gravidade mútua pode alterar as órbitas.'
      : 'Use 1× para uma órbita circular. A separação é medida entre os centros das estrelas.';
    field('create').textContent = active
      ? 'Adicionar ' + (count + 1) + 'ª estrela'
      : 'Criar sistema binário';
    configuredFor = [state().system_id, count].join('/');
  }
  function showFlux() {
    const planets = state().bodies.filter((body) => body.kind === 'planet');
    field('radiation').hidden = field('energy').hidden = !planets.length;
    if (!planets.length) return;
    const options = JSON.stringify(planets.map((body) => [body.id, body.name]));
    if (worldOptions !== options) {
      const choice =
        planets.find((b) => b.id === world.value) ??
        planets.find((b) => b.name === 'Terra') ??
        planets[0];
      world.replaceChildren(...planets.map((body) => new Option(body.name, body.id)));
      world.value = choice.id;
      worldOptions = options;
    }
    const planet = planets.find((b) => b.id === world.value);
    const { total, contributions } = incidentRadiation(planet, system.stars);
    const bar = field('flux-bar');
    const split = field('flux-split');
    if (bar.childElementCount !== contributions.length) {
      bar.replaceChildren(...contributions.map(() => document.createElement('span')));
      split.replaceChildren(...contributions.map(() => document.createElement('span')));
    }
    contributions.forEach(({ source, flux }, index) => {
      const segment = bar.children[index];
      const label = split.children[index];
      segment.style.background = label.style.color = componentColor(index);
      segment.style.width = (total ? (100 * flux) / total : 0) + '%';
      label.title = source.name;
      label.textContent = componentLabel(index) + ' · ' + format(flux) + ' W/m²';
    });
    field('total').textContent =
      (system.stars.length === 2 ? 'Soma do par' : 'Soma das estrelas') +
      ' · ' +
      format(total) +
      ' W/m²';
  }
  function showFocus() {
    const multiple = system.stars.length > 2;
    field('focus').hidden = !multiple || shot.draft;
    if (!field('focus').hidden) {
      if (
        orbitSelect.length !== system.orbits.length ||
        system.orbits.some((o, i) => orbitSelect.options[i].value !== o.companion.id)
      )
        orbitSelect.replaceChildren(
          ...system.orbits.map((o, i) => new Option(orbitLabel(i), o.companion.id)),
        );
      orbitSelect.value = focused.orbits.at(-1).companion.id;
    }
    if (shot.draft) field('mode').textContent = 'Prévia da órbita';
    else if (focused.stars.length < system.stars.length)
      field('mode').textContent =
        focused.stars.length + ' de ' + system.stars.length + ' estrelas em foco';
    else if (multiple)
      field('mode').textContent = system.stars.length + ' estrelas · gravidade mútua';
    else
      field('mode').textContent = system.inner.periodDays
        ? 'Sistema em órbita'
        : 'Encontro estelar';
    field('guide').textContent = multiple
      ? 'O alvo marca o baricentro em foco. A linha tracejada acompanha o grupo interno. As curvas e os saltos em anos são aproximados. Avance em dias para observar as perturbações.'
      : 'O alvo marca o centro de massa. Os discos são ampliados. Arraste para girar e use a roda ou a pinça para aproximar.';
  }
  function describe() {
    const { distanceAu, periodDays, speed, eccentricity } = focused.orbits.at(-1);
    showFocus();
    field('title').textContent = system.stars
      .map((star, i) => componentLabel(i) + ' · ' + star.name)
      .join('  +  ');
    field('distance').textContent = format(distanceAu) + ' UA';
    field('period').textContent = periodDays ? format(periodDays) + ' dias' : 'Sem volta fechada';
    field('velocity').textContent = format(auPerDayToKmPerSecond(speed)) + ' km/s';
    field('eccentricity').textContent = format(eccentricity < 1e-6 ? 0 : eccentricity);
    field('total-mass').textContent = format(system.center.mass) + ' M☉';
    field('luminosity').textContent =
      format(system.stars.reduce((sum, star) => sum + luminositySolar(star), 0)) + ' L☉';
    showFlux();
  }
  function showActions(impact) {
    const multiple = system.stars.length > 2;
    const { periodDays } = focused.orbits.at(-1);
    const canOrbit = periodDays && periodDays >= 0.04 && periodDays <= 365;
    field('quarter').textContent = canOrbit ? '+¼ volta' : '+7 dias';
    field('turn').textContent = canOrbit ? '+1 volta' : '+30 dias';
    field('quarter').onclick = () => advance(canOrbit ? periodDays / 4 : 7, field('steps'));
    field('turn').onclick = () => advance(canOrbit ? periodDays : 30, field('steps'));
    field('frame').textContent = multiple
      ? 'Enquadrar sistema na vista orbital'
      : 'Enquadrar par na vista orbital';
    field('impact').textContent = multiple ? 'Provocar colisão de A e B' : 'Provocar colisão';
    field('impact').hidden = !!state().stellar_experiment?.beforeBinaryImpact;
    field('add').hidden = field('impact').hidden && !impact;
    field('impact-hint').hidden = !!impact;
    field('impact-hint').textContent = field('impact').hidden
      ? 'Aproximação iniciada. Avance em dias para acompanhar o encontro ou desfaça para retomar a órbita.'
      : 'Queda frontal em cerca de ' +
        format(headOnApproach(system.inner).days) +
        ' dias. O comando avança até 30 dias e permite desfazer.';
  }
  function showMerger(impact) {
    const survivor = state().bodies.find((body) => body.id === impact.survivor);
    const before = state().stellar_experiment.beforeBinaryImpact.bodies;
    const primary = before.find((body) => body.id === impact.survivor);
    const dwarf = before.find((body) => body.id === impact.removed)?.brown_dwarf;
    let temperature = '';
    if (dwarf && primary && survivor) {
      const beforeK = stellarValues(primary).temperature;
      const afterK = stellarValues(survivor).temperature;
      const label = afterK > beforeK ? 'Aquecimento ilustrativo' : 'Temperatura efetiva';
      temperature = ' · ' + label + ' de ' + format(beforeK) + ' K para ' + format(afterK) + ' K';
    }
    field('result').textContent =
      impact.names.join(' + ') +
      ' · ' +
      format(impact.speed_kms) +
      ' km/s no contato · ' +
      format(impact.energy_j) +
      ' J' +
      (survivor ? ' · Massa final de ' + format(survivor.mass) + ' M☉' : '') +
      temperature +
      '.';
  }
  function update() {
    if (!action.open || action.hidden) return;
    const snapshot = state();
    const active = stellarSystem(snapshot.bodies);
    const prior = snapshot.stellar_experiment?.beforeBinaryImpact;
    const impact =
      prior &&
      snapshot.events.findLast(
        (event) =>
          event.time >= prior.time &&
          event.pre_contact?.target.kind === 'star' &&
          event.pre_contact?.projectile.kind === 'star',
      );
    if (!active || (prior && !impact)) adding = false;
    shot.draft = adding || !active;
    field('fields').hidden = field('create').hidden = !adding && (!!active || !!impact);
    field('cancel').hidden = !adding;
    field('live').hidden = shot.draft;
    field('outcome').hidden = !impact || adding;
    field('warning').textContent = '';
    field('readings').hidden = field('guide').hidden = true;
    if (sceneState.stellarShot === shot) sceneState.stellarShot = null;
    if (impact && !adding) {
      showMerger(impact);
      field('restore').textContent = active
        ? '↶ Restaurar o sistema anterior'
        : '↶ Restaurar as duas estrelas';
      if (!active) return;
    }
    try {
      if (shot.draft && configuredFor !== [snapshot.system_id, active?.stars.length ?? 1].join('/'))
        initialize(active);
      setSystem(shot.draft ? predictBinary(snapshot.bodies, inputs()) : active);
      describe();
      sceneState.stellarShot = shot;
      field('readings').hidden = field('guide').hidden = false;
      field('create').disabled = busy;
      field('impact').disabled = busy;
      if (!shot.draft) showActions(impact);
    } catch (error) {
      if (active) {
        setSystem(active);
        sceneState.stellarShot = shot;
      }
      field('warning').textContent = error.message;
      field('create').disabled = field('impact').disabled = true;
    }
  }
  action.ontoggle = () => {
    adding = false;
    focusId = null;
    if (!action.open) {
      if (sceneState.stellarShot === shot) sceneState.stellarShot = null;
      return;
    }
    shot.view = { yaw: 0, pitch: 0.84, zoom: 1 };
    refresh();
    action.scrollIntoView({ block: 'start' });
  };
  field('add').onclick = () => {
    adding = true;
    configuredFor = null;
    shot.view.zoom = 1;
    update();
    field('fields').scrollIntoView({ block: 'start' });
  };
  field('cancel').onclick = () => {
    adding = false;
    update();
    field('summary').scrollIntoView({ block: 'start' });
  };
  orbitSelect.onchange = () => {
    focusId = orbitSelect.value;
    shot.view.zoom = 1;
    update();
  };
  field('fields').oninput = ({ target }) => {
    if (target === model) chooseProfile();
    else if (['mass', 'radius', 'temperature'].some((name) => field(name) === target))
      model.value = 'custom';
    update();
  };
  world.onchange = showFlux;
  field('energy').onclick = () => {
    $('stellar-settings').open = $('stellar-energy').open = true;
    refresh();
    $('stellar-world').value = world.value;
    $('stellar-climate-tab').click();
    $('stellar-energy').scrollIntoView({ block: 'start' });
  };
  field('day').onclick = () => advance(1, field('steps'));
  field('frame').onclick = () => frameSystem(system);
  field('restore').onclick = () => $('stellar-undo').click();

  async function apply(impact) {
    if (busy) return;
    busy = field('create').disabled = field('impact').disabled = true;
    try {
      if (impact) await api('stellar-binary-impact');
      else await api('stellar-binary', inputs());
      if (!sceneState.stellarPreview) return;
      adding = false;
      focusId = null;
      shot.view.zoom = 1;
      busy = false;
      refresh();
      field(impact && !field('outcome').hidden ? 'outcome' : 'summary').scrollIntoView({
        block: 'start',
      });
    } catch (error) {
      field('warning').textContent = error.message;
    } finally {
      busy = field('create').disabled = field('impact').disabled = false;
    }
  }
  field('create').onclick = () => apply(false);
  field('impact').onclick = () => apply(true);
  return { update };
}
