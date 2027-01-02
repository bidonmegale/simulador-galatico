import { KM_PER_AU } from '../../core/physics/units.js';
import { luminositySolar } from '../../domain/stars/model.js';

// Projetar uma direção celeste no referencial da câmera. Z positivo aponta
// para o observador, portanto a metade visível tem profundidade negativa.
export function skyProjection(direction, matrix, cx, cy, focal) {
  const [x, y, z] = [0, 1, 2].map((row) =>
    direction.reduce((sum, v, k) => sum + v * matrix[row * 3 + k], 0),
  );
  if (z >= 0) return null;
  const scale = focal / -z;
  return { x: cx + x * scale, y: cy - y * scale, scale, depth: -z };
}

export function skyMarkers(stars, observer, project, pixelRatio, realScale) {
  const markers = [];
  for (const star of stars) {
    if (star === observer || star.kind !== 'star') continue;
    const direction = star.position.map((v, k) => v - observer.position[k]);
    const distance = Math.hypot(...direction);
    if (!(distance > 0)) continue;
    const screen = project(star, direction);
    if (!screen) continue;
    const flux = luminositySolar(star) / distance ** 2;
    const physical = (star.radius / KM_PER_AU) * screen.scale;
    const radius = Math.max(
      physical,
      pixelRatio * (realScale ? 0.65 : Math.min(5, 1 + 2 * (flux * 1e8) ** 0.12)),
    );
    markers.push({ star, x: screen.x, y: screen.y, radius, flux, depth: screen.depth });
  }
  // Resolver fontes muito próximas sem alterar o ponto médio nem inverter
  // a orientação. A escala real conserva a separação angular projetada.
  if (!realScale)
    for (let i = 0; i < markers.length; i++)
      for (let j = 0; j < i; j++) {
        const a = markers[i],
          b = markers[j];
        const dx = a.x - b.x,
          dy = a.y - b.y;
        const gap = Math.hypot(dx, dy);
        if (!gap || gap >= 26 * pixelRatio) continue;
        const shift = (Math.min(96, (26 * pixelRatio) / gap) - 1) / 2;
        a.x += dx * shift;
        a.y += dy * shift;
        b.x -= dx * shift;
        b.y -= dy * shift;
      }
  return markers.sort((a, b) => b.depth - a.depth);
}

export function drawSkyStars(context, markers, width, height, pixelRatio = 1) {
  context.save();
  context.globalCompositeOperation = 'screen';
  for (const { star, x, y, radius, flux } of markers) {
    const reach = Math.max(14 * pixelRatio, radius * 7);
    if (x < -reach || y < -reach || x > width + reach || y > height + reach) continue;
    const halo = context.createRadialGradient(x, y, 0, x, y, reach);
    halo.addColorStop(0, star.color);
    halo.addColorStop(0.22, star.color + '70');
    halo.addColorStop(0.55, star.color + '20');
    halo.addColorStop(1, star.color + '00');
    context.globalAlpha = Math.min(1, Math.max(0.18, (flux * 1e8) ** 0.15));
    context.fillStyle = halo;
    context.fillRect(x - reach, y - reach, reach * 2, reach * 2);
    context.fillStyle = star.color;
    context.beginPath();
    context.arc(x, y, radius, 0, 2 * Math.PI);
    context.fill();
  }
  context.restore();
}
