const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const calls=[],constants=new Map();
const gl=new Proxy({}, {get:(target,key)=>{
 if(/^[A-Z0-9_]+$/.test(key)){if(!constants.has(key))constants.set(key,constants.size+1);return constants.get(key);}
 if(key==='getShaderParameter'||key==='getProgramParameter')return ()=>true;
 if(key==='getUniformLocation')return (_,name)=>name;
 if(key==='getAttribLocation')return ()=>0;
 if(String(key).startsWith('create'))return ()=>({});
 return (...args)=>{calls.push([key,...args]);};
}});
const contextEvents={};
const canvas={width:0,height:0,getContext:()=>gl,addEventListener(name,handler){contextEvents[name]??=handler;}};
const env={window:{devicePixelRatio:1,ORBITA_PLANET_ASSETS:{earth:'data:image/png;base64,example'}},document:{createElement:()=>canvas},WebGLRenderingContext:function(){},Image:class{set src(value){this.onload();}}};
vm.createContext(env);vm.runInContext(fs.readFileSync('static/planet-renderer.js','utf8'),env);
const R=env.window.OrbitaPlanetRenderer,renderer=new R();assert(renderer.available);assert(renderer.earthReady);
let images=0;const target={drawImage(...args){images++;assert(args.slice(1).every(Number.isFinite));}};
for(const name of ['Terra','Lua','Júpiter','Saturno','Marte','Vênus','Urano','Netuno','Sol']){
 const body={name,color:'#aabbcc',kind:name==='Sol'?'star':name==='Lua'?'moon':'planet'};
 assert(renderer.draw(target,body,100,100,80,{time:10,yaw:.3,pitch:.5,light:[1,0,0]}));
 const m=R.viewMatrix(.3,.5);
 for(let c=0;c<3;c++)assert(Math.abs(Math.hypot(...m.slice(c*3,c*3+3))-1)<1e-12);
}
assert.equal(images,9);assert(calls.some(call=>call[0]==='uniform1f'&&call[1]==='uHasSun'&&call[2]===1));
renderer.draw(target,{name:'Terra',kind:'planet',color:'#aabbcc'},0,0,50,{time:0,light:null});
assert(calls.some(call=>call[0]==='uniform1f'&&call[1]==='uHasSun'&&call[2]===0));
assert.equal(renderer.draw(target,{name:'Terra'},0,0,1),false);
const fallback={window:{},document:{createElement:()=>canvas}};vm.createContext(fallback);vm.runInContext(fs.readFileSync('static/planet-renderer.js','utf8'),fallback);
assert.equal(new fallback.window.OrbitaPlanetRenderer().available,false);
console.log('Planet renderer OK: all nine profiles, matrices, texture upload, lighting, no-Sun mode, LOD and no-WebGL fallback. (Mock WebGL API.)');
for(const file of ['initial-state','lab-profiles','lab'])vm.runInContext(fs.readFileSync(`static/${file}.js`,'utf8'),env);
const gasBody=env.window.ORBITA_INITIAL.bodies.find(b=>b.name==='Júpiter');
gasBody.environment.probe_pressure_bar=100;
calls.length=0;
assert(renderer.draw(target,gasBody,100,100,80,{time:0,light:[1,0,0]}));
assert(calls.some(c=>c[0]==='uniform1f'&&c[1]==='uLabSteam'&&c[2]===0));
console.log('Giant probe rendering OK: consulting a deep layer does not create a surface vapor overlay.');
let visualClock=1000;env.performance={now:()=>visualClock};
const earthVisual=env.window.ORBITA_INITIAL.bodies.find(b=>b.name==='Terra');
const event={id:'visual-1',survivor:earthVisual.id,normal:[0,1,0],time:0,energy_j:1e25};
renderer.observeImpacts({bodies:[earthVisual],events:[]},true);
renderer.observeImpacts({bodies:[earthVisual],events:[event]});
assert(renderer.hasActiveEffects(earthVisual.id));
visualClock=1500;calls.length=0;
earthVisual.environment.craters=[{time:0,diameter_km:300,energy_j:1e25,normal:[0,1,0]},{time:0,diameter_km:200,energy_j:1e24,normal:[1,0,0]}];
renderer.draw(target,earthVisual,100,100,80,{time:0,yaw:0,pitch:0});
assert(calls.some(c=>c[0]==='uniform1f'&&c[1]==='uBlastPower'&&c[2]>0));
const sites=calls.find(c=>c[0]==='uniform4fv'&&c[1]==='uCraterSites[0]')[2];
assert(sites[3]>0&&sites[7]>0);assert.equal(sites.length,32);
let overlayCalls=0;
const graphics=new Proxy({}, {get:(_,key)=>key==='createRadialGradient'||key==='createLinearGradient'?()=>({addColorStop(){}}):(...args)=>{overlayCalls++;for(const arg of args)if(typeof arg==='number')assert(Number.isFinite(arg));},set:()=>true});
renderer.drawImpactOverlay(graphics,earthVisual,100,100,80,{time:0,yaw:0,pitch:0});assert(overlayCalls>0);
overlayCalls=0;renderer.drawImpactOverlay(graphics,earthVisual,100,100,80,{time:0,yaw:Math.PI,pitch:0});assert.equal(overlayCalls,0,'Far-side explosions must not shine through the planet.');
renderer.observeImpacts({bodies:[earthVisual],events:[event]});assert.equal(renderer.activeImpacts(earthVisual.id).length,1);
renderer.observeImpacts({bodies:[earthVisual],events:[event]},true);assert(!renderer.hasActiveEffects(earthVisual.id));
renderer.observeImpacts({bodies:[earthVisual],events:[event]});assert(!renderer.hasActiveEffects(earthVisual.id));
renderer.observeImpacts({bodies:[earthVisual],events:[{...event,id:'visual-2'}]});visualClock+=R.IMPACT_DURATION+1000;assert(!renderer.hasActiveEffects(earthVisual.id));
console.log('Impact visuals OK: multiple saved crater sites, surface blast uniforms, finite overlay geometry, far-side occlusion, wall-clock expiry, event deduplication and no replay after load.');

