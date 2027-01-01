/* global window, document, HTMLCanvasElement */
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { checkCooling } = require('./stellar-energy-browser.cjs');
const { checkArrivals } = require('./stellar-effects-browser.cjs');

const primary = (state) => state.bodies.find((b) => b.id === 'sun');
const waitForResult = (page, replay) =>
  page.waitForFunction(
    (label) => document.querySelector('#genesis-replay').textContent.includes(label),
    replay,
  );

// Amostrar o filme de verdade, sem incluir textos e estrelas de fundo.
// Uma lente isolada continua visível. Só o remanescente alimentado emite
// a faixa quente de um disco no quadro final.
function sampleLight(collapse) {
  const shot = window.testApp.stateGroups.sceneState.stellarShot;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 480;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const view = { x: 240, y: 240, radius: 90, yaw: -1, pitch: 0.9 };
  function sample(ms) {
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, 480, 480);
    shot.advance(ms);
    shot.render(ctx, 480, 480, ms, view);
    const data = ctx.getImageData(0, 0, 480, 480).data;
    const warm = [0, 0, 0, 0];
    let bright = 0;
    for (let i = 0; i < data.length; i += 4) {
      const x = ((i / 4) % 480) - 240;
      const y = Math.floor(i / 1920) - 240;
      if (data[i + 2] > 110) bright++;
      if (x * x + y * y > 52 ** 2 && data[i] - data[i + 2] > 65)
        warm[(x > 0 ? 1 : 0) + (y > 0 ? 2 : 0)]++;
    }
    return { warm, bright };
  }
  shot.replay();
  shot.advance(0);
  const middle = sample(collapse ? 3500 : 5000);
  const end = sample(9000);
  return { middle, end };
}

async function checkCollapse(page, snapshot, checkStellarCamera) {
  const original = await snapshot();
  const configure = async () => {
    await page.selectOption('#stellar-kind', 'black_hole');
    await page.uncheck('#stellar-keep');
    await page.fill('#stellar-mass', '2');
    assert(await page.locator('#hole-collapse').isEnabled());
  };
  await configure();
  await page.click('#hole-collapse');
  await page.click('#genesis-pause');
  await checkStellarCamera(page);
  await page.click('#genesis-exit');
  assert.deepEqual(await snapshot(), original, 'Cancelar antes do fim deve preservar o sistema');

  await page.click('#stellar-apply');
  await page.waitForFunction(
    () => window.testApp.stateGroups.simulationSession.snapshot.stellar_experiment,
  );
  const instant = await snapshot();
  assert.equal(primary(instant).mass, 2);
  assert(!primary(instant).accretion);
  await page.click('#stellar-undo');
  await configure();
  await page.click('#hole-collapse');
  await waitForResult(page, 'Rever colapso');
  const watched = await snapshot();
  for (const key of ['bodies', 'time', 'epoch', 'paused', 'speed', 'collision_count', 'events'])
    assert.deepEqual(watched[key], instant[key], 'Divergência entre troca e colapso em ' + key);
  assert.deepEqual(
    watched.stellar_experiment.before.bodies,
    instant.stellar_experiment.before.bodies,
  );
  const { middle, end } = await page.evaluate(sampleLight, true);
  assert(
    middle.warm.every((n) => n > 120),
    'Plasma em todos os quadrantes ' + middle.warm,
  );
  assert(end.bright > 100);
  assert(
    end.warm.every((n) => n === 0),
    'O colapso isolado deixou um disco permanente',
  );
  assert.deepEqual(await snapshot(), watched, 'Rever o colapso não pode alterar o estado');
  await page.click('#genesis-exit');
}

