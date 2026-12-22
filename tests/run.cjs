/* All checks run in Node.js; the browser app itself requires no runtime install. */
const path = require('node:path');
process.chdir(path.resolve(__dirname, '..'));
(async () => {
  await require('../build_offline.cjs')();
  const files = [
    'standalone',
    'modules',
    'responsibilities',
    'local-engine',
    'collisions',
    'magma',
    'debris',
    'ejecta-flow',
    'debris-visuals',
    'no-sun',
    'comparison',
    'lab',
    'lab-research',
    'civilization',
    'ecological-succession',
    'space-projects',
    'interstellar',
    'galactic-strategy',
    'space-visuals',
    'projectile-composition',
    'meteor-target',
    'planet-renderer',
    'globe-controls',
    'surface-maps',
    'impact-cinema',
    'impact-aftermath',
    'impact-comparison',
    'genesis',
    'repeated-meteors',
    'cloud-shock',
    'earth-clouds',
    'consequences',
    'balance',
    'world-story',
    'shared-time',
    'time-replay',
    'time-playback',
    'million-years',
    'polish',
    'rotation',
    'galaxy',
    'exoplanets',
    'catalog-expansion',
    'galactic-dynamics',
    'ui-earth',
  ];
  for (const file of files) await require('./' + file + '.cjs');
  if (process.exitCode) throw new Error('Uma verificação falhou.');
  console.log(`\n${files.length} suítes JavaScript passaram.`);
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
