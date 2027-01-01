const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs/promises');
const { checkCollapse, checkEncounter, checkMobileBlackHole } = require('./black-hole-browser.cjs');
const { checkArrivals } = require('./stellar-effects-browser.cjs');
const { checkStellarBinary } = require('./stellar-binary-browser.cjs');
const { checkStellarEncounters } = require('./stellar-encounters-browser.cjs');
const { checkKilonova } = require('./kilonova-browser.cjs');
const {
  checkThermalPreview,
  checkCooling,
  checkRestoredCurve,
} = require('./stellar-energy-browser.cjs');

// Executado dentro do Chrome. Exigir respostas dos scripts embarcados impede
// que a alternativa síncrona esconda falhas de inicialização dos workers.
async function checkWorkers() {
  const state = window.testApp.stateGroups.simulationSession.snapshot;
  async function request(source, message) {
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    const worker = new Worker(url);
    try {
      return await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Worker sem resposta')), 15000);
        worker.onerror = (event) => reject(new Error(event.message));
        worker.onmessage = ({ data }) => {
          if (data.progress) return;
          clearTimeout(timer);
          if (data.error) reject(new Error(data.error));
          else resolve(data);
        };
        worker.postMessage(message);
      });
    } finally {
      worker.terminate();
      URL.revokeObjectURL(url);
    }
  }
  const comparison = await request(window.ORBITA_COMPARISON_WORKER, {
    initial: state,
    actual: state,
  });
  const time = await request(window.ORBITA_TIME_WORKER, {
    state,
    path: 'time-jump',
    data: { years: 1 },
  });
  return [
    comparison.ready,
    comparison.differences.length > 0 && comparison.differences.every((d) => d.km === 0),
    time.state.time - state.time,
  ];
}

// Execute a primeira colisão com o WebGL real do navegador. Tempo absoluto
// varia por máquina. O requisito estável é reutilizar o programa da entrada.
async function checkFirstImpact() {
  const { actions, resources, stateGroups } = window.testApp;
  const { planetRenderer: renderer } = resources;
  const { openPlanetarySystem, api } = actions;
  const state = () => stateGroups.simulationSession.snapshot;
  const before = state().time;
  await openPlanetarySystem('sun');
  const { gl, impactProgram, explorationProgram, overviewProgram } = renderer;
  if (!renderer.available || !impactProgram || !explorationProgram || !overviewProgram)
    throw new Error(renderer.impactError || renderer.error || 'Preparação gráfica incompleta');
  const clockPreserved = state().paused && state().time === before;
  const id = (name) => state().bodies.find((body) => body.name === name).id;
  const target = id('Terra');
  const source = id('Lua');
  const link = gl.linkProgram;
  let links = 0;
  gl.linkProgram = function (program) {
    links++;
    return link.call(this, program);
  };
  try {
    await api('collision-launch', { target, source, angle: 25, speed: 12 });
    await api('control', { paused: true });
    await api('lab-step', { days: 0.01 });
    const now = performance.now();
    renderer.beginImpactFrame(now);
    const effect = renderer.activeImpacts(target, now).at(-1);
    if (effect?.projectile?.id !== source) throw new Error('Contato Lua–Terra ausente');
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    const earth = state().bodies.find((body) => body.id === target);
    renderer.draw(context, earth, 150, 75, 40, {
      now,
      time: state().time,
      viewport: [300, 150],
    });
    return {
      clockPreserved,
      links,
      reused: renderer.program === impactProgram.program,
      age: (effect.pausedAt ?? now) - effect.born,
      glError: gl.getError(),
      visible: context.getImageData(150, 75, 1, 1).data[3] > 0,
    };
  } finally {
    gl.linkProgram = link;
  }
}