async function checkEncounter(page, snapshot) {
  const original = await snapshot();
  await page.click('#hole-action > summary');
  await page.waitForFunction(() => window.testApp.stateGroups.sceneState.stellarShot?.view);
  assert.match(await page.locator('#hole-source-body option:checked').textContent(), /Júpiter/);
  await page.fill('#hole-periapsis', '-1');
  assert(await page.locator('#hole-fire').isDisabled());
  await page.click('#hole-pass');
  assert.match(await page.textContent('#hole-outcome'), /órbita ligada/);
  await page.click('#hole-escape');
  assert.match(await page.textContent('#hole-outcome'), /Ejeção/);
  await page.click('#hole-deep');
  assert.match(await page.textContent('#hole-outcome'), /Captura direta/);
  await page.click('#hole-tidal');
  assert.match(await page.textContent('#hole-outcome'), /Fragmentação/);
  const preview = await page.textContent('#hole-preview');
  await page.mouse.move(720, 310);
  await page.mouse.wheel(0, -100);
  await page.waitForFunction(
    () => window.testApp.stateGroups.sceneState.stellarShot.view.zoom > 1.1,
  );
  await page.mouse.down();
  await page.mouse.move(785, 346);
  await page.mouse.up();
  await page.waitForFunction(
    () => Math.abs(window.testApp.stateGroups.sceneState.stellarShot.view.yaw) > 0.2,
  );
  assert.equal(await page.textContent('#hole-preview'), preview);
  assert.deepEqual(await snapshot(), original);
  await page.click('#hole-normal');
  await page.click('#nova-pause');
  await page.click('#nova-slow');
  assert.deepEqual(await snapshot(), original);
  await page.click('#nova-skip');
  await page.waitForFunction(() =>
    document.querySelector('#nova-skip').textContent.includes('Rever encontro'),
  );
  const fed = await snapshot();
  const report = fed.stellar_experiment.blackHole;
  assert.equal(report.outcome, 'disruption');
  assert.equal(report.captured, report.ejected);
  assert.equal(primary(fed).accretion.disk, report.captured);
  await page.click('#nova-skip');
  await page.waitForFunction(() =>
    document.querySelector('#nova-skip').textContent.includes('Pular'),
  );
  await page.click('#nova-skip');
  await page.click('#nova-back');
  assert.deepEqual(await snapshot(), fed);
  assert(await page.locator('#hole-inventory').isVisible());
  assert.match(await page.textContent('#hole-source'), /Júpiter/);
  const disk = await page.textContent('#hole-disk');
  await page.click('#hole-step');
  await page.waitForFunction(
    (text) => document.querySelector('#hole-disk').textContent !== text,
    disk,
  );
  assert(primary(await snapshot()).radius > primary(fed).radius);

  await page.click('#hole-action > summary');
  await page.selectOption('#hole-source-body', 'black_hole');
  await page.click('#hole-deep');
  assert.match(await page.textContent('#hole-guide'), /sem perdas por ondas gravitacionais/);
  assert(await page.locator('#hole-tidal').isHidden());
  await page.click('#hole-fire');
  await waitForResult(page, 'Pular');
  await page.click('#genesis-replay');
  await waitForResult(page, 'Rever encontro');
  const merged = await snapshot();
  assert.equal(merged.stellar_experiment.blackHole.outcome, 'merger');
  assert.equal(primary(merged).mass, primary(fed).mass + 5);
  await page.click('#genesis-exit');
}

async function checkMobileBlackHole(browser) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.stack));
  await page.addInitScript(() => {
    window.onOrbitaReady = (app) => {
      window.testApp = app;
    };
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type.includes('webgl') ? null : original.call(this, type, ...args);
    };
  });
  await page.goto(pathToFileURL('index.html').href);
  await page.waitForFunction(() => window.testApp?.stateGroups.simulationSession.snapshot);
  await page.evaluate(() => window.testApp.actions.api('control', { paused: true }));
  const snapshot = () => page.evaluate(() => window.testApp.stateGroups.simulationSession.snapshot);
  await page.click('#stellar-simple');
  await page.click('#stellar-tab');
  await require('./stellar-binary-browser.cjs').checkStellarBinary(page);
  await require('./stellar-encounters-browser.cjs').checkStellarEncounters(page);
  await require('./kilonova-browser.cjs').checkKilonova(page);
  await page.click('#stellar-settings > summary');
  await page.waitForFunction(() => {
    const sun = window.testApp.stateGroups.sceneState.hits.find((body) => body.id === 'sun');
    return (
      sun && sun.y + sun.r < document.querySelector('#stellar-tab').getBoundingClientRect().top
    );
  });
  await page.selectOption('#stellar-kind', 'black_hole');
  await page.click('#hole-collapse');
  await waitForResult(page, 'Rever colapso');
  assert.equal(primary(await snapshot()).kind, 'black_hole');
  assert.equal(await page.textContent('#genesis-clock'), '8,0 s');
  await page.click('#genesis-exit');
  await checkCooling(page, snapshot);
  await page.click('#stellar-undo');
  await page.click('#hole-action > summary');
  await page.click('#hole-deep');
  await page.click('#hole-fire');
  await waitForResult(page, 'Rever encontro');
  const fed = await snapshot();
  assert.equal(primary(fed).accretion.source, 'Sol');
  assert.equal(await page.textContent('#genesis-clock'), '9,0 s');
  const { end } = await page.evaluate(sampleLight, false);
  assert(end.warm.reduce((sum, n) => sum + n, 0) > 400, 'Disco visível na versão 2D');
  await page.click('#genesis-exit');
  assert.deepEqual(await snapshot(), fed);
  assert.equal(await page.textContent('#hole-stream'), '0,9 M☉');
  assert.equal(await page.textContent('#hole-disk'), '0,1 M☉');
  assert(await page.locator('#hole-inventory').evaluate((el) => el.scrollWidth <= el.clientWidth));
  await page.click('#hole-step');
  assert.notEqual(await page.textContent('#hole-stream'), '0,9 M☉');
  await page.click('#stellar-undo');
  assert.equal(primary(await snapshot()).kind, 'star');
  await page.click('#nova-action > summary');
  await page.selectOption('#nova-intensity', '80');
  await page.selectOption('#nova-kind', 'black_hole');
  await page.click('#nova-fire');
  await page.waitForFunction(() =>
    document.querySelector('#nova-status').textContent.includes('Restante'),
  );
  await page.click('#nova-back');
  await page.waitForFunction(() => !!window.testApp.resources.planetRenderer.earthPixels);
  await checkArrivals(page, snapshot);
  await page.click('#stellar-undo');
  assert((await snapshot()).bodies.some((body) => body.name === 'Lua'));
  assert.deepEqual(errors, []);
  await page.close();
  console.log('Buracos negros no celular OK — 390 × 844, prévia 2D e movimento reduzido.');
}
module.exports = { checkCollapse, checkEncounter, checkMobileBlackHole };
