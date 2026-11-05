/* Native WebGL spherical surfaces. Geography is local; other detail is procedural. */
(() => {
const vertex=`attribute vec2 aPosition; varying vec2 vPosition;
void main(){vPosition=aPosition;gl_Position=vec4(aPosition,0.0,1.0);}`;
const fragment=`precision highp float;
varying vec2 vPosition;
uniform float uExtent,uType,uRotation,uTilt,uHasSun,uDetail,uEarthReady;
uniform float uZoom,uAir,uVolumeQuality;uniform vec2 uViewOffset;
uniform float uLabWater,uLabIce,uLabSteam,uLabHeat;
uniform float uBiosphere,uCities,uDust,uCivilDamage;
uniform float uSurfaceSeed,uSurfaceStyle,uPixelSize,uWeatherTime;
uniform vec4 uCraterSites[8];uniform float uCraterHeat[8];
uniform vec3 uBlastPoint;uniform float uBlastAge,uBlastPower,uAtmosphericImpact,uBlastScale,uBlastMaterial;
uniform vec3 uLight,uTint;
uniform mat3 uViewToWorld;
uniform sampler2D uEarth,uSurface;
uniform float uSurfaceReady;
const float PI=3.141592653589793;
float hash(float n){return fract(sin(n)*43758.5453);}
float noise(vec3 x){
 vec3 p=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);float n=dot(p,vec3(1.0,57.0,113.0));
 return mix(mix(mix(hash(n),hash(n+1.0),f.x),mix(hash(n+57.0),hash(n+58.0),f.x),f.y),mix(mix(hash(n+113.0),hash(n+114.0),f.x),mix(hash(n+170.0),hash(n+171.0),f.x),f.y),f.z);
}
float fbm(vec3 p){return .53*noise(p)+.27*noise(p*2.03)+.13*noise(p*4.11)+.07*noise(p*8.17);}
vec3 rotateX(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z);}
vec3 rotateZ(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x-s*p.y,s*p.x+c*p.y,p.z);}
vec3 bodyNormal(vec3 n){return rotateZ(rotateX(n,-uTilt),-uRotation);}
float ringDensity(float r,float pixelWidth){
 float inside=smoothstep(1.22,1.26,r)*(1.0-smoothstep(2.28,2.33,r));
 float gaps=1.0-.9*smoothstep(1.945,1.96,r)*(1.0-smoothstep(2.015,2.03,r));
 // Attenuate bands smaller than a projected pixel, especially edge-on rings.
 vec3 frequency=vec3(70.,150.,270.);
 vec3 filter=exp(-.10*frequency*frequency*pixelWidth*pixelWidth);
 float bands=.58+dot(vec3(.18,.10,.06)*filter,sin(r*frequency));
 return inside*gaps*clamp(bands,.12,.93);
}
float region(vec2 coordinate,vec2 center,vec2 spread){
 vec2 d=coordinate-center;d.x=atan(sin(d.x),cos(d.x));return exp(-dot(d/spread,d/spread)*2.0);
}
// Albedo-only crater detail: concentric mineral rims and ejecta, never a
// directional light or a dark hemisphere. Uniform on the entire sphere.
vec3 hash3(vec3 p){return fract(sin(vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6))))*43758.5453);}
vec3 craterMaterial(vec3 point,float seed){
 vec3 material=vec3(0.);
 #ifdef ORBITA_AUTHORING
 // Large old basins, bright fresh rims and narrow mineral rays.
 for(int j=0;j<112;j++){
  float i=float(j)+seed,z=hash(i*7.7+12.)*2.-1.,angle=hash(i*9.1+3.)*2.*PI;
  vec3 center=vec3(sqrt(1.-z*z)*cos(angle),sqrt(1.-z*z)*sin(angle),z);
  float size=.009+.15*pow(hash(i+31.),2.7),d=length(point-center)/size;
  float roughD=d*(.985+.035*noise(point*110.));
  float rim=exp(-pow((roughD-1.)*12.,2.));
  float bowl=(1.-smoothstep(.15,.94,d))*(.65+.35*noise(point*180.));
  float terrace=exp(-pow((d-.8)*17.,2.))*.35;
  float ejecta=exp(-max(0.,d-1.)*3.)*smoothstep(.95,1.1,d);
  vec3 axis=normalize(cross(center,abs(z)<.9?vec3(0.,0.,1.):vec3(0.,1.,0.)));
  float azimuth=atan(dot(point,axis),dot(point,cross(center,axis)));
  float rays=pow(.5+.5*sin(azimuth*(21.+floor(hash(i)*20.))+noise(point*90.)*2.),12.);
  float young=step(.72,hash(i+71.));
  float wall=exp(-pow((roughD-.76)*9.,2.)),peak=exp(-d*d/.045)*smoothstep(.04,.09,size);
  material+=vec3(rim*.095+terrace*.025-bowl*.07-wall*.025+peak*.035,ejecta*(.018+young*rays*.07),bowl);
 }
 // Dense fine craters live in a 3D lattice, so neither poles nor seams stretch.
 if(uDetail>.5){
  vec3 p=point*22.,cell=floor(p);
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
   vec3 c=cell+vec3(float(x),float(y),float(z)),random=hash3(c+seed);
   if(random.x>.82){
   vec3 center=normalize(c+.15+random*.7);
   float size=(.20+.34*random.z)/22.,d=length(point-center)/size;
   float rim=exp(-pow((d-1.)*9.,2.)),floorMask=1.-smoothstep(.3,.88,d);
   material.x+=rim*.045-floorMask*.035;
   material.y+=rim*.006;
   }
  }
 }
 #endif
 return material;
}
float stoneGrain(vec3 p){
 float grains=noise(p*160.)-.5;
 float ridges=pow(1.-abs(noise(p*74.)*2.-1.),5.);
 float resolved=1.-smoothstep(.008,.025,uPixelSize);
 return grains*.035*resolved+ridges*.025;
}
// Backtrace the cloud layer along the sphere: outward advection, compression at
// the front, then a turbulent clearing in its wake. Terrain coordinates stay put.
// Differential winds move independently of the solid globe and its inspection lock.
vec3 weatherCoordinate(vec3 p){
 float latitude=asin(clamp(p.z,-1.,1.));
 float speed=(uType==3.||uType==4.)?.045:.018;
 float jets=sin(latitude*9.)*.55+sin(latitude*21.)*.12;
 // Earth weather deforms gently instead of accumulating latitude shear forever.
 float drift=uType==1.?uWeatherTime*.012+jets*.10*sin(uWeatherTime*.025):uWeatherTime*speed*(1.+jets);
 return rotateZ(p,drift);
}
vec3 shockCloudCoordinate(vec3 point,out float compression,out float clearing){
 compression=0.;clearing=0.;
 if(uBlastPower<=0.||uBlastAge<0.||uAir<.01||uBlastMaterial>2.5)return point;
 vec3 source=normalize(uBlastPoint);float cosine=clamp(dot(point,source),-1.,1.),angle=acos(cosine);
 float age=uBlastAge,front=uBlastScale*(1.+5.*sqrt(age+.001)),width=max(.008,uBlastScale*.8);
 float envelope=(1.-exp(-age*4.))*exp(-age*.12)*(1.-smoothstep(11.,18.,age))*min(1.,uBlastPower)*uAir;
 compression=exp(-pow((angle-front)/width,2.))*envelope;
 float wake=(1.-smoothstep(front-width,front+width,angle))*envelope;
 clearing=(1.-smoothstep(front*.55,front+width,angle))*wake*.94;
 float displacement=uBlastScale*(2.8*compression+1.15*wake);
 float original=max(0.,angle-displacement);
 vec3 tangent=point-source*cosine;float magnitude=length(tangent);
 if(magnitude<.00001)return point;
 return normalize(source*cos(original)+tangent/magnitude*sin(original));
}

vec4 planet(vec2 q){
 float r2=dot(q,q);
 vec3 n=vec3(q,sqrt(max(0.,1.0-r2))),world=uViewToWorld*n,b=bodyNormal(world);
 #ifdef ORBITA_AUTHORING
 float bakeLat=vPosition.y*PI*.5,bakeLon=vPosition.x*PI;b=vec3(cos(bakeLon)*cos(bakeLat),sin(bakeLon)*cos(bakeLat),sin(bakeLat));world=b;n=vec3(0.,0.,1.);
 #endif

 vec3 stonePoint=rotateZ(rotateX(b,uSurfaceSeed*.17),uSurfaceSeed*.31);
 vec3 cachedAlbedo=uTint;
 if(uSurfaceReady>.5){
  vec3 mapped=uSurfaceStyle<-.5?stonePoint:b;
  if(uType==3.||uType==4.||uType==7.||uType==8.){float compression,clearing;mapped=weatherCoordinate(shockCloudCoordinate(b,compression,clearing));}
  vec2 mapUV=vec2(atan(mapped.y,mapped.x)/(2.*PI)+.5,asin(clamp(mapped.z,-1.,1.))/PI+.5);
  // Sample before any per-pixel return. Implicit mip derivatives otherwise
  // depend on inactive lanes at the limb and can vary even in identical frames.
  cachedAlbedo=texture2D(uSurface,mapUV,abs(mapUV.x-.5)>.49?-12.:0.).rgb;
 }
 if(r2>1.0){
  if(uType==1.0||uType==5.0||uType==6.0||uType==7.0||uType==8.0||uType==14.0){
   float atmosphere=exp(-(sqrt(r2)-1.0)*42.0)*.32;
   vec3 tangent=normalize(uViewToWorld*vec3(q,0.0));float lit=1.;
   vec3 air=uType==1.0?vec3(.20,.52,1.0):uType==5.0?vec3(.72,.39,.22):(uType==6.0||uType==14.0)?vec3(.95,.69,.27):vec3(.43,.72,.82);
   air=mix(air,vec3(.65,.48,.28),uDust);
   return vec4(air,atmosphere*max(uAir,uDust));
  }return vec4(0.0);
 }
 float latitude=asin(clamp(b.z,-1.0,1.0)),longitude=atan(b.y,b.x);
 vec2 uv=vec2(longitude/(2.0*PI)+.5,latitude/PI+.5);
 float detail=fbm(b*19.0),macro=fbm(b*4.3);
 vec3 color=uTint;float bump=1.0,specular=0.0,landMask=1.0;
 if(uSurfaceReady>.5){
  color=cachedAlbedo;
  if(uSurfaceStyle<-.5)color=mix(color,uTint*(.55+dot(color,vec3(.2126,.7152,.0722))*.6),.28);
  if(uType!=3.&&uType!=4.&&uType!=6.&&uType!=7.&&uType!=8.&&uType!=14.){
   float resolved=1.-smoothstep(.003,.012,uPixelSize);
   float minerals=fbm(stonePoint*110.)-.5;
   float strata=sin(dot(stonePoint,vec3(171.,83.,129.))+fbm(stonePoint*24.)*12.);
   color+=resolved*(vec3(minerals*.10)+vec3(.025,.022,.018)*strata);
   if(uType==12.||uType==13.){
    float vein=abs(sin(dot(stonePoint,vec3(35.,57.,23.))+fbm(stonePoint*12.)*4.));
    color=mix(color,vec3(.53,.69,.72),(1.-smoothstep(.015,.055,vein))*resolved*.18);
   }
  }
 }else if(uType==1.0){
  vec4 earth=texture2D(uEarth,uv);float land=step(earth.b,earth.g*1.18);
  if(uEarthReady<.5){land=smoothstep(.48,.55,fbm(b*3.0));earth.rgb=mix(vec3(.025,.16,.36),vec3(.18,.34,.13),land);}
  landMask=land;
  // Geography comes from Natural Earth; biome transitions are smooth fields,
  // replacing the hard rectangular desert patches in the source illustration.
  vec2 geo=vec2(longitude,latitude);float degrees=PI/180.;
  float arid=region(geo,vec2(15.,23.)*degrees,vec2(46.,18.)*degrees);
  arid+=region(geo,vec2(48.,25.)*degrees,vec2(26.,16.)*degrees);
  arid+=region(geo,vec2(135.,-25.)*degrees,vec2(29.,18.)*degrees);
  arid+=region(geo,vec2(23.,-24.)*degrees,vec2(18.,17.)*degrees);
  arid+=region(geo,vec2(-110.,31.)*degrees,vec2(18.,16.)*degrees);
  arid+=region(geo,vec2(75.,43.)*degrees,vec2(38.,12.)*degrees);
  float tropical=1.-smoothstep(.12,.52,abs(latitude));
  vec3 vegetation=mix(vec3(.24,.31,.15),vec3(.075,.23,.095),tropical);
  vegetation=mix(vegetation,vec3(.35,.36,.24),smoothstep(.85,1.15,abs(latitude)));
  vec3 ground=mix(vegetation,vec3(.64,.49,.28),clamp(arid+(.5-macro)*.25,0.,1.));
  ground*=.84+.30*detail;
  // Keep Greenland and Antarctica from the geographic ice mask.
  float geographicIce=smoothstep(.58,.82,min(earth.r,min(earth.g,earth.b)));
  ground=mix(ground,vec3(.84,.89,.88),geographicIce);
  color=mix(earth.rgb*(.89+.21*detail),ground,land);
  float soil=fbm(b*65.0);color*=1.0-land*.10*(1.-soil);
  float compression,clearing;vec3 cloudPoint=weatherCoordinate(shockCloudCoordinate(b,compression,clearing));
  // Sparse weather systems with broken edges and translucent filaments.
  // All detail follows the same moving coordinates, independently of terrain.
  vec3 cloudFlow=rotateZ(cloudPoint,.04+.06*sin(cloudPoint.z*5.));
  vec3 curl=vec3(fbm(cloudFlow*5.),fbm(cloudFlow*5.+vec3(5.,2.,1.)),fbm(cloudFlow*5.+vec3(1.,7.,3.)))-.5;
  vec3 flow=cloudFlow*vec3(10.,10.,16.)+curl*2.8;
  float systems=smoothstep(.40,.64,fbm(cloudFlow*3.7+vec3(4.,1.,7.)));
  float cloudBase=fbm(flow+vec3(2.,0.,.1));
  float wisps=fbm(flow*3.8+curl*2.);
  float cloud=pow(smoothstep(.53,.72,cloudBase+(wisps-.5)*.12),1.35)*systems;
  cloud+=smoothstep(.60,.76,wisps)*smoothstep(.49,.64,cloudBase)*systems*.12;
  cloud=cloud*(1.+compression*1.8)*(1.-clearing)+compression*.22*systems;
  cloud*=uAir;
  float polar=smoothstep(1.30,1.53,abs(latitude));color=mix(color,vec3(.82,.91,.94),polar*.92);
  color=mix(color,vec3(.94,.97,1.0),min(1.,cloud)*.88);
  vec3 lightView=vec3(dot(uLight,uViewToWorld[0]),dot(uLight,uViewToWorld[1]),dot(uLight,uViewToWorld[2]));
  specular=pow(max(0.0,dot(reflect(-lightView,n),vec3(0.,0.,1.))),52.0)*(1.0-land)*(1.0-cloud)*.55;
 }else if(uType==2.0||uType==16.0){
  vec3 warp=vec3(noise(stonePoint*5.),noise(stonePoint*5.+3.),noise(stonePoint*5.+7.))-.5;
  float maria=smoothstep(.51,.60,fbm(stonePoint*3.8+warp*.9+vec3(5.,9.,1.)));
  // Broad basalt basins give the Moon a recognizable near side, while the
  // far side remains mostly cratered highlands. Basin boundaries are illustrative.
  if(uType==2.&&uSurfaceSeed<.01){
   vec2 geo=vec2(longitude,latitude);
   float basins=region(geo,vec2(-.74,.28),vec2(.52,.78));
   basins+=region(geo,vec2(-.27,.56),vec2(.42,.34));
   basins+=region(geo,vec2(.52,.13),vec2(.34,.26));
   basins+=region(geo,vec2(.30,.47),vec2(.28,.25));
   basins+=region(geo,vec2(1.02,.30),vec2(.21,.19));
   basins+=region(geo,vec2(-.28,-.35),vec2(.31,.28));
   basins+=region(geo,vec2(-.66,-.43),vec2(.22,.21));
   basins+=region(geo,vec2(2.5,-.5),vec2(.16,.18))*.45;
   maria=smoothstep(.22,.57,basins+(fbm(b*32.)-.5)*.18);
  }
  vec3 highlands=uType==16.0?vec3(.62,.58,.52):vec3(.69,.69,.67);
  vec3 lowlands=uType==16.0?vec3(.43,.39,.35):vec3(.32,.34,.36);
  color=mix(highlands,lowlands,maria*(uType==16.0?.42:.88))*(.91+.21*detail);
  vec3 craters=craterMaterial(stonePoint,uSurfaceSeed);
  color=mix(color,highlands*(.80+.12*detail),clamp(craters.z*.28,0.,.42));
  color+=vec3(craters.x+stoneGrain(stonePoint)+(fbm(stonePoint*95.)-.5)*.085)+vec3(1.,.97,.90)*craters.y;
  color=mix(color,vec3(.57,.54,.49),smoothstep(.61,.77,fbm(stonePoint*7.))* .08);
 }else if(uType==3.0||uType==4.0){
  float compression,clearing;vec3 weather=weatherCoordinate(shockCloudCoordinate(b,compression,clearing));float weatherLat=asin(clamp(weather.z,-1.,1.)),weatherLon=atan(weather.y,weather.x);
  float shear=weatherLon+sin(weatherLat*13.)*.23+.035*sin(uWeatherTime*.22+weatherLat*24.);
  vec3 flow=vec3(cos(shear)*cos(weatherLat),sin(shear)*cos(weatherLat),sin(weatherLat));
  vec3 curl=vec3(fbm(flow*13.),fbm(flow*13.+vec3(4.,2.,7.)),fbm(flow*13.+vec3(7.,3.,1.)))-.5;
  float turbulence=fbm(flow*28.+curl*3.+vec3(0.,0.,uWeatherTime*.025));
  float wobble=(.012*sin(weatherLon*9.0+weatherLat*17.0)+.065*(fbm(flow*12.+curl)-.5))*pow(cos(weatherLat),2.);
  float jet=weatherLat+wobble;
  float bands=sin(jet*(uType==3.0?26.0:42.0));
  float filaments=sin(jet*135.+turbulence*8.)*.025;
  if(uType==3.0){
   float latitudeBands=abs(jet);
   float belts=exp(-pow((latitudeBands-.18)/.075,2.));
   belts+=exp(-pow((latitudeBands-.40)/.050,2.))*.82;
   belts+=exp(-pow((latitudeBands-.61)/.040,2.))*.62;
   belts+=exp(-pow((latitudeBands-.78)/.040,2.))*.42;
   float belt=clamp(belts+(turbulence-.5)*.34,0.,1.);
   vec3 ochre=mix(vec3(.56,.37,.26),vec3(.76,.57,.42),turbulence);
   vec3 cream=mix(vec3(.84,.79,.69),vec3(.96,.92,.82),turbulence);
   color=mix(cream,ochre,belt)+filaments*.65;
   float polar=smoothstep(.82,1.48,abs(weatherLat));
   color=mix(color,vec3(.65,.61,.53)+vec3(.12,.10,.08)*(turbulence-.5),polar*.70);
   float boundary=exp(-pow((belt-.46)/.18,2.));
   color=mix(color,vec3(.93,.88,.76),boundary*smoothstep(.45,.64,turbulence)*.30);
   // The persistent vortex belongs to the globe, not to the differential jets.
   // Advecting its outline at each latitude stretches it apart over time.
   float dx=atan(sin(longitude+1.0),cos(longitude+1.0))/.25,dy=(latitude+.37)/.105;
   float spot=length(vec2(dx,dy)),swirl=atan(dy,dx)+spot*3.4-uWeatherTime*.28;
   float storm=fbm(vec3(cos(swirl)*spot*12.,sin(swirl)*spot*12.,.5));
   vec3 vortex=mix(vec3(.66,.32,.20),vec3(.89,.61,.43),smoothstep(.23,.75,storm));
   vortex+=vec3(.025,.018,.012)*sin(spot*65.+storm*8.);
   vortex=mix(vortex,vec3(.91,.77,.59),smoothstep(.75,1.08,spot)*.58);
   float lace=sin(jet*220.+fbm(flow*55.+curl*5.)*10.+uWeatherTime*.12);
   color+=vec3(.035,.029,.022)*lace*(1.-smoothstep(.75,1.15,spot)*.15);
   float festoons=pow(max(0.,sin(weatherLon*17.+weatherLat*30.+turbulence*5.)),5.)*exp(-pow((abs(weatherLat)-.22)/.065,2.));
   color=mix(color,vec3(.88,.87,.78),festoons*.32);
   // Smaller oval storms sit along the shear between belts.
   float ovals=pow(max(0.,cos(weatherLon*11.+sin(weatherLon*3.)*.8+weatherLat*5.)),18.)*exp(-pow((weatherLat-.32)/.045,2.));
   color=mix(color,vec3(.98,.93,.82),ovals*.7);
   // Keep passing filaments outside the coherent oval; its interior still swirls.
   if(uSurfaceStyle> -1.5)color=mix(color,vortex,1.0-smoothstep(.88,1.15,spot));
   if(uSurfaceStyle< -1.5)color=uTint*(.88+.13*bands+.09*(turbulence-.5))+filaments*.35;
  }else {
   color=mix(vec3(.70,.59,.41),vec3(.96,.88,.69),.55+.23*bands)+filaments*.5;
   color+=vec3(.065,.048,.028)*(turbulence-.5);
   color+=vec3(.026,.021,.014)*sin(jet*180.+turbulence*9.);
   float polar=smoothstep(1.10,1.53,abs(weatherLat));
   color=mix(color,vec3(.60,.66,.62),polar*.34);
  }
 }else if(uType==5.0){
  color=mix(vec3(.34,.18,.13),vec3(.76,.39,.22),macro)*(.78+.38*detail);
  float cap=smoothstep(1.25,1.52,abs(latitude)+.08*(detail-.5));color=mix(color,vec3(.88,.87,.82),cap);
  float valley=exp(-pow((latitude+.16+.025*sin(longitude*5.0))/.025,2.0))*exp(-pow((longitude-.5)/.9,2.0));color*=1.0-valley*.30;
  vec3 craters=craterMaterial(stonePoint,uSurfaceSeed);color+=vec3(craters.x*.40+stoneGrain(b));
  float ridges=pow(1.-abs(fbm(b*38.)*2.-1.),9.);
  color=mix(color,vec3(.79,.48,.30),ridges*.16);
  float dust=fbm(b*8.+vec3(2.,1.,4.));color=mix(color,vec3(.72,.42,.27),smoothstep(.45,.72,dust)*.24);
 }else if(uType==6.0){
  float compression,clearing;vec3 weather=weatherCoordinate(shockCloudCoordinate(b,compression,clearing));
  float clouds=fbm(vec3(weather.xy*6.0,weather.z*13.0));
  vec3 veil=mix(vec3(.79,.69,.48),vec3(.94,.88,.71),clouds)+.018*sin(latitude*40.0+macro*7.0);
  vec3 rock=mix(vec3(.25,.19,.14),vec3(.53,.36,.23),macro)*(.85+.22*detail);
  color=mix(rock,veil,uAir);
 }else if(uType==7.0||uType==8.0){
  float compression,clearing;vec3 weather=weatherCoordinate(shockCloudCoordinate(b,compression,clearing));float weatherLat=asin(clamp(weather.z,-1.,1.)),weatherLon=atan(weather.y,weather.x);
  // Visible-light palettes: Neptune is only modestly bluer than Uranus.
  vec3 base=uType==7.0?vec3(.57,.77,.79):vec3(.42,.66,.76);
  float contrast=uType==7.0?.018:.045;
  color=base*(.96+contrast*sin(weatherLat*22.0+macro*2.0)+.04*detail);
  if(uType==8.0){float storm=exp(-pow((weatherLat+.35)/.12,2.0)-pow(atan(sin(weatherLon-.9),cos(weatherLon-.9))/.27,2.0));color*=1.0-storm*.24;
   float whiteCloud=exp(-pow((weatherLat+.48)/.018,2.))*smoothstep(.58,.72,fbm(weather*19.));color=mix(color,vec3(.87,.92,.94),whiteCloud*.5);
  }
 }else if(uType==11.0){
  // Io: sulfurous plains, dark volcanic calderas and oxidized deposits.
  float sulfur=fbm(b*8.+vec3(4.,1.,3.));
  color=mix(vec3(.52,.29,.14),vec3(.86,.75,.39),smoothstep(.30,.65,sulfur));
  color=mix(color,vec3(.86,.83,.65),smoothstep(.57,.70,fbm(b*15.))*.7);
  float caldera=0.,deposits=0.;
  #ifdef ORBITA_AUTHORING
  for(int j=0;j<80;j++){
   float i=float(j)+uSurfaceSeed,z=hash(i*3.7+19.)*2.-1.,angle=hash(i*7.9+2.)*2.*PI;
   vec3 center=vec3(sqrt(1.-z*z)*cos(angle),sqrt(1.-z*z)*sin(angle),z);
   float size=.006+.035*pow(hash(i+8.),1.6),d=length(b-center)/size;
   d*=.88+.20*noise(b*130.+i);
   caldera=max(caldera,1.-smoothstep(.40,.85,d));
   deposits=max(deposits,exp(-pow((d-1.3)/.9,2.))*(.6+.4*hash(i+43.)));
  }
  #else
  caldera=1.-smoothstep(.18,.24,fbm(b*32.));
  deposits=1.-smoothstep(.26,.39,fbm(b*32.));
  #endif
  color=mix(color,vec3(.63,.27,.11),deposits*.65);
  color=mix(color,vec3(.12,.09,.05),caldera*.92);
 }else if(uType==12.0){
  // Europa: multiple families of warped fractures in pale water ice.
  float warp=(fbm(b*6.)-.5)*.38,fractures=0.,borders=0.;
  for(int j=0;j<5;j++){
   float f=float(j);vec3 axis=normalize(vec3(sin(f*3.1+1.),cos(f*5.7+2.),sin(f*4.3+.5)));
   float line=abs(sin(dot(b,axis)*(8.+f*2.)+warp*(3.+f)));
   fractures=max(fractures,1.-smoothstep(.007,.025,line));
   borders=max(borders,1.-smoothstep(.024,.060,line));
  }
  color=mix(vec3(.72,.66,.53),vec3(.95,.92,.81),smoothstep(.22,.75,detail));
  color=mix(color,vec3(.63,.43,.30),borders*.38);
  color=mix(color,vec3(.37,.21,.14),fractures*.75);
  float chaos=smoothstep(.55,.68,fbm(b*21.));
  color=mix(color,vec3(.68,.57,.42),chaos*.22)+stoneGrain(b)*.5;
 }else if(uType==13.0){
  // Bright icy satellites; each keeps its own stable terrain seed.
  color=uTint*(.85+.20*detail);
  vec3 craters=craterMaterial(stonePoint,uSurfaceSeed);
  color+=vec3(craters.x*.62+stoneGrain(stonePoint)*.6)+craters.y*.5;
  float seams=abs(sin(dot(b,normalize(vec3(.3,.8,.2)))*16.+fbm(b*7.)*2.));
  color=mix(color,vec3(.58,.66,.68),(1.-smoothstep(.012,.045,seams))*.16);
  // Enceladus has a clean ice shell and a localized family of blue fissures.
  if(uSurfaceStyle>2.5){
   float south=(1.-smoothstep(-.64,-.45,b.z))*(1.-smoothstep(.30,.68,abs(b.y)));
   float fissures=0.,frost=0.;
   for(int j=0;j<4;j++){
    float line=abs(b.x-(-.23+float(j)*.15)+.025*sin(b.y*12.+float(j)*.5)+.008*(noise(b*35.)-.5));
    fissures=max(fissures,1.-smoothstep(.004,.012,line));
    frost=max(frost,1.-smoothstep(.015,.035,line));
   }
   color=mix(color,vec3(.65,.80,.83),frost*south*.35);
   color=mix(color,vec3(.38,.59,.65),fissures*south*.48);
  }
  if(uSurfaceStyle>1.5&&uSurfaceStyle<2.5){float frost=smoothstep(.65,1.15,abs(latitude));color=mix(color,vec3(.85,.79,.75),frost*.75);}
 }else if(uType==14.0){
  // Titan's optically thick orange haze hides its visible-light surface.
  vec3 movingHaze=weatherCoordinate(b);float hazeDetail=fbm(movingHaze*9.);
  vec3 haze=mix(vec3(.63,.40,.16),vec3(.86,.66,.34),.5+.18*latitude+.20*hazeDetail)+.012*sin(latitude*15.+hazeDetail*2.);
  vec3 terrain=mix(vec3(.19,.16,.11),vec3(.46,.37,.22),macro)*(.9+.16*detail);
  color=mix(terrain,haze,uAir);
 }else if(uType==15.0){
  float oldTerrain=smoothstep(.40,.61,macro);
  color=mix(uTint*.60,uTint,oldTerrain)*(.88+.24*detail);
  vec3 craters=craterMaterial(stonePoint,uSurfaceSeed);
  color+=vec3(craters.x+stoneGrain(stonePoint))+vec3(.95,.88,.74)*craters.y*1.8;
  // Old grooved terrains; fresher ice outlines the dark geological provinces.
  if(uSurfaceStyle<.5){
   float groove=abs(sin(dot(b,vec3(27.,43.,19.))+fbm(b*9.)*6.));
   float province=smoothstep(.48,.62,fbm(stonePoint*6.));
   color=mix(color,vec3(.69,.66,.57),(1.-smoothstep(.035,.12,groove))*province*.24);
  }
  if(uSurfaceStyle>.5&&uSurfaceStyle<1.5){float specks=smoothstep(.76,.90,noise(b*125.));color=mix(color,vec3(.75,.72,.64),specks*.65);}
  if(uSurfaceStyle>1.5){float hemisphere=smoothstep(-.2,.25,b.x+.10*(macro-.5));color=mix(vec3(.14,.12,.10),vec3(.78,.76,.68),hemisphere)*(.88+.24*detail);}
 }else if(uType==9.0){
  float granules=noise(b*110.0),large=fbm(b*12.0);color=mix(uTint*.72,mix(uTint,vec3(1.),.28),large)*(.83+.25*granules);
  float spots=smoothstep(.72,.84,fbm(b*8.0));color*=1.0-spots*.65;
  return vec4(color*(.66+.42*n.z),1.0);
 }else {
  color=uTint*(.80+.38*detail);
  vec3 craters=craterMaterial(stonePoint,uSurfaceSeed);
  color+=vec3(craters.x*.7+stoneGrain(stonePoint))+craters.y;
 }
 // Environmental overlays remain dynamic after the cached albedo.
 float terrain=fbm(b*5.2);
 if(uLabWater>.0001){float flood=1.0-smoothstep(uLabWater-.02,uLabWater+.04,terrain);flood=mix(flood,1.0,step(.9999,uLabWater));color=mix(color,vec3(.025,.18,.38),flood);landMask*=1.-flood;}
 if(uLabIce>.0001){float freeze=uType==1.0?(1.0-landMask)*min(1.0,uLabIce/.69):1.0-smoothstep(uLabIce-.03,uLabIce+.04,terrain);color=mix(color,vec3(.79,.89,.94),freeze*.95);}
 // Ecosystem color changes use fixed geography, so recovery never moves continents.
 if(uType!=3.0&&uType!=4.0&&uType!=6.0&&uType!=7.0&&uType!=8.0){
  float greenery=landMask*(1.-min(1.,uLabIce))*smoothstep(.30,.65,fbm(b*14.));
  vec3 drySoil=vec3(.33,.25,.15)*(.7+.5*detail);
  if(uType==1.0){greenery=max(greenery,landMask*smoothstep(.9,1.3,color.g/max(.01,color.r)));color=mix(color,drySoil,greenery*(1.-uBiosphere)*.85);}
  else color=mix(color,vec3(.10,.28,.10)*(.7+.6*detail),greenery*uBiosphere*.85);
 }
 if(uLabSteam>.001)color=mix(color,vec3(.83,.85,.88),smoothstep(.3,.7,fbm(b*8.0))*uLabSteam*.8);
 float craterGlow=0.0,citySurvival=1.0;
 for(int i=0;i<8;i++){
  vec4 site=uCraterSites[i];
  if(site.w>0.0&&dot(b,site.xyz)>cos(min(3.14,site.w*5.))){
   float angle=acos(clamp(dot(b,site.xyz),-1.0,1.0)),d=angle/site.w;
   citySurvival*=1.-uCivilDamage*(1.-smoothstep(.8,2.8,d));
   // Suppress the new scar during the slow-motion approach, then excavate it.
   float newest=step(.99999,dot(site.xyz,normalize(uBlastPoint)))*step(.001,uBlastPower);
   float excavation=mix(1.0,smoothstep(0.0,.8,uBlastAge),newest);
   float rough=.94+.10*noise(b*230.0),basin=1.0-smoothstep(.72,1.02,d*rough);
   vec3 axis=normalize(cross(site.xyz,abs(site.xyz.z)<.9?vec3(0.,0.,1.):vec3(0.,1.,0.)));
   vec3 across=cross(site.xyz,axis);float azimuth=atan(dot(b,axis),dot(b,across));
   float rays=pow(.5+.5*sin(azimuth*37.0+noise(b*110.0)*5.0),12.0);
   float ejecta=exp(-max(0.0,d-1.0)*2.0)*smoothstep(.8,1.03,d)*(1.0-smoothstep(3.0,5.0,d));
   float ridge=exp(-pow((d*rough-1.0)/.11,2.0));
   float terraces=sin(d*48.+noise(b*90.)*2.)*exp(-pow((d-.72)/.22,2.))*.035;
   vec3 radial=normalize(b-site.xyz*dot(b,site.xyz)+vec3(.000001));
   vec3 lamp=bodyNormal(normalize(uLight+vec3(.35,.4,.7)));
   float slope=dot(radial,lamp),wall=exp(-pow((d-.78)/.20,2.0));
   float relief=clamp(.64+slope*.65,.13,1.25);
   vec3 floorColor=mix(vec3(.065,.054,.047),vec3(.18,.15,.12),noise(b*170.0));
   vec3 wallColor=vec3(.32,.27,.22)*(relief+terraces);
   float ocean=1.0-landMask;
   // Water refills the cavity; no permanent orange hole painted over the ocean.
   float scar=excavation*(1.0-ocean);
   color=mix(color,floorColor,basin*scar*.9);
   color=mix(color,wallColor,wall*scar*.65);
   float peak=exp(-d*d/ .035)*smoothstep(.008,.02,site.w);color=mix(color,vec3(.31,.27,.22)*clamp(.8+slope*.3,.4,1.2),peak*scar*.75);
   color+=vec3(.19,.16,.12)*ridge*scar*(.6+.5*slope);
   color=mix(color,vec3(.22,.19,.15),ejecta*(.08+rays*.17)*scar);
   float fracture=pow(1.0-abs(sin(azimuth*17.0+noise(b*140.0)*4.0)),8.0);
   float melt=(basin*.32+fracture*(1.0-smoothstep(.35,.85,d))*.5);
   craterGlow+=melt*uCraterHeat[i]*scar;
  }
 }
 if(uBlastPower>0.0&&uBlastAge>=0.0){
  float angle=acos(clamp(dot(b,normalize(uBlastPoint)),-1.0,1.0));
  float source=uBlastScale,age=uBlastAge;
  float travel=source*(1.0+5.0*sqrt(age+.001));
  float front=exp(-pow((angle-travel)/max(.003,source*.18),2.0));
  float envelope=exp(-age*.55)*smoothstep(0.0,.08,age);
  float material=uBlastMaterial;
  // The shock follows a great-circle distance, not a flat glowing hoop.
  float ground=exp(-pow(angle/max(.003,travel),2.0))*smoothstep(.38,.70,fbm(b*90.0));
  vec3 dust=material>1.5&&material<2.5?vec3(.19,.14,.12):material>.5&&material<1.5?vec3(.72,.81,.85):vec3(.36,.28,.19);
  color=mix(color,dust,ground*envelope*.36);
  color+=vec3(1.0,.78,.43)*front*exp(-age*2.8)*.06;
  if(material>.5&&material<1.5){
   float wave=sin((angle-travel)*240.0)*exp(-abs(angle-travel)/max(.006,source*.65));
   color+=vec3(.22,.32,.35)*wave*exp(-age*.32)*.3;
   color=mix(color,vec3(.85,.91,.92),front*exp(-age*.45)*.5);
  }
  float flash=exp(-pow(angle/max(.01,source*2.5),2.0))*exp(-age*9.0);
  color+=vec3(1.8,1.25,.6)*flash*uBlastPower;
 }
 float daylight=max(0.0,dot(world,uLight));
 // User preference: fully visible worlds, without a solar terminator or cast shadows.
 // Preserve material detail; autonomous visual polish must not restore dark sides.
 color=color*bump+vec3(specular)*uHasSun;
 float night=mix(1.,1.-smoothstep(-.15,.18,dot(world,uLight)),uHasSun);
 float settlements=smoothstep(.50,.70,fbm(b*17.))*smoothstep(.76,.94,noise(b*230.));
 float cityLand=(uType==3.0||uType==4.0||uType==6.0||uType==7.0||uType==8.0)?1.:landMask;
 color+=vec3(1.,.67,.28)*settlements*uCities*night*cityLand*citySurvival*2.8;
 float haze=uDust*(.65+.25*fbm(b*9.));
 // Keep suspended dust above water from replacing the ocean with rock color.
 vec3 dustySurface=mix(vec3(.24,.43,.57),vec3(.43,.35,.25),landMask);
 color=mix(color,dustySurface,haze*.72);
 color+=vec3(1.0,.22,.025)*(uLabHeat*.65+craterGlow*.8);
 if(uType==1.0){float fresnel=pow(1.0-n.z,3.0);color+=vec3(.08,.27,.65)*fresnel*(.15+daylight)*uHasSun;}
 float coverage=smoothstep(-uPixelSize,uPixelSize,1.-sqrt(r2));
 return vec4(clamp(color,0.0,1.0),coverage);
}
vec3 surfaceWorld(vec3 p){return rotateX(rotateZ(p,uRotation),uTilt);}
vec3 toView(vec3 p){return vec3(dot(p,uViewToWorld[0]),dot(p,uViewToWorld[1]),dot(p,uViewToWorld[2]));}
float plumeDensity(vec3 local,float age,float scale,float material){
 float speed=1.0-exp(-age*.7),rise=scale*(.6+speed*4.5-.8*smoothstep(7.,16.,age));
 float capRadius=scale*(.65+sqrt(min(max(age,0.0),5.0))*.8)*(1.+.15*smoothstep(5.,12.,age));
 float h=local.z,r=length(local.xy);
 if(material>2.5){
  float height=scale*(.5+age*3.),cone=scale*.35+max(0.,h)*.8;
  float sheet=exp(-pow((r-cone)/max(.002,scale*(.35+age*.18)),2.0));
  float vertical=exp(-pow((h-height*.55)/max(.002,height*.65),2.0));
  float grit=.6+.4*noise(local/scale*6.+vec3(0.,0.,-age));
  return sheet*vertical*grit*smoothstep(0.,.12,age)*exp(-age*.65)*(h>-.01?1.:0.);
 }
 // Domain-warped, rotated noise avoids axis-aligned cubes in the plume.
 vec3 flow=local/scale;
 vec3 drift=vec3(age*.16,-age*.12,-age*.42);
 vec3 warp=vec3(noise(flow*1.3+drift),noise(flow*1.3+drift+vec3(7.,3.,1.)),noise(flow*1.3+drift+vec3(2.,9.,4.)))-.5;
 vec3 curled=rotateX(rotateZ(flow+warp*.9,.73),.51);
 float turbulence=noise(curled*2.1+drift);
 float small=noise(rotateZ(curled,1.17)*4.7-drift*.6);
 float azimuth=atan(local.y,local.x);
 float lobes=1.+.10*sin(azimuth*5.+age*.25)+.07*sin(azimuth*9.-age*.18);
 float cap=1.-length(vec2(r/(capRadius*lobes),(h-rise)/(capRadius*.64)));
 float stem=1.-length(vec2(r/(scale*(.33+.28*speed)),(h-rise*.44)/(rise*.68)));
 float roll=1.-length(vec2((r-capRadius*.66)/(capRadius*.43),(h-rise)/(capRadius*.48)));
 float curtain=1.-length(vec2((r-scale*(1.+age*1.3))/(scale*.7),(h-scale*.13)/(scale*.38)));
 float shape=max(max(cap,stem*.8),roll*.8);
 float breakup=(turbulence-.5)*.46+(small-.5)*.16;
 // Positive thresholds ensure empty space is empty, not a visible bounding volume.
 float density=smoothstep(.02,.40,shape+breakup);
 density=max(density,smoothstep(.02,.40,curtain+breakup)*exp(-age*.7));
 float fingers=pow(.5+.5*sin(azimuth*11.+turbulence*3.),6.);
 float jet=exp(-pow((r-scale*(.5+age*1.1))/max(.002,scale*.45),2.))*fingers;
 jet*=exp(-pow((h-scale*(.25+age*.45))/max(.002,scale*.65),2.))*exp(-age*.55);
 density=max(density,jet*.7);

 vec3 core=local-vec3(0.,0.,scale*.45);
 density=max(density,exp(-dot(core,core)/(scale*scale*(.6+sqrt(age+.001))))*exp(-age*5.));
 float early=smoothstep(0.0,.16,age),late=1.0-smoothstep(7.,18.,age);
 return density*early*late*smoothstep(-scale*.08,scale*.08,h);
}
vec4 impactVolume(vec2 q,float surfaceZ){
 if(uBlastPower<=0.0||uBlastAge<0.0||uBlastAge>=18.0)return vec4(0.0);
 vec3 normal=surfaceWorld(normalize(uBlastPoint));
 vec3 tangent=normalize(cross(normal,abs(normal.z)<.9?vec3(0.,0.,1.):vec3(0.,1.,0.)));
 vec3 across=cross(normal,tangent);
 float age=uBlastAge,scale=uBlastScale;
 float bound=scale*(4.0+sqrt(min(age,6.)+.01)*1.5);
 vec3 centre=toView(normal*(1.0+scale*2.2));
 vec2 delta=q-centre.xy;float discriminant=bound*bound-dot(delta,delta);
 if(discriminant<=0.0)return vec4(0.0);
 float dz=sqrt(discriminant),front=centre.z+dz,back=max(centre.z-dz,surfaceZ);
 if(front<=back)return vec4(0.0);
 float samples=mix(32.,64.,uVolumeQuality),stepSize=(front-back)/samples;vec4 accumulated=vec4(0.0);
 vec3 light=normalize(uLight+vec3(.4,.6,.6));
 float material=uBlastMaterial;
 for(int j=0;j<64;j++){
  if(float(j)>=samples||accumulated.a>.985)break;
  // Midpoint integration avoids a screen-space stipple pattern in the smoke.
  float z=front-(float(j)+.5)*stepSize;
  vec3 world=uViewToWorld*vec3(q,z),offset=world-normal;
  vec3 local=vec3(dot(offset,tangent),dot(offset,across),dot(offset,normal));
  float density=plumeDensity(local,age,scale,material);
  density*=1.-smoothstep(bound*.82,bound,length(vec3(q-centre.xy,z-centre.z)));
  if(density>.01){
   float overhead=clamp(local.z/(scale*5.)+.25,0.,1.);
   vec3 localLight=vec3(dot(light,tangent),dot(light,across),dot(light,normal));
   float lightDensity=plumeDensity(local+localLight*scale*.55,age,scale,material);
   float edgeLight=.17+.83*exp(-lightDensity*2.3);
   vec3 rock=mix(vec3(.085,.067,.053),vec3(.65,.59,.49),overhead)*edgeLight;
   vec3 steam=mix(vec3(.19,.24,.27),vec3(.92,.94,.91),overhead)*edgeLight;
   vec3 gas=mix(vec3(.10,.075,.065),vec3(.58,.45,.32),overhead)*edgeLight;
   vec3 smoke=material>1.5&&material<2.5?gas:material>.5&&material<1.5?steam:rock;
   float eddies=noise(local/scale*5.+vec3(0.,0.,-age*.65));
   float hot=exp(-age*.70)*exp(-dot(local,local)/(scale*scale*8.));
   hot*=.65+eddies*.8;
   smoke+=vec3(.65,.19,.035)*exp(-age*.4)*exp(-length(local.xy)/scale)*(.3+eddies*.7);
   vec3 fire=mix(vec3(2.8,.30,.03),vec3(5.,4.3,3.),hot);
   vec3 color=mix(smoke,fire,clamp(hot*1.8,0.,1.));
   color=vec3(1.)-exp(-color*1.25);
   float alpha=1.0-exp(-density*stepSize/max(.001,scale)*2.2);
   accumulated.rgb+=(1.0-accumulated.a)*color*alpha;
   accumulated.a+=(1.0-accumulated.a)*alpha;
  }
 }
 return accumulated;
}

void main(){
 vec2 q=vPosition*uExtent/max(1.0,uZoom)+uViewOffset;vec4 surface=planet(q);
 if(uType==4.0||uType==7.0){
  vec3 pole=rotateX(vec3(0.,0.,1.),uTilt),normal=vec3(dot(pole,uViewToWorld[0]),dot(pole,uViewToWorld[1]),dot(pole,uViewToWorld[2]));
  if(abs(normal.z)>.002){
   float z=-(normal.x*q.x+normal.y*q.y)/normal.z;vec3 point=vec3(q,z);float r=length(point);
   vec2 radialGradient=vec2(q.x-z*normal.x/normal.z,q.y-z*normal.y/normal.z)/max(.001,r);
   float pixelWidth=uPixelSize*max(1.,length(radialGradient));
   float density=uType==4.0?ringDensity(r,pixelWidth):exp(-pow((r-1.75)/max(.016,pixelWidth*.5),2.0))*.25*min(1.,.032/max(.032,pixelWidth));
   density*=smoothstep(.002,.025,abs(normal.z));
   if(density>.001){
    float sphereZ=dot(q,q)<1.0?sqrt(1.0-dot(q,q)):-999.0;
    if(z>sphereZ||dot(q,q)>=1.0){
     vec3 ring=mix(vec3(.40,.35,.29),vec3(.84,.79,.68),density);
     float a=density*.90;float total=a+surface.a*(1.0-a);
     surface=vec4((ring*a+surface.rgb*surface.a*(1.0-a))/max(.001,total),total);
    }
   }
  }
 }
 float sphereZ=dot(q,q)<1.0?sqrt(1.0-dot(q,q)):-99.0;
 vec4 plume=impactVolume(q,sphereZ);
 float alpha=plume.a+surface.a*(1.-plume.a);
 vec3 color=(plume.rgb+surface.rgb*surface.a*(1.-plume.a))/max(.0001,alpha);
 gl_FragColor=vec4(color,alpha);
}`;
const profiles={
 'Terra':{type:1,tilt:23.44,period:.99727},'Lua':{type:2,tilt:1.54,period:27.32},
 'Mercúrio':{type:16,tilt:.03,period:58.65},'Vênus':{type:6,tilt:177.36,period:243.02},
 'Marte':{type:5,tilt:25.19,period:1.02596},'Júpiter':{type:3,tilt:3.13,period:.41354},
 'Saturno':{type:4,tilt:26.73,period:.444},'Urano':{type:7,tilt:97.77,period:.718},'Netuno':{type:8,tilt:28.32,period:.671},
 'Io':{type:11,tilt:0,period:1.769},'Europa':{type:12,tilt:0,period:3.551},
 'Ganymede':{type:15,tilt:0,period:7.1556,tint:'#a79c85'},
 'Callisto':{type:15,tilt:0,period:16.689,style:1,tint:'#847b6a'},
 'Titan':{type:14,tilt:0,period:15.945,pressure:1.5},
 'Enceladus':{type:13,tilt:0,period:1.3702,style:3,tint:'#e4e8e5'},
 'Tethys':{type:13,tilt:0,period:1.8878,tint:'#d4d3cd'},
 'Dione':{type:13,tilt:0,period:2.7369,tint:'#c4c5bf'},
 'Rhea':{type:13,tilt:0,period:4.5182,tint:'#c3bfb5'},
 'Iapetus':{type:15,tilt:0,period:79.3215,style:2,tint:'#a7a193'},
 'Triton':{type:13,tilt:0,period:5.8769,style:2,tint:'#c9bcb4'}
};
const surfaceAliases={'Ganimedes':'Ganymede','Calisto':'Callisto','Titã':'Titan','Encélado':'Enceladus','Tétis':'Tethys','Díone':'Dione','Reia':'Rhea','Jápeto':'Iapetus','Japeto':'Iapetus','Tritão':'Triton'};
function exoplanetTint(body){
 let hash=0;for(const c of body.name)hash=(Math.imul(hash,31)+c.codePointAt(0))>>>0;
 const palette=body.exoplanet_class==='gas'?['#d9ac78','#94cbd5','#b4a3d8','#d9c99a','#91bcb0','#d99f91','#a2b8dc']:['#c69272','#aaa2ba','#bca779','#91aaa0','#c28e88','#a5adba','#b4a08e'];
 return palette[hash%palette.length];
}
function profile(body){
 const name=surfaceAliases[body.name]||body.name;
 const base=body.kind==='star'?{type:9,tilt:7.25,period:25.05}:profiles[name]||(body.exoplanet_class==='gas'?{type:3,tilt:10,period:.5}:body.kind==='moon'?{type:2,tilt:0,period:27}:{type:10,tilt:15,period:1});
 const rotation=window.OrbitaLab?.rotationProfile?.(body);
 // The stable name hash gives uncatalogued moons individual terrain, not copies.
 let seed=0;for(const character of name)seed=(Math.imul(seed,31)+character.codePointAt(0))>>>0;
 return {...base,seed:name==='Lua'?0:(seed%8192)/16,tint:body.exoplanet_class?exoplanetTint(body):base.tint,style:body.exoplanet_class==='gas'?-2:base.style||0,...(rotation?{period:rotation.period,tilt:rotation.tilt}:body.kind==='moon'?{period:body.rotation_period_days||body.kepler?.period||base.period}:{})};
}
function viewMatrix(yaw,pitch){const c=Math.cos(yaw),s=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);return [c,-s,0,-sp*s,-sp*c,cp,cp*s,cp*c,sp];}
function spinVector(v,angle){const c=Math.cos(angle),s=Math.sin(angle);return [c*v[0]-s*v[1],s*v[0]+c*v[1],v[2]];}
function tiltVector(v,angle){const c=Math.cos(angle),s=Math.sin(angle);return [v[0],c*v[1]-s*v[2],s*v[1]+c*v[2]];}
function surfaceToWorld(body,normal,time){const p=profile(body);return tiltVector(spinVector(normal,time/p.period*2*Math.PI),p.tilt*Math.PI/180);}
function worldToSurface(body,normal,time){const p=profile(body);return spinVector(tiltVector(normal,-p.tilt*Math.PI/180),-time/p.period*2*Math.PI);}
function surfaceCoordinates(body,world,time){const n=worldToSurface(body,world,time);return {latitude:Math.asin(Math.max(-1,Math.min(1,n[2])))*180/Math.PI,longitude:Math.atan2(n[1],n[0])*180/Math.PI};}
function surfaceProjection(body,latitude,longitude,options){
 const lat=latitude*Math.PI/180,lon=longitude*Math.PI/180,n=surfaceToWorld(body,[Math.cos(lat)*Math.cos(lon),Math.cos(lat)*Math.sin(lon),Math.sin(lat)],options.rotationTime??options.time??0),m=viewMatrix(options.yaw||0,options.pitch||0);
 return [0,1,2].map(k=>n.reduce((sum,v,j)=>sum+v*m[k*3+j],0));
}
function pickSurface(body,x,y,options){
 if(!Number.isFinite(x)||!Number.isFinite(y)||x*x+y*y>1)return null;
 const view=[x,y,Math.sqrt(Math.max(0,1-x*x-y*y))],m=viewMatrix(options.yaw||0,options.pitch||0),world=[0,1,2].map(k=>view.reduce((sum,v,j)=>sum+v*m[j*3+k],0));
 return surfaceCoordinates(body,world,options.rotationTime??options.time??0);
}

function visualNow(){return globalThis.performance?.now?.()||0;}
function craterHeat(body,crater,time){
 const elapsed=Math.max(0,time-crater.time,crater.game_years==null?0:((body.environment?.civilization?.years??crater.game_years)-crater.game_years)*365.25);
 return Math.exp(-elapsed/10)*Math.min(1,crater.energy_j/1e24);
}
function glowDisc(g,x,y,r,alpha,hot=true){
 const glow=g.createRadialGradient(x,y,0,x,y,Math.max(.1,r));
 glow.addColorStop(0,`rgba(255,${hot?242:156},${hot?202:74},${Math.min(1,alpha)})`);glow.addColorStop(.23,`rgba(255,151,51,${alpha*.65})`);glow.addColorStop(.6,`rgba(235,61,17,${alpha*.23})`);glow.addColorStop(1,'rgba(130,24,9,0)');g.fillStyle=glow;g.fillRect(x-r,y-r,r*2,r*2);
}
function drawMeteorHead(g,x,y,dx,dy,size,now=0,reduced=false){
 const norm=Math.hypot(dx,dy)||1;dx/=norm;dy/=norm;
 const length=size*(reduced?7:12),tailX=x-dx*length,tailY=y-dy*length;
 g.save();g.globalCompositeOperation='lighter';
 const tail=g.createLinearGradient(x,y,tailX,tailY);tail.addColorStop(0,'#fff3cf');tail.addColorStop(.12,'#ffc16dd9');tail.addColorStop(.5,'#f7612c70');tail.addColorStop(1,'#a22d1500');
 g.fillStyle=tail;g.beginPath();g.moveTo(x-dy*size,y+dx*size);g.quadraticCurveTo(tailX-dy*size*1.5,tailY+dx*size*1.5,tailX,tailY);g.quadraticCurveTo(tailX+dy*size*1.5,tailY-dx*size*1.5,x+dy*size,y-dx*size);g.fill();
 glowDisc(g,x,y,size*5,.6);g.fillStyle='#fff9df';g.beginPath();g.arc(x,y,size*.65,0,Math.PI*2);g.fill();
 if(!reduced)for(let i=0;i<9;i++){
  const f=((i*.173+now*.00017)%1),scatter=Math.sin(i*7.3)*size*f*2;
  g.strokeStyle=`rgba(255,${180-i*9},70,${(1-f)*.7})`;g.lineWidth=Math.max(.5,size*.18*(1-f));
  const sx=x-dx*length*f-dy*scatter,sy=y-dy*length*f+dx*scatter;
  g.beginPath();g.moveTo(sx,sy);g.lineTo(sx-dx*size*2,sy-dy*size*2);g.stroke();
 }
 g.restore();
}

const IMPACT_DURATION=28000,IMPACT_LEAD=.55,DEFAULT_IMPACT_DURATION=20000;
const ease01=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
function impactTiming(effect){return effect.duration||DEFAULT_IMPACT_DURATION;}
function impactAge(effect,now){return (now-effect.born-IMPACT_LEAD*1000)/((impactTiming(effect)-IMPACT_LEAD*1000)/19);}
function shockCloudSample(point,source,age,scale,power,air=1,material=0){
 const original=unit3(point),normal=unit3(source),empty={point:original,compression:0,clearing:0,displacement:0};
 if(power<=0||age<0||air<.01||material>2.5)return empty;
 const cosine=Math.max(-1,Math.min(1,dot3(original,normal))),angle=Math.acos(cosine),front=scale*(1+5*Math.sqrt(age+.001)),width=Math.max(.008,scale*.8);
 const smooth=(a,b,x)=>ease01((x-a)/(b-a));
 const envelope=(1-Math.exp(-age*4))*Math.exp(-age*.12)*(1-smooth(11,18,age))*Math.min(1,power)*air;
 const compression=Math.exp(-(((angle-front)/width)**2))*envelope,wake=(1-smooth(front-width,front+width,angle))*envelope,clearing=(1-smooth(front*.55,front+width,angle))*wake*.94;
 const displacement=scale*(2.8*compression+1.15*wake),back=Math.max(0,angle-displacement),tangent=original.map((v,k)=>v-normal[k]*cosine),length=Math.hypot(...tangent);
 return {point:length<.00001?original:unit3(normal.map((v,k)=>v*Math.cos(back)+tangent[k]/length*Math.sin(back))),compression,clearing,displacement};
}

function impactEnvelope(body,event){
 const energy=Math.max(0,event.energy_j||0),relativeSize=6371/Math.max(1,body.radius);
 const power=Math.max(.15,Math.min(1.5,Math.pow(Math.max(1,energy)/1e25,.12)));
 const crater=(event.crater_km||0)/(2*Math.max(1,body.radius));
 const flash=.015*Math.pow(Math.max(1,energy)/1e25,.18)*Math.pow(relativeSize,.65);
 const scale=Math.max(.004,Math.min(.24,Math.max(crater*.85,flash)));
 const duration=Math.min(IMPACT_DURATION,10000+4000*Math.log10(1+energy/1e22));
 return {power,scale,duration,gravity:6.67430e-11*body.mass*1.98847e30/(body.radius*1000)**2};
}
function dot3(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
function cross3(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
function unit3(a){const length=Math.hypot(...a)||1;return a.map(v=>v/length);}
function impactBasis(point){const normal=unit3(point),tangent=unit3(cross3(normal,Math.abs(normal[2])<.9?[0,0,1]:[0,1,0]));return {normal,tangent,across:cross3(normal,tangent)};}
function randomImpact(i){const x=Math.sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x);}
function ejectaPosition(effect,age,index){
 const scale=effect.scale||.035,seed=randomImpact(index),delay=.05+randomImpact(index+70)*.35,t=age-delay;
 if(t<=0)return null;
 const gravity=scale*4*Math.max(.5,Math.min(2,Math.sqrt((effect.gravity||9.81)/9.81)));
 const upward=scale*(3+seed*7),sideways=scale*(1.5+randomImpact(index+20)*4),height=upward*t-.5*gravity*t*t;
 if(height<=0)return null;
 const frame=impactBasis(effect.point),azimuth=index*2.399963+seed*.4,angle=sideways*t;
 const tangent=frame.tangent.map((v,k)=>v*Math.cos(azimuth)+frame.across[k]*Math.sin(azimuth));
 const direction=frame.normal.map((v,k)=>v*Math.cos(angle)+tangent[k]*Math.sin(angle));
 return {position:direction.map(v=>v*(1+height)),height,progress:t/(2*upward/gravity),seed};
}
// Great-circle front: shared by the GPU scene overlay and Canvas fallback.
function impactFront(effect,age,phase){
 if(age<0||age>=18)return null;
 const frame=impactBasis(effect.point),scale=effect.scale||.035;
 const angle=Math.min(Math.PI*.85,scale*(1+5*Math.sqrt(age+.001)));
 const ripple=1+.018*Math.sin(phase*13+age*.7)+.012*Math.sin(phase*23-age);
 const a=angle*ripple,height=1.002+scale*.025*Math.exp(-age*.5);
 return frame.normal.map((v,k)=>height*(v*Math.cos(a)+(frame.tangent[k]*Math.cos(phase)+frame.across[k]*Math.sin(phase))*Math.sin(a)));
}
function projectImpactPoint(body,position,spinTime,m){const world=surfaceToWorld(body,position,spinTime);return [0,1,2].map(k=>dot3(world,m.slice(k*3,k*3+3)));}
function isVisiblePoint(q){const r2=q[0]*q[0]+q[1]*q[1];return r2>=1?q[2]>-2:q[2]>=Math.sqrt(Math.max(0,1-r2))-.003;}

// Cached geography already includes the initial oceans. Flood only the remaining
// dry fraction, so full liquid coverage can still submerge every continent.
function surfaceFlood(body,metrics){
 const area=4*Math.PI*(body.radius*1000)**2;
 const baseline=Math.min(1,(body.environment?.base_water_liters||0)/1000/(area*3800));
 return Math.max(0,Math.min(1,(metrics.coverage-baseline)/Math.max(1e-9,1-baseline)));
}
function civilizationAppearance(body){
 const e=body.environment,c=e?.civilization;
 if(!c)return {vegetation:body.name==='Terra'?1:0,cities:0,dust:0,damage:0};
 const m=window.OrbitaLab?.analyse(body,{time:0,bodies:[]}),wet=m&&!m.pending?Math.min(1,m.liquid_liters/Math.max(1,4*Math.PI*(body.radius*1000)**2*10000)):0;
 const temperature=Math.exp(-((Math.max(0,Math.abs((e.temperature_k||288)-288)-10)/55)**2));
 const population=Math.min(1,Math.sqrt(Math.max(0,c.population)/1.6e10));
 const technology=Math.max(0,Math.min(1,(c.technology-1)/4));
 const artificial=e.model==='giant'?c.habitats:1;
 return {vegetation:Math.min(1,c.biosphere*wet*temperature),cities:population*technology*(1-c.infrastructure_damage)*artificial,dust:(e.impact_dust||0)*(1-Math.exp(-e.dry_pressure_bar/.05)),damage:c.infrastructure_damage||0};
}
function blendView(from,to,seconds){
 if(!from)return {...to,center:[...to.center],moving:false};
 const amount=1-Math.exp(-Math.max(0,Math.min(.25,seconds))/.24);
 const angle=Math.atan2(Math.sin(to.yaw-from.yaw),Math.cos(to.yaw-from.yaw));
 const view={yaw:from.yaw+angle*amount,pitch:from.pitch+(to.pitch-from.pitch)*amount,zoom:Math.exp(Math.log(from.zoom)+(Math.log(to.zoom)-Math.log(from.zoom))*amount),radius:from.radius+(to.radius-from.radius)*amount,center:from.center.map((v,k)=>v+(to.center[k]-v)*amount)};
 const error=Math.abs(angle)+Math.abs(to.pitch-view.pitch)+Math.abs(Math.log(to.zoom/view.zoom))+Math.abs(to.radius-view.radius)/100+Math.hypot(...view.center.map((v,k)=>v-to.center[k]));
 return error<.0005?{...to,center:[...to.center],moving:false}:{...view,moving:true};
}

function homeView(body,time=0){
 const p=profile(body);
 if(p.type===4)return {yaw:.35,pitch:-.38,zoom:1};
 let feature=null;
 if(p.type===3)feature=[-1.,-.18];
 else if(p.type===8)feature=[.9,-.15];
 else if(p.type===2&&p.seed===0)feature=[.15,.12];
 else if(p.type===13&&p.style===3)feature=[.4,-.75];
 if(!feature)return {yaw:.35,pitch:.28,zoom:1};
 const [lon,lat]=feature,world=surfaceToWorld(body,[Math.cos(lon)*Math.cos(lat),Math.sin(lon)*Math.cos(lat),Math.sin(lat)],time);
 return {yaw:Math.atan2(world[0],world[1]),pitch:Math.asin(Math.max(-1,Math.min(1,world[2]))),zoom:1};
}

function drawBackdrop(g,width,height){
 const glow=g.createRadialGradient(width*.48,height*.52,0,width*.5,height*.5,Math.max(width,height)*.68);
 glow.addColorStop(0,'#142536');glow.addColorStop(.58,'#0b1623');glow.addColorStop(1,'#060d16');
 g.fillStyle=glow;g.fillRect(0,0,width,height);
 g.save();
 for(let i=0;i<42;i++){
  const x=((Math.sin(i*127.1+3.)*43758.5453)%1+1)%1*width,y=((Math.sin(i*311.7+7.)*22578.1459)%1+1)%1*height;
  g.fillStyle=i%4===0?'#a5bac04a':'#8da7bf23';g.beginPath();g.arc(x,y,Math.max(.45,width/1300)*(i%5===0?1.5:1),0,Math.PI*2);g.fill();
 }
 const inset=width*.035,length=width*.028;g.strokeStyle='#86b6c327';g.lineWidth=Math.max(1,width/700);
 for(const [x,y,dx,dy] of [[inset,inset,1,1],[width-inset,inset,-1,1],[inset,height-inset,1,-1],[width-inset,height-inset,-1,-1]]){g.beginPath();g.moveTo(x,y+dy*length);g.lineTo(x,y);g.lineTo(x+dx*length,y);g.stroke();}
 g.restore();
}

// Shared mouse/touch camera. Distances are CSS pixels and are normalized by the
// visible globe radius; a drag carries the surface in the same direction.
class GlobeControls{
 constructor(canvas,options){
  this.canvas=canvas;this.options=options;this.pointers=new Map();this.velocity=[0,0];this.lastStep=0;this.pinching=false;
  canvas.addEventListener('pointerdown',e=>this.down(e));
  canvas.addEventListener('pointermove',e=>this.move(e));
  canvas.addEventListener('pointerup',e=>this.up(e));
  canvas.addEventListener('pointercancel',e=>this.cancel(e));
  canvas.addEventListener('lostpointercapture',e=>this.cancel(e));
  canvas.addEventListener('wheel',e=>{e.preventDefault();this.options.start?.();this.zoomBy(Math.exp(-Math.max(-240,Math.min(240,e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?300:1)))*.0015));},{passive:false});
  canvas.addEventListener('keydown',e=>this.key(e));
  canvas.addEventListener('dblclick',e=>{e.preventDefault();if(!this.options.picking?.())this.options.reset?.();});
 }
 get dragging(){return this.pointers.size>0;}
 get moving(){return Math.hypot(...this.velocity)>.003;}
 stop(){this.velocity=[0,0];this.lastStep=0;}
 reset(){this.pointers.clear();this.pinching=false;this.stop();this.canvas.classList?.remove?.('is-dragging');}
 change(view){this.options.change({...view,pitch:Math.max(-1.565,Math.min(1.565,view.pitch)),yaw:Math.atan2(Math.sin(view.yaw),Math.cos(view.yaw)),zoom:Math.max(1,Math.min(12,view.zoom||1))});}
 zoomBy(amount){this.options.start?.();this.stop();const view=this.options.view();this.change({...view,zoom:(view.zoom||1)*amount});}
 down(e){
  if(e.button!=null&&e.button!==0)return;
  this.options.start?.();this.stop();
  this.canvas.focus?.({preventScroll:true});
  try{this.canvas.setPointerCapture(e.pointerId);}catch{}
  this.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,time:e.timeStamp||0,moved:false});
  this.canvas.classList?.add?.('is-dragging');
  if(this.pointers.size>1){this.pinching=true;for(const p of this.pointers.values())p.moved=true;}
 }
 move(e){
  const p=this.pointers.get(e.pointerId);if(!p)return;
  const before=[...this.pointers.values()].slice(0,2),oldDistance=before.length===2?Math.hypot(before[0].x-before[1].x,before[0].y-before[1].y):0;
  const dx=e.clientX-p.x,dy=e.clientY-p.y,dt=Math.max(.008,Math.min(.05,((e.timeStamp||0)-p.time)/1000||1/60));
  if(Math.hypot(e.clientX-p.startX,e.clientY-p.startY)>3)p.moved=true;
  p.x=e.clientX;p.y=e.clientY;p.time=e.timeStamp||0;
  if(this.pointers.size>1){
   const pair=[...this.pointers.values()].slice(0,2),distance=Math.hypot(pair[0].x-pair[1].x,pair[0].y-pair[1].y);
   if(oldDistance>8&&distance>8)this.zoomBy(distance/oldDistance);
   return;
  }
  if(!p.moved)return;
  const radius=Math.max(35,this.options.radius()),view=this.options.view();
  const yaw=-dx/radius,pitch=dy/radius;
  this.change({...view,yaw:view.yaw+yaw,pitch:view.pitch+pitch});
  this.velocity=[Math.max(-2,Math.min(2,yaw/dt)),Math.max(-2,Math.min(2,pitch/dt))];
 }
 up(e){
  const p=this.pointers.get(e.pointerId);if(!p)return;
  this.pointers.delete(e.pointerId);
  if(!p.moved&&!this.pinching)this.options.tap?.(e);
  if(!this.pointers.size){
   this.canvas.classList?.remove?.('is-dragging');
   if(this.pinching||!this.options.inertia?.()||!p.moved||(e.timeStamp||0)-p.time>85)this.stop();
   else this.lastStep=visualNow();
   this.pinching=false;
  }else this.stop();
 }
 cancel(e){if(this.pointers.delete(e.pointerId)){this.stop();if(!this.pointers.size){this.pinching=false;this.canvas.classList?.remove?.('is-dragging');}}}
 update(now){
  if(this.dragging||!this.moving)return;
  const dt=Math.max(0,Math.min(.05,(now-this.lastStep)/1000));this.lastStep=now;
  if(!this.options.inertia?.()){this.stop();return;}
  const decay=Math.exp(-dt*14),view=this.options.view(),distance=(1-decay)/14;
  this.change({...view,yaw:view.yaw+this.velocity[0]*distance,pitch:view.pitch+this.velocity[1]*distance});
  this.velocity=this.velocity.map(v=>v*decay);if(!this.moving)this.stop();
 }
 key(e){
  const step=(e.shiftKey?3:12)*Math.PI/180;
  const moves={ArrowLeft:[step,0],ArrowRight:[-step,0],ArrowUp:[0,-step],ArrowDown:[0,step]};
  if(moves[e.key]){this.options.start?.();this.stop();const view=this.options.view();this.change({...view,yaw:view.yaw+moves[e.key][0],pitch:view.pitch+moves[e.key][1]});}
  else if(e.key==='+'||e.key==='='){this.options.start?.();this.zoomBy(1.2);}
  else if(e.key==='-'||e.key==='_'){this.options.start?.();this.zoomBy(1/1.2);}
  else if(e.key==='Home'||e.key==='0')this.options.reset?.();
  else return;
  e.preventDefault();e.stopPropagation?.();
 }
}

