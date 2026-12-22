export function createHabitabilityController({
  labSession,
  $,
  labModel,
  updateSpace,
  formatNumber,
  big,
}) {
  function updateLifeFactors(planet, climate, civilization, scores) {
    const panel = $('game-factors');
    const giant = climate.model === 'giant';
    const targets = labModel.GAME_FACTOR_TARGETS;
    const band = ({ center, tolerance }, scale = 1, offset = 0) => [
      (center - tolerance) / scale - offset,
      (center + tolerance) / scale - offset,
    ];
    const readings = [
      [
        'temperature',
        'Temperatura',
        climate.temperature_c,
        band(targets.temperature, 1, 273.15),
        '°C',
        1,
        'Muito frio.',
        'Muito quente.',
      ],
      [
        'pressure',
        'Pressão atmosférica',
        climate.pressure_bar,
        [1 / targets.pressure, targets.pressure],
        'bar',
        4,
        'Pressão muito baixa.',
        'Pressão muito alta.',
      ],
      [
        'oxygen',
        'Pressão parcial de oxigênio',
        labModel.oxygenPressure(planet, civilization) / 100,
        band(targets.oxygen, 100),
        'bar',
        4,
        'Oxigênio disponível insuficiente.',
        'Oxigênio sob pressão excessiva.',
      ],
      [
        'gravity',
        'Gravidade',
        climate.gravity,
        band(targets.gravity),
        'm/s²',
        2,
        'Gravidade muito baixa.',
        'Gravidade muito alta.',
      ],
    ];
    const rows = (giant ? readings.slice(-1) : readings).map(
      ([key, label, value, [min, max], unit, digits, tooLow, tooHigh]) => {
        const score = scores[key];
        let reason = 'Dentro da faixa ideal.';
        if (value < min) reason = score < 0.4 ? tooLow : 'Abaixo da faixa ideal.';
        if (value > max) reason = score < 0.4 ? tooHigh : 'Acima da faixa ideal.';
        return [
          score,
          `${label} · ${formatNumber(value, digits)} ${unit}`,
          `${reason} Meta do jogo de ${formatNumber(min, 2)} a ${formatNumber(max, 2)} ${unit}.`,
        ];
      },
    );
    if (!giant) {
      const idealDepth = targets.water / 1000;
      const depth = (climate.liquid_liters / labModel.liquidWaterTarget(planet)) * idealDepth;
      let waterReason = 'Água líquida suficiente.';
      if (!climate.water_liters)
        waterReason =
          'Sem reservatório de água. Adicione água em condições que permitam a fase líquida.';
      else if (climate.ice_liters > 0)
        waterReason = 'Há gelo e vapor. Aqueça o planeta para derreter o gelo.';
      else if (!climate.liquid_liters)
        waterReason =
          'Toda a água está na atmosfera. Para obter água líquida, ajuste a temperatura ou aumente o reservatório.';
      else if (scores.water < 1)
        waterReason = 'Há pouca água líquida. Aumente a quantidade mantida nessa fase.';
      rows.splice(2, 0, [
        scores.water,
        `Água líquida · ${big(climate.liquid_liters)} L`,
        `${waterReason} Meta do jogo de pelo menos ${formatNumber(idealDepth)} m de água líquida em média sobre toda a superfície (agora ${formatNumber(depth, 2)} m).`,
      ]);
    }

    const indicators = rows.map(([score, title, detail]) => {
      const [style, status] =
        score >= 0.75
          ? ['good', 'favorável']
          : score >= 0.4
            ? ['warning', 'limitante']
            : ['danger', 'crítico'];
      return [style, `${title} · ${formatNumber(score * 100, 0)}% ${status}`, detail];
    });
    const signature = JSON.stringify([giant, indicators]);
    if (signature === labSession.factorsKey) return;
    labSession.factorsKey = signature;
    panel.replaceChildren(
      ...indicators.map(([style, title, detail]) => {
        const row = document.createElement('p');
        const heading = document.createElement('strong');
        const description = document.createElement('span');
        row.className = `game-factor factor-${style}`;
        heading.textContent = title;
        description.textContent = detail;
        row.append(heading, description);
        return row;
      }),
    );
    if (giant) {
      const note = document.createElement('p');
      note.className = 'field-hint';
      note.textContent =
        'Este gigante não tem superfície sólida. Habitats flutuantes podem sustentar uma colônia.';
      panel.prepend(note);
    }
  }
  function gameUpdate(planet, state, climate) {
    updateSpace(planet, state);
    const civilization = labModel.gameEnsure(planet);
    const gameMetricsSnapshot = labModel.gameMetrics(planet, state);
    $('game-age').textContent =
      `${formatNumber(state.time / labModel.YEAR_DAYS, 2)} anos decorridos`;
    $('game-life-stage').textContent = gameMetricsSnapshot.life_stage;
    $('game-chance').textContent = `${formatNumber(gameMetricsSnapshot.chance, 1)}%`;
    $('game-chance-meter').value = gameMetricsSnapshot.chance;
    $('game-habitability').textContent = `${formatNumber(gameMetricsSnapshot.habitability, 1)}%`;
    $('game-habitability-meter').value = gameMetricsSnapshot.habitability;
    $('game-population').textContent = formatNumber(Math.floor(civilization.population), 0);
    $('game-technology').textContent =
      gameMetricsSnapshot.kardashev === null
        ? 'Sem civilização energética'
        : `Kardashev ${formatNumber(gameMetricsSnapshot.kardashev, 3)} · ${gameMetricsSnapshot.power_w.toExponential(2)} W`;
    $('game-capacity').textContent =
      `Capacidade do mundo: ${formatNumber(Math.floor(gameMetricsSnapshot.capacity), 0)} habitantes · vegetação: ${formatNumber(civilization.vegetation * 100, 1)}% · fauna: ${formatNumber(civilization.animals * 100, 1)}% · O₂: ${formatNumber(civilization.oxygen_percent, 2)}% · sequelas: ${formatNumber(civilization.ecological_stress * 100, 1)}% · vida microbiana: ${formatNumber(civilization.microbial_life * 100, 1)}% · evolução natural: ${formatNumber(civilization.evolution * 100, 1)}%`;
    $('game-trend').textContent =
      gameMetricsSnapshot.climate_suitability > 75 &&
      (civilization.ecological_stress > 0.08 || civilization.infrastructure_damage > 0.08)
        ? 'Clima favorável, recuperação incompleta: biosfera e infraestrutura ainda limitam os recursos e a pesquisa.'
        : civilization.population < 1
          ? gameMetricsSnapshot.chance >= 45
            ? 'Mundo fértil: a vida poderá evoluir com o tempo.'
            : 'Mundo vazio. Experimente transformar o ambiente para favorecer a evolução da vida.'
          : gameMetricsSnapshot.support > 0.5
            ? civilization.population > gameMetricsSnapshot.capacity
              ? 'Recursos insuficientes: a população tende a cair até a capacidade do mundo.'
              : 'População sustentada: crescimento e avanço tecnológico possíveis.'
            : 'Colônia em risco: população em declínio. Melhore as condições de sobrevivência.';
    updateLifeFactors(planet, climate, civilization, gameMetricsSnapshot.factors);
  }
  function populationText(value) {
    const absolute = Math.abs(value);
    for (const [
      unit,
      scale,
      singular,
      plural,
    ] of /** @type {Array<[string,number,string,string]>} */ ([
      ['trillion', 1e12, 'trilhão', 'trilhões'],
      ['billion', 1e9, 'bilhão', 'bilhões'],
      ['million', 1e6, 'milhão', 'milhões'],
      ['thousand', 1e3, 'mil', 'mil'],
    ]))
      if (absolute >= scale) {
        const amount = absolute / scale;
        return `${formatNumber(amount, 2)} ${Math.abs(amount - 1) < 0.000001 ? singular : plural}`;
      }
    return formatNumber(Math.floor(absolute), 0);
  }

  return { gameUpdate, populationText };
}
