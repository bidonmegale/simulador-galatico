/* global document */
const assert = require('node:assert/strict');
const earth = (state) => state.bodies.find((body) => body.name === 'Terra');
const panel = '#stellar-energy > summary';

async function showReadings(page) {
  await page.click(panel);
  await page.waitForSelector('#stellar-contributions tr');
  assert.equal(await page.textContent('#stellar-world option:checked'), 'Terra');
}

async function checkThermalPreview(page, snapshot) {
  const original = await snapshot();
  await page.fill('#stellar-temperature', '6500');
  await showReadings(page);
  assert.equal(await page.textContent('#stellar-flux-column'), 'Previsão');
  assert.equal(await page.textContent('#stellar-trend'), 'Vai aquecer');
  assert(await page.locator('#stellar-steps').isHidden());
  const current = await page.textContent('#stellar-current');
  await page.fill('#stellar-radius', '250');
  assert.match(await page.textContent('#stellar-energy-note'), /absorverá/);
  assert(await page.locator('#stellar-thermal').isHidden());
  assert.deepEqual(await snapshot(), original);
  await page.fill('#stellar-radius', '1');
  await page.click('#stellar-apply');
  await page.waitForSelector('#stellar-day');
  assert.equal(await page.textContent('#stellar-current'), current);
  await page.click('#stellar-day');
  await page.waitForFunction(() =>
    document.querySelector('#stellar-change').textContent.includes('em 1 dia'),
  );
  assert.equal(await page.textContent('#stellar-trend'), 'Aquecendo');
  assert(
    earth(await snapshot()).environment.temperature_k > earth(original).environment.temperature_k,
  );
  assert.match(await page.textContent('#stellar-contributions td:last-child'), /[1-9]/);
  const day = await snapshot();
  await page.fill('#game-years', '1');
  await page.click('#game-evolve-submit');
  await page.waitForFunction(() =>
    document.querySelector('#stellar-change').textContent.includes('em 366,25 dias'),
  );
  const year = await snapshot();
  assert(year.paused);
  assert(Math.abs(year.time - day.time - 365.25) < 1e-8);
  assert(earth(year).environment.temperature_k > earth(day).environment.temperature_k);
  assert(await page.locator('#stellar-curve').isVisible());
  await page.fill('#stellar-radius', '-1');
  assert(await page.locator('#stellar-steps').isHidden());
  assert(await page.locator('#stellar-apply').isDisabled());
  assert.equal(await page.textContent('#stellar-flux-column'), 'Agora');
  assert.match(await page.textContent('#stellar-energy-note'), /Corrija/);
  assert.deepEqual(await snapshot(), year);
  await page.selectOption('#stellar-kind', 'black_hole');
  await page.click('#stellar-apply');
  await page.waitForSelector('#stellar-contributions tr:nth-child(3)');
  const rows = page.locator('#stellar-contributions tr');
  assert.deepEqual(await rows.first().locator('td').allTextContents(), [
    'Sol · Buraco negro',
    '0',
    '0',
  ]);
  assert.equal(await rows.nth(1).locator('td').first().textContent(), 'Fontes anteriores');
  assert.equal(await rows.nth(2).locator('td').first().textContent(), 'Total');
  assert.equal(await page.textContent('#stellar-trend'), 'Resfriando');
  const switched = earth(await snapshot()).environment;
  assert.equal(switched.temperature_k, earth(year).environment.temperature_k);
  assert.equal(
    switched.stellar_exposure.past_j_m2,
    earth(year).environment.stellar_exposure.sources[0].energy_j_m2,
  );
  await page.click(panel);
  await page.click('#stellar-undo');
  assert.equal(
    earth(await snapshot()).environment.temperature_k,
    earth(original).environment.temperature_k,
  );
}

async function checkCooling(page, snapshot) {
  const original = await snapshot();
  await showReadings(page);
  assert.equal(await page.textContent('#stellar-absorbed'), '0 W/m²');
  assert.equal(await page.textContent('#stellar-contributions td:last-child'), '0');
  assert.equal(await page.textContent('#stellar-trend'), 'Resfriando');
  await page.click('#stellar-month');
  await page.waitForFunction(() =>
    document.querySelector('#stellar-change').textContent.includes('em 30 dias'),
  );
  const after = await snapshot();
  assert(after.paused && after.speed === original.speed);
  assert(Math.abs(after.time - original.time - 30) < 1e-8);
  assert(earth(after).environment.temperature_k < earth(original).environment.temperature_k);
  assert.match(await page.getAttribute('#stellar-curve', 'aria-label'), /30 dias/);
  assert(await page.locator('#stellar-curve').isVisible());
  const curve = await page.getAttribute('#stellar-line', 'd');
  assert(!/NaN|Infinity/.test(curve) && curve.split('L').length > 25);
  await page.selectOption('#stellar-world', { label: 'Lua · Terra' });
  assert.notEqual(await page.getAttribute('#stellar-line', 'd'), curve);
  await page.selectOption('#stellar-world', { label: 'Júpiter' });
  assert.equal(await page.textContent('#stellar-internal'), '5,4 W/m²');
  assert(
    await page
      .locator('#stellar-energy, #stellar-workspace, .lab-interactions')
      .evaluateAll((panels) =>
        panels.every((element) => element.scrollWidth <= element.clientWidth),
      ),
  );
  assert.deepEqual(await snapshot(), after);
  await page.click(panel);
  return curve;
}

async function checkRestoredCurve(page, curve) {
  await showReadings(page);
  assert.equal(await page.getAttribute('#stellar-line', 'd'), curve);
  assert.equal(await page.textContent('#stellar-trend'), 'Resfriando');
  await page.click(panel);
}

module.exports = { checkThermalPreview, checkCooling, checkRestoredCurve };
