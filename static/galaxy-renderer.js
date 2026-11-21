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
 const orbitConstants=new WeakMap();
 function modelPosition(star,days){
  const orbit=star.orbit;if(!orbit)return rotate(star.position,wrap(TAU*days/SOLAR_TURN_DAYS*rotationRate(Math.hypot(...star.position.slice(0,2))/15000)));
  let constants=orbitConstants.get(orbit);
  if(!constants||constants.radius!==orbit.radius){constants={...orbitFrequencies(orbit.radius),radius:orbit.radius,strength:armStrength(orbit.radius),spiral:spiralPhase(orbit.radius)};orbitConstants.set(orbit,constants);}
  const time=TAU*days/SOLAR_TURN_DAYS,{omega,kappa,nu}=constants,pattern=SPIRAL_MODEL.pattern_rate;
  const radial=orbit.radial_eccentricity*Math.cos(wrap(orbit.radial_phase+kappa*time));
  const radius=orbit.radius*(1+radial);
  let angle;
  if(orbit.population==='bulge')angle=wrap(orbit.phase+omega*time);
  else{
   const phase=wrap(orbit.phase+(omega-pattern)*time),strength=constants.strength;
   // d(theta)/d(phase)=1-A*cos(m*phase)>0: stars crowd into arms and flow out
   // continuously. The phase map preserves particle IDs and never resets orbits.
   angle=wrap(pattern*time+constants.spiral+phase-strength/SPIRAL_MODEL.arms*Math.sin(SPIRAL_MODEL.arms*phase));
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
 // A single transparent point-cloud pass replaces thousands of Canvas paths.
 // Positions and hit testing use the same projection as the GPU.
 class GalacticStarLayer{
  constructor(){
   this.available=false;this.data=new Float32Array(6500*7);
   if(typeof WebGLRenderingContext==='undefined'||!window.document)return;
   this.canvas=window.document.createElement('canvas');
   this.canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();this.available=false;});
   this.canvas.addEventListener('webglcontextrestored',()=>this.initialize());
   this.initialize();
  }
  initialize(){
   this.available=false;
   try{
    const gl=this.canvas.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false});if(!gl)return;
    this.gl=gl;
    const compile=(type,source)=>{const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){gl.deleteShader(shader);throw new Error('Galactic shader');}return shader;};
    const vertex=compile(gl.VERTEX_SHADER,`
     attribute vec3 aPoint;attribute vec4 aColor;uniform vec2 uSize;uniform float uDpr;
     varying vec4 vColor;varying float vRadius;
     void main(){gl_Position=vec4(aPoint.x/uSize.x*2.0-1.0,1.0-aPoint.y/uSize.y*2.0,0.0,1.0);
      vRadius=aPoint.z*uDpr;gl_PointSize=ceil(vRadius*2.0+2.0);vColor=aColor;}
    `);
    const fragment=compile(gl.FRAGMENT_SHADER,`
     precision mediump float;varying vec4 vColor;varying float vRadius;
     void main(){float size=ceil(vRadius*2.0+2.0);float distance=length((gl_PointCoord-.5)*size);
      float coverage=clamp(vRadius+.5-distance,0.0,1.0);float alpha=vColor.a*coverage;
      gl_FragColor=vec4(vColor.rgb*alpha,alpha);}
    `);
    this.program=gl.createProgram();gl.attachShader(this.program,vertex);gl.attachShader(this.program,fragment);gl.linkProgram(this.program);
    gl.deleteShader(vertex);gl.deleteShader(fragment);
    if(!gl.getProgramParameter(this.program,gl.LINK_STATUS))throw new Error('Galactic program');
    this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,this.data.byteLength,gl.DYNAMIC_DRAW);
    this.point=gl.getAttribLocation(this.program,'aPoint');this.color=gl.getAttribLocation(this.program,'aColor');
    this.size=gl.getUniformLocation(this.program,'uSize');this.dpr=gl.getUniformLocation(this.program,'uDpr');
    this.available=true;
   }catch{this.available=false;}
  }
  attach(target){
   if(!this.available||!target?.parentNode)return false;
   if(!this.direct){
    this.canvas.className='galaxy-star-layer';this.canvas.setAttribute('aria-hidden','true');
    target.parentNode.insertBefore(this.canvas,target);this.direct=true;
   }
   return true;
  }
  draw(g,width,height,visible,selected,alpha){
   if(!this.available||this.gl.isContextLost())return false;
   const gl=this.gl,dpr=Math.min(window.devicePixelRatio||1,2),w=Math.round(width*dpr),h=Math.round(height*dpr);
   if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}
   let offset=0;
   for(const {star,p} of visible){
    if(star.catalog||star.id===selected)continue;
    const rgb=parseInt(star.color.slice(1),16),level=Math.min(3,Math.floor(star.brightness*4));
    this.data[offset++]=p.x;this.data[offset++]=p.y;this.data[offset++]=clamp((star.brightness**3+.15)*1.15,.35,1.35);
    this.data[offset++]=(rgb>>16)/255;this.data[offset++]=(rgb>>8&255)/255;this.data[offset++]=(rgb&255)/255;
    this.data[offset++]=alpha*(.35+(level+.5)/4*.55);
   }
   gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
   gl.useProgram(this.program);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
   gl.bufferSubData(gl.ARRAY_BUFFER,0,this.data.subarray(0,offset));
   gl.enableVertexAttribArray(this.point);gl.vertexAttribPointer(this.point,3,gl.FLOAT,false,28,0);
   gl.enableVertexAttribArray(this.color);gl.vertexAttribPointer(this.color,4,gl.FLOAT,false,28,12);
   gl.uniform2f(this.size,width,height);gl.uniform1f(this.dpr,dpr);
   gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   gl.drawArrays(gl.POINTS,0,offset/7);
   if(!this.direct){g.globalAlpha=1;g.drawImage(this.canvas,0,0,width,height);}
   return true;
  }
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
  overview(immediate=false){Object.assign(this.camera,{target:[0,0,0],targetDistance:42000,anchor:null,frameRotation:0,frameActive:false,anchorAngle:0,panOffset:[0,0,0],yaw:.35,pitch:.66});if(immediate){this.camera.center=[0,0,0];this.camera.distance=42000;}}
  releaseFocus(){const c=this.camera;c.yaw+=c.frameRotation;c.frameRotation=0;c.frameActive=false;c.anchor=null;c.anchorAngle=0;c.panOffset=[0,0,0];}
  focus(id,distance){
   const star=this.get(id);if(!star)return false;this.releaseFocus();const c=this.camera,point=this.position(star,this.lastDays);
   this.selected=id;c.frameActive=c.distance<900;c.anchor=id;c.anchorAngle=Math.atan2(point[1],point[0]);c.target=point;c.targetDistance=clamp(distance??(star.kind==='black_hole'?2:star.catalog?35:600),2,150000);return true;
  }
  neighborhood(){return this.focus('sun',180);}
  zoom(factor){
   const c=this.camera;c.targetDistance=clamp(c.targetDistance*factor,2,150000);
   // An overview must not keep chasing a star around the galactic center.
   if(factor>1&&c.targetDistance>=2500&&c.anchor){this.releaseFocus();c.target=[0,0,0];}
  }
  orbit(dx,dy){this.camera.yaw+=dx*.005;this.camera.pitch+=dy*.005;}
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
   const radius=clamp(9+Math.log(Math.max(1,42000/this.camera.distance))*11,9,Math.max(9,Math.min(width*.15,height*.19)));
   if(p.x+radius*3<0||p.x-radius*3>width||p.y+radius*3<0||p.y-radius*3>height)return null;
   const detailed=this.selected===this.blackHole.id&&this.camera.distance<100;
   const phase=this.reducedMotion?0:wrap(days*.08),flattening=clamp(Math.abs(Math.sin(this.camera.pitch))*.72,.12,.72);
   const glow=g.createRadialGradient(p.x,p.y,0,p.x,p.y,radius*3.4);
   glow.addColorStop(0,'#ffe6bc30');glow.addColorStop(.35,'#edb7751c');glow.addColorStop(.7,'#a87c7210');glow.addColorStop(1,'#a87c7200');
   g.globalAlpha=1;g.fillStyle=glow;g.fillRect(p.x-radius*3.4,p.y-radius*3.4,radius*6.8,radius*6.8);
   // Smooth emitting gas, aligned with the galactic disk. Fewer paths than
   // the former segmented, wobbling outline; the silhouette stays circular.
   const segments=radius<20?48:96;
   const disk=(a,front=false)=>{
    g.beginPath();
    for(let i=0;i<=segments;i++){
     const angle=i*(front?Math.PI:TAU)/segments;
     const x=p.x+Math.cos(angle)*a;
     const y=p.y+(front?radius*.72:0)+Math.sin(angle)*a*flattening*(front?.30:1);
     if(i===0)g.moveTo(x,y);else g.lineTo(x,y);
    }
    g.stroke();
   };
   g.save();g.translate(p.x,p.y);g.scale(1,flattening);
   const gas=g.createRadialGradient(0,0,0,0,0,radius*2.9);
   gas.addColorStop(0,'#ffe6b800');gas.addColorStop(.26,'#ffe6b870');
   gas.addColorStop(.40,'#f8d5a66b');gas.addColorStop(.58,'#ddb18b38');
   gas.addColorStop(.80,'#b4877615');gas.addColorStop(1,'#b4877600');
   g.globalAlpha=this.reducedMotion?1:.96+.04*Math.cos(phase);
   g.fillStyle=gas;g.fillRect(-radius*2.9,-radius*2.9,radius*5.8,radius*5.8);g.restore();
   g.globalAlpha=1;
   const silhouette=g.createRadialGradient(p.x,p.y,0,p.x,p.y,radius*1.02);
   silhouette.addColorStop(0,'#010205');silhouette.addColorStop(.96,'#010205');silhouette.addColorStop(1,'#01020500');
   g.fillStyle=silhouette;g.fillRect(p.x-radius*1.02,p.y-radius*1.02,radius*2.04,radius*2.04);
   // Continuous radial emission gives an antialiased ivory/gold photon ring.
   const ring=g.createRadialGradient(p.x,p.y,0,p.x,p.y,radius*1.5);
   ring.addColorStop(0,'#ffd79a00');ring.addColorStop(.64,'#ffd79a00');
   ring.addColorStop(.675,'#fff4dce6');ring.addColorStop(.70,'#ffe2b69e');
   ring.addColorStop(.76,'#efb87830');ring.addColorStop(1,'#efb87800');
   g.fillStyle=ring;g.fillRect(p.x-radius*1.5,p.y-radius*1.5,radius*3,radius*3);
   // A faint foreground ribbon suggests depth while leaving the center open.
   for(let band=0;band<4;band++){
    g.lineWidth=Math.max(.65,radius*.035);g.strokeStyle=`rgba(255,226,183,${.20-band*.035})`;
    disk(radius*(1.35+band*.14),true);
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
  stellarGlowSprite(){
   if(this.glowSprite!==undefined)return this.glowSprite;
   this.glowSprite=null;
   const canvas=typeof OffscreenCanvas==='function'?new OffscreenCanvas(128,128):window.document?.createElement('canvas');
   if(!canvas)return null;
   canvas.width=canvas.height=128;
   const context=canvas.getContext('2d');if(!context)return null;
   const haze=context.createRadialGradient(64,64,0,64,64,64);
   haze.addColorStop(0,'rgba(134,160,255,1)');haze.addColorStop(.45,'rgba(100,113,210,.466667)');haze.addColorStop(1,'#667bdd00');
   context.fillStyle=haze;context.fillRect(0,0,128,128);
   this.glowSprite=canvas;return canvas;
  }
  drawStellarGlow(g,width,height,days,alpha){
   if(alpha<=0)return;
   // Diffuse starlight follows the same density-wave phase as the model stars.
   // No occlusion or illumination changes are applied to planetary materials.
   const sprite=this.stellarGlowSprite();
   if(sprite)g.globalCompositeOperation='lighter';
   g.globalAlpha=alpha;
   for(let arm=0;arm<SPIRAL_MODEL.arms;arm++){
    for(let i=0;i<30;i++){
     const radius=1800+i*420,angle=spiralPhase(radius)+arm*TAU/SPIRAL_MODEL.arms+wrap(TAU*days/SOLAR_TURN_DAYS*SPIRAL_MODEL.pattern_rate);
     const p=this.project([radius*Math.cos(angle),radius*Math.sin(angle),0],width,height);if(!p)continue;
     const size=clamp(p.scale*(420+radius*.045),1,100),fade=Math.sin(i/30*Math.PI);
     if(p.x+size<0||p.x-size>width||p.y+size<0||p.y-size>height)continue;
     if(sprite){
      g.globalAlpha=alpha*fade*.225;
      g.drawImage(sprite,p.x-size,p.y-size,size*2,size*2);
      continue;
     }
     const haze=g.createRadialGradient(p.x,p.y,0,p.x,p.y,size);
     haze.addColorStop(0,`rgba(134,160,255,${.225*fade})`);haze.addColorStop(.45,`rgba(100,113,210,${.105*fade})`);haze.addColorStop(1,'#667bdd00');
     g.fillStyle=haze;g.fillRect(p.x-size,p.y-size,size*2,size*2);
    }
   }
   if(sprite)g.globalCompositeOperation='source-over';
   g.globalAlpha=alpha;
   const center=this.project([0,0,0],width,height);
   if(center){
    const size=clamp(center.scale*3300,1,300),core=g.createRadialGradient(center.x,center.y,0,center.x,center.y,size);
    core.addColorStop(0,'#ffe9b78a');core.addColorStop(.16,'#f9c98b50');core.addColorStop(.45,'#cf9b8b24');core.addColorStop(1,'#bb8bc000');
    g.fillStyle=core;g.fillRect(center.x-size,center.y-size,size*2,size*2);
   }
   g.globalAlpha=1;
  }
  draw(g,width,height,{days=0,now=0,labels=true,orbits=false,infrastructure=null,territories=[],missions=[]}={}){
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
   labels=labels&&c.distance<12000;
   if(this.key!==`${width}:${height}`){this.key=`${width}:${height}`;this.builds++;}
   this.starLayer??=new GalacticStarLayer();
   const directStars=this.starLayer.available&&!this.starLayer.gl.isContextLost()&&this.starLayer.attach(g.canvas);
   g.globalAlpha=1;
   if(directStars){
    g.clearRect(0,0,width,height);
    if(this.starLayer.backgroundWidth!==width){this.starLayer.canvas.style.background=`radial-gradient(circle ${width*.7}px at 58% 44%, #101a2b, #080c15)`;this.starLayer.backgroundWidth=width;}
   }else{
    g.fillStyle='#080c15';g.fillRect(0,0,width,height);
    const glow=g.createRadialGradient(width*.58,height*.44,0,width*.58,height*.44,width*.7);glow.addColorStop(0,'#101a2b');glow.addColorStop(1,'#080c15');g.fillStyle=glow;g.fillRect(0,0,width,height);
   }
   if(orbits&&c.distance>1500){for(const r of [4000,8200,12000,16000])this.line(g,Array.from({length:129},(_,i)=>[r*Math.cos(i*TAU/128),r*Math.sin(i*TAU/128),0]),width,height,'#9bb1da24',true);}
   const structuralAlpha=clamp((c.distance-900)/2600,0,1),visible=[];
   // Territory boundaries are a strategic overlay, not shadows on celestial bodies.
   if(c.distance>6000)for(const sector of territories){
    const index=Number(sector.id.split('-')[1]),a=index*TAU/12,b=a+TAU/12-.025;
    const points=[];
    for(let j=0;j<=18;j++){const angle=a+(b-a)*j/18;points.push([14500*Math.cos(angle),14500*Math.sin(angle),0]);}
    for(let j=18;j>=0;j--){const angle=a+(b-a)*j/18;points.push([4500*Math.cos(angle),4500*Math.sin(angle),0]);}
    const projected=points.map(p=>this.project(p,width,height));if(projected.some(p=>!p))continue;
    g.save();g.fillStyle=sector.progress===1?'#71e8bb24':'#ffc66e18';g.strokeStyle=sector.progress===1?'#87f3c4aa':'#ffd38caa';g.lineWidth=1.5;
    g.beginPath();projected.forEach((p,i)=>i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));g.closePath();g.fill();g.stroke();
    const label=this.project([10000*Math.cos((a+b)/2),10000*Math.sin((a+b)/2),0],width,height);
    if(label){g.fillStyle=sector.progress===1?'#b7ffdd':'#ffe0a1';g.font='11px sans-serif';g.fillText((window.OrbitaInterstellar?.SECTORS[index]?.name||'Setor')+' '+Math.round(sector.progress*100)+'%',label.x,label.y);}
    // Industrial nodes appear as the sector is integrated.
    for(let j=0;j<Math.ceil(sector.progress*20);j++){const angle=a+.04+(b-a-.08)*(j%5)/4,r=6000+Math.floor(j/5)*2100,p=this.project([r*Math.cos(angle),r*Math.sin(angle),0],width,height);if(p){g.fillStyle='#b2ffe5';g.fillRect(p.x-1.5,p.y-1.5,3,3);}}
    g.restore();
   }
   for(const mission of missions){
    const origin=this.get(mission.origin),target=this.get(mission.target);if(!origin||!target)continue;
    const a=this.position(origin,days),b=this.position(target,days);
    this.line(g,[a,b],width,height,mission.status==='outpost'?'#86edc56a':'#ffd38c8a');
    const p=this.project(b,width,height);if(p&&c.distance<6000){g.save();g.strokeStyle=mission.status==='outpost'?'#91ffd3':'#ffd38c';g.lineWidth=1.5;g.beginPath();g.arc(p.x,p.y,13,0,TAU);g.stroke();g.restore();}
   }
   this.drawStellarGlow(g,width,height,days,structuralAlpha);
   const selectedStar=this.get(this.selected);
   const source=structuralAlpha>0?this.objects:selectedStar&&!selectedStar.catalog?[...this.catalog,selectedStar]:this.catalog;
   const yaw=c.yaw+c.frameRotation,cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(c.pitch),sp=Math.sin(c.pitch),focal=Math.min(width,height)*1.16;
   const screenX=width*(width<760?.53:.58),screenY=height*(width<760&&this.selected===this.blackHole.id?.34:.44);
   const projectStar=point=>{const x=point[0]-c.center[0],y=point[1]-c.center[1],z=point[2]-c.center[2],rx=cy*x-sy*y,ry=sy*x+cy*y,depth=c.distance-(cp*ry+sp*z);if(depth<=Math.max(.0001,c.distance*.005))return null;const scale=focal/depth;return {x:screenX+rx*scale,y:screenY-(cp*z-sp*ry)*scale,depth,scale};};
   for(const star of source){if(star.kind==='black_hole')continue;if(star.catalog&&c.distance>=2500&&star.id!=='sun'&&star.id!==this.selected&&!labels)continue;const p=projectStar(this.position(star,days));if(p&&p.x>-30&&p.x<width+30&&p.y>-30&&p.y<height+30)visible.push({star,p});}

   const hits=[];
   this.starLayer.draw(g,width,height,visible,this.selected,structuralAlpha);
   for(const {star,p} of visible){
    const prominent=star.catalog||star.id===this.selected,r=prominent?(star.id==='sun'?5.5:clamp(3.4-(star.magnitude||0)*.3,1.8,5)):clamp((star.brightness**3+.15)*1.15,.35,1.35);
    if(prominent){
    g.globalAlpha=1;g.fillStyle=star.color;
    if(prominent&&(c.distance<2500||star.id==='sun'||star.id===this.selected)){
     const halo=g.createRadialGradient(p.x,p.y,r*.4,p.x,p.y,r*4);halo.addColorStop(0,star.color+'55');halo.addColorStop(1,star.color+'00');g.fillStyle=halo;g.fillRect(p.x-r*4,p.y-r*4,r*8,r*8);
     const sphere=g.createRadialGradient(p.x-r*.25,p.y-r*.25,.1,p.x,p.y,r);sphere.addColorStop(0,'#fff9e5');sphere.addColorStop(.5,star.color);sphere.addColorStop(1,'#5a3d35');g.fillStyle=sphere;
    }
    g.beginPath();g.arc(p.x,p.y,r,0,TAU);g.fill();
    }
    if(prominent&&(c.distance<2500||star.id===this.selected))infrastructure?.(star,p,r);
    // The catalogue occupies a small real neighborhood; don't select unresolved copies at galactic scale.
    if(prominent&&(c.distance<2500||star.id==='sun'||star.id===this.selected)||!prominent&&structuralAlpha>.5)hits.push({id:star.id,x:p.x,y:p.y,r:Math.max(7,r+3),priority:prominent?1:0,depth:p.depth});
   }
   g.globalAlpha=1;
   const picked=visible.find(s=>s.star.id===this.selected);if(picked){g.strokeStyle='#d2c3ffa0';g.lineWidth=1;g.setLineDash([3,4]);g.beginPath();g.arc(picked.p.x,picked.p.y,10,0,TAU);g.stroke();g.setLineDash([]);}
   const blackHole=this.drawBlackHole(g,width,height,days,labels);if(blackHole)hits.push({...blackHole,priority:3});
   const markers=[],reserved=blackHole&&width>=760?[{x:blackHole.x-blackHole.r*2.1,y:blackHole.y-blackHole.r*1.2,w:blackHole.r*4.2,h:blackHole.r*2.4}]:[];
   // Callouts separate nearby catalogue hosts without moving their real positions.
   const labelLimit=width<760?Math.max(2,Math.min(12,2*Math.floor((height-260)/27))):24;
   const explorers=visible.filter(s=>s.star.explorable&&labels).sort((a,b)=>(b.star.id===this.selected)-(a.star.id===this.selected)||(b.star.id==='sun')-(a.star.id==='sun')||Math.hypot(a.p.x-width*.58,a.p.y-height*.5)-Math.hypot(b.p.x-width*.58,b.p.y-height*.5)).slice(0,labelLimit);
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
   this.hits=hits;return {sun,hits,blackHole,labelsVisible:labels,explorableMarkers:markers,catalogCount:this.catalog.length,visibleCount:visible.length,scale_pc:c.distance};
  }
 }
 GalaxyRenderer.StarLayer=GalacticStarLayer;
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
  const family=entry?.id==='aavso-v1400-centauri'?'Pré-sequência principal':size>10?'Gigante':size>2?'Subgigante':spectral.startsWith('M')?'Anã vermelha':'Sequência principal';
  return {spectral,label:spectral==='Não catalogada'?spectral:family+' · '+spectral,color:colors[spectral[0]]||body.color};
 },
 get(id){
  const source=window.ORBITA_STAR_CATALOG.planetary_systems;
  if(this.systemSource!==source){this.systemSource=source;this.systemIndex=new Map((source||[]).map(s=>[s.star_id,s]));}
  return this.systemIndex.get(id);
 },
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
