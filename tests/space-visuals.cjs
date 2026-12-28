const assert = require('node:assert/strict'),
  fs = require('fs'),
  vm = require('vm');
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('static/planet-renderer.js', 'utf8'), ctx);
const draw = ctx.window.OrbitaPlanetRenderer.prototype.drawInfrastructure;
function recorder() {
  let parts = [],
    path = '',
    stack = [];
  const finite = (...v) => assert(v.every(Number.isFinite));
  const g = {
    fillStyle: '#fff',
    strokeStyle: '#fff',
    lineWidth: 1,
    save() {
      stack.push([this.fillStyle, this.strokeStyle, this.lineWidth]);
      parts.push('<g>');
    },
    restore() {
      [this.fillStyle, this.strokeStyle, this.lineWidth] = stack.pop();
      parts.push('</g>');
    },
    translate(x, y) {
      finite(x, y);
      parts.push(`<g transform="translate(${x} ${y})">`);
      stack[stack.length - 1].push('transform');
    },
    rotate(a) {
      finite(a);
      parts.push(`<g transform="rotate(${(a * 180) / Math.PI})">`);
      stack[stack.length - 1].push('transform');
    },
    scale(x, y) {
      finite(x, y);
      parts.push(`<g transform="scale(${x} ${y})">`);
      stack[stack.length - 1].push('transform');
    },
    strokeRect(x, y, w, h) {
      finite(x, y, w, h);
      parts.push(
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${this.strokeStyle}"/>`,
      );
    },
    beginPath() {
      path = '';
    },
    moveTo(x, y) {
      finite(x, y);
      path += `M${x} ${y} `;
    },
    lineTo(x, y) {
      finite(x, y);
      path += `L${x} ${y} `;
    },
    closePath() {
      path += 'Z ';
    },
    ellipse(x, y, rx, ry, rotation, start, end) {
      finite(x, y, rx, ry, rotation, start, end);
      for (let j = 0; j <= 48; j++) {
        const a = start + ((end - start) * j) / 48,
          px = x + rx * Math.cos(a) * Math.cos(rotation) - ry * Math.sin(a) * Math.sin(rotation),
          py = y + rx * Math.cos(a) * Math.sin(rotation) + ry * Math.sin(a) * Math.cos(rotation);
        if (j) this.lineTo(px, py);
        else this.moveTo(px, py);
      }
    },
    arc(x, y, r, a, b) {
      this.ellipse(x, y, r, r, 0, a, b);
    },
    fill() {
      parts.push(`<path d="${path}" fill="${this.fillStyle}"/>`);
    },
    stroke() {
      parts.push(
        `<path d="${path}" fill="none" stroke="${this.strokeStyle}" stroke-width="${this.lineWidth}" stroke-linejoin="round"/>`,
      );
    },
    result() {
      assert.equal(stack.length, 0);
      return parts.join('');
    },
  };
  g.restore = function () {
    const entry = stack.pop();
    parts.push('</g>'.repeat(1 + entry.length - 3));
    [this.fillStyle, this.strokeStyle, this.lineWidth] = entry;
  };
  return g;
}
function render(
  projects,
  options = {},
  kind = 'planet',
  reducedMotion = false,
  x = 0,
  y = 0,
  r = 100,
) {
  const g = recorder();
  draw.call({ reducedMotion, drawInfrastructure: draw }, g, { kind }, x, y, r, {
    spaceProjects: projects,
    time: 0,
    now: 0,
    ...options,
  });
  return g.result();
}
function mirrorPanels(gain, radius) {
  const g = recorder();
  let panels = 0;
  g.fillRect = () => {
    panels++;
  };
  ctx.window.OrbitaPlanetRenderer.prototype.drawOrbitalMirrors(
    g,
    { environment: { mirror_gain_percent: gain } },
    0,
    0,
    radius,
    { comparison: true },
  );
  g.result();
  return panels;
}
for (const radius of [1, 100]) {
  assert.equal(mirrorPanels(0, radius), 0);
  assert(mirrorPanels(0.01, radius) > 0);
  assert(mirrorPanels(400, radius) > mirrorPanels(0.01, radius));
}
function sunshade(blocked, radius, options = {}) {
  const g = recorder();
  ctx.window.OrbitaPlanetRenderer.prototype.drawOrbitalSunshade(
    g,
    { environment: { sunshade_percent: blocked } },
    100,
    100,
    radius,
    options,
  );
  return g.result();
}
assert.equal(sunshade(0, 100), '');
for (const radius of [1, 100]) {
  const deployed = sunshade(99, radius);
  assert(deployed.includes('#ffda83'));
  assert.notEqual(deployed, sunshade(10, radius));
  assert.notEqual(deployed, sunshade(99, radius, { yaw: 1 }));
}
const projects = { satellites: 1, orbital: 1 };
const first = render(projects),
  moving = render(projects, { now: 5000 });
assert.notEqual(first, moving, 'Animation must move even with unchanged simulation time.');
assert.equal(
  render(projects, { now: 0, comparison: true }),
  render(projects, { now: 5000, comparison: true }),
);
assert.equal(
  render(projects, { now: 0 }, 'planet', true),
  render(projects, { now: 5000 }, 'planet', true),
);
const silhouettes = ['satellites', 'orbital', 'collectors', 'dyson'].map((id, i) =>
  render({ [id]: 1 }, { now: 2000 }, i < 2 ? 'planet' : 'star'),
);
assert.equal(new Set(silhouettes).size, 4);
assert(render({ dyson: 1 }, { now: 5000, yaw: 0.4, pitch: 0.2 }, 'star').includes('#f5d78a'));
assert.equal(render({}), '');
const partialDyson = render({ dyson: 0.2 }, { now: 0 }, 'star'),
  fullDyson = render({ dyson: 1 }, { now: 0 }, 'star');
