const exposedMaterialShader = `

// Newly exposed material uses irregular melt channels and mineral islands.
// These are intrinsic colors, not a directional lighting or relief shadow term.
vec3 exposedImpactMaterial(vec3 p, float heat, vec4 site) {
  float depth =
            (1. - smoothstep(0., site.w * 1.3, acos(clamp(dot(normalize(p), site.xyz), -1., 1.)))) *
            .18,
        grain = noise(p * 145.);
  // A finite, surface-tangent flow carries molten channels outward and curls
  // them around the basin. It settles exactly onto the saved mineral texture.
  float live = uGiantImpact > .5 && uGiantImpact < 1.5 && uBlastPower > 0. &&
                       dot(site.xyz, normalize(uBlastPoint)) > .9999
                   ? 1.
                   : 0.;
  float age = max(0., uBlastAge), fade = 1. - smoothstep(9., 14., age);
  float travel = live * age * exp(-age * .38) * fade;
  float cosine = dot(p, site.xyz);
  vec3 outward = p * cosine - site.xyz;
  vec3 swirl = cross(site.xyz, p);
  vec3 advected = normalize(p - (outward * .16 + swirl * .10) * travel);
  vec3 flow = advected * 14.;
  vec3 warped = flow + (vec3(noise(flow + 17.), noise(flow + 39.), noise(flow + 61.)) - .5) * 2.8;
  float cells = fbm(warped), rock = noise(warped * 3.7);
  float ridge = abs(noise(warped * 2.2) - .5);
  float channels = 1. - smoothstep(.018, .072, ridge);
  // Cooled strata follow the impact basin; their colors describe minerals,
  // never a normal/light dot product or an artificial dark hemisphere.
  float terrace = .5 + .5 * sin(depth * 91. + fbm(p * 27.) * 9.);
  float wall = smoothstep(.02, .19, depth);
  vec3 basalt = mix(vec3(.30, .34, .37), vec3(.65, .61, .53), smoothstep(.26, .78, cells));
  vec3 strata = mix(vec3(.45, .40, .36), vec3(.78, .70, .56), smoothstep(.22, .8, terrace));
  vec3 mineral = mix(strata, basalt, wall * .72) + (grain - .5) * .065;
  mineral += vec3(.10, .095, .08) * pow(rock, 5.);
  float molten = heat * smoothstep(.012, .16, depth);
  // Fresh molten islands brighten, then expose mineral crust between channels.
  float advancing = live * fade * exp(-pow((acos(clamp(cosine, -1., 1.)) - age * .22) / .18, 2.));
  molten = clamp(molten + advancing * .45, 0., 1.);
  float pools = smoothstep(.42, .66, cells) * (.50 + .50 * wall);
  float lava = clamp((channels * .90 + pools * .78) * molten, 0., .96);
  vec3 magma = mix(vec3(.94, .17, .025), vec3(1., .62, .12), smoothstep(.26, .76, cells));
  magma = mix(magma, vec3(1., .89, .48), channels * .65 * smoothstep(.42, .7, cells));
  vec3 color = mix(mineral, magma, lava);
  color += vec3(.24, .055, .008) * molten * (.22 + pools * .35);
  return clamp(color, 0., 1.);
}

`;
const mergingSurfacesShader = `
uniform float uGiantVapor, uSlabCount;
uniform float uCrustCount;
uniform vec4 uCrustAxis[2];
uniform vec3 uCrustCross[2];
uniform sampler2D uCrustMap;
uniform vec4 uEjectaSlabs[12];  // surface coordinates and radius relative to host
void giantSlabs(vec2 q, inout vec4 surface, inout float depth) {
  for (int i = 0; i < 12; i++) {
    if (float(i) >= uSlabCount)
      break;
    vec4 slab = uEjectaSlabs[i];
    if (slab.w <= 0.)
      continue;
    vec3 center = toView(surfaceWorld(slab.xyz));
    vec2 delta = q - center.xy;
    if (float(i) < uCrustCount) {
      if (dot(delta, delta) > 2.9 * slab.w * slab.w)
        continue;
      vec4 axis = i == 0 ? uCrustAxis[0] : uCrustAxis[1];
      vec3 a = axis.xyz, b = i == 0 ? uCrustCross[0] : uCrustCross[1];
      float det = a.x * b.y - a.y * b.x;
      if (abs(det) < 1e-9)
        continue;
      vec2 uv = vec2(delta.x * b.y - delta.y * b.x, a.x * delta.y - a.y * delta.x) / det;
      if (max(abs(uv.x), abs(uv.y)) >= 1.)
        continue;
      float z = center.z + uv.x * a.z + uv.y * b.z;
      if (z <= depth)
        continue;
      vec4 crust = texture2D(uCrustMap, vec2((float(i) + (uv.x + 1.) * .5) * .5, (uv.y + 1.) * .5));
      // Canvas composites a*t over this pixel. Together the two coverages
      // equal a, including the translucent perimeter of the shared texture.
      crust.a *= (1. - axis.w) / max(.00001, 1. - crust.a * axis.w);
      if (crust.a < .01)
        continue;
      float alpha = crust.a + surface.a * (1. - crust.a);
      surface =
          vec4((crust.rgb * crust.a + surface.rgb * surface.a * (1. - crust.a)) / alpha, alpha);
      depth = z;
      continue;
    }
    if (center.z <= depth)
      continue;
    vec2 d = delta / slab.w;
    if (dot(d, d) > 1.6)
      continue;
    float angle = float(i) * 2.4 + uBlastAge * (.7 + .12 * float(i));
    vec2 axis = vec2(cos(angle), sin(angle));
    vec2 p = vec2(dot(d, axis), dot(d, vec2(-axis.y, axis.x)));
    float edge = max(max(abs(p.x + .23 * p.y), abs(p.y) * 1.65), abs(p.x * .72 - p.y * .92));
    float aa = clamp(uPixelSize / slab.w, .03, .45);
    float cover = 1. - smoothstep(1. - aa, 1., edge);
    if (cover <= 0.)
      continue;
    float seam = 1. - smoothstep(.045, .22, abs(p.y + .27 * p.x - .24 + .11 * abs(p.x)));
    vec3 mineral = mix(vec3(.20, .14, .12), vec3(.47, .32, .24), smoothstep(-.6, .55, p.x - p.y));
    vec3 color = mix(mineral, vec3(1., .63, .28), seam);
    float alpha = cover + surface.a * (1. - cover);
    surface = vec4((color * cover + surface.rgb * surface.a * (1. - cover)) / alpha, alpha);
    depth = center.z;
  }
}
// Dimensions in host radii: center along the contact normal, downrange offset,
// axial radius and transverse radius of the still-coherent incoming material.
uniform vec3 uImpactorMaterial;  // tilt, rotation at contact, map availability
uniform vec3 uImpactorTint;
uniform vec4 uImpactorClimate;  // water, ice, vegetation, surface type
uniform sampler2D uImpactorMap;
// Angular plates on the incoming world's own terrain. Measuring the gap
// between the two nearest seeds keeps adjacent cells on the same hot fault.
float plateFault(vec3 p) {
  vec3 cell = floor(p), f = fract(p);
  vec2 nearest = vec2(9.);
  for (int i = -1; i <= 1; i++)
    for (int j = -1; j <= 1; j++)
      for (int k = -1; k <= 1; k++) {
        vec3 d = vec3(float(i), float(j), float(k));
        vec3 seed = fract((cell + d) * vec3(.1031, .1030, .0973));
        seed += dot(seed, seed.yxz + 33.33);
        vec3 v = d + .15 + .70 * fract((seed.xxy + seed.yzz) * seed.zyx) - f;
        float r = dot(v, v);
        nearest = vec2(min(nearest.x, r), min(nearest.y, max(nearest.x, r)));
      }
  return sqrt(nearest.y) - sqrt(nearest.x);
}
void mergingWorld(vec2 q, inout vec4 surface, inout float surfaceZ) {
  if (uImpactorShape.z <= 0.)
    return;
  vec3 axis = toView(surfaceWorld(uBlastPoint)), tangent = toView(surfaceWorld(uBlastTangent));
  vec3 center = axis * uImpactorShape.x + tangent * uImpactorShape.y;
  vec2 delta = q - center.xy;
  float axial = uImpactorShape.z, radial = uImpactorShape.w;
  float bound = max(axial, radial);
  if (dot(delta, delta) > bound * bound)
    return;
  // Intersect in the undeformed material coordinates. The same intersection
  // supplies the original terrain coordinate and depth for both globe and vapor.
  float stretch = 1. / axial - 1. / radial;
  vec3 base = vec3(delta, 0.) / radial + axis * dot(delta, axis.xy) * stretch;
  vec3 ray = vec3(0., 0., 1. / radial) + axis * axis.z * stretch;
  float a = dot(ray, ray), b = dot(base, ray), disc = b * b - a * (dot(base, base) - 1.);
  if (disc <= 0.)
    return;
  float depth = (sqrt(disc) - b) / a, z = center.z + depth;
  if (z <= surfaceZ)
    return;
  vec3 normal = normalize(base + ray * depth);
  // An oblique compression drags the near crust downrange. The displacement
  // and incandescence both travel across the incoming world's own geography.
  float facing = clamp(.5 - .5 * dot(normal, axis), 0., 1.);
  float loading = smoothstep(0., 1.15, uBlastAge) * facing;
  vec3 rock = normalize(normal - tangent * (.57 * uObliquity * loading));
  vec3 material = rotateZ(rotateX(uViewToWorld * rock, -uImpactorMaterial.x), -uImpactorMaterial.y);
  vec2 uv = vec2(atan(material.y, material.x) / (2. * PI) + .5,
                 asin(clamp(material.z, -1., 1.)) / PI + .5);
  vec3 crust = uImpactorMaterial.z > .5 ? texture2D(uImpactorMap, uv).rgb
                                        : uImpactorTint * (.83 + .32 * fbm(material * 10.));
  float sourceType = uImpactorClimate.w;
  float land = sourceType == 1. ? step(crust.b, crust.g * 1.18) : 1.;
  float freeze;
  if (any(greaterThan(uImpactorClimate.xyz, vec3(.0001))) || sourceType == 1.)
    applySurfaceClimate(crust, land, freeze, material, fbm(material * 19.), sourceType,
                        uImpactorClimate.x, uImpactorClimate.y, uImpactorClimate.z);
  // Measure proximity to the target's compressed ellipsoid. The incandescent
  // seam follows the intersection even as the projectile spreads downrange.
  vec3 point = vec3(q, z);
  float axialHost = 1. - uImpactShape.w;
  float along = dot(point, axis);
  float gap = sqrt(max(0., (dot(point, point) - along * along) * axialHost +
                               along * along / (axialHost * axialHost))) -
              1.;
  float scale = max(.025, uBlastScale), grain = fbm(material * 13.);
  float heat = (1. - smoothstep(.015, .36, max(0., gap) / scale + .18 * (grain - .5))) *
               smoothstep(0., .08, uBlastAge);
  if (sourceType != 3. && sourceType != 4. && sourceType != 7. && sourceType != 8.) {
    // The pressure signal outruns bulk melting. Open the boundaries first,
    // then let the exposed liquid eat into each plate from its edges.
    float delay = max(0., .57 * (1. - facing) - .12 + .13 * (grain - .5));
    float stress = smoothstep(0., .17, uBlastAge - delay);
    if (stress > 0.) {
      vec3 warp = vec3(grain, noise(material * 9.), noise(material * 6. + 7.)) - .5;
      float boundary =
          plateFault(material * 2.87 + warp * .34 + .055 * (noise(material * 43.) - .5));
      float molten = smoothstep(.13, .77, uBlastAge - delay * 1.55);
      float width = .035 + .066 * molten;
      float aa = clamp(uPixelSize * 1.6 / radial, .014, .14);
      float split = 1. - smoothstep(width * .3, width + aa, boundary);
      float roots =
          1. - smoothstep(.005, .029 + .03 * molten, abs(noise(material * 8. + grain) - .50));
      float veins = max(split, roots * (.35 + .45 * molten));
      float pools = smoothstep(.47, .82, grain + loading * .34);
      heat = max(heat, stress * (.055 + .92 * veins + molten * (.26 + .38 * pools)));
      crust += vec3(.86, .19, .021) * stress * (.39 * exp(-boundary * 7.) + .48 * veins);
    }
  }
  vec3 melt =
      mix(vec3(1., .25, .032), vec3(1., .94, .62), smoothstep(.66, 1., heat + .16 * (grain - .5)));
  float coverage = smoothstep(0., max(.0001, 2. * uPixelSize / bound), disc / a);
  float alpha = coverage + surface.a * (1. - coverage);
  surface = vec4(
      (mix(crust, melt, min(1., heat)) * coverage + surface.rgb * surface.a * (1. - coverage)) /
          max(.0001, alpha),
      alpha);
  surfaceZ = z;
}
`;

export { exposedMaterialShader, mergingSurfacesShader };
