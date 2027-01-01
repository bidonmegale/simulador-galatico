import { EARTH_RADIUS_KM } from '../../core/physics/units.js';
const vertex = `
attribute vec2 aPosition;
varying vec2 vPosition;
void main() {
  vPosition = aPosition;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;
const shaderHeader = `
precision highp float;
varying vec2 vPosition;
uniform float uExtent, uType, uRotation, uTilt, uHasSun, uDetail, uEarthReady;
uniform float uZoom, uAir, uVolumeQuality;
uniform vec2 uViewOffset;
uniform float uLabWater, uLabIce, uLabSteam, uLabHeat, uFragmentHeat;
uniform float uMelt, uResurfaced, uLunarTemp;
uniform float uBiosphere, uCities, uDust, uCivilDamage;
uniform vec4 uAirFronts[8];
uniform vec2 uAirChanges[8];
uniform float uSurfaceSeed, uSurfaceStyle, uPixelSize, uWeatherTime;
uniform vec4 uImpactShape;
// Intersection of the two compressed worlds in the collision plane.
// Axial and tangential centre, radius and inclination in host coordinates.
uniform vec4 uContactRim;
uniform vec2 uContactPulse;  // local phase, energy of the initial jet
uniform vec4 uImpactorShape;
// World-space direction to the companion and fractional axial stretch.
uniform vec4 uTide;
uniform vec3 uTideStress;  // strain, tremor phase, accumulated volcanic heat
uniform vec4 uFractureSites[4];
uniform float uFractureHeat[4];
uniform vec3 uBlastTangent, uCraterDrift[8];
uniform float uObliquity;
uniform vec4 uCraterSites[8];
uniform float uCraterHeat[8];
uniform vec3 uBlastPoint;
uniform float uGiantImpact, uBlastAge, uBlastPower, uAtmosphericImpact, uBlastScale, uBlastMaterial;
uniform vec3 uLight, uTint;
uniform mat3 uViewToWorld;
uniform sampler2D uEarth, uSurface, uEarthClouds;
uniform float uEarthCloudsReady;
uniform float uSurfaceReady;
const float PI = 3.141592653589793;
float hash(float n) {
  return fract(sin(n) * 43758.5453);
}
float noise(vec3 x) {
  vec3 p = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  float n = dot(p, vec3(1.0, 57.0, 113.0));
  return mix(mix(mix(hash(n), hash(n + 1.0), f.x), mix(hash(n + 57.0), hash(n + 58.0), f.x), f.y),
             mix(mix(hash(n + 113.0), hash(n + 114.0), f.x),
                 mix(hash(n + 170.0), hash(n + 171.0), f.x), f.y),
             f.z);
}
`;

const frequencies = 'vec4(1., 2.03, 4.11, 8.17)';
const weights = 'vec4(.53, .27, .13, .07)';
// O gerador de mapas mantém o fonte que identifica os PNGs do manifesto.
const bakedNoise = `float fbm(vec3 p) {
  // Repeating the entire noise function at each call site makes software
  // drivers compile thousands of trigonometric expressions on the first draw.
  const vec4 frequency = ${frequencies};
  const vec4 weight = ${weights};
  float sum = 0.;
  for (int octave = 0; octave < 4; octave++)
    sum += weight[octave] * noise(p * frequency[octave]);
  return sum;
}
`;

// O limite estático é exigido pelo WebGL 1. Em alguns drivers, um limite de
// quatro expande cada chamada em 32 senos durante a compilação. O deslocamento
// esvazia os quatro pesos exatamente na quarta iteração, na mesma ordem.
const runtimeNoise = `float fbm(vec3 p) {
  vec4 frequency = ${frequencies};
  vec4 weight = ${weights};
  float sum = 0.;
  for (int octave = 0; octave < 16; octave++) {
    sum += weight.x * noise(p * frequency.x);
    frequency = frequency.yzwx;
    weight = vec4(weight.yzw, 0.);
    if (weight.x == 0.) break;
  }
  return sum;
}
`;

const materialFunctions = `vec3 rotateX(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
}
vec3 rotateZ(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
}
vec3 bodyNormal(vec3 n) {
  return rotateZ(rotateX(n, -uTilt), -uRotation);
}
// Widths are fractions of Saturn's radius. Integrate the narrow features
// over the projected pixel so they fade smoothly as the rings tilt away.
vec3 ringlets(float r, vec3 centers, vec3 widths, float pixelWidth) {
  vec3 span = sqrt(widths * widths + .24 * pixelWidth * pixelWidth);
  vec3 distance = (r - centers) / span;
  return exp(-distance * distance) * widths / span;
}

