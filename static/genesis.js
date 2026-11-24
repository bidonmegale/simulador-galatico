/* Gênese: an observation director. All mass and accretion changes belong to the engine. */
window.OrbitaGenesisCamera=function({width,height,seconds=0,contact=null,progress=0,diskReveal=0,manual=false,yaw=.72,pitch=.28,reduced=false}){
 const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
 const reveal=contact==null?0:ease(diskReveal);
 const breathe=ease((contact==null?seconds:seconds-contact)/7)*.06;
 const close=Math.min(width*.205,height*.27)*(1+breathe);
 const wide=Math.min(width/14,height/11.5),radius=close*(1-reveal)+wide*reveal;
 const drift=manual||reduced?0:contact==null?.065*ease(seconds/7):.065*ease((seconds-contact)/7)-.24*reveal+.11*ease(progress);
 const recoil=contact==null||reduced||manual?0:Math.exp(-contact*3)*Math.sin(contact*27)*Math.min(2.8,radius*.012);
 return {radius:reduced?(contact==null?close:wide):radius,x:width*.49-reveal*width*.015+recoil,y:height*.48+recoil*.4,
  yaw:yaw+drift,pitch:pitch+(manual||reduced?0:.16*reveal)};
};
window.createOrbitaGenesis=function({getState,api,renderer}){
 const $=id=>document.getElementById(id),R=window.OrbitaPlanetRenderer;
 let shot=null;
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),ease=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
 const fmt=(x,d=1)=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:d}).format(x);
 function start(target,source){
  const state=getState(),host=state.bodies.find(b=>b.id===target),projectile=state.bodies.find(b=>b.id===source);
  if(!host||!projectile)return;
  const gap=Math.max(0,Math.hypot(...projectile.position.map((v,k)=>v-host.position[k]))-(host.radius+projectile.radius)/149597870.7);
  const speed=Math.hypot(...projectile.velocity.map((v,k)=>v-host.velocity[k]));
  shot={target,source,title:projectile.name+' → '+host.name,projectile:JSON.parse(JSON.stringify(projectile)),thermalStart:host.environment?{temperature:host.environment.temperature_k,dust:host.environment.impact_dust||0}:null,manual:false,born:state.time,last:0,seconds:0,contactSeconds:0,rate:Math.max(1e-7,gap/Math.max(1e-12,speed)/5),spinTime:renderer.rotationTime(host,state.time),yaw:.72,pitch:.28,orbitTime:state.time,disk:[],pending:false,evolving:false};
  $('genesis').hidden=false;document.body.classList.toggle('genesis-active',true);
  $('genesis-title').textContent=shot.title;$('genesis-exit').focus?.();
 }
 function close(){if(shot)renderer.resumeRotation(shot.target,'genesis');renderer.projectileSprite=null;pointer=null;shot=null;$('genesis').hidden=true;document.body.classList.toggle('genesis-active',false);}
 $('genesis-exit').onclick=close;
 function cameraMode(manual){
  if(!shot)return;
  const s=shot;s.yaw=s.lastCamera?.yaw??s.yaw;s.pitch=s.lastCamera?.pitch??s.pitch;
  if(!manual){
   const auto=window.OrbitaGenesisCamera({width:1,height:1,seconds:s.seconds,contact:s.event?s.contactSeconds:null,progress:s.progress||0,diskReveal:s.diskReveal||0,yaw:0,pitch:0,reduced:renderer.reducedMotion});
   s.yaw-=auto.yaw;s.pitch-=auto.pitch;
  }
  s.manual=manual;pointer=null;
 }
 $('genesis-camera').onclick=()=>{if(shot)cameraMode(!shot.manual);};
 $('genesis-pause').onclick=()=>{if(shot)api('control',{paused:!getState().paused}).catch(fail);};
 $('genesis-evolve').onclick=async()=>{
  if(!shot?.disk.some(p=>p.group)||shot.evolving)return;
  const current=shot;current.error=null;current.evolving=true;current.displayTime=getState().time;current.fromTime=current.displayTime;current.toTime=current.displayTime;current.blend=1;
  try{await api('control',{paused:false});}catch(e){current.evolving=false;fail(e);}
 };
 function fail(error){if(shot)shot.error=error.message;$('genesis-description').textContent=error.message;}
 // Pointer navigation is confined to the observation layer.
 let pointer=null;
 $('genesis').addEventListener('pointerdown',e=>{if(e.target!==$('genesis')||!shot)return;if(!shot.manual)cameraMode(true);pointer={x:e.clientX,y:e.clientY};$('genesis').setPointerCapture?.(e.pointerId);});
 $('genesis').addEventListener('pointermove',e=>{if(!pointer||!shot)return;shot.yaw+=(e.clientX-pointer.x)*.004;shot.pitch=clamp(shot.pitch+(e.clientY-pointer.y)*.004,-1.3,1.3);pointer={x:e.clientX,y:e.clientY};});
 $('genesis').addEventListener('pointerup',()=>pointer=null);
 $('genesis').addEventListener('pointercancel',()=>pointer=null);
 $('genesis').addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}});
 function rate(snapshot){
  if(!shot)return null;
  if(shot.evolving||shot.finished)return 0;
  if(!shot.event||shot.event.second_survivor)return shot.rate;
  const period=shot.disk[0]?.period||.15;
  return Math.min(snapshot.speed,period*(.004+.025*ease(shot.contactSeconds/12)));
 }
 function render(g,width,height,now){
  if(!shot)return false;
  const s=shot,state=getState(),body=state.bodies.find(b=>b.id===s.target);
  if(!body){close();return false;}
  const dt=s.last?clamp((now-s.last)/1000,0,.5):0;s.last=now;
  if(!state.paused){s.seconds+=dt;if(s.event)s.contactSeconds+=dt;}
  if(!s.event){
   const event=state.events.find(e=>e.survivor===s.target&&(e.removed===s.source||e.second_survivor===s.source)&&e.time>=s.born);
   if(event){s.event=event;s.disk=(body.impact_disk||[]).filter(p=>Math.abs(p.born-event.time)<1e-6).map(p=>({...p}));s.effect=renderer.activeImpacts(body.id).find(e=>e.event.id===event.id);s.orbitTime=state.time;}
  }
  if(s.evolving){
   if(!state.paused)s.blend=Math.min(1,s.blend+dt/.7);
   s.displayTime=s.fromTime+(s.toTime-s.fromTime)*ease(s.blend);
   const lunar=s.disk.some(p=>p.lunar);
   const moon=lunar&&state.bodies.find(b=>b.impact_origin?.batch===s.disk[0]?.batch);
   const end=moon?moon.impact_origin.formed:Math.max(...s.disk.filter(p=>p.group).map(p=>p.born+p.condense));
   if(s.displayTime>=end&&(!lunar||moon)){s.evolving=false;s.finished=true;s.finale=0;s.displayTime=state.time;}
   else if(!state.paused&&!s.pending&&s.blend>=1){
    s.pending=true;s.fromTime=s.displayTime;
    const elapsed=state.time-s.event.time;
    const jump=lunar&&elapsed<365.25?api('lab-step',{days:clamp(elapsed*.07,1,24)}):api('time-jump',{years:Math.max(1,Math.min(100,(end-state.time)/365.25,Math.max(1,(end-s.event.time)/365.25/60)))});
    jump.then(()=>{s.toTime=getState().time;s.blend=0;})
     .catch(error=>{s.evolving=false;fail(error);}).finally(()=>s.pending=false);
   }
  }
  if(s.finished&&!state.paused){s.finale+=dt;if(s.finale>=4&&!s.endPaused){s.endPaused=true;api('control',{paused:true}).catch(fail);}}
  const time=s.evolving?s.displayTime:state.time;
  // While decades pass, angular motion is deliberately slowed so mergers can be read.
  if(!state.paused)s.orbitTime=(s.evolving||s.finished)?s.orbitTime+dt*(s.disk[0]?.period||1)*.035:time;
  const age=s.event?Math.max(0,time-s.event.time):0;
  const lunarDisk=s.disk.some(p=>p.lunar);
  const currentDisk=lunarDisk?(body.impact_disk||[]).filter(p=>p.batch===s.disk[0].batch):s.disk;
  const initialSeeds=s.disk.filter(p=>p.group).length;
  const progress=lunarDisk&&initialSeeds?clamp(1-currentDisk.filter(p=>p.group).length/initialSeeds,0,1):s.disk.length?clamp(age/Math.max(...s.disk.map(p=>p.condense)),0,1):0;
  if((s.evolving||s.finished)&&!state.paused)s.diskReveal=Math.min(1,(s.diskReveal||0)+dt/7);
  const camera=window.OrbitaGenesisCamera({width,height,diskReveal:s.diskReveal||0,seconds:s.seconds,contact:s.event?s.contactSeconds:null,progress,manual:s.manual,yaw:s.yaw,pitch:s.pitch,reduced:renderer.reducedMotion});
  s.progress=progress;let focusWeight=0;
  if(s.evolving&&!s.manual&&!renderer.reducedMotion){
   const first=ease((progress-.30)/.06)*(1-ease((progress-.45)/.05));
   const last=ease((progress-.76)/.06)*(1-ease((progress-.95)/.05));
   const weight=Math.max(first,last),packet=currentDisk.find(p=>p.group===(lunarDisk?1:last>first?2:1));
   if(packet&&weight>0){
    focusWeight=weight;
    // Frame the actual growing moons, rather than forcing the parent into
    // every close-up. The minimum span prevents a zoom spike at coalescence.
    const m=R.viewMatrix(camera.yaw,camera.pitch),bounds=[[Infinity,-Infinity],[Infinity,-Infinity]];
    for(const part of currentDisk.filter(p=>p.group===packet.group)){
     const structure=R.debrisStructure(part,currentDisk,time);if(structure.radius<.001)continue;
     const position=R.debrisFlight({...part,mean:structure.mean,orbitTime:s.orbitTime},time);
     for(let k=0;k<2;k++){
      const q=position.reduce((sum,v,j)=>sum+v*m[k*3+j],0);
      bounds[k][0]=Math.min(bounds[k][0],q-structure.radius-.35);bounds[k][1]=Math.max(bounds[k][1],q+structure.radius+.35);
     }
    }
    if(Number.isFinite(bounds[0][0])){
     const zoom=Math.min(camera.radius*(width<700?2.8:3.8),width*.78/Math.max(2.2,bounds[0][1]-bounds[0][0]),height*.48/Math.max(1.7,bounds[1][1]-bounds[1][0]));
     camera.radius+=(zoom-camera.radius)*weight;
     camera.x-= (bounds[0][0]+bounds[0][1])*.5*camera.radius*weight;
     camera.y+= (bounds[1][0]+bounds[1][1])*.5*camera.radius*weight;
    }
   }
  }
  $('genesis').setAttribute('data-focus',String(focusWeight>.05));
  s.lastCamera=camera;
  const options={time,orbitTime:s.orbitTime,yaw:camera.yaw,pitch:camera.pitch,now,cinematic:true,disk:currentDisk,
   departing:s.event?.second_survivor,projectile:s.event?.second_survivor?null:s.projectile,thermalStart:s.thermalStart,contactNormal:s.event?.normal,contactSeconds:s.event?s.contactSeconds:undefined};
  if(s.effect){renderer.impactVisuals.set(s.event.id,s.effect);options.now=s.effect.born+s.contactSeconds*1000;}
  renderer.freezeRotation(body,s.spinTime,'genesis');
  renderer.drawGenesis(g,body,state.bodies,camera.x,camera.y,camera.radius,options);
  const lunar=s.disk.some(p=>p.lunar),goal=lunar?1:2;
  const formed=lunar?Number(state.bodies.some(b=>b.impact_origin?.batch===s.disk[0]?.batch)):s.disk.filter(p=>p.group&&time-p.born>=p.condense).reduce((set,p)=>set.add(p.group),new Set()).size;
  const missed=!s.event&&state.bodies.some(b=>b.id===s.source&&Math.hypot(...b.position.map((v,k)=>v-body.position[k]))>body.radius/149597870.7*8);
  const dispersed=s.event&&!s.event.second_survivor&&!s.disk.length&&s.contactSeconds>=9;
  const stage=dispersed?'disperso':s.event?.second_survivor?'rasante':!s.event?'01':s.contactSeconds<9?'02':(s.disk.some(p=>p.lunar)?age<(s.disk.at(-1)?.settle||0)*2:progress<.15)?'03':formed<goal?'04':'05';
  const names={disperso:'Impacto sem disco orbital',rasante:'Os dois mundos se separam','01':missed?'Passagem sem contato':'Encontro de mundos','02':'O instante da ruptura','03':'Um disco nasce','04':'A gravidade reúne','05':'Novas luas. Nova história.'};
  const descriptions={disperso:'O encontro terminou sem material em órbita capaz de alimentar uma lua.',rasante:'O contato desviou as trajetórias. Os dois corpos conservam suas massas e seguem em movimento.','01':missed?'O corpo desviou do alvo. Volte ao planeta e experimente um ângulo menor.':'A câmera acompanha o encontro. Arraste para assumir o enquadramento.','02':'O choque aquece a rocha a partir do contato. Material fundido e vapor se espalham.','03':body.environment?.temperature_k>=2000?'Um oceano de magma permanece quente. Inicie a evolução para abrir o enquadramento e acompanhar as luas.':'Rocha fundida e crosta coexistem. Inicie a evolução para abrir o enquadramento e acompanhar as luas.','04':'Poeira alimenta núcleos. Aglomerados se unem, enquanto o material interno retorna ao planeta.','05':'A matéria ejetada agora faz parte de um novo sistema de satélites.'};
  $('genesis').setAttribute('data-phase',stage);
  $('genesis-camera').textContent=s.manual?'Câmera livre':'Câmera de cinema';$('genesis-camera').setAttribute('aria-pressed',String(!s.manual));
  $('genesis-phase').textContent=names[stage];$('genesis-number').textContent=stage==='disperso'?'Fim do encontro':stage==='rasante'?'Contato rasante':stage+' / 05';
  $('genesis-description').textContent=s.error||descriptions[stage];
  $('genesis-clock').textContent=!s.event?'EM APROXIMAÇÃO':age<1?'T + '+fmt(age*24,2)+' horas':'T + '+(age<365.25?fmt(age,1)+' dias':fmt(age/365.25,1)+' anos');
  $('genesis-moons').textContent=dispersed?'0':formed+' / '+goal;
  $('genesis-material').textContent=s.event?fmt(s.event.ejected_mass_solar/Math.max(1e-30,body.mass+s.event.ejected_mass_solar)*100,1)+'%':'—';
  $('genesis-progress').value=progress;
  $('genesis-pause').textContent=state.paused?'▶ Continuar':'Ⅱ Pausar';
  $('genesis-evolve').disabled=!s.disk.some(p=>p.group)||s.contactSeconds<14||s.evolving||formed>=goal;
  $('genesis-evolve').textContent=dispersed?'Sem disco para acreção':s.evolving?'Evolução em curso…':formed>=goal?'Formação concluída':'▶ Assistir à formação das luas';
  $('genesis-timescale').textContent=s.evolving?'Tempo acelerado · todo o sistema avança · órbitas visuais desaceleradas':(body.environment?.impact_thermal?'Resfriamento em tempo simulado · iluminação integral':'Observação do cenário · iluminação integral');
  for(let i=1;i<=5;i++)$('genesis-step-'+i).setAttribute('data-active',String(i<=Number(stage)));
  return true;
 }
 return {start,close,rate,render,get active(){return !!shot;}};
};
