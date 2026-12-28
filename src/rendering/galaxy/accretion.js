// The quad is local to Sagittarius A*. All lengths below are in apparent
// silhouette radii. The screen center and radius come from the picking code.
const vertexSource = `
attribute vec2 aCorner;
uniform vec4 uFrame;
varying vec2 vPlane;
void main() {
  vPlane = aCorner * 3.4;
  gl_Position = vec4(uFrame.xy + uFrame.zw * vPlane, 0., 1.);
}
`;

const fragmentSource = `
precision highp float;
varying vec2 vPlane;
uniform sampler2D uNoise;
uniform vec4 uFlow; // opening, rotation, orbital phase, pixel footprint

// Sample circular orbits in Cartesian coordinates so the turbulence also
// joins across the back of the disk. Integer speeds close the loop in time.
vec2 orbit(vec2 axis, float turn) {
  return mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * axis;
}
vec3 gas(vec2 axis, float r, float speed) {
  vec2 flow = orbit(axis, uFlow.y - uFlow.z * speed + 2.9 * log(max(r, .2)));
  vec2 strip = vec2(r * 14., r * 3.) + flow * vec2(1.98, 11.2);
  vec3 cells = texture2D(uNoise, strip / 256.).rgb - .5;
  vec2 folds = strip * vec2(4.7, 1.8) + cells.xy * 2.4;
  vec3 braids = texture2D(uNoise, folds / 256.).rgb - .5;
  vec3 sparks = texture2D(uNoise, (folds * 2.8 + braids.yz * 3.2) / 256.).rgb - .5;
  vec3 billow = texture2D(uNoise, (axis * r + flow * 4. + cells.xy * .38) / 256.).rgb - .5;
  return cells * .72 + braids * .64 + sparks * .58 + billow * .69;
}

void main() {
  vec2 p = vPlane;
  float impact = max(.0001, length(p));
  float pixel = uFlow.w;
  float opening = uFlow.x;
  vec2 plane = vec2(p.x, p.y / opening);
  float span = max(.0001, length(plane));
  vec2 axis = plane / span;
  float tilt = sqrt(max(0., 1. - opening * opening));
  float behind = axis.y * tilt;

  // Approximate bending for a thin emitting sheet, not a geodesic solver.
  // Invert b² = r² sin²(angle) + Rs r (1 + behind)² for positive r.
  // This lifts the far side above the silhouette and keeps the foreground
  // in front even as the camera crosses the plane of the disk.
  float offset = .385 * (1. + behind) * (1. + behind);
  float transverse = 2. * impact * impact / span;
  float r = 2. * impact * impact / max(.0001, offset + length(vec2(offset, transverse)));
  float rim = impact - 1.;
  float outside = smoothstep(-pixel, pixel, rim);
  float visible = mix(1., outside, smoothstep(-.28, .0, behind));
  float beaming = 1. - .44 * axis.x * tilt;
  vec3 turbulence = mix(gas(axis, r, 3.), gas(axis, r, 1.), smoothstep(1.19, 2.55, r));
  float stream = r + .063 * turbulence.g;
  float inner = smoothstep(.83, 1.28, stream);
  float outer = 1. - smoothstep(2.04, 3.38, stream);
  float threads = .5 + .5 * sin(stream * 119. + turbulence.r * 3.);
  float resolved = 1. - smoothstep(.008, .042, pixel * span / impact);
  float heat = max(.08, 1. + turbulence.r * 1.56 + turbulence.b * .87 +
                   (threads - .5) * .60 * resolved);
  float energy = 2.14 * inner * outer * exp(-1.47 * max(0., r - 1.23)) *
                 visible * beaming * beaming;
  vec3 spectrum = mix(vec3(1., .56, .24), vec3(1., .17, .045), smoothstep(1.16, 2.55, r));
  spectrum += vec3(.04, .18, .23) * smoothstep(.95, 1.48, beaming);
  vec3 light = spectrum * energy * (.21 + heat);

  // A fainter secondary image hugs the ring. Integrate its narrow lines
  // over the pixel width before adding the wider, low-energy scatter.
  float width = max(.0055, .61 * pixel);
  float line = exp(-abs(rim) / width) * min(1., .011 / width);
  float arc = abs(rim - .066 - .036 * behind);
  float echo = exp(-arc * 39.) * (.92 + .93 * turbulence.z);
  vec3 ring = vec3(1., .73, .43) * (4.9 * line + .36 * exp(-abs(rim) * 24.));
  ring += vec3(1., .41, .13) * (echo + .52 * exp(-abs(rim) * 4.)) * outside;
  light += ring * (1. - .30 * p.x / impact * tilt);
  float haze = exp(-1.10 * abs(span - 1.24)) * smoothstep(.48, 1.38, span);
  float scatter = .27 * haze * visible + .21 * exp(-1.65 * abs(rim)) * outside;
  light += vec3(1., .49, .23) * scatter * beaming;
  float fade = 1. - smoothstep(3., 3.4, impact);
  light = (1. - exp(-light)) * fade;
  light += vec3(.002, .003, .009) * (1. - outside) * (1. - light);
  float alpha = max(1. - outside, max(light.r, max(light.g, light.b)));
  gl_FragColor = vec4(light, alpha);
}
`;

export function createAccretionPass(gl, createProgram) {
  // Unit zero already holds the galaxy's seamless noise texture.
  const program = createProgram(vertexSource, fragmentSource);
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'aCorner');
  const frame = gl.getUniformLocation(program, 'uFrame');
  const flow = gl.getUniformLocation(program, 'uFlow');
  return function drawAccretion(point, radius, width, height, camera, phase) {
    // Exaggerate low inclinations to separate the lensed arcs in the atlas.
    const opening = 0.115 + 0.885 * Math.abs(Math.sin(camera.pitch)) ** 3.6;
    const pixel = width / (gl.drawingBufferWidth * radius);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    gl.uniform4f(
      frame,
      (2 * point.x) / width - 1,
      1 - (2 * point.y) / height,
      (2 * radius) / width,
      (2 * radius) / height,
    );
    gl.uniform4f(flow, opening, camera.yaw + camera.frameRotation, phase, pixel);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disableVertexAttribArray(corner);
  };
}
