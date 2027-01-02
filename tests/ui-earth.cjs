const fs = require('fs'),
  vm = require('vm'),
  assert = require('assert');
let state = {},
  clockNow = 1000;
const elements = new Map(),
  frames = [];
let companionDisks;
let streamParticles = 0;
let clipCount = 0;
let dashedOrbitPoints;
let drawingOrbit = false;
const context = new Proxy(
  {},
  {
    get: (t, p) => {
      if (p === 'measureText') return (label) => ({ width: String(label).length * 7 });
      if (p.startsWith('create')) return () => ({ addColorStop() {} });
      return (...args) => {
        if (p === 'setLineDash') drawingOrbit = args[0].join() === '2,4';
        if (drawingOrbit && (p === 'moveTo' || p === 'lineTo')) dashedOrbitPoints?.push(args);
        if (p === 'arc' && t.fillStyle === '#ffad82' && t.globalCompositeOperation === 'screen')
          companionDisks?.push(args);
        if (p === 'clip') clipCount++;
        if (p === 'arc' && ['#fffbea', '#ffb475'].includes(t.fillStyle)) streamParticles++;
        for (const a of args)
          if (typeof a === 'number') assert(Number.isFinite(a), `Invalid canvas value in ${p}`);
      };
    },
    set: (t, p, v) => {
      t[p] = v;
      return true;
    },
  },
);
function element(id = '') {
  if (elements.has(id)) return elements.get(id);
  const el = {
    id,
    width: 260,
    height: 64,
    hidden: false,
    children: [],
    style: {},
    value: id === 'body-search' ? '' : '50',
    textContent: '',
    click() {},
    focus() {},
    scrollIntoView() {},
    dataset: {},
    prepend(...nodes) {
      this.children.unshift(...nodes);
    },
    dispatchEvent(event) {
      for (const cb of this.listeners[event.type] || []) cb(event);
    },
    tagName: 'DIV',
    classList: { toggle() {} },
    setAttribute() {},
    listeners: {},
    addEventListener(type, callback) {
      (this.listeners[type] ??= []).push(callback);
    },
    append(...nodes) {
      this.children.push(...nodes);
    },
    replaceChildren(...nodes) {
      this.children = nodes;
    },
    querySelector() {
      return element('submit');
    },
    querySelectorAll() {
      return [];
    },
    getContext() {
      return context;
    },
    showModal() {
      this.hidden = false;
      this.open = true;
    },
    close() {
      this.hidden = true;
      this.open = false;
      for (const callback of this.listeners.close || []) callback();
    },
  };
  if (id) elements.set(id, el);
  return el;
}
const document = {
  body: element('document-body'),
  getElementById: element,
  createElement() {
    const node = element();
    let id = '';
    Object.defineProperty(node, 'id', {
      get: () => id,
      set(value) {
        if (id) elements.delete(id);
        id = value;
        if (id) elements.set(id, node);
      },
    });
    return node;
  },
  querySelectorAll: () => [],
  querySelector: () => null,
  activeElement: { tagName: 'BODY' },
};
const sandbox = {
  Option: class {
    constructor(text, value) {
      this.textContent = text;
      this.value = value;
    }
  },
  Event,
  document,
  window: {
    location: { protocol: 'file:' },
    innerWidth: 1440,
    innerHeight: 900,
    devicePixelRatio: 1,
    addEventListener() {},
  },
  Intl,
  Map,
  Set,
  Math,
  performance: { now: () => clockNow },
  console,
  requestAnimationFrame: (f) => frames.push(f),
  setTimeout: () => 1,
  clearTimeout() {},
  confirm: () => true,
  fetch: () => {
    throw new Error('Network access is forbidden in the standalone.');
  },
};
sandbox.window.onOrbitaReady = (app) => require('../tools/app-inspection.cjs')(app, sandbox);
vm.createContext(sandbox);
for (const name of [
  'initial-state.js',
  'comet-presets.js',
  'lab-profiles.js',
  'lab.js',
  'collisions.js',
  'local-engine.js',
  'comparison-worker.js',
  'comparison.js',
  'planet-assets.js',
  'planet-renderer.js',
  'lab-ui.js',
  'time-worker-source.js',
  'star-catalog.js',
  'galaxy-renderer.js',
  'genesis.js',
  'time-playback.js',
  'app.js',
])
  vm.runInContext(fs.readFileSync('static/' + name, 'utf8'), sandbox);
