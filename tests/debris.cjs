const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const env={window:{},performance:{now:()=>0}};vm.createContext(env);
for(const file of ['initial-state.js','lab-profiles.js','lab.js','collisions.js','local-engine.js'])vm.runInContext(fs.readFileSync('static/'+file,'utf8'),env);
const sim=new env.window.OrbitaLocalSimulation(),earth=sim.state.bodies.find(b=>b.name==='Terra'),moon=sim.state.bodies.find(b=>b.name==='Lua');
const total=()=>sim.state.bodies.reduce((n,b)=>n+b.mass,0),before=total(),earthMass=earth.mass;
sim.request('collision-launch',{source:moon.id,target:earth.id,speed:12,angle:25});
assert(!moon.catalog);assert(moon.disruptive);
for(let i=0;i<10&&!sim.state.collision_count;i++)sim.advance(.05);
assert.equal(sim.state.collision_count,1);assert(!sim.state.bodies.some(b=>b.id===moon.id));
assert.equal(sim.state.bodies.filter(b=>b.debris).length,24);
assert(earth.mass<earthMass,'Impact must excavate some of the target');
assert(Math.abs(total()-before)<1e-14,'Mass must survive ejection');
assert(earth.impact_disk.length===24);
assert(earth.environment.craters.at(-1).fracture_radius>.3);
assert(earth.environment.craters.at(-1).diameter_km>earth.radius*.2,'Giant impact leaves a visible excavation basin');
const saved=sim.request('state');sim.request('load',saved);assert.equal(sim.state.bodies.filter(b=>b.debris).length,24);
assert(sim.state.bodies.find(b=>b.id===earth.id).environment.craters.at(-1).fracture_radius>.3);
const bad=JSON.parse(JSON.stringify(saved));bad.bodies.find(b=>b.debris).debris.settle=0;assert.throws(()=>sim.request('load',bad));
sim.advanceYears(100);
assert.equal(sim.state.bodies.filter(b=>b.debris).length,8);
assert.equal(sim.state.bodies.filter(b=>b.name.startsWith('Lua de impacto')).length,2);
assert(Math.abs(total()-before)<1e-14,'Mass must survive accretion');
assert(sim.state.bodies.every(b=>[...b.position,...b.velocity,b.mass,b.radius].every(Number.isFinite)));
sim.request('load',sim.request('state'));assert.equal(sim.state.bodies.filter(b=>b.debris).length,8);
assert.throws(()=>sim.request('collision-launch',{source:earth.id,target:earth.id}));
// Test instantaneous ejection momentum independent of later Kepler approximation.
const C=env.window.OrbitaCollisions,host={id:'h',name:'Host',kind:'planet',mass:3e-6,radius:6371,color:'#aabbcc',position:[0,0,0],velocity:[.001,0,0]},projectile={id:'p',name:'Moon',kind:'moon',mass:3.7e-8,radius:1737,color:'#aabbcc',position:[.00004,0,0],velocity:[-.006,0,0],disruptive:true};
const state={bodies:[host,projectile],time:0,collision_count:0},momentum=host.mass*host.velocity[0]+projectile.mass*projectile.velocity[0];
C.fuse(state,new Map(state.bodies.map(b=>[b.id,[...b.position]])),.01);
for(let k=0;k<3;k++)assert(Math.abs(state.bodies.reduce((n,b)=>n+b.mass*b.velocity[k],0)-(k===0?momentum:0))<1e-22);
console.log('Debris OK: lunar launch, excavation, mass/momentum at ejection, persistent ring, two moons, save/load, validation and long jumps.');

