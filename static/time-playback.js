/* Display-only interpolation; calculated snapshots remain immutable. */
(() => {
 const clone=value=>JSON.parse(JSON.stringify(value));
 const mix=(a,b,t)=>a+(b-a)*t;
 function channels(from,to,display,list){
  if(!from||!to||!display)return;
  for(const key of Object.keys(from)){
   const a=from[key],b=to[key];
   if(typeof a==='number'&&Number.isFinite(a)&&typeof b==='number'&&Number.isFinite(b))list.push([display,key,a,b]);
   else if(a&&b&&typeof a==='object'&&typeof b==='object'&&!Array.isArray(a)&&!Array.isArray(b))channels(a,b,display[key],list);
  }
 }
 function arc(a,b,velocity){
  const ra=Math.hypot(...a),rb=Math.hypot(...b);
  if(ra<1e-14||rb<1e-14)return t=>a.map((v,k)=>mix(v,b[k],t));
  const u=a.map(v=>v/ra),v=b.map(v=>v/rb),dot=Math.max(-1,Math.min(1,u.reduce((s,x,k)=>s+x*v[k],0)));
  const angle=Math.acos(dot);let tangent=v.map((x,k)=>x-u[k]*dot),length=Math.hypot(...tangent);
  if(length<1e-8){
   const hint=velocity||[0,0,0],along=hint.reduce((s,x,k)=>s+x*u[k],0);
   tangent=hint.map((x,k)=>x-along*u[k]);length=Math.hypot(...tangent);
   if(length<1e-12){const axis=Math.abs(u[0])<.8?[1,0,0]:[0,1,0],d=axis.reduce((s,x,k)=>s+x*u[k],0);tangent=axis.map((x,k)=>x-d*u[k]);length=Math.hypot(...tangent);}
  }
  tangent=tangent.map(x=>x/length);
  return t=>u.map((x,k)=>mix(ra,rb,t)*(x*Math.cos(angle*t)+tangent[k]*Math.sin(angle*t)));
 }
 class TimePlayback{
  constructor(initial,years,seconds,profile,reducedMotion=false){
   this.initial=initial;this.current=initial;this.display=initial;this.seconds=seconds;this.days=years*365.25;
   this.rotation=new Map();this.spins=initial.bodies.map(body=>{
    const period=profile(body).period||1,cycles=this.days/period,limit=reducedMotion?0:Math.floor(seconds/6);
    const fraction=((cycles+.5)%1+1)%1-.5;
    return {id:body.id,start:initial.time,period,turns:Math.abs(cycles)<=limit?cycles:Math.sign(cycles)*limit+fraction};
   });
  }
  begin(next,now,milliseconds){
   this.from=this.current;this.to=next;this.started=now;this.duration=milliseconds;
   this.display=clone(this.from);this.values=[];this.paths=[];
   channels(this.from.interstellar,next.interstellar,this.display.interstellar,this.values);
   const before=new Map(this.from.bodies.map(b=>[b.id,b])),after=new Map(next.bodies.map(b=>[b.id,b]));
   const shown=new Map(this.display.bodies.map(b=>[b.id,b]));
   const primary=this.from.bodies.filter(b=>!b.catalog).reduce((best,b)=>!best||b.mass>best.mass?b:best,null);
   const days=next.time-this.from.time;
   for(const body of this.display.bodies){
    const end=after.get(body.id);if(!end)continue;
    channels(body.environment,end.environment,body.environment,this.values);
    for(const key of ['mass','radius'])if(Number.isFinite(body[key])&&Number.isFinite(end[key]))this.values.push([body,key,body[key],end[key]]);
    const parentId=body.parent||(body.id!==primary?.id?primary?.id:null),parent=before.get(parentId),endParent=after.get(parentId);
    if(parent&&endParent&&shown.has(parentId)){
     const a=body.position.map((x,k)=>x-parent.position[k]),b=end.position.map((x,k)=>x-endParent.position[k]);
     const velocity=body.velocity.map((x,k)=>x-parent.velocity[k]);
     const orbit=body.kepler,solver=window.OrbitaLocalSimulation;
     const mu=orbit?.period>0?(2*Math.PI/orbit.period)**2*orbit.a**3:.0002959122082855911*(parent.mass+body.mass);
     let at=arc(a,b,velocity);
     if(solver&&mu>0&&!body.debris){
      at=t=>t===0?a:t===1?b:solver.driftConic(a,velocity,mu,t*days).position;
     }
     this.paths.push({body,parentId,at});
    }else this.paths.push({body,at:t=>body.position.map((_,k)=>mix(before.get(body.id).position[k],end.position[k],t))});
   }
   this.byPath=new Map(this.paths.map(p=>[p.body.id,p]));
   return this.sample(now);
  }
  sample(now){
   if(!this.to)return this.display;
   const t=Math.max(0,Math.min(1,(now-this.started)/Math.max(1,this.duration)));
   this.display.time=mix(this.from.time,this.to.time,t);
   for(const [object,key,a,b] of this.values)object[key]=mix(a,b,t);
   const done=new Set(),active=new Set();
   const place=path=>{
    if(done.has(path.body.id)||active.has(path.body.id))return;
    active.add(path.body.id);const parent=this.byPath.get(path.parentId);if(parent)place(parent);
    const local=path.at(t);path.body.position=local.map((v,k)=>v+(parent?.body.position[k]||0));
    active.delete(path.body.id);done.add(path.body.id);
   };
   this.paths.forEach(place);
   const progress=Math.max(0,Math.min(1,(this.display.time-this.initial.time)/this.days));
   for(const spin of this.spins)this.rotation.set(spin.id,spin.start+spin.period*spin.turns*progress);
   return this.display;
  }
  finish(){this.current=this.to;return this.current;}
 }
 window.OrbitaTimePlayback=TimePlayback;
})();
