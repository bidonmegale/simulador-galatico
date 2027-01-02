import { stellarViewSystem } from './centauri.js';
import { donorDescription } from './donor-description.js';
import { setCompanionCurve } from './numeric-controls.js';
import { stellarAdjustments } from '../../domain/stars/adjustments.js';
import { stellarFeeding } from '../../domain/stars/stellar-feeding.js';
import { accretionAt } from '../../domain/stars/accretion.js';
import {
  SOLAR_MASS_KG,
  SECONDS_PER_DAY,
  DAYS_PER_JULIAN_YEAR,
  auPerDayToKmPerSecond,
} from '../../core/physics/units.js';
import { getBinaryProfiles, getMainSequence } from '../../infrastructure/browser/services.js';
import {
  availableCompanionName,
  stellarEncounters,
  innerPerturbation,
  predictBinary,
  headOnApproach,
} from '../../domain/stars/stellar-pair.js';
import { photosphereLuminosity, luminositySolar, stellarValues } from '../../domain/stars/model.js';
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
        setSystem(stellarViewSystem(current));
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
          shot.draft,
        );
    },
  };
  let system, focused, tracks, lastTime, lastRevision, worldOptions, configuredFor;
  let focusId = null;
  let adding = false;
  let busy = false;
  let suggestedName, customName, reviewedEvent;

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
    const kind = getBinaryProfiles().profiles[model.value]?.compactKind;
    return {
      name: field('name').value,
      compactKind: kind === 'black_hole' || kind === 'neutron_star' ? kind : undefined,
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
    for (const key of ['radius', 'temperature'])
      field(key + '-field').hidden = !!profile?.compactKind;
    if (!profile) return;
    field('mass').value = profile.mass;
    setCompanionCurve(
      field,
      profile.compactKind
        ? null
        : stellarAdjustments(
            { ...profile, luminosity: photosphereLuminosity(profile.radius, profile.temperature) },
            getMainSequence(),
          ),
    );
    if (!profile.compactKind) {
      field('radius').value = profile.radius;
      field('temperature').value = profile.temperature;
    }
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
    customName = false;
    suggestedName = availableCompanionName(state().bodies, suggestion?.name ?? 'Companheira');
    field('name').value = suggestedName;
    field('separation').value = active
      ? Number(Math.min(1000, systemSpan(active) * presets.separationFactor).toPrecision(6))
      : presets.separationAu;
    field('speed').value = presets.speedRatio;
    field('phase').value = suggestion?.phaseDegrees ?? presets.phaseDegrees;
    field('create').textContent = active
      ? 'Adicionar ' + (count + 1) + 'º corpo'
      : 'Criar sistema binário';
    configuredFor = [state().system_id, count].join('/');
  }
  function showReference(active) {
    const count = active?.stars.length ?? 1;
    field('reference').textContent = active
      ? 'Separação e velocidade em relação ao baricentro dos ' +
        count +
        ' corpos atuais. A gravidade mútua pode alterar as órbitas.'
      : 'Separação entre os centros de A e B. Use 1× para uma órbita circular.';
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
        focused.stars.length + ' de ' + system.stars.length + ' corpos em foco';
    else if (multiple)
      field('mode').textContent = system.stars.length + ' corpos · gravidade mútua';
    else
      field('mode').textContent = system.inner.periodDays
        ? 'Sistema em órbita'
        : 'Encontro estelar';
    field('guide').textContent = multiple
      ? 'O alvo marca o baricentro em foco. A linha tracejada acompanha o grupo interno. As curvas e os saltos em anos são aproximados. Avance em dias para observar as perturbações.'
      : 'O alvo marca o centro de massa. Os discos são ampliados. Arraste para girar e use a roda ou a pinça para aproximar.';
  }
  function riskText({ i, j, outcome, transfer }) {
    const labels = {
      tides: 'Ruptura por marés',
      capture: 'Colisão e captura',
      merger: 'Fusão de buracos negros',
      collision: 'Colisão',
    };
    const pair = componentLabel(i) + ' e ' + componentLabel(j);
    let text = labels[outcome] + ' entre ' + pair + '.';
    if (transfer) {
      const { receiver, donor, captured, mass } = transfer;
      text +=
        ' O buraco negro ' +
        componentLabel(receiver) +
        ' pode capturar ' +
        format(captured) +
        ' M☉ de ' +
        componentLabel(donor) +
        '.';
      if (mass > captured) text += ' Cerca de ' + format(mass - captured) + ' M☉ escapariam.';
    }
    return text;
  }
  function showFeeding() {
    const panel = field('feeding');
    const flows = stellarFeeding(system.stars);
    panel.hidden = !flows.length;
    if (!flows.length) return;
    const massText = (mass) =>
      mass < 1e-6 ? format(mass * SOLAR_MASS_KG) + ' kg' : format(mass) + ' M☉';
    const lines = [];
    for (const { donor, hole, rate, filling, onsetAu, overflow } of flows) {
      lines.push(
        donor.name +
          ' → ' +
          hole.name +
          ' · ' +
          (overflow ? 'Transbordamento de Roche' : 'Captura de vento estelar'),
      );
      const annual = (rate * DAYS_PER_JULIAN_YEAR).toExponential(2).replace('.', ',');
      lines.push(
        'Taxa estimada · ' + annual + ' M☉/ano · ' + massText(rate / SECONDS_PER_DAY) + '/s',
      );
      const track = donorDescription(donor);
      lines.push(track.label + (overflow || track.exposed ? ' · ' + track.consequence : ''));
      if (filling <= 1 && !track.exposed)
        lines.push(
          'Sem transbordamento. Só o vento transfere massa, e a variação pode ficar abaixo da precisão exibida.',
        );
      lines.push('Destino possível · ' + track.fate);
      lines.push(
        'Lóbulo de Roche · ' +
          format(100 * filling) +
          '% preenchido. Contato abaixo de ' +
          format(onsetAu) +
          ' UA.',
      );
    }
    if (!shot.draft) {
      for (const hole of new Set(flows.map((flow) => flow.hole))) {
        const gas = accretionAt(hole, state().time);
        lines.push(
          hole.name +
            ' · Recebido ' +
            massText(hole.accretion?.fed ?? 0) +
            ' · Disco ' +
            massText(gas.disk),
        );
      }
    }
    if (shot.draft)
      lines.push('Prévia · avance o relógio após criar o sistema para acompanhar a captura.');
    panel.textContent = lines.join('\n');
  }
  function showForecast() {
    showFeeding();
    const risks = stellarEncounters(system.stars);
    const forecast = field('forecast');
    forecast.dataset.risk = String(!!risks.length);
    const orbit = focused.orbits.at(-1);
    const index = focused.orbits.length - 1;
    const messages = [];
    const multiple = system.stars.length > 2;
    const involvesFocus = risks.some(({ i, j }) => i <= index && j === index + 1);
    if (!involvesFocus) {
      const path = orbit.periodDays
        ? orbit.eccentricity < 1e-6
          ? 'órbita circular'
          : 'órbita elíptica'
        : 'trajetória de escape';
      messages.push(orbitLabel(index) + ' · ' + path + '.');
    }
    if (risks.length) {
      messages.push('Risco de encontro.', ...risks.map(riskText));
      messages.push(
        state().collisions ? 'Avance em dias para acompanhar.' : 'Colisões desativadas no cenário.',
      );
    } else {
      messages.push('Sem colisão prevista.');
    }
    if (shot.draft) {
      const change = auPerDayToKmPerSecond(orbit.speed * orbit.fraction);
      messages.push(
        'A inclusão desvia a trajetória de ' +
          (multiple ? 'cada corpo anterior' : 'A') +
          ' e muda sua velocidade em ' +
          format(change) +
          ' km/s.',
      );
      const body = orbit.companion;
      if (body.kind !== 'star')
        messages.push(
          (body.kind === 'black_hole' ? 'Horizonte' : 'Raio') +
            ' · ' +
            format(body.radius) +
            ' km.',
        );
    }
    if (multiple)
      messages.push(
        'Desvio da órbita de A e B · a perturbação externa equivale a ' +
          format(100 * innerPerturbation(system.stars)) +
          '% da atração mútua agora. As previsões por par podem mudar.',
      );
    forecast.textContent = messages.join(' ');
  }
  function showLastEvent(snapshot) {
    const before = snapshot.stellar_experiment?.before;
    const event =
      before &&
      snapshot.events.findLast(
        (e) =>
          e.number > before.collision_count &&
          e.removed?.startsWith('stellar-companion-') &&
          (e.survivor === 'sun' || e.survivor.startsWith('stellar-companion-')),
      );
    const notice = field('last-event');
    notice.hidden = !event;
    if (!event) return null;
    const survivor = snapshot.bodies.find((b) => b.id === event.survivor);
    notice.textContent =
      'Último encontro · ' +
      event.names.join(' + ') +
      (survivor
        ? ' · Massa atual de ' + survivor.name + ' · ' + format(survivor.mass) + ' M☉'
        : '') +
      (event.ejected_mass_solar ? ' · Ejeção de ' + format(event.ejected_mass_solar) + ' M☉' : '');
    return event.id;
  }
  function describe() {
    showForecast();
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
    const compact = system.stars.slice(0, 2).some((body) => body.kind !== 'star');
    if (compact) {
      field('impact').hidden = field('impact-hint').hidden = true;
      field('add').hidden = false;
      return;
    }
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
    const active = stellarViewSystem(snapshot);
    const lastEvent = showLastEvent(snapshot);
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
    field('feeding').hidden = true;
    field('forecast').textContent = '';
    field('warning').textContent = '';
    field('readings').hidden = field('guide').hidden = true;
    if (sceneState.stellarShot === shot) sceneState.stellarShot = null;
    field('restart').hidden = true;
    if (!active && !impact && lastEvent && lastEvent !== reviewedEvent) {
      // Após o encontro, mostrar o remanescente até o jogador pedir uma nova prévia.
      field('fields').hidden = field('create').hidden = true;
      field('restart').hidden = false;
      field('restart').onclick = () => {
        reviewedEvent = lastEvent;
        configuredFor = null;
        update();
      };
      return;
    }
    if (impact && !adding) {
      field('last-event').hidden = true;
      showMerger(impact);
      field('restore').textContent = active
        ? '↶ Restaurar o sistema anterior'
        : '↶ Restaurar as duas estrelas';
      if (!active) return;
    }
    try {
      if (shot.draft && configuredFor !== [snapshot.system_id, active?.stars.length ?? 1].join('/'))
        initialize(active);
      if (shot.draft) showReference(active);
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
    if (target === model) {
      chooseProfile();
      const profile = getBinaryProfiles().profiles[model.value];
      if (profile?.compactKind && !customName)
        field('name').value = availableCompanionName(state().bodies, profile.label);
      else if (!customName) field('name').value = suggestedName;
    } else if (target === field('name')) customName = true;
    else if (
      !getBinaryProfiles().profiles[model.value]?.compactKind &&
      ['mass', 'radius', 'temperature'].some((name) => field(name) === target)
    )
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
  field('hour').onclick = () => advance(1 / 24, field('steps'));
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
