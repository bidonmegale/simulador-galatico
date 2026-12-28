import { KM_PER_AU } from '../../core/physics/units.js';
export function createCollisionControlsController({
  renderer,
  labSession,
  getState,
  api,
  showCollision,
  $,
  body,
  update,
}) {
  for (const [id, key, scale] of /** @type {Array<[string,string,number]>} */ ([
    ['tide-rigidity', 'rigidity', 1],
    ['tide-stretch', 'maxStretch', 100],
    ['tide-start', 'startRadii', 1],
  ])) {
    const input = $(id);
    input.onchange = async () => {
      try {
        if (input.value !== '' && input.validity.valid)
          await api('tides', { [key]: input.valueAsNumber / scale });
      } catch (error) {
        $('lab-error').textContent = error.message;
      }
      input.value = String(renderer.tideSettings[key] * scale);
    };
  }
  let collisionKey = '';
  function updateCollision() {
    const planet = body();
    const valid = planet?.kind === 'planet' && planet.mass > 0;
    const sources = valid
      ? getState().bodies.filter(
          (x) =>
            x.id !== planet.id &&
            ['planet', 'moon', 'asteroid', 'comet'].includes(x.kind) &&
            x.mass > 0 &&
            x.mass <= planet.mass &&
            !x.debris &&
            !x.stream,
        )
      : [];
    const key = JSON.stringify([planet?.id, sources.map((x) => [x.id, x.name])]);
    if (key !== collisionKey) {
      collisionKey = key;
      const select = $('collision-source');
      const previous = select.value;
      select.replaceChildren();
      for (const source of sources) {
        const option = document.createElement('option');
        option.value = source.id;
        option.textContent = source.name;
        select.append(option);
      }
      if (sources.some((x) => x.id === previous)) select.value = previous;
      else if (planet?.name === 'Terra' && sources.some((x) => x.name === 'Lua'))
        select.value = sources.find((x) => x.name === 'Lua').id;
      $('collision-feedback').textContent = valid
        ? sources.length
          ? ''
          : 'Nenhum corpo com massa compatível disponível.'
        : 'Selecione um planeta para este experimento.';
    }
    const disk = planet?.impact_disk?.filter((p) => p.lunar);
    const packet = disk?.at(-1);
    const moon = sources.findLast((x) => x.parent === planet.id && x.impact_origin?.birth_a);
    let phase = '';
    if (packet) {
      const age = getState().time - packet.born;
      phase =
        age < packet.period
          ? '1 · Espiral de ejeção'
          : age < packet.settle * 0.5
            ? '2 · Disco de rocha e vapor'
            : age < packet.settle * 2
              ? '3 · Achatamento e chuva de magma'
              : '4 · Acreção além do limite de Roche';
      if (age >= packet.settle * 0.5) {
        const count = disk.filter((p) => p.batch === packet.batch && p.group).length;
        if (count)
          phase += ' · ' + count + (count === 1 ? ' aglomerado externo' : ' aglomerados externos');
      }
    } else if (moon) {
      const hot = moon.environment?.temperature_k > 2100;
      phase =
        (hot ? '5 · Lua incandescente' : '6 · Resfriamento e afastamento') +
        ' · ' +
        Math.round(moon.kepler.a * KM_PER_AU).toLocaleString('pt-BR') +
        ' km do centro';
    }
    $('lunar-phase').textContent = phase;
    $('collision-target').textContent = planet?.name || '—';
    $('collision-launch').disabled = labSession.busy || !valid || !sources.length;
    const source = sources.find((x) => x.id === $('collision-source').value);
    const cinema = !!showCollision && ['planet', 'moon'].includes(source?.kind);
    $('collision-cinema').hidden = $('cinema-hint').hidden = !cinema;
    $('collision-cinema').disabled = labSession.busy || !cinema;
  }
  $('collision-source').onchange = updateCollision;
  async function launchWorld(cinema) {
    const planet = body();
    if (planet?.kind !== 'planet' || labSession.busy) return;
    const source = $('collision-source').value;
    labSession.busy = true;
    updateCollision();
    try {
      const snapshot = await api('state');
      await api('collision-launch', {
        target: planet.id,
        source,
        speed: Number($('collision-speed').value),
        angle: Number($('collision-angle').value),
      });
      labSession.undo.push({ snapshot, label: 'lançar corpo', target: planet.id });
      labSession.undo = labSession.undo.slice(-8);
      if (cinema) showCollision(planet.id, source);
      $('collision-feedback').textContent =
        'Corpo lançado contra ' + planet.name + '. Acompanhe o impacto e avance a evolução.';
    } catch (error) {
      $('collision-feedback').textContent = error.message;
    } finally {
      labSession.busy = false;
      update();
    }
  }
  $('collision-launch').onclick = () => launchWorld(false);
  $('collision-cinema').onclick = () => launchWorld(true);

  return { updateCollision };
}
