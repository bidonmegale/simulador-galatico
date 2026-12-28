import {
  auPerDayToKmPerSecond,
  DAYS_PER_JULIAN_YEAR,
  KM_PER_AU,
} from '../../core/physics/units.js';
import { clipDuration } from './timing.js';
import { getCollisions } from '../../infrastructure/browser/services.js';
const fmt = (x, d = 1) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: d }).format(x);
export function updatePanel(
  { $, scrubber, evolveButton, progressBar, shot, renderer, focusWeight },
  frame,
) {
  const { scene, replay, state, body, lunar, moon, sequence, time, age, currentDisk, progress } =
    frame;
  const goal = lunar ? 1 : 2;
  const formed = lunar
    ? Number(!!moon && (!sequence || scene.finished))
    : scene.disk
        .filter((p) => p.group && time - p.born >= p.condense)
        .reduce((set, p) => set.add(p.group), new Set()).size;
  const missed =
    !scene.event &&
    state.bodies.some(
      (b) =>
        b.id === scene.source &&
        Math.hypot(...b.position.map((v, k) => v - body.position[k])) >
          (body.radius / KM_PER_AU) * 8,
    );
  const dispersed =
    scene.event && !scene.event.second_survivor && !scene.disk.length && scene.contactSeconds >= 9;
  const stage = scene.returned
    ? 'retorno'
    : dispersed
      ? 'disperso'
      : scene.event?.second_survivor
        ? 'rasante'
        : !scene.event
          ? '01'
          : scene.contactSeconds < 9
            ? '02'
            : (
                  scene.disk.some((p) => p.lunar)
                    ? age < (scene.disk.at(-1)?.settle || 0) * 2
                    : progress < 0.15
                )
              ? '03'
              : formed < goal
                ? '04'
                : '05';
  const budget = scene.event?.ejecta_budget;
  const gas = body.environment?.model === 'giant';
  const projectile = state.bodies.find((p) => p.id === scene.source);
  const speed =
    scene.event?.speed_kms ??
    (projectile
      ? auPerDayToKmPerSecond(
          Math.hypot(...projectile.velocity.map((v, k) => v - body.velocity[k])),
        )
      : 0);
  const share = (band) => fmt((100 * budget[band].mass) / scene.event.ejected_mass_solar, 1) + '%';
  const count = currentDisk.filter((p) => p.group).length;
  const rain =
    sequence && currentDisk.some((p) => !p.group && age > getCollisions().rainDuration(p) * 0.56);
  const names = {
    retorno: 'O material retorna ao planeta',
    disperso: 'Impacto sem disco orbital',
    rasante: 'Os dois mundos se separam',
    '01': missed ? 'Passagem sem contato' : 'Encontro de mundos',
    '02':
      scene.contactSeconds < 2
        ? 'O instante da ruptura'
        : gas
          ? 'Vapor nas nuvens'
          : scene.contactSeconds < 5
            ? 'Pluma de impacto'
            : 'Material em voo',
    '03': rain
      ? 'Chuva de magma'
      : focusWeight > 0.4
        ? 'Primeiros núcleos'
        : 'Disco de rocha e vapor',
    '04': scene.stable
      ? 'Órbitas separadas'
      : sequence?.returning
        ? 'Queda dos aglomerados'
        : sequence?.flash
          ? 'Fusão de aglomerados'
          : 'A gravidade reúne',
    '05': 'Uma nova lua',
  };
  const descriptions = {
    retorno:
      'As marés dispersaram os aglomerados. A massa retornou ao planeta e nenhuma lua permaneceu em órbita.',
    disperso: budget
      ? share('fallback') +
        ' do material ejetado retorna ao planeta e ' +
        share('escape') +
        ' escapa.'
      : 'O choque não deixou um disco de detritos.',
    rasante:
      'O contato desviou as trajetórias. Os dois corpos conservam suas massas e seguem em movimento.',
    '01': missed
      ? 'O corpo passou ao largo. Tente um ângulo menor.'
      : 'Arraste para girar a câmera. Use a roda para aproximar ou afastar.',
    '02': gas
      ? 'O choque agita as camadas de gás.'
      : budget
        ? 'Da massa ejetada, ' +
          share('fallback') +
          ' retorna, ' +
          share('orbit') +
          ' entra em órbita e ' +
          share('escape') +
          ' escapa.'
        : 'A zona de contato se aquece e o material se espalha.',
    '03': rain
      ? 'O vapor condensa. Gotas de rocha fundida reentram ao longo do plano do disco.'
      : scene.evolving
        ? 'A poeira se concentra em torno de ' + count + ' núcleos além do limite de Roche.'
        : 'Parte dos detritos manteve velocidade lateral suficiente para circular em torno do planeta.',
    '04': scene.stable
      ? 'Os aglomerados restantes não se encontram em condições de fusão.'
      : sequence?.returning
        ? 'Os núcleos perderam sustentação orbital e retornam ao planeta.'
        : sequence?.flash
          ? 'O calor se concentra na junção das rochas. O núcleo maior incorpora o material da menor.'
          : count +
            ' aglomerados externos · limite de Roche a ' +
            fmt(getCollisions().rocheDistance(body) * KM_PER_AU, 0) +
            ' km do centro.',
    '05': moon
      ? fmt(moon.radius, 0) +
        ' km de raio · órbita a ' +
        fmt(moon.kepler.a * KM_PER_AU, 0) +
        ' km do centro · ' +
        fmt(moon.environment?.temperature_k || 0, 0) +
        ' K.'
      : 'A matéria ejetada formou novos satélites.',
  };
  $('genesis').setAttribute('data-phase', stage);
  $('genesis').setAttribute('data-replay', String(!!replay));
  $('genesis-replay').hidden =
    !scene.clip || shot.contactSeconds < clipDuration || scene.evolving || scene.finished;
  $('genesis-replay').textContent = replay ? 'Voltar à cena' : '↺ Rever impacto';
  $('genesis-replay').setAttribute('aria-pressed', String(!!replay));
  scrubber.hidden = !replay;
  evolveButton.hidden = !!replay;
  $('genesis-camera').textContent = scene.manual ? 'Câmera livre' : 'Câmera de cinema';
  $('genesis-camera').setAttribute('aria-pressed', String(!scene.manual));
  if ($('genesis-phase').textContent !== names[stage])
    $('genesis-phase').textContent = names[stage];
  $('genesis-number').textContent =
    scene.returned || stage === 'disperso'
      ? 'Fim do encontro'
      : stage === 'rasante'
        ? 'Contato rasante'
        : stage + ' / 05';
  $('genesis-description').textContent = scene.error || descriptions[stage];
  $('genesis-clock').textContent = missed
    ? 'SEM CONTATO'
    : !scene.event
      ? 'EM APROXIMAÇÃO'
      : 'T + ' +
        (age < 1 / 24
          ? fmt(age * 1440, 1) + ' min'
          : age < 1
            ? fmt(age * 24, 2) + ' h'
            : age < DAYS_PER_JULIAN_YEAR
              ? fmt(age, 1) + ' dias'
              : fmt(age / DAYS_PER_JULIAN_YEAR, 1) + ' anos');
  $('genesis-speed').textContent = fmt(speed, 1) + ' km/s';
  $('genesis-moons').textContent = scene.finished && moon ? '1 / 1' : String(formed);
  const pre = scene.event?.pre_contact;
  const mass = pre ? pre.target.mass_solar + pre.projectile.mass_solar : body.mass;
  $('genesis-material').textContent = scene.event
    ? fmt((scene.event.ejected_mass_solar / Math.max(1e-30, mass)) * 100, 2) + '%'
    : '—';
  progressBar.value = progress;
  $('genesis-pause').textContent = state.paused
    ? scene.endPaused
      ? '▶ Retomar'
      : '▶ Continuar'
    : 'Ⅱ Pausar';
  $('genesis-pause').title = scene.endPaused ? 'Voltar ao laboratório e retomar a simulação' : '';
  const wait = renderer.reducedMotion ? 0 : Math.ceil(14 - scene.contactSeconds);
  evolveButton.disabled =
    scene.finished ||
    !scene.disk.some((p) => p.group) ||
    wait > 0 ||
    scene.evolving ||
    formed >= goal;
  evolveButton.textContent =
    scene.returned || scene.stable
      ? 'Sem lua em órbita'
      : dispersed
        ? 'Sem disco para acreção'
        : scene.evolving
          ? 'Evolução em curso…'
          : formed >= goal
            ? 'Formação concluída'
            : !scene.disk.length
              ? 'Observando a ejeção…'
              : wait > 0
                ? 'Formação lunar em ' + wait + ' s'
                : '▶ Assistir à formação das luas';
  $('genesis-timescale').textContent = scene.finished
    ? 'Resultado incorporado ao cenário'
    : scene.evolving
      ? 'Todo o sistema avança · órbitas em câmera lenta'
      : scene.disk.length
        ? 'Assistir à formação avança o tempo de todo o sistema'
        : 'Tempo da simulação · câmera lenta';
  if (replay) {
    const seconds = scene.contactSeconds.toFixed(2).replace('.', ',') + ' s';
    $('genesis-number').textContent = 'REPETIÇÃO';
    $('genesis-clock').textContent = seconds + ' / 3 s';
    scrubber.value = String(scene.contactSeconds);
    scrubber.setAttribute('aria-valuetext', seconds + ' de reprodução');
    $('genesis-description').textContent =
      'Arraste a barra para escolher o instante ou a cena para girar a câmera.';
    $('genesis-timescale').textContent = 'Câmera lenta · 0,25× · relógio do sistema parado';
    $('genesis-pause').textContent =
      scene.contactSeconds >= clipDuration
        ? '↺ Repetir'
        : scene.playing
          ? 'Ⅱ Pausar'
          : '▶ Continuar';
    $('genesis-pause').title = 'Pausar ou retomar a reprodução (Espaço)';
  }
  for (let i = 1; i <= 5; i++)
    $('genesis-step-' + i).setAttribute('data-active', String(i <= Number(stage)));
}
