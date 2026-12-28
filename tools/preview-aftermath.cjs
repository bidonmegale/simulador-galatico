// Captures from ORBITA_AFTERMATH_ONLY=1 bash tests/gpu-render.sh /tmp/orbita-pos
const fs = require('node:fs'),
  path = require('node:path'),
  { decode, encode } = require('./png.cjs');
const source = process.argv[2] || '/tmp/orbita-pos';
const scenes = [
  ['metal', 'Lua', 'Asteroide metálico', '10 km', ['1 hora', '30 dias', '1 ano']],
  ['cometa', 'Marte', 'Cometa gelado', '18 km', ['1 hora', '4 dias', '1 ano']],
  ['oceano', 'Terra · Pacífico', 'Asteroide rochoso', '18 km', ['1 hora', '4 horas', '60 dias']],
  ['nuvens', 'Júpiter', 'Cometa gelado', '14 km', ['1 hora', '30 dias', '1 ano']],
  [
    'fusao',
    'Terra',
    'Colisão com a Lua',
    '12 km/s · 25°',
    ['1 hora', '70 mil anos', '650 mil anos'],
  ],
];
function panel(key, i) {
  const { width, height, pixels } = decode(
    fs.readFileSync(path.join(source, key + '-' + i + '.png')),
  );
  const image = Buffer.alloc(width * height);
  for (let y = 0; y < height; y += 2)
    for (let x = 0; x < width; x += 2) {
      const src = 4 * (y * width + x);
      for (let c = 0; c < 4; c++) {
        const p = src + c,
          row = p + width * 4;
        image[y * width + 2 * x + c] = Math.round(
          (pixels[p] + pixels[p + 4] + pixels[row] + pixels[row + 4]) / 4,
        );
      }
    }
  return encode(width / 2, height / 2, image).toString('base64');
}
const output = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="1032" height="1512" viewBox="0 0 1032 1512">',
  '<title>Pós-impacto em cinco cenários do Galaxy Simulator</title>',
  '<rect width="1032" height="1512" fill="#08111d"/><g font-family="system-ui,sans-serif" fill="#eef7ff">',
  '<text x="26" y="37" font-size="24" font-weight="600">Depois do impacto</text>',
  '<text x="26" y="63" font-size="14" fill="#abc3d7">Tempo simulado desde o contato · Enquadramento fixo em cada sequência</text>',
];
scenes.forEach(([key, world, object, detail, times], row) => {
  const y = 84 + row * 284;
  output.push(
    `<g transform="translate(0 ${y})"><text x="26" y="108" font-size="20" font-weight="600">${world}</text><text x="26" y="136" font-size="15" fill="#8ad8dc">${object}</text><text x="26" y="159" font-size="14" fill="#b9cddd">${detail}</text>`,
  );
  times.forEach((value, i) => {
    const x = 218 + i * 268;
    output.push(
      `<image x="${x}" width="256" height="256" href="data:image/png;base64,${panel(key, i)}"/><text x="${x + 128}" y="274" text-anchor="middle" font-size="14" fill="#ffe0ae">${value}</text>`,
    );
  });
  output.push('</g>');
});
fs.writeFileSync('docs/images/pos-impacto.svg', output.join('\n') + '</g></svg>\n');