// A historical globe must never replay the live impact animation.
calls.length=0;renderer.draw(target,earthVisual,100,100,80,{time:0,comparison:true});
assert(calls.some(c=>c[0]==='uniform1f'&&c[1]==='uBlastPower'&&c[2]===0));
for(const key of ['uBiosphere','uCities','uDust','uCivilDamage'])assert(calls.some(c=>c[0]==='uniform1f'&&c[1]===key&&Number.isFinite(c[2])));
console.log('Persistent visual uniforms and impact-free comparison rendering OK.');

// Restoration must rebuild GPU objects without losing live impacts or spin locks.
renderer.freezeRotation(earthVisual,5,'lab');
const lockedTime=renderer.rotationTime(earthVisual,20);
const originalProgram=renderer.program;
let prevented=false;contextEvents.webglcontextlost({preventDefault(){prevented=true;}});
assert(prevented);assert.equal(renderer.available,false);assert.equal(renderer.earthReady,false);
assert.equal(renderer.draw(target,earthVisual,0,0,100),false);
contextEvents.webglcontextrestored();
assert(renderer.available&&renderer.earthReady);assert.notEqual(renderer.program,originalProgram);
assert.equal(renderer.rotationTime(earthVisual,20),lockedTime);
assert.equal(renderer.activeImpacts(earthVisual.id).length,0,'Restoration must not replay old impacts.');
const moonTypes=new Set();
for(const name of ['Io','Europa','Ganymede','Callisto','Titan','Enceladus','Iapetus','Triton']){
 calls.length=0;const body={id:name,name,kind:'moon',color:'#c6cbd4',mass:1e-8,radius:1500};
 assert(renderer.draw(target,body,0,0,100,{time:0,light:[1,0,0]}));
 const p=R.profile(body);moonTypes.add(p.type);
 assert(calls.some(c=>c[0]==='uniform1f'&&c[1]==='uType'&&c[2]===p.type));
 assert(calls.some(c=>c[0]==='uniform1f'&&c[1]==='uSurfaceSeed'&&Number.isFinite(c[2])));
}
assert(moonTypes.size>=5);assert.notEqual(R.profile({name:'Mercúrio'}).type,R.profile({name:'Lua'}).type);
assert.notEqual(R.profile({name:'Phobos',kind:'moon'}).seed,R.profile({name:'Deimos',kind:'moon'}).seed);
assert.equal(R.profile({name:'Titã',kind:'moon'}).type,R.profile({name:'Titan',kind:'moon'}).type);
console.log('Surface materials and GPU recovery OK: distinct moon families/seeds, aliases, Mercury material, rebuilt resources and preserved rotation lock.');

