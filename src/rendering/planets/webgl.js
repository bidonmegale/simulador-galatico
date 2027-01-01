import { loadTextureDetail } from '../../infrastructure/browser/planet-textures.js';
import { getPlanetAssets } from '../../infrastructure/browser/services.js';
import { beginImpactSurface, bindImpactSurface } from './impact-target.js';
import { vertex } from './materials.js';
import {
  explorationFragment,
  impactFragment,
  overviewFragment,
  mappedExplorationFragment,
} from './shaders.js';
import { surfaceAliases, profile, profiles } from './profiles.js';

// Os perfis rochosos também incluem os quatro mapas usados por luas
// genéricas e exoplanetas. A Terra e as atmosferas têm caminhos próprios.
const mappedWorlds = Object.keys(profiles).filter((name) =>
  [2, 5, 11, 12, 13, 15, 16].includes(profiles[name].type),
);

function hasTerrainMaps(renderer) {
  return mappedWorlds.every((name) => renderer.surfaceTextures.get(name)?.ready);
}

const uniformNames = [
  'uScene',
  'uSceneSize',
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

function linkGlobeProgram(gl, source) {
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
    gl.bindAttribLocation(program, 0, 'aPosition');
    gl.linkProgram(program);
    return { program, shaders };
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  } finally {
    // O programa mantém as referências aos shaders até sua exclusão.
    for (const shader of shaders) gl.deleteShader(shader);
  }
}

class GlobeLinkError extends Error {}

function finishGlobeProgram(gl, { program, shaders }) {
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = [
      gl.getProgramInfoLog(program),
      ...shaders.map((shader) => gl.getShaderInfoLog(shader)),
    ]
      .filter(Boolean)
      .join('\n');
    gl.deleteProgram(program);
    throw new GlobeLinkError(log || 'Falha ao preparar o programa dos planetas.');
  }
  const uniforms = Object.fromEntries(
    uniformNames.map((key) => [key, gl.getUniformLocation(program, key)]),
  );
  return { program, uniforms };
}

function useGlobeProgram(renderer, selected) {
  if (renderer.program !== selected.program) {
    renderer.gl.useProgram(selected.program);
    renderer.program = selected.program;
    renderer.uniforms = selected.uniforms;
  }
  return selected.uniforms;
}

// A consulta de LINK_STATUS pode bloquear até o driver terminar e levar o
// Chrome a reiniciar a GPU. A extensão oferece uma consulta sem essa espera.
async function waitForGPU(isCurrent, pending) {
  const deadline = performance.now() + 20000;
  while (isCurrent() && pending()) {
    if (performance.now() >= deadline)
      throw new Error('O WebGL não concluiu a preparação. Tente entrar novamente.');
    await new Promise((resolve) => setTimeout(resolve, 12));
  }
}

async function waitForDraw(gl, isCurrent) {
  if (!isCurrent()) return;
  const fence = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) {
    // O WebGL 1 só permite confirmar o primeiro desenho lendo um pixel.
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return;
  }
  gl.flush();
  try {
    await waitForGPU(isCurrent, () => {
      const status = gl.clientWaitSync(fence, 0, 0);
      if (status === gl.WAIT_FAILED && isCurrent())
        throw new Error('O WebGL não confirmou o primeiro desenho.');
      return status === gl.TIMEOUT_EXPIRED;
    });
  } finally {
    if (isCurrent()) gl.deleteSync(fence);
  }
}

function drawWarmupPixel(renderer, selected) {
  const { gl } = renderer;
  const uniforms = useGlobeProgram(renderer, selected);
  const surface = renderer.surfaceTextures.get('Lua');
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, surface?.ready ? surface.texture : renderer.texture);
  gl.uniform1i(uniforms.uSurface, 1);
  gl.uniform1i(uniforms.uEarthClouds, 4);
  gl.activeTexture(gl.TEXTURE0);
  gl.viewport(0, 0, 1, 1);
  if (selected === renderer.impactProgram) bindImpactSurface(renderer);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}