// Repeated impacts can produce identically named moons; each retains its own
// batch through condensation and save/load, including after an earlier moon
// is itself used as the next projectile.
{
 const repeated=new env.window.OrbitaLocalSimulation();repeated.request('load',sim.request('state'));
 const target=repeated.state.bodies.find(b=>b.name==='Terra'),launched=repeated.state.bodies.find(b=>b.name==='Lua de impacto 1');
 const older=repeated.state.bodies.find(b=>b.name==='Lua de impacto 2'),oldBatch=older.impact_origin.batch;
 const sum=()=>repeated.state.bodies.reduce((n,b)=>n+b.mass,0),mass=sum();
 assert.equal(launched.impact_origin.group,1);assert.equal(older.impact_origin.group,2);
 repeated.request('collision-launch',{source:launched.id,target:target.id,speed:12,angle:25});
 for(let i=0;i<20&&repeated.state.collision_count<2;i++)repeated.advance(.05);
 assert.equal(repeated.state.collision_count,2);
 const newerBatch=target.impact_disk.find(p=>p.group===2).batch;assert.notEqual(newerBatch,oldBatch);
 repeated.advanceYears(100);repeated.request('load',repeated.request('state'));
 const twins=repeated.state.bodies.filter(b=>b.parent===target.id&&b.name==='Lua de impacto 2');
 assert.equal(twins.length,2);assert.equal(new Set(twins.map(b=>b.impact_origin.batch)).size,2);
 assert(twins.some(b=>b.id===older.id&&b.impact_origin.batch===oldBatch));
 assert(twins.some(b=>b.impact_origin.batch===newerBatch));
 assert(Math.abs(sum()-mass)<1e-14,'Repeated impacts preserve mass');
 const current=repeated.request('state'),invalid=JSON.parse(JSON.stringify(current));
 invalid.bodies.find(b=>b.impact_origin).impact_origin.group=9;assert.throws(()=>repeated.request('load',invalid));
 const legacy=JSON.parse(JSON.stringify(current));for(const b of legacy.bodies)delete b.impact_origin;
 repeated.request('load',legacy);assert.equal(repeated.state.bodies.filter(b=>b.name==='Lua de impacto 2').length,2,'Legacy saves without origin remain readable');
 console.log('Repeated impact identity OK: distinct batches, stable IDs, mass, serialization, validation and legacy saves.');
}

vm.runInContext(fs.readFileSync('static/planet-renderer.js','utf8'),env);
const draw=env.window.OrbitaPlanetRenderer.prototype.drawDebris,points=[];
const context={moveTo(...v){assert(v.every(Number.isFinite));},lineTo(...v){assert(v.every(Number.isFinite));},closePath(){},save(){},restore(){},beginPath(){},fill(){},arc(...args){assert(args.every(Number.isFinite));points.push(args);}};
const parent=sim.state.bodies.find(b=>b.id===earth.id);
for(const front of [false,true])draw.call({},context,parent,200,200,40,{time:sim.state.time,yaw:.4,pitch:.7},front);
assert.equal(points.length,8*env.window.OrbitaPlanetRenderer.DEBRIS_GRAINS,'Every persistent ring particle must appear in exactly one depth pass');
console.log('Debris rendering OK: finite geometry and complementary front/back passes.');

const family=new env.window.OrbitaLocalSimulation(),jupiter=family.state.bodies.find(b=>b.name==='Júpiter'),terrestrial=family.state.bodies.find(b=>b.name==='Terra');
const satellite=family.state.bodies.find(b=>b.name==='Lua'),familyMass=family.state.bodies.reduce((n,b)=>n+b.mass,0);
family.request('collision-launch',{source:terrestrial.id,target:jupiter.id,speed:50,angle:0});
for(let i=0;i<20&&!family.state.collision_count;i++)family.advance(.05);
assert(family.state.collision_count>0);assert(family.state.bodies.some(b=>b.id===satellite.id&&b.parent===jupiter.id));
assert(Math.abs(family.state.bodies.reduce((n,b)=>n+b.mass,0)-familyMass)<1e-14);
family.request('load',family.request('state'));
console.log('Planet launch OK: original satellites survive, reparent and retain their mass.');

// Flight begins at contact with finite nonzero velocity, independent of cooling.
const flight=env.window.OrbitaPlanetRenderer.debrisFlight;
for(let j=0;j<8;j++){
 const packet={born:7,period:.4,mean:j*Math.PI/4-2*Math.PI*7/.4,a:3.8,u:[1,0,0],v:[0,1,0],settle:2};
 const start=flight(packet,7),dt=1e-7,next=flight(packet,7+dt);
 assert(Math.hypot(start[0]-1,start[1],start[2])<1e-12);
 const velocity=next.map((x,k)=>(x-start[k])/dt);
 assert(velocity[0]>0&&velocity[1]>0,'Immediate outward and tangential launch');
 for(let i=0;i<=200;i++){
  const time=7+i*.004,p=flight(packet,time);
  assert(p.every(Number.isFinite));
  assert.deepEqual(p,flight({...packet,settle:200},time),'Cooling cannot delay trajectory');
 }
 const age=packet.period*8,p=flight(packet,7+age),phase=packet.mean+2*Math.PI*(7+age)/packet.period;
 assert(Math.hypot(p[0]-packet.a*Math.cos(phase),p[1]-packet.a*Math.sin(phase),p[2])<1e-8,'Flight joins its catalog orbit');
}
console.log('Ejecta flight OK: immediate velocity, continuous finite motion, cooling independence and orbital convergence.');

