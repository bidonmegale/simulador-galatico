const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const env={window:{}};vm.createContext(env);for(const file of ['star-catalog','galaxy-renderer'])vm.runInContext(fs.readFileSync(`static/${file}.js`,'utf8'),env);
const R=env.window.OrbitaGalaxyRenderer,renderer=new R();assert.equal(renderer.catalog.length,136);assert.equal(renderer.structural.length,6500);
const sirius=renderer.catalog.find(s=>s.name==='Sirius'),vega=renderer.catalog.find(s=>s.name==='Vega');assert(sirius&&vega);
const source=env.window.ORBITA_STAR_CATALOG.stars.find(s=>s.name==='Sirius'),transformed=R.toGalactic(source.equatorial_pc);
assert(Math.abs(Math.hypot(...source.equatorial_pc)-Math.hypot(...transformed))<1e-10);
assert(Math.abs(Math.hypot(...source.equatorial_pc)-source.distance_pc)<.06);
assert(renderer.objects.every(s=>s.position.length===3&&s.position.every(Number.isFinite)));assert.equal(new Set(renderer.objects.map(s=>s.id)).size,renderer.objects.length);
const calls=[];const g=new Proxy({}, {get:(t,k)=>{if(k.startsWith('create'))return ()=>({addColorStop(){}});return (...args)=>{for(const a of args)if(typeof a==='number')assert(Number.isFinite(a),k);calls.push(k);};},set:(t,k,v)=>{if(k==='globalAlpha')assert(v>=0&&v<=1);t[k]=v;return true;}});
let scene=renderer.draw(g,1440,900,{days:0,now:0});assert(scene.hits.some(h=>h.id==='sun'));assert(scene.visibleCount>1000);assert(calls.includes('arc')&&calls.includes('fillText'));
const sun=scene.sun;renderer.orbit(100,50);scene=renderer.draw(g,1440,900,{days:0,now:20});assert(Math.hypot(scene.sun.x-sun.x,scene.sun.y-sun.y)>10);
const distance=renderer.camera.targetDistance;renderer.zoom(.5);assert.equal(renderer.camera.targetDistance,distance*.5);renderer.zoom(1e-10);assert.equal(renderer.camera.targetDistance,2);renderer.zoom(1e20);assert.equal(renderer.camera.targetDistance,150000);
renderer.neighborhood();assert.equal(renderer.camera.anchor,'sun');assert.equal(renderer.camera.targetDistance,180);
for(let i=0;i<150;i++)scene=renderer.draw(g,1440,900,{days:100,now:40+i*16});assert(scene.hits.some(h=>h.id===sirius.id));assert(Math.abs(renderer.camera.distance-180)<1);
const previous=[...renderer.camera.target];renderer.pan(40,20,1440,900);assert.equal(renderer.camera.anchor,'sun');assert.notDeepEqual(renderer.camera.target,previous);
assert(renderer.focus(vega.id));renderer.draw(g,1440,900,{days:200,now:3000});const p=renderer.project(renderer.position(vega,200),1440,900);assert(Math.abs(p.x-1440*.58)<1e-8);
const delta0=renderer.position(sirius,0).map((v,k)=>v-renderer.position(renderer.get('sun'),0)[k]),delta1=renderer.position(sirius,1234).map((v,k)=>v-renderer.position(renderer.get('sun'),1234)[k]);assert(Math.abs(Math.hypot(...delta0)-Math.hypot(...delta1))<1e-9,'Reference catalogue distances must survive illustrative orbital animation.');
renderer.top();assert.equal(renderer.camera.pitch,1.56);renderer.overview();assert.equal(renderer.camera.targetDistance,42000);assert.equal(renderer.camera.anchor,null);
const counts=renderer.objects.length;renderer.draw(g,360,800,{days:1000,now:4000});assert.equal(renderer.objects.length,counts);assert.equal(renderer.draw(g,0,800),null);assert.equal(renderer.draw(g,600,800,{days:NaN}),null);
console.log('Galactic atlas OK: 136 catalogue objects, 6500 separate model stars, finite 3D objects, orthonormal coordinate conversion, perspective, orbit/zoom/pan/focus, local star hits and retained catalogue distances.');

