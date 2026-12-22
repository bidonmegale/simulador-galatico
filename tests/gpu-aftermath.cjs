// Same offline engine as the app, fixed body-relative framing. Isolate the
// surface from the cinematic overlay, changing simulated time between frames.
const assert = require('node:assert/strict');
exports.scenes = function ({ OrbitaLocalSimulation: Sim, OrbitaLab: L }, capture) {
  const cases = [
    ['metal', 'Lua', 'metal', 10, 30, 20, 4, [1 / 24, 30, 365.25]],
    ['cometa', 'Marte', 'comet', 18, 10, 5, 13, [1 / 24, 4, 365.25]],
    ['oceano', 'Terra', 'meteor', 18, 0, -140, 2.3, [1 / 24, 4 / 24, 60]],
    ['nuvens', 'Júpiter', 'comet', 14, -32, 5, 2.3, [1 / 24, 30, 365.25]],
    ['fusao', 'Terra', 'Lua', 0, 0, 0, 1, [1 / 24, 70000 * 365.25, 650000 * 365.25]],
    ['terra', 'Terra', 'metal', 18, 40, 80, 7, [1 / 24, 30, 365.25]],
  ];
  for (const [key, name, type, diameter, latitude, longitude, zoom, steps] of cases) {
    const sim = new Sim(),
      state = sim.state,
      b = state.bodies.find((b) => b.name === name);
    const target = b.id;
    if (type === 'Lua') {
      sim.request('collision-launch', {
        target,
        source: state.bodies.find((b) => b.name === type).id,
        speed: 12,
        angle: 25,
      });
    } else {
      sim.request('lab-action', {
        target,
        action: 'meteor',
        projectile_type: type,
        diameter_km: diameter,
        density: { metal: 7800, meteor: 3000, comet: 600 }[type],
        speed_kms: 20,
        latitude_deg: latitude,
        longitude_deg: longitude,
      });
    }
    for (let i = 0; i < 50 && !state.events.length; i++) sim.advance(0.01);
    const site = L.impactSites(b).at(-1);
    assert(site, key + ' reached contact');
    const normal = site.normal,
      yaw = Math.atan2(normal[0], normal[1]),
      pitch = Math.asin(normal[2]);
    const view = { comparison: true, rotationTime: site.time, yaw, pitch, zoom };
    for (const [i, days] of steps.entries()) {
      const dt = site.time + days - state.time;
      if (dt > 100) sim.advanceYears(dt / L.YEAR_DAYS);
      else sim.advance(dt);
      assert(Math.abs(state.time - site.time - days) < 1e-5, key + ' advanced to the sample');
      const surface = { ...b, impact_streams: null, impact_disk: null, lunar_contacts: null };
      const options = { ...view, time: state.time };
      const label = key + '-' + i;
      capture(label, surface, options);
      console.log(label, '·', Math.round(b.environment.temperature_k) + ' K');
      if (i === 0) {
        capture(key + '-oposto', surface, { ...options, light: [-0.52, -0.72, -0.46] });
        capture(key + '-pausa', surface, { ...options, now: 99000 });
      }
      if (i === 0 || i === 2) {
        const reference = {
          ...surface,
          environment: { ...b.environment, craters: [], impact_storms: [] },
        };
        capture(label + '-base', reference, options);
        if (key === 'metal' && i === 0) {
          const far = { ...options, yaw: yaw + Math.PI, pitch: -pitch };
          capture('verso', surface, far);
          capture('verso-base', reference, far);
        }
      }
    }
  }
};
exports.check = function (images) {
  const change = (key, other) => {
    const { pixels: a, size } = images.get(key),
      b = images.get(other).pixels;
    let count = 0;
    for (let i = 0; i < a.length; i += 4)
      if (
        Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) >
        15
      )
        count++;
    return count / (size * size);
  };
  for (const k of ['metal', 'cometa', 'oceano', 'nuvens', 'fusao', 'terra']) {
    const first = change(k + '-0', k + '-0-base'),
      last = change(k + '-2', k + '-2-base');
    const early = change(k + '-0', k + '-1'),
      late = change(k + '-1', k + '-2');
    console.log(k, { first, last, early, late });
    assert.equal(change(k + '-0', k + '-pausa'), 0, k + ' stable with fixed observer');
    if (['oceano', 'fusao', 'terra'].includes(k)) {
      // Earth's additive ocean glints, city lights and rim scattering move
      // with the Sun. Test each quadrant for broad attenuation of the surface.
      const { pixels: a, size } = images.get(k + '-0'),
        b = images.get(k + '-oposto').pixels;
      for (let quadrant = 0; quadrant < 4; quadrant++) {
        let energy = 0,
          delta = 0;
        for (let y = 0; y < size / 2; y++)
          for (let x = 0; x < size / 2; x++) {
            const p =
              4 * ((y + ((quadrant >> 1) * size) / 2) * size + x + ((quadrant % 2) * size) / 2);
            if (a[p + 3] < 250) continue;
            for (let c = 0; c < 3; c++) {
              energy += Math.max(a[p + c], b[p + c]);
              delta += Math.abs(a[p + c] - b[p + c]);
            }
          }
        assert(energy > 0 && delta / energy < 0.1, k + ' fully lit quadrant ' + quadrant);
      }
    } else assert.equal(change(k + '-0', k + '-oposto'), 0, k + ' both hemispheres lit');
    assert(early > 0.0001 && late > 0.0001, k + ' evolves through distinct phases');
    if (k !== 'fusao') assert(first > 0.0001, k + ' visible after contact');
    if (['metal', 'cometa', 'terra'].includes(k)) assert(last > 0.0001, k + ' retains a scar');
    if (['oceano', 'nuvens'].includes(k))
      assert(last < first * 0.1, k + ' disperses without a permanent crater');
  }
  assert.equal(change('verso', 'verso-base'), 0, 'A buried scar cannot shine through the moon');
  console.log(images.size + ' real GLES aftermath views passed.');
};
