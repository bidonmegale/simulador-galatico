/* Minimal RGB/RGBA PNG codec for reproducible local assets and GPU checks. */
const zlib = require('node:zlib'),
  assert = require('node:assert/strict');
function encode(width, height, pixels, channels = 4) {
  const crc = (buffer) => {
    let n = 0xffffffff;
    for (const byte of buffer) {
      n ^= byte;
      for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
    }
    return (n ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]),
      out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = channels === 4 ? 6 : 2;
  const stride = width * channels,
    rows = Buffer.alloc(height * (stride + 1));
  // Sub filtering keeps smooth procedural terrains small without a dependency.
  for (let y = 0; y < height; y++) {
    const at = y * (stride + 1);
    rows[at] = 1;
    for (let x = 0; x < stride; x++)
      rows[at + 1 + x] =
        (pixels[y * stride + x] - (x >= channels ? pixels[y * stride + x - channels] : 0)) & 255;
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
function decode(png, flip = false) {
  assert.equal(png[24], 8);
  assert([2, 6].includes(png[25]));
  assert.equal(png[28], 0);
  const width = png.readUInt32BE(16),
    height = png.readUInt32BE(20),
    channels = png[25] === 6 ? 4 : 3,
    parts = [];
  for (let offset = 8; offset < png.length;) {
    const n = png.readUInt32BE(offset);
    if (png.toString('ascii', offset + 4, offset + 8) === 'IDAT')
      parts.push(png.subarray(offset + 8, offset + 8 + n));
    offset += n + 12;
  }
  const raw = zlib.inflateSync(Buffer.concat(parts)),
    stride = width * channels,
    rgb = Buffer.alloc(stride * height),
    rgba = Buffer.alloc(width * height * 4);
  const paeth = (a, b, c) => {
    const p = a + b - c,
      da = Math.abs(p - a),
      db = Math.abs(p - b),
      dc = Math.abs(p - c);
    return da <= db && da <= dc ? a : db <= dc ? b : c;
  };
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    assert(filter <= 4);
    for (let x = 0; x < stride; x++) {
      const at = y * stride + x,
        a = x >= channels ? rgb[at - channels] : 0,
        b = y ? rgb[at - stride] : 0,
        c = y && x >= channels ? rgb[at - stride - channels] : 0;
      rgb[at] =
        (raw[y * (stride + 1) + x + 1] +
          [0, a, b, Math.floor((a + b) / 2), paeth(a, b, c)][filter]) &
        255;
    }
    for (let x = 0; x < width; x++) {
      const from = y * stride + x * channels,
        to = ((flip ? height - 1 - y : y) * width + x) * 4;
      rgb.copy(rgba, to, from, from + 3);
      rgba[to + 3] = channels === 4 ? rgb[from + 3] : 255;
    }
  }
  return { width, height, pixels: rgba };
}
module.exports = { encode, decode };