const proxima=renderer.get('simbad-proxima-centauri');assert(proxima&&proxima.catalog);assert.equal(proxima.spectral_class,'M');assert.equal(proxima.spectral_type,'M5.5Ve');
assert(Math.abs(proxima.distance_pc*R.PC_LY-4.24646)<.001);assert(proxima.distance_pc<renderer.catalog.find(s=>s.name==='Rigil Kentaurus').distance_pc);
const gal=R.toGalactic(proxima.equatorial_pc),longitude=(Math.atan2(gal[1],gal[0])*180/Math.PI+360)%360,latitude=Math.asin(gal[2]/Math.hypot(...gal))*180/Math.PI;
assert(Math.abs(longitude-313.939862)<.00001);assert(Math.abs(latitude-(-1.927149))<.00001);assert(proxima.source_name.includes('SIMBAD'));
assert(renderer.focus(proxima.id));renderer.draw(g,1440,900,{days:0,now:5000});assert(renderer.hits.some(h=>h.id===proxima.id));
console.log('Proxima Centauri OK: SIMBAD J2000 coordinates, parallax-derived distance, Galactic transformation, red-dwarf type, aliases and scene selection.');
for(const name of ['Capella','Dubhe']){
 const star=renderer.catalog.find(s=>s.name===name);
 assert.equal(star.spectral_class,'G');assert(star.spectral_type.startsWith('G'));
 assert(star.spectral_source_url.startsWith('https://'));assert(star.source_note.includes('HYG'));
 assert.equal(star.color,renderer.get('sun').color);
}
console.log('Catalogue spectra OK: Capella and Dubhe corrections retain HYG positions and carry separate spectral provenance.');

// A focused catalogue neighborhood must not spin while the world clock advances.
const steady=new R(),proximaId='simbad-proxima-centauri';steady.focus(proximaId,35);steady.camera.distance=35;
const referenceStar=steady.catalog.find(s=>s.name==='Sirius');
const sample=(day,now)=>{steady.draw(g,1440,900,{days:day,now});return steady.project(steady.position(referenceStar,day),1440,900);};
const initialFrame=sample(0,0),worldBefore=steady.position(referenceStar,0),dataBefore=JSON.stringify(steady.objects);
for(const [i,day] of [1,10,100,449.999,450.001,899.999,900.001,10000,365250,0].entries()){
 const frame=sample(day,16+i*16);assert(Math.hypot(frame.x-initialFrame.x,frame.y-initialFrame.y)<1e-6,'Focused neighborhood rotated as the clock advanced.');
}
assert(Math.hypot(...steady.position(referenceStar,100).map((n,k)=>n-worldBefore[k]))>1000,'Stabilization must not freeze world motion.');assert.equal(JSON.stringify(steady.objects),dataBefore);
steady.orbit(90,15);const manuallyTurned=sample(0,200);assert(Math.hypot(manuallyTurned.x-initialFrame.x,manuallyTurned.y-initialFrame.y)>1);
assert(Math.hypot(sample(100,216).x-manuallyTurned.x,sample(100,232).y-manuallyTurned.y)<1e-6,'User rotation must remain independent of automatic stabilization.');
steady.pan(40,-20,1440,900);const panned=sample(100,248);assert.equal(steady.camera.anchor,proximaId);
const laterPan=sample(250,264);assert(Math.hypot(laterPan.x-panned.x,laterPan.y-panned.y)<1e-6,'Panning and pinch gestures must retain the stable reference frame.');
const yawBefore=steady.camera.yaw+steady.camera.frameRotation;steady.focus(vega.id,35);assert(Math.abs(steady.camera.yaw+steady.camera.frameRotation-yawBefore)<1e-10,'Switching focus must preserve the viewing orientation.');sample(250,280);
const localReference=sample(250,296),afterSwitch=sample(600,312);assert(Math.hypot(afterSwitch.x-localReference.x,afterSwitch.y-localReference.y)<1e-6);
const beforeRelease=sample(600,328);steady.releaseFocus();const afterRelease=steady.project(steady.position(referenceStar,600),1440,900);assert(Math.hypot(afterRelease.x-beforeRelease.x,afterRelease.y-beforeRelease.y)<1e-6);assert.equal(steady.camera.frameRotation,0);
steady.overview();steady.camera.center=[0,0,0];steady.camera.distance=42000;const global0=sample(0,344),global1=sample(225,360);assert(Math.hypot(global1.x-global0.x,global1.y-global0.y)>20,'Overview must still show the galaxy rotating.');
const modelTarget=steady.structural.find(s=>s.orbit.population==='disk');steady.focus(modelTarget.id,600);steady.camera.distance=600;const localModel=steady.draw(g,1440,900,{days:225,now:376});assert(localModel.hits.some(h=>h.id===modelTarget.id),'A focused model star must stay visible below the structural LOD threshold.');
console.log('Stable stellar focus OK: no local spin, active world motion, clock jumps/rewind, angle wrap, manual rotation, pan/pinch retention, focus switching, release, overview and selected model-star visibility.');

