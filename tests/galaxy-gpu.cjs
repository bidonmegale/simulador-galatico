// Optional real-browser WebGL regression (Chrome --headless --dump-dom).
const fs = require('node:fs'),
  assert = require('node:assert/strict');
const [mode, file] = process.argv.slice(2);
if (mode === 'check') {
  const html = fs.readFileSync(file, 'utf8'),
    match = html.match(/<pre id="result">([^<]+)<\/pre>/);
  assert(match, 'Browser did not report a result');
  assert.equal(
    match[1],
    'PASS: GPU stars, pixel output, Canvas hit parity, resize/DPR, local clearing, context recovery and layer visibility',
  );
  console.log(match[1]);
} else if (mode === 'prepare') {
  const renderer = fs.readFileSync('static/galaxy-renderer.js', 'utf8'),
    catalog = fs.readFileSync('static/star-catalog.js', 'utf8'),
    css = fs.readFileSync('static/style.css', 'utf8');
  const run = async () => {
    const report = document.getElementById('result');
    const assert = (condition, message) => {
      if (!condition) throw new Error(message);
    };
    try {
      const R = window.OrbitaGalaxyRenderer,
        r = new R(),
        fallback = new R(),
        canvas = document.getElementById('universe'),
        g = canvas.getContext('2d');
      fallback.starLayer = { available: false, draw: () => false };
      const setSize = (w, h, dpr) => {
        Object.defineProperty(window, 'devicePixelRatio', { value: dpr, configurable: true });
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      const read = () => {
        const { canvas, gl } = r.starLayer,
          data = new Uint8Array(canvas.width * canvas.height * 4);
        gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, data);
        assert(gl.getError() === gl.NO_ERROR, 'WebGL error');
        return data;
      };
      const pixels = (data = read()) => {
        let count = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i]) count++;
        return count;
      };
      function checkAccretion(w, h, dpr) {
        r.focus(r.blackHole.id);
        r.camera.distance = r.camera.targetDistance;
        r.reducedMotion = false;
        const center = r.draw(g, w, h, { days: 0, now: 113 }).blackHole;
        const first = read();
        // Positions relative to the apparent silhouette, in the GPU's y-up frame.
        const radius = center.shadow_radius * dpr;
        function sample(frame, x, y, channel = 0) {
          const cx = Math.floor(center.x * dpr + x * radius);
          const cy = Math.floor((h - center.y) * dpr + y * radius);
          let sum = 0;
          for (let j = cy - 3; j <= cy + 3; j++)
            for (let i = cx - 3; i <= cx + 3; i++) sum += frame[4 * (j * w * dpr + i) + channel];
          return sum / 49;
        }
        assert(sample(first, 0, 0, 3) > 250 && sample(first, 0, 0) < 6, 'Missing silhouette');
        assert(sample(first, 0, 1.53) > 95, 'Far side of accretion disk missing');
        assert(sample(first, 0, -0.42) > 95, 'Foreground gas missing');
        assert(sample(first, 0, -0.42) > sample(first, 0, 0.42) + 80, 'Incorrect visibility');
        const frameAt = (days, now) => {
          r.draw(g, w, h, { days, now });
          return read();
        };
        const identical = (frame) => first.every((value, index) => value === frame[index]);
        assert(identical(frameAt(0, 114)), 'Paused accretion drifted');
        const moving = frameAt(21, 115);
        let changes = 0;
        for (let i = 0; i < first.length; i += 4) if (Math.abs(first[i] - moving[i]) > 8) changes++;
        assert(changes > 0.12 * radius * radius, 'Accretion did not circulate');
        r.reducedMotion = true;
        assert(identical(frameAt(21, 116)), 'Reduced motion must lock the gas');
        r.camera.pitch = Math.PI / 2;
        const pole = frameAt(21, 117);
        assert(sample(pole, 0, -0.42) < 6 && sample(pole, 0, -1.53) > 95, 'Face-on disk');
        r.reducedMotion = false;
        r.selected = null;
        r.overview(true);
      }
      for (const [w, h, dpr] of [
        [1440, 900, 1],
        [390, 600, 2],
      ]) {
        setSize(w, h, dpr);
        const gpu = r.draw(g, w, h, { days: 30, now: 100 }),
          expected = fallback.draw(g, w, h, { days: 30, now: 100 });
        assert(r.starLayer.available && r.starLayer.direct, 'Direct GPU layer unavailable');
        assert(
          r.starLayer.canvas.width === w * dpr && r.starLayer.canvas.height === h * dpr,
          'DPR/resize',
        );
        assert(pixels() > 1000, 'Missing rendered stars');
        // Isolate the continuous emission from the selectable point cloud.
        // A failed disk pass must not be masked by thousands of stellar pixels.
        r.starLayer.draw(g, w, h, [], null, 1, r.camera, 30);
        const face = read(),
          diskArea = pixels(face);
        assert(diskArea > w * h * dpr * dpr * 0.05, 'Missing spiral disk');
        // Hold the density wave still with a matching camera orbit. Gas must
        // stay registered with the spiral model across jumps in simulation time.
        const turn = Math.PI * 2 * R.SPIRAL_MODEL.pattern_rate;
        r.starLayer.draw(
          g,
          w,
          h,
          [],
          null,
          1,
          { ...r.camera, yaw: r.camera.yaw - turn },
          30 + R.SOLAR_TURN_DAYS,
        );
        const later = read();
        let difference = 0;
        for (let i = 0; i < face.length; i += 4) difference += Math.abs(face[i + 2] - later[i + 2]);
        assert(difference / diskArea < 1, 'Gas does not track the density wave');
        r.starLayer.draw(g, w, h, [], null, 1, { ...r.camera, pitch: -r.camera.pitch }, 30);
        assert(Math.abs(pixels() / diskArea - 1) < 0.06, 'Inconsistent disk seen from below');
        // Sample bands in projected kpc, independent of viewport and DPR.
        const scale = (1000 * Math.min(w, h) * 1.16 * dpr) / gpu.blackHole.depth;
        const band = (data, x, y, channel, center = gpu.blackHole) => {
          const cx = Math.round(center.x * dpr + x * scale),
            cy = Math.round((h - center.y) * dpr + y * scale);
          let sum = 0,
            n = 0;
          for (let j = cy - 1; j <= cy + 1; j++)
            for (let i = cx - Math.floor(scale); i <= cx + Math.floor(scale); i++) {
              sum += data[4 * (j * w * dpr + i) + channel];
              n++;
            }
          return sum / n;
        };
        for (const pitch of [-0.01, 0, 0.01]) {
          r.starLayer.draw(g, w, h, [], null, 1, { ...r.camera, pitch }, 30);
          const profile = read(),
            area = pixels(profile);
          assert(
            area > diskArea * 0.08 && area < diskArea * 0.6,
            'Expected a thin but visible edge-on disk',
          );
          assert(
            band(profile, 0, 0.85, 0) > 120 && band(profile, 0, -0.85, 0) > 120,
            'Missing bulge above or below the disk',
          );
          assert(
            band(profile, 0, 0.85, 0) > band(profile, 0, 0.85, 2) + 15,
            'Expected a warm bulge',
          );
          assert(
            band(profile, 8, 0.35, 2) > band(profile, 8, 0.35, 0) + 12,
            'Missing blue outer disk',
          );
        }
        const pitch = r.camera.pitch;
        r.camera.pitch = 0;
        r.draw(g, w, h, { days: 30, now: 110 });
        const edge = read();
        assert(
          band(edge, 0, 0, 1) < 0.8 * band(edge, 0, 0.85, 1),
          'Overexposed model stars obscure the dust lane',
        );
        if (w < 760) {
          // Selecting the center moves the projection up to clear the inspector.
          r.selected = r.blackHole.id;
          const center = r.draw(g, w, h, { days: 30, now: 112 }).blackHole;
          assert(
            center.y < gpu.blackHole.y && band(read(), 0, 0.85, 0, center) > 120,
            'Bulge detached from the mobile selection',
          );
          r.selected = null;
        }
        r.camera.pitch = pitch;
        r.starLayer.draw(g, w, h, [], null, 1, { ...r.camera, pitch: 0, distance: 8500 }, 30);
        assert(
          pixels() > w * h * dpr * dpr * 0.12,
          'Disk disappears when the camera enters its volume',
        );
        assert(
          JSON.stringify(gpu.hits) === JSON.stringify(expected.hits),
          'GPU/Canvas selection mismatch',
        );
        assert(JSON.stringify(gpu.sun) === JSON.stringify(expected.sun), 'Projection mismatch');
        checkAccretion(w, h, dpr);
      }
      assert(document.querySelectorAll('.galaxy-star-layer').length === 1, 'Duplicate layer');
      document.body.classList.remove('galaxy-mode');
      assert(
        getComputedStyle(r.starLayer.canvas).display === 'none',
        'Layer leaks into solar view',
      );
      document.body.classList.add('galaxy-mode');
      r.focus('sun', 35);
      r.camera.distance = 35;
      r.draw(g, 390, 600, { days: 30, now: 116 });
      assert(pixels() === 0, 'Stale structural stars in local view');
      const layer = r.starLayer,
        ext = layer.gl.getExtension('WEBGL_lose_context');
      assert(ext, 'Missing context-loss extension');
      const lost = new Promise((resolve) =>
        layer.canvas.addEventListener('webglcontextlost', resolve, { once: true }),
      );
      report.textContent = 'WAITING_LOSS';
      ext.loseContext();
      await lost;
      assert(!layer.available, 'Lost context still active');
      r.overview();
      r.camera.distance = 42000;
      assert(
        r.draw(g, 390, 600, { days: 30, now: 132 }).visibleCount > 1000,
        'Canvas fallback after loss',
      );
      const restored = new Promise((resolve) =>
        layer.canvas.addEventListener('webglcontextrestored', resolve, { once: true }),
      );
      report.textContent = 'WAITING_RESTORE';
      await new Promise((resolve) => setTimeout(resolve, 100));
      ext.restoreContext();
      await restored;
      r.draw(g, 390, 600, { days: 30, now: 148 });
      assert(layer.available && pixels() > 1000, 'Context recovery');
      checkAccretion(390, 600, 2);
      assert(
        document.querySelectorAll('.galaxy-star-layer').length === 1,
        'Duplicate layer after recovery',
      );
      report.textContent =
        'PASS: GPU stars, pixel output, Canvas hit parity, resize/DPR, local clearing, context recovery and layer visibility';
    } catch (error) {
      report.textContent = 'FAIL: ' + error.message;
    }
  };
  fs.writeFileSync(
    file,
    `<!doctype html><html><head><style>${css}</style></head><body class="galaxy-mode"><canvas id="universe"></canvas><pre id="result">RUNNING</pre><script>${catalog}</script><script>${renderer}</script><script>(${run})();</script></body></html>`,
  );
} else throw new Error('Usage: node tests/galaxy-gpu.cjs prepare|check file.html');
