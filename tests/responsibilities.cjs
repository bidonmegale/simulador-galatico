const assert = require('node:assert/strict');
const { GalaxyRenderer } = require('../src/rendering/galaxy/galaxy-renderer.js');

// Coordenadas em parsecs. A distância focal vale 1,16 vezes a menor dimensão.
const view = Object.create(GalaxyRenderer.prototype);
view.blackHole = GalaxyRenderer.CENTRAL_BLACK_HOLE;
view.camera = { center: [1, 2, 3], distance: 100, yaw: 0, pitch: 0, frameRotation: 0 };
function checkProjection(point, width, height, expected) {
  const actual = view.project(point, width, height);
  for (const [key, value] of Object.entries(expected))
    assert(Math.abs(actual[key] - value) < 1e-9, key + ' = ' + actual[key] + ', esperado ' + value);
}
checkProjection([11, 2, 8], 1000, 500, { x: 638, y: 191, depth: 100, scale: 5.8 });
assert.equal(view.project([1, 101.5, 3], 1000, 500), null);
view.camera.distance = 50;
view.camera.yaw = Math.PI / 2;
checkProjection([11, 12, 3], 400, 800, { x: 96, y: 352, depth: 40, scale: 11.6 });
view.camera.pitch = Math.PI / 2;
view.camera.frameRotation = -Math.PI / 2;
view.selected = view.blackHole.id;
checkProjection([1, 12, 13], 400, 800, { x: 212, y: 388, depth: 40 });
checkProjection([1, 2, 3], 760, 800, { x: 440.8, y: 352 });

const { pickBody, pickGalaxyObject, canChooseDestination } = require('../src/ui/app/selection.js');
const { bodyLabel } = require('../src/ui/app/body-labels.js');
const { indexCatalog, searchCatalog } = require('../src/ui/app/galaxy-catalog.js');
const { drawGalaxyLabels } = require('../src/rendering/galaxy/labels.js');
const { drawBlackHole } = require('../src/rendering/galaxy/black-hole.js');
const { drawStellarGlow } = require('../src/rendering/galaxy/stellar-glow.js');
const { clipTime, playbackRate } = require('../src/ui/genesis/timing.js');
const { createSimulation } = require('../src/application/simulation.js');
const { collisions } = require('../src/domain/collisions/collisions.js');
const { G } = require('../src/core/physics/units.js');

const { isBodyVisible } = require('../src/ui/app/body-visibility.js');
const newborn = { id: 'moon', parent: 'earth', impact_origin: {} };
const diskClips = new Map([['earth', { moon: newborn }]]);
assert.equal(isBodyVisible(newborn, null, [], diskClips, 1), false);
assert.equal(isBodyVisible(newborn, 'moon', [], diskClips, 1), true);

const small = { id: 'moon', catalog: true, name: 'Lua pequena', radius: 40 };
assert.equal(bodyLabel(small, null), null);
assert.equal(bodyLabel(small, 'moon'), small.name);
assert.equal(bodyLabel({ ...small, radius: 100 }, null), small.name);
const hits = [
  { id: 'near', x: 500, y: 300, r: 15, priority: 1, depth: 10 },
  { id: 'far', x: 500, y: 300, r: 15, priority: 1, depth: 100 },
];
assert.equal(pickBody(hits, 500, 300).id, 'far');
assert.equal(pickGalaxyObject(hits, 500, 300).id, 'near');
assert.equal(pickBody(hits, 515, 300), undefined);
const star = {
  id: 'alpha',
  name: 'Rigil Kentaurus',
  aliases: ['Alfa Centauri A'],
  explorable: true,
};
const entries = indexCatalog([star, { id: 'sun', name: 'Sol' }], view.blackHole, () => null);
assert.equal(searchCatalog(entries, ' ÁLFA ', 9).rows[0].star, star);
assert.equal(searchCatalog(entries, '', 0).rows[0].star.id, 'sun');
const systems = {
  mixed: {
    planets: [
      { name: 'Mundo', mass_earth: 1 },
      { name: 'Gigante', mass_earth: 80 },
    ],
  },
  small: { planets: [{ name: 'Pequeno', radius_earth: 1 }] },
};
const catalog = indexCatalog(
  [
    { id: 'mixed', name: 'Par', spectral_class: 'M' },
    { id: 'small', name: 'Único', spectral_class: 'M' },
    star,
  ],
  view.blackHole,
  (id) => systems[id],
);
const filteredIds = (filters, query = '') =>
  searchCatalog(catalog, query, 3, filters).rows.map((entry) => entry.star.id);
