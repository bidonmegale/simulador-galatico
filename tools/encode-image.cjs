const { asciiPairs, extraPairs } = require('../src/infrastructure/browser/portable-image.js');

function asciiDigit(value) {
  // Pule o sinal de menor para não iniciar uma tag HTML.
  return value + (value >= 28 ? 33 : 32);
}

function encodePortableImage(bytes) {
  const output = Buffer.alloc(Math.ceil((bytes.length * 8) / 13) * 2);
  let offset = 0;
  let pending = 0;
  let bits = 0;
  let index = 0;
  while (index < bytes.length || bits > 0) {
    while (bits < 14 && index < bytes.length) {
      pending |= bytes[index++] << bits;
      bits += 8;
    }
    const width = (pending & 8191) < extraPairs ? 14 : 13;
    const value = pending & ((1 << width) - 1);
    pending >>>= width;
    bits -= width;
    if (value < asciiPairs) {
      output[offset++] = asciiDigit(Math.floor(value / 94));
      output[offset++] = asciiDigit(value % 94);
    } else {
      const code = 256 + value - asciiPairs;
      output[offset++] = 0xc0 | (code >> 6);
      output[offset++] = 0x80 | (code & 63);
    }
  }
  return output.toString('utf8', 0, offset);
}

module.exports = encodePortableImage;
