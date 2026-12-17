/* Build the self-contained browser app using only Node.js standard modules. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=__dirname,staticDir=path.join(root,'static');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const write=(name,text)=>fs.writeFileSync(path.join(staticDir,name),text);
write('star-catalog.js','window.ORBITA_STAR_CATALOG = '+JSON.stringify(JSON.parse(read('star_catalog.json')))+';\n');
const profiles=JSON.parse(read('lab_profiles.json')).profiles;
const initial=JSON.parse(read('initial-state.json'));initial.clock_version=2;
const now=new Date();initial.epoch=new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())).toISOString().replace('.000Z','Z');
const model={window:{ORBITA_LAB_PROFILES:profiles}};
vm.createContext(model);vm.runInContext(read('static/lab.js'),model);
for(const body of initial.bodies)if(profiles[body.name])model.window.OrbitaLab.ensure(body,initial);
write('initial-state.js','window.ORBITA_INITIAL = '+JSON.stringify(initial)+';\n');
// The physics workers need the same land/ocean pixels as the globe, without a canvas.
const earthImage=fs.readFileSync(path.join(staticDir,'assets/earth-geography.png'));
const {width,height,pixels}=require('./tools/png.cjs').decode(earthImage);
const waterBits=Buffer.alloc(Math.ceil(width*height/8));
for(let i=0;i<width*height;i++){
 if(pixels[4*i+2]>pixels[4*i+1]*1.18)waterBits[i>>3]|=1<<(7-(i%8));
}
const geography={width,height,hex:waterBits.toString('hex')};
write('lab-profiles.js','window.ORBITA_LAB_PROFILES = '+JSON.stringify(profiles)+';\nwindow.ORBITA_EARTH_WATER = '+JSON.stringify(geography)+';\n');
write('comet-presets.js','window.ORBITA_COMETS = '+JSON.stringify(JSON.parse(read('comet_catalog.json')).comets)+';\n');
const earth=earthImage.toString('base64');
const materials=JSON.parse(read('static/assets/surfaces/manifest.json')),surfaces={};
for(const [name,filename] of Object.entries(materials.maps))surfaces[name]='data:image/png;base64,'+fs.readFileSync(path.join(staticDir,'assets/surfaces',filename)).toString('base64');
write('planet-assets.js','window.ORBITA_PLANET_ASSETS = '+JSON.stringify({earthClouds:'data:image/png;base64,'+fs.readFileSync(path.join(staticDir,'assets/earth-clouds.png')).toString('base64'),earth:'data:image/png;base64,'+earth,surfaces})+';\n');
const worker='self.window=self;\n'+['lab-profiles.js','lab.js','collisions.js','local-engine.js','comparison-worker.js'].map(name=>read('static/'+name)).join('\n');
write('comparison-worker-source.js','window.ORBITA_COMPARISON_WORKER = '+JSON.stringify(worker)+';\n');
const timeWorker='self.window=self;\n'+['lab-profiles.js','lab.js','collisions.js','local-engine.js','time-worker.js'].map(name=>read('static/'+name)).join('\n');
write('time-worker-source.js','window.ORBITA_TIME_WORKER = '+JSON.stringify(timeWorker)+';\n');
let html=read('static/index.html');
html=html.replace('datetime="2000-01-01T12:00:00Z">01/01/2000','datetime="'+initial.epoch+'">'+initial.epoch.slice(0,10).split('-').reverse().join('/'));
html=html.replace('12:00:00 UTC aprox.</span>','00:00:00 UTC aprox.</span>');
html=html.replace('<link rel="stylesheet" href="style.css">','<style>'+read('static/style.css')+'</style>');
html=html.replace('class="brand" href="index.html"','class="brand" href="#"');
const scripts=['initial-state.js','comet-presets.js','lab-profiles.js','lab.js','collisions.js','local-engine.js','comparison-worker.js','comparison-worker-source.js','comparison.js','planet-assets.js','planet-renderer.js','lab-ui.js','time-worker-source.js','star-catalog.js','galaxy-renderer.js','genesis.js','time-playback.js','app.js'];
for(const name of scripts){
 const source=read('static/'+name).replace(/<\/script/gi,'<\\/script');
 const tag='<script src="'+name+'"></script>';
 if(!html.includes(tag))throw new Error('Script ausente no HTML: '+name);
 // A callback keeps JavaScript "$&" and "$`" sequences literal during insertion.
 html=html.replace(tag,()=>'<script>'+source+'</script>');
}
if(/<script[^>]+src=|<link[^>]+href=/i.test(html))throw new Error('O standalone ainda contém recursos externos.');
fs.writeFileSync(path.join(root,'Abrir Galaxy Simulator.html'),html);
console.log('Criado: '+path.join(root,'Abrir Galaxy Simulator.html'));
