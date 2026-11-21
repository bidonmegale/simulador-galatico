const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const elements=new Map(),element=id=>{if(!elements.has(id))elements.set(id,{hidden:false,value:0,textContent:'',classList:{toggle(){}},addEventListener(){},setAttribute(){},focus(){}});return elements.get(id);};
const env={window:{},document:{getElementById:element,body:element('body'),createElement:()=>({})},performance:{now:()=>0},Intl,console};
vm.createContext(env);
for(const file of ['initial-state','lab-profiles','lab','collisions','local-engine','planet-renderer','genesis'])vm.runInContext(fs.readFileSync('static/'+file+'.js','utf8'),env);
module.exports=(async()=>{
 const sim=new env.window.OrbitaLocalSimulation(),R=env.window.OrbitaPlanetRenderer,renderer=new R();
 const samples=[],frames=[];renderer.drawGenesis=(g,body,bodies,x,y,r,options)=>{assert(r>0);assert([x,y,r,options.time].every(Number.isFinite));samples.push(options);frames.push({x,y,r,options});};
 const earth=sim.state.bodies.find(b=>b.name==='Terra'),moon=sim.state.bodies.find(b=>b.name==='Lua');
 const mass=sim.state.bodies.reduce((n,b)=>n+b.mass,0);
 sim.request('collision-launch',{source:moon.id,target:earth.id,speed:12,angle:25});
 const api=async(path,data)=>sim.request(path,data),director=env.window.createOrbitaGenesis({getState:()=>sim.state,api,renderer});
 director.start(earth.id,moon.id);assert(director.active);assert(director.rate(sim.state)<.1);
 let now=0;const frame=()=>{now+=100;director.render({},1440,960,now);};
 frame();assert.equal(element('genesis-phase').textContent,'Encontro de mundos');
 for(let i=0;i<100&&!sim.state.collision_count;i++)sim.advance(.01);
 renderer.observeImpacts(sim.state);frame();assert.equal(element('genesis-phase').textContent,'O instante da ruptura');
 const pausedTime=sim.state.time;sim.state.paused=true;for(let i=0;i<100;i++)frame();
 assert.equal(sim.state.time,pausedTime);assert.equal(element('genesis-phase').textContent,'O instante da ruptura');
 sim.state.paused=false;for(let i=0;i<160;i++)frame();assert.equal(element('genesis-evolve').disabled,false);
 await element('genesis-evolve').onclick();assert.equal(director.rate(sim.state),0);
 let sawGather=false;
 for(let i=0;i<1800;i++){
  frame();await Promise.resolve();await Promise.resolve();await Promise.resolve();
  if(element('genesis-phase').textContent==='A gravidade reúne')sawGather=true;
  if(element('genesis-moons').textContent==='2 / 2')break;
 }
 assert(sawGather);assert.equal(element('genesis-moons').textContent,'2 / 2');
 const closeups=frames.filter(f=>f.options.time>365.25*45&&f.options.time<365.25*59);
 assert(closeups.some(f=>f.r>180),'Late moon mergers get a real close-up instead of remaining tiny beside the planet');
 for(const f of closeups)assert(f.r<400,'Merger close-up has a bounded magnification');
 const finaleTime=sim.state.time;for(let i=0;i<50;i++){frame();await Promise.resolve();}
 assert.equal(sim.state.time,finaleTime,'The finale cannot advance the physical calendar');assert(sim.state.paused);
 assert(Math.abs(sim.state.bodies.reduce((n,b)=>n+b.mass,0)-mass)<1e-14);
 assert.equal(sim.state.bodies.filter(b=>b.debris).length,8);
 const end=samples.at(-1).orbitTime;frame();assert.equal(samples.at(-1).orbitTime,end,'Completed observation remains still');
 sim.request('load',sim.request('state'));assert.equal(sim.state.bodies.filter(b=>b.name.startsWith('Lua de impacto')).length,2);
 element('genesis-exit').onclick();assert(!director.active);assert.equal(director.rate(sim.state),null);
 console.log('Genesis OK: approach pacing, actual contact, paused choreography, accelerated whole-system evolution, two moons, mass conservation, persistence and exit.');
 // The shared giant overlay must render finite geometry throughout its lifetime.
 const g=new Proxy({}, {get:(_,key)=>key.startsWith('create')?()=>({addColorStop(){}}):(...args)=>{for(const a of args)if(typeof a==='number')assert(Number.isFinite(a),key);},set:()=>true});
 renderer.available=true;
 const effect={giant:true,born:0,contactScale:.27,scale:.2,power:1,gravity:9.81,point:[0,1,0],event:{survivor:'host',time:0}};
 renderer.impactVisuals.set('giant',effect);
 for(const reduced of [false,true])for(const quality of [0,2])for(const seconds of [0,.02,.5,2,4,7,10,12]){
  renderer.reducedMotion=reduced;renderer.qualityLevel=quality;
  renderer.drawImpactOverlay(g,{id:'host',name:'Terra',kind:'planet',mass:3e-6,radius:6371},0,0,200,{now:seconds*1000});
 }
 console.log('Genesis overlay OK: giant crowns and ballistic shards, all phases, quality tiers and reduced motion.');
})();

