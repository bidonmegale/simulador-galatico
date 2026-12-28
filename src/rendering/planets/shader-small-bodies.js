const smallBodiesShader = `

// Distances in body space. The two lobes share a smooth neck, so rotating
// the camera reveals a continuous solid rather than a warped flat outline.
float nucleusDistance(vec3 p, vec3 traits) {
  vec3 q = p + .046 * sin(p.yzx * 5. + traits * 6.) + .019 * sin(p.zxy * 11. + traits.zxy * 7.);
  float d;
  if (uSurfaceStyle > .5) {
    float a = (length((q + vec3(.33, .04, .065)) / vec3(.62, .52, .55)) - 1.) * .52;
    float b = (length((q - vec3(.51, .02, .21)) / vec3(.44, .38, .39)) - 1.) * .38;
    float neck = max(.17 - abs(a - b), 0.);
    d = min(a, b) - neck * neck / .68;
  } else {
    vec3 axes = vec3(.94, .58 + .21 * traits.y, .49 + .29 * traits.z);
    if (uType == 18.)
      axes += vec3(0., .07, .09);
    q.yz *= 1. + .15 * sin(q.x * 4. + traits.x * 6.);
    d = (length(q / axes) - 1.) * min(axes.y, axes.z);
  }
  return d + .052 * (plasmaNoise(p * 6. + traits * 12.) - .5);
}
vec4 smallBody(vec2 q) {
  float pixel = uPixelSize;
#ifndef ORBITA_OVERVIEW
  if (uDetail < .5)
#endif
    return vec4(uTint, 1. - smoothstep(.90 - pixel, .90 + pixel, length(q)));
#ifndef ORBITA_OVERVIEW
  if (dot(q, q) > 1.24)
    return vec4(0.);
  vec3 traits = fract(uSurfaceSeed * vec3(.7548777, .5698403, .438579));
  vec3 ray = bodyNormal(uViewToWorld[2]);
  vec3 origin = bodyNormal(uViewToWorld * vec3(q, 0.));
  float z = sqrt(max(0., 1.24 - dot(q, q))), best = 2., depth = z;
  // A grazing ray can pass over a near ridge before reaching the far lobe.
  // Keep it moving and refine the first crossing to avoid gaps at the rim.
  float previous = 1., stepSize = 0.;
  for (int i = 0; i < 64; i++) {
    float d = nucleusDistance(origin + ray * z, traits);
    if (d < best) {
      best = d;
      depth = z;
    }
    if (d <= 0.) {
      depth = z + stepSize * (-d) / (previous - d);
      break;
    }
    if (z < -1.12)
      break;
    previous = d;
    stepSize = max(.012, .78 * d);
    z -= stepSize;
  }
  if (best > pixel)
    return vec4(0.);
  vec3 p = origin + ray * depth;
  vec3 stone = p + traits * 5.;
  float rock = fbm(stone * 5.), grain = fbm(stone * 42.);
  float strata = length(p + vec3(.34, .04, .09)) + .12 * rock + .024 * grain;
  float terraces = smoothstep(.32, .68, .5 + .5 * sin(strata * 96.));
  float seam = abs(noise(stone * 10. + rock) - .5);
  float pores = smoothstep(.68, .91, noise(stone * 32. + grain));
  float dust = smoothstep(.25, .66, rock + .28 * (grain - .5));
  vec3 basalt = mix(vec3(.31, .29, .28), uTint, .23);
  vec3 gravel = mix(vec3(.78, .69, .58), uTint, .32);
  vec3 color = mix(basalt, gravel, .68 * dust + .22 * grain + .1 * terraces);
  color +=
      .22 * (grain - .5) + .08 * (noise(stone * 119.) - .5) * (1. - smoothstep(.004, .011, pixel));
  color = mix(color, basalt, pores * .86);
  if (uType == 17.) {
    float frost = smoothstep(.52, .74, rock + .27 * (grain - .5));
    float vein = 1. - smoothstep(.003, .033, seam);
    color = mix(color, vec3(.83, .94, .99), frost * (.58 + .4 * vein));
    color += vec3(.10, .15, .18) * vein * dust;
  }
  return vec4(color, 1. - smoothstep(.05 * pixel, pixel, best));
#endif
}

uniform float uRingCount;
uniform float uGrazing;
`;

export { smallBodiesShader };
