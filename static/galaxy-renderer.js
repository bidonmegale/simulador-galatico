/* Object-based galactic scene. Coordinates are parsecs; perspective matches the solar view. */
(() => {
 const TAU=Math.PI*2,SOLAR_TURN_DAYS=900,PC_LY=3.26156;
 // ICRS -> Galactic rotation from the Hipparcos definition (Perryman & ESA 1997).
 const EQUATORIAL_TO_GALACTIC=[[-.0548755604162154,-.873437090234885,-.483835015548713],[.494109427875584,-.444829629960011,.746982244497219],[-.867666149019005,-.198076373431202,.455983776175067]];
 const CENTRAL_BLACK_HOLE=Object.freeze({id:'sagittarius-a-star',name:'Sagittarius A*',color:'#ffb653',kind:'black_hole',catalog:false,position:Object.freeze([0,0,0]),mass_solar:4e6,schwarzschild_radius_km:2*6.67430e-11*4e6*1.98847e30/(299792458**2)/1000,source_url:'https://eventhorizontelescope.org/publications/first-sagittarius-event-horizon-telescope-results-i-shadow-supermassive-black-hole',aliases:['Sagitário A*','Sgr A*','buraco negro','centro galáctico','horizonte de eventos']});
 const colors={O:'#a6c8ff',B:'#bfd8ff',A:'#e5edff',F:'#fff0ce',G:'#ffdf9d',K:'#ffc18b',M:'#f49c82'};
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 function randomSeed(seed){let n=seed>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
 const rotationRate=r=>Math.sqrt(.55*.55+.075*.075)/Math.sqrt(r*r+.075*.075);
 const rotate=(p,a)=>[p[0]*Math.cos(a)-p[1]*Math.sin(a),p[0]*Math.sin(a)+p[1]*Math.cos(a),p[2]];
 function toGalactic(p){return EQUATORIAL_TO_GALACTIC.map(row=>row.reduce((sum,n,k)=>sum+n*p[k],0));}
 function makeCatalog(source){
  const sun=source?.sun_galactocentric_pc||[-8200,0,17];
  return [{id:'sun',name:'Sol',kind:'star',catalog:true,explorable:true,spectral_class:'G',color:colors.G,magnitude:-26.74,distance_pc:0,position:[...sun]},...(source?.stars||[]).map(s=>({...s,catalog_distance_pc:s.distance_pc,distance_pc:Math.hypot(...s.equatorial_pc),kind:'star',catalog:true,color:colors[s.spectral_class]||colors.A,position:toGalactic(s.equatorial_pc).map((v,k)=>v+sun[k])}))];
 }
 // Prescribed density-wave kinematics, not self-consistent N-body gravity.
 // A logarithmic potential supplies finite circular and epicyclic frequencies.
 const SPIRAL_MODEL=Object.freeze({arms:4,pitch_degrees:15,pattern_rate:.70,core_pc:1125,solar_radius_pc:8200,strength:.82,vertical_flattening:.85});
 const smooth=(a,b,x)=>{const u=clamp((x-a)/(b-a),0,1);return u*u*(3-2*u);};
 const wrap=angle=>((angle%TAU)+TAU)%TAU;
 function orbitFrequencies(radius){
  const {core_pc:core,solar_radius_pc:sun,vertical_flattening:q}=SPIRAL_MODEL,r2=radius*radius,c2=core*core;
  const omega=Math.sqrt(sun*sun+c2)/Math.sqrt(r2+c2);
  return {omega,kappa:omega*Math.sqrt(2*(r2+2*c2)/(r2+c2)),nu:omega/q};
 }
 function spiralPhase(radius){return -Math.log(Math.max(100,radius)/2200)/Math.tan(SPIRAL_MODEL.pitch_degrees*Math.PI/180);}
 function armStrength(radius){return SPIRAL_MODEL.strength*smooth(1400,3000,radius)*(1-.35*smooth(10000,15000,radius));}
 function modelPosition(star,days){
  const orbit=star.orbit;if(!orbit)return rotate(star.position,wrap(TAU*days/SOLAR_TURN_DAYS*rotationRate(Math.hypot(...star.position.slice(0,2))/15000)));
  const time=TAU*days/SOLAR_TURN_DAYS,{omega,kappa,nu}=orbitFrequencies(orbit.radius),pattern=SPIRAL_MODEL.pattern_rate;
  const radial=orbit.radial_eccentricity*Math.cos(wrap(orbit.radial_phase+kappa*time));
  const radius=orbit.radius*(1+radial);
  let angle;
  if(orbit.population==='bulge')angle=wrap(orbit.phase+omega*time);
  else{
   const phase=wrap(orbit.phase+(omega-pattern)*time),strength=armStrength(orbit.radius);
   // d(theta)/d(phase)=1-A*cos(m*phase)>0: stars crowd into arms and flow out
   // continuously. The phase map preserves particle IDs and never resets orbits.
   angle=wrap(pattern*time+spiralPhase(orbit.radius)+phase-strength/SPIRAL_MODEL.arms*Math.sin(SPIRAL_MODEL.arms*phase));
  }
  angle-=2*omega/kappa*orbit.radial_eccentricity*Math.sin(wrap(orbit.radial_phase+kappa*time));
  return [radius*Math.cos(angle),radius*Math.sin(angle),orbit.vertical_amplitude*Math.cos(wrap(orbit.vertical_phase+nu*time))];
 }
 function generateStars(count=6500){
  const random=randomSeed(735182),normal=()=>random()+random()+random()+random()+random()+random()-3,result=[];
  for(let i=0;i<count;i++){
   const bulge=i%7===0,r=bulge?Math.max(40,Math.abs(normal())*1600):700+Math.sqrt(-Math.log(1-random()*.98))*6100;
   const orbit={population:bulge?'bulge':'disk',radius:r,phase:random()*TAU,radial_phase:random()*TAU,radial_eccentricity:bulge?.04:.005+random()*.020,vertical_amplitude:Math.abs(normal())*(bulge?700:110),vertical_phase:random()*TAU};
   const spectral=bulge?'K':['B','A','F','G','K','M'][Math.floor(random()*6)];
   const star={id:'galactic-model-'+i,name:'Estrela ilustrativa '+(i+1),kind:'star',catalog:false,orbit,color:colors[spectral],spectral_class:spectral,brightness:.35+random()*.65};
   star.position=modelPosition(star,0);result.push(star);
  }return result;
 }
 class GalaxyRenderer{
  constructor(){
   this.catalog=makeCatalog(window.ORBITA_STAR_CATALOG);this.structural=generateStars();this.blackHole=CENTRAL_BLACK_HOLE;this.horizonGuide=true;this.reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches||false;this.objects=[...this.catalog,...this.structural,this.blackHole];this.byId=new Map(this.objects.map(s=>[s.id,s]));
   this.camera={yaw:.35,pitch:.66,distance:42000,targetDistance:42000,center:[0,0,0],target:[0,0,0],anchor:null,frameRotation:0,frameActive:false,anchorAngle:0,panOffset:[0,0,0]};this.selected=null;this.lastNow=null;this.builds=0;this.key='';this.lastDays=0;
  }
  get(id){return this.byId.get(id)||null;}
  position(star,days=0){return star.kind==='black_hole'?[...star.position]:star.catalog?rotate(star.position,wrap(TAU*days/SOLAR_TURN_DAYS)):modelPosition(star,days);}
  project(point,width,height){
   const c=this.camera,yaw=c.yaw+c.frameRotation,x=point[0]-c.center[0],y=point[1]-c.center[1],z=point[2]-c.center[2],rx=Math.cos(yaw)*x-Math.sin(yaw)*y,ry=Math.sin(yaw)*x+Math.cos(yaw)*y;
   const up=Math.cos(c.pitch)*z-Math.sin(c.pitch)*ry,depth=c.distance-(Math.cos(c.pitch)*ry+Math.sin(c.pitch)*z);if(depth<=Math.max(.0001,c.distance*.005))return null;
   const scale=Math.min(width,height)*1.16/depth;return {x:width*(width<760?.53:.58)+rx*scale,y:height*(width<760&&this.selected===this.blackHole.id ? .34 : .44)-up*scale,depth,scale};
  }
  overview(){Object.assign(this.camera,{target:[0,0,0],targetDistance:42000,anchor:null,frameRotation:0,frameActive:false,anchorAngle:0,panOffset:[0,0,0],yaw:.35,pitch:.66});}
  releaseFocus(){const c=this.camera;c.yaw+=c.frameRotation;c.frameRotation=0;c.frameActive=false;c.anchor=null;c.anchorAngle=0;c.panOffset=[0,0,0];}
  focus(id,distance){
   const star=this.get(id);if(!star)return false;this.releaseFocus();const c=this.camera,point=this.position(star,this.lastDays);
   this.selected=id;c.frameActive=c.distance<900;c.anchor=id;c.anchorAngle=Math.atan2(point[1],point[0]);c.target=point;c.targetDistance=clamp(distance??(star.kind==='black_hole'?2:star.catalog?35:600),2,150000);return true;
  }
  neighborhood(){return this.focus('sun',180);}
  zoom(factor){this.camera.targetDistance=clamp(this.camera.targetDistance*factor,2,150000);}
  orbit(dx,dy){this.camera.yaw+=dx*.005;this.camera.pitch=clamp(this.camera.pitch+dy*.005,-1.56,1.56);}
  pan(dx,dy,width,height){
   const c=this.camera,yaw=c.yaw+c.frameRotation,scale=c.distance/(Math.min(width,height)*1.16),right=[Math.cos(yaw),-Math.sin(yaw),0],up=[-Math.sin(c.pitch)*Math.sin(yaw),-Math.sin(c.pitch)*Math.cos(yaw),Math.cos(c.pitch)];
   const displacement=right.map((n,k)=>-dx*scale*n+dy*scale*up[k]);
   if(c.anchor){const local=rotate(displacement,c.frameRotation);c.panOffset=c.panOffset.map((n,k)=>n+local[k]);}
   c.target=c.target.map((n,k)=>n+displacement[k]);
  }
  top(){this.camera.pitch=1.56;}
  line(g,points,width,height,color,dashed=false){
   g.beginPath();let active=false;for(const point of points){const p=this.project(point,width,height);if(!p||Math.abs(p.x)>width*10||Math.abs(p.y)>height*10){active=false;continue;}if(active)g.lineTo(p.x,p.y);else g.moveTo(p.x,p.y);active=true;}
   g.strokeStyle=color;g.lineWidth=1;g.setLineDash(dashed?[3,5]:[]);g.stroke();g.setLineDash([]);
  }
  drawBlackHole(g,width,height,days,labels=true){
   const p=this.project(this.blackHole.position,width,height);if(!p)return null;
   const radius=clamp(14+Math.log(Math.max(1,42000/this.camera.distance))*11,14,Math.max(14,Math.min(width*.15,height*.19)));
   if(p.x+radius*3<0||p.x-radius*3>width||p.y+radius*3<0||p.y-radius*3>height)return null;
   const detailed=this.selected===this.blackHole.id&&this.camera.distance<100;
   const phase=this.reducedMotion?0:wrap(days*.08),flattening=clamp(Math.abs(Math.sin(this.camera.pitch))*.72,.12,.72);
   const glow=g.createRadialGradient(p.x,p.y,radius*.8,p.x,p.y,radius*3.2);
   glow.addColorStop(0,'#ffb34b36');glow.addColorStop(.45,'#ed74231b');glow.addColorStop(1,'#ff982400');
   g.globalAlpha=1;g.fillStyle=glow;g.fillRect(p.x-radius*3.2,p.y-radius*3.2,radius*6.4,radius*6.4);
   // Emitting gas is illustrative. The dark silhouette masks only this local disk.
   for(let band=0;band<30;band++){
    const a=radius*(1.10+band*.05);g.beginPath();
    for(let i=0;i<=96;i++){
     const angle=i*TAU/96,x=p.x+Math.cos(angle)*a,y=p.y+Math.sin(angle)*a*flattening;
     if(i===0)g.moveTo(x,y);else g.lineTo(x,y);
    }
    const heat=1-band/30;g.lineWidth=Math.max(1,radius*.075);g.strokeStyle=`rgba(255,${Math.round(95+100*heat)},${Math.round(28+95*heat)},${(.035+.19*heat).toFixed(3)})`;g.stroke();
   }
   g.fillStyle='#010205';g.beginPath();g.arc(p.x,p.y,radius,0,TAU);g.fill();
   // A luminous, variable emission ring outlines the larger apparent shadow.
   for(let i=0;i<144;i++){
    const angle=i*TAU/144,brightness=.5+.25*Math.sin(angle*3-phase)+.15*Math.sin(angle*7+phase),r=radius*(1.07+.018*Math.sin(angle*5-phase));
    g.strokeStyle=`rgb(${Math.round(215+40*brightness)},${Math.round(105+140*brightness)},${Math.round(30+125*brightness)})`;
    g.lineWidth=Math.max(1.5,radius*(.055+.035*brightness));g.beginPath();
    g.arc(p.x,p.y,r,angle,angle+TAU/144+.004);g.stroke();
   }
   // Schwarzschild shadow radius = sqrt(27)/2 times the event horizon radius.
   const horizonRadius=radius*2/Math.sqrt(27),guide=detailed&&this.horizonGuide;
   if(guide){
    g.strokeStyle='#a8daf2b0';g.lineWidth=1;g.setLineDash([3,4]);g.beginPath();g.arc(p.x,p.y,horizonRadius,0,TAU);g.stroke();g.setLineDash([]);
    g.font='12px system-ui';g.fillStyle='#c3e8fa';g.fillText('Horizonte de eventos · guia',Math.max(12,p.x-radius*1.2),p.y+radius*1.8);
    g.font='10px system-ui';g.fillStyle='#b9b4ab';g.fillText('Silhueta aparente maior que o horizonte',Math.max(12,p.x-radius*1.35),p.y+radius*1.8+19);
   }
   if(labels||this.selected===this.blackHole.id){
    g.font='12px system-ui';g.fillStyle='#ffd397';g.fillText('Sagittarius A*',p.x+radius*1.2,p.y-radius*.9);
    g.font='10px system-ui';g.fillStyle='#c5ad93';g.fillText(detailed?'Aproximação ilustrativa · escala ampliada':'Centro galáctico · clique para inspecionar',p.x+radius*1.2,p.y-radius*.9+17);
   }
   return {id:this.blackHole.id,x:p.x,y:p.y,r:radius*1.3,depth:p.depth,shadow_radius:radius,event_horizon_radius:horizonRadius,guide,phase,scale_exaggerated:true};
  }
  draw(g,width,height,{days=0,now=0,labels=true,orbits=true}={}){
   if(width<=0||height<=0||!Number.isFinite(days))return null;
   const c=this.camera,dt=this.lastNow==null?1/60:clamp((now-this.lastNow)/1000,1/240,.1),blend=1-Math.exp(-dt*10);this.lastNow=now;this.lastDays=days;
   if(c.anchor&&this.get(c.anchor)){
    c.target=this.position(this.get(c.anchor),days);
    const angle=Math.atan2(c.target[1],c.target[0]);
    // Stabilize only the local neighborhood, before the galactic structure appears.
    // Carry the current orientation and pan into the inertial frame when zooming out.
    const local=c.distance<900&&c.targetDistance<900;
    if(!local||!c.frameActive){
     c.yaw+=c.frameRotation;c.panOffset=rotate(c.panOffset,-c.frameRotation);
     c.frameRotation=0;c.anchorAngle=angle;
    }
    c.frameActive=local;const delta=angle-c.anchorAngle;
    // Co-rotate the viewing frame with the target instead of spinning its neighborhood.
    // User yaw/pitch remain independent; wrapping is geometrically continuous.
    if(local)c.frameRotation=-Math.atan2(Math.sin(delta),Math.cos(delta));
    const offset=rotate(c.panOffset,-c.frameRotation);c.target=c.target.map((n,k)=>n+offset[k]);
   }
   // Follow a moving stellar reference exactly; smooth only user panning and zoom.
   c.center=c.anchor?[...c.target]:c.center.map((n,k)=>n+(c.target[k]-n)*blend);c.distance+= (c.targetDistance-c.distance)*blend;
   if(this.key!==`${width}:${height}`){this.key=`${width}:${height}`;this.builds++;}
   g.globalAlpha=1;g.fillStyle='#080c15';g.fillRect(0,0,width,height);
   const glow=g.createRadialGradient(width*.58,height*.44,0,width*.58,height*.44,width*.7);glow.addColorStop(0,'#101a2b');glow.addColorStop(1,'#080c15');g.fillStyle=glow;g.fillRect(0,0,width,height);
   if(orbits&&c.distance>1500){for(const r of [4000,8200,12000,16000])this.line(g,Array.from({length:129},(_,i)=>[r*Math.cos(i*TAU/128),r*Math.sin(i*TAU/128),0]),width,height,'#9bb1da24',true);}
   const structuralAlpha=clamp((c.distance-900)/2600,0,1),visible=[];
   const selectedStar=this.get(this.selected);
   const source=structuralAlpha>0?this.objects:selectedStar&&!selectedStar.catalog?[...this.catalog,selectedStar]:this.catalog;
   for(const star of source){if(star.kind==='black_hole')continue;if(star.catalog&&c.distance>=2500&&!star.explorable&&star.id!=='sun'&&star.id!==this.selected)continue;const p=this.project(this.position(star,days),width,height);if(p&&p.x>-30&&p.x<width+30&&p.y>-30&&p.y<height+30)visible.push({star,p});}
   visible.sort((a,b)=>b.p.depth-a.p.depth);
   const hits=[];
   for(const {star,p} of visible){
    const prominent=star.catalog||star.id===this.selected,r=prominent?(star.id==='sun'?5.5:clamp(3.4-(star.magnitude||0)*.3,1.8,5)):clamp((star.brightness+.3)*1.4,.6,2.2);
    g.globalAlpha=prominent?1:structuralAlpha*.7;g.fillStyle=star.color;
    if(prominent&&(c.distance<2500||star.id==='sun'||star.id===this.selected)){
     const halo=g.createRadialGradient(p.x,p.y,r*.4,p.x,p.y,r*4);halo.addColorStop(0,star.color+'55');halo.addColorStop(1,star.color+'00');g.fillStyle=halo;g.fillRect(p.x-r*4,p.y-r*4,r*8,r*8);
     const sphere=g.createRadialGradient(p.x-r*.25,p.y-r*.25,.1,p.x,p.y,r);sphere.addColorStop(0,'#fff9e5');sphere.addColorStop(.5,star.color);sphere.addColorStop(1,'#5a3d35');g.fillStyle=sphere;
    }
    g.beginPath();g.arc(p.x,p.y,r,0,TAU);g.fill();
    // The catalogue occupies a small real neighborhood; don't select unresolved copies at galactic scale.
    if(prominent&&(c.distance<2500||star.id==='sun'||star.id===this.selected)||!prominent&&structuralAlpha>.5)hits.push({id:star.id,x:p.x,y:p.y,r:Math.max(7,r+3),priority:prominent?1:0,depth:p.depth});
   }
   g.globalAlpha=1;
   const picked=visible.find(s=>s.star.id===this.selected);if(picked){g.strokeStyle='#d2c3ffa0';g.lineWidth=1;g.setLineDash([3,4]);g.beginPath();g.arc(picked.p.x,picked.p.y,10,0,TAU);g.stroke();g.setLineDash([]);}
   const blackHole=this.drawBlackHole(g,width,height,days,labels);if(blackHole)hits.push({...blackHole,priority:3});
   const markers=[],reserved=blackHole&&width>=760?[{x:blackHole.x-blackHole.r*2.1,y:blackHole.y-blackHole.r*1.2,w:blackHole.r*4.2,h:blackHole.r*2.4}]:[];
   // Callouts separate nearby catalogue hosts without moving their real positions.
   const explorers=visible.filter(s=>s.star.explorable).sort((a,b)=>(b.star.id==='sun')-(a.star.id==='sun')||a.star.name.localeCompare(b.star.name));
   g.font='11px system-ui';
   for(const {star,p} of explorers){
    g.strokeStyle='#9de4ce';g.lineWidth=1.5;g.beginPath();g.arc(p.x,p.y,8,0,TAU);g.stroke();
    const w=Math.min(178,width<760?(width-36)/2:width-24),h=23;let box;
    if(width<760&&explorers.length>14)box={x:markers.length%2?width-w-12:12,y:100+Math.floor(markers.length/2)*27,w,h};
    for(let i=0;i<200&&!box;i++){
     const slot=i%40,column=Math.floor(i/40),row=slot===0?0:(slot%2?1:-1)*Math.ceil(slot/2);
     const candidate={x:width<760?(column%2?12:width-w-12):clamp(p.x+15-column*(w+8),12,Math.max(12,width-w-12)),y:clamp(p.y-11+row*27,width<760?120:145,Math.max(width<760?120:145,height-(width<760?140:195)-h)),w,h};
     if(![...markers,...reserved].some(b=>candidate.x<b.x+b.w+5&&candidate.x+candidate.w+5>b.x&&candidate.y<b.y+b.h+3&&candidate.y+candidate.h+3>b.y)){box=candidate;break;}
    }
    if(!box){
     const top=width<760?100:145,bottom=height-(width<760?110:195)-h;
     for(let y=top;y<=bottom&&!box;y+=27)for(let x=12;x+w<=width-12;x+=w+8){
      const candidate={x,y,w,h};
      if(![...markers,...reserved].some(b=>candidate.x<b.x+b.w+5&&candidate.x+w+5>b.x&&candidate.y<b.y+b.h+3&&candidate.y+h+3>b.y)){box=candidate;break;}
     }
    }
    if(!box)continue;
    markers.push({...box,id:star.id});
    g.strokeStyle='#9de4ce70';g.lineWidth=1;g.beginPath();g.moveTo(p.x,p.y);g.lineTo(box.x,box.y+h/2);g.stroke();
    g.fillStyle=star.id===this.selected?'#28394d':'#101e2feb';g.fillRect(box.x,box.y,w,h);
    g.strokeStyle='#9de4ce70';g.strokeRect(box.x,box.y,w,h);g.fillStyle='#b9f4df';g.fillText('◉ '+star.name,box.x+7,box.y+16);
    hits.push({id:star.id,x:box.x+w/2,y:box.y+h/2,w,h,r:10,priority:2,depth:p.depth});
   }
   if(labels){
    const placed=[...markers];g.font='12px system-ui';const named=visible.filter(s=>!s.star.explorable&&(s.star.catalog||s.star.id===this.selected)&&(c.distance<2500||s.star.id==='sun'||s.star.id===this.selected));
    named.sort((a,b)=>(b.star.id===this.selected)-(a.star.id===this.selected)||(a.star.id==='sun'?-1:b.star.id==='sun'?1:0)||(a.star.magnitude||0)-(b.star.magnitude||0));
    for(const {star,p} of named){const box={x:p.x+10,y:p.y-17,w:Math.max(48,star.name.length*7),h:17};if(box.x+box.w>width-12||box.y<85||box.y>height-180)continue;if(placed.some(b=>box.x<b.x+b.w&&box.x+box.w>b.x&&box.y<b.y+b.h&&box.y+box.h>b.y))continue;placed.push(box);g.fillStyle=star.id===this.selected?'#e2d8ff':'#c8d4e5';g.fillText(star.name,box.x,box.y+12);}
   }
   const sun=this.project(this.position(this.get('sun'),days),width,height);
   this.hits=hits;return {sun,hits,blackHole,explorableMarkers:markers,catalogCount:this.catalog.length,visibleCount:visible.length,scale_pc:c.distance};
  }
 }
 GalaxyRenderer.CENTRAL_BLACK_HOLE=CENTRAL_BLACK_HOLE;GalaxyRenderer.SPIRAL_MODEL=SPIRAL_MODEL;GalaxyRenderer.orbitFrequencies=orbitFrequencies;GalaxyRenderer.spiralPhase=spiralPhase;GalaxyRenderer.armStrength=armStrength;GalaxyRenderer.modelPosition=modelPosition;
 GalaxyRenderer.randomSeed=randomSeed;GalaxyRenderer.rotationRate=rotationRate;GalaxyRenderer.generateStars=generateStars;GalaxyRenderer.toGalactic=toGalactic;GalaxyRenderer.makeCatalog=makeCatalog;GalaxyRenderer.SOLAR_TURN_DAYS=SOLAR_TURN_DAYS;GalaxyRenderer.PC_LY=PC_LY;
 window.OrbitaGalaxyRenderer=GalaxyRenderer;
})();

/* Build editable local scenarios from the documented exoplanet sample. */
window.OrbitaExoplanets={
 stellarInfo(body){
  const entry=window.ORBITA_STAR_CATALOG.stars.find(s=>s.name===body.name);
  const spectral=entry?.spectral_type||entry?.spectral_class||(body.name==='Sol'?'G2V':'Não catalogada');
  const colors={O:'#a6c8ff',B:'#bfd8ff',A:'#e5edff',F:'#fff0ce',G:'#ffdf9d',K:'#ffc18b',M:'#f49c82'};
  const size=body.radius/695700;
  const family=size>10?'Gigante':size>2?'Subgigante':spectral.startsWith('M')?'Anã vermelha':'Sequência principal';
  return {spectral,label:spectral==='Não catalogada'?spectral:family+' · '+spectral,color:colors[spectral[0]]||body.color};
 },
 get(id){return window.ORBITA_STAR_CATALOG.planetary_systems?.find(s=>s.star_id===id);},
 create(id,epoch){
  const system=this.get(id);if(!system)throw new Error('Sistema não disponível.');
  const EARTH=3.0034896e-6,G=.0002959122082855911,AU=149597870.7;
  const star={id:'sun',name:system.name,kind:'star',mass:system.stellar_mass_solar,radius:system.stellar_radius_solar*695700,luminosity_solar:system.luminosity_solar,color:system.stellar_mass_solar<.6?'#ffad82':'#ffdc9a',position:[0,0,0],velocity:[0,0,0]};
  star.color=this.stellarInfo(star).color;
  const colors=['#d6a37b','#c5b9aa','#db9e78','#92b4c6','#b9ac91','#abbed3','#c0b6cc'];
  const bodies=[star,...system.planets.map((p,i)=>{
   const mass=p.mass_earth??p.radius_earth**3,radius=p.radius_earth??(mass>30?11.209:Math.cbrt(mass));
   const phase=i*2.3999632297,e=p.eccentricity,a=p.semimajor_au,r=a*(1-e),v=Math.sqrt(G*(star.mass+mass*EARTH)*(1+e)/r);
   const body={id:id+'-planet-'+i,name:p.name,kind:'planet',exoplanet_class:mass>30?'gas':'rock',mass:mass*EARTH,radius:radius*6371,color:colors[i%colors.length],position:[r*Math.cos(phase),r*Math.sin(phase),0],velocity:[-v*Math.sin(phase),v*Math.cos(phase),0]};
   if(window.OrbitaLab?.giant(body)||(radius*6371>=15000&&5514*mass/radius**3<3000))body.exoplanet_class='gas';
   return body;
  })];
  // Put the complete system in its barycentric frame.
  const total=bodies.reduce((s,b)=>s+b.mass,0),center=[0,1,2].map(k=>bodies.reduce((s,b)=>s+b.mass*b.position[k],0)/total),velocity=[0,1,2].map(k=>bodies.reduce((s,b)=>s+b.mass*b.velocity[k],0)/total);
  for(const body of bodies){body.position=body.position.map((v,k)=>v-center[k]);body.velocity=body.velocity.map((v,k)=>v-velocity[k]);}
  const scenario={version:1,clock_version:2,system_id:id,epoch,time:0,speed:.1,paused:true,collisions:true,bodies,events:[],collision_count:0,revision:0};
  for(const body of bodies)window.OrbitaLab?.ensure(body,scenario);
  return scenario;
 }
};
