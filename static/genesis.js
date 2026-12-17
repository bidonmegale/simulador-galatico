/* Gênese: an observation director. All mass and accretion changes belong to the engine. */
window.OrbitaGenesisCamera=function({width,height,seconds=0,contact=null,progress=0,diskReveal=0,manual=false,yaw=.72,pitch=.28,reduced=false}){
 const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
 const reveal=contact==null?0:ease(diskReveal);
 const breathe=ease((contact==null?seconds:seconds-contact)/7)*.06;
 const close=Math.min(width*.197,height*.251)*(1+breathe);
 const wide=Math.min(width/8.6,height/9.8),radius=close*(1-reveal)+wide*reveal;
 const arc=contact==null?0:ease(contact/13);
 const drift=manual||reduced?0:contact==null?.065*ease(seconds/7):.065*ease((seconds-contact)/7)-.34*arc+.16*reveal+.11*ease(progress);
 const recoil=contact==null||reduced||manual?0:Math.exp(-contact*3)*Math.sin(contact*27)*Math.min(2.8,radius*.012);
 const base=height<=620?.43:width<=760?.386:.433;
 return {radius:reduced?wide:radius,x:width*(manual||reduced?.5:.414+.086*reveal)+recoil,y:height*base+recoil*.4,
  yaw:yaw+drift,pitch:pitch+(manual||reduced?0:.14*arc-.22*reveal)};
};
window.createOrbitaGenesis=function({getState,api,renderer}){
 const $=id=>document.getElementById(id),R=window.OrbitaPlanetRenderer;
 let shot=null;
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),ease=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
 const fmt=(x,d=1)=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:d}).format(x);
 // The engine can resolve several conjunctions in one time step. Keep
 // presentation copies at the slow orbital clock until each pair has met.
 function lunarSequence(s,body,time,dt,moon,empty){
  const seeds=s.disk.filter(p=>p.lunar&&p.group);
  if(!seeds.length||renderer.reducedMotion||!s.evolving&&!s.finished)return null;
  const tracks=s.tracks??=new Map(seeds.map(p=>[p.body_id,{...p}]));
  const pair=(body.lunar_contacts||[]).find(c=>tracks.has(c.id)&&tracks.has(c.survivor));
  if(!pair&&empty&&tracks.size){
   // A merger inside the Roche limit can return all its mass to the
   // planet. Finish the recorded encounters before showing the fallback.
   s.fallback=Math.min(1,(s.fallback||0)+dt/3.6);
   const disk=[];
   for(const p of tracks.values()){
    if(p.body_id===moon?.id){disk.push(p);continue;}
    const t=ease(s.fallback);
    if(t===1){tracks.delete(p.body_id);continue;}
    disk.push({...p,a:p.a*(1-t)+.97*t,mean:p.mean+3.7*t*t,
     chunk_radius:p.chunk_radius*(1-t**4),fall:t});
   }
   return {disk,returning:disk.some(p=>p.fall!=null)};
  }
  if(!pair||time<pair.time)return {disk:[...tracks.values()]};
  const a=tracks.get(pair.survivor),b=tracks.get(pair.id);
  const phase=p=>p.mean+2*Math.PI*s.orbitTime/p.period;
  const gap=phase(b)-phase(a);
  const arc=Math.atan2(Math.sin(gap),Math.cos(gap));
  const contact=2*Math.asin(Math.min(1,(a.chunk_radius+b.chunk_radius)/(a.a+b.a)));
  const shot=s.encounter??={elapsed:0,arc};
  shot.elapsed+=dt;
  const hero=tracks.size===seeds.length||tracks.size===2;
  const t=Math.min(1,shot.elapsed/(hero?5.3:2.65));
  const approach=ease(t/.56),transfer=ease((t-.63)/.25);
  const volume=a.chunk_radius**3+b.chunk_radius**3,share=b.chunk_radius**3/volume;
  const distance=arc-2*Math.PI*Math.round((arc-shot.arc)/(2*Math.PI));
  const compression=ease((t-.56)/.09),strain=compression*(1-ease((t-.66)/.28));
  const delta=(distance*(1-approach)+(Math.sign(shot.arc)||1)*contact*approach)*(1-.20*compression)*(1-transfer);
  const heat=ease((t-.56)/.04)*(1-ease((t-.64)/.36));
  const common=a.a+(b.a-a.a)*share;
  const left={...a,a:a.a+(common-a.a)*approach,strain,contactHeat:heat,mean:a.mean+share*(distance-delta),chunk_radius:Math.cbrt(volume*(1-share+share*transfer))};
  const right={...b,a:b.a+(common-b.a)*approach,strain,contactHeat:heat,mean:b.mean-(1-share)*(distance-delta),chunk_radius:b.chunk_radius*Math.cbrt(1-transfer)};
  const disk=[...tracks.values()].filter(p=>p!==a&&p!==b);
  disk.push(left);if(right.chunk_radius>0)disk.push(right);
  const position=R.debrisFlight({...left,orbitTime:s.orbitTime},time);
  const tangent=a.v.map((v,k)=>v*Math.cos(phase(left))-a.u[k]*Math.sin(phase(left)));
  left.axis=right.axis=tangent;
  const flash={...pair,position,tangent,approach_sign:-(Math.sign(shot.arc)||1),attached:true,merge:transfer,
   progress:.46+(t-.56)*.54/.44};
  if(t===1){tracks.set(pair.survivor,left);tracks.delete(pair.id);s.encounter=null;}
  return {disk,flash,focus:[left,right],weight:(hero?1:.18)*ease(t/.51)*(1-ease((t-.76)/.24))};
 }
 function start(target,source){
  const state=getState(),host=state.bodies.find(b=>b.id===target),projectile=state.bodies.find(b=>b.id===source);
  if(!host||!projectile)return;
  const gap=Math.max(0,Math.hypot(...projectile.position.map((v,k)=>v-host.position[k]))-(host.radius+projectile.radius)/149597870.7);
  const speed=Math.hypot(...projectile.velocity.map((v,k)=>v-host.velocity[k]));
  shot={target,source,title:projectile.name+' → '+host.name,projectile:JSON.parse(JSON.stringify(projectile)),thermalStart:host.environment?{temperature:host.environment.temperature_k,dust:host.environment.impact_dust||0}:null,manual:false,born:state.time,last:0,seconds:0,contactSeconds:0,rate:Math.max(1e-7,gap/Math.max(1e-12,speed)/5),spinTime:renderer.rotationTime(host,state.time),yaw:.15,pitch:.52,zoom:1,orbitTime:state.time,disk:[],pending:false,evolving:false};
  shot.returnFocus=document.activeElement;
  $('genesis').hidden=false;document.body.classList.toggle('genesis-active',true);
  $('genesis-title').textContent=shot.title;$('genesis').focus?.();
 }
 function close(){
  if(!shot)return;
  const focus=shot.returnFocus;
  renderer.projectileSprite=null;
  pointer=null;shot=null;$('genesis').hidden=true;document.body.classList.toggle('genesis-active',false);
  focus?.focus?.({preventScroll:true});
 }
 $('genesis-exit').onclick=close;
 function cameraMode(manual){
  if(!shot)return;
  const s=shot;s.yaw=s.lastCamera?.yaw??s.yaw;s.pitch=s.lastCamera?.pitch??s.pitch;
  if(!manual){
   const auto=window.OrbitaGenesisCamera({width:1,height:1,seconds:s.seconds,contact:s.event?s.contactSeconds:null,progress:s.progress||0,diskReveal:s.diskReveal||0,yaw:0,pitch:0,reduced:renderer.reducedMotion});
   s.yaw-=auto.yaw;s.pitch-=auto.pitch;s.zoom=1;
  }
  s.manual=manual;pointer=null;
  $('genesis-camera').setAttribute('aria-pressed',String(!manual));
 }
 $('genesis-camera').onclick=()=>{if(shot)cameraMode(!shot.manual);};
 $('genesis-pause').onclick=()=>{
  if(!shot)return;
  const resume=getState().paused;
  if(shot.finished&&resume&&shot.endPaused)close();
  api('control',{paused:!resume}).catch(fail);
 };
 $('genesis-evolve').onclick=async()=>{
  if(!shot?.disk.some(p=>p.group)||shot.evolving||shot.finished)return;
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
 $('genesis').addEventListener('wheel',e=>{
  if(!shot)return;e.preventDefault();
  if(!shot.manual)cameraMode(true);
  shot.zoom=clamp(shot.zoom*Math.exp(-.0015*e.deltaY),.35,4);
 },{passive:false});
 $('genesis').addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}});
 function rate(snapshot){
  if(!shot)return null;
  if(shot.evolving||shot.finished)return 0;
  if(!shot.event||shot.event.second_survivor)return shot.rate;
  const period=shot.disk.find(p=>p.group)?.period||.15;
  return Math.min(snapshot.speed,period*(.004+.038*ease(shot.contactSeconds/11)));
 }
 function render(g,width,height,now){
  if(!shot)return false;
  const s=shot,state=getState(),body=state.bodies.find(b=>b.id===s.target);
  if(!body){close();return false;}
  const dt=s.last?clamp((now-s.last)/1000,0,.5):0;s.last=now;
  if(!state.paused){s.seconds+=dt;if(s.event)s.contactSeconds+=dt;}
  if(!s.event){
   const event=state.events.find(e=>e.survivor===s.target&&(e.removed===s.source||e.second_survivor===s.source)&&e.time>=s.born);
   if(event){
    s.event=event;s.spinTime=event.time;
    s.disk=(body.impact_disk||[]).filter(p=>p.batch===event.ejecta_batch).map(p=>({...p}));
    s.effect=renderer.activeImpacts(body.id).find(e=>e.event.id===event.id);
    s.orbitTime=state.time;
   }
  }
  if(s.evolving&&!s.encounter&&!state.paused){
   s.blend=Math.min(1,s.blend+dt/.7);
   s.displayTime=s.fromTime+(s.toTime-s.fromTime)*ease(s.blend);
  }
  const lunar=s.disk.some(p=>p.lunar);
  const moon=lunar&&state.bodies.find(b=>b.impact_origin?.batch===s.disk[0].batch);
  const empty=lunar&&s.blend>=1&&!body.impact_disk?.some(p=>p.batch===s.disk[0].batch&&p.group);
  // While decades pass, angular motion is deliberately slowed so mergers can be read.
  if(!state.paused&&!s.finished)s.orbitTime=s.evolving?s.orbitTime+dt*(s.disk[0]?.period||1)*.035:state.time;
  const sequence=lunarSequence(s,body,s.displayTime,state.paused?0:dt,moon,empty);
  if(s.evolving&&!sequence?.flash&&!sequence?.returning){
   const end=moon?moon.impact_origin.formed:Math.max(...s.disk.filter(p=>p.group).map(p=>p.born+p.condense));
   if(empty||!lunar&&s.displayTime>=end){s.returned=empty&&!moon;s.evolving=false;s.finished=true;s.finale=0;s.displayTime=state.time;}
   else if(!state.paused&&!s.pending&&s.blend>=1){
    const elapsed=state.time-s.event.time;
    const settle=s.disk.find(p=>p.group)?.settle||0;
    const packets=state.bodies.filter(p=>p.debris?.batch===s.disk[0].batch&&p.debris.group);
    const next=window.OrbitaCollisions.nextConjunction(packets);
    // Resolve the rain and cooling first. Then step to the actual next
    // conjunction rather than searching the calendar in fixed increments.
    if(lunar&&elapsed>=2*settle&&!next){
     s.stable=true;s.evolving=false;s.finished=true;s.finale=0;
    }else{
     s.pending=true;s.fromTime=s.displayTime;
     const step=elapsed<2*settle&&!renderer.reducedMotion?settle/11:(next?.at??end)-state.time+.00001;
     const jump=step<=365?api('lab-step',{days:clamp(step,.01,365)}):api('time-jump',{years:clamp(step/365.25,1,100)});
     jump.then(()=>{s.toTime=getState().time;s.blend=0;})
      .catch(error=>{if(shot===s){s.evolving=false;fail(error);}}).finally(()=>s.pending=false);
    }
   }
  }
  if(s.finished&&!state.paused){s.finale+=dt;if(s.finale>=4&&!s.endPaused){s.endPaused=true;api('control',{paused:true}).catch(fail);}}
  const time=s.evolving?s.displayTime:state.time;
  const age=s.event?Math.max(0,time-s.event.time):0;
  let currentDisk=lunar?(body.impact_disk||[]).filter(p=>p.batch===s.disk[0].batch):s.disk;
  if(sequence){
   // The next snapshot can already have removed a whole stream. Keep its
   // presentation copy until the interpolated clock reaches the landing.
   const inner=s.disk.filter(p=>!p.group&&age<window.OrbitaCollisions.rainDuration(p));
   currentDisk=[...inner,...sequence.disk];
  }
  const initialSeeds=s.disk.filter(p=>p.group).length;
  const progress=lunar&&initialSeeds?clamp((initialSeeds-currentDisk.filter(p=>p.group).length)/Math.max(1,initialSeeds-1),0,1):s.disk.length?clamp(age/Math.max(...s.disk.map(p=>p.condense)),0,1):0;
  if((s.evolving||s.finished)&&!state.paused)s.diskReveal=Math.min(1,(s.diskReveal||0)+dt/7);
  const camera=window.OrbitaGenesisCamera({width,height,diskReveal:s.diskReveal||0,seconds:s.seconds,contact:s.event?s.contactSeconds:null,progress,manual:s.manual,yaw:s.yaw,pitch:s.pitch,reduced:renderer.reducedMotion});
  camera.radius*=s.zoom;
  s.progress=progress;let focusWeight=0;
  if(s.evolving&&!s.manual&&!renderer.reducedMotion){
   const first=ease((progress-.30)/.06)*(1-ease((progress-.45)/.05));
   const last=ease((progress-.76)/.06)*(1-ease((progress-.95)/.05));
   const seed=currentDisk.find(p=>p.group);
   const cooling=seed?age/seed.settle:0;
   const gather=sequence?ease((cooling-.88)/.37)*(1-ease((cooling-1.49)/.40)):0;
   const weight=sequence?sequence.weight||gather:Math.max(first,last);
   const packet=sequence?seed:currentDisk.find(p=>p.group===(last>first?2:1));
   camera.pitch+=(gather*.49+(sequence?.weight||0)*.52);
   if(packet&&weight>0){
    focusWeight=weight;
    // Frame the actual growing moons, rather than forcing the parent into
    // every close-up. The minimum span prevents a zoom spike at coalescence.
    const margin=sequence?.focus ? .034 : .18;
    const m=R.viewMatrix(camera.yaw,camera.pitch),bounds=[[Infinity,-Infinity],[Infinity,-Infinity]];
    const subjects=sequence?.focus||(gather?[packet]:currentDisk.filter(p=>p.group===packet.group));
    for(const part of subjects){
     const structure=R.debrisStructure(part,currentDisk,time);if(structure.radius<.001)continue;
     const position=R.debrisFlight({...part,mean:structure.mean,orbitTime:s.orbitTime},time);
     for(let k=0;k<2;k++){
      const q=position.reduce((sum,v,j)=>sum+v*m[k*3+j],0);
      bounds[k][0]=Math.min(bounds[k][0],q-structure.radius-margin);bounds[k][1]=Math.max(bounds[k][1],q+structure.radius+margin);
     }
    }
    if(Number.isFinite(bounds[0][0])){
     const close=!!sequence?.focus;
     const zoom=Math.min(camera.radius*(close?29:sequence?11:width<700?2.8:3.8),
      width*.72/Math.max(close?.35:.98,bounds[0][1]-bounds[0][0]),
      height*.45/Math.max(close ? .216 : gather ? .87 : 1.7,bounds[1][1]-bounds[1][0]));
     // Track before zooming so the encounter cannot leave the screen.
     camera.radius*=Math.pow(zoom/camera.radius,weight);
     const track=1-(1-weight)**3;
     camera.x-= (bounds[0][0]+bounds[0][1])*.5*camera.radius*track;
     camera.y+= (bounds[1][0]+bounds[1][1])*.5*camera.radius*track;
    }
   }
  }
  // Reconcile the slowed track with the satellite's true longitude before
  // moving in. The remnant and its moon then fit in the same field of view.
  let newborn;
  if(s.finished&&moon&&sequence){
   const position=moon.position.map((v,k)=>(v-body.position[k])*149597870.7/body.radius);
   const [dx,dy,dz]=position,plane=Math.hypot(dx,dy);
   const blend=ease(s.finale/2.8),push=s.manual?0:ease((s.finale-1.25)/2.65);
   newborn={body:moon,position,blend,push};
   if(!s.manual){
    const yaw=Math.atan2(dx,dy)-Math.asin(Math.min(.95,1.62/Math.max(.001,plane)));
    const pitch=Math.atan2(dz,dx*Math.sin(yaw)+dy*Math.cos(yaw))+.19;
    const turn=yaw-camera.yaw;
    camera.yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*blend;
    camera.pitch+=(pitch-camera.pitch)*blend;
    camera.radius+=(Math.min(width*.21,height*.292)-camera.radius)*push;
    camera.x+=(width*.265-camera.x)*push;
    camera.y+=(height*(width<=760?.35:.437)-camera.y)*push;
   }
  }
  $('genesis').setAttribute('data-focus',String(focusWeight>.05));
  s.lastCamera=camera;
  const options={time,orbitTime:s.orbitTime,yaw:camera.yaw,pitch:camera.pitch,now,cinematic:true,viewport:[width,height],disk:currentDisk,lunarSequence:sequence,newborn,
   departing:s.event?.second_survivor,projectile:s.event?.second_survivor?null:s.projectile,thermalStart:s.thermalStart,contactNormal:s.event?.normal,contactSeconds:s.event?s.contactSeconds:undefined};
  if(s.effect){options.now=s.effect.born+s.contactSeconds*1000;options.replayImpact=s.effect;}
  if(s.event&&!s.event.second_survivor)options.rotationTime=s.spinTime;
  if(g.fillRect){
   g.fillStyle='#040915';g.fillRect(0,0,width,height);
   R.drawStarfield(g,width,height,camera.yaw,camera.pitch,.73);
  }
  renderer.drawGenesis(g,body,state.bodies,camera.x,camera.y,camera.radius,options);
  const goal=lunar?1:2;
  const formed=lunar?Number(!!moon&&(!sequence||s.finished)):s.disk.filter(p=>p.group&&time-p.born>=p.condense).reduce((set,p)=>set.add(p.group),new Set()).size;
  const missed=!s.event&&state.bodies.some(b=>b.id===s.source&&Math.hypot(...b.position.map((v,k)=>v-body.position[k]))>body.radius/149597870.7*8);
  const dispersed=s.event&&!s.event.second_survivor&&!s.disk.length&&s.contactSeconds>=9;
  const stage=s.returned?'retorno':dispersed?'disperso':s.event?.second_survivor?'rasante':!s.event?'01':s.contactSeconds<9?'02':(s.disk.some(p=>p.lunar)?age<(s.disk.at(-1)?.settle||0)*2:progress<.15)?'03':formed<goal?'04':'05';
  const budget=s.event?.ejecta_budget,gas=body.environment?.model==='giant';
  const projectile=state.bodies.find(p=>p.id===s.source);
  const speed=s.event?.speed_kms??(projectile?Math.hypot(...projectile.velocity.map((v,k)=>v-body.velocity[k]))*149597870.7/86400:0);
  const share=band=>fmt(100*budget[band].mass/s.event.ejected_mass_solar,1)+'%';
  const count=currentDisk.filter(p=>p.group).length;
  const rain=sequence&&currentDisk.some(p=>!p.group&&age>window.OrbitaCollisions.rainDuration(p)*.56);
  const names={retorno:'O material retorna ao planeta',disperso:'Impacto sem disco orbital',rasante:'Os dois mundos se separam',
   '01':missed?'Passagem sem contato':'Encontro de mundos',
   '02':s.contactSeconds<2?'O instante da ruptura':gas?'Vapor nas nuvens':s.contactSeconds<5?'Pluma de impacto':'Material em voo',
   '03':rain?'Chuva de magma':focusWeight>.4?'Primeiros núcleos':'Disco de rocha e vapor',
   '04':s.stable?'Órbitas separadas':sequence?.returning?'Queda dos aglomerados':sequence?.flash?'Fusão de aglomerados':'A gravidade reúne',
   '05':'Uma nova lua'};
  const descriptions={
   retorno:'As marés dispersaram os aglomerados. A massa retornou ao planeta e nenhuma lua permaneceu em órbita.',
   disperso:budget?share('fallback')+' do material ejetado retorna ao planeta e '+share('escape')+' escapa.':'O choque não deixou um disco de detritos.',
   rasante:'O contato desviou as trajetórias. Os dois corpos conservam suas massas e seguem em movimento.',
   '01':missed?'O corpo passou ao largo. Tente um ângulo menor.':'Arraste para girar a câmera. Use a roda para aproximar ou afastar.',
   '02':gas?'O choque agita as camadas de gás.':budget?'Da massa ejetada, '+share('fallback')+' retorna, '+share('orbit')+' entra em órbita e '+share('escape')+' escapa.':'A zona de contato se aquece e o material se espalha.',
   '03':rain?'O vapor condensa. Gotas de rocha fundida reentram ao longo do plano do disco.':s.evolving?'A poeira se concentra em torno de '+count+' núcleos além do limite de Roche.':'Parte dos detritos manteve velocidade lateral suficiente para circular em torno do planeta.',
   '04':s.stable?'Os aglomerados restantes não se encontram em condições de fusão.':sequence?.returning?'Os núcleos perderam sustentação orbital e retornam ao planeta.':sequence?.flash?'O calor se concentra na junção das rochas. O núcleo maior incorpora o material da menor.':count+' aglomerados externos · limite de Roche a '+fmt(window.OrbitaCollisions.rocheDistance(body)*149597870.7,0)+' km do centro.',
   '05':moon?fmt(moon.radius,0)+' km de raio · órbita a '+fmt(moon.kepler.a*149597870.7,0)+' km do centro · '+fmt(moon.environment?.temperature_k||0,0)+' K.':'A matéria ejetada formou novos satélites.'
  };
  $('genesis').setAttribute('data-phase',stage);
  $('genesis-camera').textContent=s.manual?'Câmera livre':'Câmera de cinema';$('genesis-camera').setAttribute('aria-pressed',String(!s.manual));
  if($('genesis-phase').textContent!==names[stage])$('genesis-phase').textContent=names[stage];
  $('genesis-number').textContent=s.returned||stage==='disperso'?'Fim do encontro':stage==='rasante'?'Contato rasante':stage+' / 05';
  $('genesis-description').textContent=s.error||descriptions[stage];
  $('genesis-clock').textContent=missed?'SEM CONTATO':!s.event?'EM APROXIMAÇÃO':'T + '+(age<1/24?fmt(age*1440,1)+' min':age<1?fmt(age*24,2)+' h':age<365.25?fmt(age,1)+' dias':fmt(age/365.25,1)+' anos');
  $('genesis-speed').textContent=fmt(speed,1)+' km/s';
  $('genesis-moons').textContent=s.finished&&moon?'1 / 1':String(formed);
  const pre=s.event?.pre_contact;
  const mass=pre?pre.target.mass_solar+pre.projectile.mass_solar:body.mass;
  $('genesis-material').textContent=s.event?fmt(s.event.ejected_mass_solar/Math.max(1e-30,mass)*100,2)+'%':'—';
  $('genesis-progress').value=progress;
  $('genesis-pause').textContent=state.paused?(s.endPaused?'▶ Retomar':'▶ Continuar'):'Ⅱ Pausar';
  $('genesis-pause').title=s.endPaused?'Voltar ao laboratório e retomar a simulação':'';
  const wait=renderer.reducedMotion?0:Math.ceil(14-s.contactSeconds);
  $('genesis-evolve').disabled=s.finished||!s.disk.some(p=>p.group)||wait>0||s.evolving||formed>=goal;
  $('genesis-evolve').textContent=s.returned||s.stable?'Sem lua em órbita':dispersed?'Sem disco para acreção':s.evolving?'Evolução em curso…':formed>=goal?'Formação concluída':!s.disk.length?'Observando a ejeção…':wait>0?'Formação lunar em '+wait+' s':'▶ Assistir à formação das luas';
  $('genesis-timescale').textContent=s.finished?'Resultado incorporado ao cenário':s.evolving?'Todo o sistema avança · órbitas em câmera lenta':s.disk.length?'Assistir à formação avança o tempo de todo o sistema':'Tempo da simulação · câmera lenta';
  for(let i=1;i<=5;i++)$('genesis-step-'+i).setAttribute('data-active',String(i<=Number(stage)));
  return true;
 }
 return {start,close,rate,render,get active(){return !!shot;}};
};
