import { cross3, randomImpact } from './vectors.js';
import { glowDisc } from './meteors.js';
import { ease01 } from './timing.js';

// Front depth of a spheroid in view coordinates, matching relaxedSurface
// and mergingWorld. Canvas trails must not shine through either world.
function spheroidDepth(axis, center, axial, radial) {
  const inverse = 1 / (radial * radial);
  const stretch = 1 / (axial * axial) - inverse;
  const a = inverse + stretch * axis[2] * axis[2];
  return (x, y) => {
    x -= center[0];
    y -= center[1];
    const along = x * axis[0] + y * axis[1];
    const b = stretch * along * axis[2];
    const disc = b * b - a * ((x * x + y * y) * inverse + stretch * along * along - 1);
    return disc < 0 ? -Infinity : center[2] + (Math.sqrt(disc) - b) / a;
  };
}
function contactView(frame, axis, tangent) {
  const [distance, drift, axial, radial] = frame.shape;
  const center = axis.map((v, k) => v * distance + tangent[k] * drift);
  // The screen basis (right, up, toward eye) reverses handedness.
  const hostAxis = 1 - frame.strain;
  const across = cross3(tangent, axis);
  const host = spheroidDepth(axis, [0, 0, 0], hostAxis, 1 / Math.sqrt(hostAxis));
  const source = spheroidDepth(axis, center, axial, radial);
  /** @param {number[]} point */
  const visible = ([x, y, z], slack = 0.002) => z + slack >= Math.max(host(x, y), source(x, y));
  return { axis, tangent, across, center, host, source, visible };
}

// Limites em raios do alvo, com Y positivo para cima. Só o que passa pelo
// shader precisa caber aqui. Os detritos orbitais usam o Canvas separadamente.
export function contactBounds(frame, view, effect, age, globeExtent, slabs, project) {
  const axial = 1 - frame.strain;
  const halo = 1.12 * Math.max(axial, 1 / Math.sqrt(axial));
  const radius = Math.max(globeExtent, halo);
  let left = -radius;
  let right = radius;
  let top = radius;
  let bottom = -radius;
  function include([x, y], size) {
    left = Math.min(left, x - size);
    right = Math.max(right, x + size);
    top = Math.max(top, y + size);
    bottom = Math.min(bottom, y - size);
  }
  include(view.center, Math.max(frame.shape[2], frame.shape[3]));

  // Limites superiores das duas esferas de giantEjectaVolume. Desconsidere
  // a atenuação para cobrir também choques oblíquos e jatos vistos de lado.
  const scale = Math.max(0.06, Math.min(0.8, effect.contactScale));
  const root = Math.sqrt(age + 0.02);
  const opening = ease01(age / 1.8);
  const reach = scale * (0.22 + 2.38 * root * (0.48 + 0.52 * opening));
  const width = scale * (0.16 + 1.19 * root * (0.62 + 0.38 * opening));
  // O centro se desloca até hypot(0.38, 0.35) vezes o alcance a partir do contato.
  include(view.axis, 1.37 * reach + 1.2 * width);
  if (frame.rim) {
    const [height, offset, rimRadius] = frame.rim;
    const center = view.axis.map((v, i) => v * height + view.tangent[i] * offset);
    const spread = 0.01 + 1.12 * (1 - Math.exp(-3.2 * frame.phase)) + 0.26 * frame.phase;
    include(center, rimRadius + scale * (0.12 + 1.68 * spread));
  }
  // giantSlabs limita o quadrado da distância a 2,9 raios ao quadrado.
  for (let i = 0; i < (slabs?.length ?? 0); i += 4)
    if (slabs[i + 3] > 0) include(project(slabs.subarray(i, i + 3)), 1.71 * slabs[i + 3]);
  return { left, right, top, bottom };
}

// The cores are in the WebGL volume. Add a soft bloom at exposed parts
// of the seam, then resolve the fastest droplets below the volume's pixel
// scale. The azimuth stays fixed in the rotating collision frame.
function drawContactSpray(g, frame, view, screen, scale, effect, solid, lowDetail) {
  if (!frame.rim || frame.pulse <= 0 || scale * effect.contactScale < 2) return;
  const { axis, tangent, across, visible } = view;
  const [h, d, r, tilt] = frame.rim;
  const cs = Math.cos(tilt);
  const sn = Math.sin(tilt);
  const age = frame.phase;
  const power = frame.pulse;
  const size = effect.contactScale;
  const px = scale * size;
  const origin = axis.map((v, k) => h * v + d * tangent[k]);
  const down = tangent.map((v, k) => v * cs - axis[k] * sn);
  const up = axis.map((v, k) => v * cs + tangent[k] * sn);
  const point = (angle, run, lift) => {
    const x = Math.cos(angle) * (r + run);
    const y = Math.sin(angle) * (r + run);
    return origin.map((v, k) => v + x * down[k] + y * across[k] + lift * up[k]);
  };
  g.save();
  g.globalCompositeOperation = 'lighter';
  const samples = lowDetail ? 24 : 48;
  const glow = power * (0.45 + 0.55 * Math.exp(-age * 3));
  for (let i = 0; i < samples; i++) {
    const angle = (i * 2 * Math.PI) / samples;
    const q = point(angle, size * 0.025, 0);
    if (!visible(q, 0.012 * size)) continue;
    const [x, y] = screen(q);
    const heat = glow * (0.82 + 0.26 * Math.sin(5 * angle + age) + 0.22 * randomImpact(i));
    glowDisc(g, x, y, px * (0.61 + 0.37 * age), (heat * 4.7) / samples);
  }
  if (solid)
    for (let i = 0; i < (lowDetail ? 48 : 112); i++) {
      const family = Math.floor(i / 4);
      const seed = randomImpact(i + 830);
      const angle = family * 2.399963 + (seed - 0.5) * 0.2;
      const lag = age - 0.23 * randomImpact(family + 912) - 0.042 * seed;
      if (lag <= 0) continue;
      const bias = (effect.obliquity || 0) * Math.cos(angle);
      const speed = (1.6 + 2.1 * randomImpact(family + 321) + 1.25 * seed) * (1 + 0.43 * bias);
      const travel = (t) => (size * t * speed) / (1 + 0.95 * t);
      const flight = (t) => {
        const run = travel(t);
        return point(
          angle + 0.08 * t,
          run,
          run * (0.04 + 0.45 * randomImpact(family + 146) + 0.18 * bias - 0.28 * t),
        );
      };
      const q = flight(lag);
      if (!visible(q)) continue;
      const prev = flight(Math.max(0, lag - 0.026 - 0.035 * seed));
      const [x, y] = screen(q);
      const [x0, y0] = screen(prev);
      const width = Math.max(0.46, Math.min(3, px * (0.005 + 0.015 * seed ** 3)));
      const alpha = power * ease01(lag / 0.055) * Math.exp(-lag * 1.25);
      if (visible(prev)) {
        g.lineWidth = width * 0.92;
        g.strokeStyle = `rgba(255,148,54,${alpha * 0.68})`;
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x, y);
        g.stroke();
      }
      g.fillStyle = `rgba(255,215,139,${alpha})`;
      g.beginPath();
      g.arc(x, y, width, 0, Math.PI * 2);
      g.fill();
    }
  g.restore();
}

export { contactView, drawContactSpray };
