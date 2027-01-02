// Gerado por build_offline.cjs a partir de src/infrastructure/browser/galaxy-renderer.js
(function () {
  'use strict';

  /** @type {Record<string,string>} */
  const colors = {
    O: '#a6c8ff',
    B: '#bfd8ff',
    A: '#e5edff',
    F: '#fff0ce',
    G: '#ffdf9d',
    K: '#ffc18b',
    M: '#f49c82',
  };
  // Use the recorded class first. For an unclassified host, interpolate
  // only its display color from the relative temperature; keep its label.
  /** @param {string} spectral
   * @param {number} luminosity
   * @param {number} radius
   * @param {string} fallback */
  function stellarColor(spectral, luminosity, radius, fallback) {
    if (colors[spectral]) return colors[spectral];
    if (!(luminosity > 0 && radius > 0)) return fallback;
    const temperatureRatio = (luminosity / (radius * radius)) ** 0.25;
    /** @type {Array<[number,string]>} */
    const stops = [
      [0.45, '#f47a59'],
      [0.65, colors.M],
      [0.83, colors.K],
      [1, colors.G],
      [1.15, colors.F],
      [1.38, colors.A],
      [1.8, colors.B],
      [3, colors.O],
    ];
    for (let i = 1; i < stops.length; i++) {
      const [end, b] = stops[i];
      const [start, a] = stops[i - 1];
      if (temperatureRatio > end) continue;
      const f = Math.max(0, Math.min(1, (temperatureRatio - start) / (end - start)));
      return (
        '#' +
        [1, 3, 5]
          .map((k) =>
            Math.round(
              parseInt(a.slice(k, k + 2), 16) * (1 - f) + parseInt(b.slice(k, k + 2), 16) * f,
            )
              .toString(16)
              .padStart(2, '0'),
          )
          .join('')
      );
    }
    return colors.O;
  }

  // Orbital state uses AU, days and solar masses. Body radii stay in km.
  // See docs/tecnica/unidades.md for reference values and compatibility rounding.
  const G = 0.0002959122082855911; // AU³ / (solar mass × day²)
  const EARTH_MASS_IN_SOLAR_MASSES = 3.0034896e-6;
  const SECONDS_PER_DAY = 86400;
  const MILLISECONDS_PER_DAY = SECONDS_PER_DAY * 1000;
  const DAYS_PER_JULIAN_YEAR = 365.25;
  const LIGHT_YEARS_PER_PARSEC = 3.26156;

  const EARTH_RADIUS_KM = 6371;
  const SOLAR_RADIUS_KM = 695700;
  const SOLAR_MASS_KG = 1.98847e30;
  const GRAVITATIONAL_CONSTANT_SI = 6.6743e-11; // m³ / (kg × s²)

  /** @param {number} degrees */
  function degreesToRadians(degrees) {
    return (degrees * Math.PI) / 180;
  }

  const TAU = Math.PI * 2;
  const SOLAR_TURN_DAYS = 900;
  // ICRS -> Galactic rotation from the Hipparcos definition (Perryman & ESA 1997).
  const EQUATORIAL_TO_GALACTIC = [
    [-0.0548755604162154, -0.873437090234885, -0.483835015548713],
    [0.494109427875584, -0.444829629960011, 0.746982244497219],
    [-0.867666149019005, -0.198076373431202, 0.455983776175067],
  ];
  const CENTRAL_BLACK_HOLE = Object.freeze({
    id: 'sagittarius-a-star',
    name: 'Sagittarius A*',
    color: '#ffb653',
    kind: 'black_hole',
    catalog: false,
    position: Object.freeze([0, 0, 0]),
    mass_solar: 4e6,
    schwarzschild_radius_km:
      (2 * GRAVITATIONAL_CONSTANT_SI * 4e6 * SOLAR_MASS_KG) / 299792458 ** 2 / 1000,
    source_url:
      'https://eventhorizontelescope.org/publications/first-sagittarius-event-horizon-telescope-results-i-shadow-supermassive-black-hole',
    aliases: ['Sagitário A*', 'Sgr A*', 'buraco negro', 'centro galáctico', 'horizonte de eventos'],
  });
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  function randomSeed(seed) {
    let n = seed >>> 0;
    return () => {
      n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
      return n / 4294967296;
    };
  }
  const rotationRate = (r) =>
    Math.sqrt(0.55 * 0.55 + 0.075 * 0.075) / Math.sqrt(r * r + 0.075 * 0.075);
  const rotate = (p, a) => [
    p[0] * Math.cos(a) - p[1] * Math.sin(a),
    p[0] * Math.sin(a) + p[1] * Math.cos(a),
    p[2],
  ];
  function toGalactic(p) {
    return EQUATORIAL_TO_GALACTIC.map((row) => row.reduce((sum, n, k) => sum + n * p[k], 0));
  }

  function createCamera() {
    return {
      yaw: 0.35,
      pitch: 0.66,
      distance: 42000,
      targetDistance: 42000,
      center: [0, 0, 0],
      target: [0, 0, 0],
      anchor: null,
      frameRotation: 0,
      frameActive: false,
      anchorAngle: 0,
      panOffset: [0, 0, 0],
    };
  }
  // Precompute trigonometry once per stellar pass.
  function createProjection(c, width, height, blackHoleSelected) {
    const yaw = c.yaw + c.frameRotation;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(c.pitch);
    const sp = Math.sin(c.pitch);
    const focal = Math.min(width, height) * 1.16;
    const screenX = width * (width < 760 ? 0.53 : 0.58);
    const screenY = height * (width < 760 && blackHoleSelected ? 0.34 : 0.44);
    return (point) => {
      const x = point[0] - c.center[0];
      const y = point[1] - c.center[1];
      const z = point[2] - c.center[2];
      const rx = cy * x - sy * y;
      const ry = sy * x + cy * y;
      const depth = c.distance - (cp * ry + sp * z);
      if (depth <= Math.max(0.0001, c.distance * 0.005)) return null;
      const scale = focal / depth;
      return { x: screenX + rx * scale, y: screenY - (cp * z - sp * ry) * scale, depth, scale };
    };
  }
  function overview(camera, immediate = false) {
    const defaults = createCamera();
    if (!immediate) {
      defaults.center = camera.center;
      defaults.distance = camera.distance;
    }
    Object.assign(camera, defaults);
  }

  function releaseFocus(c) {
    c.yaw += c.frameRotation;
    c.frameRotation = 0;
    c.frameActive = false;
    c.anchor = null;
    c.anchorAngle = 0;
    c.panOffset = [0, 0, 0];
  }

  function focus(c, star, point, distance) {
    releaseFocus(c);
    c.frameActive = c.distance < 900;
    c.anchor = star.id;
    c.anchorAngle = Math.atan2(point[1], point[0]);
    c.target = point;
    c.targetDistance = clamp(
      distance ?? (star.kind === 'black_hole' ? 2 : star.catalog ? 35 : 600),
      2,
      150000,
    );
  }
  function zoom(c, factor) {
    c.targetDistance = clamp(c.targetDistance * factor, 2, 150000);
    // An overview must not keep chasing a star around the galactic center.
    if (factor > 1 && c.targetDistance >= 2500 && c.anchor) {
      releaseFocus(c);
      c.target = [0, 0, 0];
    }
  }

  function orbit(camera, dx, dy) {
    camera.yaw += dx * 0.005;
    camera.pitch += dy * 0.005;
  }

  function pan(c, dx, dy, width, height) {
    const yaw = c.yaw + c.frameRotation;
    const scale = c.distance / (Math.min(width, height) * 1.16);
    const right = [Math.cos(yaw), -Math.sin(yaw), 0];
    const up = [
      -Math.sin(c.pitch) * Math.sin(yaw),
      -Math.sin(c.pitch) * Math.cos(yaw),
      Math.cos(c.pitch),
    ];
    const displacement = right.map((n, k) => -dx * scale * n + dy * scale * up[k]);
    if (c.anchor) {
      const local = rotate(displacement, c.frameRotation);
      c.panOffset = c.panOffset.map((n, k) => n + local[k]);
    }
    c.target = c.target.map((n, k) => n + displacement[k]);
  }

  function updateCamera(c, anchorPosition, now, lastNow) {
    const dt = lastNow == null ? 1 / 60 : clamp((now - lastNow) / 1000, 1 / 240, 0.1);
    const blend = 1 - Math.exp(-dt * 10);

    if (anchorPosition) {
      c.target = anchorPosition;
      const angle = Math.atan2(c.target[1], c.target[0]);
      // Stabilize only the local neighborhood, before the galactic structure appears.
      // Carry the current orientation and pan into the inertial frame when zooming out.
      const local = c.distance < 900 && c.targetDistance < 900;
      if (!local || !c.frameActive) {
        c.yaw += c.frameRotation;
        c.panOffset = rotate(c.panOffset, -c.frameRotation);
        c.frameRotation = 0;
        c.anchorAngle = angle;
      }
      c.frameActive = local;
      const delta = angle - c.anchorAngle;
      // Co-rotate the viewing frame with the target instead of spinning its neighborhood.
      // User yaw/pitch remain independent; wrapping is geometrically continuous.
      if (local) c.frameRotation = -Math.atan2(Math.sin(delta), Math.cos(delta));
      const offset = rotate(c.panOffset, -c.frameRotation);
      c.target = c.target.map((n, k) => n + offset[k]);
    }
    // Follow a moving stellar reference exactly; smooth only user panning and zoom.
    c.center = c.anchor ? [...c.target] : c.center.map((n, k) => n + (c.target[k] - n) * blend);
    c.distance += (c.targetDistance - c.distance) * blend;
  }

  // Prescribed density-wave kinematics, not self-consistent N-body gravity.
  // A logarithmic potential supplies finite circular and epicyclic frequencies.
  const SPIRAL_MODEL = Object.freeze({
    arms: 4,
    pitch_degrees: 15,
    pattern_rate: 0.7,
    core_pc: 1125,
    solar_radius_pc: 8200,
    strength: 0.82,
    vertical_flattening: 0.85,
  });
  const smooth = (a, b, x) => {
    const u = clamp((x - a) / (b - a), 0, 1);
    return u * u * (3 - 2 * u);
  };
  const wrap = (angle) => ((angle % TAU) + TAU) % TAU;
  function orbitFrequencies(radius) {
    const { core_pc: core, solar_radius_pc: sun, vertical_flattening: q } = SPIRAL_MODEL;
    const radiusSquared = radius * radius;
    const coreSquared = core * core;
    const omega = Math.sqrt(sun * sun + coreSquared) / Math.sqrt(radiusSquared + coreSquared);
    return {
      omega,
      kappa:
        omega * Math.sqrt((2 * (radiusSquared + 2 * coreSquared)) / (radiusSquared + coreSquared)),
      nu: omega / q,
    };
  }
  function spiralPhase(radius) {
    return (
      -Math.log(Math.max(100, radius) / 2200) / Math.tan(degreesToRadians(SPIRAL_MODEL.pitch_degrees))
    );
  }
  function armStrength(radius) {
    return (
      SPIRAL_MODEL.strength * smooth(1400, 3000, radius) * (1 - 0.35 * smooth(10000, 15000, radius))
    );
  }
  const orbitConstants = new WeakMap();
  function modelPosition(star, days) {
    const orbit = star.orbit;
    if (!orbit)
      return rotate(
        star.position,
        wrap(
          ((TAU * days) / SOLAR_TURN_DAYS) *
            rotationRate(Math.hypot(...star.position.slice(0, 2)) / 15000),
        ),
      );
    let constants = orbitConstants.get(orbit);
    if (!constants || constants.radius !== orbit.radius) {
      constants = {
        ...orbitFrequencies(orbit.radius),
        radius: orbit.radius,
        strength: armStrength(orbit.radius),
        spiral: spiralPhase(orbit.radius),
      };
      orbitConstants.set(orbit, constants);
    }
    const time = (TAU * days) / SOLAR_TURN_DAYS;
    const { omega, kappa, nu } = constants;
    const pattern = SPIRAL_MODEL.pattern_rate;
    const radial = orbit.radial_eccentricity * Math.cos(wrap(orbit.radial_phase + kappa * time));
    const radius = orbit.radius * (1 + radial);
    let angle;
    if (orbit.population === 'bulge') angle = wrap(orbit.phase + omega * time);
    else {
      const phase = wrap(orbit.phase + (omega - pattern) * time);
      const strength = constants.strength;
      // d(theta)/d(phase)=1-A*cos(m*phase)>0: stars crowd into arms and flow out
      // continuously. The phase map preserves particle IDs and never resets orbits.
      angle = wrap(
        pattern * time +
          constants.spiral +
          phase -
          (strength / SPIRAL_MODEL.arms) * Math.sin(SPIRAL_MODEL.arms * phase),
      );
    }
    angle -=
      ((2 * omega) / kappa) *
      orbit.radial_eccentricity *
      Math.sin(wrap(orbit.radial_phase + kappa * time));
    return [
      radius * Math.cos(angle),
      radius * Math.sin(angle),
      orbit.vertical_amplitude * Math.cos(wrap(orbit.vertical_phase + nu * time)),
    ];
  }
  function generateStars(count = 6500) {
    const random = randomSeed(735182);
    const normal = () => random() + random() + random() + random() + random() + random() - 3;
    const result = [];
    for (let i = 0; i < count; i++) {
      const bulge = i % 7 === 0;
      const r = bulge
        ? Math.max(40, Math.abs(normal()) * 1600)
        : 700 + Math.sqrt(-Math.log(1 - random() * 0.98)) * 6100;
      const orbit = {
        population: bulge ? 'bulge' : 'disk',
        radius: r,
        phase: random() * TAU,
        radial_phase: random() * TAU,
        radial_eccentricity: bulge ? 0.04 : 0.005 + random() * 0.02,
        vertical_amplitude: Math.abs(normal()) * (bulge ? 700 : 110),
        vertical_phase: random() * TAU,
      };
      const spectral = bulge ? 'K' : ['B', 'A', 'F', 'G', 'K', 'M'][Math.floor(random() * 6)];
      const star = {
        id: 'galactic-model-' + i,
        name: 'Estrela ilustrativa ' + (i + 1),
        kind: 'star',
        catalog: false,
        orbit,
        color: colors[spectral],
        spectral_class: spectral,
        brightness: 0.35 + random() * 0.65,
      };
      star.position = modelPosition(star, 0);
      result.push(star);
    }
    return result;
  }

  function drawBlackHole(view, g, width, height, days, labels = true) {
    const p = view.project(view.blackHole.position, width, height);
    if (!p) return null;
    const zoom = Math.log(Math.max(1, 42000 / view.camera.distance));
    const radius = clamp(
      3.5 + zoom * 11 + 5.5 * smooth(0, 1.8, zoom),
      3.5,
      Math.max(9, Math.min(width * 0.15, height * 0.19)),
    );
    if (
      p.x + radius * 3.4 < 0 ||
      p.x - radius * 3.4 > width ||
      p.y + radius * 3.4 < 0 ||
      p.y - radius * 3.4 > height
    )
      return null;
    const detailed = view.selected === view.blackHole.id && view.camera.distance < 100;
    const phase = view.reducedMotion ? 0 : wrap(days * 0.009);
    const layer = view.starLayer;
    if (layer?.direct && layer.available && layer.drawAccretion && !layer.gl.isContextLost()) {
      layer.drawAccretion(p, radius, width, height, view.camera, phase);
      // The background starfield is a transparent Canvas above the GPU layer.
      // Clear it inside the silhouette before placing the optional guide.
      g.save();
      g.globalCompositeOperation = 'destination-out';
      g.fillStyle = '#000';
      g.beginPath();
      g.arc(p.x, p.y, radius, 0, TAU);
      g.fill();
      g.restore();
    } else {
      drawCanvasDisk(view, g, p, radius, phase);
    }
    // Schwarzschild shadow radius = sqrt(27)/2 times the event horizon radius.
    const horizonRadius = (radius * 2) / Math.sqrt(27);
    const guide = detailed && view.horizonGuide;
    if (guide) {
      g.save();
      g.strokeStyle = '#080d1d99';
      g.lineWidth = 3;
      g.setLineDash([3, 4]);
      g.beginPath();
      g.arc(p.x, p.y, horizonRadius, 0, TAU);
      g.stroke();
      g.strokeStyle = '#a8daf2b0';
      g.lineWidth = 1;
      g.stroke();
      g.setLineDash([]);
      const title = 'Horizonte de eventos · guia';
      const caption = 'Silhueta aparente maior que o horizonte';
      const y = p.y + radius * 1.67;
      g.textAlign = 'center';
      g.lineJoin = 'round';
      g.lineWidth = 3.5;
      g.strokeStyle = '#050a16e6';
      g.font = '12px system-ui';
      g.fillStyle = '#c3e8fa';
      g.strokeText(title, p.x, y);
      g.fillText(title, p.x, y);
      g.font = '10px system-ui';
      g.fillStyle = '#e1dacf';
      g.strokeText(caption, p.x, y + 19);
      g.fillText(caption, p.x, y + 19);
      g.restore();
    }
    const selected = view.selected === view.blackHole.id;
    if ((labels || selected) && !detailed && p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height) {
      // The inspector already carries the description. On small screens
      // place the name clear of the bright midplane and the Sun's callout.
      const compact = width < 760 || p.x + radius + 240 > width;
      const x = compact ? clamp(p.x - 42, 8, width - 100) : p.x + radius * 1.2 + 8;
      const y = compact ? p.y + radius * 1.3 + 24 : p.y - radius * 0.9;
      g.save();
      g.lineWidth = 3;
      g.lineJoin = 'round';
      g.strokeStyle = '#060a16df';
      g.font = '12px system-ui';
      g.fillStyle = '#ffd397';
      g.strokeText(view.blackHole.name, x, y);
      g.fillText(view.blackHole.name, x, y);
      if (!compact && !selected) {
        const hint = 'Centro galáctico · clique para inspecionar';
        g.font = '10px system-ui';
        g.fillStyle = '#c5ad93';
        g.strokeText(hint, x, y + 17);
        g.fillText(hint, x, y + 17);
      }
      g.restore();
    }
    return {
      id: view.blackHole.id,
      x: p.x,
      y: p.y,
      r: Math.max(12, radius * 1.3),
      depth: p.depth,
      shadow_radius: radius,
      event_horizon_radius: horizonRadius,
      guide,
      phase,
      scale_exaggerated: true,
    };
  }

  function drawCanvasDisk(view, g, p, radius, phase) {
    const flattening = clamp(Math.abs(Math.sin(view.camera.pitch)) * 0.72, 0.12, 0.72);
    const glow = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius * 3.4);
    glow.addColorStop(0, '#ffe6bc30');
    glow.addColorStop(0.35, '#edb7751c');
    glow.addColorStop(0.7, '#a87c7210');
    glow.addColorStop(1, '#a87c7200');
    g.globalAlpha = 1;
    g.fillStyle = glow;
    g.fillRect(p.x - radius * 3.4, p.y - radius * 3.4, radius * 6.8, radius * 6.8);
    // Differential motion in the emitting gas. Draw the far arcs before
    // the silhouette, then the foreground streams across its lower rim.
    const streams = (front) => {
      const random = randomSeed(672);
      g.save();
      g.translate(p.x, p.y);
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'butt';
      // A broad base of unresolved streams supports the finer emitting arcs.
      const path = (a, orbit, offset) => {
        const x = Math.cos(a) * orbit * radius;
        const sine = Math.sin(a);
        const lens =
          radius *
          (sine > 0 ? 0.37 : 1.13) *
          sine *
          Math.exp((-x * x) / (radius * radius * 1.58)) *
          (1 - flattening);
        return [x, radius * (sine * orbit * flattening + offset) + lens];
      };
      const start = front ? 0 : Math.PI;
      const steps = radius < 18 ? 16 : 64;
      for (let band = 0; band < 8; band++) {
        const r = 1.22 + band * 0.095;
        g.strokeStyle = band < 2 ? '#ffe0ae' : '#ff9044';
        g.globalAlpha = (0.09 + 0.15 * (1 - smooth(4, 18, radius))) * (1 - band / 8);
        g.lineWidth = Math.max(1, radius * 0.2);
        g.beginPath();
        for (let k = 0; k <= steps; k++) {
          const [x, y] = path(start + (k * Math.PI) / steps, r, 0);
          if (k) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
        g.stroke();
      }
      if (radius < 18) {
        g.restore();
        return;
      }
      g.lineCap = 'round';
      for (let i = 0; i < 132; i++) {
        const orbit = 1.16 + random() ** 1.45 * 1.55;
        const angle = random() * TAU + phase * (orbit < 1.52 ? 3 : orbit < 2 ? 2 : 1);
        const span = 0.19 + random() * 1.42;
        const t = 1 - (orbit - 1.16) / 1.55;
        const thickness = 0.025 * (random() - 0.5);
        const heat = (0.055 + 0.26 * t * t) * (0.62 + 0.38 * Math.cos(angle));
        g.lineWidth = Math.max(0.6, radius * (0.003 + 0.017 * random()));
        g.strokeStyle = orbit < 1.42 ? '#ffe7bc' : orbit < 1.93 ? '#ffae62' : '#e16b41';
        g.globalAlpha = heat;
        let pen = false;
        g.beginPath();
        for (let k = 0; k <= 20; k++) {
          const a = angle + (span * k) / 20;
          const sine = Math.sin(a);
          if (sine > 0 !== front) {
            pen = false;
            continue;
          }
          const [x, y] = path(a, orbit + thickness + 0.013 * Math.sin(6 * a + 3 * orbit), thickness);
          if (pen) g.lineTo(x, y);
          else g.moveTo(x, y);
          pen = true;
        }
        g.stroke();
      }
      g.restore();
    };
    g.save();
    g.translate(p.x, p.y);
    g.scale(1, flattening);
    const gas = g.createRadialGradient(0, 0, 0, 0, 0, radius * 2.9);
    gas.addColorStop(0, '#ffe6b800');
    gas.addColorStop(0.26, '#ffe6b870');
    gas.addColorStop(0.4, '#f8d5a66b');
    gas.addColorStop(0.58, '#ddb18b38');
    gas.addColorStop(0.8, '#b4877615');
    gas.addColorStop(1, '#b4877600');
    g.globalAlpha = view.reducedMotion ? 1 : 0.96 + 0.04 * Math.cos(phase);
    g.fillStyle = gas;
    g.fillRect(-radius * 2.9, -radius * 2.9, radius * 5.8, radius * 5.8);
    g.restore();
    g.globalAlpha = 1;
    streams(false);
    const silhouette = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius * 1.02);
    silhouette.addColorStop(0, '#010205');
    silhouette.addColorStop(0.96, '#010205');
    silhouette.addColorStop(1, '#01020500');
    g.fillStyle = silhouette;
    g.fillRect(p.x - radius * 1.02, p.y - radius * 1.02, radius * 2.04, radius * 2.04);
    // Continuous radial emission gives an antialiased ivory/gold photon ring.
    const ring = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius * 1.5);
    ring.addColorStop(0, '#ffd79a00');
    ring.addColorStop(0.64, '#ffd79a00');
    ring.addColorStop(0.675, '#fff4dce6');
    ring.addColorStop(0.7, '#ffe2b69e');
    ring.addColorStop(0.76, '#efb87830');
    ring.addColorStop(1, '#efb87800');
    g.fillStyle = ring;
    g.fillRect(p.x - radius * 1.5, p.y - radius * 1.5, radius * 3, radius * 3);
    streams(true);
  }

  function createGlowSprite() {
    const canvas =
      typeof OffscreenCanvas === 'function'
        ? new OffscreenCanvas(128, 128)
        : globalThis.window?.document?.createElement('canvas');
    if (!canvas) return null;
    canvas.width = canvas.height = 128;
    const context = canvas.getContext('2d');
    if (!context) return null;
    const haze = context.createRadialGradient(64, 64, 0, 64, 64, 64);
    haze.addColorStop(0, 'rgba(134,160,255,1)');
    haze.addColorStop(0.45, 'rgba(100,113,210,.466667)');
    haze.addColorStop(1, '#667bdd00');
    context.fillStyle = haze;
    context.fillRect(0, 0, 128, 128);

    return canvas;
  }
  function drawStellarGlow(view, g, width, height, days, alpha) {
    if (alpha <= 0) return;
    // Diffuse starlight follows the same density-wave phase as the model stars.
    // No occlusion or illumination changes are applied to planetary materials.
    const sprite = view.stellarGlowSprite();
    if (sprite) g.globalCompositeOperation = 'lighter';
    g.globalAlpha = alpha;
    for (let arm = 0; arm < SPIRAL_MODEL.arms; arm++) {
      for (let i = 0; i < 30; i++) {
        const radius = 1800 + i * 420;
        const angle =
          spiralPhase(radius) +
          (arm * TAU) / SPIRAL_MODEL.arms +
          wrap(((TAU * days) / SOLAR_TURN_DAYS) * SPIRAL_MODEL.pattern_rate);
        const p = view.project(
          [radius * Math.cos(angle), radius * Math.sin(angle), 0],
          width,
          height,
        );
        if (!p) continue;
        const size = clamp(p.scale * (700 + radius * 0.078), 1, 125);
        const fade = Math.sin((i / 30) * Math.PI);
        if (p.x + size < 0 || p.x - size > width || p.y + size < 0 || p.y - size > height) continue;
        if (sprite) {
          g.globalAlpha = alpha * fade * 0.225;
          g.drawImage(sprite, p.x - size, p.y - size, size * 2, size * 2);
          continue;
        }
        const haze = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, size);
        haze.addColorStop(0, `rgba(134,160,255,${0.225 * fade})`);
        haze.addColorStop(0.45, `rgba(100,113,210,${0.105 * fade})`);
        haze.addColorStop(1, '#667bdd00');
        g.fillStyle = haze;
        g.fillRect(p.x - size, p.y - size, size * 2, size * 2);
      }
    }
    if (sprite) g.globalCompositeOperation = 'source-over';
    g.globalAlpha = alpha;
    const center = view.project([0, 0, 0], width, height);
    if (center) {
      const size = clamp(center.scale * 3300, 1, 300);
      const core = g.createRadialGradient(center.x, center.y, 0, center.x, center.y, size);
      core.addColorStop(0, '#ffe9b78a');
      core.addColorStop(0.16, '#f9c98b50');
      core.addColorStop(0.45, '#cf9b8b24');
      core.addColorStop(1, '#bb8bc000');
      g.fillStyle = core;
      g.fillRect(center.x - size, center.y - size, size * 2, size * 2);
    }
    g.globalAlpha = 1;
  }

  // Deixe uma margem de um raio do marcador solar. No mapa distante, o Sol
  // cruza o eixo do foco a cada volta sem precisar trocar o nome de lado.
  function solarLabelAbove(sunY, height) {
    return sunY > 225 && sunY < height * 0.44 - 12;
  }

  function drawGalaxyLabels(
    context,
    { width, height, selected, distance, sun, blackHole, labels, visible, hits },
  ) {
    // Prefer resolved systems. Crowded neighbourhoods get short leaders and
    // a bounded set of labels, while every star keeps its original hit target.
    const mobile = width < 760;
    const markers = [];
    const reserved = [];
    const anchors = [];
    const top = mobile ? 152 : 172;
    const bottom = Math.max(top + 28, height - (mobile ? (selected ? 364 : 205) : 166));
    const left = mobile ? 8 : Math.min(286, width * 0.3);
    const right = width - (selected && !mobile ? Math.min(306, width * 0.27) : 10);
    const overview = distance >= 2500;
    const limit = clamp(
      Math.floor(((right - left) * (bottom - top)) / (overview ? 18000 : 28500)),
      2,
      mobile ? 5 : overview ? 24 : 12,
    );
    if (blackHole)
      reserved.push({
        x: blackHole.x - blackHole.r * 1.5,
        y: blackHole.y - blackHole.r,
        w: blackHole.r * 3,
        h: blackHole.r * 2,
      });
    if (sun && sun.y >= 90 && sun.y <= height - 180) {
      const above = solarLabelAbove(sun.y, height);
      reserved.push({ x: sun.x - 84, y: sun.y - (above ? 72 : 13), w: 168, h: 86 });
    }
    const clear = (box) =>
      box.x >= left &&
      box.x + box.w <= right &&
      box.y >= top &&
      box.y + box.h <= bottom &&
      !reserved.some(
        (b) =>
          box.x < b.x + b.w + 6 &&
          box.x + box.w + 6 > b.x &&
          box.y < b.y + b.h + 6 &&
          box.y + box.h + 6 > b.y,
      );
    const chosen = (s) => Number(s.star.id === selected);
    const showNames = labels && !(blackHole && distance < 100);
    // Reserve os nomes do sistema em foco antes dos marcadores de outras estrelas.
    // A e B têm a mesma posição arredondada no HYG. Separar os alvos
    // dos nomes mantém a posição física do catálogo intacta.
    const centauriFocused =
      showNames &&
      !overview &&
      visible.some(({ star }) => star.centauriComponent && star.id === selected);
    if (centauriFocused) {
      context.font = '12px system-ui';
      for (const { star, p } of visible) {
        if (!['A', 'B'].includes(star.centauriComponent)) continue;
        const label = star.centauriComponent + ' · ' + star.name;
        const w = (context.measureText(label)?.width ?? label.length * 7) + 18;
        const h = 24;
        const x = clamp(p.x - w - 18, left, right - w);
        // A distância entre linhas é exatamente a altura mais a margem.
        // Alinhe a origem ao pixel para evitar colisões por erro de arredondamento.
        const rowOrigin = Math.round(p.y);
        for (const offset of [-14, 16, -44, 46, -74, 76]) {
          const box = { x, y: rowOrigin + offset - h / 2, w, h };
          if (!clear(box)) continue;
          reserved.push(box);
          context.fillStyle = star.id === selected ? '#364460' : '#101b2df5';
          context.fillRect(x, box.y, w, h);
          context.fillStyle = '#ffdfad';
          context.fillText(label, x + 9, box.y + 16);
          hits.push({
            id: star.id,
            x: x + w / 2,
            y: box.y + h / 2,
            w,
            h,
            r: 10,
            priority: 2,
            depth: p.depth,
          });
          break;
        }
      }
    }
    const explorers = showNames
      ? visible
          .filter((s) => s.star.explorable)
          .sort(
            (a, b) =>
              chosen(b) - chosen(a) ||
              Number(b.star.id === 'sun') - Number(a.star.id === 'sun') ||
              a.p.depth - b.p.depth,
          )
      : [];
    const rows = overview ? [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5] : [0, -1, 1, -2, 2, -3, 3];
    context.font = '11px system-ui';
    for (const { star, p } of explorers) {
      if (markers.length >= limit) break;
      if (star.id === 'sun' && explorers.length > 1 && sun && sun.y >= 90 && sun.y <= height - 180)
        continue;
      if (star.id !== selected && (p.x < left || p.x > right || p.y < top || p.y > bottom)) continue;
      if (anchors.some((a) => Math.hypot(a.x - p.x, a.y - p.y) < (overview ? 33 : 52))) continue;
      const w = clamp(
        (context.measureText(star.name)?.width ?? star.name.length * 7) + 31,
        72,
        Math.min(170, right - left),
      );
      const h = 23;
      let box;
      for (const row of rows) {
        for (const side of [1, -1]) {
          const candidate = {
            x: Math.round(p.x + (side > 0 ? 15 : -w - 15)),
            y: Math.round(p.y - h / 2 + row * 29),
            w,
            h,
          };
          if (star.id === selected || !markers.length) {
            candidate.x = clamp(candidate.x, left, right - w);
            candidate.y = clamp(candidate.y, top, bottom - h);
          }
          if (clear(candidate)) {
            box = candidate;
            break;
          }
        }
        if (box) break;
      }
      if (!box) continue;
      reserved.push(box);
      anchors.push(p);
      markers.push({ ...box, id: star.id });
      context.strokeStyle = '#9de4ce';
      context.lineWidth = 1.25;
      context.beginPath();
      context.arc(p.x, p.y, 8, 0, TAU);
      context.stroke();
      context.strokeStyle = '#9de4ce88';
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(p.x, p.y);
      context.lineTo(clamp(p.x, box.x, box.x + w), box.y + h / 2);
      context.stroke();
      context.fillStyle = star.id === selected ? '#28394d' : '#0b1726f5';
      context.fillRect(box.x, box.y, w, h);
      context.strokeStyle = '#9de4ce70';
      context.strokeRect(box.x + 0.5, box.y + 0.5, w - 1, h - 1);
      context.fillStyle = '#b9f4df';
      context.fillText('◉ ' + star.name, box.x + 7, box.y + 16, w - 12);
      hits.push({
        id: star.id,
        x: box.x + w / 2,
        y: box.y + h / 2,
        w,
        h,
        r: 10,
        priority: 2,
        depth: p.depth,
      });
    }
    if (showNames) {
      context.font = '12px system-ui';
      const named = visible.filter(
        (s) =>
          !s.star.explorable &&
          !(centauriFocused && s.star.centauriComponent) &&
          (chosen(s) || (s.star.catalog && distance < 2500)),
      );
      named.sort(
        (a, b) => chosen(b) - chosen(a) || (a.star.magnitude || 0) - (b.star.magnitude || 0),
      );
      let count = 0;
      for (const { star, p } of named) {
        const box = { x: p.x + 10, y: p.y - 17, w: Math.max(48, star.name.length * 7), h: 17 };
        if (!clear(box)) continue;
        reserved.push(box);
        context.fillStyle = star.id === selected ? '#e2d8ff' : '#c8d4e5';
        context.fillText(star.name, box.x, box.y + 12);
        if (++count >= limit) break;
      }
    }

    return markers;
  }

  // These scripts are loaded in stages. Resolve them on demand so late assets
  // and optional services work in the offline launcher and isolated render tests.
  const getInterstellar = () => window.OrbitaInterstellar;
  const getLab = () => window.OrbitaLab;
  const getPlanetRenderer = () => window.OrbitaPlanetRenderer;
  const getStarCatalog = () => window.ORBITA_STAR_CATALOG;

  function makeCatalog(source) {
    const sun = source?.sun_galactocentric_pc || [-8200, 0, 17];
    const hosts = new Map((source?.planetary_systems || []).map((s) => [s.star_id, s]));
    const multiples = new Map(
      (source?.multiple_systems ?? []).map((system) => [system.star_id, system]),
    );
    const centauri = new Map(
      Object.entries(source?.alpha_centauri?.components ?? {}).map(([letter, star]) => [
        star.id,
        letter,
      ]),
    );
    return [
      {
        id: 'sun',
        name: 'Sol',
        kind: 'star',
        catalog: true,
        explorable: true,
        spectral_class: 'G',
        color: colors.G,
        magnitude: -26.74,
        distance_pc: 0,
        position: [...sun],
      },
      ...(source?.stars || []).map((s) => {
        const multiple = multiples.get(s.id);
        const component = centauri.get(s.id);
        const host = hosts.get(s.id);
        const color = stellarColor(
          s.spectral_class,
          host?.luminosity_solar,
          host?.stellar_radius_solar,
          colors.A,
        );
        return {
          ...s,
          ...(multiple && {
            multiplicity: multiple.components.C ? 'triple' : 'binary',
            explorable: true,
            aliases: [
              ...(s.aliases ?? []),
              multiple.name,
              ...Object.values(multiple.components).map((component) => component.name),
            ],
          }),
          ...(component && {
            multiplicity: 'triple',
            centauriComponent: component,
            aliases: [
              ...(s.aliases || []),
              ...['Alfa Centauri', 'Alpha Centauri', 'Alfa Centauro', 'Alpha Centauro', 'α Cen'].map(
                (name) => name + ' ' + component,
              ),
            ],
          }),
          catalog_distance_pc: s.distance_pc,
          distance_pc: Math.hypot(...s.equatorial_pc),
          kind: 'star',
          catalog: true,
          color,
          position: toGalactic(s.equatorial_pc).map((v, k) => v + sun[k]),
        };
      }),
    ];
  }

  // The quad is local to Sagittarius A*. All lengths below are in apparent
  // silhouette radii. The screen center and radius come from the picking code.
  const vertexSource = `
attribute vec2 aCorner;
uniform vec4 uFrame;
varying vec2 vPlane;
void main() {
  vPlane = aCorner * 3.4;
  gl_Position = vec4(uFrame.xy + uFrame.zw * vPlane, 0., 1.);
}
`;

  const fragmentSource = `
precision highp float;
varying vec2 vPlane;
uniform sampler2D uNoise;
uniform vec4 uFlow; // opening, rotation, orbital phase, pixel footprint

// Sample circular orbits in Cartesian coordinates so the turbulence also
// joins across the back of the disk. Integer speeds close the loop in time.
vec2 orbit(vec2 axis, float turn) {
  return mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * axis;
}
vec3 gas(vec2 axis, float r, float speed) {
  vec2 flow = orbit(axis, uFlow.y - uFlow.z * speed + 2.9 * log(max(r, .2)));
  vec2 strip = vec2(r * 14., r * 3.) + flow * vec2(1.98, 11.2);
  vec3 cells = texture2D(uNoise, strip / 256.).rgb - .5;
  vec2 folds = strip * vec2(4.7, 1.8) + cells.xy * 2.4;
  vec3 braids = texture2D(uNoise, folds / 256.).rgb - .5;
  vec3 sparks = texture2D(uNoise, (folds * 2.8 + braids.yz * 3.2) / 256.).rgb - .5;
  vec3 billow = texture2D(uNoise, (axis * r + flow * 4. + cells.xy * .38) / 256.).rgb - .5;
  return cells * .72 + braids * .64 + sparks * .58 + billow * .69;
}

void main() {
  vec2 p = vPlane;
  float impact = max(.0001, length(p));
  float pixel = uFlow.w;
  float opening = uFlow.x;
  vec2 plane = vec2(p.x, p.y / opening);
  float span = max(.0001, length(plane));
  vec2 axis = plane / span;
  float tilt = sqrt(max(0., 1. - opening * opening));
  float behind = axis.y * tilt;

  // Approximate bending for a thin emitting sheet, not a geodesic solver.
  // Invert b² = r² sin²(angle) + Rs r (1 + behind)² for positive r.
  // This lifts the far side above the silhouette and keeps the foreground
  // in front even as the camera crosses the plane of the disk.
  float offset = .385 * (1. + behind) * (1. + behind);
  float transverse = 2. * impact * impact / span;
  float r = 2. * impact * impact / max(.0001, offset + length(vec2(offset, transverse)));
  float rim = impact - 1.;
  float outside = smoothstep(-pixel, pixel, rim);
  float visible = mix(1., outside, smoothstep(-.28, .0, behind));
  float beaming = 1. - .44 * axis.x * tilt;
  vec3 turbulence = mix(gas(axis, r, 3.), gas(axis, r, 1.), smoothstep(1.19, 2.55, r));
  float stream = r + .063 * turbulence.g;
  float inner = smoothstep(.83, 1.28, stream);
  float outer = 1. - smoothstep(2.04, 3.38, stream);
  float threads = .5 + .5 * sin(stream * 119. + turbulence.r * 3.);
  float resolved = 1. - smoothstep(.008, .042, pixel * span / impact);
  float heat = max(.08, 1. + turbulence.r * 1.56 + turbulence.b * .87 +
                   (threads - .5) * .60 * resolved);
  float energy = 2.14 * inner * outer * exp(-1.47 * max(0., r - 1.23)) *
                 visible * beaming * beaming;
  vec3 spectrum = mix(vec3(1., .56, .24), vec3(1., .17, .045), smoothstep(1.16, 2.55, r));
  spectrum += vec3(.04, .18, .23) * smoothstep(.95, 1.48, beaming);
  vec3 light = spectrum * energy * (.21 + heat);

  // A fainter secondary image hugs the ring. Integrate its narrow lines
  // over the pixel width before adding the wider, low-energy scatter.
  float width = max(.0055, .61 * pixel);
  float line = exp(-abs(rim) / width) * min(1., .011 / width);
  float arc = abs(rim - .066 - .036 * behind);
  float echo = exp(-arc * 39.) * (.92 + .93 * turbulence.z);
  vec3 ring = vec3(1., .73, .43) * (4.9 * line + .36 * exp(-abs(rim) * 24.));
  ring += vec3(1., .41, .13) * (echo + .52 * exp(-abs(rim) * 4.)) * outside;
  light += ring * (1. - .30 * p.x / impact * tilt);
  float haze = exp(-1.10 * abs(span - 1.24)) * smoothstep(.48, 1.38, span);
  float scatter = .27 * haze * visible + .21 * exp(-1.65 * abs(rim)) * outside;
  light += vec3(1., .49, .23) * scatter * beaming;
  float fade = 1. - smoothstep(3., 3.4, impact);
  light = (1. - exp(-light)) * fade;
  light += vec3(.002, .003, .009) * (1. - outside) * (1. - light);
  float alpha = max(1. - outside, max(light.r, max(light.g, light.b)));
  gl_FragColor = vec4(light, alpha);
}
`;

  function createAccretionPass(gl, createProgram) {
    // Unit zero already holds the galaxy's seamless noise texture.
    const program = createProgram(vertexSource, fragmentSource);
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'aCorner');
    const frame = gl.getUniformLocation(program, 'uFrame');
    const flow = gl.getUniformLocation(program, 'uFlow');
    return function drawAccretion(point, radius, width, height, camera, phase) {
      // Exaggerate low inclinations to separate the lensed arcs in the atlas.
      const opening = 0.115 + 0.885 * Math.abs(Math.sin(camera.pitch)) ** 3.6;
      const pixel = width / (gl.drawingBufferWidth * radius);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.enableVertexAttribArray(corner);
      gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
      gl.uniform4f(
        frame,
        (2 * point.x) / width - 1,
        1 - (2 * point.y) / height,
        (2 * radius) / width,
        (2 * radius) / height,
      );
      gl.uniform4f(flow, opening, camera.yaw + camera.frameRotation, phase, pixel);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disableVertexAttribArray(corner);
    };
  }

  function diskShell() {
    const vertices = [];
    const step = TAU / 24;
    const point = (i, j) => {
      const a = i * step;
      const b = j * step;
      const r = Math.cos(b);
      return [r * Math.cos(a), r * Math.sin(a), Math.sin(b)];
    };
    for (let i = 0; i < 24; i++)
      for (let j = -6; j < 6; j++) {
        const a = point(i, j);
        const b = point(i + 1, j);
        const c = point(i, j + 1);
        const d = point(i + 1, j + 1);
        vertices.push(...a, ...b, ...c, ...c, ...b, ...d);
      }
    return new Float32Array(vertices);
  }
  const diskAxes = 'vec3(17.,17.,5.6)';
  const diskVertex = `
attribute vec3 aShell;
uniform vec4 uBasis, uScreen;
uniform vec3 uEye;
varying vec3 vRay;
void main() {
  vRay = aShell * ${diskAxes} * 1.03 - uEye;
  float y = dot(vRay.xy, uBasis.yx);
  float depth = -uBasis.z * y - uBasis.w * vRay.z;
  vec2 view = vec2(dot(vRay.xy, vec2(uBasis.x, -uBasis.y)), uBasis.z * vRay.z - uBasis.w * y);
  gl_Position = vec4(uScreen.xy * depth + view * uScreen.zw, 0., depth);
}
`;
  const diskFragment = `
precision highp float;
varying vec3 vRay;
uniform sampler2D uNoise;
uniform vec3 uEye;
uniform vec2 uSpiral;
uniform float uOpacity, uPixelAngle;

// For an ellipsoidal Gaussian the peak on a ray is its closest point
// in scaled space. This also works exactly in the plane of the galaxy.
vec3 peak(vec3 axes) {
  vec3 d = vRay / axes;
  return uEye + vRay * max(0., -dot(uEye / axes, d) / dot(d, d));
}
float density(vec3 p) {
  return exp(-dot(p, p));
}
vec3 noise(vec2 p) {
  return texture2D(uNoise, p).rgb - .5;
}
// Smooth the largest cells before warping the finer bands of gas.
vec3 smoothNoise(vec2 p) {
  vec2 q = p * 256. - .5;
  return noise((floor(q) + smoothstep(0., 1., fract(q)) + .5) / 256.);
}
vec3 clouds(vec2 p) {
  mat2 spin = mat2(1.74, 1.23, -1.23, 1.74);
  vec3 broad = smoothNoise(p);
  p = spin * (p + broad.xy * .0025);
  vec3 eddy = smoothNoise(p);
  p = spin * (p + eddy.yz * .0021);
  vec3 wisps = noise(p);
  p = spin * (p + wisps.xz * .0019);
  return broad * .33 + eddy * .31 + wisps * .26 + noise(p) * .23 + noise(spin * p) * .17;
}
// Small associations are unresolved light, never extra catalog entries.
// Their centers stay inside cells in the rotating density-wave frame.
// Fade the wings before a cell boundary and average the pinpoints at distance.
vec3 nurseries(vec2 position, vec3 turbulence, float pixel) {
  vec2 cell = position / .72;
  vec3 seed = texture2D(uNoise, (floor(cell) + .5) / 256., -8.).rgb;
  vec2 offset = fract(cell) - (.32 + .36 * seed.xy);
  float radius = length(offset);
  vec2 drift = offset + turbulence.xy * .17;
  float shape = length(drift) * (1.55 - .79 * seed.x + .42 * turbulence.z);
  float width = .024 + .033 * seed.y;
  float area = width * width + pixel * pixel;
  float point = exp(-dot(offset, offset) / area) * width * width / area;
  float envelope = 1. - smoothstep(.14, .32, radius);
  float cloud = exp(-24. * shape * shape);
  float shell = 1. - smoothstep(.014, .079, abs(shape - .17));
  float line = smoothstep(.65, .88, seed.z);
  vec3 gas = mix(vec3(.14, .57, 1.), vec3(1., .095, .21), line);
  float clumps = max(.06, .73 + turbulence.z * 1.35 + turbulence.x * .8);
  vec3 group = gas * (cloud * clumps + shell * .21) + vec3(.85, .96, 1.) * point * 2.9;
  return group * envelope * smoothstep(.15, .63, seed.z);
}
void main() {
  vec3 envelope = peak(${diskAxes}) / ${diskAxes};
  float extent = dot(envelope, envelope);
  float edge = 1. - smoothstep(.035, .17, abs(uEye.z) / max(length(uEye), .001));
  vec3 disk = peak(vec3(10., 10., .52));
  float r = max(.1, length(disk.xy));
  float fade = 1. - smoothstep(9.8, 15.4, r);
  float height = disk.z / .52;
  float plane = fade * exp(-height * height);
  float halo = density(peak(vec3(9.8, 9.8, 1.1)) / vec3(9.8, 9.8, 1.1));
  // Shear turbulent gas along the flow. Give it vertical structure
  // for grazing lines of sight, without a seam at the polar meridian.
  float turn = log(r / 8.2) * 1.97;
  vec2 stream = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * disk.xy;
  vec3 drift = smoothNoise(disk.xy / 840.);
  vec3 spurs = smoothNoise(stream / 530.);
  vec3 grain = noise(disk.xy / 15.) + noise(disk.xy / 6.7) * .65;
  vec3 gas = clouds((stream + drift.xy * .62 + grain.xy * .058) / 280.);
  vec2 patch = disk.xy + .24 * gas.xy;
  vec3 knots = noise(patch / 52.) * .72 + noise(patch / 21.) * .51;
  // At grazing angles many arms overlap. Sample a nearer cross-section
  // of the disk for the vertical structure, avoiding foreshortened streaks.
  float lane = 0.;
  if (edge > 0.) {
    float distance = length(uEye.xy);
    vec2 radial = uEye.xy / max(distance, .001);
    vec2 tangent = vec2(-radial.y, radial.x);
    float depth = max(distance - 6.5, distance * .55);
    vec3 ray = normalize(vRay);
    vec3 front = uEye + ray * (depth / max(.25, -dot(ray.xy, radial)));
    float arc = atan(uEye.y, uEye.x) / 6.2831853;
    vec2 section = vec2(arc + dot(tangent, front.xy) / 59., front.z / 22.);
    vec3 filaments = noise(section) * .52 + noise(section * 2.) * .37 + noise(section * 5.) * .26;
    gas = mix(gas, filaments, edge);
    grain = mix(grain, noise(section * 8.), edge);
    knots = mix(knots, noise(section * 3.), edge);
    drift *= 1. - edge;
    lane = front.z * 4.7 + filaments.z * .78;
  }
  float phase = atan(disk.y, disk.x + .00001) + log(r / 2.2) * uSpiral.y;
  float wave = phase * uSpiral.x + drift.x * 1.65 + gas.x * 3.16 + knots.z * .64;
  float arms = mix(pow(.5 + .5 * cos(wave), 2.), .26, edge);
  float ridge = pow(.5 + .5 * cos(wave - .40 + gas.z * 3.5 + spurs.y * 3.4), 7.);
  float braid = pow(.5 + .5 * cos(wave - 1.07 + 1.66 * spurs.y + 2.1 * gas.z), 11.);
  float lanes = pow(.5 + .5 * cos(wave + .86 + gas.y * 3.1 + spurs.z * 1.35), 6.);
  float structure =
      max(.08, 1. + 3.4 * gas.y + 1.6 * gas.z + knots.r * 1.5 + grain.g * 1.2 + drift.b * 1.35);
  float stars = smoothstep(.13, .54, grain.b + knots.r * .39 + gas.y * .38);
  float population = smoothstep(1.5, 3.8, r) * plane;

  // The central bar and bulge are thicker than the young spiral arms.
  vec3 bar = peak(vec3(4.9, 1.42, 1.18)) / vec3(4.9, 1.42, 1.18);
  float core = length(peak(vec3(1., 1., .79)) / vec3(1., 1., .79));
  vec3 light = vec3(1., .52, .205) * (1.14 * density(bar) + .84 * exp(-core * .46));
  light += vec3(1., .91, .70) * 2.75 * exp(-core * 1.05);
  light += vec3(.48, .48, 1.) * halo * (.17 + .23 * edge);
  light *= 1. + plane * (gas.x * .7 + stars * .68 + grain.y * .4 + knots.x * .23);
  vec3 young = mix(vec3(.18, .44, 1.), vec3(.64, .96, 1.), smoothstep(-.05, .38, gas.y));
  float emission = mix((.55 * arms + .48 * ridge) * (1. + spurs.x * 1.18) + .052, .66, edge);
  light += young * emission * structure * population;
  light += vec3(.32, .27, .89) * (1. - edge) * braid * (.23 + structure * .21) * population;
  light += vec3(.68, .85, 1.) * stars * (.18 + .91 * arms) * population;
  light +=
      vec3(1., .085, .31) * smoothstep(.16, .41, gas.z + knots.g * .46) * arms * population * 1.85;
  float pixel = .5 * length(disk - uEye) * uPixelAngle / .72;
  float banks = (.12 * arms + .77 * ridge + .38 * braid) * (1. - edge);
  light += nurseries(disk.xy, gas + .58 * knots, pixel) * banks * population * 2.24;

  // A thin, irregular lane of foreground dust crosses the bulge in profile.
  float dust = mix(lanes * population, exp(-lane * lane) * fade, edge);
  dust *= smoothstep(-.41, .21, gas.z + knots.y * .4 + grain.g * .2) + edge * .46;
  light *= exp(-vec3(1.65, 2.31, 2.85) * dust);
  light += vec3(.09, .041, .036) * dust;
  light = (1. - exp(-light)) * uOpacity * (1. - smoothstep(.57, 1., extent));
  gl_FragColor = vec4(light, max(light.r, max(light.g, light.b)));
}
`;

  const pointVertex = `
attribute vec3 aPoint;
attribute vec4 aColor;
uniform vec2 uSize;
uniform float uDpr;
varying vec4 vColor;
varying float vRadius;
varying float vSize, vGlow;
void main() {
  gl_Position = vec4(aPoint.x / uSize.x * 2.0 - 1.0, 1.0 - aPoint.y / uSize.y * 2.0, 0.0, 1.0);
  vRadius = aPoint.z * uDpr;
  // Only the brightest few points need a larger area for optical scatter.
  vGlow = smoothstep(1.17, 1.33, aPoint.z);
  vSize = ceil(vRadius * (6.0 + 10.0 * vGlow) + 2.0);
  gl_PointSize = vSize;
  vColor = aColor;
}
`;
  const pointFragment = `
precision mediump float;
varying vec4 vColor;
varying float vRadius;
varying float vSize, vGlow;
void main() {
  float distance = length((gl_PointCoord - .5) * vSize);
  float d = distance / max(vRadius, .62);
  float core = exp(-1.8 * d * d), halo = .17 * exp(-.39 * d * d) * smoothstep(.6, 1.4, vRadius);
  halo += vGlow * (.19 * exp(-.085 * d * d) + .32 * exp(-.62 * d * d));
  float alpha = vColor.a * min(1., core + halo);
  gl_FragColor = vec4(mix(vColor.rgb, vec3(1.), .53 * core) * alpha, alpha);
}
`;

  // A single transparent point-cloud pass replaces thousands of Canvas paths.
  // Positions and hit testing use the same projection as the GPU.
  class GalacticStarLayer {
    constructor() {
      /** @type {number} */
      this.backgroundWidth;
      this.available = false;
      this.data = new Float32Array(6500 * 7);
      if (typeof WebGLRenderingContext === 'undefined' || !window.document) return;
      this.canvas = window.document.createElement('canvas');
      this.canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        this.available = false;
      });
      this.canvas.addEventListener('webglcontextrestored', () => this.initialize());
      this.initialize();
    }
    initialize() {
      this.available = false;
      this.error = null;
      try {
        const gl = this.canvas.getContext('webgl', {
          alpha: true,
          premultipliedAlpha: true,
          antialias: false,
          depth: false,
          stencil: false,
          preserveDrawingBuffer: false,
        });
        if (!gl) return;
        this.gl = gl;
        const createProgram = (vertex, fragment) => {
          const program = gl.createProgram();
          try {
            for (const [type, source] of [
              [gl.VERTEX_SHADER, vertex],
              [gl.FRAGMENT_SHADER, fragment],
            ]) {
              const shader = gl.createShader(type);
              gl.shaderSource(shader, source);
              gl.compileShader(shader);
              if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
                const log = gl.getShaderInfoLog(shader);
                gl.deleteShader(shader);
                throw new Error(log);
              }
              gl.attachShader(program, shader);
              gl.deleteShader(shader);
            }
            gl.linkProgram(program);
            if (!gl.getProgramParameter(program, gl.LINK_STATUS))
              throw new Error(gl.getProgramInfoLog(program));
            return program;
          } catch (error) {
            gl.deleteProgram(program);
            throw error;
          }
        };
        this.program = createProgram(pointVertex, pointFragment);
        this.buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
        gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
        this.point = gl.getAttribLocation(this.program, 'aPoint');
        this.color = gl.getAttribLocation(this.program, 'aColor');
        this.size = gl.getUniformLocation(this.program, 'uSize');
        this.dpr = gl.getUniformLocation(this.program, 'uDpr');
        this.initializeDisk(createProgram(diskVertex, diskFragment));
        // A driver may reject this optional effect without affecting the atlas.
        // The Canvas symbol still supplies the same selection and horizon guide.
        this.accretionError = null;
        try {
          this.drawAccretion = createAccretionPass(gl, createProgram);
        } catch (error) {
          this.drawAccretion = null;
          this.accretionError = error.message;
        }
        this.available = true;
      } catch (error) {
        this.error = error.message;
        this.available = false;
      }
    }
    initializeDisk(program) {
      const gl = this.gl;
      const shell = gl.createBuffer();
      const vertices = diskShell();
      gl.bindBuffer(gl.ARRAY_BUFFER, shell);
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
      const noise = new Uint8Array(256 * 256 * 3);
      const random = randomSeed(2841);
      for (let i = 0; i < noise.length; i++) noise[i] = random() * 256;
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 256, 256, 0, gl.RGB, gl.UNSIGNED_BYTE, noise);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      const uniforms =
        /** @type {Record<'uBasis'|'uScreen'|'uEye'|'uSpiral'|'uOpacity'|'uPixelAngle',WebGLUniformLocation>} */ (
          Object.fromEntries(
            ['uBasis', 'uScreen', 'uEye', 'uSpiral', 'uOpacity', 'uPixelAngle'].map((k) => [
              k,
              gl.getUniformLocation(program, k),
            ]),
          )
        );
      this.disk = {
        program,
        shell,
        count: vertices.length / 3,
        attribute: gl.getAttribLocation(program, 'aShell'),
        ...uniforms,
      };
    }
    drawDisk(width, height, c, days, alpha, selected) {
      const gl = this.gl;
      const d = this.disk;
      const yaw = c.yaw + c.frameRotation;
      const pattern = wrap(((TAU * days) / SOLAR_TURN_DAYS) * SPIRAL_MODEL.pattern_rate);
      const angle = yaw + pattern;
      const cp = Math.cos(c.pitch);
      const sp = Math.sin(c.pitch);
      const [x, y, z] = rotate(c.center, -pattern);
      const radius = c.distance * cp;
      const opacity = alpha * smooth(1500, 6500, c.distance);
      if (!opacity) return;
      const focal = Math.min(width, height) * 1.16;
      gl.useProgram(d.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, d.shell);
      gl.enableVertexAttribArray(d.attribute);
      gl.vertexAttribPointer(d.attribute, 3, gl.FLOAT, false, 0, 0);
      gl.uniform4f(d.uBasis, Math.cos(angle), Math.sin(angle), cp, sp);
      gl.uniform3f(
        d.uEye,
        (x + radius * Math.sin(angle)) / 1000,
        (y + radius * Math.cos(angle)) / 1000,
        (z + c.distance * sp) / 1000,
      );
      gl.uniform4f(
        d.uScreen,
        width < 760 ? 0.06 : 0.16,
        width < 760 && selected === CENTRAL_BLACK_HOLE.id ? 0.32 : 0.12,
        (2 * focal) / width,
        (2 * focal) / height,
      );
      gl.uniform2f(
        d.uSpiral,
        SPIRAL_MODEL.arms,
        1 / Math.tan(degreesToRadians(SPIRAL_MODEL.pitch_degrees)),
      );
      gl.uniform1f(d.uOpacity, opacity);
      gl.uniform1f(d.uPixelAngle, width / (focal * gl.drawingBufferWidth));
      gl.disable(gl.BLEND);
      gl.enable(gl.CULL_FACE);
      gl.drawArrays(gl.TRIANGLES, 0, d.count);
      gl.disable(gl.CULL_FACE);
      gl.disableVertexAttribArray(d.attribute);
    }
    attach(target) {
      if (!this.available || !target?.parentNode) return false;
      if (!this.direct) {
        this.canvas.className = 'galaxy-star-layer';
        this.canvas.setAttribute('aria-hidden', 'true');
        target.parentNode.insertBefore(this.canvas, target);
        this.direct = true;
      }
      return true;
    }
    draw(context, width, height, visible, selected, alpha, camera, days) {
      if (!this.available || this.gl.isContextLost()) return false;
      const gl = this.gl;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(width * dpr);
      const h = Math.round(height * dpr);
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      // Resolve fewer bright points per pixel when the entire disk is
      // compressed into a narrow band or fits in a small viewport.
      const tilt = camera ? Math.abs(Math.sin(camera.pitch) + camera.center[2] / camera.distance) : 1;
      const resolution = camera ? (Math.min(width, height) * 42000) / camera.distance : 800;
      const exposure = alpha * (0.27 + 0.73 * smooth(200, 1150, resolution));
      const diskExposure = exposure * (0.07 + 0.93 * smooth(0, 0.46, tilt));
      const bulgeExposure = exposure * (0.1 + 0.39 * smooth(0.02, 0.32, tilt));
      let offset = 0;
      for (const { star, p } of visible) {
        if (star.catalog || star.id === selected) continue;
        const rgb = parseInt(star.color.slice(1), 16);
        const power = star.brightness ** 4;
        this.data[offset++] = p.x;
        this.data[offset++] = p.y;
        this.data[offset++] = 0.38 + power * 0.95;
        this.data[offset++] = (rgb >> 16) / 255;
        this.data[offset++] = ((rgb >> 8) & 255) / 255;
        this.data[offset++] = (rgb & 255) / 255;
        this.data[offset++] =
          (star.orbit.population === 'bulge' ? bulgeExposure : diskExposure) * (0.38 + 0.62 * power);
      }
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (alpha > 0 && camera) this.drawDisk(width, height, camera, days, alpha, selected);
      gl.useProgram(this.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data.subarray(0, offset));
      gl.enableVertexAttribArray(this.point);
      gl.vertexAttribPointer(this.point, 3, gl.FLOAT, false, 28, 0);
      gl.enableVertexAttribArray(this.color);
      gl.vertexAttribPointer(this.color, 4, gl.FLOAT, false, 28, 12);
      gl.uniform2f(this.size, width, height);
      gl.uniform1f(this.dpr, dpr);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      gl.drawArrays(gl.POINTS, 0, offset / 7);
      if (!this.direct) {
        context.globalAlpha = 1;
        context.drawImage(this.canvas, 0, 0, width, height);
      }
      return true;
    }
  }

  // O catálogo e a criação do cenário usam as mesmas estimativas quando falta uma medida.
  function exoplanetProperties(planet, isGiant) {
    const massEarth = planet.mass_earth ?? planet.radius_earth ** 3;
    const radiusEarth = planet.radius_earth ?? (massEarth > 30 ? 11.209 : Math.cbrt(massEarth));
    const body = {
      name: planet.name,
      kind: 'planet',
      mass: massEarth * EARTH_MASS_IN_SOLAR_MASSES,
      radius: radiusEarth * EARTH_RADIUS_KM,
      exoplanet_class: massEarth > 30 ? 'gas' : 'rock',
    };
    // Densidade em kg/m³, relativa à densidade média da Terra.
    if (isGiant?.(body) || (body.radius >= 15000 && (5514 * massEarth) / radiusEarth ** 3 < 3000))
      body.exoplanet_class = 'gas';
    return body;
  }

  // Condições iniciais em coordenadas de Jacobi. A integração usa a gravidade mútua.
  // O período observado fixa o semieixo sem arredondá-lo a milhares de UA.
  function centauriOrbit(system, inner, hostMass = 0) {
    const { A, B, C } = system.components;
    const elements = inner ? system.inner_ab : system.outer_ab_c;
    const primaryMass = inner ? hostMass || A.mass_solar : A.mass_solar + B.mass_solar;
    const companionMass = inner ? B.mass_solar : C.mass_solar;
    const totalMass = primaryMass + companionMass;
    const periodYears = elements.period_years;
    const meanMotion = (2 * Math.PI) / (periodYears * DAYS_PER_JULIAN_YEAR);
    const axisAu = Math.cbrt((G * totalMass) / meanMotion ** 2);
    const eccentricity = elements.eccentricity;
    const minorAu = axisAu * Math.sqrt(1 - eccentricity ** 2);
    const fraction = companionMass / totalMass;
    const initialCycles = (system.epoch_year - elements.periastron_year) / periodYears;

    function stateAt(elapsedYears) {
      const mean = 2 * Math.PI * ((initialCycles + elapsedYears / periodYears) % 1);
      // Para órbitas muito excêntricas, iniciar longe da derivada quase nula no periastro.
      let anomaly = eccentricity < 0.8 ? mean : Math.sign(mean) * Math.PI;
      for (let i = 0; i < 40; i++) {
        const delta =
          (anomaly - eccentricity * Math.sin(anomaly) - mean) /
          (1 - eccentricity * Math.cos(anomaly));
        anomaly -= delta;
        if (Math.abs(delta) < 1e-13) break;
      }
      const cos = Math.cos(anomaly);
      const sin = Math.sin(anomaly);
      const rate = meanMotion / (1 - eccentricity * cos);
      const x = axisAu * (cos - eccentricity);
      const y = minorAu * sin;
      function body(factor) {
        return {
          position: [factor * x, factor * y, 0],
          velocity: [-factor * axisAu * sin * rate, factor * minorAu * cos * rate, 0],
        };
      }
      return {
        primary: body(-fraction),
        companion: body(1 - fraction),
        distanceAu: Math.hypot(x, y),
      };
    }
    return { axisAu, minorAu, eccentricity, fraction, periodYears, stateAt };
  }

  function orient([x, y], elements) {
    const argument = degreesToRadians(elements.argument_deg);
    const node = degreesToRadians(elements.node_deg);
    const inclination = degreesToRadians(elements.inclination_deg);
    const along = x * Math.cos(argument) - y * Math.sin(argument);
    const across = x * Math.sin(argument) + y * Math.cos(argument);
    return [
      along * Math.cos(node) - across * Math.sin(node) * Math.cos(inclination),
      along * Math.sin(node) + across * Math.cos(node) * Math.cos(inclination),
      across * Math.sin(inclination),
    ];
  }

  // Um registro do mapa pode representar o grupo inteiro. Alfa Centauri conserva
  // as três entradas históricas e o cenário planetário no baricentro de C.
  function multipleBodies(system, year, localBodies = undefined, catalog = undefined) {
    const elapsed = year - system.epoch_year;
    // Em um par com planetas, a órbita de B é relativa ao baricentro de A e seus planetas.
    const localMass =
      system.planet_host === 'A' ? localBodies.reduce((sum, body) => sum + body.mass, 0) : 0;
    const inner = centauriOrbit(system, true, localMass).stateAt(elapsed);

    function member(component, orbit, id) {
      const entry = component.name ? component : catalog.find((star) => star.id === component.id);
      return {
        id,
        name: entry.name,
        kind: 'star',
        mass: component.mass_solar,
        radius: component.radius_solar * SOLAR_RADIUS_KM,
        luminosity_solar: component.luminosity_solar,
        color: entry.color,
        ...(id === 'sun' ? {} : { binary_companion: true }),
        position: orient(orbit.position, system.inner_ab),
        velocity: orient(orbit.velocity, system.inner_ab),
      };
    }
    const pair = [
      member(system.components.A, inner.primary, 'sun'),
      member(system.components.B, inner.companion, 'stellar-companion-1'),
    ];
    if (system.planet_host === 'A') {
      // O plano planetário é ilustrativo e coplanar com o par. Rotacionar também
      // a velocidade preserva o semieixo e a excentricidade do catálogo.
      const [primary, companion] = pair;
      const neighborhood = localBodies.map((body) => {
        const member = body.id === 'sun' ? primary : { ...body };
        for (const key of ['position', 'velocity']) {
          const origin = inner.primary[key];
          member[key] = orient(
            body[key].map((value, k) => value + origin[k]),
            system.inner_ab,
          );
        }
        return member;
      });
      return [...neighborhood, companion];
    }
    if (!system.components.C) return pair;
    const outer = centauriOrbit(system, false).stateAt(elapsed);
    const [host, ...planets] = localBodies ?? [
      member(system.components.C, { position: [0, 0], velocity: [0, 0] }, 'stellar-companion-2'),
    ];
    const tertiary = {
      ...host,
      ...(system.planet_host === 'C' && { color: system.components.C.color }),
      id: 'stellar-companion-2',
      binary_companion: true,
    };
    const neighborhood = [tertiary, ...planets];
    const bodies = [...pair, ...neighborhood];
    const total = bodies.reduce((sum, body) => sum + body.mass, 0);
    for (const key of ['position', 'velocity']) {
      const offset = orient(
        outer.companion[key].map((value, k) => value - outer.primary[key][k]),
        system.outer_ab_c,
      );
      for (const body of neighborhood) body[key] = body[key].map((value, k) => value + offset[k]);
      const center = offset.map(
        (_, k) => bodies.reduce((sum, body) => sum + body.mass * body[key][k], 0) / total,
      );
      for (const body of bodies) body[key] = body[key].map((value, k) => value - center[k]);
    }
    return bodies;
  }

  /* Build editable local scenarios from the documented exoplanet sample. */
  const exoplanets = {
    stellarInfo(body) {
      const entry = getStarCatalog().stars.find((s) => s.name === body.name);
      const spectral =
        entry?.spectral_type ||
        entry?.spectral_class ||
        (body.name === 'Sol' ? 'G2V' : 'Não catalogada');
      const size = body.radius / SOLAR_RADIUS_KM;
      const family =
        entry?.id === 'aavso-v1400-centauri'
          ? 'Pré-sequência principal'
          : size > 10
            ? 'Gigante'
            : size > 2
              ? 'Subgigante'
              : spectral.startsWith('M')
                ? 'Anã vermelha'
                : 'Sequência principal';
      const color = stellarColor(
        entry?.spectral_class || spectral[0],
        body.luminosity_solar,
        size,
        body.color,
      );
      return {
        spectral,
        label: spectral === 'Não catalogada' ? spectral : family + ' · ' + spectral,
        color,
      };
    },
    get(id) {
      const source = getStarCatalog();
      if (this.systemSource !== source) {
        this.systemSource = source;
        this.systemIndex = new Map((source.planetary_systems || []).map((s) => [s.star_id, s]));
        for (const system of source.multiple_systems ?? []) {
          const host = this.systemIndex.get(system.star_id);
          this.systemIndex.set(system.star_id, { planets: [], ...host, ...system });
        }
      }
      return this.systemIndex.get(id);
    },
    create(id, epoch) {
      const system = this.get(id);
      if (!system) throw new Error('Sistema não disponível.');
      const year = system.components
        ? 2000 +
          (Date.parse(epoch) - Date.UTC(2000, 0, 1, 12)) /
            (MILLISECONDS_PER_DAY * DAYS_PER_JULIAN_YEAR)
        : 0;
      if (system.components && !system.planet_host) {
        return createScenario(id, epoch, multipleBodies(system, year));
      }
      const star = {
        id: 'sun',
        name: system.components?.[system.planet_host]?.name ?? system.name,
        kind: 'star',
        mass: system.stellar_mass_solar,
        radius: system.stellar_radius_solar * SOLAR_RADIUS_KM,
        luminosity_solar: system.luminosity_solar,
        color: system.stellar_mass_solar < 0.6 ? '#ffad82' : '#ffdc9a',
        position: [0, 0, 0],
        velocity: [0, 0, 0],
      };
      star.color = this.stellarInfo(star).color;
      const colors = ['#d6a37b', '#c5b9aa', '#db9e78', '#92b4c6', '#b9ac91', '#abbed3', '#c0b6cc'];
      const bodies = [
        star,
        ...system.planets.map((p, i) => {
          const properties = exoplanetProperties(p, getLab()?.giant);
          const phase = i * 2.3999632297;
          const e = p.eccentricity;
          const a = p.semimajor_au;
          const r = a * (1 - e);
          const v = Math.sqrt((G * (star.mass + properties.mass) * (1 + e)) / r);
          return {
            id: id + '-planet-' + i,
            ...properties,
            color: colors[i % colors.length],
            position: [r * Math.cos(phase), r * Math.sin(phase), 0],
            velocity: [-v * Math.sin(phase), v * Math.cos(phase), 0],
          };
        }),
      ];
      // Put the complete system in its barycentric frame.
      const total = bodies.reduce((s, b) => s + b.mass, 0);
      const center = [0, 1, 2].map(
        (k) => bodies.reduce((s, b) => s + b.mass * b.position[k], 0) / total,
      );
      const velocity = [0, 1, 2].map(
        (k) => bodies.reduce((s, b) => s + b.mass * b.velocity[k], 0) / total,
      );
      for (const body of bodies) {
        body.position = body.position.map((v, k) => v - center[k]);
        body.velocity = body.velocity.map((v, k) => v - velocity[k]);
      }
      return createScenario(
        id,
        epoch,
        system.planet_host ? multipleBodies(system, year, bodies) : bodies,
      );
    },
  };

  function createScenario(id, epoch, bodies) {
    const scenario = {
      version: 1,
      clock_version: 2,
      system_id: id,
      epoch,
      time: 0,
      speed: 0.1,
      paused: true,
      collisions: true,
      bodies,
      events: [],
      collision_count: 0,
      revision: 0,
    };
    for (const body of bodies) getLab()?.ensure(body, scenario);
    return scenario;
  }

  /* Object-based galactic scene. Coordinates are parsecs; perspective matches the solar view. */

  class GalaxyRenderer {
    constructor() {
      /** @type {GalacticStarLayer} */
      this.starLayer;
      this.catalog = makeCatalog(getStarCatalog());
      this.structural = generateStars();
      this.blackHole = CENTRAL_BLACK_HOLE;
      this.horizonGuide = true;
      this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || false;
      this.objects = [...this.catalog, ...this.structural, this.blackHole];
      this.byId = new Map(this.objects.map((s) => [s.id, s]));
      this.camera = createCamera();
      this.selected = null;
      this.lastNow = null;
      this.builds = 0;
      this.key = '';
      this.lastDays = 0;
    }
    get(id) {
      return this.byId.get(id) || null;
    }
    position(star, days = 0) {
      return star.kind === 'black_hole'
        ? [...star.position]
        : star.catalog
          ? rotate(star.position, wrap((TAU * days) / SOLAR_TURN_DAYS))
          : modelPosition(star, days);
    }
    project(point, width, height) {
      return createProjection(
        this.camera,
        width,
        height,
        this.selected === this.blackHole.id,
      )(point);
    }
    overview(immediate = false) {
      overview(this.camera, immediate);
    }
    releaseFocus() {
      releaseFocus(this.camera);
    }
    focus(id, distance) {
      const star = this.get(id);
      if (!star) return false;
      focus(this.camera, star, this.position(star, this.lastDays), distance);
      this.selected = id;
      return true;
    }
    neighborhood() {
      return this.focus('sun', 180);
    }
    zoom(factor) {
      zoom(this.camera, factor);
    }
    orbit(dx, dy) {
      orbit(this.camera, dx, dy);
    }
    pan(dx, dy, width, height) {
      pan(this.camera, dx, dy, width, height);
    }
    top() {
      this.camera.pitch = 1.56;
    }
    line(g, points, width, height, color, dashed = false) {
      g.beginPath();
      let active = false;
      for (const point of points) {
        const p = this.project(point, width, height);
        if (!p || Math.abs(p.x) > width * 10 || Math.abs(p.y) > height * 10) {
          active = false;
          continue;
        }
        if (active) g.lineTo(p.x, p.y);
        else g.moveTo(p.x, p.y);
        active = true;
      }
      g.strokeStyle = color;
      g.lineWidth = 1;
      g.setLineDash(dashed ? [3, 5] : []);
      g.stroke();
      g.setLineDash([]);
    }
    drawBlackHole(g, width, height, days, labels = true) {
      return drawBlackHole(this, g, width, height, days, labels);
    }
    stellarGlowSprite() {
      if (this.glowSprite === undefined) this.glowSprite = createGlowSprite();
      return this.glowSprite;
    }
    drawStellarGlow(g, width, height, days, alpha) {
      return drawStellarGlow(this, g, width, height, days, alpha);
    }
    draw(
      context,
      width,
      height,
      {
        days = 0,
        now = 0,
        labels = true,
        orbits = false,
        infrastructure = null,
        territories = [],
        missions = [],
      } = {},
    ) {
      if (width <= 0 || height <= 0 || !Number.isFinite(days)) return null;
      const c = this.camera;
      const anchor = c.anchor && this.get(c.anchor);
      updateCamera(c, anchor && this.position(anchor, days), now, this.lastNow);
      this.lastNow = now;
      this.lastDays = days;
      labels = labels && c.distance < 12000;
      if (this.key !== `${width}:${height}`) {
        this.key = `${width}:${height}`;
        this.builds++;
      }
      this.starLayer ??= new GalacticStarLayer();
      const directStars =
        this.starLayer.available &&
        !this.starLayer.gl.isContextLost() &&
        this.starLayer.attach(context.canvas);
      context.globalAlpha = 1;
      if (directStars) {
        context.clearRect(0, 0, width, height);
        if (this.starLayer.backgroundWidth !== width) {
          this.starLayer.canvas.style.background = `radial-gradient(circle ${width * 0.7}px at 58% 44%, #0c1323, #030610)`;
          this.starLayer.backgroundWidth = width;
        }
      } else {
        context.fillStyle = '#080c15';
        context.fillRect(0, 0, width, height);
        const glow = context.createRadialGradient(
          width * 0.58,
          height * 0.44,
          0,
          width * 0.58,
          height * 0.44,
          width * 0.7,
        );
        glow.addColorStop(0, '#101a2b');
        glow.addColorStop(1, '#080c15');
        context.fillStyle = glow;
        context.fillRect(0, 0, width, height);
      }
      getPlanetRenderer()?.drawStarfield(context, width, height, c.yaw, c.pitch, 0.32, false);
      if (orbits && c.distance > 1500) {
        for (const r of [4000, 8200, 12000, 16000])
          this.line(
            context,
            Array.from({ length: 129 }, (_, i) => [
              r * Math.cos((i * TAU) / 128),
              r * Math.sin((i * TAU) / 128),
              0,
            ]),
            width,
            height,
            '#9bb1da24',
            true,
          );
      }
      const structuralAlpha = clamp((c.distance - 900) / 2600, 0, 1);
      const visible = [];
      // Territory boundaries are a strategic overlay, not shadows on celestial bodies.
      if (c.distance > 6000)
        for (const sector of territories) {
          const index = Number(sector.id.split('-')[1]);
          const a = (index * TAU) / 12;
          const b = a + TAU / 12 - 0.025;
          const points = [];
          for (let j = 0; j <= 18; j++) {
            const angle = a + ((b - a) * j) / 18;
            points.push([14500 * Math.cos(angle), 14500 * Math.sin(angle), 0]);
          }
          for (let j = 18; j >= 0; j--) {
            const angle = a + ((b - a) * j) / 18;
            points.push([4500 * Math.cos(angle), 4500 * Math.sin(angle), 0]);
          }
          const projected = points.map((p) => this.project(p, width, height));
          if (projected.some((p) => !p)) continue;
          context.save();
          context.fillStyle = sector.progress === 1 ? '#71e8bb24' : '#ffc66e18';
          context.strokeStyle = sector.progress === 1 ? '#87f3c4aa' : '#ffd38caa';
          context.lineWidth = 1.5;
          context.beginPath();
          projected.forEach((p, i) => (i ? context.lineTo(p.x, p.y) : context.moveTo(p.x, p.y)));
          context.closePath();
          context.fill();
          context.stroke();
          const label = this.project(
            [10000 * Math.cos((a + b) / 2), 10000 * Math.sin((a + b) / 2), 0],
            width,
            height,
          );
          if (label) {
            context.fillStyle = sector.progress === 1 ? '#b7ffdd' : '#ffe0a1';
            context.font = '11px sans-serif';
            context.fillText(
              (getInterstellar()?.SECTORS[index]?.name || 'Setor') +
                ' ' +
                Math.round(sector.progress * 100) +
                '%',
              label.x,
              label.y,
            );
          }
          // Industrial nodes appear as the sector is integrated.
          for (let j = 0; j < Math.ceil(sector.progress * 20); j++) {
            const angle = a + 0.04 + ((b - a - 0.08) * (j % 5)) / 4;
            const r = 6000 + Math.floor(j / 5) * 2100;
            const p = this.project([r * Math.cos(angle), r * Math.sin(angle), 0], width, height);
            if (p) {
              context.fillStyle = '#b2ffe5';
              context.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
            }
          }
          context.restore();
        }
      for (const mission of missions) {
        const origin = this.get(mission.origin);
        const target = this.get(mission.target);
        if (!origin || !target) continue;
        const a = this.position(origin, days);
        const b = this.position(target, days);
        this.line(
          context,
          [a, b],
          width,
          height,
          mission.status === 'outpost' ? '#86edc56a' : '#ffd38c8a',
        );
        const p = this.project(b, width, height);
        if (p && c.distance < 6000) {
          context.save();
          context.strokeStyle = mission.status === 'outpost' ? '#91ffd3' : '#ffd38c';
          context.lineWidth = 1.5;
          context.beginPath();
          context.arc(p.x, p.y, 13, 0, TAU);
          context.stroke();
          context.restore();
        }
      }
      if (!this.starLayer.available)
        this.drawStellarGlow(context, width, height, days, structuralAlpha);
      const selectedStar = this.get(this.selected);
      const source =
        structuralAlpha > 0
          ? this.objects
          : selectedStar && !selectedStar.catalog
            ? [...this.catalog, selectedStar]
            : this.catalog;
      const projectStar = createProjection(
        c,
        width,
        height,
        this.selected === this.blackHole.id,
      );
      for (const star of source) {
        if (star.kind === 'black_hole') continue;
        if (
          star.catalog &&
          c.distance >= 2500 &&
          star.id !== 'sun' &&
          star.id !== this.selected &&
          !labels
        )
          continue;
        const p = projectStar(this.position(star, days));
        if (p && p.x > -30 && p.x < width + 30 && p.y > -30 && p.y < height + 30)
          visible.push({ star, p });
      }

      const hits = [];
      this.starLayer.draw(context, width, height, visible, this.selected, structuralAlpha, c, days);
      for (const { star, p } of visible) {
        const prominent = star.catalog || star.id === this.selected;
        const beacon = star.id === 'sun' || star.id === this.selected;
        const apparent = clamp(3.4 - (star.magnitude || 0) * 0.3, 1.8, 5);
        const r = beacon
          ? star.id === 'sun'
            ? 5.5
            : apparent
          : star.catalog
            ? apparent * clamp(Math.sqrt(90 / p.depth), 0.27, 0.86)
            : clamp((star.brightness ** 3 + 0.15) * 1.15, 0.35, 1.35);
        if (prominent) {
          context.globalAlpha = beacon ? 1 : clamp(r * 0.62, 0.42, 0.92);
          context.fillStyle = star.color;
          if (beacon || r > 1.7) {
            const halo = context.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 5);
            halo.addColorStop(0, star.color + 'aa');
            halo.addColorStop(0.25, star.color + '34');
            halo.addColorStop(1, star.color + '00');
            context.fillStyle = halo;
            context.fillRect(p.x - r * 5, p.y - r * 5, r * 10, r * 10);
            const sphere = context.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
            sphere.addColorStop(0, '#fff9ee');
            sphere.addColorStop(0.62, star.color);
            sphere.addColorStop(1, star.color + '96');
            context.fillStyle = sphere;
          }
          context.beginPath();
          context.arc(p.x, p.y, r, 0, TAU);
          context.fill();
          context.globalAlpha = 1;
        }
        if (prominent && (c.distance < 2500 || star.id === this.selected))
          infrastructure?.(star, p, r);
        // The catalogue occupies a small real neighborhood; don't select unresolved copies at galactic scale.
        if (
          (prominent && (c.distance < 2500 || star.id === 'sun' || star.id === this.selected)) ||
          (!prominent && structuralAlpha > 0.5)
        )
          hits.push({
            id: star.id,
            x: p.x,
            y: p.y,
            r: Math.max(7, r + 3),
            priority: prominent ? 1 : 0,
            depth: p.depth,
          });
      }
      context.globalAlpha = 1;
      const picked = visible.find((s) => s.star.id === this.selected);
      if (picked) {
        context.strokeStyle = '#d2c3ffa0';
        context.lineWidth = 1;
        context.setLineDash([3, 4]);
        context.beginPath();
        context.arc(picked.p.x, picked.p.y, 10, 0, TAU);
        context.stroke();
        context.setLineDash([]);
      }
      const blackHole = this.drawBlackHole(context, width, height, days, labels);
      if (blackHole) hits.push({ ...blackHole, priority: 3 });
      const sun = this.project(this.position(this.get('sun'), days), width, height);
      const markers = drawGalaxyLabels(context, {
        width,
        height,
        selected: this.selected,
        distance: c.distance,
        sun,
        blackHole,
        labels,
        visible,
        hits,
      });
      this.hits = hits;
      return {
        sun,
        hits,
        blackHole,
        labelsVisible: labels,
        explorableMarkers: markers,
        catalogCount: this.catalog.length,
        visibleCount: visible.length,
        scale_pc: c.distance,
      };
    }
  }
  GalaxyRenderer.StarLayer = GalacticStarLayer;
  GalaxyRenderer.CENTRAL_BLACK_HOLE = CENTRAL_BLACK_HOLE;
  GalaxyRenderer.SPIRAL_MODEL = SPIRAL_MODEL;
  GalaxyRenderer.orbitFrequencies = orbitFrequencies;
  GalaxyRenderer.spiralPhase = spiralPhase;
  GalaxyRenderer.armStrength = armStrength;
  GalaxyRenderer.modelPosition = modelPosition;
  GalaxyRenderer.randomSeed = randomSeed;
  GalaxyRenderer.rotationRate = rotationRate;
  GalaxyRenderer.generateStars = generateStars;
  GalaxyRenderer.toGalactic = toGalactic;
  GalaxyRenderer.makeCatalog = makeCatalog;
  GalaxyRenderer.SOLAR_TURN_DAYS = SOLAR_TURN_DAYS;
  GalaxyRenderer.PC_LY = LIGHT_YEARS_PER_PARSEC;
  GalaxyRenderer.stellarColor = stellarColor;

  window.OrbitaGalaxyRenderer = GalaxyRenderer;
  window.OrbitaExoplanets = exoplanets;

})();
