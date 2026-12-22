import { getPlanetAssets } from '../../infrastructure/browser/services.js';
import { vertex } from './materials.js';
import { fragment } from './shaders.js';
import { surfaceAliases, profile, profiles } from './profiles.js';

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
    const gl = renderer.canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
      antialias: false,
    });
    if (!gl) return;
    renderer.gl = gl;
    renderer.crustTexture = null;
    renderer.uploadedCrust = null;
    const shader = (type, source) => {
      const compiledShader = gl.createShader(type);
      gl.shaderSource(compiledShader, source);
      gl.compileShader(compiledShader);
      if (!gl.getShaderParameter(compiledShader, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(compiledShader));
      return compiledShader;
    };
    const program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(program));
    renderer.program = program;
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const attribute = gl.getAttribLocation(program, 'aPosition');
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);
    renderer.uniforms = Object.fromEntries(
      [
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
      ].map((key) => [key, gl.getUniformLocation(program, key)]),
    );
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
          const context = map.getContext('2d');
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
    const clouds = new Image();
    clouds.onload = () => {
      if (renderer.cloudTexture !== cloudTexture || gl.isContextLost?.()) return;
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, cloudTexture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, clouds);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      renderer.earthCloudsReady = true;
    };
    clouds.src = getPlanetAssets()?.earthClouds || '';
    renderer.available = true;
  } catch (error) {
    renderer.error = error.message;
    renderer.available = false;
  }
}
function surfaceMap(renderer, body, forContact) {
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
  if (map) return map;
  const gl = renderer.gl;
  const texture = gl.createTexture();
  map = { texture, ready: false };
  renderer.surfaceTextures.set(key, map);
  const image = new Image();
  image.onload = () => {
    if (renderer.surfaceTextures.get(key) !== map || gl?.isContextLost?.()) return;
    if (gl) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.generateMipmap(gl.TEXTURE_2D);
      map.ready = true;
      gl.activeTexture(gl.TEXTURE0);
    }
    renderer.materialRevision++;
  };
  image.src = url;
  return map;
}

export { initializeGL, surfaceMap };
