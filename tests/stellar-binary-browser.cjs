/* global document, window */
const assert = require('node:assert/strict');

async function checkMultipleStars(page, read, pair) {
  const countStars = (expected) =>
    page.waitForFunction(
      (count) =>
        window.testApp.stateGroups.simulationSession.snapshot.bodies.filter(
          (b) => b.kind === 'star',
        ).length === count,
      expected,
    );
  const create = async (name, count) => {
    await page.fill('#binary-name', name);
    await page.click('#binary-create');
    await countStars(count);
    await page.waitForSelector('#binary-live');
    assert.equal(await page.locator('#binary-flux-split span').count(), count);
    assert.equal(await page.locator('#binary-orbit option').count(), count - 1);
    assert.equal(await page.textContent('#binary-warning'), '');
  };
  await page.click('#binary-add');
  assert.match(await page.textContent('#binary-reference'), /baricentro das 2 estrelas/);
  assert.match(await page.textContent('#binary-mode'), /Prévia/);
  assert.equal(await page.locator('#binary-flux-split span').count(), 3);
  await page.fill('#binary-name', 'aurora');
  assert(await page.locator('#binary-create').isDisabled());
  assert.match(await page.textContent('#binary-warning'), /mesmo nome|esse nome/);
  await page.click('#binary-cancel');
  await page.waitForSelector('#binary-live');
  assert.deepEqual(await read(), pair);
  await page.click('#binary-add');
  await create('Celeste', 3);
  assert.match(await page.textContent('#binary-title'), /C · Celeste/);
  assert.match(await page.textContent('#binary-period'), /105,2/);
  const three = await read();
  await page.selectOption('#binary-orbit', { label: 'A + B' });
  assert.match(await page.textContent('#binary-period'), /12,004/);
  assert.equal(await page.locator('#binary-flux-split span').count(), 3);
  assert.deepEqual(await read(), three);
  await page.click('#binary-quarter');
  await page.waitForFunction(
    (start) => window.testApp.stateGroups.simulationSession.snapshot.time > start + 3,
    pair.time,
  );
  assert(Math.abs((await read()).time - pair.time - 3.00089) < 0.0001);
  await page.click('#binary-add');
  await create('Íris', 4);
  assert.equal(await page.textContent('#binary-orbit option:checked'), 'ABC + D');
  assert.match(await page.textContent('#binary-total-mass'), /3,2 M☉/);
  assert(
    await page.evaluate(() =>
      ['binary-action', 'binary-flux-split', 'binary-summary'].every((id) => {
        const element = document.getElementById(id);
        return element.scrollWidth <= element.clientWidth + 1;
      }),
    ),
  );
  const four = await read();
  assert.equal(four.paused, pair.paused);
  assert.equal(four.speed, pair.speed);
  await page.click('#binary-energy');
  await page.waitForSelector('#stellar-contributions tr:nth-child(5)');
  assert.deepEqual(await page.locator('#stellar-contributions td:first-child').allTextContents(), [
    'Sol',
    'Aurora',
    'Celeste',
    'Íris',
    'Total',
  ]);
  await page.click('#stellar-energy > summary');
  await page.click('#binary-action > summary');
  await page.click('#binary-impact');
  await page.waitForSelector('#binary-outcome');
  await countStars(3);
  assert.match(await page.textContent('#binary-result'), /Sol.*Aurora.*km\/s/);
  assert.equal(await page.locator('#binary-flux-split span').count(), 3);
  await page.click('#binary-restore');
  await countStars(4);
  assert.deepEqual(await read(), four);
}

async function checkStellarBinary(page) {
  const read = () =>
    page.evaluate(() => {
      const snapshot = window.testApp.stateGroups.simulationSession.snapshot;
      return {
        time: snapshot.time,
        speed: snapshot.speed,
        paused: snapshot.paused,
        bodies: snapshot.bodies.map(({ id, mass, position, velocity }) => [
          id,
          mass,
          position,
          velocity,
        ]),
      };
    });
  const original = await read();
  await page.click('#binary-action > summary');
  await page.waitForSelector('#binary-summary');
  await page.selectOption('#binary-profile', '2');
  assert.equal(await page.inputValue('#binary-mass'), '1');
  await page.selectOption('#binary-profile', '0');
  await page.fill('#binary-name', 'Aurora');
  await page.fill('#binary-separation', '0.001');
  assert(await page.locator('#binary-create').isDisabled());
  assert.match(await page.textContent('#binary-warning'), /superfícies/);
  await page.fill('#binary-separation', '0.12');
  assert.match(await page.textContent('#binary-mode'), /Prévia/);
  assert.match(await page.textContent('#binary-period'), /12,004/);
  assert.equal(await page.locator('#binary-world option:checked').textContent(), 'Terra');
  assert.deepEqual(await read(), original);
  await page.click('#binary-create');
  await page.waitForSelector('#binary-live');
  assert.match(await page.textContent('#binary-title'), /Sol.*Aurora/);
  assert((await read()).bodies.length === original.bodies.length + 1);
  await page.click('#binary-quarter');
  await page.waitForFunction(
    (start) => window.testApp.stateGroups.simulationSession.snapshot.time > start + 3,
    original.time,
  );
  const pair = await read();
  assert.equal(pair.paused, original.paused);
  assert.equal(pair.speed, original.speed);
  assert(Math.abs(pair.time - original.time - 3.00089) < 0.0001);
  assert(
    await page.evaluate(() =>
      ['binary-action', 'binary-summary', 'binary-radiation'].every((id) => {
        const panel = document.getElementById(id);
        return panel.scrollWidth <= panel.clientWidth + 1;
      }),
    ),
  );
  await page.click('#binary-energy');
  await page.waitForSelector('#stellar-contributions tr:nth-child(3)');
  assert.deepEqual(await page.locator('#stellar-contributions td:first-child').allTextContents(), [
    'Sol',
    'Aurora',
    'Total',
  ]);
  await page.click('#stellar-energy > summary');
  await page.click('#binary-action > summary');
  await page.click('#binary-impact');
  await page.waitForSelector('#binary-outcome');
  assert.match(await page.textContent('#binary-result'), /Aurora.*km\/s/);
  assert.equal((await read()).bodies.length, original.bodies.length);
  await page.click('#binary-restore');
  await page.waitForSelector('#binary-live');
  assert.deepEqual(await read(), pair);
  await checkMultipleStars(page, read, pair);
  await page.click('#stellar-undo');
  await page.waitForFunction(
    () => !window.testApp.stateGroups.simulationSession.snapshot.stellar_experiment,
  );
  assert.deepEqual(await read(), original);
}

module.exports = { checkStellarBinary };
