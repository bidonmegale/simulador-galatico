const surfaceFinishShader = `
  // Environmental overlays remain dynamic after the cached albedo.
  // Surface finishes use body coordinates and the existing terrain samples.
  if (uType == 16.) {
    vec3 cell = stonePoint * 23., index = floor(cell);
    vec3 grain = hash3(index);
    float radius = .10 + .12 * grain.y;
    float distance = length(fract(cell) - (.3 + .4 * grain)) - radius;
    float rim = 1. - smoothstep(.018, .058, abs(distance));
    float cluster = smoothstep(.48, .62, macro) * smoothstep(.19, .47, grain.z);
    color += vec3(.15, .14, .12) * rim * cluster;
    vec3 center = normalize(vec3(.40, .89, .20));
    float r = length(b - center);
    if (r < .32) {
      vec3 tangent = normalize(vec3(-center.y, center.x, 0.));
      float azimuth = atan(dot(b, cross(center, tangent)), dot(b, tangent) + .000001);
      float direction = azimuth + sin(azimuth * 3.) * .10 + sin(azimuth * 5.) * .034;
      float ray = pow(.5 + .5 * cos(direction * 9. + detail * 1.4), 16.);
      float reach = .17 + .11 * sin(azimuth * 4. + .6);
      float breaks = smoothstep(.34, .57, detail + .15 * sin(83. * r + azimuth * 3.));
      float ejecta =
          smoothstep(.050, .080, r) * (1. - smoothstep(reach, reach + .045, r)) * ray * breaks;
      float lip = (1. - smoothstep(.004, .016, abs(r - .061))) * (.42 + .55 * detail);
      color += vec3(.24, .22, .19) * (lip + ejecta * .90);
    }
  } else if (uType == 10. && uSurfaceStyle < -2.5) {
    // Grow mineral provinces in body space over the cached crater map.
    // Only the simulation below paints actual ice, vegetation or flooding.
    vec3 traits = fract(uSurfaceSeed * vec3(.7548777, .5698403, .438579));
    vec3 p = stonePoint * (2.1 + traits.x * 3.4);
    vec3 fold = vec3(fbm(p), fbm(p.yzx + 8.), fbm(p.zxy - 3.)) - .5;
    float terrain = fbm(p + 1.28 * fold) + .15 * (detail - .5);
    float province = smoothstep(.42, .57, terrain);
    float boundary = 1. - smoothstep(.005, .042, abs(terrain - .486));
    float drift = fbm(p * 4. + fold * 2.);
    float veins = abs(noise(p * 2. + fold * 1.5 + drift * .27) - .5);
    float cracks =
        (1. - smoothstep(.003, .02 + .02 * traits.z, veins)) * smoothstep(.41, .62, drift);
    float ledges = .5 + .5 * cos(terrain * (88. + traits.y * 56.) + drift * 5.);
    vec3 ore = mix(vec3(.87, .55, .31), vec3(.49, .78, .81), smoothstep(.26, .74, traits.y));
    vec3 strata = mix(uTint, ore, .56 * province);
    float albedo = dot(color, vec3(.30, .58, .12));
    color = mix(color, strata * (.42 + .88 * albedo), .32 + .41 * province);
    float resolved = 1. - smoothstep(.005, .027, uPixelSize / max(.18, n.z));
    vec3 salt = mix(vec3(1., .83, .55), vec3(.78, .92, .99), traits.y);
    color += salt * (boundary * (.05 + .12 * ledges) * drift +
                     resolved * (.18 * cracks + .054 * ledges * province));
    // A fractured basin with annular deposits, at a different site per globe.
    float dist = length(stonePoint - normalize(vec3(.51, .82, .26))) + .028 * (detail - .5);
    float radius = .09 + .21 * traits.z;
    float rings = abs(dist - radius);
    float lip = 1. - smoothstep(.003, .023, rings);
    float apron = exp(-rings * 19.) * (.5 + .5 * cos(201. * rings + drift * 2.));
    color += salt * (.18 * lip + .12 * apron * resolved) * smoothstep(.21, .62, drift);
  } else if (uType == 10.) {
    float outcrop = smoothstep(.44, .57, macro + .12 * (detail - .5));
    vec3 deposit = mix(uTint, vec3(.77, .52, .37), smoothstep(.015, .11, uTint.r - uTint.b) * .54);
    float albedo = dot(color, vec3(.30, .58, .12));
    color = mix(color, deposit * (.35 + .91 * albedo), outcrop * .55);
    float warm = smoothstep(.015, .11, uTint.r - uTint.b);
    float contact = 4. * outcrop * (1. - outcrop) * smoothstep(.42, .63, detail);
    color += vec3(.09, .075, .064) * contact * warm * (noise(stonePoint * 185.) - .5);
    float basin = length(b - normalize(vec3(.51, .82, .26)));
    float lip = 1. - smoothstep(.004, .017, abs(basin - .082 + .007 * (detail - .5)));
    float arc = smoothstep(-.15, .75, (b.z - .258) * 11. + .23 * sin(b.y * 45.));
    color = mix(color, vec3(.84, .72, .94), (1. - warm) * lip * arc * .64);
  } else if (uType == 6.) {
    vec3 air = weatherCoordinate(b);
    float shear = air.z * 21. + air.x * 4. + 3. * air.y * air.x + 1.7 * sin(air.y * 6.);
    float streak = smoothstep(.34, .94, sin(shear)) * smoothstep(-.28, .62, air.x + .35 * air.y);
    color = mix(color, vec3(.84, .67, .42), streak * .27 * uAir);
    float arc = air.z + .19 + .17 * sin(air.y * 4.) + .09 * air.x + .032 * (detail - .5);
    float fork = .095 * smoothstep(-.45, .18, air.x);
    float wisps = 1. - smoothstep(.009, .040, min(abs(arc), abs(arc - fork)));
    float span = 1. - smoothstep(.24, .62, abs(air.x + .11));
    color = mix(color, vec3(.99, .90, .70), wisps * span * (.18 + .23 * detail) * uAir);
  } else if (uType == 1.) {
    specular *= .44;
    vec3 flow = weatherCoordinate(b);
    float openings =
        smoothstep(.59, .93, sin(atan(flow.y, flow.x) * 9. + flow.z * 3. + detail * 2.));
    float front = smoothstep(.26, .48, -flow.z) * (1. - smoothstep(.73, .85, -flow.z));
    vec3 sea = uEarthReady > .5 ? texture2D(uEarth, uv).rgb : vec3(.025, .16, .36);
    color = mix(color, sea, openings * front * (1. - landMask) * .83);
  } else if (uType == 5.) {
    float x = longitude - .55;
    float y = latitude + .16 + .028 * sin(x * 7.) + .018 * sin(x * 17.) + .037 * (detail - .5);
    float forks = min(marsChasma(x, y, .08, .18, .085, .068, .022, .012),
                      marsChasma(x, y, -.40, .15, -.09, -.065, .018, .011));
    color = mix(color, vec3(.81, .49, .31), (1. - smoothstep(.64, 1.9, forks)) * .65);
    float ledge = 1. - smoothstep(.30, 1.35, abs(forks - 1.4));
    float patches = smoothstep(.45, .63, detail + .09 * sin(x * 22.));
    color = mix(color, vec3(.88, .61, .38), ledge * patches * .51);
  } else if (uType == 3. && uSurfaceStyle > -1.5) {
    float dx = atan(sin(longitude - 1.35), cos(longitude - 1.35)) / .24;
    float dy = (latitude - .39) / .093;
    float oval = length(vec2(dx, dy));
    float bend = 1.12 * exp(-.74 * dx * dx);
    float ribbon = 1. - smoothstep(.07, .42, abs(dy - .45 - bend - .08 * sin(dx * 3.)));
    color = mix(color, vec3(.98, .86, .69), ribbon * exp(-.35 * (dx - 1.) * (dx - 1.)) * .65);
    float thread = .5 + .5 * cos(oval * 16. + 2. * detail);
    float edge = (1. - smoothstep(1., 1.65, oval)) * thread;
    color = mix(color, vec3(.94, .83, .67), edge * .66);
    vec3 cloud = mix(vec3(.69, .43, .30), vec3(.87, .67, .48), .34 + .4 * thread + .17 * detail);
    color = mix(color, cloud, (1. - smoothstep(.64, .99, oval)) * .92);
  } else if (uType == 4.) {
    float zone = 1. - smoothstep(.07, .19, abs(abs(b.z) - .31));
    color = mix(color, vec3(.91, .83, .66), zone * .60);
  } else if (uType == 8.) {
    color += vec3(-.040, -.014, .081) * (.78 + .21 * sin(b.z * 22. + macro));
  }
  // Fine deposits are locked to the terrain. Limit their spatial frequency
  // toward the limb, where a single pixel spans a long arc of the globe.
  float footprint = uPixelSize / max(.16, n.z);
  float fine = 1. - smoothstep(.003, .012, footprint);
#ifndef ORBITA_OVERVIEW
  if (fine > 0. && (uType == 1. || uType == 2. || uType == 5. || uType == 10. || uType == 11. ||
                    uType == 12. || uType == 13. || uType == 15. || uType == 16.)) {
    vec3 seam = stonePoint * 43. + 3. * (detail - .5);
    float rock = fbm(seam);
    float veins = 1. - smoothstep(.016, .11, abs(rock - .5));
    float broken = smoothstep(.42, .70, noise(seam * 3.1 + rock));
    float grain = noise(seam * 6.) * (1. - smoothstep(.001, .005, footprint));
    if (uType == 1.) {
      float highland = smoothstep(.48, .69, detail + .24 * (macro - .5));
      color += landMask * fine * vec3(.25, .21, .16) * highland *
               (.62 * veins + .48 * broken + .29 * grain);
    } else if (uType == 12. || uType == 13.) {
      color += vec3(.12, .16, .18) * veins * (.17 + .62 * broken) * fine;
    } else {
      float mineral = smoothstep(.36, .62, detail);
      color += fine * mix(vec3(.10, .09, .08), vec3(.14, .11, .07), step(4., uType)) *
               (.53 * veins * mineral + broken * .37 + grain * .35);
    }
  }
  // Sheared cirrus in the upper decks. Animate the air, never the solid map.
  if (uAir > .01 && footprint < .035 &&
      (uType == 3. || uType == 4. || uType == 6. || uType == 7. || uType == 8. || uType == 14.)) {
    float compression, clearing;
    vec3 air = shockCloudCoordinate(b, compression, clearing);
    vec3 wind = weatherCoordinate(air);
    float billow = fbm(wind * vec3(10., 10., 27.) + vec3(0., 0., uWeatherTime * .022));
    vec3 cirrus = wind * vec3(32., 32., 180.);
    cirrus.z += billow * 8.;
    float ribbons = smoothstep(.50, .78, fbm(cirrus));
    float resolved = 1. - smoothstep(.006, .035, footprint);
    float haze = smoothstep(.32, .66, billow) * uAir * resolved;
    if (uType == 7. || uType == 8.) {
      float jets = sin(48. * wind.z + 2. * billow);
      float cap = smoothstep(.68, .92, abs(wind.z));
      float bands = smoothstep(.36, .94, jets) * .25;
      color += vec3(.16, .16, .17) * (haze * (.58 * ribbons + bands) + .46 * cap * resolved);
      // High methane clouds in finite banks instead of unbroken parallels.
      float lat = asin(clamp(air.z, -1., 1.));
      float wisps = fbm(wind * vec3(15., 15., 79.) + vec3(0., 0., billow * 3.));
      float jet = lat + .028 * (billow - .5) + .012 * (wisps - .5);
      float convection = smoothstep(.46, .73, billow * .48 + .52 * wisps + .10 * ribbons);
      float iceCloud = 0.;
      if (uType == 7.) {
        // Uranus: a broad opalescent cap, curled polar cloud decks and a
        // thin, broken collar where the polar flow meets the zonal wind.
        float pole = length(wind.xy);
        vec3 curl = rotateZ(wind, 3.7 * pole + .23 * sin(uWeatherTime * .12 + 8. * pole));
        float swirl = fbm(curl * vec3(14., 14., 6.) + 1.24 * billow);
        float belt = pole + .030 * (swirl - .5) + .014 * (wisps - .5);
        float collar = 1. - smoothstep(.008, .039 + footprint, abs(belt - .68));
        float hood = (1. - smoothstep(.43, .67, belt)) * smoothstep(.012, .15, belt);
        float crest = .5 + .5 * cos(belt * 91. + swirl * 5.);
        color += vec3(.126, .083, .053) * hood * (.60 + .44 * swirl + .26 * crest) * resolved;
        color += vec3(.072, .112, .125) * collar * (.48 + .72 * swirl) * resolved;
        float cirrusBelt = 1. - smoothstep(.013, .066, abs(abs(jet) - .56));
        iceCloud = convection * (.14 + cirrusBelt * .68 + collar * .38);
      } else {
        // Neptune: the oval turns with the planet. Ice streams around its
        // rim and breaks up into a pair of plumes on the downwind side.
        float dl = atan(air.y, air.x) - .9;
        vec2 d = vec2(atan(sin(dl), cos(dl)) / .27, (lat + .35) / .12);
        float oval = length(d);
        float jetBelt = 1. - smoothstep(.012, .080, abs(abs(jet) - .64));
        iceCloud = convection * (.13 + .53 * jetBelt);
        if (oval < 4.) {
          vec3 spin = rotateZ(vec3(d, 0.), 1.6 * oval - uWeatherTime * .23);
          float cloud = fbm(spin * vec3(3.6, 6.8, 1.) + billow);
          float edge = oval + .15 * (cloud - .5) + .08 * (wisps - .5);
          float rim = 1. - smoothstep(.025, .23, abs(edge - 1.14));
          float arc = smoothstep(-.22, .63, d.y - .31 * d.x);
          float lanes = .5 + .5 * sin(oval * 22. + cloud * 8.);
          color += vec3(.03, .09, .17) * (1. - smoothstep(.3, 1.32, oval)) * cloud *
                   (.35 + .91 * lanes) * resolved;
          float lift = 1.14 * exp(-d.x * d.x * .42) + .15 * sin(3. * d.x);
          float across = (jet + .35) / .12 - lift;
          float split = .40 * smoothstep(1., 2.8, d.x);
          float plume = 1. - smoothstep(.035, .32, abs(abs(across) - split));
          plume *= smoothstep(-.67, .52, d.x) * (1. - smoothstep(1.68, 3.48, d.x));
          iceCloud += rim * (.14 + .54 * arc) * (.23 + .63 * cloud + .38 * lanes) +
                      plume * (.29 + .72 * convection);
        }
      }
      color = mix(color, max(color, vec3(.91, .96, 1.)),
                  clamp(iceCloud, 0., .92) * resolved * uAir * (1. - clearing));
    } else if (uType == 6. || uType == 14.) {
      color += vec3(.09, .10, .12) * haze * (.72 * ribbons + .25 * billow);
      float veil = uAir * resolved * (1. - clearing);
      if (uType == 6.) {
        // Venus: long forked cloud fronts sweep into paired polar curls.
        float latitudeBand = abs(wind.z);
        vec3 vortex = rotateZ(wind, latitudeBand * latitudeBand * 4.2 + .18 * billow);
        float flow = fbm(vortex * vec3(6., 6., 24.) + billow * 1.6);
        float branch = wind.z + .10 * wind.x + .05 * (flow - .5);
        float span = .58 * smoothstep(-.65, .94, wind.y + .16 * wind.x);
        float axis = abs(branch) - span;
        float forks = 1. - smoothstep(.015, .165, abs(axis));
        float threads = .5 + .5 * sin(axis * 126. + flow * 6. + billow * 3.);
        float polar = smoothstep(.56, .92, latitudeBand);
        float spiral =
            .5 + .5 * sin(9. * (vortex.x * vortex.y * 3. + length(vortex.xy)) + .96 * flow);
        float crest = forks * (.38 + .26 * threads + .35 * flow) + polar * spiral * .7;
        color += vec3(.145, .125, .093) * veil * (crest + .34 * smoothstep(.51, .72, flow));
      } else {
        // Titan: amber haze, a pale polar hood and broken methane cloud banks.
        float latitudeBand = abs(wind.z + .026 * (billow - .5));
        float hood = smoothstep(.76, .92, latitudeBand);
        float collar = 1. - smoothstep(.012, .052, abs(latitudeBand - .79));
        float patch = smoothstep(.49, .72, billow + .20 * ribbons);
        float banks = 1. - smoothstep(.015, .092, abs(latitudeBand - .55 - .045 * wind.x));
        color += veil * (vec3(.084, .13, .19) * hood + vec3(.10, .082, .05) * collar);
        color += veil * vec3(.18, .20, .21) * patch * (banks + .17);
      }
    } else {
      color += vec3(.096, .107, .126) * haze * ribbons;
      if (uType == 4. && b.z > .84) {
        // Six-sided polar jet, with finer streamlines following its perimeter.
        float theta = mod(longitude + PI / 6., PI / 3.) - PI / 6.;
        float polar = length(b.xy) * cos(theta) + .012 * (billow - .5);
        float boundary = 1. - smoothstep(.003, .022 + footprint, abs(polar - .237));
        float core = 1. - smoothstep(.14, .247, polar);
        float curl = sin(81. * polar + billow * 4. - uWeatherTime * .24);
        color +=
            vec3(.10, .14, .17) * boundary + vec3(.035, .083, .124) * core * (.78 + .22 * curl);
      }
    }
  }
#endif
  vec3 currentClimate = vec3(uLabWater, uLabIce, uBiosphere);
  vec3 priorClimate = uContactClimate.w > 0.
                          ? uContactClimate.xyz
                          : vec3(currentClimate.xy, uType == 1. ? 1. : uBiosphere);
  vec3 climate = mix(priorClimate, currentClimate, thermalSpread);
  float freeze;
  applySurfaceClimate(color, landMask, freeze, b, detail, uType, climate.x, climate.y, climate.z);
  // Let flooded basins refill as steam condenses. The original ocean mask
  // remains registered to the ground even after the last drop has boiled.
  if (uType == 1. && uWaterPhase.x < .999) {
    float dry = (1. - uWaterPhase.x) * (1. - landMask) * thermalSpread;
    color = mix(color, vec3(.55, .45, .34) + vec3(.19 * (fbm(b * 23.) - .5)), dry);
    landMask += dry;
  }
  if (localAir.y > .001)
    color = mix(color, vec3(.83, .85, .88), smoothstep(.3, .7, fbm(b * 8.0)) * localAir.y * .8);
  float craterGlow = 0.0, citySurvival = 1.0, scarExposure = 0., cloudGap = 0.;
#ifndef ORBITA_EXPLORATION
  for (int i = 0; i < 8; i++) {
    vec4 site = uCraterSites[i];
    if (site.w <= 0.)
      break;
    vec4 deposit = uDeposit[i], weather = uWeathering[i];
    float cosine = clamp(dot(b, site.xyz), -1., 1.);
    float newest = 1. - step(.5, abs(float(i) - uActiveSite));
    float later = mix(1., smoothstep(1.5, 9., uBlastAge), newest);
    if (deposit.x == 3.) {
      if (cosine > cos(min(1.54, site.w * 9.)) && uCraterHeat[i] > .002) {
        vec3 east =
            normalize(cross(abs(site.z) < .999 ? vec3(0., 0., 1.) : vec3(0., 1., 0.), site.xyz));
        vec2 local = vec2(dot(b, east), dot(b, cross(site.xyz, east))) / site.w;
        color = stormMaterial(color, local, weather.x, uCraterHeat[i] * later, deposit.y);
      }
      continue;
    }
    if (deposit.x == 2.) {
      float water = (1. - landMask) * (1. - freeze) * later;
      float front = abs(acos(cosine) - weather.y);
      cloudGap = max(cloudGap, water * weather.z * (1. - smoothstep(.04, .21, front)));
      if (water > 0. && weather.z > .001)
        color = returningWater(color, b, acos(cosine), site.w, weather, water);
      if (water > 0. && weather.w > .002 && cosine > cos(min(1.5, site.w * 10.))) {
        float froth = fbm(b / max(site.w, .004) * .78 + vec3(weather.x * .12));
        float reach = site.w * (3. + 3. * (1. - weather.w));
        float mist = 1. - smoothstep(.25, 1., acos(cosine) / reach + .46 * (froth - .5));
        color = mix(color, vec3(.67, .93, .98), water * mist * weather.w * (.32 + .62 * froth));
      }
      continue;
    }
    if (cosine > cos(min(3.14, site.w * 5.))) {
      float angle = acos(cosine), d = angle / site.w;
      if (deposit.x == 4.) {
        vec3 along = normalize(uCraterDrift[i] + vec3(.000001));
        vec2 local = vec2(dot(b, along), dot(b, cross(site.xyz, along))) / site.w;
        color = grazingTrack(color, local, uCraterHeat[i], (1. - freeze) * (.3 + .7 * landMask));
        scarExposure =
            max(scarExposure,
                1. - smoothstep(.65, 1.26, length(vec2((local.x - .44) * .60, local.y * 2.4))));
        continue;
      }
      citySurvival *= 1. - uCivilDamage * (1. - smoothstep(.8, 2.8, d));
      // Suppress the new scar during the slow-motion approach, then excavate it.
      float opening = .7 * min(d, 1.);
      float excavation = mix(1.0, smoothstep(opening, opening + .32, uBlastAge), newest);
      float rough = .94 + .10 * noise(b * 230.0), basin = 1.0 - smoothstep(.72, 1.02, d * rough);
      vec3 axis =
          normalize(cross(site.xyz, abs(site.xyz.z) < .9 ? vec3(0., 0., 1.) : vec3(0., 1., 0.)));
      vec3 across = cross(site.xyz, axis);
      float azimuth = atan(dot(b, axis), dot(b, across));
      float rays = pow(.5 + .5 * sin(azimuth * 37.0 + noise(b * 110.0) * 5.0), 12.0);

      float ridge = exp(-pow((d * rough - 1.0) / .11, 2.0));
      float terraces = sin(d * 48. + noise(b * 90.) * 2.) * exp(-pow((d - .72) / .22, 2.)) * .035;
      float wall = exp(-pow(abs(d - .78) / .20, 2.0));
      float mineral = noise(b * 59. + site.xyz * 13.);
      float relief = .9 + .36 * mineral;
      vec3 floorColor = mix(vec3(.065, .054, .047), vec3(.18, .15, .12), noise(b * 170.0));
      vec3 rim = mix(vec3(.53, .45, .35), vec3(.77, .82, .85), deposit.z);
      vec3 wallColor = rim * (relief + terraces) * .65;
      float ocean = (1.0 - landMask) * (1. - freeze);
      // Water refills the cavity; no permanent orange hole painted over the ocean.
      float scar = excavation * (1.0 - ocean);
      if (deposit.x > 0.)
        cloudGap = max(cloudGap, scar * (1. - smoothstep(1.2, 3.8, d)) *
                                     max(uCraterHeat[i], smoothstep(1., 4., uZoom)));
      scarExposure = max(scarExposure, (1. - smoothstep(.9, 1.7, d)) * scar);
      color = mix(color, floorColor, basin * scar * .9);
      color = mix(color, wallColor, wall * scar * .65);
      float peak = exp(-d * d / .035) * smoothstep(.008, .02, site.w);
      color = mix(color, rim * .78 * relief, peak * scar * .75);
      color += rim * ridge * scar * (.22 + .14 * mineral);
      float deposition = dot(b - site.xyz, uCraterDrift[i]) / max(.001, sin(angle));
      float rayReach = max(.35, 1. + deposition * .9);
      float ejecta =
          smoothstep(.8, 1.03, d) * exp(-max(0., d - 1.) / rayReach) * (1. - smoothstep(3., 5., d));
      // Near-rim ejecta settle first. Oblique deposits travel farther downrange.
      float returnAge = .9 + max(0., d - 1.) / rayReach;
      float settled = mix(1., smoothstep(returnAge, returnAge + .8, uBlastAge), newest);
      color = mix(color, rim, ejecta * (.12 + rays * .42) * scar * settled);
      float fracture = pow(1.0 - abs(sin(azimuth * 17.0 + noise(b * 140.0) * 4.0)), 8.0);
      float melt = (basin * .32 + fracture * (1.0 - smoothstep(.35, .85, d)) * .5);
      // Resolve a local patch in crater radii, fixed to the recorded contact.
      // Foreshortening compresses surface features as the contact turns toward the limb.
      float pixelsPerRadius = sin(site.w) * max(n.z, 0.) / max(.000001, uPixelSize);
      if (d < 2.8 && scar > 0. && pixelsPerRadius > 6.) {
        vec2 local = vec2(dot(b, axis), dot(b, across)) / sin(site.w);
        vec3 seed = site.xyz * 23.;
        float detailMask = smoothstep(6., 20., pixelsPerRadius) * scar;
        float fineMask = smoothstep(20., 52., pixelsPerRadius);
        float grain = mix(.5, noise(vec3(local * 14., 0.) + seed), fineMask);
        float brokenRim = 1. - smoothstep(.018, .07, abs(d - 1. + (grain - .5) * .12));
        float patches = smoothstep(.45, .73, noise(vec3(local * 5., 0.) + seed));
        float blanket = ejecta * patches * (1. - smoothstep(2., 2.8, d)) * settled;
        color = mix(color, vec3(.57, .50, .41),
                    detailMask * (brokenRim * fineMask * .60 + blanket * .36));
        // Isolated angular clasts in the discontinuous ejecta blanket.
        vec2 grid = local * 8.;
        vec3 clast = hash3(vec3(floor(grid), 0.) + seed);
        vec2 delta = abs(fract(grid) - (.25 + .50 * clast.xy));
        float block =
            1. - smoothstep(.09, .24, max(delta.x, delta.y * .72) + .3 * min(delta.x, delta.y));
        color = mix(color, vec3(.66, .59, .50),
                    detailMask * fineMask * blanket * block * smoothstep(.18, .6, clast.z));
        // Sinuous melt ribbons retain a mineral trace as the stored heat decays.
        float stream = abs(sin(azimuth * 6. + 1.8 * sin(d * 5.) + (grain - .5) * .65));
        float channel = (1. - smoothstep(.10, .42, stream)) * smoothstep(.10, .29, d) *
                        (1. - smoothstep(.77, 1., d));
        color = mix(color, vec3(.25, .21, .18), detailMask * fineMask * channel * .8);
        melt += channel * detailMask * fineMask * .95;
      }
      if (deposit.x > 0. && d < 4.9) {
        // Mineral fans, strings of secondary pits and a cooling network of
        // melt channels. Scale the grain with the basin instead of globe size.
        vec2 patch = vec2(dot(b, axis), dot(b, across)) / sin(site.w);
        vec3 rock = vec3(patch, 0.) + site.xyz * 19.;
        float granules = fbm(rock * 12.);
        float shards = noise(rock * 4. + granules);
        float spokes = fbm(vec3(normalize(patch + vec2(.00001)) * 26., d * .72 + granules * .55));
        float spray = smoothstep(.45, .73, spokes) * ejecta * scar * settled;
        color = mix(color, rim + vec3(.21 * granules), spray * (.7 + .2 * deposit.z));
        if (pixelsPerRadius > 6. && d > 1.1) {
          vec2 tile = patch * 4.;
          vec3 chip = hash3(vec3(floor(tile), site.z));
          float range = length(fract(tile) - (.30 + chip.xy * .4)) + .03 * (granules - .5);
          float pits = exp(-pow(abs(range - .15) / .046, 2.)) * smoothstep(.49, .78, chip.z);
          color += rim * pits * spray * smoothstep(6., 26., pixelsPerRadius) * 1.6;
        }
        float hot = uCraterHeat[i];
        float vein = 1. - smoothstep(.014, .06 + .10 * hot, abs(shards - .5));
        float pool = smoothstep(.88 - .68 * hot, 1.14 - .68 * hot, granules + .25 * vein);
        float lava = scar * later * hot * (basin * (.28 + .58 * pool) + vein * spray * .64);
        vec3 glowing = mix(vec3(.96, .19, .025), vec3(1., .87, .34), vein * hot);
        color = mix(color, glowing, lava);
        float frost = max(deposit.y, step(4.5, deposit.x)) * uWaterPhase.y;
        vec3 powder = mix(vec3(.83, .96, 1.), vec3(.67, .83, .91), granules);
        float cover = (1. - hot) * (.4 * ejecta + .55 * spray + .75 * basin * shards);
        color = mix(color, powder, clamp(frost * cover * scar * later, 0., .95));
        float vapor =
            weather.w * (.23 + .65 * granules) * (1. - smoothstep(.45, 3.9, d + .8 * shards));
        color = mix(color, powder, vapor * later);
      }
      craterGlow += melt * uCraterHeat[i] * scar;
    }
  }
  if (uBlastPower > 0.0 && uBlastAge >= 0.0) {
    float angle = acos(clamp(dot(b, normalize(uBlastPoint)), -1.0, 1.0));
    float source = uBlastScale, age = uBlastAge;
    float travel = source * (1.0 + 5.0 * sqrt(age + .001));
    if (uGiantImpact > .5 && uGiantImpact < 1.5)
      travel = giantWave(b, age);
    float front = exp(-pow((angle - travel) / max(.003, source * .18), 2.0));
    float envelope = exp(-age * .55) * smoothstep(0.0, .08, age);
    float material = uBlastMaterial;
    // The shock follows a great-circle distance, not a flat glowing hoop.
    float ground = exp(-pow(angle / max(.003, travel), 2.0)) * smoothstep(.38, .70, fbm(b * 90.0));
    vec3 dust = material > 1.5 && material < 2.5  ? vec3(.19, .14, .12)
                : material > .5 && material < 1.5 ? vec3(.72, .81, .85)
                                                  : vec3(.36, .28, .19);
    color = mix(color, dust, ground * envelope * .36);
    color += vec3(1.0, .78, .43) * front * exp(-age * 2.8) * .06;
    if (material > .5 && material < 1.5) {
      if (uGiantImpact < .5 && age < 4.5) {
        float opening = smoothstep(0., 1., age), collapse = smoothstep(1., 3.6, age);
        float cavityRadius = source * 2.8 * opening * (1. - collapse);
        float width = max(.001, source * .22);
        float waterMask = (1. - landMask) * min(1., uBlastPower);
        float cavity =
            (1. - smoothstep(0., max(.001, cavityRadius), angle)) * opening * (1. - collapse);
        color = mix(color, vec3(.035, .32, .49), cavity * waterMask * .85);
        float foam = exp(-pow((angle - cavityRadius) / width, 2.)) * opening * (1. - collapse);
        float upwelling = exp(-pow(angle / max(.001, source * .65), 2.)) * collapse *
                          (1. - smoothstep(3.4, 4.5, age));
        color = mix(color, vec3(.77, .94, .96), waterMask * (foam * .7 + upwelling * .75));
      }
      if (uGiantImpact > .5) {
        float spray = fbm(b * 21.), shore = angle + source * (spray - .5) * .55;
        float crest = exp(-pow((shore - travel) / max(.012, source * .28), 2.));
        color = mix(color, vec3(.80, .89, .91), crest * spray * envelope * (1. - landMask) * .72);
      } else {
        float wave =
            sin((angle - travel) * 240.0) * exp(-abs(angle - travel) / max(.006, source * .65));
        color += vec3(.22, .32, .35) * wave * exp(-age * .32) * .3;
        color = mix(color, vec3(.85, .91, .92), front * exp(-age * .45) * .5);
      }
    }
    if (material > 1.5 && material < 2.5 && uGiantImpact < .5 && age < 14. && angle < source * 6.) {
      // Upper haze clears first. A delayed pulse exposes a narrower, deeper deck.
      float radius = angle / source;
      float upper = smoothstep(0., 1.2, age) * (1. - smoothstep(5., 12., age));
      float deep = smoothstep(1.2, 3.8, age) * (1. - smoothstep(6., 14., age));
      float haze = upper * (1. - smoothstep(0., 5. * upper + .01, radius));
      float deck = deep * (1. - smoothstep(0., 2.8 * deep + .01, radius));
      float bands = fbm(weatherCoordinate(b) * 65. + vec3(0., 0., age * .12));
      color = mix(color, color * vec3(1.13, .93, .81), haze);
      color = mix(color, mix(color, vec3(.70, .43, .28), .72) + vec3(.18 * (bands - .5)),
                  deck * min(1., uBlastPower));
    }
    float flash = exp(-pow(angle / max(.01, source * 2.5), 2.0)) * exp(-age * 9.0);
    if (uGiantImpact > .5) {
      float advance = 1. - exp(-age * 2.5);
      vec3 axis = normalize(uBlastPoint + uBlastTangent * (source * uObliquity * advance * .65));
      float distance = acos(clamp(dot(b, axis), -1., 1.)) / source;
      float rim = .88 * sqrt(advance);
      float contactBand = exp(-pow((distance - rim) / (.12 + .19 * advance), 2.));
      float pools = .42 + .85 * noise(b * 49.);
      flash = contactBand * pools * smoothstep(0., .09, age) * exp(-age * 1.4);
      if (uImpactorShape.z > 0.)
        flash *= smoothstep(.45, 1.3, age);
    }
    color += vec3(1.8, 1.25, .6) * flash * uBlastPower;
  }
#endif
  // Illustrative coastal shallows, using the same geographic mask as the land.
  // Keep flood/ice/steam and impact materials authoritative over this finish.
  if (uType == 1. && uEarthReady > .5 && uLabWater < .0001 && uLabIce < .01 && localAir.y < .01 &&
      localAir.x < .01 && (uBlastPower <= 0. || uBlastAge < 0.)) {
    vec2 coastStep = vec2(.0025, .0035);
    vec3 east = texture2D(uEarth, uv + vec2(coastStep.x, 0.)).rgb;
    vec3 west = texture2D(uEarth, uv - vec2(coastStep.x, 0.)).rgb;
    vec3 north = texture2D(uEarth, vec2(uv.x, clamp(uv.y + coastStep.y, 0., 1.))).rgb;
    vec3 south = texture2D(uEarth, vec2(uv.x, clamp(uv.y - coastStep.y, 0., 1.))).rgb;
    vec4 shelf = smoothstep(
        vec4(-.075), vec4(.045),
        1.18 * vec4(east.g, west.g, north.g, south.g) - vec4(east.b, west.b, north.b, south.b));
    float coast = dot(shelf, vec4(.25));
    float openWater = (1. - landMask) * (1. - smoothstep(.12, .32, color.r)) *
                      smoothstep(.06, .18, color.b - color.r);
    float tropical = 1. - smoothstep(.76, 1.26, abs(latitude));
    float banks = fbm(b * 74.);
    float shoals = (smoothstep(.0, .7, coast) + .25 * smoothstep(.57, .74, banks) * tropical) *
                   (.52 + .56 * banks);
    color += vec3(.013, .235, .192) * shoals * openWater * tropical;
    specular *= .75 + .48 * banks + .26 * fine * noise(b * 310.);
    float ripples = noise(b * 180. + vec3(uWeatherTime * .04, 0., 0.)) - .5;
    color +=
        vec3(.008, .018, .024) * ripples * openWater * (1. - smoothstep(.002, .008, uPixelSize));
  }
  float daylight = max(0.0, dot(world, uLight));
  // User preference: fully visible worlds, without a solar terminator or cast shadows.
  // Preserve material detail; autonomous visual polish must not restore dark sides.
  color = color * bump + vec3(specular) * uHasSun;

  float night = mix(1., 1. - smoothstep(-.15, .18, dot(world, uLight)), uHasSun);
  float settlements = smoothstep(.50, .70, fbm(b * 17.)) * smoothstep(.76, .94, noise(b * 230.));
  float cityLand = (uType == 3.0 || uType == 4.0 || uType == 6.0 || uType == 7.0 || uType == 8.0)
                       ? 1.
                       : landMask;
  color += vec3(1., .67, .28) * settlements * uCities * night * cityLand * citySurvival * 2.8;
  float haze = localAir.x * (.65 + .25 * fbm(b * 9.));
  // Keep suspended dust above water from replacing the ocean with rock color.
  vec3 dustySurface = mix(vec3(.24, .43, .57), vec3(.43, .35, .25), landMask);
  color = mix(color, dustySurface, haze * .72);
#ifndef ORBITA_EXPLORATION
  for (int i = 0; i < 4; i++) {
    vec4 scar = uFractureSites[i];
    if (scar.w <= 0.)
      continue;
    float distance = acos(clamp(dot(b, scar.xyz), -1., 1.));
    float meltArea =
        (1. - smoothstep(scar.w * .55, scar.w * 1.25, distance + (noise(b * 29.) - .5) * .055));
    // The melt spreads from contact; old saves keep only the cooled material.
    float live = uGiantImpact > .5 && uGiantImpact < 1.5 && uBlastPower > 0. &&
                         dot(scar.xyz, normalize(uBlastPoint)) > .9999
                     ? 1.
                     : 0.;
    float arrival = mix(1., smoothstep(0., .8, uBlastAge - distance * 1.4), live);
    meltArea *= arrival;
    color = mix(color, exposedImpactMaterial(b, uFractureHeat[i], scar),
                meltArea * (.25 + .75 * uFractureHeat[i]) * landMask);
    vec3 tangent =
        normalize(cross(scar.xyz, abs(scar.z) < .9 ? vec3(0., 0., 1.) : vec3(0., 1., 0.)));
    float angle = atan(dot(b, tangent), dot(b, cross(scar.xyz, tangent)));
    float vein = abs(sin(angle * 11. + sin(distance * 27.) * .25 + noise(b * 31.) * .65));
    float cracks = (1. - smoothstep(.015, .05, vein)) * smoothstep(scar.w * .7, scar.w, distance) *
                   (1. - smoothstep(scar.w, scar.w * 2.3, distance));
    color = mix(color, vec3(1., .55, .15), cracks * uFractureHeat[i] * .9 * arrival);
  }
  // Thermal material replaces the surface gradually; it is not a red tint.
  // All directions emit equally. Cooling exposes solid islands and then seams.
  if (uResurfaced > 0.) {
    float melt = uMelt * thermalSpread;
    // Advect the hot material across a fixed, fractured mineral crust.
    // As the melt fraction falls, plate interiors solidify before their seams.
    float drift = uWeatherTime * .043 * melt;
    vec3 province = stonePoint * 6.1;
    vec3 folds = vec3(fbm(province + 7.), fbm(province + 24.), fbm(province + 47.)) - .5;
    vec3 warped = province + folds * 1.6;
    vec3 flow = warped * 1.55 + vec3(sin(drift), cos(drift * .7), sin(drift * .4)) * .32 * melt;
    float cells = fbm(flow);
    float grain = fbm(stonePoint * 93.);
    float edge1 = abs(noise(warped * 1.67) - .50);
    float edge2 = abs(noise(warped * 4.1 + (grain - .5) * .36) - .50);
    float seams = min(edge1, edge2 * 2.3 + .014);
    float veins = 1. - smoothstep(.006, .012 + .066 * melt, seams);
    float pools = smoothstep(.87 - melt * .79, 1.04 - melt * .76, cells + .09 * (grain - .5));
    float residual = clamp(uLabHeat * 3.4, 0., 1.);
    float liquid = clamp(pools + veins * (.74 + .26 * grain) * residual, 0., 1.);
    vec3 basalt = mix(vec3(.31, .32, .36), vec3(.62, .51, .42), smoothstep(.17, .84, cells));
    basalt += vec3(.13, .11, .09) * (grain - .5 + veins * .56);
    float heat = smoothstep(.20, .82, cells + grain * .18 + veins * .12);
    vec3 lava = mix(vec3(.86, .105, .012), vec3(1., .69, .16), heat * (.60 + .40 * melt));
    lava = mix(lava, vec3(1., .94, .56), veins * melt * .87);
    vec3 surface = mix(basalt, lava, liquid);
    // New impacts in the settling disk arrive in its own orbital plane.
    if (uReturnPlane.w > 0.) {
      float belt = abs(dot(b, uReturnPlane.xyz) + .21 * (cells - .5));
      float rain = (1. - smoothstep(.03, .34, belt)) * uReturnPlane.w;
      vec3 stream = rotateZ(b, drift * .42);
      float droplets = smoothstep(.54, .76, fbm(stream * 45. + folds * 2.));
      surface = mix(surface, vec3(1., .90, .52), rain * (.22 + .77 * droplets));
    }
    float renewal = uResurfaced * thermalSpread;
    // After solidification water may flood the new basaltic crust again.
    renewal *= mix(landMask * (1. - freeze), 1., smoothstep(.01, .15, melt));
    renewal *=
        1. - (1. - smoothstep(.0, .55, melt)) * (.24 + .72 * scarExposure + .04 * uBiosphere);
    if (uWaterPhase.z > .01)
      surface = mix(surface, vec3(.99, .79, .59),
                    uWaterPhase.z * (.07 + .14 * smoothstep(.50, .74, fbm(b * 18.))));
    if (uLunarTemp > 0.) {
      vec3 crust = mix(vec3(.48, .43, .38), color, .55);
      float field = fbm(stonePoint * 8.);
      float seam = abs(noise(stonePoint * 14. + field) - .5);
      vec3 ember =
          mix(vec3(.68, .045, .012), vec3(1., .42, .055), smoothstep(1250., 1750., uLunarTemp));
      ember = mix(ember, vec3(1., .94, .67), smoothstep(1750., 2160., uLunarTemp));
      float warmth = smoothstep(750., 2200., uLunarTemp);
      float cracks = 1. - smoothstep(.002, .006 + .075 * warmth, seam);
      float lakes = smoothstep(.78 - .29 * warmth, .83 - .29 * warmth, field);
      surface = mix(crust, ember, warmth * max(cracks, lakes));
    }
    color = mix(color, surface, renewal);
  }
#endif
  color += vec3(1.0, .22, .025) *
           (uLabHeat * .16 * thermalSpread * (1. - uResurfaced) + craterGlow * .8 * (1. - uMelt));
#ifndef ORBITA_OVERVIEW
  if (uFragmentHeat > 0.) {
    vec3 flow = stonePoint * 21.;
    float crust = fbm(flow);
    float veins = 1. - smoothstep(.008, .036, abs(noise(flow * 1.8 + (crust - .5) * 2.) - .5));
    float pools = smoothstep(.53, .72, crust) * uFragmentHeat;
    // Hot fragments carry a broken mineral crust with narrow incandescent
    // seams; mixing preserves color instead of clipping whole patches to white.
    vec3 mineral = mix(vec3(.35, .38, .40), vec3(.67, .59, .48), smoothstep(.23, .8, crust));
    mineral += (noise(flow * 6.) - .5) * .055;
    color = mix(color, mineral, uFragmentHeat * .66);
    vec3 molten = mix(vec3(1., .24, .025), vec3(1., .76, .26), veins * .65);
    color = mix(color, molten, clamp((veins * .83 + pools * .60) * uFragmentHeat, 0., .94));
  }
  if (uTideStress.x > 0. && landMask > 0. && uType != 3. && uType != 4. && uType != 7. &&
      uType != 8.) {
    float strain = sqrt(uTideStress.x);
    vec3 crust = stonePoint * 7.;
    float province = noise(crust * .56);
    float fault = abs(noise(crust) + .19 * noise(crust * 2.8) - .58);
    float seam = 1. - smoothstep(.006, .014 + .032 * strain, fault);
    float broken = landMask * seam * smoothstep(.68 - .46 * strain, .76 - .46 * strain, province);
    color += vec3(.27, .17, .09) * broken * strain;
    // Ice-shell fractures can open without exposing silicate lava.
    if (uType != 12. && uType != 13. && uType != 14. && uType != 15.) {
      float heat = sqrt(uTideStress.z);
      float vents = smoothstep(.77 - .40 * heat, .84 - .40 * heat, province);
      float flow = 1. - smoothstep(.010, .025 + .085 * heat, fault);
      float pools = smoothstep(.68, .86, noise(crust * 1.6)) * smoothstep(.35, .85, heat);
      float molten = landMask * (1. - freeze) * vents * max(flow, pools) * heat;
      vec3 lava = mix(vec3(.96, .21, .035), vec3(1., .76, .25), seam * heat);
      color = mix(color, lava, molten);
      color += vec3(.22, .045, .008) * molten;
    }
  }
#endif
  if (uType == 1.) {
    float response;
    vec3 density = earthCloudDensity(b, response);
#ifndef ORBITA_OVERVIEW
    if (uVolumeQuality > .75 && uPixelSize < .0022 && uEarthCloudsReady > .5) {
      float compression, clearing;
      vec3 displacement = shockCloudCoordinate(b, compression, clearing) - b;
      density.r =
          earthCloudAtlas(weatherCoordinate(normalize(earthCloudShell(q, 2.) + displacement))).r;
      density.g =
          earthCloudAtlas(weatherCoordinate(normalize(earthCloudShell(q, 7.) + displacement))).g;
      density.b =
          earthCloudAtlas(weatherCoordinate(normalize(earthCloudShell(q, 11.) + displacement))).b;
    }
    // Break up the translucent edges of the atlas at close range.
    // Modulate optical depth only where clouds already exist.
    if (fine > 0. && response > .01) {
      float compression, clearing;
      vec3 weather = weatherCoordinate(shockCloudCoordinate(b, compression, clearing));
      float tuft = fbm(weather * 256.) - .5;
      density *= 1. + fine * tuft * vec3(.54, .88, .31);
    }
#endif
    // Thin out diffuse haze between banks, retaining translucent edges and
    // enough transmission to distinguish a global ocean under convection.
    float depth = dot(density, vec3(1.2, 3.5, .45));
    float opacity = mix(.09, 1., smoothstep(.105, .54, depth));
    response *= opacity * (1. - .24 * smoothstep(.82, 1., uLabWater)) *
                (1. - .77 * uWaterPhase.z * thermalSpread);
    response *= 1. - .97 * clamp(cloudGap, 0., 1.);
    color = earthCloudCompose(color, density, response);
  }
#ifndef ORBITA_EXPLORATION
  // The pressure pulse runs along a great circle, ahead of the much
  // slower melt. A ragged band of condensed vapor follows the pulse.
  if (uGiantImpact > .5 && uGiantImpact < 1.5 && uBlastAge > 0. && uBlastAge < 5.8) {
    float angle = acos(clamp(dot(b, uBlastPoint), -1., 1.));
    float travel = giantWave(b, uBlastAge);
    float grain = noise(stonePoint * 29.);
    float ahead = angle - travel + .023 * (grain - .5);
    float width = max(1.4 * uPixelSize, .009 + .018 * uBlastScale + .006 * uBlastAge);
    float impulse = exp(-abs(ahead) / width);
    float wake = exp(-abs(ahead + width * 2.) / (width * 3.8)) * smoothstep(.22, .78, grain);
    float amp = smoothstep(0., .13, uBlastAge) * (1. - smoothstep(2.7, 3.22, travel)) *
                exp(-uBlastAge * .46);
    amp *= smoothstep(.05, .34, uBlastScale) * min(1., uBlastPower);
    color += amp * (vec3(1., .68, .37) * impulse * (.45 + .54 * grain) +
                    vec3(.40, .72, 1.) * uAir * wake * .70);
  }
#endif
  // Additive limb scattering preserves every hemisphere's material brightness.
  vec3 airGlow = atmosphereColor() * uAir;
  color += airGlow * (.17 * pow(1. - n.z, 4.) + .12 * exp(-n.z * 12.));
  color += mix(airGlow, vec3(1.) * uAir, .35) * .054 * pow(1. - n.z, 1.7);
  if (uType == 1.0) {
    float fresnel = pow(1.0 - n.z, 3.0);
    color += vec3(.08, .27, .65) * fresnel * (.15 + daylight) * uHasSun;
  }
  float coverage = smoothstep(-uPixelSize, uPixelSize, edge);
  return vec4(clamp(color, 0.0, 1.0), coverage);
}
`;

export { surfaceFinishShader };
