import { viewMatrix } from './coordinates.js';
import { dot3 } from './vectors.js';
import { visualNow } from './meteors.js';

function drawOrbitalSunshade(context, body, x, y, radius, options) {
  const blocked = body.environment?.sunshade_percent;
  if (!(blocked > 0)) return;
  const scale = radius * (options.zoom || 1);
  const center = options.center || [0, 0];
  const view = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
  const light = options.light || [-0.8, 0.5, 0.3];
  const dx = dot3(light, view.slice(0, 3));
  const dy = -dot3(light, view.slice(3, 6));
  // Schematic separation keeps the reflector readable beside the illuminated globe.
  const angle = Math.hypot(dx, dy) > 0.02 ? Math.atan2(dy, dx) : -0.8;
  const size = Math.max(3, Math.min(50, scale * 0.27)) * (0.55 + 0.45 * Math.sqrt(blocked / 100));
  const orbit = scale + size * 1.5 + 2;
  context.save();
  context.translate(
    x - center[0] * scale + orbit * Math.cos(angle),
    y + center[1] * scale + orbit * Math.sin(angle),
  );
  context.rotate(angle + Math.PI / 2);
  const height = size * (0.26 + 0.38 * Math.abs(dot3(light, view.slice(6, 9))));
  const panels = 12;
  for (let i = 0; i < panels; i++) {
    const a = (i * 2 * Math.PI) / panels;
    const b = ((i + 1) * 2 * Math.PI) / panels;
    context.fillStyle = ['#ffda83', '#ffecc1', '#c18b57'][i % 3];
    context.strokeStyle = '#82684c';
    context.lineWidth = 0.65;
    context.beginPath();
    context.moveTo(0, -height * 0.45);
    context.lineTo(size * Math.cos(a), height * Math.sin(a));
    context.lineTo(size * Math.cos(b), height * Math.sin(b));
    context.closePath();
    context.fill();
    context.stroke();
  }
  context.strokeStyle = '#ffefc8';
  context.lineWidth = Math.max(1, size * 0.045);
  context.beginPath();
  context.moveTo(0, -height * 0.45);
  context.lineTo(0, -height * 1.4);
  context.stroke();
  context.restore();
}
function drawOrbitalMirrors(renderer, context, body, x, y, radius, options) {
  const gain = body.environment?.mirror_gain_percent;
  if (!(gain > 0)) return;
  const count = 2 * Math.ceil(gain / 100);
  const scale = radius * (options.zoom || 1);
  const orbit = Math.max(10, scale * 1.38);
  const size = Math.max(2.3, Math.min(14, scale * 0.083));
  const center = options.center || [0, 0];
  const view = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
  const phase =
    renderer.reducedMotion || options.comparison || options.bake
      ? 0
      : (options.now ?? visualNow()) * 0.00012;
  for (let i = 0; i < count; i++) {
    const angle = phase + (i * 2 * Math.PI) / count;
    const point = [Math.cos(angle), 0.8 * Math.sin(angle), 0.6 * Math.sin(angle)];
    const dx = orbit * dot3(point, view.slice(0, 3));
    const dy = orbit * dot3(point, view.slice(3, 6));
    if (dot3(point, view.slice(6, 9)) < 0 && Math.hypot(dx, dy) < scale + size) continue;
    context.save();
    context.translate(x + dx - center[0] * scale, y - dy + center[1] * scale);
    context.rotate(-0.42);
    context.fillStyle = '#92ddf3';
    context.fillRect(-size, -size * 0.58, size * 2, size * 1.16);
    context.strokeStyle = '#ffdfa2';
    context.lineWidth = 1;
    context.strokeRect(-size, -size * 0.58, size * 2, size * 1.16);
    context.strokeStyle = '#fff';
    context.beginPath();
    context.moveTo(-size * 0.7, size * 0.36);
    context.lineTo(size * 0.05, -size * 0.36);
    context.stroke();
    context.restore();
  }
}
function drawInfrastructure(renderer, context, body, x, y, radius, options) {
  if (radius < 8) return;
  const projects = options.spaceProjects || body.environment?.civilization?.space?.projects;
  if (!projects) return;
  // Display-time animation stays legible during slow simulation and pause, like clouds.
  // Comparison/baked views and reduced-motion preferences retain a fixed arrangement.
  const clock =
    renderer.reducedMotion || options.comparison || options.bake
      ? 0
      : (options.now ?? visualNow()) / 1000;
  const cameraMatrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
  const stellar = body.kind === 'star';
  if (stellar) {
    // The seed station is visible immediately; industrial modules grow with the works.
    if (projects.outpost)
      renderer.drawInfrastructure(context, { kind: 'planet' }, x, y, radius * 1.45, {
        ...options,
        spaceProjects: { satellites: 1 / 7, orbital: projects.industry || 0 },
      });
    if (projects.shipyard) {
      context.save();
      context.strokeStyle = '#ffd995';
      context.fillStyle = '#befff0';
      context.lineWidth = 2;
      const dockX = x + radius * 2.3;
      const dockY = y - radius * 0.7;
      context.strokeRect(dockX - 10, dockY - 6, 20, 12);
      for (let i = 0; i < 3; i++) {
        const sx = dockX + 16 + i * 10;
        const sy = dockY - i * 6;
        context.beginPath();
        context.moveTo(sx + 5, sy);
        context.lineTo(sx - 4, sy - 3);
        context.lineTo(sx - 4, sy + 3);
        context.closePath();
        context.fill();
      }
      context.restore();
    }
    const dyson = Math.max(0, Math.min(1, projects.dyson || 0));
    const collectors = Math.max(0, Math.min(1, projects.collectors || 0));
    if (!dyson && !collectors) return;
    // Broad industrial bands form a coherent sphere, rather than independent icons.
    const panels = [];
    const segments = radius > 80 ? 144 : 80;
    const phase = clock * 0.025;
    const projection = (v) =>
      [0, 1, 2].map((k) => v.reduce((sum, value, j) => sum + value * cameraMatrix[k * 3 + j], 0));
    const ringPoint = (angle, r, tilt, node, height = 0) => {
      const a = Math.cos(angle) * r;
      const b = Math.sin(angle) * r;
      const v = [
        a,
        b * Math.cos(tilt) - height * Math.sin(tilt),
        b * Math.sin(tilt) + height * Math.cos(tilt),
      ];
      return projection([
        v[0] * Math.cos(node) - v[1] * Math.sin(node),
        v[0] * Math.sin(node) + v[1] * Math.cos(node),
        v[2],
      ]);
    };
    const rings =
      dyson > 0
        ? [
            [0.15, 0.2],
            [1.2, 0.4],
            [1.2, 2.45],
            [1.2, 4.5],
          ]
        : [[0.15, 0.2]];
    for (let ring = 0; ring < rings.length; ring++) {
      const [tilt, node] = rings[ring];
      const completion =
        dyson > 0 ? (ring === 0 ? Math.max(collectors, dyson) : dyson) : collectors;
      const outer = 1.88 + ring * 0.045;
      const inner = outer - (dyson > 0 ? 0.19 : 0.1);
      const built = Math.floor(segments * completion);
      for (let j = 0; j < built; j++) {
        const a = (j / segments) * Math.PI * 2 + phase;
        const b = ((j + 0.985) / segments) * Math.PI * 2 + phase;
        const q = ringPoint((a + b) / 2, (inner + outer) / 2, tilt, node);
        if (q[2] < 0 && Math.hypot(q[0], q[1]) < 1.12) continue;
        const points = [
          ringPoint(a, inner, tilt, node),
          ringPoint(a, outer, tilt, node),
          ringPoint(b, outer, tilt, node),
          ringPoint(b, inner, tilt, node),
        ];
        const wall = [
          points[1],
          ringPoint(a, outer, tilt, node, -0.065),
          ringPoint(b, outer, tilt, node, -0.065),
          points[2],
        ];
        const ridge = j % 4 === 0;
        panels.push({
          depth: q[2],
          points,
          wall,
          ring,
          index: j,
          ridge,
          light: [ringPoint(a, inner + 0.025, tilt, node), ringPoint(b, inner + 0.025, tilt, node)],
          detail: [
            ringPoint((a + b) / 2, inner + 0.04, tilt, node),
            ringPoint((a + b) / 2, outer - 0.025, tilt, node),
          ],
        });
      }
    }
    panels.sort((a, b) => a.depth - b.depth);
    context.save();
    const face = (points, fill, stroke) => {
      context.beginPath();
      points.forEach((q, i) =>
        i
          ? context.lineTo(x + q[0] * radius, y - q[1] * radius)
          : context.moveTo(x + q[0] * radius, y - q[1] * radius),
      );
      context.closePath();
      context.fillStyle = fill;
      context.fill();
      context.strokeStyle = stroke;
      context.lineWidth = Math.max(0.35, radius * 0.0013);
      context.stroke();
    };
    const track = (points, color, width) => {
      context.beginPath();
      context.moveTo(x + points[0][0] * radius, y - points[0][1] * radius);
      context.lineTo(x + points[1][0] * radius, y - points[1][1] * radius);
      context.strokeStyle = color;
      context.lineWidth = width;
      context.stroke();
    };
    for (const p of panels) {
      face(p.wall, '#546775', '#9babb3');
      face(p.points, p.ridge ? '#b7b4a2' : p.index % 2 ? '#758694' : '#657886', '#d8ccaa');
      track(p.light, '#f5d78a', Math.max(0.6, radius * 0.003));
      if (radius > 45)
        track(p.detail, p.ridge ? '#e5dfc7' : '#344f67', Math.max(0.5, radius * 0.003));
    }
    context.restore();
    return;
  }
  /** @type {Array<[string,number,number,number]>} */
  const families = [
    ['satellites', 7, 1.3, 0.35],
    ['orbital', 4, 1.75, -0.55],
  ];
  if (!families.some(([type]) => (projects[type] || 0) > 0)) return;
  const points = [];
  const project = (angle, orbit, tilt) => {
    const v = [
      Math.cos(angle) * orbit,
      Math.sin(angle) * Math.sin(tilt) * orbit,
      Math.sin(angle) * Math.cos(tilt) * orbit,
    ];
    return [0, 1, 2].map((k) =>
      v.reduce((sum, value, j) => sum + value * cameraMatrix[k * 3 + j], 0),
    );
  };
  const visible = (q) => q[2] >= 0 || Math.hypot(q[0], q[1]) > 1.12;
  context.save();
  context.lineWidth = 0.6;
  for (const [type, max, orbit, tilt] of families) {
    const fraction = projects[type] || 0;
    if (fraction <= 0) continue;
    // Fine orbital tracks communicate depth, without drawing across the back of the globe.
    if (radius > 35) {
      context.strokeStyle = stellar ? '#eacb7130' : '#94d7f02b';
      context.beginPath();
      let pen = false;
      for (let j = 0; j <= 96; j++) {
        const q = project((j / 96) * Math.PI * 2, orbit, tilt);
        if (!visible(q)) {
          pen = false;
          continue;
        }
        const sx = x + q[0] * radius;
        const sy = y - q[1] * radius;
        if (pen) context.lineTo(sx, sy);
        else context.moveTo(sx, sy);
        pen = true;
      }
      context.stroke();
    }
    const count = Math.ceil(max * fraction);
    for (let i = 0; i < count; i++) {
      const angle =
        (i / max) * Math.PI * 2 +
        clock * (type === 'satellites' ? 0.22 : type === 'orbital' ? 0.1 : 0.045) +
        (type === 'dyson' ? (i % 3) * 0.25 : 0);
      const q = project(
        angle,
        orbit + (type === 'dyson' ? (i % 3) * 0.12 : 0),
        tilt + (type === 'dyson' ? ((i % 3) - 1) * 0.55 : 0),
      );
      if (visible(q))
        points.push({
          type,
          q,
          angle,
          size: Math.max(
            1.7,
            Math.min(type === 'orbital' ? 13 : 9, radius * (type === 'orbital' ? 0.055 : 0.035)),
          ),
        });
    }
  }
  points.sort((a, b) => a.q[2] - b.q[2]);
  const polygon = (vertices, fill, stroke) => {
    context.beginPath();
    vertices.forEach(([a, b], i) => (i ? context.lineTo(a, b) : context.moveTo(a, b)));
    context.closePath();
    context.fillStyle = fill;
    context.fill();
    if (stroke) {
      context.strokeStyle = stroke;
      context.stroke();
    }
  };
  for (const { type, q, angle, size } of points) {
    context.save();
    context.translate(x + q[0] * radius, y - q[1] * radius);
    context.rotate(-angle * 0.6);
    context.scale(size, size);
    context.lineWidth = 0.09;
    if (type === 'satellites') {
      // Small service bus, blue photovoltaic wings and an off-axis dish.
      context.strokeStyle = '#d0e5ee';
      context.beginPath();
      context.moveTo(-2.5, 0);
      context.lineTo(2.5, 0);
      context.stroke();
      for (const side of [-1, 1]) {
        const left = side < 0 ? -2.8 : 0.8;
        polygon(
          [
            [left, -0.65],
            [left + 2, -0.65],
            [left + 2, 0.65],
            [left, 0.65],
          ],
          '#23588b',
          '#83bfdf',
        );
        context.strokeStyle = '#639cc0';
        context.lineWidth = 0.04;
        for (let j = 1; j < 5; j++) {
          context.beginPath();
          context.moveTo(left + j * 0.4, -0.65);
          context.lineTo(left + j * 0.4, 0.65);
          context.stroke();
        }
        context.beginPath();
        context.moveTo(left, 0);
        context.lineTo(left + 2, 0);
        context.stroke();
      }
      polygon(
        [
          [-0.55, -0.7],
          [0.3, -0.7],
          [0.6, -0.35],
          [0.6, 0.65],
          [-0.55, 0.65],
        ],
        '#cbd9e2',
        '#f5fbff',
      );
      polygon(
        [
          [-0.55, -0.7],
          [0.3, -0.7],
          [0.3, -0.3],
          [-0.55, -0.3],
        ],
        '#f0ce83',
      );
      context.strokeStyle = '#cde4ef';
      context.lineWidth = 0.1;
      context.beginPath();
      context.moveTo(0, -0.6);
      context.lineTo(0, -1.3);
      context.stroke();
      context.beginPath();
      context.ellipse(0, -1.35, 0.5, 0.23, -0.3, 0, Math.PI * 2);
      context.fillStyle = '#e5f4f7';
      context.fill();
    } else if (type === 'orbital') {
      // Industrial station: a silver torus, central dock and wide radiator banks.
      context.strokeStyle = '#7697a7';
      context.lineWidth = 0.55;
      context.beginPath();
      context.ellipse(0, 0, 1.15, 0.72, 0, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = '#e2f3ee';
      context.lineWidth = 0.12;
      context.beginPath();
      context.ellipse(0, -0.09, 1.15, 0.72, 0, 0, Math.PI * 2);
      context.stroke();
      for (const side of [-1, 1])
        for (let j = 0; j < 3; j++) {
          const left = side < 0 ? -3.3 : 1.5;
          const top = -1.05 + j * 0.72;
          polygon(
            [
              [left, top],
              [left + 1.8, top],
              [left + 1.8, top + 0.5],
              [left, top + 0.5],
            ],
            '#356f7d',
            '#9bd7cf',
          );
        }
      context.strokeStyle = '#dce9eb';
      context.lineWidth = 0.17;
      context.beginPath();
      context.moveTo(-1.6, 0);
      context.lineTo(1.6, 0);
      context.moveTo(0, -1.2);
      context.lineTo(0, 1.2);
      context.stroke();
      polygon(
        [
          [-0.35, -1],
          [0.35, -1],
          [0.35, 1],
          [-0.35, 1],
        ],
        '#d7e5e9',
        '#f6fcff',
      );
      context.fillStyle = '#8ff5db';
      context.beginPath();
      context.arc(0, 0, 0.2, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }
  context.restore();
}

export { drawOrbitalSunshade, drawOrbitalMirrors, drawInfrastructure };