module.exports = (async () => {
  await new Promise(setImmediate);
  // The explicit requirement notice follows context loss and recovery.
  assert.equal(vm.runInContext('planetRenderer.graphicsDeferred', sandbox), true);
  vm.runInContext('updateGraphicsStatus()', sandbox);
  assert.equal(element('webgl-required').hidden, true);
  vm.runInContext('planetRenderer.available=true;updateGraphicsStatus()', sandbox);
  assert.equal(element('webgl-required').hidden, true);
  // Use the real atlas path for the panels, with a stand-in for the GPU tile.
  const beforeStar = clipCount;
  vm.runInContext(
    `(() => {
    const renderer = planetRenderer;
    const { draw, overviewCanvas } = renderer;
    const count = hits.length;
    try {
      renderer.overviewCanvas = { height: 128 };
      renderer.draw = (g, body, x, y, radius, options) => {
        options.spaceProjects = { dyson: 1 };
        return renderer.drawOverview(g, body, x, y, radius, options,
          { left: 0, bottom: 0, size: 128, span: radius * 3.2 });
      };
      drawBody(state.bodies.find(body => body.id === 'sun'),
        { x: 220, y: 180, scale: 100 }, null, performance.now(), []);
    } finally {
      hits.length = count;
      Object.assign(renderer, { draw, overviewCanvas });
    }
  })()`,
    sandbox,
  );
  assert.equal(clipCount, beforeStar, 'The stellar texture must not clip the Dyson panels');
  vm.runInContext('galaxyRenderer.starLayer={available:false};updateGraphicsStatus()', sandbox);
  assert.equal(element('webgl-required').hidden, false);
  vm.runInContext('galaxyRenderer.starLayer.available=true;updateGraphicsStatus()', sandbox);
  assert.equal(element('webgl-required').hidden, true);
  vm.runInContext(
    "viewMode='solar';planetRenderer.available=false;updateGraphicsStatus()",
    sandbox,
  );
  assert.equal(element('webgl-required').hidden, false);
  vm.runInContext("viewMode='galaxy';delete galaxyRenderer.starLayer", sandbox);
  assert.equal(element('body-list').children.length, 14);
  assert.equal(element('count').textContent, '469 corpos');
  assert.equal(vm.runInContext('state.speed', sandbox), 35);
  assert.equal(vm.runInContext('viewMode', sandbox), 'galaxy');
  assert.equal(element('galaxy-view').hidden, false);
  const beforeCenter = vm.runInContext(
    'JSON.stringify([state.time,state.speed,state.paused])',
    sandbox,
  );
  element('galaxy-center').onclick();
  assert.equal(vm.runInContext('galaxyRenderer.selected', sandbox), 'sagittarius-a-star');
  assert.equal(element('galaxy-object-name').textContent, 'Sagittarius A*');
  assert.equal(element('galaxy-black-hole-details').hidden, false);
  assert(element('galaxy-object-kind').textContent.includes('Buraco negro'));
  assert.equal(element('galaxy-enter-system').hidden, true);
  assert(element('galaxy-horizon-radius').textContent.includes('km'));
  assert(element('galaxy-black-hole-source').href.includes('eventhorizontelescope.org'));
  assert.equal(
    vm.runInContext('JSON.stringify([state.time,state.speed,state.paused])', sandbox),
    beforeCenter,
  );
  element('galaxy-horizon-guide').onchange({ target: { checked: false } });
  assert.equal(vm.runInContext('galaxyRenderer.horizonGuide', sandbox), false);
  element('galaxy-horizon-guide').onchange({ target: { checked: true } });
  element('galaxy-overview').onclick();
  element('galaxy-close-inspector').onclick();
  assert.equal(element('galaxy-inspector').hidden, true);
  // Galactic view is decorative: it changes neither the simulation nor the solar camera.
  const beforeGalaxy = vm.runInContext('JSON.stringify(localSimulation.state)', sandbox);
  const cameraBeforeGalaxy = vm.runInContext('JSON.stringify([yaw,pitch,targetDistance])', sandbox);
  for (const id of [
    'galaxy-multiplicity',
    'galaxy-spectrum',
    'galaxy-planet-count',
    'galaxy-planet-type',
  ])
    element(id).value = '';
  element('galaxy-search').value = '';
  element('open-galaxy').onclick();
  assert.equal(vm.runInContext('viewMode', sandbox), 'galaxy');
  assert.equal(element('galaxy-view').hidden, false);
  frames.shift()(900);
  assert(vm.runInContext('hits.length>0', sandbox));
  assert.equal(vm.runInContext('galaxyRenderer.builds', sandbox), 1);
  assert.equal(vm.runInContext('hits.filter(h=>h.priority===2).length', sandbox), 0);
  assert.equal(vm.runInContext('galaxyViewOptions.labels', sandbox), true);
  vm.runInContext(
    "galaxyRenderer.selected='simbad-proxima-centauri';galaxyRenderer.camera.distance=galaxyRenderer.camera.targetDistance=10000",
    sandbox,
  );
  frames.shift()(916);
  assert.equal(vm.runInContext('hits.filter(h=>h.priority===2).length', sandbox), 24);
  const marker = vm.runInContext(
    'hits.find(h=>h.priority===2&&h.id==="simbad-proxima-centauri")',
    sandbox,
  );
  const markCanvas = element('universe');
  markCanvas.setPointerCapture = () => {};
  markCanvas.listeners.pointerdown[0]({
    pointerId: 44,
    clientX: marker.x + marker.w / 2 - 3,
    clientY: marker.y,
  });
  markCanvas.listeners.pointerup[0]({
    pointerId: 44,
    clientX: marker.x + marker.w / 2 - 3,
    clientY: marker.y,
  });
  assert.equal(element('galaxy-object-name').textContent, 'Proxima Centauri');
  element('galaxy-overview').onclick();
  assert.equal(vm.runInContext('JSON.stringify(localSimulation.state)', sandbox), beforeGalaxy);
  const galaxyCameraBefore = vm.runInContext('JSON.stringify(galaxyRenderer.camera)', sandbox);
  element('universe').setPointerCapture = () => {};
  element('universe').listeners.wheel[0]({ preventDefault() {}, deltaY: 100 });
  element('universe').listeners.pointerdown[0]({ pointerId: 1, clientX: 10, clientY: 10 });
  element('universe').listeners.pointermove[0]({ pointerId: 1, clientX: 100, clientY: 100 });
  element('universe').listeners.pointerup[0]({ pointerId: 1, clientX: 100, clientY: 100 });
  vm.runInContext('selectBody(state.bodies.find(b=>b.name==="Terra").id)', sandbox);
  assert.equal(vm.runInContext('viewMode', sandbox), 'galaxy');
  assert.equal(
    vm.runInContext('JSON.stringify([yaw,pitch,targetDistance])', sandbox),
    cameraBeforeGalaxy,
  );
  assert.notEqual(
    vm.runInContext('JSON.stringify(galaxyRenderer.camera)', sandbox),
    galaxyCameraBefore,
  );
  frames.shift()(950);
  assert.equal(vm.runInContext('galaxyRenderer.builds', sandbox), 1);
  assert.equal(element('galaxy-date').textContent, element('sim-date').textContent);
  assert.equal(element('galaxy-star-list').children.length, 81);
  element('galaxy-spectrum').value = 'G';
  element('galaxy-planet-count').value = '8';
  element('galaxy-planet-type').value = 'both';
  element('galaxy-search').value = 'Sol';
  element('galaxy-planet-type').onchange();
  assert.equal(element('galaxy-filter-title').textContent, 'Filtros (3)');
  assert.equal(element('galaxy-star-list').children[0].children[1].textContent, 'Sol');
  element('galaxy-spectrum').value = 'M';
  element('galaxy-spectrum').onchange();
  assert.match(element('galaxy-star-list').children[0].textContent, /Nenhum resultado/);
  element('galaxy-clear').onclick();
  assert.equal(element('galaxy-star-list').children.length, 81);
  assert.equal(element('galaxy-filter-title').textContent, 'Filtros');
  element('galaxy-multiplicity').value = 'triple';
  element('galaxy-multiplicity').onchange();
  assert.deepEqual(
    element('galaxy-star-list')
      .children.map((row) => row.children[1].textContent)
      .sort(),
    ['Alfa Centauri', 'Gliese 667'],
  );
  assert.match(element('galaxy-catalog-count').textContent, /· 2 resultados ·/);
  element('galaxy-search').value = 'Alfa Centauri';
  element('galaxy-search').oninput();
  assert.equal(element('galaxy-star-list').children.length, 1);
  element('galaxy-star-list').children[0].onclick();
  assert.equal(element('centauri-enter').hidden, false);
  element('galaxy-multiplicity').value = 'binary';
  element('galaxy-multiplicity').onchange();
  assert.match(element('galaxy-star-list').children[0].textContent, /Nenhum resultado/);
  element('galaxy-search').value = 'Sírius B';
  element('galaxy-search').oninput();
  assert.equal(element('galaxy-star-list').children.length, 1);
  element('galaxy-star-list').children[0].onclick();
  assert.equal(element('galaxy-object-name').textContent, 'Sirius');
  assert.equal(element('galaxy-inspector').hidden, false);
  assert.equal(element('galaxy-enter-system').hidden, false);
  assert.match(element('galaxy-object-kind').textContent, /Sistema duplo/);
  element('galaxy-clear').onclick();
  assert.equal(element('galaxy-multiplicity').value, '');
  assert(element('galaxy-object-kind').textContent.includes('HYG'));
  assert(element('galaxy-object-distance').textContent.includes('anos-luz'));
  assert.equal(vm.runInContext('galaxyRenderer.camera.anchor', sandbox), 'hyg-named-0');
  assert.equal(element('centauri-enter').hidden, true);
  element('galaxy-search').value = 'alpha centauri';
  element('galaxy-search').oninput();
  assert.equal(element('galaxy-star-list').children.length, 3);
  for (const query of [
    'Proxima Centauri',
    'próxima centauro',
    'proxima centauro',
    'ALFA CENTAURI C',
    'HIP 70890',
  ]) {
    element('galaxy-search').value = query;
    element('galaxy-search').oninput();
    assert.equal(element('galaxy-star-list').children.length, 1, query);
  }
  element('galaxy-star-list').children[0].onclick();
  assert.equal(element('galaxy-object-name').textContent, 'Proxima Centauri');
  assert(element('galaxy-object-kind').textContent.includes('SIMBAD'));
  assert.equal(element('galaxy-object-spectrum').textContent, 'M5.5Ve');
  assert(element('galaxy-object-distance').textContent.includes('4,25'));
  assert.equal(element('centauri-enter').hidden, false);
  assert(element('galaxy-object-kind').textContent.includes('Sistema triplo'));
  element('galaxy-search').value = '';
  element('galaxy-search').oninput();
  const pinchBefore = vm.runInContext('galaxyRenderer.camera.targetDistance', sandbox);
  const galCanvas = element('universe');
  galCanvas.listeners.pointerdown[0]({ pointerId: 2, clientX: 100, clientY: 100 });
  galCanvas.listeners.pointerdown[0]({ pointerId: 3, clientX: 200, clientY: 100 });
  galCanvas.listeners.pointermove[0]({ pointerId: 3, clientX: 260, clientY: 110 });
  galCanvas.listeners.pointerup[0]({ pointerId: 3, clientX: 260, clientY: 110 });
  galCanvas.listeners.pointerup[0]({ pointerId: 2, clientX: 100, clientY: 100 });
  assert(vm.runInContext('galaxyRenderer.camera.targetDistance', sandbox) < pinchBefore);
  element('galaxy-neighborhood').onclick();
  assert.equal(vm.runInContext('galaxyRenderer.camera.anchor', sandbox), 'sun');
  assert.equal(element('galaxy-enter-system').hidden, false);
  element('galaxy-top').onclick();
  assert.equal(vm.runInContext('galaxyRenderer.camera.pitch', sandbox), 1.56);
  element('galaxy-overview').onclick();
  assert.equal(vm.runInContext('galaxyRenderer.camera.targetDistance', sandbox), 42000);
  element('galaxy-close-inspector').onclick();
  assert.equal(element('galaxy-inspector').hidden, true);

  await element('galaxy-pause').onclick();
  assert.equal(vm.runInContext('state.paused', sandbox), true);
  await element('galaxy-pause').onclick();
  assert.equal(vm.runInContext('state.paused', sandbox), false);

  let preparations = 0;
  sandbox.window.preparePlanetTextures = async () => {
    preparations++;
    // O último passo ocorreu oito segundos antes. Os próximos RAFs da
    // câmera usam marcas fixas que precisam permanecer no mesmo relógio.
    vm.runInContext('localSimulation.last -= 8000', sandbox);
    await vm.runInContext('poll()', sandbox);
  };
  await element('galaxy-sun').onclick();
  assert.equal(vm.runInContext('viewMode', sandbox), 'solar');
  assert.equal(element('galaxy-view').hidden, true);
  assert.equal(element('open-galaxy').hidden, true);
  assert.equal(
    vm.runInContext('localSimulation.state.time', sandbox),
    JSON.parse(beforeGalaxy).time,
  );
  element('open-galaxy').onclick();
  assert.equal(vm.runInContext('galaxyRenderer.camera.anchor', sandbox), null);
  assert.equal(vm.runInContext('galaxyRenderer.camera.distance', sandbox), 42000);
  await element('galaxy-sun').onclick();
  assert.equal(preparations, 1, 'A entrada seguinte deve reutilizar a preparação');
  delete sandbox.window.preparePlanetTextures;
  console.log(
    'Galaxy UI OK: shared date, independent 3D camera, rotation and zoom preserve the solar camera and scenario.',
  );

  const today = new Date();
  assert.equal(
    element('sim-date').textContent,
    new Intl.DateTimeFormat('pt-BR', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(
      today,
    ),
  );
  assert.equal(element('sim-clock').textContent, '00:00:00 UTC aprox.');
  assert.equal(
    vm.runInContext('simulationCalendar(.5,"2000-01-01T12:00:00Z").iso', sandbox),
    '2000-01-02T00:00:00.000Z',
  );
  assert.equal(
    vm.runInContext('simulationCalendar(59,"2000-01-01T12:00:00Z").date', sandbox),
    '29/02/2000',
  );
  assert.equal(
    vm.runInContext('simulationCalendar(366,"2000-01-01T12:00:00Z").date', sandbox),
    '01/01/2001',
  );
  assert.match(vm.runInContext('simulationCalendar(1e10).date', sandbox), /^\d{2}\/\d{2}\/\d{8}$/);

  frames.shift()(1000);
  element('body-list').children[3].onclick();
  assert.equal(element('object-name').textContent, 'Terra');
  assert.equal(element('inspector').hidden, false);
  assert.equal(element('system-nav').hidden, false);
  assert.equal(element('system-title').textContent, 'Sistema da Terra');
  assert.equal(element('body-list').children.length, 2);
  await new Promise(setImmediate);
  assert.equal(vm.runInContext('state.speed', sandbox), 2);
  assert.equal(element('speed-value').textContent, '2 dias / s');
  element('body-list').children[1].onclick();
  assert.equal(element('object-name').textContent, 'Lua');
  element('follow').onclick();
  frames.shift()(2000);
  element('real-scale').onchange({ target: { checked: true } });
  frames.shift()(3000);
  element('pause').onclick();
  await new Promise(setImmediate);

  assert.equal(element('pause').textContent, '▶');
  element('back-solar').onclick();
  frames.shift()(4000);
  await new Promise(setImmediate);
  assert.equal(vm.runInContext('state.speed', sandbox), 35);
  assert.equal(element('speed-value').textContent, '35 dias / s');
  assert.equal(element('system-nav').hidden, false);
  assert.equal(element('back-solar').textContent, '← Galáxia');
  assert.equal(element('fit-moons').hidden, true);
  element('back-solar').onclick();
  assert.equal(vm.runInContext('viewMode', sandbox), 'galaxy');
  await element('galaxy-sun').onclick();
  assert.equal(vm.runInContext('viewMode', sandbox), 'solar');
  assert.equal(element('body-list').children.length, 14);
  // Exercise real form handlers with a small in-memory FormData adapter.
  const form = element('add-form');
  form.elements = {};
  for (const key of [
    'name',
    'mass',
    'radius',
    'color',
    'a',
    'e',
    'inclination',
    'phase',
    'node',
    'arg',
    'kind',
    'mode',
    'x',
    'y',
    'z',
    'vx',
    'vy',
    'vz',
  ])
    form.elements[key] = element('field-' + key);
  form.elements.parent = element('parent-select');
  sandbox.FormData = class {
    constructor(f) {
      this.data = Object.entries(f.elements)
        .filter(([, el]) => !el.disabled)
        .map(([key, el]) => [key, String(el.value)]);
    }
    [Symbol.iterator]() {
      return this.data[Symbol.iterator]();
    }
  };
  // Friendly orbit controls preserve exact elements and handle extreme eccentricity.
  element('open-add').onclick();
  assert.equal(element('simple-orbit-fields').hidden, false);
  assert.equal(element('orbit-advanced').open, false);
  element('orbit-size').value = '1.524';
  element('orbit-size').oninput();
  element('orbit-shape').value = '.0934';
  element('orbit-shape').oninput();
  assert.equal(Number(form.elements.a.value), 1.524);
  assert.equal(Number(form.elements.e.value), 0.0934);
  form.elements.inclination.value = 125;
  form.elements.phase.value = 180;
  vm.runInContext('updateFriendlyOrbit()', sandbox);
  assert.equal(Number(element('orbit-tilt').value), 125);
  assert.equal(Number(element('orbit-start').value), 180);
  assert(element('orbit-tilt-value').textContent.includes('Sentido inverso'));
  for (const e of [0, 0.85, 0.9999])
    for (const phase of [0, 0.01, 90, 180, 359.99, 360]) {
      const point = vm.runInContext(`orbitPreviewPoint(${e},${phase})`, sandbox);
      assert(Number.isFinite(point.x) && Number.isFinite(point.y));
      assert(point.x >= 98 && point.x <= 262 && point.y >= 18 && point.y <= 182);
    }
  assert(Math.abs(vm.runInContext('orbitPreviewPoint(.9999,180).x', sandbox) - 98) < 1e-9);
  const planets = vm.runInContext(
    'state.bodies.filter(b=>b.kind==="planet").map(b=>({id:b.id,name:b.name}))',
    sandbox,
  );
  for (const planet of planets) {
    vm.runInContext(`selectBody(${JSON.stringify(planet.id)})`, sandbox);
    frames.shift()(5000);
    const previousLocalCount = element('body-list').children.length;
    element('open-add').onclick();
    assert.equal(form.elements.kind.value, 'moon');
    assert.equal(element('parent-select').value, planet.id);
    assert.equal(element('parent-select').children.length, 8);
    assert.equal(element('orbit-unit').textContent, 'km do planeta');
    form.elements.mode.value = 'orbital';
    await form.onsubmit({ preventDefault() {}, target: form });
    assert.equal(element('form-error').textContent, '');
    assert.equal(element('body-list').children.length, previousLocalCount + 1);
    assert.equal(element('object-name').textContent, 'Nova lua de ' + planet.name);
    frames.shift()(6000);
    element('back-solar').onclick();
  }
  vm.runInContext(
    `selectBody(${JSON.stringify(planets.find((b) => b.name === 'Terra').id)})`,
    sandbox,
  );
  element('open-add').onclick();
  form.elements.mode.value = 'cartesian';
  await form.onsubmit({ preventDefault() {}, target: form });
  assert.equal(element('form-error').textContent, '');
  const separation = vm.runInContext(
    'Math.hypot(...state.bodies.at(-1).position.map((v,k)=>v-state.bodies.find(b=>b.id===systemRoot).position[k]))*AU',
    sandbox,
  );
  assert(
    Math.abs(separation - 384400) < 0.001,
    'Cartesian moon positions must convert km to AU once.',
  );
  element('back-solar').onclick();
  // Searching reaches moons hidden from the overview and crosses planetary systems.
  const searchBodies = (query) => {
    element('body-search').value = query;
    element('body-search').oninput();
    return element('body-list').children;
  };
  assert.equal(searchBodies('  JUPITER  ').length, 2); // Includes the custom moon named after Júpiter.
  assert.equal(element('body-list').children[0].children[1].textContent, 'Júpiter');
  assert.equal(searchBodies('Europa').length, 1);
  assert.equal(
    element('body-list').children[0].children[1].children[0].textContent,
    'Lua de Júpiter',
  );
  element('body-list').children[0].onclick();
  assert.equal(element('object-name').textContent, 'Europa');
  assert.equal(vm.runInContext('state.bodies.find(b=>b.id===systemRoot).name', sandbox), 'Júpiter');
  assert.equal(element('body-search').value, '');
  assert.equal(element('body-search-status').hidden, true);
  assert.equal(searchBodies('Enceladus').length, 1);
  element('body-list').children[0].onclick();
  assert.equal(element('object-name').textContent, 'Enceladus');
  assert.equal(vm.runInContext('state.bodies.find(b=>b.id===systemRoot).name', sandbox), 'Saturno');
  assert.equal(searchBodies('<corpo inexistente>').length, 0);
  assert(element('body-search-status').textContent.includes('Nenhum corpo encontrado'));
  searchBodies('');
  assert.equal(element('body-search-status').hidden, true);
  assert.equal(
    element('body-list').children.length,
    vm.runInContext('viewBodies().length', sandbox),
  );
  element('back-solar').onclick();
  element('body-search').value = 'Halley';
  element('body-search').oninput();
  assert.equal(element('body-list').children.length, 1);
  element('body-list').children[0].onclick();
  assert.equal(element('object-name').textContent, 'Halley (1P)');
  vm.runInContext(
    `selectBody(${JSON.stringify(planets.find((b) => b.name === 'Saturno').id)})`,
    sandbox,
  );
  element('fit-moons').onclick();
  frames.shift()(7000);
  assert(
    vm.runInContext(
      'targetDistance>systemDistance(state.bodies.find(b=>b.id===systemRoot))',
      sandbox,
    ),
  );
  element('back-solar').onclick();
  for (const id of ['hale-bopp', '67p', 'encke', 'swift-tuttle']) {
    vm.runInContext('choosePreset("comet")', sandbox);
    assert.equal(element('famous-field').hidden, false);
    element('famous-comet').value = id;
    element('famous-comet').onchange();
    const definition = sandbox.window.ORBITA_COMETS.find((c) => c.id === id);
    assert.equal(form.elements.node.value, definition.node);
    assert.equal(form.elements.arg.value, definition.arg);
    const before = vm.runInContext('state.bodies.length', sandbox);
    await form.onsubmit({ preventDefault() {}, target: form });
    assert.equal(element('form-error').textContent, '');
    assert.equal(vm.runInContext('state.bodies.length', sandbox), before + 1);
    assert.equal(element('object-name').textContent, definition.name);
    frames.shift()(8000);
  }
  console.log(
    'Famous comet presets: all four created with orientation and eccentricity preserved.',
  );
  await vm.runInContext('api("reset")', sandbox);
  const demoEarth = vm.runInContext('state.bodies.find(b=>b.name==="Terra").id', sandbox);
  vm.runInContext(`selectBody(${JSON.stringify(demoEarth)})`, sandbox);
  assert(!fs.readFileSync('static/index.html', 'utf8').includes('id="impact-demo"'));
  await vm.runInContext(`api('impact-demo',{target:${JSON.stringify(demoEarth)}})`, sandbox);
  vm.runInContext(`enterSystem(${JSON.stringify(demoEarth)})`, sandbox);
  assert.equal(vm.runInContext('state.speed', sandbox), 0.1);
  vm.runInContext(
    'localSimulation.advance(.5);acceptState(localSimulation.request("state"))',
    sandbox,
  );
  assert.equal(element('impact-count').textContent, '1');
  assert(
    vm.runInContext('planetRenderer.activeImpacts(state.events.at(-1).survivor).length>0', sandbox),
  );
  frames.shift()(1100);
  assert(!fs.readFileSync('static/index.html', 'utf8').includes('id="impact-history-toggle"'));
  assert(fs.readFileSync('static/index.html', 'utf8').includes('id="lab-collision-action"'));
  assert(element('impact-history').children.length > 0);
  const impactSaved = vm.runInContext('JSON.parse(JSON.stringify(state))', sandbox);
  impactSaved.collisions = false;
  sandbox.impactSaved = impactSaved;
  await vm.runInContext('api("load",impactSaved)', sandbox);
  assert.equal(vm.runInContext('state.collisions', sandbox), true);
  assert.equal(element('impact-count').textContent, '1');
  assert.equal(vm.runInContext('planetRenderer.impactVisuals.size', sandbox), 0);
  console.log(
    'Impact UI OK: launch, real collision, particles render, counter, history and legacy load without replay.',
  );
  await vm.runInContext('api("reset")', sandbox);
  const jupiterId = vm.runInContext('state.bodies.find(b=>b.name==="Júpiter").id', sandbox);
  vm.runInContext(`selectBody(${JSON.stringify(jupiterId)})`, sandbox);
  await element('remove').onclick();
  await new Promise(setImmediate);
  assert.equal(element('comparison-panel').hidden, false);
  assert.equal(element('comparison-title').textContent, 'Júpiter removido');
  assert.equal(vm.runInContext('systemRoot', sandbox), null);
  assert.equal(vm.runInContext('targetDistance', sandbox), 42);
  assert.equal(element('comparison-distance').textContent, '0 km');
  vm.runInContext(
    'localSimulation.advance(30);acceptState(localSimulation.request("state"))',
    sandbox,
  );
  await new Promise(setImmediate);
  assert(vm.runInContext('comparisonTracks.get(comparisonTarget).at(-1).km>1000', sandbox));
  frames.shift()(1200);
  element('comparison-speed').onclick();
  await new Promise(setImmediate);
  assert.equal(vm.runInContext('state.paused', sandbox), false);
  assert.equal(vm.runInContext('state.speed', sandbox), 365);
  element('close-comparison').onclick();
  assert.equal(element('comparison-panel').hidden, true);
  assert.equal(vm.runInContext('orbitComparison', sandbox), null);
  console.log(
    'Removal UI OK: returns to solar view, before/after panel, growing measured deviation, acceleration control, clean close.',
  );
  await vm.runInContext('api("reset")', sandbox);
  vm.runInContext('selectBody("sun")', sandbox);
  assert.equal(element('remove').hidden, false);
  assert.equal(element('remove').textContent, '☀ Remover o Sol');
  await element('remove').onclick();
  await new Promise(setImmediate);
  assert.equal(vm.runInContext('state.bodies.some(b=>b.id==="sun")', sandbox), false);
  assert.equal(element('system-title').textContent, 'Cenário sem Sol');
  assert.equal(element('comparison-title').textContent, 'Sol removido');
  assert.equal(vm.runInContext('orbitCache.length', sandbox) >= 0, true);
  frames.shift()(1300);
  assert(vm.runInContext('orbitCache.every(o=>o.points.length===0)', sandbox));
  vm.runInContext(
    'localSimulation.advance(30);acceptState(localSimulation.request("state"))',
    sandbox,
  );
  await new Promise(setImmediate);
  assert(vm.runInContext('comparisonTracks.get(comparisonTarget).at(-1).km>1e6', sandbox));
  frames.shift()(1400);
  vm.runInContext('choosePreset("planet")', sandbox);
  assert.equal(form.elements.mode.value, 'cartesian');
  assert.equal(element('orbital-option').disabled, true);
  vm.runInContext('choosePreset("comet")', sandbox);
  assert.equal(element('famous-comet').disabled, true);
  const noSunSaved = vm.runInContext('JSON.parse(JSON.stringify(state))', sandbox);
  sandbox.noSunSaved = noSunSaved;
  await vm.runInContext('api("load",noSunSaved)', sandbox);
  frames.shift()(1500);
  assert.equal(element('system-title').textContent, 'Cenário sem Sol');
  assert.equal(element('comparison-panel').hidden, true);
  const noSunCount = vm.runInContext('state.bodies.length', sandbox);
  element('open-galaxy').onclick();
  assert(element('galaxy-sun-action').textContent.includes('sem Sol'));
  await element('galaxy-sun').onclick();
  assert.equal(vm.runInContext('state.bodies.length', sandbox), noSunCount);
  assert(!vm.runInContext('state.bodies.some(b=>b.id==="sun")', sandbox));
  await vm.runInContext('api("reset")', sandbox);
  frames.shift()(1600);
  assert.equal(element('system-title').textContent, 'Sistema Solar');
  assert(vm.runInContext('state.bodies.some(b=>b.id==="sun")', sandbox));
  console.log(
    'No-Sun UI OK: solar remove button, inertial scene render, comparison, safe creation, saved scene and reset.',
  );
  const visualEarth = vm.runInContext('state.bodies.find(b=>b.name==="Terra").id', sandbox);
  vm.runInContext(`selectBody(${JSON.stringify(visualEarth)})`, sandbox);
  await element('surface-view').onclick();
  assert.equal(element('surface-dialog').open, true);
  assert.equal(element('surface-name').textContent, 'Terra');
  const observationTime = vm.runInContext('state.time', sandbox);
  vm.runInContext('renderSurface(1000);renderSurface(1100)', sandbox);
  const tourYaw = vm.runInContext('surfaceYaw', sandbox);
  vm.runInContext('renderSurface(1200)', sandbox);
  assert(
    vm.runInContext('surfaceYaw', sandbox) > tourYaw,
    'The observatory camera must visibly orbit a stationary globe.',
  );
  element('surface-tour').onclick();
  const stillYaw = vm.runInContext('surfaceYaw', sandbox);
  vm.runInContext('renderSurface(1300)', sandbox);
  assert.equal(vm.runInContext('surfaceYaw', sandbox), stillYaw);
  element('surface-plus').onclick();
  assert(vm.runInContext('surfaceZoom', sandbox) > 1);
  element('surface-home').onclick();
  assert.equal(vm.runInContext('surfaceZoom', sandbox), 1);
  assert.equal(
    vm.runInContext('state.time', sandbox),
    observationTime,
    'Cinema controls never advance physics.',
  );
  element('surface-next').onclick();
  assert.notEqual(element('surface-name').textContent, 'Terra');
  assert(
    !vm.runInContext('planetRenderer.rotationLocks.has("earth")', sandbox),
    'Changing worlds releases the previous visual lock.',
  );
  element('surface-prev').onclick();
  assert.equal(element('surface-name').textContent, 'Terra');
  // Reopen on another body before the browser delivers the previous close.
  const observer = element('surface-dialog');
  observer.open = false;
  vm.runInContext("selected='sun'", sandbox);
  await element('surface-view').onclick();
  observer.dispatchEvent(new Event('close'));
  assert.equal(vm.runInContext('surfaceBody', sandbox), 'sun');
  assert(
    !vm.runInContext(
      'planetRenderer.rotationLocks.has(' + JSON.stringify(visualEarth) + ')',
      sandbox,
    ),
  );
  assert(element('surface-description').textContent.includes('plasma'));
  vm.runInContext('selected=' + JSON.stringify(visualEarth), sandbox);
  await element('surface-view').onclick();
  assert(!vm.runInContext('planetRenderer.rotationLocks.has("sun")', sandbox));
  element('focus-interface').onclick();
  assert(vm.runInContext('focusInterface', sandbox));
  element('focus-interface').onclick();
  assert(!vm.runInContext('focusInterface', sandbox));

  assert.equal(vm.runInContext('state.paused', sandbox), false);
  frames.shift()(1700);
  element('surface-dialog').close();
  await new Promise(setImmediate);
  assert.equal(vm.runInContext('state.paused', sandbox), false);
  await vm.runInContext('api("control",{paused:true})', sandbox);
  await element('surface-view').onclick();
  frames.shift()(1800);
  element('surface-dialog').close();
  await new Promise(setImmediate);
  assert.equal(vm.runInContext('state.paused', sandbox), true);
  console.log(
    'Surface inspector OK: body selection, visual rotation freeze, WebGL-unavailable notice, continuous clock and preserved manual pause.',
  );
  const speedBeforeLab = vm.runInContext('state.speed', sandbox);
  await vm.runInContext('labUI.open(selected)', sandbox);
  assert.equal(vm.runInContext('state.speed', sandbox), speedBeforeLab);
  assert.equal(
    element('speed-value').textContent,
    new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(speedBeforeLab) +
      ' dias / s',
  );
  assert.equal(element('lab-dialog').open, true);
  assert.equal(element('lab-name').textContent, 'Laboratório · Terra');
  await vm.runInContext('api("control",{paused:false})', sandbox);
  element('lab-pick-target').onclick();
  await new Promise(setImmediate);
  assert.equal(vm.runInContext('state.paused', sandbox), true);
  const click = (x, y) => vm.runInContext(`labUI.pickSpace(${x},${y},{yaw,pitch})`, sandbox);
  click(0, 0);
  assert(element('lab-target-status').textContent.includes('Ponto marcado'));
  const coordsBeforeDrag = [element('lab-target-lat').value, element('lab-target-lon').value];
  click(2, 2);
  assert(element('lab-target-status').textContent.includes('dentro do disco'));
  assert.deepEqual(
    [element('lab-target-lat').value, element('lab-target-lon').value],
    coordsBeforeDrag,
  );
  click(0.25, -0.1);
  const expectedZoomPick = vm.runInContext(
    `(()=>{const b=state.bodies.find(b=>b.id===selected);return window.OrbitaPlanetRenderer.pickSurface(b,.25,-.1,{time:state.time,rotationTime:planetRenderer.rotationTime(b,state.time),yaw,pitch});})()`,
    sandbox,
  );
  assert(Math.abs(Number(element('lab-target-lat').value) - expectedZoomPick.latitude) < 0.001);
  assert(Math.abs(Number(element('lab-target-lon').value) - expectedZoomPick.longitude) < 0.001);
  element('lab-target-lat').value = '-23.5';
  element('lab-target-lon').value = '-46.6';
  element('lab-target-lat').oninput();
  assert.equal(element('lab-target-lat').value, '-23.5');
  element('lab-center-target').onclick();
  frames.shift()(1900);
  element('lab-diameter').value = 10;
  element('lab-density').value = 3000;
  element('lab-speed').value = 20;
  await element('lab-meteor-form').onsubmit({ preventDefault() {} });
  assert.equal(element('lab-error').textContent, '');
  assert.equal(vm.runInContext('state.paused', sandbox), false);
  const pendingProjectile = vm.runInContext('state.bodies.at(-1).id', sandbox);
  assert(
    vm
      .runInContext(
        'state.bodies.find(b=>b.name==="Terra").environment.experiments.at(-1).description',
        sandbox,
      )
      .includes('-23.50'),
  );
  // O meteoro já na atmosfera não deve alterar o relógio da cena.
  assert(
    vm.runInContext(
      `(() => {
    const trial = JSON.parse(JSON.stringify(state));
    const meteor = trial.bodies.pop();
    const earth = trial.bodies.find(b => b.id === meteor.parent);
    meteor.position = [...earth.position];
    meteor.position[0] += (earth.radius + meteor.radius + 20) / 149597870.7;
    meteor.velocity = [...earth.velocity];
    meteor.velocity[0] -= 20 * 86400 / 149597870.7;
    const baseline = localSimulation.playbackSpeed(trial, 0.1);
    trial.bodies.push(meteor);
    return baseline > 0 && localSimulation.playbackSpeed(trial, 0.1) === baseline;
  })()`,
      sandbox,
    ),
  );
  frames.shift()(1950);
  vm.runInContext(
    'localSimulation.advance(.5);acceptState(localSimulation.request("state"))',
    sandbox,
  );
  frames.shift()(1990);
  assert(
    vm.runInContext(
      'planetRenderer.hasActiveEffects(state.bodies.find(b=>b.name==="Terra").id)',
      sandbox,
    ),
  );
  assert(
    vm.runInContext(
      '(()=>{const e=state.bodies.find(b=>b.name==="Terra").environment.experiments.at(-1);return e.after.population<e.before.population;})()',
      sandbox,
    ),
  );

  // Impacts continue in the main scene without a second camera or magnification.
  vm.runInContext(
    'savedDraw=planetRenderer.draw;savedAvailable=planetRenderer.available;planetRenderer.available=true;planetRenderer.draw=(g,b,x,y,r,options)=>{window.cinemaOptions=options;return true;}',
    sandbox,
  );
  frames.shift()(2001);
  assert.equal(sandbox.window.cinemaOptions.zoom, undefined);
  assert.equal(sandbox.window.cinemaOptions.yaw, vm.runInContext('yaw', sandbox));
  assert.equal(sandbox.window.cinemaOptions.pitch, vm.runInContext('pitch', sandbox));
  vm.runInContext(
    'planetRenderer.draw=savedDraw;planetRenderer.available=savedAvailable;',
    sandbox,
  );

  assert.equal(element('impact-report').hidden, false);
  element('impact-focus').onclick();
  assert(element('surface-dialog').open);
  const centered = () =>
    vm.runInContext(
      `(()=>{
  const b=state.bodies.find(b=>b.id===surfaceBody),site=b.environment.craters.at(-1),R=window.OrbitaPlanetRenderer;
  const p=R.surfaceCoordinates(b,site.normal,site.time);
  return R.surfaceProjection(b,p.latitude,p.longitude,{rotationTime:impactRotation,yaw:surfaceYaw,pitch:surfacePitch})[2]>.99999;
 })()`,
      sandbox,
    );
  assert(centered());
  const arrival = vm.runInContext('state.time', sandbox);
  element('impact-details').open = true;
  await element('impact-hour').onclick();
  assert(centered() && Math.abs(vm.runInContext('state.time', sandbox) - arrival - 1 / 24) < 1e-8);
  assert(element('impact-changes').children.length >= 3);
  assert.equal(element('impact-undo').hidden, false);
  await element('impact-undo').onclick();
  assert.equal(vm.runInContext('state.time', sandbox), arrival);
  element('impact-details').open = false;
  element('surface-dialog').close();
  await new Promise(setImmediate);
  console.log('Impact observer OK: real contact, shared clock, comparison, hour skip and undo.');
  await element('lab-undo').onclick();
  assert.equal(element('impact-report').hidden, true);
  assert(
    !vm.runInContext(
      'state.bodies.some(b=>b.id===' + JSON.stringify(pendingProjectile) + ')',
      sandbox,
    ),
  );
  assert(
    !vm.runInContext(
      'planetRenderer.hasActiveEffects(state.bodies.find(b=>b.name==="Terra").id)',
      sandbox,
    ),
  );
  // Finishing a selection restores running time, and preserves a manual pause.
  await vm.runInContext('api("control",{paused:false})', sandbox);
  element('lab-pick-target').onclick();
  await new Promise(setImmediate);
  element('lab-pick-target').onclick();
  await new Promise(setImmediate);
  assert.equal(vm.runInContext('state.paused', sandbox), false);
  await vm.runInContext('api("control",{paused:true})', sandbox);
  element('lab-pick-target').onclick();
  await new Promise(setImmediate);
  element('lab-pick-target').onclick();
  await new Promise(setImmediate);
  assert.equal(vm.runInContext('state.paused', sandbox), true);
  console.log(
    'Meteor target UI OK: orbital surface picking, off-globe rejection, editable coordinates, targeted launch, impact effects, pause restoration and undo without replay.',
  );
  const originalMass = vm.runInContext('state.bodies.find(b=>b.name==="Terra").mass', sandbox);
  await element('lab-sphere-form').onsubmit({ preventDefault() {} });
  assert.equal(element('lab-error').textContent, '');
  assert(vm.runInContext('state.bodies.find(b=>b.name==="Terra").mass', sandbox) > originalMass);
  assert.equal(
    vm.runInContext(
      'state.bodies.find(b=>b.name==="Terra").environment.added_water_liters',
      sandbox,
    ),
    1e18,
  );
  assert.equal(element('lab-undo').disabled, false);
  await element('lab-step').onclick();
  await element('lab-undo').onclick();
  assert.equal(
    vm.runInContext('state.bodies.find(b=>b.name==="Terra").mass', sandbox),
    originalMass,
  );
  assert.equal(element('lab-undo').disabled, true);
  element('lab-dialog').close();
  await new Promise(setImmediate);
  assert.equal(vm.runInContext('state.speed', sandbox), speedBeforeLab);
  assert.equal(vm.runInContext('state.paused', sandbox), true);
  vm.runInContext(`selectBody(${JSON.stringify(visualEarth)})`, sandbox);
  await vm.runInContext('labUI.open(selected)', sandbox);
  assert.equal(element('lab-game-panel').hidden, false);
  assert.equal(element('game-population').textContent, '8.000.000.000');
  // Exercise the app's worker transport with an isolated VM running the real worker source.
  let timeWorkers = 0,
    timeProgress = 0,
    timeTerminated = 0;
  const workerSources = new Map();
  sandbox.Blob = class {
    constructor(parts) {
      this.source = parts.join('');
    }
  };
  sandbox.URL = {
    createObjectURL(blob) {
      const id = 'clock-' + workerSources.size;
      workerSources.set(id, blob.source);
      return id;
    },
    revokeObjectURL(id) {
      workerSources.delete(id);
    },
  };
  sandbox.Worker = class {
    constructor(url) {
      timeWorkers++;
      this.source = workerSources.get(url);
    }
    postMessage(data) {
      const child = {
        performance: { now: () => clockNow },
        postMessage: (result) => {
          if (result.progress) timeProgress++;
          this.onmessage({ data: result });
        },
      };
      child.self = child;
      vm.createContext(child);
      vm.runInContext(this.source, child);
      child.onmessage({ data });
    }
    terminate() {
      timeTerminated++;
    }
  };
  const orbitalTimeBeforeGame = vm.runInContext('state.time', sandbox);
  element('game-years').value = 1000;
  await element('game-evolve-form').onsubmit({ preventDefault() {} });
  assert.equal(element('lab-error').textContent, '');
  assert(
    vm.runInContext(
      'state.bodies.find(b=>b.name==="Terra").environment.civilization.population',
      sandbox,
    ) > 8e9,
  );
  assert.equal(vm.runInContext('state.time', sandbox) - orbitalTimeBeforeGame, 365250);
  assert.equal(element('lab-date').textContent, element('sim-date').textContent);
  assert.equal(element('lab-clock').textContent, element('sim-clock').textContent);
  assert.equal(
    vm.runInContext(
      'state.bodies.find(b=>b.name==="Marte").environment.civilization.years',
      sandbox,
    ),
    1000,
  );
  assert.equal(element('game-evolve-submit').textContent, 'Avançar');
  frames.shift()(6500);
  await element('lab-undo').onclick();
  assert.equal(element('game-population').textContent, '8.000.000.000');
  assert.equal(vm.runInContext('state.time', sandbox), orbitalTimeBeforeGame);
  assert.equal(element('lab-date').textContent, element('sim-date').textContent);
  element('lab-dialog').close();

  const calendarBeforeGalaxy = vm.runInContext('JSON.parse(JSON.stringify(state))', sandbox);
  element('open-galaxy').onclick();
  element('galaxy-years').value = 1000;
  await element('galaxy-step').onclick();
  assert.equal(element('galaxy-step').textContent, 'Avançar tempo');
  assert.equal(element('galaxy-step').disabled, false);
  assert.equal(vm.runInContext('state.time', sandbox) - calendarBeforeGalaxy.time, 365250);
  assert.equal(element('galaxy-date').textContent, element('sim-date').textContent);
  assert.equal(
    vm.runInContext(
      'state.bodies.find(b=>b.name==="Marte").environment.civilization.years',
      sandbox,
    ),
    1000,
  );
  frames.shift()(6600);
  assert.equal(vm.runInContext('galaxyRenderer.lastDays', sandbox), 365250);
  sandbox.galaxyRestore = calendarBeforeGalaxy;
  await vm.runInContext('api("load",galaxyRestore)', sandbox);
  await element('galaxy-sun').onclick();
  console.log(
    'Galaxy time UI OK: background worker jump, shared calendar, all worlds, renderer phase and released controls.',
  );
  vm.runInContext('selectBody(state.bodies.find(b=>b.name==="Marte").id)', sandbox);
  await vm.runInContext('labUI.open(selected)', sandbox);
  const marsYears = () =>
    vm.runInContext(
      'state.bodies.find(b=>b.name==="Marte").environment.civilization.years',
      sandbox,
    );
  const marsYearsBeforeJump = marsYears();
  await element('game-evolve-form').onsubmit({ preventDefault() {} });
  assert.equal(element('lab-error').textContent, '');
  assert.equal(marsYears(), marsYearsBeforeJump + 1000);
  await element('lab-undo').onclick();
  assert.equal(marsYears(), marsYearsBeforeJump);
  element('lab-dialog').close();
  assert.equal(timeWorkers, 3);
  assert.equal(timeTerminated, 3);
  assert(timeProgress >= 30);
  assert.equal(workerSources.size, 0);
  console.log(
    'Civilization UI OK: metrics, Earth and Mars evolution, integrated orbital calendar and undo. (Mock DOM.)',
  );
  vm.runInContext('selectBody("sun")', sandbox);
  await vm.runInContext('labUI.open(selected)', sandbox);
  assert.equal(element('lab-experiments').hidden, true);
  assert.equal(element('lab-game-panel').hidden, true);
  assert.equal(element('lab-temperature').textContent, '—');
  console.log(
    'Planetary lab UI OK: water changes mass, advance, undo restores scenario, stars excluded. (Mock DOM.)',
  );
  for (const name of ['Júpiter', 'Saturno', 'Urano', 'Netuno']) {
    sandbox.giantName = name;
    vm.runInContext('selectBody(state.bodies.find(b=>b.name===giantName).id)', sandbox);
    await vm.runInContext('labUI.open(selected)', sandbox);
    assert.equal(element('lab-experiments').hidden, false);
    assert.equal(element('lab-sphere-action').hidden, true);
    assert.equal(element('lab-giant-action').hidden, false);
    assert.equal(element('lab-temperature-label').textContent, 'Temperatura a 1 bar');
    assert.match(
      element('game-factors').children.at(-1).children[0].textContent,
      /^Gravidade · .* m\/s²/,
    );
    assert(element('lab-water-detail').textContent.includes('H₂'));
    const previousTemperature = vm.runInContext(
      'state.bodies.find(b=>b.name===giantName).environment.temperature_k',
      sandbox,
    );
    element('lab-probe-pressure').value = 10;
    await element('lab-giant-form').onsubmit({ preventDefault() {} });
    assert.equal(element('lab-error').textContent, '');
    assert.equal(element('lab-pressure').textContent, '10 bar');
    assert.equal(
      vm.runInContext(
        'state.bodies.find(b=>b.name===giantName).environment.temperature_k',
        sandbox,
      ),
      previousTemperature,
    );
    frames.shift()(7000);
    await element('lab-undo').onclick();
    assert.equal(element('lab-pressure').textContent, '1 bar');
    element('lab-dialog').close();
  }
  sandbox.rockyName = 'Marte';
  vm.runInContext('selectBody(state.bodies.find(b=>b.name===rockyName).id)', sandbox);
  await vm.runInContext('labUI.open(selected)', sandbox);
  assert.equal(element('lab-sphere-action').hidden, false);
  assert.equal(element('lab-giant-action').hidden, true);
  assert.equal(element('lab-temperature-label').textContent, 'Temperatura agora');
  element('lab-dialog').close();
  console.log(
    'Giant laboratory UI OK: all four planets, probe controls, appropriate metrics, undo, render and return to rocky controls. (Mock DOM.)',
  );
  vm.runInContext('home()', sandbox);
  form.elements.replace = element('replace-select');
  element('open-add').onclick();
  assert.equal(element('replace-field').hidden, false);
  const earthId = vm.runInContext('state.bodies.find(b=>b.name==="Terra").id', sandbox);
  element('replace-select').value = earthId;
  vm.runInContext('choosePreset("black_hole")', sandbox);
  element('replace-select').onchange();
  assert.equal(element('orbital-fields').hidden, true);
  await form.onsubmit({ preventDefault() {}, target: form });
  assert.equal(element('form-error').textContent, '');
  assert.equal(
    vm.runInContext('state.bodies.find(b=>b.id===' + JSON.stringify(earthId) + ').kind', sandbox),
    'black_hole',
  );
  frames.shift()(8000);
  assert.equal(element('object-kind').textContent, 'Buraco negro');
  console.log(
    'Replacement UI OK: action selection, hidden orbital fields, black hole replacement and rendering. (Mock DOM.)',
  );
  console.log(
    'All eight planetary systems and moon creation form: passed (mock DOM, real browser physics engine).',
  );
  console.log(
    'Earth system UI OK: enter Earth, select Moon, follow, render, pause, back to Solar System. (Mock DOM.)',
  );
  // Explore all systems through the actual catalog action, preserving editable snapshots.
  await vm.runInContext("api('reset').then(()=>api('load',state))", sandbox);
  await vm.runInContext("api('lab-step',{days:10})", sandbox);
  const solarOriginal = vm.runInContext('JSON.stringify(state.bodies)', sandbox);
  element('open-galaxy').onclick();
  vm.runInContext("selectGalaxyStar('hyg-named-0')", sandbox);
  await element('galaxy-enter-system').onclick();
  assert.equal(
    vm.runInContext('state.bodies.map(b=>b.name).join(",")', sandbox),
    'Sirius A,Sirius B',
  );
  assert.equal(vm.runInContext('state.bodies[1].binary_companion', sandbox), true);
  await new Promise(setImmediate);
  assert.equal(vm.runInContext('state.speed', sandbox), 400);
  frames.shift()(8900);
  assert.equal(vm.runInContext('adaptiveSpeedLimit(state)', sandbox), 400);
  assert.equal(vm.runInContext('hits.length', sandbox), 2);
  await vm.runInContext("api('lab-step',{days:10})", sandbox);
  const siriusAfterStep = vm.runInContext('JSON.stringify(state.bodies)', sandbox);
  element('open-galaxy').onclick();
  await element('galaxy-sun').onclick();
  element('open-galaxy').onclick();
  vm.runInContext("selectGalaxyStar('hyg-named-0')", sandbox);
  await element('galaxy-enter-system').onclick();
  await new Promise(setImmediate);
  assert.equal(vm.runInContext('state.speed', sandbox), 400);
  assert.equal(vm.runInContext('JSON.stringify(state.bodies)', sandbox), siriusAfterStep);
  element('open-galaxy').onclick();
  element('galaxy-search').value = 'Gamma Cephei';
  element('galaxy-multiplicity').value = 'binary';
  element('galaxy-planet-count').value = '1';
  element('galaxy-search').oninput();
  assert.equal(element('galaxy-star-list').children.length, 1);
  element('galaxy-star-list').children[0].onclick();
  assert.match(element('galaxy-system-summary').textContent, /gam Cep b/);
  await element('galaxy-enter-system').onclick();
  await new Promise(setImmediate);
  assert.equal(vm.runInContext('state.speed', sandbox), 400);
  assert.equal(
    vm.runInContext('state.bodies.map(b=>b.name).join(",")', sandbox),
    'Gamma Cephei A,gam Cep b,Gamma Cephei B',
  );
  vm.runInContext('selectBody(state.bodies[1].id)', sandbox);
  const skyCanvas = element('surface-canvas');
  const oldSize = [skyCanvas.width, skyCanvas.height];
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    skyCanvas.width = sandbox.window.innerWidth = width;
    skyCanvas.height = sandbox.window.innerHeight = height;
    companionDisks = [];
    await element('surface-view').onclick();
    vm.runInContext('renderSurface(8950)', sandbox);
    const { cx, cy, radius } = vm.runInContext(
      `observatoryFrame(state.bodies[1],${width},${height},1)`,
      sandbox,
    );
    assert(
      companionDisks.some(
        ([x, y, r]) =>
          x > r &&
          y > r &&
          x < width - r &&
          y < height - r &&
          Math.hypot(cx - x, cy - y) > radius + r,
      ),
      JSON.stringify({ width, height, cx, cy, radius, companionDisks }),
    );
    companionDisks = undefined;
    element('surface-dialog').close();
    await new Promise(setImmediate);
  }
  [skyCanvas.width, skyCanvas.height] = oldSize;
  sandbox.window.innerWidth = 1440;
  sandbox.window.innerHeight = 900;
  element('open-galaxy').onclick();
  element('galaxy-clear').onclick();
  element('galaxy-search').value = 'Gliese 667';
  element('galaxy-multiplicity').value = 'triple';
  element('galaxy-planet-count').value = '2';
  element('galaxy-search').oninput();
  assert.equal(element('galaxy-star-list').children.length, 1);
  element('galaxy-star-list').children[0].onclick();
  assert.match(element('galaxy-system-summary').textContent, /GJ 667 C b.*GJ 667 C c/);
  element('galaxy-clear').onclick();
  element('galaxy-search').value = 'explorável';
  element('galaxy-search').oninput();
  assert.equal(element('galaxy-star-list').children.length, 81);
  const sample = JSON.parse(
    vm.runInContext(
      'JSON.stringify(window.ORBITA_STAR_CATALOG.planetary_systems.filter(s=>!s.import_batch||["GJ 667 C","Kepler-22","K2-18","HR 8799"].includes(s.host)))',
      sandbox,
    ),
  );
  for (const system of sample) {
    if (vm.runInContext('viewMode', sandbox) !== 'galaxy') element('open-galaxy').onclick();
    vm.runInContext('selectGalaxyStar(' + JSON.stringify(system.star_id) + ')', sandbox);
    const centauri = system.star_id === 'simbad-proxima-centauri';
    const triple = centauri || system.host === 'GJ 667 C';
    const title = centauri ? 'Alfa Centauri' : triple ? 'Gliese 667' : system.name;
    const enter = element(centauri ? 'centauri-enter' : 'galaxy-enter-system');
    assert.equal(enter.hidden, false);
    assert.equal(element('galaxy-system-details').hidden, false);
    const phaseBefore = vm.runInContext('galaxyDays()', sandbox);
    if (triple) {
      element('real-scale').onchange({ target: { checked: false } });
      if (centauri) vm.runInContext("selectGalaxyStar('hyg-named-3')", sandbox);
      assert.equal(enter.hidden, false);
    }
    await enter.onclick();
    if (triple) {
      frames.shift()(9000);
      assert.equal(vm.runInContext('state.speed', sandbox), 400);
      assert.equal(element('stellar-view').hidden, false);
      const markers = JSON.parse(vm.runInContext('JSON.stringify(hits)', sandbox));
      assert.equal(markers.length, 3);
      for (const marker of markers) {
        assert(
          markers.every(
            (other) =>
              marker === other ||
              Math.hypot(marker.x - other.x, marker.y - other.y) > marker.r + other.r,
          ),
        );
      }
      const tertiary = markers.find((m) => m.id === 'stellar-companion-2');
      element('universe').listeners.wheel[0]({
        deltaY: -50,
        clientX: tertiary.x,
        clientY: tertiary.y,
        preventDefault() {},
      });
      frames.shift()(9050);
      assert.equal(element('stellar-view').value, tertiary.id);
      assert(vm.runInContext('adaptiveSpeedLimit(state)<1', sandbox));
      const local = JSON.parse(vm.runInContext('JSON.stringify(hits)', sandbox));
      assert.equal(local.length, 5);
      assert.deepEqual(
        new Set(local.map((point) => point.id)),
        new Set([
          'sun',
          'stellar-companion-1',
          'stellar-companion-2',
          system.star_id + '-planet-0',
          system.star_id + '-planet-1',
        ]),
      );
      assert(
        local.every(
          (point) =>
            point.x > 0 &&
            point.y > 0 &&
            point.x < sandbox.window.innerWidth &&
            point.y < sandbox.window.innerHeight,
        ),
      );
      vm.runInContext('zoom(10)', sandbox);
      frames.shift()(9070);
      assert.equal(element('stellar-view').value, 'all');
      vm.runInContext("selectBody('stellar-companion-2')", sandbox);
      assert.equal(element('explore-planets').hidden, false);
      element('explore-planets').onclick();
      frames.shift()(9080);
      assert.equal(element('stellar-view').value, tertiary.id);
      for (const mode of ['pair', 'stellar-companion-2', 'all']) {
        element('stellar-view').value = mode;
        element('stellar-view').onchange();
        frames.shift()(9100);
        if (mode === 'stellar-companion-2')
          assert(vm.runInContext("hits.some(h=>h.id===state.system_id+'-planet-0')", sandbox));
      }
    }
    assert(
      Math.abs(vm.runInContext('galaxyDays()', sandbox) - phaseBefore) < 1e-8,
      'Switching systems must preserve the galactic phase',
    );
    assert.equal(vm.runInContext('viewMode', sandbox), 'solar');
    assert.equal(vm.runInContext('state.system_id', sandbox), system.star_id);
    assert.equal(
      vm.runInContext('state.bodies.length', sandbox),
      system.planets.length + (triple ? 3 : 1),
    );
    assert.equal(element('system-title').textContent, 'Sistema de ' + title);
    assert.equal(element('back-solar').textContent, '← Galáxia');
    assert.equal(element('system-nav').hidden, false);
    const id = vm.runInContext("state.bodies.find(body=>body.kind==='planet').id", sandbox);
    vm.runInContext('selectBody(' + JSON.stringify(id) + ')', sandbox);
    assert.equal(element('back-solar').textContent, '← ' + title);
    element('back-solar').onclick();
    assert.equal(vm.runInContext('viewMode', sandbox), 'solar');
    assert.equal(element('back-solar').textContent, '← Galáxia');
    element('back-solar').onclick();
    assert.equal(vm.runInContext('viewMode', sandbox), 'galaxy');
    await enter.onclick();
    vm.runInContext('selectBody(' + JSON.stringify(id) + ')', sandbox);
    assert(
      element('object-data').children.some(
        (row) => row.children[0].textContent === 'Dados de referência',
      ),
    );
    await vm.runInContext("api('lab-step',{days:.2})", sandbox);
  }
  await vm.runInContext("api('remove',{id:state.bodies[1].id})", sandbox);
  const edited = vm.runInContext('JSON.stringify(state.bodies)', sandbox);
  element('open-galaxy').onclick();
  await element('galaxy-sun').onclick();
  assert.deepEqual(
    JSON.parse(vm.runInContext('JSON.stringify(state.bodies)', sandbox)),
    JSON.parse(solarOriginal),
  );
  element('open-galaxy').onclick();
  vm.runInContext('selectGalaxyStar(' + JSON.stringify(sample.at(-1).star_id) + ')', sandbox);
  await element('galaxy-enter-system').onclick();
  assert.deepEqual(
    JSON.parse(vm.runInContext('JSON.stringify(state.bodies)', sandbox)),
    JSON.parse(edited),
  );
  let exported;
  sandbox.Blob = Blob;
  sandbox.URL = {
    createObjectURL(blob) {
      exported = blob;
      return 'blob:test';
    },
    revokeObjectURL() {},
  };
  await element('save').onclick();
  const bundle = JSON.parse(await exported.text());
  const savedGalaxyPhase = vm.runInContext('galaxyDays()', sandbox);
  assert.equal(bundle.exploration.galaxy_days, savedGalaxyPhase);
  assert.equal(bundle.system_id, sample.at(-1).star_id);
  assert(bundle.exploration.systems.length >= sample.length);
  await vm.runInContext("api('reset');visitedSystems.clear()", sandbox);
  await element('file').onchange({
    target: { files: [{ size: exported.size, text: () => exported.text() }], value: 'saved.json' },
  });
  assert.deepEqual(
    JSON.parse(vm.runInContext('JSON.stringify(state.bodies)', sandbox)),
    JSON.parse(edited),
  );
  assert(vm.runInContext('visitedSystems.size', sandbox) >= sample.length);
  assert.equal(vm.runInContext('galaxyDays()', sandbox), savedGalaxyPhase);
  element('open-galaxy').onclick();
  await element('galaxy-sun').onclick();
  assert.deepEqual(
    JSON.parse(vm.runInContext('JSON.stringify(state.bodies)', sandbox)),
    JSON.parse(solarOriginal),
  );
  console.log(
    'Exoplanet UI OK: curated and representative new catalog destinations, explorer search, source panels, real scenario entry, provenance and preserved Solar System / edits on return.',
  );

  // Playback belongs to the user, including across the loader used by system travel.
  for (const paused of [false, true]) {
    sandbox.playbackPause = paused;
    await vm.runInContext("api('control',{paused:playbackPause,speed:7.25})", sandbox);
    vm.runInContext("home();enterGalaxy();selectGalaxyStar('simbad-proxima-centauri')", sandbox);
    await element('centauri-enter').onclick();
    const checkPlayback = (speed = 7.25) => {
      assert.equal(vm.runInContext('state.paused', sandbox), paused);
      assert.equal(vm.runInContext('state.speed', sandbox), speed);
      assert.equal(
        element('speed-value').textContent,
        new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(speed) + ' dias / s',
      );
    };
    await new Promise(setImmediate);
    checkPlayback(400);
    frames.shift()(clockNow + 1000);
    const pairMarkers = () =>
      JSON.parse(
        vm.runInContext(
          "JSON.stringify(hits.filter(h=>h.id==='sun'||h.id==='stellar-companion-1'))",
          sandbox,
        ),
      );
    const initialPair = pairMarkers();
    assert.equal(initialPair.length, 2);
    const overviewLimit = vm.runInContext('adaptiveSpeedLimit(state)', sandbox);
    assert.equal(overviewLimit, 400);
    const entryTime = vm.runInContext('state.time', sandbox);
    for (let tick = 0; tick < 20; tick++) {
      clockNow += 100;
      await vm.runInContext("api('state')", sandbox);
    }
    frames.shift()(clockNow + 1000);
    for (const start of initialPair) {
      const end = pairMarkers().find((marker) => marker.id === start.id);
      const pixels = Math.hypot(end.x - start.x, end.y - start.y);
      assert(paused ? pixels < 0.01 : pixels > 2, String(pixels));
    }
    const advanced = vm.runInContext('state.time', sandbox) - entryTime;
    if (paused) assert.equal(advanced, 0);
    else assert(Math.abs(advanced - 2 * overviewLimit) < 1e-6, String(advanced));
    element('adaptive-time').onchange({ target: { checked: false } });
    if (!paused) {
      element('stellar-view').value = 'stellar-companion-2';
      element('stellar-view').onchange();
      await new Promise(setImmediate);
      function captureOrbits() {
        dashedOrbitPoints = [];
        frames.shift()(clockNow + 2000);
        const points = dashedOrbitPoints;
        dashedOrbitPoints = undefined;
        assert.equal(points.length, 2 * 241);
        return points;
      }
      for (const speed of [500, 1000]) {
        await vm.runInContext(`api('control',{speed:${speed}})`, sandbox);
        const start = captureOrbits();
        const time = vm.runInContext('state.time', sandbox);
        clockNow += 100;
        await vm.runInContext("api('state')", sandbox);
        const end = captureOrbits();
        assert(
          Math.abs(vm.runInContext('state.time', sandbox) - time - speed / 10) < 1e-6,
          String(vm.runInContext('state.time', sandbox) - time),
        );
        const drift = Math.max(
          ...start.map(([x, y], i) => Math.hypot(x - end[i][0], y - end[i][1])),
        );
        assert(drift < 0.01, `Órbitas de Próxima a ${speed} dias/s deslocaram ${drift} px`);
      }
      element('stellar-view').value = 'all';
      element('stellar-view').onchange();
      await new Promise(setImmediate);
      await vm.runInContext("api('control',{speed:400})", sandbox);
    }
    assert.equal(vm.runInContext('adaptiveSpeedLimit(state)', sandbox), 400);
    element('adaptive-time').onchange({ target: { checked: true } });
    vm.runInContext('selectBody(state.bodies.find(b=>b.kind==="planet").id)', sandbox);
    await new Promise(setImmediate);
    checkPlayback(2);
    await vm.runInContext("api('control',{speed:7.25})", sandbox);
    await vm.runInContext('labUI.open(selected)', sandbox);
    checkPlayback();
    await element('lab-play').onclick();
    assert.equal(vm.runInContext('state.speed', sandbox), 7.25);
    await element('lab-play').onclick();
    checkPlayback();
    element('lab-pick-target').onclick();
    await new Promise(setImmediate);
    assert.equal(vm.runInContext('state.paused', sandbox), true);
    assert.equal(vm.runInContext('state.speed', sandbox), 7.25);
    element('lab-dialog').close();
    await new Promise(setImmediate);
    checkPlayback();
    await vm.runInContext('labUI.open(selected)', sandbox);
    await element('lab-sphere-form').onsubmit({ preventDefault() {} });
    checkPlayback();
    await element('lab-undo').onclick();
    checkPlayback();
    element('lab-pick-target').onclick();
    await new Promise(setImmediate);
    element('lab-diameter').value = 1;
    element('lab-density').value = 3000;
    element('lab-speed').value = 20;
    await element('lab-meteor-form').onsubmit({ preventDefault() {} });
    await element('lab-undo').onclick();
    checkPlayback();
    element('lab-dialog').close();
    await new Promise(setImmediate);
    checkPlayback();
    // Closing immediately during asynchronous opening must not change the clock.
    const opening = vm.runInContext('labUI.open(selected)', sandbox);
    element('lab-dialog').close();
    await opening;
    await new Promise(setImmediate);
    checkPlayback();
    await element('surface-view').onclick();
    checkPlayback();
    const lockedRotation = vm.runInContext(
      'planetRenderer.rotationTime(state.bodies.find(b=>b.id===surfaceBody),state.time)',
      sandbox,
    );
    await vm.runInContext("api('lab-step',{days:.01})", sandbox);
    assert.equal(
      vm.runInContext(
        'planetRenderer.rotationTime(state.bodies.find(b=>b.id===surfaceBody),state.time)',
        sandbox,
      ),
      lockedRotation,
    );
    element('surface-dialog').close();
    await new Promise(setImmediate);
    checkPlayback();
    vm.runInContext('home()', sandbox);
    await new Promise(setImmediate);
    checkPlayback(400);
    await vm.runInContext("api('control',{speed:7.25})", sandbox);
    vm.runInContext('enterGalaxy()', sandbox);
    checkPlayback();
    await element('galaxy-sun').onclick();
    await new Promise(setImmediate);
    checkPlayback(35);
    vm.runInContext('enterGalaxy()', sandbox);
    await element('galaxy-pause').onclick();
    assert.equal(vm.runInContext('state.speed', sandbox), 35);
    await element('galaxy-pause').onclick();
    checkPlayback(35);
    await element('galaxy-sun').onclick();
    vm.runInContext('selectBody(state.bodies.find(b=>b.kind==="planet").id);home()', sandbox);
    await new Promise(setImmediate);
    checkPlayback(35);
  }
  console.log(
    'Playback navigation OK: 400 days/s in Alpha Centauri, 35 days/s in the Solar System, 2 days/s on planets, preserved manual pause, and custom speed retained in the laboratory, surface, aiming and undo.',
  );
  // At 365 days/s two polls can span most of Mercury's orbit.
  const evaluate = (code) => vm.runInContext(code, sandbox);
  await evaluate("api('reset')");
  evaluate("viewMode='solar'; home(); showOrbits=true");
  await new Promise(setImmediate);
  element('adaptive-time').onchange({ target: { checked: false } });
  await evaluate("api('control',{speed:365,paused:false})");
  const solarStart = evaluate('state.time');
  for (let i = 0; i < 4; i++) {
    clockNow += 150;
    await evaluate("api('state')");
  }
  assert(Math.abs(evaluate('state.time') - solarStart - 219) < 1e-8);
  const mercuryTrail = evaluate("trails.get(state.bodies.find(b=>b.name==='Mercúrio').id)");
  assert(mercuryTrail.length > 100 && mercuryTrail.length <= 180);
  for (let i = 1; i < mercuryTrail.length; i++) {
    const previous = mercuryTrail[i - 1];
    const point = mercuryTrail[i];
    assert(point.time > previous.time);
    const chord = Math.hypot(...point.p.map((x, k) => x - previous.p[k]));
    assert(chord < 0.06 * Math.hypot(...point.p));
  }
  assert(evaluate('[...trails.values()].every(points=>points.length<=180)'));
  const frozenTrail = JSON.stringify(mercuryTrail);
  await evaluate("api('control',{paused:true})");
  clockNow += 150;
  await evaluate("api('state')");
  assert.equal(JSON.stringify(mercuryTrail), frozenTrail);
  element('adaptive-time').onchange({ target: { checked: true } });
  // Adaptive playback shares one physical clock and never overwrites the manual ceiling.
  await vm.runInContext("api('reset')", sandbox);
  vm.runInContext(
    "viewMode='solar';home();enterSystem(state.bodies.find(b=>b.name==='Terra').id)",
    sandbox,
  );
  await new Promise(setImmediate);
  evaluate('cameraTransition=null;distance=targetDistance');
  const earthWide = evaluate('adaptiveSpeedLimit(state)');
  evaluate('targetDistance=distance=state.bodies.find(b=>b.id===systemRoot).radius/AU*4');
  const earthClose = evaluate('adaptiveSpeedLimit(state)');
  assert(earthClose < earthWide / 5, 'Earth close-up should slow significantly');
  assert(earthClose <= 0.99727 / 60, 'A detailed Earth must take at least a minute per spin');
  evaluate("enterSystem(state.bodies.find(b=>b.name==='Júpiter').id)");
  await new Promise(setImmediate);
  evaluate('cameraTransition=null;distance=targetDistance');
  const jupiterWide = evaluate('adaptiveSpeedLimit(state)');
  assert(jupiterWide < 2, 'Jupiter moons must already be readable on arrival');
  // For well-framed Io, independently check angular and projected linear motion.
  const ioMotion =
    evaluate(`(()=>{const root=state.bodies.find(b=>b.id===systemRoot),io=state.bodies.find(b=>b.name==='Io');
 const r=io.position.map((v,k)=>v-root.position[k]),v=io.velocity.map((x,k)=>x-root.velocity[k]);
 return {pixelsPerSecond:Math.hypot(...v)*Math.min(width,height)*1.16/distance*adaptiveSpeedLimit(state),
 secondsPerOrbit:2*Math.PI*Math.hypot(...r)/Math.hypot(...v)/adaptiveSpeedLimit(state)};})()`);
  assert(ioMotion.pixelsPerSecond <= 101);
  assert(ioMotion.secondsPerOrbit >= 23);
  evaluate('zoom(.01)'); // Anticipate a close-up before the camera reaches it.
  const jupiterClose = evaluate('adaptiveSpeedLimit(state)');
  assert(jupiterClose < jupiterWide);
  assert(jupiterClose <= 0.41354 / 60);
  assert(jupiterClose < earthClose, 'A fast-spinning Jupiter needs a slower clock than Earth');
  assert.equal(evaluate('state.speed'), 2);
  evaluate('distance=targetDistance;effectivePlaybackSpeed=null');
  const beforeTime = evaluate('state.time'),
    beforePositions = evaluate('JSON.stringify(state.bodies.map(b=>b.position))');
  clockNow += 100;
  await evaluate("api('state')");
  const effective = evaluate('effectivePlaybackSpeed');
  assert(Math.abs(evaluate('state.time') - beforeTime - effective * 0.1) < 1e-10);
  assert.notEqual(evaluate('JSON.stringify(state.bodies.map(b=>b.position))'), beforePositions);
  assert(
    evaluate(
      'state.bodies.filter(b=>b.environment).every(b=>Math.abs(b.environment.civilization.years-state.time/365.25)<1e-8)',
    ),
  );
  assert(element('effective-speed').textContent.includes('min/s'));
  const speedSlider = element('speed');
  assert.equal(speedSlider.disabled, true);
  const slowPosition = Number(speedSlider.value);
  assert(slowPosition > 0 && slowPosition < 100);
  const ceilingLabel = element('speed-value').textContent;
  speedSlider.oninput({ target: { value: '100' } });
  assert.equal(element('speed-value').textContent, ceilingLabel);
  // Recovery follows the visible camera, not an unfulfilled zoom-out command.
  evaluate('targetDistance*=1000');
  assert(evaluate('adaptiveSpeedLimit(state)') <= effective * 1.001);
  evaluate('distance=targetDistance');
  clockNow += 100;
  await evaluate("api('state')");
  const recovering = evaluate('effectivePlaybackSpeed');
  assert(recovering > effective);
  assert(Number(speedSlider.value) > slowPosition);
  assert.equal(evaluate('state.speed'), 2);
  assert(recovering < evaluate('adaptiveSpeedLimit(state)'));
  for (let i = 0; i < 100; i++) evaluate('localSimulation.playbackSpeed(state,.1)');
  assert(evaluate('effectivePlaybackSpeed') > evaluate('adaptiveSpeedLimit(state)') * 0.99);
  // Pausing, changing zoom, and resuming do not jump the calendar or clear pause.
  await evaluate("api('control',{paused:true})");
  const pausedAt = evaluate('state.time');
  evaluate('zoom(.001)');
  clockNow += 100;
  await evaluate("api('state')");
  assert.equal(evaluate('state.time'), pausedAt);
  assert.equal(evaluate('state.paused'), true);
  assert.equal(element('effective-speed').textContent, 'Pausado');
  element('adaptive-time').onchange({ target: { checked: false } });
  assert.equal(speedSlider.disabled, false);
  assert.equal(speedSlider.step, '1');
  assert(Math.abs(Number(speedSlider.value) - 25 * Math.log10(20)) < 1e-9);
  assert.equal(evaluate('adaptiveSpeedLimit(state)'), 2);
  await evaluate("api('control',{paused:false})");
  clockNow += 100;
  await evaluate("api('state')");
  assert(Math.abs(evaluate('state.time') - pausedAt - 0.2) < 1e-10);
  element('adaptive-time').onchange({ target: { checked: true } });
  // Fixed laboratory steps remain exact, even with a tiny camera-dependent rate.
  const stepStart = evaluate('state.time');
  await evaluate("api('lab-step',{days:30})");
  assert(Math.abs(evaluate('state.time') - stepStart - 30) < 1e-10);
  for (const dialog of ['surface-dialog']) {
    if (dialog === 'lab-dialog') element(dialog).hidden = false;
    else element(dialog).open = true;
    assert.equal(evaluate('adaptiveSpeedLimit(state)'), 2);
    assert.equal(evaluate('localSimulation.playbackSpeed(state,.1)'), 2);
    if (dialog === 'lab-dialog') element(dialog).hidden = true;
    else element(dialog).open = false;
  }
  evaluate("viewMode='galaxy'");
  assert.equal(evaluate('adaptiveSpeedLimit(state)'), 2);
  evaluate("viewMode='solar';home()");
  await new Promise(setImmediate);
  evaluate('cameraTransition=null;distance=targetDistance');
  assert(evaluate('adaptiveSpeedLimit(state)') <= 35);
  evaluate('distance=targetDistance=420');
  assert.equal(evaluate('adaptiveSpeedLimit(state)'), 35);
  // The Sun is the default camera center even without an explicit follow.
  evaluate("selected='sun';following=false;zoom(.000001)");
  const solarLimit = 25.05 / 60;
  assert.equal(
    evaluate('adaptiveSpeedLimit(state)'),
    solarLimit,
    'Brake before solar zoom arrives',
  );
  evaluate('following=true;distance=targetDistance');
  assert.equal(evaluate('localSimulation.playbackSpeed(state,.1)'), solarLimit);
  element('adaptive-time').onchange({ target: { checked: false } });
  assert.equal(evaluate('localSimulation.playbackSpeed(state,.1)'), 35);
  element('adaptive-time').onchange({ target: { checked: true } });
  assert.equal(evaluate('localSimulation.playbackSpeed(state,.1)'), solarLimit);
  evaluate('following=false;distance=targetDistance=420');
  // Pause-safe navigation, moon following, custom speeds and renderer unavailability.
  await evaluate("api('control',{paused:true})");
  evaluate("enterSystem(state.bodies.find(b=>b.name==='Marte').id)");
  await new Promise(setImmediate);
  evaluate(
    "selected=state.bodies.find(b=>b.name==='Phobos').id;following=true;targetDistance=distance=state.bodies.find(b=>b.id===selected).radius/AU*3",
  );
  assert(evaluate('adaptiveSpeedLimit(state)') > 0);
  assert(evaluate('adaptiveSpeedLimit(state)') < 0.1);
  const beforeFallback = evaluate('adaptiveSpeedLimit(state)');
  evaluate('planetRenderer.gl=null');
  assert.equal(evaluate('adaptiveSpeedLimit(state)'), beforeFallback);
  await evaluate("api('control',{speed:.1})");
  assert(evaluate('adaptiveSpeedLimit(state)') <= 0.1);
  assert.equal(evaluate('state.paused'), true);
  // Camera choices are session-only: saves keep the requested ceiling and periods.
  const adaptiveSaved = await evaluate("api('state')");
  assert.equal(adaptiveSaved.speed, 0.1);
  assert(!Object.hasOwn(adaptiveSaved, 'playbackSpeed'));
  assert(!Object.hasOwn(adaptiveSaved, 'effectivePlaybackSpeed'));
  console.log(
    'Adaptive time OK: Sun/Earth/Jupiter close-ups, lunar motion limits, zoom anticipation, gradual recovery, shared calendar/physics, pause, manual override, exact steps, modal bypass, moon follow and Canvas parity.',
  );

  await evaluate("labUI.open(state.bodies.find(b=>b.name==='Marte').id)");
  const findResearchNode = (node, id) =>
    node.id === id ? node : node.children.map((child) => findResearchNode(child, id)).find(Boolean);
  const lab = element('lab-dialog'),
    experimentsPane = findResearchNode(lab, 'lab-page-experiments');
  findResearchNode(lab, 'lab-tab-experiments').onclick();
  assert.equal(experimentsPane.hidden, false);
  assert.deepEqual(
    experimentsPane.children.map((node) => node.id),
    ['lab-experiments'],
  );
  assert.doesNotMatch(
    fs.readFileSync('static/index.html', 'utf8'),
    /Vida, colônias e civilização|id="game-(?:settings|colony)-form"/u,
  );
  const material = element('lab-sphere-material'),
    layer = element('lab-sphere-layer'),
    sphereMass = element('lab-sphere-mass');
  material.value = 'co2';
  material.onchange();
  const dryPressure = () =>
    evaluate("state.bodies.find(b=>b.name==='Marte').environment.dry_pressure_bar");
  element('sphere-dose-small').onclick();
  assert(element('sphere-dose-preview').textContent.includes('acréscimo de 0,01 bar'));
  const pressureBefore = dryPressure();
  await element('lab-sphere-form').onsubmit({ preventDefault() {} });
  assert(Math.abs(dryPressure() - pressureBefore - 0.01) < 1e-8);
  assert(element('lab-sphere-result').textContent.includes('CO₂'));
  await element('lab-undo').onclick();
  assert.equal(dryPressure(), pressureBefore);
  const surfaceArea =
    4 * Math.PI * (evaluate("state.bodies.find(b=>b.name==='Marte').radius") * 1000) ** 2;
  for (const [kind, meters, density] of [
    ['water', 1000, 1000],
    ['oxygen', 250, 1.313],
  ]) {
    material.value = kind;
    material.onchange();
    layer.value = meters;
    layer.oninput();
    assert(Math.abs(sphereMass.value / (surfaceArea * meters * density) - 1) < 1e-10);
    await element('lab-sphere-form').onsubmit({ preventDefault() {} });
    assert(element('lab-sphere-result').textContent);
    if (kind === 'oxygen') assert(dryPressure() > pressureBefore);
    await element('lab-undo').onclick();
  }
  assert.equal(findResearchNode(lab, 'lab-tab-results'), undefined);
  assert.equal(findResearchNode(lab, 'lab-page-results'), undefined);
  assert.equal(findResearchNode(experimentsPane, 'lab-experiment-history'), undefined);
  findResearchNode(lab, 'lab-tab-life').onclick();
  assert.equal(experimentsPane.hidden, true);
  const factors = () =>
    element('game-factors').children.map((row) =>
      row.children.map((part) => part.textContent).join(' '),
    );
  assert.match(factors()[0], /Muito frio.*12 a 18 °C/);
  assert.match(factors()[1], /Pressão muito baixa.*0,91 a 1,1 bar/);
  assert.match(factors()[2], /Sem reservatório de água.*10 m/);
  assert.match(factors()[3], /Oxigênio disponível insuficiente.*0,19 a 0,23 bar/);
  assert.match(factors().at(-1), /^Gravidade · .*Abaixo da faixa ideal.*8,81 a 10,81 m\/s²/);

  const environment = evaluate("state.bodies.find(b=>b.name==='Marte').environment");
  const temperatureBefore = environment.temperature_k;
  environment.temperature_k = 1273.15;
  evaluate('labUI.update()');
  assert.match(factors()[0], /1\.000 °C · 0% crítico.*Muito quente.*12 a 18 °C/);
  environment.temperature_k = 1173.15;
  evaluate('labUI.update()');
  assert.match(factors()[0], /900 °C · 0% crítico/);
  environment.temperature_k = temperatureBefore;
  element('lab-dialog').close();
  console.log(
    'Research UI OK: simplified experiment menu, terraforming spheres, tabs and complete undo.',
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

// A nearby laboratory is only a HUD and never replaces the orbital camera.
module.exports = Promise.resolve(module.exports).then(async () => {
  const evaluate = (code) => vm.runInContext(code, sandbox);
  const id = evaluate("state.bodies.find(b=>b.name==='Marte').id");
  evaluate('labUI.navigation(null,false,true)');
  const before = evaluate('JSON.stringify([yaw,pitch,distance,targetDistance,camera.center])');
  evaluate(`labUI.navigation(${JSON.stringify(id)},true,false)`);
  await new Promise(setImmediate);
  assert.equal(element('lab-dialog').hidden, false);
  assert.equal(
    evaluate('JSON.stringify([yaw,pitch,distance,targetDistance,camera.center])'),
    before,
  );
  assert.equal(element('universe').inert, undefined);
  evaluate(`labUI.navigation(${JSON.stringify(id)},false,false)`);
  assert.equal(element('lab-dialog').hidden, false);
  evaluate(`labUI.navigation(${JSON.stringify(id)},false,true)`);
  assert.equal(element('lab-dialog').hidden, true);
  evaluate(`labUI.navigation(${JSON.stringify(id)},true,false)`);
  await new Promise(setImmediate);
  assert.equal(element('lab-dialog').hidden, false);
  element('lab-dialog').close();
  evaluate(`labUI.navigation(${JSON.stringify(id)},true,false)`);
  assert.equal(element('lab-dialog').hidden, true);
  console.log(
    'Orbital laboratory OK: camera preserved, navigation active, distance hysteresis and manual dismissal.',
  );
  evaluate(`viewMode='solar';systemRoot=null;following=false;cameraTransition=null;
    distance=targetDistance=1;render(76000);zoom(.000001)`);
  assert.equal(element('lab-dialog').open, false);
  evaluate('distance=targetDistance;render(77000)');
  assert.equal(element('lab-dialog').open, true);
  assert.equal(element('lab-name').textContent, 'Laboratório Estelar');
  element('lab-dialog').close();
  evaluate('render(77500)');
  assert.equal(element('lab-dialog').open, false);
  evaluate(
    'zoom(20);distance=targetDistance;render(78000);zoom(.05);distance=targetDistance;render(78500)',
  );
  assert.equal(element('lab-dialog').open, true);
  evaluate('zoom(20);distance=targetDistance;render(79000)');
  assert.equal(element('lab-dialog').open, false);
  const starZoom = evaluate(`(()=>{
  const sun=state.bodies.find(b=>b.id==='sun'),saved={systemRoot,selected,following,distance,targetDistance,cameraTransition,center:[...camera.center],position:[...sun.position]};
  try{
   systemRoot=null;selected=sun.id;following=true;cameraTransition=null;distance=targetDistance=1;
   const far=bodyVisualRadius(sun,{scale:100});zoom(.000001);
   const minimum=targetDistance;distance=targetDistance;
   sun.position=sun.position.map((v,k)=>v+(k===0?.05:k===1?-.03:.01));
   render(80000);
   const screen=project(sun.position);
   return {minimum,expected:sun.radius/AU*3,far,near:bodyVisualRadius(sun,screen),error:Math.hypot(screen.x-camera.sx,screen.y-camera.sy)};
  }finally{sun.position=saved.position;systemRoot=saved.systemRoot;selected=saved.selected;following=saved.following;distance=saved.distance;targetDistance=saved.targetDistance;cameraTransition=saved.cameraTransition;camera.center=saved.center;}
 })()`);
  assert(Math.abs(starZoom.minimum - starZoom.expected) < 1e-12);
  assert(starZoom.near > starZoom.far * 3);
  assert(starZoom.error < 1e-8);
  console.log(
    'Stellar close-up OK: physical zoom, surface clearance and exact camera tracking after stellar motion.',
  );
});

module.exports = Promise.resolve(module.exports)
  .then(async () => {
    const evaluate = (code) => vm.runInContext(code, sandbox);
    evaluate("viewMode='solar';labUI.navigation(null,false,true)");
    for (const name of ['Terra', 'Lua', 'Phobos', 'Saturno', 'Sol']) {
      const id = evaluate(`state.bodies.find(b=>b.name===${JSON.stringify(name)}).id`);
      evaluate(`selectBody(${JSON.stringify(id)})`);
      await new Promise(setImmediate);
      await evaluate("api('control',{paused:true,speed:7})");
      const before = evaluate(
        'JSON.stringify([state.time,state.speed,state.paused,state.bodies.map(b=>[b.position,b.velocity])])',
      );
      const orientation = evaluate('JSON.stringify([yaw,pitch])');
      assert.equal(element('explore-close').hidden, false);
      assert.equal(
        element('explore-close').textContent,
        name === 'Sol' ? '☀ Laboratório Estelar' : '⊕ Laboratório Planetário',
      );
      element('explore-close').onclick();
      assert.equal(evaluate('following'), true);
      assert.equal(evaluate('selected'), id);
      assert.equal(
        evaluate('targetDistance'),
        name === 'Sol'
          ? evaluate("state.bodies.find(b=>b.id==='sun').radius/AU*6.5")
          : evaluate('Math.max(.000002,state.bodies.find(b=>b.id===selected).radius/AU*4)'),
      );
      evaluate('render(performance.now()+900)');
      await new Promise(setImmediate);
      assert.equal(element('lab-dialog').hidden, false);
      assert.equal(evaluate('labUI.target'), id);
      assert.equal(element('stellar-controls').hidden, name !== 'Sol');
      assert.equal(element('stellar-info').hidden, name !== 'Sol');
      const [label, title, report, stats] = element('lab-dialog').children.find(
        (node) => node.className === 'lab-planet-overview',
      ).children;
      const readings = () => stats.children[0].children.map((node) => node.textContent);
      assert.equal(title.textContent, name);
      assert.equal(report.hidden, name === 'Sol');
      if (name === 'Terra') {
        assert.equal(label.textContent, 'EVOLUÇÃO DO PLANETA');
        assert(readings().includes('Pressão'));
      }
      if (name === 'Sol') {
        assert.equal(label.textContent, 'EVOLUÇÃO DA ESTRELA');
        assert.equal(stats.children[1].textContent, 'Estado atual');
        const solar = readings();
        assert.match(solar[1], /G2V/);
        for (const value of ['1 M☉', '1 R☉', '695.700 km', '5.772 K', '1 L☉', '25,05 dias'])
          assert(solar.includes(value), solar.join(' '));
        element('stellar-tab').onclick();
        assert.deepEqual(readings(), solar);
        const binary = element('binary-action');
        binary.open = true;
        binary.ontoggle();
        const forecast = () => element('binary-forecast').textContent;
        const changeBinary = (key, value) => {
          const target = element('binary-' + key);
          target.value = value;
          element('binary-fields').oninput({ target });
          assert.equal(element('binary-warning').textContent, '');
        };
        const selectProfile = (label) =>
          changeBinary(
            'profile',
            element('binary-profile').children.find((option) => option.textContent === label).value,
          );
        selectProfile('Buraco negro');
        assert(element('binary-radius-field').hidden);
        assert.match(forecast(), /órbita circular/);
        assert.match(forecast(), /km.s/);
        const feeding = element('binary-feeding');
        changeBinary('mass', '147.56');
        changeBinary('separation', '0.04811');
        changeBinary('speed', '1');
        changeBinary('phase', '-15');
        await element('binary-create').onclick();
        streamParticles = 0;
        evaluate('render(performance.now()+900)');
        assert(streamParticles >= 330, 'A bancada deve desenhar o transbordamento da estrela');
        const periodDays = 0.3162281423626555;
        evaluate('effectivePlaybackSpeed=null');
        const manualSpeed = evaluate('state.speed');
        const initialTime = evaluate('state.time');
        const wasPaused = evaluate('state.paused');
        assert(Math.abs(evaluate('adaptiveSpeedLimit(state)') - periodDays / 24) < 1e-10);
        await evaluate("api('control',{paused:false})");
        clockNow += 100;
        await evaluate("api('state')");
        assert(Math.abs(evaluate('state.time') - initialTime - periodDays / 240) < 1e-10);
        assert.equal(evaluate('state.speed'), manualSpeed);
        await evaluate("api('control',{paused:true})");
        const pausedTime = evaluate('state.time');
        clockNow += 100;
        await evaluate("api('state')");
        assert.equal(evaluate('state.time'), pausedTime);
        element('adaptive-time').onchange({ target: { checked: false } });
        assert.equal(evaluate('localSimulation.playbackSpeed(state,.1)'), manualSpeed);
        element('adaptive-time').onchange({ target: { checked: true } });
        element('binary-add').onclick();
        await element('binary-create').onclick();
        assert.equal(evaluate('state.bodies.filter(b=>b.binary_companion).length'), 2);
        assert(Math.abs(evaluate('adaptiveSpeedLimit(state)') - periodDays / 24) < 1e-8);
        binary.open = false;
        binary.ontoggle();
        const cameraBefore = evaluate('[distance,targetDistance]');
        evaluate('distance=targetDistance=0.2');
        assert(Math.abs(evaluate('adaptiveSpeedLimit(state)') - periodDays / 24) < 1e-8);
        evaluate('distance=targetDistance=1000');
        assert(evaluate('adaptiveSpeedLimit(state)') > periodDays / 24);
        evaluate('[distance,targetDistance]=' + JSON.stringify(cameraBefore));
        await element('stellar-undo').onclick();
        assert.equal(evaluate('state.paused'), wasPaused);
        binary.open = true;
        binary.ontoggle();
        selectProfile('Buraco negro');
        changeBinary('mass', '100');
        changeBinary('separation', '0.06');
        assert.match(feeding.textContent, /Captura de vento estelar.*[\s\S]*kg\/s/);
        assert.match(feeding.textContent, /Sem transbordamento/);
        changeBinary('separation', '0.04');
        assert.match(feeding.textContent, /Transbordamento de Roche/);
        assert.match(feeding.textContent, /M☉\/ano/);
        assert.match(feeding.textContent, /Anã amarela · G.*esfria.*supernova/);
        assert.match(feeding.textContent, /Destino possível · Anã branca.*gigante vermelha/);
        changeBinary('mass', '5');
        changeBinary('separation', '0.12');
        changeBinary('speed', '0.32');
        assert.match(forecast(), /Ruptura por marés.*capturar.*escapariam/);
        changeBinary('speed', '0.2');
        assert.match(forecast(), /Colisão e captura/);
        assert(!element('binary-create').disabled);
        selectProfile('Estrela de nêutrons');
        assert(feeding.hidden);
        changeBinary('mass', '1.5');
        assert.match(forecast(), /Colisão.*12 km/);
        changeBinary('speed', '1.6');
        assert.match(forecast(), /escape/);
        selectProfile('Anã laranja');
        assert(!element('binary-radius-field').hidden);
        selectProfile('Buraco negro');
        changeBinary('speed', '0.2');
        await element('binary-create').onclick();
        assert.equal(evaluate('state.bodies.at(-1).kind'), 'black_hole');
        assert(element('binary-impact').hidden);
        await element('binary-day').onclick();
        await element('binary-day').onclick();
        assert.match(element('binary-last-event').textContent, /Sol.*Buraco negro.*6 M☉/);
        assert(!element('binary-restart').hidden);
        element('binary-restart').onclick();
        assert.match(forecast(), /órbita circular/);
        await element('stellar-undo').onclick();
        assert.equal(evaluate("state.bodies.find(b => b.id === 'sun').kind"), 'star');
        binary.open = false;
        binary.ontoggle();
        const controls = element('stellar-fields');
        const drag = (key, value) => {
          const slider = element('stellar-' + key + '-range');
          assert.equal(slider.hidden, false);
          slider.value = String(Math.log10(value));
          controls.oninput({ target: slider });
          assert.equal(element('stellar-apply').disabled, false);
          assert.equal(stats.children[1].textContent, 'Previsão dos ajustes');
        };
        const reading = (key) => Number(element('stellar-' + key).value);
        assert(!element('stellar-mass').disabled);
        drag('temperature', 4894.8);
        assert.equal(readings()[1], 'Anã laranja · K');
        element('stellar-reset').onclick();
        drag('radius', 1.2);
        assert.equal(reading('mass'), 1);
        assert.equal(reading('temperature'), 5772);
        assert.equal(element('stellar-luminosity').textContent, '1,44');
        controls.onchange();
        drag('mass', 1.1);
        assert.equal(reading('radius'), 1.2);
        assert.equal(reading('temperature'), 5772);
        drag('temperature', 6000);
        assert.equal(reading('mass'), 1.1);
        assert.equal(reading('radius'), 1.2);
        drag('luminosity', 2);
        assert.equal(reading('mass'), 1.1);
        assert.equal(reading('radius'), 1.2);
        assert.equal(element('stellar-luminosity').textContent, '2');
        drag('radius', 6);
        assert(reading('mass') > 1.1);
        assert(reading('temperature') > 6000);
        drag('radius', 1.2);
        assert.equal(reading('mass'), 1.1);
        assert.equal(element('stellar-luminosity').textContent, '2');
        assert.equal(evaluate("state.bodies.find(b=>b.id==='sun').mass"), 1);
        element('stellar-play').onclick();
        assert.equal(element('stellar-play').textContent, 'Pausar prévia');
        element('stellar-progress').value = '100';
        element('stellar-progress').oninput();
        assert.match(element('stellar-phase').textContent, /Gigante vermelha/);
        assert.equal(stats.children[1].textContent, 'Previsão dos ajustes');
        assert.equal(readings()[1], 'Gigante vermelha');
        assert(readings().includes('120 R☉'));
        assert.match(element('stellar-warning').textContent, /Mercúrio/);
        assert.equal(element('stellar-apply').textContent, 'Aplicar evolução');
        element('stellar-reset').onclick();
        assert.deepEqual(readings(), solar);
        assert.equal(element('stellar-fields').hidden, false);
        assert.equal(element('stellar-warning').textContent, '');
        evaluate('render(performance.now()+900)');
      }
      assert.equal(evaluate('JSON.stringify([yaw,pitch])'), orientation);
      assert.equal(
        evaluate(
          'JSON.stringify([state.time,state.speed,state.paused,state.bodies.map(b=>[b.position,b.velocity])])',
        ),
        before,
      );
      assert(
        evaluate(
          'Math.hypot(...camera.center.map((v,k)=>v-state.bodies.find(b=>b.id===selected).position[k]))',
        ) < 1e-12,
      );
      element('lab-dialog').close();
      element('explore-close').onclick();
      evaluate('render(performance.now()+900)');
      await new Promise(setImmediate);
      assert.equal(
        element('lab-dialog').hidden,
        false,
        'Explicit close-up reopens dismissed proximity controls.',
      );
      evaluate('zoom(20);render(performance.now()+900)');
      // Finish the zoom damping before testing the distance-based dismissal.
      evaluate('distance=targetDistance;render(performance.now()+1000)');
      assert.equal(element('lab-dialog').hidden, true);
    }
    evaluate("selectBody(state.bodies.find(body=>body.kind==='comet').id)");
    assert.equal(element('explore-close').hidden, true);
    const before = evaluate('JSON.stringify([following,targetDistance])');
    element('explore-close').onclick();
    assert.equal(evaluate('JSON.stringify([following,targetDistance])'), before);
    console.log(
      'Explore close-up OK: planets and tiny moons, centered arrival, laboratory access/reopening, free zoom, unchanged physics and manual pause/speed.',
    );
    // Main scene rotation must pass both poles through the actual pointer handlers.
    vm.runInContext(
      "globalThis.rotationBackup={yaw,pitch,roll,viewMode};viewMode='solar';pitch=0;roll=0;cameraTransition=null;",
      sandbox,
    );
    const rotationCanvas = element('universe');
    rotationCanvas.setPointerCapture = () => {};
    rotationCanvas.listeners.pointerdown[0]({ pointerId: 901, clientX: 0, clientY: 0 });
    rotationCanvas.listeners.pointermove[0]({ pointerId: 901, clientX: 0, clientY: 1600 });
    assert.equal(vm.runInContext('pitch', sandbox), 8);
    rotationCanvas.listeners.pointermove[0]({ pointerId: 901, clientX: 0, clientY: -1600 });
    assert.equal(vm.runInContext('pitch', sandbox), -8);
    // Check the actual scene handler, rather than only the shared rotation helper.
    for (const initialYaw of [-2, 0.4])
      for (const initialPitch of [-Math.PI / 2, 0, Math.PI / 2, 2.3, 7])
        for (const initialRoll of [0, 0.7, -2]) {
          for (const [dx, dy] of [
            [20, 0],
            [-20, 0],
            [0, 20],
            [0, -20],
            [20, -20],
            [-20, 20],
          ]) {
            vm.runInContext(
              `pointers.clear();drag=null;yaw=${initialYaw};pitch=${initialPitch};roll=${initialRoll};globalThis.polarLandmark=window.OrbitaPlanetRenderer.pickSurface({name:'Lua'},0,0,{yaw,pitch,roll});`,
              sandbox,
            );
            rotationCanvas.listeners.pointerdown[0]({ pointerId: 902, clientX: 0, clientY: 0 });
            rotationCanvas.listeners.pointermove[0]({ pointerId: 902, clientX: dx, clientY: dy });
            const point = vm.runInContext(
              "window.OrbitaPlanetRenderer.surfaceProjection({name:'Lua'},polarLandmark.latitude,polarLandmark.longitude,{yaw,pitch,roll})",
              sandbox,
            );
            const length = Math.hypot(dx, dy),
              travel = Math.sin(length * 0.005);
            assert(
              Math.abs(point[0] - (travel * dx) / length) < 1e-9,
              'Horizontal movement must follow the hand at every orientation.',
            );
            assert(
              Math.abs(point[1] + (travel * dy) / length) < 1e-9,
              'Vertical movement must follow the hand at every orientation.',
            );
            // Orbital projection and globe rendering must share the rolled camera basis.
            const projection = vm.runInContext(
              '(()=>{const m=window.OrbitaPlanetRenderer.viewMatrix(yaw,pitch,roll),p=[0,1,2].map(k=>camera.center[k]+m[k]*.001);return project(p);})()',
              sandbox,
            );
            assert(projection.x > vm.runInContext('camera.sx', sandbox));
            assert(Math.abs(projection.y - vm.runInContext('camera.sy', sandbox)) < 1e-8);
          }
        }
    console.log(
      'Main scene drag OK: surface follows mouse/touch in all directions across poles, full turns and rolled orientations.',
    );
    vm.runInContext(
      'pointers.clear();drag=null;({yaw,pitch,roll,viewMode}=rotationBackup);',
      sandbox,
    );
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });

module.exports = Promise.resolve(module.exports)
  .then(async () => {
    const evaluate = (code) => vm.runInContext(code, sandbox);
    // Earlier export checks replace Blob/URL; exercise local fallback here.
    sandbox.Worker = undefined;
    const openCivilization = async () => {
      await evaluate("labUI.open(state.bodies.find(b=>b.name==='Terra').id)");
      evaluate("labUI.civilizationOpen || document.getElementById('lab-tab-space').onclick()");
    };
    await element('reset').onclick();
    await evaluate("api('control',{paused:true})");
    await openCivilization();
    assert.equal(evaluate('labUI.civilizationOpen'), true);
    assert.equal(element('civilization-stage-planetary').open, true);
    assert.deepEqual(
      element('civilization-projects-planetary').children.map(
        (card) => card.children[0].textContent,
      ),
      ['Rede de satélites', 'Usinas orbitais'],
    );
    assert.deepEqual(
      element('civilization-projects-stellar').children.map((card) => card.children[0].textContent),
      ['Coletores estelares', 'Enxame de Dyson'],
    );
    assert.equal(element('expedition-launch').disabled, true);
    assert(element('expedition-reason').textContent.includes('Dyson'));
    evaluate(
      `(()=>{const b=state.bodies.find(b=>b.name==='Terra'),c=localSimulation.state.bodies.find(x=>x.id===b.id).environment.civilization;c.population=8e9;c.technology=6;c.space.health=1;c.space.projects={satellites:1,orbital:1,collectors:1,dyson:1};c.space.industry=1000000;})()`,
    );
    await evaluate("api('state')");
    assert.equal(element('civilization-stage-stellar').open, true);
    const beforeMap = evaluate(
      'JSON.stringify([selected,systemRoot,following,targetDistance,state.speed])',
    );
    element('expedition-map-view').onclick();
    assert.equal(evaluate('viewMode'), 'galaxy');
    evaluate("selectGalaxyStar('simbad-proxima-centauri')");
    assert.equal(element('galaxy-choose-destination').hidden, false);
    element('galaxy-choose-destination').onclick();
    assert.equal(evaluate('viewMode'), 'solar');
    assert.equal(evaluate('labUI.civilizationOpen'), true);
    assert.equal(
      evaluate('JSON.stringify([selected,systemRoot,following,targetDistance,state.speed])'),
      beforeMap,
    );
    assert.equal(element('expedition-target').value, 'simbad-proxima-centauri');
    assert.equal(element('expedition-launch').disabled, false);
    assert(element('expedition-quote').textContent.includes('anos-luz'));
    await element('expedition-launch').onclick();
    assert.equal(element('expedition-launch').disabled, true);
    assert.equal(evaluate('state.interstellar.missions.length'), 1);
    const days = evaluate('state.interstellar.days');
    element('lab-dialog').close();
    await evaluate("openPlanetarySystem('simbad-proxima-centauri')");
    assert.equal(evaluate('state.interstellar.days'), days);
    assert.match(
      fs.readFileSync('static/index.html', 'utf8'),
      /<\/dialog>\s*<form\s+id="game-evolve-form"\s+class="lab-time-controls"/u,
      'O quadro de tempo permanece fora da camada do laboratório.',
    );
    assert.equal(element('lab-dialog').hidden, true);
    element('game-years').value = 100;
    await element('game-evolve-form').onsubmit({ preventDefault() {} });
    assert.equal(evaluate('state.interstellar.missions[0].status'), 'outpost');
    assert.equal(element('game-evolve-submit').disabled, false);
    await evaluate("openPlanetarySystem('sun')");
    assert.equal(evaluate('state.interstellar.missions[0].status'), 'outpost');
    await openCivilization();
    assert.equal(element('civilization-stage-galactic').open, true);
    assert(
      element('expedition-list').children[0].textContent.includes('Posto orbital estabelecido'),
    );
    assert(element('civilization-summary').textContent.includes('1 posto'));
    let exported;
    sandbox.Blob = Blob;
    sandbox.URL = {
      createObjectURL(blob) {
        exported = blob;
        return 'blob:interstellar';
      },
      revokeObjectURL() {},
    };
    await element('civilization-save').onclick();
    const json = await exported.text();
    assert(JSON.parse(json).exploration.systems.some((s) => s.id === 'simbad-proxima-centauri'));
    await element('reset').onclick();
    await element('file').onchange({
      target: { files: [{ size: exported.size, text: async () => json }], value: 'scenario.json' },
    });
    assert.equal(evaluate('state.interstellar.missions.length'), 1);
    element('lab-dialog').close();
    console.log(
      'Interstellar UI OK: requirements, launch, travel across scenario switches, arrival, global panel and restore.',
    );
    element('galaxy-search').value = 'J1407b';
    element('galaxy-search').oninput();
    assert.equal(element('galaxy-star-list').children.length, 1);
    evaluate("selectGalaxyStar('aavso-v1400-centauri')");
    assert(element('galaxy-object-note').textContent.includes('14h 07m'));
    assert(element('galaxy-system-summary').textContent.includes('não confirmados'));
    await evaluate("openPlanetarySystem('aavso-v1400-centauri')");
    evaluate("selectBody(state.bodies.find(b=>b.name==='J1407b').id)");
    assert(
      evaluate(
        "window.OrbitaPlanetRenderer.profile(state.bodies.find(b=>b.name==='J1407b')).ringCount===30",
      ),
    );
    assert(
      element('object-data').children.some((row) =>
        row.children?.some((child) => child.textContent?.includes('Reconstrução hipotética')),
      ),
    );
    console.log(
      'J1407b UI OK: alias search, stellar location, hypothesis disclosure and explorable ringed planet.',
    );

    await element('reset').onclick();
    await openCivilization();
    assert.equal(element('sector-map').children.length, 12);
    await element('strategy-start').onclick();
    assert.equal(element('civilization-stage-stellar').open, true);
    assert.equal(evaluate('state.interstellar.campaign'), true);
    assert.equal(element('strategy-start').hidden, true);
    assert(element('strategy-objective').textContent.includes('0/3'));
    assert.equal(element('expedition-launch').disabled, false);
    element('sector-map').children[0].onclick();
    assert(element('sector-detail').textContent.includes('3 postos'));
    // Use the actual colony and expansion rules to prepare an integrated territory.
    evaluate(`(()=>{const I=window.OrbitaInterstellar,s=localSimulation.state;
 const targets=window.ORBITA_STAR_CATALOG.planetary_systems.slice(0,3).map(x=>x.star_id);
 for(const target of targets)I.launch(s,{target});I.update(s,10000*365.25);
 for(const project of ['industry','collectors','dyson']){for(const target of targets)I.build(s,{target,project});I.update(s,10000*365.25);}
 })()`);
    await evaluate("api('state')");
    assert(element('sector-map').children[0].textContent.includes('Conquistar'));
    await evaluate("strategyAction('sector-conquer',{target:'sector-0'})");
    assert.equal(evaluate('state.interstellar.sectors.length'), 1);
    assert(element('sector-map').children[0].className.includes('expanding'));
    evaluate('window.OrbitaInterstellar.update(localSimulation.state,100000*365.25)');
    await evaluate("api('state')");
    assert(element('sector-map').children[0].className.includes('integrated'));
    element('strategy-map-view').onclick();
    assert.equal(evaluate('viewMode'), 'galaxy');
    frames.shift()(50000);
    assert(evaluate('state.interstellar.sectors[0].progress') === 1);
    assert.equal(element('galaxy-return-civilization').hidden, false);
    element('galaxy-return-civilization').onclick();
    assert.equal(evaluate('labUI.civilizationOpen'), true);
    console.log(
      'Strategy UI OK: optional campaign, objective, locked-sector explanation, conquest, integrated territory and finite galaxy drawing.',
    );
    await evaluate("api('reset')");
    await evaluate("openPlanetarySystem('sun')");
    evaluate("labUI.open(state.bodies.find(b=>b.name==='Terra').id)");
    element('collision-source').value = evaluate("state.bodies.find(b=>b.name==='Lua').id");
    assert(element('collision-source').children.some((o) => o.textContent === 'Lua'));
    element('collision-speed').value = '12';
    element('collision-angle').value = '25';
    await element('collision-launch').onclick();
    assert.equal(evaluate('viewMode'), 'solar');
    assert.equal(evaluate('state.speed'), 0.1);
    assert(evaluate("state.bodies.some(b=>b.name==='Lua'&&b.disruptive&&!b.catalog)"));
    await evaluate("api('lab-step',{days:.01})");
    assert(evaluate('state.collision_count') > 0);
    assert.equal(
      evaluate('planetRenderer.impactVisuals.get(state.events.at(-1).id).projectile.name'),
      'Lua',
    );
    await element('collision-evolve').onclick();
    assert.equal(evaluate('planetRenderer.activeImpacts(state.events.at(-1).survivor).length'), 0);
    assert(
      evaluate(
        "state.bodies.some(b=>b.debris)&&!state.bodies.some(b=>b.stream?.fate==='fallback')",
      ),
    );
    assert(element('collision-feedback').textContent.includes('dias avançados'));
    // A manual clock change must remove the presentation copy before the
    // next paint, even if the user is paused or switches back immediately.
    assert.equal(evaluate('planetRenderer.diskClips.size'), 1);
    const atThirty = evaluate('JSON.stringify(state)');
    element('adaptive-time').onchange({ target: { checked: false } });
    assert.equal(evaluate('planetRenderer.diskClips.size'), 0);
    assert.equal(evaluate('planetRenderer.lunarFlashes.size'), 0);
    assert.equal(evaluate('JSON.stringify(state)'), atThirty);
    assert.equal(evaluate('state.bodies.filter(b=>b.debris).length'), 2);
    await element('collision-evolve').onclick();
    const lunarSample = () =>
      evaluate(`(()=>{
  const moon=state.bodies.find(b=>b.impact_origin?.birth_a);
  const planet=state.bodies.find(b=>b.id===moon.parent);
  const relative=moon.position.map((n,i)=>n-planet.position[i]);
  const angle=Math.atan2(relative[1],relative[0]);
  const last=hits.length,available=planetRenderer.available,draw=planetRenderer.draw;
  let spinTime;
  try{
   planetRenderer.available=true;
   planetRenderer.draw=(g,body,x,y,r,options)=>{spinTime=planetRenderer.rotationTime(body,options.time);return true;};
   drawBody(moon,{x:220,y:180,scale:1,lunarRadius:14},null,performance.now(),[]);
   return {visible:hits[last]?.id===moon.id,time:state.time,spinTime,angle,period:moon.kepler.period};
  }finally{hits.length=last;planetRenderer.available=available;planetRenderer.draw=draw;}
 })()`);
    let sample = lunarSample();
    assert(sample.visible, 'The newly formed moon must be drawn immediately');
    assert.equal(sample.time, sample.spinTime);
    assert.equal(evaluate('planetRenderer.diskClips.size+planetRenderer.lunarFlashes.size'), 0);
    for (const speed of [0.1, 2, 8]) {
      await evaluate('api("control",{speed:' + speed + '})');
      clockNow += 100;
      await evaluate('api("state")');
      const next = lunarSample(),
        days = next.time - sample.time;
      assert(next.visible);
      assert(Math.abs(days - speed * 0.1) < 1e-9);
      assert.equal(next.spinTime, next.time);
      const delta = next.angle - sample.angle - (2 * Math.PI * days) / sample.period;
      assert(
        Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) < 2e-6,
        'Orbital phase follows the calendar',
      );
      sample = next;
    }
    await evaluate('api("control",{paused:true})');
    clockNow += 12000;
    await evaluate('api("state")');
    assert.deepEqual(lunarSample(), sample);
    element('adaptive-time').onchange({ target: { checked: true } });
    await evaluate('api("state")');
    assert.deepEqual(lunarSample(), sample);
    assert.equal(
      evaluate('planetRenderer.diskClips.size+planetRenderer.lunarFlashes.size'),
      0,
      'No replay of old encounters',
    );
    console.log(
      'Lunar clock UI OK: cancel mid-replay, two 30-day steps, visible moon, manual speeds, pause and re-enable.',
    );
    await evaluate("api('reset')");
    await evaluate("openPlanetarySystem('sun')");
    evaluate("labUI.open(state.bodies.find(b=>b.name==='Terra').id)");
    element('collision-source').value = evaluate("state.bodies.find(b=>b.name==='Lua').id");
    element('collision-speed').value = '30';
    element('collision-angle').value = '37';
    await element('collision-launch').onclick();
    await evaluate("api('lab-step',{days:.02})");
    assert(
      evaluate("state.events.at(-1).second_survivor===state.bodies.find(b=>b.name==='Lua').id"),
    );
    assert.equal(
      evaluate('planetRenderer.impactVisuals.get(state.events.at(-1).id).projectile'),
      undefined,
    );
    assert(
      element('impact-history').children[0].children[1].textContent.includes(
        'os dois corpos sobreviveram',
      ),
    );
    console.log(
      'Giant collision UI OK: source/target choices, Moon launch, solar view, slow playback and evolution feedback.',
    );

    // Exercise the actual time form and isolated-engine fallback with a virtual clock.
    sandbox.Worker = undefined;
    await evaluate("api('reset')");
    await evaluate("api('control',{paused:true,speed:2})");
    await evaluate("labUI.open(state.bodies.find(b=>b.name==='Terra').id)");
    element('game-time-mode').value = 'replay';
    element('game-time-mode').onchange();
    assert.equal(element('game-replay-options').hidden, false);
    element('game-replay-duration').value = '2';
    element('game-replay-unit').value = '60';
    element('game-years').value = '1000';
    const originalTimeout = sandbox.setTimeout;
    let scheduled = 0;
    sandbox.setTimeout = (fn, delay) => {
      scheduled += delay;
      clockNow += delay;
      queueMicrotask(fn);
      return 1;
    };
    const timeBeforeReplay = evaluate('state.time');
    await element('game-evolve-form').onsubmit({ preventDefault() {} });
    assert.equal(evaluate('state.time'), timeBeforeReplay + 1000 * 365.25);
    assert.equal(evaluate('state.paused'), true);
    assert.equal(evaluate('state.speed'), 2);
    assert(scheduled >= 120000, 'Minute duration must be converted to seconds.');
    assert.equal(element('game-time-bar').value, 100);
    assert.equal(element('game-time-progress').hidden, true);
    assert.equal(!!element('game-time-mode').disabled, false);
    await element('lab-undo').onclick();
    assert.equal(evaluate('state.time'), timeBeforeReplay);
    let skipped = false;
    sandbox.setTimeout = (fn, delay) => {
      if (!skipped) {
        skipped = true;
        queueMicrotask(() => element('game-time-skip').onclick());
      } else queueMicrotask(fn);
      return 1;
    };
    await element('game-evolve-form').onsubmit({ preventDefault() {} });
    assert(skipped);
    assert.equal(evaluate('state.time'), timeBeforeReplay + 1000 * 365.25);
    await element('lab-undo').onclick();
    sandbox.setTimeout = originalTimeout;
    element('game-time-mode').value = 'direct';
    element('game-time-mode').onchange();
    assert.equal(element('game-replay-options').hidden, true);
    element('game-years').value = '1000';
    await element('game-evolve-form').onsubmit({ preventDefault() {} });
    assert.equal(evaluate('state.time'), timeBeforeReplay + 1000 * 365.25);
    console.log(
      'Time replay UI OK: minutes, fallback, progress, skip, preserved pause/speed, undo and direct option.',
    );
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });

module.exports = Promise.resolve(module.exports).then(() => {
  const evaluate = (code) => vm.runInContext(code, sandbox);
  for (const [w, h, dpr] of [
    [1280, 800, 1],
    [390, 844, 1.5],
    [768, 1024, 1],
    [1920, 1080, 1.5],
  ]) {
    for (const [name, outer] of [
      ['Sol', 1.58],
      ['Terra', 1],
      ['Saturno', 2.34],
      ['Urano', 1.82],
      ['J1407b', 6.1],
    ]) {
      const body = {
        kind: name === 'Sol' ? 'star' : 'planet',
        name,
        exoplanet_class: name === 'J1407b' ? 'gas' : undefined,
      };
      const { cx, cy, radius } = evaluate(
        `observatoryFrame(${JSON.stringify(body)},${w * dpr},${h * dpr},${dpr})`,
      );
      const span = radius * outer;
      assert(
        span > 0 && cx - span > 0 && cx + span < w * dpr && cy - span > 0,
        `${name} must fit at 1×`,
      );
      assert(cy + span < (h - 140) * dpr, `${name} must clear the controls at 1×`);
    }
  }
  const items = ['Sol', 'Terra', 'Marte', 'Vênus', 'Mercúrio'].map((label, i) => ({
    id: i,
    label,
    kind: i ? 'planet' : 'star',
    r: i ? 4 : 17,
    x: 230 + i * 7,
    y: 150 + i * 4,
  }));
  const boxes = evaluate(
    `placeBodyLabels(${JSON.stringify(items)},480,320,1,item=>item.label.length*7)`,
  );
  assert.equal(boxes[0].item.id, 1);
  assert(boxes.length >= 4, 'Keep labels for crowded inner planets');
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1))
      assert(
        a.x + a.w <= b.x || a.y + a.h <= b.y || b.x + b.w <= a.x || b.y + b.h <= a.y,
        'Labels must not overlap',
      );
    for (const { x, y, r } of items)
      assert(
        x + r < a.x || x - r > a.x + a.w || y + r < a.y || y - r > a.y + a.h,
        'Labels must not cover disks',
      );
  }
  console.log(
    'Observer framing and orbital labels OK: corona, full ring extents, mobile, DPR, controls and crowded bodies.',
  );
});

