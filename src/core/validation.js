/** @template T
 * @param {T} value
 * @returns {T} */
function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

/** @param {unknown} value
 * @param {string} label
 * @param {number} min
 * @param {number} max */
const validateNumber = (value, label, min, max) => {
  const n = Number(value);
  if (
    value === null ||
    value === '' ||
    typeof value === 'boolean' ||
    !Number.isFinite(n) ||
    n < min ||
    n > max
  )
    throw new Error(`${label}: valor fora do intervalo ${min} a ${max}.`);
  return n;
};
/** @param {unknown} v
 * @param {string} label
 * @param {number} max */
const validateVector = (v, label, max) => {
  if (!Array.isArray(v) || v.length !== 3) throw new Error(`${label}: informe três coordenadas.`);
  return /** @type {import('../types/simulation').Vector3} */ (
    v.map((x) => validateNumber(x, label, -max, max))
  );
};
/** @param {unknown} x */
const isHexColor = (x) => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x);
export { cloneJson, validateNumber, validateVector, isHexColor };

// Playback rate in simulated days per real second, shared by controls and saves.
export const maxPlaybackDaysPerSecond = 1000;
/** @param {unknown} value */
export function validateSimulationSpeed(value) {
  return validateNumber(value, 'Velocidade', 0.1, maxPlaybackDaysPerSecond);
}
