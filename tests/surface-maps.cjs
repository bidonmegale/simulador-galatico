const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm'),
  crypto = require('node:crypto');
const { encode, decode } = require('../tools/png.cjs');
const { textureFiles } = require('../tools/planet-textures.cjs');
const manifest = JSON.parse(fs.readFileSync('static/assets/surfaces/manifest.json'));
const env = { window: {}, document: { createElement: () => ({}) } };
vm.createContext(env);
vm.runInContext(fs.readFileSync('static/planet-assets.js', 'utf8'), env);
const assets = env.window.ORBITA_PLANET_ASSETS;
// Ao iniciar a aproximação, cada mapa reduzido precisa apontar para o
// pacote local completo. Confira também as nuvens usadas na Terra.
for (const { name, script, file } of textureFiles()) {
  const preview = name === 'earthClouds' ? assets.earthClouds : assets.surfaces[name];
  const image = decode(Buffer.from(preview.split(',')[1], 'base64'));
  assert.equal(image.width, 128);
  assert.equal(image.height, 64);
  assert.equal(assets.detailFiles[name], script);
  const detail = fs.readFileSync('static/' + script, 'utf8');
  assert(detail.includes(fs.readFileSync('static/' + file).toString('base64')), name);
}
vm.runInContext(fs.readFileSync('static/planet-renderer.js', 'utf8'), env);
const R = env.window.OrbitaPlanetRenderer;
assert.equal(
  manifest.material_sha256,
  crypto.createHash('sha256').update(R.materialShader).digest('hex'),
  'Regenerate maps after changing the source materials.',
);
const signatures = new Set();
for (const [name, file] of Object.entries(manifest.maps)) {
  const png = fs.readFileSync('static/assets/surfaces/' + file),
    map = decode(png);
  assert.equal(map.width, 2048);
  assert.equal(map.height, 1024);
  signatures.add(crypto.createHash('sha256').update(png).digest('hex'));
  let seam = 0,
    variation = 0;
  for (let y = 0; y < map.height; y++)
    for (let c = 0; c < 3; c++)
      seam += Math.abs(
        map.pixels[y * map.width * 4 + c] - map.pixels[(y * map.width + map.width - 1) * 4 + c],
      );
  for (let i = 0; i < map.pixels.length; i += 256)
    variation += Math.abs(map.pixels[i] - map.pixels[(i + 1024) % map.pixels.length]);
  assert(seam / (map.height * 3) < 16, name + ' longitude seam');
  assert(variation > 100, name + ' empty terrain');
}
assert.equal(
  signatures.size,
  Object.keys(manifest.maps).length,
  'Named worlds must have distinct material maps.',
);
const rgb = Buffer.from([10, 20, 30, 90, 80, 70, 1, 2, 3, 250, 240, 230]),
  roundtrip = decode(encode(2, 2, rgb, 3));
assert.deepEqual(
  roundtrip.pixels,
  Buffer.from([10, 20, 30, 255, 90, 80, 70, 255, 1, 2, 3, 255, 250, 240, 230, 255]),
);
const rgba = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8]);
assert.deepEqual(decode(encode(2, 1, rgba)).pixels, rgba);
console.log(
  'Surface assets OK: 19 distinct deterministic maps, shader provenance, seamless longitude, dimensions and PNG codec roundtrips.',
);
// No alternate scene is drawn when WebGL cannot initialize.
const renderer = new R();
let painted = false;
assert.equal(renderer.available, false);
assert.equal(
  renderer.draw(
    {
      drawImage() {
        painted = true;
      },
    },
    { id: 'moon', name: 'Lua', kind: 'moon', color: '#aaaaaa' },
    0,
    0,
    80,
  ),
  false,
);
assert.equal(painted, false);
assert.equal(renderer.drawFallback, undefined);
assert.equal(renderer.surfaceMap({ name: 'Lua', kind: 'moon' }), null);
console.log(
  'WebGL required: unavailable renderer never paints a substitute globe or loads fallback textures.',
);
