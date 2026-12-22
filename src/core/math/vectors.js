/** @import { Vector3 } from '../../types/simulation' */

/**
 * Array.map preserva as três coordenadas, mas o tipo padrão perde o tamanho da tupla.
 * @param {Vector3} vector
 * @param {(component:number, axis:number)=>number} transform
 * @returns {Vector3}
 */
export function mapVector(vector, transform) {
  return /** @type {Vector3} */ (vector.map(transform));
}

/** @param {readonly number[]} a
 * @param {readonly number[]} b */
const dot = (a, b) => a.reduce((sum, component, axis) => sum + component * b[axis], 0);
/** @param {Vector3} a
 * @param {Vector3} b
 * @returns {Vector3} */
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export { dot, cross };