// Returning from a stellar neighborhood must not co-rotate the entire galaxy.
for(const pitch of [.8,-.8]){
 const returned=new R();returned.camera.distance=35;returned.camera.pitch=pitch;returned.focus('sun',35);
 returned.draw(g,1440,900,{days:0,now:0});returned.draw(g,1440,900,{days:225,now:16});
 assert(Math.abs(returned.camera.frameRotation)>1,'Exercise an active local frame');
 returned.pan(30,-20,1440,900);
 const orientation=returned.camera.yaw+returned.camera.frameRotation;
 const offset=returned.camera.target.map((v,k)=>v-returned.position(returned.get('sun'),225)[k]);
 returned.zoom(2000);returned.draw(g,1440,900,{days:225,now:32});
 assert.equal(returned.camera.frameRotation,0,'A galactic view must use an inertial frame');
 assert(Math.abs(returned.camera.yaw-orientation)<1e-10,'Zooming out must preserve orientation');
 assert(Math.hypot(...returned.camera.target.map((v,k)=>v-returned.position(returned.get('sun'),225)[k]-offset[k]))<1e-8,'Keep the panned position');
 const star=returned.structural.find(s=>s.orbit.population==='disk'&&s.orbit.radius>7000);
 const angle=days=>{const p=returned.position(star,days);return Math.atan2(p[1],p[0])+returned.camera.yaw+returned.camera.frameRotation;};
 const before=angle(225);returned.draw(g,1440,900,{days:226,now:48});
 const delta=angle(226)-before;assert(Math.atan2(Math.sin(delta),Math.cos(delta))>0,'The galaxy must keep its original rotation direction');
 returned.camera.distance=35;returned.camera.targetDistance=35;returned.draw(g,1440,900,{days:300,now:64});
 const localYaw=returned.camera.yaw+returned.camera.frameRotation;
 returned.draw(g,1440,900,{days:301,now:80});
 assert(Math.abs((returned.camera.yaw+returned.camera.frameRotation-localYaw)+2*Math.PI/900)<1e-10,'Zooming back in must restore local stabilization');
}
console.log('Galactic return OK: local-to-global frame transition, retained yaw/pan, original rotation on both sides of the disk and renewed local stabilization.');

for(const [width,height] of [[1440,900],[800,600],[390,600],[360,480]]){
 const atlas=new R(),scene=atlas.draw(g,width,height,{days:0,now:0,labels:false});
 assert.equal(scene.explorableMarkers.length,20,`All destinations marked at ${width}×${height}`);
 assert.equal(new Set(scene.explorableMarkers.map(m=>m.id)).size,20);
 for(const [i,a] of scene.explorableMarkers.entries()){
  assert(a.x>=0&&a.x+a.w<=width&&a.y>=0&&a.y+a.h<=height);
  assert(scene.hits.some(h=>h.id===a.id&&h.priority===2&&h.w===a.w));
  for(const b of scene.explorableMarkers.slice(i+1))assert(!(a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y),'Explorer labels must not overlap');
 }
}
console.log('Explorer marks OK: all 20 destinations visible, separately clickable and labelled without overlap on desktop/mobile, including when ordinary names are hidden.');

const center=new R(),hole=center.get('sagittarius-a-star');
assert.equal(hole.kind,'black_hole');assert.equal(hole.mass_solar,4e6);
assert(hole.schwarzschild_radius_km>11.7e6&&hole.schwarzschild_radius_km<11.9e6);
assert(!center.catalog.includes(hole),'Keep the black hole distinct from stellar catalogue data');
for(const days of [0,100,365250,1e10])assert.deepEqual([...center.position(hole,days)],[0,0,0]);
let holeScene=center.draw(g,1440,900,{days:0,now:0,labels:false});
assert(holeScene.blackHole&&holeScene.hits.some(h=>h.id===hole.id&&h.priority===3));assert(!holeScene.blackHole.guide);
center.focus(hole.id);assert.equal(center.camera.targetDistance,2);center.camera.distance=2;
for(const pitch of [-1.56,-.1,0,.8,1.56]){
 center.camera.pitch=pitch;holeScene=center.draw(g,390,600,{days:100,now:20});
 const b=holeScene.blackHole;assert(b&&b.guide&&b.scale_exaggerated);
 assert(Math.abs(b.shadow_radius/b.event_horizon_radius-Math.sqrt(27)/2)<1e-10);
 assert(b.r>20&&b.event_horizon_radius>0);assert(Math.abs(center.camera.frameRotation)<1e-12);
}
center.horizonGuide=false;assert(!center.draw(g,390,600,{days:100,now:36}).blackHole.guide);
const phase=center.draw(g,390,600,{days:100,now:50}).blackHole.phase;
assert.equal(center.draw(g,390,600,{days:100,now:9000}).blackHole.phase,phase,'Pause must freeze the emission animation');
center.reducedMotion=true;assert.equal(center.draw(g,390,600,{days:200,now:9016}).blackHole.phase,0);
center.overview();assert.equal(center.camera.targetDistance,42000);
center.focus('sun',35);center.camera.distance=35;assert.equal(center.draw(g,390,600,{days:0,now:9032}).blackHole,null,'No central symbol over local planetary destinations');
console.log('Central black hole OK: fixed galactic origin, sourced mass and Schwarzschild radius, selectable overview, enlarged close-up, shadow/horizon distinction, guide toggle, viewing angles, pause and reduced motion.');
