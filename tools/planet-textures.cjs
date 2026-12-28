// O Chrome restringe texturas WebGL lidas diretamente de outros file://.
// Cada script local transporta uma imagem. A edição portátil usa os mesmos
// PNGs em blocos de dados inertes que podem ser lidos individualmente.
const fs = require('node:fs');
const path = require('node:path');
const { decode, encode } = require('./png.cjs');

const staticDir = path.resolve(__dirname, '../static');
const asImage = (png) => 'data:image/png;base64,' + png.toString('base64');

function textureFiles() {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(staticDir, 'assets/surfaces/manifest.json'), 'utf8'),
  );
  return [
    { name: 'earthClouds', file: 'assets/earth-clouds.png', script: 'planet-clouds.js' },
    ...Object.entries(manifest.maps).map(([name, filename]) => ({
      name,
      file: 'assets/surfaces/' + filename,
      script: 'planet-surface-' + path.basename(filename, '.png') + '.js',
    })),
  ];
}

// Média de cada bloco nos canais do mapa original. A projeção da cena
// distante já usaria níveis reduzidos da pirâmide de texturas da GPU.
function overviewMap(png) {
  const { width, height, pixels } = decode(png);
  const size = 128;
  const block = width / size;
  const rgb = Buffer.alloc(size * (height / block) * 3);
  let index = 0;
  for (let y = 0; y < height; y += block)
    for (let x = 0; x < width; x += block) {
      let red = 0;
      let green = 0;
      let blue = 0;
      for (let j = 0; j < block; j++) {
        let offset = ((y + j) * width + x) * 4;
        for (let i = 0; i < block; i++, offset += 4) {
          red += pixels[offset];
          green += pixels[offset + 1];
          blue += pixels[offset + 2];
        }
      }
      rgb[index++] = Math.round(red / (block * block));
      rgb[index++] = Math.round(green / (block * block));
      rgb[index++] = Math.round(blue / (block * block));
    }
  return encode(size, height / block, rgb, 3);
}

function buildPlanetTextures(earthImage) {
  // A geografia da Terra também classifica os impactos em terra e água.
  const assets = { earth: asImage(earthImage), surfaces: {}, detailFiles: {} };
  for (const { name, file, script } of textureFiles()) {
    const png = fs.readFileSync(path.join(staticDir, file));
    const overview = asImage(overviewMap(png));
    if (name === 'earthClouds') assets.earthClouds = overview;
    else assets.surfaces[name] = overview;
    assets.detailFiles[name] = script;
    fs.writeFileSync(
      path.join(staticDir, script),
      'document.currentScript.dispatchEvent(new CustomEvent("texture", {detail:' +
        JSON.stringify(asImage(png)) +
        '}));\n',
    );
  }
  fs.writeFileSync(
    path.join(staticDir, 'planet-assets.js'),
    'window.ORBITA_PLANET_ASSETS = ' + JSON.stringify(assets) + ';\n',
  );
}

function portableTextures() {
  return textureFiles()
    .map(({ file, script }) => {
      const data = asImage(fs.readFileSync(path.join(staticDir, file)));
      return '<script type="application/octet-stream" id="' + script + '">' + data + '</script>';
    })
    .join('\n');
}

module.exports = { buildPlanetTextures, portableTextures, textureFiles };
