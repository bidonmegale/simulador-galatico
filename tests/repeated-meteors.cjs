/* Real launch/collision/render pipeline and lab handlers, with simulated DOM/GL. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
let clock=1000;const elements=new Map(),calls=[];
const graphics=new Proxy({}, {get:(_,key)=>String(key).startsWith('create')?()=>({addColorStop(){}}):()=>{},set:()=>true});
const gl=new Proxy({}, {get:(_,key)=>{
 if(/^[A-Z0-9_]+$/.test(key))return 1;
 if(key==='getShaderParameter'||key==='getProgramParameter')return ()=>true;
 if(key==='getUniformLocation')return (_,name)=>name;
 if(key==='getAttribLocation')return ()=>0;
 if(String(key).startsWith('create'))return ()=>({});
 return (...args)=>calls.push([key,...args]);
}});
function element(id=''){
 if(elements.has(id))return elements.get(id);
 const node={id,dataset:{},querySelector(){return element('container');},querySelectorAll(){return [];},prepend(...items){this.children.unshift(...items);},dispatchEvent(event){this.listeners[event.type]?.(event);},width:600,height:420,value:'',checked:false,open:false,hidden:false,style:{},children:[],listeners:{},textContent:'',classList:{add(){},remove(){},toggle(){}},setAttribute(){},focus(){},setPointerCapture(){},scrollIntoView(){},getBoundingClientRect:()=>({left:0,top:0,width:600,height:420}),getContext:kind=>kind==='webgl'?gl:graphics,showModal(){this.open=true;},addEventListener(type,fn){this.listeners[type]=fn;},append(...items){this.children.push(...items);},replaceChildren(...items){this.children=items;}};
 if(id)elements.set(id,node);return node;
}
const env={Event,window:{},document:{body:element('body'),getElementById:element,createElement:()=>element()},WebGLRenderingContext:function(){},Image:class{set src(value){this.onload();}},performance:{now:()=>clock},Intl};
vm.createContext(env);for(const file of ['initial-state','lab-profiles','lab','collisions','local-engine','planet-renderer','lab-ui'])vm.runInContext(fs.readFileSync('static/'+file+'.js','utf8'),env);
const R=env.window.OrbitaPlanetRenderer;
module.exports=(async()=>{
 for(const name of ['Marte','Lua']){
  elements.clear();clock=1000;const engine=new env.window.OrbitaLocalSimulation(),renderer=new R();renderer.observeImpacts(engine.state,true);
  let body=engine.state.bodies.find(b=>b.name===name),ui,lastView;
  const draw=renderer.draw.bind(renderer);renderer.draw=(...args)=>{lastView=args[5];return draw(...args);};
  const api=async(path,data)=>{const result=engine.request(path,data);renderer.observeImpacts(engine.state,path==='load');ui?.update();return result;};
  ui=env.window.createOrbitaLabUI({getState:()=>engine.state,api,renderer,light:()=>[1,0,0],toast(){},calendar:()=>({date:'01/01/2000',clock:'00:00',iso:'2000-01-01'}),selected:()=>body.id});
  await ui.open(body.id);assert(element('lab-cinema').checked);
  const launch=async(index,automatic=true)=>{
   element('lab-target-lat').value=10+index*8;element('lab-target-lon').value=-80+index*30;
   element('lab-diameter').value=name==='Lua'?1:10;element('lab-density').value=3000;element('lab-speed').value=20;
   await element('lab-meteor-form').onsubmit({preventDefault(){}});assert.equal(element('lab-error').textContent,'');
   const projectile=engine.state.bodies.find(b=>b.parent===body.id&&b.kind==='asteroid');assert(projectile);
   ui.render(clock);assert(element('lab-cinema-exit').hidden,'A new launch must not reopen the previous impact camera.');
   engine.advance(.5);renderer.observeImpacts(engine.state);ui.update();
   body=engine.state.bodies.find(b=>b.id===body.id);const event=engine.state.events.find(e=>e.removed===projectile.id);assert(event,name+' subsequent meteor missed');
   assert.equal(body.environment.craters.length,index+1);assert(body.environment.craters.at(-1).diameter_km>0);
   clock+=900;calls.length=0;ui.render(clock);
   assert.equal(element('lab-cinema-exit').hidden,!automatic,`${name} launch ${index+1}: close-up must follow the current camera preference.`);
   const sites=calls.find(c=>c[0]==='uniform4fv'&&c[1]==='uCraterSites[0]')[2];
   assert.equal(Array.from(sites).filter((v,i)=>i%4===3&&v>0).length,index+1,'Every physical crater must reach the live shader.');
   if(automatic){assert(lastView.zoom>1);assert.equal(renderer.impactView(body,clock).effect.event.removed,projectile.id);}
   return event;
  };
  await launch(0);
  // Reframing/dragging/returning to the globe interrupts this shot only.
  element('lab-view-reset').onclick();ui.render(++clock);assert(element('lab-cinema-exit').hidden);
  await launch(1);
  const canvas=element('lab-canvas');canvas.listeners.pointerdown({pointerId:1,button:0,clientX:300,clientY:210,timeStamp:clock});canvas.listeners.pointermove({pointerId:1,clientX:330,clientY:220,timeStamp:clock+16});canvas.listeners.pointerup({pointerId:1,clientX:330,clientY:220,timeStamp:clock+20});
  ui.render(clock+=30);assert(element('lab-cinema-exit').hidden);
  await launch(2);
  element('lab-cinema-exit').onclick();ui.render(++clock);assert(element('lab-cinema-exit').hidden);
  await launch(3);
  // An explicit checkbox choice remains a persistent preference.
  element('lab-cinema').checked=false;element('lab-cinema').onchange();
  await launch(4,false);
  element('lab-cinema').checked=true;element('lab-cinema').onchange();
  await launch(5);
 }
 // A moderate collision must preserve a flooded world's reservoir and liquid rendering.
 for(const name of ['Terra','Marte','Lua']){
  const engine=new env.window.OrbitaLocalSimulation(),renderer=new R(),M=env.window.OrbitaLab;
  let body=engine.state.bodies.find(b=>b.name===name);
  engine.request('lab-action',{target:body.id,action:'water',liters:4*Math.PI*(body.radius*1000)**2*3800*1000*2,water_temperature_c:20});
  body.environment.temperature_k=288.15;body.environment.dry_pressure_bar=1;
  const reservoir=body.environment.water_liters,added=body.environment.added_water_liters;
  renderer.observeImpacts(engine.state,true);
  engine.request('lab-action',{target:body.id,action:'meteor',diameter_km:10,density:3000,speed_kms:20});engine.advance(.5);
  renderer.observeImpacts(engine.state);assert(engine.state.events.length);
  assert.equal(body.environment.water_liters,reservoir);assert.equal(body.environment.added_water_liters,added);
  assert.equal(M.analyse(body,engine.state).coverage,1);
  for(const now of [clock+2000,clock+60000]){
   calls.length=0;renderer.draw(graphics,body,0,0,80,{time:engine.state.time,now});
   assert.equal(calls.find(c=>c[0]==='uniform1f'&&c[1]==='uLabWater')[2],1);
   assert.equal(renderer.impactMaterial(body,[1,0,0]),'water');
  }
  const saved=engine.request('state');engine.request('load',saved);body=engine.state.bodies.find(b=>b.name===name);
  assert.equal(body.environment.water_liters,reservoir);assert.equal(M.analyse(body,engine.state).coverage,1);
 }
 console.log('Ocean impacts OK: water reservoirs, liquid coverage and ocean rendering survive real contacts, effect expiry and save/load on Earth, Mars and Moon.');
 console.log('Repeated meteors OK: six consecutive contacts on Mars and Moon, cumulative crater uniforms, close-up rearming after reset/drag/exit, no stale shot, and persistent explicit opt-out.');
})();
