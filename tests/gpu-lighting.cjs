const assert = require('node:assert/strict');

// Cada vista mantém o tempo fixo. Só a direção/presença do Sol varia no trio.
const views = {
  principal: { yaw: 0, pitch: 0.65 },
  superficie: { yaw: 2.4, pitch: -0.7, zoom: 1.6 },
  laboratorio: { yaw: 1, pitch: 1.2, rotationTime: 0, zoom: 1.1 },
  comparacao: { yaw: -1, pitch: -1.1, comparison: true },
};
const lights = { frente: [0.6, 0, 0.8], verso: [-0.6, 0, -0.8], ausente: null };

// Margem do enquadramento no shader, incluindo os anéis de Saturno.
function radiusPixels(name, size) {
  return size / (2 * (name === 'Saturno' ? 2.55 : 1.12));
}

function scenes(environment, capture) {
  for (const name of ['Terra', 'Lua', 'Saturno']) {
    const body = environment.ORBITA_INITIAL.bodies.find((b) => b.name === name);
    for (const [view, options] of Object.entries(views)) {
      for (const size of [128, 256]) {
        for (const [direction, light] of Object.entries(lights)) {
          capture(
            ['luz', name, view, size, direction].join('-'),
            body,
            { ...options, light },
            radiusPixels(name, size),
          );
        }
      }
    }
  }
}

// Na Terra, reflexos e luzes urbanas mudam com o Sol. Somar apenas perdas
// impede que um reflexo intenso compense uma sombra em outro ponto.
// Permitir até 10% de perda de brilho por quadrante em relação à cena sem Sol.
function checkEarth({ pixels, size }, lit, label) {
  assert.equal(lit.size, size, label);
  const baseline = [0, 0, 0, 0];
  const loss = [0, 0, 0, 0];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const at = 4 * (y * size + x);
      if (pixels[at + 3] < 240) continue;
      const quadrant = Number(x >= size / 2) + 2 * Number(y >= size / 2);
      assert.equal(lit.pixels[at + 3], pixels[at + 3], label + ' — opacidade');
      for (let channel = at; channel < at + 3; channel++) {
        baseline[quadrant] += pixels[channel];
        loss[quadrant] += Math.max(0, pixels[channel] - lit.pixels[channel]);
      }
    }
  loss.forEach((value, index) =>
    assert(value < 0.1 * baseline[index], label + ' — escurecimento no quadrante ' + index),
  );
}

function check(images) {
  for (const name of ['Terra', 'Lua', 'Saturno']) {
    for (const [view, options] of Object.entries(views)) {
      let previousCoverage;
      for (const size of [128, 256]) {
        const prefix = ['luz', name, view, size].join('-');
        const frame = images.get(prefix + '-frente');
        assert.equal(frame?.size, size, prefix);
        const reference = images.get(prefix + '-ausente');
        for (const direction of ['frente', 'verso']) {
          const lit = images.get(prefix + '-' + direction);
          const label = prefix + ' com Sol ' + direction;
          if (name === 'Terra') checkEarth(reference, lit, label);
          else
            assert(reference.pixels.equals(lit.pixels), label + ' mudou em relação à cena sem Sol');
        }
        if (view !== 'principal') {
          const main = images.get(['luz', name, 'principal', size, 'frente'].join('-'));
          assert(!frame.pixels.equals(main.pixels), prefix + ' ignorou a mudança de vista');
        }
        // Evita aprovar três imagens igualmente escuras ou sem anéis.
        // Excluir o limbo e respeitar a transparência das faixas externas.
        const radius = radiusPixels(name, size) * (options.zoom || 1);
        const halves = [0, 0];
        const rings = [0, 0];
        for (let y = 0; y < size; y++)
          for (let x = 0; x < size; x++) {
            const distance = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / radius;
            const at = 4 * (y * size + x);
            const pixels = frame.pixels;
            const side = Number(x >= size / 2);
            const bright = pixels[at] + pixels[at + 1] + pixels[at + 2] > 45;
            if (distance < 0.9 && bright && pixels[at + 3] > 240) halves[side]++;
            if (distance > 1.25 && bright && pixels[at + 3] > 45) rings[side]++;
          }
        assert(
          halves.every((count) => count > radius * radius * 0.85),
          prefix + ' — hemisfério escurecido ou ausente',
        );
        // A amostragem da borda muda com a resolução. Admitir até 3 pontos
        // percentuais de diferença na área iluminada de cada meia imagem.
        const coverage = halves.map((count) => (2 * count) / (size * size));
        if (previousCoverage)
          assert(
            coverage.every((value, index) => Math.abs(value - previousCoverage[index]) < 0.03),
            prefix + ' — área iluminada mudou com a resolução',
          );
        previousCoverage = coverage;
        if (name === 'Saturno')
          assert(
            rings.every((count) => count > radius * radius * 0.02),
            prefix + ' — anéis escurecidos ou ausentes',
          );
      }
    }
  }
  console.log('Iluminação integral OK em quatro vistas, duas resoluções e três condições solares.');
}
module.exports = { scenes, check };
