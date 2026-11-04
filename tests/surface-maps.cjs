const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const {encode,decode}=require('../tools/png.cjs');
const manifest=JSON.parse(fs.readFileSync('static/assets/surfaces/manifest.json'));
const env={window:{},document:{createElement:()=>({})}};vm.createContext(env);vm.runInContext(fs.readFileSync('static/planet-renderer.js','utf8'),env);
const R=env.window.OrbitaPlanetRenderer;
assert.equal(manifest.material_sha256,crypto.createHash('sha256').update(R.materialShader).digest('hex'),'Regenerate maps after changing the source materials.');
const signatures=new Set();
for(const [name,file] of Object.entries(manifest.maps)){
 const png=fs.readFileSync('static/assets/surfaces/'+file),map=decode(png);
 assert.equal(map.width,2048);assert.equal(map.height,1024);signatures.add(crypto.createHash('sha256').update(png).digest('hex'));
 let seam=0,variation=0;
 for(let y=0;y<map.height;y++)for(let c=0;c<3;c++)seam+=Math.abs(map.pixels[(y*map.width)*4+c]-map.pixels[(y*map.width+map.width-1)*4+c]);
 for(let i=0;i<map.pixels.length;i+=256)variation+=Math.abs(map.pixels[i]-map.pixels[(i+1024)%map.pixels.length]);
 assert(seam/(map.height*3)<16,name+' longitude seam');assert(variation>100,name+' empty terrain');
}
assert.equal(signatures.size,Object.keys(manifest.maps).length,'Named worlds must have distinct material maps.');
const rgb=Buffer.from([10,20,30,90,80,70,1,2,3,250,240,230]),roundtrip=decode(encode(2,2,rgb,3));
assert.deepEqual(roundtrip.pixels,Buffer.from([10,20,30,255,90,80,70,255,1,2,3,255,250,240,230,255]));
const rgba=Buffer.from([1,2,3,4,5,6,7,8]);assert.deepEqual(decode(encode(2,1,rgba)).pixels,rgba);
console.log('Surface assets OK: 19 distinct deterministic maps, shader provenance, seamless longitude, dimensions and PNG codec roundtrips.');
// Exercise actual Canvas reserve projection with a known geographic gradient.
const maps={Lua:'local-data',Saturno:'local-data'},canvases=[];
const fallbackEnv={window:{ORBITA_PLANET_ASSETS:{surfaces:maps}},Image:class{set src(value){}},document:{createElement(){
 const canvas={width:0,height:0,addEventListener(){},getContext(){return {createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(image){canvas.image=image;}};}};canvases.push(canvas);return canvas;
}}};
vm.createContext(fallbackEnv);vm.runInContext(fs.readFileSync('static/planet-renderer.js','utf8'),fallbackEnv);
const F=fallbackEnv.window.OrbitaPlanetRenderer,renderer=new F();assert(!renderer.available);
const width=128,height=64,pixels=new Uint8ClampedArray(width*height*4);
for(let y=0;y<height;y++)for(let x=0;x<width;x++)pixels.set([x*2,y*4,80,255],(y*width+x)*4);
const body={id:'moon',name:'Lua',kind:'moon',color:'#aaaaaa'},options={time:3,yaw:.4,pitch:.6};
renderer.surfaceMap(body).pixels={width,height,data:pixels};
let captured;
const target={drawImage(canvas){captured=Buffer.from(canvas.image.data);}};
assert(renderer.draw(target,body,100,100,80,{...options,light:[1,0,0]}));const front=Buffer.from(captured);
assert(renderer.draw(target,body,100,100,80,{...options,light:[-1,0,0]}));assert.deepEqual(captured,front,'Canvas reserve must never add a solar dark side.');
const size=canvases.at(-1).width,at=(Math.floor(size/2)*size+Math.floor(size/2))*4,coordinate=F.pickSurface(body,0,0,options);
assert(Math.abs(front[at]-(coordinate.longitude/360+.5)*256)<4);
assert(Math.abs(front[at+1]-(.5-coordinate.latitude/180)*256)<5,'Fallback geography must follow the renderer/picking rotation and tilt.');
assert.equal(front[at+3],255);assert.equal(front[3],0,'Space remains transparent.');
renderer.freezeRotation(body,options.time);renderer.draw(target,body,100,100,80,{...options,time:50});assert.deepEqual(captured,front,'The fallback honors a laboratory rotation lock.');
const saturn={id:'saturn',name:'Saturno',kind:'planet',color:'#c4b28a'};
renderer.surfaceMap(saturn).pixels={width,height,data:pixels};
renderer.draw(target,saturn,100,100,60,{time:0,yaw:.35,pitch:-.38,light:[1,0,0]});const rings=Buffer.from(captured);
renderer.draw(target,saturn,100,100,60,{time:0,yaw:.35,pitch:-.38,light:[-1,0,0]});assert.deepEqual(captured,rings);
let visible=0;for(let i=3;i<rings.length;i+=4)if(rings[i])visible++;
assert(visible>Math.PI*60*60*1.3,'The Canvas reserve must include both visible ring arcs.');
console.log('Textured Canvas reserve OK: spherical map projection, transparent limb, tilt/spin parity, lock, rings and illumination independent of Sun direction.');
renderer.draw(target,body,100,100,150,{...options,interactive:false});const restingWidth=canvases.at(-1).width;
renderer.draw(target,body,100,100,150,{...options,interactive:true});assert(canvases.at(-1).width<restingWidth,'Canvas reserve reduces work during movement.');
maps.Titan=maps['Mercúrio']='local-data';
const titan={id:'titan',name:'Titan',kind:'moon',color:'#cfa86e',environment:{dry_pressure_bar:1.5}};
const flat=(r,g,b)=>{const data=new Uint8ClampedArray(width*height*4);for(let i=0;i<data.length;i+=4)data.set([r,g,b,255],i);return {width,height,data};};
renderer.surfaceMap(titan).pixels=flat(210,165,95);renderer.surfaceMap({name:'Mercúrio',kind:'planet'}).pixels=flat(130,125,115);
renderer.draw(target,titan,100,100,80,{time:0});const haze=Buffer.from(captured);
titan.environment.dry_pressure_bar=0;renderer.draw(target,titan,100,100,80,{time:0});assert.notDeepEqual(captured,haze,'Removing Titan atmosphere reveals the terrain in the Canvas reserve too.');
console.log('Canvas interaction quality and pressure-dependent haze OK.');

