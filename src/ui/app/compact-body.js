export function createCompactBodyPainter(rgba) {
  // Compact-object artwork uses the projected core radius as its unit.
  function compactGlow(g, x, y, size, stops) {
    const gradient = g.createRadialGradient(x, y, 0, x, y, size);
    for (const [at, color] of stops) gradient.addColorStop(at, color);
    g.fillStyle = gradient;
    g.fillRect(x - size, y - size, size * 2, size * 2);
  }
  function drawAccretionDisk(g, color, phase) {
    g.rotate(-0.24);
    compactGlow(g, 0, 0, 4.8, [
      [0, rgba(color, 0.34)],
      [0.42, rgba(color, 0.13)],
      [1, rgba(color, 0)],
    ]);
    const disk = g.createLinearGradient(-3.9, 0, 3.9, 0);
    disk.addColorStop(0, rgba(color, 0.12));
    disk.addColorStop(0.23, '#fff1c9');
    disk.addColorStop(0.46, color);
    disk.addColorStop(1, rgba(color, 0.25));
    // The far side bends above and below the silhouette.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const u = i / 7;
        g.strokeStyle = rgba(color, 0.5 * (1 - u) + 0.05);
        g.lineWidth = 0.12;
        g.beginPath();
        g.moveTo(-2.35, 0.02);
        g.bezierCurveTo(-1.12, 0, -1.48, side * (1.45 + u * 0.73), 0, side * (1.22 + u * 0.54));
        g.bezierCurveTo(1.32, side * (1.24 + u * 0.65), 1.16, 0, 2.25, 0.01);
        g.stroke();
      }
    }
    g.fillStyle = '#030409';
    g.beginPath();
    g.arc(0, 0, 1.06, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#ffe7bc';
    g.lineWidth = 0.045;
    g.stroke();
    // Draw the rear half outside the shadow, then the near half across it.
    g.strokeStyle = disk;
    for (let i = 0; i < 18; i++) {
      const u = i / 17;
      const a = 1.17 + 2.7 * u;
      const h = 0.18 + 0.37 * u;
      const gap = Math.asin(Math.min(1, 1.07 / a));
      g.globalAlpha = 0.25 + 0.7 * Math.pow(1 - u, 0.8);
      g.lineWidth = 0.08 + 0.06 * u;
      g.beginPath();
      g.ellipse(0, 0, a, h, 0, Math.PI, Math.PI * 1.5 - gap);
      g.stroke();
      g.beginPath();
      g.ellipse(0, 0, a, h, 0, Math.PI * 1.5 + gap, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.ellipse(0, 0, a, h, 0, 0, Math.PI);
      g.stroke();
      const angle = 0.18 + ((i * 0.77 + phase * 0.13) % (Math.PI - 0.6));
      g.globalAlpha = 0.32 * (1 - u);
      g.lineWidth = 0.045;
      g.beginPath();
      g.ellipse(0, 0, a, h, 0, angle, angle + 0.38);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  function drawCompactBody(g, b, x, y, r, seconds) {
    g.save();
    g.translate(x, y);
    g.scale(r, r);
    const color = b.color;
    if (b.kind === 'black_hole') {
      drawAccretionDisk(g, color, seconds);
      g.restore();
      return;
    }
    const pulsar = b.kind === 'pulsar';
    const magnetar = b.kind === 'magnetar';
    const phase = seconds * (pulsar ? 1.6 : 0.55);
    g.rotate(pulsar ? -0.52 + 0.32 * Math.sin(phase) : magnetar ? -0.42 : -0.2);
    compactGlow(g, 0, 0, 3.5, [
      [0, rgba(color, 0.65)],
      [0.3, rgba(color, 0.42)],
      [0.53, rgba(color, 0.11)],
      [1, rgba(color, 0)],
    ]);
    if (pulsar) {
      const length = 4.7 + 1.1 * Math.cos(phase);
      for (const side of [-1, 1]) {
        for (const spread of [0.76, 0.37, 0.11]) {
          const beam = g.createLinearGradient(0, side * 0.72, 0, side * length);
          beam.addColorStop(0, '#effaff');
          beam.addColorStop(0.21, rgba(color, 0.66));
          beam.addColorStop(1, rgba(color, 0));
          g.fillStyle = beam;
          g.beginPath();
          g.moveTo(-0.09, side * 0.72);
          g.lineTo(-spread, side * length);
          g.lineTo(spread, side * length);
          g.lineTo(0.09, side * 0.72);
          g.closePath();
          g.fill();
        }
      }
    }
    if (magnetar) {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          const span = 1.3 + i * 0.49;
          const lift = 1.35 + i * 0.25 + 0.09 * Math.sin(phase + i * 0.6);
          g.lineWidth = 0.045 + 0.014 * (4 - i);
          g.strokeStyle = rgba(color, 0.68 - i * 0.095);
          g.beginPath();
          g.moveTo(side * 0.18, -0.88);
          g.bezierCurveTo(side * span, -lift * 1.7, side * span, lift * 1.5, side * 0.16, 0.9);
          g.stroke();
        }
      }
    }
    const surface = g.createRadialGradient(-0.22, -0.33, 0.05, 0, 0, 1);
    surface.addColorStop(0, '#fffdfa');
    surface.addColorStop(0.47, '#e7f5ff');
    surface.addColorStop(0.82, color);
    surface.addColorStop(1, magnetar ? '#785699' : '#5781a6');
    g.fillStyle = surface;
    g.beginPath();
    g.arc(0, 0, 1, 0, Math.PI * 2);
    g.fill();
    g.clip();
    for (const side of [-1, 1]) {
      const spotX = side * (pulsar ? 0.08 : 0.3 * Math.cos(phase));
      const spotY = side * 0.8;
      compactGlow(g, spotX, spotY, 0.53, [
        [0, '#ffffff'],
        [0.27, '#fff6dd'],
        [1, rgba(color, 0)],
      ]);
    }
    if (magnetar) {
      g.strokeStyle = '#fff4e6';
      g.lineWidth = 0.052;
      g.beginPath();
      g.moveTo(-0.4, -0.92);
      g.quadraticCurveTo(0.48, -0.36, -0.03, -0.08);
      g.quadraticCurveTo(-0.36, 0.17, 0.38, 0.54);
      g.stroke();
    }
    g.restore();
  }

  return drawCompactBody;
}
