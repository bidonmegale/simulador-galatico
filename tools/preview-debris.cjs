/* Project three snapshots of the same physical encounter in its orbital plane. */
const fs = require('node:fs'),
  vm = require('node:vm');
const env = { window: {}, performance: { now: () => 0 } };
vm.createContext(env);
for (const file of ['initial-state', 'lab-profiles', 'lab', 'collisions', 'local-engine']) {
  vm.runInContext(fs.readFileSync('static/' + file + '.js', 'utf8'), env);
}
const sim = new env.window.OrbitaLocalSimulation();
const earth = sim.state.bodies.find((b) => b.name === 'Terra'),
  moon = sim.state.bodies.find((b) => b.name === 'Lua');
sim.request('collision-launch', { source: moon.id, target: earth.id, speed: 12, angle: 25 });
while (!sim.state.collision_count) sim.advance(0.005);
const { u, v } = earth.impact_disk[0];
const svg = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 320"><rect width="1080" height="320" fill="#080e19"/><g fill="#eef4ff" font-family="sans-serif"><text x="24" y="34" font-size="22">Colisão Lua–Terra · 12 km/s · lançamento a 25°</text><text x="24" y="60">Vista do plano orbital · linha tracejada indica o limite de Roche para silicatos</text>',
];
function panel(cx, title) {
  const scale = 27,
    cy = 171;
  const roche = (2.44 * Math.cbrt((3 * earth.mass * 1.98847e30) / (4 * Math.PI * 3300))) / 1000;
  svg.push(
    `<circle cx="${cx}" cy="${cy}" r="${(scale * roche) / earth.radius}" fill="none" stroke="#617689" stroke-dasharray="3 4"/><circle cx="${cx}" cy="${cy}" r="${scale}" fill="#dc9765"/>`,
  );
  for (const b of sim.state.bodies.filter(
    (b) => b.parent === earth.id && (b.debris || b.impact_origin),
  )) {
    const relative = b.position.map(
      (x, k) => (((x - earth.position[k]) * 149597870.7) / earth.radius) * scale,
    );
    const project = (axis) => relative.reduce((sum, x, k) => sum + x * axis[k], 0);
    svg.push(
      `<circle cx="${cx + project(u)}" cy="${cy - project(v)}" r="${Math.max(1.8, (b.radius / earth.radius) * scale)}" fill="${b.impact_origin ? '#d2c8bc' : '#ffc38a'}"/>`,
    );
  }
  svg.push(`<text x="${cx}" y="288" text-anchor="middle">${title}</text>`);
}
panel(175, 'Material lançado no contato');
sim.jumpOrbits(1);
panel(535, 'Disco após um dia');
sim.advanceYears(1);
panel(895, 'Sistema após um ano');
svg.push('</g></svg>');
fs.writeFileSync('docs/images/colisao-acrecao.svg', svg.join('\n'));
