const impactPlumeShader = `
vec3 surfaceWorld(vec3 p) {
  return rotateX(rotateZ(p, uRotation), uTilt);
}
vec3 toView(vec3 p) {
  return vec3(dot(p, uViewToWorld[0]), dot(p, uViewToWorld[1]), dot(p, uViewToWorld[2]));
}
uniform float uEjectaGravity;
// Local coordinates are measured in crater radii. Advection and toroidal roll
// make the cap boil rather than merely scaling a static noise cloud.
uniform vec2 uProjectileMix;  // fractions of ice and metal in the incoming body
float plumeDensity(vec3 local, float age, float scale, float material) {
  vec3 p = local / max(.001, scale);
  float h = p.z, r = length(p.xy), azimuth = atan(p.y, p.x);
  float birth = smoothstep(0., .10, age), death = 1. - smoothstep(9., 18., age);
  if (h < -.15 || death <= 0.)
    return 0.;
  float water = 1. - step(.5, abs(material - 1.)), gas = 1. - step(.5, abs(material - 2.));
  if (material > 2.5) {
    // A range of launch speeds at similar angles produces a hollow dust sheet.
    // At a given radius gravity lowers the sheet by g*t²/2. Slow grains land first.
    float flight = max(.035, age - .16 * (1. - exp(-age * 3.)));
    float run = max(0., r - .45 * (1. - exp(-age * 3.))), speed = run / flight;
    vec2 bearing = p.xy / max(.001, r);
    float ribs = noise(vec3(bearing * 6., 1.7)) + .32 * noise(vec3(bearing * 19., 4.));
    float altitude = run * (.8 + .48 * ribs) - 1.3 * uEjectaGravity * flight * flight;
    float thickness = .12 + run * .14;
    float sheet = exp(-pow((h - altitude) / thickness, 2.));
    float envelope =
        smoothstep(.05, .75, speed) * (1. - smoothstep(2.5 + ribs, 4. + 2. * ribs, speed));
    float grains = noise(vec3(bearing * 15., speed * 2.8));
    float streamers = smoothstep(.39, .92, ribs) * smoothstep(.19, .78, grains);
    float dust = sheet * envelope * (.055 + 1.4 * streamers) / (1. + .55 * flight * flight);
    float vapor = exp(-length(p) / (.32 + age * 1.6)) * exp(-age * 4.);
    return (dust + vapor) * birth * death * smoothstep(-.10, .12, h);
  }
  float rise = (1. - exp(-age * .52)) * 5.2 - .7 * smoothstep(8., 18., age);
  float spread = .65 + sqrt(min(age, 10.)) * .8 + max(0., age - 5.) * .13;
  float capHeight = mix(.65, .85, gas) * spread;
  // A rolling vortex feeds the rim; shear and buoyancy break it into lobes.
  vec3 flow = p;
  float roll = atan(h - rise, r - spread * .65);
  flow.xy *= 1. + .12 * sin(roll - age * .9);
  flow.z += .35 * cos(roll - age * .9);
  flow.xy -= vec2(.08, -.045) * age * max(0., h);
  vec3 drift = vec3(age * .13, -age * .11, -age * .62);
  vec3 warp = vec3(noise(flow * 1.2 + drift), noise(flow * 1.2 + drift + vec3(7., 3., 1.)),
                   noise(flow * 1.2 + drift + vec3(2., 9., 4.))) -
              .5;
  vec3 curled = rotateX(rotateZ(flow + warp * 1.25, .73), .51);
  float turbulence = noise(curled * 2.4 + drift);
  float detail = noise(curled * 6.2 - drift * .7);
  float lobes = 1. + .14 * sin(azimuth * 7. + age * .3) + .08 * sin(azimuth * 11. - age * .23);
  float cap = 1. - length(vec2(r / (spread * lobes), (h - rise) / capHeight));
  float stem =
      1. - length(vec2(r / (.32 + .22 * sqrt(age + .01)), (h - rise * .45) / max(.2, rise * .72)));
  float torus = 1. - length(vec2((r - spread * .72) / (spread * .40), (h - rise) / (spread * .53)));
  float breakup = (turbulence - .5) * .65 + (detail - .5) * .23;
  // Roll the underside of the cap back into the column. The thin
  // entrained sheet wraps more tightly near the centre of each eddy.
  vec2 eddy = vec2(r / spread - .71, (h - rise) / capHeight + .13) + .18 * warp.xz;
  float winding = age * 1.5 / (1. + 9. * dot(eddy, eddy));
  float ribbon = abs(eddy.x * sin(winding) + eddy.y * cos(winding) + .09 * (detail - .5));
  float curl = smoothstep(.35, 1.7, age) * exp(-dot(eddy, eddy) * 4.);
  float shape = max(max(cap, stem * .75), torus * .85);
  shape += curl * (.48 * exp(-ribbon * 16.) - .25) + .11 * (warp.x + warp.y);
  float density = smoothstep(.04, .48, shape + breakup);
  // Ground-hugging surge grows while the hot column rises, then settles away.
  float surgeRadius = .7 + 3. * sqrt(age + .01);
  float surge =
      1. - length(vec2((r - surgeRadius) / (.45 + age * .12), (h - .17) / (.23 + age * .045)));
  density = max(density, smoothstep(.04, .45, surge + breakup) * exp(-age * .25));
  // Scalloped excavation crown: tall water sheets, shorter incandescent rock jets.
  float crownHeight = max(.15, (water * 2.5 + 2.) * age - age * age * 1.3);
  float crownRadius = .45 + age * 1.7;
  float crown = exp(-pow((r - crownRadius - h * .32) / (.16 + age * .16), 2.));
  crown *= exp(-pow((h - crownHeight * .5) / max(.2, crownHeight * .55), 2.));
  crown *= .25 + .75 * pow(.5 + .5 * sin(azimuth * 17. + turbulence * 2.), 4.);
  density = max(density, crown * exp(-age * .65) * (1. - gas * .65));
  // Narrow jets overtake the dense excavation curtain, then fall back.
  // Evaluate their ballistic envelope in crater radii so small hits stay local.
  float flight = min(age, 4.);
  float jetTop = max(0., flight * (mix(4.2, 6.4, water) - 1.6 * flight));
  float jetRadius = .45 + flight * 1.8 + h * (.42 + .12 * sin(azimuth * 3.));
  float jetOffset = (r - jetRadius) / (.20 + flight * .14);
  float jets = exp(-jetOffset * jetOffset);
  float ribs = .5 + .5 * cos(azimuth * 11. + 1.7 * sin(azimuth * 3.) + h * .34);
  jets *= smoothstep(.46, .93, ribs) * smoothstep(.1, .6, h) *
          (1. - smoothstep(jetTop * .55, jetTop + .01, h));
  density = max(density, jets * (1. - gas) * exp(-flight * .42));
  if (water > .5) {
    // The cavity closes behind the outward spray and feeds a narrower rebound jet.
    float rebound = max(0., age - 1.35);
    float tip = max(0., rebound * (5.8 - 1.55 * rebound));
    float shaft = .22 + .75 * pow(1. - clamp(h / max(.1, tip), 0., 1.), 2.);
    float jet =
        exp(-pow((r + .16 * warp.x * h) / shaft, 2.)) * (1. - smoothstep(tip * .78, tip + .08, h));
    density = mix(density, density * .48, smoothstep(.7, 2., age));
    density += jet * smoothstep(0., .65, rebound) * (1. - smoothstep(2.4, 3.75, rebound));
  }
  float core =
      exp(-dot(p - vec3(0., 0., .45), p - vec3(0., 0., .45)) / (.5 + age * 3.)) * exp(-age * 3.8);
  // Expanding ice vapor outruns the mineral cap and tears into wisps.
  float frost = length(vec2(r / (spread * 1.21), (h - rise * 1.13) / capHeight));
  float veil =
      exp(-abs(frost - 1. + .22 * warp.z) * 7.) * smoothstep(.25, .72, turbulence + .25 * detail);
  density += uProjectileMix.x * veil * 1.5 * exp(-age * .18);
  density = max(density, core);
  // Dissolution is spatial as well as temporal, so the ending never fades a solid blob.
  density *= 1. - smoothstep(7., 18., age) * (.35 + .65 * turbulence);
  return density * birth * death * smoothstep(-.12, .12, h);
}
vec4 impactVolume(vec2 q, float surfaceZ) {
  if (uGiantImpact > .5 || uBlastPower <= 0.0 || uBlastAge < 0.0 || uBlastAge >= 18.0)
    return vec4(0.0);
  vec3 normal = surfaceWorld(normalize(uBlastPoint));
  vec3 tangent = surfaceWorld(uBlastTangent), across = cross(normal, tangent);
  float age = uBlastAge, scale = uBlastScale;
  float bound = scale * (4.5 + sqrt(min(age, 12.) + .01) * 2.0);
  if (uBlastMaterial > 2.5)
    bound = max(bound, scale * min(13., 2. + 4.5 * age));
  vec3 centre = toView(normal * (1.0 + scale * 2.2));
  vec2 delta = q - centre.xy;
  float discriminant = bound * bound - dot(delta, delta);
  if (discriminant <= 0.0)
    return vec4(0.0);
  float dz = sqrt(discriminant), front = centre.z + dz, back = max(centre.z - dz, surfaceZ);
  if (front <= back)
    return vec4(0.0);
  float samples = mix(32., 64., uVolumeQuality), stepSize = (front - back) / samples;
  vec4 accumulated = vec4(0.0);
  vec3 light = normalize(uLight + vec3(.4, .6, .6));
  float material = uBlastMaterial;
  for (int j = 0; j < 64; j++) {
    if (float(j) >= samples || accumulated.a > .985)
      break;
    // Midpoint integration avoids a screen-space stipple pattern in the smoke.
    float z = front - (float(j) + .5) * stepSize;
    vec3 world = uViewToWorld * vec3(q, z), offset = world - normal;
    vec3 local = vec3(dot(offset, tangent), dot(offset, across), dot(offset, normal));
    local.x -= uObliquity * (.95 * max(0., local.z) + scale * min(age, 3.) * .8);
    float density = plumeDensity(local, age, scale, material);
    density *= 1. - smoothstep(bound * .82, bound, length(vec3(q - centre.xy, z - centre.z)));
    if (density > .01) {
      float overhead = clamp(local.z / (scale * 5.) + .25, 0., 1.);
      vec3 localLight = vec3(dot(light, tangent), dot(light, across), dot(light, normal));
      float lightDensity = plumeDensity(local + localLight * scale * .55, age, scale, material);
      float edgeLight = .38 + .62 * exp(-lightDensity * 1.8);
      vec3 rock = mix(vec3(.085, .067, .053), vec3(.65, .59, .49), overhead) * edgeLight;
      vec3 steam = mix(vec3(.32, .47, .57), vec3(.96, .98, 1.), overhead) * (.65 + .35 * edgeLight);
      vec3 gas = mix(vec3(.10, .075, .065), vec3(.58, .45, .32), overhead) * edgeLight;
      vec3 smoke = material > 2.5
                       ? mix(vec3(.33, .30, .27), vec3(.74, .71, .65), edgeLight * overhead)
                   : material > 1.5 ? gas
                   : material > .5  ? steam
                                    : rock;
      float eddies = noise(local / scale * 5. + vec3(0., 0., -age * .65));
      float wet = 1. - step(.5, abs(material - 1.));
      float cooling = material > 2.5 ? 3.8 : mix(.85, 2.2, wet);
      float hot = exp(-age * cooling) * exp(-dot(local, local) / (scale * scale * 10.));
      hot *= .65 + eddies * .8;
      smoke += vec3(.65, .19, .035) * (1. - wet) * exp(-age * cooling) *
               exp(-length(local.xy) / scale) * (.3 + eddies * .7);
      vec3 fire = mix(vec3(2.8, .30, .03), vec3(5., 4.3, 3.), hot);
      // The contact flashes through the water, then the lifted spray scatters
      // pale blue-white light. Only the compact core retains the flash color.
      if (wet > .5) {
        float coreFlash = exp(-age * 7. - dot(local, local) / (scale * scale * 1.5));
        fire = mix(vec3(1.36, 1.83, 2.10), fire, coreFlash);
      }
      vec3 color = mix(smoke, fire, clamp(hot * 1.8, 0., 1.));
      // Backlit spray tips stay pearly while newly excavated rock cools to amber.
      float loft = smoothstep(.6, 2.8, local.z / scale) * exp(-age * .54) * (.4 + eddies * .6);
      if (material < 1.5)
        color += mix(vec3(1.55, .46, .07), vec3(.55, .96, 1.25), wet) * loft;
      float ice = uProjectileMix.x, metal = uProjectileMix.y;
      float frost = ice * smoothstep(.03, .65, age) * (.42 + .56 * overhead);
      color = mix(color, vec3(.42, .91, 1.44) * (.56 + edgeLight * .72 + eddies * .46), frost);
      color += metal * vec3(.7, .68, .46) * hot;
      color = vec3(1.) - exp(-color * 1.25);
      float alpha = 1.0 - exp(-density * stepSize / max(.001, scale) * 2.7 * min(1.5, uBlastPower));
      accumulated.rgb += (1.0 - accumulated.a) * color * alpha;
      accumulated.a += (1.0 - accumulated.a) * alpha;
    }
  }
  return accumulated;
}
`;

export { impactPlumeShader };
