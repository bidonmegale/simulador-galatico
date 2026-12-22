/* Assemble real GLSL captures into portable, labelled previews. */
const fs = require('node:fs'),
  path = require('node:path');
const directory = process.argv[2] || '/tmp/orbita-renders-new';
function sheet(file, title, entries, columns = 4) {
  const cell = 256,
    header = 76,
    height = header + Math.ceil(entries.length / columns) * 284;
  const tiles = entries
    .map(([image, label], i) => {
      const x = (i % columns) * cell,
        y = header + Math.floor(i / columns) * 284;
      const png = fs.readFileSync(path.join(directory, image + '.png')).toString('base64');
      return `<image x="${x}" y="${y}" width="256" height="256" href="data:image/png;base64,${png}"/><text x="${x + 128}" y="${y + 270}" text-anchor="middle">${label}</text>`;
    })
    .join('');
  fs.writeFileSync(
    path.join(__dirname, '../docs', file),
    `<svg xmlns="http://www.w3.org/2000/svg" width="${columns * cell}" height="${height}" viewBox="0 0 ${columns * cell} ${height}"><rect width="100%" height="100%" fill="#080c15"/><g fill="#e2ecf8" font-family="sans-serif" font-size="16"><text x="24" y="30" font-size="22">${title}</text><text x="24" y="56" fill="#9daec4" font-size="13">Capturas do jogo · superfícies integralmente iluminadas · sem sombras</text>${tiles}</g></svg>`,
  );
}
sheet(
  'globos-atualizados.svg',
  'Galaxy Simulator · geologia e atmosferas',
  [
    'Terra',
    'Lua',
    'Marte',
    'Mercúrio',
    'Io',
    'Europa',
    'Ganymede',
    'Enceladus',
    'Júpiter',
    'Saturno',
    'Titan',
    'Triton',
  ].map((x) => [x, x]),
);
sheet('nuvens-em-movimento.svg', 'Atmosfera em movimento · solo e câmera parados', [
  ['tempo-0-Terra', 'Terra · 0 s'],
  ['tempo-60-Terra', 'Terra · 60 s'],
  ['tempo-0-Júpiter', 'Júpiter · 0 s'],
  ['tempo-60-Júpiter', 'Júpiter · 60 s'],
]);
console.log('Updated globe and atmospheric motion previews.');
if (fs.existsSync(path.join(directory, 'cinema-3-Júpiter.png'))) {
  sheet('atmosferas-cinema.svg', 'Atmosferas vivas · três segundos com a câmera parada', [
    ['cinema-0-Júpiter', 'Júpiter · 0 s'],
    ['cinema-3-Júpiter', 'Júpiter · 3 s'],
    ['cinema-0-Saturno', 'Saturno · 0 s'],
    ['cinema-3-Saturno', 'Saturno · 3 s'],
  ]);
}
if (fs.existsSync(path.join(directory, 'mancha-3600.png'))) {
  sheet('mancha-jupiter.svg', 'Grande Mancha Vermelha · oval preservado, interior em circulação', [
    ['mancha-0', '0 s'],
    ['mancha-30', '30 s'],
    ['mancha-120', '2 min'],
    ['mancha-3600', '1 hora'],
  ]);
}

if (fs.existsSync(path.join(directory, 'Sol-0.png'))) {
  sheet('estrelas-ativas.svg', 'Estrelas · convecção, coroa e arcos de plasma', [
    ['Sol-0', 'Sol · 0 s'],
    ['Sol-12', 'Sol · 12 s'],
    ['estrela-azul', 'Estrela azul · ilustrativa'],
    ['Terra', 'Terra · águas costeiras'],
  ]);
}
