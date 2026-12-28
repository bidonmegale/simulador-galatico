const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const code = fs.readFileSync('static/planet-renderer.js', 'utf8');

function environment({ webgl2 = true, reject = 0 } = {}) {
  const draws = [];
  const linked = [];
  const events = {};
  const fences = new Set();
  let pixels = 0;
  let bound;
  let now = 50;
  // Simule inclusive a compilação nativa tardia. O link sozinho não conta
  // como primeiro desenho e cada fence precisa de uma consulta posterior.
  const gl = new Proxy(
    {
      TIMEOUT_EXPIRED: 1,
      createProgram: () => ({}),
      linkProgram: (program) => linked.push(program),
      getProgramParameter: (program) => linked.indexOf(program) + 1 !== reject,
      getProgramInfoLog: () => 'Programa recusado',
      useProgram: (program) => (bound = program),
      drawArrays: () => draws.push(bound),
      isContextLost: () => false,
      fenceSync: webgl2
        ? () => {
            const fence = { pending: true };
            fences.add(fence);
            return fence;
          }
        : undefined,
      clientWaitSync(fence, flags, timeout) {
        assert.equal(timeout, 0);
        assert.equal(flags, 0);
        assert(fences.has(fence));
        if (!fence.pending) return 2;
        fence.pending = false;
        return this.TIMEOUT_EXPIRED;
      },
      deleteSync: (fence) => assert(fences.delete(fence)),
      readPixels: (x, y, width, height) => {
        assert.equal(width * height, 1);
        pixels++;
      },
    },
    {
      get(target, key) {
        if (key in target) return target[key];
        if (key.startsWith('create')) return () => ({});
        return () => {};
      },
    },
  );
  const env = {
    window: { ORBITA_PLANET_ASSETS: { surfaces: { Vênus: 'venus' } } },
    WebGLRenderingContext: function () {},
    document: {
      createElement: () => ({
        getContext: (type) => (type === (webgl2 ? 'webgl2' : 'webgl') ? gl : null),
        addEventListener: (name, callback) => (events[name] = callback),
      }),
    },
    performance: { now: () => now },
    setTimeout(callback, ms) {
      now += ms;
      queueMicrotask(callback);
    },
    Image: class {
      set src(value) {
        if (value) this.onload();
      }
    },
  };
  vm.runInNewContext(code, env);
  const renderer = new env.window.OrbitaPlanetRenderer({ deferGraphics: true });
  return { renderer, linked, draws, events, fences, pixels: () => pixels };
}

const earth = {
  id: 'earth',
  name: 'Terra',
  kind: 'planet',
  color: '#5599aa',
  radius: 6371,
  mass: 3e-6,
};

module.exports = (async () => {
  for (const webgl2 of [true, false]) {
    const { renderer, linked, draws, events, fences, pixels } = environment({ webgl2 });
    assert.equal(linked.length, 0, 'Abrir a galáxia não compila os planetas');
    const stages = [];
    await renderer.prepareSystem(null, (stage) => stages.push(stage));
    assert.deepEqual(stages, ['overview', 'exploration', 'impact']);
    assert.equal(linked.length, 3);
    assert.deepEqual(draws, linked);
    assert.equal(new Set(draws).size, 3);
    assert.equal(fences.size, 0);
    assert.equal(pixels(), webgl2 ? 0 : 3);
    assert.equal(renderer.program, renderer.overviewProgram.program);
    await renderer.prepareSystem(null);
    assert.equal(draws.length, 3, 'Voltar ao sistema reutiliza os programas');
    renderer.prepareCollision(earth, { name: 'Vênus', kind: 'planet' });
    assert(renderer.surfaceTextures.get('Vênus').ready);
    assert.equal(renderer.surfaceTextures.size, 1);
    const target = { drawImage() {} };
    renderer.draw(target, earth, 100, 100, 90);
    assert.equal(draws.at(-1), linked[1]);
    const scarred = { ...earth, environment: { craters: [{}] } };
    renderer.draw(target, scarred, 100, 100, 90);
    assert.equal(draws.at(-1), linked[2]);
    assert.equal(linked.length, 3, 'O impacto deve usar o programa já desenhado');
    events.webglcontextlost({ preventDefault() {} });
    events.webglcontextrestored();
    await new Promise(setImmediate);
    assert.equal(linked.length, 6);
    assert.deepEqual(draws.slice(-3), linked.slice(-3));
    assert.equal(fences.size, 0);
  }

  const fallback = environment({ reject: 3 });
  await fallback.renderer.prepareSystem(null);
  assert(fallback.renderer.available && fallback.renderer.impactError);
  assert.equal(fallback.draws.length, 2);
  fallback.renderer.draw(
    { drawImage() {} },
    { ...earth, environment: { craters: [{}] } },
    0,
    0,
    90,
  );
  assert.equal(fallback.linked.length, 3, 'Uma falha do driver não deve provocar recompilação');
  assert.equal(fallback.draws.at(-1), fallback.linked[1]);

  const interrupted = environment();
  const loading = interrupted.renderer.prepareSystem(null);
  interrupted.events.webglcontextlost({ preventDefault() {} });
  interrupted.events.webglcontextrestored();
  await loading;
  await new Promise(setImmediate);
  assert.equal(interrupted.linked.length, 4, 'Uma preparação obsoleta não altera o novo contexto');
  assert.equal(interrupted.renderer.program, interrupted.linked[1]);

  const { renderer } = environment();
  await renderer.prepareSystem(null);
  renderer.recordDrawCost(550, 512);
  const sizes = [];
  const screen = { drawImage: (...args) => sizes.push(args[3]) };
  renderer.draw(screen, earth, 0, 0, 300, { cinematic: true, encounter: true });
  assert(sizes[0] <= 160, 'A aproximação lenta já limita o custo do contato');
  renderer.draw(screen, earth, 0, 0, 300, { cinematic: true });
  assert(sizes[1] > sizes[0], 'A inspeção normal conserva o detalhe');
  for (let i = 0; i < 160; i++) renderer.recordDrawCost(2, 1536);
  renderer.draw(screen, earth, 0, 0, 300, { cinematic: true, encounter: true });
  assert.equal(sizes[2], 1024, 'O detalhe volta após quadros rápidos');
  console.log(
    'Primeiro impacto OK — preparação por contexto, WebGL 1 e 2, recuperação e resolução.',
  );
})();
