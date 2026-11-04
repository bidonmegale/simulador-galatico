/* Educational 0D surface and giant-atmosphere models. Physical estimates plus a separate fictional civilization game. */
(() => {
 const YEAR_DAYS=365.25,MSUN=1.98847e30,AU=149597870700,SIGMA=5.670374419e-8,G=6.67430e-11;
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const clone=x=>JSON.parse(JSON.stringify(x));
 function finite(v,label,min,max){const n=Number(v);if(v===null||v===''||typeof v==='boolean'||!Number.isFinite(n)||n<min||n>max)throw new Error(`${label}: informe um valor entre ${min} e ${max}.`);return n;}
 const SPACE_PROJECTS=[
  {id:'satellites',name:'Rede de satélites',k:.7,cost:100,years:30,power:1e12,requires:null,description:'Comunicação e primeiros painéis solares. Abre a indústria orbital.'},
  {id:'orbital',name:'Usinas orbitais',k:.95,cost:10000,years:500,power:1e17,requires:'satellites',description:'Frotas de painéis e estações de montagem em órbita do planeta.'},
  {id:'collectors',name:'Coletores estelares',k:1.05,cost:100000,years:5000,fraction:.001,requires:'orbital',description:'Indústria junto à estrela: coleta até 0,1% de sua luminosidade.'},
  {id:'dyson',name:'Enxame de Dyson',k:1.5,cost:1000000,years:50000,fraction:.5,requires:'collectors',description:'Amplia os coletores para até 50% da luminosidade estelar. Energia usada no espaço.'}
 ];
 function spacePower(body,state){
  const c=body.environment.civilization;if(!Object.keys(c.space.projects).length)return 0;const star=state.bodies.find(b=>b.id==='sun'&&b.kind==='star');
  if(!star||c.population<1)return 0;
  const health=c.space.health,luminosity=(star.luminosity_solar??1)*3.828e26;
  const claim=x=>SPACE_PROJECTS.reduce((sum,p)=>sum+(p.fraction||0)*(x?.projects?.[p.id]||0),0);
  const total=state.bodies.reduce((sum,b)=>sum+claim(b.environment?.civilization?.space),0);
  return health*SPACE_PROJECTS.reduce((sum,p)=>sum+(c.space.projects[p.id]||0)*(p.fraction?luminosity*p.fraction*Math.min(1,.6/Math.max(total,1e-12)):p.power*Math.min(10,Math.max(0,flux(body,state))/1361)),0);
 }
 function spaceStatus(body,state){
  const c=gameEnsure(body),m=gameMetrics(body,state),star=state.bodies.some(b=>b.id==='sun'&&b.kind==='star');
  return SPACE_PROJECTS.map(p=>{
   const progress=c.space.projects[p.id]||0;
   const reason=progress>=1?'Concluído':c.space.active===p.id?'Em construção':c.space.active?'Outra obra em andamento':!star?'Requer estrela':c.population<1000000?'Requer 1 milhão de habitantes':m.support<=.5?'Requer população sustentada':p.requires&&(c.space.projects[p.requires]||0)<1?'Conclua '+SPACE_PROJECTS.find(x=>x.id===p.requires).name:(m.kardashev??-Infinity)<p.k?'Requer Kardashev '+p.k:!Object.hasOwn(c.space.projects,p.id)&&c.space.industry<p.cost?'Capacidade industrial insuficiente':'';
   return {...p,progress,reason,available:!reason};
  });
 }
 function advanceSpace(body,state,dt,m){
  const c=gameEnsure(body),space=c.space,supported=c.population>=1000000&&m.support>.5&&state.bodies.some(b=>b.id==='sun'&&b.kind==='star');
  if(supported){
   const workforce=Math.min(1, c.population/8e9)*(1-c.infrastructure_damage);
   space.industry=Math.min(2000000,space.industry+dt*workforce*Math.pow(10,Math.max(0,c.technology-4)));
   space.health=1-(1-space.health)*Math.exp(-dt*workforce/500);
   const project=SPACE_PROJECTS.find(p=>p.id===space.active);
   if(project){space.projects[project.id]=Math.min(1,(space.projects[project.id]||0)+dt*workforce/project.years);if(space.projects[project.id]>=1)space.active=null;}
  }else space.health*=Math.exp(-dt/1000);
 }
 function giant(b){
  if(!b||b.kind!=='planet'||b.mass<=0||b.radius<=0)return false;
  if(b.exoplanet_class==='gas'||b.environment?.model==='giant'||window.ORBITA_LAB_PROFILES?.[b.name]?.model==='giant')return true;
  const density=b.mass*MSUN/(4/3*Math.PI*(b.radius*1000)**3);
  return b.radius>=15000&&b.mass*MSUN>=10*5.972e24&&density>=100&&density<=3000;
 }
 function supported(b){
  if(!b||!['planet','moon'].includes(b.kind)||b.mass<=0||b.radius_unknown)return false;
  if(giant(b))return true;
  if(b.kind==='moon'||['Terra','Marte','Mercúrio','Vênus'].includes(b.name))return true;
  const density=b.mass*MSUN/(4/3*Math.PI*(b.radius*1000)**3);
  return b.mass*MSUN<20*5.972e24&&density>=1200&&density<=20000;
 }
 function flux(body,state){if(state.flux_overrides&&Number.isFinite(state.flux_overrides[body.id]))return state.flux_overrides[body.id];const sun=state.bodies.find(b=>b.id==='sun');if(!sun||sun.id===body.id)return 0;const r=Math.hypot(...body.position.map((v,k)=>v-sun.position[k]))*AU;return r>0?(sun.luminosity_solar??1)*3.828e26/(4*Math.PI*r*r):0;}
 function ensure(body,state){
  if(!supported(body))return null;
  if(body.environment){const fresh=!body.environment.civilization;const c=gameEnsure(body);if(fresh)c.years=state.time/YEAR_DAYS;return body.environment;}
  let profile=window.ORBITA_LAB_PROFILES?.[body.name]||{temperature_k:Math.max(3,(flux(body,state)*.7/(4*SIGMA))**.25),dry_pressure_bar:0,greenhouse_k:0,albedo:.3,water_liters:0};
  if(giant(body)&&profile.model!=='giant'){
   profile=clone(window.ORBITA_LAB_PROFILES['Júpiter']);profile.family='Gigante personalizado';
   profile.temperature_k=(2.725**4+(.5+.75*profile.optical_depth)*(flux(body,state)*(1-profile.albedo)/4+profile.internal_flux_w_m2)/SIGMA)**.25;
  }
  body.environment={version:1,...clone(profile),added_water_liters:0,base_water_liters:profile.water_liters,base_mass_kg:body.mass*MSUN,history:[],experiments:[],craters:[]};
  gameEnsure(body).years=state.time/YEAR_DAYS;record(body,state,true);return body.environment;
 }
 function analyseGiant(body,state){
  const e=body.environment,T=e.temperature_k,area=4*Math.PI*(body.radius*1000)**2,g=G*body.mass*MSUN/(body.radius*1000)**2;
  const irradiance=flux(body,state),factor=.5+.75*e.optical_depth;
  const target=(2.725**4+factor*(irradiance*(1-e.albedo)/4+e.internal_flux_w_m2)/SIGMA)**.25;
  const gasConstant=8314.462618/e.molecular_mass,cp=gasConstant*3.5,pressure=e.probe_pressure_bar,probeT=T*pressure**(2/7);
  const capacityArea=1e5/g*cp,tau=clamp(capacityArea*factor/(SIGMA*(T+target)*(T*T+target*target))/86400,.1,1e6);
  return {supported:true,model:'giant',temperature_k:T,temperature_c:T-273.15,equilibrium_k:target,pressure_bar:pressure,probe_temperature_k:probeT,
   density_kg_m3:pressure*1e5/(gasConstant*probeT),scale_height_km:gasConstant*probeT/g/1000,gravity:g,flux:irradiance,internal_flux_w_m2:e.internal_flux_w_m2,
   capacity_j_k:capacityArea*area,tau_days:tau,water_liters:0,liquid_liters:0,ice_liters:0,vapor_liters:0,coverage:0,ice_coverage:0,added_layer_m:0,
   phase:e.family,status:'Atmosfera sem superfície sólida',outside:T>2000||probeT>2000};
 }
 function analyse(body,state){
  if(!supported(body))return {supported:false,reason:body?.kind==='star'?'Estrelas são plasma: este laboratório de superfície não modela sua estrutura nem intervenções.':'Sem superfície sólida conhecida neste modelo. O laboratório atende corpos rochosos, gelados e gigantes com massa e raio disponíveis.'};
  const e=body.environment;if(!e)return {supported:true,pending:true};
  if(e.model==='giant')return analyseGiant(body,state);
  const area=4*Math.PI*(body.radius*1000)**2,g=G*body.mass*MSUN/(body.radius*1000)**2,T=e.temperature_k;
  const irradiance=flux(body,state),teq=(2.725**4+irradiance*(1-e.albedo)/(4*SIGMA))**.25;
  // Water vapor amplifies an already hot atmosphere; cold, dry worlds gain little.
  const pressureFactor=1-Math.exp(-e.dry_pressure_bar/.1),steamFeedback=1+.18*clamp((T-310)/100,0,1)*Math.min(1,e.water_liters/(area*10000)),target=teq*(1+e.greenhouse_k/255*pressureFactor)*steamFeedback*(1-.18*(e.impact_dust||0));
  let saturation=611.657*Math.exp(clamp(((T<273.16?2.834e6:2.5e6)/461.5)*(1/273.16-1/T),-100,100));
  const vapor=T>=647.096?e.water_liters:Math.min(e.water_liters,saturation*area/Math.max(g,1e-9));
  const condensed=Math.max(0,e.water_liters-vapor),ice=T<273.16?condensed:0,liquid=T>=273.16&&T<647.096?condensed:0;
  const pressure=e.dry_pressure_bar+vapor*g/area/1e5,coverage=clamp(liquid/1000/(area*3800),0,1),iceCoverage=clamp(ice/1000/(area*3800),0,1);
  const capacityArea=1e7+e.dry_pressure_bar*1e5/Math.max(g,1e-9)*1000+Math.min(50,e.water_liters/1000/area)*1000*(T<273.16?2100:4184);
  const tau=clamp(capacityArea/(SIGMA*(Math.max(T,30)+Math.max(target,3))*(Math.max(T,30)**2+Math.max(target,3)**2))/86400,.1,1e6);
  const outside=T>2000||pressure>200||e.added_water_liters>e.base_mass_kg*.010001;
  let status=outside?'Fora da faixa do modelo':T<273.16?'Frio para água líquida':T>=647.096?'Quente demais para água líquida':!e.water_liters?'Sem água superficial no modelo':liquid>0&&pressure>=.00611657?'Água líquida possível':'Água líquida não sustentada';
  const phase=!e.water_liters?'Sem reservatório':T>=647.096?(pressure>=220.64?'Supercrítico / fora do modelo':'Vapor quente'):ice>0?'Gelo + vapor':liquid>0?'Líquido + vapor':'Vapor';
  return {supported:true,temperature_k:T,temperature_c:T-273.15,equilibrium_k:target,pressure_bar:pressure,water_liters:e.water_liters,liquid_liters:liquid,ice_liters:ice,vapor_liters:vapor,coverage,ice_coverage:iceCoverage,phase,status,outside,gravity:g,flux:irradiance,capacity_j_k:capacityArea*area,tau_days:tau,added_layer_m:e.added_water_liters/1000/area};
 }
 function record(body,state,force=false){
  const e=body.environment;if(!e)return;const last=e.history.at(-1);
  if(!force&&last&&state.time-last.time<.25)return;
  const m=analyse(body,state),sample={time:state.time,temperature_k:e.temperature_k,water_liters:e.water_liters,pressure_bar:m.pressure_bar,game_years:e.civilization?.years??state.time/YEAR_DAYS};
  if(last&&Object.keys(sample).every(key=>last[key]===sample[key]))return;
  e.history.push(sample);e.history=e.history.slice(-180);
 }
 function relaxTemperature(body,state,days){
  const e=body.environment,settle=Math.exp(-days/(365.25*(1+19*(e.civilization?.ecological_stress||0))));e.impact_dust=(e.impact_dust||0)*settle;
  const m=analyse(body,state);e.temperature_k=clamp(m.equilibrium_k+(m.temperature_k-m.equilibrium_k)*Math.exp(-days/m.tau_days),2.725,1e7);

 }
 function visualSnapshot(body){const e=body.environment;return {radius:body.radius,mass:body.mass,environment:clone({...e,history:[],experiments:[],civilization:{...e.civilization,history:[]}})};}
 function advance(state,days){for(const body of state.bodies){if(!supported(body))continue;
  ensure(body,{...state,time:Math.max(0,state.time-days)});
  gameEnsure(body).years=Math.max(0,state.time-days)/YEAR_DAYS;
  relaxTemperature(body,state,days);gameAdvance(body,state,days/YEAR_DAYS);record(body,state);
 }}
 function before(body,state,visual=false){
  const m=analyse(body,state),c=gameEnsure(body),game=gameMetrics(body,state);
  return {temperature_k:m.temperature_k,water_liters:m.water_liters,pressure_bar:m.pressure_bar,population:c.population,biosphere:c.biosphere,microbial_life:c.microbial_life,technology:c.technology,habitability:game.habitability,chance:game.chance,ecological_stress:c.ecological_stress,infrastructure_damage:c.infrastructure_damage,game_years:c.years,impact_dust:body.environment.impact_dust||0,...(visual?{visual:visualSnapshot(body)}:{})};
 }
 function log(body,state,type,description,prior,extra={}){body.environment.experiments.push({id:`lab-${Date.now()}-${Math.random().toString(36).slice(2)}`,type,time:state.time,description,before:prior,after:before(body,state),...extra});body.environment.experiments=body.environment.experiments.slice(-24);recordGame(body,state,true);record(body,state,true);}
 function promote(body,state){if(body.catalog){if(state.bodies.filter(b=>!b.catalog).length>=60)throw new Error('Limite de 60 corpos dinâmicos atingido.');body.rotation_period_days=rotationProfile(body).period;delete body.catalog;delete body.kepler;}}
 const rotations={'Terra':[.99727,23.44],'Lua':[27.32,1.54],'Mercúrio':[58.65,.03],'Vênus':[243.02,177.36],'Marte':[1.02596,25.19],'Júpiter':[.41354,3.13],'Saturno':[.444,26.73],'Urano':[.718,97.77],'Netuno':[.671,28.32]};
 function rotationProfile(body){
  if(body.kind==='star')return {period:25.05,tilt:7.25};
  const known=rotations[body.name];
  if(known)return {period:known[0],tilt:known[1]};
  return body.kind==='moon'?{period:body.rotation_period_days||body.kepler?.period||27,tilt:0}:{period:1,tilt:15};
 }
 function surfaceNormal(body,latitude,longitude,time){
  const rotation=rotationProfile(body),period=rotation.period,tiltDegrees=rotation.tilt,lat=latitude*Math.PI/180,lon=longitude*Math.PI/180+time/period*2*Math.PI,tilt=tiltDegrees*Math.PI/180;
  const x=Math.cos(lat)*Math.cos(lon),y=Math.cos(lat)*Math.sin(lon),z=Math.sin(lat);
  return [x,Math.cos(tilt)*y-Math.sin(tilt)*z,Math.sin(tilt)*y+Math.cos(tilt)*z];
 }
 function radialFlightDays(body,distance,contact,speed){
  const mu=G*body.mass*MSUN/1e9,dr=(distance-contact)/256;let seconds=0;
  for(let i=0;i<256;i++){const r=contact+(i+.5)*dr;seconds+=dr/Math.sqrt(speed*speed+2*mu*(1/r-1/distance));}return seconds/86400;
 }
 function meteorLaunchDistance(body,state,radius){
  let distance=Math.max(body.radius*6,200000,body.radius+radius+10000);
  const parent=body.kind==='moon'&&state.bodies.find(b=>b.id===body.parent&&b.mass>0);
  if(parent){
   // A 200,000 km launch can lie far outside a moon's gravitational neighborhood.
   // Keep the local experiment nearby so the parent does not steal the projectile.
   const separation=Math.hypot(...body.position.map((v,k)=>v-parent.position[k]))*(AU/1000);
   const hill=separation*Math.cbrt(body.mass/(3*parent.mass));
   distance=Math.max((body.radius+radius)*1.5,Math.min(distance,hill*.2));
  }
  return distance;
 }
 function apply(state,data,advanceYears){
  const body=state.bodies.find(b=>b.id===data.target);if(!body)throw new Error('Corpo não encontrado.');
  const e=ensure(body,state);if(!e)throw new Error('Este corpo está fora do laboratório de superfície da V1.');
  const prior=before(body,state,true),metrics=analyse(body,state);
  if(data.action==='game_evolve'){
   const years=finite(data.years,'Anos do sistema',1,1000000);
   if(typeof advanceYears!=='function')throw new Error('O avanço global requer o motor orbital.');
   advanceYears(years);
   const current=state.bodies.find(b=>b.id===data.target);
   if(current&&supported(current))log(current,state,'game_evolve','Todo o sistema avançou '+years+' anos: calendário, órbitas aproximadas, clima e civilizações. Um ano equivale a 365,25 dias.',prior);
   return current;
  }
  if(['game_settings','game_colonize','space_project'].includes(data.action)){const description=gameAction(body,state,data);log(body,state,data.action,description,prior);return body;}
  if(e.model==='giant'&&['water','atmosphere'].includes(data.action))throw new Error('Use os controles de atmosfera gigante; não há superfície para depositar água.');
  if(data.action==='thermal_pulse'){
   const delta=finite(data.delta_k,'Variação térmica',-500,500),next=e.temperature_k+delta;
   if(next<2.725||next>2000)throw new Error('O pulso deve manter a temperatura entre 2,725 e 2000 K.');
   e.temperature_k=next;
   log(body,state,'thermal_pulse',`Pulso térmico de ${delta} K. Energia ${ (delta*metrics.capacity_j_k).toExponential(3)} J; o equilíbrio permanece o mesmo. Avance o tempo para observar a recuperação.`,prior,{thermal_energy_j:delta*metrics.capacity_j_k});
  }else if(data.action==='seed_life'){
   if(e.model==='giant')throw new Error('A semeadura requer uma superfície rochosa ou gelada.');
   const amount=finite(data.amount,'Inóculo microbiano',.001,1),c=gameEnsure(body);
   c.microbial_life=clamp(c.microbial_life+amount,0,1);
   log(body,state,'seed_life','Vida microbiana introduzida pelas regras do jogo. A sobrevivência depende do ambiente; não cria população, oxigênio ou vida complexa instantaneamente.',prior);
  }else if(data.action==='giant_atmosphere'){
   if(e.model!=='giant')throw new Error('Este experimento requer uma atmosfera gigante.');
   const internal=finite(data.internal_flux_w_m2,'Fluxo interno',0,1000),optical=finite(data.optical_depth,'Profundidade óptica',0,100),pressure=finite(data.probe_pressure_bar,'Pressão da camada',1,100),albedo=finite(data.albedo,'Albedo',0,.95);
   Object.assign(e,{internal_flux_w_m2:internal,optical_depth:optical,probe_pressure_bar:pressure,albedo});
   log(body,state,'giant_atmosphere','Atmosfera gigante ajustada. A pressão seleciona a camada; o equilíbrio térmico evolui com o tempo.',prior);
  }else if(data.action==='water'){
   const amount=finite(data.liters,'Água em litros',1,1e30),temperature=finite(data.water_temperature_c??20,'Temperatura da água em °C',.01,99)+273.15;
   if(e.added_water_liters+amount>e.base_mass_kg*.01)throw new Error('A água adicionada excederia 1% da massa inicial do corpo. Essa transformação está fora do modelo de superfície.');
   promote(body,state);const heat=amount*4184;
   e.temperature_k+=(temperature-e.temperature_k)*heat/(metrics.capacity_j_k+heat);e.water_liters+=amount;e.added_water_liters+=amount;
   body.mass+=amount/MSUN;body.radius=Math.cbrt(body.radius**3+3*amount/(4*Math.PI*1e12));
   log(body,state,'water',`Água depositada suavemente: ${amount.toExponential(3)} litros.`,prior);
  }else if(data.action==='atmosphere'){
   const pressure=finite(data.pressure_bar,'Pressão seca em bar',0,200),greenhouse=finite(data.greenhouse_k,'Aquecimento atmosférico de referência',0,2000),albedo=finite(data.albedo,'Albedo',0,.95);
   promote(body,state);Object.assign(e,{dry_pressure_bar:pressure,greenhouse_k:greenhouse,albedo});
   log(body,state,'atmosphere','Parâmetros de atmosfera e reflexão alterados; o novo equilíbrio é atingido gradualmente.',prior);
  }else if(data.action==='meteor'){
   const composition=projectileComposition(data.composition),comet=data.projectile_type==='comet';
   const diameter=finite(data.diameter_km,'Diâmetro em km',.001,2000),density=finite(data.density,'Densidade em kg/m³',100,20000),speed=finite(data.speed_kms,'Velocidade de lançamento em km/s',.1,200),radius=diameter/2,mass=4/3*Math.PI*(radius*1000)**3*density;
   if(mass>body.mass*MSUN*.01||radius>body.radius*.2)throw new Error('Este projétil é grande demais para o modelo local. Reduza seu diâmetro ou densidade.');
   if(state.bodies.length>=1000||state.bodies.filter(b=>!b.catalog).length+(body.catalog?2:1)>60)throw new Error('Limite de corpos atingido.');
   const targeted='latitude_deg'in data||'longitude_deg'in data;
   const latitude=targeted?finite(data.latitude_deg,'Latitude',-90,90):0,longitude=targeted?finite(data.longitude_deg,'Longitude',-180,180):0;
   promote(body,state);const distance=meteorLaunchDistance(body,state,radius)/(AU/1000),id=`meteor-${Date.now()}-${Math.random().toString(36).slice(2)}`;
   const flight=radialFlightDays(body,distance*(AU/1000),body.radius+radius,speed),normal=targeted?surfaceNormal(body,latitude,longitude,state.time+flight):[1,0,0];
   state.bodies.push({id,composition,name:comet?'Cometa experimental':'Meteoro experimental',kind:'asteroid',parent:body.id,mass:mass/MSUN,radius,color:comet?'#a6eaff':'#ff9858',position:body.position.map((v,k)=>v+normal[k]*distance),velocity:body.velocity.map((v,k)=>v-normal[k]*speed*86400/(AU/1000))});
   state.collisions=true;state.paused=false;state.speed=.1;
   log(body,state,'meteor',targeted?`${comet?'Cometa':'Meteoro'} lançado para latitude ${latitude.toFixed(2)}°, longitude ${longitude.toFixed(2)}°. Rotação prevista na chegada; perturbações podem desviar o contato.`:`${comet?'Cometa':'Meteoro'} lançado. Materiais e calor serão depositados na colisão.`,prior,{projectile:id});
  }else throw new Error('Experimento desconhecido.');
  return body;
 }
 function projectileComposition(raw){
  const value=raw||{water:0,rock:100,metal:0};
  const result={};for(const key of ['water','rock','metal'])result[key]=finite(value[key],'Composição (%)',0,100);
  if(Math.abs(result.water+result.rock+result.metal-100)>1e-6)throw new Error('A composição deve somar 100%.');
  return result;
 }
 function impact(body,event,state){
  if(!supported(body)||!(event.energy_j>0))return;
  const e=ensure(body,state),prior=before(body,state,true),m=analyse(body,state);
  if(event.delivered_water_kg>0&&e.model!=='giant'){
   e.water_liters+=event.delivered_water_kg;e.added_water_liters+=event.delivered_water_kg;
   log(body,state,'water',`Impacto entregou ${event.delivered_water_kg.toExponential(3)} kg de água (litros equivalentes). Fusão integral: sem ejeção ou escape; a temperatura determina a fase.`,prior);
  }
  e.temperature_k=clamp(e.temperature_k+event.energy_j*.1/m.capacity_j_k,2.725,1e7);
  const c=gameEnsure(body);
  // Population and complex ecosystems are more fragile than sheltered microbes or knowledge.
  const globalDamage=1-Math.exp(-event.energy_j/Math.max(1e18,4*Math.PI*(body.radius*1000)**2*2e10));
  const dose=event.energy_j/Math.max(1e18,4*Math.PI*(body.radius*1000)**2*2e10);
  c.population*=Math.exp(-dose*(1-.8*c.habitats*(1-c.infrastructure_damage)));
  c.vegetation*=Math.exp(-dose*.6);c.animals*=Math.exp(-dose);
  c.biosphere=Math.sqrt(c.vegetation*c.animals);
  c.evolution*=Math.exp(-dose);
  c.space.health*=Math.exp(-dose*.1);
  c.recovery_years=Math.min(1e8,c.recovery_years+200000*globalDamage+500000*Math.log1p(dose));
  c.microbial_life*=Math.exp(-event.energy_j/Math.max(1e18,4*Math.PI*(body.radius*1000)**2*3e12));
  c.technology=Math.max(0,c.technology-globalDamage*(.2+.8*globalDamage));
  c.ecological_stress=1-(1-c.ecological_stress)*(1-globalDamage);
  c.infrastructure_damage=1-(1-c.infrastructure_damage)*(1-globalDamage*.95);
  if(c.population<1){c.population=0;c.evolution=0;}
  if(e.model!=='giant'){const air=1-Math.exp(-e.dry_pressure_bar/.05),area=4*Math.PI*(body.radius*1000)**2,injection=(1-Math.exp(-event.energy_j/(area*1e9)))*air;e.impact_dust=1-(1-(e.impact_dust||0))*(1-injection);}
  if(e.model==='giant'){
   event.crater_km=0;log(body,state,'impact','Impacto atmosférico: 10% da energia depositada na coluna global de 1 bar; sem cratera sólida. Não simula ablação nem pluma local.',prior,{energy_j:event.energy_j,crater_km:0});return;
  }
  const diameter=event.impactor_radius_km*2,velocity=event.speed_kms*1000,density=event.impactor_density||3000;
  const crater=1.3*1.161*Math.pow(density/3000,1/3)*Math.pow(diameter*1000,.78)*Math.pow(velocity,.44)*Math.pow(Math.max(m.gravity,.001),-.22)/1000;
  const valid=crater<body.radius*.2;event.crater_km=valid?crater:0;
  e.craters.push({time:event.time,game_years:c.years,diameter_km:valid?crater:0,energy_j:event.energy_j,normal:event.normal||[1,0,0]});e.craters=e.craters.slice(-16);
  const severity=globalDamage<.001?'Danos predominantemente locais':globalDamage<.15?'Crise regional com perdas globais limitadas':globalDamage<.7?'Catástrofe global':'Colapso global da civilização e dos ecossistemas complexos';
  log(body,state,'impact',`${severity}. ${valid?'10% da energia cinética relativa depositada na camada térmica do modelo.':'O modelo de cratera local não se aplica.'} Microrganismos e conhecimento têm resistência própria.`,prior,{energy_j:event.energy_j,crater_km:valid?crater:0});
 }
 function validate(raw){
  if(!raw||raw.version!==1)throw new Error('Estado ambiental inválido.');
  const e={version:1,impact_dust:finite(raw.impact_dust??0,'Poeira de impacto',0,1)};
  if(raw.civilization!=null)e.civilization=gameValidate(raw.civilization);
  if(raw.model!=null&&raw.model!=='giant')throw new Error('Modelo ambiental inválido.');
  if(raw.model==='giant'){
   e.model='giant';for(const [key,min,max] of [['internal_flux_w_m2',0,1000],['optical_depth',0,100],['probe_pressure_bar',1,100],['molecular_mass',2,5]])e[key]=finite(raw[key],key,min,max);
   e.family=String(raw.family||'Gigante').slice(0,60);e.composition=String(raw.composition||'H₂ / He').slice(0,160);
  }
  for(const [key,min,max] of [['temperature_k',2.725,1e7],['dry_pressure_bar',0,200],['greenhouse_k',0,2000],['albedo',0,.95],['water_liters',0,1e30],['added_water_liters',0,1e30],['base_water_liters',0,1e30],['base_mass_kg',1,1e33]])e[key]=finite(raw[key],key,min,max);
  if(e.added_water_liters>e.water_liters||e.base_water_liters>e.water_liters)throw new Error('Reservatório de água inválido.');
  if(!Array.isArray(raw.history)||raw.history.length>180||!Array.isArray(raw.experiments)||raw.experiments.length>24||!Array.isArray(raw.craters)||raw.craters.length>16)throw new Error('Histórico ambiental inválido.');
  if([...raw.history,...raw.experiments,...raw.craters].some(x=>!x||typeof x!=='object'||Array.isArray(x)))throw new Error('Entrada ambiental inválida.');
  const sample=x=>{
   if(!x||typeof x!=='object'||Array.isArray(x))throw new Error('Amostra ambiental inválida.');
   const value={temperature_k:finite(x.temperature_k,'Temperatura',2.725,1e7),water_liters:finite(x.water_liters,'Água',0,1e30),pressure_bar:finite(x.pressure_bar,'Pressão',0,1e10)};
   for(const [key,max] of [['population',1e15],['biosphere',1],['microbial_life',1],['technology',6],['habitability',100],['chance',100],['impact_dust',1],['ecological_stress',1],['infrastructure_damage',1],['game_years',1e15]])if(x[key]!=null)value[key]=finite(x[key],key,0,max);
   if(x.visual!=null){const v=x.visual;if(!v||!v.environment||!Array.isArray(v.environment.experiments)||v.environment.experiments.length||!Array.isArray(v.environment.history)||v.environment.history.length)throw new Error('Comparação visual inválida.');
    value.visual={radius:finite(v.radius,'Raio anterior',.001,1e9),mass:finite(v.mass,'Massa anterior',1e-30,1e5),environment:validate(v.environment)};}
   return value;
  };
  e.history=raw.history.map(x=>({time:finite(x.time,'Tempo',0,1e10),...(x.game_years!=null?{game_years:finite(x.game_years,'Anos de jogo',0,1e15)}:{}),...sample(x)}));
  e.experiments=raw.experiments.map(x=>{if(!['water','atmosphere','giant_atmosphere','meteor','impact','game_evolve','game_settings','game_colonize','thermal_pulse','seed_life','space_project'].includes(x.type))throw new Error('Experimento salvo inválido.');const result={id:String(x.id||'').slice(0,100),type:x.type,time:finite(x.time,'Tempo',0,1e10),description:String(x.description||'').slice(0,500),before:sample(x.before),...(x.after!=null?{after:sample(x.after)}:{})};for(const key of ['energy_j','crater_km'])if(x[key]!=null)result[key]=finite(x[key],key,0,1e50);if(x.thermal_energy_j!=null)result.thermal_energy_j=finite(x.thermal_energy_j,'Energia térmica',-1e50,1e50);if(x.projectile)result.projectile=String(x.projectile).slice(0,100);return result;});
  e.craters=raw.craters.map(x=>{if(!Array.isArray(x.normal)||x.normal.length!==3)throw new Error('Normal da cratera inválida.');return {time:finite(x.time,'Tempo',0,1e10),...(x.game_years!=null?{game_years:finite(x.game_years,'Anos de jogo',0,1e15)}:{}),diameter_km:finite(x.diameter_km,'Cratera',0,1e9),energy_j:finite(x.energy_j,'Energia',0,1e50),normal:x.normal.map(v=>finite(v,'Normal',-1,1))};});
  return e;
 }
 // Fictional sandbox rules: the percentage is a game score, not a scientific probability.
 function gameEnsure(body){
  const e=body.environment;
  if(!e.civilization){const earth=body.name==='Terra'&&e.model!=='giant';e.civilization={version:1,years:0,population:earth?8e9:0,technology:earth?4:0,biosphere:earth?1:0,evolution:earth?1:0,oxygen_percent:earth?21:0,habitats:0,ecological_stress:0,infrastructure_damage:0,history:[]};}
  e.civilization.ecological_stress??=0;e.civilization.infrastructure_damage??=0;
  e.civilization.microbial_life??=e.civilization.biosphere;
  e.civilization.vegetation??=e.civilization.biosphere;
  e.civilization.animals??=e.civilization.biosphere;
  e.civilization.recovery_years??=0;
  e.civilization.strategy??='balanced';
  e.civilization.space??={industry:e.civilization.technology>=4?100:0,health:1,active:null,projects:{}};
  return e.civilization;
 }
 function gameMetrics(body,state){
  const c=gameEnsure(body),m=analyse(body,state);
  const temperature=Math.exp(-((Math.max(0,Math.abs(m.temperature_k-288.15)-3)/45)**2)),pressure=Math.exp(-(Math.max(0,Math.abs(Math.log(Math.max(m.pressure_bar,1e-12)))-Math.log(1.1))**2)/3),area=4*Math.PI*(body.radius*1000)**2;
  const water=Math.min(1,m.liquid_liters/(area*10000)),oxygenPressure=c.oxygen_percent*body.environment.dry_pressure_bar,oxygen=Math.exp(-((Math.max(0,Math.abs(oxygenPressure-21)-2)/15)**2)),gravity=Math.exp(-((Math.max(0,Math.abs(m.gravity-9.81)-1)/18)**2));
  const life=m.model==='giant'?0:temperature*pressure*water*gravity,habitability=life*(.4+.6*oxygen)*(1-.95*c.ecological_stress),support=Math.min(1,Math.max(habitability*oxygen,c.habitats*.75)*(1+c.technology*.04))*(1-c.infrastructure_damage*.3);
  const landResources=1-.65*clamp((m.coverage-.9)/.1,0,1),ecology=(.18+.82*c.biosphere)*(1-.6*c.ecological_stress)*landResources;
  const capacity=Math.min(1e15,(body.radius/6371)**2*(1.6e10*habitability**2*ecology+5e8*c.habitats)*(1-.75*c.infrastructure_damage));
  const stages=['Pré-industrial','Industrial','Elétrica','Digital','Espacial','Interplanetária','Interestelar'];
  const technologyLevel=Math.min(6,Math.floor(c.technology)),stage=c.population>=1?stages[technologyLevel]:'Sem civilização';
  let life_stage=c.population>=1?'Vida inteligente / civilização':c.animals>=.05?'Vida animal':c.vegetation>=.05?'Vida vegetal e fotossintética':c.microbial_life>=.001?'Vida microbiana':'Sem vida estabelecida';
  if(c.population>=1&&c.biosphere<.05)life_stage=c.habitats>0?'Colônia em habitats':'Colônia sem biosfera';
  const tips=[];
  if(m.model==='giant')tips.push('Gigante: construa habitats flutuantes para sustentar uma colônia.');
  else{
   if(temperature<.6)tips.push(m.temperature_k<288.15?'Mundo frio: reduza o albedo ou aumente o efeito estufa, acompanhando o equilíbrio térmico.':'Mundo quente: aumente o albedo ou reduza o efeito estufa. Vapor de água intensifica o calor acima de 37 °C.');
   if(pressure<.6)tips.push('Aproxime a pressão atmosférica de 1 bar.');
   if(water<.6)tips.push('Adicione água e mantenha condições para ela ficar líquida.');
   if(oxygen<.6)tips.push('Combine oxigênio e pressão: 21% funciona perto de 1 bar; pressão excessiva também torna o oxigênio prejudicial.');
   if(m.coverage>.9)tips.push('Mundo oceânico: água mantém a vida, mas a falta de terras reduz os recursos para a população. Habitats ajudam.');
  }
  if(c.ecological_stress>.05)tips.push('O clima pode melhorar antes da biosfera: a recuperação ecológica ainda limita os recursos.');
  if(c.infrastructure_damage>.05)tips.push('A infraestrutura danificada reduz a capacidade do mundo e retarda a pesquisa; uma população sustentada consegue reconstruí-la.');
  if(c.population>capacity)tips.push('População acima da capacidade: melhore o ambiente ou amplie os habitats.');
  if(!tips.length)tips.push('Ambiente favorável: avance os anos para acompanhar a biosfera e a civilização.');
  const technology_display=technologyLevel===6?6:Math.min(technologyLevel+.99,Math.round(c.technology*100)/100);
  const power_w=c.population*2500*Math.pow(10,(c.technology-4)*1.5)*(1-c.infrastructure_damage)+spacePower(body,state);
  const kardashev=power_w>0?(Math.log10(power_w)-6)/10:null;
  return {power_w,kardashev,climate_suitability:100*life,chance:100*life,habitability:100*habitability,support,capacity,stage,technology_display,life_stage,tips,ecological_stress:c.ecological_stress,infrastructure_damage:c.infrastructure_damage,factors:{temperature,pressure,water,oxygen,gravity}};
 }
 function gameExplanation(body,state){
  const c=gameEnsure(body),m=gameMetrics(body,state),reasons=[];
  if((body.environment.impact_dust||0)>.02)reasons.push('Poeira do impacto bloqueia parte da luz e reduz o equilíbrio térmico; ela assenta gradualmente com o tempo.');
  if(c.recovery_years>1)reasons.push(`Séqu​elas do impacto: escala de recuperação ecológica de ${Math.ceil(c.recovery_years).toLocaleString('pt-BR')} anos, condicionada a clima e vida sobrevivente.`);
  reasons.push('Fotossíntese aumenta o oxigênio gradualmente; fauna depende de produtores e oxigênio. Evolução inteligente não é garantida na natureza.');
  if(c.population<1)reasons.push(c.microbial_life>.001?'Microrganismos sobrevivem, mas uma nova civilização depende da recuperação da biosfera complexa e da evolução natural.':'Sem população: condições favoráveis permitem o surgimento gradual da vida, ou você pode enviar uma colônia.');
  else if(m.support<=.5){const labels={temperature:'temperatura',pressure:'pressão',water:'água líquida',oxygen:'oxigênio',gravity:'gravidade'},weakest=Object.keys(labels).sort((a,b)=>m.factors[a]-m.factors[b])[0];reasons.push('A população está caindo por falta de suporte de sobrevivência; o fator natural mais limitante é '+labels[weakest]+'. Habitats podem ajudar.');}
  else if(c.population>m.capacity)reasons.push('A população está caindo porque supera os recursos disponíveis; a capacidade atual é menor que o número de habitantes.');
  else reasons.push('O suporte permite crescimento populacional até a capacidade atual do mundo.');
  if(c.infrastructure_damage>.05)reasons.push('Infraestrutura destruída limita recursos e pesquisa. Sobreviventes com suporte e tecnologia a reconstroem gradualmente.');
  if(c.ecological_stress>.05)reasons.push('A biosfera ainda carrega sequelas do desastre: clima favorável não significa ecossistemas recuperados.');
  if(c.population>=1&&c.technology>0&&c.infrastructure_damage>.5)reasons.push('Parte do conhecimento foi preservada, mesmo com as cidades destruídas; o nível tecnológico não representa a quantidade de cidades ativas.');
  return reasons;
 }
 function recordGame(body,state,force=false,interval=5){
  const c=gameEnsure(body),last=c.history.at(-1);
  if(!force&&last&&c.years-last.years<interval-1e-9)return false;
  const sample={years:c.years,population:c.population,technology:c.technology,habitability:gameMetrics(body,state).habitability};
  const sameYear=last&&Math.abs(last.years-c.years)<1e-9;
  if(sameYear&&last.population===sample.population&&last.technology===sample.technology&&last.habitability===sample.habitability)return false;
  if(sameYear&&!force)c.history[c.history.length-1]=sample;else c.history.push(sample);
  c.history=c.history.slice(-120);return true;
 }
 function gameAdvance(body,state,years,evolveClimate=false){
  const c=gameEnsure(body);let remaining=years;const interval=Math.max(5,years/100);
  if(!c.history.length)recordGame(body,state,true);
  while(remaining>1e-9){
   const dt=Math.min(10,remaining);
   if(evolveClimate)relaxTemperature(body,state,dt*YEAR_DAYS);
   const m=gameMetrics(body,state),q=m.chance/100,s=m.support,capacity=m.capacity;
   const restoration=c.strategy==='ecology'?2:1;
   if(q>=.45){
    const recovery=Math.max(2000,c.recovery_years);
    c.ecological_stress*=Math.exp(-dt*q*restoration/recovery);
    c.recovery_years=Math.max(0,c.recovery_years-dt*q*restoration);
    const health=q*(1-c.ecological_stress),microYears=c.microbial_life>.001?200:200000;
    c.microbial_life=1-(1-c.microbial_life)*Math.exp(-dt*health/microYears);
    if(c.microbial_life>.1)c.vegetation=1-(1-c.vegetation)*Math.exp(-dt*health*c.microbial_life*restoration/(c.vegetation>.01?3000:1000000));
    const oxygenSupply=c.vegetation*health;
    c.oxygen_percent=clamp(c.oxygen_percent+(23*oxygenSupply-c.oxygen_percent)*(1-Math.exp(-dt/50000)),0,100);
    const animalSupport=health*c.vegetation*clamp(c.oxygen_percent*body.environment.dry_pressure_bar/10,0,1);
    if(c.vegetation>.1&&c.oxygen_percent*body.environment.dry_pressure_bar>2)c.animals=1-(1-c.animals)*Math.exp(-dt*animalSupport/(c.animals>.01?10000:2000000));
    else c.animals*=Math.exp(-dt/500);
    if(c.animals>.3&&c.ecological_stress<.1)c.evolution=Math.min(1,c.evolution+dt*animalSupport/5000000);
    if(c.evolution>=1&&c.animals>=.4&&c.population===0){c.population=1000;c.technology=0;}
   }else {
    c.vegetation*=Math.exp(-dt*(.45-q)/100);
    c.animals*=Math.exp(-dt*(.45-q)/30);
    c.microbial_life*=Math.exp(-dt*(.45-q)/(m.factors.temperature>.01?3000:300));
    c.oxygen_percent*=Math.exp(-dt/100000);
   }
   c.biosphere=Math.sqrt(c.vegetation*c.animals);
   if(c.population>0){
    if(s>.45){const workforce=Math.min(1,Math.log10(c.population+1)/8),rebuildYears=250+2000*c.infrastructure_damage/(.35+c.technology/6);c.infrastructure_damage*=Math.exp(-dt*workforce*(.3+s)*(c.strategy==='rebuild'?2:1)/rebuildYears);}
    if(s>.5&&capacity>0){const rate=.025*(2*s-1),factor=Math.exp(-rate*dt);c.population=capacity/(1+(capacity/c.population-1)*factor);}
    else c.population*=Math.exp(-dt*(.02+Math.max(0,.5-s)*.3));
    if(c.population<1){c.population=0;c.evolution=0;}
    if(c.population>=1000&&s>.5)c.technology=Math.min(6,c.technology+dt*(c.strategy==='research'?1.8:c.strategy==='balanced'?1:.6)*(.00008+.00015*s)*Math.min(1,Math.log10(c.population+1)/9)*(1-c.technology/6)*(1-.85*c.infrastructure_damage));
    else if(s<.4)c.technology=Math.max(0,c.technology-dt*.003*(.4-s));
   }
   if(c.technology>=5.995)c.technology=6;
   advanceSpace(body,state,dt,m);
   c.years+=dt;remaining-=dt;if(recordGame(body,state,false,interval)&&evolveClimate)record(body,state,true);
  }
  if(evolveClimate)recordGame(body,state,true);
 }
 function gameAction(body,state,data){
  const c=gameEnsure(body);
  if(data.action==='space_project'){
   if(data.project==='pause'){if(!c.space.active)throw new Error('Nenhuma obra ativa.');c.space.active=null;return 'Construção espacial pausada; progresso preservado.';}
   const p=spaceStatus(body,state).find(p=>p.id===data.project);
   if(!p||!p.available)throw new Error(p?.reason||'Projeto desconhecido.');
   if(!Object.hasOwn(c.space.projects,p.id)){c.space.industry-=p.cost;c.space.projects[p.id]=0;}
   c.space.active=p.id;return p.name+': construção iniciada. Avance o tempo para acompanhar.';
  }
    if(data.action==='game_settings'){
   if(data.strategy!=null&&!['balanced','ecology','rebuild','research'].includes(data.strategy))throw new Error('Prioridade inválida.');
   const oxygen=finite(data.oxygen_percent,'Oxigênio (%)',0,100),habitats=finite(data.habitats,'Cobertura de habitats',0,1);Object.assign(c,{oxygen_percent:oxygen,habitats,strategy:data.strategy??c.strategy});
   return 'Oxigênio e habitats ajustados pelas regras do jogo; sem alteração da massa gravitacional.';
  }
  if(data.action==='game_colonize'){
   const population=finite(data.population,'Colonos',1,1e12),technology=finite(data.technology,'Tecnologia',0,6);
   if(c.population+population>1e15)throw new Error('Limite de população do jogo atingido.');
   c.population+=population;c.technology=Math.max(c.technology,technology);return 'Colônia enviada. A sobrevivência depende do ambiente e dos habitats disponíveis.';
  }
  throw new Error('Ação de jogo desconhecida.');
 }
 function gameValidate(raw){
  if(!raw||typeof raw!=='object'||raw.version!==1)throw new Error('Civilização inválida.');
  const c={version:1};
  for(const [key,min,max] of [['years',0,1e15],['population',0,1e15],['technology',0,6],['biosphere',0,1],['evolution',0,1],['oxygen_percent',0,100],['habitats',0,1]])c[key]=finite(raw[key],key,min,max);
  for(const key of ['ecological_stress','infrastructure_damage'])c[key]=finite(raw[key]??0,key,0,1);
  for(const key of ['vegetation','animals'])c[key]=finite(raw[key]??c.biosphere,key,0,1);
  c.recovery_years=finite(raw.recovery_years??0,'Recuperação',0,1e8);
  c.strategy=raw.strategy??'balanced';if(!['balanced','ecology','rebuild','research'].includes(c.strategy))throw new Error('Prioridade inválida.');
  const space=raw.space??{industry:c.technology>=4?100:0,health:1,active:null,projects:{}};
  if(!space||typeof space!=='object'||!space.projects||typeof space.projects!=='object'||Array.isArray(space.projects))throw new Error('Infraestrutura espacial inválida.');
  c.space={industry:finite(space.industry,'Indústria',0,2000000),health:finite(space.health,'Conservação orbital',0,1),active:space.active,projects:{}};
  for(const [id,value] of Object.entries(space.projects)){if(!SPACE_PROJECTS.some(p=>p.id===id))throw new Error('Projeto salvo desconhecido.');c.space.projects[id]=finite(value,'Progresso orbital',0,1);}
  if(space.active!==null&&(!SPACE_PROJECTS.some(p=>p.id===space.active)||(c.space.projects[space.active]||0)>=1))throw new Error('Obra ativa inválida.');
  for(const p of SPACE_PROJECTS)if((c.space.projects[p.id]||space.active===p.id)&&p.requires&&(c.space.projects[p.requires]||0)<1)throw new Error('Pré-requisito orbital inválido.');
  c.microbial_life=finite(raw.microbial_life??c.biosphere,'Vida microbiana',0,1);
  if(!Array.isArray(raw.history)||raw.history.length>120)throw new Error('Histórico da civilização inválido.');
  c.history=raw.history.map(x=>{if(!x||typeof x!=='object'||Array.isArray(x))throw new Error('Amostra da civilização inválida.');return Object.fromEntries([['years',1e15],['population',1e15],['technology',6],['habitability',100]].map(([key,max])=>[key,finite(x[key],key,0,max)]));});
  return c;
 }

 window.OrbitaLab={SPACE_PROJECTS,spaceStatus,spacePower,projectileComposition,YEAR_DAYS,gameExplanation,visualSnapshot,rotationProfile,surfaceNormal,radialFlightDays,gameEnsure,gameMetrics,gameAdvance,giant,supported,ensure,analyse,advance,apply,impact,validate};
})();
