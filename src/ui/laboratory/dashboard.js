import { KM_PER_AU } from '../../core/physics/units.js';
export function createDashboardController({
  labSession,
  getState,
  renderer,
  calendar,
  $,
  labModel,
  overview,
  overviewTitle,
  overviewStats,
  updateCollision,
  spherePreview,
  updateSpace,
  formatNumber,
  big,
  temperature,
  body,
  controls,
  defaults,
  gameUpdate,
  populationText,
  updateImpact,
  shadePreview,
  mirrorPreview,
}) {
  function update() {
    updateCollision();
    if (!$('lab-dialog').open) return;
    const planet = body();
    $('lab-name').textContent = planet ? `Laboratório · ${planet.name}` : 'Corpo removido';
    $('lab-undo').textContent = labSession.undo.length
      ? `↶ Desfazer: ${labSession.undo.at(-1).label}`
      : '↶ Desfazer experimento';
    const state = getState();
    const date = calendar();
    $('lab-date').textContent = date.date;
    $('lab-date').dateTime = date.iso;
    $('lab-clock').textContent = date.clock;
    $('lab-elapsed').textContent =
      `${formatNumber(state.time / labModel.YEAR_DAYS, 2)} anos desde o início · ${formatNumber(state.speed, 1)} dias/s`;
    $('lab-play').textContent = state?.paused ? '▶ Retomar tempo' : 'Ⅱ Pausar tempo';
    if (!planet) {
      updateImpact(null, state);
      updateSpace(null, state);
      $('lab-game-panel').hidden = true;
      $('lab-status').textContent = 'O corpo foi removido do cenário.';
      for (const id of [
        'lab-temperature',
        'lab-equilibrium',
        'lab-pressure',
        'lab-water',
        'lab-phase',
        'lab-layer',
      ])
        $(id).textContent = '—';
      $('lab-water-detail').textContent = '';
      controls(false);
      return;
    }
    // The orbital scene owns rotation; opening controls must not freeze it.
    defaults(planet);
    const climate = labModel.analyse(planet, state);
    const valid = climate.supported && !climate.pending;
    updateImpact(planet, state, climate);
    $('lab-game-panel').hidden = !valid;
    $('lab-unsupported').hidden = valid;
    $('lab-experiments').hidden = !valid;
    if (!valid) {
      updateSpace(null, state);
      $('lab-unsupported').textContent = climate.reason || 'Preparando o modelo de superfície…';
      $('lab-status').textContent = 'Habitabilidade não avaliada';
      for (const id of [
        'lab-temperature',
        'lab-equilibrium',
        'lab-pressure',
        'lab-water',
        'lab-phase',
        'lab-layer',
      ])
        $(id).textContent = '—';
      $('lab-water-detail').textContent = '';
      controls(false);
      return;
    }
    if (!labSession.picking) {
      const incoming = state.bodies.find(
        (p) => p.parent === planet.id && (p.kind === 'asteroid' || p.kind === 'comet'),
      );
      if (incoming) {
        const altitude = Math.max(
          0,
          Math.hypot(...incoming.position.map((v, k) => v - planet.position[k])) * KM_PER_AU -
            planet.radius,
        );
        $('lab-target-status').textContent =
          `${incoming.kind === 'comet' ? 'Cometa' : 'Meteoro'} em aproximação · ${formatNumber(altitude, 0)} km acima do raio do planeta.`;
      } else if (renderer.hasActiveEffects(planet.id))
        $('lab-target-status').textContent =
          planet.environment.model === 'giant'
            ? 'Impacto confirmado na atmosfera.'
            : 'Impacto confirmado na superfície.';
    }
    gameUpdate(planet, state, climate);
    const giant = climate.model === 'giant';
    const evolutionRows = [
      [
        giant ? 'Temperatura atual a 1 bar' : 'Temperatura atual',
        temperature(climate.temperature_k),
      ],
      ['Pressão', formatNumber(climate.pressure_bar, 4) + ' bar'],
      ['Gravidade', formatNumber(climate.gravity) + ' m/s²'],
      ['Estado da água', giant ? 'Sem superfície sólida' : climate.phase],
      ['Água líquida', giant ? 'Não se aplica' : big(climate.liquid_liters) + ' L'],
      ['Tempo de evolução', formatNumber(planet.environment.civilization.years, 1) + ' anos'],
      ['População', populationText(planet.environment.civilization.population)],
    ];
    if (planet.environment.sunshade_percent || planet.environment.condensed_co2_bar)
      evolutionRows.splice(
        2,
        0,
        ['Luz solar bloqueada', formatNumber(planet.environment.sunshade_percent || 0) + '%'],
        [
          'CO₂ condensado',
          formatNumber(planet.environment.condensed_co2_bar || 0, 3) + ' bar equivalentes',
        ],
      );
    const reference = {
      Terra: [
        'Crosta e manto de silicatos; núcleo metálico de ferro e níquel.',
        'Predomínio de nitrogênio e oxigênio.',
      ],
      Marte: [
        'Rochas de silicatos, óxidos de ferro e núcleo metálico.',
        'Predomínio de dióxido de carbono; atmosfera tênue.',
      ],
      Vênus: [
        'Manto rochoso de silicatos e núcleo metálico.',
        'Predomínio de dióxido de carbono e nitrogênio.',
      ],
      Mercúrio: ['Grande núcleo metálico e camada externa de rochas.', 'Exosfera muito tênue.'],
      Lua: ['Rochas de silicatos e pequeno núcleo metálico.', 'Exosfera muito tênue.'],
      Titan: ['Gelo de água e rochas.', 'Predomínio de nitrogênio, com metano.'],
      Júpiter: ['Predomínio de hidrogênio e hélio; interior sob alta pressão.'],
      Saturno: ['Predomínio de hidrogênio e hélio; interior sob alta pressão.'],
      Urano: [
        'Hidrogênio e hélio nas camadas externas; interior rico em materiais como água, amônia e metano.',
      ],
      Netuno: [
        'Hidrogênio e hélio nas camadas externas; interior rico em materiais como água, amônia e metano.',
      ],
    }[planet.name];
    evolutionRows.push(
      ['Composição · referência', reference?.[0] || 'Composição interna não cadastrada.'],
      [
        'Atmosfera · referência',
        planet.environment.composition ||
          reference?.[1] ||
          'Mistura de gases não especificada no modelo.',
      ],
      [
        'Oxigênio · modo jogo',
        formatNumber(planet.environment.civilization.oxygen_percent, 1) + '%',
      ],
    );
    const overviewKey = JSON.stringify([planet.name, evolutionRows, climate.status]);
    if (overview.dataset.snapshot !== overviewKey) {
      overview.dataset.snapshot = overviewKey;
      overviewTitle.textContent = planet.name;
      const list = document.createElement('dl');
      for (const [label, value] of evolutionRows) {
        const term = document.createElement('dt');
        const detail = document.createElement('dd');
        term.textContent = label;
        detail.textContent = value;
        list.append(term, detail);
      }
      const status = document.createElement('p');
      status.className = 'field-hint';
      status.textContent = climate.status;
      const compositionNote = document.createElement('p');
      compositionNote.className = 'field-hint';
      compositionNote.textContent =
        'Composição de referência: não muda com os experimentos. O modelo acompanha pressão, temperatura e oxigênio do jogo, sem simular a química dos gases.';
      overviewStats.replaceChildren(list, status, compositionNote);
    }

    $('lab-shade-action').hidden = giant;
    if (!giant && $('lab-shade-action').open) shadePreview();
    $('lab-sphere-action').hidden = giant;
    $('lab-mirror-action').hidden = giant;
    if (!giant && $('lab-sphere-action').open) spherePreview();
    if (!giant && $('lab-mirror-action').open) mirrorPreview();
    $('lab-giant-action').hidden = !giant;
    for (const [id, rocky, gas] of [
      ['temperature', 'Temperatura agora', 'Temperatura a 1 bar'],
      ['equilibrium', 'Temperatura de destino', 'Temperatura de destino a 1 bar'],
      ['pressure', 'Pressão do ar', 'Pressão da camada consultada'],
      ['water', 'Água na superfície', 'Densidade na camada'],
      ['phase', 'Estado da água', 'Composição da atmosfera'],
      ['layer', 'Profundidade da água adicionada', 'Variação da pressão com a altura'],
    ])
      $(`lab-${id}-label`).textContent = giant ? gas : rocky;
    const help = giant
      ? {
          temperature:
            'Temperatura de referência onde a pressão é parecida com a da superfície terrestre.',
          equilibrium: 'Temperatura de destino dessa região se as condições continuarem.',
          pressure:
            'A profundidade escolhida na atmosfera: valores maiores indicam regiões mais profundas.',
          water: 'Quantidade de gás em cada metro cúbico da região observada.',
          phase: 'Os gases que formam as camadas externas deste mundo.',
          layer: 'Distância aproximada em que a pressão cai para cerca de um terço.',
        }
      : {
          temperature: 'labModelédia do planeta; cada região pode ser diferente.',
          equilibrium: 'Para onde a temperatura tende se as condições atuais continuarem.',
          pressure: 'Na Terra, a pressão ao nível do mar é cerca de 1 bar.',
          water: 'Toda a água disponível, incluindo gelo e vapor.',
          phase: 'Veja se a água pode permanecer líquida.',
          layer: 'Profundidade equivalente se a água adicionada cobrisse o planeta inteiro.',
        };
    for (const [key, value] of Object.entries(help)) $(`lab-${key}-help`).textContent = value;
    $('lab-temperature').textContent = temperature(climate.temperature_k);
    $('lab-equilibrium').textContent = temperature(climate.equilibrium_k);
    $('lab-pressure').textContent =
      `${formatNumber(climate.pressure_bar, climate.pressure_bar < 0.1 ? 6 : 3)} bar`;
    $('lab-water').textContent = `${big(climate.water_liters)} L`;
    $('lab-phase').textContent = climate.phase;
    $('lab-layer').textContent =
      `${formatNumber(climate.added_layer_m, climate.added_layer_m < 1 ? 4 : 2)} m`;
    $('lab-status').textContent = climate.status;
    $('lab-status').classList.toggle('is-good', !climate.outside && climate.liquid_liters > 0);
    $('lab-water-detail').textContent =
      `Líquido: ${big(climate.liquid_liters)} L · gelo: ${big(climate.ice_liters)} L · vapor: ${big(climate.vapor_liters)} L`;
    if (giant) {
      $('lab-water').textContent = `${formatNumber(climate.density_kg_m3, 4)} kg/m³`;
      $('lab-layer').textContent = `${formatNumber(climate.scale_height_km)} km`;
      $('lab-status').textContent = climate.outside
        ? 'Fora da faixa térmica do modelo'
        : climate.status;
      $('lab-water-detail').textContent =
        `Temperatura a ${formatNumber(climate.pressure_bar)} bar: ${temperature(climate.probe_temperature_k)} (${formatNumber(climate.probe_temperature_k)} K) · composição aproximada em volume: ${planet.environment.composition}`;
    }
    const latest = planet.environment.experiments.at(-1);
    $('lab-sphere-result').textContent = latest?.type === 'sphere' ? latest.description : '';
    controls(true);
  }

  return { update };
}
