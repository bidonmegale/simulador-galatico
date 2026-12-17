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
  const total=state.bodies.reduce((sum,b)=>sum+claim(b.environment?.civilization?.space),0)+(window.OrbitaInterstellar?.claim(window.OrbitaInterstellar.baseFor(state,state.system_id||'sun'))||0);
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
 // Effective silicate enthalpy / cp. The melting interval includes 400 kJ/kg
 // of latent heat; this is an educational shell reservoir, not mantle dynamics.
 const meltFraction=T=>clamp((T-1400)/600,0,1);
 const rockEnthalpy=T=>T+(400000/1200)*meltFraction(T);
 function rockTemperature(h){return h<=1400?h:h<2000+400000/1200?1400+(h-1400)/(1+400000/1200/600):h-400000/1200;}
 // Reservoirs are expressed as the surface pressure their mass would exert as gas.
 function co2Inventory(body){
  const e=body.environment,added=e.added_co2_bar||0;
  const total=e.dry_pressure_bar+(e.condensed_co2_bar||0);
  const native=e.native_co2_bar??window.ORBITA_LAB_PROFILES?.[body.name]?.native_co2_bar??0;
  return Math.min(total,native+added);
 }
 function settleCO2(body){
  const e=body.environment,T=e.temperature_k,old=e.condensed_co2_bar||0;
  if(e.model==='giant')return;
  const inventory=co2Inventory(body);
  if(!inventory&&!old)return;
  // Approximate solid/vapor and liquid/vapor curves meet at the triple point.
  const saturation=T>=304.13?Infinity:5.185*Math.exp((T<216.59?3130:2000)*(1/216.59-1/T));
  const condensed=Math.max(0,inventory-saturation);
  if(condensed===old)return;
  const dry=Math.max(0,e.dry_pressure_bar+(old-condensed)),c=e.civilization;
  if(c)c.oxygen_percent=dry?clamp(c.oxygen_percent*e.dry_pressure_bar/dry,0,100):0;
  e.dry_pressure_bar=dry;e.condensed_co2_bar=condensed;
 }
 function analyse(body,state){
  if(!supported(body))return {supported:false,reason:body?.kind==='star'?'Estrelas são plasma: este laboratório de superfície não modela sua estrutura nem intervenções.':'Sem superfície sólida conhecida neste modelo. O laboratório atende corpos rochosos, gelados e gigantes com massa e raio disponíveis.'};
  const e=body.environment;if(!e)return {supported:true,pending:true};
  if(e.model==='giant')return analyseGiant(body,state);
  const area=4*Math.PI*(body.radius*1000)**2,g=G*body.mass*MSUN/(body.radius*1000)**2,T=e.temperature_k;
  const irradiance=flux(body,state)*(1+(e.mirror_gain_percent??0)/100)*(1-(e.sunshade_percent||0)/100),teq=(2.725**4+irradiance*(1-e.albedo)/(4*SIGMA))**.25;
  // Water vapor amplifies an already hot atmosphere; cold, dry worlds gain little.
  const gasFraction=e.condensed_co2_bar?clamp(1-e.condensed_co2_bar/co2Inventory(body),0,1):1;
  const nativeGreenhouse=(e.native_co2_bar??window.ORBITA_LAB_PROFILES?.[body.name]?.native_co2_bar)?e.greenhouse_k*Math.sqrt(gasFraction):e.greenhouse_k;
  const greenhouse=Math.min(2000,nativeGreenhouse+30*Math.log1p((e.added_co2_bar||0)*gasFraction));
  const pressureFactor=1-Math.exp(-e.dry_pressure_bar/.1),steamFeedback=1+.18*clamp((T-310)/100,0,1)*Math.min(1,e.water_liters/(area*10000)),target=teq*(1+greenhouse/255*pressureFactor)*steamFeedback*(1-.18*(e.impact_dust||0));
  let saturation=611.657*Math.exp(clamp(((T<273.16?2.834e6:2.5e6)/461.5)*(1/273.16-1/T),-100,100));
  // Impact steam is temporarily out of equilibrium. It is a subset of the
  // water inventory, never a second source of water or gravitational mass.
  const saturated=T>=647.096?e.water_liters:Math.min(e.water_liters,saturation*area/Math.max(g,1e-9));
  const impactVapor=Math.min(e.impact_vapor_kg||0,e.water_liters-saturated);
  const vapor=saturated+impactVapor;
  const condensed=Math.max(0,e.water_liters-vapor),ice=T<273.16?condensed:0,liquid=T>=273.16&&T<647.096?condensed:0;
  const pressure=e.dry_pressure_bar+vapor*g/area/1e5,coverage=clamp(liquid/1000/(area*3800),0,1),iceCoverage=clamp(ice/1000/(area*3800),0,1);
  const capacityArea=1e7+e.dry_pressure_bar*1e5/Math.max(g,1e-9)*1000+Math.min(50,e.water_liters/1000/area)*1000*(T<273.16?2100:4184);
  const tau=clamp(capacityArea/(SIGMA*(Math.max(T,30)+Math.max(target,3))*(Math.max(T,30)**2+Math.max(target,3)**2))/86400,.1,1e6);
  const outside=T>2000||pressure>200||e.added_water_liters>e.base_mass_kg*.010001;
  let status=outside?'Fora da faixa do modelo':T<273.16?'Frio para água líquida':T>=647.096?'Quente demais para água líquida':!e.water_liters?'Sem água superficial no modelo':liquid>0&&pressure>=.00611657?'Água líquida possível':'Água líquida não sustentada';
  const phase=!e.water_liters?'Sem reservatório':T>=647.096?(pressure>=220.64?'Supercrítico / fora do modelo':'Vapor quente'):ice>0?'Gelo + vapor':liquid>0?'Líquido + vapor':'Vapor';
  const thermal=e.impact_thermal;
  if(thermal&&T>=1400)status=T>=2000?'Oceano de magma · resfriamento lento':'Crosta em formação · magma residual';
  return {supported:true,temperature_k:T,temperature_c:T-273.15,equilibrium_k:target,pressure_bar:pressure,water_liters:e.water_liters,liquid_liters:liquid,ice_liters:ice,vapor_liters:vapor,impact_vapor_kg:impactVapor,coverage,ice_coverage:iceCoverage,phase,status,outside,gravity:g,flux:irradiance,capacity_j_k:thermal?thermal.capacity_j_k:capacityArea*area,tau_days:thermal?thermal.cooling_days:tau,added_layer_m:e.added_water_liters/1000/area};
 }
 function record(body,state,force=false){
  const e=body.environment;if(!e)return;const last=e.history.at(-1);
  if(!force&&last&&state.time-last.time<.25)return;
  const m=analyse(body,state),sample={time:state.time,temperature_k:e.temperature_k,water_liters:e.water_liters,pressure_bar:m.pressure_bar,game_years:e.civilization?.years??state.time/YEAR_DAYS};
  if(last&&Object.keys(sample).every(key=>last[key]===sample[key]))return;
  e.history.push(sample);e.history=e.history.slice(-180);
 }
 function formImpactMoon(body,state){
  // The surviving packet is now a new body with the combined mass.
  delete body.environment;
  const birth={...state,time:body.impact_origin.formed},e=ensure(body,birth);
  const capacity=body.mass*MSUN*.5*1200,area=4*Math.PI*(body.radius*1000)**2;
  e.temperature_k=2200;if(body.impact_origin?.birth_a)body.color='#fff1ae';
  e.impact_thermal={capacity_j_k:capacity,cooling_days:clamp(capacity*2500/(area*30000)/86400,YEAR_DAYS,YEAR_DAYS*1e7),resurfaced:1};
  e.history=[];
  record(body,birth,true);
 }
 const vaporDays=e=>1+9*(-Math.expm1(-e.dry_pressure_bar/.3));
 function relaxTemperature(body,state,days){
  const e=body.environment,dust=e.impact_dust||0;
  const dustDays=YEAR_DAYS*(1+19*(e.civilization?.ecological_stress||0));
  const settle=Math.exp(-days/dustDays);
  const m=analyse(body,state),fraction=Math.exp(-days/m.tau_days);
  e.impact_dust=dust*settle;
  if(e.impact_vapor_kg)e.impact_vapor_kg=m.impact_vapor_kg*Math.exp(-days/vaporDays(e));
  // Convolve the decaying dust column with the thermal response. Using just
  // the final dust level would skip the impact winter during a long step.
  const clear=m.equilibrium_k/(1-.18*dust);
  const ratio=m.tau_days/dustDays;
  const response=Math.abs(1-ratio)<1e-6?fraction*days/m.tau_days:(settle-fraction)/(1-ratio);
  const cooling=(clear-m.equilibrium_k)*response;
  e.temperature_k=clamp(e.impact_thermal
   ?rockTemperature(rockEnthalpy(clear)+(rockEnthalpy(m.temperature_k)-rockEnthalpy(clear))*fraction-cooling)
   :clear+(m.temperature_k-clear)*fraction-cooling,2.725,1e7);
  settleCO2(body);
  if(body.impact_origin?.birth_a){
   const stops=[[300,[171,170,168]],[850,[29,27,26]],[1250,[161,32,13]],[1750,[255,122,29]],[2200,[255,241,174]]];
   const i=stops.findIndex(([t])=>e.temperature_k<=t);
   const hi=stops[i<0?4:i],lo=stops[Math.max(0,(i<0?4:i)-1)];
   const t=clamp((e.temperature_k-lo[0])/(hi[0]-lo[0]||1),0,1);
   body.color='#'+hi[1].map((v,k)=>Math.round(lo[1][k]+(v-lo[1][k])*t).toString(16).padStart(2,'0')).join('');
  }
 }
 function visualSnapshot(body){const e=body.environment;return {radius:body.radius,mass:body.mass,environment:clone({...e,history:[],experiments:[],civilization:{...e.civilization,history:[]}})};}
 function advance(state,days,landings=[]){
  landings.sort((a,b)=>a.time-b.time);
  for(const body of state.bodies){
   if(!supported(body))continue;
   const start=Math.max(0,state.time-days);
   ensure(body,{...state,time:start});
   gameEnsure(body).years=start/YEAR_DAYS;
   let elapsed=0;
   for(const landing of landings){
    if(landing.host!==body)continue;
    const at=clamp(landing.time-start,elapsed,days);
    relaxTemperature(body,state,at-elapsed);
    returnHeat(body,state,landing);
    elapsed=at;
   }
   const coolingDays=Math.min(days-elapsed,Math.max(0,state.time-(body.impact_origin?.formed??0)));
   relaxTemperature(body,state,body.impact_origin?.formed!=null?coolingDays:days-elapsed);
   gameAdvance(body,state,days/YEAR_DAYS);record(body,state);
  }
 }
 function before(body,state,visual=false){
  const m=analyse(body,state),c=gameEnsure(body),game=gameMetrics(body,state);
  return {temperature_k:m.temperature_k,water_liters:m.water_liters,liquid_liters:m.liquid_liters,impact_vapor_kg:m.impact_vapor_kg||0,pressure_bar:m.pressure_bar,population:c.population,biosphere:c.biosphere,microbial_life:c.microbial_life,technology:c.technology,habitability:game.habitability,chance:game.chance,ecological_stress:c.ecological_stress,infrastructure_damage:c.infrastructure_damage,game_years:c.years,impact_dust:body.environment.impact_dust||0,...(visual?{visual:visualSnapshot(body)}:{})};
 }
 function log(body,state,type,description,prior,extra={}){body.environment.experiments.push({id:`lab-${Date.now()}-${Math.random().toString(36).slice(2)}`,type,time:state.time,description,before:prior,after:before(body,state),...extra});body.environment.experiments=body.environment.experiments.slice(-24);recordGame(body,state,true);record(body,state,true);}
 function promote(body,state){if(body.catalog){if(state.bodies.filter(b=>!b.catalog).length>=60)throw new Error('Limite de 60 corpos dinâmicos atingido.');body.rotation_period_days=rotationProfile(body).period;delete body.catalog;delete body.kepler;}}
 const rotations={'Terra':[.99727,23.44],'Lua':[27.32,1.54],'Mercúrio':[58.65,.03],'Vênus':[243.02,177.36],'Marte':[1.02596,25.19],'Júpiter':[.41354,3.13],'Saturno':[.444,26.73],'Urano':[.718,97.77],'Netuno':[.671,28.32]};
 function rotationProfile(body){
  if(body.name==='J1407b'&&body.exoplanet_class==='gas')return {period:.6,tilt:25};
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
 function gasBarPerKg(body){
  const radius=body.radius*1000;
  return (G*body.environment.base_mass_kg/radius**2)/(4*Math.PI*radius**2*1e5);
 }
 function apply(state,data,advanceYears){
  const body=state.bodies.find(b=>b.id===data.target);if(!body)throw new Error('Corpo não encontrado.');
  const e=ensure(body,state);if(!e)throw new Error('Este corpo está fora do laboratório de superfície da V1.');
  const prior=before(body,state,true),metrics=analyse(body,state);
  if(data.action==='game_evolve'){
   const years=finite(data.years,'Anos do sistema',1,10000000);
   if(typeof advanceYears!=='function')throw new Error('O avanço global requer o motor orbital.');
   const finish=()=>{
    const current=state.bodies.find(b=>b.id===data.target);
    if(current&&supported(current))log(current,state,'game_evolve','Todo o sistema avançou '+years+' anos: calendário, órbitas aproximadas, clima e civilizações. Um ano equivale a 365,25 dias.',prior);
    return current;
   };
   const result=advanceYears(years);
   return result&&typeof result.then==='function'?result.then(finish):finish();
  }
  if(['game_settings','game_colonize','space_project'].includes(data.action)){const description=gameAction(body,state,data);log(body,state,data.action,description,prior);return body;}
  if(e.model==='giant'&&['water','atmosphere','sphere'].includes(data.action))throw new Error('Use os controles de atmosfera gigante; não há superfície para depositar água.');
  if(data.action==='thermal_pulse'){
   const delta=finite(data.delta_k,'Variação térmica',-500,500),next=e.temperature_k+delta;
   if(next<2.725||next>2000)throw new Error('O pulso deve manter a temperatura entre 2,725 e 2000 K.');
   e.temperature_k=next;
   settleCO2(body);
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
  }else if(data.action==='orbital_sunshade'){
   if(e.model==='giant')throw new Error('O para-sol requer uma superfície rochosa ou gelada.');
   const blocked=finite(data.blocked_percent,'Luz solar bloqueada',0,100);
   promote(body,state);e.sunshade_percent=blocked;e.condensed_co2_bar??=0;
   log(body,state,'orbital_sunshade',blocked?'Para-sol orbital aberto com '+blocked+'% de bloqueio.':'Para-sol orbital recolhido.',prior);
  }else if(data.action==='orbital_mirrors'){
   if(e.model==='giant')throw new Error('Os espelhos requerem uma superfície rochosa ou gelada.');
   const gain=finite(data.gain_percent,'Luz adicional',0,400);
   promote(body,state);e.mirror_gain_percent=gain;
   const next=analyse(body,state);
   log(body,state,'orbital_mirrors',`Espelhos orbitais: +${gain}% de luz estelar. Temperatura de destino: ${(next.equilibrium_k-273.15).toFixed(1)} °C. Pressão seca: ${e.dry_pressure_bar.toPrecision(3)} bar.`,prior);
  }else if(data.action==='sphere'&&data.material!=='water'){
   const names={oxygen:'O₂',nitrogen:'N₂',co2:'CO₂'};
   if(!Object.hasOwn(names,data.material))throw new Error('Material de esfera desconhecido.');
   const mass=finite(data.mass_kg,'Massa da esfera',1,1e30);
   const delta=mass*gasBarPerKg(body),pressure=e.dry_pressure_bar+delta;
   if(pressure+(e.condensed_co2_bar||0)>200)throw new Error(`Lançamento recusado. Com todo o gás na atmosfera, a pressão seca chegaria a ${(pressure+(e.condensed_co2_bar||0)).toPrecision(4)} bar. O limite é 200 bar; a atmosfera já tem ${e.dry_pressure_bar.toPrecision(4)} bar.`);
   if(mass>e.base_mass_kg*.01)throw new Error(`Lançamento recusado. Neste mundo, use uma esfera de até ${(e.base_mass_kg*.01).toPrecision(3)} kg (1% da massa inicial).`);
   const oldPressure=e.dry_pressure_bar;
   const c=gameEnsure(body),oxygen=(c.oxygen_percent*e.dry_pressure_bar+(data.material==='oxygen'?100*delta:0))/pressure;
   promote(body,state);body.mass+=mass/MSUN;e.dry_pressure_bar=pressure;c.oxygen_percent=clamp(oxygen,0,100);
   if(data.material==='co2')e.added_co2_bar=(e.added_co2_bar??0)+delta;
   settleCO2(body);
   const next=analyse(body,state);
   log(body,state,'sphere',`Esfera de ${names[data.material]} entregue. Pressão seca: ${oldPressure.toPrecision(4)} → ${e.dry_pressure_bar.toPrecision(4)} bar. O₂ no ar: ${c.oxygen_percent.toPrecision(3)}%; pressão parcial de O₂: ${(c.oxygen_percent*e.dry_pressure_bar/100).toPrecision(3)} bar. Temperatura de destino: ${metrics.equilibrium_k.toFixed(1)} → ${next.equilibrium_k.toFixed(1)} K.`,prior);
  }else if(data.action==='water'||data.action==='sphere'){
   const amount=finite(data.action==='sphere'?data.mass_kg:data.liters,'Água em litros',1,1e30),temperature=finite(data.water_temperature_c??20,'Temperatura da água em °C',.01,99)+273.15;
   if(e.added_water_liters+amount>e.base_mass_kg*.01)throw new Error('A água adicionada excederia 1% da massa inicial do corpo. Essa transformação está fora do modelo de superfície.');
   promote(body,state);const heat=amount*4184;
   e.temperature_k+=(temperature-e.temperature_k)*heat/(metrics.capacity_j_k+heat);e.water_liters+=amount;e.added_water_liters+=amount;
   body.mass+=amount/MSUN;body.radius=Math.cbrt(body.radius**3+3*amount/(4*Math.PI*1e12));
   settleCO2(body);
   log(body,state,data.action==='sphere'?'sphere':'water',`Água depositada suavemente: ${amount.toExponential(3)} litros. Estado predominante: ${analyse(body,state).phase}.`,prior);
  }else if(data.action==='atmosphere'){
   const pressure=finite(data.pressure_bar,'Pressão seca em bar',0,200),greenhouse=finite(data.greenhouse_k,'Aquecimento atmosférico de referência',0,2000),albedo=finite(data.albedo,'Albedo',0,.95);
   promote(body,state);Object.assign(e,{dry_pressure_bar:pressure,greenhouse_k:greenhouse,added_co2_bar:0,condensed_co2_bar:0,native_co2_bar:0,albedo});
   log(body,state,'atmosphere','Parâmetros de atmosfera e reflexão alterados; o novo equilíbrio é atingido gradualmente.',prior);
  }else if(data.action==='meteor'){
   const comet=data.projectile_type==='comet',composition=projectileComposition(data.composition,data.projectile_type);
   const diameter=finite(data.diameter_km,'Diâmetro em km',.001,2000),density=finite(data.density,'Densidade em kg/m³',100,20000),speed=finite(data.speed_kms,'Velocidade de lançamento em km/s',.1,200),radius=diameter/2,mass=4/3*Math.PI*(radius*1000)**3*density;
   if(mass>body.mass*MSUN*.01||radius>body.radius*.2)throw new Error('Este projétil é grande demais para o modelo local. Reduza seu diâmetro ou densidade.');
   if(state.bodies.length>=1000||state.bodies.filter(b=>!b.catalog).length+(body.catalog?2:1)>60)throw new Error('Limite de corpos atingido.');
   const targeted='latitude_deg'in data||'longitude_deg'in data;
   const latitude=targeted?finite(data.latitude_deg,'Latitude',-90,90):0,longitude=targeted?finite(data.longitude_deg,'Longitude',-180,180):0;
   promote(body,state);const distance=meteorLaunchDistance(body,state,radius)/(AU/1000),id=`meteor-${Date.now()}-${Math.random().toString(36).slice(2)}`;
   const flight=radialFlightDays(body,distance*(AU/1000),body.radius+radius,speed),normal=targeted?surfaceNormal(body,latitude,longitude,state.time+flight):[1,0,0];
   state.bodies.push({id,composition,name:comet?'Cometa experimental':'Meteoro experimental',kind:comet?'comet':'asteroid',parent:body.id,mass:mass/MSUN,radius,color:comet?'#a6eaff':'#ff9858',position:body.position.map((v,k)=>v+normal[k]*distance),velocity:body.velocity.map((v,k)=>v-normal[k]*speed*86400/(AU/1000))});
   state.collisions=true;state.paused=false;state.speed=.1;
   log(body,state,'meteor',targeted?`${comet?'Cometa':'Meteoro'} lançado para latitude ${latitude.toFixed(2)}°, longitude ${longitude.toFixed(2)}°. Rotação prevista na chegada; perturbações podem desviar o contato.`:`${comet?'Cometa':'Meteoro'} lançado. Materiais e calor serão depositados na colisão.`,prior,{projectile:id});
  }else throw new Error('Experimento desconhecido.');
  return body;
 }
 function projectileComposition(raw,type){
  const value=raw??(type==='comet'?{water:70,rock:25,metal:5}:type==='metal'?{water:0,rock:10,metal:90}:{water:0,rock:100,metal:0});
  const result={};for(const key of ['water','rock','metal'])result[key]=finite(value[key],'Composição (%)',0,100);
  if(Math.abs(result.water+result.rock+result.metal-100)>1e-6)throw new Error('A composição deve somar 100%.');
  return result;
 }
 // Impact ages always use simulated days. The renderer and the workbench
 // share the same local cooling, wave travel and atmospheric mixing clocks.
 function impactSites(body){
  const e=body.environment;
  return (e?.model==='giant'?e.impact_storms:e?.craters)||[];
 }
 function impactState(body,site,time){
  const e=body.environment,years=e?.civilization?.years;
  const age=Math.max(0,time-site.time,site.game_years!=null&&years!=null?(years-site.game_years)*YEAR_DAYS:0);
  const ice=(site.composition?.water||0)/100,metal=(site.composition?.metal||0)/100;
  const power=-Math.expm1(-((site.energy_j/6e22)**.32));
  const coolingDays=clamp(.08+12*(site.diameter_km/100)**1.55*(1+.9*metal-.45*ice),.08,36525);
  const heat=site.material?power*Math.exp(-age/coolingDays):Math.min(1,site.energy_j/1e24)*Math.exp(-age/10);
  const mist=Math.exp(-age/vaporDays(e));
  const stormDays=4+65*power;
  const storm=site.material==='gas'?power*Math.exp(-age/stormDays):0;
  // Shallow-water wave on a sphere with a representative, uniform depth.
  // Stop at the antipode: there is no model for coastal run-up or reflection.
  let wave=0,distance=0;
  if(site.material==='water'&&!site.planetary){
   const r=body.radius*1000,g=G*body.mass*MSUN/(r*r);
   const depth=Math.min(3800,e.water_liters/(4000*Math.PI*r*r));
   distance=age*86400*Math.sqrt(g*depth)/r;
   wave=power*Math.exp(-distance*.65)*clamp((Math.PI-distance)/.32,0,1);
  }
  return {age,ice,metal,power,coolingDays,heat,mist,stormDays,storm,wave,distance};
 }
 function heatImpact(body,m,q){
  const e=body.environment;
  if(e.model!=='giant'){
   // At high specific energy entrain progressively deeper rock. Match the
   // deep-shell model at 3% of the remnant and cap it at 70% by mass.
   const mass=body.mass*MSUN,fullMelt=1200*2500+400000;
   const depth=Math.min(1,Math.sqrt(q/(mass*.03*fullMelt)));
   const rise=850+(fullMelt/1200-850)*depth;
   const capacity=Math.min(mass*.7*1200,q/rise);
   if(capacity>m.capacity_j_k){
    const area=4*Math.PI*(body.radius*1000)**2;
    const blanket=-Math.expm1(-e.dry_pressure_bar/10-e.water_liters/(area*10000));
    const loss=30000*(1-blanket)+280*blanket;
    e.impact_thermal={capacity_j_k:capacity,cooling_days:clamp(capacity*2500/(area*loss)/86400,YEAR_DAYS,YEAR_DAYS*1e7),resurfaced:e.impact_thermal?.resurfaced||0};
   }
  }
  const t=e.impact_thermal;
  e.temperature_k=clamp(t?rockTemperature(rockEnthalpy(e.temperature_k)+q/t.capacity_j_k):e.temperature_k+q/m.capacity_j_k,2.725,1e7);
  settleCO2(body);
  if(t)t.resurfaced=Math.max(t.resurfaced,meltFraction(e.temperature_k));
 }
 function returnHeat(body,state,{packet,time}){
  const f=packet.stream,batch=(f||packet.debris).batch;
  const site=impactSites(body).find(s=>s.ejecta?.batch===batch);
  if(!site)return;
  const budget=site.ejecta,kg=packet.mass*MSUN;
  // Ballistic fallback returns at its launch speed. For the inner disk use
  // a near-surface circular speed. Mass and momentum are handled by the orbit
  // engine already. No extra explosion, water delivery or biological hit.
  const speed2=f?(Math.hypot(...f.launch)*AU/86400)**2:G*body.mass*MSUN/(body.radius*1000);
  const share=kg/Math.max(kg,budget.fallback_kg+budget.orbit_kg);
  const q=Math.min(.03*.5*kg*speed2,.02*site.energy_j*share);
  budget[f?'returned_kg':'rain_kg']+=kg;
  budget.heat_j+=q;
  budget.last_day=time;
  heatImpact(body,analyse(body,state),q);
 }
 function impact(body,event,state){
  if(!supported(body)||!(event.energy_j>0))return;
  const second=!!event.second_survivor&&event.second_survivor===body.id;
  const contact=event.pre_contact,original=second?contact?.projectile:contact?.target;
  const projectile=second?contact?.target:contact?.projectile;
  const normal=(event.normal||[1,0,0]).map(v=>second?-v:v);
  const incoming=event.incoming_kms?.map(v=>second?-v:v);
  const drift=incoming?window.OrbitaCollisions.downrange(normal,incoming):null;
  const incidence=Math.min(1,drift?Math.hypot(...drift):0);
  const grazing=!!event.second_survivor;
  // Equal shares of the dissipated normal energy, never two full impacts.
  const energy=event.energy_j*(grazing?.5:1);
  const e=ensure(body,state),giant=e.model==='giant';
  const intact=original?{...body,mass:original.mass_solar,radius:original.radius_km}:body;
  const prior=before(intact,state,true);
  const material=giant?'gas':(second?contact?.second_material:contact?.material)||'rock';
  const mixture=typeof projectile?.composition==='object'?projectile.composition:null;
  const wet=material==='water'||material==='ice',ice=(mixture?.water||0)/100;
  const water=grazing||giant?0:event.delivered_water_kg||0;
  if(water>0){e.water_liters+=water;e.added_water_liters+=water;}
  const m=analyse(body,state);
  const impactRadius=projectile?.radius_km??event.impactor_radius_km;
  const planetary=!giant&&(event.ejected_mass_solar>0||impactRadius>=body.radius*.08);
  heatImpact(body,m,energy*.1);
  const c=gameEnsure(body),area=4*Math.PI*(body.radius*1000)**2;
  // Population and complex ecosystems are more fragile than sheltered microbes or knowledge.
  const dose=energy/Math.max(1e18,area*2e10),globalDamage=-Math.expm1(-dose);
  c.population*=Math.exp(-dose*(1-.8*c.habitats*(1-c.infrastructure_damage)));
  c.vegetation*=Math.exp(-dose*.6);c.animals*=Math.exp(-dose);
  c.biosphere=Math.sqrt(c.vegetation*c.animals);
  c.evolution*=Math.exp(-dose);
  c.space.health*=Math.exp(-dose*.1);
  c.recovery_years=Math.min(1e8,c.recovery_years+200000*globalDamage+500000*Math.log1p(dose));
  c.microbial_life*=Math.exp(-energy/Math.max(1e18,area*3e12));
  c.technology=Math.max(0,c.technology-globalDamage*(.2+.8*globalDamage));
  c.ecological_stress=1-(1-c.ecological_stress)*(1-globalDamage);
  c.infrastructure_damage=1-(1-c.infrastructure_damage)*(1-globalDamage*.95);
  if(c.population<1){c.population=0;c.evolution=0;}
  let vapor=0;
  if(!giant){
   // The liquid/icy target and the projectile both control the plume.
   const air=-Math.expm1(-e.dry_pressure_bar/.05);
   const minerals=(1-.65*ice)*(wet?.22:1)*(1-.35*incidence**2);
   const injection=-Math.expm1(-energy*minerals/(area*1e9))*air;
   e.impact_dust=1-(1-(e.impact_dust||0))*(1-injection);
   if(wet||water>0){
    const hot=analyse(body,state);
    const available=hot.liquid_liters+hot.ice_liters;
    const budget=energy*(wet?.045:.025)/(hot.ice_liters?2.834e6:2.5e6);
    vapor=Math.min(available,budget,wet?Infinity:water);
    if(vapor>0)e.impact_vapor_kg=(e.impact_vapor_kg||0)+vapor;
   }
  }
  const site={time:event.time,game_years:c.years,normal,energy_j:energy,material,planetary,grazing,
   source:event.names?.[second?0:1]||'Projétil',speed_kms:event.speed_kms,water_kg:water,vapor_kg:vapor,
   ...(event.id?{event_id:event.id}:{}),...(mixture?{composition:{...mixture}}:{}),...(drift?{downrange:drift}:{})};
  if(event.ejecta_batch&&event.ejecta_budget){
   const {fallback,orbit,escape}=event.ejecta_budget;
   site.ejecta={batch:event.ejecta_batch,fallback_kg:fallback.mass*MSUN,orbit_kg:orbit.mass*MSUN,
    escape_kg:escape.mass*MSUN,returned_kg:0,rain_kg:0,heat_j:0};
  }
  if(giant){
   event.crater_km=0;
   site.diameter_km=body.radius*clamp(.12*(energy/1e23)**.16,.018,.58);
   (e.impact_storms??=[]).push(site);e.impact_storms=e.impact_storms.slice(-8);
   log(body,state,'impact','O choque aqueceu a coluna de gás. A mancha de vapor e partículas se espalha pelas faixas de nuvens.',prior,{energy_j:energy,crater_km:0});return;
  }
  const diameter=impactRadius*2,velocity=event.speed_kms*1000;
  const density=second?originalDensity(projectile):event.impactor_density||3000;
  const crater=1.3*1.161*(density/3000)**(1/3)*(diameter*1000)**.78*velocity**.44*Math.max(m.gravity,.001)**(-.22)/1000;
  const scar=event.ejected_mass_solar>0?body.radius*Math.min(.9,2*Math.cbrt(event.ejected_mass_solar/(body.mass+event.ejected_mass_solar))):0;
  // Oblique strikes disperse material downrange instead of digging as deeply.
  site.diameter_km=scar||Math.min(crater,body.radius*.9)*(1-.45*incidence**2);
  if(!second)event.crater_km=site.diameter_km;
  if(scar)site.fracture_radius=clamp(scar/body.radius*1.3,.32,.85);
  e.craters.push(site);e.craters=e.craters.slice(-16);
  const damage=globalDamage<.001?'Efeito local':globalDamage<.15?'Efeito regional':globalDamage<.7?'Catástrofe global':'Impacto extremo';
  const result=grazing?'Contato rasante. Os dois mundos sobreviveram e dividiram o calor do choque.':planetary?'A rocha aquecida esfria gradualmente.':wet?'Vapor e material ejetado retornam à superfície conforme a temperatura.':'O material ejetado assenta e a rocha esfria.';
  log(body,state,'impact',damage+'. '+result+(water?' Água incorporada de '+water.toExponential(3)+' kg.':''),prior,{energy_j:energy,crater_km:site.diameter_km});
 }
 function originalDensity(record){
  return record.mass_solar*MSUN/(4/3*Math.PI*(record.radius_km*1000)**3);
 }
 function validateSite(x,gas=false){
  if(!x||!Array.isArray(x.normal)||x.normal.length!==3)throw new Error('Normal do impacto inválida.');
  const site={time:finite(x.time,'Tempo',0,1e10),normal:x.normal.map(v=>finite(v,'Normal',-1,1)),
   diameter_km:finite(x.diameter_km,'Extensão do impacto',0,1e9),energy_j:finite(x.energy_j,'Energia',0,1e50)};
  if(x.game_years!=null)site.game_years=finite(x.game_years,'Anos de jogo',0,1e15);
  if(x.fracture_radius!=null)site.fracture_radius=finite(x.fracture_radius,'Fratura',.01,.95);
  if(x.downrange!=null){
   if(!Array.isArray(x.downrange)||x.downrange.length!==3||!x.downrange.every(Number.isFinite)||Math.hypot(...x.downrange)>1.000001)throw new Error('Direção do impacto inválida.');
   site.downrange=[...x.downrange];
  }
  // Old crater records lack a material and retain the original cooling law.
  if(x.material==null&&!gas)return site;
  if(!(gas?x.material==='gas':['rock','water','ice','metal','mixed'].includes(x.material))||
   typeof x.planetary!=='boolean'||typeof x.grazing!=='boolean'||Math.abs(Math.hypot(...site.normal)-1)>1e-5)throw new Error('Marca de impacto inválida.');
  Object.assign(site,{material:x.material,planetary:x.planetary,grazing:x.grazing,source:String(x.source||'Projétil').slice(0,40),
   speed_kms:finite(x.speed_kms,'Velocidade de impacto',0,1e12),water_kg:finite(x.water_kg,'Água entregue',0,1e30),vapor_kg:finite(x.vapor_kg,'Vapor do impacto',0,1e30)});
  if(x.composition!=null)site.composition=projectileComposition(x.composition);
  if(x.event_id!=null)site.event_id=String(x.event_id).slice(0,80);
  if(x.ejecta!=null){
   const d=x.ejecta;
   if(typeof d.batch!=='string'||!d.batch||d.batch.length>80)throw new Error('Lote de ejeção inválido.');
   const budget=site.ejecta={batch:d.batch};
   for(const name of ['fallback_kg','orbit_kg','escape_kg'])budget[name]=finite(d[name],'Massa ejetada',0,1e33);
   budget.returned_kg=finite(d.returned_kg,'Massa que retornou',0,budget.fallback_kg*1.000001);
   budget.rain_kg=finite(d.rain_kg,'Chuva de magma',0,budget.orbit_kg*1.000001);
   budget.heat_j=finite(d.heat_j,'Calor da reentrada',0,.020001*site.energy_j);
   if(d.last_day!=null)budget.last_day=finite(d.last_day,'Última reentrada',site.time,1e10);
  }
  return site;
 }
 function validate(raw){
  if(!raw||raw.version!==1)throw new Error('Estado ambiental inválido.');
  const e={version:1,impact_dust:finite(raw.impact_dust??0,'Poeira de impacto',0,1)};
  if(raw.impact_thermal!=null){
   const t=raw.impact_thermal;if(!t||typeof t!=='object'||raw.model==='giant')throw new Error('Reservatório de magma inválido.');
   e.impact_thermal={capacity_j_k:finite(t.capacity_j_k,'Capacidade da rocha',1,1e40),cooling_days:finite(t.cooling_days,'Resfriamento da rocha',365.25,365.25*1e7),resurfaced:finite(t.resurfaced,'Crosta refundida',0,1)};
  }
  if(raw.added_co2_bar!=null)e.added_co2_bar=finite(raw.added_co2_bar,'CO₂ adicionado em bar',0,200);
  for(const [key,max] of [['native_co2_bar',200],['condensed_co2_bar',200],['sunshade_percent',100]])if(raw[key]!=null)e[key]=finite(raw[key],key,0,max);
  if(raw.mirror_gain_percent!=null)e.mirror_gain_percent=finite(raw.mirror_gain_percent,'Luz adicional',0,400);
  if(raw.civilization!=null)e.civilization=gameValidate(raw.civilization);
  if(raw.model!=null&&raw.model!=='giant')throw new Error('Modelo ambiental inválido.');
  if(raw.model==='giant'){
   e.model='giant';for(const [key,min,max] of [['internal_flux_w_m2',0,1000],['optical_depth',0,100],['probe_pressure_bar',1,100],['molecular_mass',2,5]])e[key]=finite(raw[key],key,min,max);
   e.family=String(raw.family||'Gigante').slice(0,60);e.composition=String(raw.composition||'H₂ / He').slice(0,160);
  }
  for(const [key,min,max] of [['temperature_k',2.725,1e7],['dry_pressure_bar',0,200],['greenhouse_k',0,2000],['albedo',0,.95],['water_liters',0,1e30],['added_water_liters',0,1e30],['base_water_liters',0,1e30],['base_mass_kg',1,1e33]])e[key]=finite(raw[key],key,min,max);
  if(e.condensed_co2_bar&&(e.model==='giant'||e.dry_pressure_bar+e.condensed_co2_bar>200.000001||e.condensed_co2_bar>(e.native_co2_bar??200)+(e.added_co2_bar||0)+1e-8))throw new Error('Reservatório de CO₂ inválido.');
  if(e.added_water_liters>e.water_liters||e.base_water_liters>e.water_liters)throw new Error('Reservatório de água inválido.');
  if(raw.impact_vapor_kg!=null)e.impact_vapor_kg=finite(raw.impact_vapor_kg,'Vapor excedente',0,e.water_liters);
  if(raw.impact_storms!=null){
   if(e.model!=='giant'||!Array.isArray(raw.impact_storms)||raw.impact_storms.length>8)throw new Error('Manchas atmosféricas inválidas.');
   e.impact_storms=raw.impact_storms.map(s=>validateSite(s,true));
  }
  if(!Array.isArray(raw.history)||raw.history.length>180||!Array.isArray(raw.experiments)||raw.experiments.length>24||!Array.isArray(raw.craters)||raw.craters.length>16)throw new Error('Histórico ambiental inválido.');
  if([...raw.history,...raw.experiments,...raw.craters].some(x=>!x||typeof x!=='object'||Array.isArray(x)))throw new Error('Entrada ambiental inválida.');
  const sample=x=>{
   if(!x||typeof x!=='object'||Array.isArray(x))throw new Error('Amostra ambiental inválida.');
   const value={temperature_k:finite(x.temperature_k,'Temperatura',2.725,1e7),water_liters:finite(x.water_liters,'Água',0,1e30),pressure_bar:finite(x.pressure_bar,'Pressão',0,1e10)};
   for(const key of ['liquid_liters','impact_vapor_kg'])if(x[key]!=null)value[key]=finite(x[key],key,0,value.water_liters);
   for(const [key,max] of [['population',1e15],['biosphere',1],['microbial_life',1],['technology',6],['habitability',100],['chance',100],['impact_dust',1],['ecological_stress',1],['infrastructure_damage',1],['game_years',1e15]])if(x[key]!=null)value[key]=finite(x[key],key,0,max);
   if(x.visual!=null){const v=x.visual;if(!v||!v.environment||!Array.isArray(v.environment.experiments)||v.environment.experiments.length||!Array.isArray(v.environment.history)||v.environment.history.length)throw new Error('Comparação visual inválida.');
    value.visual={radius:finite(v.radius,'Raio anterior',.001,1e9),mass:finite(v.mass,'Massa anterior',1e-30,1e5),environment:validate(v.environment)};}
   return value;
  };
  e.history=raw.history.map(x=>({time:finite(x.time,'Tempo',0,1e10),...(x.game_years!=null?{game_years:finite(x.game_years,'Anos de jogo',0,1e15)}:{}),...sample(x)}));
  e.experiments=raw.experiments.map(x=>{if(!['orbital_sunshade','orbital_mirrors','sphere','water','atmosphere','giant_atmosphere','meteor','impact','game_evolve','game_settings','game_colonize','thermal_pulse','seed_life','space_project'].includes(x.type))throw new Error('Experimento salvo inválido.');const result={id:String(x.id||'').slice(0,100),type:x.type,time:finite(x.time,'Tempo',0,1e10),description:String(x.description||'').slice(0,500),before:sample(x.before),...(x.after!=null?{after:sample(x.after)}:{})};for(const key of ['energy_j','crater_km'])if(x[key]!=null)result[key]=finite(x[key],key,0,1e50);if(x.thermal_energy_j!=null)result.thermal_energy_j=finite(x.thermal_energy_j,'Energia térmica',-1e50,1e50);if(x.projectile)result.projectile=String(x.projectile).slice(0,100);return result;});
  e.craters=raw.craters.map(x=>validateSite(x));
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
 const GAME_FACTOR_TARGETS={
  temperature:{center:288.15,tolerance:3},
  pressure:1.1,
  water:10000, // Liquid liters per square meter of the entire surface.
  oxygen:{center:21,tolerance:2}, // Partial pressure in hundredths of a bar.
  gravity:{center:9.81,tolerance:1}
 };
 const bandScore=(value,{center,tolerance},width)=>Math.exp(-((Math.max(0,Math.abs(value-center)-tolerance)/width)**2));
 const oxygenPressure=(body,c)=>c.oxygen_percent*body.environment.dry_pressure_bar;
 const liquidWaterTarget=body=>4*Math.PI*(body.radius*1000)**2*GAME_FACTOR_TARGETS.water;
 function gameMetrics(body,state){
  const c=gameEnsure(body),m=analyse(body,state),targets=GAME_FACTOR_TARGETS;
  const temperature=bandScore(m.temperature_k,targets.temperature,45);
  const pressure=Math.exp(-(Math.max(0,Math.abs(Math.log(Math.max(m.pressure_bar,1e-12)))-Math.log(targets.pressure))**2)/3);
  const water=Math.min(1,m.liquid_liters/liquidWaterTarget(body));
  const oxygen=bandScore(oxygenPressure(body,c),targets.oxygen,15),gravity=bandScore(m.gravity,targets.gravity,18);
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
  // In a long post-impact jump the orbit integrator supplies a fixed
  // climate for this interval. On unpopulated, hostile bodies all changes
  // are exponential decays. Keep the normal history cadence in closed form.
  if(!evolveClimate&&years>10&&c.population===0){
   const m=gameMetrics(body,state),q=m.chance/100;
   if(q===0){
    const elapsed=years*(.45-q);
    c.vegetation*=Math.exp(-elapsed/100);
    c.animals*=Math.exp(-elapsed/30);
    c.microbial_life*=Math.exp(-elapsed/(m.factors.temperature>.01?3000:300));
    c.oxygen_percent*=Math.exp(-years/100000);
    c.biosphere=Math.sqrt(c.vegetation*c.animals);
    advanceSpace(body,state,years,m);
    const end=c.years+years;
    while(c.years<end-1e-9){
     const until=c.history.at(-1).years+interval-c.years;
     c.years=Math.min(end,c.years+Math.max(1,Math.ceil((until-1e-9)/10))*10);
     if(c.years-c.history.at(-1).years>=interval-1e-9)c.history.push({years:c.years,population:0,technology:c.technology,habitability:0});
    }
    c.history=c.history.slice(-120);
    return;
   }
  }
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

 window.OrbitaLab={impactSites,impactState,gasBarPerKg,formImpactMoon,SPACE_PROJECTS,spaceStatus,spacePower,projectileComposition,YEAR_DAYS,GAME_FACTOR_TARGETS,oxygenPressure,liquidWaterTarget,gameExplanation,visualSnapshot,rotationProfile,surfaceNormal,radialFlightDays,gameEnsure,gameMetrics,gameAdvance,giant,supported,ensure,analyse,advance,apply,impact,validate};
})();

// Shared expedition clock, orbital settlements and a ledger of visited systems.
(() => {
 const COST=250000,SPEED=.1,YEAR=365.25,PC_LY=3.26156,LSUN=3.828e26;
 const PROJECTS=[
  {id:'industry',name:'Indústria orbital',cost:10000,years:100,requires:null},
  {id:'collectors',name:'Coletores estelares',cost:100000,years:1000,requires:'industry'},
  {id:'dyson',name:'Enxame de Dyson',cost:1000000,years:5000,requires:'collectors'}
 ];
 const SECTORS=Array.from({length:12},(_,i)=>({id:'sector-'+i,name:['Orion','Perseu','Cisne','Lira','Águia','Sagitário','Escudo','Centauro','Carina','Vela','Norma','Auriga'][i],stars:1e9,years:100000+i*10000,cost:1500000}));
 const fresh=()=>({version:1,days:0,systems:[],missions:[],sectors:[],campaign:false});
 const seed=()=>({industry:10000,projects:{},active:null});
 const validNumber=(v,max=1e60)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max;
 const luminosity=id=>id==='sun'?1:window.ORBITA_STAR_CATALOG?.planetary_systems.find(s=>s.star_id===id)?.luminosity_solar??0;
 const baseFor=(state,id)=>state.interstellar?.missions.find(m=>m.target===id&&m.status==='outpost');
 const claim=m=>m?.status==='outpost'?.001*(m.base?.projects.collectors||0)+.5*(m.base?.projects.dyson||0):0;
 function validate(raw){
  if(raw==null)return fresh();
  const fail=()=>{throw new Error('Civilização interestelar inválida.');};
  if(raw.version!==1||!validNumber(raw.days,1e12)||!Array.isArray(raw.systems)||raw.systems.length>100||!Array.isArray(raw.missions)||raw.missions.length>100)fail();
  const ids=new Set(),targets=new Set();
  const id=v=>typeof v==='string'&&v.length>0&&v.length<=80;
  const systems=raw.systems.map(s=>{
   if(!s||!id(s.id)||ids.has(s.id)||!validNumber(s.power_w)||!validNumber(s.population,1e18))fail();ids.add(s.id);
   const result={id:s.id,power_w:s.power_w,population:s.population};
   if(s.stellar_power_w!=null){for(const key of ['stellar_power_w','claim','healthy_claim','luminosity_w'])if(!validNumber(s[key]))fail();if(s.stellar_power_w>s.power_w*1.000001||s.healthy_claim>s.claim)fail();for(const key of ['stellar_power_w','claim','healthy_claim','luminosity_w'])result[key]=s[key];}
   return result;
  });
  const missions=raw.missions.map(m=>{
   if(!m||!id(m.origin)||!id(m.target)||m.origin===m.target||targets.has(m.target)||!validNumber(m.departure,raw.days)||!validNumber(m.arrival,1e12)||m.arrival<=m.departure||!validNumber(m.distance_ly,1e8)||m.distance_ly<=0||Math.abs((m.arrival-m.departure)-m.distance_ly/SPEED*YEAR)>Math.max(1e-5,Number.EPSILON*m.arrival*4)||!['flight','outpost'].includes(m.status)||(m.status==='outpost')!==(m.arrival<=raw.days))fail();
   const base=m.base??seed();
   if(!base||!validNumber(base.industry,2000000)||!base.projects||typeof base.projects!=='object'||Array.isArray(base.projects)||!['industry','collectors','dyson',null].includes(base.active))fail();
   const projects={};
   for(const [key,value] of Object.entries(base.projects)){if(!PROJECTS.some(p=>p.id===key)||!validNumber(value,1))fail();projects[key]=value;}
   for(const p of PROJECTS)if((Object.hasOwn(projects,p.id)||base.active===p.id)&&p.requires&&projects[p.requires]!==1)fail();
   if(base.active!==null&&(!Object.hasOwn(projects,base.active)||projects[base.active]>=1))fail();
   if(m.status==='flight'&&(Object.keys(projects).length||base.active!==null||base.industry!==10000))fail();
   const light=m.luminosity_solar??luminosity(m.target);if(!validNumber(light,1e8))fail();
   targets.add(m.target);return {origin:m.origin,target:m.target,departure:m.departure,arrival:m.arrival,distance_ly:m.distance_ly,status:m.status,luminosity_solar:light,base:{industry:base.industry,projects,active:base.active}};
  });
  const sectors=raw.sectors??[];if(!Array.isArray(sectors)||sectors.length>12||typeof (raw.campaign??false)!=='boolean')fail();
  const seen=new Set();
  const validated=sectors.map(x=>{
   const def=SECTORS.find(d=>d.id===x?.id),origin=missions.find(m=>m.target===x?.origin&&m.status==='outpost');
   if(!def||seen.has(x.id)||!origin||origin.base.projects.dyson!==1||!validNumber(x.progress,1)||!validNumber(x.started,raw.days))fail();
   seen.add(x.id);return {id:x.id,origin:x.origin,progress:x.progress,started:x.started};
  });
  return {version:1,days:raw.days,systems,missions,sectors:validated,campaign:raw.campaign??false};
 }
 function advanceBase(m,years){
  const b=m.base;if(m.luminosity_solar<=0||years<=0)return;
  const p=PROJECTS.find(p=>p.id===b.active),before=b.projects.industry||0;
  const factoryTime=p?.id==='industry'?Math.min(years,(1-before)*p.years):years;
  b.industry=Math.min(2000000,b.industry+factoryTime*(before>=1?1000:100)+(years-factoryTime)*1000);
  if(p){b.projects[p.id]=Math.min(1,b.projects[p.id]+years/p.years);if(b.projects[p.id]>=1)b.active=null;}
 }
 function update(state,days=0){
  const net=state.interstellar??=fresh(),old=net.days;net.days+=Math.max(0,days);
  const id=state.system_id||'sun',star=state.bodies.find(b=>b.id==='sun'&&b.kind==='star');
  for(const m of net.missions){
   m.base??=seed();m.luminosity_solar??=luminosity(m.target);
   if(m.target===id)m.luminosity_solar=star?(star.luminosity_solar??1):0;
   if(net.days>=m.arrival){m.status='outpost';advanceBase(m,Math.max(0,net.days-Math.max(old,m.arrival))/YEAR);}
  }
  net.sectors??=[];
  for(const sector of net.sectors){const origin=baseFor(state,sector.origin);if(origin?.luminosity_solar>0)sector.progress=Math.min(1,sector.progress+Math.max(0,net.days-Math.max(old,sector.started))/YEAR/SECTORS.find(d=>d.id===sector.id).years);if(sector.progress>1-1e-12)sector.progress=1;}
  let power_w=0,population=0,localClaim=0,healthy=0;
  for(const b of state.bodies){if(!b.environment?.civilization)continue;const c=window.OrbitaLab.gameEnsure(b),p=c.space.projects,fraction=.001*(p.collectors||0)+.5*(p.dyson||0);localClaim+=fraction;if(c.population<1)continue;population+=c.population;healthy+=fraction*c.space.health;power_w+=window.OrbitaLab.gameMetrics(b,state).power_w;}
  const light=(star?(star.luminosity_solar??1):0)*LSUN,scale=Math.min(1,.6/Math.max(1e-12,localClaim+claim(baseFor(state,id))));
  const values={power_w,population,claim:localClaim,healthy_claim:healthy,luminosity_w:light,stellar_power_w:light*healthy*scale};
  const record=net.systems.find(s=>s.id===id);if(record)Object.assign(record,values);else net.systems.push({id,...values});
  return net;
 }
 function basePower(state,m){
  if(m?.status!=='outpost')return 0;
  const record=state.interstellar?.systems.find(s=>s.id===m.target),fraction=claim(m);
  return (m.luminosity_solar??luminosity(m.target))*LSUN*fraction*Math.min(1,.6/Math.max(1e-12,fraction+(record?.claim||0)));
 }
 function metrics(state){
  const net=state.interstellar||fresh();let power_w=0;
  for(const s of net.systems){const fraction=claim(baseFor(state,s.id)),scale=Math.min(1,.6/Math.max(1e-12,(s.claim||0)+fraction));power_w+=s.stellar_power_w==null?s.power_w:Math.max(0,s.power_w-s.stellar_power_w)+s.luminosity_w*s.healthy_claim*scale;}
  for(const m of net.missions)power_w+=basePower(state,m);
  const sectorStars=(net.sectors||[]).reduce((sum,s)=>sum+s.progress*SECTORS.find(d=>d.id===s.id).stars,0);
  power_w+=sectorStars*.501*LSUN;
  return {sectorStars,sectors:(net.sectors||[]).filter(s=>s.progress===1).length,power_w,kardashev:power_w>0?(Math.log10(power_w)-6)/10:null,inhabited:net.systems.filter(s=>s.population>=1).length,outposts:net.missions.filter(m=>m.status==='outpost').length};
 }
 function projectStatus(state,target){
  const m=baseFor(state,target);return PROJECTS.map(p=>{
   const progress=m?.base.projects[p.id]||0,b=m?.base;
   const reason=!m?'Aguarde a chegada da nave.':progress>=1?'Concluído':b.active===p.id?'Em construção':m.luminosity_solar<=0?'Requer estrela ativa':b.active?'Outra obra em andamento':p.requires&&b.projects[p.requires]!==1?'Conclua '+PROJECTS.find(x=>x.id===p.requires).name:!Object.hasOwn(b.projects,p.id)&&b.industry<p.cost?'Indústria insuficiente':'';
   return {...p,progress,reason};
  });
 }
 function build(state,data){
  const m=baseFor(state,data.target);if(!m)throw new Error('Posto orbital não encontrado.');
  if(data.project==='pause'){m.base.active=null;return;}
  const p=projectStatus(state,data.target).find(p=>p.id===data.project);
  if(!p||p.reason)throw new Error(p?.reason||'Projeto desconhecido.');
  if(!Object.hasOwn(m.base.projects,p.id)){m.base.industry-=p.cost;m.base.projects[p.id]=0;}
  m.base.active=p.id;
 }
 function launchOrigin(state,source){
  let best={progress:-1,reason:'Desenvolva um mundo com Dyson completo ou entre num sistema com um posto Dyson.'};
  for(const body of state.bodies){
   if(!body.environment?.civilization||(source&&body.id!==source))continue;
   const c=window.OrbitaLab.gameEnsure(body),m=window.OrbitaLab.gameMetrics(body,state);
   const gates=[
    [c.population>=1e6,'Alcance 1 milhão de habitantes'],
    [m.support>.5,'Restaure as condições de suporte'],
    [c.space.projects.dyson>=1,'Complete o enxame de Dyson'],
    [m.kardashev>=2,'Alcance Kardashev 2'],
    [c.space.industry>=COST,'Acumule 250.000 pontos industriais']
   ];
   const missing=gates.findIndex(([passed])=>!passed);
   if(missing===-1)return {source:body.id,reason:''};
   if(missing>best.progress)best={progress:missing,reason:gates[missing][1]+' em '+body.name+'.'};
  }
  const base=baseFor(state,state.system_id||'sun');
  if(base&&(!source||source==='outpost')){
   if(base.base.projects.dyson===1&&base.luminosity_solar>0){
    if(base.base.industry>=COST)return {source:'outpost',reason:''};
    return {reason:'Acumule 250.000 pontos industriais no posto orbital.'};
   }
   if(best.progress<3)return {reason:base.luminosity_solar<=0?'O posto precisa de uma estrela ativa.':'Complete o enxame de Dyson no posto orbital.'};
  }
  return {reason:best.reason};
 }
 function quote(state,target,source){
  const origin=state.system_id||'sun',catalog=window.ORBITA_STAR_CATALOG;
  const allowed=id=>id==='sun'||catalog?.planetary_systems.some(s=>s.star_id===id);
  const point=id=>id==='sun'?[0,0,0]:catalog?.stars.find(s=>s.id===id)?.equatorial_pc;
  const a=point(origin),b=point(target);let reason='';
  if(!allowed(target)||!allowed(origin)||!a||!b||target===origin)reason='Escolha outro sistema explorável.';
  else if(state.interstellar?.missions.some(m=>m.target===target))reason='Este destino já tem uma expedição ou posto.';
  else if(state.interstellar?.systems.some(s=>s.id===target&&s.population>=1))reason='Este sistema já é habitado.';
  const launch=launchOrigin(state,source);
  if(!reason)reason=launch.reason;
  const distance_ly=a&&b?Math.hypot(...a.map((v,i)=>v-b[i]))*PC_LY:0;
  if(!reason&&distance_ly<=0)reason='Distância de catálogo insuficiente para esta rota.';
  return {reason,source:launch.source,distance_ly,years:distance_ly/SPEED,cost:COST};
 }
 function launch(state,data){
  const q=quote(state,data.target,data.source);if(q.reason)throw new Error(q.reason);
  const net=state.interstellar??=fresh();if(net.missions.length>=100)throw new Error('Limite de expedições atingido.');
  if(q.source==='outpost')baseFor(state,state.system_id||'sun').base.industry-=COST;
  else state.bodies.find(b=>b.id===q.source).environment.civilization.space.industry-=COST;
  net.missions.push({origin:state.system_id||'sun',target:data.target,departure:net.days,arrival:net.days+q.years*YEAR,distance_ly:q.distance_ly,status:'flight',luminosity_solar:luminosity(data.target),base:seed()});
 }
 // Galactic regions aggregate stars outside the individually simulated catalogue.
 function sectorStatus(state){
  const net=state.interstellar||fresh(),ready=net.missions.filter(m=>m.status==='outpost'&&m.base.projects.dyson===1&&m.luminosity_solar>0);
  return SECTORS.map((d,i)=>{
   const owned=net.sectors?.find(s=>s.id===d.id);
   const sources=ready.filter(m=>!(net.sectors||[]).some(s=>s.origin===m.target&&s.progress<1));
   const source=sources.find(m=>m.base.industry>=d.cost);
   const adjacent=i===0||(net.sectors||[]).some(s=>s.progress===1&&(s.id==='sector-'+((i+11)%12)||s.id==='sector-'+((i+1)%12)));
   const reason=owned?(owned.progress===1?'Integrado':'Expansão em andamento'):ready.length<3?'Conclua Dyson em 3 postos':!adjacent?'Integre um setor vizinho':!sources.length?'Estaleiros ocupados':!source?'Acumule 1.500.000 pontos em um posto Dyson':'';
   return {...d,progress:owned?.progress||0,owned:!!owned,origin:owned?.origin,source:source?.target,reason};
  });
 }
 function conquer(state,data){
  const q=sectorStatus(state).find(s=>s.id===data.target);if(!q||q.reason)throw new Error(q?.reason||'Setor desconhecido.');
  baseFor(state,q.source).base.industry-=q.cost;
  (state.interstellar.sectors??=[]).push({id:q.id,origin:q.source,progress:0,started:state.interstellar.days});
 }
 function startCampaign(state){
  const net=state.interstellar??=fresh();
  if(net.campaign||net.missions.length||net.sectors?.length)throw new Error('A expansão já começou. Continue a campanha atual.');
  if((state.system_id||'sun')!=='sun'||!state.bodies.some(b=>b.id==='sun'&&b.kind==='star'))throw new Error('Entre no Sistema Solar com o Sol presente.');
  const earth=state.bodies.find(b=>b.name==='Terra');if(!earth)throw new Error('A campanha precisa da Terra.');
  const c=window.OrbitaLab.gameEnsure(earth),m=window.OrbitaLab.gameMetrics(earth,state);
  if(c.population<1e6||m.support<=.5)throw new Error('Restaure a população e as condições de suporte da Terra.');
  c.technology=6;c.space={industry:2000000,health:1,active:null,projects:{satellites:1,orbital:1,collectors:1,dyson:1}};
  net.campaign=true;
 }
 function visualProjects(state,id){const m=baseFor(state,id);return m?{outpost:1,shipyard:(state.interstellar.sectors||[]).filter(s=>s.origin===id&&s.progress<1).length,industry:m.base.projects.industry||0,collectors:m.base.projects.collectors||0,dyson:m.base.projects.dyson||0}:{};}
 window.OrbitaInterstellar={fresh,validate,update,metrics,quote,launch,build,projectStatus,basePower,baseFor,claim,visualProjects,sectorStatus,conquer,startCampaign,SECTORS,PROJECTS,COST,SPEED};
})();
