// Paired, isolated two-body encounters. The angle is specified at first contact.
(() => {
 const AU=149597870.7,approachSeconds=3,endSeconds=17;
 const normal=[.6,.8,0],tangent=[.64,-.48,.6];
 const copy=value=>JSON.parse(JSON.stringify(value));
 function encounter(planetary,degrees){
  const sim=new window.OrbitaLocalSimulation();
  const target=sim.state.bodies.find(b=>b.name===(planetary?'Terra':'Lua'));
  const projectile=planetary?sim.state.bodies.find(b=>b.name==='Lua'):{
   id:'sample-rock',name:'Meteoro rochoso',kind:'asteroid',radius:5,mass:4*Math.PI/3*5000**3*3000/1.98847e30,color:'#c4b7a8'
  };
  for(const body of [target,projectile]){delete body.kepler;delete body.catalog;delete body.parent;}
  target.id='comparison-'+(planetary?'earth-':'moon-')+degrees;
  target.position=[0,0,0];target.velocity=[0,0,0];
  const speed=(planetary?12:20)*86400/AU,angle=degrees*Math.PI/180;
  projectile.position=normal.map(v=>v*(target.radius+projectile.radius)/AU);
  projectile.velocity=normal.map((n,k)=>speed*(-n*Math.cos(angle)+tangent[k]*Math.sin(angle)));
  projectile.parent=target.id;
  sim.state.bodies=[target,projectile];sim.state.time=0;
  const before=copy(target),source=copy(projectile);
  // Integrate outward from contact with reversed velocities to sample both
  // approach paths with identical contact point, speed and gravitational model.
  sim.state.collisions=false;projectile.velocity=source.velocity.map(v=>-v);
  const path=[],interval=(planetary?440:24)/86400/32;
  for(let i=0;i<=32;i++){
   path.push(projectile.position.map((v,k)=>(v-target.position[k])*AU/before.radius));
   if(i<32)sim.advance(interval);
  }
  sim.state.bodies=[copy(before),copy(source)];sim.state.time=0;sim.state.collisions=true;
  sim.advance(1e-7);
  const after=sim.state.bodies[0],event=sim.state.events[0];
  const effect=window.OrbitaPlanetRenderer.impactEffect(after,event,0);
  if(planetary)effect.crustTint=source.color;
  // Small-impact visuals include a short synthetic lead on the normal game clock.
  // Here the approach is already sampled and zero on the slider means contact.
  const lead=window.OrbitaPlanetRenderer.IMPACT_LEAD*1000;
  if(!planetary)effect.born=-lead;
  return {before,after,source,event,effect,path,stepSeconds:interval*86400};
 }
 // Reconstruct exposure along the sampled incoming trajectory. Scrubbing and
 // replaying the same instant must give the same surface on both canvases.
 function approachFrame(shot,index){
  const {before,source,path,stepSeconds}=shot,tides=window.OrbitaCollisions;
  const i=Math.floor(index),q=path[i].map((v,k)=>v+((path[i+1]||path[i])[k]-v)*(index-i));
  const offset=q.map(v=>v*before.radius);
  function response(body,other,delta){
   const tide=window.OrbitaPlanetRenderer.tidalResponse(body,other,delta);
   if(!tide)return null;
   let heat=0;
   for(let j=path.length-1;j>index;j--){
    const next=j-1<index?q:path[j-1],fraction=Math.min(1,j-index);
    const d=(Math.hypot(...path[j])+Math.hypot(...next))*.5*before.radius;
    heat=tides.heatAfterTide(heat,tides.tideStress(body,other,d),stepSeconds*fraction);
   }
   return {...tide,heat};
  }
  return {q,targetTide:response(before,source,offset),sourceTide:response(source,before,offset.map(v=>-v))};
 }
 function create(renderer){
  const $=id=>document.getElementById(id),dialog=$('impact-study');
  const canvases=[$('study-front'),$('study-grazing')],slider=$('study-time'),play=$('study-play');
  const cache=new Map();
  let pair,planetary=false,seconds=-approachSeconds,playing=false,last=null,lastFrame='';
  function select(){
   planetary=$('study-pair').value==='planet';
   if(!cache.has(planetary))cache.set(planetary,[encounter(planetary,0),encounter(planetary,65)]);
   pair=cache.get(planetary);
   seconds=-approachSeconds;playing=!renderer.reducedMotion;last=null;lastFrame='';
   $('study-parameters').textContent=planetary?'Lua → Terra · 12 km/s no contato':'Meteoro rochoso de 10 km → Lua · 20 km/s no contato';
  }
  function paint(canvas,shot){
   const w=Math.max(1,Math.round(canvas.clientWidth)),h=Math.max(1,Math.round(canvas.clientHeight));
   const dpr=Math.min(window.devicePixelRatio||1,1.5);
   if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
   const g=canvas.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);
   g.fillStyle='#090f18';g.fillRect(0,0,w,h);
   const R=window.OrbitaPlanetRenderer;
   R.drawStarfield(g,w,h,0,0,.35);
   const r=planetary?Math.min(w*.36,h*.39):Math.max(w,h)*.49;
   const zoom=planetary?1:3.6,center=planetary?[0,0]:[.6,0];
   const x=w*(planetary?.44:.5),y=h*.51,post=seconds>=0;
   const body=post?shot.after:shot.before;
   const options={yaw:0,pitch:0,zoom,center,time:post?shot.event.time+seconds*(planetary?.004:1/86400):0,
    now:seconds*1000,pixelRatio:Math.min(dpr,1),light:[.5,.8,.3],comparison:!post};
   options.rotationTime=shot.event.time;
   if(post){
    options.replayImpact=shot.effect;
    if(planetary)renderer.drawGenesis(g,body,[],x,y,r,{...options,contactSeconds:seconds,projectile:shot.source,contactNormal:shot.event.normal});
    else{renderer.draw(g,body,x,y,r,options);renderer.drawImpactOverlay(g,body,x,y,r,options);}
   }else{
    const {q,targetTide,sourceTide}=approachFrame(shot,-seconds/approachSeconds*(shot.path.length-1));
    renderer.draw(g,body,x,y,r,{...options,tide:targetTide});
    renderer.draw(g,shot.source,x+(q[0]-center[0])*r*zoom,y-(q[2]-center[1])*r*zoom,
     Math.max(2.3,r*zoom*shot.source.radius/body.radius),{...options,tide:sourceTide,center:[0,0],zoom:1});
   }
  }
  function render(now){
   if(playing&&last!==null)seconds=Math.min(endSeconds,seconds+Math.min(.25,Math.max(0,(now-last)/1000)));
   last=now;if(seconds>=endSeconds)playing=false;
   slider.value=String(seconds);
   const value=(seconds>0?'+':'')+seconds.toFixed(1).replace('.',',')+' s';
   $('study-clock').textContent=value;slider.setAttribute('aria-valuetext',value+' de reprodução');
   play.textContent=playing?'Pausar':seconds>=endSeconds?'Repetir':'Reproduzir';
   $('study-availability').hidden=renderer.available;
   const key=[planetary,seconds,canvases[0].clientWidth,canvases[0].clientHeight,renderer.materialRevision,renderer.earthReady,renderer.available,window.devicePixelRatio].join('/');
   if(key!==lastFrame&&renderer.available){canvases.forEach((canvas,i)=>paint(canvas,pair[i]));}
   lastFrame=key;
  }
  $('study-pair').onchange=select;
  slider.oninput=()=>{seconds=Number(slider.value);playing=false;};
  play.onclick=()=>{if(seconds>=endSeconds)seconds=-approachSeconds;playing=!playing;last=null;};
  $('study-restart').onclick=()=>{seconds=-approachSeconds;playing=!renderer.reducedMotion;last=null;};
  dialog.addEventListener('close',()=>{playing=false;});
  return {open(){dialog.showModal();select();},render};
 }
 window.OrbitaImpactComparison={encounter,approachFrame,create};
})();
