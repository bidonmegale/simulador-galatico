const terrainShader = `
vec4 planet(vec2 q) {
  float edge;
  vec4 hit = relaxedSurface(q, edge);
  vec3 n = hit.xyz, world = uViewToWorld * n, b = bodyNormal(world);
  if (uTide.w > 0.) {
    // Sample the raised fluid layer separately so coastlines and dry terrain
    // retain the underlying solid figure. The displacement peaks at the near pole.
    vec2 pull = vec2(dot(uTide.xyz, uViewToWorld[0]), dot(uTide.xyz, uViewToWorld[1]));
    float facing = max(0., dot(world, uTide.xyz));
    if (hit.w < -90.)
      facing = max(0., dot(normalize(q), pull));
    float fluidEdge;
    vec4 fluid = relaxedSurface(q - pull * (.075 * uTideStress.x * facing * facing), fluidEdge);
    vec3 fluidBody = bodyNormal(uViewToWorld * fluid.xyz);
    vec2 fluidUV = vec2(atan(fluidBody.y, fluidBody.x) / (2. * PI) + .5,
                        asin(clamp(fluidBody.z, -1., 1.)) / PI + .5);
    vec3 geo = texture2D(uEarth, fluidUV).rgb;
    bool ocean = (uType == 1. && uEarthReady > .5 && geo.b > geo.g * 1.18) ||
                 (uLabWater > .0001 && fbm(fluidBody * 5.2) < uLabWater);
    if (ocean && fluid.w > -90.) {
      hit = fluid;
      n = hit.xyz;
      world = uViewToWorld * n;
      b = fluidBody;
      edge = fluidEdge;
    } else if (hit.w < -90. && uAir > 0.)
      edge = min(0., fluidEdge);
    // Tangential movement in material coordinates keeps the center of mass fixed.
    b = normalize(b + .003 * uTideStress.x * sin(18. * b.yzx + uTideStress.y));
  }
#ifdef ORBITA_AUTHORING
  float bakeLat = vPosition.y * PI * .5, bakeLon = vPosition.x * PI;
  b = vec3(cos(bakeLon) * cos(bakeLat), sin(bakeLon) * cos(bakeLat), sin(bakeLat));
  world = b;
  n = vec3(0., 0., 1.);
#endif

  // Outside the disk, use the adjacent limb coordinate for the atmospheric halo.
  vec3 airPoint = hit.w < -90. ? bodyNormal(uViewToWorld * vec3(normalize(q), 0.)) : b;
  vec2 localAir = vec2(uDust, uLabSteam);
  for (int i = 0; i < 8; i++) {
    vec2 change = uAirChanges[i];
    if (change.x == 0. && change.y == 0.)
      break;
    vec4 front = uAirFronts[i];
    float angle = acos(clamp(dot(airPoint, front.xyz), -1., 1.));
    float arrived = smoothstep(0., 2.5, front.w - angle * 3.);
    localAir -= change * (1. - arrived);
  }
  localAir = clamp(localAir, 0., 1.);
  vec3 stonePoint = rotateZ(rotateX(b, uSurfaceSeed * .17), uSurfaceSeed * .31);
  vec3 cachedAlbedo = uTint;
  if (uSurfaceReady > .5) {
    vec3 mapped = uSurfaceStyle < -.5 ? stonePoint : b;
    if (uType == 3. || uType == 4. || uType == 7. || uType == 8.) {
      float compression, clearing;
      mapped = weatherCoordinate(shockCloudCoordinate(b, compression, clearing));
    }
    vec2 mapUV =
        vec2(atan(mapped.y, mapped.x) / (2. * PI) + .5, asin(clamp(mapped.z, -1., 1.)) / PI + .5);
    // Sample before any per-pixel return. Implicit mip derivatives otherwise
    // depend on inactive lanes at the limb and can vary even in identical frames.
    cachedAlbedo = texture2D(uSurface, mapUV, abs(mapUV.x - .5) > .49 ? -12. : 0.).rgb;
  }
  if (hit.w < -90.) {
    if (uType == 1. && uEarthCloudsReady > .5 && uVolumeQuality > .75 && uPixelSize < .0022) {
      float blend = smoothstep(900., 2400., 2. / max(.00001, uPixelSize)),
            r = 1. + 11. / 6371. * blend;
      if (dot(q, q) < r * r) {
        float compression, clearing;
        vec3 point = shockCloudCoordinate(earthCloudShell(q, 11.), compression, clearing);
        float response = max(0., uAir) * (1. + compression * 1.8) * (1. - clearing);
        vec3 density = earthCloudAtlas(weatherCoordinate(point));
        float alpha = 1. - exp(-dot(density, vec3(1.2, 3.5, .45)) * response);
        return vec4(earthCloudCompose(vec3(.90, .94, .97), density, response), alpha);
      }
    }
    if (uAir > 0. || localAir.x > 0.) {
      float altitude = -edge;
      // Two optical scales, softly fading before the allocated sprite boundary.
      float atmosphere = (.38 * exp(-altitude * 85.) + .12 * exp(-altitude * 24.)) *
                         (1. - smoothstep(.075, .115, altitude));
      vec3 air = mix(atmosphereColor(), vec3(.65, .48, .28), localAir.x);
      return vec4(air, atmosphere * max(uAir, localAir.x));
    }
    return vec4(0.0);
  }
  float latitude = asin(clamp(b.z, -1.0, 1.0)), longitude = atan(b.y, b.x);
  vec2 uv = vec2(longitude / (2.0 * PI) + .5, latitude / PI + .5);
  float detail = fbm(b * 19.0), macro = fbm(b * 4.3);
  vec3 color = uTint;
  float bump = 1.0, specular = 0.0, landMask = 1.0;
  if (uSurfaceReady > .5) {
    color = cachedAlbedo;
    if (uSurfaceStyle < -.5)
      color = mix(color, uTint * (.55 + dot(color, vec3(.2126, .7152, .0722)) * .6), .28);
    if (uType != 3. && uType != 4. && uType != 6. && uType != 7. && uType != 8. && uType != 14.) {
      float resolved = 1. - smoothstep(.003, .012, uPixelSize);
      float minerals = fbm(stonePoint * 110.) - .5;
      float strata = sin(dot(stonePoint, vec3(171., 83., 129.)) + fbm(stonePoint * 24.) * 12.);
      color += resolved * (vec3(minerals * .10) + vec3(.025, .022, .018) * strata);
      if (uType == 12. || uType == 13.) {
        float vein = abs(sin(dot(stonePoint, vec3(35., 57., 23.)) + fbm(stonePoint * 12.) * 4.));
        color =
            mix(color, vec3(.53, .69, .72), (1. - smoothstep(.015, .055, vein)) * resolved * .18);
      }
    }
  } else if (uType == 1.0) {
    vec4 earth = texture2D(uEarth, uv);
    float land = step(earth.b, earth.g * 1.18);
    if (uEarthReady < .5) {
      land = smoothstep(.48, .55, fbm(b * 3.0));
      earth.rgb = mix(vec3(.025, .16, .36), vec3(.18, .34, .13), land);
    }
    landMask = land;
    // Geography comes from Natural Earth; biome transitions are smooth fields,
    // replacing the hard rectangular desert patches in the source illustration.
    vec2 geo = vec2(longitude, latitude);
    float degrees = PI / 180.;
    float arid = region(geo, vec2(15., 23.) * degrees, vec2(46., 18.) * degrees);
    arid += region(geo, vec2(48., 25.) * degrees, vec2(26., 16.) * degrees);
    arid += region(geo, vec2(135., -25.) * degrees, vec2(29., 18.) * degrees);
    arid += region(geo, vec2(23., -24.) * degrees, vec2(18., 17.) * degrees);
    arid += region(geo, vec2(-110., 31.) * degrees, vec2(18., 16.) * degrees);
    arid += region(geo, vec2(75., 43.) * degrees, vec2(38., 12.) * degrees);
    float tropical = 1. - smoothstep(.12, .52, abs(latitude));
    vec3 vegetation = mix(vec3(.24, .31, .15), vec3(.075, .23, .095), tropical);
    vegetation = mix(vegetation, vec3(.35, .36, .24), smoothstep(.85, 1.15, abs(latitude)));
    vec3 ground = mix(vegetation, vec3(.64, .49, .28), clamp(arid + (.5 - macro) * .25, 0., 1.));
    ground *= .84 + .30 * detail;
    // Keep Greenland and Antarctica from the geographic ice mask.
    float geographicIce = smoothstep(.58, .82, min(earth.r, min(earth.g, earth.b)));
    ground = mix(ground, vec3(.84, .89, .88), geographicIce);
    // Feather the geographic silhouette without moving the binary mask
    // used by the simulation for impacts, water and settlements.
    float coverage = uEarthReady > .5 ? smoothstep(-.065, .065, earth.g * 1.18 - earth.b) : land;
    color = mix(earth.rgb * (.89 + .21 * detail), ground, coverage);
    float soil = fbm(b * 65.0);
    color *= 1.0 - land * .10 * (1. - soil);
    float polar = smoothstep(1.30, 1.53, abs(latitude));
    color = mix(color, vec3(.82, .91, .94), polar * .92);

    vec3 lightView = vec3(dot(uLight, uViewToWorld[0]), dot(uLight, uViewToWorld[1]),
                          dot(uLight, uViewToWorld[2]));
    specular =
        pow(max(0.0, dot(reflect(-lightView, n), vec3(0., 0., 1.))), 52.0) * (1.0 - land) * .55;
  } else if (uType == 2.0 || uType == 16.0) {
    vec3 warp =
        vec3(noise(stonePoint * 5.), noise(stonePoint * 5. + 3.), noise(stonePoint * 5. + 7.)) - .5;
    float maria = smoothstep(.51, .60, fbm(stonePoint * 3.8 + warp * .9 + vec3(5., 9., 1.)));
    // Broad basalt basins give the Moon a recognizable near side, while the
    // far side remains mostly cratered highlands. Basin boundaries are illustrative.
    if (uType == 2. && uSurfaceSeed < .01) {
      vec2 geo = vec2(longitude, latitude);
      float basins = region(geo, vec2(-.74, .28), vec2(.52, .78));
      basins += region(geo, vec2(-.27, .56), vec2(.42, .34));
      basins += region(geo, vec2(.52, .13), vec2(.34, .26));
      basins += region(geo, vec2(.30, .47), vec2(.28, .25));
      basins += region(geo, vec2(1.02, .30), vec2(.21, .19));
      basins += region(geo, vec2(-.28, -.35), vec2(.31, .28));
      basins += region(geo, vec2(-.66, -.43), vec2(.22, .21));
      basins += region(geo, vec2(2.5, -.5), vec2(.16, .18)) * .45;
      maria = smoothstep(.22, .57, basins + (fbm(b * 32.) - .5) * .18);
    }
    vec3 highlands = uType == 16.0 ? vec3(.62, .58, .52) : vec3(.69, .69, .67);
    vec3 lowlands = uType == 16.0 ? vec3(.43, .39, .35) : vec3(.32, .34, .36);
    color = mix(highlands, lowlands, maria * (uType == 16.0 ? .42 : .88)) * (.91 + .21 * detail);
    vec3 craters = craterMaterial(stonePoint, uSurfaceSeed);
    color = mix(color, highlands * (.80 + .12 * detail), clamp(craters.z * .28, 0., .42));
    color += vec3(craters.x + stoneGrain(stonePoint) + (fbm(stonePoint * 95.) - .5) * .085) +
             vec3(1., .97, .90) * craters.y;
    color = mix(color, vec3(.57, .54, .49), smoothstep(.61, .77, fbm(stonePoint * 7.)) * .08);
  } else if (uType == 3. && uSurfaceStyle < -1.5) {
    color = extrasolarWeather(b);
  } else if (uType == 3.0 || uType == 4.0) {
    float compression, clearing;
    vec3 weather = weatherCoordinate(shockCloudCoordinate(b, compression, clearing));
    float weatherLat = asin(clamp(weather.z, -1., 1.)), weatherLon = atan(weather.y, weather.x);
    float stormLon = atan(sin(longitude + 1.), cos(longitude + 1.));
    float stormLat = latitude + .37;
    if (uType == 3.) {
      // Backtrace the jets around the fixed oval. A train of smaller eddies
      // folds the same cloud texture into a wake on its downstream side.
      vec2 oval = vec2(stormLon / .32, stormLat / .17);
      weatherLat -= stormLat * 1.45 * exp(-dot(oval, oval) * .64);
      for (int i = 0; i < 3; i++) {
        float k = float(i), scale = 1. - .16 * k;
        vec2 d = vec2(stormLon - .34 - k * .21, stormLat - .034 * cos(k * 3.1));
        vec2 local = d / (vec2(.14, .093) * scale);
        float twist =
            (2.7 + .22 * sin(uWeatherTime * .4 + k)) * cos(k * 3.1) * exp(-dot(local, local) * .64);
        vec2 rotated =
            vec2(cos(twist) * d.x - sin(twist) * d.y, sin(twist) * d.x + cos(twist) * d.y);
        weatherLon += rotated.x - d.x;
        weatherLat += rotated.y - d.y;
      }
    }
    float shear = weatherLon + sin(weatherLat * 13.) * .23 +
                  .035 * sin(uWeatherTime * .22 + weatherLat * 24.);
    vec3 flow = vec3(cos(shear) * cos(weatherLat), sin(shear) * cos(weatherLat), sin(weatherLat));
    vec3 curl = vec3(fbm(flow * 13.), fbm(flow * 13. + vec3(4., 2., 7.)),
                     fbm(flow * 13. + vec3(7., 3., 1.))) -
                .5;
    float turbulence = fbm(flow * 28. + curl * 3. + vec3(0., 0., uWeatherTime * .025));
    float wobble =
        (.012 * sin(weatherLon * 9.0 + weatherLat * 17.0) + .065 * (fbm(flow * 12. + curl) - .5)) *
        pow(cos(weatherLat), 2.);
    float jet = weatherLat + wobble;
    float bands = sin(jet * (uType == 3.0 ? 26.0 : 42.0));
    float filaments = sin(jet * 135. + turbulence * 8.) * .025;
    if (uType == 3.0) {
      float latitudeBands = abs(jet);
      float belts = exp(-pow((latitudeBands - .18) / .075, 2.));
      belts += exp(-pow((latitudeBands - .40) / .050, 2.)) * .82;
      belts += exp(-pow((latitudeBands - .61) / .040, 2.)) * .62;
      belts += exp(-pow((latitudeBands - .78) / .040, 2.)) * .42;
      float belt = clamp(belts + (turbulence - .5) * .34, 0., 1.);
      vec3 ochre = mix(vec3(.56, .37, .26), vec3(.76, .57, .42), turbulence);
      vec3 cream = mix(vec3(.84, .79, .69), vec3(.96, .92, .82), turbulence);
      color = mix(cream, ochre, belt) + filaments * .65;
      float polar = smoothstep(.82, 1.48, abs(weatherLat));
      color =
          mix(color, vec3(.65, .61, .53) + vec3(.12, .10, .08) * (turbulence - .5), polar * .70);
      float boundary = exp(-pow((belt - .46) / .18, 2.));
      color = mix(color, vec3(.93, .88, .76), boundary * smoothstep(.45, .64, turbulence) * .30);
      // The persistent vortex belongs to the globe, not to the differential jets.
      // Advecting its outline at each latitude stretches it apart over time.
      float dx = stormLon / .25, dy = stormLat / .105;
      float spot = length(vec2(dx, dy)), swirl = atan(dy, dx) + spot * 3.4 - uWeatherTime * .28;
      float storm = fbm(vec3(cos(swirl) * spot * 12., sin(swirl) * spot * 12., .5));
      vec3 vortex = mix(vec3(.66, .32, .20), vec3(.89, .61, .43), smoothstep(.23, .75, storm));
      vortex += vec3(.025, .018, .012) * sin(spot * 65. + storm * 8.);
      vortex = mix(vortex, vec3(.91, .77, .59), smoothstep(.75, 1.08, spot) * .58);
      float lace = sin(jet * 220. + fbm(flow * 55. + curl * 5.) * 10. + uWeatherTime * .12);
      color += vec3(.035, .029, .022) * lace * (1. - smoothstep(.75, 1.15, spot) * .15);
      float festoons =
          pow(max(0., sin(weatherLon * 17. + weatherLat * 30. + turbulence * 5.)), 5.) *
          exp(-pow((abs(weatherLat) - .22) / .065, 2.));
      color = mix(color, vec3(.88, .87, .78), festoons * .32);
      // Smaller oval storms sit along the shear between belts.
      float ovals =
          pow(max(0., cos(weatherLon * 11. + sin(weatherLon * 3.) * .8 + weatherLat * 5.)), 18.) *
          exp(-pow((weatherLat - .32) / .045, 2.));
      color = mix(color, vec3(.98, .93, .82), ovals * .7);
      // Keep passing filaments outside the coherent oval; its interior still swirls.
      color = mix(color, vortex, 1.0 - smoothstep(.88, 1.15, spot));
    } else {
      color = mix(vec3(.70, .59, .41), vec3(.96, .88, .69), .55 + .23 * bands) + filaments * .5;
      color += vec3(.065, .048, .028) * (turbulence - .5);
      color += vec3(.026, .021, .014) * sin(jet * 180. + turbulence * 9.);
      float polar = smoothstep(1.10, 1.53, abs(weatherLat));
      color = mix(color, vec3(.60, .66, .62), polar * .34);
    }
  } else if (uType == 5.0) {
    color = mix(vec3(.34, .18, .13), vec3(.76, .39, .22), macro) * (.78 + .38 * detail);
    float cap = smoothstep(1.25, 1.52, abs(latitude) + .08 * (detail - .5));
    color = mix(color, vec3(.88, .87, .82), cap);
    vec3 craters = craterMaterial(stonePoint, uSurfaceSeed);
    color += vec3(craters.x * .40 + stoneGrain(b));
    float ridges = pow(1. - abs(fbm(b * 38.) * 2. - 1.), 9.);
    color = mix(color, vec3(.79, .48, .30), ridges * .16);
    float dust = fbm(b * 8. + vec3(2., 1., 4.));
    color = mix(color, vec3(.72, .42, .27), smoothstep(.45, .72, dust) * .24);
    float x = longitude - .55;
    float y = latitude + .16 + .028 * sin(x * 7.) + .018 * sin(x * 17.) + .037 * (detail - .5);
    float canyon = marsChasma(x, y, -.01, .68, 0., .024, .009, .044);
    canyon = min(canyon, marsChasma(x, y, -.23, .37, .047, -.069, .018, .026));
    canyon = min(canyon, marsChasma(x, y, .30, .33, -.043, -.044, -.036, .032));
    canyon = min(canyon, marsChasma(x, y, -.47, .24, -.031, .062, -.032, .018));
    canyon = min(canyon, marsChasma(x, y, .50, .21, .040, .069, .015, .019));
    float rim = exp(-pow((canyon - 1.18) / .52, 2.));
    float floorMask = 1. - smoothstep(.42, 1.07, canyon);
    vec3 ochre = vec3(.83, .52, .32) * (.86 + .29 * detail);
    color = mix(color, ochre, rim * (.52 + .24 * dust));
    vec3 floorRock = mix(vec3(.39, .21, .17), vec3(.67, .39, .24), smoothstep(.38, .64, dust));
    color = mix(color, floorRock * (.80 + .36 * detail), floorMask * .86);
    float ledges = exp(-pow((canyon - .81) / .13, 2.)) * smoothstep(.28, .66, detail);
    color = mix(color, ochre, ledges * .56);
  } else if (uType == 6.0) {
    float compression, clearing;
    vec3 weather = weatherCoordinate(shockCloudCoordinate(b, compression, clearing));
    float clouds = fbm(vec3(weather.xy * 6.0, weather.z * 13.0));
    vec3 veil = mix(vec3(.79, .69, .48), vec3(.94, .88, .71), clouds) +
                .018 * sin(latitude * 40.0 + macro * 7.0);
    vec3 rock = mix(vec3(.25, .19, .14), vec3(.53, .36, .23), macro) * (.85 + .22 * detail);
    color = mix(rock, veil, uAir);
  } else if (uType == 7.0 || uType == 8.0) {
    float compression, clearing;
    vec3 air = shockCloudCoordinate(b, compression, clearing);
    vec3 weather = weatherCoordinate(air);
    float weatherLat = asin(clamp(air.z, -1., 1.)), weatherLon = atan(air.y, air.x);
    // Visible-light palettes: Neptune is only modestly bluer than Uranus.
    vec3 base = uType == 7.0 ? vec3(.57, .77, .79) : vec3(.42, .66, .76);
    float contrast = uType == 7.0 ? .018 : .045;
    color = base * (.96 + contrast * sin(weatherLat * 22.0 + macro * 2.0) + .04 * detail);
    if (uType == 8.0) {
      float storm = exp(-pow((weatherLat + .35) / .12, 2.0) -
                        pow(atan(sin(weatherLon - .9), cos(weatherLon - .9)) / .27, 2.0));
      color *= 1.0 - storm * .24;
      float whiteCloud =
          exp(-pow((weatherLat + .48) / .018, 2.)) * smoothstep(.58, .72, fbm(weather * 19.));
      color = mix(color, vec3(.87, .92, .94), whiteCloud * .5);
    }
  } else if (uType == 11.0) {
    // Io: sulfurous plains, dark volcanic calderas and oxidized deposits.
    float sulfur = fbm(b * 8. + vec3(4., 1., 3.));
    color = mix(vec3(.52, .29, .14), vec3(.86, .75, .39), smoothstep(.30, .65, sulfur));
    color = mix(color, vec3(.86, .83, .65), smoothstep(.57, .70, fbm(b * 15.)) * .7);
    float caldera = 0., deposits = 0.;
#ifdef ORBITA_AUTHORING
    for (int j = 0; j < 80; j++) {
      float i = float(j) + uSurfaceSeed, z = hash(i * 3.7 + 19.) * 2. - 1.,
            angle = hash(i * 7.9 + 2.) * 2. * PI;
      vec3 center = vec3(sqrt(1. - z * z) * cos(angle), sqrt(1. - z * z) * sin(angle), z);
      float size = .006 + .035 * pow(hash(i + 8.), 1.6), d = length(b - center) / size;
      d *= .88 + .20 * noise(b * 130. + i);
      caldera = max(caldera, 1. - smoothstep(.40, .85, d));
      deposits = max(deposits, exp(-pow((d - 1.3) / .9, 2.)) * (.6 + .4 * hash(i + 43.)));
    }
#else
    caldera = 1. - smoothstep(.18, .24, fbm(b * 32.));
    deposits = 1. - smoothstep(.26, .39, fbm(b * 32.));
#endif
    color = mix(color, vec3(.63, .27, .11), deposits * .65);
    color = mix(color, vec3(.12, .09, .05), caldera * .92);
  } else if (uType == 12.0) {
    // Europa: multiple families of warped fractures in pale water ice.
    float warp = (fbm(b * 6.) - .5) * .38, fractures = 0., borders = 0.;
    for (int j = 0; j < 5; j++) {
      float f = float(j);
      vec3 axis = normalize(vec3(sin(f * 3.1 + 1.), cos(f * 5.7 + 2.), sin(f * 4.3 + .5)));
      float line = abs(sin(dot(b, axis) * (8. + f * 2.) + warp * (3. + f)));
      fractures = max(fractures, 1. - smoothstep(.007, .025, line));
      borders = max(borders, 1. - smoothstep(.024, .060, line));
    }
    color = mix(vec3(.72, .66, .53), vec3(.95, .92, .81), smoothstep(.22, .75, detail));
    color = mix(color, vec3(.63, .43, .30), borders * .38);
    color = mix(color, vec3(.37, .21, .14), fractures * .75);
    float chaos = smoothstep(.55, .68, fbm(b * 21.));
    color = mix(color, vec3(.68, .57, .42), chaos * .22) + stoneGrain(b) * .5;
  } else if (uType == 13.0) {
    // Bright icy satellites; each keeps its own stable terrain seed.
    color = uTint * (.85 + .20 * detail);
    vec3 craters = craterMaterial(stonePoint, uSurfaceSeed);
    color += vec3(craters.x * .62 + stoneGrain(stonePoint) * .6) + craters.y * .5;
    float seams = abs(sin(dot(b, normalize(vec3(.3, .8, .2))) * 16. + fbm(b * 7.) * 2.));
    color = mix(color, vec3(.58, .66, .68), (1. - smoothstep(.012, .045, seams)) * .16);
    // Enceladus has a clean ice shell and a localized family of blue fissures.
    if (uSurfaceStyle > 2.5) {
      float south = (1. - smoothstep(-.64, -.45, b.z)) * (1. - smoothstep(.30, .68, abs(b.y)));
      float fissures = 0., frost = 0.;
      for (int j = 0; j < 4; j++) {
        float line = abs(b.x - (-.23 + float(j) * .15) + .025 * sin(b.y * 12. + float(j) * .5) +
                         .008 * (noise(b * 35.) - .5));
        fissures = max(fissures, 1. - smoothstep(.004, .012, line));
        frost = max(frost, 1. - smoothstep(.015, .035, line));
      }
      color = mix(color, vec3(.65, .80, .83), frost * south * .35);
      color = mix(color, vec3(.38, .59, .65), fissures * south * .48);
    }
    if (uSurfaceStyle > 1.5 && uSurfaceStyle < 2.5) {
      float frost = smoothstep(.65, 1.15, abs(latitude));
      color = mix(color, vec3(.85, .79, .75), frost * .75);
    }
  } else if (uType == 14.0) {
    // Titan's optically thick orange haze hides its visible-light surface.
    vec3 movingHaze = weatherCoordinate(b);
    float hazeDetail = fbm(movingHaze * 9.);
    vec3 haze =
        mix(vec3(.63, .40, .16), vec3(.86, .66, .34), .5 + .18 * latitude + .20 * hazeDetail) +
        .012 * sin(latitude * 15. + hazeDetail * 2.);
    vec3 terrain = mix(vec3(.19, .16, .11), vec3(.46, .37, .22), macro) * (.9 + .16 * detail);
    color = mix(terrain, haze, uAir);
  } else if (uType == 15.0) {
    float oldTerrain = smoothstep(.40, .61, macro);
    color = mix(uTint * .60, uTint, oldTerrain) * (.88 + .24 * detail);
    vec3 craters = craterMaterial(stonePoint, uSurfaceSeed);
    color += vec3(craters.x + stoneGrain(stonePoint)) + vec3(.95, .88, .74) * craters.y * 1.8;
    // Old grooved terrains; fresher ice outlines the dark geological provinces.
    if (uSurfaceStyle < .5) {
      float groove = abs(sin(dot(b, vec3(27., 43., 19.)) + fbm(b * 9.) * 6.));
      float province = smoothstep(.48, .62, fbm(stonePoint * 6.));
      color =
          mix(color, vec3(.69, .66, .57), (1. - smoothstep(.035, .12, groove)) * province * .24);
    }
    if (uSurfaceStyle > .5 && uSurfaceStyle < 1.5) {
      float specks = smoothstep(.76, .90, noise(b * 125.));
      color = mix(color, vec3(.75, .72, .64), specks * .65);
    }
    if (uSurfaceStyle > 1.5) {
      float hemisphere = smoothstep(-.2, .25, b.x + .10 * (macro - .5));
      color = mix(vec3(.14, .12, .10), vec3(.78, .76, .68), hemisphere) * (.88 + .24 * detail);
    }
  } else if (uType == 9.0) {
    float granules = noise(b * 110.0), large = fbm(b * 12.0);
    color = mix(uTint * .72, mix(uTint, vec3(1.), .28), large) * (.83 + .25 * granules);
    float spots = smoothstep(.72, .84, fbm(b * 8.0));
    color *= 1.0 - spots * .65;
    return vec4(color * (.66 + .42 * n.z), 1.0);
  } else {
    color = uTint * (.80 + .38 * detail);
    vec3 craters = craterMaterial(stonePoint, uSurfaceSeed);
    color += vec3(craters.x * .7 + stoneGrain(stonePoint)) + craters.y;
  }
  float thermalSpread = 1.;
  if (uGiantImpact > 1.5) {
    thermalSpread = 1. - uContactClimate.w;
  } else if ((uGiantImpact > .5 && uBlastPower > 0.) || uContactClimate.w > 0.) {
    float distance = acos(clamp(dot(b, normalize(uBlastPoint)), -1., 1.));
    float arrivalDistance = distance * (1. - .65 * uObliquity * dot(b, uBlastTangent));
    thermalSpread = smoothstep(0., 1.8, uBlastAge - arrivalDistance * 2.2);
  }
`;

export { terrainShader };