async function checkStellarCamera(page) {
  // Observar os parâmetros efetivamente desenhados, inclusive durante a pausa.
  await page.evaluate(() => {
    const renderer = window.testApp.resources.planetRenderer;
    const draw = renderer.draw;
    window.solarFrame = null;
    renderer.draw = function (ctx, body, x, y, radius, options) {
      if (body.id === 'sun' && options.cinematic) window.solarFrame = { radius, yaw: options.yaw };
      return draw.apply(this, arguments);
    };
    window.restoreSolarDraw = () => (renderer.draw = draw);
  });
  await page.waitForFunction(() => window.solarFrame);
  const initial = await page.evaluate(() => window.solarFrame);
  await page.mouse.move(720, 310);
  await page.mouse.wheel(0, -100);
  await page.mouse.down();
  await page.mouse.move(800, 345);
  await page.mouse.up();
  await page.waitForFunction(
    ({ radius, yaw }) =>
      window.solarFrame.radius > radius * 1.1 && Math.abs(window.solarFrame.yaw - yaw) > 0.2,
    initial,
    { timeout: 5000 },
  );
  await page.evaluate(() => {
    window.restoreSolarDraw();
  });
}

// Desenhar a repetição sobre fundo preto para contar a luz emitida pela
// supernova sem incluir estrelas do cenário ou controles da bancada.
function checkSupernovaLight() {
  const shot = window.testApp.stateGroups.sceneState.stellarShot;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 480;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const camera = { x: 240, y: 240, radius: 90, yaw: 0, pitch: Math.PI / 2 };
  function pixels(seconds) {
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, 480, 480);
    // A bancada permaneceu a 0,25× após o salto ao resultado.
    shot.advance(seconds * 4000);
    shot.render(ctx, 480, 480, 0, camera);
    return ctx.getImageData(0, 0, 480, 480).data;
  }
  function sample() {
    shot.replay();
    shot.advance(0);
    const flash = pixels(3.1);
    const cloud = pixels(7.8);
    const end = pixels(12);
    let white = 0,
      hot = 0,
      blue = 0,
      remnant = 0;
    for (let i = 0; i < cloud.length; i += 4) {
      if (Math.min(flash[i], flash[i + 1], flash[i + 2]) > 240) white++;
      if (cloud[i] - cloud[i + 2] > 60) hot++;
      if (cloud[i + 2] - cloud[i] > 60) blue++;
      if (end[i + 2] > 70) remnant++;
    }
    return { white, hot, blue, remnant, cloud };
  }
  const first = sample();
  const second = sample();
  return {
    flash: first.white > 2000,
    filaments: first.hot > 1000 && first.blue > 1000,
    dissipated: first.remnant > 100 && first.remnant < first.hot + first.blue,
    repeatable: first.cloud.every((channel, i) => channel === second.cloud[i]),
  };
}

