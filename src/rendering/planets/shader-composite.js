const compositeShader = `
vec3 grazingEmission(vec3 point) {
  float along = atan(dot(point, uBlastTangent), dot(point, uBlastPoint));
  float across = asin(clamp(dot(point, cross(uBlastPoint, uBlastTangent)), -1., 1.));
  float span = clamp(uBlastScale, .04, .8), age = max(0., uBlastAge);
  float progress = along / span, arrival = 1.8 * max(0., progress);
  float hot = smoothstep(-.25, .18, age - arrival) * exp(-max(0., age - arrival) * .31);
  float width = span * (.065 + .12 * (1. - smoothstep(.0, 1.1, progress)));
  float edge = abs(across) / width, texture = noise(point * 27.) + .38 * noise(point * 79.);
  float footprint = (1. - smoothstep(.15, 1.25, edge + .5 - texture)) *
                    smoothstep(-.46, -.02, progress) * (1. - smoothstep(.68, 1.4, progress));
  // Ribbons of melt run along the scrape. Their bright cores cool first,
  // leaving a broader copper-colored trace on each departing surface.
  float shear = across / width + .34 * sin(progress * 7. + texture * 2.4);
  float seam = exp(-pow((abs(shear) - .48) / .19, 2.));
  float resolved = smoothstep(1., 5., width / max(.00001, uPixelSize));
  float core = seam * resolved * exp(-max(0., age - arrival) * .7);
  vec3 melt =
      mix(vec3(.76, .15, .025), vec3(1., .78, .40), clamp(.42 * hot * texture + core, 0., 1.));
  return melt * footprint * hot * uGrazing;
}
float giantRingDensity(float r, float pixelWidth) {
  // Each annulus stays inside its own cell, including the two narrow
  // ringlets on either side of the wide gaps. Keep those ringlets visible
  // even at intermediate zoom, then integrate unresolved bands into haze.
  float spacing = 4.4 / uRingCount, t = (r - 1.4) / spacing;
  if (t < 0. || t >= uRingCount)
    return 0.;
  float index = floor(t), group = mod(index, 8.), pixel = pixelWidth / spacing;
  float width = mix(.45, .71, hash(index + 7.));
  float center = .5;
  if (group > 5.5) {
    width = group > 6.5 ? .32 : .39;
    center = group > 6.5 ? .64 : .36;
  }
  float feather = clamp(pixel * .66, .007, .18);
  float d = abs(fract(t) - center);
  float band = 1. - smoothstep(width * .5 - feather, width * .5 + feather, d);
  float density = mix(.53, .94, hash(index + 30.)) * (group > 6.5 ? .80 : 1.);
  float detail = 1. + .075 * sin(r * 420.) * exp(-pixelWidth * pixelWidth * 18000.);
  return mix(band * density * detail, .35, smoothstep(.25, .94, pixel));
}

void main() {
  vec2 q = vPosition * uExtent / max(1.0, uZoom) + uViewOffset;
  vec4 surface = uType == 9. ? stellarSurface(q) : uType >= 17. ? smallBody(q) : planet(q);
  // Titan's thin upper haze is outside the solid limb. Integrate it across
  // each pixel at a distance and let it vanish with the atmosphere.
  if (uType == 14. && uAir > 0. && surface.a < 1.) {
    float h = length(q) - 1.;
    float width = max(.014, uPixelSize * .64);
    float layer = .19 * exp(-pow(abs(h - .036) / width, 2.)) * .014 / width;
    layer += .23 * exp(-abs(h - .016) * 38.);
    layer *= uAir * (1. - surface.a) * (1. - smoothstep(.074, .11, h));
    float total = surface.a + layer;
    surface =
        vec4((surface.rgb * surface.a + layer * vec3(.39, .69, 1.)) / max(total, .0001), total);
  }
  if (uGrazing > 0. && dot(q, q) < 1.) {
    vec3 point = bodyNormal(uViewToWorld * vec3(q, sqrt(1. - dot(q, q))));
    surface.rgb += grazingEmission(point);
  }
  if (uType == 4.0 || uType == 7.0 || uRingCount > 0.) {
    vec3 pole = rotateX(vec3(0., 0., 1.), uTilt),
         normal = vec3(dot(pole, uViewToWorld[0]), dot(pole, uViewToWorld[1]),
                       dot(pole, uViewToWorld[2]));
    if (abs(normal.z) > .002) {
      float z = -(normal.x * q.x + normal.y * q.y) / normal.z;
      vec3 point = vec3(q, z);
      float r = length(point);
      vec2 radialGradient =
          vec2(q.x - z * normal.x / normal.z, q.y - z * normal.y / normal.z) / max(.001, r);
      float pixelWidth = uPixelSize * max(1., length(radialGradient));
      float density = uRingCount > 0. ? giantRingDensity(r, pixelWidth)
                      : uType == 4.0  ? ringDensity(r, pixelWidth)
                                      : exp(-pow((r - 1.75) / max(.016, pixelWidth * .5), 2.0)) *
                                            .40 * min(1., .032 / max(.032, pixelWidth));
      if (uRingCount == 0. && uType == 4.) {
        // Radial density waves fall below the pixel footprint at steep angles.
        float waves = sin(338. * r + 2.8 * sin(37. * r)) +
                      .58 * sin(581. * r) * exp(-.1 * 581. * 581. * pixelWidth * pixelWidth);
        float resolved = exp(-.10 * 338. * 338. * pixelWidth * pixelWidth);
        float threads = smoothstep(1.52, 1.62, r) * (1. - smoothstep(2.18, 2.27, r));
        density = min(1., density * (1. + threads * (.06 + .058 * waves * resolved)));
      } else if (uRingCount == 0. && uType == 7.) {
        // Faint ringlets and the bright narrow rim of the outer band. Integrate
        // their opacity over the projected area even when seen nearly edge-on.
        vec3 width = vec3(.009, .007, .011);
        vec3 span = max(width, vec3(pixelWidth * .53));
        vec3 dr = (r - vec3(1.42, 1.51, 1.63)) / span;
        density += dot(vec3(.27, .21, .38), exp(-dr * dr) * width / span);
        vec3 thread = max(vec3(.004, .005, .006), vec3(pixelWidth * .58));
        vec3 distance = (r - vec3(1.553, 1.687, 1.765)) / thread;
        density += dot(vec3(.00073, .0012, .0024), exp(-distance * distance) / thread);
      }
      density *= smoothstep(.002, .025, abs(normal.z));
      if (density > .001) {
        float sphereZ = dot(q, q) < 1.0 ? sqrt(1.0 - dot(q, q)) : -999.0;
        if (z > sphereZ || dot(q, q) >= 1.0) {
          float ice = smoothstep(1.48, 1.65, r) * (1. - .32 * smoothstep(2.04, 2.3, r));
          vec3 ring = mix(vec3(.52, .45, .36), vec3(.91, .86, .74), ice);
          ring += vec3(.07, .065, .055) * (density - .4);
          if (uType == 7. && uRingCount == 0.)
            ring = vec3(.81, .83, .84);
          if (uType == 4. && uRingCount == 0.)
            ring +=
                mix(vec3(.035, .010, -.035), vec3(-.012, .006, .068), smoothstep(1.93, 2.06, r));
          if (uRingCount > 0.) {
            float zone = floor((r - 1.4) * uRingCount / 4.4), t = hash(zone + 9.);
            ring = mix(vec3(.52, .76, .88), vec3(.96, .79, .55), t);
            ring = mix(ring, vec3(.95, .93, .87), .30 + .18 * sin(r * 6.));
          }
          float a = density * .90;
          float total = a + surface.a * (1.0 - a);
          surface =
              vec4((ring * a + surface.rgb * surface.a * (1.0 - a)) / max(.001, total), total);
        }
      }
    }
  }
  float surfaceEdge;
  float sphereZ = relaxedSurface(q, surfaceEdge).w;
  mergingWorld(q, surface, sphereZ);
  contactEmission(q, sphereZ, surface);
  if (uSlabCount > .5)
    giantSlabs(q, surface, sphereZ);
  vec4 plume = uGiantImpact > .5 ? giantEjectaVolume(q, sphereZ) : impactVolume(q, sphereZ);
  float alpha = plume.a + surface.a * (1. - plume.a);
  vec3 color = (plume.rgb + surface.rgb * surface.a * (1. - plume.a)) / max(.0001, alpha);
  gl_FragColor = vec4(color, alpha);
}
`;

export { compositeShader };
