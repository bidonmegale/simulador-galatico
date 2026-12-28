const assert = require('node:assert/strict');
const { skyProfile } = require('../src/rendering/planets/sky-regions.js');
const { drawStarfield, drawBackdrop } = require('../src/rendering/planets/sky.js');
const { makeCatalog } = require('../src/rendering/galaxy/catalog.js');
const catalog = makeCatalog(require('../data/star_catalog.json'));
const hosts = {};
for (const [name, region] of Object.entries({
  Sol: 'local',
  'KMT-2017-BLG-2331L': 'center',
  'CoRoT-31': 'outer',
  'V1400 Centauri': 'young',
  'Proxima Centauri': 'nebula',
  'TRAPPIST-1': 'disk',
})) {
  const star = catalog.find((entry) => entry.name === name);
  assert(star?.explorable, name);
  assert.equal(skyProfile(star).region, region);
  assert.deepEqual(skyProfile(star), skyProfile(structuredClone(star)));
  hosts[region] = star;
}
assert.deepEqual(skyProfile(null), skyProfile(hosts.local));

const original = globalThis.OffscreenCanvas;
const images = [];
const points = [];
const noop = () => {};
const screen = {
  save: noop,
  restore: noop,
  translate: noop,
  rotate: noop,
  scale: noop,
  createRadialGradient: () => ({ addColorStop: noop }),
  beginPath: noop,
  moveTo: noop,
  lineTo: noop,
  stroke: noop,
  fill: noop,
  fillRect: noop,
  arc(x, y, radius) {
    points.push({ x, y, radius });
  },
  drawImage(...args) {
    images.push(args);
  },
};
try {
  globalThis.OffscreenCanvas = class {
    getContext() {
      return {
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: (image) => {
          this.pixels = image.data;
        },
        fillRect: noop,
      };
    }
  };
  drawStarfield(screen, 1000, 600, 0, 0, 0.32, false);
  assert.equal(images.length, 0, 'Mapa galáctico sem nuvens regionais');
  points.length = 0;
  const draw = (host, yaw = 0) => drawStarfield(screen, 1000, 600, yaw, 0, 1, true, host);
  draw(hosts.nebula);
  const [cloud, x] = images.pop();
  const far = points[0];
  points.length = 0;
  draw(hosts.nebula, Math.PI / 2);
  const [sameCloud, shiftedX] = images.pop();
  assert.equal(cloud, sameCloud);
  const shift = (points[0].x - far.x + 1000) % 1000;
  assert(shift > 0 && shift < shiftedX - x, 'Estrelas distantes se movem menos que o gás');
  drawBackdrop(screen, 390, 844, hosts.nebula);
  assert.equal(images.pop()[0], cloud, 'Observatório reaproveita a textura do sistema');
  draw(hosts.center);
  assert.notDeepEqual(images.pop()[0].pixels, cloud.pixels);
  draw(hosts.young);
  images.pop();
  draw(hosts.nebula);
  const [rebuilt] = images.pop();
  assert.notEqual(rebuilt, cloud, 'Cache limitado a duas texturas');
  assert.deepEqual(rebuilt.pixels, cloud.pixels, 'A mesma visita reproduz as nuvens');
  draw(hosts.outer);
  assert(images.length > 1 && images.every(([sprite]) => sprite === images[0][0]));
} finally {
  if (original === undefined) delete globalThis.OffscreenCanvas;
  else globalThis.OffscreenCanvas = original;
}
console.log('Céu regional OK — catálogo, paralaxe, cache e Observatório.');
