import { TAU } from './coordinates.js';

function diskShell() {
  const vertices = [];
  const step = TAU / 24;
  const point = (i, j) => {
    const a = i * step;
    const b = j * step;
    const r = Math.cos(b);
    return [r * Math.cos(a), r * Math.sin(a), Math.sin(b)];
  };
  for (let i = 0; i < 24; i++)
    for (let j = -6; j < 6; j++) {
      const a = point(i, j);
      const b = point(i + 1, j);
      const c = point(i, j + 1);
      const d = point(i + 1, j + 1);
      vertices.push(...a, ...b, ...c, ...c, ...b, ...d);
    }
  return new Float32Array(vertices);
}
const diskAxes = 'vec3(17.,17.,5.6)';
const diskVertex = `
attribute vec3 aShell;
uniform vec4 uBasis, uScreen;
uniform vec3 uEye;
varying vec3 vRay;
void main() {
  vRay = aShell * ${diskAxes} * 1.03 - uEye;
  float y = dot(vRay.xy, uBasis.yx);
  float depth = -uBasis.z * y - uBasis.w * vRay.z;
  vec2 view = vec2(dot(vRay.xy, vec2(uBasis.x, -uBasis.y)), uBasis.z * vRay.z - uBasis.w * y);
  gl_Position = vec4(uScreen.xy * depth + view * uScreen.zw, 0., depth);
}
`;
const diskFragment = `
precision highp float;
varying vec3 vRay;
uniform sampler2D uNoise;
uniform vec3 uEye;
uniform vec2 uSpiral;
uniform float uOpacity, uPixelAngle;

// For an ellipsoidal Gaussian the peak on a ray is its closest point
// in scaled space. This also works exactly in the plane of the galaxy.
vec3 peak(vec3 axes) {
  vec3 d = vRay / axes;
  return uEye + vRay * max(0., -dot(uEye / axes, d) / dot(d, d));
}
float density(vec3 p) {
  return exp(-dot(p, p));
}
vec3 noise(vec2 p) {
  return texture2D(uNoise, p).rgb - .5;
}
// Smooth the largest cells before warping the finer bands of gas.
vec3 smoothNoise(vec2 p) {
  vec2 q = p * 256. - .5;
  return noise((floor(q) + smoothstep(0., 1., fract(q)) + .5) / 256.);
}
vec3 clouds(vec2 p) {
  mat2 spin = mat2(1.74, 1.23, -1.23, 1.74);
  vec3 broad = smoothNoise(p);
  p = spin * (p + broad.xy * .0025);
  vec3 eddy = smoothNoise(p);
  p = spin * (p + eddy.yz * .0021);
  vec3 wisps = noise(p);
  p = spin * (p + wisps.xz * .0019);
  return broad * .33 + eddy * .31 + wisps * .26 + noise(p) * .23 + noise(spin * p) * .17;
}
// Small associations are unresolved light, never extra catalog entries.
// Their centers stay inside cells in the rotating density-wave frame.
// Fade the wings before a cell boundary and average the pinpoints at distance.
vec3 nurseries(vec2 position, vec3 turbulence, float pixel) {
  vec2 cell = position / .72;
  vec3 seed = texture2D(uNoise, (floor(cell) + .5) / 256., -8.).rgb;
  vec2 offset = fract(cell) - (.32 + .36 * seed.xy);
  float radius = length(offset);
  vec2 drift = offset + turbulence.xy * .17;
  float shape = length(drift) * (1.55 - .79 * seed.x + .42 * turbulence.z);
  float width = .024 + .033 * seed.y;
  float area = width * width + pixel * pixel;
  float point = exp(-dot(offset, offset) / area) * width * width / area;
  float envelope = 1. - smoothstep(.14, .32, radius);
  float cloud = exp(-24. * shape * shape);
  float shell = 1. - smoothstep(.014, .079, abs(shape - .17));
  float line = smoothstep(.65, .88, seed.z);
  vec3 gas = mix(vec3(.14, .57, 1.), vec3(1., .095, .21), line);
  float clumps = max(.06, .73 + turbulence.z * 1.35 + turbulence.x * .8);
  vec3 group = gas * (cloud * clumps + shell * .21) + vec3(.85, .96, 1.) * point * 2.9;
  return group * envelope * smoothstep(.15, .63, seed.z);
}
void main() {
  vec3 envelope = peak(${diskAxes}) / ${diskAxes};
  float extent = dot(envelope, envelope);
  float edge = 1. - smoothstep(.035, .17, abs(uEye.z) / max(length(uEye), .001));
  vec3 disk = peak(vec3(10., 10., .52));
  float r = max(.1, length(disk.xy));
  float fade = 1. - smoothstep(9.8, 15.4, r);
  float height = disk.z / .52;
  float plane = fade * exp(-height * height);
  float halo = density(peak(vec3(9.8, 9.8, 1.1)) / vec3(9.8, 9.8, 1.1));
  // Shear turbulent gas along the flow. Give it vertical structure
  // for grazing lines of sight, without a seam at the polar meridian.
  float turn = log(r / 8.2) * 1.97;
  vec2 stream = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * disk.xy;
  vec3 drift = smoothNoise(disk.xy / 840.);
  vec3 spurs = smoothNoise(stream / 530.);
  vec3 grain = noise(disk.xy / 15.) + noise(disk.xy / 6.7) * .65;
  vec3 gas = clouds((stream + drift.xy * .62 + grain.xy * .058) / 280.);
  vec2 patch = disk.xy + .24 * gas.xy;
  vec3 knots = noise(patch / 52.) * .72 + noise(patch / 21.) * .51;
  // At grazing angles many arms overlap. Sample a nearer cross-section
  // of the disk for the vertical structure, avoiding foreshortened streaks.
  float lane = 0.;
  if (edge > 0.) {
    float distance = length(uEye.xy);
    vec2 radial = uEye.xy / max(distance, .001);
    vec2 tangent = vec2(-radial.y, radial.x);
    float depth = max(distance - 6.5, distance * .55);
    vec3 ray = normalize(vRay);
    vec3 front = uEye + ray * (depth / max(.25, -dot(ray.xy, radial)));
    float arc = atan(uEye.y, uEye.x) / 6.2831853;
    vec2 section = vec2(arc + dot(tangent, front.xy) / 59., front.z / 22.);
    vec3 filaments = noise(section) * .52 + noise(section * 2.) * .37 + noise(section * 5.) * .26;
    gas = mix(gas, filaments, edge);
    grain = mix(grain, noise(section * 8.), edge);
    knots = mix(knots, noise(section * 3.), edge);
    drift *= 1. - edge;
    lane = front.z * 4.7 + filaments.z * .78;
  }
  float phase = atan(disk.y, disk.x + .00001) + log(r / 2.2) * uSpiral.y;
  float wave = phase * uSpiral.x + drift.x * 1.65 + gas.x * 3.16 + knots.z * .64;
  float arms = mix(pow(.5 + .5 * cos(wave), 2.), .26, edge);
  float ridge = pow(.5 + .5 * cos(wave - .40 + gas.z * 3.5 + spurs.y * 3.4), 7.);
  float braid = pow(.5 + .5 * cos(wave - 1.07 + 1.66 * spurs.y + 2.1 * gas.z), 11.);
  float lanes = pow(.5 + .5 * cos(wave + .86 + gas.y * 3.1 + spurs.z * 1.35), 6.);
  float structure =
      max(.08, 1. + 3.4 * gas.y + 1.6 * gas.z + knots.r * 1.5 + grain.g * 1.2 + drift.b * 1.35);
  float stars = smoothstep(.13, .54, grain.b + knots.r * .39 + gas.y * .38);
  float population = smoothstep(1.5, 3.8, r) * plane;

  // The central bar and bulge are thicker than the young spiral arms.
  vec3 bar = peak(vec3(4.9, 1.42, 1.18)) / vec3(4.9, 1.42, 1.18);
  float core = length(peak(vec3(1., 1., .79)) / vec3(1., 1., .79));
  vec3 light = vec3(1., .52, .205) * (1.14 * density(bar) + .84 * exp(-core * .46));
  light += vec3(1., .91, .70) * 2.75 * exp(-core * 1.05);
  light += vec3(.48, .48, 1.) * halo * (.17 + .23 * edge);
  light *= 1. + plane * (gas.x * .7 + stars * .68 + grain.y * .4 + knots.x * .23);
  vec3 young = mix(vec3(.18, .44, 1.), vec3(.64, .96, 1.), smoothstep(-.05, .38, gas.y));
  float emission = mix((.55 * arms + .48 * ridge) * (1. + spurs.x * 1.18) + .052, .66, edge);
  light += young * emission * structure * population;
  light += vec3(.32, .27, .89) * (1. - edge) * braid * (.23 + structure * .21) * population;
  light += vec3(.68, .85, 1.) * stars * (.18 + .91 * arms) * population;
  light +=
      vec3(1., .085, .31) * smoothstep(.16, .41, gas.z + knots.g * .46) * arms * population * 1.85;
  float pixel = .5 * length(disk - uEye) * uPixelAngle / .72;
  float banks = (.12 * arms + .77 * ridge + .38 * braid) * (1. - edge);
  light += nurseries(disk.xy, gas + .58 * knots, pixel) * banks * population * 2.24;

  // A thin, irregular lane of foreground dust crosses the bulge in profile.
  float dust = mix(lanes * population, exp(-lane * lane) * fade, edge);
  dust *= smoothstep(-.41, .21, gas.z + knots.y * .4 + grain.g * .2) + edge * .46;
  light *= exp(-vec3(1.65, 2.31, 2.85) * dust);
  light += vec3(.09, .041, .036) * dust;
  light = (1. - exp(-light)) * uOpacity * (1. - smoothstep(.57, 1., extent));
  gl_FragColor = vec4(light, max(light.r, max(light.g, light.b)));
}
`;

export { diskVertex, diskFragment, diskShell };
