import { clamp, randomSeed, TAU } from './coordinates.js';
import { smooth, wrap } from './dynamics.js';
export function drawBlackHole(view, g, width, height, days, labels = true) {
  const p = view.project(view.blackHole.position, width, height);
  if (!p) return null;
  const zoom = Math.log(Math.max(1, 42000 / view.camera.distance));
  const radius = clamp(
    3.5 + zoom * 11 + 5.5 * smooth(0, 1.8, zoom),
    3.5,
    Math.max(9, Math.min(width * 0.15, height * 0.19)),
  );
  if (
    p.x + radius * 3.4 < 0 ||
    p.x - radius * 3.4 > width ||
    p.y + radius * 3.4 < 0 ||
    p.y - radius * 3.4 > height
  )
    return null;
  const detailed = view.selected === view.blackHole.id && view.camera.distance < 100;
  const phase = view.reducedMotion ? 0 : wrap(days * 0.009);
  const layer = view.starLayer;
  if (layer?.direct && layer.available && layer.drawAccretion && !layer.gl.isContextLost()) {
    layer.drawAccretion(p, radius, width, height, view.camera, phase);
    // The background starfield is a transparent Canvas above the GPU layer.
    // Clear it inside the silhouette before placing the optional guide.
    g.save();
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = '#000';
    g.beginPath();
    g.arc(p.x, p.y, radius, 0, TAU);
    g.fill();
    g.restore();
  } else {
    drawCanvasDisk(view, g, p, radius, phase);
  }
  // Schwarzschild shadow radius = sqrt(27)/2 times the event horizon radius.
  const horizonRadius = (radius * 2) / Math.sqrt(27);
  const guide = detailed && view.horizonGuide;
  if (guide) {
    g.save();
    g.strokeStyle = '#080d1d99';
    g.lineWidth = 3;
    g.setLineDash([3, 4]);
    g.beginPath();
    g.arc(p.x, p.y, horizonRadius, 0, TAU);
    g.stroke();
    g.strokeStyle = '#a8daf2b0';
    g.lineWidth = 1;
    g.stroke();
    g.setLineDash([]);
    const title = 'Horizonte de eventos · guia';
    const caption = 'Silhueta aparente maior que o horizonte';
    const y = p.y + radius * 1.67;
    g.textAlign = 'center';
    g.lineJoin = 'round';
    g.lineWidth = 3.5;
    g.strokeStyle = '#050a16e6';
    g.font = '12px system-ui';
    g.fillStyle = '#c3e8fa';
    g.strokeText(title, p.x, y);
    g.fillText(title, p.x, y);
    g.font = '10px system-ui';
    g.fillStyle = '#e1dacf';
    g.strokeText(caption, p.x, y + 19);
    g.fillText(caption, p.x, y + 19);
    g.restore();
  }
  const selected = view.selected === view.blackHole.id;
  if ((labels || selected) && !detailed && p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height) {
    // The inspector already carries the description. On small screens
    // place the name clear of the bright midplane and the Sun's callout.
    const compact = width < 760 || p.x + radius + 240 > width;
    const x = compact ? clamp(p.x - 42, 8, width - 100) : p.x + radius * 1.2 + 8;
    const y = compact ? p.y + radius * 1.3 + 24 : p.y - radius * 0.9;
    g.save();
    g.lineWidth = 3;
    g.lineJoin = 'round';
    g.strokeStyle = '#060a16df';
    g.font = '12px system-ui';
    g.fillStyle = '#ffd397';
    g.strokeText(view.blackHole.name, x, y);
    g.fillText(view.blackHole.name, x, y);
    if (!compact && !selected) {
      const hint = 'Centro galáctico · clique para inspecionar';
      g.font = '10px system-ui';
      g.fillStyle = '#c5ad93';
      g.strokeText(hint, x, y + 17);
      g.fillText(hint, x, y + 17);
    }
    g.restore();
  }
  return {
    id: view.blackHole.id,
    x: p.x,
    y: p.y,
    r: Math.max(12, radius * 1.3),
    depth: p.depth,
    shadow_radius: radius,
    event_horizon_radius: horizonRadius,
    guide,
    phase,
    scale_exaggerated: true,
  };
}

