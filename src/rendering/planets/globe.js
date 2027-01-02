import { degreesToRadians } from '../../core/physics/units.js';
import { getLab, getPlanetAssets } from '../../infrastructure/browser/services.js';
import { visualNow, craterHeat, projectileMix } from './meteors.js';
import { mergingFrame, approachTide, impactStrain } from './tides.js';
import { diskPlayback } from './disk-playback.js';
import { viewMatrix, worldToSurface } from './coordinates.js';
import { dot3, unit3, impactBasis, cross3, randomImpact } from './vectors.js';
import { contactBounds, contactView } from './contact.js';
import { profile, surfaceAliases } from './profiles.js';
import { surfaceFlood, civilizationAppearance, surfaceClimate } from './climate.js';
import { ease01, impactAge, IMPACT_LEAD } from './timing.js';
import { giantSolidEjecta, ejectaSlabs, ejectaGravity } from './ejecta.js';
import { PLATE_TILE } from './impacts.js';
import { beginImpactSurface, bindImpactSurface } from './impact-target.js';
import { requestDetail, useGlobeProgram } from './webgl.js';
import { drawStellarSurface } from './stellar-canvas.js';

// WebGL conta as linhas a partir de baixo. Em Canvas, a origem fica no topo.
// Na margem transparente da estrela, amostre até o centro do último texel
// para não misturar o quadro anterior ou a estrela vizinha no atlas.
// O recorte vale só para a textura, sem limitar as estruturas orbitais.
export function copyGlobe(target, canvas, left, bottom, size, x, y, side, body, options) {
  const inset = body.kind === 'star' && !(options.zoom > 1) ? 0.5 : 0;
  const span = size - 2 * inset;
  const width = (side * span) / size;
  target.drawImage(
    canvas,
    left + inset,
    canvas.height - bottom - size + inset,
    span,
    span,
    x - width / 2,
    y - width / 2,
    width,
    width,
  );
}

export function globeExtent(surfaceProfile) {
  return (
    surfaceProfile.extent ||
    (surfaceProfile.type === 4 || surfaceProfile.type === 7
      ? 2.55
      : surfaceProfile.type === 9
        ? 1.6
        : 1.12)
  );
}

export function globeResolution(side, options) {
  const pixelRatio = Math.min(options.pixelRatio ?? window.devicePixelRatio ?? 1, 2);
  return Math.max(32, 2 ** Math.ceil(Math.log2(side * pixelRatio)));
}

