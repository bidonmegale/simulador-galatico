const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const code = fs.readFileSync('static/planet-renderer.js', 'utf8');

function environment({
  webgl2 = true,
  reject = 0,
  surfaces = { Vênus: 'venus' },
  delay = '',
  parallel = false,
  timeout = false,
  waitFailed = false,
} = {}) {
  const fragments = [];
  const pending = [];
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
      WAIT_FAILED: 3,
      LINK_STATUS: 4,
      getExtension(name) {
        if (parallel && name === 'KHR_parallel_shader_compile') return { COMPLETION_STATUS_KHR: 5 };
        return null;
      },
      shaderSource(shader, source) {
        if (source.includes('precision highp float;')) fragments.push(source);
      },
      createProgram: () => ({}),
      linkProgram: (program) => linked.push(program),
      getProgramParameter(program, key) {
        if (key === 5) {
          program.polls = (program.polls || 0) + 1;
          return !timeout && program.polls > 1;
        }
        assert.equal(key, this.LINK_STATUS);
        if (parallel) assert(program.polls > 1, 'O link síncrono não pode bloquear a interface');
        return ![reject].flat().includes(linked.indexOf(program) + 1);
      },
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
        if (waitFailed) return this.WAIT_FAILED;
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
    window: { ORBITA_PLANET_ASSETS: { surfaces } },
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
        if (value && value === delay) pending.push(this.onload);
        else if (value) this.onload();
      }
    },
  };
  vm.runInNewContext(code, env);
  const renderer = new env.window.OrbitaPlanetRenderer({ deferGraphics: true });
  return { renderer, linked, draws, events, fences, fragments, pending, pixels: () => pixels };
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
  for (const [webgl2, parallel] of [
    [true, true],
    [true, false],
    [false, false],
    [false, true],
  ]) {
    const { renderer, linked, draws, events, fences, pixels } = environment({ webgl2, parallel });
    assert.equal(linked.length, 0, 'Abrir a galáxia não compila os planetas');
    const stages = [];
    const opening = renderer.prepareSystem(null, (stage) => stages.push(stage));
    assert(!renderer.available, 'Ainda faltam desenhos de preparação');
    await Promise.all([opening, renderer.prepareSystem(null)]);
    assert.deepEqual(stages, ['overview', 'exploration', 'impact']);
    assert.equal(linked.length, 3);
    assert.deepEqual(draws, [linked[0], linked[1], linked[1], linked[2]]);
    assert.equal(new Set(draws).size, 3);
    assert.equal(fences.size, 0);
    assert.equal(pixels(), webgl2 ? 0 : 3);
    assert.equal(renderer.program, renderer.overviewProgram.program);
    await renderer.prepareSystem(null);
    assert.equal(draws.length, 4, 'Voltar ao sistema reutiliza os programas');
    renderer.prepareCollision(earth, { name: 'Vênus', kind: 'planet' });
    assert(renderer.surfaceTextures.get('Vênus').ready);
    assert.equal(renderer.surfaceTextures.size, 1);
    const target = { drawImage() {} };
    renderer.draw(target, earth, 100, 100, 90);
    assert.equal(draws.at(-1), linked[1]);
    const scarred = { ...earth, environment: { craters: [{}] } };
    renderer.draw(target, scarred, 100, 100, 90);
    assert.equal(draws.at(-1), linked[1], 'Uma cratera antiga não exige vapor');
    const effect = {
      born: 1000,
      power: 1,
      point: [1, 0, 0],
      tangent: [0, 1, 0],
      scale: 0.1,
      event: { time: 0 },
    };
    renderer.draw(target, earth, 100, 100, 90, { now: 1200, replayImpact: effect });
    assert.deepEqual(draws.slice(-2), [linked[1], linked[2]]);
    renderer.draw(target, earth, 100, 100, 90, {
      now: 1200,
      replayImpact: effect,
      comparison: true,
    });
    assert.equal(draws.at(-1), linked[1], 'A comparação não reutiliza o vapor do quadro anterior');
    assert.equal(linked.length, 3, 'O impacto deve usar o programa já desenhado');
    events.webglcontextlost({ preventDefault() {} });
    events.webglcontextrestored();
    await new Promise(setImmediate);
    assert.equal(linked.length, 6);
    assert.deepEqual(draws.slice(-4), [linked[3], linked[4], linked[4], linked[5]]);
    assert(renderer.available && !renderer.graphicsPreparation);
    assert.equal(fences.size, 0);
  }

  const { maps } = require('../static/assets/surfaces/manifest.json');
  const surfaces = Object.fromEntries(Object.keys(maps).map((name) => [name, name]));
  const mapped = environment({ surfaces });
  await mapped.renderer.prepareSystem(null);
  const textures = mapped.renderer.surfaceTextures;
  assert.equal(textures.size, 13);
  for (const map of textures.values()) assert(map.ready && !map.requested && !map.detailed);
  assert(!textures.has('Vênus') && !textures.has('Júpiter'));
  assert.equal(mapped.fragments.length, 3);
  const [overview, surface, volumes] = mapped.fragments;
  assert(!overview.includes('vec4 planet(') && overview.includes('vec4 stellarSurface('));
  assert(overview.includes('vec4 smallBody('));
  assert(!surface.includes('float oldTerrain'), 'O albedo pronto dispensa a geração de relevo');
  assert(surface.includes('giantWeather(') && surface.includes('earthCloudDensity('));
  assert(surface.includes('uCraterSites[i]') && surface.includes('exposedImpactMaterial('));
  assert(!surface.includes('giantEjectaVolume('), 'A superfície não compila também os volumes');
  assert(!volumes.includes('vec4 planet(') && !volumes.includes('vec4 stellarSurface('));
  assert(volumes.includes('giantEjectaVolume(') && volumes.includes('mergingWorld('));
  assert(volumes.includes('texture2D(uScene, gl_FragCoord.xy / uSceneSize)'));
  for (const radius of [5, 95]) {
    mapped.renderer.draw({ drawImage() {} }, earth, 0, 0, radius);
    assert.equal(mapped.draws.at(-1), mapped.linked[1], 'O zoom reutiliza as superfícies');
  }
  const moonMap = textures.get('Lua');
  assert.equal(mapped.renderer.surfaceMap({ name: 'Lua' }), moonMap);
  mapped.renderer.draw({ drawImage() {} }, { ...earth, name: 'Sol', kind: 'star' }, 0, 0, 110, {
    fragmentHeat: 1,
  });
  assert.equal(mapped.draws.at(-1), mapped.linked[0], 'Estrelas ampliadas usam o programa estelar');
  mapped.events.webglcontextlost({ preventDefault() {} });
  mapped.events.webglcontextrestored();
  await new Promise(setImmediate);
  assert.notEqual(mapped.renderer.surfaceTextures.get('Lua'), moonMap);
  assert.equal(mapped.renderer.surfaceTextures.size, 13);
  const restored = mapped.linked.slice(-3);
  assert.deepEqual(mapped.draws.slice(-4), [restored[0], restored[1], restored[1], restored[2]]);

  // Um mapa ausente ou lento não pode suspender a entrada nem eliminar
  // a alternativa procedural. A chegada tardia não recompila a cena.
  for (const delay of ['', 'Marte']) {
    const incomplete = environment({ surfaces: { ...surfaces, Marte: delay }, delay });
    await incomplete.renderer.prepareSystem(null);
    assert.equal(incomplete.draws.length, 4);
    assert(incomplete.fragments[1].includes('float oldTerrain'));
    if (delay) {
      assert(!incomplete.renderer.surfaceTextures.get('Marte').ready);
      incomplete.pending[0]();
      assert(incomplete.renderer.surfaceTextures.get('Marte').ready);
      await incomplete.renderer.prepareSystem(null);
      assert.equal(incomplete.linked.length, 3);
    }
  }
  for (const reject of [1, 2, 3]) {
    const original = environment({ surfaces, reject, parallel: true });
    await original.renderer.prepareSystem(null);
    assert(original.renderer.available && original.renderer.impactProgram);
    assert.equal(original.linked.length, 4);
    assert(!original.draws.includes(original.linked[reject - 1]));
    const alternate = original.fragments[reject];
    if (reject === 2) assert(alternate.includes('float oldTerrain'));
    else assert(alternate.includes('#define ORBITA_COMPATIBLE_NOISE'));
    original.renderer.draw({ drawImage() {} }, earth, 0, 0, 5);
    assert.equal(original.draws.at(-1), original.renderer.explorationProgram.program);
    assert(original.draws.slice(0, -1).includes(original.draws.at(-1)));
  }
  for (const reject of [
    [1, 2],
    [2, 3],
    [3, 4],
  ]) {
    const unsupported = environment({ surfaces, reject });
    await assert.rejects(unsupported.renderer.prepareSystem(null), /Programa recusado/);
    assert(!unsupported.renderer.available, 'O sistema não deve entrar com programas incompletos');
    assert(unsupported.renderer.graphicsDeferred && !unsupported.renderer.graphicsPreparation);
    await unsupported.renderer.prepareSystem(null);
    assert(unsupported.renderer.available, 'Um novo clique pode tentar novamente');
  }

  const stalled = environment({ parallel: true, timeout: true });
  await assert.rejects(stalled.renderer.prepareSystem(null), /não concluiu/);
  assert.equal(stalled.linked.length, 1, 'O tempo esgotado não deve acionar outro programa');
  assert.equal(stalled.draws.length, 0);
  const failed = environment({ waitFailed: true });
  await assert.rejects(failed.renderer.prepareSystem(null), /não confirmou/);
  assert.equal(failed.fences.size, 0);

  // O evento de restauração pode chegar antes da continuação da Promise.
  const interrupted = environment();
  const loading = interrupted.renderer.prepareSystem(null);
  interrupted.events.webglcontextlost({ preventDefault() {} });
  interrupted.events.webglcontextrestored();
  await loading;
  await new Promise(setImmediate);
  assert.equal(interrupted.linked.length, 4, 'Uma preparação obsoleta não altera o novo contexto');
  assert.equal(interrupted.renderer.program, interrupted.linked[1]);

  const repeated = environment({ parallel: true });
  const lose = () => repeated.events.webglcontextlost({ preventDefault() {} });
  await assert.rejects(
    repeated.renderer.prepareSystem(null, (stage) => {
      if (stage !== 'exploration') return;
      lose();
      queueMicrotask(() => repeated.events.webglcontextrestored());
    }),
    /interrompido/,
  );
  assert.equal(repeated.linked.length, 2, 'Uma segunda perda interrompe a recuperação automática');
  assert(!repeated.renderer.available && repeated.renderer.graphicsDeferred);
  await repeated.renderer.prepareSystem(null);
  assert(repeated.renderer.available);

  const disconnected = environment();
  const first = disconnected.renderer.prepareSystem(null);
  disconnected.events.webglcontextlost({ preventDefault() {} });
  await assert.rejects(first, /interrompido/);
  disconnected.events.webglcontextrestored();
  assert.equal(disconnected.linked.length, 1, 'Uma restauração tardia aguarda a próxima entrada');
  await disconnected.renderer.prepareSystem(null);
  assert(disconnected.renderer.available);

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