// Distributed material becomes one nucleus per group, preserving visual volume.
const aggregate=env.window.OrbitaPlanetRenderer.debrisAccretion;
const disk=Array.from({length:8},(_,i)=>({batch:'test',group:1,born:0,condense:100,chunk_radius:.1,mean:i*Math.PI/4}));
for(const t of [0,10])assert.equal(aggregate(disk[0],disk,t).radius,0,'No finished moon at impact');
let previous=0;
for(const time of [20,40,60,80,99,100]){
 const a=aggregate(disk[0],disk,time);
 assert(a.radius>=previous);previous=a.radius;
 assert(Math.abs(a.radius**3+8*.1**3*(1-a.fraction)-8*.1**3)<1e-12);
 assert.equal(a.leader,disk[0]);
}
assert(Math.abs(previous-.2)<1e-12,'Final radius matches physical merger');
assert.equal(aggregate({...disk[0],group:0},disk,10000).radius,0,'Inner ring stays particulate');
assert.equal(aggregate({...disk[0],batch:'other'},disk,0).fraction,0);
console.log('Accretion OK: debris-only onset, progressive nucleus, conserved volume and persistent inner ring.');


const structure=env.window.OrbitaPlanetRenderer.debrisStructure;
const stages=[[25,8],[54,4],[77,2],[100,1]];
for(const [time,count] of stages){
 const parts=disk.map(p=>structure(p,disk,time));
 assert.equal(parts.filter(p=>p.radius>1e-6).length,count,'Hierarchical nucleus count');
 const mass=parts.reduce((sum,p)=>sum+p.radius**3,0);
 assert(Math.abs(mass-8*.1**3*aggregate(disk[0],disk,time).fraction)<1e-12,'Merger conserves volume');
}
for(let t=0;t<=100;t+=.5){
 const parts=disk.map(p=>structure(p,disk,t));
 const total=parts.reduce((sum,p)=>sum+p.radius**3,0);
 assert(Math.abs(total-8*.1**3*aggregate(disk[0],disk,t).fraction)<1e-12);
 for(const p of disk){
  const left=structure(p,disk,t-1e-6),right=structure(p,disk,t+1e-6);
  assert(Math.abs(left.mean-right.mean)<1e-5,'No position jump at merger boundaries');
 }
}
for(const p of disk)assert(Math.abs(structure(p,disk,100).mean-disk[0].mean)<1e-12,'Dust converges to final moon');
console.log('Hierarchical accretion OK: 8 → 4 → 2 → 1, continuous mergers, conserved volume, shared final orbit.');


const grainSample=env.window.OrbitaPlanetRenderer.debrisGrain;
const packet={...disk[0],a:3.8,period:.4,settle:2,u:[1,0,0],v:[0,1,0]};
const phase={mean:packet.mean,fraction:0};
const cloud=Array.from({length:72},(_,i)=>grainSample(packet,phase,.1,i));
assert(cloud.every(g=>g.world.every(Number.isFinite)));
assert(new Set(cloud.map(g=>g.size)).size>60,'Distinct grain sizes');
assert(Math.max(...cloud.map(g=>g.world[2]))-Math.min(...cloud.map(g=>g.world[2]))>.05,'Plume has depth');
for(let i=0;i<72;i++){
 assert.deepEqual(grainSample(packet,phase,.1,i),grainSample(packet,phase,.1,i),'Paused/save replay is deterministic');
 const end=grainSample(packet,{mean:0,fraction:1},100,i);
 assert.equal(end.remaining,0);
}
console.log('Debris plume OK: diverse sizes, 3D thickness, deterministic motion and dust removal at accretion.');
