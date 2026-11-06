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
 if(material==='rock')for(const age of [.4,2,5,10]){
  const now=1000+550+age*(20000-550)/19;
  capture('pluma-'+age,body,{yaw,pitch,now,zoom:3,center:[.60,.08]});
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
const directory=path.resolve(process.argv[3]||'/tmp/orbita-gpu');
if(process.argv[2]==='prepare'){
 fs.mkdirSync(directory,{recursive:true});
 fs.writeFileSync(path.join(directory,'input.json'),JSON.stringify({vertex:R.vertexShader,fragment:R.fragmentShader,earth:earthTexture,surfaces:surfaceImages,frames}));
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
