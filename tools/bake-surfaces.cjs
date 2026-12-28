/* Bake native procedural albedo maps. No photos, lighting or third-party assets.
   The stored maps avoid expensive per-pixel geology during globe navigation.
   Regenerate with bash tools/bake-surfaces.sh after material changes. */
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm'),
  crypto = require('node:crypto');
const { encode } = require('./png.cjs'),
  root = path.resolve(__dirname, '..'),
  work = process.argv[3];
let recorded = [];
const gl = new Proxy(
  {},
  {
    get: (_, key) => {
      if (/^[A-Z0-9_]+$/.test(key)) return 1;
      if (key === 'getShaderParameter' || key === 'getProgramParameter') return () => true;
      if (key === 'getUniformLocation') return (_, name) => name;
      if (key === 'getAttribLocation') return () => 0;
      if (String(key).startsWith('create')) return () => ({});
      if (String(key).startsWith('uniform'))
        return (name, ...args) =>
          recorded.push({
            name,
            kind: key,
            value: ArrayBuffer.isView(args.at(-1)) ? Array.from(args.at(-1)) : args.at(-1),
          });
      return () => {};
    },
  },
);
const canvas = { width: 0, height: 0, getContext: () => gl, addEventListener() {} };
const env = {
  window: { devicePixelRatio: 1 },
  document: { createElement: () => canvas },
  WebGLRenderingContext: function () {},
  Image: class {
    set src(v) {
      this.onload();
    }
  },
};
vm.createContext(env);
const shader = fs.readFileSync(path.join(root, 'static/planet-renderer.js'), 'utf8');
vm.runInContext(shader, env);
const R = env.window.OrbitaPlanetRenderer,
  renderer = new R(),
  initial = JSON.parse(fs.readFileSync(path.join(root, 'data', 'initial-state.json'))),
  names = [
    'Lua',
    'Mercúrio',
    'Vênus',
    'Titan',
    'Marte',
    'Júpiter',
    'Saturno',
    'Urano',
    'Netuno',
    'Io',
    'Europa',
    'Ganymede',
    'Callisto',
    'Enceladus',
    'Tethys',
    'Dione',
    'Rhea',
    'Iapetus',
    'Triton',
  ];
if (process.argv[2] === 'prepare') {
  const frames = names.map((name) => {
    recorded = [];
    const body = initial.bodies.find((b) => b.name === name);
    renderer.draw({ drawImage() {} }, body, 0, 0, 200, { bake: true, time: 0 });
    return {
      name,
      size: 2048,
      height: 1024,
      uniforms: recorded.map((u) =>
        u.name === 'uPixelSize' ? { ...u, value: Math.PI / 2048 } : u,
      ),
    };
  });
  fs.writeFileSync(
    path.join(work, 'input.json'),
    JSON.stringify({
      vertex: R.vertexShader,
      fragment: R.materialShader,
      earth: { width: 1, height: 1, pixels: Buffer.from([0, 0, 0, 255]).toString('base64') },
      frames,
    }),
  );
} else {
  const data = JSON.parse(fs.readFileSync(path.join(work, 'output.json'))),
    directory = path.join(root, 'static/assets/surfaces');
  fs.mkdirSync(directory, { recursive: true });
  const maps = {};
  for (const [index, frame] of data.frames.entries()) {
    const width = frame.size,
      height = frame.height,
      rgba = Buffer.from(frame.pixels, 'base64'),
      rgb = Buffer.alloc(width * height * 3);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        rgba.copy(
          rgb,
          (y * width + x) * 3,
          ((height - 1 - y) * width + x) * 4,
          ((height - 1 - y) * width + x) * 4 + 3,
        );
    const filename = String(index + 1).padStart(2, '0') + '.png',
      png = encode(width, height, rgb, 3);
    fs.writeFileSync(path.join(directory, filename), png);
    maps[frame.name] = filename;
  }
  fs.writeFileSync(
    path.join(directory, 'manifest.json'),
    JSON.stringify(
      {
        description:
          'Procedural albedo, uniformly illuminated; generated from the native game shader.',
        width: 2048,
        height: 1024,
        material_sha256: crypto.createHash('sha256').update(R.materialShader).digest('hex'),
        maps,
      },
      null,
      2,
    ) + '\n',
  );
  console.log(`Baked ${data.frames.length} seamless spherical materials into ${directory}`);
}
