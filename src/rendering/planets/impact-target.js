// A superfície só precisa de uma textura intermediária durante um impacto.
// O alvo cresce junto com o globo e é reutilizado, inclusive nos recortes
// de cinema. As coordenadas de ambos começam no canto inferior esquerdo.
function createImpactTarget(gl) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return {
    texture,
    framebuffer: gl.createFramebuffer(),
    floatingPoint: !!(gl.RGBA16F && gl.getExtension('EXT_color_buffer_float')),
    size: 0,
  };
}

export function beginImpactSurface(renderer, resolution) {
  const { gl } = renderer;
  gl.activeTexture(gl.TEXTURE5);
  const target = (renderer.impactTarget ??= createImpactTarget(gl));
  gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
  if (target.size < resolution) {
    gl.bindTexture(gl.TEXTURE_2D, target.texture);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.texture, 0);
    // Conservar a precisão e a luz acima de 1 até compor as duas camadas.
    // WebGL 1 aceita RGBA com a mesma precisão do canvas de saída.
    if (target.floatingPoint) {
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA16F,
        resolution,
        resolution,
        0,
        gl.RGBA,
        gl.HALF_FLOAT,
        null,
      );
      target.floatingPoint = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    }
    if (!target.floatingPoint)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        resolution,
        resolution,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      );
    target.size = resolution;
  }
  gl.bindTexture(gl.TEXTURE_2D, null);
}

export function bindImpactSurface(renderer) {
  const { gl, impactTarget, uniforms } = renderer;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.activeTexture(gl.TEXTURE5);
  gl.bindTexture(gl.TEXTURE_2D, impactTarget.texture);
  gl.uniform1i(uniforms.uScene, 5);
  gl.uniform1f(uniforms.uSceneSize, impactTarget.size);
  gl.activeTexture(gl.TEXTURE0);
}
