/* Standalone browser engine: AU, days, solar masses, adaptive Velocity Verlet. */
(() => {
  const G=.0002959122082855911, EARTH=3.0034896e-6, AU=149597870.7;
  const clone=x=>JSON.parse(JSON.stringify(x));
  const numeric=(value,label,min,max)=>{
    const n=Number(value);
    if(value===null || value==='' || typeof value==='boolean' || !Number.isFinite(n)||n<min||n>max)throw new Error(`${label}: valor fora do intervalo ${min} a ${max}.`);
    return n;
  };
  const vector=(v,label,max)=>{
    if(!Array.isArray(v)||v.length!==3)throw new Error(`${label}: informe três coordenadas.`);
    return v.map(x=>numeric(x,label,-max,max));
  };
  const color=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x);
  // Osculating two-body conics are used only for explicit century/millennium jumps.
  // The regular frame loop continues to use adaptive N-body integration.
  const dot=(a,b)=>a.reduce((n,v,k)=>n+v*b[k],0);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  function driftConic(position,velocity,mu,days){
    const r=Math.hypot(...position),v2=dot(velocity,velocity),h=cross(position,velocity),hn=Math.hypot(...h);
    const linear=()=>({position:position.map((v,k)=>v+velocity[k]*days),velocity:[...velocity]});
    if(mu<=0||r<1e-12||hn<1e-14)return linear();
    const ev=cross(velocity,h).map((v,k)=>v/mu-position[k]/r),e=Math.hypot(...ev),alpha=2/r-v2/mu;
    if(Math.abs(alpha)<1e-12||Math.abs(e-1)<1e-9)return linear();
    const u=e>1e-9?ev.map(v=>v/e):position.map(v=>v/r),normal=h.map(v=>v/hn),w=cross(normal,u);
    let x,y,vx,vy;
    if(alpha>0&&e<1){
      const a=1/alpha,root=Math.sqrt(1-e*e),n=Math.sqrt(mu/(a*a*a));
      const angle=Math.atan2(dot(position,w)/(a*root),dot(position,u)/a+e);
      const mean=((angle-e*Math.sin(angle)+n*days)%(2*Math.PI)+2*Math.PI)%(2*Math.PI);
      let eccentric=e<.8?mean:Math.PI;
      for(let i=0;i<40;i++){const step=(eccentric-e*Math.sin(eccentric)-mean)/(1-e*Math.cos(eccentric));eccentric-=step;if(Math.abs(step)<1e-13)break;}
      const rate=n/(1-e*Math.cos(eccentric));x=a*(Math.cos(eccentric)-e);y=a*root*Math.sin(eccentric);vx=-a*Math.sin(eccentric)*rate;vy=a*root*Math.cos(eccentric)*rate;
    }else if(alpha<0&&e>1){
      const a=-1/alpha,root=Math.sqrt(e*e-1),n=Math.sqrt(mu/(a*a*a)),initial=Math.asinh(dot(position,w)/(a*root));
      const mean=e*Math.sinh(initial)-initial+n*days;let hyperbolic=Math.asinh(mean/e);
      for(let i=0;i<50;i++){const step=(e*Math.sinh(hyperbolic)-hyperbolic-mean)/(e*Math.cosh(hyperbolic)-1);hyperbolic-=Math.max(-1,Math.min(1,step));if(Math.abs(step)<1e-13)break;}
      const rate=n/(e*Math.cosh(hyperbolic)-1);x=a*(e-Math.cosh(hyperbolic));y=a*root*Math.sinh(hyperbolic);vx=-a*Math.sinh(hyperbolic)*rate;vy=a*root*Math.cosh(hyperbolic)*rate;
    }else return linear();
    const result={position:u.map((v,k)=>x*v+y*w[k]),velocity:u.map((v,k)=>vx*v+vy*w[k])};
    if(![...result.position,...result.velocity].every(Number.isFinite))throw new Error('Não foi possível calcular este salto orbital.');
    if(alpha>0&&e<1)result.solarDistance={a:1/alpha,e};
    return result;
  }
  function migrateClock(environment,oldYears,newYears){
    const convert=value=>Math.max(0,newYears-Math.max(0,oldYears-value)/3652.5);
    const c=environment.civilization;if(c){c.history.forEach(x=>x.years=convert(x.years));c.years=newYears;}
    for(const x of [...environment.history,...environment.craters])if(x.game_years!=null)x.game_years=convert(x.game_years);
    for(const log of environment.experiments)for(const sample of [log.before,log.after])if(sample){
      if(sample.game_years!=null)sample.game_years=convert(sample.game_years);
      if(sample.visual)migrateClock(sample.visual.environment,sample.visual.environment.civilization?.years||0,Math.min(newYears,log.time/365.25));
    }
  }
  class LocalSimulation {
    constructor(){this.reset();}
    reset(){this.state=clone(window.ORBITA_INITIAL);Object.assign(this.state,{interstellar:window.OrbitaInterstellar.fresh(),collisions:true,events:[],collision_count:0,clock_version:2});const today=new Date();this.state.epoch=new Date(Date.UTC(today.getFullYear(),today.getMonth(),today.getDate())).toISOString().replace('.000Z','Z');this.state.engine='N-corpos + luas keplerianas';this.referenceEnergy=this.energy();this.last=performance.now();}
    energy(){
      const bodies=this.state.bodies.filter(b=>!b.catalog);let energy=0;
      for(let i=0;i<bodies.length;i++){
        const a=bodies[i];energy+=.5*a.mass*a.velocity.reduce((s,v)=>s+v*v,0);
        for(let j=i+1;j<bodies.length;j++){
          const b=bodies[j],r=Math.hypot(...a.position.map((v,k)=>v-b.position[k]));
          if(r>1e-12)energy-=G*a.mass*b.mass/r;
        }
      }return energy;
    }
    acceleration(){
      const bodies=this.state.bodies.filter(b=>!b.catalog),result=bodies.map(()=>[0,0,0]);
      for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
        const a=bodies[i],b=bodies[j],d=b.position.map((x,k)=>x-a.position[k]);
        const floor=Math.max((a.radius+b.radius)/AU*.1,1e-9),r2=Math.max(d.reduce((s,x)=>s+x*x,0),floor*floor),f=G/(r2*Math.sqrt(r2));
        for(let k=0;k<3;k++){result[i][k]+=f*b.mass*d[k];result[j][k]-=f*a.mass*d[k];}
      }return result;
    }
    advance(days){
      let remaining=days,steps=0,acc=this.acceleration();let bodies=this.state.bodies.filter(b=>!b.catalog);
      const tides=window.OrbitaCollisions;
      let labTime=this.state.time;
      const evolveEnvironmentTo=(time,landings)=>{
        const elapsed=time-labTime;if(elapsed<=1e-12)return;
        const previous=this.state.time;
        try{this.state.time=time;window.OrbitaLab?.advance(this.state,elapsed,landings);}finally{this.state.time=previous;}
        labTime=time;
      };
      const applyContact=(event,host,other)=>{
        const atContact={...this.state,time:event.time};
        window.OrbitaLab?.impact(host,event,atContact);
        if(other)window.OrbitaLab?.impact(other,event,atContact);
      };
      while(remaining>1e-12&&steps<1600){
        const starts=new Map(bodies.map(b=>[b.id,[...b.position]]));
        let dt=Math.min(.25,remaining);
        const encounters=[];
        for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
          const a=bodies[i],b=bodies[j],r=Math.hypot(...a.position.map((x,k)=>x-b.position[k])),m=a.mass+b.mass;
          if(m>0&&r>1e-9)dt=Math.min(dt,Math.max(1e-5,.025*Math.sqrt(r*r*r/(G*m))));
          if((a.kind==='planet'||a.kind==='moon')&&(b.kind==='planet'||b.kind==='moon')){
            const onset=tides.tideSettings.startRadii*Math.max(a.radius,b.radius)/AU;
            if(r<onset*1.1||r-onset<dt*Math.hypot(a.velocity[0]-b.velocity[0],a.velocity[1]-b.velocity[1],a.velocity[2]-b.velocity[2]))encounters.push([a,b,r*AU]);
          }
        }
        for(let i=0;i<bodies.length;i++)for(let k=0;k<3;k++){bodies[i].velocity[k]+=.5*dt*acc[i][k];bodies[i].position[k]+=dt*bodies[i].velocity[k];}
        // Integrate in simulated seconds, independently of cameras and render cadence.
        const strongest=new Map();
        for(const [a,b,start] of encounters){
          const end=AU*Math.hypot(...a.position.map((x,k)=>x-b.position[k]));
          const outer=Math.min(start,tides.tideSettings.startRadii*Math.max(a.radius,b.radius));
          const inner=Math.max(end,a.radius+b.radius);
          if(outer<=inner)continue;
          const seconds=dt*86400*(outer-inner)/(start-end);
          for(const [body,other] of [[a,b],[b,a]]){
            const stress=tides.tideStress(body,other,(outer+inner)/2);
            if(stress>(strongest.get(body)?.stress||0))strongest.set(body,{source:other.id,stress,seconds});
          }
        }
        for(const body of bodies){
          const tide=strongest.get(body);
          if(tide){
            const heat=body.tidal_heating?.source===tide.source?body.tidal_heating.heat:0;
            body.tidal_heating={source:tide.source,heat:tides.heatAfterTide(heat,tide.stress,tide.seconds)};
          }else if(body.tidal_heating)delete body.tidal_heating;
        }
        const impacts=this.state.collisions?tides.fuse(this.state,starts,dt,evolveEnvironmentTo,applyContact):[];
        if(impacts.length){
          this.state.events=[...this.state.events,...impacts].slice(-24);this.state.collision_count+=impacts.length;this.state.revision++;bodies=this.state.bodies.filter(b=>!b.catalog);
        }
        acc=this.acceleration();
        for(let i=0;i<bodies.length;i++)for(let k=0;k<3;k++)bodies[i].velocity[k]+=.5*dt*acc[i][k];
        if(impacts.length)this.referenceEnergy=this.energy();
        this.state.time+=dt;remaining-=dt;steps++;
      }
      const landings=[];
      this.updateCatalog(landings);evolveEnvironmentTo(this.state.time,landings);return days-remaining;
    }
    jumpOrbits(days,landings){
      const bodies=this.state.bodies.filter(b=>!b.catalog),primary=bodies.reduce((a,b)=>!a||b.mass>a.mass?b:a,null);
      for(const b of bodies)if(b.tidal_heating)delete b.tidal_heating;
      if(!primary||primary.mass<=0){for(const b of bodies)b.position=b.position.map((v,k)=>v+b.velocity[k]*days);this.state.time+=days;this.updateCatalog();return {};}
      const total=bodies.reduce((n,b)=>n+b.mass,0),center=[0,1,2].map(k=>bodies.reduce((n,b)=>n+b.mass*b.position[k],0)/total),speed=[0,1,2].map(k=>bodies.reduce((n,b)=>n+b.mass*b.velocity[k],0)/total);
      const previousVelocities=new Map(bodies.map(b=>[b.id,[...b.velocity]]));
      const byId=new Map(bodies.map(b=>[b.id,b])),relative=new Map(),parents=new Map();
      for(const b of bodies){if(b===primary)continue;
        const parent=byId.get(b.parent)||primary;
        parents.set(b.id,parent.id);
        relative.set(b.id,driftConic(b.position.map((v,k)=>v-parent.position[k]),b.velocity.map((v,k)=>v-parent.velocity[k]),G*(parent.mass+b.mass),days));
      }
      const root=new Map([[primary.id,{position:[0,0,0],velocity:[0,0,0]}]]);
      const resolve=(id,visiting=new Set())=>{
        if(root.has(id))return root.get(id);
        if(visiting.has(id))throw new Error('O cenário contém um ciclo entre corpos principais.');
        visiting.add(id);const parent=resolve(parents.get(id),visiting),local=relative.get(id),result={position:local.position.map((v,k)=>v+parent.position[k]),velocity:local.velocity.map((v,k)=>v+parent.velocity[k])};root.set(id,result);return result;
      };
      for(const b of bodies)resolve(b.id);
      const offset=[0,1,2].map(k=>bodies.reduce((n,b)=>n+b.mass*root.get(b.id).position[k],0)/total),drift=[0,1,2].map(k=>bodies.reduce((n,b)=>n+b.mass*root.get(b.id).velocity[k],0)/total);
      for(const b of bodies){const orbit=root.get(b.id);b.position=orbit.position.map((v,k)=>v+center[k]+speed[k]*days-offset[k]);b.velocity=orbit.velocity.map((v,k)=>v+speed[k]-drift[k]);}
      // Transport cached debris velocities with their host's new orbital frame.
      // Otherwise updateCatalog mistakes the host's Keplerian velocity change
      // for lost ejecta momentum and repeatedly kicks the planet off its orbit.
      for(const b of this.state.bodies){
        if(!b.catalog||!(b.stream||b.debris?.launch||b.impact_origin))continue;
        const host=byId.get(b.parent);
        if(!host)continue;
        const oldVelocity=previousVelocities.get(host.id);
        b.velocity=b.velocity.map((v,k)=>v+host.velocity[k]-oldVelocity[k]);
      }
      this.state.time+=days;this.updateCatalog(landings);
      const overrides={};
      if(primary.id==='sun'){
        for(const [id,orbit] of relative)if(parents.get(id)==='sun'&&orbit.solarDistance){const {a,e}=orbit.solarDistance;overrides[id]=(primary.luminosity_solar??1)*3.828e26/(4*Math.PI*(a*149597870700)**2*Math.sqrt(1-e*e));}
        for(let i=0;i<3;i++)for(const b of this.state.bodies)if(b.parent&&overrides[b.parent]!=null)overrides[b.id]=overrides[b.parent];
      }
      return overrides;
    }
    advanceYears(years,onProgress){
      const steps=this.advanceYearSteps(years);let step;
      do{step=steps.next();if(!step.done&&step.value.percent%10===0)onProgress?.(step.value);}while(!step.done);
      return step.value;
    }
    // Both playback and direct jumps consume exactly the same physical steps.
    *advanceYearSteps(years){
      const days=years*365.25,end=this.state.time+days;
      if(end>1e10)throw new Error('O salto ultrapassa o limite de tempo do cenário.');
      const incoming=()=>this.state.bodies.some(b=>(b.kind==='asteroid'||b.kind==='comet'||b.disruptive)&&b.parent&&this.state.bodies.some(p=>p.id===b.parent&&dot(b.position.map((v,k)=>v-p.position[k]),b.velocity.map((v,k)=>v-p.velocity[k]))<0));
      // Resolve incoming local projectiles with real contact timing before the long jump.
      let attempts=0;
      while(incoming()&&this.state.time<end&&attempts++<2000){const elapsed=this.advance(Math.min(1,end-this.state.time));if(elapsed<1e-12)break;}
      if(incoming()&&this.state.time<end)throw new Error('O encontro em andamento exige mais tempo de simulação normal antes do salto.');
      const start=this.state.time,intervals=100;
      for(let i=0;i<intervals;i++){
        const until=start+(end-start)*(i+1)/intervals,dt=until-this.state.time;if(dt<=1e-10)continue;
        const landings=[],flux_overrides=this.jumpOrbits(dt,landings);
        // Average orbital flux prevents century-size samples aliasing one season forever.
        window.OrbitaLab?.advance({...this.state,flux_overrides},dt,landings);
        yield {percent:i+1,time:this.state.time};
      }
      this.state.time=end;this.state.clock_version=2;this.state.engine='N-corpos · saltos longos com órbitas aproximadas';
      this.referenceEnergy=this.energy();this.last=performance.now();return days;
    }
    async replayYears(path,data,onFrame){
      if(path!=='time-jump'&&!(path==='lab-action'&&data.action==='game_evolve'))throw new Error('Reprodução de tempo inválida.');
      const years=numeric(data.years,'Anos do sistema',1,10000000),previousTime=this.state.time;
      const run=async()=>{
        for(const progress of this.advanceYearSteps(years)){
          const frame=clone(this.state);
          window.OrbitaInterstellar.update(frame,frame.time-previousTime);
          await onFrame({progress,state:frame});
        }
      };
      try{
        if(path==='lab-action')await window.OrbitaLab.apply(this.state,data,run);
        else await run();
        window.OrbitaInterstellar.update(this.state,this.state.time-previousTime);
        this.edit();
        this.state.energy_error=this.referenceEnergy?Math.abs((this.energy()-this.referenceEnergy)/this.referenceEnergy):0;
        this.last=performance.now();return clone(this.state);
      }finally{this.last=performance.now();}
    }
    updateCatalog(landings){
      // Balance each impact family's inertial momentum across the ballistic
      // drift, fallback and condensation, including steps that skip a landing.
      const balances=new Map(),tracked=b=>b.catalog&&(b.stream||b.debris?.launch||b.impact_origin);
      for(const b of this.state.bodies.filter(tracked)){
        const family=balances.get(b.parent)||{momentum:[0,0,0],members:[]};
        b.velocity.forEach((v,k)=>family.momentum[k]+=v*b.mass);
        balances.set(b.parent,family);
      }
      const hosts=new Map(this.state.bodies.map(b=>[b.id,b]));
      for(const [id,family] of balances){
        const host=hosts.get(id);if(host)host.velocity.forEach((v,k)=>family.momentum[k]+=v*host.mass);
      }
      this.state.bodies=this.state.bodies.filter(b=>{
        const f=b.stream,host=hosts.get(b.parent);
        if(f?.fate!=='fallback'||!host||this.state.time-f.born<f.duration)return true;
        landings?.push({host,packet:b,time:f.born+f.duration});
        host.mass+=b.mass;host.radius=Math.cbrt(host.radius**3+b.radius**3);this.state.revision++;return false;
      });
      window.OrbitaCollisions.evolve(this.state,landings);
      const byId=new Map(this.state.bodies.map(b=>[b.id,b]));
      for(const b of this.state.bodies){delete b.impact_disk;delete b.impact_streams;}
      for(const b of this.state.bodies){
        if(!b.catalog)continue;
        const parent=byId.get(b.parent);if(!parent)continue;
        if(tracked(b))balances.get(b.parent)?.members.push(b);
        if(b.stream){
          const f=b.stream,local=driftConic(f.start,f.launch,f.mu,Math.max(0,this.state.time-f.born));
          b.position=local.position.map((x,k)=>parent.position[k]+x);
          b.velocity=local.velocity.map((x,k)=>parent.velocity[k]+x);
          (parent.impact_streams??=[]).push(f);
          continue;
        }
        if(b.debris){
          const d=b.debris,o=b.kepler,unit=d.launch_radius||parent.radius/AU;
          const packet={...d,body_id:b.id,rotation_period_days:b.rotation_period_days,chunk_radius:b.radius/parent.radius,a:o.a/unit,period:o.period,mean:o.mean,u:o.u,v:o.v};
          (parent.impact_disk??=[]).push(packet);
          if(d.launch){
            packet.radius_scale=unit*AU/parent.radius;
            const local=window.OrbitaCollisions.diskMotion(packet,this.state.time);
            b.position=local.position.map((x,k)=>parent.position[k]+x*unit);
            b.velocity=local.velocity.map((x,k)=>parent.velocity[k]+x*unit);
            continue;
          }
        }
        const o=b.kepler;
        let phase=o.mean+2*Math.PI*this.state.time/o.period;
        if(b.impact_origin?.birth_a){
          const origin=b.impact_origin,age=Math.max(0,this.state.time-origin.formed);
          // Constant-Q tidal approximation: a^(13/2) grows linearly with time.
          const tau=365.25*5000,log=Math.log1p(age/tau);
          const birthPeriod=2*Math.PI*Math.sqrt(origin.birth_a**3/(.0002959122082855911*parent.mass));
          phase=o.mean+2*Math.PI/birthPeriod*(origin.formed+tau*1.3*Math.expm1(log/1.3));
          o.a=origin.birth_a*Math.exp(2*log/13);o.period=birthPeriod*Math.exp(3*log/13);
        }
        const mean=((phase)%(2*Math.PI)+2*Math.PI)%(2*Math.PI);
        let eccentric=o.e<.8?mean:Math.PI;
        for(let i=0;i<30;i++){const correction=(eccentric-o.e*Math.sin(eccentric)-mean)/(1-o.e*Math.cos(eccentric));eccentric-=correction;if(Math.abs(correction)<1e-13)break;}
        const x=o.a*(Math.cos(eccentric)-o.e),y=o.a*Math.sqrt(1-o.e*o.e)*Math.sin(eccentric),n=2*Math.PI/o.period;
        const vx=-o.a*n*Math.sin(eccentric)/(1-o.e*Math.cos(eccentric)),vy=o.a*n*Math.sqrt(1-o.e*o.e)*Math.cos(eccentric)/(1-o.e*Math.cos(eccentric));
        b.position=o.u.map((u,k)=>parent.position[k]+x*u+y*o.v[k]);
        b.velocity=o.u.map((u,k)=>parent.velocity[k]+vx*u+vy*o.v[k]);
      }
      for(const [id,{momentum,members}] of balances){
        const host=byId.get(id);if(!host)continue;
        const family=[host,...members],mass=family.reduce((sum,b)=>sum+b.mass,0);
        for(let k=0;k<3;k++){
          const impulse=momentum[k]-family.reduce((sum,b)=>sum+b.mass*b.velocity[k],0);
          for(const b of family)b.velocity[k]+=impulse/mass;
        }
      }
    }
    add(data){
      const target=this.state.bodies.find(b=>b.id===data.replace&&b.kind==='planet');
      if(data.replace&&!target)throw new Error('Escolha um planeta para substituir.');
      if(!target&&(this.state.bodies.length>=1000||this.state.bodies.filter(b=>!b.catalog).length>=60))throw new Error('Limite: 60 corpos dinâmicos e 1000 corpos totais.');
      const name=String(data.name||'').trim().slice(0,40);
      if(!name)throw new Error('Informe um nome.');
      const mass=numeric(data.mass,'Massa',0,3330000)*EARTH,radius=numeric(data.radius,'Raio',.001,7000000);
      const kind=data.kind||'planet',tint=data.color||'#c0adff';
      if(!['planet','comet','asteroid','moon','neutron_star','black_hole','pulsar','magnetar'].includes(kind)||!color(tint))throw new Error('Tipo ou cor inválido.');
      if(target){
        if(kind==='moon')throw new Error('Use um corpo principal para substituir um planeta.');
        this.state.bodies[this.state.bodies.indexOf(target)]={id:target.id,name,mass,radius,color:tint,kind,position:[...target.position],velocity:[...target.velocity]};
        if(kind!=='planet')this.state.bodies=this.state.bodies.filter(b=>b.parent!==target.id);
        this.edit();return;
      }
      let sun=kind==='moon'?this.state.bodies.find(b=>b.id===data.parent&&b.kind==='planet'):this.state.bodies.find(b=>b.id==='sun');
      if(kind==='moon'&&(!sun||sun.mass<=0))throw new Error('Escolha um planeta com massa positiva para a lua orbitar.');
      const hasPrimary=!!sun;
      if(!sun){
        if(data.mode!=='cartesian')throw new Error('Sem o Sol, use posição e velocidade ou crie uma lua ao redor de um planeta.');
        const frame=this.state.reference_frame;
        sun={mass:0,radius:0,position:frame?frame.position.map((v,k)=>v+frame.velocity[k]*(this.state.time-frame.time)):[0,0,0],velocity:frame?[...frame.velocity]:[0,0,0]};
      }
      let position,velocity;
      if(data.mode==='cartesian'){
        position=vector(data.position,'Posição',10000).map((x,k)=>x+sun.position[k]);
        velocity=vector(data.velocity,'Velocidade',10000).map((x,k)=>x*86400/AU+sun.velocity[k]);
      }else{
        if(data.mode&&data.mode!=='orbital')throw new Error('Modo de criação inválido.');
        const a=numeric(data.a,'Semieixo',kind==='moon'?1e-8:.05,1000),e=numeric(data.e,'Excentricidade',0,.9999);
        const minimum=kind==='moon'?(sun.radius+radius)/AU:Math.max(.005,(sun.radius+radius)/AU);
        if(a*(1-e)<=minimum)throw new Error('A órbita cruza a superfície do corpo principal. Aumente a distância ou reduza a excentricidade.');
        const inc=numeric(data.inclination??0,'Inclinação',0,180)*Math.PI/180,mean=numeric(data.phase??0,'Fase',0,360)*Math.PI/180;
        let eccentric=e<.8?mean:Math.PI;
        for(let i=0;i<30;i++){const correction=(eccentric-e*Math.sin(eccentric)-mean)/(1-e*Math.cos(eccentric));eccentric-=correction;if(Math.abs(correction)<1e-13)break;}
        const x=a*(Math.cos(eccentric)-e),y=a*Math.sqrt(1-e*e)*Math.sin(eccentric),n=Math.sqrt(G*(sun.mass+mass)/(a*a*a));
        const vx=-a*n*Math.sin(eccentric)/(1-e*Math.cos(eccentric)),vy=a*n*Math.sqrt(1-e*e)*Math.cos(eccentric)/(1-e*Math.cos(eccentric));
        const node=numeric(data.node??0,'Nó ascendente',0,360)*Math.PI/180,arg=numeric(data.arg??0,'Argumento de periélio',0,360)*Math.PI/180;
        const cO=Math.cos(node),sO=Math.sin(node),cw=Math.cos(arg),sw=Math.sin(arg),ci=Math.cos(inc),si=Math.sin(inc);
        const u=[cO*cw-sO*sw*ci,sO*cw+cO*sw*ci,sw*si],v=[-cO*sw-sO*cw*ci,-sO*sw+cO*cw*ci,cw*si];
        position=u.map((value,k)=>sun.position[k]+x*value+y*v[k]);
        velocity=u.map((value,k)=>sun.velocity[k]+vx*value+vy*v[k]);
      }
      if(hasPrimary&&Math.hypot(...position.map((x,k)=>x-sun.position[k]))<=(sun.radius+radius)/AU)throw new Error('O novo corpo sobrepõe o corpo principal. Aumente a distância.');
      const id=globalThis.crypto?.randomUUID?.()||`body-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      this.state.bodies.push({...(kind==='moon'?{parent:sun.id}:{}),id,name,mass,radius,color:tint,kind,position,velocity});this.edit();
    }
    edit(){this.state.revision++;this.referenceEnergy=this.energy();}
    load(data){
      if(!data||data.version!==1||!Array.isArray(data.bodies)||data.bodies.length<0||data.bodies.length>1000)throw new Error('Cenário inválido.');
      const ids=new Set();
      const bodies=data.bodies.map((b,index)=>{
        if(!b||typeof b!=='object')throw new Error('Corpo inválido.');
        const id=String(b.id||'').slice(0,80),name=String(b.name||'').trim().slice(0,40),mass=numeric(b.mass,'Massa solar',0,600);
        if(!id||ids.has(id)||!name||!color(b.color)||!['star','planet','comet','asteroid','moon','neutron_star','black_hole','pulsar','magnetar'].includes(b.kind))throw new Error('Corpo inválido.');
        if(id==='sun'&&(b.kind!=='star'||mass<=0))throw new Error('Um corpo identificado como Sol deve ser uma estrela de massa positiva.');
        let catalogFields={};
        if(b.catalog&&b.stream)catalogFields={catalog:true};
        else if(b.catalog){
          const o=b.kepler;
          if(b.kind!=='moon'||!o||typeof o!=='object')throw new Error('Órbita de catálogo inválida.');
          catalogFields={catalog:true,radius_unknown:!!b.radius_unknown,mass_unknown:!!b.mass_unknown,kepler:{
            a:numeric(o.a,'a',1e-10,100),e:numeric(o.e,'e',0,.999),mean:numeric(o.mean,'M',-1e8,1e8),period:numeric(o.period,'P',.001,1e8),
            u:vector(o.u,'u',1),v:vector(o.v,'v',1)}};
        }
        const rotation=b.rotation_period_days!=null?{rotation_period_days:numeric(b.rotation_period_days,'Período de rotação',.001,1e8)}:{};
        const stellar=b.kind==='star'&&b.luminosity_solar!=null?{luminosity_solar:numeric(b.luminosity_solar,'Luminosidade solar',0,1e8)}:{};
        const exoplanet=b.kind==='planet'&&['gas','rock'].includes(b.exoplanet_class)?{exoplanet_class:b.exoplanet_class}:{};
        ids.add(id);return {...window.OrbitaCollisions.validateBody(b),...(b.composition!=null?{composition:window.OrbitaLab.projectileComposition(b.composition)}:{}),...exoplanet,...stellar,...(b.environment!=null?{environment:window.OrbitaLab.validate(b.environment)}:{}),...catalogFields,...rotation,...(b.parent!=null?{parent:String(b.parent).slice(0,80)}:{}),id,name,mass,radius:numeric(b.radius,'Raio',.001,1e9),color:b.color,kind:b.kind,position:vector(b.position,'Posição',1e8),velocity:vector(b.velocity,'Velocidade',1e4)};
      });
      if(bodies.filter(b=>!b.catalog).length>60)throw new Error('O cenário excede 60 corpos dinâmicos.');
      for(const b of bodies)if(b.parent&&(!ids.has(b.parent)||b.parent===b.id))throw new Error('Corpo principal do satélite inválido.');
      const time=numeric(data.time,'Tempo',0,1e10),speed=numeric(data.speed??35,'Velocidade',.1,365);
      const epoch=data.epoch??'2000-01-01T12:00:00Z';
      if(typeof epoch!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(epoch)||!Number.isFinite(Date.parse(epoch))||new Date(epoch).toISOString().replace('.000Z','Z')!==epoch)throw new Error('Data inicial inválida.');
      const collisions=data.collisions??true;
      if(typeof collisions!=='boolean')throw new Error('Estado de colisões inválido.');
      let reference_frame=data.reference_frame??null;
      if(reference_frame!==null){
        if(typeof reference_frame!=='object'||Array.isArray(reference_frame))throw new Error('Referencial do cenário inválido.');
        reference_frame={position:vector(reference_frame.position,'Origem',1e8),velocity:vector(reference_frame.velocity,'Velocidade da origem',1e4),time:numeric(reference_frame.time,'Época da origem',0,1e10)};
      }
      if(data.clock_version!=null&&data.clock_version!==2)throw new Error('Versão do relógio inválida.');
      if(data.clock_version!==2)for(const b of bodies)if(b.environment)migrateClock(b.environment,b.environment.civilization?.years||0,time/365.25);
      const history=window.OrbitaCollisions.validate(data);
      const system_id=typeof data.system_id==='string'?data.system_id.slice(0,80):null;
      const interstellar=window.OrbitaInterstellar.validate(data.interstellar);
      Object.assign(this.state,{interstellar,system_id,bodies,time,speed,epoch,collisions:true,reference_frame,...history,clock_version:2,paused:true});this.updateCatalog();this.edit();
    }
    launchCollision(data){
      const target=this.state.bodies.find(b=>b.id===data.target),source=this.state.bodies.find(b=>b.id===data.source);
      if(!target||!source||target===source||!['planet','moon'].includes(target.kind)||!['planet','moon','asteroid','comet'].includes(source.kind)||source.debris||source.stream||target.mass<=0||source.mass<=0||source.mass>target.mass)throw new Error('Escolha um alvo maior e um projétil diferente, ambos com massa.');
      const speed=numeric(data.speed??12,'Velocidade',1,100)*86400/AU,angle=numeric(data.angle??25,'Ângulo',0,65)*Math.PI/180;
      if(this.state.bodies.length>974||this.state.bodies.filter(b=>!b.catalog).length+(source.catalog?1:0)+(target.catalog?1:0)>60)throw new Error('Não há espaço para o experimento e seus detritos.');
      this.updateCatalog();
      const distance=(target.radius+source.radius)*1.6/AU;
      for(const b of [source,target]){
        if(b.catalog)b.rotation_period_days=window.OrbitaLab.rotationProfile(b).period;
        delete b.catalog;delete b.kepler;delete b.tidal_heating;
      }
      source.position=target.position.map((x,k)=>x+(k===0?distance:0));
      source.velocity=target.velocity.map((x,k)=>x+speed*(k===0?-Math.cos(angle):k===1?Math.sin(angle):0));
      source.parent=target.id;
      // A local projectile must not trigger a world-scale debris disk just
      // because it was selected from the list of existing bodies.
      source.disruptive=['planet','moon'].includes(source.kind)||source.radius>=target.radius*.08;
      this.state.collisions=true;this.state.paused=false;this.state.speed=.1;this.edit();
    }
    demoImpact(id){
      const planet=this.state.bodies.find(b=>b.id===id&&b.kind==='planet'&&b.mass>0);
      if(!planet)throw new Error('Escolha um planeta para testar o impacto.');
      if(this.state.bodies.filter(b=>!b.catalog).length>=60||this.state.bodies.length>=1000)throw new Error('Limite de corpos atingido.');
      const distance=Math.max(planet.radius*6,200000)/AU;
      this.state.bodies.push({id:globalThis.crypto?.randomUUID?.()||`demo-${Date.now()}-${Math.random().toString(36).slice(2)}`,name:'Asteroide de teste',kind:'asteroid',parent:id,
        mass:EARTH*1e-8,radius:10,color:'#ffb078',position:[planet.position[0]+distance,planet.position[1],planet.position[2]],
        velocity:[planet.velocity[0]-20*86400/AU,planet.velocity[1],planet.velocity[2]]});
      this.state.collisions=true;this.state.paused=false;this.state.speed=.1;this.edit();
    }
    request(path,data={}){
      const now=performance.now(),elapsed=Math.min((now-this.last)/1000,.15);this.last=now;
      const previousTime=this.state.time;
      switch(path){
        case 'state':{
          // A view may slow playback without changing the saved/manual speed or
          // the shared physical clock. Explicit steps and time jumps bypass it.
          const requested=this.playbackSpeed?.(this.state,Math.max(0,elapsed))??this.state.speed;
          const speed=Number.isFinite(requested)?Math.max(0,Math.min(this.state.speed,requested)):this.state.speed;
          if(!this.state.paused)this.advance(Math.max(0,elapsed)*speed);break;
        }
        case 'control':{
          const speed='speed'in data?numeric(data.speed,'Velocidade',.1,365):this.state.speed;
          if('paused'in data&&typeof data.paused!=='boolean')throw new Error('Estado de pausa inválido.');
          this.state.speed=speed;if('paused'in data)this.state.paused=data.paused;break;
        }
        case 'campaign-start':window.OrbitaInterstellar.startCampaign(this.state);this.edit();break;
        case 'sector-conquer':window.OrbitaInterstellar.conquer(this.state,data);this.edit();break;
        case 'interstellar-build':window.OrbitaInterstellar.build(this.state,data);this.edit();break;
        case 'interstellar-launch':window.OrbitaInterstellar.launch(this.state,data);this.edit();break;
        case 'lab-open':{const body=this.state.bodies.find(b=>b.id===data.target);if(!body)throw new Error('Corpo não encontrado.');window.OrbitaLab.ensure(body,this.state);break;}
        case 'lab-action':window.OrbitaLab.apply(this.state,data,years=>this.advanceYears(years,this.onTimeProgress));this.edit();break;
        case 'time-jump':this.advanceYears(numeric(data.years,'Anos do sistema',1,10000000),this.onTimeProgress);this.edit();break;
        case 'lab-step':this.advance(numeric(data.days,'Dias',.01,365));break;
        case 'collision-launch':this.launchCollision(data);break;
        case 'impact-demo':this.demoImpact(data.target);break;
        case 'add':this.add(data);break;
        case 'remove':{
          if(data.id==='sun'){const sun=this.state.bodies.find(b=>b.id==='sun');if(sun)this.state.reference_frame={position:[...sun.position],velocity:[...sun.velocity],time:this.state.time};}
          if(!this.state.bodies.some(b=>b.id===data.id))throw new Error('Corpo não encontrado.');
          const removed=new Set([data.id]);
          if(data.id==='sun'){for(const b of this.state.bodies)if(b.parent==='sun')delete b.parent;}
          else for(let i=0;i<this.state.bodies.length;i++)for(const b of this.state.bodies)if(removed.has(b.parent))removed.add(b.id);
          this.state.bodies=this.state.bodies.filter(b=>!removed.has(b.id));this.edit();break;
        }
        case 'reset':this.reset();break;
        case 'load':this.load(data);break;
        default:throw new Error('Operação desconhecida.');
      }
      window.OrbitaInterstellar.update(this.state,['load','reset'].includes(path)?0:this.state.time-previousTime);
      this.state.energy_error=this.referenceEnergy?Math.abs((this.energy()-this.referenceEnergy)/this.referenceEnergy):0;
      return clone(this.state);
    }
  }
  LocalSimulation.driftConic=driftConic;
  window.OrbitaLocalSimulation=LocalSimulation;
})();
