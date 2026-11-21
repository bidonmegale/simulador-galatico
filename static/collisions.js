/* Swept contacts, fusion and a bounded, mass-conserving debris/accretion game model. */
(() => {
  const AU=149597870.7;
  function contact(a0,a1,b0,b1,radius){
    const r=a0.map((x,k)=>x-b0[k]),d=a1.map((x,k)=>(x-a0[k])-(b1[k]-b0[k]));
    const c=r.reduce((s,x)=>s+x*x,0)-radius*radius;if(c<=0)return 0;
    const aa=d.reduce((s,x)=>s+x*x,0),bb=2*r.reduce((s,x,k)=>s+x*d[k],0),disc=bb*bb-4*aa*c;
    if(aa<=1e-40||bb>=0||disc<0)return null;
    const denominator=-bb+Math.sqrt(disc),f=denominator?2*c/denominator:null;
    return f!==null&&f>=0&&f<=1?f:null;
  }
  const G=.0002959122082855911, SOLAR=1.98847e30;
  // Debris packets use the same Kepler approximation as catalogue moons.
  // Equal opposite packets conserve linear momentum at ejection; cooling and
  // accretion are deliberately dissipative gameplay approximations, not SPH.
  // Unit incoming velocity projected into the contact plane. Its magnitude is sin(incidence).
  function downrange(normal,velocity){
    const speed=Math.hypot(...velocity);
    if(!speed)return [0,0,0];
    const radial=normal.reduce((sum,n,k)=>sum+n*velocity[k],0);
    return velocity.map((v,k)=>(v-radial*normal[k])/speed);
  }
  function eject(state,host,projectile,energy,normal,time,oldMass,oldRadius,incoming){
    if(!['planet','moon'].includes(host.kind)||projectile.mass<=0||oldMass<=0||
      !(projectile.disruptive||(projectile.mass>1e-9&&projectile.mass/oldMass>.001)))return 0;
    const count=24;if(state.bodies.length+count>1000)return 0;
    const escape2=2*6.6743e-11*oldMass*SOLAR/(oldRadius*1000);
    const mass=Math.min(host.mass*.35,projectile.mass*.8+energy/(escape2*SOLAR)*.6);
    if(mass<=0)return 0;
    const total=host.mass;host.mass-=mass;host.radius*=Math.cbrt(host.mass/total);
    const u=normal,axis=Math.abs(u[2])<.9?[0,0,1]:[0,1,0];
    const dot=incoming.reduce((sum,x,k)=>sum+x*u[k],0);
    let v=incoming.map((x,k)=>x-dot*u[k]);
    if(Math.hypot(...v)<1e-12)v=[axis[1]*u[2]-axis[2]*u[1],axis[2]*u[0]-axis[0]*u[2],axis[0]*u[1]-axis[1]*u[0]];
    const obliquity=Math.min(1,Math.hypot(...downrange(normal,incoming)));
    const length=Math.hypot(...v);v=v.map(x=>x/length);
    const batch=`debris-${state.collision_count}-${state.bodies.length}-${time.toFixed(8)}`;
    for(let i=0;i<count;i++){
      const group=Math.floor(i/8),a=host.radius/AU*[2.1,3.8,5.6][group],phase=2*Math.PI*(i%8)/8;
      const period=2*Math.PI*Math.sqrt(a*a*a/(G*host.mass)),speed=2*Math.PI*a/period;
      state.bodies.push({id:`${batch}-${i}`,name:group?'Detritos em acreção':'Detritos do anel',kind:'moon',parent:host.id,catalog:true,
        mass:mass/count,radius:Math.cbrt(mass/count*SOLAR/(4/3*Math.PI*3300))/1000,color:'#ffc38a',
        position:u.map((x,k)=>host.position[k]+a*(x*Math.cos(phase)+v[k]*Math.sin(phase))),
        velocity:u.map((x,k)=>host.velocity[k]+speed*(-x*Math.sin(phase)+v[k]*Math.cos(phase))),
        kepler:{a,e:0,mean:phase-2*Math.PI*time/period,period,u:[...u],v:[...v]},
        debris:{batch,group,obliquity,born:time,settle:Math.max(2,period*12),condense:Math.max(30*365.25,period*80)*(group||1)}});
    }
    return mass;
  }
  function evolve(state){
    const groups=new Map();
    for(const b of state.bodies)if(b.debris?.group>0&&state.time-b.debris.born>=b.debris.condense){
      const key=b.parent+':'+b.debris.batch+':'+b.debris.group;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(b);
    }
    for(const packets of groups.values()){
      const first=packets[0];first.mass=packets.reduce((n,b)=>n+b.mass,0);
      first.radius=Math.cbrt(packets.reduce((n,b)=>n+b.radius**3,0));
      // The name is a label, not an identity: successive impacts can each form
      // a "Lua de impacto 1". Keep the parent batch after the packets disappear.
      first.impact_origin={batch:first.debris.batch,group:first.debris.group};
      first.name=`Lua de impacto ${first.debris.group}`;first.color='#d7c5b1';delete first.debris;
      const removed=new Set(packets.slice(1).map(b=>b.id));state.bodies=state.bodies.filter(b=>!removed.has(b.id));state.revision++;
    }
  }
  function validateBody(b){
    const fields={};
    if(b.disruptive!=null){if(typeof b.disruptive!=='boolean')throw new Error('Lançamento inválido.');fields.disruptive=b.disruptive;}
    if(b.impact_origin!=null){
      const origin=b.impact_origin;
      if(b.kind!=='moon'||typeof origin!=='object'||typeof origin.batch!=='string'||!origin.batch.length||origin.batch.length>80||![1,2].includes(origin.group))throw new Error('Origem da lua inválida.');
      fields.impact_origin={batch:origin.batch,group:origin.group};
    }
    if(b.debris!=null){
      const d=b.debris;
      if(!b.catalog||b.kind!=='moon'||!d||typeof d.batch!=='string'||d.batch.length>80||![0,1,2].includes(d.group))throw new Error('Detritos inválidos.');
      for(const key of ['born','settle','condense'])if(typeof d[key]!=='number'||!Number.isFinite(d[key])||d[key]<0||d[key]>1e10)throw new Error('Tempo dos detritos inválido.');
      if(d.settle<=0||d.condense<=0)throw new Error('Evolução dos detritos inválida.');
      if(d.obliquity!=null&&(!Number.isFinite(d.obliquity)||d.obliquity<0||d.obliquity>1))throw new Error('Incidência inválida.');
      fields.debris={...(d.obliquity!=null?{obliquity:d.obliquity}:{}),batch:d.batch,group:d.group,born:d.born,settle:d.settle,condense:d.condense};
    }return fields;
  }
  function fuse(state,starts,dt){
    const events=[];let floorFraction=0;
    for(;;){
      const bodies=state.bodies.filter(b=>!b.catalog);let best=null;
      for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
        const a=bodies[i],b=bodies[j];
        const a0=starts.get(a.id).map((v,k)=>v+floorFraction*(a.position[k]-v)),b0=starts.get(b.id).map((v,k)=>v+floorFraction*(b.position[k]-v));
        const local=contact(a0,a.position,b0,b.position,(a.radius+b.radius)/AU),f=local===null?null:floorFraction+(1-floorFraction)*local;
        if(f!==null&&(!best||f<best.f))best={f,a,b};
      }
      if(!best)break;
      let {a,b,f}=best;floorFraction=f;
      if(b.id==='sun'||(a.id!=='sun'&&(b.mass>a.mass||(b.mass===a.mass&&b.radius>a.radius))))[a,b]=[b,a];
      const oldMass=a.mass,oldRadius=a.radius;
      const total=a.mass+b.mass,wa=total?a.mass/total:.5,wb=1-wa;
      const ca=starts.get(a.id).map((v,k)=>v+f*(a.position[k]-v)),cb=starts.get(b.id).map((v,k)=>v+f*(b.position[k]-v));
      const position=ca.map((v,k)=>wa*v+wb*cb[k]);
      const speed=Math.hypot(...a.velocity.map((v,k)=>v-b.velocity[k]))*AU/86400,names=[a.name,b.name];
      const energy=total?.5*a.mass*b.mass/total*1.98847e30*(speed*1000)**2:0,impactorRadius=b.radius,density=b.mass*1.98847e30/(4/3*Math.PI*(b.radius*1000)**3);
      let normal=cb.map((v,k)=>v-ca[k]);const norm=Math.hypot(...normal);normal=norm?normal.map(v=>v/norm):[1,0,0];
      const incoming=b.velocity.map((x,k)=>x-a.velocity[k]);
      a.position=a.position.map((v,k)=>wa*v+wb*b.position[k]);a.velocity=a.velocity.map((v,k)=>wa*v+wb*b.velocity[k]);
      starts.set(a.id,starts.get(a.id).map((v,k)=>wa*v+wb*starts.get(b.id)[k]));
      if((a.mass>0&&b.mass>0)||total===0)a.radius=Math.cbrt(a.radius**3+b.radius**3);
      a.mass=total;if(a.parent===a.id||a.parent===b.id)delete a.parent;
      // Preserve a launched world's satellites instead of deleting their mass.
      if(['planet','moon'].includes(a.kind))for(const child of state.bodies.filter(m=>m.catalog&&m.parent===b.id)){
        child.parent=a.id;child.kepler.a=Math.max(child.kepler.a,(a.radius+child.radius)*3/AU);
        child.kepler.period=2*Math.PI*Math.sqrt(child.kepler.a**3/(G*a.mass));
      }
      const removed=new Set([b.id,...state.bodies.filter(m=>m.catalog&&m.parent===b.id).map(m=>m.id)]);
      for(const child of state.bodies)if(!child.catalog&&child.parent===b.id&&child.id!==a.id){if(a.kind==='planet')child.parent=a.id;else delete child.parent;}
      state.bodies=state.bodies.filter(body=>!removed.has(body.id));
      const ejected=eject(state,a,b,energy,normal,state.time+f*dt,oldMass,oldRadius,incoming);
      events.push({ejected_mass_solar:ejected,id:globalThis.crypto?.randomUUID?.()||`impact-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        type:'collision',number:state.collision_count+events.length+1,time:state.time+f*dt,position,velocity:[...a.velocity],
        delivered_water_kg:b.mass*1.98847e30*(b.composition?.water||0)/100,names,energy_j:energy,impactor_radius_km:impactorRadius,impactor_density:density,incoming_kms:incoming.map(v=>v*AU/86400),normal,survivor:a.id,removed:b.id,speed_kms:speed,color:a.color});
    }return events;
  }
  function validate(data){
    const count=data.collision_count??0,input=data.events??[];
    if(!Number.isInteger(count)||count<0||count>1e9||!Array.isArray(input)||input.length>24)throw new Error('Histórico de colisões inválido.');
    const events=input.map((e,index)=>{
      if(!e||e.type!=='collision'||!Array.isArray(e.names)||e.names.length!==2||!/^#[0-9a-f]{6}$/i.test(e.color))throw new Error('Evento de colisão inválido.');
      for(const key of ['position','velocity'])if(!Array.isArray(e[key])||e[key].length!==3||e[key].some(x=>typeof x!=='number'||!Number.isFinite(x)||Math.abs(x)>1e12))throw new Error('Coordenadas do impacto inválidas.');
      for(const key of ['time','speed_kms'])if(typeof e[key]!=='number'||!Number.isFinite(e[key])||e[key]<0)throw new Error('Tempo ou velocidade do impacto inválido.');
      const number=e.number??index+1;if(!Number.isInteger(number)||number<0||number>1e9)throw new Error('Número do impacto inválido.');
      const physics={};for(const key of ['ejected_mass_solar','delivered_water_kg','energy_j','impactor_radius_km','impactor_density','crater_km'])if(e[key]!=null){if(typeof e[key]!=='number'||!Number.isFinite(e[key])||e[key]<0||e[key]>1e50)throw new Error('Dados físicos do impacto inválidos.');physics[key]=e[key];}
      if(e.incoming_kms!=null){
        if(!Array.isArray(e.incoming_kms)||e.incoming_kms.length!==3||e.incoming_kms.some(v=>!Number.isFinite(v)||Math.abs(v)>1e12))throw new Error('Velocidade de chegada inválida.');
        physics.incoming_kms=[...e.incoming_kms];
      }
      if(e.normal!=null){if(!Array.isArray(e.normal)||e.normal.length!==3||e.normal.some(v=>typeof v!=='number'||!Number.isFinite(v)||Math.abs(v)>1))throw new Error('Normal do impacto inválida.');physics.normal=[...e.normal];}
      return {...physics,id:String(e.id||'').slice(0,80),type:'collision',number,time:e.time,speed_kms:e.speed_kms,position:[...e.position],velocity:[...e.velocity],names:e.names.map(n=>String(n).slice(0,40)),survivor:String(e.survivor||'').slice(0,80),removed:String(e.removed||'').slice(0,80),color:e.color};
    });return {events,collision_count:count};
  }
  window.OrbitaCollisions={contact,downrange,fuse,validate,evolve,validateBody};
})();
