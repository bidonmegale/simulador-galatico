/* Planetary laboratory UI; state-changing experiments use the existing API. */
window.createOrbitaLabUI=function({getState,api,renderer,light,toast,calendar,selected}){
 const $=id=>document.getElementById(id),M=window.OrbitaLab;
 let target=null,undo=[],busy=false,timeJumpBusy=false,lastFormTarget=null,previewYaw=.7,previewPitch=.35,previewRoll=0,previewZoom=1,previewKey='',meteorReturnSpeed=null,picking=false,pickWasPlaying=false,aim={latitude:0,longitude:0},previewView=null,lastPreviewNow=0,cinemaSuppressed=false,cinemaProjectile=null,chartKey='',gameChartKey='',factorsKey='',tipsKey='',reportKey='';

 const scene=$('lab-dialog');scene.hidden=true;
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
 const timeControls=$('game-evolve-form');timeControls.className='lab-time-controls';timeControls.setAttribute('aria-label','Avançar o tempo do sistema');document.body.append(timeControls);
 const sidebar=document.createElement('aside');sidebar.className='lab-interactions';
 sidebar.innerHTML='<span class="eyebrow">BANCADA EXPERIMENTAL</span><h3>Transforme. Observe. Compare.</h3><p class="field-hint">Prepare uma intervenção, aplique e avance o tempo para testar sua hipótese.</p>';
 scene.append(sidebar);
 const nav=document.createElement('nav');nav.className='lab-tabs';nav.setAttribute('aria-label','Áreas do laboratório');sidebar.append(nav);
 const workspace=document.createElement('div');workspace.className='lab-workspace';sidebar.append(workspace);
 const chooser=document.createElement('select');chooser.id='lab-area';chooser.setAttribute('aria-label','Explorar planeta');chooser.innerHTML='<option value="">Explorar…</option><option value="life">Vida</option><option value="space">Civilização</option><option value="experiments">Experimentos</option><option value="results">Resultados</option>';nav.append(chooser);chooser.onchange=()=>selectPage(chooser.value);
 const panels={};
 for(const [key,label] of [['experiments','Experimentos'],['results','Resultados'],['life','Vida'],['space','Civilização']]){
  const button=document.createElement('button');button.type='button';button.textContent=label;button.id='lab-tab-'+key;button.setAttribute('aria-controls','lab-page-'+key);nav.append(button);
  const panel=document.createElement('div');panel.id='lab-page-'+key;workspace.append(panel);panels[key]=panel;
  button.onclick=()=>selectPage(key);
 }
 function selectPage(key){chooser.value=key;workspace.hidden=!key;scene.dataset.area=key;for(const [name,panel] of Object.entries(panels)){panel.hidden=name!==key;$('lab-tab-'+name).setAttribute('aria-pressed',String(name===key));}}
 const protocols=document.createElement('div');protocols.className='lab-protocols';
 protocols.innerHTML='<span class="eyebrow">PONTO DE PARTIDA</span><label>Protocolos de investigação<select id="lab-protocol"><option value="">Escolha uma hipótese…</option><option value="ice">Glaciação · aumentar a reflexão</option><option value="greenhouse">Aquecimento · reter calor</option><option value="ocean">Oceano · depositar uma camada de 10 m</option><option value="microbes">Vida · testar sobrevivência microbiana</option><option value="colony">Colônia · preparar habitats fechados</option><option value="pulse">Choque térmico · recuperação do clima</option><option value="probe">Gigante · sondar a camada de 10 bar</option></select></label><p id="lab-protocol-hint" class="field-hint" role="status">O protocolo preenche os controles. Você decide quando aplicar.</p>';
 panels.experiments.append(protocols,$('lab-experiments'));
 const collisionControl=document.createElement('label');collisionControl.className='lab-collision-control';collisionControl.innerHTML='<input id="collisions" type="checkbox" checked> Ativar colisões entre corpos';panels.experiments.prepend(collisionControl);

 let collisionKey='';
 function updateCollision(){
  const b=body(),valid=b?.kind==='planet'&&b.mass>0;
  const sources=valid?getState().bodies.filter(x=>x.id!==b.id&&['planet','moon','asteroid'].includes(x.kind)&&x.mass>0&&x.mass<=b.mass&&!x.debris):[];
  const key=JSON.stringify([b?.id,sources.map(x=>[x.id,x.name])]);
  if(key!==collisionKey){
   collisionKey=key;const select=$('collision-source'),previous=select.value;select.replaceChildren();
   for(const source of sources){const option=document.createElement('option');option.value=source.id;option.textContent=source.name;select.append(option);}
   if(sources.some(x=>x.id===previous))select.value=previous;
   $('collision-feedback').textContent=valid?(sources.length?'':'Nenhum corpo com massa compatível disponível.'):'Selecione um planeta para este experimento.';
  }
  $('collision-target').textContent=b?.name||'—';
  $('collision-launch').disabled=busy||!valid||!sources.length;
 }
 $('collision-launch').onclick=async()=>{
  const b=body();if(b?.kind!=='planet'||busy)return;
  busy=true;updateCollision();
  try{
   await api('collision-launch',{target:b.id,source:$('collision-source').value,speed:Number($('collision-speed').value),angle:Number($('collision-angle').value)});
   $('collision-feedback').textContent='Corpo lançado contra '+b.name+'. Acompanhe o impacto e avance a evolução.';
  }catch(error){$('collision-feedback').textContent=error.message;}
  finally{busy=false;updateCollision();}
 };

 const thermal=document.createElement('details');thermal.id='lab-thermal-action';thermal.className='lab-action';
 thermal.innerHTML='<summary>↗ Pulsos térmicos</summary><form id="lab-thermal-form"><label>Variação de temperatura (K)<input id="lab-thermal-delta" type="number" min="-500" max="500" step="any" value="30" required></label><p class="field-hint">Aqueça ou resfrie instantaneamente a média do mundo. O equilíbrio não muda: avance o tempo e observe o retorno. Modelo educativo, sem mecanismo de engenharia.</p><button id="lab-thermal-submit" class="primary wide">Aplicar pulso térmico</button></form>';
 const seed=document.createElement('details');seed.id='lab-seed-action';seed.className='lab-action';
 seed.innerHTML='<summary>✳ Semear vida microbiana</summary><form id="lab-seed-form"><label>Inóculo (pontos percentuais)<input id="lab-seed-amount" type="number" min="0.1" max="100" step="any" value="10" required></label><p class="field-hint">Adiciona vida microbiana ao índice fictício do jogo. Um ambiente hostil pode eliminá-la; não cria oxigênio, colonos ou vida complexa. Avance os anos para testar a sobrevivência.</p><button id="lab-seed-submit" class="primary wide">Introduzir microrganismos</button></form>';
 $('lab-experiments').append(thermal,seed);
 const dashboard=scene.querySelector('.lab-dashboard');
 const metrics=scene.querySelector('.lab-metrics');metrics.classList.add?.('lab-telemetry');stage.append(metrics,$('lab-status'));
 while(dashboard.firstChild)panels.results.append(dashboard.firstChild);
 const notebook=document.createElement('section');notebook.className='lab-notebook';notebook.innerHTML='<h3>Caderno de experimentos</h3><p class="field-hint">Últimas 24 intervenções neste mundo. Salvar o cenário preserva estes registros.</p><div id="lab-notebook-entries"></div>';panels.results.append(notebook);
 const life=$('lab-game-panel');panels.life.append(life);
 const spaceHeading=document.createElement('h3');spaceHeading.textContent='Civilização';panels.space.append(spaceHeading);
 const civilizationButton=document.createElement('button');civilizationButton.type='button';civilizationButton.className='secondary wide';civilizationButton.textContent='Expedições e civilização galáctica';civilizationButton.onclick=()=>window.openCivilization();panels.space.append(civilizationButton);
 const spaceHint=document.createElement('p');spaceHint.className='field-hint';spaceHint.textContent='Escolha uma obra por vez e avance o tempo. A indústria se acumula com população e infraestrutura saudáveis; cada projeto consome pontos industriais uma vez. Prazos são mínimos para uma civilização com 8 bilhões de habitantes e infraestrutura intacta. Pausar preserva a obra; falta de manutenção reduz a energia. Satélites e coletores são símbolos ampliados, sem massa orbital ou sombras. Energia estelar é usada no espaço, sem aquecer a superfície.';panels.space.append(spaceHint);
 const spaceSummary=document.createElement('p');spaceSummary.id='lab-space-summary';panels.space.append(spaceSummary);
 const spaceCards=document.createElement('div');spaceCards.className='space-projects';panels.space.append(spaceCards);
 let spaceSignature='';
 function updateSpace(b,state){
  const c=M.gameEnsure(b),projects=M.spaceStatus(b,state),signature=JSON.stringify([b.id,c.space.active,busy,projects.map(p=>[p.reason,Math.floor(p.progress*1000)])]);
  spaceSummary.textContent=`Indústria: ${n(c.space.industry,0)} pontos · conservação: ${n(c.space.health*100,0)}% · potência espacial: ${M.spacePower(b,state).toExponential(2)} W`;
  if(signature===spaceSignature)return;spaceSignature=signature;
  spaceCards.replaceChildren();
  for(const p of projects){
   const card=document.createElement('article');card.className='space-project';
   const title=document.createElement('strong');title.textContent=p.name;
   const desc=document.createElement('p');desc.textContent=p.description;
   const details=document.createElement('small');details.textContent=`K ≥ ${p.k} · ${n(p.cost,0)} pontos · ≥ ${n(p.years,0)} anos`;
   const progress=document.createElement('progress');progress.max=1;progress.value=p.progress;progress.setAttribute('aria-label',p.name);
   const status=document.createElement('span');status.textContent=`${n(p.progress*100,1)}% · ${p.reason||'Pronto para construir'}`;
   const button=document.createElement('button');button.type='button';button.className='secondary';const active=c.space.active===p.id;button.textContent=active?'Pausar construção':p.progress>=1?'Em operação':p.progress>0?'Retomar obra':'Construir';button.disabled=busy||(!active&&!p.available);button.onclick=()=>experiment({action:'space_project',project:active?'pause':p.id},'projeto espacial');
   card.append(title,desc,details,progress,status,button);spaceCards.append(card);
  }
 }

 const hud=document.createElement('div');hud.className='lab-scene-controls';
 hud.append(scene.querySelector('.lab-calendar'),scene.querySelector('.lab-time'),scene.querySelector('.lab-view-controls'),scene.querySelector('.impact-cinema-controls'),$('lab-globe-hint'));scene.append(hud);
 const source=scene.querySelector('.lab-grid>section');while(source.firstChild)panels.results.append(source.firstChild);
 // Keep errors and undo visible regardless of the active workspace.
 sidebar.append($('lab-unsupported'),$('lab-error'),$('lab-undo'));
 panels.results.append(scene.querySelector('.lab-assumptions'));
 scene.querySelector('.lab-grid').hidden=true;
 selectPage('');
 for(const action of sidebar.querySelectorAll('.lab-action')){
  action.open=false;
  action.addEventListener('toggle',()=>{if(action.open)for(const other of sidebar.querySelectorAll('.lab-action'))if(other!==action)other.open=false;});
 }
 let notebookKey='';
 $('lab-protocol').onchange=()=>{
  const b=body();if(!b?.environment)return;const giant=b.environment.model==='giant',choice=$('lab-protocol').value;
  if(!choice)return;
  if((giant&&['ice','greenhouse','ocean','microbes'].includes(choice))||(!giant&&choice==='probe')){$('lab-protocol-hint').textContent=giant?'Este protocolo requer uma superfície sólida.':'A sondagem requer um gigante gasoso ou de gelo.';return;}
  let action,hint;
  const set=(id,value)=>$(id).value=value;
  if(choice==='ice'||choice==='greenhouse'){action='lab-rocky-atmos-action';set('lab-pressure-input',choice==='ice'?1:3);set('lab-greenhouse',choice==='ice'?10:150);set('lab-albedo',choice==='ice'?.75:.2);hint='Compare a temperatura de destino com a atual; aplique e avance 30 dias para acompanhar a resposta.';}
  if(choice==='ocean'){action='lab-water-action';set('lab-water-amount',4*Math.PI*(b.radius*1000)**2*10*1000/1e18);set('lab-water-unit','1e18');set('lab-water-temperature',20);hint='Volume equivalente a 10 m sobre toda a superfície. A água pode congelar ou vaporizar, conforme as condições.';}
  if(choice==='microbes'){action='lab-seed-action';set('lab-seed-amount',10);hint='Introduza 10 pontos de vida microbiana e avance 100 anos. Confira a sobrevivência na área Vida.';}
  if(choice==='pulse'){action='lab-thermal-action';set('lab-thermal-delta',30);hint='Aplique +30 K, observe a mudança das fases e avance o tempo para investigar a recuperação.';}
  if(choice==='colony'){action=null;const lifeAction=$('game-settings-form').closest?.('details');if(lifeAction)lifeAction.open=true;set('game-habitats',100);set('game-oxygen',giant?0:21);hint='Aplique o suporte à vida, depois envie colonos. Habitats não garantem recursos ilimitados.';}
  if(choice==='probe'){action='lab-giant-action';set('lab-probe-pressure',10);hint='Consulte 10 bar e compare a temperatura e a densidade com a referência de 1 bar.';}
  if(action)$(action).open=true;$('lab-protocol-hint').textContent=hint;
 };
 $('lab-thermal-form').onsubmit=e=>{e.preventDefault();return experiment({action:'thermal_pulse',delta_k:Number($('lab-thermal-delta').value)},'pulso térmico');};
 $('lab-seed-form').onsubmit=e=>{e.preventDefault();return experiment({action:'seed_life',amount:Number($('lab-seed-amount').value)/100},'semear microrganismos');};
 const n=(v,d=2)=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:d}).format(v);
 const big=v=>Math.abs(v)>=1e6?v.toExponential(3).replace('.',','):n(v,3);
 const temperature=v=>v>2000?'Fora do modelo':`${n(v-273.15,2)} °C`;
 function body(){return getState()?.bodies.find(b=>b.id===target);}
 function controls(enabled){$('lab-pick-target').disabled=!enabled||busy;$('lab-play').disabled=picking||busy;for(const id of ['lab-thermal-submit','lab-seed-submit','lab-water-submit','lab-meteor-submit','lab-atmos-submit','lab-giant-submit','game-settings-submit','game-colony-submit','game-evolve-submit','lab-step'])$(id).disabled=!enabled||busy;$('lab-undo').disabled=!undo.length||busy;if(picking)$('lab-step').disabled=true;}
 function defaults(b){
  if(!b.environment||lastFormTarget===b.id)return;lastFormTarget=b.id;
  const c=M.gameEnsure(b);$('game-strategy').value=c.strategy;$('game-oxygen').value=c.oxygen_percent;$('game-habitats').value=c.habitats*100;
  $('lab-water-amount').value=1;$('lab-water-unit').value='1e18';$('lab-water-temperature').value=20;
  const initial=window.OrbitaPlanetRenderer.pickSurface(b,0,0,{time:getState().time,rotationTime:renderer.rotationTime(b,getState().time),yaw:previewYaw,roll:previewRoll,pitch:previewPitch});if(initial)setAim(initial.latitude,initial.longitude);
  $('lab-projectile-type').value='meteor';$('lab-water-fraction').value=0;$('lab-rock-fraction').value=100;$('lab-metal-fraction').value=0;$('lab-diameter').value=10;$('lab-density').value=3000;$('lab-speed').value=20;
  if(b.environment?.model==='giant'){const e=b.environment;$('lab-probe-pressure').value=e.probe_pressure_bar;$('lab-internal-flux').value=e.internal_flux_w_m2;$('lab-optical-depth').value=e.optical_depth;$('lab-giant-albedo').value=e.albedo;}
  if(b.environment){$('lab-pressure-input').value=b.environment.dry_pressure_bar;$('lab-greenhouse').value=b.environment.greenhouse_k;$('lab-albedo').value=b.environment.albedo;}
 }
 async function open(id,fromProximity=false){
  if(scene.open&&target===id)return;
  if(scene.open)scene.close();
  proximityOpened=fromProximity;
  globeControls.reset();previewZoom=1;target=id;lastFormTarget=null;previewKey='';previewView=null;lastPreviewNow=0;$('lab-error').textContent='';$('lab-compare').open=false;selectPage('');$('lab-protocol').value='';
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
  $('lab-pick-target').textContent=enabled?'✓ Concluir seleção':'◎ Escolher no globo';$('lab-pick-target').setAttribute('aria-pressed',String(enabled));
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
 function chart(b){
  const history=b?.environment?.history||[],sample=history.at(-1),state=getState();
  const key=JSON.stringify([b?.id,state?.epoch,state?.revision,history.length,history[0]?.time,sample?.time,sample?.game_years,sample?.temperature_k]);
  if(key===chartKey)return;chartKey=key;
  const canvas=$('lab-chart'),g=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  g.clearRect(0,0,w,h);g.fillStyle='#0a1220';g.fillRect(0,0,w,h);
  const points=b?.environment?.history||[];if(!points.length)return;
  if(points.some(p=>p.temperature_k>2000)){g.fillStyle='#d6b39a';g.font='12px system-ui';g.fillText('Temperatura fora da faixa validada do modelo.',12,h/2);return;}
  const year=p=>p.game_years??p.time/M.YEAR_DAYS,first=points[0],last=points.at(-1),span=Math.max(1,year(last)-year(first)),min=Math.min(...points.map(p=>p.temperature_k)),max=Math.max(...points.map(p=>p.temperature_k));
  const low=min-Math.max(1,(max-min)*.12),high=max+Math.max(1,(max-min)*.12);
  g.strokeStyle='#8096bd22';g.lineWidth=1;for(let j=0;j<3;j++){const y=10+j*(h-35)/2;g.beginPath();g.moveTo(8,y);g.lineTo(w-8,y);g.stroke();}
  g.beginPath();points.forEach((p,i)=>{const x=8+(year(p)-year(first))/span*(w-16),y=12+(high-p.temperature_k)/(high-low)*(h-38);if(i)g.lineTo(x,y);else g.moveTo(x,y);});g.strokeStyle='#c0adff';g.lineWidth=2;g.stroke();
  g.fillStyle='#aab8ce';g.font='11px system-ui';g.fillText(`${n(min-273.15,2)} a ${n(max-273.15,2)} °C`,10,h-9);g.fillText(`Ano de jogo ${n(year(last),0)}`,w-155,h-9);
 }
 function gameUpdate(b,state){
  updateSpace(b,state);
  const c=M.gameEnsure(b),m=M.gameMetrics(b,state);
  $('game-age').textContent=`${n(state.time/M.YEAR_DAYS,2)} anos decorridos`;$('game-life-stage').textContent=m.life_stage;
  $('game-chance').textContent=`${n(m.chance,1)}%`;$('game-chance-meter').value=m.chance;
  $('game-habitability').textContent=`${n(m.habitability,1)}%`;$('game-habitability-meter').value=m.habitability;
  $('game-population').textContent=n(Math.floor(c.population),0);
  $('game-technology').textContent=m.kardashev===null?'Sem civilização energética':`Kardashev ${n(m.kardashev,3)} · ${m.power_w.toExponential(2)} W`;
  $('game-capacity').textContent=`Capacidade do mundo: ${n(Math.floor(m.capacity),0)} habitantes · vegetação: ${n(c.vegetation*100,1)}% · fauna: ${n(c.animals*100,1)}% · O₂: ${n(c.oxygen_percent,2)}% · sequelas: ${n(c.ecological_stress*100,1)}% · vida microbiana: ${n(c.microbial_life*100,1)}% · evolução natural: ${n(c.evolution*100,1)}%`;
  $('game-trend').textContent=m.climate_suitability>75&&(c.ecological_stress>.08||c.infrastructure_damage>.08)?'Clima favorável, recuperação incompleta: biosfera e infraestrutura ainda limitam os recursos e a pesquisa.':c.population<1?(m.chance>=45?'Mundo fértil: a vida poderá evoluir com o tempo.':'Mundo vazio: transforme o ambiente ou prepare habitats e envie uma colônia.'):m.support>.5?(c.population>m.capacity?'Recursos insuficientes: a população tende a cair até a capacidade do mundo.':'População sustentada: crescimento e avanço tecnológico possíveis.'):'Colônia em risco: população em declínio. Melhore as condições de sobrevivência.';
  const factorsSignature=JSON.stringify([b.id,...Object.values(m.factors).map(v=>Math.round(v*100))]);
  if(factorsSignature!==factorsKey){factorsKey=factorsSignature;
  $('game-factors').replaceChildren();
  for(const [key,label] of [['temperature','Temperatura'],['pressure','Pressão'],['water','Água líquida'],['oxygen','Oxigênio'],['gravity','Gravidade']]){const row=document.createElement('span');const score=m.factors[key];row.className=score>=.75?'factor-good':score>=.4?'factor-warning':'factor-danger';row.textContent=`${label}: ${n(score*100,0)}% · ${score>=.75?'favorável':score>=.4?'limitante':'crítico'}`;$('game-factors').append(row);}
  }
  const tipsSignature=JSON.stringify([b.id,m.tips]);
  if(tipsSignature!==tipsKey){tipsKey=tipsSignature;
  $('game-tips').replaceChildren();for(const tip of m.tips){const p=document.createElement('p');p.textContent=tip;$('game-tips').append(p);}
  }
  const historyKey=JSON.stringify([b.id,state.revision,c.history.length,c.history[0]?.years,c.history.at(-1)]);
  if(historyKey===gameChartKey)return;gameChartKey=historyKey;
  const canvas=$('game-chart'),g=canvas.getContext('2d'),w=canvas.width,h=canvas.height,points=c.history;
  g.clearRect(0,0,w,h);g.fillStyle='#0a1220';g.fillRect(0,0,w,h);g.fillStyle='#aab8ce';g.font='11px system-ui';
  g.fillText('População · escala logarítmica',10,17);
  if(points.length<2){g.fillText('Avance os anos para acompanhar a população.',10,60);return;}
  const first=points[0].years,span=Math.max(1,points.at(-1).years-first),peak=Math.max(1,...points.map(p=>Math.log10(p.population+1)));
  g.beginPath();points.forEach((p,i)=>{const x=10+(p.years-first)/span*(w-20),y=h-15-Math.log10(p.population+1)/peak*(h-45);if(i)g.lineTo(x,y);else g.moveTo(x,y);});g.strokeStyle='#85ddb2';g.lineWidth=2;g.stroke();
 }
 function populationText(value){
  const absolute=Math.abs(value);
  for(const [unit,scale,singular,plural]of [['trillion',1e12,'trilhão','trilhões'],['billion',1e9,'bilhão','bilhões'],['million',1e6,'milhão','milhões'],['thousand',1e3,'mil','mil']])if(absolute>=scale){const amount=absolute/scale;return `${n(amount,2)} ${Math.abs(amount-1)<.000001?singular:plural}`;}
  return n(Math.floor(absolute),0);
 }
 function techText(value){return `conhecimento ${n(value,2)}/6 (não é Kardashev)`;}
 function reportRow(label,before,after,format,deltaFormat,directional=true,container='lab-report'){
  if(!Number.isFinite(before)||!Number.isFinite(after))return;
  const row=document.createElement('div'),title=document.createElement('span'),values=document.createElement('strong'),change=document.createElement('small');row.className='lab-result-row';
  title.textContent=label;values.textContent=`${format(before)} → ${format(after)}`;
  const delta=after-before;change.textContent=deltaFormat?deltaFormat(delta,before):`Δ ${delta>=0?'+':'−'}${n(Math.abs(delta),2)}`;
  change.className=!directional?'result-neutral':delta<-.000001?'result-negative':delta>.000001?'result-positive':'result-neutral';
  row.append(title,values,change);$(container).append(row);
 }
 function renderReport(b,m,latest){
  $('lab-report').replaceChildren();
  const append=text=>{const p=document.createElement('p');p.textContent=text;$('lab-report').append(p);};
  if(!latest){append('Escolha um experimento. O relatório aparecerá aqui.');return;}
  append(latest.description);
  const old=latest.before,after=latest.after||{temperature_k:m.temperature_k,pressure_bar:m.pressure_bar};
  append(latest.after?'Resultado imediato do experimento':'Registro anterior → estado atual');
  reportRow('Temperatura',old.temperature_k,after.temperature_k,temperature,delta=>`Δ ${delta>=0?'+':'−'}${n(Math.abs(delta),2)} °C`,false);
  reportRow(m.model==='giant'?'Pressão da camada':'Pressão',old.pressure_bar,after.pressure_bar,value=>`${n(value,4)} bar`,delta=>`Δ ${delta>=0?'+':'−'}${n(Math.abs(delta),4)} bar`,false);
  reportRow('População',old.population,after.population,populationText,(delta,prior)=>`Δ ${delta>=0?'+':'−'}${populationText(delta)}${prior>0?` (${delta>=0?'+':'−'}${n(Math.abs(delta)/prior*100,2)}%)`:''}`);
  reportRow('Biosfera',old.biosphere,after.biosphere,value=>`${n(value*100,1)}%`,delta=>`Δ ${delta>=0?'+':'−'}${n(Math.abs(delta)*100,1)} p.p.`);
  reportRow('Vida microbiana',old.microbial_life,after.microbial_life,value=>`${n(value*100,1)}%`,delta=>`Δ ${delta>=0?'+':'−'}${n(Math.abs(delta)*100,1)} p.p.`);
  reportRow('Tecnologia',old.technology,after.technology,techText,delta=>`Δ ${delta>=0?'+':'−'}${n(Math.abs(delta),2)} níveis`);
  reportRow('Habitabilidade',old.habitability,after.habitability,value=>`${n(value,1)}%`,delta=>`Δ ${delta>=0?'+':'−'}${n(Math.abs(delta),1)} p.p.`);
  if(latest.energy_j){append(`Energia relativa: ${big(latest.energy_j)} J · ${big(latest.energy_j/4.184e15)} megatons de TNT.`);append(latest.crater_km?`Cratera estimada: ${n(latest.crater_km)} km (ordem de grandeza).`:m.model==='giant'?'Deposição atmosférica; sem cratera sólida.':'Sem estimativa de cratera local para este impacto.');}
  const c=b.environment.civilization;
  if(latest.after&&c.years-(latest.after.game_years??c.years)>.01){append(`Agora, ${n(c.years-latest.after.game_years,1)} anos de jogo depois: ${populationText(c.population)} habitantes · biosfera ${n(c.biosphere*100,1)}% · tecnologia ${techText(c.technology)}.`);}
  for(const reason of M.gameExplanation(b,getState()))append(reason);
  if(c.ecological_stress>.01||c.infrastructure_damage>.01)append(`Recuperação em andamento: impacto ecológico restante ${n(c.ecological_stress*100,1)}% · danos à infraestrutura ${n(c.infrastructure_damage*100,1)}%. Um clima favorável não restaura a civilização instantaneamente.`);
 }

 function update(){
  updateCollision();
  if(!$('lab-dialog').open)return;
  const b=body();$('lab-name').textContent=b?`Laboratório · ${b.name}`:'Corpo removido';
  $('lab-undo').textContent=undo.length?`↶ Desfazer: ${undo.at(-1).label}`:'↶ Desfazer experimento';
  const state=getState(),date=calendar();$('lab-date').textContent=date.date;$('lab-date').dateTime=date.iso;$('lab-clock').textContent=date.clock;
  $('lab-elapsed').textContent=`${n(state.time/M.YEAR_DAYS,2)} anos desde o início · ${n(state.speed,1)} dias/s`;
  $('lab-play').textContent=state?.paused?'▶ Retomar tempo':'Ⅱ Pausar tempo';
  if(!b){reportKey='';$('lab-game-panel').hidden=true;$('lab-status').textContent='O corpo foi removido do cenário.';for(const id of ['lab-temperature','lab-equilibrium','lab-pressure','lab-water','lab-phase','lab-layer'])$(id).textContent='—';$('lab-water-detail').textContent='';$('lab-model-detail').textContent='';$('lab-report').replaceChildren();$('lab-compare').hidden=true;controls(false);return;}
  // The orbital scene owns rotation; opening controls must not freeze it.
  defaults(b);
  const m=M.analyse(b,state),valid=m.supported&&!m.pending;
  $('lab-game-panel').hidden=!valid;
  $('lab-unsupported').hidden=valid;$('lab-experiments').hidden=!valid;
  $('lab-protocol').disabled=!valid||busy;
  if(!valid){reportKey='';$('lab-unsupported').textContent=m.reason||'Preparando o modelo de superfície…';$('lab-status').textContent='Habitabilidade não avaliada';for(const id of ['lab-temperature','lab-equilibrium','lab-pressure','lab-water','lab-phase','lab-layer'])$(id).textContent='—';$('lab-water-detail').textContent='';$('lab-model-detail').textContent='';$('lab-report').replaceChildren();$('lab-compare').hidden=true;controls(false);chart(null);return;}
  if(!picking){
   const incoming=state.bodies.find(p=>p.parent===b.id&&p.kind==='asteroid');
   if(incoming){const altitude=Math.max(0,Math.hypot(...incoming.position.map((v,k)=>v-b.position[k]))*149597870.7-b.radius);$('lab-target-status').textContent=`Meteoro em aproximação · ${n(altitude,0)} km acima do raio do planeta.`;}
   else if(renderer.hasActiveEffects(b.id))$('lab-target-status').textContent=b.environment.model==='giant'?'Impacto confirmado na atmosfera.':'Impacto confirmado na superfície.';
  }
  gameUpdate(b,state);
  const giant=m.model==='giant';
  const evolutionRows=[['Temperatura atual',temperature(m.temperature_k)],['Temperatura de destino',temperature(m.equilibrium_k)],['Pressão',n(m.pressure_bar,4)+' bar'],['Gravidade',n(m.gravity)+' m/s²'],['Estado da água',giant?'Sem superfície sólida':m.phase],['Água líquida',giant?'Não se aplica':big(m.liquid_liters)+' L'],['Tempo de evolução',n(b.environment.civilization.years,1)+' anos'],['População',populationText(b.environment.civilization.population)]];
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
  if(overview.dataset.snapshot!==overviewKey){overview.dataset.snapshot=overviewKey;overview.replaceChildren();const eyebrow=document.createElement('span');eyebrow.className='eyebrow';eyebrow.textContent='EVOLUÇÃO DO PLANETA';const title=document.createElement('h3');title.textContent=b.name;const list=document.createElement('dl');for(const [label,value] of evolutionRows){const term=document.createElement('dt'),detail=document.createElement('dd');term.textContent=label;detail.textContent=value;list.append(term,detail);}const status=document.createElement('p');status.className='field-hint';status.textContent=m.status;const hint=document.createElement('p');hint.className='field-hint';hint.textContent=giant?'Temperaturas de referência a 1 bar.':'A temperatura de destino indica a tendência do clima nas condições atuais. Avance o tempo para acompanhar a evolução.';const compositionNote=document.createElement('p');compositionNote.className='field-hint';compositionNote.textContent='Composição de referência: não muda com os experimentos. O modelo acompanha pressão, temperatura e oxigênio do jogo, sem simular a química dos gases.';overview.append(eyebrow,title,list,status,hint,compositionNote);}

  $('lab-seed-action').hidden=giant;
  const entries=b.environment.experiments,signature=JSON.stringify(entries.map(e=>[e.id,e.type]));
  if(signature!==notebookKey){notebookKey=signature;$('lab-notebook-entries').replaceChildren();if(!entries.length)$('lab-notebook-entries').textContent='Nenhuma intervenção ainda. Prepare seu primeiro experimento.';for(const entry of [...entries].reverse()){const row=document.createElement('article'),title=document.createElement('strong'),description=document.createElement('p');title.textContent=`Ano ${n(entry.time/M.YEAR_DAYS,2)} · ${entry.type==='thermal_pulse'?'Pulso térmico':entry.type==='seed_life'?'Semeadura':entry.type==='impact'?'Impacto':'Intervenção'}`;description.textContent=entry.description;row.append(title,description);$('lab-notebook-entries').append(row);}}
  $('lab-water-action').hidden=giant;$('lab-rocky-atmos-action').hidden=giant;$('lab-giant-action').hidden=!giant;
  $('lab-context').textContent=giant?'Atmosfera H₂/He: colônias dependem de habitats flutuantes. Gráfico térmico e equilíbrio referem-se a 1 bar.':'Modifique o ambiente e acompanhe a resposta da biosfera e da população no modo jogo.';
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
  $('lab-model-detail').textContent=`Poeira de impacto: ${n((b.environment.impact_dust||0)*100,1)}% · Gravidade: ${n(m.gravity)} m/s² · energia estelar: ${n(m.flux)} W/m² · resposta térmica típica: ${n(m.tau_days)} dias`;
  if(giant){
   $('lab-water').textContent=`${n(m.density_kg_m3,4)} kg/m³`;
   $('lab-layer').textContent=`${n(m.scale_height_km)} km`;
   $('lab-status').textContent=m.outside?'Fora da faixa térmica do modelo':m.status;
   $('lab-water-detail').textContent=`Temperatura a ${n(m.pressure_bar)} bar: ${temperature(m.probe_temperature_k)} (${n(m.probe_temperature_k)} K) · composição aproximada em volume: ${b.environment.composition}`;
   $('lab-model-detail').textContent+=` · calor interno: ${n(m.internal_flux_w_m2,3)} W/m² · retenção óptica a 1 bar: ${n(b.environment.optical_depth,3)}`;
  }
  const latest=b.environment.experiments.at(-1),c=b.environment.civilization;
  $('lab-compare').hidden=!latest;
  if($('lab-compare').open)updateComparison(b,m,latest);
  const reportSignature=JSON.stringify([b.id,latest?.id,Math.round(m.temperature_k*100),Math.round(m.pressure_bar*10000),Math.floor(c.years*2),Math.round(c.ecological_stress*100),Math.round(c.infrastructure_damage*100),Math.round((b.environment.impact_dust||0)*100),Math.floor(c.population)]);
  if(reportSignature!==reportKey){reportKey=reportSignature;renderReport(b,m,latest);}
  controls(true);$('lab-protocol').disabled=busy;chart(b);
 }
 function updateComparison(b,m,latest){
  if(!latest)return;
  const c=b.environment.civilization,old=latest.before,current={temperature_k:m.temperature_k,pressure_bar:m.pressure_bar,population:c.population,biosphere:c.biosphere,microbial_life:c.microbial_life,technology:c.technology,habitability:M.gameMetrics(b,getState()).habitability};
  $('lab-compare-caption').textContent='Antes → agora · '+latest.description+' '+(old.visual?'A imagem anterior foi preservada no instante do experimento.':'Registro antigo sem imagem preservada; os indicadores disponíveis continuam comparáveis.');
  $('lab-before-canvas').hidden=!old.visual;$('lab-current-canvas').hidden=!old.visual;
  $('lab-compare-values').replaceChildren();
  for(const [key,label,format,directional] of [['temperature_k','Temperatura',temperature,false],['pressure_bar','Pressão',v=>n(v,4)+' bar',false],['population','População',populationText,true],['biosphere','Biosfera complexa',v=>n(v*100,1)+'%',true],['microbial_life','Vida microbiana',v=>n(v*100,1)+'%',true],['technology','Tecnologia',techText,true],['habitability','Habitabilidade',v=>n(v,1)+'%',true]])reportRow(label,old[key],current[key],format,delta=>'Variação: '+(delta>=0?'+':'−')+n(Math.abs(delta)*(key==='biosphere'||key==='microbial_life'?100:1),2),directional,'lab-compare-values');
 }
 function renderComparison(b,state,now){
  if(!$('lab-compare').open||$('lab-compare').hidden)return;
  const latest=b.environment?.experiments.at(-1),snapshot=latest?.before?.visual;if(!snapshot)return;
  for(const [id,planet] of [['lab-before-canvas',{...b,...snapshot}],['lab-current-canvas',b]]){
   const canvas=$(id),g=canvas.getContext('2d'),p=window.OrbitaPlanetRenderer.profile(planet),rings=[4,7].includes(p.type),radius=p.ringCount?Math.min(canvas.width,canvas.height)/(2*p.extent+.5):Math.min(canvas.width/(rings?5.8:2.5),canvas.height*.40);
   g.fillStyle='#080e1b';g.fillRect(0,0,canvas.width,canvas.height);
   if(!renderer.draw(g,planet,canvas.width/2,canvas.height/2,radius,{time:state.time,now,yaw:previewYaw,roll:previewRoll,pitch:previewPitch,light:light(b),comparison:true})){
    g.fillStyle='#e0e9f3';g.font='12px system-ui';g.fillText('WebGL indisponível · ative a aceleração gráfica',12,canvas.height/2);
   }
  }
 }
 $('lab-compare').addEventListener('toggle',()=>{previewKey='';const b=body();if(b){updateComparison(b,M.analyse(b,getState()),b.environment?.experiments.at(-1));}});
 function render(now=performance.now()){
  if(!$('lab-dialog').open||!target)return;
  const current=body();if(current)renderComparison(current,getState(),now);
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
 $('game-settings-form').onsubmit=e=>{e.preventDefault();return experiment({action:'game_settings',strategy:$('game-strategy').value,oxygen_percent:Number($('game-oxygen').value),habitats:Number($('game-habitats').value)/100},'ajustar suporte à vida');};
 $('game-colony-form').onsubmit=e=>{e.preventDefault();return experiment({action:'game_colonize',population:Number($('game-colonists').value),technology:Number($('game-colony-tech').value)},'enviar colônia');};
 $('game-evolve-form').onsubmit=async e=>{
  e.preventDefault();
  const years=Number($('game-years').value);
  if(scene.open)return experiment({action:'game_evolve',years},'evoluir civilização');
  if(timeJumpBusy||busy)return;
  timeJumpBusy=true;$('game-evolve-submit').disabled=true;$('game-evolve-submit').textContent='Avançando…';
  try{await api('time-jump',{years});toast(`Todo o sistema avançou ${n(years,0)} anos. Data e outros mundos atualizados.`);}
  catch(error){toast(error.message);}
  finally{timeJumpBusy=false;$('game-evolve-submit').disabled=false;$('game-evolve-submit').textContent='Avançar';}
 };
 $('lab-giant-form').onsubmit=e=>{e.preventDefault();return experiment({action:'giant_atmosphere',probe_pressure_bar:Number($('lab-probe-pressure').value),internal_flux_w_m2:Number($('lab-internal-flux').value),optical_depth:Number($('lab-optical-depth').value),albedo:Number($('lab-giant-albedo').value)},'ajustar atmosfera gigante');};
 $('lab-water-form').onsubmit=e=>{e.preventDefault();return experiment({action:'water',liters:Number($('lab-water-amount').value)*Number($('lab-water-unit').value),water_temperature_c:Number($('lab-water-temperature').value)},'adicionar água');};
 $('lab-projectile-type').onchange=()=>{const type=$('lab-projectile-type').value,values=type==='comet'?[70,25,5,600]:type==='metal'?[0,10,90,7800]:[0,100,0,3000];['lab-water-fraction','lab-rock-fraction','lab-metal-fraction','lab-density'].forEach((id,i)=>$(id).value=values[i]);};
 $('lab-meteor-form').onsubmit=e=>{e.preventDefault();return experiment({action:'meteor',projectile_type:$('lab-projectile-type').value,composition:{water:Number($('lab-water-fraction').value),rock:Number($('lab-rock-fraction').value),metal:Number($('lab-metal-fraction').value)},latitude_deg:Number($('lab-target-lat').value),longitude_deg:Number($('lab-target-lon').value),diameter_km:Number($('lab-diameter').value),density:Number($('lab-density').value),speed_kms:Number($('lab-speed').value)},'lançar meteoro');};
 $('lab-atmos-form').onsubmit=e=>{e.preventDefault();return experiment({action:'atmosphere',pressure_bar:Number($('lab-pressure-input').value),greenhouse_k:Number($('lab-greenhouse').value),albedo:Number($('lab-albedo').value)},'ajustar atmosfera');};
 $('lab-play').onclick=()=>api('control',{paused:!getState().paused}).catch(error=>toast(error.message));
 $('lab-step').onclick=async()=>{if(busy)return;busy=true;controls(false);try{const start=getState().time;await api('lab-step',{days:30});toast(`Evolução calculada: ${n(getState().time-start,2)} dias.`);}catch(error){$('lab-error').textContent=error.message;}finally{busy=false;update();}};
 $('lab-undo').onclick=async()=>{
  if(busy||!undo.length)return;const entry=undo.pop();busy=true;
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
 return {open,update,render,navigation,pickSpace,get target(){return target;},progress(value){$('game-evolve-submit').textContent=`${n(value.percent,0)}%`;$('lab-error').textContent='';},resetUndo(){undo=[];lastFormTarget=null;previewKey='';}};
};