// The Canvas reserve must retain one stable Great Red Spot during long playback.
maps['Júpiter']='local-data';
const jupiter={id:'jupiter',name:'Júpiter',kind:'planet',color:'#ccaa88'};
const jupiterMap=decode(fs.readFileSync('static/assets/surfaces/'+manifest.maps['Júpiter']));
renderer.surfaceMap(jupiter).pixels={width:jupiterMap.width,height:jupiterMap.height,data:jupiterMap.pixels};
let stormCore;
for(const now of [0,30000,120000,600000,3600000]){
 renderer.draw(target,jupiter,100,100,100,{...F.homeView(jupiter,0),time:0,now});
 const n=canvases.at(-1).width,point=F.surfaceProjection(jupiter,-.37*180/Math.PI,-180/Math.PI,{...F.homeView(jupiter,0),time:0});
 const x=Math.floor((.5+point[0]/2.04)*n),y=Math.floor((.5-point[1]/2.04)*n),p=(y*n+x)*4,core=captured.subarray(p,p+3);
 assert(core[0]-core[1]>60,'Fallback storm must stay visible after '+now+' ms');
 if(stormCore)assert.deepEqual(core,stormCore,'Fallback winds must not transport the storm core');else stormCore=Buffer.from(core);
}
console.log('Persistent Great Red Spot OK in Canvas: stable core through one hour of atmospheric animation.');