vec4 saturnRings(float r, float pixelWidth) {
  float feather = max(.004, .55 * pixelWidth);
  float inner = smoothstep(1.23 - feather, 1.25 + feather, r);
  float outer = 1. - smoothstep(2.276 - feather, 2.285 + feather, r);
  float cassini = smoothstep(1.94 - feather, 1.94 + feather, r) -
                  smoothstep(2.035 - feather, 2.035 + feather, r);
  // Tilt and distance attenuate the finer density waves first.
  vec3 frequency = vec3(67., 157., 338.);
  vec3 filter = exp(-.10 * frequency * frequency * pixelWidth * pixelWidth);
  vec3 waves = sin(r * frequency + vec3(1.4, 2.1, 2.8) * sin(r * vec3(24., 29., 37.))) * filter;
  float bands = dot(vec3(.082, .054, .059), waves);
  float fine = sin(581. * r + 2.9 * sin(57. * r)) * exp(-33756. * pixelWidth * pixelWidth);
  float icy = smoothstep(1.49, 1.55, r);
  float pale = smoothstep(1.95, 2.04, r);
  float zones = mix(.285, .89, icy) + .062 * smoothstep(1.68, 1.83, r);
  zones = mix(zones, .695, pale);
  vec3 gaps = ringlets(r, vec3(1.63, 1.848, 2.21), vec3(.014, .012, .007), pixelWidth);
  float density = zones * (1. + bands + .042 * fine) * (1. - dot(gaps, vec3(.19, .12, .81)));
  density *= inner * outer * (1. - .987 * cassini);
  // Thin bright plateaus in the translucent C ring, a thread in the
  // Cassini division and the detached, ice-rich outermost strand.
  vec3 plateaus = ringlets(r, vec3(1.304, 1.395, 1.473), vec3(.013, .006, .012), pixelWidth);
  vec3 strands = ringlets(r, vec3(1.962, 2.019, 2.323), vec3(.003, .004, .005), pixelWidth);
  density += dot(plateaus, vec3(.23, .17, .24)) + dot(strands, vec3(.23, .17, .72));
  vec3 dust = vec3(.65, .55, .448) + plateaus.x * .15;
  vec3 ice = mix(vec3(.984, .893, .748), vec3(.935, .933, .927), pale);
  float frost = smoothstep(.12, .85, .42 + .34 * waves.y + .33 * waves.x + .23 * fine);
  ice += vec3(.018, .065, .119) * frost;
  vec3 pigment = mix(dust, ice, icy);
  return vec4(pigment, clamp(density, 0., 1.));
}
vec3 atmosphereColor() {
  if (uType == 5.)
    return vec3(.72, .39, .22);
  if (uType == 6. || uType == 14.)
    return vec3(.95, .69, .27);
  if (uType == 3. || uType == 4.)
    return vec3(.80, .71, .52);
  if (uType == 7. || uType == 8.)
    return vec3(.43, .72, .82);
  return vec3(.20, .52, 1.);
}
float region(vec2 coordinate, vec2 center, vec2 spread) {
  vec2 d = coordinate - center;
  d.x = atan(sin(d.x), cos(d.x));
  return exp(-dot(d / spread, d / spread) * 2.0);
}
// Mineral terraces and dust follow the distance to each connected chasma.
// Positions use the game's illustrative Mars map, in body-fixed radians.
float marsChasma(float x, float y, float center, float halfLength, float offset, float slope,
                 float bend, float width) {
  float t = (x - center) / halfLength;
  float path = offset + t * (slope + t * bend);
  float taper = 1. - smoothstep(.28, 1., abs(t));
  return length(vec2(max(abs(t) - .92, 0.) * halfLength, y - path)) / (width * (.24 + .76 * taper));
}
// Albedo-only crater detail: concentric mineral rims and ejecta, never a
// directional light or a dark hemisphere. Uniform on the entire sphere.
vec3 hash3(vec3 p) {
  return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)),
                        dot(p, vec3(113.5, 271.9, 124.6)))) *
               43758.5453);
}
vec3 craterMaterial(vec3 point, float seed) {
  vec3 material = vec3(0.);
#ifdef ORBITA_AUTHORING
  // Large old basins, bright fresh rims and narrow mineral rays.
  for (int j = 0; j < 112; j++) {
    float i = float(j) + seed, z = hash(i * 7.7 + 12.) * 2. - 1.,
          angle = hash(i * 9.1 + 3.) * 2. * PI;
    vec3 center = vec3(sqrt(1. - z * z) * cos(angle), sqrt(1. - z * z) * sin(angle), z);
    float size = .009 + .15 * pow(hash(i + 31.), 2.7), d = length(point - center) / size;
    float roughD = d * (.985 + .035 * noise(point * 110.));
    float rim = exp(-pow((roughD - 1.) * 12., 2.));
    float bowl = (1. - smoothstep(.15, .94, d)) * (.65 + .35 * noise(point * 180.));
    float terrace = exp(-pow((d - .8) * 17., 2.)) * .35;
    float ejecta = exp(-max(0., d - 1.) * 3.) * smoothstep(.95, 1.1, d);
    vec3 axis = normalize(cross(center, abs(z) < .9 ? vec3(0., 0., 1.) : vec3(0., 1., 0.)));
    float azimuth = atan(dot(point, axis), dot(point, cross(center, axis)));
    float rays =
        pow(.5 + .5 * sin(azimuth * (21. + floor(hash(i) * 20.)) + noise(point * 90.) * 2.), 12.);
    float young = step(.72, hash(i + 71.));
    float wall = exp(-pow((roughD - .76) * 9., 2.)),
          peak = exp(-d * d / .045) * smoothstep(.04, .09, size);
    material += vec3(rim * .095 + terrace * .025 - bowl * .07 - wall * .025 + peak * .035,
                     ejecta * (.018 + young * rays * .07), bowl);
  }
  // Dense fine craters live in a 3D lattice, so neither poles nor seams stretch.
  if (uDetail > .5) {
    vec3 p = point * 22., cell = floor(p);
    for (int x = -1; x <= 1; x++)
      for (int y = -1; y <= 1; y++)
        for (int z = -1; z <= 1; z++) {
          vec3 c = cell + vec3(float(x), float(y), float(z)), random = hash3(c + seed);
          if (random.x > .82) {
            vec3 center = normalize(c + .15 + random * .7);
            float size = (.20 + .34 * random.z) / 22., d = length(point - center) / size;
            float rim = exp(-pow((d - 1.) * 9., 2.)), floorMask = 1. - smoothstep(.3, .88, d);
            material.x += rim * .045 - floorMask * .035;
            material.y += rim * .006;
          }
        }
  }
#endif
  return material;
}
float stoneGrain(vec3 p) {
  float grains = noise(p * 160.) - .5;
  float ridges = pow(1. - abs(noise(p * 74.) * 2. - 1.), 5.);
  float resolved = 1. - smoothstep(.008, .025, uPixelSize);
  return grains * .035 * resolved + ridges * .025;
}
// Backtrace the cloud layer along the sphere: outward advection, compression at
// the front, then a turbulent clearing in its wake. Terrain coordinates stay put.
// Differential winds move independently of the solid globe and its inspection lock.
vec3 weatherCoordinate(vec3 p) {
  float latitude = asin(clamp(p.z, -1., 1.));
  float speed = (uType == 3. || uType == 4.) ? .045 : .018;
  float jets = sin(latitude * 9.) * .55 + sin(latitude * 21.) * .12;
  // The mean wind keeps circulating. Bound the displacement between latitude
  // bands so hours of observing cannot stretch a cloud into subpixel stripes.
  float travel = uWeatherTime * speed;
  float drift = uType == 1. ? uWeatherTime * .012 + jets * .10 * sin(uWeatherTime * .025)
                            : travel + jets * .19 * sin(travel / .19);
  return rotateZ(p, drift);
}
// Use the same pressure front for the surface, clouds and ocean. The
// kilometre-scale meteor law otherwise sweeps giant impacts across half
// the globe before the visible wave has even left the joined limbs.
float giantWave(vec3 point, float age) {
  float start = .74 * uBlastScale * (1. - exp(-age * 14.));
  return (start + .91 * age) * (1. + .17 * uObliquity * dot(point, uBlastTangent));
}
vec3 shockCloudCoordinate(vec3 point, out float compression, out float clearing) {
  compression = 0.;
  clearing = 0.;
#ifdef ORBITA_EXPLORATION
  return point;
#else
  if (uBlastPower <= 0. || uBlastAge < 0. || uAir < .01 || uBlastMaterial > 2.5)
    return point;
  vec3 source = normalize(uBlastPoint);
  float cosine = clamp(dot(point, source), -1., 1.), angle = acos(cosine);
  float age = uBlastAge, front = uBlastScale * (1. + 5. * sqrt(age + .001)),
        width = max(.008, uBlastScale * .8);
  bool giant = uGiantImpact > .5 && uGiantImpact < 1.5;
  if (giant) {
    front = giantWave(point, age);
    width = .041 + .10 * uBlastScale + .018 * age;
  }
  float envelope = (1. - exp(-age * 4.)) * exp(-age * .12) * (1. - smoothstep(11., 18., age)) *
                   min(1., uBlastPower) * uAir;
  compression = exp(-pow((angle - front) / width, 2.)) * envelope;
  float wake = (1. - smoothstep(front - width, front + width, angle)) * envelope;
  clearing = (1. - smoothstep(front * .55, front + width, angle)) * wake * .94;
  float displacement = uBlastScale * (2.8 * compression + 1.15 * wake);
  if (giant)
    displacement = width * (.86 * compression + .43 * wake);
  float original = max(0., angle - displacement);
  vec3 tangent = point - source * cosine;
  float magnitude = length(tangent);
  if (magnitude < .00001)
    return point;
  return normalize(source * cos(original) + tangent / magnitude * sin(original));
#endif
}