module.exports = module.exports.then(async () => {
  const evaluate = (code) => vm.runInContext(code, sandbox);
  await evaluate("api('reset')");
  const saved = await evaluate("api('control',{paused:true,speed:7})");
  const physics = () => evaluate('JSON.stringify(localSimulation.state)');
  const beforeCamera = physics();
  evaluate('yaw += 1; pitch -= .1; zoom(.8); updateAdaptiveTime()');
  assert.equal(physics(), beforeCamera);

  const rigidity = element('tide-rigidity');
  Object.assign(rigidity, { value: '2', valueAsNumber: 2, validity: { valid: true } });
  await rigidity.onchange();
  assert.equal(evaluate('localSimulation.tideSettings.rigidity'), 2);
  assert.equal(evaluate('planetRenderer.tideSettings.rigidity'), 2);
  assert.equal(evaluate('window.OrbitaCollisions.tideSettings.rigidity'), 1);
  assert.equal(evaluate('new window.OrbitaLocalSimulation().tideSettings.rigidity'), 1);

  // Hold the worker at its first frame. A scenario change must release the
  // queue even if the worker never responds again.
  let worker;
  sandbox.Worker = class {
    constructor() {
      worker = this;
    }
    postMessage(message) {
      if (message.state) this.initial = message;
    }
    terminate() {
      this.terminated = true;
    }
  };
  const jump = evaluate("api('time-jump',{years:10,replaySeconds:10})");
  await new Promise(setImmediate);
  assert.equal(worker.initial.tideSettings.rigidity, 2);
  const frame = { state: { ...saved, time: 365.25 }, progress: { percent: 10 } };
  await worker.onmessage({ data: { frame } });
  assert(evaluate('timePlayback'));
  const rejected = assert.rejects(jump, /cancelado/);
  const next = evaluate("api('load',{...state,time:123,speed:5})");
  await new Promise(setImmediate);
  assert(worker.terminated);
  await Promise.all([rejected, next]);
  assert.equal(evaluate('timePlayback'), null);
  assert.equal(evaluate('planetRenderer.playbackRotation'), null);
  assert.equal(element('game-time-progress').hidden, true);
  assert.equal(element('lab-undo').disabled, true);
  const active = physics();
  for (const data of [{ frame }, { progress: { percent: 90 } }, { state: saved }])
    await worker.onmessage({ data });
  assert.equal(physics(), active);
  assert.equal(evaluate('state.time'), 123);
  assert.equal(evaluate('state.speed'), 5);
  assert.equal(evaluate('timePlayback'), null);

  sandbox.Worker = undefined;
  const fallback = evaluate("api('time-jump',{years:5,replaySeconds:10})");
  await new Promise(setImmediate);
  assert(evaluate('timePlayback'));
  await Promise.all([assert.rejects(fallback, /cancelado/), evaluate("api('reset')")]);
  assert.equal(evaluate('state.time'), 0);
  assert.equal(evaluate('timePlayback'), null);
  assert(evaluate('[...trails.values()].every(points => points.every(p => p.time === 0))'));
  console.log(
    'Session isolation OK: camera, tides, replay cancellation, delayed frames and reset.',
  );
});

