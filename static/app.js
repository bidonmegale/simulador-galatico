const localSimulation = new window.OrbitaLocalSimulation();
const $ = (id) => document.getElementById(id);
const canvas = $('universe');
const ctx = canvas.getContext('2d');
const planetRenderer = new window.OrbitaPlanetRenderer();
const galaxyRenderer=new window.OrbitaGalaxyRenderer();
let viewMode='galaxy',galaxyBusy=false,lastStateAt=0,initialGalaxyView=true;
let civilizationMap=null;
let timePlayback=null,lastPlaybackUI=0;
const visitedSystems=new Map();
let switchingSystem=false,galaxyTimeOffset=0;
const galaxyDays=()=> (state?.time||0)+galaxyTimeOffset;
const exoplanetSystem=id=>window.OrbitaExoplanets?.get(id);
const currentSystemName=()=>exoplanetSystem(state?.system_id)?.name;
const galaxyViewOptions={labels:true,orbits:false};
let surfaceBody=null,surfaceYaw=0,surfacePitch=.2,surfaceRoll=0,surfaceZoom=1,surfaceFrameKey='',surfaceTour=true,surfaceLastNow=0;
let focusInterface=false;
const AU = 149597870.7, EARTH = 3.0034896e-6, G = .0002959122082855911;
const number = (n, digits = 2) => new Intl.NumberFormat('pt-BR', {maximumFractionDigits: digits}).format(n);
// New scenarios start on today’s calendar date; old files without an epoch retain J2000.
const SIMULATION_EPOCH_MS = Date.UTC(2000, 0, 1, 12);
const simulationDateFormatter = new Intl.DateTimeFormat('pt-BR', {timeZone:'UTC',day:'2-digit',month:'2-digit',year:'numeric'});
const simulationClockFormatter = new Intl.DateTimeFormat('pt-BR', {timeZone:'UTC',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function simulationCalendar(days, epoch = state?.epoch) {
  const origin = epoch ? Date.parse(epoch) : SIMULATION_EPOCH_MS;
  const date = new Date(origin + days * 86400000);
  if (!Number.isFinite(date.getTime())) {
    // Gregorian dates repeat every 400 years (146097 days), beyond Date's range.
    const cycles=Math.floor(days/146097),within=new Date(origin+(days-cycles*146097)*86400000);
    const year=within.getUTCFullYear()+cycles*400,month=String(within.getUTCMonth()+1).padStart(2,'0'),day=String(within.getUTCDate()).padStart(2,'0');
    return {date:`${day}/${month}/${year}`,clock:simulationClockFormatter.format(within)+' UTC aprox.',iso:`+${String(year).padStart(6,'0')}-${month}-${day}T${within.toISOString().slice(11)}`};
  }
  return {date:simulationDateFormatter.format(date),clock:simulationClockFormatter.format(date)+' UTC aprox.',iso:date.toISOString()};
}
const compact = (n) => n !== 0 && Math.abs(n) < .001 ? n.toExponential(1).replace('.', ',') : number(n, n < 1 ? 4 : 1);
const kinds = {neutron_star:'Estrela de nêutrons',black_hole:'Buraco negro',pulsar:'Pulsar',magnetar:'Magnetar',star:'Estrela', planet:'Planeta', comet:'Cometa', asteroid:'Asteroide', moon:'Satélite natural'};
let state = null, selected = null, following = false, width = 0, height = 0;
let hits = [], trails = new Map(), orbitCache = [], orbitStamp = -Infinity, lastTrail = -Infinity;
let yaw = .35, pitch = .66, roll = 0, distance = 42, targetDistance = 42, cameraTransition=null,lastCameraFrame=0;
let queue = Promise.resolve(), online = false;
let systemRoot = null;
let orbitComparison=null,comparisonTarget=null,comparisonTracks=new Map();
let showOrbits = true, showLabels = true, realScale = false;
const camera = {center:[0,0,0], focal:1, sx:0, sy:0};
const labUI=window.createOrbitaLabUI({getState:()=>state,api,renderer:planetRenderer,drawSphere,toast,calendar:()=>simulationCalendar(state?.time||0),selected:()=>selected,updateCivilization});
let seenImpacts=new Set(),historySignature='';
const reducedEffects=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || false;
let adaptiveTime=true,effectivePlaybackSpeed=null;
const smoothRange=(low,high,value)=>{const t=Math.max(0,Math.min(1,(value-low)/(high-low)));return t*t*(3-2*t);};
function adaptiveSpeedLimit(snapshot){
  const base=snapshot.speed;
  if(!adaptiveTime||viewMode!=='solar'||$('surface-dialog').open)return base;
  const root=snapshot.bodies.find(b=>b.id===systemRoot);
  const focus=(following&&snapshot.bodies.find(b=>b.id===selected))||root;
  const center=focus||snapshot.bodies.find(b=>b.id==='sun');
  if(!center)return base;
  // Brake for the destination before arriving; accelerate only as the camera
  // actually moves away. The same distance serves wheel, pinch and buttons.
  const d=Math.max(1e-9,Math.min(distance,targetDistance));
  const focal=Math.max(1,Math.min(width,height))*1.16,scale=focal/d;
  let limit=base;
  if(focus&&['planet','moon'].includes(focus.kind)){
    const radius=bodyVisualRadius(focus,{scale});
    const detail=smoothRange(8,120,radius);
    for(const stream of focus.impact_streams||[]){
      if(stream.fate==='fallback'&&detail>0)limit=Math.min(limit,stream.duration/(9*detail));
    }
    const period=Math.abs(window.OrbitaPlanetRenderer.profile(focus).period);
    // A detailed globe takes at least a minute per revolution.
    if(detail>0&&period>0)limit=Math.min(limit,period/(60*detail));
  }
  // Give a launched world several seconds to traverse one target radius.
  // This caps the shared playback clock only while the pair is closing.
  for(const source of snapshot.bodies){
    if(!source.disruptive||!['planet','moon'].includes(source.kind))continue;
    const host=snapshot.bodies.find(b=>b.id===source.parent);
    if(!host||!(focus?.id===host.id||focus?.id===source.id))continue;
    const offset=source.position.map((v,k)=>v-host.position[k]);
    const velocity=source.velocity.map((v,k)=>v-host.velocity[k]);
    if(offset.reduce((sum,v,k)=>sum+v*velocity[k],0)<0&&Math.hypot(...offset)*AU<window.OrbitaPlanetRenderer.tideSettings.startRadii*Math.max(host.radius,source.radius)){
      limit=Math.min(limit,host.radius/(AU*Math.hypot(...velocity)*5));
    }
  }
  for(const body of snapshot.bodies){
    if(root?body.parent!==root.id||body.kind!=='moon':body.parent||body.kind!=='planet')continue;
    if(body.id===center.id)continue;
    const offset=body.position.map((v,k)=>v-center.position[k]);
    const radius=Math.hypot(...offset),pixels=radius*scale;
    // Smooth visibility weights avoid rate jumps at the edge of the view and
    // keep distant catalogue moons from governing a close-up of the planet.
    const visibility=smoothRange(4,20,pixels)*(1-smoothRange(.5,1.2,radius/d));
    if(visibility<=0)continue;
    const velocity=body.velocity.map((v,k)=>v-center.velocity[k]);
    const screenSpeed=Math.hypot(...velocity)*scale;
    const angularSpeed=radius>0?Math.hypot(...cross(offset,velocity))/(radius*radius):0;
    if(screenSpeed>0)limit=Math.min(limit,100/(screenSpeed*visibility));
    if(angularSpeed>0)limit=Math.min(limit,2*Math.PI/(24*angularSpeed*visibility));
  }
  return limit;
}
localSimulation.playbackSpeed=(snapshot,elapsed)=>{
  const limit=adaptiveSpeedLimit(snapshot);
  const bypass=!adaptiveTime||viewMode!=='solar'||$('surface-dialog').open;
  // Braking is immediate to prevent a fast spin on arrival. Recovery is gradual
  // and multiplicative, so going back from minutes/s to days/s feels continuous.
  if(bypass||effectivePlaybackSpeed===null||limit<=effectivePlaybackSpeed)effectivePlaybackSpeed=limit;
  else if(!snapshot.paused)effectivePlaybackSpeed=Math.exp(Math.log(effectivePlaybackSpeed)+(Math.log(limit)-Math.log(effectivePlaybackSpeed))*(1-Math.exp(-elapsed/1.2)));
  return effectivePlaybackSpeed;
};
function updateAdaptiveTime(){
  if(!state)return;
  const limit=adaptiveSpeedLimit(state),speed=Math.min(limit,effectivePlaybackSpeed??limit);
  const active=adaptiveTime&&viewMode==='solar'&&!$('surface-dialog').open;
  const actual=active?speed:state.speed;
  const formatted=actual<1/24?`${number(actual*1440,1)} min/s`:actual<1?`${number(actual*24,1)} h/s`:`${number(actual,1)} dias/s`;
  $('adaptive-time').checked=adaptiveTime;
  $('effective-speed').textContent=state.paused?'Pausado':`Efetiva: ${formatted}`;
  $('effective-speed').title=active?'O zoom e o movimento dos corpos limitam o avanço de todo o sistema.':'Velocidade manual; adaptação suspensa no laboratório, observatório e galáxia.';
}

function toast(message) {
  $('toast').textContent = message; $('toast').hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => $('toast').hidden = true, 4200);
}
async function advanceTimeInWorker(data,path='lab-action'){
  const seconds=data.replaySeconds??0;
  if(!Number.isFinite(seconds)||seconds<0||seconds>3600||(seconds>0&&seconds<1))throw new Error('A reprodução deve durar de 1 segundo a 60 minutos.');
  const replay=seconds>0,snapshot=localSimulation.request('state');
  let worker,url,timer,release,skip=false;
  let previousPercent=0;
  const fields=['game-years','game-time-mode','game-replay-duration','game-replay-unit'];
  const disabled=fields.map(id=>$(id).disabled);
  fields.forEach(id=>$(id).disabled=true);
  $('game-time-progress').hidden=false;$('game-time-bar').value=0;
  $('game-time-status').textContent=replay?'Preparando evolução…':'Calculando avanço…';
  $('game-time-skip').hidden=!replay;
  $('game-time-skip').onclick=()=>{skip=true;timePlayback=null;planetRenderer.playbackRotation=null;clearTimeout(timer);release?.();$('game-time-skip').hidden=true;};
  const progress=value=>{
    $('game-time-bar').value=value.percent;
    if(value.percent%10===0)$('game-time-status').textContent=`${number(value.percent,0)}% · ${number(data.years*value.percent/100,0)} de ${number(data.years,0)} anos`;
    if(path==='time-jump')$('galaxy-step').textContent=`Avançando · ${number(value.percent,0)}%`;
    else labUI.progress(value);
  };
  const showFrame=async (frame,ready=()=>{})=>{
    if(skip){ready();progress(frame.progress);return;}
    if(!timePlayback)timePlayback=new window.OrbitaTimePlayback(snapshot,data.years,seconds,window.OrbitaPlanetRenderer.profile,planetRenderer.reducedMotion);
    const duration=seconds*10*(frame.progress.percent-previousPercent);
    previousPercent=frame.progress.percent;
    acceptState(timePlayback.begin(frame.state,performance.now(),duration),true,false);
    planetRenderer.playbackRotation=timePlayback.rotation;
    // Calculate the following snapshot while the current transition is drawn.
    ready();
    await new Promise(resolve=>{release=resolve;timer=setTimeout(resolve,duration);});
    release=null;
    if(!skip&&timePlayback){
      timePlayback.sample(timePlayback.started+duration);
      state=timePlayback.finish();
    }
    progress(frame.progress);
  };
  try{
    if(typeof Worker!=='undefined'&&window.ORBITA_TIME_WORKER){
      try{url=URL.createObjectURL(new Blob([window.ORBITA_TIME_WORKER],{type:'text/javascript'}));worker=new Worker(url);}catch{if(url)URL.revokeObjectURL(url);url=null;}
    }
    if(!worker){
      // Use an isolated engine so failures preserve the original scenario here too.
      const simulation=new window.OrbitaLocalSimulation();simulation.load(snapshot);simulation.state.paused=snapshot.paused;
      simulation.onTimeProgress=progress;
      return replay?await simulation.replayYears(path,data,showFrame):simulation.request(path,data);
    }
    return await new Promise((resolve,reject)=>{
      let frames=Promise.resolve();
      worker.onmessage=async event=>{
        const result=event.data;
        try{
          if(result.frame){frames=frames.then(()=>showFrame(result.frame,()=>worker.postMessage({nextFrame:true})));frames.catch(reject);return;}
          if(result.progress){progress(result.progress);return;}
          if(result.error)reject(new Error(result.error));else {await frames;resolve(result.state);}
        }catch(error){reject(error);}
      };
      worker.onerror=()=>reject(new Error('Não foi possível concluir o avanço do tempo. O cenário anterior foi preservado.'));
      worker.postMessage({state:snapshot,data,path,replay,tideSettings:window.OrbitaCollisions.tideSettings});
    });
  }catch(error){acceptState(snapshot,true);throw error;}
  finally{
    clearTimeout(timer);worker?.terminate();if(url)URL.revokeObjectURL(url);
    timePlayback=null;planetRenderer.playbackRotation=null;
    fields.forEach((id,i)=>$(id).disabled=disabled[i]);
    $('game-time-progress').hidden=true;$('game-time-skip').onclick=null;
    if(path==='time-jump')$('galaxy-step').textContent='Avançar tempo';
  }
}
function api(path, data = {}, options = {}) {
  const result = queue.then(async () => {
    if(path==='lab-action'||path==='time-jump')stopOrbitComparison();
    if(path==='reset'||path==='load'){effectivePlaybackSpeed=null;stopOrbitComparison();if(!options.keepLabUndo)labUI.resetUndo();}
    const jump=path==='time-jump'||path==='lab-action'&&data.action==='game_evolve';
    let payload=jump?await advanceTimeInWorker(data,path):null;
    if(payload){const paused=payload.paused;localSimulation.load(payload);localSimulation.state.paused=paused;localSimulation.state.engine=payload.engine;localSimulation.last=performance.now();}
    else payload=localSimulation.request(path,data);
    if(path==='load'&&options.playback)payload=localSimulation.request('control',options.playback);
    acceptState(payload,jump||path==='reset'||path==='load',path==='reset'||path==='load');return payload;
  });
  queue = result.catch(() => {});
  return result;
}
function setConnection(value) {
  if (online === value && $('connection').textContent !== 'Conectando…') return;
  online = value;
  $('connection').textContent = value ? 'Simulação local · standalone' : 'Simulação interrompida';
  $('connection').classList.toggle('offline', !value);
}
async function poll() {
  try { await api('state'); if(initialGalaxyView){initialGalaxyView=false;enterGalaxy();} setConnection(true); }
  catch { setConnection(false); }
  setTimeout(poll, online ? 55 : 1800);
}
function acceptState(next, suppressImpacts=false, suppressContacts=suppressImpacts) {
  const newImpacts=(next.events||[]).filter(e=>!seenImpacts.has(e.id));
  if(suppressImpacts){seenImpacts.clear();historySignature='';}
  if(state && !suppressImpacts){
    for(const event of newImpacts){
      if(selected===event.removed)selected=event.survivor;
      if(systemRoot===event.removed){const survivor=next.bodies.find(b=>b.id===event.survivor);systemRoot=survivor?.kind==='planet'?survivor.id:null;if(!systemRoot){following=false;targetDistance=42;}}
    }
    if(newImpacts.length){const e=newImpacts.at(-1);toast(`${e.names[1]} colidiu com ${e.names[0]} · ${number(e.speed_kms,1)} km/s${e.second_survivor?" · ambos sobreviveram":""}`);}
  }
  for(const e of next.events||[])seenImpacts.add(e.id);
  if(seenImpacts.size>200)seenImpacts=new Set((next.events||[]).map(e=>e.id));
  const changed = !state || next.revision !== state.revision || next.bodies.map(b=>b.id).join() !== state.bodies.map(b=>b.id).join();
  if (state && next.time < state.time) { trails.clear(); lastTrail = -Infinity; }
  planetRenderer.observeImpacts(next,suppressImpacts||!state,suppressContacts||!state,state?.bodies);
  state = next;lastStateAt=performance.now();
  if (changed) {
    if (!state.bodies.some(b => b.id === selected)) { selected = null; following = false; }
    if (systemRoot && !state.bodies.some(b => b.id === systemRoot)) systemRoot = null;
    buildList(); orbitStamp = -Infinity;
    const ids = new Set(state.bodies.map(b=>b.id));
    for (const id of trails.keys()) if (!ids.has(id)) trails.delete(id);
  }
  updateSystemNavigation();
  updateImpactHistory();
  const calendar = simulationCalendar(state.time);
  $('sim-date').textContent = calendar.date;
  $('sim-date').dateTime = calendar.iso;
  $('sim-date').title = `Início do cenário: ${simulationCalendar(0).date}. Posições orbitais aproximadas.`;
  $('sim-clock').textContent = calendar.clock;
  $('sim-time').textContent = `Dia ${number(state.time, 1)} da simulação`;
  $('pause').textContent = state.paused ? '▶' : 'Ⅱ';
  $('pause').setAttribute('aria-label', state.paused ? 'Retomar simulação' : 'Pausar simulação');
  $('speed-value').textContent = `${number(state.speed, 1)} dias / s`;
  if (document.activeElement !== $('speed')) $('speed').value = Math.log(state.speed/.1)/Math.log(3650)*100;
  updateAdaptiveTime();
  $('engine').textContent = state.engine;
  $('energy').textContent = `ΔE/E ${state.energy_error.toExponential(1)}`;
  $('energy').title = 'Variação relativa da energia dos corpos dinâmicos. A referência é redefinida após edições e fusões; energia de impacto é dissipada.';
  updateInspector();
  labUI.update();
  updateGalaxyTime();
  updateCivilization();
  if(orbitComparison){$('comparison-status').textContent=state.paused?'Simulação pausada: retome o tempo para acumular o efeito.':'O desvio cresce com o tempo. As elipses solares pontilhadas são apenas referência.';orbitComparison.model.update(state);}
  const now = performance.now();
  if (now-lastTrail > 90 && !state.paused) {
    for (const b of state.bodies) {
      if (!trails.has(b.id)) trails.set(b.id, []);
      const trail = trails.get(b.id);
      const windowDays = trailWindowDays(b);
      const previous = trail.at(-1);
      if (previous && state.time-previous.time > windowDays*.15) trail.length=0;
      while(trail.length && trail[0].time < state.time-windowDays) trail.shift();
      if (!previous || previous.time !== state.time) trail.push({p:[...b.position], time:state.time, root: systemRoot ? [...state.bodies.find(x=>x.id===systemRoot).position] : null});
      if (trail.length > 180) trail.splice(0,trail.length-180);
    }
    lastTrail = now;
  }
}
function normalizeSearch(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
}
function buildList() {
  $('body-list').replaceChildren();
  const query=normalizeSearch($('body-search').value);
  const bodies=query?(state?.bodies||[]).filter(b=>normalizeSearch(b.name).includes(query)):viewBodies();
  $('body-search-status').hidden=!query;
  $('body-search-status').textContent=query?(bodies.length
    ? number(bodies.length,0)+' '+(bodies.length===1?'resultado':'resultados')+' em todo o sistema estelar'
    : 'Nenhum corpo encontrado. Tente outro nome ou limpe a busca.') : '';
  for (const b of bodies) {
    const row = document.createElement('button');
    row.className = 'body-row' + (b.id === selected ? ' active' : '');
    row.setAttribute('aria-label', `Selecionar ${b.name}`);
    const dot = document.createElement('span'); dot.className = 'body-dot'; dot.style.background = b.color;
    const name = document.createElement('span'); name.className = 'name'; name.textContent = b.name;
    if(query){
      const parent=state.bodies.find(body=>body.id===b.parent);
      const detail=document.createElement('small');detail.className='body-search-context';
      detail.textContent=parent?'Lua de '+parent.name:(kinds[b.kind]||'Corpo celeste');
      name.append(detail);
      row.setAttribute('aria-label', 'Selecionar '+b.name+', '+detail.textContent);
    }
    const mass = document.createElement('span'); mass.className = 'mass'; mass.textContent = b.mass_unknown ? '—' : compact(b.mass/EARTH);
    row.append(dot, name, mass); row.onclick = () => selectBody(b.id);
    $('body-list').append(row);
  }
}
function sceneOrigin(snapshot=state){
  const sun=snapshot?.bodies.find(b=>b.id==='sun');if(sun)return sun.position;
  const frame=snapshot?.reference_frame;
  return frame?frame.position.map((p,k)=>p+frame.velocity[k]*(snapshot.time-frame.time)):[0,0,0];
}
function viewBodies() {
  if (!state) return [];
  if(!systemRoot)return state.bodies.filter(b=>!b.parent||b.impact_origin?.birth_a);
  const root=state.bodies.find(b=>b.id===systemRoot);
  const departing=new Set((state.events||[]).filter(e=>e.survivor===systemRoot&&e.second_survivor).map(e=>e.second_survivor));
  return state.bodies.filter(b=>b.id===systemRoot||b.parent===systemRoot||
    (root&&departing.has(b.id)&&Math.hypot(...b.position.map((x,k)=>x-root.position[k]))<2*distance));
}
function updateSystemNavigation() {
  const root = state?.bodies.find(b=>b.id===systemRoot);
  $('system-nav').hidden = false;
  $('fit-moons').hidden = !root;
  $('scene-title').hidden = true;
  $('system-title').textContent = root ? (root.name==='Terra' ? 'Sistema da Terra' : `Sistema de ${root.name}`) : (currentSystemName()?`Sistema de ${currentSystemName()}`:state.bodies.some(b=>b.id==='sun')?'Sistema Solar':'Cenário sem Sol');
  $('scene-subtitle').textContent=currentSystemName()?'Exoplanetas reais · aparência e ambiente ilustrativos':state.bodies.some(b=>b.id==='sun')?'Um sistema. Infinitas possibilidades.':'Sem Sol · gravidade apenas dos corpos restantes';
  $('back-solar').textContent=!root?'← Galáxia':currentSystemName()?`← ${currentSystemName()}`:state.bodies.some(b=>b.id==='sun')?'← Sistema Solar':'← Visão geral';
  $('count').textContent = root ? `${viewBodies().length} corpos` : `${state.bodies.length} corpos`;
  $('open-add').textContent = root ? '＋ Adicionar lua' : '＋ Adicionar corpo';
  if(!root){$('system-name').textContent=currentSystemName()?`Sistema de ${currentSystemName()}`:state.bodies.some(b=>b.id==='sun')?'Sistema Solar':'Cenário sem Sol';$('system-description').textContent=state.bodies.filter(b=>b.kind==='planet').length+' planetas · explorar sistema';}
  if(root){
    const moons=viewBodies().filter(b=>b.parent===root.id).length;
    $('system-name').textContent=(root.name==='Terra' ? 'Sistema da Terra' : `Sistema de ${root.name}`);
    $('system-description').textContent=moons===0?'Sem luas · adicione a primeira':`${moons} ${moons===1?'satélite natural':'satélites naturais'}`;
  }
}
function systemDistance(root, all=false) {
  const distances=state.bodies.filter(b=>b.parent===root.id && (all || !b.catalog || b.kepler?.a*AU<root.radius*100)).map(b=>Math.hypot(...b.position.map((v,k)=>v-root.position[k])));
  return Math.max(.0004,root.radius/AU*90,...distances.map(r=>r*4.2))*(width<760?1.2:1);
}
function navigationSpeed(speed){
 clearTimeout(speedTimer);
 if(state)api('control',{speed}).catch(error=>toast(error.message));
}
function beginCameraTransition(target,toYaw,toPitch){
 const angle=Math.atan2(Math.sin(toYaw-yaw),Math.cos(toYaw-yaw));
 cameraTransition={started:performance.now(),distance:Math.max(.0001,distance),offset:camera.center.map((v,k)=>v-target[k]),yaw,pitch,angle,toPitch};
 if(reducedEffects){camera.center=[...target];distance=targetDistance;yaw+=angle;pitch=toPitch;cameraTransition=null;}
}
function enterSystem(id) {
  if(viewMode==='galaxy')return;
  const root=state.bodies.find(b=>b.id===id);
  if(!root)return;
  if(systemRoot!==id)navigationSpeed(2);
  $('body-search').value='';
  systemRoot=id;selected=id;following=false;targetDistance=systemDistance(root);
  // Follow the moving reference frame exactly at lunar scale.
  beginCameraTransition(root.position,.35,.70);
  trails.clear();lastTrail=-Infinity;orbitStamp=-Infinity;
  updateSystemNavigation();buildList();updateInspector();
}
function selectBody(id) {
  if(viewMode==='galaxy'){selectGalaxyStar(id);return;}
  const body=state.bodies.find(b=>b.id===id);
  if(!body)return;
  if(body.kind==='planet' && systemRoot!==id){enterSystem(id);return;}
  if(body.parent && body.parent!==systemRoot)enterSystem(body.parent);
  else if(systemRoot && body.id!==systemRoot && body.parent!==systemRoot){home();}
  selected=id;following=false;buildList();updateSystemNavigation();updateInspector();
}
function updateInspector() {
  const b = state?.bodies.find(b=>b.id === selected);
  $('inspector').hidden = !b;
  if (!b) return;
  const sun = state.bodies.find(x=>x.id===b.parent) || state.bodies.find(x=>x.id==='sun');
  const origin=sun?.position||sceneOrigin(),velocity=sun?.velocity||state.reference_frame?.velocity||[0,0,0];
  const radius = Math.hypot(...b.position.map((v,k)=>v-origin[k]));
  const speed = Math.hypot(...b.velocity.map((v,k)=>v-velocity[k]))*AU/86400;
  $('object-name').textContent = b.name; $('object-kind').textContent = b.catalog ? 'Lua · órbita kepleriana de catálogo' : kinds[b.kind] || 'Corpo celeste';
  if(b.impact_origin?.birth_a)$('object-kind').textContent='Lua de impacto · formação no dia '+number(b.impact_origin.formed,2);
  if(b.kind==='star')$('object-kind').textContent='Estrela · '+window.OrbitaExoplanets.stellarInfo(b).label;
  $('object-dot').style.background = b.color;
  const values = [['Massa', b.mass_unknown ? 'Não catalogada' : `${compact(b.mass/EARTH)} Terras`], ['Raio físico', b.radius_unknown ? 'Não catalogado' : `${number(b.radius,1)} km`], [b.parent ? 'Distância ao planeta' : sun ? `Distância a ${sun.name}` : 'Distância à origem', b.parent ? `${number(radius*AU,0)} km` : `${number(radius,3)} UA`], ['Velocidade relativa', `${number(speed,2)} km/s`]];
  $('object-data').replaceChildren(...values.map(([label,value])=>{
    const row=document.createElement('div'), dt=document.createElement('dt'), dd=document.createElement('dd');
    dt.textContent=label;dd.textContent=value;row.append(dt,dd);return row;
  }));
  $('open-system').hidden = !(b.kind==='planet' && !systemRoot);
  $('open-system').textContent = `◉ Explorar sistema de ${b.name}`;
  $('remove').hidden = false;
  $('remove').textContent=b.id==='sun'&&!currentSystemName()?'☀ Remover o Sol':b.kind==='star'?'☀ Remover estrela':'Remover corpo';
  const sample=exoplanetSystem(state.system_id),record=sample?.planets.find(p=>p.name===b.name);
  if(record){const row=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent='Dados de referência';dd.textContent=`Período: ${number(record.period_days,3)} dias · massa ${record.mass_kind==='minimum'?'mínima':record.mass_kind==='estimated'?'estimada':'medida'} · raio ${record.radius_kind==='estimated'?'estimado':'medido'}. Cores, superfície e ambiente ilustrativos.`+(record.note?' '+record.note:'');row.append(dt,dd);$('object-data').append(row);}
  $('explore-close').hidden = !['planet','moon'].includes(b.kind);
  $('follow').textContent = following ? '◎ Acompanhando · parar' : '◎ Acompanhar corpo';
}

// Perspective projection of actual XYZ coordinates; scene scale never changes the physics.
function resize() {
  width = window.innerWidth; height = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = width*dpr; canvas.height = height*dpr;
  ctx.setTransform(dpr,0,0,dpr,0,0);
}
window.addEventListener('resize', resize); resize();
function project(point) {
  const x=point[0]-camera.center[0], y=point[1]-camera.center[1], z=point[2]-camera.center[2];
  const horizontal=Math.cos(yaw)*x-Math.sin(yaw)*y;
  const ry=Math.sin(yaw)*x+Math.cos(yaw)*y;
  const vertical=Math.cos(pitch)*z-Math.sin(pitch)*ry;
  const rx=Math.cos(roll)*horizontal-Math.sin(roll)*vertical,up=Math.sin(roll)*horizontal+Math.cos(roll)*vertical;
  const depth=distance-(Math.cos(pitch)*ry+Math.sin(pitch)*z);
  if (depth <= distance*.005) return null;
  const scale=camera.focal/depth;
  return {x:camera.sx+rx*scale, y:camera.sy-up*scale, scale, depth};
}
function drawSphere(body,material,progress,mass,lane){
  const screen=project(bodyDisplayPosition(body));
  if(!screen)return;
  const radius=bodyVisualRadius(body,screen),remaining=1-progress;
  const x=screen.x-radius*.32-remaining*Math.min(width*.45,380);
  const y=screen.y-radius*.22-remaining*Math.min(height*.33,240)*(1-lane*.35);
  ctx.save();
  ctx.fillStyle={water:'#67caff',co2:'#ffc17c',oxygen:'#99f5ea',nitrogen:'#c6adff'}[material];
  ctx.globalAlpha=Math.min(1,remaining*8);
  ctx.beginPath();ctx.arc(x,y,(2+.055*Math.log10(mass)**2)*(1+.3*remaining),0,Math.PI*2);ctx.fill();
  ctx.restore();
}
function line(points, color, lineWidth=1) {
  ctx.beginPath(); let started=false;
  for (const p of points) {
    const screen=project(p);
    if (!screen || Math.abs(screen.x)>width*15 || Math.abs(screen.y)>height*15) {started=false;continue;}
    if (!started) {ctx.moveTo(screen.x,screen.y);started=true;} else ctx.lineTo(screen.x,screen.y);
  }
  ctx.strokeStyle=color;ctx.lineWidth=lineWidth;ctx.stroke();
}
const dot=(a,b)=>a.reduce((s,x,k)=>s+x*b[k],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
// Keep less than one revolution, even when simulated years pass rapidly.
function trailWindowDays(body) {
  const parent=state.bodies.find(b=>b.id===(body.parent||'sun'));
  if(!parent || parent.id===body.id)return 365;
  if(body.catalog && body.kepler?.period)return Math.min(36500,body.kepler.period*.7);
  const r=Math.hypot(...body.position.map((v,k)=>v-parent.position[k]));
  const v2=body.velocity.reduce((sum,v,k)=>sum+(v-parent.velocity[k])**2,0);
  const mu=G*(parent.mass+body.mass),inverseA=2/r-v2/mu;
  if(!(inverseA>0) || !Number.isFinite(inverseA))return 365;
  const period=2*Math.PI*Math.sqrt((1/inverseA)**3/mu);
  return Math.min(36500,period*.7);
}
function orbitPoints(b, sun) {
  if(!sun)return [];
  if(b.catalog && b.kepler){
    const o=b.kepler,result=[];
    for(let j=0;j<=64;j++){
      const angle=j/64*2*Math.PI,x=o.a*(Math.cos(angle)-o.e),y=o.a*Math.sqrt(1-o.e*o.e)*Math.sin(angle);
      result.push(o.u.map((u,k)=>sun.position[k]+x*u+y*o.v[k]));
    }return result;
  }
  const r=b.position.map((v,k)=>v-sun.position[k]), v=b.velocity.map((x,k)=>x-sun.velocity[k]);
  const radius=Math.hypot(...r), h=cross(r,v), hm=Math.hypot(...h), mu=G*(sun.mass+b.mass);
  if (radius<1e-8 || hm<1e-12) return [];
  const vxh=cross(v,h), ev=vxh.map((x,k)=>x/mu-r[k]/radius), e=Math.hypot(...ev);
  if (e>=.999 || !Number.isFinite(e)) return [];
  const u=e>1e-6?ev.map(x=>x/e):r.map(x=>x/radius), normal=h.map(x=>x/hm), w=cross(normal,u);
  const p=hm*hm/mu, result=[];
  for (let j=0;j<=240;j++) {
    const angle=j/240*2*Math.PI, rr=p/(1+e*Math.cos(angle));
    result.push(u.map((x,k)=>sun.position[k]+rr*(x*Math.cos(angle)+w[k]*Math.sin(angle))));
  }
  return result;
}
function background() {
  ctx.fillStyle='#080c15';ctx.fillRect(0,0,width,height);
  const glow=ctx.createRadialGradient(width*.64,height*.44,0,width*.64,height*.44,width*.65);
  glow.addColorStop(0,'#101a2b');glow.addColorStop(.6,'#0b111e');glow.addColorStop(1,'#080c15');
  ctx.fillStyle=glow;ctx.fillRect(0,0,width,height);
  window.OrbitaPlanetRenderer.drawStarfield(ctx,width,height,yaw,pitch);
}
function rgba(hex,alpha) {return `rgba(${parseInt(hex.slice(1,3),16)},${parseInt(hex.slice(3,5),16)},${parseInt(hex.slice(5,7),16)},${alpha})`;}
function bodyLight(body){
  const sun=state?.bodies.find(b=>b.id==='sun');if(!sun||sun.id===body.id)return null;
  const direction=sun.position.map((v,k)=>v-body.position[k]),length=Math.hypot(...direction);
  return length>1e-12?direction.map(v=>v/length):null;
}
function renderSurface(now=performance.now()){
  if(!surfaceBody||!$('surface-dialog').open)return;
  const elapsed=surfaceLastNow?Math.max(0,Math.min(.1,(now-surfaceLastNow)/1000)):0;surfaceLastNow=now;
  if(surfaceTour&&!planetRenderer.reducedMotion)surfaceYaw+=elapsed*.065;
  surfaceControls.update(now);
  const body=state?.bodies.find(b=>b.id===surfaceBody);
  const target=$('surface-canvas'),g=target.getContext('2d');
  const rect=target.getBoundingClientRect?.(),dpr=Math.min(window.devicePixelRatio||1,1.5);
  if(rect?.width&&rect?.height){const rw=Math.round(rect.width*dpr),rh=Math.round(rect.height*dpr);if(target.width!==rw||target.height!==rh){target.width=rw;target.height=rh;surfaceFrameKey='';}}
  const w=target.width,h=target.height,cx=w*(w/h>1.4?.61:.5),cy=h*.5;
  const key=JSON.stringify([surfaceBody,planetRenderer.weatherFrame(body,now),state?.time,state?.revision,body?.environment?.temperature_k,body?.environment?.water_liters,surfaceYaw,surfacePitch,surfaceRoll,surfaceZoom,surfaceControls.dragging,surfaceControls.moving,planetRenderer.hasActiveEffects(surfaceBody)?performance.now():0,body?bodyLight(body):null,planetRenderer.available,planetRenderer.earthReady,planetRenderer.materialRevision]);
  if(surfaceFrameKey===key)return;surfaceFrameKey=key;
  g.clearRect(0,0,w,h);window.OrbitaPlanetRenderer.drawBackdrop(g,w,h);
  if(!body){$('surface-description').textContent='Este corpo não está mais no cenário.';return;}
  const profile=window.OrbitaPlanetRenderer.profile(body),rings=profile.type===4||profile.type===7||profile.ringCount;
  const radius=profile.ringCount?Math.min(w/(profile.extent*2+.5),h/(profile.extent*2+.5)):rings?Math.min(w/5.6,h*.34):Math.min(w*.33,h*.39);
  if(body.kind==='star'){
    const halo=g.createRadialGradient(cx,cy,radius*.7,cx,cy,radius*1.7);halo.addColorStop(0,'#ffb75355');halo.addColorStop(1,'#ffb75300');g.fillStyle=halo;g.fillRect(0,0,w,h);
  }
  if(!planetRenderer.draw(g,body,cx,cy,radius,{approachBodies:state.bodies,now,cinematic:true,time:state.time,yaw:surfaceYaw,pitch:surfacePitch,roll:surfaceRoll,zoom:surfaceZoom,interactive:surfaceControls.dragging||surfaceControls.moving,light:bodyLight(body)})){
    if(body.environment?.mirror_gain_percent>0||body.impact_streams?.length||body.lunar_contacts?.length||body.impact_origin?.birth_a||body.impact_disk?.some(p=>p.lunar)){
      const view={time:state.time,yaw:surfaceYaw,pitch:surfacePitch,roll:surfaceRoll,zoom:surfaceZoom};
      planetRenderer.drawDebris(g,body,cx,cy,radius,view,false);
      g.fillStyle=body.color;g.beginPath();g.arc(cx,cy,radius*surfaceZoom,0,2*Math.PI);g.fill();
      planetRenderer.drawDebris(g,body,cx,cy,radius,view,true);
      planetRenderer.drawOrbitalMirrors(g,body,cx,cy,radius,{...view,now});
    }else{g.fillStyle='#e0e9f3';g.font='16px system-ui';g.fillText('WebGL indisponível. Ative a aceleração gráfica do navegador.',24,h/2);}
  }
  const moon=state.bodies.find(b=>b.parent===body.id&&b.impact_origin?.birth_a&&b.kepler);
  if(moon){
    // Angular radius at the sublunar point, displayed on a fixed sky scale.
    const distance=moon.kepler.a*AU-body.radius;
    const apparent=Math.asin(Math.min(1,moon.radius/Math.max(1,distance)));
    const skyRadius=Math.max(.5,h*apparent),mx=w*.16,my=h*.19;
    if(!planetRenderer.draw(g,moon,mx,my,skyRadius,{comparison:true,time:state.time})){
      g.beginPath();g.arc(mx,my,skyRadius,0,2*Math.PI);g.fillStyle=moon.color;g.fill();
    }
    g.fillStyle='#e0e9f3';g.font='14px system-ui';g.fillText('Lua no céu · '+number(apparent*360/Math.PI,2)+'°',w*.04,my+skyRadius+20);
  }
  const impactView={now,time:state.time,yaw:surfaceYaw,pitch:surfacePitch,roll:surfaceRoll,zoom:surfaceZoom};
  planetRenderer.drawImpactOverlay(g,body,cx,cy,radius,impactView);
  if(planetRenderer.available)planetRenderer.drawIncoming(g,body,state.bodies,cx,cy,radius,impactView);
}
$('surface-view').onclick=async()=>{
  const body=state?.bodies.find(b=>b.id===selected);if(!body)return;
  surfaceFrameKey='';surfaceBody=body.id;surfaceLastNow=0;surfaceTour=!planetRenderer.reducedMotion;updateSurfaceTour();planetRenderer.freezeRotation(body,state.time,'surface');
  surfaceControls.reset();const view=window.OrbitaPlanetRenderer.homeView(body,planetRenderer.rotationTime(body,state.time));surfaceYaw=view.yaw;surfacePitch=view.pitch;surfaceRoll=0;surfaceZoom=1;
  $('surface-name').textContent=body.name;
  const type=window.OrbitaPlanetRenderer.profile(body).type;
  $('surface-kind').textContent=body.kind==='moon'?'SATÉLITE NATURAL':[3,4].includes(type)?'GIGANTE GASOSO':[7,8].includes(type)?'GIGANTE DE GELO':body.kind==='star'?'ESTRELA · '+window.OrbitaExoplanets.stellarInfo(body).label:'MUNDO ROCHOSO';
  $('surface-facts').textContent=`${number(body.radius,0)} km de raio  /  ${number(body.mass/EARTH,3)} massas terrestres`;
  $('surface-magnification').textContent='1,0×';
  $('surface-description').textContent='Atmosferas em movimento · geologia ilustrativa · iluminação integral';
  $('surface-dialog').showModal();
  
};
$('surface-dialog').addEventListener('close',()=>{
  planetRenderer.resumeRotation(surfaceBody,'surface');surfaceBody=null;surfaceControls.reset();
});
const surfaceControls=new window.OrbitaPlanetRenderer.GlobeControls($('surface-canvas'),{
 start:()=>{surfaceTour=false;updateSurfaceTour();},
 view:()=>({yaw:surfaceYaw,pitch:surfacePitch,roll:surfaceRoll,zoom:surfaceZoom}),
 change:view=>{surfaceYaw=view.yaw;surfacePitch=view.pitch;surfaceRoll=view.roll||0;surfaceZoom=view.zoom;$('surface-magnification').textContent=number(surfaceZoom,1)+'×';surfaceFrameKey='';},
 radius:()=>{const c=$('surface-canvas'),rect=c.getBoundingClientRect(),b=state?.bodies.find(b=>b.id===surfaceBody),p=b&&window.OrbitaPlanetRenderer.profile(b),rings=p&&[4,7].includes(p.type);return (p?.ringCount?Math.min(c.width/(p.extent*2+.5),c.height/(p.extent*2+.5)):rings?Math.min(c.width/5.6,c.height*.34):Math.min(c.width*.33,c.height*.39))*surfaceZoom*rect.width/c.width;},
 inertia:()=>!planetRenderer.reducedMotion,
 reset:()=>{surfaceControls.stop();const body=state?.bodies.find(b=>b.id===surfaceBody);if(body){const view=window.OrbitaPlanetRenderer.homeView(body,planetRenderer.rotationTime(body,state.time));surfaceYaw=view.yaw;surfacePitch=view.pitch;surfaceRoll=0;}surfaceZoom=1;surfaceFrameKey='';}
});
function updateSurfaceTour(){
 $('surface-tour').textContent=surfaceTour?'Ⅱ Pausar passeio':'▷ Iniciar passeio';
 $('surface-tour').setAttribute('aria-pressed',String(surfaceTour));
 $('surface-tour').disabled=planetRenderer.reducedMotion;
}
$('surface-tour').onclick=()=>{surfaceTour=!surfaceTour;surfaceLastNow=0;updateSurfaceTour();};
$('surface-plus').onclick=()=>surfaceControls.zoomBy(1.25);
$('surface-minus').onclick=()=>surfaceControls.zoomBy(.8);
$('surface-home').onclick=()=>{surfaceControls.options.reset();$('surface-magnification').textContent='1,0×';};
function nextSurface(direction){
 const worlds=state?viewBodies().filter(b=>b.kind==='planet'||b.kind==='moon'):[];
 if(!worlds.length)return;
 const index=worlds.findIndex(b=>b.id===surfaceBody),next=worlds[(index+direction+worlds.length)%worlds.length];
 planetRenderer.resumeRotation(surfaceBody,'surface');selected=next.id;updateInspector();$('surface-view').onclick();
}
$('surface-prev').onclick=()=>nextSurface(-1);$('surface-next').onclick=()=>nextSurface(1);
$('focus-interface').onclick=()=>{focusInterface=!focusInterface;document.body.classList.toggle('contemplation',focusInterface);$('focus-interface').setAttribute('aria-pressed',String(focusInterface));$('focus-interface').textContent=focusInterface?'◫ Mostrar painéis':'◫ Contemplar';};
function bodyVisualRadius(b,s){
  const exotic=['neutron_star','black_hole','pulsar','magnetar'].includes(b.kind);
  const fakeRadius=exotic?9:b.kind==='star'?Math.max(6,Math.min(65,17*Math.pow(b.radius/695700,.4))):Math.max(2.2,Math.pow(b.radius/6371,.37)*3.4);
  // Physical projection takes over continuously as we approach a planet or moon.
  const physical=b.radius/AU*s.scale;
  const overview=Math.min(65,fakeRadius*Math.pow(Math.max(.2,s.scale/24),.15));
  const close=(b.kind==='star'||systemRoot&&(b.kind==='planet'||b.kind==='moon'))?Math.min(Math.min(width,height)*1.5,physical):0;
  const r=realScale?Math.max(.08,physical):Math.max(overview,close);
  return r;
}
// Use the disk's host-relative projection for its surviving body as well.
function projectSceneBody(body){
  const point=project(bodyDisplayPosition(body));
  if(!point||!body.impact_origin?.birth_a||body.disruptive||(following&&selected===body.id))return point;
  const host=state.bodies.find(b=>b.id===body.parent);
  const center=host&&project(bodyDisplayPosition(host));
  if(!center)return point;
  const hostRadius=bodyVisualRadius(host,center);
  const local=body.position.map((v,k)=>(v-host.position[k])*AU/host.radius);
  const matrix=window.OrbitaPlanetRenderer.viewMatrix(yaw,pitch,roll);
  const axis=row=>local.reduce((sum,v,k)=>sum+v*matrix[row*3+k],0);
  return {...point,x:center.x+axis(0)*hostRadius,y:center.y-axis(1)*hostRadius,
    lunarRadius:hostRadius*body.radius/host.radius};
}
function bodyDisplayPosition(b){
  if(planetRenderer.impactVisuals.size&&!planetRenderer.reducedMotion){
    const now=performance.now(),effect=planetRenderer.activeImpacts(b.id,now).at(-1);
    const frame=window.OrbitaPlanetRenderer.mergingFrame(effect,b,now);
    if(frame)return b.position.map((v,k)=>v-frame.offset*effect.event.normal[k]/AU);
  }
  const parent=b.kind==='asteroid'&&b.parent?state.bodies.find(p=>p.id===b.parent):null;
  if(!parent||planetRenderer.rotationTime(parent,state.time)===state.time)return b.position;
  const R=window.OrbitaPlanetRenderer,relative=b.position.map((v,k)=>v-parent.position[k]);
  return R.surfaceToWorld(parent,R.worldToSurface(parent,relative,state.time),planetRenderer.rotationTime(parent,state.time)).map((v,k)=>v+parent.position[k]);
}
function drawBody(b,s,sunScreen,now){
  if(b.debris)return;
  if(b.stream){
    const host=state.bodies.find(p=>p.id===b.parent);
    if(host&&Math.hypot(...b.position.map((x,k)=>x-host.position[k]))*AU<=40*host.radius)return;
  }
  const r=s.lunarRadius??bodyVisualRadius(b,s),exotic=['neutron_star','black_hole','pulsar','magnetar'].includes(b.kind);
  if (s.x < -r*8 || s.x>width+r*8 || s.y<-r*8 || s.y>height+r*8) return;
  if (b.kind==='comet' && sunScreen) {
    const dx=s.x-sunScreen.x,dy=s.y-sunScreen.y,len=Math.hypot(dx,dy)||1;
    const physicalDistance=Math.hypot(...b.position.map((v,k)=>v-state.bodies.find(x=>x.id==='sun').position[k]));
    const tail=Math.min(105,70/Math.max(.6,physicalDistance));
    const endX=s.x+dx/len*tail,endY=s.y+dy/len*tail;
    const gradient=ctx.createLinearGradient(s.x,s.y,endX,endY);gradient.addColorStop(0,rgba(b.color,.4));gradient.addColorStop(1,rgba(b.color,0));
    ctx.fillStyle=gradient;ctx.beginPath();ctx.moveTo(s.x-dy/len*2,s.y+dx/len*2);ctx.lineTo(endX-dy/len*12,endY+dx/len*12);ctx.lineTo(endX+dy/len*12,endY-dx/len*12);ctx.lineTo(s.x+dy/len*2,s.y-dx/len*2);ctx.fill();
  }
  if (b.kind==='star') {
    const halo=ctx.createRadialGradient(s.x,s.y,r*.6,s.x,s.y,Math.max(3,r*7));
    halo.addColorStop(0,rgba(b.color,.27));halo.addColorStop(.25,rgba(b.color,.07));halo.addColorStop(1,rgba(b.color,0));
    ctx.fillStyle=halo;ctx.fillRect(s.x-r*7,s.y-r*7,r*14,r*14);
  }
  if(exotic){
    ctx.save();ctx.translate(s.x,s.y);
    const halo=ctx.createRadialGradient(0,0,r*.7,0,0,r*4);
    halo.addColorStop(0,rgba(b.color,.65));halo.addColorStop(1,rgba(b.color,0));
    ctx.fillStyle=halo;ctx.fillRect(-r*4,-r*4,r*8,r*8);
    if(b.kind==='black_hole'){
      ctx.rotate(-.35);ctx.strokeStyle=b.color;ctx.lineWidth=Math.max(1,r*.3);
      ctx.beginPath();ctx.ellipse(0,0,r*2.5,r*.65,0,0,Math.PI*2);ctx.stroke();
    }else if(b.kind==='pulsar'||b.kind==='magnetar'){
      ctx.rotate(state.time*8);ctx.strokeStyle=rgba(b.color,.6);ctx.lineWidth=Math.max(1,r*.4);
      ctx.beginPath();ctx.moveTo(0,-r*5);ctx.lineTo(0,r*5);ctx.stroke();
      if(b.kind==='magnetar'){ctx.lineWidth=1;for(const side of [-1,1]){ctx.beginPath();ctx.ellipse(side*r,0,r*1.8,r*3,0,0,Math.PI*2);ctx.stroke();}}
    }
    ctx.fillStyle=b.kind==='black_hole'?'#020309':'#e9f8ff';ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();ctx.restore();
  }
  const useDetail=b.kind!=='moon'||!b.radius_unknown||b.id===selected;
  const incoming=b.kind==='asteroid'&&b.parent&&state.bodies.find(other=>other.id===b.parent);
  if(!exotic&&!incoming&&planetRenderer.available){
   // Unresolved catalogue moons remain small map markers, not substitute globes.
   if(!useDetail||r<2){ctx.fillStyle=b.color;ctx.beginPath();ctx.arc(s.x,s.y,r,0,Math.PI*2);ctx.fill();}
   else planetRenderer.draw(ctx,b,s.x,s.y,r,{now,approachBodies:state.bodies,time:state.time,yaw,pitch,roll,light:bodyLight(b),spaceProjects:b.id==='sun'?state.bodies.reduce((sum,world)=>{const p=world.environment?.civilization?.space?.projects;for(const id of ['collectors','dyson'])sum[id]=Math.min(1,(sum[id]||0)+(p?.[id]||0));return sum;},window.OrbitaInterstellar.visualProjects(state,state.system_id||'sun')):undefined});
  }
  if(!planetRenderer.available&&b.impact_origin?.birth_a){
    planetRenderer.drawLunarMineral(ctx,b.id,s.x,s.y,r,b.environment?.temperature_k||0);
  }
  if(!planetRenderer.available&&(b.environment?.mirror_gain_percent>0||b.impact_disk?.length||b.impact_streams?.length||b.lunar_contacts?.length)){
    const view={time:state.time,yaw,pitch,roll};
    planetRenderer.drawDebris(ctx,b,s.x,s.y,r,view,false);
    ctx.fillStyle=b.color;ctx.beginPath();ctx.arc(s.x,s.y,r,0,2*Math.PI);ctx.fill();
    planetRenderer.drawDebris(ctx,b,s.x,s.y,r,view,true);
  }
  if(!planetRenderer.available||r<2)planetRenderer.drawOrbitalMirrors(ctx,b,s.x,s.y,r,{now,yaw,pitch,roll});
  if(planetRenderer.impactVisuals.size)planetRenderer.drawImpactOverlay(ctx,b,s.x,s.y,r,{now,time:state.time,yaw,pitch,roll});
  if(incoming){
    const parent=incoming,destination=project(bodyDisplayPosition(parent));
    if(destination){
      const gap=Math.hypot(s.x-destination.x,s.y-destination.y),planetRadius=bodyVisualRadius(parent,destination);
      if(s.depth<destination.depth||gap>planetRadius){
        const velocity=b.velocity.map((v,k)=>v-parent.velocity[k]);
        const previous=project(bodyDisplayPosition({...b,position:b.position.map((v,k)=>v-velocity[k]*.0001)}));
        window.OrbitaPlanetRenderer.drawMeteorHead(ctx,s.x,s.y,previous?s.x-previous.x:destination.x-s.x,previous?s.y-previous.y:destination.y-s.y,r,now,planetRenderer.reducedMotion,window.OrbitaPlanetRenderer.incomingStrength(parent,b));
      }
    }
  }
  if (b.id===selected) {
    ctx.strokeStyle='#d2c3ffa0';ctx.lineWidth=1;ctx.setLineDash([3,4]);ctx.beginPath();ctx.arc(s.x,s.y,Math.max(r+6,9),0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
  }
  if (showLabels && (!b.catalog || b.id===selected || (!b.radius_unknown && b.radius>=100))) {
    ctx.font=`${b.id===selected?'500 ':''}10px system-ui`;ctx.fillStyle=b.id===selected?'#e4d9ff':'#a8b4c8';
    ctx.shadowColor='#080c15';ctx.shadowBlur=5;ctx.fillText(b.name,s.x+r+7,s.y+3);ctx.shadowBlur=0;
  }
  hits.push({id:b.id,x:s.x,y:s.y,r:Math.max(r+5,13)});
}
function stopOrbitComparison(){
  orbitComparison?.model.stop();orbitComparison=null;comparisonTarget=null;comparisonTracks.clear();
  $('comparison-panel').hidden=true;
  if(state)updateSystemNavigation();
}
function startOrbitComparison(before,after,removed){
  stopOrbitComparison();
  const planets=after.bodies.filter(b=>b.kind==='planet');
  if(!planets.length)return;
  comparisonTarget=(planets.find(b=>b.name===(removed.id==='sun'?'Terra':'Saturno'))||planets[0]).id;
  $('comparison-target').replaceChildren(...planets.map(b=>{const option=document.createElement('option');option.value=b.id;option.textContent=b.name;return option;}));
  $('comparison-target').value=comparisonTarget;
  $('comparison-title').textContent=`${removed.name} removido`;
  $('comparison-panel').hidden=false;
  orbitComparison={start:before.time,model:new window.OrbitaComparison(before,receiveOrbitComparison)};
  receiveOrbitComparison({ready:true,time:before.time,differences:planets.map(b=>{
    const relative=b.position.map((v,k)=>v-sceneOrigin(after)[k]);return {id:b.id,name:b.name,color:b.color,position:relative,reference:[...relative],km:0};
  })});
  orbitComparison.model.update(after);updateSystemNavigation();
}
function receiveOrbitComparison(result){
  if(!orbitComparison)return;
  if(result.error){$('comparison-status').textContent='Não foi possível calcular a referência: '+result.error;return;}
  if(!result.ready){$('comparison-status').textContent='Calculando o cenário de referência…';return;}
  for(const difference of result.differences){
    if(!comparisonTracks.has(difference.id))comparisonTracks.set(difference.id,[]);
    const track=comparisonTracks.get(difference.id),previous=track.at(-1);
    if(!previous||result.time-previous.time>=.25)track.push({...difference,time:result.time});
    if(track.length>1600)track.shift();
  }
  if(!result.differences.some(b=>b.id===comparisonTarget))comparisonTarget=result.differences[0]?.id;
  $('comparison-target').value=comparisonTarget||'';
  updateComparisonReadout();
}
function updateComparisonReadout(){
  const track=comparisonTracks.get(comparisonTarget)||[],last=track.at(-1);
  $('comparison-distance').textContent=last?`${number(last.km,last.km<1?3:0)} km`:'Calculando…';
  $('comparison-elapsed').textContent=`${number(last?last.time-orbitComparison.start:0,1)} dias após a remoção`;
  const chart=$('comparison-chart'),g=chart.getContext('2d'),w=chart.width,h=chart.height;
  g.clearRect(0,0,w,h);g.strokeStyle='#71809a55';g.lineWidth=1;g.beginPath();g.moveTo(2,h-7);g.lineTo(w-2,h-7);g.stroke();
  if(!last)return;
  $('comparison-current').style.color=last.color;
  const first=track[0],range=Math.max(1e-8,last.time-first.time),maximum=Math.max(1e-6,...track.map(p=>p.km));
  g.beginPath();track.forEach((p,i)=>{const x=3+(p.time-first.time)/range*(w-6),y=h-8-p.km/maximum*(h-14);if(i)g.lineTo(x,y);else g.moveTo(x,y);});
  g.strokeStyle=last.color;g.lineWidth=2;g.stroke();
}
function drawOrbitComparison(){
  if(!orbitComparison||systemRoot)return;
  const track=comparisonTracks.get(comparisonTarget);if(!track?.length)return;
  const origin=sceneOrigin(),toWorld=p=>p.map((v,k)=>v+origin[k]);
  ctx.setLineDash([5,5]);line(track.map(p=>toWorld(p.reference)),'rgba(212,221,236,.75)',1.4);ctx.setLineDash([]);
  line(track.map(p=>toWorld(p.position)),track.at(-1).color,2);
  const ghost=project(toWorld(track.at(-1).reference));
  if(ghost){ctx.strokeStyle='#d4ddecaa';ctx.lineWidth=1;ctx.beginPath();ctx.arc(ghost.x,ghost.y,7,0,Math.PI*2);ctx.stroke();}
}
$('close-comparison').onclick=stopOrbitComparison;
$('comparison-target').onchange=e=>{comparisonTarget=e.target.value;home();updateComparisonReadout();};
$('comparison-speed').onclick=()=>{home();api('control',{speed:365,paused:false}).catch(err=>toast(err.message));};
function updateImpactHistory(){
  const signature=JSON.stringify([state.epoch,state.collision_count,(state.events||[]).map(e=>e.id)]);
  if(signature===historySignature)return;
  historySignature=signature;$('impact-count').textContent=String(state.collision_count||0);
  const events=[...(state.events||[])].reverse();
  $('impact-history').replaceChildren();
  if(!events.length){const p=document.createElement('p');p.className='muted';p.textContent='Nenhum impacto registrado ainda.';$('impact-history').append(p);return;}
  for(const e of events){
    const row=document.createElement('article'),title=document.createElement('strong'),details=document.createElement('p');row.className='impact-row';
    title.textContent=`${e.names[1]} → ${e.names[0]}`;
    const date=simulationCalendar(e.time);details.textContent=`${date.date} · ${date.clock} · ${number(e.speed_kms,1)} km/s · ${e.second_survivor?'contato rasante · os dois corpos sobreviveram':e.ejected_mass_solar?`${number(e.ejected_mass_solar/3.0034896e-6,4)} massas terrestres ejetadas`:"fusão"}`;
    if(e.ejecta_budget&&e.ejected_mass_solar){
      const share=key=>number(100*e.ejecta_budget[key].mass/e.ejected_mass_solar,1)+'%';
      details.textContent+=` · retorno ${share('fallback')} · órbita ${share('orbit')} · escape ${share('escape')}`;
    }
    row.append(title,details);$('impact-history').append(row);
  }
}
function updateGraphicsStatus(){
  const graphicsUnavailable=!planetRenderer.available||(viewMode==='galaxy'&&galaxyRenderer.starLayer&&!galaxyRenderer.starLayer.available);
  $('webgl-required').hidden=!graphicsUnavailable;
}
function render(now=performance.now()) {
  if(timePlayback){
    state=timePlayback.sample(performance.now());
    if(now-lastPlaybackUI>=200){
      lastPlaybackUI=now;
      const date=simulationCalendar(state.time);
      $('sim-date').textContent=date.date;$('sim-clock').textContent=date.clock;
      $('sim-time').textContent=`Dia ${number(state.time,1)} da simulação`;
      labUI.update();updateGalaxyTime();updateCivilization();
    }
  }
  updateGraphicsStatus();
  if(viewMode==='galaxy'){
    if(!civilizationMap)labUI.navigation(null,false,true);
    hits=[];const displayDays=galaxyDays()+(state&&!state.paused&&!galaxyBusy?Math.max(0,Math.min(.12,(now-lastStateAt)/1000))*state.speed:0);
    const scene=galaxyRenderer.draw(ctx,width,height,{days:displayDays,now,...galaxyViewOptions,territories:state?.interstellar?.sectors||[],missions:state?.interstellar?.missions||[],infrastructure:(star,p,r)=>{if(state)planetRenderer.drawInfrastructure(ctx,{kind:'star'},p.x,p.y,Math.max(12,r*2),{now,yaw:.35,pitch:.4,spaceProjects:window.OrbitaInterstellar.visualProjects(state,star.id)});}});
    if(scene){hits=scene.hits;$('galaxy-sun').hidden=!scene.sun||scene.sun.x<20||scene.sun.x>width-20||scene.sun.y<90||scene.sun.y>height-180;if(scene.sun){$('galaxy-sun').style.transform=`translate3d(${scene.sun.x}px,${scene.sun.y}px,0) translate(-50%,-12px)`;}}
    requestAnimationFrame(render);return;
  }
  // The physics/poll loop continues independently. Give the visible globe the GPU.
  if($('surface-dialog').open){renderSurface(now);requestAnimationFrame(render);return;}
  background();hits=[];
  if (state) {
    const root=state.bodies.find(b=>b.id===systemRoot);
    const followed=following?state.bodies.find(b=>b.id===selected):null;
    const target=followed?.position || root?.position || sceneOrigin();
    const elapsed=lastCameraFrame?Math.max(1/240,Math.min(.1,(now-lastCameraFrame)/1000)):1/60;lastCameraFrame=now;
    const damping=1-Math.exp(-elapsed*9);
    if(cameraTransition){
     const move=cameraTransition,t=Math.max(0,Math.min(1,(now-move.started)/800)),ease=t*t*(3-2*t);
     distance=Math.exp(Math.log(move.distance)+(Math.log(targetDistance)-Math.log(move.distance))*ease);
     const offsetLength=Math.hypot(...move.offset),zoomingIn=targetDistance<move.distance;
     const pan=zoomingIn?(1-ease)*Math.min(1,distance/move.distance):1-Math.pow(Math.min(1,distance/Math.max(offsetLength,.0001)),2)*(3-2*Math.min(1,distance/Math.max(offsetLength,.0001)));
     camera.center=target.map((v,k)=>v+move.offset[k]*pan);yaw=move.yaw+move.angle*ease;pitch=move.pitch+(move.toPitch-move.pitch)*ease;
     if(t>=1){camera.center=[...target];distance=targetDistance;cameraTransition=null;}
    }else{
     camera.center=(root||followed||state.bodies.some(b=>b.id==='sun'))?[...target]:camera.center.map((x,k)=>x+(target[k]-x)*damping);
     distance+=(targetDistance-distance)*damping;
    }
    const labFocus=followed||root;
    const labRange=labFocus?Math.max(.000008,labFocus.radius/AU*8):0;
    const labEligible=labFocus&&['planet','moon'].includes(labFocus.kind)&&!$('surface-dialog').open;
    labUI.navigation(labEligible?labFocus.id:null,distance<labRange,distance>labRange*1.35);
    camera.focal=Math.min(width,height)*1.16;
    camera.sx=width<760?width*.60:width*.58;camera.sy=height*.47;
    if (showOrbits) {
      if (root) {
        for (const b of viewBodies().filter(b=>b.parent===root.id)) {
          ctx.setLineDash([3,5]);line(orbitPoints(b,root),rgba(b.color,.55),1);ctx.setLineDash([]);
          const history=trails.get(b.id)||[];
          const relative=history.filter(x=>x.root).map(x=>x.p.map((v,k)=>v-x.root[k]+root.position[k]));
          if(relative.length>1)line(relative,rgba(b.color,.65),1.4);
        }
      } else {
        if (now-orbitStamp>900) {orbitCache=viewBodies().filter(b=>b.id!=='sun').map(b=>({id:b.id,color:b.color,points:orbitPoints(b,state.bodies.find(x=>x.id==='sun'))}));orbitStamp=now;}
        ctx.setLineDash([2,4]);
        for (const o of orbitCache) line(o.points,rgba(o.color,o.id === selected ? .42 : .16),.7);
        ctx.setLineDash([]);
        for(const b of viewBodies().filter(b=>b.id!=='sun')){const history=trails.get(b.id);if(history?.length>1)line(history.filter(x=>!x.root).map(x=>x.p),rgba(b.color,b.id === selected ? .85 : .4),b.id===selected?1.5:1);}
      }
    }
    drawOrbitComparison();
    const solarBody=state.bodies.find(b=>b.id==='sun');
    const sunScreen=solarBody?project(solarBody.position):null;
    const visible=viewBodies().map(b=>({b,s:projectSceneBody(b)})).filter(x=>x.s).sort((a,b)=>b.s.depth-a.s.depth);
    for(const {b,s} of visible)drawBody(b,s,sunScreen,now);
    renderSurface();
    labUI.render(now);
  }
  requestAnimationFrame(render);
}
requestAnimationFrame(render);

// Camera controls: pointer rotation, pinch zoom, scroll, and keyboard shortcuts.
const pointers = new Map();
let drag=null, pinched=false;
canvas.addEventListener('pointerdown',e=>{
  if(viewMode==='galaxy'){canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===1){drag={x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,moved:false,pan:e.button===2||e.shiftKey};pinched=false;}if(pointers.size===2)pinched=true;return;}
  if(cameraTransition){cameraTransition=null;targetDistance=distance;}
  canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pointers.size===1){drag={x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,moved:false};pinched=false;}
  if(pointers.size===2)pinched=true;
});
canvas.addEventListener('pointermove',e=>{
  if(viewMode==='galaxy'){
   if(!pointers.has(e.pointerId)){canvas.style.cursor=hits.some(h=>Math.hypot(h.x-e.clientX,h.y-e.clientY)<h.r)?'pointer':'grab';return;}
   const previous=[...pointers.values()];pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
   if(pointers.size===2){const next=[...pointers.values()],before=Math.hypot(previous[0].x-previous[1].x,previous[0].y-previous[1].y),after=Math.hypot(next[0].x-next[1].x,next[0].y-next[1].y);if(after>0)galaxyRenderer.zoom(before/after);galaxyRenderer.pan((next[0].x+next[1].x-previous[0].x-previous[1].x)/2,(next[0].y+next[1].y-previous[0].y-previous[1].y)/2,width,height);return;}
   if(!drag||pinched)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)>4)drag.moved=true;
   if(drag.pan)galaxyRenderer.pan(dx,dy,width,height);else galaxyRenderer.orbit(dx,dy);drag.x=e.clientX;drag.y=e.clientY;return;
  }
  if(!pointers.has(e.pointerId)){canvas.style.cursor=hits.some(h=>Math.hypot(h.x-e.clientX,h.y-e.clientY)<h.r)?'pointer':'grab';return;}
  const previous=[...pointers.values()];
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pointers.size===2){
    const current=[...pointers.values()];
    const before=Math.hypot(previous[0].x-previous[1].x,previous[0].y-previous[1].y);
    const after=Math.hypot(current[0].x-current[1].x,current[0].y-current[1].y);
    if(after>0)zoom(before/after);return;
  }
  if(!drag || pinched)return;
  if(Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)>4)drag.moved=true;
  ({yaw,pitch,roll}=window.OrbitaPlanetRenderer.rotateView({yaw,pitch,roll},-(e.clientX-drag.x)*.005,(e.clientY-drag.y)*.005));
  drag.x=e.clientX;drag.y=e.clientY;
});
canvas.addEventListener('pointerup',e=>{
  if(viewMode==='galaxy'){
   pointers.delete(e.pointerId);if(!pinched&&drag&&!drag.moved){const candidates=hits.filter(h=>h.w?Math.abs(h.x-e.clientX)<h.w/2&&Math.abs(h.y-e.clientY)<h.h/2:Math.hypot(h.x-e.clientX,h.y-e.clientY)<h.r);candidates.sort((a,b)=>b.priority-a.priority||Math.hypot(a.x-e.clientX,a.y-e.clientY)-Math.hypot(b.x-e.clientX,b.y-e.clientY)||a.depth-b.depth);if(candidates.length)selectGalaxyStar(candidates[0].id);}
   if(pointers.size===0){drag=null;pinched=false;}return;
  }
  pointers.delete(e.pointerId);
  if(!pinched&&drag&&!drag.moved&&$('lab-dialog').open){
    const b=state.bodies.find(b=>b.id===labUI.target),screen=b&&projectSceneBody(b);
    if(screen&&labUI.pickSpace((e.clientX-screen.x)/(screen.lunarRadius??bodyVisualRadius(b,screen)),(screen.y-e.clientY)/(screen.lunarRadius??bodyVisualRadius(b,screen)),{yaw,pitch,roll})){
      if(pointers.size===0){drag=null;pinched=false;}return;
    }
  }
  if(!pinched && drag && !drag.moved){const hit=[...hits].reverse().find(h=>Math.hypot(h.x-e.clientX,h.y-e.clientY)<h.r);if(hit)selectBody(hit.id);}
  if(pointers.size===0){drag=null;pinched=false;}
});
canvas.addEventListener('pointercancel',e=>{pointers.delete(e.pointerId);drag=null;});
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(Math.max(-100,Math.min(100,e.deltaY))*.0018));},{passive:false});
function zoom(factor){if(viewMode==='galaxy'){galaxyRenderer.zoom(factor);return;}if(cameraTransition){cameraTransition=null;targetDistance=distance;}const focus=state?.bodies.find(b=>b.id===(following?selected:systemRoot||'sun'));
 const minimum=focus?.kind==='star'?Math.max(.000002,focus.radius/AU*3):systemRoot?Math.max(.000002,(focus?.radius||1)/AU*1.08):.0001;
 targetDistance=Math.max(minimum,Math.min(15000,targetDistance*factor));
 if(factor>1&&$('lab-dialog').open&&targetDistance>Math.max(.000008,(focus?.radius||1)/AU*8)*1.35)$('lab-dialog').close();}
