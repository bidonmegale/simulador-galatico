/* Navigation regressions: real controller math, no browser/GPU dependency. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const env={window:{},document:{createElement:()=>({})},performance:{now:()=>1000}};
vm.createContext(env);vm.runInContext(fs.readFileSync('static/planet-renderer.js','utf8'),env);
const R=env.window.OrbitaPlanetRenderer;
function setup(radius=100,inertia=true){
 let view={yaw:0,pitch:0,zoom:1},taps=0;
 const handlers={},canvas={addEventListener:(type,fn)=>handlers[type]=fn,focus(){},setPointerCapture(){},classList:{add(){},remove(){}}};
 const controls=new R.GlobeControls(canvas,{view:()=>view,change:v=>view=v,radius:()=>radius*view.zoom,inertia:()=>inertia,tap:()=>taps++,reset:()=>{controls.stop();view={yaw:0,pitch:0,zoom:1};}});
 const emit=(type,x,y,id=1,time=1000)=>handlers[type]({pointerId:id,clientX:x,clientY:y,timeStamp:time,button:0,preventDefault(){},stopPropagation(){}});
 return {controls,handlers,emit,get view(){return view;},get taps(){return taps;}};
}
const first=setup();first.emit('pointerdown',0,0);first.emit('pointermove',25,20,1,1016);
assert(first.view.yaw<0);assert(first.view.pitch>0);
const marker=R.surfaceProjection({name:'Lua'},0,90,{time:0,yaw:first.view.yaw,pitch:first.view.pitch});
assert(marker[0]>0&&marker[1]<0,'Dragging right/down must carry a surface landmark right/down.');
const larger=setup(200);larger.emit('pointerdown',0,0);larger.emit('pointermove',50,40,1,1016);
assert.equal(larger.view.yaw,first.view.yaw);assert.equal(larger.view.pitch,first.view.pitch,'Sensitivity must follow displayed CSS radius, including resized/retina canvases.');
first.emit('pointerup',25,20,1,1020);assert.equal(first.taps,0);assert(first.controls.moving);
const end=first.view.yaw;for(let t=1016;t<2200;t+=16)first.controls.update(t);
assert(first.view.yaw<end);assert(Math.abs(first.view.yaw-end)<.16);assert(!first.controls.moving,'Inertia must settle promptly.');
const precision=setup(100,false);precision.emit('pointerdown',10,10);precision.emit('pointermove',60,10,1,1016);precision.emit('pointerup',60,10,1,1020);assert(!precision.controls.moving);
precision.emit('pointerdown',10,10);precision.emit('pointerup',11,11);assert.equal(precision.taps,1);
// Pinch zoom cannot select an impact point; lifting one finger must not jump.
const touch=setup();touch.emit('pointerdown',0,0,1);touch.emit('pointerdown',100,0,2);touch.emit('pointermove',200,0,2,1016);
assert.equal(touch.view.zoom,2);assert.equal(touch.view.yaw,0);touch.emit('pointerup',200,0,2,1020);
touch.emit('pointermove',1,0,1,1025);assert(Math.abs(touch.view.yaw)<.01);touch.emit('pointerup',1,0,1,1030);assert.equal(touch.taps,0);assert(!touch.controls.moving);
touch.handlers.wheel({deltaY:-100,deltaMode:0,preventDefault(){}});assert(touch.view.zoom>2);
for(let i=0;i<50;i++)touch.controls.zoomBy(1.2);assert.equal(touch.view.zoom,12);
for(let i=0;i<50;i++)touch.controls.zoomBy(.8);assert.equal(touch.view.zoom,1);
const key=key=>touch.handlers.keydown({key,preventDefault(){},stopPropagation(){}});
key('ArrowRight');assert(touch.view.yaw<0);key('+');assert(touch.view.zoom>1);key('Home');assert.equal(touch.view.zoom,1);assert.equal(touch.view.yaw,0);
touch.emit('pointerdown',1,1);touch.emit('pointercancel',1,1);assert(!touch.controls.dragging&&!touch.controls.moving);
touch.emit('pointerdown',1,1);touch.emit('lostpointercapture',1,1);assert(!touch.controls.dragging);
// Home framing brings Jupiter's spot forward even after physical rotation.
for(const time of [0,.05,20]){
 const body={name:'Júpiter',kind:'planet'},view=R.homeView(body,time),point=R.surfaceProjection(body,-.37*180/Math.PI,-180/Math.PI,{...view,time});
 assert(point[2]>.95);
}
console.log('Globe controls OK: drag direction, CSS/retina scaling, bounded inertia, precise targeting, pinch transition, zoom limits, keyboard, reset/cancel and feature framing.');