// A volume-preserving spheroid compresses along the collision axis, rebounds,
// and relaxes. There is no subtraction of material from the surviving globe.
vec4 relaxedSurface(vec2 q, out float edge) {
  vec3 axis = rotateX(rotateZ(uImpactShape.xyz, uRotation), uTilt);
  if (uTide.w > 0.)
    axis = uTide.xyz;
  axis = vec3(dot(axis, uViewToWorld[0]), dot(axis, uViewToWorld[1]), dot(axis, uViewToWorld[2]));
  float axial = uTide.w > 0. ? 1. + uTide.w : 1. - uImpactShape.w, radial = inversesqrt(axial);
  vec3 origin = vec3(q, 0.) / radial + axis * dot(vec3(q, 0.), axis) * (1. / axial - 1. / radial);
  vec3 ray = vec3(0., 0., 1.) / radial + axis * axis.z * (1. / axial - 1. / radial);
  float a = dot(ray, ray), b = dot(origin, ray), c = dot(origin, origin) - 1.;
  float discriminant = b * b - a * c;
  edge = 1. - sqrt(max(0., 1. - discriminant / a));
  if (discriminant < 0.)
    return vec4(0., 0., 1., -99.);
  float z = (-b + sqrt(discriminant)) / a;
  return vec4(normalize(origin + ray * z), z);
}
uniform vec4 uContactClimate;  // pre-impact water, ice, vegetation and pre-impact weight
void applySurfaceClimate(inout vec3 color, inout float landMask, out float freeze, vec3 b,
                         float detail, float type, float water, float ice, float vegetation) {
  float terrain = fbm(b * 5.2);
  if (water > .0001) {
    float flood = 1.0 - smoothstep(water - .02, water + .04, terrain);
    flood = mix(flood, 1.0, step(.9999, water));
    color = mix(color, vec3(.025, .18, .38), flood);
    landMask *= 1. - flood;
  }
  freeze = 0.;
  if (ice > .0001) {
    freeze = type == 1.0 ? (1.0 - landMask) * min(1.0, ice / .69)
                         : 1.0 - smoothstep(ice - .03, ice + .04, terrain);
    color = mix(color, vec3(.79, .89, .94), freeze * .95);
  }
  // Ecosystem color changes use fixed geography, so recovery never moves continents.
  if (type != 3.0 && type != 4.0 && type != 6.0 && type != 7.0 && type != 8.0) {
    float greenery = landMask * (1. - min(1., ice)) * smoothstep(.30, .65, fbm(b * 14.));
    vec3 drySoil = vec3(.33, .25, .15) * (.7 + .5 * detail);
    if (type == 1.0) {
      greenery = max(greenery, landMask * smoothstep(.9, 1.3, color.g / max(.01, color.r)));
      color = mix(color, drySoil, greenery * (1. - vegetation) * .85);
    } else
      color = mix(color, vec3(.10, .28, .10) * (.7 + .6 * detail), greenery * vegetation * .85);
  }
}
// Orthographic camera rays share the terrain's view, tilt and spin transforms.
vec3 earthCloudShell(vec2 q, float height) {
  float blend = smoothstep(900., 2400., 2. / max(.00001, uPixelSize)) * step(.75, uVolumeQuality);
  float radius = 1. + height / ${EARTH_RADIUS_KM}. * blend;
  return bodyNormal(uViewToWorld * normalize(vec3(q, sqrt(max(0., radius * radius - dot(q, q))))));
}
// The second set of UVs moves the wrap by half a turn. Both reads use
// REPEAT, so the sampled texels match, but only the continuous coordinates
// provide correct implicit mip derivatives in a quad crossing longitude 180.
vec3 cloudTexels(vec3 p) {
  vec2 uv = vec2(atan(p.y, p.x) / (2. * PI) + .5, asin(clamp(p.z, -1., 1.)) / PI + .5);
  vec2 wrapped = vec2(fract(uv.x + .5) - .5, uv.y);
  vec3 primary = texture2D(uEarthClouds, uv).rgb;
  vec3 alternate = texture2D(uEarthClouds, wrapped).rgb;
  return abs(uv.x - .5) > .25 ? alternate : primary;
}
vec3 earthCloudAtlas(vec3 cloudPoint) {
  vec3 density = cloudTexels(cloudPoint);
  vec3 high =
      rotateZ(cloudPoint, .025 * sin(uWeatherTime * .018) * (1. - cloudPoint.z * cloudPoint.z));
  density.b = cloudTexels(high).b;
  return density;
}
// Optical depths compose after the coastal finish; never depend on sunlight.
vec3 earthCloudDensity(vec3 b, out float response) {
  float compression, clearing;
  vec3 cloudPoint = weatherCoordinate(shockCloudCoordinate(b, compression, clearing));
  response = max(0., uAir) * (1. + 1.8 * compression) * (1. - clamp(clearing, 0., 1.));
  if (uEarthCloudsReady > .5) {
    return earthCloudAtlas(cloudPoint);
  }
  vec3 cloudFlow = rotateZ(cloudPoint, .04 + .06 * sin(cloudPoint.z * 5.));
  vec3 curl = vec3(fbm(cloudFlow * 5.), fbm(cloudFlow * 5. + vec3(5., 2., 1.)),
                   fbm(cloudFlow * 5. + vec3(1., 7., 3.))) -
              .5;
  vec3 flow = cloudFlow * vec3(10., 10., 16.) + curl * 2.8;
  float systems = smoothstep(.40, .64, fbm(cloudFlow * 3.7 + vec3(4., 1., 7.)));
  float cloudBase = fbm(flow + vec3(2., 0., .1));
  float wisps = fbm(flow * 3.8 + curl * 2.);
  // A meandering midlatitude front on the sphere, broken into weather systems.
  float frontLat = .50 + .22 * (cloudFlow.x * cloudFlow.x - cloudFlow.y * cloudFlow.y) +
                   .17 * cloudFlow.y + .13 * curl.z;
  float across = (abs(cloudFlow.z) - frontLat) / (.062 + .028 * systems);
  float frontal = exp(-across * across) * smoothstep(.29, .58, cloudBase + systems * .17);
  float threads = .5 + .5 * sin(across * 11. + curl.x * 6. + wisps * 3.);
  float cloud = pow(smoothstep(.54, .74, cloudBase + (wisps - .5) * .12), 1.35) * systems * .72;
  cloud += frontal * (.44 + .30 * threads + .23 * wisps) * 1.;

  return vec3(cloud * .5, cloud * .5, cloud * .12);
}
vec3 earthCloudCompose(vec3 color, vec3 density, float response) {
  vec3 tau = density * vec3(1.2, 3.5, .45) * response, alpha = vec3(1.) - exp(-tau);
  color = mix(color, vec3(.90, .94, .97), alpha.r);
  color = mix(color, vec3(.99, .99, .98), alpha.g);
  return mix(color, vec3(.95, .97, 1.), alpha.b);
}