function home(){if(viewMode==='galaxy'){galaxyRenderer.overview();return;}if(systemRoot)navigationSpeed(35);$('body-search').value='';if(systemRoot)selected=systemRoot;systemRoot=null;following=false;targetDistance=currentSystemName()?Math.max(.08,...state.bodies.filter(b=>b.kind==='planet').map(b=>Math.hypot(...b.position)*3.6)):42;beginCameraTransition(sceneOrigin(),.35,.66);orbitStamp=-Infinity;trails.clear();lastTrail=-Infinity;if(state){updateSystemNavigation();buildList();updateInspector();}}
function enterGalaxy(){
 if(!state)return;
 galaxyRenderer.overview(true);
 viewMode='galaxy';pointers.clear();drag=null;pinched=false;hits=[];
 document.body.classList.toggle('galaxy-mode',true);$('galaxy-view').hidden=false;$('open-galaxy').hidden=true;$('help').hidden=true;const brand=document.querySelector('.brand');if(brand)brand.inert=true;
 $('galaxy-return-civilization').hidden=!civilizationMap;
 $('universe').setAttribute('aria-label','Galáxia 3D. Arraste para girar, use a roda para aproximar e selecione uma estrela.');
 $('galaxy-sun-action').textContent=!state.system_id&&!state.bodies.some(b=>b.id==='sun')?'Abrir cenário sem Sol ↗':'Entrar no Sistema Solar ↗';
 $('galaxy-catalog-box').open=width>=760;buildGalaxyList();updateGalaxyInspector();updateGalaxyTime();$('galaxy-neighborhood').focus?.();
}
function leaveGalaxy(resumeCivilization=false){
 if(viewMode!=='galaxy')return;
 if(civilizationMap&&!resumeCivilization)labUI.navigation(null,false,true);
 civilizationMap=null;
 viewMode='solar';document.body.classList.toggle('galaxy-mode',false);$('galaxy-view').hidden=true;$('open-galaxy').hidden=true;$('help').hidden=false;const brand=document.querySelector('.brand');if(brand)brand.inert=false;
 if(!resumeCivilization){navigationSpeed(35);selected=null;systemRoot=null;following=false;lastCameraFrame=0;home();}
 $('universe').setAttribute('aria-label',(currentSystemName()||'Sistema Solar')+' tridimensional interativo. Arraste para girar e use a roda para aproximar.');
 $('back-solar').focus?.();
}
async function openPlanetarySystem(id){
 if(switchingSystem||galaxyBusy||!state)return;
 if(id!=='sun'&&!exoplanetSystem(id))return;
 switchingSystem=true;
 try{
  const before=await api('state'),current=before.system_id||'sun';
  if(id!==current){
   visitedSystems.set(current,before);
   const next=JSON.parse(JSON.stringify(visitedSystems.get(id)||(id==='sun'?window.ORBITA_INITIAL:window.OrbitaExoplanets.create(id,before.epoch))));
   next.interstellar=before.interstellar;
   await api('load',next,{playback:{paused:before.paused,speed:before.speed}});
   galaxyTimeOffset+=before.time-state.time;
  }
  leaveGalaxy();trails.clear();orbitStamp=-Infinity;
  const sample=exoplanetSystem(id);if(sample){targetDistance=Math.max(.08,...state.bodies.filter(b=>b.kind==='planet').map(b=>Math.hypot(...b.position)))*3.6;distance=targetDistance;toast(sample.name+' · planetas reais; superfícies e ambientes ilustrativos.');}
 }catch(error){toast(error.message);}finally{switchingSystem=false;}
}
function updateGalaxyInspector(){
 const star=galaxyRenderer.get(galaxyRenderer.selected);$('galaxy-inspector').hidden=!star;document.body.classList.toggle('galaxy-star-selected',!!star);document.body.classList.toggle('galaxy-black-hole-selected',star?.kind==='black_hole');if(!star)return;
 const blackHole=star.kind==='black_hole';
 $('galaxy-black-hole-details').hidden=!blackHole;
 $('galaxy-object-name').textContent=star.name;$('galaxy-object-kind').textContent=blackHole?'Buraco negro supermassivo · centro da Via Láctea':star.catalog?'Estrela de catálogo · '+(star.source_name||'HYG')+' / J2000':'Objeto do modelo ilustrativo';
 $('galaxy-object-distance').textContent=star.catalog?number(star.distance_pc*window.OrbitaGalaxyRenderer.PC_LY,2)+' anos-luz do Sol':number(Math.hypot(...galaxyRenderer.position(star,galaxyDays()).map((v,k)=>v-galaxyRenderer.position(galaxyRenderer.get('sun'),galaxyDays())[k]))*window.OrbitaGalaxyRenderer.PC_LY,0)+' anos-luz (modelo)';
 $('galaxy-object-spectrum').textContent=blackHole?'Não se aplica — buraco negro':star.spectral_type||star.spectral_class||'Não catalogada';
 $('galaxy-object-position').textContent=star.position.map(n=>number(n,2)).join(' · ')+' pc';
 $('galaxy-object-note').textContent=blackHole?'Massa aproximada de 4 milhões de Sóis. O horizonte não emite luz: a linha tracejada é uma guia do limite teórico; a silhueta escura aparente é maior. Disco e anel luminosos são ilustrativos e ampliados, sem simulação relativística.':star.catalog?(star.source_note||'Referência J2000, coordenadas arredondadas. O movimento galáctico é ilustrativo; esta amostra não contém massa nem velocidades individuais.'):'Objeto do modelo cinemático: atravessa braços de densidade e faz pequenas oscilações orbitais. Posição e cor são ilustrativas; não é uma identificação astronômica real.';
 $('galaxy-focus').textContent=blackHole?'◎ Aproximar horizonte de eventos':'◎ Enquadrar estrela';
 if(blackHole){$('galaxy-black-hole-mass').textContent=number(star.mass_solar,0)+' massas solares';$('galaxy-horizon-radius').textContent=number(star.schwarzschild_radius_km,0)+' km · raio de Schwarzschild aproximado';$('galaxy-black-hole-source').href=star.source_url;}
 const sample=exoplanetSystem(star.id);
 $('galaxy-choose-destination').hidden=civilizationMap!=='destination'||(star.id!=='sun'&&!sample)||star.id===(state?.system_id||'sun');
 const mission=state?.interstellar?.missions.find(m=>m.target===star.id);
 $('galaxy-expedition-status').textContent=mission?(mission.status==='outpost'?'Posto orbital da sua civilização':'Nave-semente em viagem · '+number(Math.max(0,mission.arrival-state.interstellar.days)/365.25,1)+' anos restantes'):'';
 $('galaxy-enter-system').hidden=star.id!=='sun'&&!sample;
 $('galaxy-enter-system').textContent=sample?`Explorar ${sample.name} · ${sample.planets.length} planetas ↗`:'Entrar no Sistema Solar ↗';
 $('galaxy-system-details').hidden=!sample;
 $('galaxy-system-summary').textContent=sample?sample.planets.map(p=>`${p.name} (${number(p.period_days,2)} d)`).join(' · ')+'. '+sample.note+' Raios ou massas ausentes são estimados. Cores, fases, planos orbitais e ambientes são ilustrativos.':'';
 $('galaxy-system-source').href=sample?.source_url||'#';
 $('galaxy-research-links').replaceChildren();
 for(const [i,url] of (sample?.source_urls||[]).entries()){const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener';link.textContent=['Coordenadas · AAVSO ↗','Estrela · estudo de 2020 ↗','Não detecção · estudo de 2025 ↗'][i]||'Pesquisa ↗';const row=document.createElement('p');row.append(link);$('galaxy-research-links').append(row);}
}
function selectGalaxyStar(id,focus=false){if(!galaxyRenderer.get(id))return;galaxyRenderer.selected=id;if(focus)galaxyRenderer.focus(id);buildGalaxyList();updateGalaxyInspector();}
let galaxyCatalogPage=0,galaxyCatalogEntries=null;
function buildGalaxyList(){
 const normalize=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
 const query=normalize($('galaxy-search').value.trim());$('galaxy-star-list').replaceChildren();
 if(!galaxyCatalogEntries)galaxyCatalogEntries=[...galaxyRenderer.catalog,galaxyRenderer.blackHole].sort((a,b)=>
  (b.id==='sun')-(a.id==='sun')||Boolean(exoplanetSystem(b.id))-Boolean(exoplanetSystem(a.id))||a.name.localeCompare(b.name,'pt-BR',{sensitivity:'base'})).map(star=>{
   const alias=star.id==='sun'?'sun':star.name==='Rigil Kentaurus'?'alfa alpha centauri a':star.name==='Toliman'?'alfa alpha centauri b':'';
   const sample=exoplanetSystem(star.id);
   return {star,search:normalize(`${star.name} ${alias} ${(star.aliases||[]).join(' ')} ${star.constellation||''} ${star.spectral_type||star.spectral_class||''} ${sample?sample.planets.map(p=>p.name).join(' '):''} ${star.explorable||star.id==='sun'?'exploravel explorável sistemas planetas':''}`)};
  });
 const matches=galaxyCatalogEntries.filter(entry=>entry.search.includes(query)),pageSize=80,pages=Math.max(1,Math.ceil(matches.length/pageSize));
 galaxyCatalogPage=Math.max(0,Math.min(galaxyCatalogPage,pages-1));
 for(const {star} of matches.slice(galaxyCatalogPage*pageSize,(galaxyCatalogPage+1)*pageSize)){
  const button=document.createElement('button');button.className='body-row'+(star.id===galaxyRenderer.selected?' active':'');button.setAttribute('aria-label','Localizar '+star.name);const dot=document.createElement('span');dot.className='body-dot';dot.style.background=star.color;
  const name=document.createElement('span');name.className='name';name.textContent=star.name;const sample=exoplanetSystem(star.id);if(sample||star.id==='sun'){const badge=document.createElement('small');badge.className='system-badge';badge.textContent='◉ Explorável'+(sample?' · '+sample.planets.length:'');name.append(badge);button.setAttribute('aria-label','Localizar '+star.name+', sistema explorável');}const distance=document.createElement('span');distance.className='mass';distance.textContent=star.kind==='black_hole'?'Centro galáctico':number(star.distance_pc*window.OrbitaGalaxyRenderer.PC_LY,1)+' a.l.';button.append(dot,name,distance);button.onclick=()=>selectGalaxyStar(star.id,true);$('galaxy-star-list').append(button);
 }
 const systems=window.ORBITA_STAR_CATALOG.planetary_systems;
 $('galaxy-catalog-count').textContent=galaxyRenderer.catalog.length+' estrelas · '+systems.length+' sistemas extrasolares · '+systems.reduce((n,s)=>n+s.planets.length,0)+' planetas extrasolares · '+matches.length+' resultados · página '+(galaxyCatalogPage+1)+'/'+pages;
 if(!matches.length){const empty=document.createElement('p');empty.textContent='Nenhum resultado. Busque uma estrela, planeta ou designação de catálogo.';$('galaxy-star-list').append(empty);}
 if(pages>1){const navigation=document.createElement('div');navigation.className='catalog-pagination';
  for(const [label,delta] of [['← Anterior',-1],['Próxima →',1]]){const button=document.createElement('button');button.textContent=label;button.disabled=galaxyCatalogPage+delta<0||galaxyCatalogPage+delta>=pages;button.onclick=()=>{galaxyCatalogPage+=delta;buildGalaxyList();$('galaxy-star-list').scrollTop=0;};navigation.append(button);}
  $('galaxy-star-list').append(navigation);
 }
}
$('galaxy-search').oninput=()=>{galaxyCatalogPage=0;buildGalaxyList();};
$('galaxy-labels').onchange=e=>galaxyViewOptions.labels=e.target.checked;$('galaxy-orbits').onchange=e=>galaxyViewOptions.orbits=e.target.checked;
$('galaxy-overview').onclick=()=>galaxyRenderer.overview();$('galaxy-neighborhood').onclick=()=>{galaxyRenderer.neighborhood();updateGalaxyInspector();};
$('galaxy-center').onclick=()=>selectGalaxyStar('sagittarius-a-star',true);
$('galaxy-horizon-guide').onchange=e=>galaxyRenderer.horizonGuide=e.target.checked;
$('galaxy-top').onclick=()=>galaxyRenderer.top();$('galaxy-zoom-in').onclick=()=>galaxyRenderer.zoom(.7);$('galaxy-zoom-out').onclick=()=>galaxyRenderer.zoom(1.4);
$('galaxy-focus').onclick=()=>{if(galaxyRenderer.selected)galaxyRenderer.focus(galaxyRenderer.selected);};
$('galaxy-close-inspector').onclick=()=>{galaxyRenderer.releaseFocus();galaxyRenderer.selected=null;updateGalaxyInspector();};$('galaxy-enter-system').onclick=()=>openPlanetarySystem(galaxyRenderer.selected);

canvas.addEventListener('contextmenu',e=>{if(viewMode==='galaxy')e.preventDefault();});
function updateGalaxyTime(){
 if(!state)return;if(viewMode==='galaxy')updateGalaxyInspector();const date=simulationCalendar(state.time);
 $('galaxy-date').textContent=date.date;$('galaxy-date').dateTime=date.iso;$('galaxy-clock').textContent=date.clock;
 $('galaxy-elapsed').textContent=number(state.time/365.25,2)+' anos decorridos · '+number(state.speed,1)+' dias/s';
 $('galaxy-pause').textContent=state.paused?'▶ Retomar':'Ⅱ Pausar';$('galaxy-pause').disabled=galaxyBusy;
 $('galaxy-speed').disabled=galaxyBusy;$('galaxy-years').disabled=galaxyBusy;$('galaxy-step').disabled=galaxyBusy;$('galaxy-sun').disabled=galaxyBusy;
 if(document.activeElement!==$('galaxy-speed'))$('galaxy-speed').value=Math.log(state.speed/.1)/Math.log(3650)*100;
}
$('galaxy-pause').onclick=()=>{if(state&&!galaxyBusy)return api('control',{paused:!state.paused}).catch(e=>toast(e.message));};
$('galaxy-speed').oninput=e=>{if(!galaxyBusy)return api('control',{speed:.1*Math.pow(3650,Number(e.target.value)/100)}).catch(e=>toast(e.message));};
$('galaxy-step').onclick=async()=>{
 if(galaxyBusy)return;galaxyBusy=true;updateGalaxyTime();$('galaxy-step').textContent='Avançando todo o sistema…';
 try{const years=Number($('galaxy-years').value);await api('time-jump',{years});toast('Galáxia e sistema ativo atualizados: '+number(years,0)+' anos no calendário compartilhado.');}
 catch(error){toast(error.message);}finally{galaxyBusy=false;$('galaxy-step').textContent='Avançar tempo';updateGalaxyTime();}
};
$('open-galaxy').onclick=enterGalaxy;$('galaxy-sun').onclick=()=>openPlanetarySystem('sun');
$('collision-evolve').onclick=async()=>{
  try{const before=state.time;await api('lab-step',{days:30});
    const packets=state.bodies.filter(b=>b.debris),moons=state.bodies.filter(b=>b.name.startsWith('Lua de impacto'));
    $('collision-feedback').textContent=`${number(state.time-before,2)} dias avançados · ${packets.length} pacotes de detritos · ${moons.length} luas formadas. O passo avança todo o sistema; encontros próximos podem limitar o tempo alcançado.`;
  }catch(error){$('collision-feedback').textContent=error.message;}
};
$('body-search').oninput=buildList;
$('fit-moons').onclick=()=>{const root=state?.bodies.find(b=>b.id===systemRoot);if(root){targetDistance=systemDistance(root,true);following=false;updateInspector();}};
$('back-solar').onclick=()=>systemRoot?home():enterGalaxy();
$('open-system').onclick=()=>selected&&enterSystem(selected);
$('home').onclick=home;$('top').onclick=()=>{cameraTransition=null;pitch=1.56;roll=0;};
$('zoom-in').onclick=()=>zoom(.7);$('zoom-out').onclick=()=>zoom(1.4);
$('orbits').onchange=e=>showOrbits=e.target.checked;
$('labels').onchange=e=>showLabels=e.target.checked;
$('real-scale').onchange=e=>{realScale=e.target.checked;if(realScale)toast('Escala real: aproxime para enxergar os planetas.');};
$('close-inspector').onclick=()=>{selected=null;following=false;buildList();updateInspector();};
$('explore-close').onclick=()=>{
  const body=state?.bodies.find(b=>b.id===selected);
  if(viewMode!=='solar'||!body||!['planet','moon'].includes(body.kind))return;
  // Re-arm proximity controls after a manual dismissal; they open on arrival.
  labUI.navigation(null,false,true);
  following=true;
  targetDistance=Math.max(.000002,body.radius/AU*4);
  beginCameraTransition(body.position,yaw,pitch);
  updateInspector();
};
$('follow').onclick=()=>{cameraTransition=null;following=!following;if(following){const b=state.bodies.find(b=>b.id===selected);targetDistance=systemRoot ? systemDistance(state.bodies.find(x=>x.id===systemRoot)) : b.kind==='star'?7:Math.max(.04,b.radius/AU*120);}updateInspector();};
$('pause').onclick=()=>state&&api('control',{paused:!state.paused}).catch(e=>toast(e.message));
$('adaptive-time').onchange=e=>{adaptiveTime=e.target.checked;effectivePlaybackSpeed=null;updateAdaptiveTime();};
let speedTimer;
$('speed').oninput=e=>{
  const speed=.1*Math.pow(3650,e.target.value/100);$('speed-value').textContent=`${number(speed,1)} dias / s`;
  clearTimeout(speedTimer);speedTimer=setTimeout(()=>api('control',{speed}).catch(e=>toast(e.message)),100);
};
$('reset').onclick=async()=>{
  if(!confirm('Reiniciar o Sistema Solar? Salve antes se quiser manter suas alterações.'))return;
  try{await api('reset');galaxyTimeOffset=0;visitedSystems.clear();trails.clear();lastTrail=-Infinity;orbitStamp=-Infinity;home();toast('Sistema Solar reiniciado.');}catch(e){toast(e.message);}
};
$('remove').onclick=async()=>{
  if(!selected || !confirm(selected==='sun'?'Remover a estrela central? Os planetas manterão suas posições e velocidades, sob a gravidade dos corpos restantes.':state.bodies.some(b=>b.parent===selected)?'Remover este planeta e suas luas do cenário?':'Remover este corpo do cenário?'))return;
  const id=selected;
  try{
    const before=await api('state'),removed=before.bodies.find(b=>b.id===id);
    const after=await api('remove',{id});
    home();
    if(removed && ['planet','star'].includes(removed.kind) && removed.mass>0)startOrbitComparison(before,after,removed);
    toast('Corpo removido. A gravidade foi recalculada; as posições mudam conforme o tempo avança.');
  }catch(e){toast(e.message);}
};
$('save').onclick=async()=>{
  try{
    const snapshot=await api('state');
    snapshot.exploration={version:1,galaxy_days:galaxyDays(),systems:[...visitedSystems].filter(([id])=>id!==(snapshot.system_id||'sun')).map(([id,scenario])=>({id,scenario}))};
    const blob=new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob);
    const link=document.createElement('a');link.href=url;link.download=`orbita-dia-${Math.floor(snapshot.time)}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Cenário exportado em JSON.');
  }catch(e){toast(e.message);}
};
$('load').onclick=()=>$('file').click();
$('file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    if(file.size>10000000)throw new Error('O arquivo deve ter até 10 MB.');
    const data=JSON.parse(await file.text());
    const restored=new Map();
    if(data.exploration){if(data.exploration.version!==1||!Array.isArray(data.exploration.systems)||data.exploration.systems.length>window.ORBITA_STAR_CATALOG.planetary_systems.length+1)throw new Error('Arquivo de exploração inválido.');for(const entry of data.exploration.systems){if((entry.id!=='sun'&&!exoplanetSystem(entry.id))||restored.has(entry.id)||(entry.scenario.system_id||'sun')!==entry.id)throw new Error('Sistema salvo inválido.');const validator=new window.OrbitaLocalSimulation();validator.load(entry.scenario);restored.set(entry.id,validator.request('state'));}}
    const savedGalaxyDays=data.exploration?.galaxy_days;
    if(savedGalaxyDays!=null&&(!Number.isFinite(savedGalaxyDays)||savedGalaxyDays<0||savedGalaxyDays>1e10))throw new Error('Tempo galáctico inválido.');
    await api('load',data);galaxyTimeOffset=savedGalaxyDays==null?0:savedGalaxyDays-state.time;visitedSystems.clear();for(const [id,scenario] of restored)visitedSystems.set(id,scenario);trails.clear();lastTrail=-Infinity;orbitStamp=-Infinity;home();toast('Cenário carregado e pausado.');
  }catch(err){toast(err instanceof SyntaxError?'Arquivo JSON inválido.':err.message);}finally{e.target.value='';}
};
function interstellarName(id){return id==='sun'?'Sistema Solar':exoplanetSystem(id)?.name||id;}
const civilizationStages=['planetary','stellar','galactic'];
let recommendedCivilizationStage='',expeditionSystem='',missionListSignature='',sectorMapSignature='';
function updateCivilization(resetStage=false){
 if(!state||!labUI.civilizationOpen||civilizationMap)return;
 const net=state.interstellar,M=window.OrbitaInterstellar,metrics=M.metrics(state);
 $('civilization-summary').textContent='K global: '+(metrics.kardashev===null?'—':number(metrics.kardashev,3))+' · '+metrics.power_w.toExponential(3)+' W · '+metrics.outposts+(metrics.outposts===1?' posto':' postos');
 const origin=state.system_id||'sun';
 if(expeditionSystem!==origin){
  expeditionSystem=origin;
  const select=$('expedition-target');
  const destinations=['sun',...window.ORBITA_STAR_CATALOG.planetary_systems.map(s=>s.star_id)].filter(id=>id!==origin);
  select.replaceChildren();
  for(const id of destinations){const option=document.createElement('option');option.value=id;option.textContent=interstellarName(id);select.append(option);}
  select.value=destinations.find(id=>!net.missions.some(m=>m.target===id)&&!net.systems.some(s=>s.id===id&&s.population>=1))||destinations[0];
  $('civilization-feedback').textContent='';
 }
 const q=M.quote(state,$('expedition-target').value);
 const source=state.bodies.find(b=>b.id===q.source);
 $('civilization-origin').textContent='Origem: '+interstellarName(origin)+(source?' · '+source.name:q.source==='outpost'?' · posto orbital':'');
 $('expedition-quote').textContent=q.distance_ly>0?number(q.distance_ly,2)+' anos-luz · '+number(q.years,1)+' anos a 0,1 c · '+number(q.cost,0)+' pontos industriais':'Selecione um destino explorável.';
 $('expedition-reason').textContent=q.reason||'Pronta para lançar.';
 $('expedition-launch').disabled=!!q.reason||interstellarBusy;
 const routes=net.missions.map(m=>interstellarName(m.origin)+' → '+interstellarName(m.target)+' · '+(m.status==='outpost'?'Posto orbital estabelecido':number(Math.max(0,m.arrival-net.days)/365.25,1)+' anos até a chegada'));
 const missionKey=routes.join('|');
 if(missionListSignature!==missionKey){
  missionListSignature=missionKey;
  $('expedition-list').replaceChildren(...routes.map(text=>{const row=document.createElement('p');row.className='expedition-row';row.textContent=text;return row;}));
 }
 updateOutpost();
 const dysons=updateStrategy(metrics);
 const world=state.bodies.find(b=>b.id===labUI.target&&b.environment?.civilization);
 const projects=world?.environment.civilization.space?.projects||{};
 const count=ids=>ids.filter(id=>projects[id]===1).length;
 const planetary=count(['satellites','orbital']),stellar=count(['collectors','dyson']);
 const k=world?window.OrbitaLab.gameMetrics(world,state).kardashev:null;
 $('planetary-stage-status').textContent=world?planetary+'/2 obras'+(k>=1?' · K ≥ 1':''):'Obras locais indisponíveis';
 $('stellar-stage-status').textContent=q.source?'Origem apta a lançar':stellar+'/2 obras'+(k>=2?' · K ≥ 2':'');
 $('galactic-stage-status').textContent=metrics.kardashev>=3?'Tipo III alcançado':dysons>=3?metrics.sectors+'/12 setores integrados':dysons+'/3 postos com Dyson';
 const next=metrics.outposts>dysons||dysons>=3||net.sectors?.length?'galactic':q.source||net.missions.length||planetary===2?'stellar':'planetary';
 if(resetStage||next!==recommendedCivilizationStage){
  recommendedCivilizationStage=next;
  for(const stage of civilizationStages)$('civilization-stage-'+stage).open=stage===next;
 }
}
function updateStrategy(m){
 const M=window.OrbitaInterstellar,net=state.interstellar;
 const dysons=net.missions.filter(x=>x.status==='outpost'&&x.base.projects.dyson===1&&x.luminosity_solar>0).length;
 $('strategy-objective').textContent=m.kardashev>=3?'Tipo III alcançado · civilização galáctica':dysons<3?'Objetivo: desenvolver '+dysons+'/3 postos com Dyson':'Objetivo: integrar setores até Kardashev III';
 $('strategy-next').hidden=dysons>=3||m.outposts>0;
 $('strategy-next').textContent=net.missions.length?'Aguarde a chegada das naves para desenvolver os postos.':'Lance expedições no Tipo II para estabelecer os primeiros postos.';
 $('strategy-progress').value=Math.min(1,m.power_w/1e36);
 $('strategy-energy').textContent=number(Math.min(100,m.power_w/1e34),2)+'% de 10³⁶ W · '+number(m.sectorStars,0)+' estrelas integradas · '+m.sectors+'/12 setores completos';
 $('strategy-start').hidden=net.campaign||net.missions.length>0||!!state.system_id&&state.system_id!=='sun';
 $('strategy-start-hint').hidden=$('strategy-start').hidden;
 $('strategy-start').disabled=interstellarBusy;
 const sectors=M.sectorStatus(state);
 const signature=JSON.stringify([interstellarBusy,sectors.map(q=>[q.reason,q.origin,Math.floor(q.progress*100)])]);
 if(signature===sectorMapSignature)return dysons;
 sectorMapSignature=signature;
 $('sector-map').replaceChildren();
 for(const q of sectors){
  const button=document.createElement('button');button.className='sector-card '+(q.owned?(q.progress===1?'integrated':'expanding'):'');
  button.textContent=q.name+' · '+(q.owned?number(q.progress*100,1)+'%':number(q.years/1000,0)+' mil anos')+(!q.reason?' · Conquistar':'');
  button.title=q.reason||'Conquistar por 1.500.000 pontos industriais';button.disabled=interstellarBusy;
  button.onclick=()=>{ $('sector-detail').textContent=q.name+' · '+(q.reason||'Expansão disponível')+' · '+(q.origin?'Estaleiro: '+interstellarName(q.origin):'1 bilhão de estrelas · coleta de 50,1% da potência solar média')+'.';if(!q.reason)strategyAction('sector-conquer',{target:q.id}); };
  $('sector-map').append(button);
 }
 return dysons;
}
async function strategyAction(path,data={}){
 if(interstellarBusy)return;interstellarBusy=true;updateCivilization();
 try{await api(path,data);$('civilization-feedback').textContent=path==='campaign-start'?'Era interestelar iniciada. Escolha seu primeiro destino e lance a nave-semente.':'Frota de expansão enviada. Avance o tempo para integrar o setor e gerar energia.';}
 catch(error){$('civilization-feedback').textContent=error.message;}
 finally{interstellarBusy=false;updateCivilization();}
}
$('strategy-start').onclick=()=>strategyAction('campaign-start');
function openCivilizationMap(mode){
 civilizationMap=mode;enterGalaxy();
 if(mode==='destination')selectGalaxyStar($('expedition-target').value,true);
}
function returnToCivilization(destination){
 const button=$(civilizationMap==='destination'?'expedition-map-view':'strategy-map-view');
 if(destination)$('expedition-target').value=destination;
 leaveGalaxy(true);updateCivilization();button.focus();
}
$('expedition-map-view').onclick=()=>openCivilizationMap('destination');
$('strategy-map-view').onclick=()=>openCivilizationMap('territories');
$('galaxy-return-civilization').onclick=()=>returnToCivilization();
$('galaxy-choose-destination').onclick=()=>returnToCivilization(galaxyRenderer.selected);
let interstellarBusy=false,outpostOptionsKey='';
function updateOutpost(){
 const M=window.OrbitaInterstellar,posts=state.interstellar?.missions.filter(m=>m.status==='outpost')||[];
 $('outpost-manager').hidden=!posts.length;
 const key=posts.map(m=>m.target).join('|');
 if(key!==outpostOptionsKey){
  const previous=$('outpost-target').value;outpostOptionsKey=key;$('outpost-target').replaceChildren();
  for(const m of posts){const option=document.createElement('option');option.value=m.target;option.textContent=interstellarName(m.target);$('outpost-target').append(option);}
  $('outpost-target').value=posts.some(m=>m.target===previous)?previous:posts[0]?.target||'';
 }
 const target=$('outpost-target').value,m=M.baseFor(state,target);if(!m)return;
 $('outpost-summary').textContent=number(m.base.industry,0)+' pontos industriais · '+(m.luminosity_solar>0?(m.base.projects.industry===1?'1.000':'100'):'0')+'/ano · '+M.basePower(state,m).toExponential(3)+' W';
 for(const p of M.projectStatus(state,target)){
  $('outpost-'+p.id+'-status').textContent=p.name+' · '+number(p.progress*100,1)+'% · '+number(p.cost,0)+' pontos · '+number(p.years,0)+' anos de obra';
  $('outpost-'+p.id+'-progress').value=p.progress;
  const button=$('outpost-'+p.id+'-build');button.disabled=!!p.reason||interstellarBusy;
  button.textContent=p.reason||(Object.hasOwn(m.base.projects,p.id)?'Retomar '+p.name:'Construir '+p.name);
 }
 $('outpost-pause').disabled=!m.base.active||interstellarBusy;
 $('outpost-view').disabled=interstellarBusy;
}
$('outpost-target').onchange=updateOutpost;
async function buildOutpost(project){
 if(interstellarBusy)return;interstellarBusy=true;updateCivilization();
 try{await api('interstellar-build',{target:$('outpost-target').value,project});$('civilization-feedback').textContent=project==='pause'?'Obra pausada. A indústria continua acumulando.':'Obra iniciada. Avance o tempo para acompanhar.';}
 catch(error){$('civilization-feedback').textContent=error.message;}
 finally{interstellarBusy=false;updateCivilization();}
}
for(const id of ['industry','collectors','dyson'])$('outpost-'+id+'-build').onclick=()=>buildOutpost(id);
$('outpost-pause').onclick=()=>buildOutpost('pause');
$('outpost-view').onclick=async()=>{
 const target=$('outpost-target').value;if(!window.OrbitaInterstellar.baseFor(state,target))return;
 $('lab-dialog').close();await openPlanetarySystem(target);
 if((state.system_id||'sun')!==target)return;
 const star=state.bodies.find(b=>b.id==='sun'&&b.kind==='star');if(!star){toast('A estrela foi removida deste cenário.');return;}
 selectBody(star.id);following=true;targetDistance=Math.max(.00002,star.radius/AU*12);beginCameraTransition(star.position,.35,.4);updateInspector();
};
$('expedition-target').onchange=()=>updateCivilization();
$('expedition-launch').onclick=async()=>{
 if(interstellarBusy)return;interstellarBusy=true;updateCivilization();
 try{await api('interstellar-launch',{target:$('expedition-target').value});$('civilization-feedback').textContent='Nave-semente lançada. Avance o tempo para acompanhar a viagem.';}
 catch(error){$('civilization-feedback').textContent=error.message;}
 finally{interstellarBusy=false;updateCivilization();}
};
$('civilization-save').onclick=()=>$('save').onclick();
$('help').onclick=()=>$('help-dialog').showModal();
$('open-add').onclick=()=>{$('form-error').textContent='';const addOption=document.createElement('option');addOption.value='';addOption.textContent='Adicionar novo corpo';$('replace-select').replaceChildren(addOption);
  for(const planet of state.bodies.filter(b=>b.kind==='planet')){const option=document.createElement('option');option.value=planet.id;option.textContent=`Substituir ${planet.name}`;$('replace-select').append(option);}
  $('replace-select').value='';$('replace-field').hidden=!!systemRoot;$('replace-select').disabled=!!systemRoot;
  document.querySelectorAll('[data-preset]').forEach(b=>b.hidden=!!systemRoot&&b.dataset.preset!=='moon');
  choosePreset(systemRoot?'moon':'planet');$('add-dialog').showModal();};
document.querySelectorAll('.close-dialog').forEach(button=>button.onclick=()=>button.closest('dialog').close());
document.querySelectorAll('dialog').forEach(dialog=>dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}}));
const presets={planet:{name:'Novo planeta',mass:1,radius:6371,color:'#b9a2ff',a:2.5,e:.05,inclination:0,phase:45},moon:{name:'Nova lua',mass:.001,radius:1000,color:'#c6cbd4',a:384400,e:.01,inclination:5,phase:90},comet:{name:'Novo cometa',mass:1e-10,radius:5,color:'#a0e9ee',a:12,e:.85,inclination:35,phase:12},asteroid:{name:'Novo asteroide',mass:.0001,radius:200,color:'#afa59d',a:2.8,e:.18,inclination:8,phase:120}};
Object.assign(presets,{
  neutron_star:{name:'Estrela de nêutrons',mass:466000,radius:12,color:'#c3eaff',a:15,e:.05,inclination:0,phase:45},
  black_hole:{name:'Buraco negro',mass:1665000,radius:14.8,color:'#ffac66',a:30,e:.05,inclination:0,phase:45},
  pulsar:{name:'Novo pulsar',mass:466000,radius:12,color:'#8bcfff',a:20,e:.05,inclination:15,phase:45},
  magnetar:{name:'Novo magnetar',mass:600000,radius:12,color:'#db9aff',a:25,e:.05,inclination:10,phase:45}
});
// Friendly controls and exact elements share the existing creation payload.
function orbitPreviewPoint(e,phase){
  const mean=phase*Math.PI/180;
  // Bisection remains stable for nearly parabolic ellipses.
  let lo=0,hi=2*Math.PI;
  for(let n=0;n<48;n++){const mid=(lo+hi)/2;if(mid-e*Math.sin(mid)<mean)lo=mid;else hi=mid;}
  const E=(lo+hi)/2;
  return {x:180+82*Math.cos(E),y:100-82*Math.sqrt(1-e*e)*Math.sin(E)};
}
function updateFriendlyOrbit(){
  const form=$('add-form'),moon=form.elements.kind.value==='moon';
  const a=Number(form.elements.a.value),e=Number(form.elements.e.value),tilt=Number(form.elements.inclination.value),phase=Number(form.elements.phase.value);
  for(const [id,key] of [['orbit-size','a'],['orbit-shape','e'],['orbit-tilt','inclination'],['orbit-start','phase']])$(id).value=form.elements[key].value;
  $('orbit-size').min=form.elements.a.min;$('orbit-size').max=form.elements.a.max;
  $('orbit-size-unit').textContent=moon?'em km do planeta':'em distâncias Terra–Sol';
  $('orbit-shortcuts').hidden=moon;
  const valid=Number.isFinite(a)&&a>0&&Number.isFinite(e)&&e>=0&&e<1&&Number.isFinite(tilt)&&Number.isFinite(phase)&&phase>=0&&phase<=360;
  if(!valid){$('orbit-size-hint').textContent='Informe valores válidos para atualizar a prévia.';return;}
  const references=[{a:.387,name:'Mercúrio'},{a:.723,name:'Vênus'},{a:1,name:'Terra'},{a:1.524,name:'Marte'},{a:5.203,name:'Júpiter'},{a:9.537,name:'Saturno'},{a:19.19,name:'Urano'},{a:30.07,name:'Netuno'}];
  let reference='';
  if(!moon){
    const near=references.find(r=>Math.abs(a-r.a)/r.a<.08);
    const next=references.findIndex(r=>r.a>a);
    reference=near?`Tamanho parecido com a órbita de ${near.name}.`:next===0?'Menor que a órbita de Mercúrio.':next===-1?'Maior que a órbita de Netuno.':`Entre os tamanhos das órbitas de ${references[next-1].name} e ${references[next].name}.`;
  }
  $('orbit-size-hint').textContent=moon?'Medida entre os centros. O caminho precisa ficar fora da superfície do planeta.':`${number(a,3)} vezes a distância média Terra–Sol. ${reference}`;
  $('orbit-shape-value').textContent=e<.02?'Quase circular':e<.25?'Pouco alongada':e<.7?'Alongada':'Muito alongada';
  $('orbit-shape').setAttribute('aria-valuetext',$('orbit-shape-value').textContent);
  $('orbit-tilt-value').textContent=`${number(tilt,1)}° · ${tilt<1?'Alinhada':tilt>90?'Sentido inverso':tilt===90?'Perpendicular':'Inclinada'}`;
  $('orbit-tilt').setAttribute('aria-valuetext',$('orbit-tilt-value').textContent);
  $('orbit-start-value').textContent=`${number(phase/360*100,1)}% da volta em tempo`;
  $('orbit-start').setAttribute('aria-valuetext',$('orbit-start-value').textContent);
  const point=orbitPreviewPoint(e,phase);
  $('orbit-preview-path').setAttribute('ry',82*Math.sqrt(1-e*e));
  $('orbit-preview-center').setAttribute('cx',180+82*e);
  $('orbit-preview-center').style.fill=moon?'#c5b6ff':'#ffdc8a';
  $('orbit-preview-body').setAttribute('cx',point.x);$('orbit-preview-body').setAttribute('cy',point.y);
  $('orbit-preview-body').style.fill=form.elements.color.value;
  $('orbit-preview').setAttribute('aria-label',`Órbita ${$('orbit-shape-value').textContent.toLowerCase()}. Clique para escolher a posição inicial; o controle abaixo também permite ajustar.`);
  const unit=moon?'km':'distâncias Terra–Sol';
  $('orbit-distance-summary').textContent=`Mais perto: ${number(a*(1-e),moon?0:3)} · Mais longe: ${number(a*(1+e),moon?0:3)} ${unit}`;
  const angle=tilt*Math.PI/180,dx=80*Math.cos(angle),dy=26*Math.sin(angle);
  $('orbit-tilt-line').setAttribute('d',`M${150-dx} ${36+dy}L${150+dx} ${36-dy}`);
}
for(const [id,key] of [['orbit-size','a'],['orbit-shape','e'],['orbit-tilt','inclination'],['orbit-start','phase']]){
  $(id).oninput=()=>{const source=$(id),target=$('add-form').elements[key];target.value=source.value;updateFriendlyOrbit();};
}
$('add-form').addEventListener('input',event=>{if(['a','e','inclination','phase','node','arg','color'].includes(event.target.name))updateFriendlyOrbit();});
$('orbit-preview').onclick=event=>{
  const form=$('add-form'),e=Number(form.elements.e.value);
  if(!Number.isFinite(e)||e<0||e>=1)return;
  const svg=$('orbit-preview'),point=svg.createSVGPoint();point.x=event.clientX;point.y=event.clientY;
  const matrix=svg.getScreenCTM();if(!matrix)return;
  const local=point.matrixTransform(matrix.inverse());
  // Choose the closest point on the displayed ellipse, then convert E to mean anomaly.
  let best=Infinity,phase=0;
  for(let i=0;i<1440;i++){
    const E=i/1440*2*Math.PI,x=180+82*Math.cos(E),y=100-82*Math.sqrt(1-e*e)*Math.sin(E),distance=(x-local.x)**2+(y-local.y)**2;
    if(distance<best){best=distance;phase=(E-e*Math.sin(E))*180/Math.PI;}
  }
  form.elements.phase.value=phase;updateFriendlyOrbit();
};
const orbitTemplates={earth:{a:1,e:.0167,inclination:0},mars:{a:1.524,e:.0934,inclination:1.85},comet:{a:12,e:.85,inclination:35}};
document.querySelectorAll('[data-orbit-template]').forEach(button=>button.onclick=()=>{
  const form=$('add-form');for(const [key,value] of Object.entries(orbitTemplates[button.dataset.orbitTemplate]))form.elements[key].value=value;
  form.elements.phase.value=45;form.elements.node.value=0;form.elements.arg.value=0;updateFriendlyOrbit();
});
// Reveal invalid exact inputs before the browser tries to focus them.
$('add-form').addEventListener('invalid',event=>{if($('orbit-advanced').contains(event.target))$('orbit-advanced').open=true;},true);
function updateReplacement(){
  const form=$('add-form'),replacing=!!$('replace-select').value;
  $('orbit-advanced').hidden=replacing;
  $('simple-orbit-fields').hidden=replacing||form.elements.mode.value==='cartesian';
  $('simple-orbit-fields').querySelectorAll('input,button').forEach(i=>i.disabled=replacing||form.elements.mode.value==='cartesian');
  if(!replacing&&form.elements.mode.value==='cartesian')$('orbit-advanced').open=true;
  $('initial-fields').hidden=replacing;$('creation-mode').disabled=replacing;
  $('orbital-fields').hidden=replacing||form.elements.mode.value==='cartesian';
  $('cartesian-fields').hidden=replacing||form.elements.mode.value!=='cartesian';
  for(const id of ['orbital-fields','cartesian-fields'])$(id).querySelectorAll('input').forEach(i=>i.disabled=replacing||$(id).hidden);
  form.querySelector('[type=submit]').textContent=replacing?'Substituir e simular':'＋ Criar e simular';
  updateFriendlyOrbit();
}
$('replace-select').onchange=()=>{
  if($('replace-select').value&&$('add-form').elements.kind.value==='moon')choosePreset('planet');
  updateReplacement();
};
function moonDefaults(planet) {
  if(!planet)return;
  const form=$('add-form');
  form.elements.a.value=planet.name==='Terra'?384400:Math.max(20000,planet.radius*12);
  form.elements.name.value=`Nova lua de ${planet.name}`;
}
function choosePreset(kind) {
  if(kind==='moon')$('replace-select').value='';
  const form=$('add-form'),moon=kind==='moon',hasSun=state.bodies.some(b=>b.id==='sun');
  form.elements.node.value=0;form.elements.arg.value=0;
  $('famous-field').hidden=kind!=='comet';$('famous-comet').disabled=kind!=='comet'||!hasSun;$('famous-comet').value='';
  form.elements.kind.value=kind;
  for(const [key,value] of Object.entries(presets[kind]))form.elements[key].value=value;
  document.querySelectorAll('[data-preset]').forEach(b=>b.classList.toggle('active',b.dataset.preset===kind));
  $('parent-field').hidden=!moon;$('parent-select').disabled=!moon;
  $('parent-select').replaceChildren();
  for(const planet of state.bodies.filter(b=>b.kind==='planet'&&b.mass>0)){
    const option=document.createElement('option');option.value=planet.id;option.textContent=planet.name;$('parent-select').append(option);
  }
  if(moon){
    const planet=state.bodies.find(b=>b.id===systemRoot&&b.kind==='planet'&&b.mass>0)||state.bodies.find(b=>b.name==='Terra'&&b.kind==='planet'&&b.mass>0)||state.bodies.find(b=>b.kind==='planet'&&b.mass>0);
    if(planet){$('parent-select').value=planet.id;moonDefaults(planet);}
  }
  $('orbit-unit').textContent=moon?'km do planeta':'UA';
  form.elements.a.min=moon?'1':'.05';form.elements.a.max=moon?'149597870700':'1000';
  $('orbital-option').disabled=!moon&&!hasSun;
  $('orbital-option').textContent=moon?'Órbita ao redor do planeta':'Órbita ao redor do Sol';
  $('cartesian-option').textContent=moon?'Posição e velocidade · relativas ao planeta':hasSun?'Posição e velocidade · relativas ao Sol':'Posição e velocidade · relativas à origem';
  $('orbit-hint').textContent=moon?'Distância entre os centros em km. A órbita deve ficar fora da superfície do planeta. A gravidade dos outros corpos pode alterar a estabilidade.':'O tamanho define a escala da órbita; o formato define quanto a distância varia durante a volta. A prévia é ilustrativa: a gravidade dos outros corpos pode mudar o caminho.';
  $('cartesian-hint').textContent=moon?'Posição XYZ em km e velocidade em km/s, relativas ao planeta escolhido.':hasSun?'Coordenadas heliocêntricas em UA, no plano da eclíptica. O eixo Z aponta para fora do plano.':'Sem Sol: posição em UA e velocidade em km/s relativas à origem inercial do cenário.';
  document.querySelectorAll('.position-unit').forEach(unit=>unit.textContent=moon?'km':'UA');
  if(moon){form.elements.x.value=form.elements.a.value;form.elements.y.value=0;form.elements.z.value=0;const planet=state.bodies.find(b=>b.id===$('parent-select').value);form.elements.vx.value=0;form.elements.vy.value=planet?Math.sqrt(G*planet.mass/(Number(form.elements.a.value)/AU))*AU/86400:1;form.elements.vz.value=0;}
  else{form.elements.x.value=2.5;form.elements.y.value=0;form.elements.z.value=0;form.elements.vx.value=0;form.elements.vy.value=19;form.elements.vz.value=0;}
  form.elements.mode.value=!moon&&!hasSun?'cartesian':'orbital';
  $('orbit-advanced').open=form.elements.mode.value==='cartesian';
  updateReplacement();
}
$('parent-select').onchange=()=>{
  const planet=state.bodies.find(b=>b.id===$('parent-select').value);moonDefaults(planet);
  if(planet){const form=$('add-form');form.elements.x.value=form.elements.a.value;form.elements.vy.value=Math.sqrt(G*planet.mass/(Number(form.elements.a.value)/AU))*AU/86400;}
  updateFriendlyOrbit();
};
document.querySelectorAll('[data-preset]').forEach(button=>button.onclick=()=>choosePreset(button.dataset.preset));
for(const comet of window.ORBITA_COMETS || []){
  const option=document.createElement('option');option.value=comet.id;option.textContent=comet.name;$('famous-comet').append(option);
}
$('famous-comet').onchange=()=>{
  const comet=(window.ORBITA_COMETS||[]).find(c=>c.id===$('famous-comet').value);
  if(!comet||!state.bodies.some(b=>b.id==='sun'))return;
  const form=$('add-form');
  for(const key of ['name','mass','radius','color','a','e','inclination','node','arg'])form.elements[key].value=comet[key];
  const n=Math.sqrt(G/comet.a**3);
  form.elements.phase.value=((comet.phase+n*state.time*180/Math.PI)%360+360)%360;
  form.elements.mode.value='orbital';$('creation-mode').onchange({target:{value:'orbital'}});
};
$('creation-mode').onchange=e=>{
  const cartesian=e.target.value==='cartesian';$('orbital-fields').hidden=cartesian;$('cartesian-fields').hidden=!cartesian;
  $('orbital-fields').querySelectorAll('input').forEach(i=>i.disabled=cartesian);
  $('cartesian-fields').querySelectorAll('input').forEach(i=>i.disabled=!cartesian);
  updateReplacement();
};
$('add-form').onsubmit=async e=>{
  e.preventDefault();const form=e.target,data=Object.fromEntries(new FormData(form));
  if(!data.replace&&data.kind==='moon' && data.mode!=='cartesian')data.a=Number(data.a)/AU;
  if(data.mode==='cartesian'){data.position=['x','y','z'].map(k=>Number(data[k])/(data.kind==='moon'?AU:1));data.velocity=['vx','vy','vz'].map(k=>Number(data[k]));}
  const button=form.querySelector('[type=submit]');button.disabled=true;$('form-error').textContent='';
  try{const before=new Set(state.bodies.map(b=>b.id));const next=await api('add',data);const added=data.replace?next.bodies.find(b=>b.id===data.replace):next.bodies.find(b=>!before.has(b.id));trails.clear();orbitStamp=-Infinity;$('add-dialog').close();if(added){if(added.parent)enterSystem(added.parent);selectBody(added.id);}toast(data.replace?'Planeta substituído. A gravidade foi recalculada.':'Corpo adicionado. A gravidade já está agindo.');}
  catch(err){$('form-error').textContent=err.message;}finally{button.disabled=false;}
};
window.addEventListener('keydown',e=>{
  if(viewMode==='galaxy'&&civilizationMap&&e.key==='Escape'){e.preventDefault();returnToCivilization();return;}
  if(viewMode==='galaxy'){if(['INPUT','SELECT','TEXTAREA','BUTTON'].includes(document.activeElement.tagName))return;if(e.code==='Space'){e.preventDefault();$('galaxy-pause').click();}if(e.key.toLowerCase()==='h')galaxyRenderer.overview();if(e.key==='+'||e.key==='=')galaxyRenderer.zoom(.8);if(e.key==='-')galaxyRenderer.zoom(1.25);return;}
  if(e.key==='Escape'&&$('lab-dialog').open){$('lab-dialog').close();return;}
  if(document.querySelector('dialog[open]') || ['INPUT','SELECT','TEXTAREA','BUTTON'].includes(document.activeElement.tagName))return;
  if(e.code==='Space'){e.preventDefault();$('pause').click();}
  if(e.key.toLowerCase()==='h')home();
  if(e.key==='+'||e.key==='=')zoom(.8);if(e.key==='-')zoom(1.25);
});
poll();
