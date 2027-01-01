/* global document, window */
const assert = require('node:assert/strict');

// A repetição usa o relógio de apresentação. Amostrar a mesma cena no
// celular sem WebGL e nas duas edições impede um teste só de legendas.
function sampleLight() {
  const shot = window.testApp.stateGroups.sceneState.stellarShot;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 480;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const camera = { x: 240, y: 240, zoom: 1, yaw: 0, pitch: 0.88 };
  function sample(seconds) {
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, 480, 480);
    shot.advance(seconds * 1000);
    shot.render(ctx, 480, 480, seconds * 1000, camera);
    shot.panel(false);
    const pixels = ctx.getImageData(0, 0, 480, 480).data;
    let blue = 0,
      red = 0,
      white = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 2] - pixels[i] > 42) blue++;
      if (pixels[i] - pixels[i + 2] > 42) red++;
      if (Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) > 220) white++;
    }
    return { blue, red, white, caption: document.querySelector('#genesis-phase').textContent };
  }
  shot.replay();
  const result = [0, 5, 7.5, 10, 15].map(sample);
  shot.replay();
  sample(0);
  const repeated = sample(7.5);
  shot.pause();
  const paused = sample(12);
  shot.replay();
  return { result, repeated, paused };
}

async function checkKilonova(page) {
  const reduced = await page.evaluate(() => window.testApp.resources.planetRenderer.reducedMotion);
  const read = () =>
    page.evaluate(() => {
      const { bodies, stellar_experiment, time, speed, paused } =
        window.testApp.stateGroups.simulationSession.snapshot;
      return {
        time,
        speed,
        paused,
        report: stellar_experiment?.kilonova ?? null,
        vectors: bodies.map(({ id, mass, kind, radius, position, velocity }) => [
          id,
          mass,
          kind,
          radius,
          position,
          velocity,
        ]),
        effects: bodies.find((body) => body.name === 'Terra').environment?.stellar_effects,
      };
    });
  const original = await read();
  const prototype = page.locator('#kilo-action');
  assert(await prototype.isHidden(), 'A fusão hipotética deve ficar fora do menu');
  // Exercitar o protótipo preservado somente nesta página de teste.
  await prototype.evaluate((panel) => {
    panel.hidden = false;
  });
  const undo = async () => {
    await page.click('#stellar-undo');
    await page.waitForFunction(
      () => !window.testApp.stateGroups.simulationSession.snapshot.stellar_experiment,
    );
    assert.deepEqual(await read(), original);
  };
  const open = async () => {
    await page.click('#kilo-action > summary');
    await page.waitForSelector('#kilo-fire');
    assert.match(await page.textContent('#kilo-title'), /Buraco negro · 2,65 M☉/);
  };
  const fits = async (ids) =>
    assert(
      await page.evaluate(
        (keys) =>
          keys.every((key) => {
            const element = document.getElementById(key);
            return element.clientWidth > 0 && element.scrollWidth <= element.clientWidth + 1;
          }),
        ids,
      ),
    );

  await open();
  await fits(['kilo-action', 'kilo-fields', 'kilo-card']);
  await page.fill('#kilo-ejected', '0.25');
  assert(await page.isDisabled('#kilo-fire'));
  assert(await page.isDisabled('#kilo-normal'));
  assert.match(await page.textContent('#kilo-warning'), /Massa ejetada/);
  await page.click('#kilo-cancel');
  assert.deepEqual(await read(), original);
  await open();
  await page.click('#kilo-fire');
  await page.waitForSelector('#genesis[data-stellar="true"]');
  if (!reduced) {
    await page.click('#genesis-pause');
    await page.click('#genesis-evolve');
    await page.waitForFunction(() =>
      document.querySelector('#genesis-timescale').textContent.includes('lenta'),
    );
    await page.click('#genesis-exit');
    assert.deepEqual(await read(), original);
    await open();
    await page.click('#kilo-fire');
    await page.click('#genesis-replay');
  }
  await page.waitForFunction(() =>
    document.querySelector('#genesis-replay').textContent.includes('Rever quilonova'),
  );
  assert.match(await page.textContent('#genesis-description'), /Quilonova.*Buraco negro/);
  const physical = await read();
  assert.equal(physical.report.kind, 'black_hole');
  assert.equal(physical.time, original.time);
  assert.equal(physical.effects.fronts.length, 1);
  assert.equal(physical.effects.fronts[0].stage, 0);
  const { result, repeated, paused } = await page.evaluate(sampleLight);
  const [orbit, contact, blue, red, final] = result;
  assert.match(orbit.caption, /espiral/);
  assert(contact.white > orbit.white * 1.5 && contact.white > 500);
  assert(blue.blue > 1000 && blue.blue > blue.red, JSON.stringify(blue));
  assert(red.red > 1000 && red.red > red.blue, JSON.stringify(red));
  assert.match(final.caption, /Remanescente/);
  assert.deepEqual(blue, repeated);
  assert.deepEqual(blue, paused);
  assert.deepEqual(await read(), physical);
  await page.click('#genesis-exit');
  await page.waitForSelector('#kilo-result');
  await fits(['kilo-result', 'kilo-steps', 'kilo-card']);
  await page.click('#kilo-minute');
  await page.waitForFunction(() =>
    document.querySelector('#kilo-phase').textContent.includes('15 min'),
  );
  assert.equal((await read()).effects.fronts[0].stage, 1);
  await page.click('#kilo-day');
  await page.waitForFunction(() =>
    document.querySelector('#kilo-phase').textContent.includes('1,01 d'),
  );
  assert.match(await page.textContent('#kilo-title'), /azul/);
  await page.click('#kilo-week');
  await page.waitForFunction(() =>
    document.querySelector('#kilo-title').textContent.includes('vermelho'),
  );
  const after = await read();
  assert.equal(after.effects.fronts[0].stage, 3);
  assert(after.effects.kilonova_j_m2 > 0 && after.effects.matter_j_m2 > 0);
  await page.click('#kilo-replay');
  await page.waitForSelector('#genesis[data-stellar="true"]');
  await page.waitForFunction(() =>
    document.querySelector('#genesis-phase').textContent.includes('espiral'),
  );
  await page.click('#genesis-replay');
  await page.waitForFunction(() =>
    document.querySelector('#genesis-replay').textContent.includes('Rever quilonova'),
  );
  await page.click('#genesis-exit');
  assert.deepEqual(await read(), after);
  await page.click('#kilo-worlds');
  await page.waitForSelector('#stellar-arrivals');
  assert.match(await page.textContent('#stellar-report'), /Quilonova/);
  assert.match(await page.textContent('#stellar-arrival-title'), /quilonova/);
  await page.locator('#stellar-arrivals').evaluate((field) => {
    field.open = true;
  });
  await fits(['stellar-arrivals', 'stellar-energy']);
  assert.equal(await page.locator('#stellar-fronts tr').first().locator('td').count(), 4);
  await page.click('#stellar-history-tab');
  assert.match(await page.textContent('#stellar-events'), /Fusão de estrelas de nêutrons/);
  await page.click('#stellar-climate-tab');
  assert.match(await page.textContent('#stellar-contributions'), /Quilonova/);
  await page.click('#stellar-energy > summary');
  await page.click('#stellar-settings > summary');
  await undo();

  await open();
  await page.fill('#kilo-primary', '1.1');
  await page.fill('#kilo-secondary', '1.2');
  assert.match(await page.textContent('#kilo-title'), /Estrela de nêutrons · 2,25 M☉/);
  await page.click('#kilo-normal');
  await page.waitForSelector('#nova-player');
  if (!reduced) await page.click('#nova-skip');
  await page.waitForFunction(() =>
    document.querySelector('#nova-status').textContent.includes('Quilonova'),
  );
  assert.equal((await read()).report.kind, 'neutron_star');
  await page.click('#nova-back');
  await page.waitForSelector('#kilo-result');
  await undo();
  await prototype.evaluate((panel) => {
    panel.hidden = true;
  });
}

module.exports = { checkKilonova };