module.exports = Promise.resolve(module.exports).then(async () => {
  const evaluate = (code) => vm.runInContext(code, sandbox);
  const pair = fs.readFileSync('data/terra-buraco-negro.json', 'utf8');
  await evaluate("api('load'," + pair + ')');
  evaluate(
    "viewMode='solar';systemRoot=null;selectBody('sun');following=true;distance=targetDistance=.15;cameraTransition=null;pitch=1;roll=0",
  );
  element('adaptive-time').onchange({ target: { checked: true } });
  const checkFrame = (label) => {
    streamParticles = 0;
    evaluate('render(performance.now()+900)');
    assert(streamParticles >= 330, label + ' · ' + streamParticles);
  };
  checkFrame('Corrente na órbita');
  await evaluate("api('control',{paused:true,speed:35})");
  assert(evaluate('adaptiveSpeedLimit(state)') < 0.01);
  await evaluate("api('lab-step',{days:0.1})");
  checkFrame('Corrente após acelerar');
  element('binary-action').open = false;
  element('explore-close').onclick();
  evaluate('render(performance.now()+900)');
  await new Promise(setImmediate);
  assert.equal(evaluate('labUI.target'), 'sun');
  checkFrame('Corrente no Laboratório Estelar');
  element('lab-dialog').close();
  evaluate('distance=targetDistance=.15;cameraTransition=null');
  checkFrame('Retorno à órbita');
  await evaluate("api('reset')");
});

