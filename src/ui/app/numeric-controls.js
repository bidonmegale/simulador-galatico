import { maxPlaybackDaysPerSecond } from '../../core/validation.js';
import { KM_PER_AU, SOLAR_RADIUS_KM } from '../../core/physics/units.js';
import { adjustBodySize, adjustComposition } from '../../domain/planets/adjustments.js';
import { compactKinds } from '../../domain/stars/model.js';

const minimumSpeed = 0.1;
const speedRatio = maxPlaybackDaysPerSecond / minimumSpeed;

export function speedFromPercent(percent) {
  return minimumSpeed * speedRatio ** (percent / 100);
}

export function speedPercent(daysPerSecond) {
  return (100 * Math.log(daysPerSecond / minimumSpeed)) / Math.log(speedRatio);
}

// Os demais limites vêm dos próprios campos, inclusive ao trocar unidades.
const limits = {
  'stellar-period': [0.001, 1e8],
  'binary-mass': [0.001, 600],
  'binary-radius': [1e-6, 1e9 / SOLAR_RADIUS_KM],
  'binary-temperature': [1, 1e7],
  'binary-separation': [0.0001, 1000],
  'binary-phase': [-360, 360],
  'shot-speed': [1, 10000],
  'shot-direction': [-360, 360],
  'shot-mass': [1e-15, 4000],
  'shot-radius': [0.001, 200000],
};

const binaryCurves = new WeakMap();

function numericBounds(field, key) {
  const curve = binaryCurves.get(field);
  if (curve) {
    const dimension = key.slice('binary-'.length);
    return [10 ** curve.min(dimension), 10 ** curve.max(dimension)];
  }
  if (key === 'lab-sphere-layer') {
    const kgPerMeter = Number(field.dataset.kgPerMeter) || 1;
    return [1 / kgPerMeter, 1e30 / kgPerMeter];
  }
  if (limits[key]) return limits[key];
  if (field.min !== '') return [+field.min, +field.max];
  const moonPosition = ['x', 'y', 'z'].includes(key) && field.form.elements.kind.value === 'moon';
  const extent = moonPosition ? 10000 * KM_PER_AU : 10000;
  return [-extent, extent];
}

export function numericScale(field) {
  const key = field.id || field.name;
  const [min, max] = numericBounds(field, key);
  const step = field.step === 'any' ? 0 : Number(field.step || 1);
  // Escala simétrica nas coordenadas e velocidades, com zero no centro.
  const signed = min <= -10000;
  const log = min > 0 && max / min >= 500;
  const offset =
    key === 'mass' ? 1e-15 : key === 'lab-internal-flux' || key === 'lab-optical-depth' ? 0.01 : 0;
  const encode = signed
    ? Math.asinh
    : log || offset
      ? (value) => Math.log10(value + offset)
      : (value) => value;
  const decode = signed
    ? Math.sinh
    : log || offset
      ? (value) => 10 ** value - offset
      : (value) => value;
  const low = encode(min);
  const high = encode(max);
  return {
    position: (value) => (encode(Math.max(min, value)) - low) / (high - low),
    value(position) {
      if (position <= 0) return min;
      if (position >= 1) return max;
      const raw = decode(low + position * (high - low));
      const rounded = step ? min + Math.round((raw - min) / step) * step : raw;
      return Math.max(min, Math.min(max, Number(rounded.toPrecision(step ? 12 : 5))));
    },
  };
}

export function setCompanionCurve(field, curve) {
  for (const key of ['mass', 'radius', 'temperature']) binaryCurves.set(field(key), curve);
}

