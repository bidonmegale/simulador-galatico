// Build independent classic scripts for file://, staged loading and Web Workers.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { rollup } = require('rollup');

const root = path.join(__dirname, '..');
const entries = [
  'browser/app',
  'browser/lab-ui',
  'browser/lab',
  'browser/collisions',
  'browser/local-engine',
  'browser/planet-renderer',
  'browser/galaxy-renderer',
  'browser/genesis',
  'browser/impact-comparison',
  'browser/time-playback',
  'browser/comparison',
  'workers/comparison-worker',
  'workers/time-worker',
];

async function compile(entry) {
  const input = 'src/infrastructure/' + entry + '.js';
  const bundle = await rollup({
    input: path.join(root, input),
    onwarn(warning) {
      // A missing import would otherwise become a browser global.
      throw new Error(warning.message);
    },
  });
  try {
    const { output } = await bundle.generate({
      format: 'iife',
      banner: '// Gerado por build_offline.cjs a partir de ' + input,
    });
    const file = path.basename(input);
    if (output.length !== 1 || output[0].type !== 'chunk')
      throw new Error('Saída inesperada em ' + file);
    const code = output[0].code;
    new vm.Script(code, { filename: file });
    return { file, code, modules: bundle.watchFiles };
  } finally {
    await bundle.close();
  }
}

async function buildBrowserSources() {
  const scripts = await Promise.all(entries.map(compile));
  const bundled = new Set(scripts.flatMap((script) => script.modules));
  const sourceRoot = path.join(root, 'src');
  for (const file of fs.readdirSync(sourceRoot, { recursive: true })) {
    if (file.endsWith('.js') && !bundled.has(path.join(sourceRoot, file))) {
      throw new Error('Módulo sem entrada no jogo: ' + file);
    }
  }
  for (const { file, code } of scripts) fs.writeFileSync(path.join(root, 'static', file), code);
}
module.exports = buildBrowserSources;
module.exports.entries = entries;
if (require.main === module)
  buildBrowserSources().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
