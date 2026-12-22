const fs = require('node:fs'),
  assert = require('node:assert/strict'),
  vm = require('node:vm'),
  { decode } = require('../tools/png.cjs');
const image = decode(fs.readFileSync('static/assets/earth-clouds.png'));
assert.equal(image.width, 2048);
assert.equal(image.height, 1024);
for (let c = 0; c < 3; c++) {
  let empty = 0,
    dense = 0;
  for (let i = c; i < image.pixels.length; i += 4) {
    if (image.pixels[i] < 10) empty++;
    if (image.pixels[i] > 60) dense++;
  }
  assert(empty > image.width * image.height * 0.2);
  assert(dense > 1000);
}
const contexts = [];
const env = {
  window: {},
  document: {
    createElement() {
      const g = {
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData(image) {
          this.image = image;
        },
      };
      contexts.push(g);
      return { getContext: () => g, addEventListener() {} };
    },
  },
  performance: { now: () => 0 },
};
vm.createContext(env);
vm.runInContext(fs.readFileSync('static/planet-renderer.js', 'utf8'), env);
const R = env.window.OrbitaPlanetRenderer,
  r = new R(),
  body = { name: 'Terra', id: 'earth', radius: 6371, environment: { dry_pressure_bar: 1 } },
  target = {
    drawImage() {
      this.count = (this.count || 0) + 1;
    },
  };
r.earthPixels = { width: 1, height: 1, data: new Uint8Array([25, 70, 120, 255]) };
r.cloudPixels = { width: 1, height: 1, data: new Uint8Array([0, 0, 0, 255]) };
r.drawEarthCanvas(target, body, 0, 0, 32, { time: 0 });
const clean = contexts.at(-1).image.data.slice();
r.cloudPixels.data[1] = 255;
r.cpuEarthKey = null;
r.drawEarthCanvas(target, body, 0, 0, 32, { time: 0 });
const cloudy = contexts.at(-1).image.data.slice();
assert(
  cloudy.some((v, i) => i % 4 !== 3 && v > clean[i] + 50),
  'deep clouds obscure geography',
);
body.environment.dry_pressure_bar = 0;
r.drawEarthCanvas(target, body, 0, 0, 32, { time: 0 });
assert.deepEqual(contexts.at(-1).image.data, clean, 'vacuum removes all cloud opacity');
assert.equal(target.count, 3);
console.log(
  'Earth cloud atlas and Canvas: coverage, clear atlas, dense convection and zero atmosphere OK.',
);
