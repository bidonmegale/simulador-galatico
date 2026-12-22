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
const validateVector = (v, label, max) => {
  if (!Array.isArray(v) || v.length !== 3) throw new Error(`${label}: informe três coordenadas.`);
  return /** @type {import('../types/simulation').Vector3} */ (
    v.map((x) => validateNumber(x, label, -max, max))
  );
};
const isHexColor = (x) => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x);
export { cloneJson, validateNumber, validateVector, isHexColor };
