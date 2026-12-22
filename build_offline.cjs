// Bundle imports before reading any of the scripts embedded by the offline app.
const buildBrowserSources = require('./tools/browser-sources.cjs');
async function buildOffline() {
  await buildBrowserSources();
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');
  const root = __dirname;
  const staticDir = path.join(root, 'static');
  const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
  const write = (name, text) => fs.writeFileSync(path.join(staticDir, name), text);
  write(
    'star-catalog.js',
    'window.ORBITA_STAR_CATALOG = ' + JSON.stringify(JSON.parse(read('star_catalog.json'))) + ';\n',
  );
  const profiles = JSON.parse(read('lab_profiles.json')).profiles;
  const initial = JSON.parse(read('initial-state.json'));
  initial.clock_version = 2;
  const now = new Date();
  initial.epoch = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
    .toISOString()
    .replace('.000Z', 'Z');
  const model = { window: { ORBITA_LAB_PROFILES: profiles } };
  vm.createContext(model);
  vm.runInContext(read('static/lab.js'), model);
  for (const body of initial.bodies)
    if (profiles[body.name]) model.window.OrbitaLab.ensure(body, initial);
  write('initial-state.js', 'window.ORBITA_INITIAL = ' + JSON.stringify(initial) + ';\n');
  // The physics workers need the same land/ocean pixels as the globe, without a canvas.
  const earthImage = fs.readFileSync(path.join(staticDir, 'assets/earth-geography.png'));
  const { width, height, pixels } = require('./tools/png.cjs').decode(earthImage);
  const waterBits = Buffer.alloc(Math.ceil((width * height) / 8));
  for (let i = 0; i < width * height; i++) {
    if (pixels[4 * i + 2] > pixels[4 * i + 1] * 1.18) waterBits[i >> 3] |= 1 << (7 - (i % 8));
  }
  const geography = { width, height, hex: waterBits.toString('hex') };
  write(
    'lab-profiles.js',
    'window.ORBITA_LAB_PROFILES = ' +
      JSON.stringify(profiles) +
      ';\nwindow.ORBITA_EARTH_WATER = ' +
      JSON.stringify(geography) +
      ';\n',
  );
  write(
    'comet-presets.js',
    'window.ORBITA_COMETS = ' +
      JSON.stringify(JSON.parse(read('comet_catalog.json')).comets) +
      ';\n',
  );
  const earth = earthImage.toString('base64');
  const materials = JSON.parse(read('static/assets/surfaces/manifest.json'));
  const surfaces = {};
  for (const [name, filename] of Object.entries(materials.maps))
    surfaces[name] =
      'data:image/png;base64,' +
      fs.readFileSync(path.join(staticDir, 'assets/surfaces', filename)).toString('base64');
  write(
    'planet-assets.js',
    'window.ORBITA_PLANET_ASSETS = ' +
      JSON.stringify({
        earthClouds:
          'data:image/png;base64,' +
          fs.readFileSync(path.join(staticDir, 'assets/earth-clouds.png')).toString('base64'),
        earth: 'data:image/png;base64,' + earth,
        surfaces,
      }) +
      ';\n',
  );
  // Each worker uses the same physics sources as the main window.
  function buildWorker(name, globalName) {
    const scripts = [
      'lab-profiles.js',
      'lab.js',
      'collisions.js',
      'local-engine.js',
      name + '-worker.js',
    ];
    const code = 'self.window=self;\n' + scripts.map((file) => read('static/' + file)).join('\n');
    write(
      name + '-worker-source.js',
      'window.' + globalName + ' = ' + JSON.stringify(code) + ';\n',
    );
  }
  buildWorker('comparison', 'ORBITA_COMPARISON_WORKER');
  buildWorker('time', 'ORBITA_TIME_WORKER');

  const offlineHtml = require('./tools/offline-html.cjs');
  const filename = 'Abrir Galaxy Simulator.html';
  function saveHtml(directory, html) {
    const file = path.join(directory, filename);
    fs.writeFileSync(file, html);
    console.log('Criado: ' + file);
  }
  saveHtml(root, offlineHtml());
  if (process.argv.includes('--portable')) {
    const directory = path.join(root, 'dist');
    fs.mkdirSync(directory, { recursive: true });
    saveHtml(directory, offlineHtml({ portable: true }));
  }
}
module.exports = buildOffline;
if (require.main === module)
  buildOffline().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
