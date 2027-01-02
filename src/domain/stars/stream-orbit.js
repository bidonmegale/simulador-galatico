import { G, KM_PER_AU } from '../../core/physics/units.js';
import { dot } from '../../core/math/vectors.js';

// Trajetória instantânea de uma parcela no referencial do receptor.
// Unidades locais: separação, velocidade circular e tempo dinâmico.
// A trilha externa é apenas uma indicação da dispersão, sem massa extra.
export function streamOrbit({ donor, hole }, outer = false) {
  const offset = donor.position.map((x, k) => x - hole.position[k]);
  const distance = Math.hypot(...offset);
  if (!(distance > 0 && hole.mass > 0)) return [];
  const radial = offset.map((x) => x / distance);
  const circular = Math.sqrt((G * hole.mass) / distance);
  const velocity = donor.velocity.map((v, k) => (v - hole.velocity[k]) / circular);
  const radialSpeed = dot(velocity, radial);
  const lateral = velocity.map((v, k) => v - radialSpeed * radial[k]);
  const speed = Math.hypot(...lateral);
  const tangent = lateral.map((v) => (speed > 1e-9 ? v / speed : 0));
  const surface = Math.min(0.8, donor.radius / KM_PER_AU / distance);
  const start = 1 + (outer ? surface : -surface);
  const horizon = hole.radius / KM_PER_AU / distance;
  const path = [];
  function append(x, y) {
    path.push({
      position: hole.position.map((v, k) => v + distance * (x * radial[k] + y * tangent[k])),
      radius: Math.hypot(x, y),
    });
  }
  let x = start,
    y = 0;
  // A cauda distante marca o rastro atrás da doadora. Reconstruímos
  // esse trecho para trás no tempo a partir da superfície externa.
  let vx = outer ? -radialSpeed : radialSpeed,
    vy = outer ? -speed : speed;
  const bound = vx * vx + vy * vy < 2 / start;
  append(x, y);
  // Verlet com passo local limitado. Encerrar no primeiro periastro,
  // no horizonte ou na saída de cena de uma parcela em escape.
  // Suprimir a oscilação do sinal radial por arredondamento em órbitas circulares.
  const nearlyCircular = Math.hypot(radialSpeed, start * speed ** 2 - 1) < 0.01;
  let approaching = radialSpeed <= 0;
  for (let i = 0; i < (outer ? 32 : 144); i++) {
    const r = Math.hypot(x, y);
    if (r <= Math.max(horizon, 0.0001) || r > 2.5) break;
    const step = 0.05 * Math.min(r ** 1.5, r / Math.hypot(vx, vy));
    vx -= (0.5 * step * x) / r ** 3;
    vy -= (0.5 * step * y) / r ** 3;
    x += step * vx;
    y += step * vy;
    const next = Math.hypot(x, y);
    if (next <= horizon) break;
    append(x, y);
    vx -= (0.5 * step * x) / next ** 3;
    vy -= (0.5 * step * y) / next ** 3;
    if (next < r) approaching = true;
    // O periastro não tem direção definida no limite circular. Usar
    // meia volta para a transição evita saltos por ruído do integrador.
    if (outer || !bound || (nearlyCircular ? i < 62 : !approaching || next < r)) continue;
    // Dissipação ilustrativa após a primeira passagem. A escala do
    // anel segue o momento angular específico (r_c = h²/GM).
    const ring = (start * speed) ** 2;
    if (ring <= 3 * horizon || speed < 1e-9) break;
    const angle = Math.atan2(y, x);
    for (let j = 1; j <= 180; j++) {
      const turn = j * 0.1;
      const radius =
        (ring + (next - ring) * Math.exp(-turn)) * Math.exp(-0.23 * Math.max(0, turn - 4));
      if (radius <= horizon) break;
      append(radius * Math.cos(angle + turn), radius * Math.sin(angle + turn));
    }
    break;
  }
  return path;
}
