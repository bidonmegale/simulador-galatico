/* Optional real GLSL validation. Python's standard ctypes calls system EGL/GLES;
   the game and the normal test runner have no Python or GPU-tool dependency.
   Usage: bash tests/gpu-render.sh [/tmp/orbita-renders] */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const root=path.resolve(__dirname,'..');
const {decode}=require('../tools/png.cjs');
function decodeEarth(){const image=decode(fs.readFileSync(path.join(root,'static/assets/earth-geography.png')),true);return {...image,pixels:image.pixels.toString('base64')};}
const materials=JSON.parse(fs.readFileSync(path.join(root,'static/assets/surfaces/manifest.json')));
const surfaceImages=Object.fromEntries(Object.entries(materials.maps).map(([name,filename])=>{const image=decode(fs.readFileSync(path.join(root,'static/assets/surfaces',filename)),true);return [name,{...image,pixels:image.pixels.toString('base64')}];}));
function pngImage(width,height,pixels){
 const crc=buffer=>{let n=0xffffffff;for(const byte of buffer){n^=byte;for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);}return (n^0xffffffff)>>>0;};
 const chunk=(type,data)=>{const body=Buffer.concat([Buffer.from(type),data]),out=Buffer.alloc(body.length+8);out.writeUInt32BE(data.length);body.copy(out,4);out.writeUInt32BE(crc(body),body.length+4);return out;};
 const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=6;
 const rows=Buffer.alloc(height*(width*4+1));for(let y=0;y<height;y++)pixels.copy(rows,y*(width*4+1)+1,(height-1-y)*width*4,(height-y)*width*4);
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',zlib.deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);
}
let recorded=[],frameResolution=256;
const gl=new Proxy({}, {get:(_,key)=>{
 if(/^[A-Z0-9_]+$/.test(key))return 1;
 if(key==='getShaderParameter'||key==='getProgramParameter')return ()=>true;
 if(key==='getUniformLocation')return (_,name)=>name;
 if(key==='getAttribLocation')return ()=>0;
 if(key==='viewport')return (x,y,width)=>{frameResolution=width;};
 if(String(key).startsWith('create'))return ()=>({});
 if(String(key).startsWith('uniform'))return (name,...args)=>recorded.push({name,kind:key,value:ArrayBuffer.isView(args.at(-1))?Array.from(args.at(-1)):args.at(-1)});
 return ()=>{};
}});
const canvas={width:0,height:0,getContext:()=>gl,addEventListener(){}};
const env={window:{devicePixelRatio:1,ORBITA_PLANET_ASSETS:{surfaces:Object.fromEntries(Object.keys(materials.maps).map(name=>[name,'baked-material']))}},document:{createElement:()=>canvas},WebGLRenderingContext:function(){},Image:class{set src(v){this.onload();}},performance:{now:()=>1000}};
vm.createContext(env);for(const file of ['initial-state','lab-profiles','lab','collisions','local-engine','star-catalog','galaxy-renderer','planet-renderer'])vm.runInContext(fs.readFileSync(path.join(root,`static/${file}.js`),'utf8'),env);
const R=env.window.OrbitaPlanetRenderer,renderer=new R(),frames=[];
for(const name of Object.keys(materials.maps))renderer.surfaceTextures.set(name,{ready:true,texture:{}});
const earthTexture=decodeEarth(),flipped=Buffer.from(earthTexture.pixels,'base64'),geography=Buffer.alloc(flipped.length);
for(let y=0;y<earthTexture.height;y++)flipped.copy(geography,y*earthTexture.width*4,(earthTexture.height-1-y)*earthTexture.width*4,(earthTexture.height-y)*earthTexture.width*4);
renderer.earthPixels={width:earthTexture.width,height:earthTexture.height,data:geography};
const capture=(name,body,options={})=>{recorded=[];assert(renderer.draw({drawImage(){}},body,0,0,200,{time:0,yaw:.35,pitch:.75,light:[.52,.72,.46],now:3000,...options}));frames.push({name,size:frameResolution,surface:bodyTexture(body),uniforms:recorded});};
function bodyTexture(body){
 const key=materials.maps[body.name]?body.name:['Lua','Mercúrio','Callisto','Ganymede'][Math.floor(R.profile(body).seed*16)%4];
 return body.exoplanet_class==='gas'||body.name==='Terra'||['Vênus','Titan'].includes(body.name)?null:surfaceImages[key]?key:null;
}
const sun=env.window.ORBITA_INITIAL.bodies.find(b=>b.name==='Sol');
for(const seconds of [0,12])capture('Sol-'+seconds,sun,{now:seconds*1000});
capture('estrela-azul',{...sun,color:'#9bbcff'},{now:0});
renderer.reducedMotion=true;capture('Sol-reduzido-0',sun,{now:0});capture('Sol-reduzido-12',sun,{now:12000});renderer.reducedMotion=false;
const stellarPoint=R.worldToSurface(sun,R.viewMatrix(.35,.75).slice(6,9),0);
renderer.impactVisuals.set('stellar-test',{born:1000,point:stellarPoint,power:1,scale:.045,duration:20000,gravity:274,event:{survivor:sun.id,time:0,energy_j:1e25}});
capture('Sol-impacto',sun,{now:3000});
frames.push({name:'Sol-impacto-referencia',size:frameResolution,surface:null,uniforms:recorded.map(u=>u.name==='uBlastPower'?{...u,value:0}:u)});
renderer.impactVisuals.clear();
for(const system of env.window.ORBITA_STAR_CATALOG.planetary_systems){const scenario=env.window.OrbitaExoplanets.create(system.star_id,'2026-11-03T00:00:00Z');capture('exoplaneta-'+system.name,scenario.bodies[1]);}
for(const name of ['Terra','Lua','Mercúrio','Vênus','Marte','Júpiter','Saturno','Urano','Netuno','Io','Europa','Titan','Ganymede','Callisto','Enceladus','Iapetus','Triton']){
 const body=env.window.ORBITA_INITIAL.bodies.find(b=>b.name===name);assert(body,name);capture(name,body);
}
for(const name of ['Lua','Júpiter','Saturno','Enceladus']){
 const body=env.window.ORBITA_INITIAL.bodies.find(b=>b.name===name);capture('laboratorio-'+name,body,R.homeView(body,0));
}
for(const name of ['Phobos','Deimos']){const body=env.window.ORBITA_INITIAL.bodies.find(b=>b.name===name);capture(name,body);}
capture('Terra-sem-Sol',env.window.ORBITA_INITIAL.bodies.find(b=>b.name==='Terra'),{light:null});
for(const name of ['Lua','Mercúrio','Vênus','Marte','Júpiter','Saturno','Urano','Netuno','Io','Europa','Titan','Ganymede','Callisto','Enceladus','Iapetus','Triton'])capture(name+'-Sol-oposto',env.window.ORBITA_INITIAL.bodies.find(b=>b.name===name),{light:[-.52,-.72,-.46]});
for(const name of ['Titan','Vênus']){
 const body=JSON.parse(JSON.stringify(env.window.ORBITA_INITIAL.bodies.find(b=>b.name===name)));
 if(name==='Titan'){assert.equal(body.environment.temperature_k,94);assert.equal(body.environment.dry_pressure_bar,1.5);}
 body.environment.dry_pressure_bar=0;capture(name+'-sem-atmosfera',body);
}
capture('Saturno-rasante',env.window.ORBITA_INITIAL.bodies.find(b=>b.name==='Saturno'),{pitch:Math.atan(Math.tan(26.73*Math.PI/180)*Math.cos(.35))+.02});
for(const [name,material,yaw,pitch] of [['Terra','rock',.35,.75],['Terra','water',-2.6,.3],['Júpiter','gas',.35,.75],['Lua','vacuum',.35,.75]]){
 const body=env.window.ORBITA_INITIAL.bodies.find(b=>b.name===name),coordinate=R.pickSurface(body,.70,.1,{time:0,yaw,pitch});
 const normal=R.worldToSurface(body,env.window.OrbitaLab.surfaceNormal(body,coordinate.latitude,coordinate.longitude,0),0);
 assert.equal(renderer.impactMaterial(body,normal),material,'Actual surface classification for '+material);
 renderer.impactVisuals.set('gpu-impact',{born:1000,point:normal,power:1,scale:.045,duration:20000,gravity:9.81,event:{survivor:body.id,time:0,energy_j:1e25}});
 capture('impacto-'+material,body,{yaw,pitch,light:R.surfaceToWorld(body,normal,0),zoom:4,center:[.68,.08]});
 frames.push({name:'referencia-'+material,size:frameResolution,surface:bodyTexture(body),uniforms:recorded.map(u=>u.name==='uBlastPower'?{...u,value:0}:u)});
 for(const age of [.4,2,5,10,17]){
  const now=1000+550+age*(20000-550)/19;
  capture((material==='rock'?'pluma-':'pluma-'+material+'-')+age,body,{yaw,pitch,now,zoom:3,center:[.60,.08]});
  // Freeze weather so the sequence shows the blast, not ordinary wind.
  frames.at(-1).uniforms=frames.at(-1).uniforms.map(u=>u.name==='uWeatherTime'?{...u,value:0}:u);
 }
 renderer.impactVisuals.clear();
}
// Permanent scars from consecutive real launches must affect the rendered pixels.
const repeated=new env.window.OrbitaLocalSimulation();
renderer.observeImpacts(repeated.state,true);
const repeatedBody=repeated.state.bodies.find(b=>b.name==='Marte');
renderer.freezeRotation(repeatedBody,0,'lab');
for(let i=0;i<3;i++){
 repeated.request('lab-action',{target:repeatedBody.id,action:'meteor',diameter_km:10,density:3000,speed_kms:20,latitude_deg:-20+i*20,longitude_deg:-50+i*30});
 const projectile=repeated.state.bodies.at(-1).id;renderer.observeImpacts(repeated.state);
 repeated.advance(.5);renderer.observeImpacts(repeated.state);
 assert(repeated.state.events.some(e=>e.removed===projectile));assert.equal(repeatedBody.environment.craters.length,i+1);
 const view=renderer.impactView(repeatedBody,3000,projectile);assert(view);
 capture('cratera-sucessiva-'+(i+1),repeatedBody,{...view,time:repeated.state.time,comparison:true});
 const saved=repeatedBody.environment.craters;repeatedBody.environment.craters=[];
 capture('sem-crateras-'+(i+1),repeatedBody,{...view,time:repeated.state.time,comparison:true});
 repeatedBody.environment.craters=saved;
}
for(const name of ['Terra','Júpiter','Saturno','Vênus','Titan','Lua']){
 const body=env.window.ORBITA_INITIAL.bodies.find(b=>b.name===name);
 capture('tempo-0-'+name,body,{now:0});capture('tempo-60-'+name,body,{now:60000});
 if(name==='Lua')capture('tempo-repetido-Lua',body,{now:0});
}
// Earth weather must keep coherent formations after hours of real time.
for(const seconds of [0,600,3600,14400]){
 const body=env.window.ORBITA_INITIAL.bodies.find(b=>b.name==='Terra');
 capture('nuvens-terra-'+seconds,body,{now:seconds*1000});
 frames.push({name:'limpa-terra-'+seconds,size:frameResolution,surface:null,uniforms:recorded.map(u=>u.name==='uAir'?{...u,value:0}:u)});
}
for(const name of ['Júpiter','Saturno']){
 const body=env.window.ORBITA_INITIAL.bodies.find(b=>b.name===name);
 capture('cinema-0-'+name,body,{...R.homeView(body,0),now:0});
 capture('cinema-3-'+name,body,{...R.homeView(body,0),now:3000});
}
// Long-running weather must not shear apart or relocate the persistent storm.
const stormTimes=[0,3,30,120,600,3600];
for(const seconds of stormTimes){
 const body=env.window.ORBITA_INITIAL.bodies.find(b=>b.name==='Júpiter');
 capture('mancha-'+seconds,body,{...R.homeView(body,0),now:seconds*1000});
}
// A fully flooded Earth must hide every continent in the actual GLSL output.
for(const yaw of [0,1.5,3]){
 const body=JSON.parse(JSON.stringify(env.window.ORBITA_INITIAL.bodies.find(b=>b.name==='Terra')));
 body.environment.water_liters+=4*Math.PI*(body.radius*1000)**2*3800*1000;
 body.environment.dry_pressure_bar=0;body.environment.temperature_k=288.15;
 capture('Terra-inundada-'+yaw,body,{yaw,light:null});
}
// Actual collisions may leave suspended dust, but must not turn liquid oceans into rock.
for(const name of ['Terra','Marte','Lua']){
 const engine=new env.window.OrbitaLocalSimulation(),body=engine.state.bodies.find(b=>b.name===name);
 engine.request('lab-action',{target:body.id,action:'water',liters:4*Math.PI*(body.radius*1000)**2*3800*1000*2,water_temperature_c:20});
 body.environment.temperature_k=288.15;body.environment.dry_pressure_bar=1;
 const reservoir=body.environment.water_liters;
 engine.request('lab-action',{target:body.id,action:'meteor',diameter_km:10,density:3000,speed_kms:20});engine.advance(.5);
 assert.equal(body.environment.water_liters,reservoir);assert.equal(env.window.OrbitaLab.analyse(body,engine.state).coverage,1);
 capture('oceano-apos-impacto-'+name,body,{comparison:true,time:engine.state.time,light:null});
}
const j1407=env.window.OrbitaExoplanets.create('aavso-v1400-centauri','2026-11-03T00:00:00Z').bodies[1];
for(const [name,light] of [['J1407b',[.52,.72,.46]],['J1407b-oposto',[-.52,-.72,-.46]],['J1407b-sem-estrela',null]])capture(name,j1407,{comparison:true,light,yaw:0,pitch:Math.PI/2+25*Math.PI/180});
capture('J1407b-inclinado',j1407,{comparison:true,yaw:.35,pitch:1.1});
const fractureEarth=JSON.parse(JSON.stringify(env.window.ORBITA_INITIAL.bodies.find(b=>b.name==='Terra')));
const fractureView=R.viewMatrix(.35,.75),sideNormal=fractureView.slice(0,3).map((v,k)=>v*.92+fractureView[6+k]*Math.sqrt(1-.92*.92));
fractureEarth.environment.craters=[];
capture('fratura-intacta',fractureEarth,{comparison:true});
fractureEarth.environment.craters=[{time:0,diameter_km:0,energy_j:1e30,normal:sideNormal,fracture_radius:.65}];
capture('fratura-lateral',fractureEarth,{comparison:true});
capture('fratura-luz-invertida',fractureEarth,{comparison:true,light:[-.52,-.72,-.46]});
capture('fratura-sem-estrela',fractureEarth,{comparison:true,light:null});
fractureEarth.environment.craters[0].normal=fractureView.slice(6,9);
capture('fratura-frontal',fractureEarth,{comparison:true});
fractureEarth.environment.craters[0].normal=fractureView.slice(6,9).map(v=>-v);
capture('fratura-posterior',fractureEarth,{comparison:true});
fractureEarth.environment.craters=[sideNormal,fractureView.slice(6,9),fractureView.slice(0,3).map(v=>-v)].map(normal=>({time:0,diameter_km:0,energy_j:1e30,normal,fracture_radius:.85}));
capture('fratura-multipla',fractureEarth,{comparison:true});
const scarMoon=JSON.parse(JSON.stringify(env.window.ORBITA_INITIAL.bodies.find(b=>b.name==='Lua')));
scarMoon.environment.craters=fractureEarth.environment.craters;
for(const [name,light] of [['fratura-mineral',[1,0,0]],['fratura-mineral-oposta',[-1,0,0]],['fratura-mineral-sem-sol',null]])capture(name,scarMoon,{comparison:true,light});
const collisionScene=new env.window.OrbitaLocalSimulation(),impactEarth=collisionScene.state.bodies.find(b=>b.name==='Terra'),impactMoon=collisionScene.state.bodies.find(b=>b.name==='Lua');
collisionScene.request('collision-launch',{source:impactMoon.id,target:impactEarth.id,speed:12,angle:25});collisionScene.advance(.05);
const impactGlobe=JSON.parse(JSON.stringify(impactEarth));delete impactGlobe.impact_disk;
capture('fratura-lua-terra',impactGlobe,{comparison:true,time:collisionScene.state.time,yaw:-25*Math.PI/360,pitch:.5});
const fragment={id:'fragment-preview',name:'Fragmento de acreção',kind:'moon',radius:700,mass:1e-10,color:'#c7b8a1'};
capture('fragmento-quente',fragment,{comparison:true,fragmentHeat:1,light:null});
capture('fragmento-frio',fragment,{comparison:true,fragmentHeat:0,light:null});
renderer.impactVisuals.clear();renderer.knownImpacts.clear();
renderer.observeImpacts(collisionScene.state);
for(const [name,now] of [['contato-0',1000],['contato-1',2500],['contato-2',7000],['contato-recuperado',23000]])
 capture(name,impactGlobe,{time:collisionScene.state.time,now,yaw:-25*Math.PI/360,pitch:.5,giantVapor:false});