vec3 exposedImpactMaterial(vec3 p, float heat, vec4 site);
// Zonal jets on extrasolar giants. Two long-lived vortices bend the cloud
// lanes locally. The longitude delta wraps, including across the map seam.
vec3 extrasolarWeather(vec3 b) {
  float compression, clearing;
  vec3 air = shockCloudCoordinate(b, compression, clearing);
  vec3 wind = weatherCoordinate(air);
  vec3 traits = fract(uSurfaceSeed * vec3(.7548777, .5698403, .438579));
  float lat = asin(clamp(air.z, -1., 1.)), lon = atan(air.y, air.x);
  float phase = traits.x * 2. * PI;
  float waves = 9. + 29. * traits.y;
  float frequency = 3. + floor(5. * traits.z);
  float wave = sin(frequency * atan(wind.y, wind.x) + lat * 7. + phase);
  float jet = lat + (.012 + .046 * traits.x) * wave * (1. - air.z * air.z);
  float eye = 0., crest = 0.;
  for (int i = 0; i < 2; i++) {
    float side = 1. - 2. * float(i);
    float dl = lon - phase - float(i) * PI;
    float size = (.16 + .17 * traits.z) * (1. - .28 * float(i));
    float center = side * (.21 + .38 * traits.x);
    vec2 d = vec2(atan(sin(dl), cos(dl)), (lat - center) * 1.93) / size;
    float radius = length(d);
    if (radius < 3.) {
      float twist =
          side * (3.6 + .24 * sin(uWeatherTime * .31 + phase)) * exp(-radius * radius * .56);
      vec3 swirl = rotateZ(vec3(d, 0.), twist);
      jet += (swirl.y - d.y) * size * .52 * (1. - smoothstep(2., 3., radius));
      vec3 spun = rotateZ(swirl, side * (radius * 1.7 - uWeatherTime * .19));
      float curl = fbm(spun * vec3(3., 5., 1.) + phase);
      float ring = radius + .22 * (curl - .5);
      float bands = .5 + .5 * sin(23. * ring + curl * 4.);
      eye += (1. - smoothstep(.58, 1.12, ring)) * (.41 + .52 * curl);
      crest += (1. - smoothstep(.025, .36, abs(ring - 1.04))) * (.35 + .6 * bands);
    }
  }
  vec3 p = rotateZ(wind, phase + .24 * sin(jet * 13. + phase));
  p.z = sin(jet);
  float fold = fbm(p * vec3(9., 9., 19.) + phase);
  float fine = fbm(p * vec3(23., 23., 72.) + 3.2 * fold + uWeatherTime * .022);
  float front = jet + .046 * (fold - .5) + .018 * (fine - .5);
  float belt = sin(waves * front + phase + 1.6 * sin(front * 6. + phase));
  float filament = .5 + .5 * sin(front * (92. + 83. * traits.x) + fine * 4.);
  float opacity = smoothstep(-.38, .84, belt + .51 * (fine - .5) + .43 * (traits.y - .5));
  vec3 pearl = mix(uTint, vec3(1., .99, .95), .56 + .26 * traits.x);
  vec3 pigment = mix(uTint, vec3(.97, .57, .32), smoothstep(.04, .28, uTint.r - uTint.b) * .47);
  // Secondary pigments follow the storm tracks, not the viewing angle.
  vec3 trace = mix(vec3(.28, .69, .87), vec3(1., .65, .29), traits.z);
  pigment = mix(pigment, trace, .38 * smoothstep(.32, .67, fold));
  vec3 clouds = mix(pigment, pearl, opacity * (.65 + .32 * fold));
  clouds = mix(clouds, pigment, eye);
  float detail = 1. - smoothstep(.008, .047, uPixelSize);
  float streaks = (.076 * (filament - .38) + .14 * (fine - .5)) * detail;
  float froth = crest * (.58 + .52 * fine) + smoothstep(.49, .79, fine) * .18;
  return mix(clouds + streaks, vec3(1., .99, .96), clamp(froth * (1. - clearing), 0., 1.));
}
`;

const sharedShader =
  shaderHeader +
  `#ifdef ORBITA_COMPATIBLE_NOISE
${bakedNoise}#else
${runtimeNoise}#endif
` +
  materialFunctions;
const authoringShader = shaderHeader + bakedNoise + materialFunctions;
export { authoringShader, sharedShader, vertex };