async function checkEdition(browser, file) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.stack));
  await page.addInitScript(() => {
    window.onOrbitaReady = (app) => {
      window.testApp = app;
    };
  });
  const ready = () =>
    page.waitForFunction(
      () =>
        window.testApp?.stateGroups.simulationSession.snapshot &&
        !document.querySelector('#galaxy-loading').open,
    );
  await page.goto(pathToFileURL(file).href);
  await ready();
  assert.equal(await page.locator('#diagnostics').count(), 0);
  await page.locator('#pause').dispatchEvent('click');
  await page.waitForFunction(() => window.testApp.stateGroups.simulationSession.snapshot.paused);
  const pausedTime = await page.evaluate(
    () => window.testApp.stateGroups.simulationSession.snapshot.time,
  );
  const [readyReference, identical, days] = await page.evaluate(checkWorkers);
  assert(readyReference && identical, 'Worker de comparação deve reproduzir o cenário inicial');
  assert(Math.abs(days - 365.25) < 1e-7, 'Worker de tempo deve avançar um ano');
  const downloading = page.waitForEvent('download');
  await page.locator('#save').dispatchEvent('click');
  const savedPath = await (await downloading).path();
  const saved = JSON.parse(await fs.readFile(savedPath, 'utf8'));
  assert.equal(saved.time, pausedTime, 'O relógio deve permanecer parado até salvar');
  assert(saved.paused && saved.bodies.length > 0);
  await page.reload();
  await ready();
  await page.locator('#file').setInputFiles({
    name: 'cenario.json',
    mimeType: 'application/json',
    buffer: await fs.readFile(savedPath),
  });
  await page.waitForFunction(() => window.testApp.stateGroups.simulationSession.snapshot.paused);
  const loaded = await page.evaluate(() => window.testApp.stateGroups.simulationSession.snapshot);
  assert.equal(loaded.time, saved.time, 'Recarga deve restaurar o relógio');
  const physics = (state) =>
    state.bodies.map(({ id, position, velocity, mass }) => ({ id, position, velocity, mass }));
  assert.deepEqual(
    physics(loaded),
    physics(saved),
    'Recarga deve preservar os corpos e suas órbitas',
  );
  await page.evaluate(async () => {
    const { actions } = window.testApp;
    await actions.openPlanetarySystem('sun');
    actions.selectBody('sun');
    await actions.api('control', { speed: 7.25 });
  });
  await page.click('#explore-close');
  await page.click('#stellar-tab');
  assert.equal(await page.locator('dialog[open]').count(), 0);
  await checkStellarBinary(page);
  await checkStellarEncounters(page);
  await checkKilonova(page);
  assert(await page.locator('#stellar-settings #stellar-fields').isHidden());
  await page.click('#stellar-settings > summary');
  assert(await page.locator('#stellar-settings #stellar-values').isVisible());
  assert(await page.locator('#stellar-fields').isVisible());
  await page.click('#stellar-settings > summary');
  await page.click('#stellar-launch');
  await page.waitForSelector('#shot-fields');
  assert.equal(await page.locator('dialog[open]').count(), 0);
  assert.match(await page.textContent('#shot-status'), /Júpiter.*absorção/);
  await page.fill('#shot-clearance', '2');
  assert.match(await page.textContent('#shot-status'), /Passagem próxima/);
  await page.click('#shot-cancel');
  await page.click('#stellar-launch');
  await page.fill('#shot-clearance', '0');
  await page.click('#shot-normal');
  await checkStellarCamera(page);
  assert.equal(await page.textContent('#shot-cancel'), 'Cancelar lançamento');
  await page.click('#shot-cancel');
  await page.click('#stellar-launch');
  await page.click('#shot-fire');
  await page.waitForSelector('#genesis[data-stellar="true"]');
  assert.equal(await page.locator('dialog[open]').count(), 0);
  assert.match(await page.textContent('#genesis-title'), /Júpiter → Sol/);
  await page.click('#genesis-pause');
  assert.equal(
    await page.evaluate(
      () => window.testApp.stateGroups.simulationSession.snapshot.stellar_experiment ?? null,
    ),
    null,
  );
  await checkStellarCamera(page);
  assert.equal(await page.getAttribute('#genesis-camera', 'aria-pressed'), 'false');
  await page.click('#genesis-camera');
  assert.equal(await page.getAttribute('#genesis-camera', 'aria-pressed'), 'true');
  await page.click('#genesis-pause');
  await page.waitForSelector('#genesis-replay:visible');
  await page.click('#genesis-replay');
  await page.click('#genesis-exit');
  assert.equal(
    await page.evaluate(
      () => window.testApp.stateGroups.simulationSession.snapshot.stellar_experiment.mode,
    ),
    'free',
  );
  assert.match(await page.textContent('#stellar-report'), /Júpiter.*absorção/);
  await page.click('#stellar-undo');
  assert.deepEqual(
    physics(await page.evaluate(() => window.testApp.stateGroups.simulationSession.snapshot)),
    physics(loaded),
  );
  const snapshot = () => page.evaluate(() => window.testApp.stateGroups.simulationSession.snapshot);
  async function launchEarth(skip) {
    await page.click('#nova-action > summary');
    await page.selectOption('#nova-kind', 'pulsar');
    await page.check('#nova-armed');
    await page.click('#nova-aim');
    const target = loaded.bodies.find((body) => body.name === 'Terra');
    await page.waitForFunction(
      (id) =>
        Array.from(document.querySelector('#shot-source').options).some((o) => o.value === id),
      target.id,
    );
    await page.selectOption('#shot-source', target.id);
    assert.match(await page.textContent('#shot-status'), /Supernova no contato/);
    await page.click('#shot-fire');
    await page.waitForSelector('#genesis-replay:visible');
    if (skip) await page.click('#genesis-replay');
    await page.waitForFunction(() =>
      document.querySelector('#genesis-replay').textContent.includes('Rever supernova'),
    );
    const result = await snapshot();
    assert(result.stellar_experiment.supernova);
    assert.equal(result.bodies.find((body) => body.id === 'sun').kind, 'pulsar');
    assert(!result.bodies.some((body) => body.id === target.id));
    await page.click('#genesis-replay');
    await page.waitForFunction(() =>
      document.querySelector('#genesis-replay').textContent.includes('Pular'),
    );
    await page.click('#genesis-replay');
    await page.waitForFunction(() =>
      document.querySelector('#genesis-replay').textContent.includes('Rever supernova'),
    );
    assert.deepEqual(await snapshot(), result);
    await page.click('#genesis-exit');
    await page.click('#stellar-undo');
    return physics(result);
  }
  assert.deepEqual(await launchEarth(true), await launchEarth(false));
  await page.click('#nova-action > summary');
  await page.selectOption('#nova-intensity', '80');
  await page.selectOption('#nova-kind', 'neutron_star');
  await page.click('#nova-fire');
  await page.click('#nova-pause');
  await page.click('#nova-slow');
  assert.equal(await page.locator('dialog[open]').count(), 0);
  await page.click('#nova-skip');
  await page.waitForFunction(() =>
    document.querySelector('#nova-status').textContent.includes('Restante'),
  );
  assert.equal((await snapshot()).bodies.find((body) => body.id === 'sun').kind, 'neutron_star');
  assert.deepEqual(await page.evaluate(checkSupernovaLight), {
    flash: true,
    filaments: true,
    dissipated: true,
    repeatable: true,
  });
  await page.click('#nova-back');
  await checkArrivals(page, snapshot, ready);
  await page.click('#stellar-undo');
  await page.click('#stellar-settings > summary');
  assert.equal(await page.locator('#stellar-mode').count(), 0);
  assert(await page.locator('#stellar-kind').isEnabled());
  await checkThermalPreview(page, snapshot);
  await checkCollapse(page, snapshot, checkStellarCamera);
  const curve = await checkCooling(page, snapshot);
  const savingExperiment = page.waitForEvent('download');
  await page.locator('#save').dispatchEvent('click');
  const experimentFile = await (await savingExperiment).path();
  await page.reload();
  await ready();
  await page.locator('#file').setInputFiles(experimentFile);
  await page.click('#explore-close');
  await page.click('#stellar-tab');
  assert.equal(await page.locator('dialog[open]').count(), 0);
  assert(await page.locator('#stellar-settings #stellar-fields').isHidden());
  await page.click('#stellar-settings > summary');
  assert(await page.locator('#stellar-settings #stellar-values').isVisible());
  assert(await page.locator('#stellar-fields').isVisible());
  const experiment = await page.evaluate(
    () => window.testApp.stateGroups.simulationSession.snapshot,
  );
  assert.equal(experiment.stellar_experiment.mode, 'free');
  assert.equal(experiment.speed, 7.25);
  assert.equal(experiment.paused, true);
  assert.equal(experiment.bodies.find((body) => body.id === 'sun').luminosity_solar, 0);
  await checkRestoredCurve(page, curve);
  await checkEncounter(page, snapshot);
  await page.click('#stellar-undo');
  await page.waitForFunction(
    () => !window.testApp.stateGroups.simulationSession.snapshot.stellar_experiment,
  );
  await page.click('#stellar-orbit');
  const undone = await page.evaluate(() => window.testApp.stateGroups.simulationSession.snapshot);
  assert.deepEqual(physics(undone), physics(loaded));
  assert.equal(undone.speed, 7.25);
  assert.deepEqual(await page.evaluate(checkFirstImpact), {
    clockPreserved: true,
    links: 0,
    reused: true,
    age: 0,
    glError: 0,
    visible: true,
  });
  assert.deepEqual(errors, []);
  await page.close();
  console.log(
    file + ' OK — workers, pausa, exportação, reabertura, primeiro impacto e laboratório estelar.',
  );
}

async function run() {
  const browser = await chromium.launch({
    ...(process.env.CHROME_BIN
      ? { executablePath: process.env.CHROME_BIN }
      : { channel: 'chrome' }),
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    await checkMobileBlackHole(browser);
    for (const file of ['index.html', 'dist/index.html']) await checkEdition(browser, file);
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
