const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const env={window:{},document:{createElement:()=>({width:0,height:0})}};
vm.createContext(env);vm.runInContext(fs.readFileSync('static/planet-renderer.js','utf8'),env);
const R=env.window.OrbitaPlanetRenderer,renderer=new R();
const earth={id:'earth',name:'Terra',kind:'planet',mass:3e-6,radius:6371},gas={...earth,name:'Júpiter',environment:{model:'giant'}};
renderer.earthPixels={width:2,height:1,data:new Uint8Array([120,150,50,255,10,45,110,255])};
assert.equal(renderer.impactMaterial(earth,[0,-1,0]),'rock');
assert.equal(renderer.impactMaterial(earth,[1,0,0]),'water');
assert.equal(renderer.impactMaterial(gas,[0,-1,0]),'gas');
assert.equal(renderer.impactMaterial({...earth,name:'Lua',environment:{dry_pressure_bar:0}},[0,1,0]),'vacuum');
const effect={point:[0,1,0],scale:.045,gravity:9.81,power:1,born:1000,event:{survivor:'earth',time:0,energy_j:1e25}};
for(let i=0;i<92;i++){
 assert.equal(R.ejectaPosition(effect,0,i),null);assert.equal(R.ejectaPosition(effect,20,i),null);
 const debris=R.ejectaPosition(effect,1,i);if(!debris)continue;
 assert(debris.height>0);assert(Math.abs(Math.hypot(...debris.position)-(1+debris.height))<1e-10);
 assert(debris.position.every(Number.isFinite));assert(debris.progress>0&&debris.progress<1);
 const later=R.ejectaPosition(effect,1.05,i);if(later)assert(later.progress>debris.progress);
}
const moon={...effect,gravity:1.62};
assert(R.ejectaPosition(moon,2,15).height>R.ejectaPosition(effect,2,15)?.height||!R.ejectaPosition(effect,2,15));
assert(R.isVisiblePoint([0,0,1]));assert(!R.isVisiblePoint([0,0,-1]));assert(R.isVisiblePoint([1.1,0,.2]));
renderer.impactVisuals.set('event',effect);renderer.freezeRotation(earth,0,'lab');
const first=renderer.impactView(earth,1000),growing=renderer.impactView(earth,5500);
assert.equal(first.stage,'APROXIMAÇÃO');assert(first.zoom>growing.zoom);
assert(first.center.every(Number.isFinite));assert(first.zoom>=2.4&&first.zoom<=10);
assert.equal(renderer.impactView(earth,25000),null);
const shader=R.fragmentShader;
assert(shader.includes('impactVolume'));assert(shader.includes('surfaceZ'));assert(shader.includes('uBlastMaterial'));assert(shader.includes('uViewOffset'));
console.log('Impact cinema OK: material classification, ballistic 3D ejecta, gravity scaling, ground occlusion, camera stages/zoom and volume shader contract.');

for(const normal of [[0,1,0],[0,0,1],[0,0,-1]]){
 const blast={...effect,point:normal};
 assert.equal(R.impactFront(blast,-1,0),null);assert.equal(R.impactFront(blast,18,0),null);
 for(const age of [.01,.5,2,10])for(let i=0;i<=96;i++){
  const p=R.impactFront(blast,age,i/96*Math.PI*2);
  assert(p.every(Number.isFinite));assert(Math.hypot(...p)>1&&Math.hypot(...p)<1.01);
 }
 const start=R.impactFront(blast,2,0),end=R.impactFront(blast,2,2*Math.PI);
 assert(Math.hypot(...start.map((v,k)=>v-end[k]))<1e-12);
}
assert(!fs.readFileSync('static/index.html','utf8').includes('id="lab-open"'));
console.log('Impact front OK: spherical geometry, polar stability, closed seam, finite lifetime and zoom-only laboratory entry.');
