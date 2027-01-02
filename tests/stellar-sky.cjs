const assert = require('node:assert/strict');
const { stellarSystem } = require('../src/domain/stars/stellar-pair.js');
const { planetaryViews, companionDirection } = require('../src/ui/app/stellar-views.js');
const { viewMatrix } = require('../src/rendering/planets/coordinates.js');
const { skyMarkers, skyProjection } = require('../src/rendering/planets/stellar-sky.js');

function star(index, position) {
  return {
    id: index ? 'stellar-companion-' + index : 'sun',
    kind: 'star',
    binary_companion: index > 0,
    position,
    velocity: [0, 0, 0],
    radius: 600000,
    mass: 1,
  };
}
const first = star(0, [-1, -10000, 0]);
const second = star(1, [1, -10000, 0]);
const third = star(2, [0, 0, 0]);
const outer = { kind: 'planet', position: [0, 0.3, 0] };
const inner = { kind: 'planet', position: [-1, -10000, 0.07] };
const circumbinary = { kind: 'planet', position: [0, -10000, 9] };
const bodies = [second, third, first, inner, outer, circumbinary];
const group = stellarSystem(bodies);
const views = planetaryViews(group, bodies);
assert.equal(views.size, 2);
assert.deepEqual(views.get(first.id).planets, [inner]);
assert.deepEqual(views.get(third.id).planets, [outer]);
assert(views.get(third.id).distance > views.get(first.id).distance);
assert.deepEqual(companionDirection(group, third), [0, -20000, 0]);
const pair = stellarSystem([first, second, inner]);
assert.equal(planetaryViews(pair, [inner]).get(first.id).host, first);
assert.deepEqual(companionDirection(pair, first), [2, 0, 0]);

function sky(realScale, yaw = 0) {
  return skyMarkers(
    group.stars,
    third,
    (_, direction) => skyProjection(direction, viewMatrix(yaw, 0), 400, 300, 800),
    1,
    realScale,
  );
}
const positions = JSON.stringify(bodies);
const exact = sky(true);
const visible = sky(false);
assert.equal(sky(true, Math.PI).length, 0);
assert.equal(visible.length, 2);
assert.equal(visible[0].x + visible[1].x, 800);
assert(Math.abs(exact[1].x - exact[0].x - 0.16) < 1e-9);
assert(visible[1].x - visible[0].x > 10);
assert.equal(JSON.stringify(bodies), positions);
first.position = [0, -10000, -1];
second.position = [0, -10000, 1];
const moved = sky(false);
assert.equal(moved[0].x, moved[1].x);
assert(moved[0].y > moved[1].y);
second.position = [0, -20000, 2];
const far = sky(true).find((m) => m.star === second);
assert(Math.abs(far.flux / exact[1].flux - 0.25) < 1e-12);
console.log(
  'Céu estelar OK · hospedeiras dinâmicas, movimento, distância, orientação e escala real.',
);