class PlanetRenderer{
 constructor(){
  this.qualityLevel=0;this.effectCost=8;this.fastFrames=0;this.impactVisuals=new Map();this.knownImpacts=new Set();this.rotationLocks=new Map();this.reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches||false;
  this.available=false;this.canvas=document.createElement('canvas');this.canvas.width=this.canvas.height=64;
  this.canvas.addEventListener?.('webglcontextlost',event=>{event.preventDefault();this.available=false;this.earthReady=false;});
  this.canvas.addEventListener?.('webglcontextrestored',()=>this.initializeGL());
  this.initializeGL();
 }
 initializeGL(){
  this.available=false;this.earthReady=false;this.error=null;this.surfaceTextures=new Map();this.materialRevision=(this.materialRevision||0)+1;
  try{
   if(typeof WebGLRenderingContext==='undefined')return;
   const gl=this.canvas.getContext('webgl',{alpha:true,premultipliedAlpha:false,preserveDrawingBuffer:true,antialias:false});if(!gl)return;
   this.gl=gl;
   const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s;};
   const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
   this.program=program;gl.useProgram(program);
   const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
   const attribute=gl.getAttribLocation(program,'aPosition');gl.enableVertexAttribArray(attribute);gl.vertexAttribPointer(attribute,2,gl.FLOAT,false,0,0);
   this.uniforms=Object.fromEntries(['uWeatherTime','uSurface','uSurfaceReady','uPixelSize','uSurfaceSeed','uSurfaceStyle','uBiosphere','uCities','uDust','uCivilDamage','uExtent','uAir','uVolumeQuality','uZoom','uViewOffset','uType','uRotation','uTilt','uHasSun','uDetail','uEarthReady','uLabWater','uLabIce','uLabSteam','uLabHeat','uCraterSites[0]','uCraterHeat[0]','uBlastPoint','uBlastAge','uBlastPower','uBlastScale','uBlastMaterial','uAtmosphericImpact','uLight','uTint','uViewToWorld','uEarth'].map(key=>[key,gl.getUniformLocation(program,key)]));
   gl.activeTexture(gl.TEXTURE0);this.texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,this.texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([10,50,110,0]));
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   const texture=this.texture;
   const image=new Image();image.onload=()=>{if(this.texture!==texture||gl.isContextLost?.())return;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);this.earthReady=true;
    try{const width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;if(width&&height){const map=document.createElement('canvas');map.width=width;map.height=height;const context=map.getContext('2d');context.drawImage(image,0,0);this.earthPixels={width,height,data:context.getImageData(0,0,width,height).data};}}catch{}
   };image.src=window.ORBITA_PLANET_ASSETS?.earth||'';
   this.available=true;
  }catch(error){this.error=error.message;this.available=false;}
 }
 surfaceMap(body){
  const surfaces=window.ORBITA_PLANET_ASSETS?.surfaces||{},name=surfaceAliases[body.name]||body.name;
  const variants=['Lua','Mercúrio','Callisto','Ganymede'],p=profile(body);
  // Dense haze must still respond to atmosphere removal in the live shader.
  if(this.available&&[3,4,6,7,8,14].includes(p.type))return null;
  const generic=!profiles[name]&&(body.kind==='moon'||body.kind==='planet');
  const key=surfaces[name]?name:generic?variants[Math.floor(p.seed*16)%variants.length]:name;
  const url=name==='Terra'?window.ORBITA_PLANET_ASSETS?.earth:surfaces[key];
  if(!url||typeof Image==='undefined')return null;
  let map=this.surfaceTextures.get(key);if(map)return map;
  const gl=this.available?this.gl:null,texture=gl?gl.createTexture():null;map={texture,ready:false};this.surfaceTextures.set(key,map);
  const image=new Image();image.onload=()=>{
   if(this.surfaceTextures.get(key)!==map||gl?.isContextLost?.())return;
   if(gl){
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.generateMipmap(gl.TEXTURE_2D);
    map.ready=true;gl.activeTexture(gl.TEXTURE0);
   }
   this.materialRevision++;
   // The Canvas reserve projects the identical albedo instead of a flat disk.
   try{const width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;if(width&&height){const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const g=canvas.getContext('2d');g.drawImage(image,0,0);map.pixels={width,height,data:g.getImageData(0,0,width,height).data};if(name==='Terra')this.earthPixels=map.pixels;}}catch{}
  };image.src=url;return map;
 }
 drawFallback(target,body,x,y,radius,options={}){
  const map=this.surfaceMap(body),pixels=map?.pixels;if(!pixels)return false;
  try{
   const p=profile(body),rings=p.type===4||p.type===7,extent=rings?2.55:1.02,zoom=options.zoom||1,offset=options.center||[0,0];
   const size=Math.min(options.interactive?192:384,Math.max(32,Math.ceil(radius*2*extent))),canvas=this.fallbackCanvas||(this.fallbackCanvas=document.createElement('canvas'));
   canvas.width=canvas.height=size;const g=canvas.getContext('2d'),image=g.createImageData(size,size);if(!image?.data)return false;
   const data=image.data,m=viewMatrix(options.yaw||0,options.pitch||0),spin=this.rotationTime(body,options.time||0)/p.period*2*Math.PI,tilt=p.tilt*Math.PI/180;
   const cz=Math.cos(spin),sz=Math.sin(spin),ct=Math.cos(tilt),st=Math.sin(tilt),pole=[0,-st,ct],normal=[0,1,2].map(k=>dot3(pole,m.slice(k*3,k*3+3)));
   const source=pixels.data,width=pixels.width,height=pixels.height;
   const sampleSurface=(u,v,c)=>{
    const fx=((u%1+1)%1)*width-.5,fy=Math.max(0,Math.min(height-1,v*height-.5)),x0=Math.floor(fx),y0=Math.floor(fy),tx=fx-x0,blendY=fy-y0;
    const sample=(xx,yy)=>source[(yy*width+(xx+width)%width)*4+c];
    return (sample(x0,y0)*(1-tx)+sample(x0+1,y0)*tx)*(1-blendY)+(sample(x0,Math.min(height-1,y0+1))*(1-tx)+sample(x0+1,Math.min(height-1,y0+1))*tx)*blendY;
   };
   const cloudNoise=(x,y,z)=>{
    const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z);
    const fade=t=>t*t*(3-2*t),fx=fade(x-ix),fy=fade(y-iy),fz=fade(z-iz);
    let value=0;
    for(let a=0;a<2;a++)for(let b=0;b<2;b++)for(let c=0;c<2;c++){
     const h=Math.sin((ix+a)*127.1+(iy+b)*311.7+(iz+c)*74.7)*43758.5453;
     value+=(h-Math.floor(h))*(a?fx:1-fx)*(b?fy:1-fy)*(c?fz:1-fz);
    }
    return value;
   };
   const stormMask=(lon,lat)=>{
    const r=Math.hypot(Math.atan2(Math.sin(lon+1),Math.cos(lon+1))/.25,(lat+.37)/.105),t=Math.max(0,Math.min(1,(r-.88)/.27));
    return 1-t*t*(3-2*t);
   };
   const denseHaze=p.type===6||p.type===14,pressure=body.environment?.dry_pressure_bar??(p.pressure??92),air=1-Math.exp(-pressure/.05);
   const rock=denseHaze&&air<.999?this.surfaceMap({name:'Mercúrio',kind:'planet'})?.pixels:null;
   const weatherTime=this.weatherTime(body,options);
   const shock=options.comparison||this.reducedMotion?null:this.activeImpacts(body.id,options.now??visualNow()).at(-1);
   const shockAge=shock?impactAge(shock,options.now??visualNow()):-1;
   const shockMaterial=shock&&this.impactMaterial(body,shock.point)==='vacuum'?3:0;
   const metrics=body.environment&&window.OrbitaLab?.analyse(body,{time:options.time||0,bodies:[]});
   const water=metrics?.supported&&!metrics.pending?surfaceFlood(body,metrics):0;
   const generic=!profiles[surfaceAliases[body.name]||body.name],seedX=p.seed*.17,seedZ=p.seed*.31,cx=Math.cos(seedX),sx=Math.sin(seedX),czSeed=Math.cos(seedZ),szSeed=Math.sin(seedZ);
   const tint=[1,3,5].map(i=>parseInt((p.tint||body.color||'#aaaaaa').slice(i,i+2),16)/255);
   for(let row=0;row<size;row++)for(let col=0;col<size;col++){
    const qx=((col+.5)/size*2-1)*extent/zoom+offset[0],qy=(1-(row+.5)/size*2)*extent/zoom+offset[1],r2=qx*qx+qy*qy,at=(row*size+col)*4;
    const nz=r2<=1?Math.sqrt(1-r2):-99;
    if(r2<=1){
     const wx=m[0]*qx+m[3]*qy+m[6]*nz,wy=m[1]*qx+m[4]*qy+m[7]*nz,wz=m[2]*qx+m[5]*qy+m[8]*nz;
     const ty=ct*wy+st*wz;let tz=-st*wy+ct*wz,bx=cz*wx+sz*ty,by=-sz*wx+cz*ty;
     if(generic){const sy=cx*by-sx*tz,sz=sx*by+cx*tz;by=szSeed*bx+czSeed*sy;bx=czSeed*bx-szSeed*sy;tz=sz;}
     const latitude=Math.asin(Math.max(-1,Math.min(1,tz))),jets=Math.sin(latitude*9)*.55+Math.sin(latitude*21)*.12;
     const wind=p.type===1?weatherTime*.012+jets*.10*Math.sin(weatherTime*.025):weatherTime*([3,4].includes(p.type)?.045:.018)*(1+jets);
     const longitude=Math.atan2(by,bx),moving=[3,4,6,7,8,14].includes(p.type)?wind:0;
     const u=(((longitude+moving)/(2*Math.PI)+.5)%1+1)%1,v=.5-Math.asin(Math.max(-1,Math.min(1,tz)))/Math.PI;
     const ix=Math.min(width-1,Math.floor(u*width)),iy=Math.min(height-1,Math.floor(v*height)),from=(iy*width+ix)*4;
     const fixedStorm=p.type===3?stormMask(longitude,latitude):0,advectedStorm=p.type===3?stormMask(longitude+moving,latitude):0;
     for(let c=0;c<3;c++){
      let value=sampleSurface(u,v,c);
      // Remove the transported copy from the cloud map before restoring the
      // original oval. Otherwise a second, sheared storm would drift away.
      if(advectedStorm>0)value=value*(1-advectedStorm)+sampleSurface(u+.5,v,c)*advectedStorm;
      if(fixedStorm>0)value=value*(1-fixedStorm)+sampleSurface(longitude/(2*Math.PI)+.5,v,c)*fixedStorm;
      data[at+c]=value;
     }data[at+3]=255;
     if(water>0){
      const terrain=cloudNoise(bx*5.2,by*5.2,tz*5.2),t=Math.max(0,Math.min(1,(terrain-(water-.02))/.06));
      const flood=water>=.9999?1:1-t*t*(3-2*t);
      for(let c=0;c<3;c++)data[at+c]=data[at+c]*(1-flood)+[.025,.18,.38][c]*255*flood;
     }
     if(p.type===1){
      const moved=shock?shockCloudSample([bx,by,tz],shock.point,shockAge,shock.scale,shock.power,1-Math.exp(-(body.environment?.dry_pressure_bar??1)/.05),shockMaterial):{point:[bx,by,tz],compression:0,clearing:0};
      const cloudLat=Math.asin(Math.max(-1,Math.min(1,moved.point[2]))),lon=Math.atan2(moved.point[1],moved.point[0])+wind,px=Math.cos(lon)*Math.cos(cloudLat),py=Math.sin(lon)*Math.cos(cloudLat),cloudZ=moved.point[2];
      const broad=cloudNoise(px*4+4,py*4+1,cloudZ*4+7);
      const field=cloudNoise(px*11+2,py*11,cloudZ*17)*.72+cloudNoise(px*27,py*27,cloudZ*35)*.28;
      const edge=Math.max(0,Math.min(1,(field-.55)/.24));
      const systems=Math.max(0,Math.min(1,(broad-.38)/.3));
      const cover=Math.min(1,(edge*edge*(3-2*edge)*systems*.72*(1+moved.compression*1.8)*(1-moved.clearing)+moved.compression*.22*systems)*(1-Math.exp(-(body.environment?.dry_pressure_bar??1)/.05)));
      for(let c=0;c<3;c++)data[at+c]=data[at+c]*(1-cover)+[240,247,255][c]*cover;
     }
     if(generic){const luminance=(source[from]*.2126+source[from+1]*.7152+source[from+2]*.0722)/255;for(let c=0;c<3;c++)data[at+c]=data[at+c]*.72+tint[c]*(.55+luminance*.6)*255*.28;}
     if(body.exoplanet_class==='gas'){const band=.86+.10*Math.sin(tz*42+Math.sin(u*24)*.7)+.04*Math.sin(tz*110);for(let c=0;c<3;c++)data[at+c]=255*tint[c]*band;}
     if(rock){const site=(Math.min(rock.height-1,Math.floor(v*rock.height))*rock.width+Math.min(rock.width-1,Math.floor(u*rock.width)))*4;for(let c=0;c<3;c++)data[at+c]=data[at+c]*air+rock.data[site+c]*[.82,.64,.44][c]*(1-air);}
    }
    if(rings&&Math.abs(normal[2])>.015){
     const z=-(normal[0]*qx+normal[1]*qy)/normal[2],r=Math.hypot(qx,qy,z);
     if(z>nz&&r>1.25&&r<2.32){
      const gap=r>1.96&&r<2.025,alpha=p.type===7?(Math.abs(r-1.75)<.018?.3:0):gap?.08:.56+.13*Math.sin(r*70);
      const existing=data[at+3]/255,total=alpha+existing*(1-alpha);
      if(total>0){for(let c=0;c<3;c++)data[at+c]=([199,186,158][c]*alpha+data[at+c]*existing*(1-alpha))/total;data[at+3]=total*255;}
     }
    }
   }
   g.putImageData(image,0,0);const side=radius*2*extent;target.drawImage(canvas,x-side/2,y-side/2,side,side);this.drawInfrastructure(target,body,x,y,radius,options);return true;
  }catch{return false;}
 }
 recordDrawCost(milliseconds){
  if(!Number.isFinite(milliseconds)||milliseconds<0)return;
  this.effectCost=this.effectCost*.85+milliseconds*.15;
  if(this.effectCost>35){this.qualityLevel=2;this.fastFrames=0;}
  else if(this.effectCost>21){this.qualityLevel=Math.max(1,this.qualityLevel);this.fastFrames=0;}
  else if(this.effectCost<11){if(++this.fastFrames>=45){this.qualityLevel=Math.max(0,this.qualityLevel-1);this.fastFrames=0;}}
  else this.fastFrames=0;
 }
 freezeRotation(body,time,reason='lab'){
  let lock=this.rotationLocks.get(body.id);
  if(!lock){lock={time,reasons:new Set()};this.rotationLocks.set(body.id,lock);}
  lock.reasons.add(reason);
 }
 resumeRotation(id,reason='lab'){
  const lock=this.rotationLocks.get(id);if(!lock)return;
  lock.reasons.delete(reason);if(!lock.reasons.size)this.rotationLocks.delete(id);
 }
 rotationTime(body,time){return this.rotationLocks.get(body.id)?.time??time;}
 observeImpacts(state,silent=false){
  if(silent){this.impactVisuals.clear();this.knownImpacts.clear();this.rotationLocks.clear();}
  const now=visualNow(),pending=new Set(state.bodies.filter(b=>b.kind==='asteroid'&&b.parent).map(b=>b.parent));
  for(const id of pending){const body=state.bodies.find(b=>b.id===id);if(body)this.freezeRotation(body,state.time,'meteor');}
  for(const event of state.events||[]){
   if(this.knownImpacts.has(event.id))continue;
   this.knownImpacts.add(event.id);
   const body=state.bodies.find(b=>b.id===event.survivor);
   if(!silent&&body){this.freezeRotation(body,event.time,'meteor');const normal=event.normal||[1,0,0];this.impactVisuals.set(event.id,{event,born:now,point:worldToSurface(body,normal,event.time),...impactEnvelope(body,event)});}
  }
  for(const [id,effect] of this.impactVisuals)if(now-effect.born>impactTiming(effect))this.impactVisuals.delete(id);
  for(const id of this.rotationLocks.keys()){
   if(!state.bodies.some(b=>b.id===id)){this.rotationLocks.delete(id);continue;}
   if(!pending.has(id)&&!this.activeImpacts(id,now).length)this.resumeRotation(id,'meteor');
  }
  if(this.knownImpacts.size>100)this.knownImpacts=new Set((state.events||[]).map(e=>e.id));
 }
 activeImpacts(id,now=visualNow()){return [...this.impactVisuals.values()].filter(e=>e.event.survivor===id&&now-e.born<impactTiming(e));}
 hasActiveEffects(id){return this.activeImpacts(id).length>0;}
 impactMaterial(body,point){
  if(body.environment?.model==='giant'||[3,4,7,8].includes(profile(body).type))return 'gas';
  if(body.environment&&window.OrbitaLab){const metrics=window.OrbitaLab.analyse(body,{time:0,bodies:[]});if(metrics.supported&&!metrics.pending&&surfaceFlood(body,metrics)>=.9999)return 'water';}
  if(body.name==='Terra'&&this.earthPixels){
   const {width,height,data}=this.earthPixels,p=unit3(point);
   const x=Math.min(width-1,Math.max(0,Math.floor((Math.atan2(p[1],p[0])/(2*Math.PI)+.5)*width)));
   const y=Math.min(height-1,Math.max(0,Math.floor((.5-Math.asin(Math.max(-1,Math.min(1,p[2])))/Math.PI)*height))),i=(y*width+x)*4;
   return data[i+2]>data[i+1]*1.18?'water':'rock';
  }
  if(body.environment&&body.environment.dry_pressure_bar<.02)return 'vacuum';
  return 'rock';
 }
 impactView(body,now=visualNow(),projectile=null){
  const effects=this.activeImpacts(body.id,now);
  const effect=(projectile?effects.filter(e=>e.event.removed===projectile):effects).at(-1);if(!effect)return null;
  const normal=surfaceToWorld(body,effect.point,this.rotationTime(body,effect.event.time));
  const yaw=Math.atan2(normal[0],normal[1]),pitch=Math.asin(Math.max(-1,Math.min(1,normal[2])))-1.05,m=viewMatrix(yaw,pitch);
  const centre=[dot3(normal,m.slice(0,3)),dot3(normal,m.slice(3,6))+.085];
  const age=impactAge(effect,now);
  const stage=age<0?'APROXIMAÇÃO':age<.22?'CONTATO':age<1.5?'ESCAVAÇÃO E EJEÇÃO':age<7?(this.impactMaterial(body,effect.point)==='vacuum'?'EJEÇÃO E EXPANSÃO DO VAPOR':'ASCENSÃO DA PLUMA'):age<14?'QUEDA DO MATERIAL':'CRATERA E RESÍDUOS';
  return {effect,yaw,pitch,center:centre,zoom:Math.max(2.4,Math.min(10,.24/effect.scale)/(1+.6*ease01(age/6))),stage,age};
 }
 drawImpactOverlay(g,body,x,y,radius,options={}){
  const now=options.now??visualNow(),time=options.time||0,spinTime=this.rotationTime(body,time),m=viewMatrix(options.yaw||0,options.pitch||0),zoom=options.zoom||1,offset=options.center||[0,0];
  const screen=q=>[x+(q[0]-offset[0])*radius*zoom,y-(q[1]-offset[1])*radius*zoom];
  if(!this.available&&body.environment?.craters?.length){
   g.save();g.beginPath();g.arc(x,y,radius,0,Math.PI*2);g.clip();
   for(const crater of body.environment.craters.filter(c=>c.diameter_km>0).slice(-8)){
    const point=worldToSurface(body,crater.normal,crater.time),normal=projectImpactPoint(body,point,spinTime,m);if(normal[2]<=0||this.impactMaterial(body,point)==='water')continue;
    const [sx,sy]=screen(normal),r=Math.max(1,radius*crater.diameter_km/(2*body.radius)),angle=Math.atan2(-normal[1],normal[0])+Math.PI/2;
    g.save();g.translate(sx,sy);g.rotate(angle);g.scale(1,Math.max(.15,normal[2]));
    const basin=g.createRadialGradient(-r*.2,-r*.2,r*.1,0,0,r);basin.addColorStop(0,'#1c1714');basin.addColorStop(.7,'#44372a');basin.addColorStop(.88,'#b9a080');basin.addColorStop(1,'#4a3b2c');g.fillStyle=basin;g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.fill();g.restore();
   }
   g.restore();
  }
  for(const effect of this.activeImpacts(body.id,now)){
   const age=impactAge(effect,now),power=effect.power,material=this.impactMaterial(body,effect.point);
   const surface=projectImpactPoint(body,effect.point,spinTime,m);
   // Nothing projects through the solid front hemisphere.
   if(!isVisiblePoint(surface))continue;
   const [sx,sy]=screen(surface),base=effect.scale*radius*zoom;
   if(age<0){
    if(!this.reducedMotion){const point=effect.point.map(v=>v*(1-age*1.7)),q=projectImpactPoint(body,point,spinTime,m),head=screen(q);drawMeteorHead(g,head[0],head[1],sx-head[0],sy-head[1],Math.max(2,base*.12),now,false);}
    continue;
   }
   if(age<.45){g.save();g.globalCompositeOperation='lighter';glowDisc(g,sx,sy,base*(2.5+age*7),Math.exp(-age*10)*power*(this.reducedMotion?.16:.85));g.restore();}
   // Curved pressure front: luminous rim plus soft condensation, never a screen ring.
   const air=material==='gas'?1:1-Math.exp(-(body.environment?.dry_pressure_bar??(body.name==='Terra'?1:0))/.05);
   if(!this.reducedMotion&&age>.03&&age<15&&air>.01){
    const fade=(1-Math.exp(-age*5))*Math.exp(-age*.28)*Math.min(1,power)*air;
    const segments=this.qualityLevel===2?48:96;
    g.save();g.globalCompositeOperation='lighter';
    for(let layer=0;layer<2;layer++){
     g.strokeStyle=layer?`rgba(213,236,255,${fade*.44})`:`rgba(147,197,238,${fade*.12})`;
     g.lineWidth=Math.max(.6,base*(layer?.045:.28));g.beginPath();let connected=false;
     for(let j=0;j<=segments;j++){
      const local=impactFront(effect,age,j/segments*Math.PI*2),q=projectImpactPoint(body,local,spinTime,m);
      if(!isVisiblePoint(q)){connected=false;continue;}
      const [px,py]=screen(q);if(connected)g.lineTo(px,py);else g.moveTo(px,py);connected=true;
     }g.stroke();
    }g.restore();
   }
   // Local incandescent fireball fades into the plume; no full-screen flash.
   if(age<3&&!this.reducedMotion){
    g.save();g.globalCompositeOperation='lighter';
    glowDisc(g,sx,sy,base*(1.1+Math.sqrt(age)*1.7),Math.exp(-age*1.8)*Math.min(1,power)*.4);
    g.restore();
   }
   // Actual 3D ballistic arcs with curvature and planet occlusion.
   if(!this.reducedMotion&&material!=='gas')for(let j=0;j<Math.min(this.qualityLevel===2?36:128,Math.round(40+60*power));j++){
    const debris=ejectaPosition(effect,age,j);if(!debris)continue;
    const q=projectImpactPoint(body,debris.position,spinTime,m);if(!isVisiblePoint(q))continue;
    const [px,py]=screen(q),hot=Math.exp(-age*1.1);
    const size=Math.max(.45,Math.min(3,base*(.009+debris.seed*.035)));
    g.save();g.globalCompositeOperation=hot>.25?'lighter':'source-over';
    g.strokeStyle=material==='water'?`rgba(207,234,243,${.6*(1-debris.progress)})`:`rgba(255,${Math.floor(95+hot*140)},${Math.floor(28+hot*110)},${.8*(1-debris.progress)})`;
    g.lineWidth=size;
    g.beginPath();g.moveTo(px,py);
    const samples=this.qualityLevel===2?2:5;
    for(let k=1;k<=samples;k++){
     const past=ejectaPosition(effect,Math.max(0,age-k*.045),j);if(!past)break;
     const tail=projectImpactPoint(body,past.position,spinTime,m);if(!isVisiblePoint(tail))break;
     const last=screen(tail);g.lineTo(last[0],last[1]);
    }g.stroke();
    if(hot>.12&&j%4===0)glowDisc(g,px,py,size*3.5,hot*.35);
    g.restore();
   }
   // Canvas reserve: shaded, depth-sorted puffs instead of flat circular rings.
   if(!this.available&&!this.reducedMotion&&material!=='vacuum'&&age<18){
    const frame=impactBasis(effect.point),rise=effect.scale*(.6+(1-Math.exp(-age*.7))*4.5),spread=effect.scale*(.7+Math.sqrt(age)*1.15),puffs=[];
    for(let j=0;j<44;j++){
     const phase=j*2.399963,seed=randomImpact(j),r=spread*Math.sqrt(seed),h=rise+Math.sin(j*3.8+age*.4)*spread*.36;
     const local=frame.normal.map((v,k)=>v*(1+h)+frame.tangent[k]*Math.cos(phase)*r+frame.across[k]*Math.sin(phase)*r),q=projectImpactPoint(body,local,spinTime,m);
     if(isVisiblePoint(q))puffs.push({q,size:base*(.3+seed*.5),seed});
    }
    puffs.sort((a,b)=>a.q[2]-b.q[2]);
    for(const puff of puffs){const [px,py]=screen(puff.q),r=puff.size*(.7+Math.sqrt(age)*.25),alpha=Math.min(.7,age*2)*Math.max(0,1-age/18),hot=Math.exp(-age*1.1);
     const smoke=g.createRadialGradient(px-r*.25,py-r*.3,0,px,py,r);smoke.addColorStop(0,material==='water'?`rgba(222,235,237,${alpha})`:`rgba(${Math.floor(160+hot*90)},${Math.floor(125+hot*50)},${Math.floor(90-hot*40)},${alpha})`);smoke.addColorStop(.65,`rgba(66,55,46,${alpha*.6})`);smoke.addColorStop(1,'rgba(34,28,23,0)');g.fillStyle=smoke;g.fillRect(px-r,py-r,r*2,r*2);
    }
   }
  }
 }
 drawInfrastructure(g,body,x,y,radius,options={}){
  if(radius<8)return;
  const projects=options.spaceProjects||body.environment?.civilization?.space?.projects;if(!projects)return;
  // Display-time animation stays legible during slow simulation and pause, like clouds.
  // Comparison/baked views and reduced-motion preferences retain a fixed arrangement.
  const clock=this.reducedMotion||options.comparison||options.bake?0:(options.now??visualNow())/1000;
  const m=viewMatrix(options.yaw||0,options.pitch||0),stellar=body.kind==='star';
  if(stellar){
   const dyson=Math.max(0,Math.min(1,projects.dyson||0)),collectors=Math.max(0,Math.min(1,projects.collectors||0));
   if(!dyson&&!collectors)return;
   // Broad industrial bands form a coherent sphere, rather than independent icons.
   const panels=[],segments=radius>80?144:80,phase=clock*.025;
   const projection=v=>[0,1,2].map(k=>v.reduce((sum,value,j)=>sum+value*m[k*3+j],0));
   const ringPoint=(angle,r,tilt,node,height=0)=>{
    const a=Math.cos(angle)*r,b=Math.sin(angle)*r;
    const v=[a,b*Math.cos(tilt)-height*Math.sin(tilt),b*Math.sin(tilt)+height*Math.cos(tilt)];
    return projection([v[0]*Math.cos(node)-v[1]*Math.sin(node),v[0]*Math.sin(node)+v[1]*Math.cos(node),v[2]]);
   };
   const rings=dyson>0?[[.15,.2],[1.2,.4],[1.2,2.45],[1.2,4.5]]:[[.15,.2]];
   for(let ring=0;ring<rings.length;ring++){
    const [tilt,node]=rings[ring],completion=dyson>0?(ring===0?Math.max(collectors,dyson):dyson):collectors;
    const outer=1.88+ring*.045,inner=outer-(dyson>0?.19:.1),built=Math.floor(segments*completion);
    for(let j=0;j<built;j++){
     const a=j/segments*Math.PI*2+phase,b=(j+.985)/segments*Math.PI*2+phase;
     const q=ringPoint((a+b)/2,(inner+outer)/2,tilt,node);
     if(q[2]<0&&Math.hypot(q[0],q[1])<1.12)continue;
     const points=[ringPoint(a,inner,tilt,node),ringPoint(a,outer,tilt,node),ringPoint(b,outer,tilt,node),ringPoint(b,inner,tilt,node)];
     const wall=[points[1],ringPoint(a,outer,tilt,node,-.065),ringPoint(b,outer,tilt,node,-.065),points[2]];
     const ridge=j%4===0;
     panels.push({depth:q[2],points,wall,ring,index:j,ridge,light:[ringPoint(a,inner+.025,tilt,node),ringPoint(b,inner+.025,tilt,node)],detail:[ringPoint((a+b)/2,inner+.04,tilt,node),ringPoint((a+b)/2,outer-.025,tilt,node)]});
    }
   }
   panels.sort((a,b)=>a.depth-b.depth);g.save();
   const face=(points,fill,stroke)=>{g.beginPath();points.forEach((q,i)=>i?g.lineTo(x+q[0]*radius,y-q[1]*radius):g.moveTo(x+q[0]*radius,y-q[1]*radius));g.closePath();g.fillStyle=fill;g.fill();g.strokeStyle=stroke;g.lineWidth=Math.max(.35,radius*.0013);g.stroke();};
   const track=(points,color,width)=>{g.beginPath();g.moveTo(x+points[0][0]*radius,y-points[0][1]*radius);g.lineTo(x+points[1][0]*radius,y-points[1][1]*radius);g.strokeStyle=color;g.lineWidth=width;g.stroke();};
   for(const p of panels){
    face(p.wall,'#546775','#9babb3');
    face(p.points,p.ridge?'#b7b4a2':p.index%2?'#758694':'#657886','#d8ccaa');
    track(p.light,'#f5d78a',Math.max(.6,radius*.003));
    if(radius>45)track(p.detail,p.ridge?'#e5dfc7':'#344f67',Math.max(.5,radius*.003));
   }
   g.restore();return;
  }
  const families=[['satellites',7,1.3,.35],['orbital',4,1.75,-.55]];
  if(!families.some(([type])=>(projects[type]||0)>0))return;
  const points=[],project=(angle,orbit,tilt)=>{
   const v=[Math.cos(angle)*orbit,Math.sin(angle)*Math.sin(tilt)*orbit,Math.sin(angle)*Math.cos(tilt)*orbit];
   return [0,1,2].map(k=>v.reduce((sum,value,j)=>sum+value*m[k*3+j],0));
  };
  const visible=q=>q[2]>=0||Math.hypot(q[0],q[1])>1.12;
  g.save();g.lineWidth=.6;
  for(const [type,max,orbit,tilt] of families){
   const fraction=projects[type]||0;if(fraction<=0)continue;
   // Fine orbital tracks communicate depth, without drawing across the back of the globe.
   if(radius>35){g.strokeStyle=stellar?'#eacb7130':'#94d7f02b';g.beginPath();let pen=false;
    for(let j=0;j<=96;j++){const q=project(j/96*Math.PI*2,orbit,tilt);if(!visible(q)){pen=false;continue;}const sx=x+q[0]*radius,sy=y-q[1]*radius;if(pen)g.lineTo(sx,sy);else g.moveTo(sx,sy);pen=true;}g.stroke();}
   const count=Math.ceil(max*fraction);
   for(let i=0;i<count;i++){
    const angle=i/max*Math.PI*2+clock*(type==='satellites'?.22:type==='orbital'?.1:.045)+(type==='dyson'?i%3*.25:0);
    const q=project(angle,orbit+(type==='dyson'?(i%3)*.12:0),tilt+(type==='dyson'?(i%3-1)*.55:0));
    if(visible(q))points.push({type,q,angle,size:Math.max(1.7,Math.min(type==='orbital'?13:9,radius*(type==='orbital'?.055:.035)))});
   }
  }
  points.sort((a,b)=>a.q[2]-b.q[2]);
  const polygon=(vertices,fill,stroke)=>{g.beginPath();vertices.forEach(([a,b],i)=>i?g.lineTo(a,b):g.moveTo(a,b));g.closePath();g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.stroke();}};
  for(const {type,q,angle,size} of points){
   g.save();g.translate(x+q[0]*radius,y-q[1]*radius);g.rotate(-angle*.6);g.scale(size,size);g.lineWidth=.09;
   if(type==='satellites'){
    // Small service bus, blue photovoltaic wings and an off-axis dish.
    g.strokeStyle='#d0e5ee';g.beginPath();g.moveTo(-2.5,0);g.lineTo(2.5,0);g.stroke();
    for(const side of [-1,1]){const left=side<0?-2.8:.8;polygon([[left,-.65],[left+2,-.65],[left+2,.65],[left,.65]],'#23588b','#83bfdf');
     g.strokeStyle='#639cc0';g.lineWidth=.04;for(let j=1;j<5;j++){g.beginPath();g.moveTo(left+j*.4,-.65);g.lineTo(left+j*.4,.65);g.stroke();}g.beginPath();g.moveTo(left,0);g.lineTo(left+2,0);g.stroke();}
    polygon([[-.55,-.7],[.3,-.7],[.6,-.35],[.6,.65],[-.55,.65]],'#cbd9e2','#f5fbff');
    polygon([[-.55,-.7],[.3,-.7],[.3,-.3],[-.55,-.3]],'#f0ce83');
    g.strokeStyle='#cde4ef';g.lineWidth=.1;g.beginPath();g.moveTo(0,-.6);g.lineTo(0,-1.3);g.stroke();
    g.beginPath();g.ellipse(0,-1.35,.5,.23,-.3,0,Math.PI*2);g.fillStyle='#e5f4f7';g.fill();
   }else if(type==='orbital'){
    // Industrial station: a silver torus, central dock and wide radiator banks.
    g.strokeStyle='#7697a7';g.lineWidth=.55;g.beginPath();g.ellipse(0,0,1.15,.72,0,0,Math.PI*2);g.stroke();
    g.strokeStyle='#e2f3ee';g.lineWidth=.12;g.beginPath();g.ellipse(0,-.09,1.15,.72,0,0,Math.PI*2);g.stroke();
    for(const side of [-1,1])for(let j=0;j<3;j++){const left=side<0?-3.3:1.5;const top=-1.05+j*.72;polygon([[left,top],[left+1.8,top],[left+1.8,top+.5],[left,top+.5]],'#356f7d','#9bd7cf');}
    g.strokeStyle='#dce9eb';g.lineWidth=.17;g.beginPath();g.moveTo(-1.6,0);g.lineTo(1.6,0);g.moveTo(0,-1.2);g.lineTo(0,1.2);g.stroke();
    polygon([[-.35,-1],[.35,-1],[.35,1],[-.35,1]],'#d7e5e9','#f6fcff');
    g.fillStyle='#8ff5db';g.beginPath();g.arc(0,0,.2,0,Math.PI*2);g.fill();
   }
   g.restore();
  }
  g.restore();
 }
 drawIncoming(g,body,bodies,x,y,radius,options={}){
  const m=viewMatrix(options.yaw||0,options.pitch||0),now=options.now??visualNow();
  for(const meteor of bodies.filter(b=>b.parent===body.id&&b.kind==='asteroid')){
   const relative=meteor.position.map((v,k)=>v-body.position[k]),distance=Math.hypot(...relative);if(distance<1e-15)continue;
   const ratio=distance*149597870.7/body.radius;if(ratio>80)continue;
   const physical=relative.map(v=>v/distance),normal=surfaceToWorld(body,worldToSurface(body,physical,options.time||0),this.rotationTime(body,options.time||0)),q=[0,1,2].map(k=>normal.reduce((s,v,j)=>s+v*m[k*3+j],0));
   if(q[2]<-.1)continue;
   const scale=Math.min(3.4,1+Math.log(Math.max(1,ratio))*.65),sx=x+q[0]*radius*scale,sy=y-q[1]*radius*scale;
   const size=Math.max(2,Math.min(8,2+Math.log1p(meteor.radius)*.8));
   drawMeteorHead(g,sx,sy,-q[0]||.25,q[1]||.7,size,now,this.reducedMotion);
  }
 }

 weatherTime(body,options={}){
  if(this.reducedMotion||options.bake||options.comparison)return 0;
  return (options.now??visualNow())/1000;
 }
 weatherFrame(body,now=visualNow()){
  if(!body||this.reducedMotion)return 0;
  return [1,3,4,6,7,8,14].includes(profile(body).type)?Math.floor(now/(this.available?66:150)):0;
 }
 draw(target,body,x,y,radius,options={}){
  if(radius<2)return false;
  if(!this.available)return this.drawFallback(target,body,x,y,radius,options);
  const started=visualNow(),activeEffects=!options.comparison&&this.hasActiveEffects(body.id);
  const gl=this.gl,p=profile(body),spinTime=this.rotationTime(body,options.time||0);
  const blastExtent=activeEffects?Math.max(1.65,...this.activeImpacts(body.id,options.now??visualNow()).map(effect=>1+effect.scale*9)):1.12;
  const extent=Math.max(p.type===4||p.type===7?2.55:1.12,blastExtent);
  const side=radius*2*extent,dpr=Math.min(options.pixelRatio??window.devicePixelRatio??1,2),resolution=Math.min(((options.cinematic||activeEffects)?[1536,1024,768]:[1024,640,384])[this.qualityLevel],Math.max(32,2**Math.ceil(Math.log2(side*dpr))));
  // Reuse the allocated drawing buffer across large and small bodies. Resizing it
  // for every moon repeatedly reallocates GPU storage in the same scene.
  if(this.canvas.width<resolution){this.canvas.width=this.canvas.height=resolution;}
  gl.viewport(0,0,resolution,resolution);gl.useProgram(this.program);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform1f(this.uniforms.uWeatherTime,this.weatherTime(body,options));
  const u=this.uniforms,map=options.bake||body.name==='Terra'||body.exoplanet_class==='gas'?null:this.surfaceMap(body);gl.uniform1f(u.uSurfaceReady,map?.ready?1:0);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,map?.ready?map.texture:this.texture);gl.uniform1i(u.uSurface,1);
  gl.uniform1f(u.uVolumeQuality,[1,.5,0][this.qualityLevel]);
  gl.uniform1f(u.uPixelSize,2*extent/(resolution*Math.max(1,options.zoom||1)));
  const pressure=body.environment?.dry_pressure_bar??(p.pressure??(body.name==='Terra'?1:body.name==='Vênus'?92:0)),air=body.environment?.model==='giant'||[3,4,7,8].includes(p.type)?1:1-Math.exp(-pressure/.05);
  gl.uniform1f(u.uSurfaceSeed,p.seed);gl.uniform1f(u.uSurfaceStyle,map&&!window.ORBITA_PLANET_ASSETS?.surfaces?.[surfaceAliases[body.name]||body.name]?-1:p.style);
  gl.uniform1f(u.uAir,air);gl.uniform1f(u.uZoom,options.zoom||1);gl.uniform2fv(u.uViewOffset,new Float32Array(options.center||[0,0]));gl.uniform1f(u.uExtent,extent);gl.uniform1f(u.uType,p.type);gl.uniform1f(u.uTilt,p.tilt*Math.PI/180);
  gl.uniform1f(u.uRotation,(spinTime/p.period*2*Math.PI)%(2*Math.PI));gl.uniform1f(u.uHasSun,options.light?1:0);gl.uniform1f(u.uDetail,radius>=16?1:0);gl.uniform1f(u.uEarthReady,this.earthReady?1:0);
  let water=0,ice=0,steam=0,heat=0;
  if(body.environment&&window.OrbitaLab){
   const m=window.OrbitaLab.analyse(body,{time:options.time||0,bodies:[]});
   if(m.supported&&!m.pending){const e=body.environment;
    water=surfaceFlood(body,m);ice=m.ice_coverage;steam=m.model==='giant'?0:Math.min(1,Math.max(0,m.pressure_bar-e.dry_pressure_bar)/5);heat=Math.min(1,Math.max(0,(e.temperature_k-900)/1800));
   }
  }
  const appearance=civilizationAppearance(body);
  for(const [key,value] of [['uBiosphere',appearance.vegetation],['uCities',appearance.cities],['uDust',appearance.dust],['uCivilDamage',appearance.damage]])gl.uniform1f(u[key],value);
  const sites=new Float32Array(32),heats=new Float32Array(8);
  for(const [i,crater] of (body.environment?.craters||[]).filter(c=>c.diameter_km>0).slice(-8).entries()){
   const point=worldToSurface(body,crater.normal,crater.time),r=Math.max(.002,Math.min(.5,crater.diameter_km/(2*body.radius)));
   sites.set([...point,r],i*4);heats[i]=craterHeat(body,crater,options.time||0);
  }
  gl.uniform4fv(u['uCraterSites[0]'],sites);gl.uniform1fv(u['uCraterHeat[0]'],heats);
  const active=options.comparison?null:this.activeImpacts(body.id,options.now??visualNow()).at(-1),age=active?impactAge(active,options.now??visualNow()):-IMPACT_LEAD;
  gl.uniform3fv(u.uBlastPoint,new Float32Array(active?.point||[1,0,0]));
  gl.uniform1f(u.uBlastAge,this.reducedMotion?3:age);gl.uniform1f(u.uBlastPower,active?active.power*(this.reducedMotion ? .25 : 1):0);
  const material=active?this.impactMaterial(body,active.point):'rock';
  gl.uniform1f(u.uBlastScale,active?.scale||.03);gl.uniform1f(u.uBlastMaterial,material==='gas'?2:material==='water'?1:material==='vacuum'?3:0);
  gl.uniform1f(u.uAtmosphericImpact,body.environment?.model==='giant'?1:0);
  for(const [key,value] of [['uLabWater',water],['uLabIce',ice],['uLabSteam',steam],['uLabHeat',heat]])gl.uniform1f(u[key],value);
  gl.uniform3fv(u.uLight,new Float32Array(options.light||[0,0,0]));
  const tint=p.tint||body.color;
  gl.uniform3fv(u.uTint,new Float32Array([1,3,5].map(i=>parseInt(tint.slice(i,i+2),16)/255)));
  gl.uniformMatrix3fv(u.uViewToWorld,false,new Float32Array(viewMatrix(options.yaw||0,options.pitch||0)));
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.texture);gl.uniform1i(u.uEarth,0);gl.drawArrays(gl.TRIANGLES,0,6);
  // WebGL's viewport starts at the bottom left; Canvas source rectangles at the top.
  target.drawImage(this.canvas,0,this.canvas.height-resolution,resolution,resolution,x-side/2,y-side/2,side,side);
  this.drawInfrastructure(target,body,x,y,radius,options);
  if(radius>=64||activeEffects)this.recordDrawCost(visualNow()-started);return true;
 }
}
PlanetRenderer.homeView=homeView;PlanetRenderer.GlobeControls=GlobeControls;PlanetRenderer.drawBackdrop=drawBackdrop;
PlanetRenderer.civilizationAppearance=civilizationAppearance;
PlanetRenderer.shockCloudSample=shockCloudSample;
PlanetRenderer.craterHeat=craterHeat;
PlanetRenderer.blendView=blendView;
PlanetRenderer.impactEnvelope=impactEnvelope;PlanetRenderer.impactAge=impactAge;PlanetRenderer.impactTiming=impactTiming;
PlanetRenderer.impactFront=impactFront;PlanetRenderer.drawMeteorHead=drawMeteorHead;PlanetRenderer.ejectaPosition=ejectaPosition;PlanetRenderer.impactBasis=impactBasis;PlanetRenderer.isVisiblePoint=isVisiblePoint;PlanetRenderer.IMPACT_DURATION=IMPACT_DURATION;
PlanetRenderer.drawMeteorHead=drawMeteorHead;
PlanetRenderer.surfaceToWorld=surfaceToWorld;PlanetRenderer.worldToSurface=worldToSurface;PlanetRenderer.surfaceCoordinates=surfaceCoordinates;PlanetRenderer.surfaceProjection=surfaceProjection;PlanetRenderer.pickSurface=pickSurface;
PlanetRenderer.materialShader='#define ORBITA_AUTHORING\n'+fragment.slice(0,fragment.indexOf(' // Environmental overlays'))+' return vec4(clamp(color*bump,0.,1.),1.);\n}\nvoid main(){gl_FragColor=planet(vec2(0.));}';
PlanetRenderer.vertexShader=vertex;PlanetRenderer.fragmentShader=fragment;PlanetRenderer.profile=profile;PlanetRenderer.viewMatrix=viewMatrix;
window.OrbitaPlanetRenderer=PlanetRenderer;
})();