/** @param {import('../../types/rendering').RendererOptions} options */
function renderGlobe(renderer, target, body, x, y, radius, options, tile = null) {
  if (radius <= 0 || (radius < 2 && renderer.available)) return false;
  const started = visualNow();
  const effects = renderer.sceneImpacts(body, options);
  const activeEffects = effects.length > 0;
  const now = options.now ?? started;
  const active = effects.at(-1);
  const frame = renderer.reducedMotion
    ? null
    : mergingFrame(active, body, now, renderer.tideSettings);
  const clip = renderer.diskClips?.get(body.id);
  if (clip && !options.comparison && !options.lunarSequence) {
    const scene = diskPlayback(body, clip, options.time, now);
    if (!scene.done) {
      body = { ...body, impact_disk: scene.disk };
      options = { ...options, debrisTime: scene.clock, lunarSequence: scene };
    }
  }
  const hostRadius = radius;
  const scale = radius * (options.zoom || 1);
  const spinTime = options.rotationTime ?? renderer.rotationTime(body, options.time || 0);
  const frameScale = frame ? frame.radius / body.radius : 1;
  let contact;
  let project;
  if (frame) {
    const matrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
    // Leve os três eixos à superfície uma vez para projetar também os
    // fragmentos sem repetir a rotação completa para cada um.
    const axes = [0, 3, 6].map((i) => worldToSurface(body, matrix.slice(i, i + 3), spinTime));
    project = (point) => axes.map((axis) => dot3(axis, point));
    contact = contactView(frame, project(active.point), project(active.tangent));
    // Disk packets use the final host radius. Convert their projections
    // back to the instantaneous frame used by the two colliding bodies.
    const center = options.center || [0, 0];
    options = {
      ...options,
      contactVisible: (q) =>
        contact.visible([
          (q[0] - center[0]) / frameScale + center[0],
          (q[1] - center[1]) / frameScale + center[1],
          q[2] / frameScale,
        ]),
    };
  }
  const cloud =
    body.impact_disk?.length || effects.some((effect) => effect.armPaths?.length)
      ? renderer.impactCloud(body, options, effects, scale, frameScale)
      : undefined;
  if (!renderer.available) {
    if (body.name === 'Terra' && renderer.earthPixels) {
      renderer.drawDebris(target, body, x, y, radius, options, false, cloud);
      renderer.drawEarthCanvas(target, body, x, y, radius, options);
      renderer.drawDebris(target, body, x, y, radius, options, true, cloud);
      renderer.drawOrbitalMirrors(target, body, x, y, radius, options);
      renderer.drawOrbitalSunshade(target, body, x, y, radius, options);
      return true;
    }
    if (
      !body.environment?.stellar_effects &&
      !body.impact_origin?.birth_a &&
      !cloud &&
      !body.impact_streams?.length &&
      !body.lunar_contacts?.length &&
      !(body.environment?.sunshade_percent > 0) &&
      !(body.environment?.mirror_gain_percent > 0)
    )
      return false;
    renderer.drawDebris(target, body, x, y, radius, options, false, cloud);
    const cx = x - (options.center?.[0] || 0) * scale;
    const cy = y + (options.center?.[1] || 0) * scale;
    if (body.impact_origin?.birth_a) {
      const spinTime = options.rotationTime ?? renderer.rotationTime(body, options.time || 0);
      renderer.drawLunarMineral(
        target,
        body.id,
        cx,
        cy,
        scale,
        body.environment?.temperature_k || 0,
        (spinTime / profile(body).period) * 2 * Math.PI,
      );
    } else if (body.environment?.stellar_effects && scale >= 2) {
      drawStellarSurface(renderer, target, body, cx, cy, scale, options, spinTime);
    } else {
      target.fillStyle = body.color;
      target.beginPath();
      target.arc(cx, cy, scale, 0, Math.PI * 2);
      target.fill();
    }
    renderer.drawDebris(target, body, x, y, radius, options, true, cloud);
    renderer.drawOrbitalMirrors(target, body, x, y, radius, options);
    renderer.drawOrbitalSunshade(target, body, x, y, radius, options);
    return true;
  }
  renderer.drawDebris(target, body, x, y, radius, options, false, cloud);
  // A close shot of accreting moons can place the parent several screens
  // away. Keep its debris passes but avoid shading an invisible large globe.
  if (options.viewport && !activeEffects && !options.center) {
    const reach = scale * (profile(body).extent || 2.6);
    if (
      x + reach < 0 ||
      y + reach < 0 ||
      x - reach > options.viewport[0] ||
      y - reach > options.viewport[1]
    ) {
      renderer.drawDebris(target, body, x, y, radius, options, true, cloud);
      return true;
    }
  }
  const merging = frame?.shape;
  if (frame) radius *= frame.radius / body.radius;
  const gl = renderer.gl;
  const surfaceProfile = profile(body);
  const age = active ? impactAge(active, now) : -IMPACT_LEAD;
  const showVapor =
    active?.giant && !active.grazing && !renderer.reducedMotion && options.giantVapor !== false;
  const material = active ? renderer.impactMaterial(body, active.point, active.event) : 'rock';
  const slabs =
    showVapor && age > 0 && age < 10 && giantSolidEjecta(active, material)
      ? ejectaSlabs(active, age, material, cloud?.plates)
      : null;
  const tide = frame
    ? null
    : (options.tide ?? approachTide(body, options.approachBodies, renderer.tideSettings));
  const blastExtent = effects.reduce(
    (extent, effect) => (effect.grazing ? extent : Math.max(extent, 1.65, 1 + effect.scale * 14)),
    1.12,
  );
  let extent = Math.max(
    options.viewportExtent || 0,
    globeExtent(surfaceProfile),
    blastExtent,
    merging ? Math.hypot(merging[0], merging[1]) + Math.max(merging[2], merging[3]) : 0,
    tide ? 1.12 + tide.stretch + 0.1 * tide.stress : 0,
  );
  // A close-up can put most of the sprite off screen. Spend the framebuffer
  // on the visible crop, without changing any material or particle coordinates.
  let drawX = x;
  let drawY = y;
  let viewOffset = options.center || [0, 0];
  let crop = null;
  if (active?.giant && options.viewport) {
    const [w, h] = options.viewport;
    const unit = radius * Math.max(1, options.zoom || 1);
    // No primeiro contato a pluma ainda é pequena. Concentre a resolução
    // nos dois corpos, inclusive quando a GPU já reduziu o tamanho do quadro.
    const bounds =
      frame && !options.center
        ? contactBounds(frame, contact, active, age, globeExtent(surfaceProfile), slabs, project)
        : null;
    const left = Math.max(0, x + unit * (bounds?.left ?? -extent));
    const right = Math.min(w, x + unit * (bounds?.right ?? extent));
    const top = Math.max(0, y - unit * (bounds?.top ?? extent));
    const bottom = Math.min(h, y - unit * (bounds?.bottom ?? -extent));
    if (right <= left || bottom <= top) {
      renderer.drawDebris(target, body, x, y, hostRadius, options, true, cloud);
      return true;
    }
    drawX = (left + right) * 0.5;
    drawY = (top + bottom) * 0.5;
    viewOffset = [viewOffset[0] + (drawX - x) / unit, viewOffset[1] + (y - drawY) / unit];
    crop = [right - left, bottom - top];
    extent = Math.max(...crop) / (2 * radius);
  }
  const side = radius * 2 * extent;
  const pixelRatio = Math.min(options.pixelRatio ?? window.devicePixelRatio ?? 1, 2);
  const requested = crop
    ? Math.ceil((side * pixelRatio) / 32) * 32
    : globeResolution(side, options);
  const adaptiveResolution = Math.min(
    activeEffects || tide || options.encounter ? renderer.encounterResolution : Infinity,
    renderer.playbackRotation ? [640, 384, 256][renderer.qualityLevel] : Infinity,
    (options.cinematic || activeEffects ? [1536, 1024, 768] : [1024, 640, 384])[
      renderer.qualityLevel
    ],
    Math.max(32, requested),
  );
  // A pluma amplia o recorte e divide a resolução com a superfície em fusão.
  // Preserve um pixel por pixel CSS até o teto de cinema em qualidade baixa.
  const resolution = active?.giant
    ? Math.max(adaptiveResolution, Math.min(768, requested, Math.ceil(side / 32) * 32))
    : adaptiveResolution;
  // Reuse the allocated drawing buffer across large and small bodies. Resizing it
  // for every moon repeatedly reallocates GPU storage in the same scene.
  if (renderer.canvas.width < resolution) {
    renderer.canvas.width = renderer.canvas.height = resolution;
  }
  gl.viewport(tile?.left || 0, tile?.bottom || 0, resolution, resolution);
  // The fullscreen quad replaces every pixel in the viewport. Only a
  // scissored impact leaves parts of the source rectangle untouched.
  if (crop) {
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
  const lab = getLab();
  const history = lab?.impactSites?.(body) || body.environment?.craters || [];
  const pixelSize = (2 * extent) / (resolution * Math.max(1, options.zoom || 1));
  const minorOrStar = surfaceProfile.type === 9 || surfaceProfile.type >= 17;
  const uniforms = useGlobeProgram(
    renderer,
    minorOrStar ? renderer.overviewProgram : renderer.explorationProgram,
  );
  const squeeze = options.fragmentStrain && !renderer.reducedMotion;
  const shapeAxis = squeeze
    ? worldToSurface(body, options.fragmentAxis, spinTime)
    : active?.point || [1, 0, 0];
  const power = active
    ? active.power *
      (renderer.reducedMotion ? 0.25 * ease01(age / 0.6) * (1 - ease01((age - 12) / 6)) : 1)
    : 0;

  // A silhueta do alvo e a profundidade do vapor precisam coincidir mesmo
  // durante o achatamento do contato, a rotação e o recorte de cinema.
  function setSharedUniforms(uniforms) {
    gl.uniform1f(uniforms.uVolumeQuality, [1, 0.5, 0][renderer.qualityLevel]);
    gl.uniform1f(uniforms.uPixelSize, pixelSize);
    gl.uniform1f(uniforms.uZoom, options.zoom || 1);
    gl.uniform2fv(uniforms.uViewOffset, new Float32Array(viewOffset));
    gl.uniform1f(uniforms.uExtent, extent);
    gl.uniform1f(uniforms.uTilt, degreesToRadians(surfaceProfile.tilt));
    gl.uniform1f(
      uniforms.uRotation,
      ((spinTime / surfaceProfile.period) * 2 * Math.PI) % (2 * Math.PI),
    );
    gl.uniform4fv(uniforms.uImpactorShape, merging || [0, 0, 0, 0]);
    gl.uniform4fv(
      uniforms.uTide,
      new Float32Array([...(tide?.axis || [0, 0, 0]), tide?.stretch || 0]),
    );
    gl.uniform4fv(
      uniforms.uImpactShape,
      new Float32Array([
        ...shapeAxis,
        squeeze
          ? 0.18 * options.fragmentStrain
          : (frame?.strain ?? impactStrain(active, age, renderer.reducedMotion)),
      ]),
    );
    // 0: local impact; 1: moving giant material; 2: giant with reduced motion.
    gl.uniform1f(
      uniforms.uGiantImpact,
      active?.giant && !active.grazing ? (renderer.reducedMotion ? 2 : 1) : 0,
    );
    gl.uniform3fv(uniforms.uBlastPoint, new Float32Array(active?.point || [1, 0, 0]));
    gl.uniform1f(uniforms.uObliquity, active?.obliquity ?? (active?.giant ? 1 : 0));
    gl.uniform3fv(
      uniforms.uBlastTangent,
      new Float32Array(active?.tangent || impactBasis(active?.point || [1, 0, 0]).tangent),
    );
    gl.uniform1f(uniforms.uBlastAge, renderer.reducedMotion && age >= 0 ? 3 : age);
    gl.uniform1f(uniforms.uBlastPower, active?.grazing ? 0 : power);
    gl.uniform1f(uniforms.uBlastScale, active?.giant ? active.contactScale : active?.scale || 0.03);
    gl.uniform1f(
      uniforms.uBlastMaterial,
      material === 'gas' ? 2 : material === 'water' ? 1 : material === 'vacuum' ? 3 : 0,
    );
    gl.uniform3fv(uniforms.uLight, new Float32Array(options.light || [0, 0, 0]));
    gl.uniformMatrix3fv(
      uniforms.uViewToWorld,
      false,
      new Float32Array(viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0)),
    );
  }
  setSharedUniforms(uniforms);
  gl.uniform1f(uniforms.uWeatherTime, renderer.weatherTime(body, options));
  // O mapa de 128 × 64 cobre 2π de longitude. Antes de resolver um
  // texel inteiro, a filtragem já usa as escalas menores desse mapa.
  const detailed = pixelSize < (2 * Math.PI) / 128 || activeEffects;
  if (detailed && body.name === 'Terra') requestDetail(renderer, renderer.cloudMap);
  const map =
    options.bake || body.name === 'Terra' || body.exoplanet_class === 'gas'
      ? null
      : renderer.surfaceMap(body, false, detailed);
  gl.uniform1f(uniforms.uSurfaceReady, map?.ready ? 1 : 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, map?.ready ? map.texture : renderer.texture);
  gl.uniform1i(uniforms.uSurface, 1);
  if (surfaceProfile.stellar)
    gl.uniform3fv(uniforms.uStellar, new Float32Array(surfaceProfile.stellar));
  gl.uniform1f(
    uniforms.uRingCount,
    surfaceProfile.ringsDispersed ? -1 : surfaceProfile.ringCount || 0,
  );
  const pressure =
    body.environment?.dry_pressure_bar ??
    surfaceProfile.pressure ??
    (body.name === 'Terra' ? 1 : body.name === 'Vênus' ? 92 : 0);
  const air =
    body.environment?.model === 'giant' || [3, 4, 7, 8].includes(surfaceProfile.type)
      ? 1
      : 1 - Math.exp(-pressure / 0.05);
  gl.uniform1f(uniforms.uSurfaceSeed, surfaceProfile.seed);
  const genericMap = map && !getPlanetAssets()?.surfaces?.[surfaceAliases[body.name] || body.name];
  gl.uniform1f(uniforms.uSurfaceStyle, surfaceProfile.style || (genericMap ? -1 : 0));
  gl.uniform1f(uniforms.uAir, air);
  gl.uniform1f(uniforms.uType, surfaceProfile.type);
  gl.uniform1f(uniforms.uHasSun, options.light ? 1 : 0);
  gl.uniform1f(uniforms.uDetail, radius >= 16 ? 1 : 0);
  gl.uniform1f(uniforms.uEarthReady, renderer.earthReady ? 1 : 0);
  let water = 0;
  let ice = 0;
  let steam = 0;
  let heat = 0;
  let retained = 1;
  let cold = 0;
  let boiled = 0;
  let melt = 0;
  const stellarEffects = body.environment?.stellar_effects;
  if (body.environment && getLab()) {
    const climate = getLab().analyse(body, { time: options.time || 0, bodies: [] });
    if (climate.supported && !climate.pending) {
      const environment = body.environment;
      water = surfaceFlood(body, climate);
      ice = climate.ice_coverage;
      steam =
        climate.model === 'giant'
          ? 0
          : Math.min(1, Math.max(0, climate.pressure_bar - environment.dry_pressure_bar) / 5);
      heat = Math.min(1, Math.max(0, (environment.temperature_k - 900) / 1800));
      cold = ease01((273.16 - environment.temperature_k) / 18);
      if (stellarEffects || environment.impact_thermal) melt = climate.melt_fraction || 0;
      const ocean = stellarEffects?.initial.base_water_liters ?? environment.base_water_liters;
      if (ocean > 0) {
        retained = Math.min(1, (climate.liquid_liters + climate.ice_liters) / ocean);
        boiled = ease01((1 - retained - 0.002) / 0.998);
      }
    }
  }
  gl.uniform3fv(uniforms.uWaterPhase, [retained, cold, boiled]);
  gl.uniform1f(
    uniforms.uLunarTemp,
    body.impact_origin?.birth_a ? body.environment?.temperature_k || 0 : 0,
  );
  gl.uniform1f(uniforms.uMelt, melt);
  gl.uniform1f(
    uniforms.uResurfaced,
    Math.max(body.environment?.impact_thermal?.resurfaced || 0, stellarEffects?.resurfaced || 0),
  );
  gl.uniform1f(uniforms.uFragmentHeat, options.fragmentHeat || 0);
  const appearance = civilizationAppearance(body);
  for (const [key, value] of [
    ['uBiosphere', appearance.vegetation],
    ['uCities', appearance.cities],
    ['uDust', appearance.dust],
    ['uCivilDamage', appearance.damage],
  ])
    gl.uniform1f(uniforms[key], value);
  const fronts = new Float32Array(32);
  const changes = new Float32Array(16);
  const spreading = effects
    .filter((effect) => effect.airChange && impactAge(effect, now) < 12)
    .slice(-8);
  spreading.forEach((effect, i) => {
    fronts.set([...effect.point, impactAge(effect, now)], i * 4);
    changes.set(effect.airChange, i * 2);
  });
  gl.uniform4fv(uniforms['uAirFronts[0]'], fronts);
  gl.uniform2fv(uniforms['uAirChanges[0]'], changes);
  const sites = new Float32Array(32);
  const drifts = new Float32Array(24);
  const heats = new Float32Array(8);
  const deposits = new Float32Array(32);
  const weathering = new Float32Array(32);
  let activeSite = -1;
  let rain = [0, 0, 0, 0];
  for (const [i, crater] of history
    .filter((c) => c.diameter_km > 0)
    .slice(-8)
    .entries()) {
    const point = worldToSurface(body, crater.normal, crater.time);
    const r = Math.max(0.002, Math.min(0.5, crater.diameter_km / (2 * body.radius)));
    const drift = crater.downrange && worldToSurface(body, crater.downrange, crater.time);
    if (drift) drifts.set(drift, i * 3);
    sites.set([...point, r], i * 4);
    if (
      active &&
      !renderer.reducedMotion &&
      (crater.event_id
        ? active.event.id === crater.event_id
        : crater.time === active.event.time && dot3(point, active.point) > 0.99999)
    )
      activeSite = i;
    if (!crater.material || !lab?.impactState) {
      heats[i] = craterHeat(body, crater, options.time || 0);
      continue;
    }
    const s = lab.impactState(body, crater, options.time ?? 0);
    const gas = crater.material === 'gas';
    const mode = gas
      ? 3
      : crater.grazing
        ? 4
        : crater.material === 'water' && !crater.planetary
          ? 2
          : crater.material === 'ice'
            ? 5
            : 1;
    const mist = crater.vapor_kg > 0 ? s.mist * s.power : 0;
    deposits.set([mode, s.ice, s.metal, s.power], i * 4);
    weathering.set(
      [
        Math.min(80, gas ? s.age / s.stormDays : s.age),
        Math.min(Math.PI, s.distance),
        s.wave,
        mist,
      ],
      i * 4,
    );
    heats[i] = gas ? s.storm : s.heat;
    const fallen = crater.ejecta;
    if (fallen?.last_day != null) {
      const age = Math.max(0, crater.time + s.age - fallen.last_day);
      const rainStrength =
        Math.min(1, fallen.heat_j / Math.max(1, crater.energy_j * 0.002)) * Math.exp(-age / 0.65);
      const tangent =
        drift && Math.hypot(...drift) > 0.001 ? unit3(drift) : impactBasis(point).tangent;
      if (rainStrength > rain[3]) rain = [...unit3(cross3(point, tangent)), rainStrength];
    }
  }
  gl.uniform1f(uniforms.uActiveSite, activeSite);
  gl.uniform4fv(uniforms.uReturnPlane, rain);
  gl.uniform4fv(uniforms['uDeposit[0]'], deposits);
  gl.uniform4fv(uniforms['uWeathering[0]'], weathering);
  const fractures = new Float32Array(16);
  const fractureHeats = new Float32Array(4);
  for (const [i, c] of (body.environment?.craters || [])
    .filter((c) => c.fracture_radius > 0)
    .slice(-4)
    .entries()) {
    fractures.set([...worldToSurface(body, c.normal, c.time), c.fracture_radius], i * 4);
    fractureHeats[i] = body.environment?.impact_thermal
      ? Math.max(0, Math.min(1, (body.environment.temperature_k - 900) / 1800))
      : Math.exp(-Math.max(0, (options.time || 0) - c.time) / 120);
  }
  gl.uniform4fv(uniforms['uFractureSites[0]'], fractures);
  gl.uniform1fv(uniforms['uFractureHeat[0]'], fractureHeats);
  gl.uniform3fv(uniforms['uCraterDrift[0]'], drifts);
  gl.uniform4fv(uniforms['uCraterSites[0]'], sites);
  gl.uniform1fv(uniforms['uCraterHeat[0]'], heats);
  const priorWeight = renderer.reducedMotion ? 1 - ease01(age / 3) : 1;
  gl.uniform4fv(
    uniforms.uContactClimate,
    active?.contactClimate && !(renderer.reducedMotion && active.grazing)
      ? [...active.contactClimate, priorWeight]
      : [0, 0, 0, 0],
  );
  gl.uniform3fv(
    uniforms.uTideStress,
    new Float32Array([
      tide?.stress || 0,
      renderer.reducedMotion ? 0 : (tide?.stress || 0) * 50,
      tide?.heat || 0,
    ]),
  );
  gl.uniform1f(uniforms.uGrazing, active?.grazing ? power * (1 - ease01((age - 12) / 7)) : 0);
  for (const [key, value] of [
    ['uLabWater', water],
    ['uLabIce', ice],
    ['uLabSteam', steam],
    ['uLabHeat', heat],
  ])
    gl.uniform1f(uniforms[key], value);
  const tint = surfaceProfile.tint || body.color;
  gl.uniform3fv(
    uniforms.uTint,
    new Float32Array([1, 3, 5].map((i) => parseInt(tint.slice(i, i + 2), 16) / 255)),
  );
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, renderer.texture);
  gl.uniform1i(uniforms.uEarth, 0);
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(gl.TEXTURE_2D, renderer.cloudTexture);
  gl.uniform1i(uniforms.uEarthClouds, 4);
  gl.uniform1f(uniforms.uEarthCloudsReady, renderer.earthCloudsReady ? 1 : 0);
  if (crop) {
    const [left, bottom] = crop.map((span) =>
      Math.max(0, Math.floor((1 - span / side) * resolution * 0.5) - 1),
    );
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(left, bottom, resolution - 2 * left, resolution - 2 * bottom);
  }
  if (activeEffects && renderer.impactProgram) {
    beginImpactSurface(renderer, resolution);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    const uniforms = useGlobeProgram(renderer, renderer.impactProgram);
    bindImpactSurface(renderer);
    setSharedUniforms(uniforms);
    if (merging) {
      const source = active.projectile;
      const material = profile(source);
      const earth = source.name === 'Terra';
      gl.uniform4fv(uniforms.uImpactorClimate, [
        ...(active.projectileClimate || surfaceClimate(source)),
        material.type,
      ]);
      const atlas = earth ? null : renderer.surfaceMap(source, true);
      const ready = earth ? renderer.earthReady : atlas?.ready;
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, atlas?.ready ? atlas.texture : renderer.texture);
      gl.uniform1i(uniforms.uImpactorMap, 2);
      const turn =
        (renderer.rotationTime(source, active.event.time) / material.period) * 2 * Math.PI;
      gl.uniform3fv(uniforms.uImpactorMaterial, [
        degreesToRadians(material.tilt),
        turn % (2 * Math.PI),
        ready ? 1 : 0,
      ]);
      const tint = material.tint || source.color || '#b7a79b';
      gl.uniform3fv(
        uniforms.uImpactorTint,
        [1, 3, 5].map((i) => parseInt(tint.slice(i, i + 2), 16) / 255),
      );
    }
    gl.uniform4fv(uniforms.uContactRim, frame?.rim || [0, 0, 0, 0]);
    gl.uniform2fv(
      uniforms.uContactPulse,
      showVapor && frame?.rim ? [frame.phase, frame.pulse] : [0, 0],
    );
    const armStrength =
      active?.armPaths?.length && giantSolidEjecta(active, material)
        ? ease01((active.obliquity - 0.02) / 0.32)
        : 0;
    gl.uniform1f(uniforms.uGiantVapor, showVapor ? 1 + armStrength : 0);
    gl.uniform2fv(
      uniforms.uProjectileMix,
      projectileMix(active?.sourceMaterial || active?.event.pre_contact?.projectile),
    );
    let crustSlots = 0;
    if (slabs) {
      if (cloud?.plates.length) {
        const axes = new Float32Array(8);
        const crosses = new Float32Array(6);
        const atlas = cloud.plates[0].atlas;
        for (const piece of cloud.plates) {
          const { slot, axis, cross } = piece;
          axes.set([...axis, piece.handoff], 4 * slot);
          crosses.set(cross, 3 * slot);
          crustSlots = Math.max(crustSlots, slot + 1);
        }
        gl.uniform4fv(uniforms['uCrustAxis[0]'], axes);
        gl.uniform3fv(uniforms['uCrustCross[0]'], crosses);
        gl.activeTexture(gl.TEXTURE3);
        renderer.crustTexture ??= gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, renderer.crustTexture);
        if (renderer.uploadedCrust !== atlas) {
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
          gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RGBA,
            2 * PLATE_TILE,
            PLATE_TILE,
            0,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            new Uint8Array(atlas.pixels.buffer),
          );
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          renderer.uploadedCrust = atlas;
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        }
        gl.uniform1i(uniforms.uCrustMap, 3);
      }
      gl.uniform4fv(uniforms['uEjectaSlabs[0]'], slabs);
    }
    gl.uniform1f(uniforms.uCrustCount, crustSlots);
    gl.uniform1f(uniforms.uSlabCount, slabs ? slabs.length / 4 : 0);
    gl.uniform1f(uniforms.uEjectaGravity, ejectaGravity(active));
    gl.uniform1f(uniforms.uAtmosphericImpact, body.environment?.model === 'giant' ? 1 : 0);
  }
  gl.drawArrays(gl.TRIANGLES, 0, 6);
  if (crop) gl.disable(gl.SCISSOR_TEST);
  if (tile) {
    tile.span = side;
    return true;
  }
  copyGlobe(target, renderer.canvas, 0, 0, resolution, drawX, drawY, side, body, options);
  if (tide?.shedding > 0) {
    const cameraMatrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
    const scale = radius * (options.zoom || 1);
    const center = options.center || [0, 0];
    target.save();
    target.globalAlpha = tide.shedding;
    target.fillStyle = body.color || '#e1b99c';
    for (let i = 0; i < 12; i++) {
      const reach = 1 + tide.stretch + tide.shedding * (0.06 + 0.5 * randomImpact(i + 41));
      const pos = tide.axis.map(
        (v, k) => v * reach + (randomImpact(i * 3 + k + 71) - 0.5) * 0.19 * tide.shedding,
      );
      const px = dot3(pos, cameraMatrix.slice(0, 3));
      const py = dot3(pos, cameraMatrix.slice(3, 6));
      if (Math.hypot(px, py) < 1 + tide.stretch && dot3(pos, cameraMatrix.slice(6, 9)) < 0)
        continue;
      target.beginPath();
      target.arc(
        x + (px - center[0]) * scale,
        y - (py - center[1]) * scale,
        scale * (0.009 + 0.012 * randomImpact(i + 91)),
        0,
        Math.PI * 2,
      );
      target.fill();
    }
    target.restore();
  }
  renderer.drawDebris(target, body, x, y, hostRadius, options, true, cloud);
  renderer.drawOrbitalMirrors(target, body, x, y, radius, options);
  renderer.drawOrbitalSunshade(target, body, x, y, radius, options);
  renderer.drawInfrastructure(target, body, x, y, radius, options);
  if (radius >= 64 || activeEffects || body.impact_disk?.length)
    renderer.recordDrawCost(visualNow() - started, resolution);
  return true;
}

export { renderGlobe };