function drawCanvasDisk(view, g, p, radius, phase) {
  const flattening = clamp(Math.abs(Math.sin(view.camera.pitch)) * 0.72, 0.12, 0.72);
  const glow = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius * 3.4);
  glow.addColorStop(0, '#ffe6bc30');
  glow.addColorStop(0.35, '#edb7751c');
  glow.addColorStop(0.7, '#a87c7210');
  glow.addColorStop(1, '#a87c7200');
  g.globalAlpha = 1;
  g.fillStyle = glow;
  g.fillRect(p.x - radius * 3.4, p.y - radius * 3.4, radius * 6.8, radius * 6.8);
  // Differential motion in the emitting gas. Draw the far arcs before
  // the silhouette, then the foreground streams across its lower rim.
  const streams = (front) => {
    const random = randomSeed(672);
    g.save();
    g.translate(p.x, p.y);
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'butt';
    // A broad base of unresolved streams supports the finer emitting arcs.
    const path = (a, orbit, offset) => {
      const x = Math.cos(a) * orbit * radius;
      const sine = Math.sin(a);
      const lens =
        radius *
        (sine > 0 ? 0.37 : 1.13) *
        sine *
        Math.exp((-x * x) / (radius * radius * 1.58)) *
        (1 - flattening);
      return [x, radius * (sine * orbit * flattening + offset) + lens];
    };
    const start = front ? 0 : Math.PI;
    const steps = radius < 18 ? 16 : 64;
    for (let band = 0; band < 8; band++) {
      const r = 1.22 + band * 0.095;
      g.strokeStyle = band < 2 ? '#ffe0ae' : '#ff9044';
      g.globalAlpha = (0.09 + 0.15 * (1 - smooth(4, 18, radius))) * (1 - band / 8);
      g.lineWidth = Math.max(1, radius * 0.2);
      g.beginPath();
      for (let k = 0; k <= steps; k++) {
        const [x, y] = path(start + (k * Math.PI) / steps, r, 0);
        if (k) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
    }
    if (radius < 18) {
      g.restore();
      return;
    }
    g.lineCap = 'round';
    for (let i = 0; i < 132; i++) {
      const orbit = 1.16 + random() ** 1.45 * 1.55;
      const angle = random() * TAU + phase * (orbit < 1.52 ? 3 : orbit < 2 ? 2 : 1);
      const span = 0.19 + random() * 1.42;
      const t = 1 - (orbit - 1.16) / 1.55;
      const thickness = 0.025 * (random() - 0.5);
      const heat = (0.055 + 0.26 * t * t) * (0.62 + 0.38 * Math.cos(angle));
      g.lineWidth = Math.max(0.6, radius * (0.003 + 0.017 * random()));
      g.strokeStyle = orbit < 1.42 ? '#ffe7bc' : orbit < 1.93 ? '#ffae62' : '#e16b41';
      g.globalAlpha = heat;
      let pen = false;
      g.beginPath();
      for (let k = 0; k <= 20; k++) {
        const a = angle + (span * k) / 20;
        const sine = Math.sin(a);
        if (sine > 0 !== front) {
          pen = false;
          continue;
        }
        const [x, y] = path(a, orbit + thickness + 0.013 * Math.sin(6 * a + 3 * orbit), thickness);
        if (pen) g.lineTo(x, y);
        else g.moveTo(x, y);
        pen = true;
      }
      g.stroke();
    }
    g.restore();
  };
  g.save();
  g.translate(p.x, p.y);
  g.scale(1, flattening);
  const gas = g.createRadialGradient(0, 0, 0, 0, 0, radius * 2.9);
  gas.addColorStop(0, '#ffe6b800');
  gas.addColorStop(0.26, '#ffe6b870');
  gas.addColorStop(0.4, '#f8d5a66b');
  gas.addColorStop(0.58, '#ddb18b38');
  gas.addColorStop(0.8, '#b4877615');
  gas.addColorStop(1, '#b4877600');
  g.globalAlpha = view.reducedMotion ? 1 : 0.96 + 0.04 * Math.cos(phase);
  g.fillStyle = gas;
  g.fillRect(-radius * 2.9, -radius * 2.9, radius * 5.8, radius * 5.8);
  g.restore();
  g.globalAlpha = 1;
  streams(false);
  const silhouette = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius * 1.02);
  silhouette.addColorStop(0, '#010205');
  silhouette.addColorStop(0.96, '#010205');
  silhouette.addColorStop(1, '#01020500');
  g.fillStyle = silhouette;
  g.fillRect(p.x - radius * 1.02, p.y - radius * 1.02, radius * 2.04, radius * 2.04);
  // Continuous radial emission gives an antialiased ivory/gold photon ring.
  const ring = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius * 1.5);
  ring.addColorStop(0, '#ffd79a00');
  ring.addColorStop(0.64, '#ffd79a00');
  ring.addColorStop(0.675, '#fff4dce6');
  ring.addColorStop(0.7, '#ffe2b69e');
  ring.addColorStop(0.76, '#efb87830');
  ring.addColorStop(1, '#efb87800');
  g.fillStyle = ring;
  g.fillRect(p.x - radius * 1.5, p.y - radius * 1.5, radius * 3, radius * 3);
  streams(true);
}
