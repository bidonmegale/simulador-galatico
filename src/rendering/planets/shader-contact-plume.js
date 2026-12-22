const contactPlumeShader = `

// A hot weld on BOTH visible surfaces. The two implicit distances vanish
// together only at the intersection, even when the camera is end-on.
void contactEmission(vec2 q, float depth, inout vec4 surface) {
  if (uContactPulse.y <= 0. || depth < -4. || uImpactorShape.z <= 0.)
    return;
  vec3 axis = toView(surfaceWorld(uBlastPoint)), tangent = toView(surfaceWorld(uBlastTangent));
  vec3 point = vec3(q, depth);
  float axial = dot(point, axis), host = 1. - uImpactShape.w;
  vec3 side = point - axial * axis, relative = side - uImpactorShape.y * tangent;
  float a = length(vec2(axial / host, length(side) * sqrt(host))) - 1.;
  float b = length(vec2((axial - uImpactorShape.x) / uImpactorShape.z,
                        length(relative) / uImpactorShape.w)) -
            1.;
  float d = (abs(a) + abs(b) * min(uImpactorShape.z, uImpactorShape.w)) / max(.025, uBlastScale);
  if (d > .82)
    return;
  float grain = noise(uViewToWorld * point * 51.);
  float core = exp(-d * 12.);
  float edge = exp(-d * 4.) * (.68 + .74 * grain);
  surface.rgb += uContactPulse.y * (1. - smoothstep(.47, .82, d)) *
                 (vec3(1.42, .54, .081) * edge + vec3(1., 1.1, .95) * core);
}
// Material squeezed sideways out of the contact, before the larger plume
// rises. Sample this in the existing depth-clipped volume pass. Its folds
// move with the expanding sheet and cool from the tips toward the root.
vec4 contactJet(vec3 p, float scale, float lengthScale, vec2 tilt, float stepSize) {
  vec2 v = vec2(p.x - uContactRim.y, p.z + 1. - uContactRim.x);
  vec2 plane = vec2(dot(v, vec2(tilt.x, -tilt.y)), p.y);
  float height = dot(v, tilt.yx) / scale;
  float radius = length(plane), s = (radius - uContactRim.z) / scale;
  if (s < -.12 || s > lengthScale * 1.65 || height < -.38 || height > 1.2)
    return vec4(0.);
  vec2 bearing = plane / max(.0001, radius);
  float age = uContactPulse.x, bias = uObliquity * bearing.x;
  float flight = max(0., s) / lengthScale;
  float lobe = noise(vec3(bearing * 3.5, age * .22));
  float channel = noise(vec3(bearing * 14.5 + 1.65 * lobe, flight * 1.85 - age * .48));
  float reach = .19 + .78 * lobe + .52 * channel + .37 * bias;
  if (flight > reach + .16)
    return vec4(0.);
  float fold = .02 + .28 * lobe + .30 * channel + .14 * bias;
  float arc = s * (fold - .27) + .15 * s * s;
  float width = .058 + .095 * max(0., s) + .016 * age;
  float across = abs(height - arc);
  if (across > width * 3.6)
    return vec4(0.);
  float thread = noise(vec3(37. * bearing + 1.6 * channel, flight * 4.4 - age * .55 + height * 5.));
  float plume =
      noise(vec3(bearing * (5. + flight * 6.) + channel * 1.6, flight * 7. - age + height * 3.));
  float breakup = .41 * channel + .31 * thread + .28 * plume;
  float ribbon = exp(-abs(height - arc + width * 1.42 * (plume - .5)) / width * 1.8);
  float mist = exp(-across / width * .95) * (.11 + .43 * plume);
  float spray = smoothstep(.23 + .36 * flight, .63 + .23 * flight, breakup);
  float density = (mist + ribbon * (.70 + 3. * spray)) * (.10 + spray);
  density *= smoothstep(-.12, .035, s) * (1. - smoothstep(reach - .31, reach + .09, flight));
  float heat = clamp(.91 - flight * .82 + 1.27 * (breakup - .5) + .22 * ribbon - .25 * age, 0., 1.);
  vec3 color = mix(vec3(.71, .30, .13), vec3(1., .43, .062), smoothstep(.02, .51, heat));
  color = mix(color, vec3(1.30, 1.14, .80), smoothstep(.44, .95, heat));
  color = mix(color, vec3(.89, .93, 1.), uAtmosphericImpact * .73);
  float alpha = 1. - exp(-density * uContactPulse.y * stepSize / scale * 7.6);
  return vec4(color * alpha, alpha);
}

// Planet-scale ejecta, independent of the local meteor plume. Emission only:
// vapor rolls in a sheared fan and a corrugated crown, with no lighting/shadows.
vec4 giantEjectaVolume(vec2 q, float surfaceZ) {
  if (uGiantVapor < .5 || uGiantImpact < .5 || uBlastPower <= 0. || uBlastAge <= 0. ||
      uBlastAge >= 14.)
    return vec4(0.);
  float age = uBlastAge, scale = clamp(uBlastScale, .06, .8);
  float rock = 1. - step(.5, uAtmosphericImpact);
  float bend = rock * uObliquity * smoothstep(.16, 3.2, age);
  float transfer = clamp(uGiantVapor - 1., 0., 1.) * smoothstep(1.3, 5.5, age);
  // Smaller projectiles start with a narrower fan and need more residual vapor.
  transfer *= smoothstep(.15, .45, scale);
  scale *= 1. - .38 * transfer;
  vec3 normal = surfaceWorld(normalize(uBlastPoint));
  vec3 tangent = surfaceWorld(normalize(uBlastTangent));
  tangent = normalize(tangent - normal * dot(normal, tangent));
  vec3 across = cross(normal, tangent);
  float opening = smoothstep(0., 1.8, age);
  float impulse = smoothstep(.15, 1.5, uBlastPower);
  float reach =
      scale * (.22 + 2.38 * sqrt(age + .02) * mix(.48, 1., opening)) * mix(.68, 1., impulse);
  float width = scale * (.16 + 1.19 * sqrt(age + .02) * mix(.62, 1., opening));
  vec3 centreWorld = normal * (1. + reach * .38) + tangent * reach * .35 * uObliquity;
  vec3 centre = toView(centreWorld);
  float bound = reach * .85 + width * 1.2;
  bool jetting = uContactPulse.y > 0. && uImpactorShape.z > 0.;
  float spread = .01 + 1.12 * (1. - exp(-3.2 * uContactPulse.x)) + .26 * uContactPulse.x;
  vec2 tilt = vec2(cos(uContactRim.w), sin(uContactRim.w));
  vec2 delta = q - centre.xy;
  float discriminant = bound * bound - dot(delta, delta);
  if (discriminant <= 0. && !jetting)
    return vec4(0.);
  float dz = sqrt(max(0., discriminant)), front = centre.z + dz, back = centre.z - dz;
  // Intersect with the plume's height range before ray marching. Bound
  // empty space on either side of the fan, especially at grazing angles.
  if (abs(toView(normal).z) > .01) {
    vec3 axis = toView(normal);
    float origin = dot(q, axis.xy) - 1.;
    float nearZ = (-origin - width * (.15 + 1.4 * bend)) / axis.z,
          farZ = (width * 2.65 - origin) / axis.z;
    front = min(front, max(nearZ, farZ));
    back = max(back, min(nearZ, farZ));
  }
  // Keep the ray interval tight. A long empty interval during the first
  // few frames would undersample the thin, fast-moving sheet.
  float vaporFront = front, vaporBack = back;
  if (jetting) {
    vec3 origin = toView(normal * uContactRim.x + tangent * uContactRim.y);
    vec2 offset = q - origin.xy;
    float extent = uContactRim.z + scale * (.12 + spread * 1.68);
    float range = extent * extent - dot(offset, offset);
    jetting = range > 0.;
    if (jetting) {
      float halfDepth = sqrt(range);
      if (front <= back) {
        front = origin.z + halfDepth;
        back = origin.z - halfDepth;
      } else {
        front = max(front, origin.z + halfDepth);
        back = min(back, origin.z - halfDepth);
      }
    }
  }
  back = max(back, surfaceZ);
  if (front <= back)
    return vec4(0.);
  float samples = mix(jetting ? 30. : 18., 48., uVolumeQuality),
        stepSize = (front - back) / samples;
  vec3 pixel = fract(gl_FragCoord.xyx * vec3(.1031, .1030, .0973));
  pixel += dot(pixel, pixel.yzx + 33.33);
  float phase = fract((pixel.x + pixel.y) * pixel.z);
  vec4 sum = vec4(0.);
  for (int j = 0; j < 48; j++) {
    if (float(j) >= samples || sum.a > .97)
      break;
    // Fixed subpixel phase breaks up coherent sampling bands on thin sheets.
    float z = front - (float(j) + .17 + .66 * phase) * stepSize;
    vec3 world = uViewToWorld * vec3(q, z), offset = world - normal;
    vec3 p = vec3(dot(offset, tangent), dot(offset, across), dot(offset, normal));
    if (jetting) {
      vec4 jet = contactJet(p, scale, spread, tilt, stepSize);
      sum += (1. - sum.a) * jet;
    }
    if (z > vaporFront || z < vaporBack || length(world) < .995)
      continue;
    // Fast downrange debris wraps around the limb. Use a curved section
    // in the collision plane, leaving the base anchored to the surface.
    float arc = atan(p.x, max(.001, 1. + p.z));
    float above = length(vec2(p.x, p.z + 1.)) - 1.;
    float curve = bend * smoothstep(-.08, .74, arc);
    p.xz = mix(p.xz, vec2(arc * (1. + .44 * above), above), curve);
    float height = p.z / width;
    if (height < -.23 || height > 2.65)
      continue;
    // Anchor the throat at contact. Only the rising layers drift downrange.
    float lift = smoothstep(0., 1.2, height);
    vec2 centered = p.xy - vec2(reach * uObliquity * (.50 * lift + .22 * max(0., height)), 0.);
    if (dot(centered, centered) > width * width * 12.)
      continue;
    vec3 flow = vec3(centered / width, height) - vec3(age * .08 * uObliquity, 0., age * .15);
    // Advect the noise around the rising toroidal head. The inner lip
    // overturns faster than the outer haze, winding the vapor into billows.
    vec2 fan = centered / width;
    float span = length(fan);
    vec2 outward = fan / max(.001, span);
    float fold = outward.x * outward.y + .23 * sin(5. * outward.y + age * .31);
    vec2 core = vec2(span - .89 - .23 * fold, height - .83 - .28 * fold);
    float turn = opening * (2.1 + 2.7 * (1. - exp(-age * .65))) * exp(-dot(core, core) * 3.7);
    float cs = cos(turn), sn = sin(turn);
    vec2 rolled = mat2(cs, sn, -sn, cs) * core;
    flow += vec3(outward * (rolled.x - core.x), rolled.y - core.y);
    vec3 curl = vec3(noise(flow * 2.1), noise(flow * 2.1 + 14.7), noise(flow * 2.1 + 35.2)) - .5;
    float coarse = noise(flow * 3.1 + curl * 1.5), fine = noise(flow * 10.3 + curl * 2.4);
    float wisps = noise(flow * 23. + curl * 4. + vec3(fine * 2.));
    float texture = coarse * .55 + fine * .30 + wisps * .15;
    // Fast vapor and the denser melt occupy different parts of the expanding fan.
    // In a frontal contact the section is annular. Tangential motion opens it downrange.
    float distanceAlong = clamp(p.x / reach, 0., 1.);
    vec2 section = centered / (width * mix(.57, 1.12, lift) * vec2(.92 + .62 * uObliquity, 1.));
    float radius = length(section);
    vec2 bearing = section / max(.001, radius);
    // Broad sectors travel and disperse together across neighboring filaments.
    float lobes = noise(vec3(bearing * 2.7, age * .06)) - .5;
    float sector = smoothstep(-.33, .34, lobes);
    radius /= 1. + opening * lift * (sector - .5) * .58;
    float death = 1. - smoothstep(mix(4., 7., sector), mix(9., 14., sector), age);
    float crest =
        reach * (.22 + .34 * radius - .20 * radius * radius + .26 * uObliquity * distanceAlong);
    float vaporHeight = (p.z - crest) / width;
    float vaporShape = radius * radius * .92 + vaporHeight * vaporHeight * 3.8;
    float vapor = exp(-vaporShape * 1.8) * smoothstep(.26, .76, texture) * exp(-age * .37);
    float scroll = exp(-abs(rolled.y + .09 * (fine - .5)) * 12. - dot(core, core) * 4.);
    vapor += scroll * opening * (.25 + 1.3 * texture) * exp(-age * .29);
    float throat = exp(-dot(p.xy, p.xy) / (scale * scale * .29) - abs(p.z) / (scale * .88));
    vapor += throat * (.7 + .6 * coarse) * exp(-age * .36);

    // A corrugated, hollow sheet has a dense lip and striations between its folds.
    float lipRadius =
        .27 + .92 * height + .11 * sin(height * 5. + lobes * 8.) + .18 * lobes + .14 * coarse;
    float offsetFromLip = radius - lipRadius + opening * (.26 * (fine - .5) + .085 * (wisps - .5));
    float sheet = exp(-pow(abs(offsetFromLip / (.15 + .045 * height * height)), 2.));
    float crownTop = .53 + .55 * lobes + .41 * uObliquity * distanceAlong + .14 * sector * opening;
    sheet *= smoothstep(-.02, .13, height) * (1. - smoothstep(crownTop, crownTop + .40, height));
    float flutes = noise(vec3(bearing * 9. + curl.xy * .9, height * 2.4 - age * .09));
    float folds =
        (.18 + 1.28 * smoothstep(.28, .78, flutes + .3 * (fine - .5))) * (.30 + .98 * fine);
    // The rim rolls over as the sheet expands. Its cross section winds outward
    // from the lip; neighboring folds shed longer threads on the downrange side.
    vec2 lip = vec2(radius - lipRadius, height - crownTop);
    float rollAngle = atan(lip.y, lip.x + .00001);
    float rollRadius = .17 + .08 * lobes + .055 * sin(rollAngle - age * .65 + lobes * 5.);
    float rolledLip = exp(-pow(abs((length(lip) - rollRadius) / (.066 + .03 * fine)), 2.));
    float stretch = clamp((height - crownTop) / (.44 + .36 * uObliquity * distanceAlong), 0., 1.);
    float threads = exp(-pow(abs((offsetFromLip + .12 * stretch) / (.12 - .055 * stretch)), 2.));
    threads *= smoothstep(.48, .78, flutes + .22 * (fine - .5)) * smoothstep(-.10, .10, lip.y) *
               (1. - smoothstep(.4, 1., stretch));
    float rim = (rolledLip * (.35 + .85 * flutes) + threads) * smoothstep(.08, .65, age);
    float lace = smoothstep(.19, .68, texture + .23 * (flutes - .5));
    float melt = (sheet * folds + rim) * (.14 + 1.48 * lace) * exp(-age * mix(.32, .18, sector));
    // Strands of liquid rock stretch above the lip, then break into
    // knots. Bearing follows the fan so each jet stays on its own fold.
    float braid = flutes + .27 * (fine - .5) + .14 * (wisps - .5);
    float peak = crownTop + .28 + .87 * smoothstep(.34, .83, flutes);
    float spine = radius - .31 - .84 * height - .28 * lobes - .12 * curl.x;
    float spray = exp(-abs(spine) * 10.) * smoothstep(.47, .81, braid);
    spray *= smoothstep(.1, .52, height) * (1. - smoothstep(peak - .25, peak, height));
    spray *= opening * exp(-age * .25) * (.5 + 1.3 * wisps);
    melt += spray * 2.2;
    // The high-entropy jet cools from the outside in. A lower curtain of
    // liquid rock lags behind the advancing vapor and falls into the wake.
    vec2 jetAxis =
        vec2(.12 + .44 * height + .37 * bend * height * height, .18 * (coarse - .5) * height);
    vec2 jetSection = p.xy / width - jetAxis;
    float gap = length(jetSection * vec2(.70, 1.)) - .13 - .20 * height;
    float jet = exp(-abs(gap + .18 * (fine - .5)) * 8.) * smoothstep(.18, .71, texture);
    jet *= smoothstep(-.08, .22, height) * (1. - smoothstep(.78, 1.65, height));
    jet *= uObliquity * exp(-.29 * age) * (.26 + 1.65 * flutes);
    float stream = exp(-abs(height - .18 - .38 * distanceAlong +
                            .32 * distanceAlong * distanceAlong + .16 * (texture - .5)) *
                       10.);
    stream *= smoothstep(.04, .39, distanceAlong) *
              exp(-abs(p.y / width) * 3.5 - abs(p.x / reach - .54) * 3.);
    stream *= rock * bend * (.36 + fine + wisps) * exp(-age * .18);
    melt += jet * 1.8 + stream * 2.5;
    float density = (vapor * 1.55 + melt * 1.9) * death * (1. - exp(-age * 15.));
    // Thin gaps between dense folds expose only the slabs behind those gaps.
    float gaps = smoothstep(.32, .70, flutes) * smoothstep(.28, .75, radius);
    density *= 1. - .74 * gaps * opening * (1. - smoothstep(6., 10., age)) * step(.5, uSlabCount);
    density *= 1. - .82 * transfer;
    density *= smoothstep(-.17, .04, height);
    density *= 1. - smoothstep(bound * .72, bound, length(world - centreWorld));
    density *= 1. - .96 * smoothstep(0., .16, uContactPulse.y) * (1. - smoothstep(.38, .92, age));
    float moltenFraction = melt / max(.001, melt + vapor * 1.55);
    float heat = (.58 + .85 * lace) * exp(-age * .22) * (.56 + .74 * flutes + .45 * fine) *
                 exp(-max(0., height) * .85);
    heat += spray * .95 + jet * 1.5 + stream * 1.7;
    vec3 condensate = mix(vec3(.46, .37, .34), vec3(.96, .82, .66), texture);
    vec3 molten = mix(vec3(.58, .21, .11), vec3(1., .42, .085), smoothstep(.09, .48, heat));
    molten = mix(molten, vec3(1., .94, .73), smoothstep(.38, .88, heat));
    molten = mix(molten, vec3(1., .81, .45), clamp(rim * flutes * exp(-age * .27), 0., .85));
    condensate =
        mix(condensate, vec3(1., .68, .36), exp(-age * .58) * smoothstep(.28, .74, texture));
    vec3 color = mix(condensate, molten, moltenFraction * (uBlastMaterial == 2. ? .25 : 1.));
    color += vec3(1., .54, .14) * exp(-age * .51) * (throat * 1.9 + scroll * .7 + spray + jet);
    color = mix(color, vec3(.84, .90, 1.) * (.75 + .56 * texture), uAtmosphericImpact * .54);
    color = mix(color, vec3(.68, .91, 1.), uProjectileMix.x * (1. - moltenFraction) * .84);
    float alpha = 1. - exp(-density * stepSize / max(.01, scale) * 2.3 * min(1.4, uBlastPower));
    sum.rgb += (1. - sum.a) * color * alpha;
    sum.a += (1. - sum.a) * alpha;
  }
  return sum;
}
`;

export { contactPlumeShader };
