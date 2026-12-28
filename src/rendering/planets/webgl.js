import { loadTextureDetail } from '../../infrastructure/browser/planet-textures.js';
import { getPlanetAssets } from '../../infrastructure/browser/services.js';
import { vertex } from './materials.js';
import { explorationFragment, fragment, overviewFragment } from './shaders.js';
import { surfaceAliases, profile, profiles } from './profiles.js';

const uniformNames = [
  'uDeposit[0]',
  'uWeathering[0]',
  'uWaterPhase',
  'uReturnPlane',
  'uActiveSite',
  'uStellar',
  'uProjectileMix',
  'uCrustMap',
  'uCrustCount',
  'uCrustAxis[0]',
  'uCrustCross[0]',
  'uContactRim',
  'uContactPulse',
  'uContactClimate',
  'uImpactorClimate',
  'uSlabCount',
  'uEjectaSlabs[0]',
  'uImpactorShape',
  'uImpactorMaterial',
  'uImpactorTint',
  'uImpactorMap',
  'uEjectaGravity',
  'uGrazing',
  'uAirFronts[0]',
  'uAirChanges[0]',
  'uImpactShape',
  'uTide',
  'uTideStress',
  'uFractureSites[0]',
  'uFractureHeat[0]',
  'uRingCount',
  'uWeatherTime',
  'uSurface',
  'uSurfaceReady',
  'uPixelSize',
  'uSurfaceSeed',
  'uSurfaceStyle',
  'uBiosphere',
  'uCities',
  'uDust',
  'uCivilDamage',
  'uExtent',
  'uAir',
  'uVolumeQuality',
  'uZoom',
  'uViewOffset',
  'uType',
  'uRotation',
  'uTilt',
  'uHasSun',
  'uDetail',
  'uEarthReady',
  'uLabWater',
  'uLabIce',
  'uLabSteam',
  'uLabHeat',
  'uMelt',
  'uResurfaced',
  'uLunarTemp',
  'uFragmentHeat',
  'uCraterSites[0]',
  'uCraterHeat[0]',
  'uGiantVapor',
  'uObliquity',
  'uCraterDrift[0]',
  'uBlastTangent',
  'uBlastPoint',
  'uGiantImpact',
  'uBlastAge',
  'uBlastPower',
  'uBlastScale',
  'uBlastMaterial',
  'uAtmosphericImpact',
  'uLight',
  'uTint',
  'uViewToWorld',
  'uEarth',
  'uEarthClouds',
  'uEarthCloudsReady',
];

function createProgram(gl, source) {
  const program = gl.createProgram();
  const shaders = [];
  try {
    for (const [type, text] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, source],
    ]) {
      const shader = gl.createShader(type);
      shaders.push(shader);
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    // All programs reuse the same fullscreen quad. Fix its attribute index
    // before linking and only inspect the individual shaders on failure.
    gl.bindAttribLocation(program, 0, 'aPosition');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(
        [gl.getProgramInfoLog(program), ...shaders.map((shader) => gl.getShaderInfoLog(shader))]
          .filter(Boolean)
          .join('\n') || 'Falha ao preparar o programa dos planetas.',
      );
    const uniforms = Object.fromEntries(
      uniformNames.map((key) => [key, gl.getUniformLocation(program, key)]),
    );
    return { program, uniforms };
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  } finally {
    for (const shader of shaders) gl.deleteShader(shader);
  }
}

// O caminho de navegação continua disponível mesmo que o driver rejeite
// uma das variantes maiores. Só tentamos compilar cada uma uma vez por contexto.
function useGlobeProgram(renderer, withImpacts, overview = false) {
  const gl = renderer.gl;
  if (!overview && !withImpacts && !renderer.explorationProgram && !renderer.explorationError) {
    try {
      renderer.explorationProgram = createProgram(gl, explorationFragment);
    } catch (error) {
      renderer.explorationError = error.message;
    }
  }
  if (
    (withImpacts || (!overview && renderer.explorationError)) &&
    !renderer.impactProgram &&
    !renderer.impactError
  ) {
    try {
      renderer.impactProgram = createProgram(gl, fragment);
    } catch (error) {
      renderer.impactError = error.message;
    }
  }
  const selected = overview
    ? renderer.overviewProgram
    : (withImpacts && renderer.impactProgram) ||
      renderer.explorationProgram ||
      renderer.impactProgram ||
      renderer.overviewProgram;
  if (renderer.program !== selected.program) {
    gl.useProgram(selected.program);
    renderer.program = selected.program;
    renderer.uniforms = selected.uniforms;
  }
  return selected.uniforms;
}

// O driver pode adiar a compilação nativa até o primeiro desenho. Aguarde
// a GPU sem bloquear a interface nem cobrar a espera na primeira cópia 2D.
async function waitForDraw(gl, isCurrent) {
  const fence = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) {
    // WebGL 1 não tem fences. Sincronize um único pixel durante a carga.
    if (isCurrent()) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return;
  }
  gl.flush();
  // Em renderizadores por software, só o programa de impacto pode levar
  // vários segundos. Um driver que nunca sinaliza não deve prender a entrada.
  const deadline = performance.now() + 20000;
  try {
    while (
      isCurrent() &&
      performance.now() < deadline &&
      gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED
    )
      await new Promise((resolve) => setTimeout(resolve, 12));
  } finally {
    if (isCurrent()) gl.deleteSync(fence);
  }
}