module.exports = Promise.resolve(module.exports).then(async () => {
  const evaluate = (code) => vm.runInContext(code, sandbox);
  evaluate("home();enterGalaxy();selectGalaxyStar('simbad-proxima-centauri')");
  await element('centauri-enter').onclick();
  await evaluate("api('control',{paused:true})");
  const masses = () =>
    Array.from(evaluate("state.bodies.filter(b=>b.kind==='star').map(b=>b.mass)"));
  const before = masses();
  for (const [index, name] of [
    [2, 'Proxima Centauri'],
    [1, 'Toliman'],
    [0, 'Rigil Kentaurus'],
  ]) {
    const id = index ? 'stellar-companion-' + index : 'sun';
    evaluate("selectBody('" + id + "')");
    element('explore-close').onclick();
    evaluate('render(performance.now()+900)');
    await new Promise(setImmediate);
    assert.equal(evaluate('selected'), id);
    assert.equal(evaluate('labUI.target'), id);
    assert.equal(element('stellar-workspace').hidden, true);
    assert.equal(element('binary-action').open, false);
    for (const hidden of [false, true, false]) {
      element('stellar-tab').onclick();
      assert.equal(element('stellar-workspace').hidden, hidden);
      assert(
        element('stellar-host').textContent.startsWith(name),
        element('stellar-host').textContent,
      );
    }
    assert.equal(Number(element('stellar-mass').value), before[index]);
    element('stellar-mass').value = String(before[index] * 1.1);
    element('stellar-fields').oninput({ target: element('stellar-mass') });
    await element('stellar-apply').onclick();
    const expected = [...before];
    expected[index] *= 1.1;
    assert.deepEqual(masses(), expected, element('stellar-warning').textContent);
    await element('stellar-undo').onclick();
    assert.deepEqual(masses(), before);
    element('lab-dialog').close();
  }
  console.log(
    'Alpha Centauri lab OK: selection, experiment tab, individual mass edits and undo for A, B and C.',
  );
});
