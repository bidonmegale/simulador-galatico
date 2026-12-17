/* Native WebGL spherical surfaces. Geography is local; other detail is procedural. */
(() => {
const vertex=`attribute vec2 aPosition; varying vec2 vPosition;
void main(){vPosition=aPosition;gl_Position=vec4(aPosition,0.0,1.0);}`;
const fragment=`precision highp float;
varying vec2 vPosition;
uniform float uExtent,uType,uRotation,uTilt,uHasSun,uDetail,uEarthReady;
uniform float uZoom,uAir,uVolumeQuality;uniform vec2 uViewOffset;
uniform float uLabWater,uLabIce,uLabSteam,uLabHeat,uFragmentHeat;
uniform float uMelt,uResurfaced,uLunarTemp;
uniform float uBiosphere,uCities,uDust,uCivilDamage;
uniform vec4 uAirFronts[8];
uniform vec2 uAirChanges[8];
uniform float uSurfaceSeed,uSurfaceStyle,uPixelSize,uWeatherTime;
uniform vec4 uImpactShape;
// World-space direction to the companion and fractional axial stretch.
uniform vec4 uTide;
uniform vec3 uTideStress; // strain, tremor phase, accumulated volcanic heat
uniform vec4 uFractureSites[4];uniform float uFractureHeat[4];
uniform vec3 uBlastTangent,uCraterDrift[8];uniform float uObliquity;
uniform vec4 uCraterSites[8];uniform float uCraterHeat[8];
uniform vec3 uBlastPoint;uniform float uGiantImpact,uBlastAge,uBlastPower,uAtmosphericImpact,uBlastScale,uBlastMaterial;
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
 // Average the open division across the pixel footprint at grazing angles.
 float feather=max(.007,pixelWidth*.5);
 float cassini=smoothstep(1.94-feather,1.94+feather,r)-smoothstep(2.035-feather,2.035+feather,r);
 // Attenuate bands smaller than a projected pixel, especially edge-on rings.
 vec3 frequency=vec3(70.,150.,270.);
 vec3 filter=exp(-.10*frequency*frequency*pixelWidth*pixelWidth);
 float bands=1.+dot(vec3(.055,.035,.018)*filter,sin(r*frequency));
 // Broad C/B/A material zones and the narrow Encke division.
 float zones=mix(.27,.88,smoothstep(1.49,1.55,r));
 zones+=.055*smoothstep(1.68,1.83,r);
 zones=mix(zones,.65,smoothstep(1.97,2.02,r));
 float encke=1.-.65*exp(-pow((r-2.21)/max(.006,pixelWidth),2.))*min(1.,.012/max(.012,pixelWidth));
 return inside*(1.-.98*cassini)*encke*clamp(zones*bands,0.,1.);
}
vec3 atmosphereColor(){
 if(uType==5.)return vec3(.72,.39,.22);
 if(uType==6.||uType==14.)return vec3(.95,.69,.27);
 if(uType==3.||uType==4.)return vec3(.80,.71,.52);
 if(uType==7.||uType==8.)return vec3(.43,.72,.82);
 return vec3(.20,.52,1.);
}
float region(vec2 coordinate,vec2 center,vec2 spread){
 vec2 d=coordinate-center;d.x=atan(sin(d.x),cos(d.x));return exp(-dot(d/spread,d/spread)*2.0);
}
// Mineral terraces and dust follow the distance to each connected chasma.
// Positions use the game's illustrative Mars map, in body-fixed radians.
float marsChasma(float x,float y,float center,float halfLength,float offset,float slope,float bend,float width){
 float t=(x-center)/halfLength;
 float path=offset+t*(slope+t*bend);
 float taper=1.-smoothstep(.28,1.,abs(t));
 return length(vec2(max(abs(t)-.92,0.)*halfLength,y-path))/(width*(.24+.76*taper));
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

// A volume-preserving spheroid compresses along the collision axis, rebounds,
// and relaxes. There is no subtraction of material from the surviving globe.
vec4 relaxedSurface(vec2 q,out float edge){
 vec3 axis=rotateX(rotateZ(uImpactShape.xyz,uRotation),uTilt);
 if(uTide.w>0.)axis=uTide.xyz;
 axis=vec3(dot(axis,uViewToWorld[0]),dot(axis,uViewToWorld[1]),dot(axis,uViewToWorld[2]));
 float axial=uTide.w>0.?1.+uTide.w:1.-uImpactShape.w,radial=inversesqrt(axial);
 vec3 origin=vec3(q,0.)/radial+axis*dot(vec3(q,0.),axis)*(1./axial-1./radial);
 vec3 ray=vec3(0.,0.,1.)/radial+axis*axis.z*(1./axial-1./radial);
 float a=dot(ray,ray),b=dot(origin,ray),c=dot(origin,origin)-1.;
 float discriminant=b*b-a*c;
 edge=1.-sqrt(max(0.,1.-discriminant/a));
 if(discriminant<0.)return vec4(0.,0.,1.,-99.);
 float z=(-b+sqrt(discriminant))/a;
 return vec4(normalize(origin+ray*z),z);
}
uniform vec4 uContactClimate; // pre-impact water, ice, vegetation and pre-impact weight
void applySurfaceClimate(inout vec3 color,inout float landMask,out float freeze,vec3 b,float detail,float type,float water,float ice,float vegetation){
 float terrain=fbm(b*5.2);
 if(water>.0001){float flood=1.0-smoothstep(water-.02,water+.04,terrain);flood=mix(flood,1.0,step(.9999,water));color=mix(color,vec3(.025,.18,.38),flood);landMask*=1.-flood;}
 freeze=0.;
 if(ice>.0001){freeze=type==1.0?(1.0-landMask)*min(1.0,ice/.69):1.0-smoothstep(ice-.03,ice+.04,terrain);color=mix(color,vec3(.79,.89,.94),freeze*.95);}
 // Ecosystem color changes use fixed geography, so recovery never moves continents.
 if(type!=3.0&&type!=4.0&&type!=6.0&&type!=7.0&&type!=8.0){
  float greenery=landMask*(1.-min(1.,ice))*smoothstep(.30,.65,fbm(b*14.));
  vec3 drySoil=vec3(.33,.25,.15)*(.7+.5*detail);
  if(type==1.0){greenery=max(greenery,landMask*smoothstep(.9,1.3,color.g/max(.01,color.r)));color=mix(color,drySoil,greenery*(1.-vegetation)*.85);}
  else color=mix(color,vec3(.10,.28,.10)*(.7+.6*detail),greenery*vegetation*.85);
 }
}
vec3 exposedImpactMaterial(vec3 p,float heat,vec4 site);
vec4 planet(vec2 q){
 float edge;vec4 hit=relaxedSurface(q,edge);
 vec3 n=hit.xyz,world=uViewToWorld*n,b=bodyNormal(world);
 if(uTide.w>0.){
  // Sample the raised fluid layer separately so coastlines and dry terrain
  // retain the underlying solid figure. The displacement peaks at the near pole.
  vec2 pull=vec2(dot(uTide.xyz,uViewToWorld[0]),dot(uTide.xyz,uViewToWorld[1]));
  float facing=max(0.,dot(world,uTide.xyz));
  if(hit.w< -90.)facing=max(0.,dot(normalize(q),pull));
  float fluidEdge;
  vec4 fluid=relaxedSurface(q-pull*(.075*uTideStress.x*facing*facing),fluidEdge);
  vec3 fluidBody=bodyNormal(uViewToWorld*fluid.xyz);
  vec2 fluidUV=vec2(atan(fluidBody.y,fluidBody.x)/(2.*PI)+.5,asin(clamp(fluidBody.z,-1.,1.))/PI+.5);
  vec3 geo=texture2D(uEarth,fluidUV).rgb;
  bool ocean=(uType==1.&&uEarthReady>.5&&geo.b>geo.g*1.18)||(uLabWater>.0001&&fbm(fluidBody*5.2)<uLabWater);
  if(ocean&&fluid.w> -90.){hit=fluid;n=hit.xyz;world=uViewToWorld*n;b=fluidBody;edge=fluidEdge;}
  else if(hit.w< -90.&&uAir>0.)edge=min(0.,fluidEdge);
  // Tangential movement in material coordinates keeps the center of mass fixed.
  b=normalize(b+.003*uTideStress.x*sin(18.*b.yzx+uTideStress.y));
 }
 #ifdef ORBITA_AUTHORING
 float bakeLat=vPosition.y*PI*.5,bakeLon=vPosition.x*PI;b=vec3(cos(bakeLon)*cos(bakeLat),sin(bakeLon)*cos(bakeLat),sin(bakeLat));world=b;n=vec3(0.,0.,1.);
 #endif

 // Outside the disk, use the adjacent limb coordinate for the atmospheric halo.
 vec3 airPoint=hit.w< -90.?bodyNormal(uViewToWorld*vec3(normalize(q),0.)):b;
 vec2 localAir=vec2(uDust,uLabSteam);
 for(int i=0;i<8;i++){
  vec2 change=uAirChanges[i];
  if(change.x==0.&&change.y==0.)break;
  vec4 front=uAirFronts[i];
  float angle=acos(clamp(dot(airPoint,front.xyz),-1.,1.));
  float arrived=smoothstep(0.,2.5,front.w-angle*3.);
  localAir-=change*(1.-arrived);
 }
 localAir=clamp(localAir,0.,1.);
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
 if(hit.w< -90.){
  if(uAir>0.||localAir.x>0.){
   float altitude=-edge;
   // Two optical scales, softly fading before the allocated sprite boundary.
   float atmosphere=(.38*exp(-altitude*85.)+.12*exp(-altitude*24.))*(1.-smoothstep(.075,.115,altitude));
   vec3 air=mix(atmosphereColor(),vec3(.65,.48,.28),localAir.x);
   return vec4(air,atmosphere*max(uAir,localAir.x));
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
  // A meandering midlatitude front on the sphere, broken into weather systems.
  float frontLat=.50+.22*(cloudFlow.x*cloudFlow.x-cloudFlow.y*cloudFlow.y)+.17*cloudFlow.y+.13*curl.z;
  float across=(abs(cloudFlow.z)-frontLat)/(.062+.028*systems);
  float frontal=exp(-across*across)*smoothstep(.29,.58,cloudBase+systems*.17);
  float threads=.5+.5*sin(across*11.+curl.x*6.+wisps*3.);
  float cloud=pow(smoothstep(.54,.74,cloudBase+(wisps-.5)*.12),1.35)*systems*.72;
  cloud+=frontal*(.44+.30*threads+.23*wisps)*(1.-.22*land);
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
  float stormLon=atan(sin(longitude+1.),cos(longitude+1.));
  float stormLat=latitude+.37;
  if(uType==3.&&uSurfaceStyle> -1.5){
   // Backtrace the jets around the fixed oval. A train of smaller eddies
   // folds the same cloud texture into a wake on its downstream side.
   vec2 oval=vec2(stormLon/.32,stormLat/.17);
   weatherLat-=stormLat*1.45*exp(-dot(oval,oval)*.64);
   for(int i=0;i<3;i++){
    float k=float(i),scale=1.-.16*k;
    vec2 d=vec2(stormLon-.34-k*.21,stormLat-.034*cos(k*3.1));
    vec2 local=d/(vec2(.14,.093)*scale);
    float twist=(2.7+.22*sin(uWeatherTime*.4+k))*cos(k*3.1)*exp(-dot(local,local)*.64);
    vec2 rotated=vec2(cos(twist)*d.x-sin(twist)*d.y,sin(twist)*d.x+cos(twist)*d.y);
    weatherLon+=rotated.x-d.x;weatherLat+=rotated.y-d.y;
   }
  }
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
   float dx=stormLon/.25,dy=stormLat/.105;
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
  vec3 craters=craterMaterial(stonePoint,uSurfaceSeed);color+=vec3(craters.x*.40+stoneGrain(b));
  float ridges=pow(1.-abs(fbm(b*38.)*2.-1.),9.);
  color=mix(color,vec3(.79,.48,.30),ridges*.16);
  float dust=fbm(b*8.+vec3(2.,1.,4.));color=mix(color,vec3(.72,.42,.27),smoothstep(.45,.72,dust)*.24);
  float x=longitude-.55;
  float y=latitude+.16+.028*sin(x*7.)+.018*sin(x*17.)+.037*(detail-.5);
  float canyon=marsChasma(x,y,-.01,.68,0.,.024,.009,.044);
  canyon=min(canyon,marsChasma(x,y,-.23,.37,.047,-.069,.018,.026));
  canyon=min(canyon,marsChasma(x,y,.30,.33,-.043,-.044,-.036,.032));
  canyon=min(canyon,marsChasma(x,y,-.47,.24,-.031,.062,-.032,.018));
  canyon=min(canyon,marsChasma(x,y,.50,.21,.040,.069,.015,.019));
  float rim=exp(-pow((canyon-1.18)/.52,2.));
  float floorMask=1.-smoothstep(.42,1.07,canyon);
  vec3 ochre=vec3(.83,.52,.32)*(.86+.29*detail);
  color=mix(color,ochre,rim*(.52+.24*dust));
  vec3 floorRock=mix(vec3(.39,.21,.17),vec3(.67,.39,.24),smoothstep(.38,.64,dust));
  color=mix(color,floorRock*(.80+.36*detail),floorMask*.86);
  float ledges=exp(-pow((canyon-.81)/.13,2.))*smoothstep(.28,.66,detail);
  color=mix(color,ochre,ledges*.56);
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
 float thermalSpread=1.;
 if(uGiantImpact>1.5){
  thermalSpread=1.-uContactClimate.w;
 }else if((uGiantImpact>.5&&uBlastPower>0.)||uContactClimate.w>0.){
  float distance=acos(clamp(dot(b,normalize(uBlastPoint)),-1.,1.));
  float arrivalDistance=distance*(1.-.65*uObliquity*dot(b,uBlastTangent));
  thermalSpread=smoothstep(0.,1.8,uBlastAge-arrivalDistance*2.2);
 }
 // Environmental overlays remain dynamic after the cached albedo.
 // Surface finishes use body coordinates and the existing terrain samples.
 if(uType==16.){
  vec3 cell=stonePoint*23.,index=floor(cell);
  vec3 grain=hash3(index);
  float radius=.10+.12*grain.y;
  float distance=length(fract(cell)-(.3+.4*grain))-radius;
  float rim=1.-smoothstep(.018,.058,abs(distance));
  float cluster=smoothstep(.48,.62,macro)*smoothstep(.19,.47,grain.z);
  color+=vec3(.15,.14,.12)*rim*cluster;
  vec3 center=normalize(vec3(.40,.89,.20));
  float r=length(b-center);
  if(r<.32){
   vec3 tangent=normalize(vec3(-center.y,center.x,0.));
   float azimuth=atan(dot(b,cross(center,tangent)),dot(b,tangent)+.000001);
   float direction=azimuth+sin(azimuth*3.)*.10+sin(azimuth*5.)*.034;
   float ray=pow(.5+.5*cos(direction*9.+detail*1.4),16.);
   float reach=.17+.11*sin(azimuth*4.+.6);
   float breaks=smoothstep(.34,.57,detail+.15*sin(83.*r+azimuth*3.));
   float ejecta=smoothstep(.050,.080,r)*(1.-smoothstep(reach,reach+.045,r))*ray*breaks;
   float lip=(1.-smoothstep(.004,.016,abs(r-.061)))*(.42+.55*detail);
   color+=vec3(.24,.22,.19)*(lip+ejecta*.90);
  }
 }else if(uType==10.){
  float outcrop=smoothstep(.44,.57,macro+.12*(detail-.5));
  vec3 deposit=mix(uTint,vec3(.77,.52,.37),smoothstep(.015,.11,uTint.r-uTint.b)*.54);
  float albedo=dot(color,vec3(.30,.58,.12));
  color=mix(color,deposit*(.35+.91*albedo),outcrop*.55);
  float warm=smoothstep(.015,.11,uTint.r-uTint.b);
  float contact=4.*outcrop*(1.-outcrop)*smoothstep(.42,.63,detail);
  color+=vec3(.09,.075,.064)*contact*warm*(noise(stonePoint*185.)-.5);
  float basin=length(b-normalize(vec3(.51,.82,.26)));
  float lip=1.-smoothstep(.004,.017,abs(basin-.082+.007*(detail-.5)));
  float arc=smoothstep(-.15,.75,(b.z-.258)*11.+.23*sin(b.y*45.));
  color=mix(color,vec3(.84,.72,.94),(1.-warm)*lip*arc*.64);
 }else if(uType==6.){
  vec3 air=weatherCoordinate(b);
  float shear=air.z*21.+air.x*4.+3.*air.y*air.x+1.7*sin(air.y*6.);
  float streak=smoothstep(.34,.94,sin(shear))*smoothstep(-.28,.62,air.x+.35*air.y);
  color=mix(color,vec3(.84,.67,.42),streak*.27*uAir);
  float arc=air.z+.19+.17*sin(air.y*4.)+.09*air.x+.032*(detail-.5);
  float fork=.095*smoothstep(-.45,.18,air.x);
  float wisps=1.-smoothstep(.009,.040,min(abs(arc),abs(arc-fork)));
  float span=1.-smoothstep(.24,.62,abs(air.x+.11));
  color=mix(color,vec3(.99,.90,.70),wisps*span*(.18+.23*detail)*uAir);
 }else if(uType==1.){
  specular*=.44;
  vec3 flow=weatherCoordinate(b);
  float openings=smoothstep(.59,.93,sin(atan(flow.y,flow.x)*9.+flow.z*3.+detail*2.));
  float front=smoothstep(.26,.48,-flow.z)*(1.-smoothstep(.73,.85,-flow.z));
  vec3 sea=uEarthReady>.5?texture2D(uEarth,uv).rgb:vec3(.025,.16,.36);
  color=mix(color,sea,openings*front*(1.-landMask)*.83);
 }else if(uType==5.){
  float x=longitude-.55;
  float y=latitude+.16+.028*sin(x*7.)+.018*sin(x*17.)+.037*(detail-.5);
  float forks=min(marsChasma(x,y,.08,.18,.085,.068,.022,.012),
                  marsChasma(x,y,-.40,.15,-.09,-.065,.018,.011));
  color=mix(color,vec3(.81,.49,.31),(1.-smoothstep(.64,1.9,forks))*.65);
  float ledge=1.-smoothstep(.30,1.35,abs(forks-1.4));
  float patches=smoothstep(.45,.63,detail+.09*sin(x*22.));
  color=mix(color,vec3(.88,.61,.38),ledge*patches*.51);
 }else if(uType==3.&&uSurfaceStyle> -1.5){
  float dx=atan(sin(longitude-1.35),cos(longitude-1.35))/.24;
  float dy=(latitude-.39)/.093;
  float oval=length(vec2(dx,dy));
  float bend=1.12*exp(-.74*dx*dx);
  float ribbon=1.-smoothstep(.07,.42,abs(dy-.45-bend-.08*sin(dx*3.)));
  color=mix(color,vec3(.98,.86,.69),ribbon*exp(-.35*(dx-1.)*(dx-1.))*.65);
  float thread=.5+.5*cos(oval*16.+2.*detail);
  float edge=(1.-smoothstep(1.,1.65,oval))*thread;
  color=mix(color,vec3(.94,.83,.67),edge*.66);
  vec3 cloud=mix(vec3(.69,.43,.30),vec3(.87,.67,.48),.34+.4*thread+.17*detail);
  color=mix(color,cloud,(1.-smoothstep(.64,.99,oval))*.92);
 }else if(uType==3.&&uExtent<3.){
  vec3 flow=weatherCoordinate(b);
  float wave=flow.z+.067*sin(flow.y*6.+flow.x*2.);
  wave+=.085*sin(flow.x*8.+flow.y*4.)*exp(-4.*(flow.y-.74)*(flow.y-.74));
  float belt=1.-smoothstep(.04,.14,abs(wave-.42));
  float strands=.5+.5*sin(wave*117.+flow.x*4.);
  color=mix(color,mix(uTint,vec3(1.),.33),belt*(.32+.29*strands));
 }else if(uType==4.){
  float zone=1.-smoothstep(.07,.19,abs(abs(b.z)-.31));
  color=mix(color,vec3(.91,.83,.66),zone*.60);
 }else if(uType==8.){
  vec3 flow=weatherCoordinate(b);
  float axis=atan(sin(atan(flow.y,flow.x)-1.48),cos(atan(flow.y,flow.x)-1.48))/.37;
  color+=vec3(-.040,-.014,.081)*(.78+.21*sin(flow.z*22.+macro));
  float across=(flow.z+.30+.024*sin(axis*2.)+.012*(detail-.5))/.033;
  float spread=smoothstep(-.25,.82,axis);
  float upperAxis=across-.85*spread;
  float upper=axis*axis+upperAxis*upperAxis;
  float lowerAxis=across+1.05*spread;
  float lower=1.52*axis*axis+lowerAxis*lowerAxis;
  float cloud=1.-smoothstep(.12,1.15,min(upper,lower));
  color=mix(color,vec3(.82,.90,.96),cloud*(.42+.44*detail));
 }
 vec3 currentClimate=vec3(uLabWater,uLabIce,uBiosphere);
 vec3 priorClimate=uContactClimate.w>0.?uContactClimate.xyz:vec3(currentClimate.xy,uType==1.?1.:uBiosphere);
 vec3 climate=mix(priorClimate,currentClimate,thermalSpread);
 float freeze;
 applySurfaceClimate(color,landMask,freeze,b,detail,uType,climate.x,climate.y,climate.z);
 if(localAir.y>.001)color=mix(color,vec3(.83,.85,.88),smoothstep(.3,.7,fbm(b*8.0))*localAir.y*.8);
 float craterGlow=0.0,citySurvival=1.0;
 for(int i=0;i<8;i++){
  vec4 site=uCraterSites[i];
  if(site.w>0.0&&dot(b,site.xyz)>cos(min(3.14,site.w*5.))){
   float angle=acos(clamp(dot(b,site.xyz),-1.0,1.0)),d=angle/site.w;
   citySurvival*=1.-uCivilDamage*(1.-smoothstep(.8,2.8,d));
   // Suppress the new scar during the slow-motion approach, then excavate it.
   float newest=step(.99999,dot(site.xyz,normalize(uBlastPoint)))*step(.001,uBlastPower);
   float opening=.7*min(d,1.);
   float excavation=mix(1.0,smoothstep(opening,opening+.32,uBlastAge),newest);
   float rough=.94+.10*noise(b*230.0),basin=1.0-smoothstep(.72,1.02,d*rough);
   vec3 axis=normalize(cross(site.xyz,abs(site.xyz.z)<.9?vec3(0.,0.,1.):vec3(0.,1.,0.)));
   vec3 across=cross(site.xyz,axis);float azimuth=atan(dot(b,axis),dot(b,across));
   float rays=pow(.5+.5*sin(azimuth*37.0+noise(b*110.0)*5.0),12.0);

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
   float deposition=dot(b-site.xyz,uCraterDrift[i])/max(.001,sin(angle));
   float rayReach=max(.35,1.+deposition*.9);
   float ejecta=smoothstep(.8,1.03,d)*exp(-max(0.,d-1.)/rayReach)*(1.-smoothstep(3.,5.,d));
   // Near-rim ejecta settle first. Oblique deposits travel farther downrange.
   float returnAge=.9+max(0.,d-1.)/rayReach;
   float settled=mix(1.,smoothstep(returnAge,returnAge+.8,uBlastAge),newest);
   color=mix(color,vec3(.47,.40,.32),ejecta*(.12+rays*.42)*scar*settled);
   float fracture=pow(1.0-abs(sin(azimuth*17.0+noise(b*140.0)*4.0)),8.0);
   float melt=(basin*.32+fracture*(1.0-smoothstep(.35,.85,d))*.5);
   // Resolve a local patch in crater radii, fixed to the recorded contact.
   // Foreshortening compresses surface features as the contact turns toward the limb.
   float pixelsPerRadius=sin(site.w)*max(n.z,0.)/max(.000001,uPixelSize);
   if(d<2.8&&scar>0.&&pixelsPerRadius>6.){
    vec2 local=vec2(dot(b,axis),dot(b,across))/sin(site.w);
    vec3 seed=site.xyz*23.;
    float detailMask=smoothstep(6.,20.,pixelsPerRadius)*scar;
    float fineMask=smoothstep(20.,52.,pixelsPerRadius);
    float grain=mix(.5,noise(vec3(local*14.,0.)+seed),fineMask);
    float brokenRim=1.-smoothstep(.018,.07,abs(d-1.+(grain-.5)*.12));
    float patches=smoothstep(.45,.73,noise(vec3(local*5.,0.)+seed));
    float blanket=ejecta*patches*(1.-smoothstep(2.,2.8,d))*settled;
    color=mix(color,vec3(.57,.50,.41),detailMask*(brokenRim*fineMask*.60+blanket*.36));
    // Isolated angular clasts in the discontinuous ejecta blanket.
    vec2 grid=local*8.;
    vec3 clast=hash3(vec3(floor(grid),0.)+seed);
    vec2 delta=abs(fract(grid)-(.25+.50*clast.xy));
    float block=1.-smoothstep(.09,.24,max(delta.x,delta.y*.72)+.3*min(delta.x,delta.y));
    color=mix(color,vec3(.66,.59,.50),detailMask*fineMask*blanket*block*smoothstep(.18,.6,clast.z));
    // Sinuous melt ribbons retain a mineral trace as the stored heat decays.
    float stream=abs(sin(azimuth*6.+1.8*sin(d*5.)+(grain-.5)*.65));
    float channel=(1.-smoothstep(.10,.42,stream))*smoothstep(.10,.29,d)*(1.-smoothstep(.77,1.,d));
    color=mix(color,vec3(.25,.21,.18),detailMask*fineMask*channel*.8);
    melt+=channel*detailMask*fineMask*.95;
   }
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
   if(uGiantImpact<.5&&age<4.5){
    float opening=smoothstep(0.,1.,age),collapse=smoothstep(1.,3.6,age);
    float cavityRadius=source*2.8*opening*(1.-collapse);
    float width=max(.001,source*.22);
    float waterMask=(1.-landMask)*min(1.,uBlastPower);
    float cavity=(1.-smoothstep(0.,max(.001,cavityRadius),angle))*opening*(1.-collapse);
    color=mix(color,vec3(.035,.32,.49),cavity*waterMask*.85);
    float foam=exp(-pow((angle-cavityRadius)/width,2.))*opening*(1.-collapse);
    float upwelling=exp(-pow(angle/max(.001,source*.65),2.))*collapse*(1.-smoothstep(3.4,4.5,age));
    color=mix(color,vec3(.77,.94,.96),waterMask*(foam*.7+upwelling*.75));
   }
   if(uGiantImpact>.5){
    float spray=fbm(b*21.),shore=angle+source*(spray-.5)*.55;
    float crest=exp(-pow((shore-travel)/max(.012,source*.28),2.));
    color=mix(color,vec3(.80,.89,.91),crest*spray*envelope*(1.-landMask)*.72);
   }else{
    float wave=sin((angle-travel)*240.0)*exp(-abs(angle-travel)/max(.006,source*.65));
    color+=vec3(.22,.32,.35)*wave*exp(-age*.32)*.3;
    color=mix(color,vec3(.85,.91,.92),front*exp(-age*.45)*.5);
   }
  }
  if(material>1.5&&material<2.5&&uGiantImpact<.5&&age<14.&&angle<source*6.){
   // Upper haze clears first. A delayed pulse exposes a narrower, deeper deck.
   float radius=angle/source;
   float upper=smoothstep(0.,1.2,age)*(1.-smoothstep(5.,12.,age));
   float deep=smoothstep(1.2,3.8,age)*(1.-smoothstep(6.,14.,age));
   float haze=upper*(1.-smoothstep(0.,5.*upper+.01,radius));
   float deck=deep*(1.-smoothstep(0.,2.8*deep+.01,radius));
   float bands=fbm(weatherCoordinate(b)*65.+vec3(0.,0.,age*.12));
   color=mix(color,color*vec3(1.13,.93,.81),haze);
   color=mix(color,mix(color,vec3(.70,.43,.28),.72)+vec3(.18*(bands-.5)),deck*min(1.,uBlastPower));
  }
  float flash=exp(-pow(angle/max(.01,source*2.5),2.0))*exp(-age*9.0);
  if(uGiantImpact>.5){
   float advance=1.-exp(-age*2.5);
   vec3 axis=normalize(uBlastPoint+uBlastTangent*(source*uObliquity*advance*.65));
   float distance=acos(clamp(dot(b,axis),-1.,1.))/source;
   float rim=.88*sqrt(advance);
   float contactBand=exp(-pow((distance-rim)/(.12+.19*advance),2.));
   float pools=.42+.85*noise(b*49.);
   flash=contactBand*pools*smoothstep(0.,.09,age)*exp(-age*1.4);
  }
  color+=vec3(1.8,1.25,.6)*flash*uBlastPower;
 }
 // Illustrative coastal shallows, using the same geographic mask as the land.
 // Keep flood/ice/steam and impact materials authoritative over this finish.
 if(uType==1.&&uEarthReady>.5&&uLabWater<.0001&&uLabIce<.01&&localAir.y<.01&&localAir.x<.01&&(uBlastPower<=0.||uBlastAge<0.)){
  vec2 coastStep=vec2(.0025,.0035);
  vec3 east=texture2D(uEarth,uv+vec2(coastStep.x,0.)).rgb;
  vec3 west=texture2D(uEarth,uv-vec2(coastStep.x,0.)).rgb;
  vec3 north=texture2D(uEarth,vec2(uv.x,clamp(uv.y+coastStep.y,0.,1.))).rgb;
  vec3 south=texture2D(uEarth,vec2(uv.x,clamp(uv.y-coastStep.y,0.,1.))).rgb;
  float coast=max(max(step(east.b,east.g*1.18),step(west.b,west.g*1.18)),max(step(north.b,north.g*1.18),step(south.b,south.g*1.18)));
  float openWater=(1.-landMask)*(1.-smoothstep(.12,.32,color.r))*smoothstep(.06,.18,color.b-color.r);
  float shoals=coast*(.55+.45*fbm(b*65.))*(1.-smoothstep(.9,1.3,abs(latitude)));
  color=mix(color,vec3(.035,.31,.46),shoals*openWater*.65);
  float ripples=noise(b*180.+vec3(uWeatherTime*.04,0.,0.))-.5;
  color+=vec3(.008,.018,.024)*ripples*openWater*(1.-smoothstep(.002,.008,uPixelSize));
 }
 float daylight=max(0.0,dot(world,uLight));
 // User preference: fully visible worlds, without a solar terminator or cast shadows.
 // Preserve material detail; autonomous visual polish must not restore dark sides.
 color=color*bump+vec3(specular)*uHasSun;
 float night=mix(1.,1.-smoothstep(-.15,.18,dot(world,uLight)),uHasSun);
 float settlements=smoothstep(.50,.70,fbm(b*17.))*smoothstep(.76,.94,noise(b*230.));
 float cityLand=(uType==3.0||uType==4.0||uType==6.0||uType==7.0||uType==8.0)?1.:landMask;
 color+=vec3(1.,.67,.28)*settlements*uCities*night*cityLand*citySurvival*2.8;
 float haze=localAir.x*(.65+.25*fbm(b*9.));
 // Keep suspended dust above water from replacing the ocean with rock color.
 vec3 dustySurface=mix(vec3(.24,.43,.57),vec3(.43,.35,.25),landMask);
 color=mix(color,dustySurface,haze*.72);
 for(int i=0;i<4;i++){
  vec4 scar=uFractureSites[i];if(scar.w<=0.)continue;
  float distance=acos(clamp(dot(b,scar.xyz),-1.,1.));
  float meltArea=(1.-smoothstep(scar.w*.55,scar.w*1.25,distance+(noise(b*29.)-.5)*.055));
  // The melt spreads from contact; old saves keep only the cooled material.
  float live=uGiantImpact>.5&&uGiantImpact<1.5&&uBlastPower>0.&&dot(scar.xyz,normalize(uBlastPoint))>.9999?1.:0.;
  float arrival=mix(1.,smoothstep(0.,.8,uBlastAge-distance*1.4),live);
  meltArea*=arrival;
  color=mix(color,exposedImpactMaterial(b,uFractureHeat[i],scar),meltArea*(.25+.75*uFractureHeat[i])*landMask);
  vec3 tangent=normalize(cross(scar.xyz,abs(scar.z)<.9?vec3(0.,0.,1.):vec3(0.,1.,0.)));
  float angle=atan(dot(b,tangent),dot(b,cross(scar.xyz,tangent)));
  float vein=abs(sin(angle*11.+sin(distance*27.)*.25+noise(b*31.)*.65));
  float cracks=(1.-smoothstep(.015,.05,vein))*smoothstep(scar.w*.7,scar.w,distance)*(1.-smoothstep(scar.w,scar.w*2.3,distance));
  color=mix(color,vec3(1.,.55,.15),cracks*uFractureHeat[i]*.9*arrival);
 }
 // Thermal material replaces the surface gradually; it is not a red tint.
 // All directions emit equally. Cooling exposes solid islands and then seams.
 if(uResurfaced>0.){
  float melt=uMelt*thermalSpread;
  float drift=uWeatherTime*.012*melt;
  vec3 flow=b*9.+vec3(sin(drift),cos(drift*.7),sin(drift*.4))*.18;
  float cells=fbm(flow+(fbm(b*5.)-.5)*1.7);
  float veins=1.-smoothstep(.012,.045,abs(noise(flow*1.7)-.5));
  float pools=smoothstep(1.-melt-.12,1.-melt+.12,cells);
  float liquid=clamp(pools+veins*smoothstep(.02,.4,melt)*.7,0.,1.);
  vec3 basalt=mix(vec3(.25,.27,.29),vec3(.48,.43,.37),cells);
  basalt+=(noise(b*170.)-.5)*.055;
  vec3 lava=mix(vec3(.72,.065,.008),vec3(1.,.62,.12),smoothstep(.25,.75,cells)*(.65+.35*melt));
  lava=mix(lava,vec3(1.,.88,.43),veins*melt*.4);
  vec3 surface=mix(basalt,lava,liquid);
  float renewal=uResurfaced*thermalSpread;
  // After solidification water may flood the new basaltic crust again.
  renewal*=mix(1.-clamp(uLabWater,0.,1.),1.,smoothstep(.01,.15,uMelt));
  if(uLunarTemp>0.){
   vec3 crust=mix(vec3(.48,.43,.38),color,.55);
   float field=fbm(stonePoint*8.);
   float seam=abs(noise(stonePoint*14.+field)-.5);
   vec3 ember=mix(vec3(.68,.045,.012),vec3(1.,.42,.055),smoothstep(1250.,1750.,uLunarTemp));
   ember=mix(ember,vec3(1.,.94,.67),smoothstep(1750.,2160.,uLunarTemp));
   float warmth=smoothstep(750.,2200.,uLunarTemp);
   float cracks=1.-smoothstep(.002,.006+.075*warmth,seam);
   float lakes=smoothstep(.78-.29*warmth,.83-.29*warmth,field);
   surface=mix(crust,ember,warmth*max(cracks,lakes));
  }
  color=mix(color,surface,renewal);
 }
 color+=vec3(1.0,.22,.025)*(uLabHeat*.16*thermalSpread*(1.-uResurfaced)+craterGlow*.8*(1.-uMelt));
 if(uFragmentHeat>0.){
  vec3 flow=stonePoint*21.;float crust=fbm(flow);
  float veins=1.-smoothstep(.008,.036,abs(noise(flow*1.8+(crust-.5)*2.)-.5));
  float pools=smoothstep(.53,.72,crust)*uFragmentHeat;
  // Hot fragments carry a broken mineral crust with narrow incandescent
  // seams; mixing preserves color instead of clipping whole patches to white.
  vec3 mineral=mix(vec3(.35,.38,.40),vec3(.67,.59,.48),smoothstep(.23,.8,crust));
  mineral+=(noise(flow*6.)-.5)*.055;
  color=mix(color,mineral,uFragmentHeat*.66);
  vec3 molten=mix(vec3(1.,.24,.025),vec3(1.,.76,.26),veins*.65);
  color=mix(color,molten,clamp((veins*.83+pools*.60)*uFragmentHeat,0.,.94));
 }
 if(uTideStress.x>0.&&landMask>0.&&uType!=3.&&uType!=4.&&uType!=7.&&uType!=8.){
  float strain=sqrt(uTideStress.x);
  vec3 crust=stonePoint*7.;
  float province=noise(crust*.56);
  float fault=abs(noise(crust)+.19*noise(crust*2.8)-.58);
  float seam=1.-smoothstep(.006,.014+.032*strain,fault);
  float broken=landMask*seam*smoothstep(.68-.46*strain,.76-.46*strain,province);
  color+=vec3(.27,.17,.09)*broken*strain;
  // Ice-shell fractures can open without exposing silicate lava.
  if(uType!=12.&&uType!=13.&&uType!=14.&&uType!=15.){
   float heat=sqrt(uTideStress.z);
   float vents=smoothstep(.77-.40*heat,.84-.40*heat,province);
   float flow=1.-smoothstep(.010,.025+.085*heat,fault);
   float pools=smoothstep(.68,.86,noise(crust*1.6))*smoothstep(.35,.85,heat);
   float molten=landMask*(1.-freeze)*vents*max(flow,pools)*heat;
   vec3 lava=mix(vec3(.96,.21,.035),vec3(1.,.76,.25),seam*heat);
   color=mix(color,lava,molten);
   color+=vec3(.22,.045,.008)*molten;
  }
 }
 // Additive limb scattering preserves every hemisphere's material brightness.
 color+=atmosphereColor()*pow(1.-n.z,4.)*.18*uAir;
 if(uType==1.0){float fresnel=pow(1.0-n.z,3.0);color+=vec3(.08,.27,.65)*fresnel*(.15+daylight)*uHasSun;}
 float coverage=smoothstep(-uPixelSize,uPixelSize,edge);
 return vec4(clamp(color,0.0,1.0),coverage);
}
vec3 surfaceWorld(vec3 p){return rotateX(rotateZ(p,uRotation),uTilt);}
vec3 toView(vec3 p){return vec3(dot(p,uViewToWorld[0]),dot(p,uViewToWorld[1]),dot(p,uViewToWorld[2]));}
uniform float uEjectaGravity;
// Local coordinates are measured in crater radii. Advection and toroidal roll
// make the cap boil rather than merely scaling a static noise cloud.
float plumeDensity(vec3 local,float age,float scale,float material){
 vec3 p=local/max(.001,scale);
 float h=p.z,r=length(p.xy),azimuth=atan(p.y,p.x);
 float birth=smoothstep(0.,.10,age),death=1.-smoothstep(9.,18.,age);
 if(h<-.15||death<=0.)return 0.;
 float water=1.-step(.5,abs(material-1.)),gas=1.-step(.5,abs(material-2.));
 if(material>2.5){
  // A range of launch speeds at similar angles produces a hollow dust sheet.
  // At a given radius gravity lowers the sheet by g*t²/2. Slow grains land first.
  float flight=max(.035,age-.16*(1.-exp(-age*3.)));
  float run=max(0.,r-.45*(1.-exp(-age*3.))),speed=run/flight;
  vec2 bearing=p.xy/max(.001,r);
  float ribs=noise(vec3(bearing*6.,1.7))+.32*noise(vec3(bearing*19.,4.));
  float altitude=run*(.8+.48*ribs)-1.3*uEjectaGravity*flight*flight;
  float thickness=.12+run*.14;
  float sheet=exp(-pow((h-altitude)/thickness,2.));
  float envelope=smoothstep(.05,.75,speed)*(1.-smoothstep(2.5+ribs,4.+2.*ribs,speed));
  float grains=noise(vec3(bearing*15.,speed*2.8));
  float streamers=smoothstep(.39,.92,ribs)*smoothstep(.19,.78,grains);
  float dust=sheet*envelope*(.055+1.4*streamers)/(1.+.55*flight*flight);
  float vapor=exp(-length(p)/(.32+age*1.6))*exp(-age*4.);
  return (dust+vapor)*birth*death*smoothstep(-.10,.12,h);
 }
 float rise=(1.-exp(-age*.52))*5.2-.7*smoothstep(8.,18.,age);
 float spread=.65+sqrt(min(age,10.))*.8+max(0.,age-5.)*.13;
 float capHeight=mix(.65,.85,gas)*spread;
 // A rolling vortex feeds the rim; shear and buoyancy break it into lobes.
 vec3 flow=p;
 float roll=atan(h-rise,r-spread*.65);
 flow.xy*=1.+.12*sin(roll-age*.9);
 flow.z+=.35*cos(roll-age*.9);
 flow.xy-=vec2(.08,-.045)*age*max(0.,h);
 vec3 drift=vec3(age*.13,-age*.11,-age*.62);
 vec3 warp=vec3(noise(flow*1.2+drift),noise(flow*1.2+drift+vec3(7.,3.,1.)),noise(flow*1.2+drift+vec3(2.,9.,4.)))-.5;
 vec3 curled=rotateX(rotateZ(flow+warp*1.25,.73),.51);
 float turbulence=noise(curled*2.4+drift);
 float detail=noise(curled*6.2-drift*.7);
 float lobes=1.+.14*sin(azimuth*7.+age*.3)+.08*sin(azimuth*11.-age*.23);
 float cap=1.-length(vec2(r/(spread*lobes),(h-rise)/capHeight));
 float stem=1.-length(vec2(r/(.32+.22*sqrt(age+.01)),(h-rise*.45)/max(.2,rise*.72)));
 float torus=1.-length(vec2((r-spread*.72)/(spread*.40),(h-rise)/(spread*.53)));
 float breakup=(turbulence-.5)*.65+(detail-.5)*.23;
 float shape=max(max(cap,stem*.75),torus*.85);
 float density=smoothstep(.04,.48,shape+breakup);
 // Ground-hugging surge grows while the hot column rises, then settles away.
 float surgeRadius=.7+3.*sqrt(age+.01);
 float surge=1.-length(vec2((r-surgeRadius)/(.45+age*.12),(h-.17)/(.23+age*.045)));
 density=max(density,smoothstep(.04,.45,surge+breakup)*exp(-age*.25));
 // Scalloped excavation crown: tall water sheets, shorter incandescent rock jets.
 float crownHeight=max(.15,(water*2.5+2.)*age-age*age*1.3);
 float crownRadius=.45+age*1.7;
 float crown=exp(-pow((r-crownRadius-h*.32)/(.16+age*.16),2.));
 crown*=exp(-pow((h-crownHeight*.5)/max(.2,crownHeight*.55),2.));
 crown*=.25+.75*pow(.5+.5*sin(azimuth*17.+turbulence*2.),4.);
 density=max(density,crown*exp(-age*.65)*(1.-gas*.65));
 // Narrow jets overtake the dense excavation curtain, then fall back.
 // Evaluate their ballistic envelope in crater radii so small hits stay local.
 float flight=min(age,4.);
 float jetTop=max(0.,flight*(mix(4.2,6.4,water)-1.6*flight));
 float jetRadius=.45+flight*1.8+h*(.42+.12*sin(azimuth*3.));
 float jetOffset=(r-jetRadius)/(.20+flight*.14);
 float jets=exp(-jetOffset*jetOffset);
 float ribs=.5+.5*cos(azimuth*11.+1.7*sin(azimuth*3.)+h*.34);
 jets*=smoothstep(.46,.93,ribs)*smoothstep(.1,.6,h)*(1.-smoothstep(jetTop*.55,jetTop+.01,h));
 density=max(density,jets*(1.-gas)*exp(-flight*.42));
 if(water>.5){
  // The cavity closes behind the outward spray and feeds a narrower rebound jet.
  float rebound=max(0.,age-1.35);
  float tip=max(0.,rebound*(5.8-1.55*rebound));
  float shaft=.22+.75*pow(1.-clamp(h/max(.1,tip),0.,1.),2.);
  float jet=exp(-pow((r+.16*warp.x*h)/shaft,2.))*(1.-smoothstep(tip*.78,tip+.08,h));
  density=mix(density,density*.48,smoothstep(.7,2.,age));
  density+=jet*smoothstep(0.,.65,rebound)*(1.-smoothstep(2.4,3.75,rebound));
 }
 float core=exp(-dot(p-vec3(0.,0.,.45),p-vec3(0.,0.,.45))/(.5+age*3.))*exp(-age*3.8);
 density=max(density,core);
 // Dissolution is spatial as well as temporal, so the ending never fades a solid blob.
 density*=1.-smoothstep(7.,18.,age)*(.35+.65*turbulence);
 return density*birth*death*smoothstep(-.12,.12,h);
}
vec4 impactVolume(vec2 q,float surfaceZ){
 if(uGiantImpact>.5||uBlastPower<=0.0||uBlastAge<0.0||uBlastAge>=18.0)return vec4(0.0);
 vec3 normal=surfaceWorld(normalize(uBlastPoint));
 vec3 tangent=surfaceWorld(uBlastTangent),across=cross(normal,tangent);
 float age=uBlastAge,scale=uBlastScale;
 float bound=scale*(4.5+sqrt(min(age,12.)+.01)*2.0);
 if(uBlastMaterial>2.5)bound=max(bound,scale*min(13.,2.+4.5*age));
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
  local.x-=uObliquity*(.95*max(0.,local.z)+scale*min(age,3.)*.8);
  float density=plumeDensity(local,age,scale,material);
  density*=1.-smoothstep(bound*.82,bound,length(vec3(q-centre.xy,z-centre.z)));
  if(density>.01){
   float overhead=clamp(local.z/(scale*5.)+.25,0.,1.);
   vec3 localLight=vec3(dot(light,tangent),dot(light,across),dot(light,normal));
   float lightDensity=plumeDensity(local+localLight*scale*.55,age,scale,material);
   float edgeLight=.38+.62*exp(-lightDensity*1.8);
   vec3 rock=mix(vec3(.085,.067,.053),vec3(.65,.59,.49),overhead)*edgeLight;
   vec3 steam=mix(vec3(.32,.47,.57),vec3(.96,.98,1.),overhead)*(.65+.35*edgeLight);
   vec3 gas=mix(vec3(.10,.075,.065),vec3(.58,.45,.32),overhead)*edgeLight;
   vec3 smoke=material>2.5?mix(vec3(.33,.30,.27),vec3(.74,.71,.65),edgeLight*overhead):material>1.5?gas:material>.5?steam:rock;
   float eddies=noise(local/scale*5.+vec3(0.,0.,-age*.65));
   float wet=1.-step(.5,abs(material-1.));
   float cooling=material>2.5?3.8:mix(.85,2.2,wet);
   float hot=exp(-age*cooling)*exp(-dot(local,local)/(scale*scale*10.));
   hot*=.65+eddies*.8;
   smoke+=vec3(.65,.19,.035)*(1.-wet)*exp(-age*cooling)*exp(-length(local.xy)/scale)*(.3+eddies*.7);
   vec3 fire=mix(vec3(2.8,.30,.03),vec3(5.,4.3,3.),hot);
   // The contact flashes through the water, then the lifted spray scatters
   // pale blue-white light. Only the compact core retains the flash color.
   if(wet>.5){
    float coreFlash=exp(-age*7.-dot(local,local)/(scale*scale*1.5));
    fire=mix(vec3(1.36,1.83,2.10),fire,coreFlash);
   }
   vec3 color=mix(smoke,fire,clamp(hot*1.8,0.,1.));
   // Backlit spray tips stay pearly while newly excavated rock cools to amber.
   float loft=smoothstep(.6,2.8,local.z/scale)*exp(-age*.54)*(.4+eddies*.6);
   if(material<1.5)color+=mix(vec3(1.55,.46,.07),vec3(.55,.96,1.25),wet)*loft;
   color=vec3(1.)-exp(-color*1.25);
   float alpha=1.0-exp(-density*stepSize/max(.001,scale)*2.7*min(1.5,uBlastPower));
   accumulated.rgb+=(1.0-accumulated.a)*color*alpha;
   accumulated.a+=(1.0-accumulated.a)*alpha;
  }
 }
 return accumulated;
}

// Newly exposed material uses irregular melt channels and mineral islands.
// These are intrinsic colors, not a directional lighting or relief shadow term.
vec3 exposedImpactMaterial(vec3 p,float heat,vec4 site){
 float depth=(1.-smoothstep(0.,site.w*1.3,acos(clamp(dot(normalize(p),site.xyz),-1.,1.))))*.18,grain=noise(p*145.);
 // A finite, surface-tangent flow carries molten channels outward and curls
 // them around the basin. It settles exactly onto the saved mineral texture.
 float live=uGiantImpact>.5&&uGiantImpact<1.5&&uBlastPower>0.&&dot(site.xyz,normalize(uBlastPoint))>.9999?1.:0.;
 float age=max(0.,uBlastAge),fade=1.-smoothstep(9.,14.,age);
 float travel=live*age*exp(-age*.38)*fade;
 float cosine=dot(p,site.xyz);
 vec3 outward=p*cosine-site.xyz;
 vec3 swirl=cross(site.xyz,p);
 vec3 advected=normalize(p-(outward*.16+swirl*.10)*travel);
 vec3 flow=advected*14.;
 vec3 warped=flow+(vec3(noise(flow+17.),noise(flow+39.),noise(flow+61.))-.5)*2.8;
 float cells=fbm(warped),rock=noise(warped*3.7);
 float ridge=abs(noise(warped*2.2)-.5);
 float channels=1.-smoothstep(.018,.072,ridge);
 // Cooled strata follow the impact basin; their colors describe minerals,
 // never a normal/light dot product or an artificial dark hemisphere.
 float terrace=.5+.5*sin(depth*91.+fbm(p*27.)*9.);
 float wall=smoothstep(.02,.19,depth);
 vec3 basalt=mix(vec3(.30,.34,.37),vec3(.65,.61,.53),smoothstep(.26,.78,cells));
 vec3 strata=mix(vec3(.45,.40,.36),vec3(.78,.70,.56),smoothstep(.22,.8,terrace));
 vec3 mineral=mix(strata,basalt,wall*.72)+(grain-.5)*.065;
 mineral+=vec3(.10,.095,.08)*pow(rock,5.);
 float molten=heat*smoothstep(.012,.16,depth);
 // Fresh molten islands brighten, then expose mineral crust between channels.
 float advancing=live*fade*exp(-pow((acos(clamp(cosine,-1.,1.))-age*.22)/.18,2.));
 molten=clamp(molten+advancing*.45,0.,1.);
 float pools=smoothstep(.42,.66,cells)*(.50+.50*wall);
 float lava=clamp((channels*.90+pools*.78)*molten,0.,.96);
 vec3 magma=mix(vec3(.94,.17,.025),vec3(1.,.62,.12),smoothstep(.26,.76,cells));
 magma=mix(magma,vec3(1.,.89,.48),channels*.65*smoothstep(.42,.7,cells));
 vec3 color=mix(mineral,magma,lava);
 color+=vec3(.24,.055,.008)*molten*(.22+pools*.35);
 return clamp(color,0.,1.);
}

uniform float uGiantVapor,uSlabCount;
uniform vec4 uEjectaSlabs[12]; // surface coordinates and radius relative to host
void giantSlabs(vec2 q,inout vec4 surface,inout float depth){
 for(int i=0;i<12;i++){
  if(float(i)>=uSlabCount)break;
  vec4 slab=uEjectaSlabs[i];
  if(slab.w<=0.)continue;
  vec3 center=toView(surfaceWorld(slab.xyz));
  if(center.z<=depth)continue;
  vec2 d=(q-center.xy)/slab.w;
  if(dot(d,d)>1.6)continue;
  float angle=float(i)*2.4+uBlastAge*(.7+.12*float(i));
  vec2 axis=vec2(cos(angle),sin(angle));
  vec2 p=vec2(dot(d,axis),dot(d,vec2(-axis.y,axis.x)));
  float edge=max(max(abs(p.x+.23*p.y),abs(p.y)*1.65),abs(p.x*.72-p.y*.92));
  float aa=clamp(uPixelSize/slab.w,.03,.45);
  float cover=1.-smoothstep(1.-aa,1.,edge);
  if(cover<=0.)continue;
  float seam=1.-smoothstep(.045,.22,abs(p.y+.27*p.x-.24+.11*abs(p.x)));
  vec3 mineral=mix(vec3(.20,.14,.12),vec3(.47,.32,.24),smoothstep(-.6,.55,p.x-p.y));
  vec3 color=mix(mineral,vec3(1.,.63,.28),seam);
  float alpha=cover+surface.a*(1.-cover);
  surface=vec4((color*cover+surface.rgb*surface.a*(1.-cover))/alpha,alpha);
  depth=center.z;
 }
}
// Dimensions in host radii: center along the contact normal, downrange offset,
// axial radius and transverse radius of the still-coherent incoming material.
uniform vec4 uImpactorShape;
uniform vec3 uImpactorMaterial; // tilt, rotation at contact, map availability
uniform vec3 uImpactorTint;
uniform vec4 uImpactorClimate; // water, ice, vegetation, surface type
uniform sampler2D uImpactorMap;
void mergingWorld(vec2 q,inout vec4 surface,inout float surfaceZ){
 if(uImpactorShape.z<=0.)return;
 vec3 axis=toView(surfaceWorld(uBlastPoint)),tangent=toView(surfaceWorld(uBlastTangent));
 vec3 center=axis*uImpactorShape.x+tangent*uImpactorShape.y;
 vec2 delta=q-center.xy;
 float axial=uImpactorShape.z,radial=uImpactorShape.w;
 float bound=max(axial,radial);
 if(dot(delta,delta)>bound*bound)return;
 // Intersect in the undeformed material coordinates. The same intersection
 // supplies the original terrain coordinate and depth for both globe and vapor.
 float stretch=1./axial-1./radial;
 vec3 base=vec3(delta,0.)/radial+axis*dot(delta,axis.xy)*stretch;
 vec3 ray=vec3(0.,0.,1./radial)+axis*axis.z*stretch;
 float a=dot(ray,ray),b=dot(base,ray),disc=b*b-a*(dot(base,base)-1.);
 if(disc<=0.)return;
 float depth=(sqrt(disc)-b)/a,z=center.z+depth;
 if(z<=surfaceZ)return;
 vec3 normal=normalize(base+ray*depth);
 vec3 material=rotateZ(rotateX(uViewToWorld*normal,-uImpactorMaterial.x),-uImpactorMaterial.y);
 vec2 uv=vec2(atan(material.y,material.x)/(2.*PI)+.5,asin(clamp(material.z,-1.,1.))/PI+.5);
 vec3 crust=uImpactorMaterial.z>.5?texture2D(uImpactorMap,uv).rgb:uImpactorTint*(.83+.32*fbm(material*10.));
 float sourceType=uImpactorClimate.w;
 float land=sourceType==1.?step(crust.b,crust.g*1.18):1.;
 float freeze;
 if(any(greaterThan(uImpactorClimate.xyz,vec3(.0001)))||sourceType==1.)
  applySurfaceClimate(crust,land,freeze,material,fbm(material*19.),sourceType,uImpactorClimate.x,uImpactorClimate.y,uImpactorClimate.z);
 // Measure proximity to the target's compressed ellipsoid. The incandescent
 // seam follows the intersection even as the projectile spreads downrange.
 vec3 point=vec3(q,z);
 float axialHost=1.-uImpactShape.w;
 float along=dot(point,axis);
 float gap=sqrt(max(0.,(dot(point,point)-along*along)*axialHost+along*along/(axialHost*axialHost)))-1.;
 float scale=max(.025,uBlastScale),grain=fbm(material*13.);
 float heat=(1.-smoothstep(.015,.36,max(0.,gap)/scale+.18*(grain-.5)))*smoothstep(0.,.18,uBlastAge);
 vec3 melt=mix(vec3(1.,.29,.055),vec3(1.,.95,.69),smoothstep(.60,.98,heat+.16*(grain-.5)));
 float coverage=smoothstep(0.,max(.0001,2.*uPixelSize/bound),disc/a);
 float alpha=coverage+surface.a*(1.-coverage);
 surface=vec4((mix(crust,melt,heat)*coverage+surface.rgb*surface.a*(1.-coverage))/max(.0001,alpha),alpha);
 surfaceZ=z;
}
// Planet-scale ejecta, independent of the local meteor plume. Emission only:
// vapor rolls in a sheared fan and a corrugated crown, with no lighting/shadows.
vec4 giantEjectaVolume(vec2 q,float surfaceZ){
 if(uGiantVapor<.5||uGiantImpact<.5||uBlastPower<=0.||uBlastAge<=0.||uBlastAge>=14.)return vec4(0.);
 float age=uBlastAge,scale=clamp(uBlastScale,.06,.8);
 float transfer=clamp(uGiantVapor-1.,0.,1.)*smoothstep(1.3,5.5,age);
 // Smaller projectiles start with a narrower fan and need more residual vapor.
 transfer*=smoothstep(.15,.45,scale);
 scale*=1.-.55*transfer;
 vec3 normal=surfaceWorld(normalize(uBlastPoint));
 vec3 tangent=surfaceWorld(normalize(uBlastTangent));
 tangent=normalize(tangent-normal*dot(normal,tangent));
 vec3 across=cross(normal,tangent);
 float opening=smoothstep(0.,1.8,age);
 float impulse=smoothstep(.15,1.5,uBlastPower);
 float reach=scale*(.22+2.6*sqrt(age+.02)*mix(.48,1.,opening))*mix(.82,1.,impulse);
 float width=scale*(.16+1.3*sqrt(age+.02)*mix(.62,1.,opening));
 vec3 centreWorld=normal*(1.+reach*.38)+tangent*reach*.35*uObliquity;
 vec3 centre=toView(centreWorld);float bound=reach*.85+width*1.2;
 vec2 delta=q-centre.xy;float discriminant=bound*bound-dot(delta,delta);
 if(discriminant<=0.)return vec4(0.);
 float dz=sqrt(discriminant),front=centre.z+dz,back=max(centre.z-dz,surfaceZ);
 if(front<=back)return vec4(0.);
 float samples=mix(16.,48.,uVolumeQuality),stepSize=(front-back)/samples;
 vec4 sum=vec4(0.);
 for(int j=0;j<48;j++){
  if(float(j)>=samples||sum.a>.97)break;
  float z=front-(float(j)+.5)*stepSize;
  vec3 world=uViewToWorld*vec3(q,z),offset=world-normal;
  if(length(world)<.995)continue;
  vec3 p=vec3(dot(offset,tangent),dot(offset,across),dot(offset,normal));
  float height=p.z/width;
  // Anchor the throat at contact. Only the rising layers drift downrange.
  float lift=smoothstep(0.,1.2,height);
  vec2 centered=p.xy-vec2(reach*uObliquity*lift*.92,0.);
  vec3 flow=vec3(centered/width,height)-vec3(age*.08*uObliquity,0.,age*.15);
  vec3 curl=vec3(noise(flow*2.1),noise(flow*2.1+14.7),noise(flow*2.1+35.2))-.5;
  float coarse=noise(flow*3.1+curl*1.5),fine=noise(flow*10.3+curl*2.4);
  float texture=coarse*.65+fine*.35;
  // Fast vapor and the denser melt occupy different parts of the expanding fan.
  // In a frontal contact the section is annular. Tangential motion opens it downrange.
  float distanceAlong=clamp(p.x/reach,0.,1.);
  vec2 section=centered/(width*mix(.57,1.12,lift)*vec2(.92+.62*uObliquity,1.));
  float radius=length(section);
  vec2 bearing=section/max(.001,radius);
  // Broad sectors travel and disperse together across neighboring filaments.
  float lobes=noise(vec3(bearing*2.7,age*.06))-.5;
  float sector=smoothstep(-.33,.34,lobes);
  radius/=1.+opening*lift*(sector-.5)*.58;
  float death=1.-smoothstep(mix(4.,7.,sector),mix(9.,14.,sector),age);
  float crest=reach*(.22+.34*radius-.20*radius*radius+.26*uObliquity*distanceAlong);
  float vaporHeight=(p.z-crest)/width;
  float vaporShape=radius*radius*.92+vaporHeight*vaporHeight*3.8;
  float vapor=exp(-vaporShape*1.8)*smoothstep(.23,.72,texture)*exp(-age*.33);
  float throat=exp(-dot(p.xy,p.xy)/(scale*scale*.19)-abs(p.z)/(scale*.65));
  vapor+=throat*(.7+.6*coarse)*exp(-age*.36);

  // A corrugated, hollow sheet has a dense lip and striations between its folds.
  float lipRadius=.27+.92*height+.11*sin(height*5.+lobes*8.)+.18*lobes+.14*coarse;
  float offsetFromLip=radius-lipRadius;
  float sheet=exp(-pow(offsetFromLip/(.15+.045*height*height),2.));
  float crownTop=.53+.55*lobes+.41*uObliquity*distanceAlong+.14*sector*opening;
  sheet*=smoothstep(-.02,.13,height)*(1.-smoothstep(crownTop,crownTop+.40,height));
  float flutes=noise(vec3(bearing*9.+curl.xy*.9,height*2.4-age*.09));
  float folds=(.18+1.28*smoothstep(.28,.78,flutes+.3*(fine-.5)))*(.30+.98*fine);
  // The rim rolls over as the sheet expands. Its cross section winds outward
  // from the lip; neighboring folds shed longer threads on the downrange side.
  vec2 lip=vec2(radius-lipRadius,height-crownTop);
  float rollAngle=atan(lip.y,lip.x+.00001);
  float rollRadius=.17+.08*lobes+.055*sin(rollAngle-age*.65+lobes*5.);
  float rolledLip=exp(-pow((length(lip)-rollRadius)/(.066+.03*fine),2.));
  float stretch=clamp((height-crownTop)/(.44+.36*uObliquity*distanceAlong),0.,1.);
  float threads=exp(-pow((offsetFromLip+.12*stretch)/(.12-.055*stretch),2.));
  threads*=smoothstep(.48,.78,flutes+.22*(fine-.5))*smoothstep(-.10,.10,lip.y)*(1.-smoothstep(.4,1.,stretch));
  float rim=(rolledLip*(.35+.85*flutes)+threads)*smoothstep(.08,.65,age);
  float melt=(sheet*folds+rim)*exp(-age*mix(.32,.18,sector));
  float density=(vapor*1.55+melt*1.9)*death*(1.-exp(-age*15.));
  // Thin gaps between dense folds expose only the slabs behind those gaps.
  float gaps=smoothstep(.32,.70,flutes)*smoothstep(.28,.75,radius);
  density*=1.-.74*gaps*opening*(1.-smoothstep(6.,10.,age))*step(.5,uSlabCount);
  density*=1.-.88*transfer;
  density*=1.-smoothstep(bound*.72,bound,length(world-centreWorld));
  float moltenFraction=melt/max(.001,melt+vapor*1.55);
  float heat=exp(-age*.22)*(.56+.74*flutes+.45*fine)*exp(-max(0.,height)*.85);
  vec3 condensate=mix(vec3(.47,.39,.33),vec3(.89,.78,.63),texture);
  vec3 molten=mix(vec3(.47,.33,.26),vec3(1.,.47,.15),smoothstep(.09,.48,heat));
  molten=mix(molten,vec3(1.,.94,.73),smoothstep(.38,.88,heat));
  molten=mix(molten,vec3(1.,.81,.45),clamp(rim*flutes*exp(-age*.27),0.,.85));
  vec3 color=mix(condensate,molten,moltenFraction*(uBlastMaterial==2.?.25:1.));
  float alpha=1.-exp(-density*stepSize/max(.01,scale)*2.3*min(1.4,uBlastPower));
  sum.rgb+=(1.-sum.a)*color*alpha;sum.a+=(1.-sum.a)*alpha;
 }
 return sum;
}

// Emissive stellar material: convection and magnetic activity, no solar lighting.
// Kept outside the baked geology shader; stellar activity uses the visual clock.
vec4 stellarSurface(vec2 q){
 float r=length(q),time=uWeatherTime,footprint=max(.0001,uPixelSize);
 vec3 hot=mix(uTint,vec3(1.),.38);
 if(r>1.){
  float altitude=r-1.,angle=atan(q.y,q.x);
  vec3 rim=bodyNormal(uViewToWorld*vec3(q/max(r,.001),0.));
  float stream=pow(fbm(rim*15.+vec3(time*.025,0.,0.)),3.);
  float corona=exp(-altitude*18.)*(.12+stream*.7)+exp(-altitude*65.)*.4;
  float arcs=0.;
  for(int i=0;i<3;i++){
   float phase=float(i)*2.19+.45+time*.004;
   float distance=atan(sin(angle-phase),cos(angle-phase));
   float arch=.035+.15*sqrt(max(0.,1.-pow(distance/.23,2.)));
   float ribbon=exp(-pow((altitude-arch)/max(.008,footprint),2.));
   arcs+=ribbon*(1.-smoothstep(.18,.24,abs(distance)))*(.6+.15*sin(time*.24+float(i)));
  }
  float alpha=(corona+arcs*.48)*(1.-smoothstep(.26,.38,altitude));
  return vec4(mix(uTint,hot,clamp(corona,0.,1.)),clamp(alpha,0.,.9));
 }
 vec3 normal=vec3(q,sqrt(max(0.,1.-r*r))),point=bodyNormal(uViewToWorld*normal);
 vec3 flow=point*75.+vec3(time*.09,-time*.055,time*.035);
 float cells=noise(flow),fine=noise(flow*2.7),large=fbm(point*10.+vec3(0.,time*.018,0.));
 float resolved=1.-smoothstep(.006,.025,footprint);
 float convection=mix(large,.68*cells+.32*fine,resolved);
 vec3 color=mix(uTint*.79,hot,smoothstep(.18,.82,convection));
 float belt=1.-smoothstep(.35,.65,abs(point.z));
 float active=smoothstep(.62,.78,fbm(point*12.+vec3(3.,0.,1.)))*belt;
 float umbra=smoothstep(.63,.79,noise(point*45.))*active;
 color=mix(color,uTint*vec3(.35,.24,.17),umbra*.8);
 color+=hot*pow(max(0.,cells-.48)*1.9,3.)*resolved*.16;
 return vec4(clamp(color,0.,1.),smoothstep(-footprint,footprint,1.-r));
}

uniform float uRingCount;
uniform float uGrazing;
vec3 grazingEmission(vec3 point){
 float along=atan(dot(point,uBlastTangent),dot(point,uBlastPoint));
 float across=asin(clamp(dot(point,cross(uBlastPoint,uBlastTangent)),-1.,1.));
 float span=clamp(uBlastScale,.04,.8),age=max(0.,uBlastAge);
 float progress=along/span,arrival=1.8*max(0.,progress);
 float hot=smoothstep(-.25,.18,age-arrival)*exp(-max(0.,age-arrival)*.31);
 float width=span*(.065+.12*(1.-smoothstep(.0,1.1,progress)));
 float edge=abs(across)/width,texture=noise(point*27.)+.38*noise(point*79.);
 float footprint=(1.-smoothstep(.15,1.25,edge+.5-texture))*smoothstep(-.46,-.02,progress)*(1.-smoothstep(.68,1.4,progress));
 // Ribbons of melt run along the scrape. Their bright cores cool first,
 // leaving a broader copper-colored trace on each departing surface.
 float shear=across/width+.34*sin(progress*7.+texture*2.4);
 float seam=exp(-pow((abs(shear)-.48)/.19,2.));
 float resolved=smoothstep(1.,5.,width/max(.00001,uPixelSize));
 float core=seam*resolved*exp(-max(0.,age-arrival)*.7);
 vec3 melt=mix(vec3(.76,.15,.025),vec3(1.,.78,.40),clamp(.42*hot*texture+core,0.,1.));
 return melt*footprint*hot*uGrazing;
}
float giantRingDensity(float r,float pixelWidth){
 float stepSize=4.4/uRingCount,t=(r-1.4)/stepSize,index=floor(t),f=fract(t);
 float group=mod(index,8.);
 float separation=smoothstep(.040,.137,abs(r-4.77));
 float width=mix(.55,.95,hash(index+7.));
 if(group>5.5)width*=.46;
 float aa=min(.24,max(.006,pixelWidth/stepSize));
 float band=smoothstep(.04-aa,.04+aa,f)*(1.-smoothstep(width-aa,width+aa,f));
 float detail=1.+.07*sin(r*420.)*exp(-pixelWidth*pixelWidth*18000.);
 return step(0.,t)*(1.-step(uRingCount,t))*band*mix(.51,.94,hash(index+30.))*(group>6.5?.14:1.)*detail*separation;
}

void main(){
 vec2 q=vPosition*uExtent/max(1.0,uZoom)+uViewOffset;
 vec4 surface=uType==9.?stellarSurface(q):planet(q);
 if(uGrazing>0.&&dot(q,q)<1.){
  vec3 point=bodyNormal(uViewToWorld*vec3(q,sqrt(1.-dot(q,q))));
  surface.rgb+=grazingEmission(point);
 }
 if(uType==4.0||uType==7.0||uRingCount>0.){
  vec3 pole=rotateX(vec3(0.,0.,1.),uTilt),normal=vec3(dot(pole,uViewToWorld[0]),dot(pole,uViewToWorld[1]),dot(pole,uViewToWorld[2]));
  if(abs(normal.z)>.002){
   float z=-(normal.x*q.x+normal.y*q.y)/normal.z;vec3 point=vec3(q,z);float r=length(point);
   vec2 radialGradient=vec2(q.x-z*normal.x/normal.z,q.y-z*normal.y/normal.z)/max(.001,r);
   float pixelWidth=uPixelSize*max(1.,length(radialGradient));
   float density=uRingCount>0.?giantRingDensity(r,pixelWidth):uType==4.0?ringDensity(r,pixelWidth):exp(-pow((r-1.75)/max(.016,pixelWidth*.5),2.0))*.40*min(1.,.032/max(.032,pixelWidth));
   density*=smoothstep(.002,.025,abs(normal.z));
   if(density>.001){
    float sphereZ=dot(q,q)<1.0?sqrt(1.0-dot(q,q)):-999.0;
    if(z>sphereZ||dot(q,q)>=1.0){
     float ice=smoothstep(1.48,1.65,r)*(1.-.32*smoothstep(2.04,2.3,r));
     vec3 ring=mix(vec3(.52,.45,.36),vec3(.91,.86,.74),ice);
     ring+=vec3(.07,.065,.055)*(density-.4);
     if(uType==7.&&uRingCount==0.)ring=vec3(.81,.83,.84);
     if(uType==4.&&uRingCount==0.)ring+=mix(vec3(.035,.010,-.035),vec3(-.012,.006,.068),smoothstep(1.93,2.06,r));
     if(uRingCount>0.){
      float zone=floor((r-1.4)*uRingCount/4.4),t=hash(zone+9.);
      ring=mix(vec3(.52,.76,.88),vec3(.96,.79,.55),t);
      ring=mix(ring,vec3(.95,.93,.87),.30+.18*sin(r*6.));
     }
     float a=density*.90;float total=a+surface.a*(1.0-a);
     surface=vec4((ring*a+surface.rgb*surface.a*(1.0-a))/max(.001,total),total);
    }
   }
  }
 }
 float surfaceEdge;float sphereZ=relaxedSurface(q,surfaceEdge).w;
 mergingWorld(q,surface,sphereZ);
 if(uSlabCount>.5)giantSlabs(q,surface,sphereZ);
 vec4 plume=uGiantImpact>.5?giantEjectaVolume(q,sphereZ):impactVolume(q,sphereZ);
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
 const base=body.kind==='star'?{type:9,tilt:7.25,period:25.05}:(name==='J1407b'&&body.exoplanet_class==='gas'?{type:3,tilt:25,period:.6,ringCount:30,extent:6.1}:profiles[name])||(body.exoplanet_class==='gas'?{type:3,tilt:10,period:.5}:body.kind==='moon'?{type:2,tilt:0,period:27}:{type:10,tilt:15,period:1});
 const rotation=window.OrbitaLab?.rotationProfile?.(body);
 // The stable name hash gives uncatalogued moons individual terrain, not copies.
 let seed=0;for(const character of (body.impact_origin?.birth_a||body.lunarPacket?body.id:name))seed=(Math.imul(seed,31)+character.codePointAt(0))>>>0;
 return {...base,seed:name==='Lua'?0:(seed%8192)/16,tint:body.exoplanet_class?exoplanetTint(body):base.tint,style:body.exoplanet_class==='gas'?-2:base.style||0,...(rotation?{period:rotation.period,tilt:rotation.tilt}:body.kind==='moon'?{period:body.rotation_period_days||body.kepler?.period||base.period}:{})};
}
function viewMatrix(yaw,pitch,roll=0){
 const c=Math.cos(yaw),s=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);
 return [cr*c+sr*sp*s,-cr*s+sr*sp*c,-sr*cp,sr*c-cr*sp*s,-sr*s-cr*sp*c,cr*cp,cp*s,cp*c,sp];
}
// Compose rotations in screen space, so dragging keeps working at either pole.
// Euler angles are only storage; the rotation itself uses an orthogonal matrix.
function rotateView(view,yawStep,pitchStep){
 const angle=Math.hypot(yawStep,pitchStep);if(!angle)return {...view};
 if(!yawStep&&!(view.roll||0))return {...view,pitch:view.pitch+pitchStep,roll:0};
 const x=pitchStep/angle,y=-yawStep/angle,c=Math.cos(angle),s=Math.sin(angle),t=1-c;
 const r=[c+x*x*t,x*y*t,y*s,x*y*t,c+y*y*t,-x*s,-y*s,x*s,c];
 const m=viewMatrix(view.yaw,view.pitch,view.roll||0),n=Array.from({length:9},(_,i)=>[0,1,2].reduce((sum,k)=>sum+r[Math.floor(i/3)*3+k]*m[k*3+i%3],0));
 const pitch=Math.asin(Math.max(-1,Math.min(1,n[8]))),cp=Math.hypot(n[6],n[7]);
 let yaw,roll;
 if(cp>1e-9){yaw=Math.atan2(n[6],n[7]);roll=Math.atan2(-n[2],n[5]);}
 else {yaw=view.yaw;roll=Math.atan2(n[3],n[0])+Math.sign(n[8])*yaw;}
 const near=(a,b)=>b+Math.atan2(Math.sin(a-b),Math.cos(a-b));
 const candidates=[[yaw,pitch,roll],[yaw+Math.PI,Math.PI-pitch,roll+Math.PI]].map(v=>v.map((a,i)=>near(a,[view.yaw,view.pitch,view.roll||0][i])));
 candidates.sort((a,b)=>a.reduce((sum,v,i)=>sum+(v-[view.yaw,view.pitch,view.roll||0][i])**2,0)-b.reduce((sum,v,i)=>sum+(v-[view.yaw,view.pitch,view.roll||0][i])**2,0));
 return {...view,yaw:candidates[0][0],pitch:candidates[0][1],roll:candidates[0][2]};
}
function spinVector(v,angle){const c=Math.cos(angle),s=Math.sin(angle);return [c*v[0]-s*v[1],s*v[0]+c*v[1],v[2]];}
function tiltVector(v,angle){const c=Math.cos(angle),s=Math.sin(angle);return [v[0],c*v[1]-s*v[2],s*v[1]+c*v[2]];}
function surfaceToWorld(body,normal,time){const p=profile(body);return tiltVector(spinVector(normal,time/p.period*2*Math.PI),p.tilt*Math.PI/180);}
function worldToSurface(body,normal,time){const p=profile(body);return spinVector(tiltVector(normal,-p.tilt*Math.PI/180),-time/p.period*2*Math.PI);}
function surfaceCoordinates(body,world,time){const n=worldToSurface(body,world,time);return {latitude:Math.asin(Math.max(-1,Math.min(1,n[2])))*180/Math.PI,longitude:Math.atan2(n[1],n[0])*180/Math.PI};}
function surfaceProjection(body,latitude,longitude,options){
 const lat=latitude*Math.PI/180,lon=longitude*Math.PI/180,n=surfaceToWorld(body,[Math.cos(lat)*Math.cos(lon),Math.cos(lat)*Math.sin(lon),Math.sin(lat)],options.rotationTime??options.time??0),m=viewMatrix(options.yaw||0,options.pitch||0,options.roll||0);
 return [0,1,2].map(k=>n.reduce((sum,v,j)=>sum+v*m[k*3+j],0));
}
function pickSurface(body,x,y,options){
 if(!Number.isFinite(x)||!Number.isFinite(y)||x*x+y*y>1)return null;
 const view=[x,y,Math.sqrt(Math.max(0,1-x*x-y*y))],m=viewMatrix(options.yaw||0,options.pitch||0,options.roll||0),world=[0,1,2].map(k=>view.reduce((sum,v,j)=>sum+v*m[j*3+k],0));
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
// Isothermal atmosphere for the entry visual. Heights in km, speed in km/s.
function entryStrength(body,altitude,speed){
 const air=body.environment||window.ORBITA_LAB_PROFILES?.[body.name];
 if(!air?.dry_pressure_bar||!(speed>0))return 0;
 const gasConstant=8314.46/(air.molecular_mass||29);
 const thermal=gasConstant*air.temperature_k;
 const gravity=1.3271244e11*body.mass/(body.radius*body.radius)*1000;
 const density=air.dry_pressure_bar*1e5/thermal*Math.exp(-Math.max(0,altitude)*1000*gravity/thermal);
 return -Math.expm1(-Math.sqrt(density/1.225)*(speed/20)**2);
}
function incomingStrength(body,meteor){
 const distance=Math.hypot(...meteor.position.map((v,k)=>v-body.position[k]))*149597870.7;
 const speed=Math.hypot(...meteor.velocity.map((v,k)=>v-body.velocity[k]))*149597870.7/86400;
 return entryStrength(body,distance-body.radius-meteor.radius,speed);
}
function drawMeteorHead(g,x,y,dx,dy,size,now=0,reduced=false,strength=1){
 g.save();
 g.translate(x,y);g.rotate(reduced?.3:now*.00048);
 g.scale(size,size);
 g.fillStyle='#aca49a';g.beginPath();g.moveTo(-1.12,-.23);
 g.lineTo(-.65,-.78);g.lineTo(.14,-.89);g.lineTo(.88,-.46);g.lineTo(1.05,.27);
 g.lineTo(.54,.72);g.lineTo(-.31,.86);g.lineTo(-.92,.46);g.closePath();g.fill();
 if(size>2){
  g.fillStyle='#c9c0af';g.beginPath();g.moveTo(-.65,-.78);g.lineTo(.14,-.89);
  g.lineTo(.42,-.31);g.lineTo(-.38,-.12);g.closePath();g.fill();
  g.fillStyle='#91897e';g.beginPath();g.moveTo(-.92,.46);g.lineTo(-.38,-.12);
  g.lineTo(.33,.39);g.lineTo(-.31,.86);g.closePath();g.fill();
 }
 g.restore();
 if(!(strength>.001))return;
 const norm=Math.hypot(dx,dy);
 if(norm<.0001){g.save();g.globalCompositeOperation='lighter';glowDisc(g,x,y,size*4,.65*strength);g.restore();return;}
 dx/=norm;dy/=norm;
 const length=size*(reduced?7:20)*Math.sqrt(strength),tailX=x-dx*length,tailY=y-dy*length;
 g.save();g.globalCompositeOperation='lighter';
 g.globalAlpha*=strength;
 const tail=g.createLinearGradient(x,y,tailX,tailY);tail.addColorStop(0,'#fff3cf');tail.addColorStop(.12,'#ffc16dd9');tail.addColorStop(.5,'#f7612c70');tail.addColorStop(1,'#a22d1500');
 g.fillStyle=tail;g.beginPath();g.moveTo(x-dy*size,y+dx*size);g.quadraticCurveTo(tailX-dy*size*1.5,tailY+dx*size*1.5,tailX,tailY);g.quadraticCurveTo(tailX+dy*size*1.5,tailY-dx*size*1.5,x+dy*size,y-dx*size);g.fill();
 // Separate plasma filaments carry coherent traveling ripples into the wake.
 if(!reduced){
  for(let strand=0;strand<5;strand++){
   g.strokeStyle=strand<2?'rgba(163,213,255,.40)':'rgba(255,175,83,.38)';
   g.lineWidth=Math.max(.35,size*(strand<2?.12:.19));g.beginPath();
   for(let k=0;k<=18;k++){
    const t=k/18,envelope=Math.sin(t*Math.PI);
    const bend=(strand-2)*size*t*.65+Math.sin(t*10-now*.007+strand*1.8)*size*.4*envelope;
    const px=x-dx*length*t-dy*bend,py=y-dy*length*t+dx*bend;
    if(k)g.lineTo(px,py);else g.moveTo(px,py);
   }g.stroke();
  }
  // Bow-shaped ionized air around the leading edge, aligned with flight.
  g.strokeStyle='rgba(180,222,255,.55)';g.lineWidth=Math.max(.5,size*.12);
  g.beginPath();g.moveTo(x-dx*size-dy*size*1.8,y-dy*size+dx*size*1.8);
  g.quadraticCurveTo(x+dx*size*2.1,y+dy*size*2.1,x-dx*size+dy*size*1.8,y-dy*size-dx*size*1.8);g.stroke();
 }
 glowDisc(g,x,y,size*5,.6);g.fillStyle='#fff9df';g.beginPath();g.arc(x,y,size*.65,0,Math.PI*2);g.fill();
 if(!reduced)for(let i=0;i<9;i++){
  const f=(i*.173+now*.00042)%1,side=Math.sin(i*7.3);
  const scatter=side*size*(1.1*f+6*f*f),lag=length*f*(.65+i*.045);
  const sx=x-dx*lag-dy*scatter,sy=y-dy*lag+dx*scatter;
  const heat=Math.sin(Math.PI*f),wake=size*(1+4*heat);
  g.strokeStyle=`rgba(255,${155+i*8},90,${heat*.62})`;g.lineWidth=Math.max(.5,size*.22);
  g.beginPath();g.moveTo(sx,sy);g.lineTo(sx-dx*wake-dy*side*wake*.36,sy-dy*wake+dx*side*wake*.36);g.stroke();
  if(i%3===0)glowDisc(g,sx,sy,size*1.25,heat*.72);
 }
 g.restore();
}

const IMPACT_DURATION=28000,IMPACT_LEAD=.55,DEFAULT_IMPACT_DURATION=20000;
const ease01=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
function impactTiming(effect){return effect.duration||DEFAULT_IMPACT_DURATION;}
function impactAge(effect,now){const lead=effect.giant?0:IMPACT_LEAD*1000;return (now-effect.born-lead)/((impactTiming(effect)-lead)/19);}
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
 const giant=(event.ejected_mass_solar||0)>0||(event.impactor_radius_km||0)/Math.max(1,body.radius)>=.08;
 const energy=Math.max(0,event.energy_j||0),relativeSize=6371/Math.max(1,body.radius);
 const power=Math.max(.15,Math.min(1.5,Math.pow(Math.max(1,energy)/1e25,.12)));
 const crater=(event.crater_km||0)/(2*Math.max(1,body.radius));
 const flash=.015*Math.pow(Math.max(1,energy)/1e25,.18)*Math.pow(relativeSize,.65);
 const scale=Math.max(.004,Math.min(.24,Math.max(crater*.85,flash)));
 const duration=Math.min(IMPACT_DURATION,10000+4000*Math.log10(1+energy/1e22));
 const gravity=6.67430e-11*body.mass*1.98847e30/(body.radius*1000)**2;
 // sqrt(R/g) sets a gravity response scale, compressed for presentation.
 // Binding energy limits the response to glancing/low-energy encounters.
 const binding=.6*6.67430e-11*(body.mass*1.98847e30)**2/Math.max(1,body.radius*1000);
 const energyRatio=energy/Math.max(1,binding);
 const relaxation=Math.max(.70,Math.min(1.65,Math.sqrt(Math.max(1,body.radius*1000)/Math.max(.01,gravity))/805));
 const strength=Math.min(1,Math.pow(Math.max(0,energyRatio),.28)*2.4);
 return {giant,contactScale:Math.min(1,Math.max(.02,(event.impactor_radius_km||0)/Math.max(1,body.radius))),power,scale,duration,gravity,relaxation,strength};
}
function impactEffect(body,event,born){
 const departing=!!event.second_survivor&&event.second_survivor===body.id;
 const normal=(event.normal||[1,0,0]).map(n=>departing?-n:n),point=worldToSurface(body,normal,event.time);
 const incoming=event.incoming_kms?.map(v=>departing?-v:v);
 const drift=incoming?window.OrbitaCollisions.downrange(normal,incoming):null;
 const obliquity=drift?Math.min(1,Math.hypot(...drift)):undefined;
 const tangent=obliquity>1e-7?worldToSurface(body,unit3(drift),event.time):impactBasis(point).tangent;
 const envelope=impactEnvelope(body,event);
 const env=body.environment;
 const report=env?.experiments?.find(entry=>entry.type==='impact'&&entry.time===event.time&&entry.energy_j===event.energy_j);
 let contactClimate=null;
 const prior=report?.before?.visual,record=event.pre_contact?.target;
 if(envelope.giant&&prior){
  const host={...body,...prior,radius:record?.radius_km??prior.radius,mass:record?.mass_solar??prior.mass};
  contactClimate=surfaceClimate(host);
 }
 if(event.second_survivor)return {event,bodyId:body.id,born,point,tangent,obliquity,contactClimate,...envelope,giant:true,grazing:true,duration:5200};
 let airChange=null;
 if(report?.after&&env.model!=='giant'){
  const pressure=env.dry_pressure_bar,air=1-Math.exp(-pressure/.05);
  const steam=sample=>Math.max(0,Math.min(1,(sample.pressure_bar-pressure)/5));
  const dust=((report.after.impact_dust||0)-(report.before.impact_dust||0))*air;
  const vapor=steam(report.after)-steam(report.before);
  if(dust||vapor)airChange=[dust,vapor];
 }
 const effect={event,born,point,tangent,obliquity,airChange,contactClimate,...envelope};
 if(envelope.giant&&event.ejected_mass_solar>0&&obliquity>.02){
  effect.armPaths=impactArmPaths(body,event);
 }
 return effect;
}
// Sample the recorded ejecta once in the rotating contact frame. The presentation
// clock is measured in local dynamical times so the bend scales with the world.
function impactArmPaths(body,event){
 const disk=(body.impact_disk||[]).filter(p=>p.born===event.time&&p.launch);
 const streams=(body.impact_streams||[]).filter(p=>p.born===event.time);
 const paths=[],radius=body.radius/149597870.7;
 const bound=disk.find(p=>p.group&&p.a>1)||disk[0];
 const daysPerSecond=bound?bound.period*.05:.42*Math.sqrt(radius**3/(.0002959122082855911*body.mass));
 function trace(kind,position,duration=Infinity){
  const points=[];
  for(let i=0;i<=56;i++){
   const days=i*.25*daysPerSecond;
   if(days>=duration)break;
   points.push(worldToSurface(body,position(days),event.time));
  }
  if(points.length>1)paths.push({kind,points});
 }
 if(bound)trace('orbit',days=>debrisFlight(bound,event.time+days));
 for(const f of streams){
  trace(f.fate,days=>window.OrbitaLocalSimulation.driftConic(f.start,f.launch,f.mu,days).position.map(v=>v/radius),f.duration);
 }
 return paths;
}

function tidalResponse(body,other,offset,settings=window.OrbitaCollisions.tideSettings){
 if(!['planet','moon'].includes(body.kind)||!['planet','moon'].includes(other.kind))return null;
 const r=body.radius,d=Math.hypot(...offset),stress=window.OrbitaCollisions.tideStress(body,other,d,settings);
 if(!stress)return null;
 const ratio=other.mass/body.mass,stiffness=Math.max(.001,settings.rigidity);
 // Fluid Roche radius expressed with masses and the satellite radius.
 const roche=2.44*r*Math.cbrt(ratio/stiffness);
 const shedding=other.mass>body.mass?stress*ease01((roche-d)/(.45*roche)):0;
 return {axis:offset.map(v=>v/d),stretch:settings.maxStretch*stress,stress,shedding,heat:body.tidal_heating&&body.tidal_heating.source===other.id?body.tidal_heating.heat:0};
}
function approachTide(body,bodies){
 if(!bodies||body.catalog||!['planet','moon'].includes(body.kind))return null;
 let strongest=null;
 for(const other of bodies){
  if(other.id===body.id||other.catalog||other.debris||!['planet','moon'].includes(other.kind))continue;
  const delta=other.position.map((v,k)=>v-body.position[k]);
  if(dot3(delta,other.velocity.map((v,k)=>v-body.velocity[k]))>=0)continue;
  const tide=tidalResponse(body,other,delta.map(v=>v*149597870.7));
  if(tide&&tide.stress>(strongest?.stress||0))strongest=tide;
 }
 return strongest;
}
function impactStrain(effect,age,reduced=false){
 if(!effect?.giant||effect.grazing||reduced||age<=0||age>=14)return 0;
 const t=age/(effect.relaxation||1);
 const compression=(t/.8)**2*Math.exp(2-2*t/.8);
 const rebound=t>1.3?((t-1.3)/1.5)**2*Math.exp(2-2*(t-1.3)/1.5)*.18:0;
 return .095*Math.min(1,(effect.contactScale||.08)*2+.2)*(effect.strength??Math.min(1,effect.power||0))*
  (1-.56*(effect.obliquity||0)**2)*(compression-rebound)*(1-ease01((age-10)/4));
}

function mergingFrame(effect,body,now){
 const source=effect?.projectile;
 if(!source)return null;
 const record=effect.event.pre_contact?.target;
 const hostRadius=record?.radius_km||body.radius,hostMass=record?.mass_solar||body.mass;
 const seconds=(now-effect.born)/1000;
 const duration=Math.max(1.4,Math.min(4,2.8*Math.sqrt(source.radius/hostRadius/.27)*Math.sqrt(12/Math.max(1,effect.event.speed_kms||12))));
 const t=seconds/duration;
 if(t<0||t>=1)return null;
 const settling=1-ease01(t),radius=body.radius+(hostRadius-body.radius)*settling;
 const ratio=source.radius/radius;
 // The engine moves the survivor to the barycenter at contact. Retain the
 // original spacing on screen while the two large silhouettes coalesce.
 const fraction=hostMass+source.mass>0?source.mass/(hostMass+source.mass):.5;
 const offset=(hostRadius+source.radius)*fraction*settling;
 const drift=effect.obliquity||0,compression=ease01(t/.64);
 const tide=window.OrbitaCollisions.tideSettings;
 const stress=window.OrbitaCollisions.tideStress(source,{mass:hostMass,radius:hostRadius},(source.radius+hostRadius)*(1+1e-6));
 const axial=(1+tide.maxStretch*stress)*(1-compression)+.48*compression;
 const remaining=1-.88*ease01((t-.30)/.70);
 return {radius,offset,shape:[1+ratio*(1-2.25*t),ratio*drift*(1.45*t-.6*t*t),
  ratio*remaining*axial,ratio*remaining/Math.sqrt(axial)]};
}

function dot3(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
function cross3(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
function unit3(a){const length=Math.hypot(...a)||1;return a.map(v=>v/length);}
function impactBasis(point){const normal=unit3(point),tangent=unit3(cross3(normal,Math.abs(normal[2])<.9?[0,0,1]:[0,1,0]));return {normal,tangent,across:cross3(normal,tangent)};}
function randomImpact(i){const x=Math.sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x);}
function ejectaGravity(effect){return Math.max(.5,Math.min(2,Math.sqrt((effect?.gravity||9.81)/9.81)));}
function ejectaPosition(effect,age,index){
 const scale=effect.scale||.035,seed=randomImpact(index),delay=.05+randomImpact(index+70)*.35,t=age-delay;
 if(t<=0)return null;
 const gravity=scale*4*ejectaGravity(effect);
 const upward=scale*(3+seed*7);
 const flow=index>=12&&index%3===0&&effect.streamDirection;
 const radial=flow?dot3(flow,effect.point):1;
 const sideways=flow?upward/Math.max(.01,radial):scale*(1.5+randomImpact(index+20)*4),height=upward*t-.5*gravity*t*t;
 if(height<=0)return null;
 const frame=impactBasis(effect.point),azimuth=index*2.399963+seed*.4;
 const drift=effect.obliquity||0;
 const lateral=flow?flow.map((v,k)=>v-frame.normal[k]*radial):frame.tangent.map((v,k)=>v*Math.cos(azimuth)+frame.across[k]*Math.sin(azimuth)+(effect.tangent?.[k]||0)*drift*1.6);
 const length=Math.hypot(...lateral),angle=sideways*t*length,tangent=lateral.map(v=>v/(length||1));
 const direction=frame.normal.map((v,k)=>v*Math.cos(angle)+tangent[k]*Math.sin(angle));
 return {position:direction.map(v=>v*(1+height)),height,progress:t/(2*upward/gravity),seed};
}
function giantSolidEjecta(effect,material){
 if(!(effect.event.ejected_mass_solar>0))return false;
 if(material!=='gas')return true;
 if(effect.projectile)return !window.OrbitaLab.giant(effect.projectile);
 const source=effect.event.pre_contact?.projectile;
 if(!source)return false;
 return !window.OrbitaLab.giant({kind:'planet',radius:source.radius_km,mass:source.mass_solar,exoplanet_class:source.composition});
}
function ejectaLanding(effect,index){
 const scale=effect.scale||.035,seed=randomImpact(index);
 const gravity=scale*4*ejectaGravity(effect);
 const flight=2*scale*(3+seed*7)/gravity,delay=.05+randomImpact(index+70)*.35;
 const sample=ejectaPosition(effect,delay+flight-1e-6,index);
 return {age:delay+flight,position:unit3(sample.position),seed};
}
// Thin ejecta curtains follow ballistic motion on the sphere, with ragged fingers.
function ejectaCurtain(effect,age,phase,layer=1,frame=impactBasis(effect.point)){
 if(age<=0||age>=3.8)return null;
 const scale=effect.scale||.035;
 const azimuth=frame.tangent.map((v,k)=>v*Math.cos(phase)+frame.across[k]*Math.sin(phase));
 const bias=effect.tangent?dot3(azimuth,effect.tangent)*(effect.obliquity||0):0;
 const fold=.5+.5*Math.sin(phase*11+1.9*Math.sin(phase*3)+.7*Math.cos(phase*7));
 const angle=scale*(.48+age*(1.05+layer*(1.32+.55*fold)))*(1+bias*.65);
 const height=scale*layer*Math.max(0,age*(2.6+2.6*fold-1.45*ejectaGravity(effect)*age));
 return frame.normal.map((v,k)=>(1+height)*(v*Math.cos(angle)+azimuth[k]*Math.sin(angle)));
}
function clipToHorizon(hidden,exposed){
 // Clip the strip where it emerges from behind the globe's horizon.
 let lo=0,hi=1;
 for(let step=0;step<6;step++){
  const t=(lo+hi)*.5;
  if(isVisiblePoint(hidden.map((v,k)=>v+(exposed[k]-v)*t)))hi=t;else lo=t;
 }
 for(let k=0;k<3;k++)hidden[k]+=(exposed[k]-hidden[k])*hi;
}
// Sort the translucent folds from back to front in the current view.
function drawEjectaCurtain(g,effect,age,material,base,project,screen,lowDetail){
 const count=lowDetail?48:96,frame=impactBasis(effect.point);
 const fade=ease01(age/.18)*(1-ease01((age-1.25)/2.55))*Math.min(1,effect.power);
 const water=material==='water',airless=material==='vacuum';
 const panels=[];
 let previous;
 for(let j=0;j<=count;j++){
  const phase=j/count*Math.PI*2;
  const foot=project(ejectaCurtain(effect,age,phase,0,frame)),lip=project(ejectaCurtain(effect,age,phase,1,frame));
  const footVisible=isVisiblePoint(foot),lipVisible=isVisiblePoint(lip);
  if(footVisible&&!lipVisible)clipToHorizon(lip,foot);
  if(lipVisible&&!footVisible)clipToHorizon(foot,lip);
  const section={foot:screen(foot),lip:screen(lip),z:lip[2],visible:footVisible||lipVisible,aloft:Math.hypot(...lip)>1.00001};
  if(previous?.visible&&section.visible&&(previous.aloft||section.aloft))panels.push({a:previous,b:section,depth:previous.z+section.z,phase});
  previous=section;
 }
 panels.sort((a,b)=>a.depth-b.depth);
 g.save();g.lineJoin='round';g.lineCap='round';
 const hot=Math.exp(-age*1.8);
 g.fillStyle=water?'#a3daea':airless?'#b8aa99':'#c49a74';
 g.strokeStyle=water?'#e2fbff':`rgb(255,${Math.round(183+43*hot)},${Math.round(121+32*hot)})`;
 g.lineWidth=Math.max(.5,Math.min(2,base*.035));
 for(const {a,b,phase} of panels){
  const rib=.5+.5*Math.cos(phase*19+1.6*Math.sin(phase*5));
  g.globalAlpha=fade*(.06+.28*rib);
  g.beginPath();g.moveTo(...a.foot);g.lineTo(...a.lip);g.lineTo(...b.lip);g.lineTo(...b.foot);g.closePath();g.fill();
  g.globalAlpha=fade*(water?.48:.18+.34*hot)*rib;
  g.beginPath();g.moveTo(...a.lip);g.lineTo(...b.lip);g.stroke();
 }
 g.restore();
}
// Great-circle front: used by the GPU scene overlay.
function impactFront(effect,age,phase){
 if(age<0||age>=18)return null;
 const frame=impactBasis(effect.point),scale=effect.scale||.035;
 const angle=Math.min(Math.PI*.85,scale*(1+5*Math.sqrt(age+.001)));
 const ripple=1+.018*Math.sin(phase*13+age*.7)+.012*Math.sin(phase*23-age);
 const a=angle*ripple,height=1.002+scale*.025*Math.exp(-age*.5);
 return frame.normal.map((v,k)=>height*(v*Math.cos(a)+(frame.tangent[k]*Math.cos(phase)+frame.across[k]*Math.sin(phase))*Math.sin(a)));
}
function isVisiblePoint(q){const r2=q[0]*q[0]+q[1]*q[1];return r2>=1||q[2]>=Math.sqrt(1-r2)-.003;}

// Cached geography already includes the initial oceans. Flood only the remaining
// dry fraction, so full liquid coverage can still submerge every continent.
function surfaceFlood(body,metrics){
 const area=4*Math.PI*(body.radius*1000)**2;
 const baseline=Math.min(1,(body.environment?.base_water_liters||0)/1000/(area*3800));
 return Math.max(0,Math.min(1,(metrics.coverage-baseline)/Math.max(1e-9,1-baseline)));
}
function surfaceClimate(body){
 const metrics=window.OrbitaLab?.analyse(body,{time:0,bodies:[]});
 const water=metrics?.supported&&!metrics.pending?surfaceFlood(body,metrics):0;
 return [water,metrics?.ice_coverage||0,civilizationAppearance(body,metrics).vegetation];
}
function civilizationAppearance(body,metrics){
 const e=body.environment,c=e?.civilization;
 if(!c)return {vegetation:body.name==='Terra'?1:0,cities:0,dust:0,damage:0};
 const m=metrics??window.OrbitaLab?.analyse(body,{time:0,bodies:[]}),wet=m&&!m.pending?Math.min(1,m.liquid_liters/Math.max(1,4*Math.PI*(body.radius*1000)**2*10000)):0;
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
 if(p.ringCount)return {yaw:.35,pitch:1.1,zoom:1};
 if(p.type===4)return {yaw:.35,pitch:-.38,zoom:1};
 let feature=null;
 if(p.type===3)feature=[-1.,-.18];
 else if(p.type===5)feature=[.55,-.13];
 else if(p.type===8)feature=[.9,-.15];
 else if(p.type===2&&p.seed===0)feature=[.15,.12];
 else if(p.type===13&&p.style===3)feature=[.4,-.75];
 if(!feature)return {yaw:.35,pitch:.28,zoom:1};
 const [lon,lat]=feature,world=surfaceToWorld(body,[Math.cos(lon)*Math.cos(lat),Math.sin(lon)*Math.cos(lat),Math.sin(lat)],time);
 return {yaw:Math.atan2(world[0],world[1]),pitch:Math.asin(Math.max(-1,Math.min(1,world[2]))),zoom:1};
}

// Deterministic star groups: one fill per group, no per-frame random generation.
const starGroups=Array.from({length:12},(_,group)=>{
 const hash=n=>{const v=Math.sin(n)*43758.5453;return v-Math.floor(v);};
 return Array.from({length:group<8?64:8},(_,i)=>({x:hash(i*127.1+group*91.7+3),y:hash(i*311.7+group*43.1+7)}));
});
function drawStarfield(g,width,height,yaw=0,pitch=0,density=1){
 const colors=['177,202,255','218,231,255','255,228,193','255,199,153'];
 g.save();
 for(let group=0;group<starGroups.length;group++){
  const tier=Math.floor(group/4),radius=[.45,.72,1.15][tier];
  g.fillStyle=`rgba(${colors[group%4]},${[.22,.43,.78][tier]})`;g.beginPath();
  const points=starGroups[group],count=Math.ceil(points.length*density);
  for(let i=0;i<count;i++){
   const s=points[i],x=((s.x+yaw*.008)%1+1)%1*width,y=((s.y+pitch*.01)%1+1)%1*height;
   g.moveTo(x+radius,y);g.arc(x,y,radius,0,Math.PI*2);
  }g.fill();
 }
 // Only a few bright stars receive a soft optical halo.
 for(const s of starGroups[11].slice(0,Math.ceil(4*density))){
  const x=((s.x+yaw*.008)%1+1)%1*width,y=((s.y+pitch*.01)%1+1)%1*height;
  const glow=g.createRadialGradient(x,y,0,x,y,7);
  glow.addColorStop(0,'#dbeaff60');glow.addColorStop(.25,'#a6caff20');glow.addColorStop(1,'#a6caff00');
  g.fillStyle=glow;g.fillRect(x-7,y-7,14,14);
 }
 g.restore();
}

function drawBackdrop(g,width,height){
 const glow=g.createRadialGradient(width*.48,height*.52,0,width*.5,height*.5,Math.max(width,height)*.68);
 glow.addColorStop(0,'#142536');glow.addColorStop(.58,'#0b1623');glow.addColorStop(1,'#060d16');
 g.fillStyle=glow;g.fillRect(0,0,width,height);
 g.save();
 drawStarfield(g,width,height,0,0,.35);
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
 // Keep pitch continuous across poles and full turns for drag, keys and inertia.
 change(view){this.options.change({...view,yaw:Math.atan2(Math.sin(view.yaw),Math.cos(view.yaw)),zoom:Math.max(1,Math.min(12,view.zoom||1))});}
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
  this.change(rotateView(view,yaw,pitch));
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
  this.change(rotateView(view,this.velocity[0]*distance,this.velocity[1]*distance));
  this.velocity=this.velocity.map(v=>v*decay);if(!this.moving)this.stop();
 }
 key(e){
  const step=(e.shiftKey?3:12)*Math.PI/180;
  const moves={ArrowLeft:[step,0],ArrowRight:[-step,0],ArrowUp:[0,-step],ArrowDown:[0,step]};
  if(moves[e.key]){this.options.start?.();this.stop();const view=this.options.view();this.change(rotateView(view,...moves[e.key]));}
  else if(e.key==='+'||e.key==='='){this.options.start?.();this.zoomBy(1.2);}
  else if(e.key==='-'||e.key==='_'){this.options.start?.();this.zoomBy(1/1.2);}
  else if(e.key==='Home'||e.key==='0')this.options.reset?.();
  else return;
  e.preventDefault();e.stopPropagation?.();
 }
}


// Continuous ejecta flight in host-radius units and simulation days.
// The damped correction matches launch position/velocity and converges to the
// existing Kepler ring; cooling never controls translation.
function debrisFlight(packet,time,offset=0){
 if(packet.launch)return window.OrbitaCollisions.diskMotion(packet,time,offset).position.map(x=>x*(packet.radius_scale||1));
 const age=Math.max(0,time-packet.born),n=2*Math.PI/packet.period;
 const seed=packet.mean+n*packet.born,phase=seed+offset;
 const tau=packet.period*.12,decay=Math.exp(-age/tau);
 const normal=[packet.u[1]*packet.v[2]-packet.u[2]*packet.v[1],packet.u[2]*packet.v[0]-packet.u[0]*packet.v[2],packet.u[0]*packet.v[1]-packet.u[1]*packet.v[0]];
 const circular=n*packet.a,escape=circular*Math.sqrt(2*packet.a);
 const radial=escape*(.3+.13*Math.sin(seed*4.7+offset*3));
 const tangent=escape*(.55+.12*Math.cos(seed*2.1+offset));
 return packet.u.map((u,k)=>{
  const v=packet.v[k],z=normal[k],start=u;
  const initial=packet.a*(u*Math.cos(phase)+v*Math.sin(phase));
  const initialVelocity=circular*(-u*Math.sin(phase)+v*Math.cos(phase));
  const bias=packet.obliquity??1;
  const lateral=v*(bias+(1-bias)*Math.cos(phase))+z*(1-bias)*Math.sin(phase);
  const launchVelocity=u*radial+lateral*tangent+z*escape*.12*Math.sin(seed*3.1+offset*5);
  const correction=start-initial;
  const orbit=packet.a*(u*Math.cos(phase+n*(packet.orbitTime==null?age:packet.orbitTime-packet.born))+v*Math.sin(phase+n*(packet.orbitTime==null?age:packet.orbitTime-packet.born)));
  return orbit+(correction+(launchVelocity-initialVelocity+correction/tau)*age)*decay;
 });
}

// A deterministic Voronoi partition of the projectile image. Irregular plates
// meet exactly before separation, avoiding repeated triangular wheel spokes.
const PROJECTILE_CELLS=Array.from({length:12},(_,i)=>{
 const angle=i*2.399963+.27,r=Math.sqrt((i+.5)/12)*.88;return [Math.cos(angle)*r,Math.sin(angle)*r];
}).map((point,index,seeds)=>{
 let polygon=[[-1.1,-1.1],[1.1,-1.1],[1.1,1.1],[-1.1,1.1]];
 for(const [other,q] of seeds.entries()){
  if(other===index)continue;
  const normal=[q[0]-point[0],q[1]-point[1]],bound=(q[0]**2+q[1]**2-point[0]**2-point[1]**2)/2;
  const output=[],distance=p=>p[0]*normal[0]+p[1]*normal[1]-bound;
  for(let i=0;i<polygon.length;i++){
   const a=polygon[i],b=polygon[(i+1)%polygon.length],da=distance(a),db=distance(b);
   if(da<=0)output.push(a);
   if((da<=0)!==(db<=0)){const t=da/(da-db);output.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
  }polygon=output;
 }
 return polygon;
});

// Presentation-only fragments of the destroyed projectile. Deterministic in
// seconds, bounded, and tied to the real contact frame; no extra physical mass.
function giantShard(normal,tangent,ratio,seconds,index,obliquity=1){
 const across=unit3(cross3(normal,tangent)),seed=randomImpact(index+400);
 const angle=(index+.5)/12*Math.PI*2,t=Math.max(0,seconds),fade=1-ease01((t-.3)/2.2);
 const drift=(.12+seed*.5)*t;
 const position=normal.map((v,k)=>v*(1+ratio-ratio*t*.75)+
  ratio*(tangent[k]*(Math.cos(angle)*drift+t*.5*obliquity)+across[k]*Math.sin(angle)*drift));
 return {position,fade,spin:(seed-.5)*t*.7,angle,seed,polygon:PROJECTILE_CELLS[index%12]};
}

function debrisAccretion(packet,disk,time){
 const members=packet.group?disk.filter(p=>p.batch===packet.batch&&p.group===packet.group):[packet];
 const progress=packet.group?Math.max(0,Math.min(1,(time-packet.born)/packet.condense)):0;
 const t=Math.max(0,Math.min(1,(progress-.15)/.85)),fraction=t*t*(3-2*t);
 return {leader:members[0],fraction,radius:Math.cbrt(members.reduce((sum,p)=>sum+(p.chunk_radius||.07)**3,0)*fraction)};
}

// Hierarchical aggregation: eight seeds gather into four, two, then one.
// All stages are derived from saved simulation time; no frame-dependent state.
function debrisStructure(packet,disk,time){
 const base=debrisAccretion(packet,disk,time);
 if(packet.lunar){
  const fraction=packet.group?ease01((time-packet.born-packet.settle)/packet.settle):0;
  return {...base,mean:packet.mean,fraction,radius:(packet.chunk_radius||0)*Math.cbrt(fraction),mergerHeat:0,mergerWave:0};
 }
 if(!packet.group)return {...base,radius:0,mean:packet.mean};
 const members=disk.filter(p=>p.batch===packet.batch&&p.group===packet.group);
 const index=members.indexOf(packet),progress=Math.max(0,Math.min(1,(time-packet.born)/packet.condense));
 let volume=(packet.chunk_radius||.07)**3,mean=packet.mean,mergerHeat=0,mergerWave=0;
 const levels=Math.ceil(Math.log2(members.length));
 for(let level=0;level<levels;level++){
  const width=2**level,start=.3+level*.7/Math.max(1,levels),end=.3+(level+1)*.7/Math.max(1,levels);
  const block=Math.floor(index/(width*2))*width*2,receiver=members[block];
  const variation=.5+.5*Math.sin(block*12.7+packet.group*4.3);
  const from=start+(end-start)*.16*variation,to=end-(end-start)*.08*(1-variation);
  const t=Math.max(0,Math.min(1,(progress-from)/(to-from))),merge=ease01(t/.72),transfer=ease01((t-.65)/.35);
  if(index===block||index===block+width){
   const heat=Math.sin(Math.PI*transfer)*.7;if(heat>mergerHeat){mergerHeat=heat;mergerWave=transfer;}
  }
  if(index===block){
   const incoming=members.slice(block+width,block+width*2).reduce((sum,p)=>sum+(p.chunk_radius||.07)**3,0);
   volume+=incoming*transfer;
  }else if(index>=block+width){
   const delta=Math.atan2(Math.sin(receiver.mean-mean),Math.cos(receiver.mean-mean));
   mean+=delta*merge;if(index===block+width)volume*=1-transfer;
  }
 }
 return {...base,mean,mergerHeat,mergerWave,radius:Math.cbrt(Math.max(0,volume)*base.fraction)};
}

const DEBRIS_GRAINS=72;
function debrisGrain(packet,aggregation,time,index){
 const age=Math.max(0,time-packet.born),remaining=1-aggregation.fraction;
 const seed=packet.mean+2*Math.PI*packet.born/packet.period;
 const random=n=>{const v=Math.sin(index*127.1+seed*311.7+n*74.7)*43758.5453;return v-Math.floor(v);};
 const spread=random(1)*2-1;
 const delta=Math.atan2(Math.sin(aggregation.mean-packet.mean),Math.cos(aggregation.mean-packet.mean));
 const collected={...packet,mean:packet.mean+delta*aggregation.fraction};
 // Differential spreading of a plume into a broad orbital stream.
 const shear=spread*2.2*(1-Math.exp(-age/(packet.period*(.6+random(2)))));
 const launchSpread=packet.obliquity==null?0:spread*(1.1-.6*packet.obliquity)*Math.exp(-age/(packet.period*.16));
 const world=debrisFlight(collected,time,((index/DEBRIS_GRAINS-.5)*.8+launchSpread+shear)*remaining);
 const emerge=ease01(age/(packet.period*.12));
 // Late dust follows narrowing, three-dimensional feeding spirals around each seed.
 if(aggregation.fraction>.05&&packet.group){
  const nucleus=debrisFlight({...packet,mean:aggregation.mean},time);
  const gather=ease01((aggregation.fraction-.05)/.95),angle=seed+index*2.39996+(packet.orbitTime??time)/packet.period*6;
  const reach=packet.a*.24*(1-gather)*Math.sqrt(random(7));
  for(let k=0;k<3;k++)world[k]=world[k]*(1-gather)+(nucleus[k]+reach*(packet.u[k]*Math.cos(angle)+packet.v[k]*Math.sin(angle)))*gather;
 }
 const normal=[packet.u[1]*packet.v[2]-packet.u[2]*packet.v[1],packet.u[2]*packet.v[0]-packet.u[0]*packet.v[2],packet.u[0]*packet.v[1]-packet.u[1]*packet.v[0]];
 const vertical=(random(3)*2-1)*(.035+.25*Math.exp(-age/(packet.period*2)));
 const radial=spread*.065+Math.sin(((packet.orbitTime??time)-packet.born)/packet.period*2*Math.PI+seed+index)*.025;
 for(let k=0;k<3;k++)world[k]+=emerge*remaining*(world[k]*radial+normal[k]*vertical);
 return {world,remaining,heat:Math.exp(-age/(packet.settle*(.22+random(4)*.75))),size:.18+2.3*random(5)**6,seed:random(6)};
}
class PlanetRenderer{
 constructor(){
  this.qualityLevel=0;this.effectCost=8;this.fastFrames=0;this.impactVisuals=new Map();this.knownImpacts=new Set();this.lunarFlashes=new Map();this.knownContacts=new Set();this.rotationLocks=new Map();this.reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches||false;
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
   this.uniforms=Object.fromEntries(['uContactClimate','uImpactorClimate','uSlabCount','uEjectaSlabs[0]','uImpactorShape','uImpactorMaterial','uImpactorTint','uImpactorMap','uEjectaGravity','uGrazing','uAirFronts[0]','uAirChanges[0]','uImpactShape','uTide','uTideStress','uFractureSites[0]','uFractureHeat[0]','uRingCount','uWeatherTime','uSurface','uSurfaceReady','uPixelSize','uSurfaceSeed','uSurfaceStyle','uBiosphere','uCities','uDust','uCivilDamage','uExtent','uAir','uVolumeQuality','uZoom','uViewOffset','uType','uRotation','uTilt','uHasSun','uDetail','uEarthReady','uLabWater','uLabIce','uLabSteam','uLabHeat','uMelt','uResurfaced','uLunarTemp','uFragmentHeat','uCraterSites[0]','uCraterHeat[0]','uGiantVapor','uObliquity','uCraterDrift[0]','uBlastTangent','uBlastPoint','uGiantImpact','uBlastAge','uBlastPower','uBlastScale','uBlastMaterial','uAtmosphericImpact','uLight','uTint','uViewToWorld','uEarth'].map(key=>[key,gl.getUniformLocation(program,key)]));
   gl.activeTexture(gl.TEXTURE0);this.texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,this.texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([10,50,110,0]));
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   const texture=this.texture;
   const image=new Image();image.onload=()=>{if(this.texture!==texture||gl.isContextLost?.())return;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);this.earthReady=true;
    try{const width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;if(width&&height){const map=document.createElement('canvas');map.width=width;map.height=height;const context=map.getContext('2d');context.drawImage(image,0,0);this.earthPixels={width,height,data:context.getImageData(0,0,width,height).data};}}catch{}
   };image.src=window.ORBITA_PLANET_ASSETS?.earth||'';
   this.available=true;
  }catch(error){this.error=error.message;this.available=false;}
 }
 surfaceMap(body,forContact=false){
  const surfaces=window.ORBITA_PLANET_ASSETS?.surfaces||{},name=surfaceAliases[body.name]||body.name;
  const variants=['Lua','Mercúrio','Callisto','Ganymede'],p=profile(body);
  // Dense haze must still respond to atmosphere removal in the live shader.
  if(!this.available||(!forContact&&[3,4,6,7,8,14].includes(p.type)))return null;
  const generic=!profiles[name]&&body.exoplanet_class!=='gas'&&(body.kind==='moon'||body.kind==='planet');
  const key=surfaces[name]?name:generic?variants[Math.floor(p.seed*16)%variants.length]:name;
  const url=name==='Terra'?window.ORBITA_PLANET_ASSETS?.earth:surfaces[key];
  if(!url||typeof Image==='undefined')return null;
  let map=this.surfaceTextures.get(key);if(map)return map;
  const gl=this.gl,texture=gl.createTexture();map={texture,ready:false};this.surfaceTextures.set(key,map);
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

  };image.src=url;return map;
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
 rotationTime(body,time){return this.rotationLocks.get(body.id)?.time??this.playbackRotation?.get(body.id)??time;}
 observeImpacts(state,silent=false,silentContacts=silent,previousBodies){
  if(silent){this.impactVisuals.clear();this.knownImpacts.clear();this.rotationLocks.clear();}
  const now=visualNow(),incoming=state.bodies.filter(b=>b.kind==='asteroid'&&b.parent),pending=new Set(incoming.map(b=>b.parent));
  if(silentContacts){this.lunarFlashes.clear();this.knownContacts.clear();}
  const contacts=new Set();
  for(const host of state.bodies){
   let nextStart=now;
   for(const f of this.lunarFlashes.values())if(f.host===host.id)nextStart=Math.max(nextStart,f.start+(f.contact.survivor?1800:180));
   for(const contact of [...(host.lunar_contacts||[])].sort((a,b)=>a.time-b.time)){
    const key=host.id+'/'+contact.id+'/'+contact.time;contacts.add(key);
    if(!silentContacts&&!this.knownContacts.has(key)){
     this.lunarFlashes.set(key,{host:host.id,contact,start:nextStart});
     nextStart+=contact.survivor?1800:180;
    }
   }
  }
  this.knownContacts=contacts;
  for(const [key,f] of this.lunarFlashes)if(now-f.start>1800)this.lunarFlashes.delete(key);
  for(const id of pending){const body=state.bodies.find(b=>b.id===id);if(body)this.freezeRotation(body,state.time,'meteor');}
  for(const event of state.events||[]){
   if(this.knownImpacts.has(event.id))continue;
   this.knownImpacts.add(event.id);
   const body=state.bodies.find(b=>b.id===event.survivor);
   if(!silent&&body){
    if(!event.second_survivor)this.freezeRotation(body,event.time,'meteor');
    const effect=impactEffect(body,event,now);
    if(effect.giant&&!effect.grazing&&['planet','moon'].includes(body.kind)){
     const stream=body.impact_streams?.find(f=>f.born===event.time);
     if(stream)effect.streamDirection=worldToSurface(body,unit3(stream.launch),event.time);
     const source=previousBodies?.find(b=>b.id===event.removed);
     if(source&&['planet','moon'].includes(source.kind)){
      effect.projectile=source;
      effect.projectileClimate=surfaceClimate(source);
     }
    }
    if(!effect.giant&&this.incomingIds?.has(event.removed))effect.born-=IMPACT_LEAD*1000;
    this.impactVisuals.set(event.id,effect);
    if(event.second_survivor){
     const departing=state.bodies.find(b=>b.id===event.second_survivor);
     if(departing)this.impactVisuals.set(event.id+'/'+departing.id,impactEffect(departing,event,now));
    }
   }
  }
  this.incomingIds=new Set(incoming.map(b=>b.id));
  for(const [id,effect] of this.impactVisuals)if(now-effect.born>impactTiming(effect)||
    (effect.event.ejected_mass_solar>0&&state.time-effect.event.time>1))this.impactVisuals.delete(id);
  for(const id of this.rotationLocks.keys()){
   if(!state.bodies.some(b=>b.id===id)){this.rotationLocks.delete(id);continue;}
   if(!pending.has(id)&&!this.activeImpacts(id,now).length)this.resumeRotation(id,'meteor');
  }
  if(this.knownImpacts.size>100)this.knownImpacts=new Set((state.events||[]).map(e=>e.id));
 }
 activeImpacts(id,now=visualNow()){return [...this.impactVisuals.values()].filter(e=>(e.bodyId??e.event.survivor)===id&&now-e.born<impactTiming(e));}
 sceneImpacts(body,options){
  if(options.comparison)return [];
  const now=options.now??visualNow();
  if(options.replayImpact){
   const effect=options.replayImpact;
   return now-effect.born<impactTiming(effect)?[effect]:[];
  }
  return this.activeImpacts(body.id,now);
 }
 hasActiveEffects(id){return this.activeImpacts(id).length>0||[...this.lunarFlashes.values()].some(f=>f.host===id&&visualNow()-f.start<1800);}
 impactMaterial(body,point,event){
  const recorded=event?.pre_contact?.material;
  if(recorded==='water'||recorded==='gas')return recorded;
  const airless=(body.environment?.dry_pressure_bar??window.ORBITA_LAB_PROFILES?.[body.name]?.dry_pressure_bar??(['asteroid','comet','moon'].includes(body.kind)?0:1))<.02;
  if(['rock','metal','ice','mixed'].includes(recorded))return airless?'vacuum':'rock';
  if(body.environment?.model==='giant'||[3,4,7,8].includes(profile(body).type))return 'gas';
  if(body.environment&&window.OrbitaLab){const metrics=window.OrbitaLab.analyse(body,{time:0,bodies:[]});if(metrics.supported&&!metrics.pending&&surfaceFlood(body,metrics)>=.9999)return 'water';}
  if(body.name==='Terra'&&this.earthPixels){
   const {width,height,data}=this.earthPixels,p=unit3(point);
   const x=Math.min(width-1,Math.max(0,Math.floor((Math.atan2(p[1],p[0])/(2*Math.PI)+.5)*width)));
   const y=Math.min(height-1,Math.max(0,Math.floor((.5-Math.asin(Math.max(-1,Math.min(1,p[2])))/Math.PI)*height))),i=(y*width+x)*4;
   return data[i+2]>data[i+1]*1.18?'water':'rock';
  }
  if(airless)return 'vacuum';
  return 'rock';
 }
 impactView(body,now=visualNow(),projectile=null){
  const effects=this.activeImpacts(body.id,now);
  const effect=(projectile?effects.filter(e=>e.event.removed===projectile):effects).at(-1);if(!effect||effect.giant)return null;
  const normal=surfaceToWorld(body,effect.point,this.rotationTime(body,effect.event.time));
  const yaw=Math.atan2(normal[0],normal[1]),pitch=Math.asin(Math.max(-1,Math.min(1,normal[2])))-1.05,m=viewMatrix(yaw,pitch);
  const centre=[dot3(normal,m.slice(0,3)),dot3(normal,m.slice(3,6))+.085];
  const age=impactAge(effect,now);
  const stage=age<0?'APROXIMAÇÃO':age<.22?'CONTATO':age<1.5?'ESCAVAÇÃO E EJEÇÃO':age<7?(this.impactMaterial(body,effect.point,effect.event)==='vacuum'?'EJEÇÃO E EXPANSÃO DO VAPOR':'ASCENSÃO DA PLUMA'):age<14?'QUEDA DO MATERIAL':'CRATERA E RESÍDUOS';
  return {effect,yaw,pitch,center:centre,zoom:Math.max(2.4,Math.min(10,.24/effect.scale)/(1+.6*ease01(age/6))),stage,age};
 }
 drawImpactOverlay(g,body,x,y,radius,options={}){
  if(!this.available)return;
  const now=options.now??visualNow(),time=options.time||0,spinTime=options.rotationTime??this.rotationTime(body,time),m=viewMatrix(options.yaw||0,options.pitch||0,options.roll||0),zoom=options.zoom||1,offset=options.center||[0,0];
  const effects=this.sceneImpacts(body,options);if(!effects.length)return;
  const rows=[0,3,6].map(i=>worldToSurface(body,m.slice(i,i+3),spinTime));
  const project=point=>rows.map(row=>dot3(row,point));
  const merging=!this.reducedMotion&&mergingFrame(effects.at(-1),body,now);
  if(merging)radius*=merging.radius/body.radius;
  const screen=q=>[x+(q[0]-offset[0])*radius*zoom,y-(q[1]-offset[1])*radius*zoom];
  for(const effect of effects){
   if(effect.grazing)continue;
   const age=impactAge(effect,now),power=effect.power,material=this.impactMaterial(body,effect.point,effect.event);
   const surface=project(effect.point);
   const visibleContact=isVisiblePoint(surface);
   const [sx,sy]=screen(surface),base=effect.scale*radius*zoom;
   if(effect.giant){
    // The actual body already reached the contact. Never replay a meteor head,
    // local plume or crater close-up over a planetary collision.
    const seconds=(now-effect.born)/1000;
    if(visibleContact&&seconds>=0&&seconds<4.5){
     const size=radius*zoom*effect.contactScale;
     const flash=(1-Math.exp(-seconds*38))*Math.exp(-seconds*1.7);
     g.save();g.globalCompositeOperation='lighter';
     glowDisc(g,sx,sy,Math.max(2,size*(.48+.85*ease01(seconds/.8))),flash*(this.reducedMotion?.06:.32));
     g.restore();
    }
    if(!this.reducedMotion&&seconds>0&&seconds<14&&effect.armPaths?.length&&giantSolidEjecta(effect,material)){
     this.drawImpactArm(g,effect,seconds,radius*zoom,project,screen);
    }
    if(seconds>0&&seconds<11&&!this.reducedMotion&&giantSolidEjecta(effect,material)){
     const blast={...effect,scale:Math.max(.12,effect.contactScale*.9)};
     const fade=(1-Math.exp(-seconds*5))*Math.exp(-seconds*.32);
     g.save();g.globalCompositeOperation='lighter';
     // Hot fragments with exposure along their own trajectory, not radial screen lines.
     for(let j=12;j<(this.qualityLevel===2?40:100);j++){
      const piece=ejectaPosition(blast,seconds*.75,j);if(!piece)continue;
      const q=project(piece.position);if(!isVisiblePoint(q))continue;
      const [px,py]=screen(q),prior=ejectaPosition(blast,Math.max(.001,seconds*.75-.045),j);
      const size=Math.max(.6,radius*zoom*(.0015+.006*piece.seed));
      if(prior){const pq=project(prior.position);if(isVisiblePoint(pq)){
       g.strokeStyle=`rgba(255,169,87,${fade*.6})`;g.lineWidth=size*.7;
       g.beginPath();g.moveTo(...screen(pq));g.lineTo(px,py);g.stroke();
      }}
      g.fillStyle=`rgba(255,227,174,${fade})`;g.beginPath();
      if(size<1.4)g.arc(px,py,size,0,Math.PI*2);
      else{
       // A tumbling slab shows its incandescent seam as it turns.
       const angle=piece.seed*8+seconds*(piece.seed-.5)*3;
       const ux=Math.cos(angle)*size,uy=Math.sin(angle)*size;
       const thickness=.32+.48*Math.abs(Math.cos(angle*1.6));
       const vx=-uy*thickness,vy=ux*thickness;
       g.moveTo(px-ux,py-uy);g.lineTo(px+vx,py+vy);
       g.lineTo(px+ux*1.4,py+uy*1.4);g.lineTo(px-vx*.6,py-vy*.6);g.closePath();
       g.fillStyle=`rgba(232,131,67,${fade})`;g.fill();
       g.beginPath();g.moveTo(px-ux,py-uy);g.lineTo(px+vx,py+vy);g.lineTo(px+ux,py+uy);
       g.fillStyle=`rgba(255,232,174,${fade})`;
      }
      g.fill();
     }
     g.restore();
    }
    if(seconds>0&&seconds<18&&!this.reducedMotion&&giantSolidEjecta(effect,material)){
     const returning={...effect,scale:Math.max(.12,effect.contactScale*.9)};
     g.save();g.globalCompositeOperation='lighter';
     for(let j=0;j<(this.qualityLevel===2?16:40);j++){
      const landing=ejectaLanding(returning,j),since=seconds*.75-landing.age;
      if(since<0||since>.42)continue;
      const q=project(landing.position);if(!isVisiblePoint(q))continue;
      const p=screen(q),fade=Math.sin(Math.PI*since/.42)*(1-seconds/18);
      glowDisc(g,p[0],p[1],Math.max(1,radius*zoom*(.012+landing.seed*.018)*(1+since*3)),fade*.35);
     }
     g.restore();
    }
    continue;
   }
   if(age<0){
    if(!this.reducedMotion){
     const drift=effect.obliquity||0,radial=Math.sqrt(Math.max(0,1-drift*drift));
     const point=effect.point.map((n,k)=>n*(1-age*1.7*radial)+age*1.7*drift*(effect.tangent?.[k]||0));
     const q=project(point);
     if(isVisiblePoint(q)){
      const head=screen(q),altitude=(Math.hypot(...point)-1)*body.radius;
      drawMeteorHead(g,head[0],head[1],sx-head[0],sy-head[1],Math.max(2,base*.12),now,false,entryStrength(body,altitude,effect.event.speed_kms));
     }
    }
    continue;
   }
   if(visibleContact&&age<.45){g.save();g.globalCompositeOperation='lighter';glowDisc(g,sx,sy,base*(2.5+age*7),Math.exp(-age*10)*power*(this.reducedMotion?.16:.85));g.restore();}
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
      const local=impactFront(effect,age,j/segments*Math.PI*2),q=project(local);
      if(!isVisiblePoint(q)){connected=false;continue;}
      const [px,py]=screen(q);if(connected)g.lineTo(px,py);else g.moveTo(px,py);connected=true;
     }g.stroke();
    }g.restore();
   }
   // Local incandescent fireball fades into the plume; no full-screen flash.
   if(visibleContact&&age<3&&!this.reducedMotion){
    g.save();g.globalCompositeOperation='lighter';
    const cooling=material==='water'?6:1.8;
    glowDisc(g,sx,sy,base*(1.1+Math.sqrt(age)*1.7),Math.exp(-age*cooling)*Math.min(1,power)*.4);
    g.restore();
   }
   if(!this.reducedMotion&&material!=='gas'&&base>=1&&age>0&&age<3.8){
    drawEjectaCurtain(g,effect,age,material,base,project,screen,this.qualityLevel===2);
   }
   // Splashes flatten toward the limb. Dry sites kick up a few secondary grains.
   if(!this.reducedMotion&&material!=='gas'&&age>.4&&age<13){
    g.save();
    const count=this.qualityLevel===2?24:72;
    for(let j=0;j<count;j++){
     const landing=ejectaLanding(effect,j),t=age-landing.age;
     if(t<0||t>1.1)continue;
     const q=project(landing.position.map(v=>v*1.003));if(!isVisiblePoint(q))continue;
     const p=screen(q),fade=(1-t/1.1)*(.3+landing.seed*.4);
     if(material==='water'){
      g.strokeStyle=`rgba(201,239,255,${fade})`;g.lineWidth=Math.max(.5,base*.025);
      const ripple=Math.max(.5,base*(.025+t*.18));
      g.beginPath();g.ellipse(p[0],p[1],ripple,ripple*Math.min(1,Math.abs(q[2])),Math.atan2(q[0],q[1]),0,Math.PI*2);g.stroke();
     }else{
      const frame=impactBasis(landing.position);
      g.fillStyle=`rgba(193,181,163,${fade})`;
      for(let grain=0;grain<4;grain++){
       const bearing=2*Math.PI*randomImpact(j*4+grain),lift=t*(.75+landing.seed-t*ejectaGravity(effect));
       if(lift<=0)continue;
       const dust=project(frame.normal.map((n,k)=>n*(1+effect.scale*lift)+effect.scale*t*.9*(frame.tangent[k]*Math.cos(bearing)+frame.across[k]*Math.sin(bearing))));
       if(!isVisiblePoint(dust))continue;
       const [px,py]=screen(dust);g.beginPath();g.arc(px,py,Math.max(.45,Math.min(2,base*.022)),0,Math.PI*2);g.fill();
      }
     }
    }
    g.restore();
   }
   // Actual 3D ballistic arcs with curvature and planet occlusion.
   if(!this.reducedMotion&&material!=='gas')for(let j=0;j<Math.min(this.qualityLevel===2?48:240,Math.round(80+110*power));j++){
    const debris=ejectaPosition(effect,age,j);if(!debris)continue;
    const q=project(debris.position);if(!isVisiblePoint(q))continue;
    const [px,py]=screen(q),water=material==='water';
    const size=Math.max(.45,Math.min(4,base*(.01+debris.seed**3*.055)));
    // Only a fraction of rocky ejecta is melt. Fine droplets cool first.
    const heat=water?0:randomImpact(j+230)*Math.exp(-age/(.32+debris.seed*1.3));
    g.save();
    if(heat>.17||water){
     g.globalCompositeOperation=water?'source-over':'lighter';
     g.strokeStyle=water?`rgba(211,232,239,${.32*(1-debris.progress)})`:`rgba(255,171,88,${heat*.72})`;
     g.lineWidth=Math.max(.45,size*.65);
     const past=ejectaPosition(effect,age-(water?.025:.10*heat),j);
     if(past){
      const tail=project(past.position);
      if(isVisiblePoint(tail)){g.beginPath();g.moveTo(...screen(tail));g.lineTo(px,py);g.stroke();}
     }
    }
    g.globalCompositeOperation='source-over';g.globalAlpha=.62+.32*debris.seed;
    const mineral=120+Math.floor(debris.seed*57);
    g.fillStyle=water?'#cfe8ed':heat>.30?'#ffbc79':`rgb(${mineral+12},${mineral+4},${mineral-6})`;
    g.beginPath();
    if(water||size<1.15)g.arc(px,py,size,0,Math.PI*2);
    else{
     const spin=debris.seed*8+age*(debris.seed-.5)*3,dx=Math.cos(spin)*size,dy=Math.sin(spin)*size;
     g.moveTo(px-dx-dy*.32,py-dy+dx*.32);g.lineTo(px+dx*.45-dy*.56,py+dy*.45+dx*.56);
     g.lineTo(px+dx,py+dy);g.lineTo(px+dy*.55,py-dx*.55);g.closePath();
    }
    g.fill();
    g.restore();
   }

  }
 }
 drawOrbitalMirrors(g,body,x,y,radius,options={}){
  const gain=body.environment?.mirror_gain_percent;
  if(!(gain>0))return;
  const count=2*Math.ceil(gain/100),scale=radius*(options.zoom||1);
  const orbit=Math.max(10,scale*1.38),size=Math.max(2.3,Math.min(14,scale*.083));
  const center=options.center||[0,0],view=viewMatrix(options.yaw||0,options.pitch||0,options.roll||0);
  const phase=this.reducedMotion||options.comparison||options.bake?0:(options.now??visualNow())*.00012;
  for(let i=0;i<count;i++){
   const angle=phase+i*2*Math.PI/count;
   const point=[Math.cos(angle),.8*Math.sin(angle),.6*Math.sin(angle)];
   const dx=orbit*dot3(point,view.slice(0,3)),dy=orbit*dot3(point,view.slice(3,6));
   if(dot3(point,view.slice(6,9))<0&&Math.hypot(dx,dy)<scale+size)continue;
   g.save();
   g.translate(x+dx-center[0]*scale,y-dy+center[1]*scale);
   g.rotate(-.42);
   g.fillStyle='#92ddf3';g.fillRect(-size,-size*.58,size*2,size*1.16);
   g.strokeStyle='#ffdfa2';g.lineWidth=1;g.strokeRect(-size,-size*.58,size*2,size*1.16);
   g.strokeStyle='#fff';g.beginPath();g.moveTo(-size*.7,size*.36);g.lineTo(size*.05,-size*.36);g.stroke();
   g.restore();
  }
 }
 drawInfrastructure(g,body,x,y,radius,options={}){
  if(radius<8)return;
  const projects=options.spaceProjects||body.environment?.civilization?.space?.projects;if(!projects)return;
  // Display-time animation stays legible during slow simulation and pause, like clouds.
  // Comparison/baked views and reduced-motion preferences retain a fixed arrangement.
  const clock=this.reducedMotion||options.comparison||options.bake?0:(options.now??visualNow())/1000;
  const m=viewMatrix(options.yaw||0,options.pitch||0,options.roll||0),stellar=body.kind==='star';
  if(stellar){
   // The seed station is visible immediately; industrial modules grow with the works.
   if(projects.outpost)this.drawInfrastructure(g,{kind:'planet'},x,y,radius*1.45,{...options,spaceProjects:{satellites:1/7,orbital:projects.industry||0}});
   if(projects.shipyard){
    g.save();g.strokeStyle='#ffd995';g.fillStyle='#befff0';g.lineWidth=2;
    const dockX=x+radius*2.3,dockY=y-radius*.7;
    g.strokeRect(dockX-10,dockY-6,20,12);
    for(let i=0;i<3;i++){const sx=dockX+16+i*10,sy=dockY-i*6;g.beginPath();g.moveTo(sx+5,sy);g.lineTo(sx-4,sy-3);g.lineTo(sx-4,sy+3);g.closePath();g.fill();}
    g.restore();
   }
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
 projectileImage(body,options){
  if(this.projectileSprite?.id===body.id)return this.projectileSprite;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const g=canvas.getContext?.('2d');if(!g||!this.available)return null;
  this.draw(g,{...body,impact_disk:[]},128,128,112,{...options,comparison:true,fragmentHeat:0,pixelRatio:1});
  this.projectileSprite={id:body.id,canvas};return this.projectileSprite;
 }
 drawGenesis(g,body,bodies,x,y,radius,options={}){
  const m=viewMatrix(options.yaw||0,options.pitch||0,options.roll||0);
  const project=p=>[0,1,2].map(k=>dot3(p,m.slice(k*3,k*3+3)));
  const disk=options.disk||body.impact_disk||[],time=options.time||0;
  const batches=new Set(disk.map(p=>p.batch));
  const oldDisk=(body.impact_disk||[]).filter(p=>!batches.has(p.batch));
  const displayed={...body,impact_disk:[...oldDisk,...disk].filter(p=>!p.group||time-p.born<p.condense).map(p=>({...p,orbitTime:options.orbitTime}))};
  const companions=[],shards=[],age=options.contactSeconds;
  if(age==null)options={...options,approachBodies:bodies};
  if(options.thermalStart&&body.environment&&!body.environment.impact_thermal&&age>=0&&age<10){
   const t=ease01(age/10);
   displayed.environment={...body.environment,
    temperature_k:Math.exp(Math.log(Math.max(1,options.thermalStart.temperature))*(1-t)+Math.log(Math.max(1,body.environment.temperature_k))*t),
    impact_dust:options.thermalStart.dust+((body.environment.impact_dust||0)-options.thermalStart.dust)*t};
  }
  for(const source of bodies.filter(b=>b.id===options.departing||(b.parent===body.id&&!b.debris&&(b.disruptive||b.impact_origin&&(b.impact_origin.birth_a||!batches.has(b.impact_origin.batch)))))){
   const q=project(source.position.map((v,k)=>(v-body.position[k])*149597870.7/body.radius));
   companions.push({body:source,q,size:radius*source.radius/body.radius});
  }
  if(options.projectile&&!this.sceneImpacts(body,options).at(-1)?.projectile&&age>=0&&age<2.5&&!this.reducedMotion){
   const image=this.projectileImage(options.projectile,options);
   if(image){
    const normal=options.contactNormal||[1,0,0],effect=this.sceneImpacts(body,options).at(-1);
    const tangent=effect?.tangent?surfaceToWorld(body,effect.tangent,effect.event.time):(disk[0]?.v||impactBasis(normal).tangent);
    for(let i=0;i<12;i++){
     const piece=giantShard(normal,tangent,options.projectile.radius/body.radius,age,i,effect?.obliquity);
     shards.push({...piece,index:i,q:project(piece.position),image:image.canvas,size:radius*options.projectile.radius/body.radius*(1-ease01(age/3)*.55)});
    }
   }
  }else this.projectileSprite=null;
  const formedGroups=new Map();
  for(const packet of disk)if(packet.group&&!formedGroups.has(packet.batch+':'+packet.group))formedGroups.set(packet.batch+':'+packet.group,packet);
  for(const packet of formedGroups.values()){
   const group=packet.group;if(packet.lunar||time-packet.born<packet.condense)continue;
   const moon=bodies.find(b=>b.parent===body.id&&!b.debris&&
    (b.impact_origin?b.impact_origin.batch===packet.batch&&b.impact_origin.group===group:b.id===packet.batch+'-'+group*8));if(!moon)continue;
   const heat=moon.environment?.impact_thermal?Math.max(0,Math.min(1,(moon.environment.temperature_k-1400)/600)):.16*Math.exp(-(time-packet.born-packet.condense)/Math.max(1,packet.condense*.08));
   companions.push({body:{...moon,rotation_period_days:packet.period},q:project(debrisFlight({...packet,orbitTime:options.orbitTime},time)),size:radius*moon.radius/body.radius,heat,materialTime:options.orbitTime??time});
  }
  const paint=c=>{
   const cx=x+c.q[0]*radius,cy=y-c.q[1]*radius;
   if(c.heat>.02&&!this.reducedMotion){g.save();g.globalCompositeOperation='lighter';glowDisc(g,cx,cy,Math.max(4,c.size*4),c.heat*.5);g.restore();}
   this.draw(g,c.body,cx,cy,Math.max(2,c.size),{...options,time:c.materialTime??time,comparison:c.body.id!==options.departing,replayImpact:undefined,fragmentHeat:c.body.environment?.impact_thermal?0:c.heat||0,disk:undefined});
  };
  const shatter=c=>{
   const cx=x+c.q[0]*radius,cy=y-c.q[1]*radius;
   g.save();g.translate(cx,cy);g.rotate(c.spin);g.globalAlpha=c.fade;
   const path=()=>{g.beginPath();c.polygon.forEach((p,i)=>i?g.lineTo(p[0]*c.size,p[1]*c.size):g.moveTo(p[0]*c.size,p[1]*c.size));g.closePath();};
   path();g.clip();g.beginPath();g.arc(0,0,c.size,0,Math.PI*2);g.clip();
   const extent=c.size*256/112;g.drawImage(c.image,-extent/2,-extent/2,extent,extent);
   g.globalCompositeOperation='lighter';g.strokeStyle=`rgba(255,172,81,${Math.min(.5,age*.8)})`;g.lineWidth=Math.max(.55,c.size*.015);path();g.stroke();g.restore();
  };
  for(const c of companions.filter(c=>c.q[2]<0))paint(c);
  for(const c of shards.filter(c=>c.q[2]<0))shatter(c);
  this.draw(g,displayed,x,y,radius,options);
  for(const c of companions.filter(c=>c.q[2]>=0))paint(c);
  for(const c of shards.filter(c=>c.q[2]>=0))shatter(c);
  this.drawImpactOverlay(g,body,x,y,radius,options);
  g.save();g.font='11px system-ui';g.fillStyle='#d9e4e9';
  if(age==null||age>12)for(const c of companions){if(c.q[2]<0&&Math.hypot(c.q[0],c.q[1])<1)continue;
   const px=x+c.q[0]*radius+c.size+10;
   g.textAlign=px>x*1.65?'right':'left';
   g.fillText(c.body.name,px>x*1.65?x+c.q[0]*radius-c.size-10:px,y-c.q[1]*radius+4);
  }g.restore();
 }
 drawIncoming(g,body,bodies,x,y,radius,options={}){
  const m=viewMatrix(options.yaw||0,options.pitch||0,options.roll||0),now=options.now??visualNow();
  const time=options.time||0,spin=options.rotationTime??this.rotationTime(body,time);
  const project=vector=>{
   const world=surfaceToWorld(body,worldToSurface(body,vector,time),spin);
   return [0,3,6].map(i=>dot3(world,m.slice(i,i+3)));
  };
  const scale=radius*(options.zoom||1),center=options.center||[0,0];
  for(const meteor of bodies.filter(b=>b.parent===body.id&&b.kind==='asteroid')){
   const q=project(meteor.position.map((v,k)=>(v-body.position[k])*149597870.7/body.radius));
   if(Math.hypot(...q)>80||!isVisiblePoint(q))continue;
   const velocity=project(unit3(meteor.velocity.map((v,k)=>v-body.velocity[k])));
   const size=Math.max(1.4,scale*meteor.radius/body.radius);
   drawMeteorHead(g,x+(q[0]-center[0])*scale,y-(q[1]-center[1])*scale,velocity[0],-velocity[1],size,now,this.reducedMotion,incomingStrength(body,meteor));
  }
 }

 weatherTime(body,options={}){
  if(this.reducedMotion||options.bake||options.comparison)return 0;
  return (options.now??visualNow())/1000;
 }
 weatherFrame(body,now=visualNow()){
  if(!body||this.reducedMotion)return 0;
  return [1,3,4,6,7,8,9,14].includes(profile(body).type)?Math.floor(now/66):0;
 }
 // One small procedural sprite per material, reused for every dust parcel.
 // Its opacity carries grainy, irregular density; there is no opaque fog or shadow.
 debrisDustSprite(hot){
  const key=hot?'hot':'mineral';this.debrisSprites??=new Map();
  if(this.debrisSprites.has(key))return this.debrisSprites.get(key);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const g=canvas.getContext?.('2d');if(!g?.createImageData||!g.putImageData)return null;
  const image=g.createImageData(64,64),color=hot?[255,168,88]:[208,195,174];
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
   const u=(x-31.5)/31.5,v=(y-31.5)/31.5,r=u*u+v*v;
   const cloud=.7+.18*Math.sin(u*12+Math.sin(v*9))+.12*Math.sin(v*19+u*7);
   const grain=.72+.28*randomImpact(x+y*64+581);
   const alpha=Math.max(0,1-r)**2*cloud*grain;
   const offset=(y*64+x)*4;
   for(let k=0;k<3;k++)image.data[offset+k]=color[k];image.data[offset+3]=Math.round(alpha*255);
  }
  g.putImageData(image,0,0);this.debrisSprites.set(key,canvas);return canvas;
 }
 drawImpactArm(g,effect,seconds,scale,project,screen){
  const dust=this.debrisDustSprite(false),warm=this.debrisDustSprite(true);
  if(!dust||!warm)return;
  const strength=ease01((effect.obliquity-.02)/.32)*ease01(seconds/1.5)*(1-ease01((seconds-9)/5));
  const across=cross3(effect.point,effect.tangent),count=this.qualityLevel>1?48:96;
  g.save();
  for(const {kind,points} of effect.armPaths){
   // A finite launch interval feeds the base while the oldest dust moves ahead.
   // Each parcel keeps its seed as it travels, leaving persistent gaps when cool.
   for(let i=0;i<count;i++){
    const rank=i/count,parcel=this.qualityLevel>1?i*2:i,seed=randomImpact(parcel+93),flight=seconds-.12-rank*6.2;
    const sample=flight*4,index=Math.floor(sample);
    if(index<0||index+1>=points.length)continue;
    const spread=ease01(flight/3)*(.05+.12*effect.contactScale);
    const side=(seed-.5)*spread,rough=(randomImpact(parcel+312)-.5)*spread;
    const point=points[index].map((v,k)=>(v+(points[index+1][k]-v)*(sample-index))*(1+rough)+across[k]*side);
    const q=project(point);
    if(!isVisiblePoint(q))continue;
    const [x,y]=screen(q),size=Math.max(.9,scale*(.048+.11*effect.contactScale)*(.72+.6*seed));
    const breakup=ease01((seconds-4)/4);
    const clump=.5+.5*Math.cos(rank*23+.55*Math.sin(rank*11));
    const opacity=strength*ease01(flight/.35)*(1-ease01((rank-.8)/.2))*
     (1-breakup*(1-clump**3)*.94)*(kind==='orbit'?.78:kind==='escape'?.18:.5);
    g.globalAlpha=opacity;
    g.drawImage(flight<1.2+seed?warm:dust,x-size,y-size,size*2,size*2);
    if(parcel%13===0){
     const r=size*(.12+.09*seed);
     g.globalAlpha=opacity*(.7+.3*clump);
     g.fillStyle=flight<2?'#ffca89':'#cfba9e';
     g.beginPath();g.moveTo(x-r,y);g.lineTo(x-r*.24,y-r*.62);g.lineTo(x+r,y-r*.2);
     g.lineTo(x+r*.35,y+r*.58);g.closePath();g.fill();
    }
   }
  }
  g.restore();
 }
 drawDebrisStreams(g,body,x,y,scale,options,front){
  if(!g.drawImage||!body.impact_disk?.length||scale<12)return;
  const warm=this.debrisDustSprite(true),mineral=this.debrisDustSprite(false);if(!warm||!mineral)return;
  const m=viewMatrix(options.yaw||0,options.pitch||0,options.roll||0),time=options.time||0;
  const samples=this.qualityLevel>1?20:this.qualityLevel>0?30:44,strands=this.qualityLevel>1?3:5;
  const project=p=>[0,1,2].map(k=>dot3(p,m.slice(k*3,k*3+3)));
  g.save();g.globalCompositeOperation='lighter';
  for(const packet of body.impact_disk){
   const age=Math.max(0,time-packet.born),a=debrisStructure(packet,body.impact_disk,time);
   const heat=Math.exp(-age/packet.settle),remaining=1-a.fraction;
   const birth=1-Math.exp(-age/(packet.period*.025));
   if(remaining<.01||birth<.01)continue;
   const dispersion=packet.obliquity==null?1:.20+.80*(1-Math.exp(-age/(packet.period*.6)));
   const length=(.08+1.9*(1-Math.exp(-age/packet.period)))*remaining;
   const normal=cross3(packet.u,packet.v),seed=packet.mean+packet.born/packet.period*2*Math.PI;
   const delta=Math.atan2(Math.sin(a.mean-packet.mean),Math.cos(a.mean-packet.mean));
   const collected={...packet,mean:packet.mean+delta*a.fraction};
   // Overlapping translucent parcels make a continuous, finely divided sheet.
   // Correlated radial ridges create bands; differential shear stretches them.
   for(let strand=0;strand<strands;strand++)for(let j=0;j<=samples;j++){
    const t=j/samples-.5,offset=t*length,lane=strand/(strands-1)-.5;
    const world=debrisFlight(collected,time,offset);
    const wave=Math.sin(offset*4+seed*2.3),radial=lane*(packet.group?.12:.20)*remaining+wave*.014;
    const thickness=(Math.sin(offset*7+seed+strand)*.014+lane*.034)*birth*remaining;
    // Expand off the launch vector only after the packet leaves the surface.
    const cloud=packet.lunar?Math.exp(-age/packet.settle)*ease01(age/(packet.period*.45)):0;
    const spiral=cloud*(lane*.28+t*.32);
    const height=cloud*(lane*.55+Math.sin(offset*3+seed)*.12);
    const q=project(world.map((v,k)=>v*(1+radial*birth+spiral)+normal[k]*(thickness+height)));
    if((q[2]>=0)!==front)continue;
    const density=(.65+.35*Math.cos(offset*9+seed+strand*2))*Math.sin(Math.PI*(j+.5)/(samples+1));
    const size=scale*(.05+packet.a*length/samples*.8)*(1+.22*wave);
    g.globalAlpha=(packet.group?.075:.11)*dispersion*birth*remaining*density*(44/samples)*(5/strands);
    g.drawImage(heat>.25?warm:mineral,x+q[0]*scale-size,y-q[1]*scale-size,size*2,size*2);
   }
   // Dust spirals feed the growing nucleus, narrowing all the way to its surface.
   if(packet.group&&a.radius>.001&&a.fraction>.06){
    const center=debrisFlight({...packet,mean:a.mean},time),clock=(packet.orbitTime??time)/packet.period;
    const reach=Math.max(a.radius*1.5,packet.a*.23*remaining),envelope=ease01(a.fraction/.2)*remaining;
    for(let arm=0;arm<2;arm++)for(let j=0;j<samples;j++){
     const t=(j+.5)/samples,angle=seed+arm*Math.PI+clock*1.7+t*5.8;
     const r=a.radius*.85+reach*t*t,vertical=Math.sin(angle*1.4)*reach*.1*t;
     const q=project(center.map((v,k)=>v+r*(packet.u[k]*Math.cos(angle)+packet.v[k]*Math.sin(angle))+normal[k]*vertical));
     if((q[2]>=0)!==front)continue;
     const size=Math.max(1,scale*reach*(.035+.09*t));
     g.globalAlpha=.18*envelope*Math.sin(Math.PI*t)*(44/samples);
     g.drawImage(a.mergerHeat>.1?warm:mineral,x+q[0]*scale-size,y-q[1]*scale-size,size*2,size*2);
    }
   }
  }g.restore();
 }
 drawLunarMineral(g,id,cx,cy,r,temperature){
   let seed=0;for(const ch of id)seed=(31*seed+ch.charCodeAt(0))>>>0;
   const heat=ease01((temperature-750)/1450);
   g.fillStyle='#c5b49e';g.beginPath();
   for(let j=0;j<12;j++){
    const angle=j*Math.PI/6,edge=r*(.9+.18*randomImpact(seed%4096+j));
    const px=cx+Math.cos(angle)*edge,py=cy+Math.sin(angle)*edge;
    if(j)g.lineTo(px,py);else g.moveTo(px,py);
   }
   g.closePath();g.fill();
   // Mineral facets keep the same shape and position as the survivor grows.
   for(let j=0;j<25;j++){
    const phase=randomImpact(seed%4096+j*3)*Math.PI*2,d=.72*r*Math.sqrt(randomImpact(j+seed%997));
    const px=cx+d*Math.cos(phase),py=cy+d*Math.sin(phase);
    const width=r*(.05+.19*randomImpact(j+7)),angle=phase*.4+seed%7;
    const dx=width*Math.cos(angle),dy=width*Math.sin(angle);
    g.fillStyle=['#a99b8d','#d6c9b8','#b4a391','#e0d4c0'][j%4];
    g.beginPath();g.moveTo(px-dx,py-dy);g.lineTo(px-dy*.46,py+dx*.46);
    g.lineTo(px+dx,py+dy);g.lineTo(px+dy*.22,py-dx*.22);g.closePath();g.fill();
    const opening=heat*ease01((heat-randomImpact(seed%4096+j+57)*.65)/.35);
    if(opening>0){
     g.save();g.globalAlpha*=opening;g.fillStyle='#ffcb71';g.fill();
     g.strokeStyle='#ffad54';g.lineWidth=r*.018*opening;g.beginPath();
     g.moveTo(px-dx,py-dy);g.lineTo(px+.3*dy,py-.3*dx);
     g.lineTo(px+1.45*dx,py+1.45*dy);g.stroke();g.restore();
    }
   }
 }
 drawLunarContact(g,c,t,m,x,y,scale,front){
  // Short presentation of a recorded conjunction, in host-radius units.
  const a=c.survivor_radius,b=c.radius,volume=a**3+b**3,share=b**3/volume;
  const transfer=this.reducedMotion?1:ease01((t-.46)/.22);
  const separation=(a+b)*(1+3.4*(1-ease01(t/.46)))*(1-transfer);
  const distance=Math.hypot(...c.position),travel=this.reducedMotion?0:(a+b)*(t-.46)*1.6;
  const project=offset=>{
   const angle=(travel+offset)/distance;
   const point=c.position.map((v,k)=>v*Math.cos(angle)+distance*c.tangent[k]*Math.sin(angle));
   return [0,1,2].map(k=>dot3(point,m.slice(k*3,k*3+3)));
  };
  const drawRock=(id,offset,radius)=>{
   const q=project(offset);
   if((q[2]>=0)!==front||radius<=0)return;
   let seed=0;for(const ch of id)seed=(31*seed+ch.charCodeAt(0))>>>0;
   const cx=x+q[0]*scale,cy=y-q[1]*scale,r=radius*scale;
   if(!this.reducedMotion&&t<.68){
    const gathering=1-ease01(t/.68);
    for(let j=0;j<8;j++){
     const angle=2*Math.PI*randomImpact(seed%4096+j+121);
     const reach=r*(.8+gathering*(.4+1.4*randomImpact(j+5)));
     g.fillStyle=j%2?'#b3a08a':'#d3bda0';
     g.beginPath();g.arc(cx+Math.cos(angle)*reach,cy+Math.sin(angle)*reach,Math.max(.35,r*.065)*gathering,0,2*Math.PI);g.fill();
    }
   }
   this.drawLunarMineral(g,id,cx,cy,r,0);
  };
  const offset=c.approach_sign*separation;
  g.save();
  g.globalAlpha=1-ease01((t-.86)/.14);
  drawRock(c.survivor,share*offset,Math.cbrt(a**3+b**3*transfer));
  drawRock(c.id,-(1-share)*offset,b*Math.cbrt(1-transfer));
  if(transfer>0&&transfer<1){
   const q=project(share*offset-c.approach_sign*a*(1-transfer));
   if((q[2]>=0)===front)glowDisc(g,x+q[0]*scale,y-q[1]*scale,Math.max(2,b*scale*1.15),Math.sin(Math.PI*transfer));
  }
  g.restore();
 }
 drawDebris(target,body,x,y,radius,options,front){
  if(!body.impact_disk?.length&&!body.impact_streams?.length&&!body.lunar_contacts?.length)return;
  const m=viewMatrix(options.yaw||0,options.pitch||0,options.roll||0),scale=radius*(options.zoom||1),time=options.time||0;
  x-=(options.center?.[0]||0)*scale;y+=(options.center?.[1]||0)*scale;
  target.save();
  for(const flash of this.lunarFlashes?.values()||[]){
   if(flash.host!==body.id)continue;
   const t=((options.now??visualNow())-flash.start)/1800;
   if(t<0||t>=1)continue;
   const c=flash.contact;
   if(c.survivor){this.drawLunarContact(target,c,t,m,x,y,scale,front);continue;}
   const q=[0,1,2].map(k=>dot3(c.position,m.slice(k*3,k*3+3)));
   if((q[2]>=0)!==front)continue;
   const cx=x+q[0]*scale,cy=y-q[1]*scale,size=Math.max(3,scale*c.radius);
   target.save();target.globalCompositeOperation='lighter';
   glowDisc(target,cx,cy,size*(this.reducedMotion?2:3+4*t),(1-t)**2);
   if(!this.reducedMotion){
    target.strokeStyle='#ffb66b';target.lineWidth=Math.max(1,size*.17);
    for(let j=0;j<16;j++){
     const angle=j*2.39996+c.time,reach=size*(1+t*6)*(0.5+randomImpact(j));
     const dx=Math.cos(angle)*reach,dy=Math.sin(angle)*reach;
     target.globalAlpha=(1-t)**2;
     target.beginPath();target.moveTo(cx+dx*.72,cy+dy*.72);target.lineTo(cx+dx,cy+dy);target.stroke();
    }
   }
   target.restore();
  }
  for(const f of body.impact_streams||[]){
    const age=time-f.born;
    if(age<=0||age>=f.duration)continue;
    const crossing=Math.hypot(...f.start)/Math.hypot(...f.launch);
    // A short exposure of one packet on its own conic, in simulation days.
    const trail=Math.min(age,crossing*1.6,f.duration==null?Infinity:(f.duration-age)*3);
    const units=149597870.7/body.radius;
    const sample=t=>window.OrbitaLocalSimulation.driftConic(f.start,f.launch,f.mu,t).position.map(v=>v*units);
    const head=sample(age);
    if(Math.hypot(...head)>44)continue;
    const count=this.qualityLevel>1?12:24;
    const dust=scale>=12&&target.drawImage&&this.debrisDustSprite?.(f.fate==='escape');
    target.fillStyle=f.fate==='escape'?'#ffcb91':'#d7b69a';
    for(let i=0;i<count;i++){
      const t=i/(count-1),point=i===0?head:sample(age-t*trail);
      const q=[0,1,2].map(k=>dot3(point,m.slice(k*3,k*3+3)));
      if((q[2]>=0)!==front)continue;
      const width=Math.min(1,age/crossing)*scale*(.003+.014*t);
      const px=x+q[0]*scale+Math.cos(i*2.4)*width*t,py=y-q[1]*scale+Math.sin(i*2.4)*width*t;
      if(dust&&i%3===0){
        const size=Math.max(1,scale*(.018+.025*t));
        target.globalAlpha=.28*(1-.8*t);
        target.drawImage(dust,px-size,py-size,size*2,size*2);
      }
      target.globalAlpha=(1-.84*t)*Math.min(1,age/(crossing*.06));
      target.beginPath();target.arc(px,py,Math.max(.7,scale*(i===0?.015:.008)),0,Math.PI*2);target.fill();
    }
    target.globalAlpha=1;
  }
  this.drawDebrisStreams?.(target,body,x,y,scale,options,front);
  for(const packet of body.impact_disk||[]){
    const age=Math.max(0,time-packet.born),cool=Math.min(1,age/packet.settle);
    const seed=packet.mean+2*Math.PI*packet.born/packet.period;
    const aggregation=debrisStructure(packet,body.impact_disk,time);
    const chunk=debrisFlight({...packet,mean:aggregation.mean},time);
    const cq=[0,1,2].map(k=>chunk.reduce((sum,v,j)=>sum+v*m[k*3+j],0));
    if(aggregation.radius>1e-6&&(cq[2]>=0)===front){
      const size=scale*aggregation.radius;
      const cx=x+cq[0]*scale,cy=y-cq[1]*scale,spin=seed*3+age*1.7;
      target.globalAlpha=1;
      if(target.createRadialGradient&&aggregation.mergerHeat>.01&&!this.reducedMotion){
       target.save();target.globalCompositeOperation='lighter';
       glowDisc(target,cx,cy,Math.max(size*3.5,5),aggregation.mergerHeat*.3);
       // An irregular expanding veil replaces the hard geometric merger ring.
       const dust=target.drawImage&&this.debrisDustSprite?.(true),count=this.qualityLevel>1?20:36;
       if(dust)for(let j=0;j<count;j++){
        const angle=j/count*Math.PI*2,reach=aggregation.radius*(1.3+aggregation.mergerWave*4.5)*(.9+.16*Math.sin(angle*5+seed));
        const world=chunk.map((v,k)=>v+reach*(packet.u[k]*Math.cos(angle)+packet.v[k]*Math.sin(angle)));
        const q=[0,1,2].map(k=>dot3(world,m.slice(k*3,k*3+3)));
        if(q[2]<0&&Math.hypot(q[0],q[1])<1)continue;
        const width=Math.max(1.5,size*(.28+aggregation.mergerWave*.8));
        target.globalAlpha=aggregation.mergerHeat*(.10+.10*randomImpact(j+13));
        target.drawImage(dust,x+q[0]*scale-width,y-q[1]*scale-width,width*2,width*2);
       }
       target.restore();
      }
      if(this.available&&size>=2){
        const fragment={lunarPacket:!!packet.body_id&&packet.lunar,id:packet.body_id||'fragment-'+packet.batch+'-'+packet.mean,name:packet===aggregation.leader?'Lua de impacto '+packet.group:'Aglomerado '+packet.batch+' '+packet.mean,
          kind:'moon',radius:Math.max(1,(body.radius||6371)*aggregation.radius),mass:1e-12,
          color:'#d7c5b1',rotation_period_days:packet.rotation_period_days||packet.period,position:[0,0,0],velocity:[0,0,0]};
        // Real spherical terrain and cached moon materials, using the same shader
        // and resolution policy as the parent. No atmosphere or directional shadows.
        this.draw(target,fragment,cx,cy,size,{time:options.orbitTime??packet.orbitTime??time,yaw:options.yaw||0,pitch:options.pitch||0,roll:options.roll||0,
          pixelRatio:options.pixelRatio,light:options.light,fragmentHeat:Math.max(1-cool,.16*aggregation.fraction,(aggregation.mergerHeat||0)*.75),comparison:true});
      }else if(packet.lunar&&packet.body_id){
       this.drawLunarMineral(target,packet.body_id,cx,cy,size,0);
      }else{
      // Stable material detail, independent of lighting: no dark hemisphere.
      const heat=1-cool,rounding=Math.min(1,age/Math.max(1,packet.condense));
      const rock=(px,py,r,seedOffset,fill)=>{
        target.fillStyle=fill;target.beginPath();
        for(let j=0;j<28;j++){
          const a=spin+j*Math.PI*2/28;
          const edge=1+(.10-.045*rounding)*Math.sin(j*Math.PI*6/28+seedOffset)+.045*Math.sin(j*Math.PI*14/28+seedOffset*3);
          const vx=px+Math.cos(a)*r*edge,vy=py+Math.sin(a)*r*edge;
          if(!j)target.moveTo(vx,vy);else target.lineTo(vx,vy);
        }
        target.closePath();target.fill();
      };
      target.globalAlpha=1;
      rock(cx,cy,size,seed,cool<.5?'#dca476':'#c7b8a1');
      // Mineral grains and cooling islands stay inside the silhouette.
      for(let j=0;j<65;j++){
        const h=(Math.sin(j*127.1+seed*311.7)*43758.5453)%1;
        const angle=j*2.399963+seed,dist=Math.sqrt(Math.abs(h))*.82*size;
        const px=cx+Math.cos(angle+spin)*dist,py=cy+Math.sin(angle+spin)*dist;
        const grain=size*(.025+.065*Math.abs(Math.sin(j*13.7+seed)));
        rock(px,py,grain,j+seed,['#e5d5bd','#b4a58f','#d5c4a7','#edc399'][j%4]);
      }
      // Narrow bright fissures, distributed across the whole exposed material.
      if(heat>.08)for(let j=0;j<11;j++){
        const a=spin+j*2.39996,dist=size*(.15+.55*Math.abs(Math.sin(j*7.1+seed)));
        const px=cx+Math.cos(a)*dist,py=cy+Math.sin(a)*dist;
        target.globalAlpha=heat*.8;
        rock(px,py,size*(.025+.045*heat),j,'#ffe2a6');
      }
      target.globalAlpha=1;
      }
    }
    const project=world=>[0,1,2].map(k=>world.reduce((sum,v,j)=>sum+v*m[k*3+j],0));
    for(let i=0;i<DEBRIS_GRAINS;i++){
      const grain=debrisGrain(packet,aggregation,time,i),q=project(grain.world);
      if((q[2]>=0)!==front||grain.remaining<.001)continue;
      const px=x+q[0]*scale,py=y-q[1]*scale;
      const size=Math.max(.22,Math.min(2.2,scale*.004*grain.size));
      if(packet.lunar&&!packet.group&&age>packet.settle*(packet.rain||1)*.65&&i%5===0){
        // Condensed droplets leave short incandescent trails toward the surface.
        const trail=.04*scale,dist=Math.max(.1,Math.hypot(q[0],q[1]));
        target.strokeStyle='#ffad62';target.lineWidth=Math.max(.65,size);
        target.beginPath();target.moveTo(px,py);
        target.lineTo(px+q[0]*trail/dist,py-q[1]*trail/dist);target.stroke();
      }
      // Fine dust supplies the bulk of the stream; only rare large grains read as rocks.
      if(i%(this.qualityLevel>1?8:4)===0&&target.drawImage&&scale>35){
        const dust=this.debrisDustSprite?.(grain.heat>.25);
        if(dust){
         const haze=Math.max(2,scale*(.018+.025*grain.heat));
         target.globalAlpha=grain.remaining*(.12+.08*grain.heat);
         target.drawImage(dust,px-haze,py-haze,haze*2,haze*2);
        }
      }
      // A short exposure along the actual path; length bounded at any zoom.
      const previous=project(debrisGrain({...packet,orbitTime:packet.orbitTime==null?undefined:packet.orbitTime-packet.period*.002},aggregation,Math.max(packet.born,time-packet.period*.002),i).world);
      const dx=(q[0]-previous[0])*scale,dy=-(q[1]-previous[1])*scale;
      const length=Math.hypot(dx,dy),factor=Math.min(1,12/Math.max(1,length));
      if(length>.7&&grain.heat>.08&&!this.reducedMotion){
        target.globalAlpha=grain.remaining*grain.heat*.25;target.fillStyle='#efad73';
        const nx=-dy/length*size*.45,ny=dx/length*size*.45;
        target.beginPath();target.moveTo(px+nx,py+ny);target.lineTo(px-dx*factor,py-dy*factor);target.lineTo(px-nx,py-ny);target.closePath();target.fill();
      }
      target.globalAlpha=(.32+.43*grain.seed)*grain.remaining;
      target.fillStyle=grain.heat>.65?'#f7d4a4':grain.heat>.25?'#dca574':['#c7bbaa','#a99e8f','#dbcebc'][i%3];
      target.beginPath();
      if(size>1.3){
       for(let corner=0;corner<5;corner++){const angle=corner*Math.PI*2/5+grain.seed*6,edge=size*(.65+randomImpact(i+corner)*.5);if(corner)target.lineTo(px+Math.cos(angle)*edge,py+Math.sin(angle)*edge);else target.moveTo(px+Math.cos(angle)*edge,py+Math.sin(angle)*edge);}target.closePath();
      }else target.arc(px,py,size,0,Math.PI*2);
      target.fill();
      if(size>1.8){
        target.globalAlpha*=.7;target.fillStyle='#f2e5cf';
        target.beginPath();target.moveTo(px-size*.6,py-size*.1);target.lineTo(px+size*.15,py-size*.55);target.lineTo(px+size*.4,py+size*.25);target.closePath();target.fill();
      }
    }
  }
  target.restore();
 }
 draw(target,body,x,y,radius,options={}){
  if(radius<2)return false;
  if(!this.available){
   if(!body.impact_origin?.birth_a)return false;
   const scale=radius*(options.zoom||1);
   this.drawLunarMineral(target,body.id,x-(options.center?.[0]||0)*scale,y+(options.center?.[1]||0)*scale,scale,body.environment?.temperature_k||0);
   return true;
  }
  // Composite the back layer before reusing the shared GPU canvas for the host.
  const started=visualNow();
  this.drawDebris(target,body,x,y,radius,options,false);
  const effects=this.sceneImpacts(body,options),activeEffects=effects.length>0;
  const now=options.now??visualNow(),active=effects.at(-1);
  const frame=this.reducedMotion?null:mergingFrame(active,body,now);
  const merging=frame?.shape;
  if(frame)radius*=frame.radius/body.radius;
  const gl=this.gl,p=profile(body),spinTime=options.rotationTime??this.rotationTime(body,options.time||0);
  const tide=options.tide??approachTide(body,options.approachBodies);
  const blastExtent=effects.reduce((extent,effect)=>effect.grazing?extent:Math.max(extent,1.65,1+effect.scale*14),1.12);
  const extent=Math.max(p.extent||(p.type===4||p.type===7?2.55:p.type===9?1.4:1.12),blastExtent,merging?Math.hypot(merging[0],merging[1])+Math.max(merging[2],merging[3]):0,tide?1.12+tide.stretch+.10*tide.stress:0);
  const closeGiant=radius>=140&&activeEffects&&effects.some(e=>e.giant);
  const side=radius*2*extent,dpr=Math.min(options.pixelRatio??window.devicePixelRatio??1,2),resolution=Math.min(this.playbackRotation?[640,384,256][this.qualityLevel]:Infinity,((options.cinematic||activeEffects)?[1536,1024,closeGiant?1024:768]:[1024,640,384])[this.qualityLevel],Math.max(32,2**Math.ceil(Math.log2(side*dpr))));
  // Reuse the allocated drawing buffer across large and small bodies. Resizing it
  // for every moon repeatedly reallocates GPU storage in the same scene.
  if(this.canvas.width<resolution){this.canvas.width=this.canvas.height=resolution;}
  gl.viewport(0,0,resolution,resolution);gl.useProgram(this.program);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform1f(this.uniforms.uWeatherTime,this.weatherTime(body,options));
  const u=this.uniforms,map=options.bake||body.name==='Terra'||body.exoplanet_class==='gas'?null:this.surfaceMap(body);gl.uniform1f(u.uSurfaceReady,map?.ready?1:0);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,map?.ready?map.texture:this.texture);gl.uniform1i(u.uSurface,1);
  gl.uniform1f(u.uVolumeQuality,[1,.5,0][this.qualityLevel]);
  gl.uniform1f(u.uRingCount,p.ringCount||0);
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
  gl.uniform1f(u.uLunarTemp,body.impact_origin?.birth_a?body.environment?.temperature_k||0:0);
  gl.uniform1f(u.uMelt,body.environment?.impact_thermal?Math.max(0,Math.min(1,(body.environment.temperature_k-1400)/600)):0);
  gl.uniform1f(u.uResurfaced,body.environment?.impact_thermal?.resurfaced||0);
  gl.uniform1f(u.uFragmentHeat,options.fragmentHeat||0);
  const appearance=civilizationAppearance(body);
  for(const [key,value] of [['uBiosphere',appearance.vegetation],['uCities',appearance.cities],['uDust',appearance.dust],['uCivilDamage',appearance.damage]])gl.uniform1f(u[key],value);
  const fronts=new Float32Array(32),changes=new Float32Array(16);
  const spreading=effects.filter(effect=>effect.airChange&&impactAge(effect,now)<12).slice(-8);
  spreading.forEach((effect,i)=>{
   fronts.set([...effect.point,impactAge(effect,now)],i*4);
   changes.set(effect.airChange,i*2);
  });
  gl.uniform4fv(u['uAirFronts[0]'],fronts);gl.uniform2fv(u['uAirChanges[0]'],changes);
  const sites=new Float32Array(32),drifts=new Float32Array(24),heats=new Float32Array(8);
  for(const [i,crater] of (body.environment?.craters||[]).filter(c=>c.diameter_km>0).slice(-8).entries()){
   const point=worldToSurface(body,crater.normal,crater.time),r=Math.max(.002,Math.min(.5,crater.diameter_km/(2*body.radius)));
   if(crater.downrange)drifts.set(worldToSurface(body,crater.downrange,crater.time),i*3);
   sites.set([...point,r],i*4);heats[i]=craterHeat(body,crater,options.time||0);
  }
  const fractures=new Float32Array(16),fractureHeats=new Float32Array(4);
  for(const [i,c] of (body.environment?.craters||[]).filter(c=>c.fracture_radius>0).slice(-4).entries()){
    fractures.set([...worldToSurface(body,c.normal,c.time),c.fracture_radius],i*4);
    fractureHeats[i]=body.environment?.impact_thermal?Math.max(0,Math.min(1,(body.environment.temperature_k-900)/1800)):Math.exp(-Math.max(0,(options.time||0)-c.time)/120);
  }
  gl.uniform4fv(u['uFractureSites[0]'],fractures);gl.uniform1fv(u['uFractureHeat[0]'],fractureHeats);
  gl.uniform3fv(u['uCraterDrift[0]'],drifts);
  gl.uniform4fv(u['uCraterSites[0]'],sites);gl.uniform1fv(u['uCraterHeat[0]'],heats);
  const age=active?impactAge(active,now):-IMPACT_LEAD;
  gl.uniform4fv(u.uImpactorShape,merging||[0,0,0,0]);
  const priorWeight=this.reducedMotion?1-ease01(age/3):1;
  gl.uniform4fv(u.uContactClimate,active?.contactClimate&&!(this.reducedMotion&&active.grazing)?[...active.contactClimate,priorWeight]:[0,0,0,0]);
  if(merging){
   const source=active.projectile,material=profile(source),earth=source.name==='Terra';
   gl.uniform4fv(u.uImpactorClimate,[...(active.projectileClimate||surfaceClimate(source)),material.type]);
   const atlas=earth?null:this.surfaceMap(source,true);
   const ready=earth?this.earthReady:atlas?.ready;
   gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,atlas?.ready?atlas.texture:this.texture);
   gl.uniform1i(u.uImpactorMap,2);
   const turn=this.rotationTime(source,active.event.time)/material.period*2*Math.PI;
   gl.uniform3fv(u.uImpactorMaterial,[material.tilt*Math.PI/180,turn%(2*Math.PI),ready?1:0]);
   const tint=material.tint||source.color||'#b7a79b';
   gl.uniform3fv(u.uImpactorTint,[1,3,5].map(i=>parseInt(tint.slice(i,i+2),16)/255));
  }
  gl.uniform4fv(u.uTide,new Float32Array([...(tide?.axis||[0,0,0]),tide?.stretch||0]));
  gl.uniform3fv(u.uTideStress,new Float32Array([tide?.stress||0,this.reducedMotion?0:(tide?.stress||0)*50,tide?.heat||0]));
  gl.uniform4fv(u.uImpactShape,new Float32Array([...(active?.point||[1,0,0]),impactStrain(active,age,this.reducedMotion)]));
  // 0: local impact; 1: moving giant material; 2: giant with reduced motion.
  gl.uniform1f(u.uGiantImpact,active?.giant&&!active.grazing?(this.reducedMotion?2:1):0);
  const showVapor=active?.giant&&!active.grazing&&!this.reducedMotion&&options.giantVapor!==false;
  const material=active?this.impactMaterial(body,active.point,active.event):'rock';
  const armStrength=active?.armPaths?.length&&giantSolidEjecta(active,material)?ease01((active.obliquity-.02)/.32):0;
  gl.uniform1f(u.uGiantVapor,showVapor?1+armStrength:0);
  gl.uniform3fv(u.uBlastPoint,new Float32Array(active?.point||[1,0,0]));
  gl.uniform1f(u.uObliquity,active?.obliquity??(active?.giant?1:0));
  gl.uniform3fv(u.uBlastTangent,new Float32Array(active?.tangent||impactBasis(active?.point||[1,0,0]).tangent));
  const power=active?active.power*(this.reducedMotion ? .25*ease01(age/.6)*(1-ease01((age-12)/6)) : 1):0;
  gl.uniform1f(u.uBlastAge,this.reducedMotion&&age>=0?3:age);
  gl.uniform1f(u.uGrazing,active?.grazing?power*(1-ease01((age-12)/7)):0);
  gl.uniform1f(u.uBlastPower,active?.grazing?0:power);
  let slabCount=0;
  if(active?.giant&&!active.grazing&&!this.reducedMotion&&options.giantVapor!==false&&age>0&&age<10&&giantSolidEjecta(active,material)){
   slabCount=12;
   const slabs=new Float32Array(slabCount*4);
   const mineral=material==='gas'?.55:material==='water'?.85:1;
   const scale=active.contactScale*(.85+.35*active.strength)*mineral;
   // The larger blocks stay close to the source while the fine spray races ahead.
   const blast={...active,scale:scale*.24};
   for(let i=0;i<slabCount;i++){
    const piece=ejectaPosition(blast,age*.72,i);
    if(piece){
     const size=scale*(.065+.065*piece.seed)*ease01(age/.48)*(1-ease01((age-6)/4));
     slabs.set([...piece.position,size],4*i);
    }
   }
   gl.uniform4fv(u['uEjectaSlabs[0]'],slabs);
  }
  gl.uniform1f(u.uSlabCount,slabCount);
  gl.uniform1f(u.uEjectaGravity,ejectaGravity(active));
  gl.uniform1f(u.uBlastScale,active?.giant?active.contactScale:active?.scale||.03);gl.uniform1f(u.uBlastMaterial,material==='gas'?2:material==='water'?1:material==='vacuum'?3:0);
  gl.uniform1f(u.uAtmosphericImpact,body.environment?.model==='giant'?1:0);
  for(const [key,value] of [['uLabWater',water],['uLabIce',ice],['uLabSteam',steam],['uLabHeat',heat]])gl.uniform1f(u[key],value);
  gl.uniform3fv(u.uLight,new Float32Array(options.light||[0,0,0]));
  const tint=p.tint||body.color;
  gl.uniform3fv(u.uTint,new Float32Array([1,3,5].map(i=>parseInt(tint.slice(i,i+2),16)/255)));
  gl.uniformMatrix3fv(u.uViewToWorld,false,new Float32Array(viewMatrix(options.yaw||0,options.pitch||0,options.roll||0)));
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.texture);gl.uniform1i(u.uEarth,0);gl.drawArrays(gl.TRIANGLES,0,6);
  // WebGL's viewport starts at the bottom left; Canvas source rectangles at the top.
  target.drawImage(this.canvas,0,this.canvas.height-resolution,resolution,resolution,x-side/2,y-side/2,side,side);
  if(tide?.shedding>0){
   const m=viewMatrix(options.yaw||0,options.pitch||0,options.roll||0);
   const scale=radius*(options.zoom||1),center=options.center||[0,0];
   target.save();target.globalAlpha=tide.shedding;target.fillStyle=body.color||'#e1b99c';
   for(let i=0;i<12;i++){
    const reach=1+tide.stretch+tide.shedding*(.06+.5*randomImpact(i+41));
    const pos=tide.axis.map((v,k)=>v*reach+(randomImpact(i*3+k+71)-.5)*.19*tide.shedding);
    const px=dot3(pos,m.slice(0,3)),py=dot3(pos,m.slice(3,6));
    if(Math.hypot(px,py)<1+tide.stretch&&dot3(pos,m.slice(6,9))<0)continue;
    target.beginPath();target.arc(x+(px-center[0])*scale,y-(py-center[1])*scale,scale*(.009+.012*randomImpact(i+91)),0,Math.PI*2);target.fill();
   }
   target.restore();
  }
  this.drawDebris(target,body,x,y,radius,options,true);
  this.drawOrbitalMirrors(target,body,x,y,radius,options);
  this.drawInfrastructure(target,body,x,y,radius,options);
  if(radius>=64||activeEffects||body.impact_disk?.length)this.recordDrawCost(visualNow()-started);return true;
 }
}
PlanetRenderer.tideSettings=window.OrbitaCollisions?.tideSettings;PlanetRenderer.tidalResponse=tidalResponse;
PlanetRenderer.mergingFrame=mergingFrame;
PlanetRenderer.giantShard=giantShard;PlanetRenderer.debrisGrain=debrisGrain;PlanetRenderer.DEBRIS_GRAINS=DEBRIS_GRAINS;PlanetRenderer.debrisFlight=debrisFlight;PlanetRenderer.debrisAccretion=debrisAccretion;PlanetRenderer.debrisStructure=debrisStructure;
PlanetRenderer.drawStarfield=drawStarfield;
PlanetRenderer.homeView=homeView;PlanetRenderer.GlobeControls=GlobeControls;PlanetRenderer.drawBackdrop=drawBackdrop;
PlanetRenderer.civilizationAppearance=civilizationAppearance;
PlanetRenderer.shockCloudSample=shockCloudSample;
PlanetRenderer.craterHeat=craterHeat;PlanetRenderer.impactStrain=impactStrain;
PlanetRenderer.blendView=blendView;
PlanetRenderer.IMPACT_LEAD=IMPACT_LEAD;PlanetRenderer.impactEffect=impactEffect;PlanetRenderer.impactEnvelope=impactEnvelope;PlanetRenderer.impactAge=impactAge;PlanetRenderer.impactTiming=impactTiming;
PlanetRenderer.ejectaLanding=ejectaLanding;PlanetRenderer.ejectaCurtain=ejectaCurtain;PlanetRenderer.impactFront=impactFront;PlanetRenderer.drawMeteorHead=drawMeteorHead;PlanetRenderer.ejectaPosition=ejectaPosition;PlanetRenderer.impactBasis=impactBasis;PlanetRenderer.isVisiblePoint=isVisiblePoint;PlanetRenderer.IMPACT_DURATION=IMPACT_DURATION;
PlanetRenderer.incomingStrength=incomingStrength;
PlanetRenderer.surfaceToWorld=surfaceToWorld;PlanetRenderer.worldToSurface=worldToSurface;PlanetRenderer.surfaceCoordinates=surfaceCoordinates;PlanetRenderer.surfaceProjection=surfaceProjection;PlanetRenderer.pickSurface=pickSurface;
PlanetRenderer.materialShader='#define ORBITA_AUTHORING\n'+fragment.slice(0,fragment.indexOf(' // Environmental overlays'))+' return vec4(clamp(color*bump,0.,1.),1.);\n}\nvoid main(){gl_FragColor=planet(vec2(0.));}';
PlanetRenderer.vertexShader=vertex;PlanetRenderer.fragmentShader=fragment;PlanetRenderer.profile=profile;PlanetRenderer.viewMatrix=viewMatrix;PlanetRenderer.rotateView=rotateView;
window.OrbitaPlanetRenderer=PlanetRenderer;
})();