export async function warmGlobePrograms(renderer, onStage = undefined) {
  const { gl, overviewProgram } = renderer;
  // Após uma restauração, o objeto gl pode ser o mesmo, mas os programas mudam.
  const isCurrent = () =>
    renderer.available && renderer.overviewProgram === overviewProgram && !gl.isContextLost?.();
  const drawn = new Set();
  for (const stage of ['overview', 'exploration', 'impact']) {
    if (!isCurrent()) return;
    onStage?.(stage);
    useGlobeProgram(renderer, stage === 'impact', stage === 'overview');
    // Programas de reserva podem atender a mais de uma das três etapas.
    if (drawn.has(renderer.program)) continue;
    drawn.add(renderer.program);
    gl.viewport(0, 0, 1, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    await waitForDraw(gl, isCurrent);
  }
  if (isCurrent()) useGlobeProgram(renderer, false, true);
}

function initializeGL(renderer) {
  renderer.graphicsDeferred = false;
  renderer.available = false;
  renderer.earthReady = false;
  renderer.earthCloudsReady = false;
  renderer.error = null;
  renderer.surfaceTextures = new Map();
  renderer.materialRevision = (renderer.materialRevision || 0) + 1;
  try {
    if (typeof WebGLRenderingContext === 'undefined') return;
    const attributes = {
      alpha: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
      antialias: false,
      depth: false,
      stencil: false,
    };
    const gl =
      renderer.canvas.getContext('webgl2', attributes) ||
      renderer.canvas.getContext('webgl', attributes);
    if (!gl) return;
    renderer.gl = gl;
    renderer.crustTexture = null;
    renderer.uploadedCrust = null;
    renderer.program = null;
    renderer.explorationProgram = null;
    renderer.impactProgram = null;
    renderer.explorationError = null;
    renderer.impactError = null;
    try {
      renderer.overviewProgram = createProgram(gl, overviewFragment);
    } catch {
      // Also supports drivers that fail to optimize the smaller variant.
      renderer.impactProgram = createProgram(gl, fragment);
      renderer.overviewProgram = renderer.explorationProgram = renderer.impactProgram;
    }
    useGlobeProgram(renderer, false, true);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    renderer.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, renderer.texture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([10, 50, 110, 0]),
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const texture = renderer.texture;
    const image = new Image();
    image.onload = () => {
      if (renderer.texture !== texture || gl.isContextLost?.()) return;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      renderer.earthReady = true;
      try {
        const width = image.naturalWidth || image.width;
        const height = image.naturalHeight || image.height;
        if (width && height) {
          const map = document.createElement('canvas');
          map.width = width;
          map.height = height;
          const context = map.getContext('2d', { willReadFrequently: true });
          context.drawImage(image, 0, 0);
          renderer.earthPixels = {
            width,
            height,
            data: context.getImageData(0, 0, width, height).data,
          };
        }
      } catch {}
    };
    image.src = getPlanetAssets()?.earth || '';
    gl.activeTexture(gl.TEXTURE4);
    const cloudTexture = (renderer.cloudTexture = gl.createTexture());
    gl.bindTexture(gl.TEXTURE_2D, cloudTexture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([0, 0, 0, 255]),
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    renderer.cloudMap = { key: 'earthClouds', texture: cloudTexture, ready: false };
    loadMap(renderer, renderer.cloudMap, getPlanetAssets()?.earthClouds);
    renderer.available = true;
  } catch (error) {
    renderer.error = error.message;
    renderer.available = false;
  } finally {
    if (!renderer.available) renderer.loadEarthPixels();
  }
}
// Só troque o nível pequeno quando o PNG completo tiver sido decodificado.
// A referência do mapa também identifica a geração do contexto WebGL.
function loadMap(renderer, map, url, detail = false) {
  if (!url || typeof Image === 'undefined') return;
  const image = new Image();
  image.onload = () => {
    const gl = renderer.gl;
    const clouds = map === renderer.cloudMap;
    if (
      (!clouds && renderer.surfaceTextures.get(map.key) !== map) ||
      gl.isContextLost?.() ||
      map.detailed
    )
      return;
    gl.activeTexture(clouds ? gl.TEXTURE4 : gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, map.texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE0);
    map.ready = true;
    map.detailed = detail;
    if (clouds) renderer.earthCloudsReady = true;
    renderer.materialRevision++;
  };
  image.src = url;
}

function requestDetail(renderer, map) {
  if (!map || map.requested || !getPlanetAssets()?.detailFiles) return;
  map.requested = true;
  loadTextureDetail(map.key).then((url) => loadMap(renderer, map, url, true));
}

function surfaceMap(renderer, body, forContact, detailed) {
  const surfaces = getPlanetAssets()?.surfaces || {};
  const name = surfaceAliases[body.name] || body.name;
  const variants = ['Lua', 'Mercúrio', 'Callisto', 'Ganymede'];
  const p = profile(body);
  // Dense haze must still respond to atmosphere removal in the live shader.
  if (!renderer.available || (!forContact && [3, 4, 6, 7, 8, 14].includes(p.type))) return null;
  const generic =
    !profiles[name] &&
    body.exoplanet_class !== 'gas' &&
    (body.kind === 'moon' || body.kind === 'planet');
  const key = surfaces[name]
    ? name
    : generic
      ? variants[Math.floor(p.seed * 16) % variants.length]
      : name;
  const url = name === 'Terra' ? getPlanetAssets()?.earth : surfaces[key];
  if (!url || typeof Image === 'undefined') return null;
  let map = renderer.surfaceTextures.get(key);
  if (!map) {
    map = { key, texture: renderer.gl.createTexture(), ready: false };
    renderer.surfaceTextures.set(key, map);
    loadMap(renderer, map, url);
  }
  if (forContact || detailed) requestDetail(renderer, map);
  return map;
}

export { initializeGL, requestDetail, surfaceMap, useGlobeProgram };
