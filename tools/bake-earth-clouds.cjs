/* Reproducible spherical RGB cloud masks. Seeded value noise, finite fronts,
   cellular marine decks and sheared ice plumes; no longitude-space seams. */
const fs = require('node:fs'),
  path = require('node:path'),
  { encode } = require('./png.cjs');
const W = 2048,
  H = 1024,
  pixels = Buffer.alloc(W * H * 3),
  seed = 74193;
const clamp = (x) => Math.max(0, Math.min(1, x)),
  smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
function hash(x, y, z) {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ seed;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function noise(x, y, z = 0) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z);
  let a = x - ix,
    b = y - iy,
    c = z - iz;
  a = a * a * (3 - 2 * a);
  b = b * b * (3 - 2 * b);
  c = c * c * (3 - 2 * c);
  const mix = (x, y, t) => x + (y - x) * t;
  return mix(
    mix(
      mix(hash(ix, iy, iz), hash(ix + 1, iy, iz), a),
      mix(hash(ix, iy + 1, iz), hash(ix + 1, iy + 1, iz), a),
      b,
    ),
    mix(
      mix(hash(ix, iy, iz + 1), hash(ix + 1, iy, iz + 1), a),
      mix(hash(ix, iy + 1, iz + 1), hash(ix + 1, iy + 1, iz + 1), a),
      b,
    ),
    c,
  );
}
function fbm(x, y, z) {
  return (
    noise(x, y, z) * 0.53 +
    noise(x * 2.07 + 17, y * 2.07 - 9, z * 2.07) * 0.27 +
    noise(x * 4.13, y * 4.13 + 7, z * 4.13) * 0.13 +
    noise(x * 8.3, y * 8.3, z * 8.3) * 0.07
  );
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
  unit = (a) => a.map((v) => v / Math.hypot(...a));
// longitude, latitude, angular size, strength, orientation: independent storms.
const systems = [
  [80, 38, 0.95, 0.95, -0.2],
  [165, 42, 0.7, 0.9, 0.35],
  [-140, 40, 0.65, 0.8, -0.4],
  [-45, 48, 0.68, 0.9, 0.55],
  [66, -48, 0.92, 1, 0.08],
  [132, -46, 0.72, 0.9, -0.35],
  [-170, -43, 0.8, 0.85, 0.2],
  [-85, -47, 0.72, 0.85, -0.35],
  [-20, -42, 0.65, 0.85, 0.6],
  [95, -12, 0.46, 0.55, 0.8],
  [155, -8, 0.48, 0.6, -0.5],
  [-118, -20, 0.55, 0.6, 0.6],
  [-25, -15, 0.5, 0.65, -0.4],
  [130, 9, 0.4, 0.65, 0.5],
  [-65, 12, 0.4, 0.55, -0.2],
  [18, 8, 0.38, 0.5, 0.3],
].map(([lon, lat, r, strength, angle], i) => {
  lon *= Math.PI / 180;
  lat *= Math.PI / 180;
  const c = [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)],
    e = unit(cross([0, 0, 1], c)),
    n = cross(c, e);
  return { c, e, n, r, strength, angle, i };
});
const earth = require('./png.cjs').decode(
  fs.readFileSync(path.join(__dirname, '../static/assets/earth-geography.png')),
);
for (let y = 0; y < H; y++) {
  const lat = (0.5 - (y + 0.5) / H) * Math.PI;
  for (let x = 0; x < W; x++) {
    const lon = ((x + 0.5) / W - 0.5) * 2 * Math.PI,
      p = [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
    const atGeo =
        (Math.floor((y / H) * earth.height) * earth.width + Math.floor((x / W) * earth.width)) * 4,
      ocean = earth.pixels[atGeo + 2] > earth.pixels[atGeo + 1] * 1.18 ? 1 : 0.32;
    let low = 0,
      front = 0,
      cirrus = 0;
    for (const s of systems) {
      if (dot(p, s.c) < Math.cos(s.r * 1.4)) continue;
      const a = dot(p, s.e) / s.r,
        b = dot(p, s.n) / s.r,
        u = a * Math.cos(s.angle) - b * Math.sin(s.angle),
        v = a * Math.sin(s.angle) + b * Math.cos(s.angle),
        edge = 1 - smooth(0.55, 1.08, Math.hypot(u, v));
      if (edge <= 0) continue;
      const k = s.i * 13.7,
        warpX = fbm(u * 3 + 19, v * 3, k) - 0.5,
        warpY = fbm(u * 3 - 11, v * 3 + 7, k + 5) - 0.5,
        wx = u + warpX * 0.2,
        wy = v + warpY * 0.22;
      // Broken marine decks: perturb the Voronoi lattice, then open broad clearings.
      const gx = Math.floor(wx * 16),
        gy = Math.floor(wy * 16);
      let d1 = 9,
        d2 = 9;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const ix = gx + i,
            iy = gy + j,
            cx = (ix + 0.15 + 0.7 * hash(ix, iy, s.i)) / 16,
            cy = (iy + 0.15 + 0.7 * hash(ix, iy, s.i + 71)) / 16,
            d = Math.hypot(wx - cx, wy - cy);
          if (d < d1) {
            d2 = d1;
            d1 = d;
          } else d2 = Math.min(d2, d);
        }
      const holes = smooth(0.48, 0.67, fbm(wx * 5, wy * 5, k + 33)),
        cells =
          Math.exp((-d1 * d1) / (0.016 * 0.016)) * smooth(0.32, 0.62, fbm(wx * 45, wy * 45, k));
      low += cells * holes * edge * ocean * s.strength * 0.8;
      // Cubic Bezier ordinate, finite in u. The head curls only on one end.
      const t = clamp((wx + 1) / 2),
        curve =
          (1 - t) ** 3 * -0.32 +
          3 * (1 - t) ** 2 * t * 0.6 +
          3 * (1 - t) * t * t * -0.5 +
          t ** 3 * 0.25;
      const curl = 0.16 * Math.exp(-(((wx + 0.62) / 0.24) ** 2)),
        width = 0.045 + 0.06 * smooth(-0.8, 0.4, wx);
      const d = (wy - curve - curl) / width;
      const taper = smooth(-1, -0.72, wx) * (1 - smooth(0.65, 1.02, wx));
      const texture = fbm(wx * 22, wy * 30, k + 90),
        ragged = fbm(wx * 55, wy * 55, k + 3);
      const bank = Math.exp(-d * d * 0.7) * taper * smooth(0.32, 0.64, texture + ragged * 0.18);
      const core = Math.exp(-d * d * 1.8) * taper * smooth(0.52, 0.7, fbm(wx * 9, wy * 12, k + 80));
      front += (bank * 0.46 + core * 0.45) * s.strength * edge;
      const tail = (wy - curve - 0.14 - wx * 0.1) / 0.23,
        threads = fbm(wx * 7 + warpX, wy * 95 + wx * 11, k + 150);
      cirrus +=
        Math.exp(-tail * tail) *
        taper *
        smooth(0.52, 0.74, threads) *
        smooth(0.4, 0.66, fbm(wx * 17, wy * 17, k + 220)) *
        edge *
        s.strength *
        0.5;
    }
    const at = (y * W + x) * 3;
    pixels[at] = Math.round(clamp(low) * 255);
    pixels[at + 1] = Math.round(clamp(front) * 255);
    pixels[at + 2] = Math.round(clamp(cirrus) * 255);
  }
}
fs.writeFileSync(
  path.join(__dirname, '../static/assets/earth-clouds.png'),
  encode(W, H, pixels, 3),
);
console.log('Earth clouds: deterministic 2048 × 1024 RGB atlas');
