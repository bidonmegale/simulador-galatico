// Bundle imports before reading any of the scripts embedded by the offline app.
const buildBrowserSources = require('./tools/browser-sources.cjs');
async function buildOffline() {
  const catalog = require('./data/star_catalog.json');
  require('./tools/validar-multiplos.cjs')(catalog);
  await buildBrowserSources();
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');
  const root = __dirname;
  const staticDir = path.join(root, 'static');
  const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
  const write = (name, text) => fs.writeFileSync(path.join(staticDir, name), text);
  write('star-catalog.js', 'window.ORBITA_STAR_CATALOG = ' + JSON.stringify(catalog) + ';\n');
  const profiles = JSON.parse(read('data/lab_profiles.json')).profiles;
  const initial = JSON.parse(read('data/initial-state.json'));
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
      ';\nwindow.ORBITA_BINARY_PROFILES = ' +
      JSON.stringify(JSON.parse(read('data/perfis-binarios.json'))) +
      ';\nwindow.ORBITA_MAIN_SEQUENCE = ' +
      JSON.stringify(JSON.parse(read('data/sequencia-principal.json')).stars) +
      ';\nwindow.ORBITA_EARTH_WATER = ' +
      JSON.stringify(geography) +
      ';\n',
  );
  write(
    'comet-presets.js',
    'window.ORBITA_COMETS = ' +
      JSON.stringify(JSON.parse(read('data/comet_catalog.json')).comets) +
      ';\n',
  );
  require('./tools/planet-textures.cjs').buildPlanetTextures(earthImage);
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
  const filename = 'index.html';
  function saveHtml(directory, html) {
    const file = path.join(directory, filename);
    fs.writeFileSync(file, html);
    console.log('Criado: ' + file);
  }
  saveHtml(root, offlineHtml());
  if (process.argv.includes('--portable')) {
    const directory = path.join(root, 'dist');
    fs.mkdirSync(directory, { recursive: true });
    const maps = [];
    const html = await offlineHtml({ portable: true, report: (row) => maps.push(row) });
    console.table(maps);
    saveHtml(directory, html);
    const bytes = fs.statSync(path.join(directory, filename)).size;
    console.log('HTML portátil em bytes:', bytes);
    if (bytes > 32_500_000) throw new Error('O HTML portátil excedeu o limite de tamanho.');
  }
}
module.exports = buildOffline;
if (require.main === module)
  buildOffline().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
