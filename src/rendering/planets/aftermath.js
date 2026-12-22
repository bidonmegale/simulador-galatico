// Runtime materials stay separate from the baked albedo and share its
// body-space coordinate system. The simulation supplies all long-term ages.
const aftermathShader = `
uniform vec4 uDeposit[8];     // medium, ice fraction, metal fraction, strength
uniform vec4 uWeathering[8];  // age, wave angle, wave strength, suspended vapor
uniform vec4 uReturnPlane;    // orbital pole and recent rain of molten rock
uniform vec3 uWaterPhase;     // retained surface water, cold trapping, vapor fraction
uniform float uActiveSite;

// Condensate streaks rotate in the local tangent plane and shear into zonal bands.
// The stain vanishes in physical time even when the impact animation was skipped.
vec3 stormMaterial(vec3 color, vec2 p, float age, float strength, float ice) {
  float t = 1. - exp(-age * 1.7);
  p.x = (p.x - p.y * t * 2.) / (1. + 3.3 * t);
  p.y *= 1.12 + .23 * t;
  float r = length(p);
  if (r > 1.65)
    return color;
  float turn = 2.3 * exp(-r * r * .85) * (1. + t * 1.7);
  vec2 v = rotateZ(vec3(p, 0.), turn).xy;
  float fold = fbm(vec3(v * 3., t * 2.));
  float bands = fbm(vec3(v.x * 6., v.y * 18., fold * 3.));
  float swirl = length(v) + .32 * (fold - .5) + .18 * (bands - .5);
  float mask = 1. - smoothstep(.48, 1.40, swirl);
  float bow = exp(-pow(abs(swirl - .85) / .14, 2.)) * (.35 + .65 * bands);
  float filaments = smoothstep(.37, .74, bands + .12 * sin(24. * swirl - 4. * fold));
  vec3 mineral = mix(vec3(.66, .33, .20), vec3(.54, .62, .82), ice);
  vec3 vapor = mix(vec3(1., .82, .54), vec3(.81, .97, 1.), ice);
  vec3 deck = mix(mineral, vapor, filaments);
  return mix(color, deck, strength * mask * .93) + vapor * bow * strength * .35;
}

// The water depth changes the travel time. Irregular, separated wave crests
// follow geodesic distance, so even a front spanning an ocean hugs the globe.
vec3 returningWater(vec3 color, vec3 p, float angle, float radius, vec4 weather, float mask) {
  float width = max(max(.005, uPixelSize * 1.35), min(.034, radius * .6));
  float delta = angle - weather.y;
  if (abs(delta) < width * 12. && weather.z > .001) {
    float spray = fbm(p * 88.);
    float x = delta / width + (spray - .5) * 1.6;
    float crest = exp(-x * x) + .65 * exp(-pow(abs(x + 3.2) * .80, 2.)) +
                  .37 * exp(-pow(abs(x + 7.1) * .63, 2.));
    float train = (1. - smoothstep(.0, 2., x)) * smoothstep(-12., -4., x);
    vec3 turquoise = vec3(.08, .64, .74);
    color = mix(color, turquoise, weather.z * mask * train * .48);
    color = mix(color, vec3(.86, .99, 1.), crest * (.42 + spray * .55) * weather.z * mask);
  }
  return color;
}

// Narrow glassy swaths remain on both worlds after a grazing encounter.
vec3 grazingTrack(vec3 color, vec2 p, float heat, float opacity) {
  float edge = fbm(vec3(p * 6., 2.));
  float cut = p.y + .10 * sin(p.x * 3.) + .16 * (edge - .5);
  float footprint = length(vec2((p.x - .44) * .60, cut * 2.4));
  float width = 1. - smoothstep(.62, 1.16, footprint + .24 * (edge - .5));
  float fibers = abs(sin(49. * cut + edge * 3.));
  float glass = smoothstep(.56, .91, fibers);
  vec3 mineral = mix(vec3(.53, .37, .29), vec3(.84, .68, .49), edge * .6 + .4 * glass);
  vec3 melt = mix(vec3(.94, .22, .035), vec3(1., .85, .36), glass);
  return mix(color, mix(mineral, melt, heat) * (.85 + edge * .3), opacity * width);
}
`;

export { aftermathShader };