// Camera motion is continuous, pause-deterministic, and completely optional.
const camera=env.window.OrbitaGenesisCamera;
const before=camera({width:1440,height:960,seconds:6}),contact=camera({width:1440,height:960,seconds:6,contact:0});
assert(Math.abs(before.radius-contact.radius)<1e-10);assert(Math.abs(before.yaw-contact.yaw)<1e-10);
for(const t of [2,6,10,20,60])assert.equal(camera({width:1440,height:960,seconds:6+t,contact:t}).radius,contact.radius,'The planet cannot visually shrink while the magma spreads');
assert(camera({width:1440,height:960,seconds:26,contact:20,diskReveal:1}).radius<contact.radius,'Reveal the disk only during requested accretion');
for(let t=0;t<=20;t+=.05){
 const params={width:390,height:844,seconds:6+t,contact:t,progress:.4};
 const frame=camera(params),next=camera({...params,seconds:6+t+1e-5,contact:t+1e-5});
 for(const key of ['radius','x','y','yaw','pitch']){assert(Number.isFinite(frame[key]));assert(Math.abs(frame[key]-next[key])<.01);}
 assert.deepEqual(frame,camera(params));
 const free=camera({...params,manual:true,yaw:.81,pitch:.31}),reduced=camera({...params,reduced:true,yaw:.81,pitch:.31});
 assert.equal(free.yaw,.81);assert.equal(free.pitch,.31);assert.equal(reduced.yaw,.81);assert.equal(reduced.pitch,.31);
}
// Destroyed body plates tile the original image and only then separate.
const shard=env.window.OrbitaPlanetRenderer.giantShard;
const shards=Array.from({length:12},(_,i)=>shard([1,0,0],[0,1,0],.27,0,i));
let area=0;for(const s of shards){const p=s.polygon;for(let i=0;i<p.length;i++)area+=(p[i][0]*p[(i+1)%p.length][1]-p[(i+1)%p.length][0]*p[i][1])/2;}
assert(Math.abs(area-4.84)<1e-10,'Plates cover the complete source image without lost area');
for(let i=0;i<12;i++)for(const t of [0,.1,1,2,2.5,4]){
 const s=shard([1,0,0],[0,1,0],.27,t,i);assert(s.position.every(Number.isFinite));assert(s.fade>=0&&s.fade<=1);
 if(t>=2.5)assert.equal(s.fade,0);assert.deepEqual(s,shard([1,0,0],[0,1,0],.27,t,i));
}
console.log('Cinematic direction OK: continuous camera, manual/reduced motion, complete irregular partition, deterministic shattering and expiry.');

// Thermal presentation is a local copy; actual impact damage remains immediate.
{
 const renderer=new env.window.OrbitaPlanetRenderer(),drawn=[];
 renderer.draw=(g,body)=>{drawn.push(body);return true;};renderer.drawImpactOverlay=()=>{};
 const g=new Proxy({}, {get:()=>()=>{},set:()=>true});
 const body={id:'test',radius:6371,environment:{temperature_k:6000,impact_dust:.8}};
 renderer.drawGenesis(g,body,[],0,0,100,{contactSeconds:0,thermalStart:{temperature:288,dust:0}});
 assert(Math.abs(drawn[0].environment.temperature_k-288)<1e-9);assert.equal(body.environment.temperature_k,6000);
 renderer.drawGenesis(g,body,[],0,0,100,{contactSeconds:10,thermalStart:{temperature:288,dust:0}});
 assert.equal(drawn[1].environment.temperature_k,6000);assert.equal(body.environment.impact_dust,.8);
 console.log('Cinematic thermal transition OK: gradual appearance, unchanged physical heat/damage and exact final state.');
}
