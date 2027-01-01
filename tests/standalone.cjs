const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const root = path.resolve(__dirname, '..'),
  launcher = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const offlineHtml = require('../tools/offline-html.cjs');
assert.equal(launcher, offlineHtml(), 'Rebuild the offline launcher.');
assert(Buffer.byteLength(launcher) < 256 * 1024, 'Keep large assets out of the launcher.');
assert(launcher.includes('<link rel="stylesheet" href="static/style.css">'));
assert(fs.existsSync(path.join(root, 'static/style.css')));
const files = [...launcher.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
module.exports = checkPortable();
async function checkPortable() {
  const maps = [];
  const html = await offlineHtml({ portable: true, report: (row) => maps.push(row) });
  assert.equal(maps.length, 20);
  assert.equal((html.match(/type="application\/octet-stream"/g) || []).length, maps.length);
  for (const map of maps) {
    assert(Number.isFinite(map.png) && Number.isFinite(map.webp), map.name);
    assert(map.saved >= 0);
  }
  assert(!/<script[^>]+src=|<link[^>]+href=/i.test(html), 'Every script/style must be embedded.');
  // Execute o carregador real em Node e confira a ordem e o conteúdo de cada script.
  const sources = [
    ...html.matchAll(/<script(?: type="(application\/gzip)")?>([\s\S]*?)<\/script>/g),
  ].map(([, type, textContent]) => ({ type, textContent, hasAttribute: () => false }));
  assert.equal(sources.filter((source) => source.type).length, 3);
  const scripts = [];
  const loader = html.slice(
    html.indexOf('async function unpackScript'),
    html.indexOf('async function loadPlanetTextures'),
  );
  const runGameScripts = vm.runInNewContext(loader + '\nrunGameScripts', {
    atob,
    Blob,
    Response,
    DecompressionStream,
    Uint8Array,
    document: {
      createElement: () => ({}),
      body: { append: (script) => scripts.push(script.textContent) },
    },
  });
  await runGameScripts({ content: { querySelectorAll: () => sources } });
  assert.equal(scripts.length, 18);
  assert.equal(files.length, scripts.length);
  for (const [i, file] of files.entries()) {
    assert.match(file, /^static\/[\w-]+\.js$/);
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    assert(scripts[i] === source.replace(/<\/script/gi, '<\\/script'), file);
  }
  const cinema = { window: {} };
  vm.runInNewContext(scripts[files.indexOf('static/genesis.js')], cinema);
  assert.equal(
    typeof cinema.window.createOrbitaGenesis,
    'function',
    'Cinema director is bundled offline',
  );
  for (const [i, source] of scripts.entries())
    new vm.Script(source, { filename: `standalone-script-${i}.js` });
  assert(
    files.indexOf('static/local-engine.js') >= 0 &&
      files.indexOf('static/local-engine.js') < files.indexOf('static/app.js'),
  );
  assert.match(
    html,
    /<section\s+id="lab-game-panel"[^>]*>(?:(?!<\/section>)[\s\S])*<div id="game-factors" class="game-factors"><\/div>\s*<\/section>/,
  );
  console.log(
    'Standalone OK: local launcher and portable HTML, valid embedded JavaScript, local engine, preserved seed and no legacy runtime files.',
  );
}
assert(
  !/fetch\s*\(/.test(fs.readFileSync(path.join(root, 'static/app.js'), 'utf8')),
  'The app must not contact a server.',
);
assert(!fs.existsSync(path.join(root, '.venv')));
const forbidden = [];
function scan(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['.git', 'node_modules', '.agents', '.codex', '.aws'].includes(entry.name)) continue;
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) scan(file);
    else if (
      /\.py[cod]?$/.test(entry.name) &&
      !file.startsWith(path.join(root, 'tools') + path.sep)
    )
      forbidden.push(file);
  }
}
scan(root);
assert.deepEqual(forbidden, [], 'The standalone project must not contain legacy runtime files.');
const initial = JSON.parse(fs.readFileSync(path.join(root, 'data', 'initial-state.json'), 'utf8'));
assert.equal(initial.bodies.length, 469);
assert.equal(initial.speed, 35);
