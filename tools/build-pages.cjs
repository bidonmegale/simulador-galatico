// Run after build_offline.cjs. Export only the game's browser resources.
const fs = require('node:fs');
const path = require('node:path');
const source = path.resolve(__dirname, '../static');
const output = process.argv[2];
if (!output) throw new Error('Uso: node tools/build-pages.cjs <pasta-nova>');
fs.mkdirSync(output);

const read = (file) => fs.readFileSync(path.join(source, file), 'utf8');
const write = (file, data) => fs.writeFileSync(path.join(output, file), data);
function copy(file) {
  if (!/^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\.(js|css|png)$/i.test(file)) {
    throw new Error('Recurso inválido: ' + file);
  }
  const dest = path.join(output, file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(path.join(source, file), dest);
  return file;
}

const html = read('index.html');
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((match) => match[1]);
for (const file of scripts) if (file !== 'planet-assets.js') copy(file);
copy('style.css');

// Keep the original PNGs cacheable and let the renderer request them on demand.
const { maps } = JSON.parse(read('assets/surfaces/manifest.json'));
const textures = {
  earth: copy('assets/earth-geography.png'),
  earthClouds: copy('assets/earth-clouds.png'),
  surfaces: Object.fromEntries(
    Object.entries(maps).map(([name, file]) => [name, copy('assets/surfaces/' + file)]),
  ),
};
write('planet-assets.js', 'window.ORBITA_PLANET_ASSETS = ' + JSON.stringify(textures) + ';\n');

// Fetch the initial scripts in parallel while preserving the staged execution order.
const preload = scripts
  .filter((file) => file !== 'planet-assets.js')
  .map((file) => `<link rel="preload" href="${file}" as="script">`)
  .join('\n');
write('index.html', html.replace('</head>', preload + '\n</head>'));
write('.nojekyll', '');
