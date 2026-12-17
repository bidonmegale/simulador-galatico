/* Planetary laboratory UI; state-changing experiments use the existing API. */
window.createOrbitaLabUI=function({getState,api,renderer,drawSphere,toast,calendar,selected,updateCivilization,observeSite,orbitalView,showCollision}){
 const $=id=>document.getElementById(id),M=window.OrbitaLab;
 let target=null,undo=[],busy=false,timeJumpBusy=false,lastFormTarget=null,previewYaw=.7,previewPitch=.35,previewRoll=0,previewZoom=1,previewKey='',meteorReturnSpeed=null,picking=false,pickWasPlaying=false,aim={latitude:0,longitude:0},previewView=null,lastPreviewNow=0,cinemaSuppressed=false,cinemaProjectile=null,factorsKey='';

 const scene=$('lab-dialog');scene.hidden=true;
 const sphereFlights=[];
 let launchSequence=0;
 let dismissed=null,proximityOpened=false;
 scene.classList.toggle('lab-overlay',true);
 Object.defineProperty(scene,'open',{get:()=>!scene.hidden});
 let returnFocus=null;
 scene.showScene=()=>{
  returnFocus=document.activeElement;
  scene.hidden=false;
  document.body.classList.toggle('lab-active',true);
 };
 scene.close=()=>{
  sphereFlights.length=0;
  const hadFocus=scene.contains?.(document.activeElement);
  scene.hidden=true;dismissed=target;document.body.classList.toggle('lab-active',false);
  if(!busy&&!timeJumpBusy)$('game-evolve-submit').disabled=false;
  scene.dispatchEvent(new Event('close'));if(hadFocus)returnFocus?.focus?.();
 };
 $('lab-back').onclick=()=>scene.close();
 scene.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();scene.close();}});
 // A persistent observation bench and an independently scrolling experiment workspace.
 const stage=document.createElement('div');stage.className='lab-stage';stage.append($('lab-canvas'));scene.append(stage);
 const overview=document.createElement('aside');overview.className='lab-planet-overview';overview.setAttribute('aria-label','Informações e evolução do planeta');scene.append(overview);
 const overviewLabel=document.createElement('span'),overviewTitle=document.createElement('h3'),overviewStats=document.createElement('div');
 overviewLabel.className='eyebrow';overviewLabel.textContent='EVOLUÇÃO DO PLANETA';
 const reportSlot=document.createElement('div'),report=$('impact-report');
 reportSlot.append(report);overview.append(overviewLabel,overviewTitle,reportSlot,overviewStats);
 const sidebar=document.createElement('aside');sidebar.className='lab-interactions';
 sidebar.innerHTML='<span class="eyebrow">BANCADA EXPERIMENTAL</span><h3>Transforme. Observe. Compare.</h3><p class="field-hint">Prepare uma intervenção, aplique e avance o tempo para testar sua hipótese.</p>';
 scene.append(sidebar);
 const nav=document.createElement('nav');nav.className='lab-tabs';nav.setAttribute('aria-label','Áreas do laboratório');sidebar.append(nav);
 const panels={};
 for(const [key,label,icon] of [['life','Vida','🌱'],['space','Civilização','🏛️'],['experiments','Experimentos','🧪']]){
  const button=document.createElement('button');button.type='button';button.textContent=icon+' '+label;button.setAttribute('aria-label',label);button.id='lab-tab-'+key;button.setAttribute('aria-controls','lab-page-'+key);nav.append(button);
  const panel=document.createElement('div');panel.id='lab-page-'+key;panel.className='lab-workspace';nav.append(panel);panels[key]=panel;
  button.onclick=()=>selectPage(scene.dataset.area===key ? '' : key);
 }
 function selectPage(key){
  scene.dataset.area=key;
  for(const [name,panel] of Object.entries(panels)){panel.hidden=name!==key;$('lab-tab-'+name).setAttribute('aria-expanded',String(name===key));}
  if(key==='space')updateCivilization(true);
 }
 panels.experiments.append($('lab-experiments'));

 const tides=window.OrbitaPlanetRenderer.tideSettings;
 for(const [id,key,scale] of [['tide-rigidity','rigidity',1],['tide-stretch','maxStretch',100],['tide-start','startRadii',1]]){
  const input=$(id);
  input.onchange=()=>{
   if(input.value!==''&&input.validity.valid)tides[key]=input.valueAsNumber/scale;
   input.value=String(tides[key]*scale);
  };
 }
 let collisionKey='';
 function updateCollision(){
  const b=body(),valid=b?.kind==='planet'&&b.mass>0;
  const sources=valid?getState().bodies.filter(x=>x.id!==b.id&&['planet','moon','asteroid','comet'].includes(x.kind)&&x.mass>0&&x.mass<=b.mass&&!x.debris&&!x.stream):[];
  const key=JSON.stringify([b?.id,sources.map(x=>[x.id,x.name])]);
  if(key!==collisionKey){
   collisionKey=key;const select=$('collision-source'),previous=select.value;select.replaceChildren();
   for(const source of sources){const option=document.createElement('option');option.value=source.id;option.textContent=source.name;select.append(option);}
   if(sources.some(x=>x.id===previous))select.value=previous;
   else if(b?.name==='Terra'&&sources.some(x=>x.name==='Lua'))select.value=sources.find(x=>x.name==='Lua').id;
   $('collision-feedback').textContent=valid?(sources.length?'':'Nenhum corpo com massa compatível disponível.'):'Selecione um planeta para este experimento.';
  }
  const disk=b?.impact_disk?.filter(p=>p.lunar),packet=disk?.at(-1);
  const moon=sources.findLast(x=>x.parent===b.id&&x.impact_origin?.birth_a);
  let phase='';
  if(packet){
   const age=getState().time-packet.born;
   phase=age<packet.period?'1 · Espiral de ejeção':age<packet.settle*.5?'2 · Disco de rocha e vapor':age<packet.settle*2?'3 · Achatamento e chuva de magma':'4 · Acreção além do limite de Roche';
   if(age>=packet.settle*.5){
    const count=disk.filter(p=>p.batch===packet.batch&&p.group).length;
    if(count)phase+=' · '+count+(count===1?' aglomerado externo':' aglomerados externos');
   }
  }else if(moon){
   const hot=moon.environment?.temperature_k>2100;
   phase=(hot?'5 · Lua incandescente':'6 · Resfriamento e afastamento')+' · '+Math.round(moon.kepler.a*149597870.7).toLocaleString('pt-BR')+' km do centro';
  }
  $('lunar-phase').textContent=phase;
  $('collision-target').textContent=b?.name||'—';
  $('collision-launch').disabled=busy||!valid||!sources.length;
  const source=sources.find(x=>x.id===$('collision-source').value);
  const cinema=!!showCollision&&['planet','moon'].includes(source?.kind);
  $('collision-cinema').hidden=$('cinema-hint').hidden=!cinema;
  $('collision-cinema').disabled=busy||!cinema;
 }
 $('collision-source').onchange=updateCollision;
 async function launchWorld(cinema){
  const b=body();if(b?.kind!=='planet'||busy)return;
  const source=$('collision-source').value;
  busy=true;updateCollision();
  try{
   const snapshot=await api('state');
   await api('collision-launch',{target:b.id,source,speed:Number($('collision-speed').value),angle:Number($('collision-angle').value)});
   undo.push({snapshot,label:'lançar corpo',target:b.id});undo=undo.slice(-8);
   if(cinema)showCollision(b.id,source);
   $('collision-feedback').textContent='Corpo lançado contra '+b.name+'. Acompanhe o impacto e avance a evolução.';
  }catch(error){$('collision-feedback').textContent=error.message;}
  finally{busy=false;update();}
 }
 $('collision-launch').onclick=()=>launchWorld(false);
 $('collision-cinema').onclick=()=>launchWorld(true);

 const sphereHints={
  water:'A água chega a 20 °C. Temperatura e pressão determinam quanto permanece líquido, congela ou vira vapor.',
  co2:'O CO₂ aumenta a pressão e reforça o efeito estufa. Avance o tempo para acompanhar o aquecimento.',
  oxygen:'O O₂ aumenta a pressão e enriquece o ar em oxigênio. Confira a resposta dos colonos na aba Vida.',
  nitrogen:'O N₂ aumenta a pressão seca. A porcentagem de O₂ cai por diluição, mas sua pressão parcial permanece igual na entrega.'
 };
 // Densidades de referência em kg/m³: água líquida e gases ideais a 20 °C e 1 bar.
 const sphereDensity={water:1000,co2:1.806,oxygen:1.313,nitrogen:1.149};
 let doseByLayer=false;
 function syncSphereDose(){
  const b=body();if(!b?.environment)return;
  const material=$('lab-sphere-material').value;
  const kgPerMeter=4*Math.PI*(b.radius*1000)**2*sphereDensity[material];
  const layer=$('lab-sphere-layer'),mass=$('lab-sphere-mass');
  const field=doseByLayer?mass:layer;
  const value=doseByLayer?Number(layer.value)*kgPerMeter:Number(mass.value)/kgPerMeter;
  field.value=Number.isFinite(value)&&value>0?Number(value.toPrecision(12)):'';
  spherePreview();
 }
 function spherePreview(){
  const b=body();if(!b?.environment||b.environment.model==='giant')return;
  const water=$('lab-sphere-material').value==='water',mass=Number($('lab-sphere-mass').value),env=b.environment;
  $('sphere-dose-small').textContent=water?'Camada de 1 cm':'+0,01 bar';
  $('sphere-dose-large').textContent=water?'Camada de 1 m':'+0,1 bar';
  const output=$('sphere-dose-preview');
  if(!Number.isFinite(mass)||mass<1||mass>1e30){output.textContent='Informe uma massa de 1 a 10³⁰ kg.';return;}
  const fmt=v=>v.toLocaleString('pt-BR',{maximumSignificantDigits:4,notation:(v>=1e8||v>0&&v<.001)?'scientific':'standard'});
  const delta=water?0:mass*M.gasBarPerKg(b),pressure=env.dry_pressure_bar+delta;
  const layer=mass/(1000*4*Math.PI*(b.radius*1000)**2);
  output.textContent=water?`Entrega de ${fmt(mass/1e12)} km³ de água. Distribuída por toda a superfície de ${b.name}, equivale a uma camada de ${fmt(layer)} m antes das mudanças de fase.`:`Pressão seca em ${b.name}: ${fmt(env.dry_pressure_bar)} → ${fmt(pressure)} bar (acréscimo de ${fmt(delta)} bar).`;
  if($('lab-sphere-material').value==='co2'&&env.temperature_k<304.13)output.textContent=`Se todo o CO₂ ficar no ar, haverá um acréscimo de ${fmt(delta)} bar. A temperatura da superfície determina quanto permanece no ar.`;
  if(mass+(water?env.added_water_liters:0)>env.base_mass_kg*.01||!water&&pressure+(env.condensed_co2_bar||0)>200)output.textContent+=' Essa dose excede o limite do modelo.';
 }
 function sphereHint(){$('lab-sphere-hint').textContent=sphereHints[$('lab-sphere-material').value]+($('lab-sphere-material').value==='water'?'':' A espessura equivale ao volume do gás a 20 °C e 1 bar distribuído por toda a superfície.');syncSphereDose();}
 function setSphereDose(large){
  const b=body();if(!b?.environment)return;
  const water=$('lab-sphere-material').value==='water';
  doseByLayer=water;
  if(water)$('lab-sphere-layer').value=large?1:.01;
  else $('lab-sphere-mass').value=Number(((large?.1:.01)/M.gasBarPerKg(b)).toPrecision(10));
  syncSphereDose();
 }
 $('sphere-dose-small').onclick=()=>setSphereDose(false);
 $('sphere-dose-large').onclick=()=>setSphereDose(true);
 $('lab-sphere-mass').oninput=()=>{doseByLayer=false;syncSphereDose();};
 $('lab-sphere-layer').oninput=()=>{doseByLayer=true;syncSphereDose();};
 $('lab-sphere-action').addEventListener('toggle',spherePreview);
 $('lab-sphere-material').onchange=sphereHint;
 const metrics=scene.querySelector('.lab-metrics');metrics.classList.add?.('lab-telemetry');stage.append(metrics,$('lab-status'));
 const life=$('lab-game-panel');panels.life.append(life);
 const civilizationPanel=$('civilization-panel');
 panels.space.append(civilizationPanel);civilizationPanel.hidden=false;
 const spaceSummary=$('lab-space-summary');
 const planetaryCards=$('civilization-projects-planetary'),stellarCards=$('civilization-projects-stellar');
 let spaceSignature='';
 function updateSpace(b,state){
  const c=b&&M.gameEnsure(b),projects=c?M.spaceStatus(b,state):[];
  const signature=JSON.stringify([b?.id,c?.space.active,busy,projects.map(p=>[p.reason,Math.floor(p.progress*1000)])]);
  spaceSummary.textContent=c?`${b.name} · ${n(c.space.industry,0)} pontos industriais · ${n(c.space.health*100,0)}% de conservação · ${M.spacePower(b,state).toExponential(2)} W no espaço`:'Projetos locais indisponíveis neste mundo.';
  $('civilization-project-hint').hidden=!c;
  if(signature===spaceSignature)return;spaceSignature=signature;
  planetaryCards.replaceChildren();stellarCards.replaceChildren();
  for(const p of projects){
   const card=document.createElement('article');card.className='space-project';
   const title=document.createElement('strong');title.textContent=p.name;
   const desc=document.createElement('p');desc.textContent=p.description;
   const details=document.createElement('small');details.textContent=`K ≥ ${p.k} · ${n(p.cost,0)} pontos · ≥ ${n(p.years,0)} anos`;
   const progress=document.createElement('progress');progress.max=1;progress.value=p.progress;progress.setAttribute('aria-label',p.name);
   const status=document.createElement('span');status.textContent=`${n(p.progress*100,1)}% · ${p.reason||'Pronto para construir'}`;
   const button=document.createElement('button');button.type='button';button.className='secondary';const active=c.space.active===p.id;button.textContent=active?'Pausar construção':p.progress>=1?'Em operação':p.progress>0?'Retomar obra':'Construir';button.disabled=busy||(!active&&!p.available);button.onclick=()=>experiment({action:'space_project',project:active?'pause':p.id},'projeto espacial');
   card.append(title,desc,details,progress,status,button);
   (p.id==='satellites'||p.id==='orbital'?planetaryCards:stellarCards).append(card);
  }
 }

 const hud=document.createElement('div');hud.className='lab-scene-controls';
 hud.append(scene.querySelector('.lab-calendar'),scene.querySelector('.lab-time'),scene.querySelector('.lab-view-controls'),scene.querySelector('.impact-cinema-controls'),$('lab-globe-hint'));scene.append(hud);
 // Keep errors and undo visible regardless of the active workspace.
 sidebar.append($('lab-unsupported'),$('lab-error'),$('lab-undo'));
 scene.querySelector('.lab-grid').hidden=true;
 selectPage('');
 const actions=sidebar.querySelectorAll('.lab-action');
 for(const action of actions){
  action.open=false;
  action.addEventListener('toggle',()=>{if(action.open)for(const other of actions)if(other!==action)other.open=false;});
 }
 const numberFormats=new Map();
 function n(value,digits=2){
  if(!numberFormats.has(digits))numberFormats.set(digits,new Intl.NumberFormat('pt-BR',{maximumFractionDigits:digits}));
  return numberFormats.get(digits).format(value);
 }
 const big=v=>Math.abs(v)>=1e6?v.toExponential(3).replace('.',','):n(v,3);
 const temperature=v=>v>2000?`${n(v,0)} K`:`${n(v-273.15,2)} °C`;
 function body(){return getState()?.bodies.find(b=>b.id===target);}
 function controls(enabled){$('lab-pick-target').disabled=!enabled||busy;$('lab-play').disabled=picking||busy;for(const id of ['lab-shade-submit','lab-mirror-submit','lab-sphere-submit','lab-meteor-submit','lab-giant-submit','game-evolve-submit','lab-step'])$(id).disabled=!enabled||busy;$('lab-undo').disabled=!undo.length||busy;if(picking)$('lab-step').disabled=true;}
 function defaults(b){
  if(!b.environment||lastFormTarget===b.id)return;lastFormTarget=b.id;
  $('lab-shade-percent').value=b.environment.sunshade_percent||0;
  $('lab-mirror-gain').value=b.environment.mirror_gain_percent??0;
  doseByLayer=false;$('lab-sphere-material').value='water';$('lab-sphere-mass').value=1e18;sphereHint();
  const view=orbitalView?.()||{yaw:previewYaw,roll:previewRoll,pitch:previewPitch};
  const initial=window.OrbitaPlanetRenderer.pickSurface(b,0,0,{time:getState().time,rotationTime:renderer.rotationTime(b,getState().time),...view});if(initial)setAim(initial.latitude,initial.longitude);
  $('lab-projectile-type').value='meteor';$('lab-water-fraction').value=0;$('lab-rock-fraction').value=100;$('lab-metal-fraction').value=0;$('lab-diameter').value=10;$('lab-density').value=3000;$('lab-speed').value=20;
  if(b.environment?.model==='giant'){const e=b.environment;$('lab-probe-pressure').value=e.probe_pressure_bar;$('lab-internal-flux').value=e.internal_flux_w_m2;$('lab-optical-depth').value=e.optical_depth;$('lab-giant-albedo').value=e.albedo;}
 }
 async function open(id,fromProximity=false){
  if(scene.open&&target===id)return;
  if(scene.open)scene.close();
  proximityOpened=fromProximity;
  globeControls.reset();previewZoom=1;target=id;lastFormTarget=null;previewKey='';previewView=null;lastPreviewNow=0;$('lab-error').textContent='';selectPage('');
  const b=body();if(!b)return;
  homeView(b);cinemaSuppressed=false;cinemaProjectile=null;$('lab-cinema').checked=!renderer.reducedMotion;$('lab-zoom-value').textContent='1×';
  $('lab-dialog').showScene();
  try{
   const snapshot=await api('state');
   if(!$('lab-dialog').open)return;
   if($('lab-dialog').open)await api('lab-open',{target:id});
  }catch(error){$('lab-error').textContent=error.message;}
  update();
 }
 async function experiment(data,label){
  if(busy)return;busy=true;$('lab-error').textContent='';controls(false);if(data.action==='game_evolve')$('game-evolve-submit').textContent='Avançando…';
  try{
   const snapshot=await api('state');
   if(!$('lab-dialog').open)return;
   if(picking&&pickWasPlaying)snapshot.paused=false;
   if(data.action==='meteor'&&meteorReturnSpeed===null)meteorReturnSpeed=snapshot.speed;
   const result=await api('lab-action',{target,...data});
   if(data.action==='sphere'&&!renderer.reducedMotion)sphereFlights.push({target,start:null,material:data.material,mass:data.mass_kg,lane:launchSequence++%5});
   if(data.action==='meteor'){
    // Direct globe navigation dismisses one shot; the checkbox controls future shots.
    globeControls.reset();cinemaSuppressed=false;
    const launched=result?.bodies?.find(b=>b.id===target)||body();
    cinemaProjectile=launched?.environment?.experiments.at(-1)?.projectile||null;
    pickMode(false,false);
   }
   undo.push({snapshot,label,target});undo=undo.slice(-8);previewKey='';
   toast(data.action==='meteor'?'Meteoro lançado. Acompanhe o impacto e o relatório.':data.action==='game_evolve'?`Todo o sistema avançou ${n(data.years,0)} anos. Data e outros mundos atualizados.`:'Experimento aplicado. Observe a evolução do ambiente.');
  }catch(error){$('lab-error').textContent=error.message;}finally{busy=false;$('game-evolve-submit').textContent='Avançar';update();}
 }
 function setAim(latitude,longitude,writeFields=true){
  if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)return;
  aim={latitude,longitude};if(writeFields){$('lab-target-lat').value=latitude.toFixed(3);$('lab-target-lon').value=longitude.toFixed(3);}
  $('lab-target-label').textContent=`${n(Math.abs(latitude),2)}° ${latitude<0?'S':'N'} · ${n(Math.abs(longitude),2)}° ${longitude<0?'O':'L'}`;
  previewKey='';
 }
 function pickMode(enabled,resume=true){
  if(enabled===picking)return;
  picking=enabled;previewKey='';
  $('lab-pick-target').textContent=enabled?'✓ Concluir seleção':'◎ Escolher no globo';$('lab-pick-target').setAttribute('aria-expanded',String(enabled));
  $('universe').style.cursor=enabled?'crosshair':'';
  $('lab-globe-hint').textContent=enabled?'CLIQUE NA SUPERFÍCIE PARA MARCAR · ARRASTE PARA GIRAR':'Arraste para girar · roda ou pinça para aproximar';
  $('lab-target-status').textContent=enabled?'Tempo pausado para mirar. Clique no planeta; arraste para escolher o outro lado.':'Mira definida. Você pode ajustar as coordenadas ou escolher outro ponto.';
  if(enabled){pickWasPlaying=!getState().paused;$('lab-meteor-action').open=true;api('control',{paused:true}).catch(error=>toast(error.message));}
  else{const restore=pickWasPlaying;pickWasPlaying=false;if(restore&&resume)api('control',{paused:false}).catch(error=>toast(error.message));}
  update();
 }
 $('lab-pick-target').onclick=()=>pickMode(!picking);
 for(const id of ['lab-target-lat','lab-target-lon'])$(id).oninput=()=>{if($('lab-target-lat').value!==''&&$('lab-target-lon').value!=='')setAim(Number($('lab-target-lat').value),Number($('lab-target-lon').value),false);};
 $('lab-center-target').onclick=()=>{
  const b=body();if(!b)return;
  const world=window.OrbitaPlanetRenderer.surfaceToWorld(b,[Math.cos(aim.latitude*Math.PI/180)*Math.cos(aim.longitude*Math.PI/180),Math.cos(aim.latitude*Math.PI/180)*Math.sin(aim.longitude*Math.PI/180),Math.sin(aim.latitude*Math.PI/180)],renderer.rotationTime(b,getState().time));
  globeControls.stop();previewYaw=Math.atan2(world[0],world[1]);previewPitch=Math.asin(Math.max(-1,Math.min(1,world[2])));previewRoll=0;previewKey='';
 };
 function updateLifeFactors(b,climate,c,scores){
  const panel=$('game-factors');
  const giant=climate.model==='giant';
  const targets=M.GAME_FACTOR_TARGETS;
  const band=({center,tolerance},scale=1,offset=0)=>[(center-tolerance)/scale-offset,(center+tolerance)/scale-offset];
  const readings=[
   ['temperature','Temperatura',climate.temperature_c,band(targets.temperature,1,273.15),'°C',1,'Muito frio.','Muito quente.'],
   ['pressure','Pressão atmosférica',climate.pressure_bar,[1/targets.pressure,targets.pressure],'bar',4,'Pressão muito baixa.','Pressão muito alta.'],
   ['oxygen','Pressão parcial de oxigênio',M.oxygenPressure(b,c)/100,band(targets.oxygen,100),'bar',4,'Oxigênio disponível insuficiente.','Oxigênio sob pressão excessiva.'],
   ['gravity','Gravidade',climate.gravity,band(targets.gravity),'m/s²',2,'Gravidade muito baixa.','Gravidade muito alta.']
  ];
  const rows=(giant?readings.slice(-1):readings).map(([key,label,value,[min,max],unit,digits,tooLow,tooHigh])=>{
   const score=scores[key];
   let reason='Dentro da faixa ideal.';
   if(value<min)reason=score<.4?tooLow:'Abaixo da faixa ideal.';
   if(value>max)reason=score<.4?tooHigh:'Acima da faixa ideal.';
   return [score,`${label} · ${n(value,digits)} ${unit}`,`${reason} Meta do jogo de ${n(min,2)} a ${n(max,2)} ${unit}.`];
  });
  if(!giant){
   const idealDepth=targets.water/1000;
   const depth=climate.liquid_liters/M.liquidWaterTarget(b)*idealDepth;
   let waterReason='Água líquida suficiente.';
   if(!climate.water_liters)waterReason='Sem reservatório de água. Adicione água em condições que permitam a fase líquida.';
   else if(climate.ice_liters>0)waterReason='Há gelo e vapor. Aqueça o planeta para derreter o gelo.';
   else if(!climate.liquid_liters)waterReason='Toda a água está na atmosfera. Para obter água líquida, ajuste a temperatura ou aumente o reservatório.';
   else if(scores.water<1)waterReason='Há pouca água líquida. Aumente a quantidade mantida nessa fase.';
   rows.splice(2,0,[scores.water,`Água líquida · ${big(climate.liquid_liters)} L`,`${waterReason} Meta do jogo de pelo menos ${n(idealDepth)} m de água líquida em média sobre toda a superfície (agora ${n(depth,2)} m).`]);
  }

  const indicators=rows.map(([score,title,detail])=>{
   const [style,status]=score>=.75?['good','favorável']:score>=.4?['warning','limitante']:['danger','crítico'];
   return [style,`${title} · ${n(score*100,0)}% ${status}`,detail];
  });
  const signature=JSON.stringify([giant,indicators]);
  if(signature===factorsKey)return;
  factorsKey=signature;
  panel.replaceChildren(...indicators.map(([style,title,detail])=>{
   const row=document.createElement('p'),heading=document.createElement('strong'),description=document.createElement('span');
   row.className=`game-factor factor-${style}`;
   heading.textContent=title;
   description.textContent=detail;
   row.append(heading,description);
   return row;
  }));
  if(giant){
   const note=document.createElement('p');
   note.className='field-hint';
   note.textContent='Este gigante não tem superfície sólida. Habitats flutuantes podem sustentar uma colônia.';
   panel.prepend(note);
  }
 }
 function gameUpdate(b,state,climate){
  updateSpace(b,state);
  const c=M.gameEnsure(b),m=M.gameMetrics(b,state);
  $('game-age').textContent=`${n(state.time/M.YEAR_DAYS,2)} anos decorridos`;$('game-life-stage').textContent=m.life_stage;
  $('game-chance').textContent=`${n(m.chance,1)}%`;$('game-chance-meter').value=m.chance;
  $('game-habitability').textContent=`${n(m.habitability,1)}%`;$('game-habitability-meter').value=m.habitability;
  $('game-population').textContent=n(Math.floor(c.population),0);
  $('game-technology').textContent=m.kardashev===null?'Sem civilização energética':`Kardashev ${n(m.kardashev,3)} · ${m.power_w.toExponential(2)} W`;
  $('game-capacity').textContent=`Capacidade do mundo: ${n(Math.floor(m.capacity),0)} habitantes · vegetação: ${n(c.vegetation*100,1)}% · fauna: ${n(c.animals*100,1)}% · O₂: ${n(c.oxygen_percent,2)}% · sequelas: ${n(c.ecological_stress*100,1)}% · vida microbiana: ${n(c.microbial_life*100,1)}% · evolução natural: ${n(c.evolution*100,1)}%`;
  $('game-trend').textContent=m.climate_suitability>75&&(c.ecological_stress>.08||c.infrastructure_damage>.08)?'Clima favorável, recuperação incompleta: biosfera e infraestrutura ainda limitam os recursos e a pesquisa.':c.population<1?(m.chance>=45?'Mundo fértil: a vida poderá evoluir com o tempo.':'Mundo vazio. Experimente transformar o ambiente para favorecer a evolução da vida.'):m.support>.5?(c.population>m.capacity?'Recursos insuficientes: a população tende a cair até a capacidade do mundo.':'População sustentada: crescimento e avanço tecnológico possíveis.'):'Colônia em risco: população em declínio. Melhore as condições de sobrevivência.';
  updateLifeFactors(b,climate,c,m.factors);
 }
 function populationText(value){
  const absolute=Math.abs(value);
  for(const [unit,scale,singular,plural]of [['trillion',1e12,'trilhão','trilhões'],['billion',1e9,'bilhão','bilhões'],['million',1e6,'milhão','milhões'],['thousand',1e3,'mil','mil']])if(absolute>=scale){const amount=absolute/scale;return `${n(amount,2)} ${Math.abs(amount-1)<.000001?singular:plural}`;}
  return n(Math.floor(absolute),0);
 }
 // Keep the selected contact and the open comparison stable through polling,
 // time jumps and the move between the lab and the observatory.
 let siteKey='',siteIndex=0,observing=false,eraYears=0;
 const shortValue=v=>v!==0&&(Math.abs(v)<.001||Math.abs(v)>=10000)?v.toExponential(1).replace('.',','):n(v,Math.abs(v)<1?4:1);
 const percent=v=>n(v*100,1)+'%';
 const elapsedLabel=d=>d<1/24?n(d*1440,0)+' min':d<1?n(d*24,1)+' h':d<M.YEAR_DAYS-1e-8?n(d,1)+' d':Math.abs(d/M.YEAR_DAYS-1)<.05?'1 ano':n(d/M.YEAR_DAYS,d<10*M.YEAR_DAYS?1:0)+' anos';
 function recentSites(b){return M.impactSites(b).slice(-8).reverse();}
 function selectedSite(){const b=body();return b&&recentSites(b)[siteIndex];}
 function phaseOf(b,site,s,m){
  const e=b.environment,d=site.ejecta,temp=n(m.temperature_k,0)+' K',dust=e.impact_dust||0;
  const thermal=e.impact_thermal;
  if(m.model==='giant'){
   const mixing=s.age/s.stormDays;
   return [mixing<.25?'Mancha nas nuvens':s.storm>.01?'Dispersão nas correntes':'Mancha dissipada',
    'Atmosfera a 1 bar · '+temp+'. Sem cratera sólida.','Intensidade da mancha',s.storm];
  }
  if(d&&d.returned_kg<d.fallback_kg*.99999)return ['Detritos em retorno',temp+' · O material ejetado ainda está em voo.','Retorno balístico',d.returned_kg/d.fallback_kg];
  if(thermal&&m.temperature_k>1400){
   const molten=Math.min(1,(m.temperature_k-1400)/600);
   const falling=d&&d.rain_kg>0&&getState().time-d.last_day<.8;
   const phase=falling?'Chuva de magma':molten>=1?'Oceano de magma':'Formação de crosta';
   return [phase,temp+' · '+(site.grazing?'Os dois mundos sobreviveram.':m.vapor_liters>0?'Toda a água está em fase de vapor.':'A rocha perde calor lentamente.'),'Fração fundida',molten];
  }
  if(thermal&&m.temperature_k>850)return ['Crosta incandescente',temp+' · O calor retido na rocha mantém os veios ativos.','Calor residual',Math.min(1,(m.temperature_k-850)/550)];
  if(site.material==='water'&&!site.planetary&&m.liquid_liters>0&&s.wave>.01){
   return ['Ondas em propagação','A frente percorreu '+n(s.distance*b.radius,0)+' km sobre a esfera. A água preencheu a cavidade.','Força das ondas',s.wave];
  }
  if(site.vapor_kg&&m.impact_vapor_kg>site.vapor_kg*.005){
   const cold=m.temperature_k<273.16;
   return [cold?'Deposição de gelo':'Condensação do vapor',shortValue(m.impact_vapor_kg)+' kg de vapor excedente no planeta. '+(cold?'O vapor forma gelo.':'A água retorna como líquido.'),'Vapor local restante',s.mist];
  }
  if(site.grazing)return ['Rastro do encontro','Ambos sobreviveram. O calor se dissipa ao longo da faixa de contato.','Calor local',s.heat];
  if(s.heat>.015&&!site.planetary&&site.material!=='water'){
   const metal=s.metal>.5,cold=s.ice>.2&&m.ice_liters>0;
   return [cold?'Gelo sobre a cratera':metal?'Metal em resfriamento':'Rocha em resfriamento',
    'Cratera de '+shortValue(site.diameter_km)+' km. '+(dust>.02?'Poeira em suspensão · '+percent(dust)+'.':cold?'O vapor deixou depósitos de gelo.':metal?'A mistura metálica retém calor por mais tempo.':'Os canais de rocha fundida estão solidificando.'),'Calor local',s.heat];
  }
  if(dust>.02)return [m.temperature_k<273.16?'Resfriamento e gelo':'Poeira em suspensão',
   'A poeira reduz a temperatura de equilíbrio para '+n(m.equilibrium_k,1)+' K.','Carga de poeira',dust];
  const c=e.civilization;
  if(c.ecological_stress>.005&&c.recovery_years>1)return ['Recuperação ambiental',
   (m.liquid_liters>0?'Há água líquida. ':'')+(c.population>=1?'A reconstrução depende do clima e dos sobreviventes.':'Sem população. A recuperação depende de condições favoráveis.'),'Estresse ecológico',c.ecological_stress];
  if(thermal?.resurfaced>0)return ['Crosta solidificada',temp+' · '+(m.liquid_liters>0?'A água voltou às bacias.':'As regiões refundidas conservam a marca do choque.'),'Superfície refundida',thermal.resurfaced];
  if(site.material==='water')return ['Ondas dissipadas','A água voltou a cobrir o ponto de contato.','Força das ondas',0];
  return ['Cicatriz mineral','A superfície preserva os depósitos em torno da cratera.','Calor local',s.heat];
 }
 function changeTable(b,site,m){
  const e=b.environment,entry=e.experiments.findLast(x=>x.type==='impact'&&x.time===site.time&&x.energy_j===site.energy_j);
  $('impact-comparison').hidden=!entry?.after;
  if(!entry?.after)return;
  const current={...m,...e.civilization,impact_dust:e.impact_dust||0};
  const rows=[['Temp. (K)','temperature_k',v=>n(v,v>999?0:1)]];
  if(m.model!=='giant'){
   rows.push(['Ar (bar)','pressure_bar',shortValue],['Poeira','impact_dust',percent]);
   if(m.water_liters>0)rows.push(['Líquido (L)','liquid_liters',shortValue]);
  }
  if(entry.before.population||current.population)rows.push(['População','population',v=>shortValue(Math.floor(v))],['Danos','infrastructure_damage',percent]);
  if(entry.before.biosphere||current.biosphere)rows.push(['Biosfera','biosphere',percent],['Micróbios','microbial_life',percent]);
  const formatted=rows.map(([label,key,format])=>[label,...[entry.before,entry.after,current].map(x=>x[key]==null?'—':format(x[key]))]);
  const changes=$('impact-changes'),signature=JSON.stringify(formatted);
  if(changes.dataset.key===signature)return;
  changes.dataset.key=signature;
  changes.replaceChildren(...formatted.map(values=>{
   const tr=document.createElement('tr');
   values.forEach((value,i)=>{const cell=document.createElement(i?'td':'th');if(!i)cell.scope='row';cell.textContent=value;tr.append(cell);});
   return tr;
  }));
 }
 function impactInventory(b,site,state,m){
  const items=[],budget=site.ejecta;
  const point=window.OrbitaPlanetRenderer.surfaceCoordinates(b,site.normal,site.time);
  const angle=Math.asin(Math.min(1,Math.hypot(...(site.downrange||[]))))*180/Math.PI;
  $('impact-location').textContent=n(point.latitude,2)+'° lat · '+n(point.longitude,2)+'° lon'+(site.speed_kms!=null?' · '+n(site.speed_kms,1)+' km/s':'')+(site.downrange?' · '+n(angle,1)+'° da normal':'');
  items.push((site.grazing?'Energia neste mundo':'Energia')+' · '+shortValue(site.energy_j)+' J');
  if(site.material!=='gas')items.push((site.material==='water'&&!site.planetary?'Cavidade':site.grazing?'Faixa':site.planetary?'Bacia':'Cratera')+' · '+shortValue(site.diameter_km)+' km');
  if(site.composition)items.push(n(site.composition.water)+'% gelo · '+n(site.composition.rock)+'% rocha · '+n(site.composition.metal)+'% metal');
  if(site.water_kg)items.push('Água entregue · '+shortValue(site.water_kg)+' kg');
  if(site.vapor_kg)items.push('Vapor extra no contato · '+shortValue(site.vapor_kg)+' kg');
  if(m.water_liters>0)items.push('Água agora · '+m.phase);
  if(budget){
   const mass=budget.fallback_kg+budget.orbit_kg+budget.escape_kg;
   const share=amount=>percent(amount/Math.max(mass,1e-30));
   items.push('Massa ejetada · '+shortValue(mass)+' kg',
    'Retorno balístico · '+share(budget.returned_kg)+' de '+share(budget.fallback_kg),
    'Chuva do disco · '+share(budget.rain_kg),
    'Escape · '+share(budget.escape_kg),
    'Calor de reentrada · '+shortValue(budget.heat_j)+' J');
   const fragments=state.bodies.filter(body=>body.debris?.batch===budget.batch);
   const moon=state.bodies.find(body=>body.impact_origin?.batch===budget.batch);
   if(fragments.length)items.push('Disco · '+fragments.length+' pacotes em órbita');
   if(moon)items.push(moon.name+' · '+n(moon.radius,1)+' km de raio');
  }
  const inventory=$('impact-inventory'),key=items.join('|');
  if(inventory.dataset.key!==key){
   inventory.dataset.key=key;
   inventory.replaceChildren(...items.map(item=>{const p=document.createElement('p');p.textContent=item;return p;}));
  }
 }
 function updateImpact(b,state,m){
  const sites=b?.environment&&m?.supported&&!m.pending?recentSites(b):[];
  report.hidden=!sites.length;
  if(!sites.length){siteKey='';return;}
  const key=JSON.stringify([b.id,sites.map(s=>s.event_id||s.time)]);
  const picker=$('impact-site');
  if(siteKey!==key){
   siteKey=key;siteIndex=0;overview.scrollTop=0;
   picker.hidden=sites.length<2;
   picker.replaceChildren(...sites.map((site,i)=>{
    const option=document.createElement('option');
    option.value=String(i);option.textContent=(i?'Anterior '+i:'Mais recente')+' · '+(site.source||'Impacto');return option;
   }));
   picker.value='0';
   $('impact-notice').textContent='';
  }
  const site=sites[siteIndex],s=M.impactState(b,site,state.time);
  const [phase,description,indicator,measure]=phaseOf(b,site,s,m);
  const material={water:'oceano',ice:'gelo',rock:'rocha',gas:'atmosfera',mixed:'solo misto',metal:'metal'}[site.material];
  report.dataset.medium=site.material||'rock';
  $('impact-elapsed').textContent=elapsedLabel(s.age);
  $('impact-source').textContent=[site.source||'Impacto',site.grazing?'rasante':material].filter(Boolean).join(' · ');
  $('impact-phase').textContent=phase;$('impact-outcome').textContent=description;
  $('impact-indicator').textContent=indicator;$('impact-measure').textContent=percent(measure);
  $('impact-meter').value=measure;
  $('impact-focus').hidden=!observeSite;
  $('impact-focus').textContent=observing?'Reenquadrar local':'Ampliar local';
  $('impact-play').textContent=state.paused?'▶ Retomar':'Ⅱ Pausar';
  eraYears=b.environment.impact_thermal&&m.temperature_k>500?Math.min(1e7,Math.max(2,Math.round(m.tau_days/(2*M.YEAR_DAYS)))):0;
  $('impact-era').hidden=!eraYears;
  $('impact-era').textContent=eraYears?'+ '+n(eraYears,0)+' anos · resfriamento':'';
  $('impact-undo').hidden=undo.at(-1)?.target!==b.id||!undo.at(-1)?.impactStep;
  for(const id of ['play','hour','day','month','year','era','site','focus','undo'])$('impact-'+id).disabled=busy||timeJumpBusy||picking;
  if($('impact-details').open){changeTable(b,site,m);impactInventory(b,site,state,m);}
 }
 function leaveImpact(){
  if(!observing)return;
  observing=false;reportSlot.append(report);$('surface-dialog').classList.toggle('observing-impact',false);
  $('impact-focus').textContent='Ampliar local';
 }
 function focusImpact(){
  const b=body(),site=selectedSite();
  if(!b||!site||!observeSite)return;
  const dialog=$('surface-dialog');
  observeSite(b,site);
  if(!dialog.open)return;
  observing=true;
  dialog.classList.toggle('observing-impact',true);
  dialog.append(report);$('impact-focus').textContent='Reenquadrar local';
 }
 $('impact-focus').onclick=focusImpact;
 $('impact-site').onchange=()=>{siteIndex=Number($('impact-site').value)||0;update();if(observing)focusImpact();};
 $('impact-details').addEventListener('toggle',update);
 $('surface-dialog').addEventListener('close',()=>{if(!$('surface-dialog').open)leaveImpact();});
 $('impact-play').onclick=()=>api('control',{paused:!getState().paused}).catch(error=>$('impact-notice').textContent=error.message);
 async function stepImpact(days,years){
  if(busy||picking||timeJumpBusy||!body())return;
  const notice=$('impact-notice'),id=target;
  busy=true;notice.textContent='Calculando…';update();
  try{
   const snapshot=await api('state');
   const result=years?await api('time-jump',{years}):await api('lab-step',{days},{skipPresentation:true});
   undo.push({snapshot,label:'avançar pós-impacto',target:id,impactStep:true});undo=undo.slice(-8);
   if(observing&&selectedSite()?.material==='water')focusImpact();
   notice.textContent='Sistema avançou '+elapsedLabel((result||getState()).time-snapshot.time)+'.';
  }catch(error){notice.textContent=error.message;}
  finally{busy=false;update();}
 }
 $('impact-hour').onclick=()=>stepImpact(1/24);
 $('impact-day').onclick=()=>stepImpact(1);
 $('impact-month').onclick=()=>stepImpact(30);
 $('impact-year').onclick=()=>stepImpact(0,1);
 $('impact-era').onclick=()=>eraYears&&stepImpact(0,eraYears);
 $('impact-undo').onclick=async()=>{
  if(!undo.at(-1)?.impactStep)return;
  await $('lab-undo').onclick();
  $('impact-notice').textContent='';
  if(observing&&selectedSite()?.material==='water')focusImpact();
 };
 function update(){
  updateCollision();
  if(!$('lab-dialog').open)return;
  const b=body();$('lab-name').textContent=b?`Laboratório · ${b.name}`:'Corpo removido';
  $('lab-undo').textContent=undo.length?`↶ Desfazer: ${undo.at(-1).label}`:'↶ Desfazer experimento';
  const state=getState(),date=calendar();$('lab-date').textContent=date.date;$('lab-date').dateTime=date.iso;$('lab-clock').textContent=date.clock;
  $('lab-elapsed').textContent=`${n(state.time/M.YEAR_DAYS,2)} anos desde o início · ${n(state.speed,1)} dias/s`;
  $('lab-play').textContent=state?.paused?'▶ Retomar tempo':'Ⅱ Pausar tempo';
  if(!b){updateImpact(null,state);updateSpace(null,state);$('lab-game-panel').hidden=true;$('lab-status').textContent='O corpo foi removido do cenário.';for(const id of ['lab-temperature','lab-equilibrium','lab-pressure','lab-water','lab-phase','lab-layer'])$(id).textContent='—';$('lab-water-detail').textContent='';controls(false);return;}
  // The orbital scene owns rotation; opening controls must not freeze it.
  defaults(b);
  const m=M.analyse(b,state),valid=m.supported&&!m.pending;
  updateImpact(b,state,m);
  $('lab-game-panel').hidden=!valid;
  $('lab-unsupported').hidden=valid;$('lab-experiments').hidden=!valid;
  if(!valid){updateSpace(null,state);$('lab-unsupported').textContent=m.reason||'Preparando o modelo de superfície…';$('lab-status').textContent='Habitabilidade não avaliada';for(const id of ['lab-temperature','lab-equilibrium','lab-pressure','lab-water','lab-phase','lab-layer'])$(id).textContent='—';$('lab-water-detail').textContent='';controls(false);return;}
  if(!picking){
   const incoming=state.bodies.find(p=>p.parent===b.id&&(p.kind==='asteroid'||p.kind==='comet'));
   if(incoming){const altitude=Math.max(0,Math.hypot(...incoming.position.map((v,k)=>v-b.position[k]))*149597870.7-b.radius);$('lab-target-status').textContent=`${incoming.kind==='comet'?'Cometa':'Meteoro'} em aproximação · ${n(altitude,0)} km acima do raio do planeta.`;}
   else if(renderer.hasActiveEffects(b.id))$('lab-target-status').textContent=b.environment.model==='giant'?'Impacto confirmado na atmosfera.':'Impacto confirmado na superfície.';
  }
  gameUpdate(b,state,m);
  const giant=m.model==='giant';
  const evolutionRows=[[giant?'Temperatura atual a 1 bar':'Temperatura atual',temperature(m.temperature_k)],['Pressão',n(m.pressure_bar,4)+' bar'],['Gravidade',n(m.gravity)+' m/s²'],['Estado da água',giant?'Sem superfície sólida':m.phase],['Água líquida',giant?'Não se aplica':big(m.liquid_liters)+' L'],['Tempo de evolução',n(b.environment.civilization.years,1)+' anos'],['População',populationText(b.environment.civilization.population)]];
  if(b.environment.sunshade_percent||b.environment.condensed_co2_bar)evolutionRows.splice(2,0,['Luz solar bloqueada',n(b.environment.sunshade_percent||0)+'%'],['CO₂ condensado',n(b.environment.condensed_co2_bar||0,3)+' bar equivalentes']);
  const reference={
   'Terra':['Crosta e manto de silicatos; núcleo metálico de ferro e níquel.','Predomínio de nitrogênio e oxigênio.'],
   'Marte':['Rochas de silicatos, óxidos de ferro e núcleo metálico.','Predomínio de dióxido de carbono; atmosfera tênue.'],
   'Vênus':['Manto rochoso de silicatos e núcleo metálico.','Predomínio de dióxido de carbono e nitrogênio.'],
   'Mercúrio':['Grande núcleo metálico e camada externa de rochas.','Exosfera muito tênue.'],
   'Lua':['Rochas de silicatos e pequeno núcleo metálico.','Exosfera muito tênue.'],
   'Titan':['Gelo de água e rochas.','Predomínio de nitrogênio, com metano.'],
   'Júpiter':['Predomínio de hidrogênio e hélio; interior sob alta pressão.'],
   'Saturno':['Predomínio de hidrogênio e hélio; interior sob alta pressão.'],
   'Urano':['Hidrogênio e hélio nas camadas externas; interior rico em materiais como água, amônia e metano.'],
   'Netuno':['Hidrogênio e hélio nas camadas externas; interior rico em materiais como água, amônia e metano.']
  }[b.name];
  evolutionRows.push(['Composição · referência',reference?.[0]||'Composição interna não cadastrada.'],['Atmosfera · referência',b.environment.composition||reference?.[1]||'Mistura de gases não especificada no modelo.'],['Oxigênio · modo jogo',n(b.environment.civilization.oxygen_percent,1)+'%']);
  const overviewKey=JSON.stringify([b.name,evolutionRows,m.status]);
  if(overview.dataset.snapshot!==overviewKey){overview.dataset.snapshot=overviewKey;overviewTitle.textContent=b.name;const list=document.createElement('dl');for(const [label,value] of evolutionRows){const term=document.createElement('dt'),detail=document.createElement('dd');term.textContent=label;detail.textContent=value;list.append(term,detail);}const status=document.createElement('p');status.className='field-hint';status.textContent=m.status;const compositionNote=document.createElement('p');compositionNote.className='field-hint';compositionNote.textContent='Composição de referência: não muda com os experimentos. O modelo acompanha pressão, temperatura e oxigênio do jogo, sem simular a química dos gases.';overviewStats.replaceChildren(list,status,compositionNote);}

  $('lab-shade-action').hidden=giant;
  if(!giant&&$('lab-shade-action').open)shadePreview();
  $('lab-sphere-action').hidden=giant;$('lab-mirror-action').hidden=giant;
  if(!giant&&$('lab-sphere-action').open)spherePreview();
  if(!giant&&$('lab-mirror-action').open)mirrorPreview();
  $('lab-giant-action').hidden=!giant;
  for(const [id,rocky,gas] of [['temperature','Temperatura agora','Temperatura a 1 bar'],['equilibrium','Temperatura de destino','Temperatura de destino a 1 bar'],['pressure','Pressão do ar','Pressão da camada consultada'],['water','Água na superfície','Densidade na camada'],['phase','Estado da água','Composição da atmosfera'],['layer','Profundidade da água adicionada','Variação da pressão com a altura']])$(`lab-${id}-label`).textContent=giant?gas:rocky;
  const help=giant?{
   temperature:'Temperatura de referência onde a pressão é parecida com a da superfície terrestre.',
   equilibrium:'Temperatura de destino dessa região se as condições continuarem.',
   pressure:'A profundidade escolhida na atmosfera: valores maiores indicam regiões mais profundas.',
   water:'Quantidade de gás em cada metro cúbico da região observada.',
   phase:'Os gases que formam as camadas externas deste mundo.',
   layer:'Distância aproximada em que a pressão cai para cerca de um terço.'
  }:{
   temperature:'Média do planeta; cada região pode ser diferente.',
   equilibrium:'Para onde a temperatura tende se as condições atuais continuarem.',
   pressure:'Na Terra, a pressão ao nível do mar é cerca de 1 bar.',
   water:'Toda a água disponível, incluindo gelo e vapor.',
   phase:'Veja se a água pode permanecer líquida.',
   layer:'Profundidade equivalente se a água adicionada cobrisse o planeta inteiro.'
  };
  for(const [key,value] of Object.entries(help))$(`lab-${key}-help`).textContent=value;
  $('lab-temperature').textContent=temperature(m.temperature_k);
  $('lab-equilibrium').textContent=temperature(m.equilibrium_k);
  $('lab-pressure').textContent=`${n(m.pressure_bar,m.pressure_bar<.1?6:3)} bar`;
  $('lab-water').textContent=`${big(m.water_liters)} L`;
  $('lab-phase').textContent=m.phase;$('lab-layer').textContent=`${n(m.added_layer_m,m.added_layer_m<1?4:2)} m`;
  $('lab-status').textContent=m.status;$('lab-status').classList.toggle('is-good',!m.outside&&m.liquid_liters>0);
  $('lab-water-detail').textContent=`Líquido: ${big(m.liquid_liters)} L · gelo: ${big(m.ice_liters)} L · vapor: ${big(m.vapor_liters)} L`;
  if(giant){
   $('lab-water').textContent=`${n(m.density_kg_m3,4)} kg/m³`;
   $('lab-layer').textContent=`${n(m.scale_height_km)} km`;
   $('lab-status').textContent=m.outside?'Fora da faixa térmica do modelo':m.status;
   $('lab-water-detail').textContent=`Temperatura a ${n(m.pressure_bar)} bar: ${temperature(m.probe_temperature_k)} (${n(m.probe_temperature_k)} K) · composição aproximada em volume: ${b.environment.composition}`;
  }
  const latest=b.environment.experiments.at(-1);
  $('lab-sphere-result').textContent=latest?.type==='sphere'?latest.description:'';
  controls(true);
 }
 function render(now=performance.now()){
  if(!$('lab-dialog').open||!target)return;
  const current=body();
  for(let i=sphereFlights.length-1;i>=0;i--){
   const flight=sphereFlights[i];
   flight.start??=now;
   const progress=Math.max(0,(now-flight.start)/900);
   if(!current||current.id!==flight.target||progress>=1)sphereFlights.splice(i,1);
   else drawSphere(current,flight.material,progress,flight.mass,flight.lane);
  }
 }
 $('lab-meteor-action').addEventListener('toggle',()=>{previewKey='';});
 $('lab-cinema').checked=!renderer.reducedMotion;
 $('lab-cinema').onchange=()=>{cinemaSuppressed=false;previewKey='';};
 $('lab-cinema-exit').onclick=()=>{cinemaSuppressed=true;previewKey='';};
 $('lab-dialog').addEventListener('close',()=>{
  globeControls.reset();pickMode(false);renderer.resumeRotation(target,'lab');
  const speed=meteorReturnSpeed;meteorReturnSpeed=null;
  if(speed!==null&&getState().speed!==speed)api('control',{speed}).catch(error=>toast(error.message));
 });
 $('game-time-mode').onchange=()=>{
  const replay=$('game-time-mode').value==='replay';
  $('game-replay-options').hidden=!replay;$('game-replay-duration').required=replay;
  $('game-replay-duration').disabled=!replay;$('game-replay-unit').disabled=!replay;
 };
 $('game-replay-unit').onchange=()=>{const minutes=$('game-replay-unit').value==='60';$('game-replay-duration').max=minutes?'60':'3600';$('game-replay-duration').min=minutes?String(1/60):'1';};
 $('game-evolve-form').onsubmit=async e=>{
  e.preventDefault();
  const years=Number($('game-years').value);
  const replaySeconds=$('game-time-mode').value==='replay'?Number($('game-replay-duration').value)*Number($('game-replay-unit').value):0;
  if(!Number.isFinite(years)||years<1||years>10000000){toast('Escolha de 1 a 10.000.000 de anos.');return;}
  if($('game-time-mode').value==='replay'&&(!Number.isFinite(replaySeconds)||replaySeconds<1||replaySeconds>3600)){toast('A reprodução deve durar de 1 segundo a 60 minutos.');return;}
  if(timeJumpBusy||busy)return;
  if(scene.open)return experiment({action:'game_evolve',years,replaySeconds},'evoluir civilização');
  timeJumpBusy=true;$('game-evolve-submit').disabled=true;$('game-evolve-submit').textContent='Avançando…';
  try{await api('time-jump',{years,replaySeconds});toast(`Todo o sistema avançou ${n(years,0)} anos. Data e outros mundos atualizados.`);}
  catch(error){toast(error.message);}
  finally{timeJumpBusy=false;$('game-evolve-submit').disabled=false;$('game-evolve-submit').textContent='Avançar';}
 };
 $('lab-giant-form').onsubmit=e=>{e.preventDefault();return experiment({action:'giant_atmosphere',probe_pressure_bar:Number($('lab-probe-pressure').value),internal_flux_w_m2:Number($('lab-internal-flux').value),optical_depth:Number($('lab-optical-depth').value),albedo:Number($('lab-giant-albedo').value)},'ajustar atmosfera gigante');};
 function shadePreview(){
  const b=body(),input=$('lab-shade-percent');
  if(!b?.environment||b.environment.model==='giant')return;
  const blocked=Number(input.value);
  const projected=input.value!==''&&blocked>=0&&blocked<=100&&M.analyse({...b,environment:{...b.environment,sunshade_percent:blocked}},getState());
  $('lab-shade-preview').textContent=projected?`Temperatura de destino nas condições atuais: ${temperature(projected.equilibrium_k)} · CO₂ já condensado: ${n(b.environment.condensed_co2_bar||0,3)} bar equivalentes.`:'Escolha de 0 a 100%.';
 }
 $('lab-shade-percent').oninput=shadePreview;
 $('lab-shade-action').addEventListener('toggle',shadePreview);
 $('lab-shade-form').onsubmit=e=>{e.preventDefault();return experiment({action:'orbital_sunshade',blocked_percent:Number($('lab-shade-percent').value)},'ajustar para-sol orbital');};
 function mirrorPreview(){
  const b=body(),input=$('lab-mirror-gain'),gain=Number(input.value);
  if(!b?.environment||b.environment.model==='giant')return;
  const valid=input.value!==''&&Number.isFinite(gain)&&gain>=0&&gain<=400;
  const projected=valid?M.analyse({...b,environment:{...b.environment,mirror_gain_percent:gain}},getState()):null;
  $('lab-mirror-preview').textContent=projected?`Temperatura de destino prevista: ${temperature(projected.equilibrium_k)} · pressão seca: ${n(b.environment.dry_pressure_bar,4)} bar`:'Escolha de 0 a 400%.';
 }
 $('lab-mirror-gain').oninput=mirrorPreview;
 $('lab-mirror-action').addEventListener('toggle',mirrorPreview);
 $('lab-mirror-form').onsubmit=e=>{e.preventDefault();return experiment({action:'orbital_mirrors',gain_percent:Number($('lab-mirror-gain').value)},'ajustar espelhos orbitais');};
 $('lab-sphere-form').onsubmit=e=>{e.preventDefault();return experiment({action:'sphere',material:$('lab-sphere-material').value,mass_kg:Number($('lab-sphere-mass').value)},'lançar esfera');};
 $('lab-projectile-type').onchange=()=>{const type=$('lab-projectile-type').value,values=type==='comet'?[70,25,5,600]:type==='metal'?[0,10,90,7800]:[0,100,0,3000];['lab-water-fraction','lab-rock-fraction','lab-metal-fraction','lab-density'].forEach((id,i)=>$(id).value=values[i]);};
 $('lab-meteor-form').onsubmit=e=>{e.preventDefault();return experiment({action:'meteor',projectile_type:$('lab-projectile-type').value,composition:{water:Number($('lab-water-fraction').value),rock:Number($('lab-rock-fraction').value),metal:Number($('lab-metal-fraction').value)},latitude_deg:Number($('lab-target-lat').value),longitude_deg:Number($('lab-target-lon').value),diameter_km:Number($('lab-diameter').value),density:Number($('lab-density').value),speed_kms:Number($('lab-speed').value)},'lançar meteoro');};
 $('lab-play').onclick=()=>api('control',{paused:!getState().paused}).catch(error=>toast(error.message));
 $('lab-step').onclick=async()=>{if(busy)return;busy=true;controls(false);try{const start=getState().time;await api('lab-step',{days:30});toast(`Evolução calculada: ${n(getState().time-start,2)} dias.`);}catch(error){$('lab-error').textContent=error.message;}finally{busy=false;update();}};
 $('lab-undo').onclick=async()=>{
  if(busy||!undo.length)return;sphereFlights.length=0;const entry=undo.pop();busy=true;
  try{pickMode(false,false);await api('load',entry.snapshot,{keepLabUndo:true,playback:{paused:entry.snapshot.paused,speed:entry.snapshot.speed}});target=entry.target;lastFormTarget=null;previewKey='';toast('Cenário e tempo restaurados ao instante anterior ao experimento.');}
  catch(error){undo.push(entry);$('lab-error').textContent=error.message;}finally{busy=false;update();}
 };
 function homeView(b=body()){
  if(!b)return;
  globeControls.stop();const view=window.OrbitaPlanetRenderer.homeView(b,renderer.rotationTime(b,getState().time));previewYaw=view.yaw;previewPitch=view.pitch;previewRoll=0;previewZoom=1;previewKey='';
  cinemaSuppressed=true;
 }
 function pickOnGlobe(e){
  if(!picking)return;
  const canvas=$('lab-canvas'),rect=canvas.getBoundingClientRect(),b=body();
  if(!b||rect.width<=0||rect.height<=0)return;
  const p=window.OrbitaPlanetRenderer.profile(b),rings=[4,7].includes(p.type),radius=previewView?.radius??(p.ringCount?Math.min(canvas.width,canvas.height)/(2*p.extent+.5):Math.min(canvas.width/(rings?5.8:2.5),canvas.height*.40)),view=previewView||{yaw:previewYaw,roll:previewRoll,pitch:previewPitch,zoom:previewZoom,center:[0,0]};
  const x=((e.clientX-rect.left)*canvas.width/rect.width-canvas.width/2)/(radius*view.zoom)+view.center[0];
  const y=(canvas.height/2-(e.clientY-rect.top)*canvas.height/rect.height)/(radius*view.zoom)+view.center[1];
  const point=window.OrbitaPlanetRenderer.pickSurface(b,x,y,{time:getState().time,rotationTime:renderer.rotationTime(b,getState().time),yaw:view.yaw,roll:view.roll||0,pitch:view.pitch});
  if(point){setAim(point.latitude,point.longitude);$('lab-target-status').textContent='Ponto marcado. Conclua a seleção ou lance o meteoro.';}
  else $('lab-target-status').textContent='Clique dentro do disco do planeta; o espaço e os anéis não são alvos.';
 }
 const globeControls=new window.OrbitaPlanetRenderer.GlobeControls($('lab-canvas'),{
  view:()=>({yaw:previewYaw,roll:previewRoll,pitch:previewPitch,zoom:previewZoom}),
  change:view=>{previewYaw=view.yaw;previewPitch=view.pitch;previewRoll=view.roll||0;previewZoom=view.zoom;previewKey='';$('lab-zoom-value').textContent=n(previewZoom,1)+'×';},
  radius:()=>{const canvas=$('lab-canvas'),rect=canvas.getBoundingClientRect(),b=body(),p=b&&window.OrbitaPlanetRenderer.profile(b),rings=p&&[4,7].includes(p.type);return (previewView?.radius??(p?.ringCount?Math.min(canvas.width,canvas.height)/(2*p.extent+.5):Math.min(canvas.width/(rings?5.8:2.5),canvas.height*.40)))*previewZoom*rect.width/canvas.width;},
  inertia:()=>!picking&&!renderer.reducedMotion,picking:()=>picking,tap:pickOnGlobe,
  start:()=>{if(previewView?.moving){previewYaw=previewView.yaw;previewPitch=previewView.pitch;previewRoll=previewView.roll||0;previewZoom=previewView.zoom;}if(!cinemaSuppressed&&$('lab-cinema').checked&&body()&&renderer.impactView(body(),undefined,cinemaProjectile)){previewYaw=previewView?.yaw??previewYaw;previewPitch=previewView?.pitch??previewPitch;previewRoll=previewView?.roll||0;cinemaSuppressed=true;previewKey='';}},
  reset:()=>{homeView();$('lab-zoom-value').textContent='1×';}
 });
 $('lab-zoom-in').onclick=()=>globeControls.zoomBy(1.25);
 $('lab-zoom-out').onclick=()=>globeControls.zoomBy(.8);
 $('lab-view-reset').onclick=()=>{homeView();$('lab-zoom-value').textContent='1×';};
 function navigation(id,near,far){
  if(!id||far){dismissed=null;if(scene.open&&(!id||proximityOpened||target!==id))scene.close();dismissed=null;return;}
  if(scene.open&&target!==id)scene.close();
  if(near&&dismissed!==id&&!scene.open)open(id,true);
 }
 function pickSpace(x,y,view){
  if(!scene.open||!picking)return false;
  const b=body();if(!b)return false;
  const point=window.OrbitaPlanetRenderer.pickSurface(b,x,y,{time:getState().time,rotationTime:renderer.rotationTime(b,getState().time),...view});
  if(point){setAim(point.latitude,point.longitude);$('lab-target-status').textContent='Ponto marcado. Conclua a seleção ou lance o meteoro.';}
  else $('lab-target-status').textContent='Clique dentro do disco do planeta; o espaço e os anéis não são alvos.';
  return true;
 }
 return {open,update,render,navigation,pickSpace,leaveImpact,get target(){return target;},get civilizationOpen(){return scene.open&&scene.dataset.area==='space';},progress(value){$('game-evolve-submit').textContent=`${n(value.percent,0)}%`;$('lab-error').textContent='';},resetUndo(){undo=[];lastFormTarget=null;previewKey='';}};
};