// Isolate geometry above, then exercise the emitted volume, its lifetime and lighting.
for(const [name,extra] of [['vapor-ativo',{}],['vapor-referencia',{giantVapor:false}],['vapor-invertido',{light:[-.52,-.72,-.46]}],['vapor-sem-estrela',{light:null}],['vapor-extinto',{now:25000}],['vapor-extinto-base',{now:25000,giantVapor:false}]])
 capture(name,impactGlobe,{time:collisionScene.state.time,now:6500,yaw:.72,pitch:.28,...extra});
// Hold shape and weather fixed to isolate moving melt on an intact surface.
const flowMoon=JSON.parse(JSON.stringify(scarMoon)),flowNormal=R.viewMatrix(.35,.75).slice(6,9);
flowMoon.environment.craters=[{time:0,diameter_km:0,energy_j:1e30,normal:flowNormal,fracture_radius:.65}];
renderer.impactVisuals.clear();
renderer.impactVisuals.set('molten-flow',{giant:true,born:0,duration:19000,point:R.worldToSurface(flowMoon,flowNormal,0),power:1,scale:.04,contactScale:.25,event:{survivor:flowMoon.id,time:0}});
for(const [name,age] of [['1',1],['4',4],['repetido',4],['final',14],['base',14]]){
 capture('contato-fluxo-'+name,flowMoon,{now:age*1000,giantVapor:false});
 frames.at(-1).uniforms=recorded.map(u=>u.name==='uImpactShape'?{...u,value:[1,0,0,0]}:u.name==='uWeatherTime'?{...u,value:0}:u.name==='uGiantImpact'&&name==='base'?{...u,value:2}:u);
}
renderer.impactVisuals.clear();
const contactOnly=process.env.ORBITA_CONTACT_ONLY==='1';
// Same physical remnant and fixed projection: isolate heating, crust and radius.
const magmaGlobe=JSON.parse(JSON.stringify(impactGlobe));
renderer.observeImpacts(collisionScene.state,true);renderer.knownImpacts.clear();renderer.observeImpacts(collisionScene.state);
for(const age of [0,2,5,10]){
 capture('magma-'+age,magmaGlobe,{now:1000+age*1000,giantVapor:false,yaw:.72,pitch:.28});
 frames.at(-1).size=512;
 frames.at(-1).uniforms=recorded.map(u=>u.name==='uImpactShape'?{...u,value:[1,0,0,0]}:u.name==='uWeatherTime'?{...u,value:0}:u);
}
for(const [name,temperature,light] of [['quente',2788,null],['oposto',2788,[-.52,-.72,-.46]],['crosta',1700,null],['frio',1000,null]]){
 magmaGlobe.environment.temperature_k=temperature;
 capture('magma-'+name,magmaGlobe,{now:11000,giantVapor:false,yaw:.72,pitch:.28,light});
 frames.at(-1).size=512;
 frames.at(-1).uniforms=recorded.map(u=>u.name==='uImpactShape'?{...u,value:[1,0,0,0]}:u.name==='uWeatherTime'?{...u,value:0}:u);
}
const magmaOnly=process.env.ORBITA_MAGMA_ONLY==='1';
const fragmentOnly=process.env.ORBITA_FRAGMENT_ONLY==='1';
const fractureOnly=process.env.ORBITA_FRACTURE_ONLY==='1';
const j1407Only=process.env.ORBITA_J1407_ONLY==='1';
const impactOnly=process.env.ORBITA_IMPACT_ONLY==='1';
const directory=path.resolve(process.argv[3]||'/tmp/orbita-gpu');
if(process.argv[2]==='prepare'){
 fs.mkdirSync(directory,{recursive:true});
 // Optional smaller framebuffer for software GLES on constrained machines.
 const sizeLimit=Number(process.env.ORBITA_GPU_SIZE);
 if(sizeLimit>=256)for(const frame of frames)frame.size=Math.min(frame.size,sizeLimit);
 fs.writeFileSync(path.join(directory,'input.json'),JSON.stringify({vertex:R.vertexShader,fragment:R.fragmentShader,earth:earthTexture,surfaces:surfaceImages,frames:magmaOnly?frames.filter(f=>/^magma-/.test(f.name)):contactOnly?frames.filter(f=>/^(contato-|vapor-)/.test(f.name)):fragmentOnly?frames.filter(f=>/^fragmento-/.test(f.name)):fractureOnly?frames.filter(f=>/^fratura-/.test(f.name)):j1407Only?frames.filter(f=>/^J1407b/.test(f.name)||['Saturno','Saturno-Sol-oposto','Urano','Urano-Sol-oposto'].includes(f.name)):impactOnly?frames.filter(f=>/^(impacto-|referencia-|pluma-)/.test(f.name)):frames}));
}else{
 assert.equal(process.argv[2],'check','Use bash tests/gpu-render.sh [output-directory].');
 const output=JSON.parse(fs.readFileSync(path.join(directory,'output.json'),'utf8'));
 const destination=path.resolve(process.argv[4]||'/tmp/orbita-renders');
 const images=new Map();
 fs.mkdirSync(destination,{recursive:true});
 for(const frame of output.frames){
  const pixels=Buffer.from(frame.pixels,'base64');let visible=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>100)visible++;
  assert(visible>frame.size**2*.03,frame.name+' empty render');images.set(frame.name,{pixels,size:frame.size});
  fs.writeFileSync(path.join(destination,frame.name+'.png'),pngImage(frame.size,frame.size,pixels));
 }
 if(magmaOnly){
  const hotPixels=image=>{let n=0;for(let i=0;i<image.pixels.length;i+=4)if(image.pixels[i+3]>240&&image.pixels[i]>180&&image.pixels[i]-image.pixels[i+1]>40)n++;return n;};
  const heating=[0,2,5,10].map(t=>hotPixels(images.get('magma-'+t)));
  assert(heating[3]>heating[0]+2000,'Heat must spread from contact over the globe');
  assert(heating[1]<heating[2]&&heating[2]<heating[3],'Incandescence must grow gradually');
  assert(hotPixels(images.get('magma-quente'))>hotPixels(images.get('magma-crosta'))+1000);
  assert(hotPixels(images.get('magma-crosta'))>hotPixels(images.get('magma-frio'))+1000);
  const hot=images.get('magma-quente'),opposite=images.get('magma-oposto');
  for(const name of ['magma-0','magma-2','magma-5','magma-10','magma-crosta','magma-frio']){
   const im=images.get(name);for(let i=3;i<im.pixels.length;i+=4)assert.equal(im.pixels[i],hot.pixels[i],'Heating and cooling must preserve the entire silhouette');
  }
  // Ignore atmospheric rim; the material itself cannot depend on a star.
  for(let y=230;y<282;y++)for(let x=230;x<282;x++){
   const i=(y*512+x)*4;for(let k=0;k<3;k++)assert(Math.abs(hot.pixels[i+k]-opposite.pixels[i+k])<=1);
  }
  console.log('Magma GPU OK: gradual spread, cooling crust, unchanged silhouette and fully illuminated material.',heating);process.exit(0);
 }
 if(contactOnly){
  const counts=['contato-0','contato-1','contato-2'].map(name=>{
   const image=images.get(name);let n=0;for(let i=3;i<image.pixels.length;i+=4)if(image.pixels[i]>240)n++;return n;
  });
  const initial=images.get('contato-0'),settled=images.get('contato-recuperado');
  const alpha=image=>Buffer.from(Array.from({length:image.pixels.length/4},(_,i)=>image.pixels[i*4+3]));
  assert(!alpha(images.get('contato-1')).equals(alpha(initial)),'Contact must temporarily deform the globe');
  assert(alpha(settled).equals(alpha(initial)),'The globe must fully recover its circular silhouette');
  for(const name of ['contato-0','contato-1','contato-2','contato-recuperado']){
   const im=images.get(name);for(let y=0;y<im.size;y++){
    let first=-1,last=-1;for(let x=0;x<im.size;x++)if(im.pixels[(y*im.size+x)*4+3]>240){if(first<0)first=x;last=x;}
    for(let x=first;x>=0&&x<=last;x++)assert(im.pixels[(y*im.size+x)*4+3]>240,'The surviving globe cannot have a hole or a missing wedge');
   }
  }
  const flow=images.get('contato-fluxo-4'),early=images.get('contato-fluxo-1');
  let moving=0;for(let i=0;i<flow.pixels.length;i+=4)if(flow.pixels[i+3]>240&&Math.abs(flow.pixels[i]-early.pixels[i])>12)moving++;
  assert(moving>500,'Molten material must visibly flow with fixed globe geometry');
  assert(flow.pixels.equals(images.get('contato-fluxo-repetido').pixels),'Paused material must remain deterministic');
  assert(images.get('contato-fluxo-final').pixels.equals(images.get('contato-fluxo-base').pixels),'Flow must settle exactly into the persistent surface');
  console.log('Molten flow GPU OK: changing channels, deterministic pause and exact final material.',moving);
  const vapor=images.get('vapor-ativo'),reference=images.get('vapor-referencia');
  let outside=0;for(let i=0;i<vapor.pixels.length;i+=4){
   if(reference.pixels[i+3]<10&&vapor.pixels[i+3]>30)outside++;
   if(reference.pixels[i+3]<10)for(const name of ['vapor-invertido','vapor-sem-estrela'])assert.deepEqual(vapor.pixels.subarray(i,i+4),images.get(name).pixels.subarray(i,i+4),'Vapor emission cannot depend on stellar lighting');
  }
  assert(outside>vapor.size*vapor.size*.003,'Planetary vapor must occupy visible volume beyond the surface');
  assert.deepEqual(images.get('vapor-extinto').pixels,images.get('vapor-extinto-base').pixels,'Vapor must fully dissolve');
  console.log('Giant vapor GPU OK: visible off-surface emission, lighting invariance and finite lifetime.',outside);
  console.log('Giant contact GPU OK: smooth deformation, no holes and complete silhouette recovery.',counts);process.exit(0);
 }
 if(fragmentOnly){
  const hot=images.get('fragmento-quente'),cold=images.get('fragmento-frio');
  let changed=0;for(let i=0;i<hot.pixels.length;i+=4)if(hot.pixels[i+3]>240&&Math.abs(hot.pixels[i]-cold.pixels[i])>10)changed++;
  assert(changed>hot.size*hot.size*.02,'Molten veins must visibly change the terrain');
  console.log('Fragment GPU OK: textured hot/cold surfaces, actual GLSL rendered.');process.exit(0);
 }
 if(fractureOnly){
  const original=images.get('fratura-intacta'),cut=images.get('fratura-lateral');
  let changed=0;
  for(const name of ['fratura-lateral','fratura-frontal','fratura-posterior','fratura-multipla']){
   const im=images.get(name);for(let i=3;i<im.pixels.length;i+=4)assert.equal(im.pixels[i],original.pixels[i],'Saved impacts must preserve the entire circular silhouette');
  }
  for(let i=0;i<cut.pixels.length;i+=4)if(cut.pixels[i+3]>240&&Math.abs(cut.pixels[i]-original.pixels[i])>10)changed++;
  assert(changed>500,'Impact melt must remain visible on the complete surface');
  assert(images.get('fratura-posterior').pixels.equals(original.pixels),'Far-side scars must not shine through the globe');
  for(const name of ['fratura-mineral-oposta','fratura-mineral-sem-sol'])assert(images.get('fratura-mineral').pixels.equals(images.get(name).pixels),'Impact minerals must remain fully lit');
  console.log(`Impact recovery GLSL OK: complete saved silhouettes, ${changed} scar pixels, multiple impacts, far-side occlusion and lighting invariance.`);process.exit(0);
 }
 if(j1407Only){
  const face=images.get('J1407b');
  assert.deepEqual(face.pixels,images.get('J1407b-oposto').pixels,'Ring system must not acquire a night side');
  assert.deepEqual(face.pixels,images.get('J1407b-sem-estrela').pixels,'Ring system stays illuminated without a star');
  for(const name of ['Saturno','Urano'])assert.deepEqual(images.get(name).pixels,images.get(name+'-Sol-oposto').pixels);
  const y=Math.floor(face.size/2);let bands=0,inside=false;
  for(let x=Math.ceil(face.size/2+1.35/6.1*face.size/2);x<face.size;x++){
   const on=face.pixels[(y*face.size+x)*4+3]>45;if(on&&!inside)bands++;inside=on;
  }
  assert.equal(bands,30,'Thirty separate annuli must be resolved in actual pixels');
  assert.notDeepEqual(face.pixels,images.get('J1407b-inclinado').pixels);
  console.log('J1407b GLSL OK: 30 resolved rings, tilted geometry, no shadows with reversed/absent star; Saturn and Uranus unchanged by illumination.');process.exit(0);
 }
 if(impactOnly){
  for(const material of ['rock','water','gas','vacuum']){
   const a=images.get('impacto-'+material),b=images.get('referencia-'+material);
   assert.notDeepEqual(a.pixels,b.pixels,material+' must change rendered pixels');
   const prefix=material==='rock'?'pluma-':'pluma-'+material+'-';
   for(const [earlier,later] of [[.4,2],[2,5],[5,10],[10,17]]){
    assert.notDeepEqual(images.get(prefix+earlier).pixels,images.get(prefix+later).pixels,material+' must evolve through every stage');
   }
  }
  console.log(`Impact GLSL OK: ${output.frames.length} real renders, four materials, five stages, finite volumes and changing pixels.`);
  process.exit(0);
 }
 // Stellar activity changes real pixels, while reduced motion freezes it.
 assert.deepEqual(images.get('Sol-reduzido-0').pixels,images.get('Sol-reduzido-12').pixels);
 const firstSun=images.get('Sol-0'),laterSun=images.get('Sol-12');let activity=0,corona=0;
 for(let y=0;y<firstSun.size;y++)for(let x=0;x<firstSun.size;x++){
  const at=(y*firstSun.size+x)*4,r=Math.hypot(((x+.5)/firstSun.size*2-1)*1.4,((y+.5)/firstSun.size*2-1)*1.4);
  if(r<.9&&Math.abs(firstSun.pixels[at+1]-laterSun.pixels[at+1])>3)activity++;
  if(r>1.03&&r<1.25&&firstSun.pixels[at+3]>8)corona++;
  if(r>1.39)assert.equal(firstSun.pixels[at+3],0,'Stellar corona must fade before the sprite boundary');
 }
 assert(activity>firstSun.size**2*.03,'Stellar convection must animate');
 assert(corona>firstSun.size**2*.01,'Stellar corona must extend beyond the photosphere');
 assert.notDeepEqual(firstSun.pixels,images.get('estrela-azul').pixels,'Stellar colors must retain their identity');
 assert.notDeepEqual(images.get('Sol-impacto').pixels,images.get('Sol-impacto-referencia').pixels,'Stellar finish must retain volumetric impact effects');
 // Atmosphere extends outside the solid limb and vanishes when removed.
 for(const name of ['Titan','Vênus']){
  const full=images.get(name),bare=images.get(name+'-sem-atmosfera');let halo=0;
  for(let y=0;y<full.size;y++)for(let x=0;x<full.size;x++){
   const r=Math.hypot(((x+.5)/full.size*2-1)*1.12,((y+.5)/full.size*2-1)*1.12);
   if(r>1.01&&r<1.06){const a=(y*full.size+x)*4+3;halo+=full.pixels[a];assert.equal(bare.pixels[a],0,'Removed atmosphere must leave transparent space');}
  }
  assert(halo>1000,name+' must have a resolved atmospheric halo');
 }
 for(const yaw of [0,1.5,3]){
  const {pixels,size}=images.get('Terra-inundada-'+yaw);let checked=0;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const qx=(x+.5)/size*2-1,qy=(y+.5)/size*2-1;
   if(qx*qx+qy*qy>.5)continue;
   const i=(y*size+x)*4;assert(pixels[i+2]>pixels[i+1]+10&&pixels[i+1]>pixels[i]+10,'Flooded GLSL Earth must hide continental colors');checked++;
  }
  assert(checked>100);
 }
 for(const name of ['Terra','Marte','Lua']){
  const {pixels,size}=images.get('oceano-apos-impacto-'+name);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const qx=(x+.5)/size*2-1,qy=(y+.5)/size*2-1;if(qx*qx+qy*qy>.5)continue;
   const i=(y*size+x)*4;assert(pixels[i+2]>pixels[i+1]+5&&pixels[i+1]>pixels[i]+5,name+' ocean must remain blue after impact, including beneath dust and crater scars');
  }
 }
 for(const [a,b] of [['Phobos','Deimos'],['Lua','Mercúrio'],['Io','Europa'],['Europa','Titan'],['Urano','Netuno'],['Terra','Terra-sem-Sol'],['Titan','Titan-sem-atmosfera'],['Vênus','Vênus-sem-atmosfera'],['impacto-rock','impacto-water'],['impacto-gas','impacto-vacuum']]){
  const x=images.get(a),y=images.get(b);let difference=0;
  for(let row=0;row<64;row++)for(let column=0;column<64;column++){
   const at=image=>(Math.floor((row+.5)*image.size/64)*image.size+Math.floor((column+.5)*image.size/64))*4;
   for(let channel=0;channel<3;channel++)difference+=Math.abs(x.pixels[at(x)+channel]-y.pixels[at(y)+channel]);
  }
  assert(difference/(64*64*3)>2,a+' and '+b+' unexpectedly identical');
 }
 for(const material of ['rock','water','gas','vacuum']){
  const a=images.get('impacto-'+material),b=images.get('referencia-'+material);assert.equal(a.size,b.size);
  let difference=0;for(let i=0;i<a.pixels.length;i+=4)for(let c=0;c<3;c++)difference+=Math.abs(a.pixels[i+c]-b.pixels[i+c]);
  assert(difference/(a.size*a.size*3)>.05,material+' impact did not affect the rendered pixels');
 }
 for(let i=1;i<=3;i++){
  const a=images.get('cratera-sucessiva-'+i),b=images.get('sem-crateras-'+i);let changed=0;
  for(let p=0;p<a.pixels.length;p+=4)if([0,1,2].some(c=>Math.abs(a.pixels[p+c]-b.pixels[p+c])>5))changed++;
  assert(changed>20,'Permanent crater '+i+' must remain visible after consecutive impacts.');
 }
 for(const name of ['Terra','Júpiter','Saturno','Vênus','Titan','Lua']){
  const a=images.get('tempo-0-'+name),b=images.get('tempo-60-'+name);
  if(name==='Lua'){assert.deepEqual(a.pixels,b.pixels,'Weather must not move solid terrain.');assert.deepEqual(a.pixels,images.get('tempo-repetido-Lua').pixels,'Identical frames must keep stable terrain, including the limb.');}
  else {let changed=0;for(let i=0;i<a.pixels.length;i+=4)if(Math.abs(a.pixels[i]-b.pixels[i])>2)changed++;assert(changed>100,name+' clouds must move while the globe is stationary.');}
 }
 for(const name of ['Júpiter','Saturno']){
  const a=images.get('cinema-0-'+name),b=images.get('cinema-3-'+name);let changed=0,visible=0;
  for(let i=0;i<a.pixels.length;i+=4){if(a.pixels[i+3]>200)visible++;if(Math.abs(a.pixels[i]-b.pixels[i])>3)changed++;}
  assert(changed>visible*.03,name+' atmospheric movement must be perceptible within three seconds, with a locked globe.');
 }
 // Compare cloud coverage and spatial variation inside the disk, excluding its halo.
 let initialCloudRoughness;
 for(const seconds of [0,600,3600,14400]){
  const a=images.get('nuvens-terra-'+seconds),b=images.get('limpa-terra-'+seconds),n=a.size;
  let total=0,covered=0,roughness=0,opacity=0;
  const cloud=(x,y)=>Math.max(0,a.pixels[(y*n+x)*4]-b.pixels[(y*n+x)*4]);
  for(let y=1;y<n-1;y++)for(let x=1;x<n-1;x++){
   if(Math.hypot(x-n/2,y-n/2)>n*.36)continue;
   const value=cloud(x,y);total++;if(value>12)covered++;opacity+=value;
   roughness+=Math.abs(value-cloud(x+1,y))+Math.abs(value-cloud(x,y+1));
  }
  assert(covered/total>.01&&covered/total<.35,'Earth clouds must be sparse but visible at '+seconds+' seconds');
  const normalized=roughness/Math.max(1,opacity);
  if(initialCloudRoughness===undefined)initialCloudRoughness=normalized;
  assert(normalized<initialCloudRoughness*2,'Earth clouds must not stretch into thin stripes after hours');
 }
 const stormBody=env.window.ORBITA_INITIAL.bodies.find(b=>b.name==='Júpiter');
 const stormPoint=R.surfaceProjection(stormBody,-.37*180/Math.PI,-180/Math.PI,{...R.homeView(stormBody,0),time:0});
 const stormX=.5+stormPoint[0]/2.24,stormY=.5+stormPoint[1]/2.24;
 let initialStorm;
 for(const seconds of stormTimes){
  const frame=images.get('mancha-'+seconds),n=frame.size;let count=0,sumX=0,sumY=0,minX=n,maxX=0,minY=n,maxY=0;
  for(let y=Math.floor(n*(stormY-.08));y<n*(stormY+.08);y++)for(let x=Math.floor(n*(stormX-.16));x<n*(stormX+.16);x++){
   const p=(y*n+x)*4,r=frame.pixels[p],g=frame.pixels[p+1],b=frame.pixels[p+2];
   if(r-g>60&&g-b>20){count++;sumX+=x;sumY+=y;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
  }
  assert(count>n*n*.002,'Great Red Spot missing at '+seconds+' seconds');
  const storm={count,x:sumX/count,y:sumY/count,width:maxX-minX,height:maxY-minY};
  if(!initialStorm)initialStorm=storm;
  assert(storm.count/initialStorm.count>.85&&storm.count/initialStorm.count<1.15,'Storm area must remain coherent at '+seconds+' seconds');
  assert(Math.hypot(storm.x-initialStorm.x,storm.y-initialStorm.y)<n*.01,'Storm centre must remain attached to the globe');
  assert(Math.abs(storm.width-initialStorm.width)<n*.015&&Math.abs(storm.height-initialStorm.height)<n*.015,'Storm oval must not shear');
 }
 assert.notDeepEqual(images.get('mancha-0').pixels,images.get('mancha-3').pixels,'Clouds and vortex circulation must remain animated');
 const stormStart=images.get('mancha-0'),stormLater=images.get('mancha-3');let movingCore=0;
 for(let y=Math.floor(stormStart.size*(stormY-.01));y<stormStart.size*(stormY+.01);y++)for(let x=Math.floor(stormStart.size*(stormX-.03));x<stormStart.size*(stormX+.03);x++){
  const at=(y*stormStart.size+x)*4;if(Math.abs(stormStart.pixels[at]-stormLater.pixels[at])>2)movingCore++;
 }
 assert(movingCore>20,'The preserved storm must still circulate internally');

 // Explicit user preference: changing the Sun must not darken either hemisphere
 // or cast shadows between Saturn and its rings.
 for(const name of ['Lua','Mercúrio','Vênus','Marte','Júpiter','Saturno','Urano','Netuno','Io','Europa','Titan','Ganymede','Callisto','Enceladus','Iapetus','Triton'])assert.deepEqual(images.get(name).pixels,images.get(name+'-Sol-oposto').pixels,name+' must remain fully lit with the Sun on either side');
 console.log(`Real GLSL OK: ${output.frames.length} renders; compilation, linking, texture upload, surface materials, rings, no-Sun and four impact materials.\n${output.version}\n${output.renderer}`);
 console.log('PNG renders: '+destination);
}
