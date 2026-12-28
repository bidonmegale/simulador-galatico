const { chromium } = require('playwright-core');
const { pathToFileURL } = require('node:url');
const os = require('node:os');
const fs = require('node:fs');
const assert = require('node:assert/strict');

// Executed inside the real offline application, with its normal frame and poll loops.
async function measure() {
  const { actions, resources, stateGroups } = window.testApp;
  const { diagnostics, localSimulation } = resources;
  const { api, enterSystem, leaveGalaxy } = actions;
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const state = () => stateGroups.simulationSession.snapshot;
  const id = (name) => state().bodies.find((body) => body.name === name).id;
  const results = {};
  async function reset() {
    await api('reset');
    await api('control', { paused: true });
  }
  async function sample(name) {
    // Let camera interpolation and shader compilation finish before recording.
    for (let i = 0; i < 12; i++) await frame();
    while (name !== 'galaxy' && stateGroups.navigationState.cameraTransition) await frame();
    if (!state().paused) throw new Error('Tempo automático ativo');
    diagnostics.samples.clear();
    for (let i = 0; i < 24; i++) {
      await api('lab-step', { days: 0.01 });
      await frame();
    }
    const { bodies } = state();
    const root = stateGroups.navigationState.systemRoot;
    const metrics = {};
    for (const key of ['frame', 'render', 'physics', 'copy']) {
      const values = diagnostics.samples.get(key);
      if (!values?.length) throw new Error('Sem amostras de ' + key);
      metrics[key] = values.reduce((sum, value) => sum + value, 0) / values.length;
    }
    results[name] = {
      bodies: bodies.length,
      satellites: root ? bodies.filter((b) => b.parent === root).length : 0,
      debris: bodies.filter((b) => b.debris).length,
      heapMiB: performance.memory?.usedJSHeapSize / 2 ** 20 || null,
      metrics,
    };
  }
  await reset();
  await sample('galaxy');
  if (!diagnostics.stars || !document.querySelector('#diagnostics')?.textContent.includes('FPS'))
    throw new Error('Visão galáctica ou painel indisponível');
  results.galaxy.metrics.comparison = await new Promise((resolve, reject) => {
    const start = performance.now();
    const model = new window.OrbitaComparison(state(), (result) => {
      const elapsed = performance.now() - start;
      if (!model.worker || !result.ready) reject(new Error('Worker de comparação indisponível'));
      else resolve(elapsed);
      model.stop();
    });
    model.update(state());
  });
  leaveGalaxy();
  enterSystem(id('Saturno'));
  await sample('moons');
  await reset();
  enterSystem(id('Terra'));
  await api('collision-launch', { source: id('Lua'), target: id('Terra'), speed: 12, angle: 25 });
  await api('control', { paused: true });
  for (let i = 0; i < 10 && !state().collision_count; i++) await api('lab-step', { days: 0.05 });
  await sample('impact');
  if (!results.impact.debris || results.moons.satellites < 100)
    throw new Error('Cenário incompleto');
  await reset();
  diagnostics.samples.clear();
  const before = localSimulation.state.time;
  const start = performance.now();
  await api('time-jump', { years: 1000000 });
  const jump = performance.now() - start;
  if (state().time - before !== 365250000) throw new Error('Salto incompleto');
  const latest = (key) => diagnostics.samples.get(key).at(-1);
  results.jump = {
    bodies: state().bodies.length,
    heapMiB: performance.memory?.usedJSHeapSize / 2 ** 20 || null,
    metrics: { jump, worker: latest('worker'), transfer: latest('transfer') },
  };
  const gl = document.createElement('canvas').getContext('webgl2');
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  return {
    display: {
      gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : null,
      width: innerWidth,
      height: innerHeight,
      dpr: devicePixelRatio,
    },
    results,
  };
}

async function run() {
  const [output, baseline] = process.argv.slice(2);
  if (!output || output === baseline)
    throw new Error('npm run benchmark -- resultado.json [referencia.json]');
  if (fs.existsSync(output)) throw new Error('O arquivo de saída já existe — ' + output);
  const reference = baseline && JSON.parse(fs.readFileSync(baseline, 'utf8'));
  const browser = await chromium.launch({
    ...(process.env.CHROME_BIN
      ? { executablePath: process.env.CHROME_BIN }
      : { channel: 'chrome' }),
    args: ['--enable-precise-memory-info', '--enable-unsafe-swiftshader'],
  });
  const environment = {
    browser: browser.version(),
    cpu: os.cpus()[0].model,
    threads: os.cpus().length,
    ram: os.totalmem(),
    platform: [os.platform(), os.arch(), os.release()],
  };
  const runs = [];
  try {
    for (let i = 0; i < 5; i++) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.addInitScript(() => {
        window.onOrbitaReady = (app) => {
          window.testApp = app;
        };
      });
      await page.goto(pathToFileURL('index.html').href + '?diagnostico=1');
      await page.waitForFunction(
        () =>
          window.testApp?.stateGroups.simulationSession.snapshot &&
          !document.querySelector('#galaxy-loading').open,
      );
      const timeout = setTimeout(() => page.close(), 180000);
      const { display, results } = await page
        .evaluate(measure)
        .finally(() => clearTimeout(timeout));
      assert.deepEqual(errors, []);
      if (i === 0) environment.display = display;
      else assert.deepEqual(display, environment.display);
      runs.push(results);
      await page.close();
      console.log('Rodada', i + 1);
    }
  } finally {
    await browser.close();
  }
  const report = { protocol: 1, environment, runs };
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  const { summarize, compare } = require('./performance-report.cjs');
  if (!reference) console.table(summarize(report));
  if (reference) {
    const { failures, warnings } = compare(reference, report);
    const current = summarize(report);
    console.table(
      Object.entries(summarize(reference)).map(([metric, row]) => ({
        metric,
        referenceMs: row.typical,
        candidateMs: current[metric].typical,
        limitMs: row.limit,
      })),
    );
    if (warnings.length)
      console.warn('Acima do limite em 3 de 5 rodadas. Repita a medição de ' + warnings.join(', '));
    if (failures.length) throw new Error('Regressões em ms — ' + failures.join(', '));
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
