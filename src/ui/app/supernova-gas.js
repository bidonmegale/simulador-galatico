// Ruído contínuo e periódico. A mesma semente mantém os filamentos imóveis
// no gás durante a pausa, a expansão e a repetição do filme.
function createNoise() {
  const grid = new Float32Array(256 * 256);
  let seed = 34819;
  for (let i = 0; i < grid.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    grid[i] = seed / 2147483648 - 1;
  }
  return function noise(x, y) {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const u = x - i;
    const v = y - j;
    const a = u * u * (3 - 2 * u);
    const b = v * v * (3 - 2 * v);
    const top = (j & 255) << 8;
    const bottom = ((j + 1) & 255) << 8;
    const left = i & 255;
    const right = (i + 1) & 255;
    return (
      (1 - b) * ((1 - a) * grid[top + left] + a * grid[top + right]) +
      b * ((1 - a) * grid[bottom + left] + a * grid[bottom + right])
    );
  };
}

function turbulence(noise, x, y) {
  let sum = 0;
  let amplitude = 0.6;
  for (let i = 0; i < 6; i++) {
    sum += noise(x, y) * amplitude;
    // Girar o domínio entre oitavas evita alinhar as estrias à grade.
    const nextX = 1.68 * x - 1.25 * y;
    y = 1.25 * x + 1.68 * y;
    x = nextX;
    amplitude *= 0.55;
  }
  return sum;
}

function ridge(distance) {
  return 1 / (1 + distance * distance);
}

// Calculamos as três camadas juntas para que os mesmos redemoinhos
// deformem a frente azul e os filamentos quentes atrás dela.
function paintGasRows({ outer, inner, shock }, size, firstRow, endRow, noise) {
  for (let row = firstRow; row < endRow; row++) {
    const y = (2 * row + 1) / size - 1;
    for (let col = 0; col < size; col++) {
      const x = (2 * col + 1) / size - 1;
      const radius = Math.sqrt(x * x + y * y);
      if (radius >= 1 || radius < 0.04) continue;
      const index = 4 * (row * size + col);
      const edge = Math.min(1, (1 - radius) * 12, (radius - 0.04) * 6);
      const dx = x / radius;
      const dy = y / radius;
      const warp = turbulence(noise, 4 * x + 9, 4 * y);
      const curl = turbulence(noise, 5 * x, 5 * y + 5);
      const u = x + 0.12 * curl;
      const v = y + 0.12 * warp;
      const folds = turbulence(noise, 13 * u, 13 * v);
      const fine = turbulence(noise, 36 * u + folds, 36 * v + warp);
      const plume = noise(3 * dx, 3 * dy) + 0.46 * noise(6 * dx, 6 * dy);
      const strands = turbulence(noise, 21 * dx + 3 * u, 21 * dy + 3 * v);
      const rim = radius - 0.76 + 0.053 * plume + 0.17 * warp + 0.048 * folds;
      const lace = ridge(56 * rim) + 0.46 * ridge(102 * (rim + 0.046 + fine * 0.024));
      const mist = ridge(9 * rim);
      const light = edge * Math.max(0, 0.83 + curl + 0.52 * fine);
      const blue = light * (lace * 1.25 + mist * (0.48 + 0.39 * folds));
      const violet = edge * ridge(6 * (rim + 0.17)) * Math.max(0, 0.58 - folds + fine);
      outer[index] = 60 * blue + 99 * violet;
      outer[index + 1] = 169 * blue + 34 * violet;
      outer[index + 2] = 240 * blue + 99 * violet;
      outer[index + 3] = 255;

      const front = radius - 0.55 + 0.105 * plume + 0.205 * curl + 0.11 * folds + 0.071 * strands;
      const density = edge * Math.max(0, 0.69 - warp + 0.66 * fine + 0.34 * strands);
      const fire =
        density * (ridge(10 * front) + ridge(64 * front) + 0.58 * ridge(14 * (front + 0.15)));
      const veins = ridge(18 * (folds + 0.18 * fine)) * ridge(6 * front);
      const hot = fire * (0.33 + veins + 0.55 * ridge(44 * front));
      inner[index] = 222 * fire + 128 * hot;
      inner[index + 1] = 58 * fire + 132 * hot;
      inner[index + 2] = 12 * fire + 88 * hot;
      inner[index + 3] = 255;

      if (radius > 0.68) {
        // A crista se divide em arcos mais estreitos onde o gás se acumula.
        const boundary = radius - 0.89 + 0.014 * warp + 0.007 * folds;
        const crest = ridge(215 * boundary);
        const echo = ridge(130 * (boundary + 0.025 + 0.028 * curl));
        const halo = ridge(23 * (boundary + 0.019));
        const emission = edge * Math.max(0, 0.86 + warp + 0.6 * fine - 0.32 * plume);
        const line = emission * (crest + 0.38 * echo);
        const haze = emission * halo;
        shock[index] = 157 * line + 9 * haze;
        shock[index + 1] = 212 * line + 65 * haze;
        shock[index + 2] = 250 * line + 151 * haze;
        shock[index + 3] = 255;
      }
    }
  }
}

let cachedGas;

export function createGasLayers(size) {
  if (cachedGas?.size >= size) return cachedGas;
  const noise = createNoise();
  function layer() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d');
    return { canvas, context, pixels: context.createImageData(size, size) };
  }
  const layers = { outer: layer(), inner: layer(), shock: layer() };
  let row = 0;

  // Preparar em intervalos curtos durante os três segundos anteriores ao
  // clarão, mesmo em máquinas que desenham poucos quadros nesse intervalo.
  function prepare(endRow) {
    if (row === size) return;
    paintGasRows(
      {
        outer: layers.outer.pixels.data,
        inner: layers.inner.pixels.data,
        shock: layers.shock.pixels.data,
      },
      size,
      row,
      endRow,
      noise,
    );
    row = endRow;
    if (row < size) {
      setTimeout(() => prepare(Math.min(size, row + 5)), 4);
      return;
    }
    for (const sheet of Object.values(layers)) {
      sheet.context.putImageData(sheet.pixels, 0, 0);
      sheet.pixels = null;
    }
  }

  // Só a textura de maior resolução fica em memória para novos disparos.
  cachedGas = {
    size,
    outer: layers.outer.canvas,
    inner: layers.inner.canvas,
    shock: layers.shock.canvas,
    finish: () => prepare(size),
  };
  setTimeout(() => prepare(5), 0);
  return cachedGas;
}