// Inicialização síncrona para consumidores diretos do renderizador. O jogo
// entra sempre por warmGlobePrograms, também ao restaurar o contexto.
function initializePrograms(renderer) {
  const { gl } = renderer;
  const create = (source) => finishGlobeProgram(gl, linkGlobeProgram(gl, source));
  renderer.overviewProgram = create(overviewFragment);
  renderer.explorationProgram = create(explorationFragment);
  renderer.impactProgram = create(impactFragment);
  useGlobeProgram(renderer, renderer.overviewProgram);
}

export async function warmGlobePrograms(renderer, onStage = undefined) {
  const { gl, surfaceTextures, contextLosses } = renderer;
  // O navegador pode reutilizar gl na restauração, mas os mapas são novos.
  const isCurrent = () =>
    renderer.surfaceTextures === surfaceTextures &&
    renderer.contextLosses === contextLosses &&
    !renderer.contextLost &&
    !gl.isContextLost?.();
  const extension = gl.getExtension('KHR_parallel_shader_compile');
  async function compile(source) {
    if (!isCurrent()) return;
    const pending = linkGlobeProgram(gl, source);
    if (extension) {
      try {
        await waitForGPU(
          isCurrent,
          () => !gl.getProgramParameter(pending.program, extension.COMPLETION_STATUS_KHR),
        );
      } catch (error) {
        if (isCurrent()) gl.deleteProgram(pending.program);
        throw error;
      }
    }
    if (isCurrent()) return finishGlobeProgram(gl, pending);
  }
  // Só recorra à forma alternativa se o driver recusar a vinculação.
  // Uma perda de contexto ou um tempo esgotado interrompe toda a tentativa.
  async function prepare(source, fallback = '#define ORBITA_COMPATIBLE_NOISE\n' + source) {
    try {
      return await compile(source);
    } catch (error) {
      if (!(error instanceof GlobeLinkError) || !isCurrent()) throw error;
      return compile(fallback);
    }
  }
  for (const name of mappedWorlds) surfaceMap(renderer, { name }, false, false);
  onStage?.('overview');
  const overview = await prepare(overviewFragment);
  if (!isCurrent()) return;
  renderer.overviewProgram = overview;
  drawWarmupPixel(renderer, overview);
  await waitForDraw(gl, isCurrent);
  if (!isCurrent()) return;

  onStage?.('exploration');
  const surface = hasTerrainMaps(renderer)
    ? await prepare(mappedExplorationFragment, explorationFragment)
    : await prepare(explorationFragment);
  if (!isCurrent()) return;
  renderer.explorationProgram = surface;
  drawWarmupPixel(renderer, surface);
  await waitForDraw(gl, isCurrent);
  if (!isCurrent()) return;

  onStage?.('impact');
  const impact = await prepare(impactFragment);
  if (!isCurrent()) return;
  renderer.impactProgram = impact;
  beginImpactSurface(renderer, 1);
  drawWarmupPixel(renderer, surface);
  if (!isCurrent()) return;
  drawWarmupPixel(renderer, impact);
  await waitForDraw(gl, isCurrent);
  if (isCurrent()) {
    useGlobeProgram(renderer, overview);
    renderer.available = true;
  }
}

function initializeGL(renderer, preparing = false) {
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
    renderer.impactTarget = null;
    renderer.overviewProgram = null;
    if (!preparing) initializePrograms(renderer);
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
    renderer.available = !preparing;
    return true;
  } catch (error) {
    renderer.error = error.message;
    renderer.available = false;
  } finally {
    if (!renderer.available && !preparing) renderer.loadEarthPixels();
  }
}
// Só troque o nível pequeno quando o mapa completo tiver sido decodificado.
// A referência do mapa também identifica a geração do contexto WebGL.
function loadMap(renderer, map, url, detail = false) {
  if (!url || typeof Image === 'undefined') return;
  const image = new Image();
  const release = () => {
    if (detail && url.startsWith('blob:')) URL.revokeObjectURL(url);
  };
  image.onerror = release;
  image.onload = () => {
    release();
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
  if (!renderer.gl || (!forContact && [3, 4, 6, 7, 8, 14].includes(p.type))) return null;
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
