/* global document, window */
const assert = require('node:assert/strict');

const effects = (state, name) =>
  state.bodies.find((body) => body.name === name).environment.stellar_effects;
const event = (type) => '#stellar-events [data-event="' + type + '"]';
const focus = () => window.testApp.stateGroups.sceneState.stellarPreview.world;

// Medir o desenho do anel isoladamente. A mesma câmera e os mesmos
// recortes funcionam nos dois modos, sem texto ou estrelas de fundo.
function sampleRings() {
  const { stateGroups, resources } = window.testApp;
  const state = stateGroups.simulationSession.snapshot;
  const planet = state.bodies.find((body) => body.name === 'Saturno');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 320;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const stellar = planet.environment.stellar_effects;
  function count(effects) {
    const body = { ...planet, environment: { ...planet.environment, stellar_effects: effects } };
    ctx.clearRect(0, 0, 320, 320);
    resources.planetRenderer.draw(ctx, body, 160, 160, 58, {
      yaw: 0.62,
      pitch: 0.9,
      time: state.time,
      now: 0,
      comparison: true,
    });
    const data = ctx.getImageData(0, 0, 320, 320).data;
    let pixels = 0;
    for (let y = 0; y < 320; y++)
      for (let x = 0; x < 320; x++)
        if ((x - 160) ** 2 + (y - 160) ** 2 > 73 ** 2 && data[4 * (x + 320 * y) + 3] > 10) pixels++;
    return pixels;
  }
  const bare = { ...stellar, fragments: [] };
  return [count(bare), count(stellar), count({ ...bare, rings_dispersed: false })];
}

async function checkArrivals(page, snapshot, ready) {
  await page.click('#stellar-follow');
  await page.selectOption('#stellar-world', { label: 'Terra' });
  await page.waitForSelector('#stellar-world-report');
  const start = await snapshot();
  const earth = start.bodies.find((body) => body.name === 'Terra');
  assert.equal((await page.evaluate(focus)).id, earth.id);
  assert.match(await page.textContent('#stellar-orbit-state'), /Mundo errante/);
  assert.equal(effects(start, 'Terra').fronts[0].stage, 0);
  await page.click('#stellar-arrivals > summary');
  assert.deepEqual(await page.locator('#stellar-fronts tr td:first-child').allTextContents(), [
    'Mercúrio',
    'Vênus',
    'Terra',
    'Marte',
    'Júpiter',
    'Saturno',
    'Urano',
    'Netuno',
  ]);
  assert.equal(await page.locator('#stellar-fronts td[data-arrived]').count(), 0);
  const initial = await page.evaluate(focus);
  if (ready) {
    await page.mouse.move(700, 320);
    await page.mouse.wheel(0, -100);
    await page.mouse.down();
    await page.mouse.move(770, 345);
    await page.mouse.up();
    const camera = await page.evaluate(focus);
    assert(camera.zoom > initial.zoom);
    assert.notEqual(camera.yaw, initial.yaw);
  }
  assert.deepEqual(await snapshot(), start);
  await page.click('#stellar-quarter-hour');
  await page.waitForFunction(
    () => document.querySelectorAll('#stellar-fronts td[data-arrived]').length === 4,
  );
  assert.equal(await page.locator('#stellar-fronts td:last-child[data-arrived]').count(), 0);
  const light = await snapshot();
  assert(Math.abs((light.time - start.time) * 1440 - 15) < 1e-6);
  assert.equal(effects(light, 'Terra').fronts[0].stage, 1);
  assert.match(await page.textContent('#stellar-surface-state'), /magma/);
  assert.match(await page.textContent('#stellar-life'), /extinta/);
  assert.match(await page.textContent('#stellar-water-key'), /Vapor 100%/);
  assert(await page.locator('#stellar-limits').isVisible());
  await page.click('#stellar-arrivals > summary');
  await page.click('#stellar-history-tab');
  await page.click(event('radiation') + ' summary');
  assert.match(await page.innerText(event('radiation')), /Temperatura[\s\S]*→[\s\S]*J\/m²/);
  assert.equal(await page.locator(event('matter')).count(), 0);

  if (ready) {
    // Salvar entre as duas chegadas, reiniciar o navegador e carregar o JSON real.
    const saving = page.waitForEvent('download');
    await page.locator('#save').dispatchEvent('click');
    const file = await (await saving).path();
    await page.reload();
    await ready();
    await page.locator('#file').setInputFiles(file);
    await page.click('#explore-close');
    await page.click('#stellar-tab');
    await page.click('#stellar-follow');
    await page.click('#stellar-history-tab');
    assert.deepEqual(effects(await snapshot(), 'Terra'), effects(light, 'Terra'));
    await page.click(event('radiation') + ' summary');
  }
  await page.click('#stellar-day');
  await page.waitForSelector(event('matter'));
  const firstDay = await snapshot();
  assert.equal(effects(firstDay, 'Terra').fronts[0].stage, 2);
  assert.equal(effects(firstDay, 'Saturno').fronts[0].stage, 1);
  assert.equal(await page.locator(event('radiation')).count(), 1);
  assert(await page.locator(event('radiation') + ' details').evaluate((e) => e.open));
  assert(!firstDay.bodies.some((body) => body.name === 'Lua'));
  await page.selectOption('#stellar-history-world', { label: 'Lua · fragmentada' });
  await page.click(event('fragmentation') + ' summary');
  assert.match(await page.innerText(event('fragmentation')), /Massa da lua[\s\S]*→ 0 kg/);
  await page.click('#stellar-month');
  await page.waitForFunction(() => window.testApp.stateGroups.simulationSession.snapshot.time > 30);
  await page.selectOption('#stellar-world', { label: 'Saturno' });
  await page.waitForSelector(event('rings'));
  assert.match(await page.textContent('#stellar-belt'), /Anéis dispersos.*Cinturão/);
  const [bare, belt, rings] = await page.evaluate(sampleRings);
  assert(bare < 10 && belt > 50 && rings > 2000, JSON.stringify({ bare, belt, rings }));
  assert(
    await page
      .locator('#stellar-energy,#stellar-history,.lab-interactions')
      .evaluateAll((panels) => panels.every((panel) => panel.scrollWidth <= panel.clientWidth)),
  );
  const after = await snapshot();
  assert(after.paused && after.speed === start.speed);
  await page.selectOption('#stellar-world', { label: 'Terra' });
  await page.click('#stellar-climate-tab');
  assert.deepEqual(await snapshot(), after);
  await page.click('#stellar-energy > summary');
  await page.click('#stellar-settings > summary');
}

module.exports = { checkArrivals };
