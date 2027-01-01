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
function sampleLight() {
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
  const middle = sample(3500);
  const end = sample(9000);
  return { middle, end };
}

async function checkCollapse(page, snapshot, checkStellarCamera) {
  const original = await snapshot();
  const configure = async () => {
    await page.selectOption('#stellar-kind', 'black_hole');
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
  const { middle, end } = await page.evaluate(sampleLight);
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
  assert.equal(await page.locator('#hole-action').count(), 0);
  await page.click('#binary-action > summary');
  await page.selectOption('#binary-profile', { label: 'Estrela de nêutrons' });
  assert(await page.locator('#binary-radius').isHidden());
  assert.match(await page.textContent('#binary-forecast'), /órbita circular/);
  await page.selectOption('#binary-profile', { label: 'Buraco negro' });
  await page.fill('#binary-speed', '1.6');
  assert.match(await page.textContent('#binary-forecast'), /escape/);
  assert.deepEqual(await snapshot(), original);
  await page.click('#binary-action > summary');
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
  await page.click('#binary-action > summary');
  await page.selectOption('#binary-profile', { label: 'Buraco negro' });
  await page.fill('#binary-speed', '0.32');
  assert.match(await page.textContent('#binary-forecast'), /Ruptura por marés/);
  await page.fill('#binary-speed', '0.2');
  assert.match(await page.textContent('#binary-forecast'), /Colisão e captura/);
  await page.click('#binary-create');
  await page.waitForSelector('#binary-live');
  await page.click('#binary-day');
  await page.click('#binary-day');
  await page.waitForFunction(
    () =>
      window.testApp.stateGroups.simulationSession.snapshot.bodies.find((b) => b.id === 'sun')
        .kind === 'black_hole',
  );
  await page.click('#stellar-settings > summary');
  const stream = await page.textContent('#hole-stream');
  assert(await page.locator('#hole-inventory').evaluate((el) => el.scrollWidth <= el.clientWidth));
  await page.click('#hole-step');
  assert.notEqual(await page.textContent('#hole-stream'), stream);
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
