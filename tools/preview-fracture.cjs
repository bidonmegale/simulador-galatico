/* Actual GLSL frames from the contact and saved-scar regression suites. */
const fs = require('node:fs'),
  path = require('node:path');
const source = process.argv[2] || '/tmp/orbita-natural-contact';
const entries = [
  ['contato-0', 'Contato · superfície contínua'],
  ['contato-1', 'Compressão · material em movimento'],
  ['contato-recuperado', 'Recomposto · globo esférico'],
];
const tiles = entries
  .map(
    ([name, label], i) =>
      `<svg x="${24 + i * 352}" y="92" width="320" height="320" viewBox="480 480 576 576"><image width="1536" height="1536" href="data:image/png;base64,${fs.readFileSync(path.join(source, name + '.png')).toString('base64')}"/></svg><text x="${24 + i * 352}" y="440" font-size="15">${label}</text>`,
  )
  .join('');
fs.writeFileSync(
  'previews/fratura-planetaria.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="488" viewBox="0 0 1080 488"><rect width="100%" height="100%" fill="#080e19"/><g fill="#edf3ff" font-family="sans-serif"><text x="24" y="34" font-size="24">Impacto gigante · recomposição do planeta</text><text x="24" y="59" font-size="13">Capturas reais do shader · compressão, fluxo de material quente e acomodação gravitacional · sem sombras</text>${tiles}<text x="24" y="471" font-size="12" fill="#abc0d4">Lua → Terra. Vapor e detritos omitidos para mostrar o contorno. A cicatriz quente permanece; nenhum pedaço fica faltando.</text></g></svg>`,
);
for (const name of ['contato-0', 'contato-1', 'contato-2'])
  fs.copyFileSync(path.join(source, name + '.png'), path.join('previews', name + '.png'));
console.log('Preview updated: previews/fratura-planetaria.svg');

const flowEntries = [
  ['contato-fluxo-1', 'Contato · fusão localizada'],
  ['contato-fluxo-4', 'Fluxo · canais em movimento'],
  ['contato-fluxo-final', 'Acomodação · material persistente'],
];
const flowTiles = flowEntries
  .map(
    ([name, label], i) =>
      `<svg x="${24 + i * 352}" y="85" width="320" height="320" viewBox="160 160 704 704"><image width="1024" height="1024" href="data:image/png;base64,${fs.readFileSync(path.join(source, name + '.png')).toString('base64')}"/></svg><text x="${24 + i * 352}" y="434" font-size="15">${label}</text>`,
  )
  .join('');
fs.writeFileSync(
  'previews/fluxo-impacto.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="480"><rect width="100%" height="100%" fill="#080e19"/><g fill="#edf3ff" font-family="sans-serif"><text x="24" y="33" font-size="24">Material fundido · fluxo e acomodação</text><text x="24" y="58" font-size="13">Shader real · superfície íntegra e inteiramente iluminada, sem sombras</text>${flowTiles}<text x="24" y="463" font-size="12" fill="#abc0d4">Geometria e câmera fixas para isolar o fluxo. A temperatura e o resfriamento físico permanecem no modelo do cenário.</text></g></svg>`,
);
console.log('Preview updated: previews/fluxo-impacto.svg');
