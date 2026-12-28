/* Reproducible previews from real GPU captures; run after tests/gpu-render.sh. */
const fs = require('node:fs'),
  path = require('node:path'),
  { decode, encode } = require('./png.cjs');
const source = process.argv[2] || '/tmp/orbita-impact-upgrade';
function thumbnail(name) {
  const image = decode(fs.readFileSync(path.join(source, name + '.png'))),
    size = 320,
    pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const from =
        (Math.floor((y * image.height) / size) * image.width +
          Math.floor((x * image.width) / size)) *
        4;
      image.pixels.copy(pixels, (y * size + x) * 4, from, from + 4);
    }
  return encode(size, size, pixels).toString('base64');
}
function sheet(filename, title, entries) {
  const columns = 2,
    width = 720,
    height = 110 + Math.ceil(entries.length / columns) * 355;
  const tiles = entries
    .map(([name, label], i) => {
      const x = 24 + (i % columns) * 350,
        y = 94 + Math.floor(i / columns) * 355;
      return `<image x="${x}" y="${y}" width="320" height="320" href="data:image/png;base64,${thumbnail(name)}"/><text x="${x}" y="${y + 341}" font-size="15">${label}</text>`;
    })
    .join('');
  fs.writeFileSync(
    path.join(__dirname, '../docs/images', filename),
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#080e19"/><g fill="#e4edf8" font-family="sans-serif"><text x="24" y="34" font-size="23">${title}</text><text x="24" y="58" font-size="13" fill="#a9bdd1">Capturas reais GLSL · mundos inteiramente iluminados · sem sombras</text><text x="24" y="78" font-size="12" fill="#a9bdd1">O jogo acrescenta os fragmentos em voo sobre esta camada de vapor e poeira.</text>${tiles}</g></svg>`,
  );
}
sheet('impactos-cinematograficos.svg', 'Impactos · materiais e expansão', [
  ['pluma-0.4', 'Rocha · escavação incandescente'],
  ['pluma-5', 'Rocha · depósitos ao redor da cratera'],
  ['pluma-water-0.4', 'Água · coroa de spray'],
  ['pluma-water-2', 'Água · jato no centro da cavidade'],
  ['pluma-gas-0.4', 'Gigante · contato atmosférico'],
  ['pluma-gas-5', 'Gigante · camada profunda exposta'],
  ['pluma-vacuum-0.4', 'Vácuo · cortina de ejeção'],
  ['pluma-vacuum-2', 'Vácuo · filamentos de poeira'],
]);
sheet('onda-nuvens.svg', 'Impacto · evolução da pluma e das nuvens', [
  ['pluma-0.4', 'Contato e escavação'],
  ['pluma-2', 'Ascensão e frente rente ao solo'],
  ['pluma-5', 'Expansão e circulação turbulenta'],
  ['pluma-10', 'Dispersão e assentamento'],
]);
console.log('Updated impact material and evolution previews.');
