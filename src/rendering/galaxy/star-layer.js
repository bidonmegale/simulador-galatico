import { createAccretionPass } from './accretion.js';
import { degreesToRadians } from '../../core/physics/units.js';
import { diskVertex, diskFragment, diskShell } from './disk.js';
import { randomSeed, TAU, SOLAR_TURN_DAYS, rotate, CENTRAL_BLACK_HOLE } from './coordinates.js';
import { wrap, SPIRAL_MODEL, smooth } from './dynamics.js';

const pointVertex = `
attribute vec3 aPoint;
attribute vec4 aColor;
uniform vec2 uSize;
uniform float uDpr;
varying vec4 vColor;
varying float vRadius;
varying float vSize, vGlow;
void main() {
  gl_Position = vec4(aPoint.x / uSize.x * 2.0 - 1.0, 1.0 - aPoint.y / uSize.y * 2.0, 0.0, 1.0);
  vRadius = aPoint.z * uDpr;
  // Only the brightest few points need a larger area for optical scatter.
  vGlow = smoothstep(1.17, 1.33, aPoint.z);
  vSize = ceil(vRadius * (6.0 + 10.0 * vGlow) + 2.0);
  gl_PointSize = vSize;
  vColor = aColor;
}
`;
const pointFragment = `
precision mediump float;
varying vec4 vColor;
varying float vRadius;
varying float vSize, vGlow;
void main() {
  float distance = length((gl_PointCoord - .5) * vSize);
  float d = distance / max(vRadius, .62);
  float core = exp(-1.8 * d * d), halo = .17 * exp(-.39 * d * d) * smoothstep(.6, 1.4, vRadius);
  halo += vGlow * (.19 * exp(-.085 * d * d) + .32 * exp(-.62 * d * d));
  float alpha = vColor.a * min(1., core + halo);
  gl_FragColor = vec4(mix(vColor.rgb, vec3(1.), .53 * core) * alpha, alpha);
}
`;