const crops=[],output={drawImage(...args){crops.push(args.slice(1));}};
const world={id:'buffer-test',name:'Marte',kind:'planet',color:'#bb6644'};
renderer.draw(output,world,0,0,240,{time:0});const allocated=canvas.width;
renderer.draw(output,world,50,50,10,{time:0});
assert.equal(canvas.width,allocated,'Drawing a small moon must reuse the existing GPU allocation.');
const crop=crops.at(-1);assert.equal(crop.length,8);assert(crop[2]<allocated);
assert.equal(crop[1]+crop[3],canvas.height,'Source crop must follow WebGL bottom-left viewport coordinates.');
for(let i=0;i<30;i++)renderer.recordDrawCost(45);
renderer.draw(output,world,0,0,240,{time:0});assert(crops.at(-1)[2]<=384,'Expensive surface views must also receive adaptive resolution.');
console.log('GPU buffer regression OK: shared allocation, viewport crop and adaptive resolution outside impacts.');

// Cached materials upload once, invalidate paused previews and recover with GL.
env.window.ORBITA_PLANET_ASSETS.surfaces=Object.fromEntries(['Lua','Mercúrio','Ganymede','Callisto','Vênus','Titan'].map(name=>[name,'data:image/png;base64,material']));
const materialBody={id:'cached-moon',name:'Lua',kind:'moon',radius:1737,color:'#aaaaaa'};
calls.length=0;const beforeMaterial=renderer.materialRevision;
renderer.draw(target,materialBody,100,100,100,{time:0});
assert(calls.some(c=>c[0]==='uniform1f'&&c[1]==='uSurfaceReady'&&c[2]===1));
assert.equal(calls.filter(c=>c[0]==='generateMipmap').length,1);
assert(renderer.materialRevision>beforeMaterial,'A loaded map must refresh a paused inspection.');
for(let i=0;i<8;i++)renderer.draw(target,materialBody,100,100,100,{time:0,yaw:i*.1});
assert.equal(calls.filter(c=>c[0]==='generateMipmap').length,1,'Camera motion must not rebuild surface textures.');
for(const name of ['Júpiter','Saturno','Urano','Netuno','Vênus','Titan']){
 calls.length=0;renderer.draw(target,{name,kind:name==='Titan'?'moon':'planet',color:'#bb9977'},100,100,100,{time:0});
 assert(calls.some(c=>c[0]==='uniform1f'&&c[1]==='uSurfaceReady'&&c[2]===0),'The live atmosphere shader must not be bypassed by a cached '+name+' haze.');
}
contextEvents.webglcontextlost({preventDefault(){}});contextEvents.webglcontextrestored();assert.equal(renderer.surfaceTextures.size,0);
calls.length=0;renderer.draw(target,materialBody,100,100,100,{time:0});assert.equal(calls.filter(c=>c[0]==='generateMipmap').length,1);
console.log('Albedo cache OK: one upload per material, no regeneration while rotating, paused-view invalidation, live Venus/Titan haze and context restoration.');
// Atmospheric time remains independent of locked terrain and deterministic in comparisons.
const weatherBody={id:'weather-earth',name:'Terra',kind:'planet',color:'#88aaff'};
renderer.freezeRotation(weatherBody,7);
assert.equal(renderer.rotationTime(weatherBody,99),7);
assert.equal(renderer.weatherTime(weatherBody,{now:60000}),60);
assert.equal(renderer.weatherTime(weatherBody,{now:60000,comparison:true}),0);
assert.equal(renderer.weatherTime(weatherBody,{now:60000,bake:true}),0);
assert(renderer.weatherFrame(weatherBody,1000)!==renderer.weatherFrame(weatherBody,2000));
assert.equal(renderer.weatherFrame({name:'Lua'},2000),0);
renderer.reducedMotion=true;assert.equal(renderer.weatherTime(weatherBody,{now:60000}),0);assert.equal(renderer.weatherFrame(weatherBody,2000),0);renderer.reducedMotion=false;
// Exercise the same projected sizes and wheel limits as the live exploration scene.
const app=fs.readFileSync('static/app.js','utf8'),navigation={AU:149597870.7,realScale:false,systemRoot:'earth',width:1440,height:900,state:{bodies:[{id:'earth',radius:6371}]},following:false,selected:'earth',viewMode:'system',cameraTransition:null,targetDistance:.1};
vm.createContext(navigation);
vm.runInContext(app.slice(app.indexOf('function bodyVisualRadius('),app.indexOf('function bodyDisplayPosition('))+app.slice(app.indexOf('function zoom(factor)'),app.indexOf('function home()')),navigation);
const earthBody={kind:'planet',radius:6371};
const distant=navigation.bodyVisualRadius(earthBody,{scale:10000}),near=navigation.bodyVisualRadius(earthBody,{scale:15000000});
assert(near>400&&near>distant*5,'Exploration must permit a screen-filling planet beyond the old 65px cap.');
navigation.zoom(1e-9);assert(navigation.targetDistance>=6371/navigation.AU&&navigation.targetDistance<.0001,'Close zoom respects the focused physical radius.');
console.log('Weather and close exploration OK: independent animation, comparison, reduced motion, projected size and camera bounds.');

