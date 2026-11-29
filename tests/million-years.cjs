const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const ctx={window:{},performance:{now:()=>0}};vm.createContext(ctx);
for(const n of ['initial-state','lab-profiles','lab','collisions','local-engine'])vm.runInContext(fs.readFileSync(`static/${n}.js`,'utf8'),ctx);
const sim=new ctx.window.OrbitaLocalSimulation();
const before=sim.state.time;
assert.throws(()=>sim.request('time-jump',{years:10000001}));assert.equal(sim.state.time,before);
const target=sim.state.bodies.find(b=>b.name==='Terra').id;
assert.throws(()=>sim.request('lab-action',{target,action:'game_evolve',years:10000001}));
let progress=0;sim.onTimeProgress=p=>progress=p.percent;
sim.request('lab-action',{target,action:'game_evolve',years:10000000});
assert.equal(sim.state.time-before,3652500000);assert.equal(progress,100);
for(const b of sim.state.bodies){assert(b.position.every(Number.isFinite));if(b.environment)assert(Math.abs(b.environment.civilization.years-10000000)<.01);}
sim.request('load',sim.request('state'));assert.equal(sim.state.time-before,3652500000);
const app=fs.readFileSync('static/app.js','utf8'),calendar=app.slice(app.indexOf('const SIMULATION_EPOCH_MS'),app.indexOf('const compact ='));
vm.runInContext(calendar+';globalThis.result=simulationCalendar(3652500000,"2000-01-01T12:00:00Z");',ctx);
assert(ctx.result.date.includes('10002205'));assert(ctx.result.iso.startsWith('+10002205-'));
console.log('Ten-million-year jump OK: bounds, shared clock, finite orbits, progress, save/load and extended Gregorian calendar.');
