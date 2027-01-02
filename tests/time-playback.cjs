const assert = require('node:assert/strict'),
  vm = require('node:vm'),
  fs = require('node:fs');
const context = { window: {} };
vm.createContext(context);
vm.runInContext(fs.readFileSync('static/time-playback.js', 'utf8'), context);
const clone = (x) => JSON.parse(JSON.stringify(x)),
  Playback = context.window.OrbitaTimePlayback;
const from = {
  time: 0,
  bodies: [
    { id: 'sun', position: [0, 0, 0], velocity: [0, 0, 0] },
    {
      id: 'earth',
      position: [1, 0, 0],
      velocity: [0, 1, 0],
      radius: 1,
      mass: 1,
      environment: {
        temperature_k: 300,
        water_liters: 100,
        civilization: { population: 100, history: [{ years: 0, population: 100 }] },
      },
    },
    { id: 'moon', parent: 'earth', position: [1.1, 0, 0], velocity: [0, 2, 0] },
  ],
};
const to = clone(from);
to.time = 100000 * 365.25;
to.bodies[1].position = [-1, 0, 0];
to.bodies[2].position = [-1.1, 0, 0];
to.bodies[1].environment.temperature_k = 600;
to.bodies[1].environment.civilization.population = 10000;
const originals = JSON.stringify([from, to]),
  playback = new Playback(from, 100000, 30, () => ({ period: 0.99726968 }));
playback.begin(to, 1000, 30000);
let previous = 0,
  lastSpin = null,
  changing = 0;
for (let frame = 0; frame <= 1800; frame++) {
  const displayed = playback.sample(1000 + (frame * 1000) / 60),
    earth = displayed.bodies[1],
    moon = displayed.bodies[2];
  assert(
    Math.abs(Math.hypot(...earth.position) - 1) < 1e-10,
    'A planet must follow an arc instead of passing through its star.',
  );
  assert(
    Math.abs(Math.hypot(...moon.position.map((x, k) => x - earth.position[k])) - 0.1) < 1e-10,
    'The moon must follow its moving parent.',
  );
  assert(displayed.time >= previous);
  if (displayed.time > previous) changing++;
  previous = displayed.time;
  assert(earth.environment.temperature_k >= 300 && earth.environment.temperature_k <= 600);
  const spin = playback.rotation.get('earth');
  if (lastSpin !== null)
    assert(
      Math.abs(spin - lastSpin) / 0.99726968 < 0.004,
      'Rotation must advance a small amount per frame even across 100,000 years.',
    );
  lastSpin = spin;
}
assert.equal(
  changing,
  1800,
  'The timeline must update at screen frame rate, not only at calculation checkpoints.',
);
assert(
  Math.abs((lastSpin - to.time) / 0.99726968 - Math.round((lastSpin - to.time) / 0.99726968)) <
    1e-8,
  'Final visual orientation must match the calculated orientation.',
);
assert.equal(playback.display.bodies[1].environment.civilization.population, 10000);
assert.equal(
  JSON.stringify([from, to]),
  originals,
  'Display interpolation must not modify physical snapshots.',
);
assert.equal(playback.finish(), to);
console.log(
  'Continuous playback OK: 1,800 distinct frames, smooth bounded spin, exact final phase, orbital arcs, parent tracking, climate/population interpolation and immutable physics.',
);
vm.runInContext(fs.readFileSync('static/local-engine.js', 'utf8'), context);
const year = 365.25,
  mu = 0.0002959122082855911,
  radius = Math.cbrt(mu * (year / (2 * Math.PI)) ** 2);
const solar = {
  time: 0,
  bodies: [
    { id: 'sun', mass: 1, position: [0, 0, 0], velocity: [0, 0, 0] },
    {
      id: 'earth',
      mass: 0,
      position: [radius, 0, 0],
      velocity: [0, (2 * Math.PI * radius) / year, 0],
    },
  ],
};
const millennium = clone(solar);
millennium.time = 1000 * year;
const film = new Playback(solar, 1000, 30, () => ({ period: 1 }));
film.begin(millennium, 0, 30000);
let angle = 0,
  total = 0;
for (let i = 1; i <= 4000; i++) {
  const [x, y] = film.sample(i * 7.5).bodies[1].position;
  const next = Math.atan2(y, x),
    delta = next - angle;
  total += Math.atan2(Math.sin(delta), Math.cos(delta));
  angle = next;
}
assert(Math.abs(total / (2 * Math.PI) - 1000) < 1e-7);

// A direção da corrente depende da velocidade relativa no quadro exibido.
const pair = require('../data/terra-buraco-negro.json');
const { sceneFlows } = require('../src/ui/app/feeding-scene.js');
const { streamOrbit } = require('../src/domain/stars/stream-orbit.js');
const end = clone(pair);
end.time = (2 * Math.PI * 0.04) / (pair.bodies[1].velocity[1] - pair.bodies[0].velocity[1]);
const orbitFilm = new Playback(pair, end.time / year, 1, () => ({ period: 1 }));
orbitFilm.begin(end, 0, 1000);
for (let i = 0; i <= 32; i++) {
  const frame = orbitFilm.sample((i * 1000) / 32);
  const [flow] = sceneFlows(frame);
  const [a, b] = streamOrbit(flow);
  const [x, y] = flow.hole.position;
  assert((a.position[0] - x) * (b.position[1] - y) > (a.position[1] - y) * (b.position[0] - x));
  assert(streamOrbit(flow).at(-1).radius < 0.1);
}