// Reproduce the Earth reservoir ceiling through the real intervention and draw path.
{
 const Lab=env.window.OrbitaLab,earth=JSON.parse(JSON.stringify(env.window.ORBITA_INITIAL.bodies.find(b=>b.name==='Terra')));
 const state={time:0,bodies:[earth]},area=4*Math.PI*(earth.radius*1000)**2;
 const waterUniform=()=>{calls.length=0;renderer.draw(target,earth,0,0,80,{time:0});return calls.find(c=>c[0]==='uniform1f'&&c[1]==='uLabWater')[2];};
 assert(waterUniform()<.001,'Original Earth keeps its geographic continents');
 const baseline=Lab.analyse(earth,state).coverage;
 Lab.apply(state,{target:earth.id,action:'water',liters:area*3800*1000*(1-baseline)*.5,water_temperature_c:20});
 const partial=waterUniform();assert(partial>.45&&partial<.55,'Added water fills the remaining dry fraction');
 Lab.apply(state,{target:earth.id,action:'water',liters:area*3800*1000,water_temperature_c:20});
 assert.equal(Lab.analyse(earth,state).coverage,1);assert.equal(waterUniform(),1,'Continents can all flood');
 assert.equal(renderer.impactMaterial(earth,[1,0,0]),'water');
 earth.environment.temperature_k=700;assert.equal(waterUniform(),0,'Vapor must not paint a liquid ocean');
 earth.environment.temperature_k=250;assert.equal(waterUniform(),0,'Frozen water must not paint a liquid ocean');
 earth.environment.temperature_k=288.15;earth.environment.dry_pressure_bar=0;
 let pixels;
 const software={window:{OrbitaLab:Lab},document:{createElement:()=>({addEventListener(){},getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(image){pixels=image.data;}})})}};
 vm.createContext(software);vm.runInContext(fs.readFileSync('static/planet-renderer.js','utf8'),software);
 const reserve=new software.window.OrbitaPlanetRenderer();reserve.surfaceMap=()=>({pixels:{width:1,height:1,data:new Uint8ClampedArray([120,160,60,255])}});
 for(const yaw of [0,1.5,3]){
  assert(reserve.draw(target,earth,0,0,32,{time:0,yaw}));let visible=0;
  for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]===255){visible++;assert(pixels[i+2]>pixels[i+1]+20&&pixels[i+1]>pixels[i]+20,'Flooded Canvas globe must hide all land colors');}
  assert(visible>100);
 }
 // Canvas must not paint a dry crater over a fully flooded surface.
 earth.environment.craters=[{time:0,diameter_km:100,energy_j:1e23,normal:[0,1,0]}];
 let craterPaints=0;
 const overlay=new Proxy({}, {get:(_,key)=>key==='createRadialGradient'?()=>{craterPaints++;return {addColorStop(){}};}:()=>{},set:()=>true});
 reserve.drawImpactOverlay(overlay,earth,0,0,80,{time:0});assert.equal(craterPaints,0);
 earth.environment.water_liters=0;earth.environment.base_water_liters=0;
 reserve.drawImpactOverlay(overlay,earth,0,0,80,{time:0});assert.equal(craterPaints,1,'Dry terrain still shows permanent craters');
 console.log('Earth flood OK: original continents, progressive inundation, full ocean, water impacts and phase changes.');
}
