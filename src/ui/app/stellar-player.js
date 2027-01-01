// O cinema e a bancada compartilham o relógio de apresentação. A câmera e
// o replay nunca enviam um segundo comando para o motor da simulação.
export function createStellarPlayer({ $, state, sceneState, genesis, renderer, refresh }) {
  const field = (name) => $('nova-' + name);
  function showActions() {
    const kind = state()?.bodies.find((body) => body.id === 'sun')?.kind;
    const playing = sceneState.stellarShot?.sequence;
    $('stellar-settings').hidden = !!playing;
    $('binary-action').hidden = !!playing || kind !== 'star';
    $('nova-action').hidden = $('shot-action').hidden = playing || kind !== 'star';
    $('hole-action').hidden = playing || !['star', 'black_hole'].includes(kind);
  }
  function close() {
    field('player').hidden = true;
    for (const name of ['pause', 'slow', 'skip', 'back']) field(name).onclick = null;
    field('action').open = $('shot-action').open = $('hole-action').open = false;
    $('binary-action').open = $('kilo-action').open = false;
    sceneState.stellarShot = null;
    showActions();
  }
  function play({
    title,
    yaw,
    view,
    cinema,
    duration,
    contactAt,
    commitAt,
    commit,
    disarm = true,
    replayOnly = false,
    draw,
    describe,
    onFinish,
    replayLabel,
    finishedLabel,
  }) {
    // Com movimento reduzido, só iniciar o filme por pedido de repetição.
    let seconds = renderer.reducedMotion && !replayOnly ? duration : 0;
    let previous = null,
      paused = false,
      slow = false,
      committed = replayOnly,
      caption = '',
      error = '';
    function commitIfReady() {
      if (seconds < commitAt || committed || sceneState.stellarShot !== flight) return;
      committed = true;
      commit()
        .then(() => {
          if (disarm) field('armed').checked = false;
          if (sceneState.stellarPreview) refresh();
        })
        .catch((reason) => {
          error = reason.message;
          seconds = duration;
        });
    }
    function returnToLab() {
      close();
      if (committed && !error) onFinish?.();
    }
    const flight = {
      sequence: true,
      view,
      title,
      yaw,
      playing: true,
      advance(now) {
        if (previous !== null && !paused)
          seconds = Math.min(
            duration,
            seconds + (Math.max(0, now - previous) / 1000) * (slow ? 0.25 : 1),
          );
        previous = now;
        commitIfReady();
        return {
          seconds,
          contact: contactAt == null || seconds < contactAt ? null : seconds - contactAt,
        };
      },
      render(ctx, width, height, now, camera, normal) {
        if (!camera) flight.advance(now);
        caption = draw(ctx, width, height, seconds, camera, normal);
        if (!camera) flight.panel(false);
      },
      leaveCinema: returnToLab,
      cancel: close,
      pause() {
        if (seconds < duration) paused = !paused;
      },
      changeSpeed() {
        if (seconds === duration) genesis.close();
        else slow = !slow;
      },
      replay() {
        if (seconds < duration) {
          seconds = duration;
          commitIfReady();
          return;
        }
        seconds = 0;
        previous = null;
        paused = false;
      },
      panel(manual) {
        const done = seconds === duration;
        const info = describe(seconds, done);
        const pause = paused ? '▶ Continuar' : 'Ⅱ Pausar';
        const speed = slow ? 'Velocidade normal' : 'Câmera lenta · 0,25×';
        const skip = done ? '↺ ' + replayLabel : 'Pular ao resultado';
        function put(id, text) {
          if ($(id).textContent !== text) $(id).textContent = text;
        }
        if (!cinema) {
          const detail = done ? info.description : info.clock;
          put('nova-status', error || caption + (detail ? ' · ' + detail : ''));
          field('pause').hidden = field('slow').hidden = done;
          put('nova-pause', pause);
          put('nova-slow', speed);
          put('nova-skip', skip);
          put('nova-back', committed ? 'Voltar aos experimentos' : 'Cancelar');
          return;
        }
        const stage = info.stage;
        $('genesis').setAttribute('data-phase', '0' + stage);
        $('genesis').setAttribute('data-replay', 'false');
        for (let i = 1; i <= 5; i++)
          $('genesis-step-' + i).setAttribute('data-active', String(i <= stage));
        put('genesis-number', '0' + stage + ' / 05');
        put('genesis-clock', info.clock ?? seconds.toFixed(1).replace('.', ',') + ' s');
        put('genesis-phase', caption);
        put('genesis-description', error || info.description);
        put('genesis-speed', info.speed);
        put('genesis-material', info.material);
        put('genesis-result-label', info.resultLabel);
        put('genesis-moons', info.result);
        put('genesis-camera', manual ? 'Câmera livre' : 'Câmera de cinema');
        $('genesis-camera').setAttribute('aria-pressed', String(!manual));
        put('genesis-pause', done ? 'Concluído' : pause);
        $('genesis-pause').disabled = done;
        $('genesis-evolve').hidden = $('genesis-evolve').disabled = false;
        put('genesis-evolve', done ? 'Voltar ao laboratório' : speed);
        put(
          'genesis-timescale',
          done ? finishedLabel : slow ? 'Câmera lenta' : 'Tempo cinematográfico',
        );
        $('genesis-replay').hidden = false;
        put('genesis-replay', skip);
      },
    };
    sceneState.stellarShot = flight;
    showActions();
    field('player').hidden = cinema;
    field('pause').onclick = flight.pause;
    field('slow').onclick = flight.changeSpeed;
    field('skip').onclick = flight.replay;
    field('back').onclick = returnToLab;
    commitIfReady();
    if (cinema) genesis.startStellar(flight);
    else field('player').scrollIntoView?.({ block: 'nearest' });
  }
  return { play, close, showActions };
}
