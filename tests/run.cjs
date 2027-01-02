/* All checks run in Node.js; the browser app itself requires no runtime install. */
const path = require('node:path');
process.chdir(path.resolve(__dirname, '..'));
(async () => {
  await require('../build_offline.cjs')();
  // Keep the original execution order, including suites that share VM fixtures.
  const suites = [
    ['integration', 'standalone'],
    ['unit', 'modules'],
    ['unit', 'numeric-controls'],
    ['unit', 'units'],
    ['unit', 'diagnostics'],
    ['unit', 'responsibilities'],
    ['integration', 'conservation'],
    ['integration', 'local-engine'],
    ['integration', 'collisions'],
    ['integration', 'magma'],
    ['integration', 'debris'],
    ['integration', 'ejecta-flow'],
    ['visual', 'debris-visuals'],
    ['integration', 'no-sun'],
    ['integration', 'stellar'],
    ['integration', 'stellar-encounters'],
    ['integration', 'kilonova'],
    ['integration', 'stellar-binary'],
    ['integration', 'stellar-multiple'],
    ['integration', 'stellar-energy'],
    ['integration', 'stellar-effects'],
    ['integration', 'black-hole'],
    ['integration', 'comparison'],
    ['integration', 'lab'],
    ['integration', 'lab-research'],
    ['integration', 'civilization'],
    ['integration', 'ecological-succession'],
    ['integration', 'space-projects'],
    ['integration', 'interstellar'],
    ['integration', 'galactic-strategy'],
    ['visual', 'space-visuals'],
    ['integration', 'projectile-composition'],
    ['integration', 'meteor-target'],
    ['visual', 'planet-renderer'],
    ['visual', 'impact-startup'],
    ['visual', 'sky-regions'],
    ['visual', 'globe-controls'],
    ['visual', 'surface-maps'],
    ['visual', 'impact-cinema'],
    ['visual', 'impact-aftermath'],
    ['visual', 'impact-comparison'],
    ['visual', 'genesis'],
    ['integration', 'repeated-meteors'],
    ['visual', 'cloud-shock'],
    ['visual', 'earth-clouds'],
    ['integration', 'consequences'],
    ['integration', 'balance'],
    ['integration', 'world-story'],
    ['integration', 'shared-time'],
    ['integration', 'time-replay'],
    ['unit', 'time-playback'],
    ['performance', 'million-years'],
    ['visual', 'polish'],
    ['visual', 'rotation'],
    ['integration', 'galaxy'],
    ['integration', 'centauri'],
    ['visual', 'stellar-sky'],
    ['integration', 'exoplanets'],
    ['performance', 'catalog-expansion'],
    ['integration', 'galactic-dynamics'],
    ['integration', 'ui-earth'],
  ];
  const category = process.argv[2];
  const files = suites.filter(([group]) => !category || category === group);
  if (!files.length) throw new Error('Categoria desconhecida: ' + category);
  for (const [, file] of files) {
    const start = performance.now();
    await require('./' + file + '.cjs');
    if (category === 'performance')
      console.log(file + ' — ' + (performance.now() - start).toFixed(1) + ' ms');
  }
  if (process.exitCode) throw new Error('Uma verificação falhou.');
  console.log(`\n${files.length} suítes JavaScript passaram.`);
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
