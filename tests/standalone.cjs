const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const root = path.resolve(__dirname, '..'),
  launcher = fs.readFileSync(path.join(root, 'Abrir Galaxy Simulator.html'), 'utf8');
const offlineHtml = require('../tools/offline-html.cjs');
assert.equal(launcher, offlineHtml(), 'Rebuild the offline launcher.');
assert(Buffer.byteLength(launcher) < 256 * 1024, 'Keep large assets out of the launcher.');
assert(launcher.includes('<link rel="stylesheet" href="static/style.css">'));
assert(fs.existsSync(path.join(root, 'static/style.css')));
const files = [...launcher.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
const html = offlineHtml({ portable: true });
assert(!/<script[^>]+src=|<link[^>]+href=/i.test(html), 'Every script/style must be embedded.');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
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
const initial = JSON.parse(fs.readFileSync(path.join(root, 'initial-state.json'), 'utf8'));
assert.equal(initial.bodies.length, 469);
assert.equal(initial.speed, 35);
console.log(
  'Standalone OK: local launcher and portable HTML, valid embedded JavaScript, local engine, preserved seed and no legacy runtime files.',
);
