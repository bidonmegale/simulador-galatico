/* global document, window */
const assert = require('node:assert/strict');

// Ler o texto da própria mira, inclusive na alternativa sem WebGL.
async function samplePreviewNames() {
  const toggle = document.getElementById('labels');
  const original = toggle.checked;
  const ctx = document.getElementById('universe').getContext('2d');
  const fillText = ctx.fillText;
  const names = new Set();
  ctx.fillText = function (text, ...args) {
    if (text === 'Sol' || text === 'Gêmea solar') names.add(text);
    fillText.call(this, text, ...args);
  };
  async function sample(visible) {
    if (toggle.checked !== visible) toggle.click();
    names.clear();
    await new Promise((resolve) =>
      window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)),
    );
    return [...names].sort();
  }
  try {
    return [await sample(true), await sample(false)];
  } finally {
    ctx.fillText = fillText;
    if (toggle.checked !== original) toggle.click();
  }
}

// Amostrar a linha que passa pelos dois centros. A mesma orientação vale
// no WebGL e no Canvas 2D. O filme já terminou e só a câmera está em replay.
function sampleMerger() {
  const shot = window.testApp.stateGroups.sceneState.stellarShot;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 480;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const camera = {
    x: 240,
    y: 240,
    radius: 480 * 0.197,
    yaw: (-160 * Math.PI) / 180,
    pitch: Math.PI / 2,
  };
  function sample(seconds) {
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, 480, 480);
    shot.advance(seconds * 1000);
    shot.render(ctx, 480, 480, 0, camera);
    const pixels = ctx.getImageData(0, 235, 480, 10).data;
    return [73, 240, 407].map((x) => {
      let red = 0;
      for (let y = 0; y < 10; y++)
        for (let dx = -5; dx < 5; dx++) red += pixels[4 * (y * 480 + x + dx)];
      return red / 100;
    });
  }
  shot.replay();
  return [sample(0), sample(5.65), sample(8.2)];
}

