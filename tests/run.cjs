/* All checks run in Node.js; the browser app itself requires no runtime install. */
const path=require('node:path');
process.chdir(path.resolve(__dirname,'..'));
(async()=>{
 require('../build_offline.cjs');
 const files=['standalone','local-engine','collisions','no-sun','comparison','lab','lab-research','civilization','ecological-succession','space-projects','space-visuals','projectile-composition','meteor-target','planet-renderer','globe-controls','surface-maps','impact-cinema','repeated-meteors','cloud-shock','consequences','balance','world-story','shared-time','million-years','polish','rotation','galaxy','exoplanets','galactic-dynamics','ui-earth'];
 for(const file of files)await require('./'+file+'.cjs');
 if(process.exitCode)throw new Error('Uma verificação falhou.');
 console.log(`\n${files.length} suítes JavaScript passaram.`);
})().catch(error=>{console.error(error);process.exitCode=1;});
