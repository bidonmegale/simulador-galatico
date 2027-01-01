const fs = require('node:fs');
const path = require('node:path');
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
  return 'data:image/' + format + ';base64,' + buffer.toString('base64');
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
      original: 'data:image/png;base64,' + input.toString('base64'),
      png: await verifiedImage(original, png, 'png'),
      webp: await verifiedImage(original, webp, 'webp'),
    };
    const block = (data) =>
      '<script type="application/octet-stream" id="' + script + '">' + data + '</script>';
    const sizes = Object.fromEntries(
      Object.entries(options).map(([key, data]) => [
        key,
        data ? Buffer.byteLength(block(data)) : Infinity,
      ]),
    );
    const best = Object.keys(options).reduce((a, b) => (sizes[a] <= sizes[b] ? a : b));
    report?.({ name, ...sizes, best, saved: sizes.original - sizes[best] });
    blocks.push(block(options[best]));
  }
  return blocks.join('\n');
}

module.exports = portableTextures;
