const fs = require('node:fs');
const path = require('node:path');
const encodePortableImage = require('./encode-image.cjs');
const { decodePortableImage } = require('../src/infrastructure/browser/portable-image.js');
const sharp = require('sharp');
const { textureFiles } = require('./planet-textures.cjs');

async function decodeMap(buffer) {
  return sharp(buffer).raw().toBuffer({ resolveWithObject: true });
}

async function verifiedImage(original, buffer, format) {
  const decoded = await decodeMap(buffer);
  if (
    ['width', 'height', 'channels'].some((key) => original.info[key] !== decoded.info[key]) ||
    !original.data.equals(decoded.data)
  )
    return null;
  return { buffer, format };
}

async function portableTextures(report) {
  const blocks = [];
  // Um mapa por vez limita a memória ocupada pelas cópias sem compressão.
  for (const { name, file, script } of textureFiles()) {
    const input = fs.readFileSync(path.resolve(__dirname, '../static', file));
    const original = await decodeMap(input);
    const png = await sharp(input).png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer();
    const webp = await sharp(input).webp({ lossless: true, effort: 6 }).toBuffer();
    const options = {
      original: { buffer: input, format: 'png' },
      png: await verifiedImage(original, png, 'png'),
      webp: await verifiedImage(original, webp, 'webp'),
    };
    const block = (data, attributes = '') =>
      '<script type="application/octet-stream" id="' +
      script +
      '"' +
      attributes +
      '>' +
      data +
      '</script>';
    const sizes = Object.fromEntries(
      Object.entries(options).map(([key, image]) => [
        key,
        image
          ? block('data:image/' + image.format + ';base64,').length +
            4 * Math.ceil(image.buffer.length / 3)
          : Infinity,
      ]),
    );
    const best = Object.keys(options).reduce((a, b) => (sizes[a] <= sizes[b] ? a : b));
    const { buffer, format } = options[best];
    const encoded = encodePortableImage(buffer);
    if (!buffer.equals(decodePortableImage(encoded, buffer.length)))
      throw new Error('Falha ao recuperar o mapa ' + name);
    const packed = block(encoded, ` data-size="${buffer.length}" data-format="${format}"`);
    const bytes = Buffer.byteLength(packed);
    report?.({ name, ...sizes, best, bytes, saved: sizes[best] - bytes });
    blocks.push(packed);
  }
  return blocks.join('\n');
}

module.exports = portableTextures;
