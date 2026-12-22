function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function cross3(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function unit3(a) {
  const length = Math.hypot(...a) || 1;
  return a.map((v) => v / length);
}
function impactBasis(point) {
  const normal = unit3(point);
  const tangent = unit3(cross3(normal, Math.abs(normal[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0]));
  return { normal, tangent, across: cross3(normal, tangent) };
}
function randomImpact(i) {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export { cross3, randomImpact, dot3, unit3, impactBasis };
