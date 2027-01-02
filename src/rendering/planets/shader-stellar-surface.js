const stellarSurfaceShader = `

// Emissive stellar material, independent of the baked surface maps.
// Hash the three lattice coordinates separately. Collapsing them onto one
// linear index repeats the same granules along short diagonals of the globe.
vec3 plasmaHash(vec3 cell) {
  vec3 h = fract(cell * vec3(.1031, .1030, .0973));
  h += dot(h, h.yxz + 33.33);
  return fract((h.xxy + h.yzz) * h.zyx);
}
vec4 plasmaPermute(vec4 v) {
  v = mod(v, 289.);
  return mod((v * 34. + 1.) * v, 289.);
}
float plasmaNoise(vec3 p) {
  vec3 c = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  vec4 plane =
      plasmaPermute(plasmaPermute(c.x + vec4(0., 1., 0., 1.)) + c.y + vec4(0., 0., 1., 1.));
  vec4 a = plasmaPermute(plane + c.z), b = plasmaPermute(plane + c.z + 1.);
  vec4 v = mix(fract(a * .02439), fract(b * .02439), f.z);
  return mix(mix(v.x, v.y, f.x), mix(v.z, v.w, f.x), f.y);
}
// Nearest granule and distance to the surrounding intergranular lanes.
float granulation(vec3 p) {
  vec3 cell = floor(p), f = fract(p);
  float first = 1., second = 1.;
  for (int i = 0; i < 8; i++) {
    vec3 offset = mod(floor(float(i) * vec3(1., .5, .25)), 2.);
    vec3 delta = f - offset - .62 * (plasmaHash(cell + offset) - .5);
    float d = dot(delta, delta);
    second = min(second, max(d, first));
    first = min(first, d);
  }
  return smoothstep(.005, .38, second - first) * .64 + .36 * (1. - smoothstep(.04, .69, first));
}
// Cool dwarfs, extended envelopes and hot photospheres blend continuously.
// These are visual weights, independent of the simulated spin and irradiance.
uniform vec3 uStellar;
// A bundle of rising magnetic loops opens into a departing front. Distances
// are in stellar radii. Stagger the cycles so the regions peak in turn.
float plasmaEjection(float lateral, float height, float cycle, float turbulence,
                     float strands, float pixel) {
  if (cycle > .48 || abs(lateral) > .44) return 0.;
  float rise = smoothstep(0., .32, cycle);
  float release = smoothstep(.19, .48, cycle);
  float intensity = smoothstep(0., .085, cycle) * (1. - smoothstep(.26, .48, cycle));
  float width = .075 + .082 * rise + .094 * release;
  float x = (lateral - height * (.42 + .18 * turbulence)) / width;
  float y = (height - .24 * release) / (.085 + .184 * rise);
  float shell = length(vec2(x, y)) + .16 * turbulence;
  float distanceToFront = abs(shell - 1.);
  float braid = sin(45. * shell + strands * 3. - cycle * 26. + x * 2.);
  float contrast = 1. - smoothstep(.002, .012, pixel);
  float ropes = .48 + contrast * (.36 * braid + .16 * sin(79. * shell - cycle * 38.));
  float front = exp(-distanceToFront * 12.) + ropes * exp(-distanceToFront * 3.8);
  float wake = exp(-abs(x) * 2.4) * (1. - smoothstep(.55, 1.2, y)) * release;
  return intensity * (front + wake) * (.46 + 1.24 * strands);
}

vec4 stellarSurface(vec2 q) {
  float dwarf = uStellar.x, giant = uStellar.y, blue = uStellar.z;
  float seed = mod(uSurfaceSeed, 73.);
  float phase = seed * 2.39996;
  float activityScale = .58 + .83 * fract(seed * .618034);
  float r = length(q), time = uWeatherTime * (1. + .31 * dwarf - .56 * giant),
        pixel = max(.0001, uPixelSize);
  float warmth = smoothstep(-.12, .28, uTint.r - uTint.b);
  vec3 tint = mix(uTint, vec3(1., .33, .16), dwarf * .63);
  tint = mix(tint, vec3(.59, .79, 1.), blue * .64);
  vec3 ember = tint * mix(vec3(.52, .68, 1.), vec3(1., .47, .19), warmth);
  vec3 hot = mix(tint, vec3(1.), .64 - .21 * dwarf);
  vec3 point = bodyNormal(uViewToWorld * vec3(q / max(1., r), sqrt(max(0., 1. - r * r))));
  vec3 origin = point + vec3(seed * .13, seed * .07, -seed * .19);
  // The orbital overview only resolves large convection cells. Skip the
  // cellular search and fine coronal loops on a star a few pixels across.
  if (pixel > .036) {
    float coarse = plasmaNoise(origin * (6. - 3.6 * giant) + time * .016);
    if (r > 1.) {
      float h = r - 1.;
      return vec4(tint, (.46 + .32 * coarse) * exp(-h * (14. - 4. * dwarf)) *
                            (1. - smoothstep(.24, .38, h)));
    }
    return vec4(mix(tint, hot, .08 + .5 * coarse), smoothstep(-pixel, pixel, 1. - r));
  }
  if (r > 1.) {
    float h = r - 1.;
    if (h >= .58)
      return vec4(0.);
    float field = plasmaNoise(origin * (9. - 5. * giant) + time * .024);
    vec3 foot = origin + (.018 * field + .19 * h) * sin(point.zxy * 9. + time * .07);
    float rays = plasmaNoise(foot * 63. + time * .09);
    float strands = plasmaNoise(foot * 174. - time * .18 + vec3(h * 24., h * 9., 0.));
    float corona = (.14 + .72 * field * field) * exp(-h * (13. - 6. * rays));
    corona += (.34 + .72 * rays + .41 * strands) * exp(-h * 43.);
    corona += .62 * smoothstep(.51, .82, strands) * exp(-h * 20.);
    // A broad turbulent fringe on giants, fine radial wind on hot stars.
    corona += giant * 1.6 * field * exp(-h * (9. + 8. * rays));
    corona += blue * (.3 + 1.5 * pow(rays, 3.)) * exp(-h * 7.);
    // Fold nested loops back into the limb. The field is sampled in
    // rotating body coordinates so the prominences follow camera motion.
    float arc = 0., ejecta = 0.;
    for (int i = 0; i < 3; i++) {
      float k = float(i);
      float angle = 2.1 * k + .2 + phase;
      vec3 axis = normalize(vec3(cos(angle), sin(angle), .43 - k * .28 + .33 * sin(phase + k)));
      float along = dot(point, axis);
      float slope = length(cross(point, axis));
      float span = (.106 + .042 * k) * max(.4, slope) * (1. + .4 * giant - .22 * dwarf);
      float latitude = along + .19 * sin(k * 2.4 + phase + time * .027);
      float dx = (latitude - .27 * h) / span;
      float cycle = fract(time / 24. + k / 3. + .13 + seed * .127);
      // Select one side of the magnetic belt instead of mirroring the eruption.
      float side = dot(point, vec3(-sin(angle), cos(angle), .28));
      ejecta += smoothstep(-.32, .38, side) * smoothstep(.26, .69, slope) *
                plasmaEjection(latitude, h, cycle, field - .5, strands, pixel);
      float dy = h / ((.15 + .062 * sin(k * 4. + .8 + phase + time * .057)) *
                      (1. + .44 * dwarf - .37 * giant));
      float shell = length(vec2(dx, dy));
      float curl = .057 * (rays - .5) + .17 * (field - .5);
      float dist = abs(shell - 1. + curl);
      float filament = .5 + .5 * sin(58. * (shell + curl) + strands * 2.4 - time * .49);
      float veil = exp(-dist * 5.) * (.19 + .74 * filament * filament);
      float spine = exp(-dist * 25.);
      float glow =
          (.23 + .77 * smoothstep(.32, .83, field + .16 * rays)) * smoothstep(.26, .69, slope);
      arc += (veil + spine * .54) * glow * (.30 + .8 * strands);
    }
    arc *= (1. - smoothstep(.009, .057, pixel)) * activityScale *
           (1. + 1.7 * dwarf - .78 * blue - .55 * giant);
    ejecta *= (1. + .48 * dwarf - .42 * giant) * (1. - smoothstep(.013, .036, pixel));
    // The front rises by .24 radii on top of a .269-radius loop.
    // Fade the quiet corona separately so the front can finish its rise.
    float emission = 1.65 * arc + 2.6 * ejecta;
    corona *= 1. - smoothstep(.265, .38, h);
    float alpha = (1. - exp(-corona - emission)) * (1. - smoothstep(.51, .58, h));
    vec3 plasma = mix(ember, tint, smoothstep(0., 1.1, corona + emission));
    return vec4(mix(plasma, hot, smoothstep(.7, 3.4, corona + emission)), alpha);
  }
  float footprint = pixel / max(.13, sqrt(1. - r * r));
  float resolved = 1. - smoothstep(.005, .026, footprint);
  float fine = 1. - smoothstep(.002, .009, footprint);
  float large = plasmaNoise(origin * (7. - 4.6 * giant) +
                            .43 * sin(point.zxy * (10. - 6. * giant) + time * .062));
  float faculae = plasmaNoise(origin * 17. + large * 1.6);
  float field = plasmaNoise(origin * 32. + vec3(large, faculae, 1.) + time * .036);
  float activity = smoothstep(.56, .84, .43 * large + .57 * faculae + .13 * (activityScale - 1.)) *
                   (1. - smoothstep(.38, .79, abs(point.z)));
  float boil = .5, grain = .5;
  if (resolved > 0.) {
    vec3 flow = origin * ((91. - 65. * giant + 26. * dwarf) * (.55 + .45 * activityScale)) +
                vec3(field, faculae, large) * 1.84;
    flow += .32 * sin(point.yzx * 25. + time * .24);
    grain = plasmaNoise(flow.yzx * 1.91 + time * .11);
    if (footprint < .002)
      grain += .52 * (1. - smoothstep(.0005, .002, footprint)) *
               (plasmaNoise(flow.zxy * 6.2 - time * .21) - .5);
    boil = granulation(flow + .35 * (grain - .5));
  }
  float cells = mix(.5, boil, resolved);
  float heat = .51 + .32 * (large - .5) + .34 * (field - .5) + .37 * (cells - .5) +
               .52 * fine * (grain - .5);
  heat += activity * (.15 + field * .22);
  if (giant > .01) {
    // Superposed convection scales break up the huge cells at their borders.
    vec3 plume = origin * mix(10., 3.2, giant) + .56 * vec3(large, faculae, field * .38);
    float convection = granulation(plume + .16 * sin(point.zxy * 6. + time * .09));
    heat += giant * (.55 * (convection - .48) + .38 * (large - .5) + .17 * (faculae - .5));
  }
  if (blue > .01) {
    float stream = plasmaNoise(origin * vec3(7., 7., 40.) + 1.2 * large + time * .03);
    heat = mix(heat, .54 + .14 * (stream - .5) + .22 * (field - .5) + .12 * (grain - .5), blue);
  }
  // Follow the contours of the magnetic regions across the photosphere.
  float ribbon = abs(faculae - .63 + .09 * sin(large * 16. + time * .29 + field));
  float ribbonFlux = exp(-ribbon * 42.) * smoothstep(.46, .81, large) * resolved;
  heat += ribbonFlux * (.22 + .23 * field);
  // Compress highlights as the disk fills the frame, retaining convective detail.
  float exposure = smoothstep(1., 3.6, uZoom);
  heat = heat * (1. - .14 * exposure) - .055 * warmth;
  vec3 color = mix(ember, tint, smoothstep(.03, .56, heat));
  color = mix(color, hot, smoothstep(.43, .92, heat));
  float spots = plasmaNoise(origin * (49. - 16. * activityScale) + field * .87 +
                            vec3(.14 * grain, .22 * cells, 0.));
  float core = activity * smoothstep(.57, .95, spots) * (1. - smoothstep(.014, .034, footprint));
  if (dwarf > .01) {
    // Extended magnetic regions, with knots of emission along broken rims.
    float patch = plasmaNoise(origin * (5. + activityScale) + .38 * faculae + .18 * field);
    float flux = .75 * patch + .25 * faculae + .085 * (grain - .5);
    float zone = smoothstep(.54, .84, flux);
    float plage = 4. * zone * (1. - zone) * smoothstep(.34, .83, field);
    color += vec3(1., .63, .36) * plage * dwarf * .61;
    core = max(core, zone * dwarf * (.42 + .37 * spots));
  }
  core *= 1. - .88 * blue;
  color = mix(color, ember * .68, smoothstep(.14, .60, core));
  color = mix(color, tint * vec3(.29, .18, .15), smoothstep(.45, .78, core));
  color += hot * (.29 * exp(-max(0., 1. - r) * 72.) + .064 * activity);
  return vec4(clamp(color, 0., 1.), smoothstep(-pixel, pixel, 1. - r));
}
`;

export { stellarSurfaceShader };
