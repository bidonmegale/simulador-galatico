const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const env={window:{},performance:{now:()=>0}};vm.createContext(env);
for(const name of ['initial-state','lab-profiles','lab','collisions','local-engine','planet-renderer','impact-comparison'])
 vm.runInContext(fs.readFileSync('static/'+name+'.js','utf8'),env);
const {OrbitaImpactComparison:study,OrbitaPlanetRenderer:R,OrbitaCollisions:C,OrbitaLocalSimulation:Sim}=env.window;
const initial=JSON.stringify(env.window.ORBITA_INITIAL),distance=(a,b)=>Math.hypot(...a.map((v,k)=>v-b[k]));
for(const planetary of [false,true]){
 const front=study.encounter(planetary,0),grazing=study.encounter(planetary,65);
 assert.equal(front.effect.giant,planetary);
 assert(front.effect.obliquity<1e-6);
 assert(Math.abs(grazing.effect.obliquity-Math.sin(65*Math.PI/180))<1e-5);
 assert(Math.abs(front.event.speed_kms-grazing.event.speed_kms)<.001);
 assert(distance(front.event.normal,grazing.event.normal)<1e-8);
 assert(distance(front.path.at(-1),grazing.path.at(-1))>.2);
 for(const shot of [front,grazing]){
  assert.equal(R.impactAge(shot.effect,0),0);
  const diskMass=shot.event.ejected_mass_solar;
  assert(Math.abs(shot.before.mass+shot.source.mass-shot.after.mass-diskMass)<1e-18);
  assert(Math.abs(Math.hypot(...shot.path[0])-(1+shot.source.radius/shot.before.radius))<1e-8);
  assert.deepEqual(C.validate({events:[shot.event]}).events[0].incoming_kms,shot.event.incoming_kms);
 }
 if(planetary){
  assert(R.impactStrain(grazing.effect,1)<R.impactStrain(front.effect,1));
  assert(distance(R.debrisFlight(front.after.impact_disk[4],.003),R.debrisFlight(grazing.after.impact_disk[4],.003))>.02);
 }else{
  assert(distance(R.ejectaPosition(front.effect,1,6).position,R.ejectaPosition(grazing.effect,1,6).position)>.03);
 }
}
assert.equal(JSON.stringify(env.window.ORBITA_INITIAL),initial);
const sim=new Sim(),earth=sim.state.bodies.find(b=>b.name==='Terra'),moon=sim.state.bodies.find(b=>b.name==='Lua');
sim.request('collision-launch',{target:earth.id,source:moon.id,angle:25,speed:12});sim.advance(.05);
const snapshot=sim.request('state'),velocity=snapshot.events[0].incoming_kms,drift=earth.environment.craters.at(-1).downrange;
sim.request('load',snapshot);
assert.deepEqual(sim.state.events[0].incoming_kms,velocity);
assert.deepEqual(sim.state.bodies.find(b=>b.id===earth.id).environment.craters.at(-1).downrange,drift);
const invalid=JSON.parse(JSON.stringify(snapshot));invalid.events[0].incoming_kms=[1,2];
assert.throws(()=>sim.request('load',invalid));
delete snapshot.events[0].incoming_kms;
for(const b of snapshot.bodies){for(const c of b.environment?.craters||[])delete c.downrange;if(b.debris)delete b.debris.obliquity;}
sim.request('load',snapshot);
console.log('Impact comparison OK: four isolated encounters, equal contact point/speed, radial and grazing flight, deposition, mass and legacy saves.');