assert.deepEqual(filteredIds({ spectrum: 'M', count: '2+', type: 'both' }, 'mundo'), ['mixed']);
assert.deepEqual(filteredIds({ count: '1', type: 'rock' }), ['small']);
assert.deepEqual(filteredIds({ type: 'gas' }), ['mixed']);
assert.deepEqual(filteredIds({ type: 'rock' }), ['mixed', 'small']);
assert.deepEqual(filteredIds({ spectrum: 'unknown' }), ['alpha']);
assert.deepEqual(filteredIds({ count: '0' }), ['alpha']);
assert.deepEqual(filteredIds({ count: '0', type: 'gas' }), []);
assert(!canChooseDestination('destination', 'sun', null, null));
assert(canChooseDestination('destination', 'sun', star.id, null));

const calls = [];
const context = new Proxy(
  {},
  {
    get: (target, key) =>
      target[key] ??
      ((...args) => {
        calls.push([key, ...args]);
        if (key === 'createRadialGradient' || key === 'createLinearGradient')
          return { addColorStop() {} };
      }),
  },
);
const markers = drawGalaxyLabels(context, {
  width: 1200,
  height: 800,
  labels: true,
  distance: 1000,
  visible: [{ star, p: hits[0] }],
  hits,
});
assert.equal(markers[0].id, star.id);
assert.equal(pickGalaxyObject(hits, 516, 300).id, star.id);
assert(calls.some(([key, text]) => key === 'fillText' && text.includes(star.name)));
view.overview(true);
view.selected = null;
assert.equal(drawBlackHole(view, context, 1000, 700, 0).id, view.blackHole.id);
view.stellarGlowSprite = () => ({});
drawStellarGlow(view, context, 1000, 700, 0, 1);
assert(calls.some(([key]) => key === 'drawImage'));
assert.equal(context.globalAlpha, 1);

const clip = {
  frames: [
    { seconds: 0, time: 5 },
    { seconds: 2, time: 8 },
  ],
};
assert.equal(clipTime(clip, 0.5), 5.75);
assert.equal(clipTime(clip, 3), 8);
assert.equal(playbackRate({ rate: 1 }, clip, {}), 0);

function simulation(bodies, lab) {
  const Simulation = createSimulation({
    initialState: () => ({ time: 0, bodies, revision: 0 }),
    interstellar: { fresh: () => ({}) },
    nowMilliseconds: () => 0,
    collisions,
    lab,
  });
  return new Simulation();
}
function body(id, mass, x, y, vx, vy) {
  return {
    id,
    name: id,
    kind: 'star',
    mass,
    radius: 1000,
    position: [x, y, 0],
    velocity: [vx, vy, 0],
  };
}
// Two independent head-on contacts in one step, listed in reverse chronological order.
const history = [];
const encounter = simulation(
  [
    body('late', 2e-12, 0, 1, 0, 0),
    body('b', 1e-12, -0.0002, 1, 1, 0),
    body('early', 2e-12, 0, 0, 0, 0),
    body('a', 1e-12, -0.0001, 0, 1, 0),
  ],
  {
    advance(state) {
      history.push(['advance', state.time]);
    },
    impact(host, event, state) {
      history.push([host.id, state.time]);
    },
  },
);
encounter.advance(0.0003);
const events = encounter.state.events;
assert.deepEqual(
  events.map((e) => e.survivor),
  ['early', 'late'],
);
assert(events[0].time < events[1].time);
assert.deepEqual(history, [
  ['advance', events[0].time],
  ['early', events[0].time],
  ['advance', events[1].time],
  ['late', events[1].time],
  ['advance', 0.0003],
]);

// A massless tracer at 1 AU should complete a quarter turn in both modes.
const quarterDays = Math.PI / (2 * Math.sqrt(G));
for (const mode of ['advance', 'jumpOrbits']) {
  const orbit = simulation([body('sun', 1, 0, 0, 0, 0), body('tracer', 0, 1, 0, 0, Math.sqrt(G))]);
  if (mode === 'advance') orbit.advance(quarterDays);
  else orbit.jumpOrbits(quarterDays, []);
  const [x, y] = orbit.state.bodies[1].position;
  assert(Math.hypot(x, y - 1) < 1e-5, mode + ' quarter orbit');
}
console.log('Projection, selection, labels, replay, contact order and orbital evolution OK.');
