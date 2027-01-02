const assert = require('node:assert/strict');
const fs = require('node:fs');
const {
  speedPercent,
  speedFromPercent,
  numericScale,
  installNumericControls,
  setCompanionCurve,
} = require('../src/ui/app/numeric-controls.js');
const { stellarAdjustments } = require('../src/domain/stars/adjustments.js');
const { adjustBodySize, adjustComposition } = require('../src/domain/planets/adjustments.js');

const limits = { minMass: 0, maxMass: 3330000, maxRadius: 7000000 };
const earth = { mass: 1, radius: 6371 };
assert.equal(adjustBodySize('radius', 7000, earth, limits).mass, 1);
assert.equal(adjustBodySize('radius', 63710, earth, limits).mass, 62.5);
assert.equal(adjustBodySize('radius', 63710, { mass: 0 }, limits).mass, 0);
assert.equal(adjustBodySize('mass', 128, earth, limits).radius, 12742);
assert.deepEqual(adjustComposition('rock', 60, { water: 0, rock: 100, metal: 0 }), {
  water: 20,
  metal: 20,
});

// Simule os eventos dos controles usando os atributos reais do HTML.
const html = fs.readFileSync('static/index.html', 'utf8');
const inputs = {};
const events = {};
const fields = [];
const form = { elements: { kind: { value: 'planet' } } };
function makeInput() {
  return {
    dataset: {},
    id: '',
    name: '',
    min: '',
    max: '',
    step: '',
    value: '',
    get valueAsNumber() {
      return this.value === '' ? NaN : Number(this.value);
    },
    setAttribute(key, value) {
      this[key] = value;
    },
    dispatchEvent(event) {
      events[event.type]();
    },
    closest() {
      return { textContent: this.id || this.name, before() {} };
    },
  };
}
for (const [tag] of html.matchAll(/<input\b[^>]*>/g)) {
  const field = makeInput();
  for (const [, key, value] of tag.matchAll(/([\w-]+)="([^"]*)"/g)) field[key] = value;
  if (field.id) inputs[field.id] = field;
  if (field.type !== 'number') continue;
  if (field.name) {
    field.form = form;
    form.elements[field.name] = field;
  }
  if (field.id === 'lab-sphere-layer') {
    field.dataset.kgPerMeter = '1e18';
  }
  fields.push(field);
}
const previousDocument = globalThis.document;
const previousObserver = globalThis.MutationObserver;
try {
  globalThis.MutationObserver = class {
    observe() {}
  };
  globalThis.document = {
    querySelectorAll: () => fields,
    createElement: (tag) =>
      tag === 'input'
        ? makeInput()
        : {
            append(label, slider) {
              assert(!inputs[slider.id]);
              inputs[slider.id] = slider;
            },
          },
    addEventListener: (name, fn) => (events[name] = fn),
  };
  installNumericControls((id) => inputs[id]);
  for (const field of fields) {
    const id = field.id || 'create-' + field.name;
    const slider = inputs[id + '-range'];
    assert.equal(slider.type, 'range', id);
    if (id.startsWith('stellar-') && id !== 'stellar-period') continue;
    const scale = numericScale(field);
    const samples = [0, 0.1, 0.5, 0.9, 1].map(scale.value);
    assert(samples.every(Number.isFinite), id);
    assert(
      samples.every((sample, i) => !i || sample > samples[i - 1]),
      id,
    );
    assert(Math.abs(scale.position(samples[0])) < 1e-10, id);
    assert(Math.abs(scale.position(samples.at(-1)) - 1) < 1e-10, id);
  }
  function drag(id, position) {
    const slider = inputs[id + '-range'];
    slider.value = position;
    slider.oninput({ stopPropagation() {} });
  }
  const { mass, radius } = form.elements;
  drag('create-radius', numericScale(radius).position(63710));
  assert.equal(+mass.value, 62.5);
  drag('create-radius', numericScale(radius).position(6371));
  assert.equal(+mass.value, 1);
  inputs['create-radius-range'].onchange({ stopPropagation() {} });
  form.elements.kind.value = 'black_hole';
  drag('create-radius', 0.1);
  assert.equal(+mass.value, 1);
  drag('lab-water-fraction', 0.6);
  assert.equal(+inputs['lab-rock-fraction'].value, 40);
  drag('create-vx', 0.5);
  assert.equal(+form.elements.vx.value, 0);
  const companion = (key) => inputs['binary-' + key];
  const star = { mass: 1, radius: 1, temperature: 5772, luminosity: 1 };
  for (const [key, value] of Object.entries(star)) if (companion(key)) companion(key).value = value;
  setCompanionCurve(
    companion,
    stellarAdjustments(star, [
      [0.1, 0.2, 3000],
      [10, 5, 20000],
    ]),
  );
  drag('binary-radius', 1);
  assert(+companion('mass').value > 1);
  assert(+companion('temperature').value > 5772);
  form.elements.kind.value = 'moon';
  drag('create-x', numericScale(form.elements.x).position(384400));
  assert.equal(+form.elements.x.value, 384400);
  inputs['orbit-size'].max = '149597870700';
  events.change();
  drag('orbit-size', 1);
  assert.equal(+inputs['orbit-size'].value, 149597870700);
} finally {
  globalThis.document = previousDocument;
  globalThis.MutationObserver = previousObserver;
}

assert.equal(speedFromPercent(0), 0.1);
assert.equal(speedFromPercent(100), 1000);
for (const rate of [0.1, 2, 35, 365, 400, 1000]) {
  assert(Math.abs(speedFromPercent(speedPercent(rate)) - rate) < 1e-9);
}
