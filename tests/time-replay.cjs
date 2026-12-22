const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const env = { window: {}, performance: { now: () => 0 } };
vm.createContext(env);
for (const name of [
  'initial-state',
  'lab-profiles',
  'lab',
  'collisions',
  'local-engine',
  'time-worker-source',
])
  vm.runInContext(fs.readFileSync(`static/${name}.js`, 'utf8'), env);
const Simulation = env.window.OrbitaLocalSimulation,
  plain = (x) => JSON.parse(JSON.stringify(x));
module.exports = (async () => {
  for (const lab of [false, true]) {
    const direct = new Simulation(),
      replay = new Simulation();
    direct.state.paused = true;
    direct.state.speed = 2;
    const snapshot = plain(direct.state);
    replay.load(snapshot);
    direct.load(snapshot);
    const path = lab ? 'lab-action' : 'time-jump',
      data = {
        years: 100000,
        ...(lab
          ? { target: snapshot.bodies.find((b) => b.name === 'Terra').id, action: 'game_evolve' }
          : {}),
      };
    const expected = direct.request(path, data),
      frames = [];
    const actual = await replay.replayYears(path, data, async (frame) => {
      frames.push({ time: frame.state.time, percent: frame.progress.percent });
      assert.equal(frame.state.paused, true);
      assert.equal(frame.state.speed, 2);
    });
    assert.equal(frames.length, 100);
    assert.equal(frames[0].time, 1000 * 365.25);
    assert.equal(frames.at(-1).time, 100000 * 365.25);
    for (let i = 1; i < frames.length; i++) assert(frames[i].time > frames[i - 1].time);
    const normalize = (state) => {
      state = plain(state);
      for (const b of state.bodies) for (const e of b.environment?.experiments || []) delete e.id;
      return state;
    };
    assert.deepEqual(
      normalize(actual),
      normalize(expected),
      'Playback must produce the same worlds, orbits, history and report as direct advance.',
    );
    replay.load(snapshot);
    assert.equal(replay.state.time, snapshot.time);
    assert.equal(
      replay.state.bodies.find((b) => b.name === 'Terra').environment.civilization.years,
      0,
    );
  }
  const invalid = new Simulation();
  await assert.rejects(invalid.replayYears('time-jump', { years: 0 }, () => {}));
  // The worker must stop after a single frame until the viewer acknowledges it.
  const messages = [],
    worker = { performance: { now: () => 0 }, postMessage: (m) => messages.push(m) };
  worker.self = worker;
  vm.createContext(worker);
  vm.runInContext(env.window.ORBITA_TIME_WORKER, worker);
  const initial = new Simulation().state;
  const task = worker.onmessage({
    data: { state: initial, path: 'time-jump', data: { years: 100000 }, replay: true },
  });
  assert.equal(messages.length, 1);
  assert.equal(messages[0].frame.progress.percent, 1);
  await Promise.resolve();
  assert.equal(messages.length, 1, 'No frame queue should accumulate.');
  for (let i = 1; i <= 100; i++) {
    assert.equal(messages.at(-1).frame.progress.percent, i);
    await worker.onmessage({ data: { nextFrame: true } });
  }
  await task;
  assert.equal(messages.length, 101);
  assert.equal(messages.at(-1).state.time, 100000 * 365.25);
  assert(!messages.at(-1).error);
  console.log(
    'Time replay OK: 100,000 years, direct/replay parity, intermediate worlds, report, restore, validation and bounded worker handshake.',
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
