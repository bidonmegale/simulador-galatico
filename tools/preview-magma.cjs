/* Actual shared WebGL renderer frames, captured by ORBITA_MAGMA_ONLY. */
const fs = require('node:fs'),
  path = require('node:path');
const source = process.argv[2] || '/tmp/orbita-magma';
const entries = [
  ['0', 'Contato', '0 s de apresentação'],
  ['2', 'Calor se espalhando', '2 s de apresentação'],
  ['10', 'Oceano de magma', '10 s · cerca de 2.788 K'],
  ['crosta', 'Crosta em formação', 'Estado posterior · 1.700 K'],
  ['frio', 'Nova superfície', 'Estado posterior · 1.000 K'],
];
const tiles = entries
  .map(
    ([name, label, caption], i) =>
      `<svg x="${24 + i * 240}" y="100" width="220" height="220" viewBox="160 160 192 192"><image width="512" height="512" href="data:image/png;base64,${fs.readFileSync(path.join(source, 'magma-' + name + '.png')).toString('base64')}"/></svg><text x="${30 + i * 240}" y="351" font-size="16">${label}</text><text x="${30 + i * 240}" y="377" font-size="12" fill="#aebdd0">${caption}</text>`,
  )
  .join('');
fs.writeFileSync(
  'docs/images/oceano-magma.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" width="1248" height="450"><rect width="100%" height="100%" fill="#080e19"/><g fill="#edf3ff" font-family="sans-serif"><text x="30" y="38" font-size="25">Do impacto ao oceano de magma</text><text x="30" y="66" font-size="14">Capturas reais do jogo · câmera e geometria fixas · superfície inteira iluminada, sem sombras</text>${tiles}<text x="30" y="422" font-size="13" fill="#aebdd0">Os segundos mostram a propagação visual. A crosta aparece com milhares de anos simulados; o planeta não encolhe ao esfriar.</text></g></svg>`,
);
console.log('Preview updated: docs/images/oceano-magma.svg');
