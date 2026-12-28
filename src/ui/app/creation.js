import {
  auPerDayToKmPerSecond,
  degreesToRadians,
  radiansToDegrees,
  EARTH_RADIUS_KM,
} from '../../core/physics/units.js';
import { getComets } from '../../infrastructure/browser/services.js';
export function createCreationController({
  simulationSession,
  navigationState,
  sceneState,
  galaxyState,
  $,
  galaxyRenderer,
  AU,
  G,
  number,
  genesis,
  toast,
  api,
  enterSystem,
  selectBody,
  zoom,
  home,
  returnToCivilization,
}) {
  const presets = {
    planet: {
      name: 'Novo planeta',
      mass: 1,
      radius: EARTH_RADIUS_KM,
      color: '#b9a2ff',
      a: 2.5,
      e: 0.05,
      inclination: 0,
      phase: 45,
    },
    moon: {
      name: 'Nova lua',
      mass: 0.001,
      radius: 1000,
      color: '#c6cbd4',
      a: 384400,
      e: 0.01,
      inclination: 5,
      phase: 90,
    },
    comet: {
      name: 'Novo cometa',
      mass: 1e-10,
      radius: 5,
      color: '#a0e9ee',
      a: 12,
      e: 0.85,
      inclination: 35,
      phase: 12,
    },
    asteroid: {
      name: 'Novo asteroide',
      mass: 0.0001,
      radius: 200,
      color: '#afa59d',
      a: 2.8,
      e: 0.18,
      inclination: 8,
      phase: 120,
    },
  };
  Object.assign(presets, {
    neutron_star: {
      name: 'Estrela de nêutrons',
      mass: 466000,
      radius: 12,
      color: '#c3eaff',
      a: 15,
      e: 0.05,
      inclination: 0,
      phase: 45,
    },
    black_hole: {
      name: 'Buraco negro',
      mass: 1665000,
      radius: 14.8,
      color: '#ffac66',
      a: 30,
      e: 0.05,
      inclination: 0,
      phase: 45,
    },
    pulsar: {
      name: 'Novo pulsar',
      mass: 466000,
      radius: 12,
      color: '#8bcfff',
      a: 20,
      e: 0.05,
      inclination: 15,
      phase: 45,
    },
    magnetar: {
      name: 'Novo magnetar',
      mass: 600000,
      radius: 12,
      color: '#db9aff',
      a: 25,
      e: 0.05,
      inclination: 10,
      phase: 45,
    },
  });
  // Friendly controls and exact elements share the existing creation payload.
  function orbitPreviewPoint(e, phase) {
    const mean = degreesToRadians(phase);
    // Bisection remains stable for nearly parabolic ellipses.
    let lo = 0;
    let hi = 2 * Math.PI;
    for (let n = 0; n < 48; n++) {
      const mid = (lo + hi) / 2;
      if (mid - e * Math.sin(mid) < mean) lo = mid;
      else hi = mid;
    }
    const E = (lo + hi) / 2;
    return { x: 180 + 82 * Math.cos(E), y: 100 - 82 * Math.sqrt(1 - e * e) * Math.sin(E) };
  }
  function updateFriendlyOrbit() {
    const form = $('add-form');
    const moon = form.elements.kind.value === 'moon';
    const a = Number(form.elements.a.value);
    const e = Number(form.elements.e.value);
    const tilt = Number(form.elements.inclination.value);
    const phase = Number(form.elements.phase.value);
    for (const [id, key] of [
      ['orbit-size', 'a'],
      ['orbit-shape', 'e'],
      ['orbit-tilt', 'inclination'],
      ['orbit-start', 'phase'],
    ])
      $(id).value = form.elements[key].value;
    $('orbit-size').min = form.elements.a.min;
    $('orbit-size').max = form.elements.a.max;
    $('orbit-size-unit').textContent = moon ? 'em km do planeta' : 'em distâncias Terra–Sol';
    $('orbit-shortcuts').hidden = moon;
    const valid =
      Number.isFinite(a) &&
      a > 0 &&
      Number.isFinite(e) &&
      e >= 0 &&
      e < 1 &&
      Number.isFinite(tilt) &&
      Number.isFinite(phase) &&
      phase >= 0 &&
      phase <= 360;
    if (!valid) {
      $('orbit-size-hint').textContent = 'Informe valores válidos para atualizar a prévia.';
      return;
    }
    const references = [
      { a: 0.387, name: 'Mercúrio' },
      { a: 0.723, name: 'Vênus' },
      { a: 1, name: 'Terra' },
      { a: 1.524, name: 'Marte' },
      { a: 5.203, name: 'Júpiter' },
      { a: 9.537, name: 'Saturno' },
      { a: 19.19, name: 'Urano' },
      { a: 30.07, name: 'Netuno' },
    ];
    let reference = '';
    if (!moon) {
      const near = references.find((r) => Math.abs(a - r.a) / r.a < 0.08);
      const next = references.findIndex((r) => r.a > a);
      reference = near
        ? `Tamanho parecido com a órbita de ${near.name}.`
        : next === 0
          ? 'Menor que a órbita de Mercúrio.'
          : next === -1
            ? 'Maior que a órbita de Netuno.'
            : `Entre os tamanhos das órbitas de ${references[next - 1].name} e ${references[next].name}.`;
    }
    $('orbit-size-hint').textContent = moon
      ? 'Medida entre os centros. O caminho precisa ficar fora da superfície do planeta.'
      : `${number(a, 3)} vezes a distância média Terra–Sol. ${reference}`;
    $('orbit-shape-value').textContent =
      e < 0.02
        ? 'Quase circular'
        : e < 0.25
          ? 'Pouco alongada'
          : e < 0.7
            ? 'Alongada'
            : 'Muito alongada';
    $('orbit-shape').setAttribute('aria-valuetext', $('orbit-shape-value').textContent);
    $('orbit-tilt-value').textContent =
      `${number(tilt, 1)}° · ${tilt < 1 ? 'Alinhada' : tilt > 90 ? 'Sentido inverso' : tilt === 90 ? 'Perpendicular' : 'Inclinada'}`;
    $('orbit-tilt').setAttribute('aria-valuetext', $('orbit-tilt-value').textContent);
    $('orbit-start-value').textContent = `${number((phase / 360) * 100, 1)}% da volta em tempo`;
    $('orbit-start').setAttribute('aria-valuetext', $('orbit-start-value').textContent);
    const point = orbitPreviewPoint(e, phase);
    $('orbit-preview-path').setAttribute('ry', 82 * Math.sqrt(1 - e * e));
    $('orbit-preview-center').setAttribute('cx', 180 + 82 * e);
    $('orbit-preview-center').style.fill = moon ? '#c5b6ff' : '#ffdc8a';
    $('orbit-preview-body').setAttribute('cx', point.x);
    $('orbit-preview-body').setAttribute('cy', point.y);
    $('orbit-preview-body').style.fill = form.elements.color.value;
    $('orbit-preview').setAttribute(
      'aria-label',
      `Órbita ${$('orbit-shape-value').textContent.toLowerCase()}. Clique para escolher a posição inicial; o controle abaixo também permite ajustar.`,
    );
    const unit = moon ? 'km' : 'distâncias Terra–Sol';
    $('orbit-distance-summary').textContent =
      `Mais perto: ${number(a * (1 - e), moon ? 0 : 3)} · Mais longe: ${number(a * (1 + e), moon ? 0 : 3)} ${unit}`;
    const angle = degreesToRadians(tilt);
    const dx = 80 * Math.cos(angle);
    const dy = 26 * Math.sin(angle);
    $('orbit-tilt-line').setAttribute('d', `M${150 - dx} ${36 + dy}L${150 + dx} ${36 - dy}`);
  }
  for (const [id, key] of [
    ['orbit-size', 'a'],
    ['orbit-shape', 'e'],
    ['orbit-tilt', 'inclination'],
    ['orbit-start', 'phase'],
  ]) {
    $(id).oninput = () => {
      const source = $(id);
      const target = $('add-form').elements[key];
      target.value = source.value;
      updateFriendlyOrbit();
    };
  }
  $('add-form').addEventListener('input', (event) => {
    if (['a', 'e', 'inclination', 'phase', 'node', 'arg', 'color'].includes(event.target.name))
      updateFriendlyOrbit();
  });
  $('orbit-preview').onclick = (event) => {
    const form = $('add-form');
    const e = Number(form.elements.e.value);
    if (!Number.isFinite(e) || e < 0 || e >= 1) return;
    const svg = $('orbit-preview');
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const local = point.matrixTransform(matrix.inverse());
    // Choose the closest point on the displayed ellipse, then convert E to mean anomaly.
    let best = Infinity;
    let phase = 0;
    for (let i = 0; i < 1440; i++) {
      const E = (i / 1440) * 2 * Math.PI;
      const x = 180 + 82 * Math.cos(E);
      const y = 100 - 82 * Math.sqrt(1 - e * e) * Math.sin(E);
      const distance = (x - local.x) ** 2 + (y - local.y) ** 2;
      if (distance < best) {
        best = distance;
        phase = radiansToDegrees(E - e * Math.sin(E));
      }
    }
    form.elements.phase.value = phase;
    updateFriendlyOrbit();
  };
  const orbitTemplates = {
    earth: { a: 1, e: 0.0167, inclination: 0 },
    mars: { a: 1.524, e: 0.0934, inclination: 1.85 },
    comet: { a: 12, e: 0.85, inclination: 35 },
  };
  document.querySelectorAll('[data-orbit-template]').forEach(
    /** @param {HTMLElement} button */ (button) =>
      (button.onclick = () => {
        const form = $('add-form');
        for (const [key, value] of Object.entries(orbitTemplates[button.dataset.orbitTemplate]))
          form.elements[key].value = value;
        form.elements.phase.value = 45;
        form.elements.node.value = 0;
        form.elements.arg.value = 0;
        updateFriendlyOrbit();
      }),
  );
  // Reveal invalid exact inputs before the browser tries to focus them.
  $('add-form').addEventListener(
    'invalid',
    (event) => {
      if ($('orbit-advanced').contains(event.target)) $('orbit-advanced').open = true;
    },
    true,
  );
  function updateReplacement() {
    const form = $('add-form');
    const replacing = !!$('replace-select').value;
    $('orbit-advanced').hidden = replacing;
    $('simple-orbit-fields').hidden = replacing || form.elements.mode.value === 'cartesian';
    $('simple-orbit-fields')
      .querySelectorAll('input,button')
      .forEach((i) => (i.disabled = replacing || form.elements.mode.value === 'cartesian'));
    if (!replacing && form.elements.mode.value === 'cartesian') $('orbit-advanced').open = true;
    $('initial-fields').hidden = replacing;
    $('creation-mode').disabled = replacing;
    $('orbital-fields').hidden = replacing || form.elements.mode.value === 'cartesian';
    $('cartesian-fields').hidden = replacing || form.elements.mode.value !== 'cartesian';
    for (const id of ['orbital-fields', 'cartesian-fields'])
      $(id)
        .querySelectorAll('input')
        .forEach((i) => (i.disabled = replacing || $(id).hidden));
    form.querySelector('[type=submit]').textContent = replacing
      ? 'Substituir e simular'
      : '＋ Criar e simular';
    updateFriendlyOrbit();
  }
  $('replace-select').onchange = () => {
    if ($('replace-select').value && $('add-form').elements.kind.value === 'moon')
      choosePreset('planet');
    updateReplacement();
  };
  function moonDefaults(planet) {
    if (!planet) return;
    const form = $('add-form');
    form.elements.a.value = planet.name === 'Terra' ? 384400 : Math.max(20000, planet.radius * 12);
    form.elements.name.value = `Nova lua de ${planet.name}`;
  }
  function choosePreset(kind) {
    if (kind === 'moon') $('replace-select').value = '';
    const form = $('add-form');
    const moon = kind === 'moon';
    const hasSun = simulationSession.snapshot.bodies.some((b) => b.id === 'sun');
    form.elements.node.value = 0;
    form.elements.arg.value = 0;
    $('famous-field').hidden = kind !== 'comet';
    $('famous-comet').disabled = kind !== 'comet' || !hasSun;
    $('famous-comet').value = '';
    form.elements.kind.value = kind;
    for (const [key, value] of Object.entries(presets[kind])) form.elements[key].value = value;
    document
      .querySelectorAll('[data-preset]')
      .forEach(
        /** @param {HTMLElement} b */ (b) =>
          b.classList.toggle('active', b.dataset.preset === kind),
      );
    $('parent-field').hidden = !moon;
    $('parent-select').disabled = !moon;
    $('parent-select').replaceChildren();
    for (const planet of simulationSession.snapshot.bodies.filter(
      (b) => b.kind === 'planet' && b.mass > 0,
    )) {
      const option = document.createElement('option');
      option.value = planet.id;
      option.textContent = planet.name;
      $('parent-select').append(option);
    }
    if (moon) {
      const planet =
        simulationSession.snapshot.bodies.find(
          (b) => b.id === navigationState.systemRoot && b.kind === 'planet' && b.mass > 0,
        ) ||
        simulationSession.snapshot.bodies.find(
          (b) => b.name === 'Terra' && b.kind === 'planet' && b.mass > 0,
        ) ||
        simulationSession.snapshot.bodies.find((b) => b.kind === 'planet' && b.mass > 0);
      if (planet) {
        $('parent-select').value = planet.id;
        moonDefaults(planet);
      }
    }
    $('orbit-unit').textContent = moon ? 'km do planeta' : 'UA';
    form.elements.a.min = moon ? '1' : '.05';
    form.elements.a.max = moon ? String(1000 * AU) : '1000';
    $('orbital-option').disabled = !moon && !hasSun;
    $('orbital-option').textContent = moon
      ? 'Órbita ao redor do planeta'
      : 'Órbita ao redor do Sol';
    $('cartesian-option').textContent = moon
      ? 'Posição e velocidade · relativas ao planeta'
      : hasSun
        ? 'Posição e velocidade · relativas ao Sol'
        : 'Posição e velocidade · relativas à origem';
    $('orbit-hint').textContent = moon
      ? 'Distância entre os centros em km. A órbita deve ficar fora da superfície do planeta. A gravidade dos outros corpos pode alterar a estabilidade.'
      : 'O tamanho define a escala da órbita; o formato define quanto a distância varia durante a volta. A prévia é ilustrativa: a gravidade dos outros corpos pode mudar o caminho.';
    $('cartesian-hint').textContent = moon
      ? 'Posição XYZ em km e velocidade em km/s, relativas ao planeta escolhido.'
      : hasSun
        ? 'Coordenadas heliocêntricas em UA, no plano da eclíptica. O eixo Z aponta para fora do plano.'
        : 'Sem Sol: posição em UA e velocidade em km/s relativas à origem inercial do cenário.';
    document
      .querySelectorAll('.position-unit')
      .forEach((unit) => (unit.textContent = moon ? 'km' : 'UA'));
    if (moon) {
      form.elements.x.value = form.elements.a.value;
      form.elements.y.value = 0;
      form.elements.z.value = 0;
      const planet = simulationSession.snapshot.bodies.find(
        (b) => b.id === $('parent-select').value,
      );
      form.elements.vx.value = 0;
      form.elements.vy.value = planet
        ? auPerDayToKmPerSecond(Math.sqrt((G * planet.mass) / (Number(form.elements.a.value) / AU)))
        : 1;
      form.elements.vz.value = 0;
    } else {
      form.elements.x.value = 2.5;
      form.elements.y.value = 0;
      form.elements.z.value = 0;
      form.elements.vx.value = 0;
      form.elements.vy.value = 19;
      form.elements.vz.value = 0;
    }
    form.elements.mode.value = !moon && !hasSun ? 'cartesian' : 'orbital';
    $('orbit-advanced').open = form.elements.mode.value === 'cartesian';
    updateReplacement();
  }
  $('parent-select').onchange = () => {
    const planet = simulationSession.snapshot.bodies.find((b) => b.id === $('parent-select').value);
    moonDefaults(planet);
    if (planet) {
      const form = $('add-form');
      form.elements.x.value = form.elements.a.value;
      form.elements.vy.value = auPerDayToKmPerSecond(
        Math.sqrt((G * planet.mass) / (Number(form.elements.a.value) / AU)),
      );
    }
    updateFriendlyOrbit();
  };
  document
    .querySelectorAll('[data-preset]')
    .forEach(
      /** @param {HTMLElement} button */ (button) =>
        (button.onclick = () => choosePreset(button.dataset.preset)),
    );
  for (const comet of getComets() || []) {
    const option = document.createElement('option');
    option.value = comet.id;
    option.textContent = comet.name;
    $('famous-comet').append(option);
  }
  $('famous-comet').onchange = () => {
    const comet = (getComets() || []).find((c) => c.id === $('famous-comet').value);
    if (!comet || !simulationSession.snapshot.bodies.some((b) => b.id === 'sun')) return;
    const form = $('add-form');
    for (const key of ['name', 'mass', 'radius', 'color', 'a', 'e', 'inclination', 'node', 'arg'])
      form.elements[key].value = comet[key];
    const n = Math.sqrt(G / comet.a ** 3);
    form.elements.phase.value =
      (((comet.phase + radiansToDegrees(n * simulationSession.snapshot.time)) % 360) + 360) % 360;
    form.elements.mode.value = 'orbital';
    $('creation-mode').onchange({ target: { value: 'orbital' } });
  };
  $('creation-mode').onchange = (e) => {
    const cartesian = e.target.value === 'cartesian';
    $('orbital-fields').hidden = cartesian;
    $('cartesian-fields').hidden = !cartesian;
    $('orbital-fields')
      .querySelectorAll('input')
      .forEach((i) => (i.disabled = cartesian));
    $('cartesian-fields')
      .querySelectorAll('input')
      .forEach((i) => (i.disabled = !cartesian));
    updateReplacement();
  };
  $('add-form').onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target;
    /** @type {Record<string,FormDataEntryValue|number|number[]>} */
    const data = Object.fromEntries(new FormData(form));
    if (!data.replace && data.kind === 'moon' && data.mode !== 'cartesian')
      data.a = Number(data.a) / AU;
    if (data.mode === 'cartesian') {
      data.position = ['x', 'y', 'z'].map((k) => Number(data[k]) / (data.kind === 'moon' ? AU : 1));
      data.velocity = ['vx', 'vy', 'vz'].map((k) => Number(data[k]));
    }
    const button = form.querySelector('[type=submit]');
    button.disabled = true;
    $('form-error').textContent = '';
    try {
      const before = new Set(simulationSession.snapshot.bodies.map((b) => b.id));
      const next = await api('add', data);
      const added = data.replace
        ? next.bodies.find((b) => b.id === data.replace)
        : next.bodies.find((b) => !before.has(b.id));
      sceneState.trails.clear();
      sceneState.orbitStamp = -Infinity;
      $('add-dialog').close();
      if (added) {
        if (added.parent) enterSystem(added.parent);
        selectBody(added.id);
      }
      toast(
        data.replace
          ? 'Planeta substituído. A gravidade foi recalculada.'
          : 'Corpo adicionado. A gravidade já está agindo.',
      );
    } catch (err) {
      $('form-error').textContent = err.message;
    } finally {
      button.disabled = false;
    }
  };
  window.addEventListener('keydown', (e) => {
    if (genesis.active) {
      if (e.key === 'Escape') {
        e.preventDefault();
        genesis.close();
      }
      if (e.code === 'Space' && !e.repeat && document.activeElement?.tagName !== 'BUTTON') {
        e.preventDefault();
        $('genesis-pause').click();
      }
      return;
    }
    if (
      navigationState.viewMode === 'galaxy' &&
      galaxyState.civilizationMap &&
      e.key === 'Escape'
    ) {
      e.preventDefault();
      returnToCivilization();
      return;
    }
    if (navigationState.viewMode === 'galaxy') {
      if (['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(document.activeElement.tagName))
        return;
      if (e.code === 'Space') {
        e.preventDefault();
        $('galaxy-pause').click();
      }
      if (e.key.toLowerCase() === 'h') galaxyRenderer.overview();
      if (e.key === '+' || e.key === '=') galaxyRenderer.zoom(0.8);
      if (e.key === '-') galaxyRenderer.zoom(1.25);
      return;
    }
    if (e.key === 'Escape' && $('lab-dialog').open) {
      $('lab-dialog').close();
      return;
    }
    if (
      document.querySelector('dialog[open]') ||
      ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(document.activeElement.tagName)
    )
      return;
    if (e.code === 'Space') {
      e.preventDefault();
      $('pause').click();
    }
    if (e.key.toLowerCase() === 'h') home();
    if (e.key === '+' || e.key === '=') zoom(0.8);
    if (e.key === '-') zoom(1.25);
  });

  return { choosePreset, presets, orbitPreviewPoint, updateFriendlyOrbit };
}