async function checkStellarEncounters(page) {
  const read = () =>
    page.evaluate(() => {
      const { time, speed, paused, bodies, stellar_experiment } =
        window.testApp.stateGroups.simulationSession.snapshot;
      return {
        time,
        speed,
        paused,
        vectors: bodies.map(({ id, mass, position, velocity, luminosity_solar, brown_dwarf }) => [
          id,
          mass,
          position,
          velocity,
          luminosity_solar,
          brown_dwarf,
        ]),
        report: stellar_experiment?.encounter ?? null,
      };
    });
  const reduced = await page.evaluate(() => window.testApp.resources.planetRenderer.reducedMotion);
  const original = await read();
  async function undo() {
    await page.click('#stellar-undo');
    await page.waitForFunction(
      () => !window.testApp.stateGroups.simulationSession.snapshot.stellar_experiment,
    );
    assert.deepEqual(await read(), original);
  }
  async function runNormal() {
    await page.click('#shot-normal');
    await page.waitForSelector('#nova-player');
    if (!reduced) await page.click('#nova-skip');
    await page.waitForFunction(() =>
      document.querySelector('#nova-skip').textContent.includes('Rever'),
    );
  }
  const choose = (id) => page.click('[data-scenario="' + id + '"]');
  await page.click('#stellar-launch');
  await choose('solar');
  assert.match(await page.textContent('#shot-status'), /Gêmea solar.*Fusão estelar.*1 M☉/);
  assert.equal(await page.inputValue('#shot-speed'), '300');
  await page.fill('#shot-speed', '0');
  assert(await page.locator('#shot-fire').isDisabled());
  await choose('brown-dwarf');
  assert.match(await page.textContent('#shot-properties'), /0,05 M☉.*0,1 R☉.*1.600 K/);
  await choose('');
  assert.match(await page.textContent('#shot-status'), /Júpiter.*absorção/);
  assert.equal(await page.inputValue('#shot-speed'), '400');
  await choose('solar');
  assert.deepEqual(await page.evaluate(samplePreviewNames), [['Gêmea solar', 'Sol'], []]);
  assert.deepEqual(await read(), original);
  assert(
    await page.evaluate(() =>
      ['shot-fields', 'shot-scenarios', 'shot-profile', 'shot-action'].every((id) => {
        const element = document.getElementById(id);
        return element.scrollWidth <= element.clientWidth + 1;
      }),
    ),
  );
  await page.click('#shot-fire');
  await page.waitForSelector('#genesis[data-stellar="true"]');
  if (!reduced) {
    await page.click('#genesis-pause');
    assert.deepEqual(await read(), original);
    await page.click('#genesis-replay');
  }
  await page.waitForFunction(() =>
    document.querySelector('#genesis-replay').textContent.includes('Rever impacto'),
  );
  assert.match(await page.textContent('#genesis-description'), /Fusão estelar/);
  const result = await read();
  assert.equal(result.report.incorporated, 1);
  assert.equal(result.vectors.length, original.vectors.length);
  assert.equal(result.vectors.find(([id]) => id === 'sun')[1], 2);
  assert.equal(result.time, original.time);
  const [start, contact, final] = await page.evaluate(sampleMerger);
  assert(start[0] > 140 && start[1] < 60 && start[2] > 140, JSON.stringify(start));
  assert(
    contact[1] > 225 && final[1] > 150 && final[0] < 125 && final[2] < 125,
    JSON.stringify({ contact, final }),
  );
  assert.deepEqual(await read(), result);
  await page.click('#genesis-exit');
  await page.waitForFunction(() => {
    const report = document.querySelector('#stellar-report').getBoundingClientRect();
    return (
      report.height > 0 &&
      report.top >= document.querySelector('#stellar-tab').getBoundingClientRect().bottom &&
      report.bottom <=
        document.querySelector('#lab-dialog .lab-interactions').getBoundingClientRect().bottom
    );
  });
  await undo();
  await page.click('#stellar-launch');
  await choose('brown-dwarf');
  const prediction = (await page.textContent('#shot-status')).replace('Previsão · ', '');
  await runNormal();
  const heated = await read();
  assert(heated.report.stellar.afterK > heated.report.stellar.beforeK);
  assert((await page.textContent('#nova-status')).includes(prediction));
  await page.click('#nova-back');
  await undo();

  // Uma passagem não consome o disparo armado. A anã que sai da mira
  // continua na bancada, com a mesma identidade, até o próximo contato.
  await page.click('#nova-action > summary');
  await page.check('#nova-armed');
  await page.click('#nova-aim');
  await choose('brown-dwarf');
  await page.click('#shot-pass');
  assert(await page.locator('#shot-angle').isDisabled());
  assert.match(await page.textContent('#shot-status'), /Passagem próxima.*Sem disparo/);
  await runNormal();
  await page.click('#nova-back');
  await page.waitForSelector('#binary-live');
  const pass = await read();
  assert.equal(pass.report.energy, 0);
  assert.equal(pass.vectors.length, original.vectors.length + 1);
  assert.equal(pass.vectors.at(-1).at(-1), true);
  assert.equal(await page.locator('#binary-flux-split span').count(), 2);
  assert(await page.isChecked('#nova-armed'));
  await page.click('#binary-day');
  await page.waitForFunction(
    (start) => window.testApp.stateGroups.simulationSession.snapshot.time > start + 0.99,
    original.time,
  );
  const pair = await read();
  await page.click('#binary-impact');
  await page.waitForSelector('#binary-outcome');
  assert.match(await page.textContent('#binary-result'), /Anã marrom.*Aquecimento ilustrativo/);
  await page.click('#binary-restore');
  await page.waitForSelector('#binary-live');
  assert.deepEqual(await read(), pair);
  await undo();

  // No contato, o disparo usa o resultado da fusão, antes de remover a massa ejetada.
  await page.click('#nova-action > summary');
  await page.check('#nova-armed');
  await page.click('#nova-aim');
  await choose('solar');
  assert.match(await page.textContent('#shot-status'), /Fusão estelar.*Supernova no contato/);
  await runNormal();
  const explosion = await page.evaluate(
    () => window.testApp.stateGroups.simulationSession.snapshot.stellar_experiment.supernova,
  );
  assert.equal(explosion.initialMass, 2);
  assert.equal(await page.isChecked('#nova-armed'), false);
  await page.click('#nova-back');
  await undo();
}

module.exports = { checkStellarEncounters };