assert(
  fullDyson.length > partialDyson.length * 2,
  'Construction progressively adds band segments.',
);
assert.notEqual(fullDyson, render({ dyson: 1 }, { now: 5000 }, 'star'));
assert.equal(
  render({ dyson: 1 }, { now: 0, comparison: true }, 'star'),
  render({ dyson: 1 }, { now: 5000, comparison: true }, 'star'),
);

console.log(
  'Space visuals OK: distinct geometries, finite paths, display-time motion while paused, frozen comparisons and reduced motion.',
);
if (process.argv.includes('--preview')) {
  let svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="470" viewBox="0 0 1400 470"><rect width="1400" height="470" fill="#09131f"/><g font-family="sans-serif" fill="#dcecf6"><text x="30" y="35" font-size="21">Infraestrutura espacial · quatro arquiteturas orbitais</text><text x="30" y="60" font-size="12" fill="#9fb9ca">Geometria do jogo em escala ilustrativa · materiais iluminados, sem sombras</text>';
  for (const [i, id, label, kind] of [
    [0, 'satellites', 'Rede de satélites', 'planet'],
    [1, 'orbital', 'Usinas orbitais', 'planet'],
    [2, 'collectors', 'Coletores estelares', 'star'],
    [3, 'dyson', 'Enxame de Dyson', 'star'],
  ]) {
    const x = 175 + i * 350,
      y = 255;
    svg += `<circle cx="${x}" cy="${y}" r="65" fill="${kind === 'star' ? '#ffda83' : '#468dbb'}"/><text x="${x}" y="445" text-anchor="middle" font-size="17">${label}</text>`;
    svg += render({ [id]: 1 }, { now: 2000, yaw: 0.2, pitch: 0.3 }, kind, false, x, y, 65);
  }
  fs.writeFileSync('docs/images/projetos-espaciais.svg', svg + '</g></svg>');
}

const postStages = [
  { outpost: 1 },
  { outpost: 1, industry: 1 },
  { outpost: 1, industry: 1, collectors: 1 },
  { outpost: 1, industry: 1, collectors: 1, dyson: 1 },
];
const postImages = postStages.map((p) => render(p, { now: 1000 }, 'star'));
assert(postImages.every((s) => s.length > 0));
assert.equal(new Set(postImages).size, 4);
assert.equal(
  render(postStages[3], { now: 0 }, 'star', true),
  render(postStages[3], { now: 9999 }, 'star', true),
);
assert.notEqual(
  render(postStages[0], { now: 0 }, 'star'),
  render(postStages[0], { now: 9999 }, 'star'),
);
console.log(
  'Outpost visuals OK: immediate seed station, factory modules, collector ring, Dyson bands and reduced motion.',
);
if (process.argv.includes('--outpost-preview')) {
  let svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="470"><rect width="1400" height="470" fill="#09131f"/><g font-family="sans-serif" fill="#dcecf6"><text x="30" y="35" font-size="22">Do posto orbital ao enxame de Dyson</text><text x="30" y="60" font-size="13">Geometria do jogo em escala ilustrativa · estruturas iluminadas, sem sombras</text>';
  const labels = [
    'Posto estabelecido',
    'Indústria orbital',
    'Coletores estelares',
    'Dyson completo',
  ];
  postStages.forEach((p, i) => {
    const x = 175 + i * 350;
    svg +=
      '<circle cx="' +
      x +
      '" cy="250" r="55" fill="#ffda83"/><text x="' +
      x +
      '" y="445" text-anchor="middle" font-size="17">' +
      labels[i] +
      '</text>' +
      render(p, { now: 2000, yaw: 0.2, pitch: 0.3 }, 'star', false, x, 250, 55);
  });
  fs.writeFileSync('docs/images/postos-interestelares.svg', svg + '</g></svg>');
}

const yard = render({ outpost: 1, industry: 1, dyson: 1, shipyard: 1 }, { now: 0 }, 'star');
assert.notEqual(yard, render({ outpost: 1, industry: 1, dyson: 1 }, { now: 0 }, 'star'));
if (process.argv.includes('--strategy-preview')) {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="500"><rect width="900" height="500" fill="#09131f"/><g font-family="sans-serif" fill="#dcecf6"><text x="30" y="38" font-size="24">Conquista galáctica · estaleiro em atividade</text><text x="30" y="67" font-size="14">Geometria real do jogo · escala ilustrativa · sem sombras</text><circle cx="300" cy="270" r="68" fill="#ffda83"/>' +
    render(
      { outpost: 1, industry: 1, dyson: 1, shipyard: 1 },
      { now: 0, yaw: 0.3, pitch: 0.4 },
      'star',
      true,
      300,
      270,
      68,
    ) +
    '<text x="580" y="210" font-size="18">Dyson + indústria orbital</text><text x="580" y="250" font-size="14">Estaleiro e naves de expansão</text><text x="580" y="280" font-size="14">1 bilhão de estrelas por setor</text><text x="580" y="310" font-size="14">Integração gradual → energia</text><text x="30" y="470" font-size="14">3 postos Dyson → setores vizinhos → 10³⁶ W → Kardashev III</text></g></svg>';
  fs.writeFileSync('docs/images/conquista-galactica.svg', svg);
}
