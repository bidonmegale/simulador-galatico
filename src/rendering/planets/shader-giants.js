// Clouds in planet-fixed coordinates. The shared shock front displaces the
// moving air, while the centers of the large vortices stay on their parallels.
export const giantWeatherShader = `
vec2 spinCloud(vec2 p, float angle) {
  float c = cos(angle), s = sin(angle);
  return mat2(c, s, -s, c) * p;
}

// Backtrace several small counter-rotating eddies. Rotate in units of each
// oval's axes, otherwise a long ellipse pulls a whole belt into a single wave.
vec2 jovianWake(vec2 distance, vec2 axes, float strength) {
  vec2 local = distance / axes;
  float turn = strength * exp(-dot(local, local));
  return (spinCloud(local, turn) - local) * axes;
}

vec2 jovianJets(vec2 storm, vec2 wind) {
  vec2 oval = storm / vec2(.32, .163);
  wind.y -= storm.y * 1.08 * exp(-dot(oval, oval) * .67);
  // The wake is confined to a small patch and fades before the longitude seam.
  if (abs(storm.y) < .39 && abs(storm.x - .58) < .81) {
    float curl = .34 * sin(uWeatherTime * .39);
    wind += jovianWake(storm - vec2(.366, .023), vec2(.127, .073), 4.4 + curl);
    wind += jovianWake(storm - vec2(.54, -.035), vec2(.104, .067), -3.76 + curl);
    wind += jovianWake(storm - vec2(.673, .042), vec2(.091, .064), 3.17 - curl);
    wind += jovianWake(storm - vec2(.85, .006), vec2(.173, .061), -2.80 - curl);
  }
  return wind;
}

vec3 redSpot(vec3 deck, vec2 storm, float turbulence, float resolved) {
  vec2 oval = storm / vec2(.25, .105);
  float radius = length(oval);
  if (radius > 1.74) return deck;
  // Two rotating layers spiral around the same fixed center. Their phase
  // difference is bounded even after long sessions with the camera locked.
  float phase = uWeatherTime * .28;
  vec2 spiral = spinCloud(oval, radius * 3.76 - phase);
  float folds = fbm(vec3(spiral * 5.5, 3.4));
  float curl = fbm(vec3(spiral * 13. + 2.5 * folds, .5));
  float threads = .5 + .5 * sin(radius * 57. + folds * 10. + curl * 4.);
  float pigment = smoothstep(.21, .78, .52 * folds + .48 * curl);
  vec3 vortex = mix(vec3(.72, .315, .20), vec3(.97, .608, .414), pigment);
  vortex += vec3(.08, .058, .042) * threads * resolved;
  float wall = radius + .115 * (folds - .5);
  float lip = smoothstep(.69, 1.07, wall);
  vortex = mix(vortex, vec3(.99, .805, .605), lip * .66);
  float collar = 1. - smoothstep(.045, .38, abs(wall - 1.18 + .21 * (turbulence - .5)));
  vec3 foam = mix(vec3(.94, .84, .68), vec3(1., .98, .91), curl + .17 * threads);
  deck = mix(deck, max(deck, foam), collar * (.46 + .39 * folds));
  return mix(deck, vortex, 1. - smoothstep(.89, 1.13, wall));
}

vec3 jovianBelts(vec2 wind, float jet, float turbulence, float lace) {
  float latitude = abs(jet);
  float north = smoothstep(-.1, .1, jet);
  // Broad warm belts, separated by high, pale cloud decks. Their edges
  // split and rejoin where the jets lift the colder blue-white plumes.
  float belts = exp(-pow(abs(latitude - .18 - .025 * north) / .078, 2.));
  belts += exp(-pow(abs(latitude - .40) / .053, 2.)) * .82;
  belts += exp(-pow(abs(latitude - .61) / .042, 2.)) * .62;
  belts += exp(-pow(abs(latitude - .78) / .040, 2.)) * .42;
  float belt = clamp(belts + (turbulence - .5) * .57, 0., 1.);
  vec3 ochre = mix(vec3(.58, .378, .255), vec3(.79, .58, .435), turbulence);
  vec3 cream = mix(vec3(.84, .79, .70), vec3(.96, .925, .85), turbulence);
  vec3 color = mix(cream, ochre, belt);
  float polar = smoothstep(.59, 1.38, latitude);
  vec3 haze = vec3(.69, .707, .713) + vec3(.13, .115, .107) * (turbulence - .5);
  color = mix(color, haze, polar * .75);
  float boundary = exp(-pow(abs(belt - .46) / .19, 2.));
  float crest = smoothstep(.39, .69, turbulence + .16 * lace);
  color = mix(color, vec3(1., .947, .85), boundary * crest * .52);
  float arch = sin(wind.x * 14. + wind.y * 18. + 3.2 * turbulence);
  float festoon = exp(-pow(abs(latitude - .128 - .044 * arch) / .038, 2.));
  color = mix(color, vec3(.75, .84, .92), festoon * (.38 + .30 * crest));
  float ovals = pow(max(0., cos(wind.x * 11. + sin(wind.x * 3.) * .8 + wind.y * 5.)), 18.) *
                exp(-pow(abs(wind.y - .32) / .045, 2.));
  return mix(color, vec3(.99, .97, .90), ovals * .82);
}

vec3 saturnBelts(float jet, float turbulence, float lace) {
  float latitude = abs(jet);
  float bands = sin(jet * 42. + .78 * sin(jet * 14.));
  vec3 color = mix(vec3(.70, .59, .41), vec3(.96, .88, .69), .55 + .23 * bands);
  color += vec3(.072, .058, .046) * (turbulence - .5);
  color += vec3(.034, .031, .027) * lace;
  float equator = 1. - smoothstep(.08, .25, latitude);
  color += vec3(.067, .077, .111) * equator;
  float amber = smoothstep(.24, .39, latitude) * (1. - smoothstep(.45, .70, latitude));
  color += vec3(.081, .032, .008) * amber;
  float polar = smoothstep(.71, 1.40, latitude);
  vec3 cap = vec3(.69, .755, .795) + .084 * bands + .06 * (turbulence - .5);
  color = mix(color, cap, polar * .83);
  float collar = 1. - smoothstep(.008, .044, abs(latitude - .785));
  return color + vec3(.068, .092, .126) * collar;
}

vec3 giantWeather(vec3 body, float longitude, float latitude, float facing) {
  float compression, clearing;
  vec3 weather = weatherCoordinate(shockCloudCoordinate(body, compression, clearing));
  vec2 wind = vec2(atan(weather.y, weather.x), asin(clamp(weather.z, -1., 1.)));
  vec2 storm = vec2(atan(sin(longitude + 1.), cos(longitude + 1.)), latitude + .37);
  if (uType == 3.) wind = jovianJets(storm, wind);
  float shear = wind.x + sin(wind.y * 13.) * .23 + .035 * sin(uWeatherTime * .22 + wind.y * 24.);
  vec3 flow = vec3(cos(shear) * cos(wind.y), sin(shear) * cos(wind.y), sin(wind.y));
  vec3 curl = vec3(fbm(flow * 13.), fbm(flow * 13. + vec3(4., 2., 7.)),
                   fbm(flow * 13. + vec3(7., 3., 1.))) - .5;
  float turbulence = fbm(flow * 28. + curl * 3. + vec3(0., 0., uWeatherTime * .025));
  float wobble = .011 * sin(wind.x * 9. + wind.y * 17.) + .065 * (fbm(flow * 12. + curl) - .5);
  float jet = wind.y + wobble * cos(wind.y) * cos(wind.y);
  // Filter the finest strands both at map scale and on the foreshortened limb.
  float footprint = uPixelSize / max(.16, facing);
  float resolved = 1. - smoothstep(.005, .022, footprint);
  float filaments = sin(jet * 135. + turbulence * 8.) * .025 * resolved;
  if (uType == 4.) {
    float lace = sin(jet * 180. + turbulence * 9.) * resolved;
    return saturnBelts(jet, turbulence, lace) + filaments * .5;
  }
  float lace = sin(jet * 220. + fbm(flow * 55. + curl * 5.) * 10. + uWeatherTime * .12) * resolved;
  vec3 color = jovianBelts(wind, jet, turbulence, lace) + filaments * .65;
  color += vec3(.035, .029, .022) * lace;
  return redSpot(color, storm, turbulence, resolved);
}
`;
