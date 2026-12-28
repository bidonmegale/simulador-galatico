/* Compose real GLES captures; no external images or dependencies. */
const fs = require('node:fs'),
  path = require('node:path');
const directory = process.argv[2] || '/tmp/orbita-j1407-final';
const entries = [
  ['J1407b-inclinado', '30 anéis · perspectiva inclinada'],
  ['J1407b', 'Vista do conjunto de anéis'],
];
const images = entries
  .map(
    ([file, label], i) =>
      `<image x="${i * 550 + 25}" y="100" width="500" height="500" href="data:image/png;base64,${fs.readFileSync(path.join(directory, file + '.png')).toString('base64')}"/><text x="${i * 550 + 275}" y="625" text-anchor="middle" font-size="17">${label}</text>`,
  )
  .join('');
fs.writeFileSync(
  path.resolve(__dirname, '../docs/images/j1407b.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="710" viewBox="0 0 1100 710"><rect width="1100" height="710" fill="#080f1e"/><g font-family="sans-serif" fill="#dcecf6"><text x="30" y="38" font-size="26">J1407b · reconstrução hipotética</text><text x="30" y="68" font-size="14">Shader real do jogo · escala dos anéis comprimida · iluminação integral, sem sombras</text>${images}<text x="30" y="666" font-size="14">Estrela: V1400 Centauri · Centauro · aproximadamente 453 anos-luz</text><text x="30" y="691" font-size="13" fill="#a9bbce">30 faixas artísticas no jogo; o modelo publicado propõe 37. Objeto e órbita não confirmados.</text></g></svg>`,
);
console.log('Prévia criada: docs/images/j1407b.svg');
