/* Swept finite-radius contacts and perfectly inelastic fusion. */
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
      const total=a.mass+b.mass,wa=total?a.mass/total:.5,wb=1-wa;
      const ca=starts.get(a.id).map((v,k)=>v+f*(a.position[k]-v)),cb=starts.get(b.id).map((v,k)=>v+f*(b.position[k]-v));
      const position=ca.map((v,k)=>wa*v+wb*cb[k]);
      const speed=Math.hypot(...a.velocity.map((v,k)=>v-b.velocity[k]))*AU/86400,names=[a.name,b.name];
      const energy=total?.5*a.mass*b.mass/total*1.98847e30*(speed*1000)**2:0,impactorRadius=b.radius,density=b.mass*1.98847e30/(4/3*Math.PI*(b.radius*1000)**3);
      let normal=cb.map((v,k)=>v-ca[k]);const norm=Math.hypot(...normal);normal=norm?normal.map(v=>v/norm):[1,0,0];
      a.position=a.position.map((v,k)=>wa*v+wb*b.position[k]);a.velocity=a.velocity.map((v,k)=>wa*v+wb*b.velocity[k]);
      starts.set(a.id,starts.get(a.id).map((v,k)=>wa*v+wb*starts.get(b.id)[k]));
      if((a.mass>0&&b.mass>0)||total===0)a.radius=Math.cbrt(a.radius**3+b.radius**3);
      a.mass=total;if(a.parent===a.id||a.parent===b.id)delete a.parent;
      const removed=new Set([b.id,...state.bodies.filter(m=>m.catalog&&m.parent===b.id).map(m=>m.id)]);
      for(const child of state.bodies)if(!child.catalog&&child.parent===b.id&&child.id!==a.id){if(a.kind==='planet')child.parent=a.id;else delete child.parent;}
      state.bodies=state.bodies.filter(body=>!removed.has(body.id));
      events.push({id:globalThis.crypto?.randomUUID?.()||`impact-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        type:'collision',number:state.collision_count+events.length+1,time:state.time+f*dt,position,velocity:[...a.velocity],
        delivered_water_kg:b.mass*1.98847e30*(b.composition?.water||0)/100,names,energy_j:energy,impactor_radius_km:impactorRadius,impactor_density:density,normal,survivor:a.id,removed:b.id,speed_kms:speed,color:a.color});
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
      const physics={};for(const key of ['delivered_water_kg','energy_j','impactor_radius_km','impactor_density','crater_km'])if(e[key]!=null){if(typeof e[key]!=='number'||!Number.isFinite(e[key])||e[key]<0||e[key]>1e50)throw new Error('Dados físicos do impacto inválidos.');physics[key]=e[key];}
      if(e.normal!=null){if(!Array.isArray(e.normal)||e.normal.length!==3||e.normal.some(v=>typeof v!=='number'||!Number.isFinite(v)||Math.abs(v)>1))throw new Error('Normal do impacto inválida.');physics.normal=[...e.normal];}
      return {...physics,id:String(e.id||'').slice(0,80),type:'collision',number,time:e.time,speed_kms:e.speed_kms,position:[...e.position],velocity:[...e.velocity],names:e.names.map(n=>String(n).slice(0,40)),survivor:String(e.survivor||'').slice(0,80),removed:String(e.removed||'').slice(0,80),color:e.color};
    });return {events,collision_count:count};
  }
  window.OrbitaCollisions={contact,fuse,validate};
})();