// A single transparent point-cloud pass replaces thousands of Canvas paths.
// Positions and hit testing use the same projection as the GPU.
class GalacticStarLayer {
  constructor() {
    /** @type {number} */
    this.backgroundWidth;
    this.available = false;
    this.data = new Float32Array(6500 * 7);
    if (typeof WebGLRenderingContext === 'undefined' || !window.document) return;
    this.canvas = window.document.createElement('canvas');
    this.canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.available = false;
    });
    this.canvas.addEventListener('webglcontextrestored', () => this.initialize());
    this.initialize();
  }
  initialize() {
    this.available = false;
    this.error = null;
    try {
      const gl = this.canvas.getContext('webgl', {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
      });
      if (!gl) return;
      this.gl = gl;
      const createProgram = (vertex, fragment) => {
        const program = gl.createProgram();
        try {
          for (const [type, source] of [
            [gl.VERTEX_SHADER, vertex],
            [gl.FRAGMENT_SHADER, fragment],
          ]) {
            const shader = gl.createShader(type);
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
              const log = gl.getShaderInfoLog(shader);
              gl.deleteShader(shader);
              throw new Error(log);
            }
            gl.attachShader(program, shader);
            gl.deleteShader(shader);
          }
          gl.linkProgram(program);
          if (!gl.getProgramParameter(program, gl.LINK_STATUS))
            throw new Error(gl.getProgramInfoLog(program));
          return program;
        } catch (error) {
          gl.deleteProgram(program);
          throw error;
        }
      };
      this.program = createProgram(pointVertex, pointFragment);
      this.buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
      this.point = gl.getAttribLocation(this.program, 'aPoint');
      this.color = gl.getAttribLocation(this.program, 'aColor');
      this.size = gl.getUniformLocation(this.program, 'uSize');
      this.dpr = gl.getUniformLocation(this.program, 'uDpr');
      this.initializeDisk(createProgram(diskVertex, diskFragment));
      // A driver may reject this optional effect without affecting the atlas.
      // The Canvas symbol still supplies the same selection and horizon guide.
      this.accretionError = null;
      try {
        this.drawAccretion = createAccretionPass(gl, createProgram);
      } catch (error) {
        this.drawAccretion = null;
        this.accretionError = error.message;
      }
      this.available = true;
    } catch (error) {
      this.error = error.message;
      this.available = false;
    }
  }
  initializeDisk(program) {
    const gl = this.gl;
    const shell = gl.createBuffer();
    const vertices = diskShell();
    gl.bindBuffer(gl.ARRAY_BUFFER, shell);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    const noise = new Uint8Array(256 * 256 * 3);
    const random = randomSeed(2841);
    for (let i = 0; i < noise.length; i++) noise[i] = random() * 256;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 256, 256, 0, gl.RGB, gl.UNSIGNED_BYTE, noise);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const uniforms =
      /** @type {Record<'uBasis'|'uScreen'|'uEye'|'uSpiral'|'uOpacity'|'uPixelAngle',WebGLUniformLocation>} */ (
        Object.fromEntries(
          ['uBasis', 'uScreen', 'uEye', 'uSpiral', 'uOpacity', 'uPixelAngle'].map((k) => [
            k,
            gl.getUniformLocation(program, k),
          ]),
        )
      );
    this.disk = {
      program,
      shell,
      count: vertices.length / 3,
      attribute: gl.getAttribLocation(program, 'aShell'),
      ...uniforms,
    };
  }
  drawDisk(width, height, c, days, alpha, selected) {
    const gl = this.gl;
    const d = this.disk;
    const yaw = c.yaw + c.frameRotation;
    const pattern = wrap(((TAU * days) / SOLAR_TURN_DAYS) * SPIRAL_MODEL.pattern_rate);
    const angle = yaw + pattern;
    const cp = Math.cos(c.pitch);
    const sp = Math.sin(c.pitch);
    const [x, y, z] = rotate(c.center, -pattern);
    const radius = c.distance * cp;
    const opacity = alpha * smooth(1500, 6500, c.distance);
    if (!opacity) return;
    const focal = Math.min(width, height) * 1.16;
    gl.useProgram(d.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, d.shell);
    gl.enableVertexAttribArray(d.attribute);
    gl.vertexAttribPointer(d.attribute, 3, gl.FLOAT, false, 0, 0);
    gl.uniform4f(d.uBasis, Math.cos(angle), Math.sin(angle), cp, sp);
    gl.uniform3f(
      d.uEye,
      (x + radius * Math.sin(angle)) / 1000,
      (y + radius * Math.cos(angle)) / 1000,
      (z + c.distance * sp) / 1000,
    );
    gl.uniform4f(
      d.uScreen,
      width < 760 ? 0.06 : 0.16,
      width < 760 && selected === CENTRAL_BLACK_HOLE.id ? 0.32 : 0.12,
      (2 * focal) / width,
      (2 * focal) / height,
    );
    gl.uniform2f(
      d.uSpiral,
      SPIRAL_MODEL.arms,
      1 / Math.tan(degreesToRadians(SPIRAL_MODEL.pitch_degrees)),
    );
    gl.uniform1f(d.uOpacity, opacity);
    gl.uniform1f(d.uPixelAngle, width / (focal * gl.drawingBufferWidth));
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.drawArrays(gl.TRIANGLES, 0, d.count);
    gl.disable(gl.CULL_FACE);
    gl.disableVertexAttribArray(d.attribute);
  }
  attach(target) {
    if (!this.available || !target?.parentNode) return false;
    if (!this.direct) {
      this.canvas.className = 'galaxy-star-layer';
      this.canvas.setAttribute('aria-hidden', 'true');
      target.parentNode.insertBefore(this.canvas, target);
      this.direct = true;
    }
    return true;
  }
  draw(context, width, height, visible, selected, alpha, camera, days) {
    if (!this.available || this.gl.isContextLost()) return false;
    const gl = this.gl;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(width * dpr);
    const h = Math.round(height * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    // Resolve fewer bright points per pixel when the entire disk is
    // compressed into a narrow band or fits in a small viewport.
    const tilt = camera ? Math.abs(Math.sin(camera.pitch) + camera.center[2] / camera.distance) : 1;
    const resolution = camera ? (Math.min(width, height) * 42000) / camera.distance : 800;
    const exposure = alpha * (0.27 + 0.73 * smooth(200, 1150, resolution));
    const diskExposure = exposure * (0.07 + 0.93 * smooth(0, 0.46, tilt));
    const bulgeExposure = exposure * (0.1 + 0.39 * smooth(0.02, 0.32, tilt));
    let offset = 0;
    for (const { star, p } of visible) {
      if (star.catalog || star.id === selected) continue;
      const rgb = parseInt(star.color.slice(1), 16);
      const power = star.brightness ** 4;
      this.data[offset++] = p.x;
      this.data[offset++] = p.y;
      this.data[offset++] = 0.38 + power * 0.95;
      this.data[offset++] = (rgb >> 16) / 255;
      this.data[offset++] = ((rgb >> 8) & 255) / 255;
      this.data[offset++] = (rgb & 255) / 255;
      this.data[offset++] =
        (star.orbit.population === 'bulge' ? bulgeExposure : diskExposure) * (0.38 + 0.62 * power);
    }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (alpha > 0 && camera) this.drawDisk(width, height, camera, days, alpha, selected);
    gl.useProgram(this.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data.subarray(0, offset));
    gl.enableVertexAttribArray(this.point);
    gl.vertexAttribPointer(this.point, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(this.color);
    gl.vertexAttribPointer(this.color, 4, gl.FLOAT, false, 28, 12);
    gl.uniform2f(this.size, width, height);
    gl.uniform1f(this.dpr, dpr);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
    gl.drawArrays(gl.POINTS, 0, offset / 7);
    if (!this.direct) {
      context.globalAlpha = 1;
      context.drawImage(this.canvas, 0, 0, width, height);
    }
    return true;
  }
}

export { GalacticStarLayer };
