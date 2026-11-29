const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
let uploads=0;
const env={window:{},document:{createElement(){return {getContext(){return {
 createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};},
 putImageData(image){uploads++;assert(image.data.some((v,i)=>i%4===3&&v>0));assert.equal(image.data[3],0);}
};}};}},performance:{now:()=>0}};
vm.createContext(env);vm.runInContext(fs.readFileSync('static/planet-renderer.js','utf8'),env);
const R=env.window.OrbitaPlanetRenderer,renderer=new R();
const hot=renderer.debrisDustSprite(true),cold=renderer.debrisDustSprite(false);
assert.notEqual(hot,cold);assert.equal(renderer.debrisDustSprite(true),hot);assert.equal(renderer.debrisDustSprite(false),cold);assert.equal(uploads,2,'Dust materials upload once, never per frame');
const disk=Array.from({length:24},(_,i)=>({batch:'visual',group:Math.floor(i/8),born:0,condense:100,settle:2,period:.4,a:[2.1,3.8,5.6][Math.floor(i/8)],chunk_radius:.08,mean:i%8*Math.PI/4,u:[1,0,0],v:[0,1,0]}));
const body={id:'host',impact_disk:disk,radius:6371};
function capture(time,quality,front){
 renderer.qualityLevel=quality;const samples=[];
 const context={globalAlpha:1,save(){},restore(){},drawImage(sprite,...coordinates){
  assert(coordinates.every(Number.isFinite));assert(coordinates[2]>0&&coordinates[3]>0);
  assert(this.globalAlpha>=0&&this.globalAlpha<=1);
  samples.push([sprite===hot?'hot':'cold',this.globalAlpha,...coordinates]);
 }};
 renderer.drawDebrisStreams(context,body,500,350,80,{time,yaw:.7,pitch:.5},front);return samples;
}
assert.equal(capture(0,0,false).length+capture(0,0,true).length,0,'Dust emerges continuously from actual contact');
for(const time of [.001,.2,1,25,65,99.999,100,200]){
 const front=capture(time,0,true),back=capture(time,0,false);
 assert.deepEqual(front,capture(time,0,true),'Paused and saved times reproduce the same density');
 const high=front.length+back.length,low=capture(time,2,true).length+capture(time,2,false).length;
 assert(high<8000,'Bounded full-quality dust budget');assert(low<high&&low<2500,'Low tier meaningfully reduces dust work');
}
console.log('Debris dust OK: cached mineral texture, finite density, deterministic replay, continuous birth and adaptive sample budgets.');

// Repeated collisions retain old rings; a moon uses its batch, never its duplicate name.
const draws=[];renderer.draw=(g,b,x,y,r,options)=>{draws.push({b,options});return true;};renderer.drawImpactOverlay=()=>{};
const context=new Proxy({}, {get:(_,key)=>key==='createRadialGradient'?()=>({addColorStop(){}}):()=>{},set:()=>true});
const packet={...disk[8],batch:'new'};
const oldMoon={id:'old-8',name:'Lua de impacto 1',parent:'host',radius:10,impact_origin:{batch:'old',group:1},position:[.001,0,0]};
const newMoon={...oldMoon,id:'new-8',radius:100,impact_origin:{batch:'new',group:1}};
renderer.drawGenesis(context,{...body,position:[0,0,0],impact_disk:[disk[0]]},[oldMoon,newMoon],0,0,100,{time:100,orbitTime:.7,disk:[packet]});
assert(draws.some(d=>d.b.id==='new-8'&&d.options.time===.7),'Final moon uses current batch and slow presentation rotation');
assert(draws.find(d=>d.b.id==='host').b.impact_disk.some(p=>p.batch==='visual'),'Previous inner rings remain visible');
assert.equal(draws.find(d=>d.b.id==='new-8').options.fragmentHeat,.16,'Formation has no abrupt white flash at completion');
console.log('Moon presentation OK: repeated-impact identity, persistent previous rings, slow rotation and continuous completion heat.');

const contacts=[1,2].map(id=>({id:String(id),time:id,radius:.08,position:[2,0,0]}));
const merged={id:'planet',lunar_contacts:contacts},snapshot={bodies:[merged]};
renderer.observeImpacts(snapshot,true,false);
assert.equal(renderer.lunarFlashes.size,2);
const starts=[...renderer.lunarFlashes.values()].map(f=>f.start);
assert(starts[1]>starts[0]);
let sparks=0;
const flashContext=new Proxy({}, {get:(_,key)=>key==='createRadialGradient'?()=>({addColorStop(){}}):key==='stroke'?()=>sparks++:()=>{},set:()=>true});
for(const front of [false,true])renderer.drawDebris(flashContext,merged,0,0,50,{now:starts[0]+50},front);
assert.equal(sparks,16,'First contact remains visible after the disk disappears');
renderer.observeImpacts(snapshot);assert.deepEqual([...renderer.lunarFlashes.values()].map(f=>f.start),starts);
renderer.observeImpacts(snapshot,true);assert.equal(renderer.lunarFlashes.size,0);

// Replay a batch delivered in separate updates while the first encounter is on screen.
const pair={id:'p20',survivor:'p19',time:9.83,position:[0,2,0],tangent:[1,0,0],
 radius:.05,survivor_radius:.05,approach_sign:1};
const follow={...pair,id:'p21',time:9.84,survivor_radius:Math.cbrt(2)*.05};
const accreting={id:'host',lunar_contacts:[pair]};
renderer.observeImpacts({bodies:[accreting]});
accreting.lunar_contacts.push(follow);renderer.observeImpacts({bodies:[accreting]});
const encounters=[...renderer.lunarFlashes.values()];
assert.equal(encounters[1].start-encounters[0].start,1800);
function countRocks(progress,light){
 const rocks=[],ctx={save(){},restore(){},beginPath(){},moveTo(x,y){this.first=[x,y];},lineTo(){},closePath(){},arc(){},
  fill(){if(this.fillStyle==='#c5b49e')rocks.push(this.first);}};
 for(const front of [false,true])renderer.drawDebris(ctx,accreting,0,0,100,{now:progress*1800,light},front);
 return rocks;
}
assert.equal(countRocks(.1).length,2);
assert.equal(countRocks(.8).length,1);
assert.deepEqual(countRocks(.1,[1,0,0]),countRocks(.1,[-1,0,0]));
renderer.observeImpacts({bodies:[accreting]},true);
assert.equal(renderer.lunarFlashes.size,0,'Loading a save does not replay old encounters');

const directed={point:[1,0,0],streamDirection:[.6,.8,0],scale:.12};
const grainIndex=18;
const landing=R.ejectaLanding(directed,grainIndex);
const delaySeed=Math.sin((grainIndex+70)*127.1+311.7)*43758.5453;
const launchDelay=.05+(delaySeed-Math.floor(delaySeed))*.35;
const start=R.ejectaPosition(directed,launchDelay+1e-6,grainIndex).position;
assert(Math.abs(start[1]/(start[0]-1)-.8/.6)<1e-4);
assert(landing.position.every(Number.isFinite));
assert.equal(R.ejectaPosition(directed,landing.age+1e-6,grainIndex),null);

const datedImpact={id:'early',survivor:'planet',time:1,ejected_mass_solar:1e-8};
renderer.impactVisuals.set(datedImpact.id,{event:datedImpact,born:0});
renderer.knownImpacts.add(datedImpact.id);
renderer.observeImpacts({time:31,bodies:[merged],events:[datedImpact]});
assert.equal(renderer.activeImpacts('planet',0).length,0,'A calendar jump shows the current disk without replaying the contact');