function linkedGroup(field, $) {
  const key = field.id || field.name;
  if (key.endsWith('-fraction')) {
    return {
      fields: ['water', 'rock', 'metal'].map((name) => $('lab-' + name + '-fraction')),
      property: (input) => input.id,
      adjust: adjustComposition,
    };
  }
  const prefix = key.startsWith('binary-') ? 'binary-' : key.startsWith('shot-') ? 'shot-' : '';
  const property = (input) => (prefix ? input.id.slice(prefix.length) : input.name);
  if (prefix === 'binary-') {
    const curve = binaryCurves.get($('binary-mass'));
    if (!curve || !['mass', 'radius', 'temperature'].includes(property(field))) return;
    return {
      fields: ['mass', 'radius', 'temperature'].map((name) => $(prefix + name)),
      property,
      adjust: curve.adjust,
    };
  }
  if (!['mass', 'radius'].includes(property(field))) return;
  if (!prefix && compactKinds.includes(field.form.elements.kind.value)) return;
  const fields = ['mass', 'radius'].map((name) =>
    prefix ? $(prefix + name) : field.form.elements[name],
  );
  const bounds = prefix
    ? { minMass: 1e-15, maxMass: 4000, maxRadius: 200000 }
    : { minMass: 0, maxMass: +fields[0].max, maxRadius: +fields[1].max };
  return {
    fields,
    property,
    adjust: (name, value, start) => adjustBodySize(name, value, start, bounds),
  };
}

function beginAdjustment(field, $) {
  const group = linkedGroup(field, $);
  if (!group) return () => {};
  const { fields, property, adjust } = group;
  const start = Object.fromEntries(fields.map((input) => [property(input), input.valueAsNumber]));
  if (Object.values(start).some((value) => !Number.isFinite(value) || value < 0)) return () => {};
  return (value) => {
    const changes = adjust(property(field), value, start);
    for (const input of fields) {
      const next = changes[property(input)];
      if (input !== field && Number.isFinite(next)) input.value = Number(next.toPrecision(10));
    }
  };
}

export function installNumericControls($) {
  const controls = [];
  for (const field of /** @type {NodeListOf<HTMLInputElement>} */ (
    document.querySelectorAll('input[type="number"]')
  )) {
    if (field.id && $(field.id + '-range')) continue;
    const label = field.closest('label');
    const container = document.createElement('div');
    container.className = 'numeric-control';
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.id = (field.id || 'create-' + field.name) + '-range';
    slider.min = '0';
    slider.max = '1';
    slider.step = 'any';
    label.before(container);
    container.append(label, slider);
    let previous;
    function sync() {
      const state = [
        field.value,
        field.disabled,
        field.min,
        field.max,
        field.dataset.kgPerMeter,
        field.form?.elements['kind']?.value,
        binaryCurves.get(field),
      ];
      if (previous && state.every((value, index) => value === previous[index])) return;
      previous = state;
      slider.disabled = field.disabled;
      slider.setAttribute('aria-label', label.textContent.trim().replace(/\s+/g, ' '));
      slider.value = String(
        Number.isFinite(field.valueAsNumber)
          ? numericScale(field).position(field.valueAsNumber)
          : 0,
      );
      slider.setAttribute('aria-valuetext', field.value || 'Sem valor');
    }
    controls.push(sync);
    const observer = new MutationObserver(sync);
    observer.observe(field, {
      attributes: true,
      attributeFilter: ['min', 'max', 'disabled', 'data-kg-per-meter'],
    });
    let adjust;
    slider.onpointerdown = () => {
      adjust = null;
    };
    slider.oninput = (event) => {
      event.stopPropagation();
      // A prévia recebe um único evento com todos os campos já coerentes.
      adjust ??= beginAdjustment(field, $);
      const value = numericScale(field).value(slider.valueAsNumber);
      adjust(value);
      field.value = String(value);
      field.dispatchEvent(new Event('input', { bubbles: true }));
    };
    slider.onchange = (event) => {
      event.stopPropagation();
      adjust = null;
      field.dispatchEvent(new Event('change', { bubbles: true }));
    };
  }
  if (!controls.length) return;
  // Seleções, atalhos e abertura de painéis também escrevem em .value.
  const syncAll = () => controls.forEach((sync) => sync());
  for (const name of ['input', 'change', 'click', 'pointerup'])
    document.addEventListener(name, syncAll);
  for (const name of ['toggle', 'reset'])
    document.addEventListener(name, () => requestAnimationFrame(syncAll), true);
  syncAll();
}
