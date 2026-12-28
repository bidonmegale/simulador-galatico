// Gerado por build_offline.cjs a partir de src/infrastructure/browser/app.js
(function () {
  'use strict';

  // Orbital state uses AU, days and solar masses. Body radii stay in km.
  // See docs/tecnica/unidades.md for reference values and compatibility rounding.
  const G = 0.0002959122082855911; // AU³ / (solar mass × day²)
  const EARTH_MASS_IN_SOLAR_MASSES = 3.0034896e-6;
  const KM_PER_AU = 149597870.7;
  const METERS_PER_AU = KM_PER_AU * 1000;
  const SECONDS_PER_DAY = 86400;
  const MILLISECONDS_PER_DAY = SECONDS_PER_DAY * 1000;
  const DAYS_PER_JULIAN_YEAR = 365.25;

  const EARTH_RADIUS_KM = 6371;
  const SOLAR_RADIUS_KM = 695700;
  const SOLAR_MASS_KG = 1.98847e30;
  const SOLAR_LUMINOSITY_W = 3.828e26;
  const GRAVITATIONAL_CONSTANT_SI = 6.6743e-11; // m³ / (kg × s²)

  // Keep multiplication before division to preserve existing trajectories.
  /** @param {number} kmPerSecond */
  function kmPerSecondToAuPerDay(kmPerSecond) {
    return (kmPerSecond * SECONDS_PER_DAY) / KM_PER_AU;
  }

  /** @param {number} auPerDay */
  function auPerDayToKmPerSecond(auPerDay) {
    return (auPerDay * KM_PER_AU) / SECONDS_PER_DAY;
  }

  /** @param {number} degrees */
  function degreesToRadians(degrees) {
    return (degrees * Math.PI) / 180;
  }

  /** @param {number} radians */
  function radiansToDegrees(radians) {
    return (radians * 180) / Math.PI;
  }

  // Kinetic energy in joules requires m/s, including returning ejecta.
  /** @param {number} auPerDay */
  function auPerDayToMetersPerSecond(auPerDay) {
    return (auPerDay * METERS_PER_AU) / SECONDS_PER_DAY;
  }

  /** @template T
   * @param {T} value
   * @returns {T} */

  /** @param {unknown} value
   * @param {string} label
   * @param {number} min
   * @param {number} max */
  const validateNumber = (value, label, min, max) => {
    const n = Number(value);
    if (
      value === null ||
      value === '' ||
      typeof value === 'boolean' ||
      !Number.isFinite(n) ||
      n < min ||
      n > max
    )
      throw new Error(`${label}: valor fora do intervalo ${min} a ${max}.`);
    return n;
  };

  /** @import {CelestialBody,Vector3} from '../../types/simulation' */

  /** @param {CelestialBody} body */
  function launchable(body) {
    return (
      ['planet', 'moon', 'asteroid', 'comet'].includes(body.kind) &&
      !body.debris &&
      !body.stream &&
      body.mass > 0
    );
  }

  /** @param {CelestialBody[]} bodies
   * @param {import('../../types/commands').CommandData['stellar-launch']} input */
  function predictEncounter(bodies, input) {
    const star = bodies.find((b) => b.id === 'sun');
    if (!star || star.kind !== 'star')
      throw new Error('O lançamento exige uma estrela com fotosfera.');
    const source = bodies.find((b) => b.id === input.source);
    if (input.source !== '' && (!source || !launchable(source)))
      throw new Error('Projétil indisponível.');
    if (
      !['physical', 'free'].includes(input.mode) ||
      !['rock', 'air', 'gas'].includes(input.material)
    )
      throw new Error('Modo ou material inválido.');
    const mass =
      validateNumber(input.mass, 'Massa terrestre', 1e-15, 4000) * EARTH_MASS_IN_SOLAR_MASSES;
    const radius = validateNumber(input.radius, 'Raio em km', 0.001, 200000);
    const speed = kmPerSecondToAuPerDay(validateNumber(input.speed, 'Velocidade em km/s', 1, 10000));
    const direction = degreesToRadians(validateNumber(input.direction, 'Direção', -360, 360));
    const angle = degreesToRadians(validateNumber(input.angle, 'Incidência', 0, 90));
    const clearance = validateNumber(input.clearance, 'Folga em raios estelares', 0, 4);
    const hit = clearance === 0;
    const distanceKm = star.radius * (1 + clearance) + radius;
    const closest = distanceKm / KM_PER_AU;
    const start = (6 * (star.radius + radius)) / KM_PER_AU;
    const mu = G * (star.mass + mass);
    // Energia específica e momento angular fixam o primeiro contato na perna
    // de entrada, inclusive na tangência. Na passagem, a mira fixa o periastro.
    const terminalSpeed = Math.sqrt(speed ** 2 + 2 * mu * (1 / closest - 1 / start));
    const momentum = closest * terminalSpeed * (hit ? Math.sin(angle) : 1);
    if (momentum >= start * speed)
      throw new Error('Aumente a velocidade ou reduza a folga ou o ângulo.');
    const parameter = momentum ** 2 / mu;
    const eccentricity = Math.hypot(
      parameter / start - 1,
      (momentum * Math.sqrt(speed ** 2 - (momentum / start) ** 2)) / mu,
    );
    /** @param {number} r */
    const anomaly = (r) => Math.acos(Math.max(-1, Math.min(1, (parameter / r - 1) / eccentricity)));
    const initial = anomaly(start);
    // Amostrar em raio concentra pontos no periastro sem singularidade no tiro radial.
    const path = [];
    for (let i = 0; i <= (hit ? 120 : 240); i++) {
      const r = closest + (start - closest) * ((i - 120) / 120) ** 2;
      const theta = direction + initial + (i > 120 ? 1 : -1) * anomaly(r);
      path.push({ x: r * Math.cos(theta), y: r * Math.sin(theta), r, theta });
    }
    /** @param {number} theta @param {number} sign @returns {Vector3} */
    function velocity(theta, sign) {
      const tangent = momentum / start;
      const radial = sign * Math.sqrt(speed ** 2 - tangent ** 2);
      return [
        radial * Math.cos(theta) - tangent * Math.sin(theta),
        radial * Math.sin(theta) + tangent * Math.cos(theta),
        0,
      ];
    }
    // Limite de Roche fluido para gás, aproximação rígida para rocha.
    const rocheKm = (input.material === 'gas' ? 2.44 : 1.26) * radius * Math.cbrt(star.mass / mass);
    const fragmented = rocheKm > distanceKm;
    const energy = hit
      ? ((0.5 * SOLAR_MASS_KG * mass * star.mass) / (star.mass + mass)) *
        auPerDayToMetersPerSecond(terminalSpeed) ** 2
      : 0;
    // Fração ilustrativa limitada, crescente com a energia e a incidência rasante.
    const bindingEnergy =
      mass * SOLAR_MASS_KG * auPerDayToMetersPerSecond(Math.sqrt(mu / closest)) ** 2;
    const ejected =
      mass * Math.min(0.45, (energy / bindingEnergy) * (0.05 + 0.1 * Math.sin(angle) ** 2));
    const incorporated = hit ? mass - ejected : 0;
    if (star.mass + incorporated > 600) throw new Error('Massa final acima de 600 M☉.');
    if (
      !hit &&
      ((!source && bodies.length >= 1000) ||
        ((!source || source.catalog) && bodies.filter((b) => !b.catalog).length >= 60))
    )
      throw new Error('Sem espaço para mais um corpo dinâmico.');
    const report = {
      name: source?.name ?? 'Projétil estelar',
      fragmented,
      distanceKm,
      incorporated,
      ejected,
      energy,
    };
    return {
      star,
      source,
      mass,
      radius,
      path,
      report,
      rocheKm,
      material: input.material,
      incoming: velocity(direction, -1),
      outgoing: velocity(path[path.length - 1].theta, 1),
    };
  }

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

  /** @import {CelestialBody} from '../../types/simulation' */

  const compactKinds = ['black_hole', 'neutron_star', 'pulsar', 'magnetar'];
  const activities = ['flare', 'arc', 'cme'];
  const solarTemperatureK = 5772;

  /** @param {CelestialBody} body */
  function stellarValues(body) {
    const luminosity = body.luminosity_solar ?? 1;
    const radius = body.radius / SOLAR_RADIUS_KM;
    return {
      mass: body.mass,
      radius,
      luminosity,
      temperature: solarTemperatureK * (luminosity / radius ** 2) ** 0.25,
      period: body.rotation_period_days ?? 25.05,
    };
  }

  /** @param {CelestialBody} star
   * @param {CelestialBody} planet */
  function irradiance(star, planet) {
    const distanceMeters =
      Math.hypot(...planet.position.map((x, i) => x - star.position[i])) * METERS_PER_AU;
    return distanceMeters > 0
      ? ((star.luminosity_solar ?? 1) * SOLAR_LUMINOSITY_W) /
          (4 * Math.PI * distanceMeters * distanceMeters)
      : 0;
  }

  // Período orbital na superfície, sem correções por pressão ou relatividade.
  /** @param {number} radiusKm
   * @param {number} mass */
  function breakupDays(radiusKm, mass) {
    return 2 * Math.PI * Math.sqrt((radiusKm / KM_PER_AU) ** 3 / (G * mass));
  }

  /** @param {CelestialBody} star
   * @param {import('../../types/commands').CommandData['stellar']} input */
  function predictStar(star, input) {
    const { mode, kind, activity } = input;
    if (!['physical', 'free'].includes(mode)) throw new Error('Modo estelar inválido.');
    const mass = validateNumber(input.mass ?? star.mass, 'Massa solar', 0.001, 600);
    if (star.kind !== 'star' && mode !== 'free')
      throw new Error('Para trocar um remanescente, use o modo livre ou desfaça o experimento.');
    if (kind !== 'star') {
      if (mode !== 'free' || !compactKinds.includes(kind) || activity)
        throw new Error(
          'Escolha o modo livre para transformar a estrela. Atividade solar exige uma estrela.',
        );
      const blackHole = kind === 'black_hole';
      // Raio de Schwarzschild em km. Remanescentes de nêutrons usam um raio
      // ilustrativo fixo e emissão térmica de corpo negro, sem aquecimento por feixes.
      const radius = blackHole
        ? (2 * GRAVITATIONAL_CONSTANT_SI * SOLAR_MASS_KG * mass) / 299792458 ** 2 / 1000
        : 12;
      const luminosity_solar = blackHole
        ? 0
        : (radius / SOLAR_RADIUS_KM) ** 2 * (1e6 / solarTemperatureK) ** 4;
      return {
        ...star,
        kind,
        mass,
        radius,
        luminosity_solar,
        rotation_period_days: undefined,
        color: blackHole ? '#ffb653' : kind === 'magnetar' ? '#ff99c7' : '#9ae6ff',
      };
    }
    if (activity && !activities.includes(activity)) throw new Error('Atividade desconhecida.');
    const physical = mode === 'physical';
    const radius = validateNumber(
      input.radius,
      'Raio em R☉',
      physical ? 0.01 : 0.000001,
      1e9 / SOLAR_RADIUS_KM,
    );
    const temperature = validateNumber(
      input.temperature,
      'Temperatura em K',
      physical ? 1500 : 1,
      physical ? 100000 : 1e7,
    );
    const period = validateNumber(input.period, 'Rotação em dias', 0.001, 1e8);
    const radiusKm = radius * SOLAR_RADIUS_KM;
    const minimum = breakupDays(radiusKm, mass);
    if (physical && period < minimum)
      throw new Error(
        'Rotação acima do limite de ruptura. Use pelo menos ' +
          Math.ceil(minimum * 1000) / 1000 +
          ' dias ou escolha o modo livre.',
      );
    const luminosity_solar = validateNumber(
      radius ** 2 * (temperature / solarTemperatureK) ** 4,
      'Luminosidade solar',
      0,
      1e8,
    );
    return {
      ...star,
      kind,
      mass,
      radius: radiusKm,
      rotation_period_days: period,
      luminosity_solar,
      color:
        star.kind === 'star' && temperature === stellarValues(star).temperature
          ? star.color
          : stellarColor('', luminosity_solar, radius, star.color),
    };
  }

  /** @param {CelestialBody} star
   * @param {CelestialBody[]} bodies */
  function engulfedBodies(star, bodies) {
    const swallowed = new Set();
    for (const body of bodies) {
      if (body.id === star.id) continue;
      const distanceKm = KM_PER_AU * Math.hypot(...body.position.map((x, i) => x - star.position[i]));
      if (distanceKm <= star.radius + body.radius) swallowed.add(body.id);
    }
    // As órbitas de catálogo dependem do hospedeiro e deixam o cenário com ele.
    let previous;
    do {
      previous = swallowed.size;
      for (const body of bodies) if (swallowed.has(body.parent)) swallowed.add(body.id);
    } while (previous !== swallowed.size);
    return bodies.filter((body) => swallowed.has(body.id));
  }

  /** @param {CelestialBody} star
   * @param {CelestialBody[]} bodies
   * @param {import('../../types/commands').CommandData['stellar']} input */
  function predictExperiment(star, bodies, input) {
    const result = predictStar(star, input);
    const captured =
      result.kind === 'star' && result.radius > star.radius ? engulfedBodies(result, bodies) : [];
    // Expansão instantânea com absorção inelástica dos corpos dinâmicos.
    // A troca isolada preserva exatamente os vetores do centro.
    for (const body of captured) {
      if (body.catalog || !body.mass) continue;
      const total = result.mass + body.mass;
      for (const key of /** @type {const} */ (['velocity', 'position'])) {
        result[key] = /** @type {import('../../types/simulation').Vector3} */ (
          result[key].map((x, i) => (x * result.mass + body[key][i] * body.mass) / total)
        );
      }
      result.mass = total;
    }
    if (result.mass > 600) throw new Error('A absorção ultrapassaria 600 massas solares.');
    return { result, captured };
  }

  // Approximate stellar bloom in screen space. Draw before the disk to preserve
  // sunspots and use screen blending so the light cannot darken other surfaces.
  function drawStellarOptics(context, color, rgba, x, y, radius, viewport) {
    const [width, height] = viewport;
    if (radius <= 0) return;
    const coverage = radius / Math.min(width, height);
    const detail = Math.min(1, coverage * 6);
    const exposure = 1 / (1 + 4 * coverage * coverage);
    const reach = radius * (7 - 4.7 * detail);
    context.save();
    context.globalCompositeOperation = 'screen';
    const halo = context.createRadialGradient(x, y, radius * 0.96, x, y, reach);
    halo.addColorStop(0, rgba(color, 0.31 + detail * 0.29));
    halo.addColorStop(0.09, rgba(color, 0.15 + detail * 0.09));
    halo.addColorStop(0.32, rgba(color, 0.06 + detail * 0.026));
    halo.addColorStop(1, rgba(color, 0));
    context.fillStyle = halo;
    context.fillRect(x - reach, y - reach, reach * 2, reach * 2);

    // Lens reflections lie along the line through the optical centre. Suppress
    // them for map markers, centred stars and sources outside the viewport.
    const dx = width / 2 - x;
    const dy = height / 2 - y;
    const edge = Math.min(x, width - x, y, height - y);
    const offset = Math.min(1, Math.hypot(dx, dy) / (width * 0.22));
    const strength = exposure * detail * offset * Math.min(1, edge / radius);
    if (strength > 0.01) {
      for (const [distance, scale] of [
        [1.54, 0.17],
        [1.88, 0.048],
        [2.42, 0.32],
      ]) {
        const cx = x + dx * distance;
        const cy = y + dy * distance;
        const size = radius * scale;
        const ghost = context.createRadialGradient(cx, cy, 0, cx, cy, size);
        ghost.addColorStop(0, rgba(color, strength * 0.024));
        ghost.addColorStop(0.84, rgba(color, strength * 0.06));
        ghost.addColorStop(1, rgba(color, 0));
        context.fillStyle = ghost;
        context.fillRect(cx - size, cy - size, size * 2, size * 2);
      }
    }
    context.restore();
  }

  function drawStellarFrame(
    ctx,
    star,
    rgba,
    x,
    y,
    radius,
    viewport,
    drawSurface,
    activity,
    seconds,
  ) {
    const spin = Math.min(
      1,
      breakupDays(star.radius, star.mass) / (star.rotation_period_days ?? 25.05),
    );
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 1 - 0.23 * spin ** 2);
    ctx.translate(-x, -y);
    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.max(0.08, (star.luminosity_solar ?? 1) ** 0.35));
    drawStellarOptics(ctx, star.color, rgba, x, y, radius, viewport);
    ctx.restore();
    if (!drawSurface()) {
      ctx.fillStyle = star.color;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.translate(x, y);
    ctx.scale(radius, radius);
    ctx.globalCompositeOperation = 'screen';
    const light = Math.log10(star.luminosity_solar ?? 1);
    if (light > 0 || spin > 0.05) {
      ctx.fillStyle = rgba(star.color, Math.min(0.55, Math.max(0, light * 0.13) + spin * 0.24));
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
    }
    if (activity || spin > 0.15) drawPlasma(ctx, star.color, rgba, activity, seconds, spin);
    ctx.restore();
  }

  // O plasma é ilustrativo. A animação nunca altera o relógio orbital.
  function drawPlasma(ctx, color, rgba, activity, seconds, spin) {
    ctx.rotate(-0.55);
    const phase = seconds * 1.6;
    const arcs = Math.floor(spin * 12) + (activity === 'arc' ? 1 : 0);
    for (let i = 0; i < arcs; i++) {
      const height =
        (i === 0 && activity === 'arc' ? 0.91 : 0.24 * spin) * (1 + 0.13 * Math.sin(phase + i));
      ctx.save();
      ctx.rotate(i * 2.4);
      for (let strand = 0; strand < 12; strand++) {
        ctx.lineWidth = 0.011;
        ctx.strokeStyle = strand === 5 ? '#fff7de' : rgba(color, 0.32);
        ctx.beginPath();
        ctx.moveTo(0.88, -0.25);
        ctx.bezierCurveTo(
          1 + height,
          -0.65 + strand * 0.03,
          1 + height * 0.8,
          0.63 - strand * 0.02,
          0.9,
          0.22,
        );
        ctx.stroke();
      }
      ctx.restore();
    }
    if (activity === 'flare' || activity === 'cme') {
      const size = 0.58 + 0.15 * Math.sin(phase * 2);
      const glow = ctx.createRadialGradient(0.91, 0, 0, 0.91, 0, size);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(0.22, '#fff1ac');
      glow.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0.91 - size, -size, 2 * size, 2 * size);
      for (let i = 0; i < 110; i++) {
        const u = (i * 0.618 + seconds * 0.29) % 1;
        const angle = Math.sin(i * 37) * 0.52;
        const length = activity === 'cme' ? 1.32 : 0.52;
        ctx.strokeStyle = rgba(color, (1 - u) * 0.85);
        ctx.lineWidth = 0.006 + (i % 5) * 0.002;
        ctx.beginPath();
        for (const t of [u, u + 0.12])
          ctx.lineTo(0.91 + length * t * Math.cos(angle), t * Math.sin(angle) * 1.25);
        ctx.stroke();
      }
    }
  }

  const encounterSeconds = 8.2;
  const contactFraction = 0.64;

  function circle(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fill();
  }

  function plasma(ctx, radius, phase, scale) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1 - phase;
    const reach = radius * scale;
    const flare = ctx.createRadialGradient(0, 0, 0, 0, 0, reach * 0.8);
    flare.addColorStop(0, '#fffce6');
    flare.addColorStop(0.22, '#ffba47b0');
    flare.addColorStop(1, '#ff480000');
    circle(ctx, 0, 0, reach * 0.8, flare);
    for (let i = 0; i < 180; i++) {
      const t = (i * 0.618034) % 1;
      const spread = Math.sin(i * 37) * 0.64;
      const length = reach * (0.15 + Math.sin(phase * Math.PI) * 1.3) * (0.18 + t);
      ctx.strokeStyle = i % 6 ? '#ff822b36' : '#fff1a480';
      ctx.lineWidth = 1 + reach * 0.026 * (1 - t);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(
        length * 0.65,
        spread * length * 0.4,
        length * (1 - 0.6 * phase),
        spread * length,
      );
      ctx.stroke();
    }
    circle(ctx, 0, 0, reach * 0.3 * (1 - phase), '#fffadc');
    ctx.beginPath();
    ctx.arc(-radius, 0, radius, 0, 2 * Math.PI);
    ctx.clip();
    for (let i = 0; i < 3; i++) {
      const wave = phase - i * 0.12;
      if (wave < 0) continue;
      ctx.beginPath();
      ctx.arc(0, 0, reach * wave * 2, 0, 2 * Math.PI);
      ctx.lineWidth = 3 + i * 2;
      ctx.strokeStyle = '#ffe7a7aa';
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawEncounter(ctx, width, height, scene, progress, renderer, rgba, camera, normal) {
    const { path, star, source, material, radius, mass, report, rocheKm } = scene;

    const aiming = progress === null;
    const contact = report.incorporated > 0;
    const flight = aiming ? 0 : Math.min(1, progress / (contact ? contactFraction : 1));
    const sample = flight * (path.length - 1);
    const a = path[Math.floor(sample)],
      b = path[Math.ceil(sample)];
    const blend = sample % 1;
    const distance = a.r + (b.r - a.r) * blend;
    const starAU = star.radius / KM_PER_AU;
    const yaw = camera?.yaw ?? 0;
    const pitch = camera?.pitch ?? Math.PI / 2;
    const theta = a.theta + (b.theta - a.theta) * blend + yaw;
    const dx = Math.cos(theta),
      dy = -Math.sin(theta) * Math.sin(pitch);
    const bearing = Math.atan2(dy, dx);
    let scale, cx, cy;
    if (camera) {
      // Enquadrar os dois corpos na aproximação e aproximar a câmera da
      // fotosfera à medida que a separação diminui.
      const fit = Math.min(width * 0.82, height * 0.52) / (distance + starAU);
      scale = Math.min(
        camera.radius / starAU,
        (fit * camera.radius) / Math.min(width * 0.197, height * 0.251),
      );
      cx = camera.x - dx * (distance - starAU) * scale * 0.34;
      cy = camera.y - dy * (distance - starAU) * scale * 0.42;
    } else {
      const [left, right, bottom, top] = path.reduce(
        (box, p) => [
          Math.min(box[0], p.x),
          Math.max(box[1], p.x),
          Math.min(box[2], p.y),
          Math.max(box[3], p.y),
        ],
        [-starAU, starAU, -starAU, starAU],
      );
      const space = width <= 760 ? width * 0.81 : Math.max(100, (normal.focal / 1.98) * 0.85);
      scale = Math.min(
        space / (right - left),
        (height * (width <= 760 ? 0.15 : 0.43)) / (top - bottom),
      );
      cx = normal.sx - ((left + right) / 2) * scale;
      cy = normal.sy + ((top + bottom) / 2) * scale;
    }
    const r = starAU * scale;
    const options = {
      yaw,
      pitch,
      roll: 0,
      zoom: 1,
      now: (progress ?? 0) * encounterSeconds * 1000,
      time: 0,
      cinematic: true,
      viewport: [width, height],
    };
    ctx.save();
    drawStellarFrame(
      ctx,
      star,
      rgba,
      cx,
      cy,
      r,
      [width, height],
      () => renderer.available && renderer.draw(ctx, star, cx, cy, r, options),
      null,
      (progress ?? 0) * encounterSeconds,
    );
    if (aiming) {
      ctx.beginPath();
      for (const point of path) ctx.lineTo(cx + point.x * scale, cy - point.y * scale);
      ctx.setLineDash([8, 7]);
      ctx.strokeStyle = '#8afbf1';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.setLineDash([]);
      circle(ctx, cx + path[120].x * scale, cy - path[120].y * scale, 6, '#ffffff');
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(bearing);
    const offset = distance * scale * Math.hypot(dx, dy);
    ctx.translate(offset, 0);
    const size = Math.max(
      camera ? Math.min(width, height) * 0.026 : 6,
      Math.min(r * 0.55, (radius / KM_PER_AU) * scale),
    );
    const heat = aiming ? 0 : Math.max(0, Math.min(1, (4 - distance / starAU) / 3));
    const split = !aiming && distance * KM_PER_AU < rocheKm;
    let caption = aiming
      ? 'MIRA  /  PLANO ORBITAL'
      : flight > 0.5 && !contact
        ? 'Passagem próxima'
        : 'Encontro de mundos';
    if (contact && flight === 1) {
      const phase = (progress - contactFraction) / (1 - contactFraction);
      caption =
        phase < 0.4
          ? 'Pluma de impacto'
          : phase < 0.85
            ? 'Ondas na fotosfera'
            : 'Absorção pela estrela';
      ctx.translate(r * Math.hypot(dx, dy) - offset, 0);
      plasma(
        ctx,
        r,
        phase,
        Math.max(0.15, Math.min(1.2, 0.52 * (mass / EARTH_MASS_IN_SOLAR_MASSES) ** 0.17)),
      );
    } else {
      if (material !== 'rock' && heat > 0) {
        caption = 'Escape atmosférico';
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 90; i++) {
          const t = (i * 0.618034 + flight * 1.5) % 1;
          const drift = Math.sin(i * 13);
          const length = t * size * 10 * heat;
          ctx.strokeStyle = rgba('#ffab52', (1 - t) * heat * 0.45);
          ctx.lineWidth = size * (1 - t) * 0.13;
          ctx.beginPath();
          ctx.moveTo(0, drift * size);
          ctx.quadraticCurveTo(
            length * 0.38,
            drift * size * (1 + t),
            length,
            drift * size * (1 + 0.5 * t) + size * 0.3 * Math.sin(5 * t + flight * 10),
          );
          ctx.stroke();
        }
        ctx.restore();
      }
      const breakup = split
        ? Math.min(1, (rocheKm - distance * KM_PER_AU) / Math.max(1, rocheKm - report.distanceKm))
        : 0;
      if (split) {
        caption = 'Fragmentação por marés';
        for (let i = 0; i < 100; i++) {
          const spread = Math.sin(i * 23 + flight * 2);
          const fragment = size * (0.025 + (i % 9) * 0.013) * breakup;
          ctx.fillStyle = i % 3 ? '#ffad50' : '#fff5bf';
          ctx.beginPath();
          ctx.ellipse(
            spread * size * (1 + breakup * 2.5),
            Math.cos(i * 7) * size * (1 + breakup * 0.4),
            fragment * 1.9,
            fragment,
            spread * 0.25,
            0,
            2 * Math.PI,
          );
          ctx.fill();
        }
      }
      const core = size * (1 - breakup ** 3);
      if (core > 0.5) {
        ctx.scale(1 + breakup * 0.6, 1 - breakup * 0.22);
        ctx.rotate(-bearing);
        if (!source || !renderer.available || !renderer.draw(ctx, source, 0, 0, core, options))
          circle(ctx, 0, 0, core, source?.color ?? (material === 'gas' ? '#e6b486' : '#a4cbdf'));
        if (material !== 'gas' && heat > 0) {
          if (!split && heat > 0.42) caption = 'Fusão da superfície';
          circle(ctx, 0, 0, core, rgba('#ff6723', heat * 0.85));
        }
      }
    }
    ctx.restore();
    ctx.restore();
    return caption;
  }

  function encounterText(report, format) {
    const outcome = report.incorporated ? 'Contato e absorção' : 'Passagem próxima';
    return [
      report.name,
      outcome,
      report.fragmented ? 'Fragmentação por marés' : 'Sem fragmentação',
      'Distância mínima entre centros ' + format(report.distanceKm) + ' km',
      'Incorporada ' + format(report.incorporated / EARTH_MASS_IN_SOLAR_MASSES) + ' M⊕',
      'Ejetada ' + format(report.ejected / EARTH_MASS_IN_SOLAR_MASSES) + ' M⊕',
      'Energia ' + format(report.energy) + ' J',
    ].join(' · ');
  }

  function setupLaunch({
    $,
    state,
    api,
    refresh,
    format,
    renderer,
    rgba,
    sceneState,
    genesis,
  }) {
    const field = (name) => $('shot-' + name);
    const action = field('action');
    let encounter;
    function close() {
      action.open = false;
      sceneState.stellarShot = null;
    }
    function inputs() {
      return Object.fromEntries(
        ['source', 'material', 'mass', 'radius', 'speed', 'direction', 'angle', 'clearance']
          .map((key) => [key, field(key).value])
          .concat([['mode', $('stellar-mode').value]]),
      );
    }
    function aim() {
      field('angle').disabled = Number(field('clearance').value) > 0;
      try {
        encounter = predictEncounter(state().bodies, inputs());
        field('status').textContent = 'Previsão · ' + encounterText(encounter.report, format);
        field('fire').disabled = field('normal').disabled = false;
        sceneState.stellarShot = {
          render(ctx, width, height, now, cinema, camera) {
            drawEncounter(ctx, width, height, encounter, null, renderer, rgba, cinema, camera);
          },
        };
      } catch (error) {
        field('fire').disabled = field('normal').disabled = true;
        field('status').textContent = error.message;
        sceneState.stellarShot = null;
      }
    }
    function choose() {
      const body = state().bodies.find((b) => b.id === field('source').value);
      field('mass').value = body ? body.mass / EARTH_MASS_IN_SOLAR_MASSES : 1;
      field('radius').value = body?.radius ?? 6371;
      field('material').value =
        body?.exoplanet_class === 'gas' || body?.radius > 20000
          ? 'gas'
          : body?.radius < 3000
            ? 'rock'
            : 'air';
    }
    action.ontoggle = () => {
      if (!action.open) {
        sceneState.stellarShot = null;
        return;
      }
      field('fields').hidden = field('fire').hidden = field('normal').hidden = false;
      field('cancel').textContent = 'Cancelar mira';
      const bodies = state().bodies.filter(launchable);
      field('source').replaceChildren(
        new Option('Criar projétil', ''),
        ...bodies.map((b) => new Option(b.name, b.id)),
      );
      field('source').value = bodies.find((b) => b.name === 'Júpiter')?.id ?? '';
      field('mode').textContent =
        'Alvo · ' +
        state().bodies.find((body) => body.id === 'sun').name +
        ' · Modo ' +
        ($('stellar-mode').value === 'free' ? 'livre' : 'físico');
      choose();
      field('more').open = !field('source').value;
      aim();
    };
    field('fields').oninput = (event) => {
      if (event.target === field('source')) {
        choose();
        if (!event.target.value) field('more').open = true;
      }
      aim();
    };
    field('cancel').onclick = close;
    function launch(cinema) {
      const data = inputs();
      const { report, star, path } = encounter;
      const hit = report.incorporated > 0;
      const duration = encounterSeconds;
      const arrival = hit ? duration * contactFraction : duration;
      let seconds = renderer.reducedMotion ? duration : 0;
      field('status').textContent = 'Em aproximação';
      let previous = null,
        paused = false,
        slow = false,
        committed = false,
        error = '',
        caption = '';
      field('fields').hidden = field('fire').hidden = field('normal').hidden = true;
      field('cancel').textContent = 'Cancelar lançamento';
      const flight = {
        title: report.name + ' → ' + star.name,
        yaw: -path[0].theta + 0.15,
        get playing() {
          return seconds < duration;
        },
        advance(now) {
          if (previous !== null && !paused)
            seconds = Math.min(
              duration,
              seconds + (Math.max(0, now - previous) / 1000) * (slow ? 0.25 : 1),
            );
          previous = now;
          // A câmera pode rever o encontro. Apenas o primeiro contato ou a
          // saída da trajetória autoriza a transferência de massa e momento.
          if (seconds >= arrival && !committed) {
            committed = true;
            field('cancel').textContent = 'Voltar aos experimentos';
            api('stellar-launch', data)
              .then(() => {
                if (sceneState.stellarPreview) refresh();
              })
              .catch((reason) => {
                error = reason.message;
                field('status').textContent = error;
              });
          }
          return { seconds, contact: hit && seconds >= arrival ? seconds - arrival : null };
        },
        render(ctx, width, height, now, camera, normal) {
          if (!camera) flight.advance(now);
          caption = drawEncounter(
            ctx,
            width,
            height,
            encounter,
            seconds / duration,
            renderer,
            rgba,
            camera,
            normal,
          );
          if (!camera)
            field('status').textContent =
              error || (committed ? encounterText(report, format) : caption);
        },
        leaveCinema() {
          paused = slow = false;
          previous = null;
          if (committed) close();
        },
        pause() {
          if (seconds === duration) flight.replay();
          else paused = !paused;
        },
        changeSpeed() {
          if (seconds === duration) genesis.close();
          else slow = !slow;
        },
        replay() {
          seconds = 0;
          previous = null;
          paused = false;
        },
        panel(manual) {
          const finished = seconds >= duration;
          const stage = finished
            ? 5
            : seconds >= arrival
              ? 4
              : seconds >= arrival * 0.72
                ? 3
                : seconds >= arrival * 0.36
                  ? 2
                  : 1;
          const put = (key, text) => {
            const element = $('genesis-' + key);
            if (element.textContent !== text) element.textContent = text;
          };
          $('genesis').setAttribute('data-phase', '0' + stage);
          $('genesis').setAttribute('data-replay', 'false');
          for (let i = 1; i <= 5; i++)
            $('genesis-step-' + i).setAttribute('data-active', String(i <= stage));
          put('number', '0' + stage + ' / 05');
          put('clock', seconds.toFixed(1).replace('.', ',') + ' s');
          put('phase', caption);
          put(
            'description',
            error ||
              (seconds >= arrival
                ? encounterText(report, format)
                : 'Arraste para girar a câmera. Use a roda para aproximar ou afastar.'),
          );
          put('speed', data.speed + ' km/s · lançamento');
          put('material', format(seconds >= arrival ? report.ejected / EARTH_MASS_IN_SOLAR_MASSES : 0) + ' M⊕');
          put('moons', format(seconds >= arrival ? report.incorporated / EARTH_MASS_IN_SOLAR_MASSES : 0) + ' M⊕');
          put('camera', manual ? 'Câmera livre' : 'Câmera de cinema');
          $('genesis-camera').setAttribute('aria-pressed', String(!manual));
          put('pause', finished ? 'Concluído' : paused ? '▶ Continuar' : 'Ⅱ Pausar');
          $('genesis-pause').disabled = finished;
          $('genesis-evolve').hidden = false;
          $('genesis-evolve').disabled = false;
          put(
            'evolve',
            finished ? 'Voltar ao laboratório' : slow ? 'Velocidade normal' : 'Câmera lenta · 0,25×',
          );
          put(
            'timescale',
            finished ? 'Encontro concluído' : slow ? 'Câmera lenta' : 'Tempo cinematográfico',
          );
          $('genesis-replay').hidden = !finished;
          put('replay', hit ? '↺ Rever impacto' : '↺ Rever passagem');
        },
      };
      sceneState.stellarShot = flight;
      if (cinema) genesis.startStellar(flight);
    }
    field('fire').onclick = () => launch(true);
    field('normal').onclick = () => launch(false);
    return { close };
  }

  // Um remanescente de poucos quilômetros usa uma escala visual ampliada na bancada.
  function stellarDistance(body) {
    return Math.max(0.00001, (body.radius / KM_PER_AU) * 6.5);
  }

  function setupStellarLab({
    $,
    genesis,
    renderer,
    rgba,
    simulationSession,
    api,
    sceneState,
    navigationState,
    kinds,
    home,
  }) {
    const field = (name) => $('stellar-' + name);
    const scene = $('lab-dialog');
    const state = () => simulationSession.snapshot;
    const center = (snapshot) => snapshot.bodies.find((body) => body.id === 'sun');
    const format = (value) =>
      value == null
        ? '—'
        : value.toLocaleString('pt-BR', {
            maximumSignificantDigits: 5,
            notation: value !== 0 && (value < 0.001 || value >= 1e6) ? 'scientific' : 'standard',
          });
    let lastReading = 0;
    let editing = false;
    function row(label, before, after) {
      const tr = document.createElement('tr');
      for (const value of [label, format(before), format(after)]) {
        const td = document.createElement('td');
        td.textContent = value;
        tr.append(td);
      }
      return tr;
    }
    function inputs() {
      const kind = field('kind').value;
      return {
        kind,
        mode: field('mode').value,
        mass: field('keep').checked ? undefined : field('mass').value,
        temperature: field('temperature').value,
        radius: field('radius').value,
        period: field('period').value,
        activity: kind === 'star' ? field('activity').value || null : null,
      };
    }
    function update() {
      const star = center(state());
      if (!star) return;
      field('column').textContent = editing ? 'Previsão' : 'Agora';
      const physical = field('mode').value === 'physical';
      if (physical) field('kind').value = 'star';
      field('kind').disabled = physical;
      field('photosphere').hidden = field('kind').value !== 'star';
      field('mass').disabled = field('keep').checked;
      if (field('keep').checked) field('mass').value = star.mass;
      field('guide').textContent =
        (physical
          ? 'O modo físico limita a rotação. Para trocar a estrela sem aguardar sua evolução, escolha Livre.'
          : 'Emissão estimada e rotação não modelada nos remanescentes.') +
        ' Gravidade newtoniana. Plasma, deformação e discos ilustrativos.';
      try {
        const data = inputs();
        const { result, captured } = editing
          ? predictExperiment(star, state().bodies, data)
          : { result: star, captured: [] };
        const preview = result;
        sceneState.stellarPreview = { body: preview, activity: data.activity };
        const baseline = state().stellar_experiment?.before ?? state();
        const original = center(baseline);
        const before = stellarValues(original);
        const after = stellarValues(preview);
        field('values').replaceChildren(
          ...Object.entries({
            mass: 'Massa · M☉',
            radius: 'Raio · R☉',
            temperature: 'Temp. · K',
            luminosity: 'Luminosidade · L☉',
            period: 'Rotação · d',
          }).map(([key, label]) =>
            row(
              label,
              key === 'period' && original.kind !== 'star' ? null : before[key],
              key === 'period' && preview.kind !== 'star' ? null : after[key],
            ),
          ),
        );
        field('flux').replaceChildren(
          ...state()
            .bodies.filter((b) => b.kind === 'planet')
            .map((b) => {
              const previous = baseline.bodies.find((world) => world.id === b.id);
              return row(
                b.name,
                previous ? irradiance(original, previous) : null,
                captured.includes(b) ? null : irradiance(preview, b),
              );
            }),
        );
        field('warning').textContent = captured.length
          ? 'A expansão absorverá ' +
            captured.length +
            ' corpos, incluindo ' +
            captured
              .slice(0, 5)
              .map((b) => b.name)
              .join(', ') +
            '.'
          : '';
        field('apply').disabled = false;
      } catch (error) {
        sceneState.stellarPreview = {
          body: center(state()),
          activity: state().stellar_experiment?.activity,
        };
        field('warning').textContent = error.message;
        field('apply').disabled = true;
      }
    }
    function refresh() {
      editing = false;
      const experiment = state().stellar_experiment;
      const star = center(state());
      const original = experiment ? center(experiment.before) : star;
      const values = stellarValues(star.kind === 'star' ? star : original);
      field('host').textContent = star.name + ' · ' + kinds[star.kind];
      field('mode').value = experiment?.mode ?? (star.kind === 'star' ? 'physical' : 'free');
      field('kind').value = star.kind;
      field('keep').checked = true;
      for (const key of ['temperature', 'radius', 'period']) field(key).value = values[key];
      field('activity').value = experiment?.activity ?? '';
      $('shot-action').hidden = star.kind !== 'star';
      field('undo').disabled = !experiment;
      field('report').textContent = experiment
        ? 'Modo ' +
          (experiment.mode === 'free' ? 'livre' : 'físico') +
          ' · ' +
          kinds[original.kind] +
          ' → ' +
          kinds[star.kind] +
          ' · ' +
          format(original.mass) +
          ' → ' +
          format(star.mass) +
          ' M☉ · ' +
          format(original.luminosity_solar ?? 1) +
          ' → ' +
          format(star.luminosity_solar ?? 1) +
          ' L☉' +
          (experiment.captured.length ? ' · Corpos absorvidos: ' + experiment.captured.length : '')
        : '';
      if (experiment?.encounter)
        field('report').textContent += ' · ' + encounterText(experiment.encounter, format);
      update();
    }
    const launch = setupLaunch({
      $,
      state,
      api,
      refresh,
      format,
      renderer,
      rgba,
      sceneState,
      genesis,
    });
    field('tab').onclick = () => {
      const workspace = field('workspace');
      workspace.hidden = !workspace.hidden;
      if (workspace.hidden) launch.close();
      scene.dataset.area = workspace.hidden ? '' : 'stellar';
      field('tab').setAttribute('aria-expanded', String(!workspace.hidden));
    };
    field('fields').oninput = () => {
      editing = true;
      update();
    };
    field('orbit').onclick = () => {
      scene.close();
      home();
    };
    async function run(undo) {
      try {
        launch.close();
        if (undo) await api('stellar-undo');
        else await api('stellar', inputs());
        if (!sceneState.stellarPreview) return;
        // Reenquadrar apenas ao aplicar. A prévia nunca desloca o sistema físico.
        navigationState.cameraTransition = null;
        navigationState.distance = navigationState.targetDistance = stellarDistance(center(state()));
        refresh();
      } catch (error) {
        field('warning').textContent = error.message;
      }
    }
    field('apply').onclick = () => run(false);
    field('undo').onclick = () => run(true);

    return {
      open() {
        field('workspace').hidden = true;
        field('tab').setAttribute('aria-expanded', 'false');
        refresh();
      },
      update() {
        const now = performance.now();
        if (now - lastReading > 400) {
          lastReading = now;
          update();
        }
      },
      close() {
        launch.close();
        sceneState.stellarPreview = null;
      },
    };
  }

  // These scripts are loaded in stages. Resolve them on demand so late assets
  // and optional services work in the offline launcher and isolated render tests.
  const getComets = () => window.ORBITA_COMETS;
  const getExoplanets = () => window.OrbitaExoplanets;
  const getGalaxyRenderer = () => window.OrbitaGalaxyRenderer;
  const getInitial = () => window.ORBITA_INITIAL;
  const getInterstellar = () => window.OrbitaInterstellar;
  const getLab = () => window.OrbitaLab;
  const getPlanetRenderer = () => window.OrbitaPlanetRenderer;
  const getStarCatalog = () => window.ORBITA_STAR_CATALOG;
  const getTimeWorker = () => window.ORBITA_TIME_WORKER;
  const createOrbitComparison = (before, onResult, tideSettings = undefined) =>
    new window.OrbitaComparison(before, onResult, tideSettings);
  const createTimePlayback = (...args) => new window.OrbitaTimePlayback(...args);
  const createLocalSimulation = () => new window.OrbitaLocalSimulation();
  const createPlanetRenderer = (options) => new window.OrbitaPlanetRenderer(options);
  const createGalaxyRenderer = () => new window.OrbitaGalaxyRenderer();
  const createGlobeControls = (canvas, options) =>
    new window.OrbitaPlanetRenderer.GlobeControls(canvas, options);
  const createLab = (options) => window.createOrbitaLabUI(options);
  const createGenesis = (options) => window.createOrbitaGenesis(options);

  // New scenarios start on today’s calendar date; old files without an epoch retain J2000.
  const SIMULATION_EPOCH_MS = Date.UTC(2000, 0, 1, 12);
  const simulationDateFormatter = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const simulationClockFormatter = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  function formatSimulationDate(days, epoch) {
    const origin = epoch ? Date.parse(epoch) : SIMULATION_EPOCH_MS;
    const date = new Date(origin + days * MILLISECONDS_PER_DAY);
    if (!Number.isFinite(date.getTime())) {
      // Gregorian dates repeat every 400 years (146097 days), beyond Date's range.
      const cycles = Math.floor(days / 146097);
      const within = new Date(origin + (days - cycles * 146097) * MILLISECONDS_PER_DAY);
      const year = within.getUTCFullYear() + cycles * 400;
      const month = String(within.getUTCMonth() + 1).padStart(2, '0');
      const day = String(within.getUTCDate()).padStart(2, '0');
      return {
        date: `${day}/${month}/${year}`,
        clock: simulationClockFormatter.format(within) + ' UTC aprox.',
        iso: `+${String(year).padStart(6, '0')}-${month}-${day}T${within.toISOString().slice(11)}`,
      };
    }
    return {
      date: simulationDateFormatter.format(date),
      clock: simulationClockFormatter.format(date) + ' UTC aprox.',
      iso: date.toISOString(),
    };
  }

  // Keep a bounded window even when the panel stays open throughout a session.
  function createDiagnostics(session) {
    const panel = document.createElement('pre');
    panel.id = 'diagnostics';
    panel.style.cssText =
      'position:fixed;bottom:5rem;left:1rem;z-index:9999;pointer-events:none;background:#071120ed;color:#cff6ff;padding:12px;border:1px solid #487482;border-radius:8px;font:12px/1.55 monospace';
    document.body.append(panel);
    const samples = new Map();
    let previous;
    let refreshed = -Infinity;

    function record(metric, milliseconds) {
      if (!samples.has(metric)) samples.set(metric, []);
      const values = samples.get(metric);
      values.push(milliseconds);
      if (values.length > 120) values.shift();
    }

    function mean(metric) {
      const values = samples.get(metric);
      return values?.length
        ? values.reduce((sum, value) => sum + value, 0) / values.length
        : undefined;
    }

    function refresh(state) {
      const frame = mean('frame');
      const time = (key) => mean(key)?.toFixed(2) ?? '—';
      const debris = state.bodies.filter((body) => body.debris).length;
      panel.textContent = [
        `${frame ? (1000 / frame).toFixed(1) : '—'} FPS · quadro ${time('frame')} ms`,
        `Desenho ${time('render')} ms · física ${time('physics')} ms`,
        `Cópia ${time('copy')} ms · ΔE/E ${state.energy_error?.toExponential(2) ?? '—'}`,
        `Worker ${time('worker')} ms · comunicação ${time('transfer')} ms`,
        `${state.bodies.length} corpos · ${debris} partículas de detritos`,
        `${diagnostics.stars} estrelas visíveis`,
      ].join('\n');
    }

    const diagnostics = {
      samples,
      record,
      stars: 0,
      wrapRender(draw) {
        return (now = performance.now()) => {
          const start = performance.now();
          draw(now);
          record('render', performance.now() - start);
          if (previous !== undefined && now > previous) record('frame', now - previous);
          previous = now;
          if (session.snapshot && now - refreshed >= 500) {
            refresh(session.snapshot);
            refreshed = now;
          }
        };
      },
    };
    return diagnostics;
  }

  // Each instance owns its mutable state. Controllers receive only the groups they use.
  function createApplicationState() {
    return {
      navigationState: {
        viewMode: 'galaxy',
        selected: null,
        following: false,
        systemRoot: null,
        cameraTransition: null,
        yaw: 0.35,
        pitch: 0.66,
        roll: 0,
        distance: 42,
        targetDistance: 42,
        lastCameraFrame: 0,
      },
      surfaceState: {
        surfaceBody: null,
        surfaceYaw: 0,
        surfacePitch: 0.2,
        surfaceRoll: 0,
        surfaceZoom: 1,
        surfaceFrameKey: '',
        surfaceTour: true,
        surfaceLastNow: 0,
        impactRotation: null,
        focusInterface: false,
      },
      sceneState: {
        width: 0,
        height: 0,
        hits: [],
        trails: new Map(),
        orbitCache: [],
        orbitStamp: -Infinity,
        lastTrail: -Infinity,
        showOrbits: true,
        showLabels: true,
        realScale: false,
        pointers: new Map(),
        drag: null,
        pinched: false,
        compactAnimationTime: 0,
        stellarPreview: null,
        stellarShot: null,
      },
      simulationSession: {
        lastStateAt: 0,
        scenarioGeneration: 0,
        cancelTimeAdvance: null,
        timePlayback: null,
        lastPlaybackUI: 0,
        speedTimer: undefined,
        adaptiveTime: true,
        effectivePlaybackSpeed: null,
        queue: Promise.resolve(),
        online: false,
        snapshot: null,
      },
      galaxyState: {
        galaxyBusy: false,
        initialGalaxyView: true,
        civilizationMap: null,
        switchingSystem: false,
        galaxyTimeOffset: 0,
      },
      comparisonState: {
        orbitComparison: null,
        comparisonTarget: null,
        comparisonTracks: new Map(),
        seenImpacts: new Set(),
        historySignature: '',
      },
    };
  }

  /** @import {TimeJump, Evolve} from '../../types/commands' */
  function createClockController({
    simulationSession,
    galaxyState,
    navigationState,
    surfaceState,
    sceneState,
    localSimulation,
    $,
    planetRenderer,
    AU,
    number,
    genesis,
    labUI,
    smoothRange,
    acceptState,
    cross,
    bodyVisualRadius,
  }) {
    function adaptiveSpeedLimit(snapshot) {
      const base = snapshot.speed;
      if (
        !simulationSession.adaptiveTime ||
        navigationState.viewMode !== 'solar' ||
        ($('surface-dialog').open && surfaceState.impactRotation == null)
      )
        return base;
      const root = snapshot.bodies.find((b) => b.id === navigationState.systemRoot);
      const focus =
        (navigationState.following &&
          snapshot.bodies.find((b) => b.id === navigationState.selected)) ||
        root;
      const center = focus || snapshot.bodies.find((b) => b.id === 'sun');
      if (!center) return base;
      // Brake for the destination before arriving; accelerate only as the camera
      // actually moves away. The same distance serves wheel, pinch and buttons.
      const cameraDistance = Math.max(
        1e-9,
        Math.min(navigationState.distance, navigationState.targetDistance),
      );
      const focal = Math.max(1, Math.min(sceneState.width, sceneState.height)) * 1.16;
      const scale = focal / cameraDistance;
      let limit = base;
      if (center.kind === 'star' || (focus && ['planet', 'moon'].includes(focus.kind))) {
        // Stars also center the system without explicit tracking. Ignore the
        // enlarged map marker so distant stars never slow the overview.
        const radius =
          center.kind === 'star' ? (center.radius / AU) * scale : bodyVisualRadius(center, { scale });
        const detail = smoothRange(8, 120, radius);
        for (const stream of center.impact_streams || []) {
          if (stream.fate === 'fallback' && detail > 0)
            limit = Math.min(limit, stream.duration / (9 * detail));
        }
        const period = Math.abs(getPlanetRenderer().profile(center).period);
        // A detailed globe takes at least a minute per revolution.
        if (detail > 0 && period > 0) limit = Math.min(limit, period / (60 * detail));
      }
      // Give a launched world several seconds to traverse one target radius.
      // This caps the shared playback clock only while the pair is closing.
      for (const source of snapshot.bodies) {
        const small = source.parent && ['asteroid', 'comet'].includes(source.kind);
        if (!small && (!source.disruptive || !['planet', 'moon'].includes(source.kind))) continue;
        const host = snapshot.bodies.find((b) => b.id === source.parent);
        if (!host || !(focus?.id === host.id || focus?.id === source.id)) continue;
        const offset = source.position.map((v, k) => v - host.position[k]);
        const velocity = source.velocity.map((v, k) => v - host.velocity[k]);
        const radii = (Math.hypot(...offset) * AU) / Math.max(host.radius, source.radius);
        if (
          offset.reduce((sum, v, k) => sum + v * velocity[k], 0) < 0 &&
          radii < (small ? 3 : planetRenderer.tideSettings.startRadii)
        ) {
          // Give a nearby projectile a visible approach without slowing a distant orbit.
          const seconds = small ? 2 * smoothRange(8, 90, bodyVisualRadius(host, { scale })) : 5;
          if (seconds > 0)
            limit = Math.min(limit, host.radius / (AU * Math.hypot(...velocity) * seconds));
        }
      }
      for (const body of snapshot.bodies) {
        if (
          root
            ? body.parent !== root.id || body.kind !== 'moon'
            : body.parent || body.kind !== 'planet'
        )
          continue;
        if (body.id === center.id) continue;
        const offset = body.position.map((v, k) => v - center.position[k]);
        const radius = Math.hypot(...offset);
        const pixels = radius * scale;
        // Smooth visibility weights avoid rate jumps at the edge of the view and
        // keep distant catalogue moons from governing a close-up of the planet.
        const visibility =
          smoothRange(4, 20, pixels) * (1 - smoothRange(0.5, 1.2, radius / cameraDistance));
        if (visibility <= 0) continue;
        const velocity = body.velocity.map((v, k) => v - center.velocity[k]);
        const screenSpeed = Math.hypot(...velocity) * scale;
        const angularSpeed =
          radius > 0 ? Math.hypot(...cross(offset, velocity)) / (radius * radius) : 0;
        if (screenSpeed > 0) limit = Math.min(limit, 100 / (screenSpeed * visibility));
        if (angularSpeed > 0)
          limit = Math.min(limit, (2 * Math.PI) / (24 * angularSpeed * visibility));
      }
      return limit;
    }
    localSimulation.playbackSpeed = (snapshot, elapsed) => {
      // A compilação no primeiro acesso pode durar vários segundos. Desconte
      // a espera do relógio automático sem mudar a pausa ou a velocidade salva.
      if (galaxyState.switchingSystem) return 0;
      if (genesis.active) return genesis.rate(snapshot);
      if (sceneState.stellarShot?.playing) return 0;
      const limit = adaptiveSpeedLimit(snapshot);
      const bypass =
        !simulationSession.adaptiveTime ||
        navigationState.viewMode !== 'solar' ||
        ($('surface-dialog').open && surfaceState.impactRotation == null);
      // Braking is immediate to prevent a fast spin on arrival. Recovery is gradual
      // and multiplicative, so going back from minutes/s to days/s feels continuous.
      if (
        bypass ||
        simulationSession.effectivePlaybackSpeed === null ||
        limit <= simulationSession.effectivePlaybackSpeed
      )
        simulationSession.effectivePlaybackSpeed = limit;
      else if (!snapshot.paused)
        simulationSession.effectivePlaybackSpeed = Math.exp(
          Math.log(simulationSession.effectivePlaybackSpeed) +
            (Math.log(limit) - Math.log(simulationSession.effectivePlaybackSpeed)) *
              (1 - Math.exp(-elapsed / 1.2)),
        );
      return simulationSession.effectivePlaybackSpeed;
    };
    function updateAdaptiveTime() {
      if (!simulationSession.snapshot) return;
      const limit = adaptiveSpeedLimit(simulationSession.snapshot);
      const speed = Math.min(limit, simulationSession.effectivePlaybackSpeed ?? limit);
      const active =
        simulationSession.adaptiveTime &&
        navigationState.viewMode === 'solar' &&
        !$('surface-dialog').open;
      const actual = active ? speed : simulationSession.snapshot.speed;
      const formatted =
        actual < 1 / 24
          ? `${number(actual * 1440, 1)} min/s`
          : actual < 1
            ? `${number(actual * 24, 1)} h/s`
            : `${number(actual, 1)} dias/s`;
      $('adaptive-time').checked = simulationSession.adaptiveTime;
      $('effective-speed').textContent = simulationSession.snapshot.paused
        ? 'Pausado'
        : `Efetiva: ${formatted}`;
      $('effective-speed').title = active
        ? 'O zoom e o movimento dos corpos limitam o avanço de todo o sistema.'
        : 'Velocidade manual; adaptação suspensa no laboratório, observatório e galáxia.';
    }

    let toastTimer;
    function toast(message) {
      $('toast').textContent = message;
      $('toast').hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => ($('toast').hidden = true), 4200);
    }
    /**
     * @param {[data: TimeJump, path: 'time-jump'] | [data: Evolve, path?: 'lab-action']} args
     */
    async function advanceTimeInWorker(...args) {
      const [data, command] = args;
      const path = command ?? 'lab-action';
      const seconds = data.replaySeconds ?? 0;
      if (!Number.isFinite(seconds) || seconds < 0 || seconds > 3600 || (seconds > 0 && seconds < 1))
        throw new Error('A reprodução deve durar de 1 segundo a 60 minutos.');
      const replay = seconds > 0;
      const snapshot = localSimulation.request('state');
      let worker;
      let url;
      let timer;
      let release;
      const releaseFrame = () => release?.();
      let closed = false;
      let rejectWorker;
      const cancellation = new Error('Avanço cancelado pela troca de cenário.');
      simulationSession.cancelTimeAdvance = () => {
        closed = true;
        rejectWorker?.(cancellation);
        releaseFrame();
      };
      let skip = false;
      let previousPercent = 0;
      const fields = ['game-years', 'game-time-mode', 'game-replay-duration', 'game-replay-unit'];
      const disabled = fields.map((id) => $(id).disabled);
      fields.forEach((id) => ($(id).disabled = true));
      $('game-time-progress').hidden = false;
      $('game-time-bar').value = 0;
      $('game-time-status').textContent = replay ? 'Preparando evolução…' : 'Calculando avanço…';
      $('game-time-skip').hidden = !replay;
      $('game-time-skip').onclick = () => {
        skip = true;
        simulationSession.timePlayback = null;
        planetRenderer.playbackRotation = null;
        clearTimeout(timer);
        releaseFrame();
        $('game-time-skip').hidden = true;
      };
      const progress = (value) => {
        $('game-time-bar').value = value.percent;
        if (value.percent % 10 === 0)
          $('game-time-status').textContent =
            `${number(value.percent, 0)}% · ${number((data.years * value.percent) / 100, 0)} de ${number(data.years, 0)} anos`;
        if (path === 'time-jump')
          $('galaxy-step').textContent = `Avançando · ${number(value.percent, 0)}%`;
        else labUI.progress(value);
      };
      const showFrame = async (frame, ready = () => {}) => {
        if (closed) throw cancellation;
        if (skip) {
          ready();
          progress(frame.progress);
          return;
        }
        if (!simulationSession.timePlayback)
          simulationSession.timePlayback = createTimePlayback(
            snapshot,
            data.years,
            seconds,
            getPlanetRenderer().profile,
            planetRenderer.reducedMotion,
          );
        const duration = seconds * 10 * (frame.progress.percent - previousPercent);
        previousPercent = frame.progress.percent;
        acceptState(
          simulationSession.timePlayback.begin(frame.state, performance.now(), duration),
          true,
        );
        planetRenderer.playbackRotation = simulationSession.timePlayback.rotation;
        // Calculate the following snapshot while the current transition is drawn.
        ready();
        await new Promise((resolve) => {
          release = resolve;
          timer = setTimeout(resolve, duration);
        });
        release = null;
        if (closed) throw cancellation;
        if (!skip && simulationSession.timePlayback) {
          simulationSession.timePlayback.sample(simulationSession.timePlayback.started + duration);
          simulationSession.snapshot = simulationSession.timePlayback.finish();
        }
        progress(frame.progress);
      };
      try {
        if (typeof Worker !== 'undefined' && getTimeWorker()) {
          try {
            url = URL.createObjectURL(new Blob([getTimeWorker()], { type: 'text/javascript' }));
            worker = new Worker(url);
          } catch {
            if (url) URL.revokeObjectURL(url);
            url = null;
          }
        }
        if (!worker) {
          // Use an isolated engine so failures preserve the original scenario here too.
          const simulation = createLocalSimulation();
          simulation.request('resume', snapshot);
          simulation.request('tides', localSimulation.tideSettings);
          simulation.onTimeProgress = progress;
          if (replay) return await simulation.replayYears(path, data, showFrame);
          if (command === 'time-jump') return simulation.request('time-jump', data);
          return simulation.request('lab-action', data);
        }
        return await new Promise((resolve, reject) => {
          rejectWorker = reject;
          const record = !replay && localSimulation.recordTiming;
          let frames = Promise.resolve();
          worker.onmessage = async (event) => {
            if (closed) return;
            const result = event.data;
            try {
              if (result.frame) {
                frames = frames.then(() =>
                  showFrame(result.frame, () => worker.postMessage({ nextFrame: true })),
                );
                frames.catch(reject);
                return;
              }
              if (result.progress) {
                progress(result.progress);
                return;
              }
              if (result.error) reject(new Error(result.error));
              else {
                if (record && Number.isFinite(result.workerMs)) {
                  record('worker', result.workerMs);
                  // Includes startup, queueing and structured cloning in both directions.
                  record('transfer', Math.max(0, performance.now() - sent - result.workerMs));
                }
                await frames;
                resolve(result.state);
              }
            } catch (error) {
              reject(error);
            }
          };
          worker.onerror = () =>
            reject(
              new Error(
                'Não foi possível concluir o avanço do tempo. O cenário anterior foi preservado.',
              ),
            );
          const sent = record ? performance.now() : 0;
          worker.postMessage({
            ...(record && { measure: true }),
            state: snapshot,
            data,
            path,
            replay,
            tideSettings: localSimulation.tideSettings,
          });
        });
      } catch (error) {
        acceptState(snapshot, true);
        throw error;
      } finally {
        closed = true;
        simulationSession.cancelTimeAdvance = null;
        releaseFrame();
        clearTimeout(timer);
        worker?.terminate();
        if (url) URL.revokeObjectURL(url);
        simulationSession.timePlayback = null;
        planetRenderer.playbackRotation = null;
        fields.forEach((id, i) => ($(id).disabled = disabled[i]));
        $('game-time-progress').hidden = true;
        $('game-time-skip').onclick = null;
        if (path === 'time-jump') $('galaxy-step').textContent = 'Avançar tempo';
      }
    }

    return { updateAdaptiveTime, toast, advanceTimeInWorker, adaptiveSpeedLimit };
  }

  function createSimulationController({
    simulationSession,
    galaxyState,
    comparisonState,
    navigationState,
    sceneState,
    localSimulation,
    $,
    planetRenderer,
    number,
    simulationCalendar,
    genesis,
    labUI,
    updateAdaptiveTime,
    toast,
    advanceTimeInWorker,
    buildList,
    updateSystemNavigation,
    updateInspector,
    trailWindowDays,
    stopOrbitComparison,
    updateImpactHistory,
    enterGalaxy,
    updateGalaxyTime,
    updateCivilization,
  }) {
    /** @overload
     * @param {...import('../../types/commands').ScreenCommand} args
     * @returns {Promise<import('../../types/simulation').SimulationState>} */
    function api(path, data = {}, options = {}) {
      const replacing = path === 'reset' || path === 'load' || path === 'stellar-undo';
      if (replacing) {
        // Invalidate even a jump still waiting for its turn in the command queue.
        simulationSession.scenarioGeneration++;
        simulationSession.cancelTimeAdvance?.();
        clearTimeout(simulationSession.speedTimer);
      }
      const generation = simulationSession.scenarioGeneration;
      const result = simulationSession.queue.then(async () => {
        const jump = path === 'time-jump' || (path === 'lab-action' && data.action === 'game_evolve');
        const checkScenario = () => {
          if (generation !== simulationSession.scenarioGeneration)
            throw new Error('Avanço cancelado pela troca de cenário.');
        };
        if (jump) checkScenario();
        if (
          path === 'lab-action' ||
          path === 'time-jump' ||
          path === 'stellar' ||
          path === 'stellar-launch'
        )
          stopOrbitComparison();
        let payload;
        if (jump) {
          const advanced = await advanceTimeInWorker(data, path);
          checkScenario();
          payload = localSimulation.request('resume', advanced);
        } else payload = localSimulation.request(path, data);
        if (path === 'collision-launch')
          planetRenderer.prepareCollision(
            payload.bodies.find((body) => body.id === data.target),
            payload.bodies.find((body) => body.id === data.source),
          );
        if (path === 'tides') planetRenderer.tideSettings = { ...localSimulation.tideSettings };
        if (replacing) {
          genesis.close();
          simulationSession.effectivePlaybackSpeed = null;
          stopOrbitComparison();
          if (!options.keepLabUndo) labUI.resetUndo();
          sceneState.trails.clear();
          sceneState.lastTrail = -Infinity;
          sceneState.orbitCache = [];
          sceneState.orbitStamp = -Infinity;
          sceneState.hits = [];
          navigationState.cameraTransition = null;
        }
        if (path === 'load' && options.playback)
          payload = localSimulation.request('control', options.playback);
        // A new step or speed command supersedes any close-up of the previous
        // interval. Only the dedicated formation button requests a disk replay.
        if (
          path === 'lab-step' ||
          path === 'collision-launch' ||
          (path === 'control' && 'speed' in data)
        )
          planetRenderer.stopLunarPlayback();
        acceptState(
          payload,
          jump || options.skipPresentation || replacing,
          options.replayDisk,
          replacing,
        );
        return payload;
      });
      simulationSession.queue = result.catch(() => {});
      return result;
    }
    function setConnection(value) {
      if (simulationSession.online === value && $('connection').textContent !== 'Conectando…') return;
      simulationSession.online = value;
      $('connection').textContent = value ? 'Simulação local · standalone' : 'Simulação interrompida';
      $('connection').classList.toggle('offline', !value);
    }
    async function poll() {
      // A troca solicita o estado assim que a cena estiver pronta. Enquanto
      // isso, evite clonar o catálogo e reconstruir os painéis sob o diálogo.
      if (galaxyState.switchingSystem) {
        setTimeout(poll, 55);
        return;
      }
      try {
        await api('state');
        if (galaxyState.initialGalaxyView) {
          galaxyState.initialGalaxyView = false;
          enterGalaxy();
        }
        setConnection(true);
      } catch {
        setConnection(false);
      }
      setTimeout(poll, simulationSession.online ? 55 : 1800);
    }
    function acceptState(next, suppressImpacts = false, replayDisk = false, replacing = false) {
      const newImpacts = (next.events || []).filter((e) => !comparisonState.seenImpacts.has(e.id));
      if (suppressImpacts) {
        comparisonState.seenImpacts.clear();
        comparisonState.historySignature = '';
      }
      if (simulationSession.snapshot && !suppressImpacts) {
        for (const event of newImpacts) {
          if (navigationState.selected === event.removed) navigationState.selected = event.survivor;
          if (navigationState.systemRoot === event.removed) {
            const survivor = next.bodies.find((b) => b.id === event.survivor);
            navigationState.systemRoot = survivor?.kind === 'planet' ? survivor.id : null;
            if (!navigationState.systemRoot) {
              navigationState.following = false;
              navigationState.targetDistance = 42;
            }
          }
        }
        if (newImpacts.length) {
          const e = newImpacts.at(-1);
          toast(
            `${e.names[1]} colidiu com ${e.names[0]} · ${number(e.speed_kms, 1)} km/s${e.second_survivor ? ' · ambos sobreviveram' : ''}`,
          );
        }
      }
      for (const e of next.events || []) comparisonState.seenImpacts.add(e.id);
      if (comparisonState.seenImpacts.size > 200)
        comparisonState.seenImpacts = new Set((next.events || []).map((e) => e.id));
      const changed =
        replacing ||
        !simulationSession.snapshot ||
        next.revision !== simulationSession.snapshot.revision ||
        next.bodies.map((b) => b.id).join() !==
          simulationSession.snapshot.bodies.map((b) => b.id).join();
      if (simulationSession.snapshot && next.time < simulationSession.snapshot.time) {
        sceneState.trails.clear();
        sceneState.lastTrail = -Infinity;
      }
      const silent = suppressImpacts || !simulationSession.snapshot;
      planetRenderer.observeImpacts(
        next,
        silent,
        silent || genesis.active || !simulationSession.adaptiveTime,
        simulationSession.snapshot?.bodies,
        replayDisk ? simulationSession.snapshot?.time : undefined,
      );
      simulationSession.snapshot = next;
      simulationSession.lastStateAt = performance.now();
      if (changed) {
        if (!simulationSession.snapshot.bodies.some((b) => b.id === navigationState.selected)) {
          navigationState.selected = null;
          navigationState.following = false;
        }
        if (
          navigationState.systemRoot &&
          !simulationSession.snapshot.bodies.some((b) => b.id === navigationState.systemRoot)
        )
          navigationState.systemRoot = null;
        buildList();
        sceneState.orbitStamp = -Infinity;
        const ids = new Set(simulationSession.snapshot.bodies.map((b) => b.id));
        for (const id of sceneState.trails.keys()) if (!ids.has(id)) sceneState.trails.delete(id);
      }
      updateSystemNavigation();
      updateImpactHistory();
      const calendar = simulationCalendar(simulationSession.snapshot.time);
      $('sim-date').textContent = calendar.date;
      $('sim-date').dateTime = calendar.iso;
      $('sim-date').title =
        `Início do cenário: ${simulationCalendar(0).date}. Posições orbitais aproximadas.`;
      $('sim-clock').textContent = calendar.clock;
      $('sim-time').textContent = `Dia ${number(simulationSession.snapshot.time, 1)} da simulação`;
      $('pause').textContent = simulationSession.snapshot.paused ? '▶' : 'Ⅱ';
      $('pause').setAttribute(
        'aria-label',
        simulationSession.snapshot.paused ? 'Retomar simulação' : 'Pausar simulação',
      );
      $('speed-value').textContent = `${number(simulationSession.snapshot.speed, 1)} dias / s`;
      if (document.activeElement !== $('speed'))
        $('speed').value = (Math.log(simulationSession.snapshot.speed / 0.1) / Math.log(3650)) * 100;
      updateAdaptiveTime();
      $('engine').textContent = simulationSession.snapshot.engine;
      $('energy').textContent = `ΔE/E ${simulationSession.snapshot.energy_error.toExponential(1)}`;
      $('energy').title =
        'Variação relativa da energia dos corpos dinâmicos. A referência é redefinida após edições e fusões; energia de impacto é dissipada.';
      updateInspector();
      labUI.update();
      updateGalaxyTime();
      updateCivilization();
      if (comparisonState.orbitComparison) {
        $('comparison-status').textContent = simulationSession.snapshot.paused
          ? 'Simulação pausada: retome o tempo para acumular o efeito.'
          : 'O desvio cresce com o tempo. As elipses solares pontilhadas são apenas referência.';
        comparisonState.orbitComparison.model.update(simulationSession.snapshot);
      }
      const now = performance.now();
      if (now - sceneState.lastTrail > 90 && !simulationSession.snapshot.paused) {
        for (const b of simulationSession.snapshot.bodies) {
          if (!sceneState.trails.has(b.id)) sceneState.trails.set(b.id, []);
          const trail = sceneState.trails.get(b.id);
          const windowDays = trailWindowDays(b);
          const previous = trail.at(-1);
          if (previous && simulationSession.snapshot.time - previous.time > windowDays * 0.15)
            trail.length = 0;
          while (trail.length && trail[0].time < simulationSession.snapshot.time - windowDays)
            trail.shift();
          if (!previous || previous.time !== simulationSession.snapshot.time)
            trail.push({
              p: [...b.position],
              time: simulationSession.snapshot.time,
              root: navigationState.systemRoot
                ? [
                    ...simulationSession.snapshot.bodies.find(
                      (x) => x.id === navigationState.systemRoot,
                    ).position,
                  ]
                : null,
            });
          if (trail.length > 180) trail.splice(0, trail.length - 180);
        }
        sceneState.lastTrail = now;
      }
    }

    return { acceptState, api, poll };
  }

  function createNavigationController({
    simulationSession,
    navigationState,
    sceneState,
    $,
    exoplanetSystem,
    currentSystemName,
    AU,
    EARTH,
    number,
    compact,
    kinds,
    camera,
    reducedEffects,
    toast,
    api,
    home,
    selectGalaxyStar,
  }) {
    function normalizeSearch(value) {
      return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('pt-BR')
        .trim();
    }
    function buildList() {
      $('body-list').replaceChildren();
      const query = normalizeSearch($('body-search').value);
      const bodies = query
        ? (simulationSession.snapshot?.bodies || []).filter((b) =>
            normalizeSearch(b.name).includes(query),
          )
        : viewBodies();
      $('body-search-status').hidden = !query;
      $('body-search-status').textContent = query
        ? bodies.length
          ? number(bodies.length, 0) +
            ' ' +
            (bodies.length === 1 ? 'resultado' : 'resultados') +
            ' em todo o sistema estelar'
          : 'Nenhum corpo encontrado. Tente outro nome ou limpe a busca.'
        : '';
      for (const b of bodies) {
        const row = document.createElement('button');
        row.className = 'body-row' + (b.id === navigationState.selected ? ' active' : '');
        row.setAttribute('aria-label', `Selecionar ${b.name}`);
        const dot = document.createElement('span');
        dot.className = 'body-dot';
        dot.style.background = b.color;
        const name = document.createElement('span');
        name.className = 'name';
        name.textContent = b.name;
        if (query) {
          const parent = simulationSession.snapshot.bodies.find((body) => body.id === b.parent);
          const detail = document.createElement('small');
          detail.className = 'body-search-context';
          detail.textContent = parent ? 'Lua de ' + parent.name : kinds[b.kind] || 'Corpo celeste';
          name.append(detail);
          row.setAttribute('aria-label', 'Selecionar ' + b.name + ', ' + detail.textContent);
        }
        const mass = document.createElement('span');
        mass.className = 'mass';
        mass.textContent = b.mass_unknown ? '—' : compact(b.mass / EARTH);
        row.append(dot, name, mass);
        row.onclick = () => selectBody(b.id);
        $('body-list').append(row);
      }
    }
    function sceneOrigin(snapshot = simulationSession.snapshot) {
      const sun = snapshot?.bodies.find((b) => b.id === 'sun');
      if (sun) return sun.position;
      const frame = snapshot?.reference_frame;
      return frame
        ? frame.position.map((p, k) => p + frame.velocity[k] * (snapshot.time - frame.time))
        : [0, 0, 0];
    }
    function viewBodies() {
      if (!simulationSession.snapshot) return [];
      if (!navigationState.systemRoot)
        return simulationSession.snapshot.bodies.filter((b) => !b.parent || b.impact_origin?.birth_a);
      const root = simulationSession.snapshot.bodies.find((b) => b.id === navigationState.systemRoot);
      const departing = new Set(
        (simulationSession.snapshot.events || [])
          .filter((e) => e.survivor === navigationState.systemRoot && e.second_survivor)
          .map((e) => e.second_survivor),
      );
      return simulationSession.snapshot.bodies.filter(
        (b) =>
          b.id === navigationState.systemRoot ||
          b.parent === navigationState.systemRoot ||
          (root &&
            departing.has(b.id) &&
            Math.hypot(...b.position.map((x, k) => x - root.position[k])) <
              2 * navigationState.distance),
      );
    }
    function updateSystemNavigation() {
      const root = simulationSession.snapshot?.bodies.find(
        (b) => b.id === navigationState.systemRoot,
      );
      $('system-nav').hidden = false;
      $('fit-moons').hidden = !root;
      $('scene-title').hidden = true;
      $('system-title').textContent = root
        ? root.name === 'Terra'
          ? 'Sistema da Terra'
          : `Sistema de ${root.name}`
        : currentSystemName()
          ? `Sistema de ${currentSystemName()}`
          : simulationSession.snapshot.bodies.some((b) => b.id === 'sun')
            ? 'Sistema Solar'
            : 'Cenário sem Sol';
      $('scene-subtitle').textContent = currentSystemName()
        ? 'Exoplanetas reais · aparência e ambiente ilustrativos'
        : simulationSession.snapshot.bodies.some((b) => b.id === 'sun')
          ? 'Um sistema. Infinitas possibilidades.'
          : 'Sem Sol · gravidade apenas dos corpos restantes';
      $('back-solar').textContent = !root
        ? '← Galáxia'
        : currentSystemName()
          ? `← ${currentSystemName()}`
          : simulationSession.snapshot.bodies.some((b) => b.id === 'sun')
            ? '← Sistema Solar'
            : '← Visão geral';
      $('count').textContent = root
        ? `${viewBodies().length} corpos`
        : `${simulationSession.snapshot.bodies.length} corpos`;
      $('open-add').textContent = root ? '＋ Adicionar lua' : '＋ Adicionar corpo';
      if (!root) {
        $('system-name').textContent = currentSystemName()
          ? `Sistema de ${currentSystemName()}`
          : simulationSession.snapshot.bodies.some((b) => b.id === 'sun')
            ? 'Sistema Solar'
            : 'Cenário sem Sol';
        $('system-description').textContent =
          simulationSession.snapshot.bodies.filter((b) => b.kind === 'planet').length +
          ' planetas · explorar sistema';
      }
      if (root) {
        const moons = viewBodies().filter((b) => b.parent === root.id).length;
        $('system-name').textContent =
          root.name === 'Terra' ? 'Sistema da Terra' : `Sistema de ${root.name}`;
        $('system-description').textContent =
          moons === 0
            ? 'Sem luas · adicione a primeira'
            : `${moons} ${moons === 1 ? 'satélite natural' : 'satélites naturais'}`;
      }
    }
    function systemDistance(root, all = false) {
      const distances = simulationSession.snapshot.bodies
        .filter(
          (b) => b.parent === root.id && (all || !b.catalog || b.kepler?.a * AU < root.radius * 100),
        )
        .map((b) => Math.hypot(...b.position.map((v, k) => v - root.position[k])));
      return (
        Math.max(0.0004, (root.radius / AU) * 90, ...distances.map((r) => r * 4.2)) *
        (sceneState.width < 760 ? 1.2 : 1)
      );
    }
    function navigationSpeed(speed) {
      clearTimeout(simulationSession.speedTimer);
      if (simulationSession.snapshot)
        api('control', { speed }).catch((error) => toast(error.message));
    }
    function beginCameraTransition(target, toYaw, toPitch) {
      const angle = Math.atan2(
        Math.sin(toYaw - navigationState.yaw),
        Math.cos(toYaw - navigationState.yaw),
      );
      navigationState.cameraTransition = {
        started: performance.now(),
        distance: Math.max(0.0001, navigationState.distance),
        offset: camera.center.map((v, k) => v - target[k]),
        yaw: navigationState.yaw,
        pitch: navigationState.pitch,
        angle,
        toPitch,
      };
      if (reducedEffects) {
        camera.center = [...target];
        navigationState.distance = navigationState.targetDistance;
        navigationState.yaw += angle;
        navigationState.pitch = toPitch;
        navigationState.cameraTransition = null;
      }
    }
    function enterSystem(id) {
      if (navigationState.viewMode === 'galaxy') return;
      const root = simulationSession.snapshot.bodies.find((b) => b.id === id);
      if (!root) return;
      if (navigationState.systemRoot !== id) navigationSpeed(2);
      $('body-search').value = '';
      navigationState.systemRoot = id;
      navigationState.selected = id;
      navigationState.following = false;
      navigationState.targetDistance = systemDistance(root);
      // Follow the moving reference frame exactly at lunar scale.
      beginCameraTransition(root.position, 0.35, 0.7);
      sceneState.trails.clear();
      sceneState.lastTrail = -Infinity;
      sceneState.orbitStamp = -Infinity;
      updateSystemNavigation();
      buildList();
      updateInspector();
    }
    function showBodies(open) {
      document.body.classList.toggle('bodies-open', open);
      $('toggle-bodies').setAttribute('aria-expanded', String(open));
    }
    $('toggle-bodies').onclick = () =>
      showBodies($('toggle-bodies').getAttribute('aria-expanded') !== 'true');
    function selectBody(id) {
      showBodies(false);
      if (navigationState.viewMode === 'galaxy') {
        selectGalaxyStar(id);
        return;
      }
      const body = simulationSession.snapshot.bodies.find((b) => b.id === id);
      if (!body) return;
      if (body.kind === 'planet' && navigationState.systemRoot !== id) {
        enterSystem(id);
        return;
      }
      if (body.parent && body.parent !== navigationState.systemRoot) enterSystem(body.parent);
      else if (
        navigationState.systemRoot &&
        body.id !== navigationState.systemRoot &&
        body.parent !== navigationState.systemRoot
      ) {
        home();
      }
      navigationState.selected = id;
      navigationState.following = false;
      buildList();
      updateSystemNavigation();
      updateInspector();
    }
    function updateInspector() {
      const b = simulationSession.snapshot?.bodies.find((b) => b.id === navigationState.selected);
      $('inspector').hidden = !b;
      if (!b) return;
      const sun =
        simulationSession.snapshot.bodies.find((x) => x.id === b.parent) ||
        simulationSession.snapshot.bodies.find((x) => x.id === 'sun');
      const origin = sun?.position || sceneOrigin();
      const velocity = sun?.velocity ||
        simulationSession.snapshot.reference_frame?.velocity || [0, 0, 0];
      const radius = Math.hypot(...b.position.map((v, k) => v - origin[k]));
      const speed = auPerDayToKmPerSecond(Math.hypot(...b.velocity.map((v, k) => v - velocity[k])));
      $('object-name').textContent = b.name;
      $('object-kind').textContent = b.catalog
        ? 'Lua · órbita kepleriana de catálogo'
        : kinds[b.kind] || 'Corpo celeste';
      if (b.impact_origin?.birth_a)
        $('object-kind').textContent =
          'Lua de impacto · formação no dia ' + number(b.impact_origin.formed, 2);
      if (b.kind === 'star')
        $('object-kind').textContent = 'Estrela · ' + getExoplanets().stellarInfo(b).label;
      $('object-dot').style.background = b.color;
      const values = [
        ['Massa', b.mass_unknown ? 'Não catalogada' : `${compact(b.mass / EARTH)} Terras`],
        ['Raio físico', b.radius_unknown ? 'Não catalogado' : `${number(b.radius, 1)} km`],
        [
          b.parent ? 'Distância ao planeta' : sun ? `Distância a ${sun.name}` : 'Distância à origem',
          b.parent ? `${number(radius * AU, 0)} km` : `${number(radius, 3)} UA`,
        ],
        ['Velocidade relativa', `${number(speed, 2)} km/s`],
      ];
      $('object-data').replaceChildren(
        ...values.map(([label, value]) => {
          const row = document.createElement('div');
          const dt = document.createElement('dt');
          const dd = document.createElement('dd');
          dt.textContent = label;
          dd.textContent = value;
          row.append(dt, dd);
          return row;
        }),
      );
      $('open-system').hidden = !(b.kind === 'planet' && !navigationState.systemRoot);
      $('open-system').textContent = `◉ Explorar sistema de ${b.name}`;
      $('remove').hidden = false;
      $('remove').textContent =
        b.id === 'sun' && b.kind === 'star' && !currentSystemName()
          ? '☀ Remover o Sol'
          : b.kind === 'star'
            ? '☀ Remover estrela'
            : 'Remover corpo';
      const sample = exoplanetSystem(simulationSession.snapshot.system_id);
      const record = sample?.planets.find((p) => p.name === b.name);
      if (record) {
        const row = document.createElement('div');
        const dt = document.createElement('dt');
        const dd = document.createElement('dd');
        dt.textContent = 'Dados de referência';
        dd.textContent =
          `Período: ${number(record.period_days, 3)} dias · massa ${record.mass_kind === 'minimum' ? 'mínima' : record.mass_kind === 'estimated' ? 'estimada' : 'medida'} · raio ${record.radius_kind === 'estimated' ? 'estimado' : 'medido'}. Cores, superfície e ambiente ilustrativos.` +
          (record.note ? ' ' + record.note : '');
        row.append(dt, dd);
        $('object-data').append(row);
      }
      $('explore-close').hidden = b.id !== 'sun' && !['planet', 'moon'].includes(b.kind);
      $('follow').textContent = navigationState.following
        ? '◎ Acompanhando · parar'
        : '◎ Acompanhar corpo';
    }

    // Perspective projection of actual XYZ coordinates; scene scale never changes the physics.

    return {
      buildList,
      updateSystemNavigation,
      updateInspector,
      viewBodies,
      sceneOrigin,
      navigationSpeed,
      beginCameraTransition,
      selectBody,
      systemDistance,
      enterSystem,
    };
  }

  function createProjectionController({
    skyHost,
    planetRenderer,
    sceneState,
    navigationState,
    simulationSession,
    canvas,
    ctx,
    G,
    camera,
    bodyVisualRadius,
    bodyDisplayPosition,
  }) {
    function resize() {
      sceneState.width = window.innerWidth;
      sceneState.height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      // Reatribuir a mesma dimensão também apaga o quadro pausado do cinema.
      const width = Math.floor(sceneState.width * dpr);
      const height = Math.floor(sceneState.height * dpr);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    window.addEventListener('resize', resize);
    resize();
    function project(point) {
      const x = point[0] - camera.center[0];
      const y = point[1] - camera.center[1];
      const z = point[2] - camera.center[2];
      const horizontal = Math.cos(navigationState.yaw) * x - Math.sin(navigationState.yaw) * y;
      const ry = Math.sin(navigationState.yaw) * x + Math.cos(navigationState.yaw) * y;
      const vertical = Math.cos(navigationState.pitch) * z - Math.sin(navigationState.pitch) * ry;
      const rx =
        Math.cos(navigationState.roll) * horizontal - Math.sin(navigationState.roll) * vertical;
      const up =
        Math.sin(navigationState.roll) * horizontal + Math.cos(navigationState.roll) * vertical;
      const depth =
        navigationState.distance -
        (Math.cos(navigationState.pitch) * ry + Math.sin(navigationState.pitch) * z);
      if (depth <= navigationState.distance * 0.005) return null;
      const scale = camera.focal / depth;
      return { x: camera.sx + rx * scale, y: camera.sy - up * scale, scale, depth };
    }
    function drawSphere(body, material, progress, mass, lane) {
      const screen = project(bodyDisplayPosition(body));
      if (!screen) return;
      const radius = bodyVisualRadius(body, screen);
      const remaining = 1 - progress;
      const x = screen.x - radius * 0.32 - remaining * Math.min(sceneState.width * 0.45, 380);
      const y =
        screen.y -
        radius * 0.22 -
        remaining * Math.min(sceneState.height * 0.33, 240) * (1 - lane * 0.35);
      ctx.save();
      ctx.fillStyle = { water: '#67caff', co2: '#ffc17c', oxygen: '#99f5ea', nitrogen: '#c6adff' }[
        material
      ];
      ctx.globalAlpha = Math.min(1, remaining * 8);
      ctx.beginPath();
      ctx.arc(x, y, (2 + 0.055 * Math.log10(mass) ** 2) * (1 + 0.3 * remaining), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    function line(points, color, lineWidth = 1) {
      ctx.beginPath();
      let started = false;
      for (const p of points) {
        const screen = project(p);
        if (
          !screen ||
          Math.abs(screen.x) > sceneState.width * 15 ||
          Math.abs(screen.y) > sceneState.height * 15
        ) {
          started = false;
          continue;
        }
        if (!started) {
          ctx.moveTo(screen.x, screen.y);
          started = true;
        } else ctx.lineTo(screen.x, screen.y);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
    const cross = (a, b) => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
    // Keep less than one revolution, even when simulated years pass rapidly.
    function trailWindowDays(body) {
      const parent = simulationSession.snapshot.bodies.find((b) => b.id === (body.parent || 'sun'));
      if (!parent || parent.id === body.id) return 365;
      if (body.catalog && body.kepler?.period) return Math.min(36500, body.kepler.period * 0.7);
      const r = Math.hypot(...body.position.map((v, k) => v - parent.position[k]));
      const v2 = body.velocity.reduce((sum, v, k) => sum + (v - parent.velocity[k]) ** 2, 0);
      const mu = G * (parent.mass + body.mass);
      const inverseA = 2 / r - v2 / mu;
      if (!(inverseA > 0) || !Number.isFinite(inverseA)) return 365;
      const period = 2 * Math.PI * Math.sqrt((1 / inverseA) ** 3 / mu);
      return Math.min(36500, period * 0.7);
    }
    function orbitPoints(body, sun) {
      if (!sun) return [];
      if (body.catalog && body.kepler) {
        const o = body.kepler;
        const result = [];
        for (let j = 0; j <= 64; j++) {
          const angle = (j / 64) * 2 * Math.PI;
          const x = o.a * (Math.cos(angle) - o.e);
          const y = o.a * Math.sqrt(1 - o.e * o.e) * Math.sin(angle);
          result.push(o.u.map((u, k) => sun.position[k] + x * u + y * o.v[k]));
        }
        return result;
      }
      const relativePosition = body.position.map((v, k) => v - sun.position[k]);
      const relativeVelocity = body.velocity.map((x, k) => x - sun.velocity[k]);
      const radius = Math.hypot(...relativePosition);
      const angularMomentum = cross(relativePosition, relativeVelocity);
      const momentumMagnitude = Math.hypot(...angularMomentum);
      const gravitationalParameter = G * (sun.mass + body.mass);
      if (radius < 1e-8 || momentumMagnitude < 1e-12) return [];
      const velocityCrossMomentum = cross(relativeVelocity, angularMomentum);
      const eccentricityVector = velocityCrossMomentum.map(
        (x, k) => x / gravitationalParameter - relativePosition[k] / radius,
      );
      const eccentricity = Math.hypot(...eccentricityVector);
      if (eccentricity >= 0.999 || !Number.isFinite(eccentricity)) return [];
      const periapsisAxis =
        eccentricity > 1e-6
          ? eccentricityVector.map((x) => x / eccentricity)
          : relativePosition.map((x) => x / radius);
      const normal = angularMomentum.map((x) => x / momentumMagnitude);
      const transverseAxis = cross(normal, periapsisAxis);
      const semiLatusRectum = (momentumMagnitude * momentumMagnitude) / gravitationalParameter;
      const result = [];
      for (let j = 0; j <= 240; j++) {
        const angle = (j / 240) * 2 * Math.PI;
        const rr = semiLatusRectum / (1 + eccentricity * Math.cos(angle));
        result.push(
          periapsisAxis.map(
            (x, k) =>
              sun.position[k] + rr * (x * Math.cos(angle) + transverseAxis[k] * Math.sin(angle)),
          ),
        );
      }
      return result;
    }
    function background() {
      ctx.fillStyle = '#080c15';
      ctx.fillRect(0, 0, sceneState.width, sceneState.height);
      const glow = ctx.createRadialGradient(
        sceneState.width * 0.64,
        sceneState.height * 0.44,
        0,
        sceneState.width * 0.64,
        sceneState.height * 0.44,
        sceneState.width * 0.65,
      );
      glow.addColorStop(0, '#0b1426');
      glow.addColorStop(0.6, '#060b18');
      glow.addColorStop(1, '#030610');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, sceneState.width, sceneState.height);
      getPlanetRenderer().drawStarfield(
        ctx,
        sceneState.width,
        sceneState.height,
        planetRenderer.reducedMotion ? 0 : navigationState.yaw,
        planetRenderer.reducedMotion ? 0 : navigationState.pitch,
        1,
        true,
        skyHost(),
      );
    }
    function rgba(hex, alpha) {
      return `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${alpha})`;
    }
    function bodyLight(body) {
      const sun = simulationSession.snapshot?.bodies.find((b) => b.id === 'sun');
      if (!sun || sun.id === body.id) return null;
      const direction = sun.position.map((v, k) => v - body.position[k]);
      const length = Math.hypot(...direction);
      return length > 1e-12 ? direction.map((v) => v / length) : null;
    }

    return {
      cross,
      trailWindowDays,
      rgba,
      bodyLight,
      project,
      line,
      orbitPoints,
      background,
      drawSphere,
      resize,
    };
  }

  function createCompactBodyPainter(rgba) {
    // Compact-object artwork uses the projected core radius as its unit.
    function compactGlow(g, x, y, size, stops) {
      const gradient = g.createRadialGradient(x, y, 0, x, y, size);
      for (const [at, color] of stops) gradient.addColorStop(at, color);
      g.fillStyle = gradient;
      g.fillRect(x - size, y - size, size * 2, size * 2);
    }
    function drawAccretionDisk(g, color, phase) {
      g.rotate(-0.24);
      compactGlow(g, 0, 0, 4.8, [
        [0, rgba(color, 0.34)],
        [0.42, rgba(color, 0.13)],
        [1, rgba(color, 0)],
      ]);
      const disk = g.createLinearGradient(-3.9, 0, 3.9, 0);
      disk.addColorStop(0, rgba(color, 0.12));
      disk.addColorStop(0.23, '#fff1c9');
      disk.addColorStop(0.46, color);
      disk.addColorStop(1, rgba(color, 0.25));
      // The far side bends above and below the silhouette.
      for (const side of [-1, 1]) {
        for (let i = 0; i < 8; i++) {
          const u = i / 7;
          g.strokeStyle = rgba(color, 0.5 * (1 - u) + 0.05);
          g.lineWidth = 0.12;
          g.beginPath();
          g.moveTo(-2.35, 0.02);
          g.bezierCurveTo(-1.12, 0, -1.48, side * (1.45 + u * 0.73), 0, side * (1.22 + u * 0.54));
          g.bezierCurveTo(1.32, side * (1.24 + u * 0.65), 1.16, 0, 2.25, 0.01);
          g.stroke();
        }
      }
      g.fillStyle = '#030409';
      g.beginPath();
      g.arc(0, 0, 1.06, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#ffe7bc';
      g.lineWidth = 0.045;
      g.stroke();
      // Draw the rear half outside the shadow, then the near half across it.
      g.strokeStyle = disk;
      for (let i = 0; i < 18; i++) {
        const u = i / 17;
        const a = 1.17 + 2.7 * u;
        const h = 0.18 + 0.37 * u;
        const gap = Math.asin(Math.min(1, 1.07 / a));
        g.globalAlpha = 0.25 + 0.7 * Math.pow(1 - u, 0.8);
        g.lineWidth = 0.08 + 0.06 * u;
        g.beginPath();
        g.ellipse(0, 0, a, h, 0, Math.PI, Math.PI * 1.5 - gap);
        g.stroke();
        g.beginPath();
        g.ellipse(0, 0, a, h, 0, Math.PI * 1.5 + gap, Math.PI * 2);
        g.stroke();
        g.beginPath();
        g.ellipse(0, 0, a, h, 0, 0, Math.PI);
        g.stroke();
        const angle = 0.18 + ((i * 0.77 + phase * 0.13) % (Math.PI - 0.6));
        g.globalAlpha = 0.32 * (1 - u);
        g.lineWidth = 0.045;
        g.beginPath();
        g.ellipse(0, 0, a, h, 0, angle, angle + 0.38);
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    function drawCompactBody(g, b, x, y, r, seconds) {
      g.save();
      g.translate(x, y);
      g.scale(r, r);
      const color = b.color;
      if (b.kind === 'black_hole') {
        drawAccretionDisk(g, color, seconds);
        g.restore();
        return;
      }
      const pulsar = b.kind === 'pulsar';
      const magnetar = b.kind === 'magnetar';
      const phase = seconds * (pulsar ? 1.6 : 0.55);
      g.rotate(pulsar ? -0.52 + 0.32 * Math.sin(phase) : magnetar ? -0.42 : -0.2);
      compactGlow(g, 0, 0, 3.5, [
        [0, rgba(color, 0.65)],
        [0.3, rgba(color, 0.42)],
        [0.53, rgba(color, 0.11)],
        [1, rgba(color, 0)],
      ]);
      if (pulsar) {
        const length = 4.7 + 1.1 * Math.cos(phase);
        for (const side of [-1, 1]) {
          for (const spread of [0.76, 0.37, 0.11]) {
            const beam = g.createLinearGradient(0, side * 0.72, 0, side * length);
            beam.addColorStop(0, '#effaff');
            beam.addColorStop(0.21, rgba(color, 0.66));
            beam.addColorStop(1, rgba(color, 0));
            g.fillStyle = beam;
            g.beginPath();
            g.moveTo(-0.09, side * 0.72);
            g.lineTo(-spread, side * length);
            g.lineTo(spread, side * length);
            g.lineTo(0.09, side * 0.72);
            g.closePath();
            g.fill();
          }
        }
      }
      if (magnetar) {
        for (const side of [-1, 1]) {
          for (let i = 0; i < 5; i++) {
            const span = 1.3 + i * 0.49;
            const lift = 1.35 + i * 0.25 + 0.09 * Math.sin(phase + i * 0.6);
            g.lineWidth = 0.045 + 0.014 * (4 - i);
            g.strokeStyle = rgba(color, 0.68 - i * 0.095);
            g.beginPath();
            g.moveTo(side * 0.18, -0.88);
            g.bezierCurveTo(side * span, -lift * 1.7, side * span, lift * 1.5, side * 0.16, 0.9);
            g.stroke();
          }
        }
      }
      const surface = g.createRadialGradient(-0.22, -0.33, 0.05, 0, 0, 1);
      surface.addColorStop(0, '#fffdfa');
      surface.addColorStop(0.47, '#e7f5ff');
      surface.addColorStop(0.82, color);
      surface.addColorStop(1, magnetar ? '#785699' : '#5781a6');
      g.fillStyle = surface;
      g.beginPath();
      g.arc(0, 0, 1, 0, Math.PI * 2);
      g.fill();
      g.clip();
      for (const side of [-1, 1]) {
        const spotX = side * (pulsar ? 0.08 : 0.3 * Math.cos(phase));
        const spotY = side * 0.8;
        compactGlow(g, spotX, spotY, 0.53, [
          [0, '#ffffff'],
          [0.27, '#fff6dd'],
          [1, rgba(color, 0)],
        ]);
      }
      if (magnetar) {
        g.strokeStyle = '#fff4e6';
        g.lineWidth = 0.052;
        g.beginPath();
        g.moveTo(-0.4, -0.92);
        g.quadraticCurveTo(0.48, -0.36, -0.03, -0.08);
        g.quadraticCurveTo(-0.36, 0.17, 0.38, 0.54);
        g.stroke();
      }
      g.restore();
    }

    return drawCompactBody;
  }

  function createObservatoryController({
    skyHost,
    surfaceState,
    simulationSession,
    navigationState,
    $,
    planetRenderer,
    AU,
    EARTH,
    number,
    compact,
    labUI,
    viewBodies,
    updateInspector,
    rgba,
    bodyLight,
  }) {
    const drawCompact = createCompactBodyPainter(rgba);
    function ringExtent(p) {
      return p.ringCount ? p.extent : p.type === 4 ? 2.34 : p.type === 7 ? 1.82 : 1;
    }
    // Leave room for the stellar corona and the outermost rings at 1×.
    // Input and rendering share this radius, including on high-density displays.
    function observatoryFrame(body, w, h, dpr) {
      const surfaceProfile = getPlanetRenderer().profile(body);
      const outer = surfaceProfile.type === 9 ? 1.34 : ringExtent(surfaceProfile);
      if (surfaceState.impactRotation != null) {
        const narrow = w / dpr <= 760 && h >= w;
        const radius = Math.min(h * (narrow ? 0.24 : 0.39), w * (narrow ? 0.44 : 0.31));
        return { cx: w * (narrow ? 0.5 : 0.635), cy: h * (narrow ? 0.35 : 0.45), radius };
      }
      const wide = w / h > 1.4;
      const top = wide ? 0.045 * h : Math.min(h * 0.32, 214 * dpr);
      const bottom = h - Math.min(h * 0.28, 158 * dpr);
      const cx = w * (wide ? 0.625 : 0.5);
      const cy = (top + bottom) / 2;
      const radius = Math.min((bottom - top) * 0.48, w * (wide ? 0.318 : 0.44)) / outer;
      return { cx, cy, radius };
    }
    // Project the anti-stellar axis into the observatory camera. Only the airy
    // envelope is drawn here, behind the rotating solid nucleus.
    function drawCometEnvelope(g, body, cx, cy, radius) {
      const star = simulationSession.snapshot.bodies.find((b) => b.id === 'sun');
      if (!star) return;
      const delta = body.position.map((v, i) => v - star.position[i]);
      const range = Math.hypot(...delta);
      if (range < 1e-9) return;
      const matrix = getPlanetRenderer().viewMatrix(
        surfaceState.surfaceYaw,
        surfaceState.surfacePitch,
        surfaceState.surfaceRoll,
      );
      const projectAxis = (row) =>
        delta.reduce((sum, v, i) => sum + v * matrix[row * 3 + i], 0) / range;
      const dx = projectAxis(0);
      const dy = -projectAxis(1);
      const span = Math.hypot(dx, dy);
      g.save();
      g.translate(cx, cy);
      g.rotate(Math.atan2(dy, dx));
      g.scale(radius, radius);
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = Math.min(1, 1.6 / range);
      const glow = g.createRadialGradient(0, 0, 0.25, 0, 0, 1.72);
      glow.addColorStop(0, '#b7ffed88');
      glow.addColorStop(0.36, '#53e7cf4a');
      glow.addColorStop(1, '#2e96d400');
      g.fillStyle = glow;
      g.fillRect(-1.72, -1.72, 3.44, 3.44);
      if (span > 0.02) {
        g.globalAlpha *= span;
        for (let i = -9; i <= 9; i++) {
          const f = i / 9;
          const length = (1.4 + 2.3 * span) * (1 - 0.37 * f * f);
          const trail = g.createLinearGradient(0, 0, length, 0);
          trail.addColorStop(0, '#b2fff130');
          trail.addColorStop(0.32, '#8bcfff16');
          trail.addColorStop(1, '#689efd00');
          g.strokeStyle = trail;
          g.lineWidth = 0.12 + 0.08 * Math.cos(i * 4.3);
          g.beginPath();
          g.moveTo(0, f * 0.32);
          g.quadraticCurveTo(length * 0.36, f * 0.65, length, f * 0.83 + 0.056 * Math.sin(i * 2.7));
          g.stroke();
        }
      }
      g.restore();
    }
    function renderSurface(now = performance.now()) {
      if (!surfaceState.surfaceBody || !$('surface-dialog').open) return;
      const elapsed = surfaceState.surfaceLastNow
        ? Math.max(0, Math.min(0.1, (now - surfaceState.surfaceLastNow) / 1000))
        : 0;
      surfaceState.surfaceLastNow = now;
      if (surfaceState.surfaceTour && !planetRenderer.reducedMotion)
        surfaceState.surfaceYaw += elapsed * 0.065;
      surfaceControls.update(now);
      const body = simulationSession.snapshot?.bodies.find((b) => b.id === surfaceState.surfaceBody);
      const target = $('surface-canvas');
      const context = target.getContext('2d');
      const rect = target.getBoundingClientRect?.();
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
      if (rect?.width && rect?.height) {
        const rw = Math.round(rect.width * pixelRatio);
        const rh = Math.round(rect.height * pixelRatio);
        if (target.width !== rw || target.height !== rh) {
          target.width = rw;
          target.height = rh;
          surfaceState.surfaceFrameKey = '';
        }
      }
      const canvasWidth = target.width;
      const canvasHeight = target.height;
      const live = surfaceState.impactRotation == null;
      const host = skyHost();
      const key = JSON.stringify([
        host?.id,
        planetRenderer.reducedMotion,
        canvasWidth,
        canvasHeight,
        surfaceState.surfaceBody,
        live && planetRenderer.weatherFrame(body, now),
        simulationSession.snapshot?.time,
        simulationSession.snapshot?.revision,
        body?.environment?.temperature_k,
        body?.environment?.water_liters,
        surfaceState.surfaceYaw,
        surfaceState.surfacePitch,
        surfaceState.surfaceRoll,
        surfaceState.surfaceZoom,
        surfaceControls.dragging,
        surfaceControls.moving,
        live && planetRenderer.hasActiveEffects(surfaceState.surfaceBody) ? performance.now() : 0,
        body ? bodyLight(body) : null,
        planetRenderer.available,
        planetRenderer.earthReady,
        planetRenderer.materialRevision,
      ]);
      if (surfaceState.surfaceFrameKey === key) return;
      surfaceState.surfaceFrameKey = key;
      context.clearRect(0, 0, canvasWidth, canvasHeight);
      getPlanetRenderer().drawBackdrop(
        context,
        canvasWidth,
        canvasHeight,
        host,
        planetRenderer.reducedMotion ? 0 : surfaceState.surfaceYaw,
        planetRenderer.reducedMotion ? 0 : surfaceState.surfacePitch,
      );
      if (!body) {
        $('surface-description').textContent = 'Este corpo não está mais no cenário.';
        return;
      }
      const { cx, cy, radius } = observatoryFrame(body, canvasWidth, canvasHeight, pixelRatio);
      if (body.kind === 'comet')
        drawCometEnvelope(context, body, cx, cy, radius * surfaceState.surfaceZoom);
      const focused = surfaceState.impactRotation != null;
      const viewportExtent = focused
        ? Math.min(
            surfaceState.surfaceZoom * 1.06,
            Math.max(cx, canvasWidth - cx, cy, canvasHeight - cy) / radius,
          )
        : 0;
      const impactView = {
        now,
        time: simulationSession.snapshot.time,
        rotationTime: surfaceState.impactRotation ?? undefined,
        yaw: surfaceState.surfaceYaw,
        pitch: surfaceState.surfacePitch,
        roll: surfaceState.surfaceRoll,
        zoom: surfaceState.surfaceZoom,
        viewportExtent,
        comparison: focused,
      };
      const drawSurface = () =>
        planetRenderer.draw(context, body, cx, cy, radius, {
          ...impactView,
          viewport: [canvasWidth, canvasHeight],
          approachBodies: simulationSession.snapshot.bodies,
          cinematic: true,
          interactive: surfaceControls.dragging || surfaceControls.moving,
          light: bodyLight(body),
        });
      const seconds = planetRenderer.reducedMotion ? 0 : now / 1000;
      if (compactKinds.includes(body.kind))
        drawCompact(context, body, cx, cy, radius * surfaceState.surfaceZoom * 0.44, seconds);
      else if (body.kind === 'star')
        drawStellarFrame(
          context,
          body,
          rgba,
          cx,
          cy,
          radius * surfaceState.surfaceZoom,
          [canvasWidth, canvasHeight],
          drawSurface,
          simulationSession.snapshot.stellar_experiment?.activity,
          seconds,
        );
      else if (!drawSurface()) {
        if (
          body.environment?.sunshade_percent > 0 ||
          body.environment?.mirror_gain_percent > 0 ||
          body.impact_streams?.length ||
          body.lunar_contacts?.length ||
          body.impact_origin?.birth_a ||
          body.impact_disk?.some((p) => p.lunar)
        ) {
          const view = {
            time: simulationSession.snapshot.time,
            yaw: surfaceState.surfaceYaw,
            pitch: surfaceState.surfacePitch,
            roll: surfaceState.surfaceRoll,
            zoom: surfaceState.surfaceZoom,
          };
          planetRenderer.drawDebris(context, body, cx, cy, radius, view, false);
          context.fillStyle = body.color;
          context.beginPath();
          context.arc(cx, cy, radius * surfaceState.surfaceZoom, 0, 2 * Math.PI);
          context.fill();
          planetRenderer.drawDebris(context, body, cx, cy, radius, view, true);
          planetRenderer.drawOrbitalMirrors(context, body, cx, cy, radius, { ...view, now });
          planetRenderer.drawOrbitalSunshade(context, body, cx, cy, radius, {
            ...view,
            light: bodyLight(body),
          });
        } else {
          context.fillStyle = '#e0e9f3';
          context.font = '16px system-ui';
          context.fillText(
            'WebGL indisponível. Ative a aceleração gráfica do navegador.',
            24,
            canvasHeight / 2,
          );
        }
      }
      const moon = simulationSession.snapshot.bodies.find(
        (b) => b.parent === body.id && b.impact_origin?.birth_a && b.kepler,
      );
      if (moon && surfaceState.impactRotation == null) {
        // Angular radius at the sublunar point, displayed on a fixed sky scale.
        const distance = moon.kepler.a * AU - body.radius;
        const apparent = Math.asin(Math.min(1, moon.radius / Math.max(1, distance)));
        const skyRadius = Math.max(0.5, canvasHeight * apparent);
        const mx = canvasWidth * 0.16;
        const my = canvasHeight * 0.19;
        if (
          !planetRenderer.draw(context, moon, mx, my, skyRadius, {
            comparison: true,
            time: simulationSession.snapshot.time,
          })
        ) {
          context.beginPath();
          context.arc(mx, my, skyRadius, 0, 2 * Math.PI);
          context.fillStyle = moon.color;
          context.fill();
        }
        context.fillStyle = '#e0e9f3';
        context.font = '14px system-ui';
        context.fillText(
          'Lua no céu · ' + number((apparent * 360) / Math.PI, 2) + '°',
          canvasWidth * 0.04,
          my + skyRadius + 20,
        );
      }
      if (!focused) planetRenderer.drawImpactOverlay(context, body, cx, cy, radius, impactView);
      if (planetRenderer.available)
        planetRenderer.drawIncoming(
          context,
          body,
          simulationSession.snapshot.bodies,
          cx,
          cy,
          radius,
          impactView,
        );
    }
    $('surface-view').onclick = () =>
      openObservatory(
        simulationSession.snapshot?.bodies.find((b) => b.id === navigationState.selected),
      );
    function openObservatory(body) {
      if (!body) return;
      labUI.leaveImpact();
      surfaceState.impactRotation = null;
      if (surfaceState.surfaceBody && surfaceState.surfaceBody !== body.id)
        planetRenderer.resumeRotation(surfaceState.surfaceBody, 'surface');
      surfaceState.surfaceFrameKey = '';
      surfaceState.surfaceBody = body.id;
      surfaceState.surfaceLastNow = 0;
      surfaceState.surfaceTour = !planetRenderer.reducedMotion;
      updateSurfaceTour();
      planetRenderer.freezeRotation(body, simulationSession.snapshot.time, 'surface');
      surfaceControls.reset();
      const view = getPlanetRenderer().homeView(
        body,
        planetRenderer.rotationTime(body, simulationSession.snapshot.time),
      );
      surfaceState.surfaceYaw = view.yaw;
      surfaceState.surfacePitch = view.pitch;
      surfaceState.surfaceRoll = 0;
      surfaceState.surfaceZoom = 1;
      $('surface-name').textContent = body.name;
      $('surface-name').dataset.length =
        body.name.length > 15 ? 'long' : body.name.length > 7 ? 'medium' : 'short';
      const { type, stellar } = getPlanetRenderer().profile(body);
      const categories = { moon: 'SATÉLITE NATURAL', comet: 'COMETA', asteroid: 'ASTEROIDE' };
      $('surface-kind').textContent =
        categories[body.kind] ||
        ([3, 4].includes(type)
          ? 'GIGANTE GASOSO'
          : [7, 8].includes(type)
            ? 'GIGANTE DE GELO'
            : body.kind === 'star'
              ? 'ESTRELA · ' + getExoplanets().stellarInfo(body).label
              : 'MUNDO ROCHOSO');
      const small = body.kind === 'comet' || body.kind === 'asteroid';
      const mass =
        small && body.mass === 0
          ? 'Massa desprezível no modelo'
          : (small ? compact(body.mass / EARTH) : number(body.mass / EARTH, 3)) +
            ' massas terrestres';
      $('surface-facts').textContent = `${number(body.radius, small ? 1 : 0)} km de raio  /  ${mass}`;
      $('surface-magnification').textContent = '1,0×';
      let description = 'Atmosferas em movimento · geologia ilustrativa · iluminação integral';
      if (stellar) {
        const [dwarf, giant, hot] = stellar;
        description =
          dwarf > 0.6
            ? 'Regiões ativas · manchas agrupadas · arcos de plasma'
            : giant > 0.4
              ? 'Grandes células de convecção · plasma em movimento'
              : hot > 0.5
                ? 'Fotosfera azulada · filamentos radiais de plasma'
                : 'Granulação · arcos de plasma · ejeções coronais';
      } else if (body.kind === 'comet')
        description = 'Núcleo irregular · gelo e poeira · forma ilustrativa';
      else if (body.kind === 'asteroid') description = 'Rocha e regolito · forma ilustrativa';
      else if (body.exoplanet_class === 'gas')
        description = 'Correntes atmosféricas · tempestades ilustrativas · iluminação integral';
      else if (body.exoplanet_class === 'rock')
        description = 'Bacias e veios minerais ilustrativos · iluminação integral';
      if (compactKinds.includes(body.kind)) {
        $('surface-kind').textContent = $('object-kind').textContent;
        description = 'Gravidade newtoniana · disco e campos ilustrativos';
      }
      $('surface-description').textContent = description;
      if (!$('surface-dialog').open) $('surface-dialog').showModal();
    }
    function observeSite(body, site) {
      if (!$('surface-dialog').open || surfaceState.surfaceBody !== body.id) openObservatory(body);
      const planetGraphics = getPlanetRenderer();
      // Fix only this view to the actual, body-relative contact, including when
      // the physical clock jumps forward and the live rotation locks are cleared.
      surfaceState.impactRotation = planetRenderer.rotationTime(
        body,
        simulationSession.snapshot.time,
      );
      const point = planetGraphics.worldToSurface(body, site.normal, site.time);
      const world = planetGraphics.surfaceToWorld(body, point, surfaceState.impactRotation);
      surfaceControls.reset();
      surfaceState.surfaceTour = false;
      updateSurfaceTour();
      surfaceState.surfaceYaw = Math.atan2(world[0], world[1]);
      surfaceState.surfacePitch = Math.asin(Math.max(-1, Math.min(1, world[2])));
      surfaceState.surfaceRoll = 0;
      const local = getLab().impactState(body, site, simulationSession.snapshot.time);
      const radius = Math.max(0.002, site.diameter_km / (2 * body.radius));
      const wave = local.wave > 0.02 ? Math.sin(Math.min(Math.PI / 2, local.distance)) : 0;
      surfaceState.surfaceZoom = site.planetary
        ? 1
        : Math.max(1, Math.min(40, 0.22 / radius, 0.8 / Math.max(0.001, wave)));
      $('surface-magnification').textContent = number(surfaceState.surfaceZoom, 1) + '×';
      surfaceState.surfaceFrameKey = '';
    }
    $('surface-dialog').addEventListener('close', () => {
      // A slow frame can delay the previous dialog's close event until after
      // we have reopened the observatory on a different world.
      if ($('surface-dialog').open) return;
      planetRenderer.resumeRotation(surfaceState.surfaceBody, 'surface');
      surfaceState.surfaceBody = null;
      surfaceState.impactRotation = null;
      surfaceControls.reset();
    });
    const surfaceControls = createGlobeControls($('surface-canvas'), {
      maxZoom: () => (surfaceState.impactRotation == null ? 12 : 40),
      start: () => {
        surfaceState.surfaceTour = false;
        updateSurfaceTour();
      },
      view: () => ({
        yaw: surfaceState.surfaceYaw,
        pitch: surfaceState.surfacePitch,
        roll: surfaceState.surfaceRoll,
        zoom: surfaceState.surfaceZoom,
      }),
      change: (view) => {
        surfaceState.surfaceYaw = view.yaw;
        surfaceState.surfacePitch = view.pitch;
        surfaceState.surfaceRoll = view.roll || 0;
        surfaceState.surfaceZoom = view.zoom;
        $('surface-magnification').textContent = number(surfaceState.surfaceZoom, 1) + '×';
        surfaceState.surfaceFrameKey = '';
      },
      radius: () => {
        const c = $('surface-canvas');
        const rect = c.getBoundingClientRect();
        const body = simulationSession.snapshot?.bodies.find(
          (b) => b.id === surfaceState.surfaceBody,
        );
        return body
          ? (observatoryFrame(body, c.width, c.height, c.width / rect.width).radius *
              surfaceState.surfaceZoom *
              rect.width) /
              c.width
          : 1;
      },
      inertia: () => !planetRenderer.reducedMotion,
      reset: () => {
        surfaceControls.stop();
        const body = simulationSession.snapshot?.bodies.find(
          (b) => b.id === surfaceState.surfaceBody,
        );
        if (body) {
          const view = getPlanetRenderer().homeView(
            body,
            planetRenderer.rotationTime(body, simulationSession.snapshot.time),
          );
          surfaceState.surfaceYaw = view.yaw;
          surfaceState.surfacePitch = view.pitch;
          surfaceState.surfaceRoll = 0;
        }
        surfaceState.surfaceZoom = 1;
        surfaceState.surfaceFrameKey = '';
      },
    });
    function updateSurfaceTour() {
      $('surface-tour').textContent = surfaceState.surfaceTour
        ? 'Ⅱ Pausar passeio'
        : '▷ Iniciar passeio';
      $('surface-tour').setAttribute('aria-pressed', String(surfaceState.surfaceTour));
      $('surface-tour').disabled = planetRenderer.reducedMotion;
    }
    $('surface-tour').onclick = () => {
      surfaceState.surfaceTour = !surfaceState.surfaceTour;
      surfaceState.surfaceLastNow = 0;
      updateSurfaceTour();
    };
    $('surface-plus').onclick = () => surfaceControls.zoomBy(1.25);
    $('surface-minus').onclick = () => surfaceControls.zoomBy(0.8);
    $('surface-home').onclick = () => {
      surfaceControls.options.reset();
      $('surface-magnification').textContent = '1,0×';
    };
    function nextSurface(direction) {
      const worlds = simulationSession.snapshot
        ? viewBodies().filter((b) => b.kind === 'planet' || b.kind === 'moon')
        : [];
      if (!worlds.length) return;
      const index = worlds.findIndex((b) => b.id === surfaceState.surfaceBody);
      const next = worlds[(index + direction + worlds.length) % worlds.length];
      navigationState.selected = next.id;
      updateInspector();
      $('surface-view').onclick();
    }
    $('surface-prev').onclick = () => nextSurface(-1);
    $('surface-next').onclick = () => nextSurface(1);
    $('toggle-time').onclick = () => {
      const open = document.body.classList.toggle('time-open');
      $('toggle-time').setAttribute('aria-expanded', String(open));
    };
    $('focus-interface').onclick = () => {
      surfaceState.focusInterface = !surfaceState.focusInterface;
      document.body.classList.toggle('contemplation', surfaceState.focusInterface);
      $('focus-interface').setAttribute('aria-pressed', String(surfaceState.focusInterface));
      $('focus-interface').textContent = surfaceState.focusInterface
        ? '◫ Mostrar painéis'
        : '◫ Contemplar';
    };

    return { renderSurface, ringExtent, observeSite, observatoryFrame };
  }

  function isBodyVisible(body, selected, bodies, diskClips, kmPerAu) {
    if (body.debris) return false;
    // The last surviving seed already represents this moon during the handoff.
    if (
      body.impact_origin &&
      diskClips?.get(body.parent)?.moon?.id === body.id &&
      selected !== body.id
    )
      return false;
    if (body.stream) {
      const host = bodies.find((p) => p.id === body.parent);
      if (
        host &&
        Math.hypot(...body.position.map((x, k) => x - host.position[k])) * kmPerAu <= 40 * host.radius
      )
        return false;
    }
    return true;
  }

  function bodyLabel(body, selected) {
    return !body.catalog || body.id === selected || (!body.radius_unknown && body.radius >= 100)
      ? body.name
      : null;
  }
  // Allocate labels after depth sorting, so even the farthest name avoids
  // foreground bodies. Never move the actual projected position or hit target.
  function placeBodyLabels(items, w, h, focus, measure) {
    const boxes = items.map(({ x, y, r }) => ({
      x: x - r - 2,
      y: y - r - 2,
      w: 2 * r + 4,
      h: 2 * r + 4,
    }));
    const rank = (item) =>
      item.id === focus
        ? 0
        : item.kind === 'star'
          ? 1
          : item.kind === 'planet'
            ? 2
            : item.kind === 'moon'
              ? 3
              : 4;
    const result = [];
    for (const item of items.slice().sort((a, b) => rank(a) - rank(b) || b.r - a.r)) {
      if (!item.label) continue;
      const { x, y, r } = item;
      const bw = measure(item) + 8;
      const bh = 17;
      for (const [side, row] of [
        [1, 0],
        [-1, 0],
        [1, -1],
        [1, 1],
        [-1, -1],
        [-1, 1],
        [1, -2],
        [1, 2],
        [-1, -2],
        [-1, 2],
        [1, -3],
        [-1, 3],
      ]) {
        const bx = x + (side > 0 ? r + 5 : -r - 5 - bw);
        const by = y + row * 19 - bh / 2;
        if (bx < 3 || bx + bw > w - 3 || by < 3 || by + bh > h - 3) continue;
        if (
          boxes.some(
            (b) => bx < b.x + b.w + 2 && bx + bw + 2 > b.x && by < b.y + b.h + 1 && by + bh + 1 > b.y,
          )
        )
          continue;
        const box = { x: bx, y: by, w: bw, h: bh };
        boxes.push(box);
        result.push({ ...box, item, side, row });
        break;
      }
    }
    return result;
  }
  function paintBodyLabels(ctx, items, sceneState, rgba, selected) {
    const font = (item) => (item.id === selected ? '600 12px system-ui' : '11px system-ui');
    const boxes = placeBodyLabels(items, sceneState.width, sceneState.height, selected, (item) => {
      ctx.font = font(item);
      return ctx.measureText(item.label)?.width ?? item.label.length * 7;
    });
    ctx.save();
    for (const { x, y, w, h, item, side, row } of boxes) {
      const focused = item.id === selected;
      if (row) {
        ctx.strokeStyle = rgba(item.color, focused ? 0.85 : 0.5);
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(item.x + side * (item.r + 1), item.y);
        ctx.lineTo(side > 0 ? x : x + w, y + h / 2);
        ctx.stroke();
      }
      ctx.font = font(item);
      ctx.fillStyle = focused ? '#ffe6ac' : '#d0dbea';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#030711d9';
      ctx.lineJoin = 'round';
      ctx.strokeText(item.label, x + 4, y + 12);
      ctx.fillText(item.label, x + 4, y + 12);
    }
    ctx.restore();
  }

  function projectedBodyRadius(body, projection, navigationState, sceneState) {
    const exotic = ['neutron_star', 'black_hole', 'pulsar', 'magnetar'].includes(body.kind);
    const fakeRadius = exotic
      ? 9
      : body.kind === 'star'
        ? Math.max(6, Math.min(65, 17 * Math.pow(body.radius / SOLAR_RADIUS_KM, 0.4)))
        : Math.max(2.2, Math.pow(body.radius / EARTH_RADIUS_KM, 0.37) * 3.4);
    // Physical projection takes over continuously as we approach a planet or moon.
    const physical = (body.radius / KM_PER_AU) * projection.scale;
    const overview = Math.min(65, fakeRadius * Math.pow(Math.max(0.2, projection.scale / 24), 0.15));
    const close =
      body.kind === 'star' ||
      (navigationState.systemRoot && (body.kind === 'planet' || body.kind === 'moon'))
        ? Math.min(Math.min(sceneState.width, sceneState.height) * 1.5, physical)
        : 0;
    const radius = sceneState.realScale ? Math.max(0.08, physical) : Math.max(overview, close);
    return radius;
  }

  function createBodiesController({
    navigationState,
    sceneState,
    simulationSession,
    ctx,
    planetRenderer,
    AU,
    project,
    line,
    rgba,
    bodyLight,
    ringExtent,
  }) {
    const bodyVisualRadius = (body, projection) =>
      projectedBodyRadius(body, projection, navigationState, sceneState);
    // Use the disk's host-relative projection for its surviving body as well.
    function projectSceneBody(body, now = performance.now()) {
      const point = project(bodyDisplayPosition(body, now));
      if (
        !point ||
        !body.impact_origin?.birth_a ||
        body.disruptive ||
        (navigationState.following && navigationState.selected === body.id)
      )
        return point;
      const host = simulationSession.snapshot.bodies.find((b) => b.id === body.parent);
      const center = host && project(bodyDisplayPosition(host, now));
      if (!center) return point;
      const hostRadius = bodyVisualRadius(host, center);
      const local = body.position.map((v, k) => ((v - host.position[k]) * AU) / host.radius);
      const matrix = getPlanetRenderer().viewMatrix(
        navigationState.yaw,
        navigationState.pitch,
        navigationState.roll,
      );
      const axis = (row) => local.reduce((sum, v, k) => sum + v * matrix[row * 3 + k], 0);
      return {
        ...point,
        x: center.x + axis(0) * hostRadius,
        y: center.y - axis(1) * hostRadius,
        lunarRadius: (hostRadius * body.radius) / host.radius,
      };
    }
    function bodyDisplayPosition(b, now = performance.now()) {
      if (planetRenderer.impactVisuals.size && !planetRenderer.reducedMotion) {
        const effect = planetRenderer.activeImpacts(b.id, now).at(-1);
        const frame = getPlanetRenderer().mergingFrame(effect, b, now, planetRenderer.tideSettings);
        if (frame) return b.position.map((v, k) => v - (frame.offset * effect.event.normal[k]) / AU);
      }
      const parent =
        (b.kind === 'asteroid' || b.kind === 'comet') && b.parent
          ? simulationSession.snapshot.bodies.find((p) => p.id === b.parent)
          : null;
      if (
        !parent ||
        planetRenderer.rotationTime(parent, simulationSession.snapshot.time) ===
          simulationSession.snapshot.time
      )
        return b.position;
      const planetGraphics = getPlanetRenderer();
      const relative = b.position.map((v, k) => v - parent.position[k]);
      return planetGraphics
        .surfaceToWorld(
          parent,
          planetGraphics.worldToSurface(parent, relative, simulationSession.snapshot.time),
          planetRenderer.rotationTime(parent, simulationSession.snapshot.time),
        )
        .map((v, k) => v + parent.position[k]);
    }
    const drawCompactBody = createCompactBodyPainter(rgba);
    // Draw the measured trajectory from oldest to newest. Keep the dashed
    // reference orbit distinct even where both curves coincide.
    function drawTrail(points, b) {
      if (points.length < 2) return;
      const focus = b.id === navigationState.selected;
      const steps = Math.min(points.length - 1, 9);
      ctx.save();
      for (let i = 0; i < steps; i++) {
        const start = Math.floor((i * (points.length - 1)) / steps);
        const end = Math.floor(((i + 1) * (points.length - 1)) / steps);
        const weight = (i + 1) / steps;
        const segment = points.slice(start, end + 1);
        if (focus) line(segment, rgba(b.color, 0.13 * weight), 4);
        line(
          segment,
          rgba(b.color, (focus ? 0.96 : 0.72) * weight),
          0.72 + weight * (focus ? 1.16 : 0.65),
        );
      }
      ctx.restore();
    }

    // The ion tail points away from the star. The dust fans back toward the
    // previous path, using the transverse component of the relative velocity.
    function drawComet(b, s, sunScreen, r) {
      const sun = simulationSession.snapshot.bodies.find((x) => x.id === 'sun');
      const dx = s.x - sunScreen.x;
      const dy = s.y - sunScreen.y;
      const len = Math.hypot(dx, dy);
      const range = Math.hypot(...b.position.map((v, k) => v - sun.position[k]));
      const activity = Math.min(1, 1.6 / Math.max(0.1, range));
      const length = 148 * activity;
      if (len < 0.1 || length < 3) return;
      const prev = project(b.position.map((v, k) => v - (b.velocity[k] - sun.velocity[k]) * 0.1));
      const vx = prev ? prev.x - s.x : 0;
      const vy = prev ? prev.y - s.y : 0;
      const bend = (0.35 * (dx * vy - dy * vx)) / (len * Math.max(0.00001, Math.hypot(vx, vy)));
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(Math.atan2(dy, dx));
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.sqrt(activity);
      const filament = (span, curve, color, width, alpha) => {
        const light = ctx.createLinearGradient(0, 0, span, 0);
        light.addColorStop(0, rgba(color, alpha));
        light.addColorStop(0.32, rgba(color, alpha * 0.43));
        light.addColorStop(1, rgba(color, 0));
        ctx.strokeStyle = light;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(span * 0.5, 0, span, span * curve);
        ctx.stroke();
      };
      for (let i = -6; i <= 6; i++) {
        const f = i / 6;
        filament(
          length * (0.74 - 0.16 * f * f),
          bend + f * 0.16,
          '#ffe1ae',
          1.2 + length * 0.032,
          0.065 * (1 - 0.65 * f * f),
        );
        filament(
          length * (1 - 0.28 * f * f),
          f * 0.033,
          '#7fcfff',
          1 + length * 0.009,
          0.08 * (1 - 0.76 * f * f),
        );
      }
      const size = Math.min(26, r * 3.8 + 4);
      const coma = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
      coma.addColorStop(0, '#f1fffde0');
      coma.addColorStop(0.24, '#7cf9db60');
      coma.addColorStop(1, '#68dadd00');
      ctx.fillStyle = coma;
      ctx.fillRect(-size, -size, size * 2, size * 2);
      ctx.restore();
    }

    function drawBodyLabels(items) {
      paintBodyLabels(ctx, items, sceneState, rgba, navigationState.selected);
    }
    function planBody(body, projection, now) {
      if (
        !isBodyVisible(
          body,
          navigationState.selected,
          simulationSession.snapshot.bodies,
          planetRenderer.diskClips,
          AU,
        )
      )
        return;
      let radius = projection.lunarRadius ?? bodyVisualRadius(body, projection);
      if (body.id === 'sun' && sceneState.stellarPreview) {
        // Limitar a ampliação da prévia mantém os controles utilizáveis durante
        // a expansão. O raio físico e os vetores orbitais só mudam ao aplicar.
        const frame = (stellarDistance(body) * projection.scale) / 6.5;
        const preview = sceneState.stellarPreview.body;
        const ratio = body.kind === 'star' ? preview.radius / body.radius : 1;
        radius = frame * (preview.kind === 'star' ? Math.min(1.45, Math.max(0.3, ratio)) : 0.42);
        body = preview;
      }
      const exotic = ['neutron_star', 'black_hole', 'pulsar', 'magnetar'].includes(body.kind);
      const margin = body.kind === 'comet' ? Math.max(radius * 8, 165) : radius * 8;
      if (
        projection.x < -margin ||
        projection.x > sceneState.width + margin ||
        projection.y < -margin ||
        projection.y > sceneState.height + margin
      )
        return;
      const useDetail =
        body.kind !== 'moon' || !body.radius_unknown || body.id === navigationState.selected;
      const incoming =
        (body.kind === 'asteroid' || body.kind === 'comet') &&
        body.parent &&
        simulationSession.snapshot.bodies.find((other) => other.id === body.parent);
      const options =
        planetRenderer.available && !exotic && !incoming && useDetail && radius >= 2
          ? {
              now,
              viewport: planetRenderer.impactVisuals.size
                ? [sceneState.width, sceneState.height]
                : undefined,
              approachBodies: simulationSession.snapshot.bodies,
              time: simulationSession.snapshot.time,
              yaw: navigationState.yaw,
              pitch: navigationState.pitch,
              roll: navigationState.roll,
              light: bodyLight(body),
              spaceProjects:
                body.id === 'sun'
                  ? simulationSession.snapshot.bodies.reduce(
                      (sum, world) => {
                        const p = world.environment?.civilization?.space?.projects;
                        for (const id of ['collectors', 'dyson'])
                          sum[id] = Math.min(1, (sum[id] || 0) + (p?.[id] || 0));
                        return sum;
                      },
                      getInterstellar().visualProjects(
                        simulationSession.snapshot,
                        simulationSession.snapshot.system_id || 'sun',
                      ),
                    )
                  : undefined,
            }
          : undefined;
      return { body, projection, radius, exotic, useDetail, incoming, options };
    }

    function drawBodies(visible, sunScreen, now, labels) {
      const items = visible.map(({ b, s }) => planBody(b, s, now)).filter(Boolean);
      const tiles = planetRenderer.prepareOverview(items);
      for (const item of items) paintBody(item, sunScreen, now, labels, tiles?.get(item.body));
    }

    function drawBody(body, projection, sunScreen, now, labels) {
      const item = planBody(body, projection, now);
      if (item) paintBody(item, sunScreen, now, labels);
    }

    function paintBody(item, sunScreen, now, labels, tile = undefined) {
      const { body, projection, radius, exotic, useDetail, incoming, options } = item;
      if (body.kind === 'comet' && !body.parent && sunScreen)
        drawComet(body, projection, sunScreen, radius);
      if (body.kind === 'star') {
        drawStellarFrame(
          ctx,
          body,
          rgba,
          projection.x,
          projection.y,
          radius,
          [sceneState.width, sceneState.height],
          () => {
            if (!options) return false;
            // Evitar amostrar a borda do quadro WebGL fora da coroa.
            ctx.save();
            ctx.beginPath();
            ctx.arc(projection.x, projection.y, radius * 1.39, 0, Math.PI * 2);
            ctx.clip();
            planetRenderer.drawOverview(ctx, body, projection.x, projection.y, radius, options, tile);
            ctx.restore();
            return true;
          },
          sceneState.stellarPreview
            ? sceneState.stellarPreview.activity
            : simulationSession.snapshot.stellar_experiment?.activity,
          sceneState.compactAnimationTime,
        );
      }
      if (exotic)
        drawCompactBody(
          ctx,
          body,
          projection.x,
          projection.y,
          radius,
          sceneState.compactAnimationTime,
        );
      if (body.kind !== 'star' && !exotic && !incoming && planetRenderer.available) {
        // Unresolved catalogue moons remain small map markers, not substitute globes.
        if (!useDetail || radius < 2) {
          ctx.fillStyle = body.color;
          ctx.beginPath();
          ctx.arc(projection.x, projection.y, radius, 0, Math.PI * 2);
          ctx.fill();
        } else
          planetRenderer.drawOverview(ctx, body, projection.x, projection.y, radius, options, tile);
      }
      if (
        !planetRenderer.available &&
        (body.environment?.sunshade_percent > 0 ||
          body.environment?.mirror_gain_percent > 0 ||
          body.impact_origin?.birth_a ||
          body.impact_disk?.length ||
          body.impact_streams?.length ||
          body.lunar_contacts?.length ||
          planetRenderer.hasActiveEffects(body.id))
      ) {
        planetRenderer.draw(ctx, body, projection.x, projection.y, radius, {
          now,
          time: simulationSession.snapshot.time,
          yaw: navigationState.yaw,
          pitch: navigationState.pitch,
          roll: navigationState.roll,
          light: bodyLight(body),
        });
      } else if (!planetRenderer.available || radius < 2) {
        planetRenderer.drawOrbitalMirrors(ctx, body, projection.x, projection.y, radius, {
          now,
          yaw: navigationState.yaw,
          pitch: navigationState.pitch,
          roll: navigationState.roll,
        });
        if (body.environment?.sunshade_percent)
          planetRenderer.drawOrbitalSunshade(ctx, body, projection.x, projection.y, radius, {
            yaw: navigationState.yaw,
            pitch: navigationState.pitch,
            roll: navigationState.roll,
            light: bodyLight(body),
          });
      }
      if (planetRenderer.impactVisuals.size)
        planetRenderer.drawImpactOverlay(ctx, body, projection.x, projection.y, radius, {
          now,
          time: simulationSession.snapshot.time,
          yaw: navigationState.yaw,
          pitch: navigationState.pitch,
          roll: navigationState.roll,
        });
      if (incoming) {
        const parent = incoming;
        const destination = project(bodyDisplayPosition(parent));
        if (destination) {
          const gap = Math.hypot(projection.x - destination.x, projection.y - destination.y);
          const planetRadius = bodyVisualRadius(parent, destination);
          if (projection.depth < destination.depth || gap > planetRadius) {
            const velocity = body.velocity.map((v, k) => v - parent.velocity[k]);
            const previous = project(
              bodyDisplayPosition({
                ...body,
                position: body.position.map((v, k) => v - velocity[k] * 0.0001),
              }),
            );
            getPlanetRenderer().drawMeteorHead(
              ctx,
              projection.x,
              projection.y,
              previous ? projection.x - previous.x : destination.x - projection.x,
              previous ? projection.y - previous.y : destination.y - projection.y,
              radius,
              now,
              planetRenderer.reducedMotion,
              getPlanetRenderer().incomingStrength(parent, body),
              body,
            );
          }
        }
      }
      if (body.id === navigationState.selected) {
        ctx.strokeStyle = '#d2c3ffa0';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.arc(projection.x, projection.y, Math.max(radius + 6, 9), 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (sceneState.showLabels) {
        const label = bodyLabel(body, navigationState.selected);
        const outer = body.kind === 'planet' ? ringExtent(getPlanetRenderer().profile(body)) : 1;
        labels.push({
          x: projection.x,
          y: projection.y,
          r: radius * outer,
          id: body.id,
          kind: body.kind,
          color: body.color,
          label,
        });
      }
      sceneState.hits.push({
        id: body.id,
        x: projection.x,
        y: projection.y,
        r: Math.max(radius + 5, 13),
      });
    }

    return {
      bodyVisualRadius,
      projectSceneBody,
      drawTrail,
      drawBodyLabels,
      drawBody,
      drawBodies,
      bodyDisplayPosition,
      placeBodyLabels,
    };
  }

  function createComparisonController({
    comparisonState,
    simulationSession,
    navigationState,
    $,
    ctx,
    planetRenderer,
    galaxyRenderer,
    number,
    simulationCalendar,
    toast,
    api,
    sceneOrigin,
    updateSystemNavigation,
    project,
    line,
    home,
  }) {
    function stopOrbitComparison() {
      comparisonState.orbitComparison?.model.stop();
      comparisonState.orbitComparison = null;
      comparisonState.comparisonTarget = null;
      comparisonState.comparisonTracks.clear();
      $('comparison-panel').hidden = true;
      if (simulationSession.snapshot) updateSystemNavigation();
    }
    function startOrbitComparison(before, after, removed) {
      stopOrbitComparison();
      const planets = after.bodies.filter((b) => b.kind === 'planet');
      if (!planets.length) return;
      comparisonState.comparisonTarget = (
        planets.find((b) => b.name === (removed.id === 'sun' ? 'Terra' : 'Saturno')) || planets[0]
      ).id;
      $('comparison-target').replaceChildren(
        ...planets.map((b) => {
          const option = document.createElement('option');
          option.value = b.id;
          option.textContent = b.name;
          return option;
        }),
      );
      $('comparison-target').value = comparisonState.comparisonTarget;
      $('comparison-title').textContent = `${removed.name} removido`;
      $('comparison-panel').hidden = false;
      comparisonState.orbitComparison = {
        start: before.time,
        model: createOrbitComparison(before, receiveOrbitComparison, planetRenderer.tideSettings),
      };
      receiveOrbitComparison({
        ready: true,
        time: before.time,
        differences: planets.map((b) => {
          const relative = b.position.map((v, k) => v - sceneOrigin(after)[k]);
          return {
            id: b.id,
            name: b.name,
            color: b.color,
            position: relative,
            reference: [...relative],
            km: 0,
          };
        }),
      });
      comparisonState.orbitComparison.model.update(after);
      updateSystemNavigation();
    }
    function receiveOrbitComparison(result) {
      if (!comparisonState.orbitComparison) return;
      if (result.error) {
        $('comparison-status').textContent =
          'Não foi possível calcular a referência: ' + result.error;
        return;
      }
      if (!result.ready) {
        $('comparison-status').textContent = 'Calculando o cenário de referência…';
        return;
      }
      for (const difference of result.differences) {
        if (!comparisonState.comparisonTracks.has(difference.id))
          comparisonState.comparisonTracks.set(difference.id, []);
        const track = comparisonState.comparisonTracks.get(difference.id);
        const previous = track.at(-1);
        if (!previous || result.time - previous.time >= 0.25)
          track.push({ ...difference, time: result.time });
        if (track.length > 1600) track.shift();
      }
      if (!result.differences.some((b) => b.id === comparisonState.comparisonTarget))
        comparisonState.comparisonTarget = result.differences[0]?.id;
      $('comparison-target').value = comparisonState.comparisonTarget || '';
      updateComparisonReadout();
    }
    function updateComparisonReadout() {
      const track = comparisonState.comparisonTracks.get(comparisonState.comparisonTarget) || [];
      const last = track.at(-1);
      $('comparison-distance').textContent = last
        ? `${number(last.km, last.km < 1 ? 3 : 0)} km`
        : 'Calculando…';
      $('comparison-elapsed').textContent =
        `${number(last ? last.time - comparisonState.orbitComparison.start : 0, 1)} dias após a remoção`;
      const chart = $('comparison-chart');
      const context = chart.getContext('2d');
      const w = chart.width;
      const h = chart.height;
      context.clearRect(0, 0, w, h);
      context.strokeStyle = '#71809a55';
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(2, h - 7);
      context.lineTo(w - 2, h - 7);
      context.stroke();
      if (!last) return;
      $('comparison-current').style.color = last.color;
      const first = track[0];
      const range = Math.max(1e-8, last.time - first.time);
      const maximum = Math.max(1e-6, ...track.map((p) => p.km));
      context.beginPath();
      track.forEach((p, i) => {
        const x = 3 + ((p.time - first.time) / range) * (w - 6);
        const y = h - 8 - (p.km / maximum) * (h - 14);
        if (i) context.lineTo(x, y);
        else context.moveTo(x, y);
      });
      context.strokeStyle = last.color;
      context.lineWidth = 2;
      context.stroke();
    }
    function drawOrbitComparison() {
      if (!comparisonState.orbitComparison || navigationState.systemRoot) return;
      const track = comparisonState.comparisonTracks.get(comparisonState.comparisonTarget);
      if (!track?.length) return;
      const origin = sceneOrigin();
      const toWorld = (p) => p.map((v, k) => v + origin[k]);
      ctx.setLineDash([5, 5]);
      line(
        track.map((p) => toWorld(p.reference)),
        'rgba(212,221,236,.75)',
        1.4,
      );
      ctx.setLineDash([]);
      line(
        track.map((p) => toWorld(p.position)),
        track.at(-1).color,
        2,
      );
      const ghost = project(toWorld(track.at(-1).reference));
      if (ghost) {
        ctx.strokeStyle = '#d4ddecaa';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ghost.x, ghost.y, 7, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    $('close-comparison').onclick = stopOrbitComparison;
    $('comparison-target').onchange = (e) => {
      comparisonState.comparisonTarget = e.target.value;
      home();
      updateComparisonReadout();
    };
    $('comparison-speed').onclick = () => {
      home();
      api('control', { speed: 365, paused: false }).catch((err) => toast(err.message));
    };
    function updateImpactHistory() {
      const signature = JSON.stringify([
        simulationSession.snapshot.epoch,
        simulationSession.snapshot.collision_count,
        (simulationSession.snapshot.events || []).map((e) => e.id),
      ]);
      if (signature === comparisonState.historySignature) return;
      comparisonState.historySignature = signature;
      $('impact-count').textContent = String(simulationSession.snapshot.collision_count || 0);
      const events = [...(simulationSession.snapshot.events || [])].reverse();
      $('impact-history').replaceChildren();
      if (!events.length) {
        const paragraph = document.createElement('p');
        paragraph.className = 'muted';
        paragraph.textContent = 'Nenhum impacto registrado ainda.';
        $('impact-history').append(paragraph);
        return;
      }
      for (const e of events) {
        const row = document.createElement('article');
        const title = document.createElement('strong');
        const details = document.createElement('p');
        row.className = 'impact-row';
        title.textContent = `${e.names[1]} → ${e.names[0]}`;
        const date = simulationCalendar(e.time);
        details.textContent = `${date.date} · ${date.clock} · ${number(e.speed_kms, 1)} km/s · ${e.second_survivor ? 'contato rasante · os dois corpos sobreviveram' : e.ejected_mass_solar ? `${number(e.ejected_mass_solar / EARTH_MASS_IN_SOLAR_MASSES, 4)} massas terrestres ejetadas` : 'fusão'}`;
        if (e.ejecta_budget && e.ejected_mass_solar) {
          const share = (key) =>
            number((100 * e.ejecta_budget[key].mass) / e.ejected_mass_solar, 1) + '%';
          details.textContent += ` · retorno ${share('fallback')} · órbita ${share('orbit')} · escape ${share('escape')}`;
        }
        row.append(title, details);
        $('impact-history').append(row);
      }
    }
    function updateGraphicsStatus() {
      const graphicsUnavailable =
        navigationState.viewMode === 'galaxy'
          ? galaxyRenderer.starLayer?.available === false
          : !planetRenderer.available;
      $('webgl-required').hidden = !graphicsUnavailable;
    }

    return {
      stopOrbitComparison,
      updateImpactHistory,
      drawOrbitComparison,
      updateGraphicsStatus,
      startOrbitComparison,
    };
  }

  // Solar bodies are drawn back to front. Galaxy markers take precedence over stars.
  function pickBody(hits, x, y) {
    return hits.findLast((h) => Math.hypot(h.x - x, h.y - y) < h.r);
  }
  function pickGalaxyObject(hits, x, y) {
    const candidates = hits.filter((h) =>
      h.w
        ? Math.abs(h.x - x) < h.w / 2 && Math.abs(h.y - y) < h.h / 2
        : Math.hypot(h.x - x, h.y - y) < h.r,
    );
    candidates.sort(
      (a, b) =>
        b.priority - a.priority ||
        Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y) ||
        a.depth - b.depth,
    );
    return candidates[0];
  }
  function canChooseDestination(mode, id, currentSystem, sample) {
    return mode === 'destination' && (id === 'sun' || !!sample) && id !== (currentSystem || 'sun');
  }

  function zoomScene(factor, { navigationState, simulationSession, galaxyRenderer, $ }) {
    if (navigationState.viewMode === 'galaxy') {
      galaxyRenderer.zoom(factor);
      return;
    }
    if (navigationState.cameraTransition) {
      navigationState.cameraTransition = null;
      navigationState.targetDistance = navigationState.distance;
    }
    const focus = simulationSession.snapshot?.bodies.find(
      (b) =>
        b.id ===
        (navigationState.following ? navigationState.selected : navigationState.systemRoot || 'sun'),
    );
    const minimum =
      focus?.id === 'sun' && focus.kind !== 'star' && navigationState.following
        ? stellarDistance(focus) * 0.48
        : focus?.kind === 'star'
          ? Math.max(0.000002, (focus.radius / KM_PER_AU) * 3)
          : navigationState.systemRoot
            ? Math.max(0.000002, ((focus?.radius || 1) / KM_PER_AU) * 1.08)
            : 0.0001;
    navigationState.targetDistance = Math.max(
      minimum,
      Math.min(15000, navigationState.targetDistance * factor),
    );
    if (
      factor > 1 &&
      $('lab-dialog').open &&
      navigationState.targetDistance >
        (focus?.id === 'sun'
          ? stellarDistance(focus) * 1.45
          : Math.max(0.000008, ((focus?.radius || 1) / KM_PER_AU) * 8)) *
          1.35
    )
      $('lab-dialog').close();
  }

  function createSceneController({
    diagnostics,
    simulationSession,
    navigationState,
    galaxyState,
    sceneState,
    surfaceState,
    $,
    canvas,
    ctx,
    planetRenderer,
    galaxyRenderer,
    galaxyDays,
    currentSystemName,
    galaxyViewOptions,
    AU,
    number,
    simulationCalendar,
    camera,
    genesis,
    labUI,
    buildList,
    sceneOrigin,
    viewBodies,
    updateSystemNavigation,
    navigationSpeed,
    beginCameraTransition,
    selectBody,
    updateInspector,
    project,
    line,
    orbitPoints,
    background,
    rgba,
    renderSurface,
    bodyVisualRadius,
    projectSceneBody,
    drawTrail,
    drawBodyLabels,
    drawBodies,
    drawOrbitComparison,
    updateGraphicsStatus,
    selectGalaxyStar,
    updateGalaxyTime,
    updateCivilization,
  }) {
    let startupDialog = $('galaxy-loading');
    const render = diagnostics ? diagnostics.wrapRender(drawScene) : drawScene;
    function drawScene(now = performance.now()) {
      if (simulationSession.timePlayback) {
        simulationSession.snapshot = simulationSession.timePlayback.sample(performance.now());
        if (now - simulationSession.lastPlaybackUI >= 200) {
          simulationSession.lastPlaybackUI = now;
          const date = simulationCalendar(simulationSession.snapshot.time);
          $('sim-date').textContent = date.date;
          $('sim-clock').textContent = date.clock;
          $('sim-time').textContent =
            `Dia ${number(simulationSession.snapshot.time, 1)} da simulação`;
          labUI.update();
          updateGalaxyTime();
          updateCivilization();
        }
      }
      updateGraphicsStatus();
      if (planetRenderer.impactVisuals.size) planetRenderer.beginImpactFrame(now);
      if (navigationState.viewMode === 'galaxy') {
        // O diálogo já cobre a galáxia. Preserve o último quadro enquanto
        // as texturas e o estado do novo sistema estão sendo preparados.
        if (galaxyState.switchingSystem) {
          requestAnimationFrame(render);
          return;
        }
        if (!galaxyState.civilizationMap) labUI.navigation(null, false, true);
        sceneState.hits = [];
        const displayDays =
          galaxyDays() +
          (simulationSession.snapshot && !simulationSession.snapshot.paused && !galaxyState.galaxyBusy
            ? Math.max(0, Math.min(0.12, (now - simulationSession.lastStateAt) / 1000)) *
              simulationSession.snapshot.speed
            : 0);
        const scene = galaxyRenderer.draw(ctx, sceneState.width, sceneState.height, {
          days: displayDays,
          now,
          ...galaxyViewOptions,
          territories: simulationSession.snapshot?.interstellar?.sectors || [],
          missions: simulationSession.snapshot?.interstellar?.missions || [],
          infrastructure: (star, p, r) => {
            if (simulationSession.snapshot)
              planetRenderer.drawInfrastructure(
                ctx,
                { kind: 'star' },
                p.x,
                p.y,
                Math.max(12, r * 2),
                {
                  now,
                  yaw: 0.35,
                  pitch: 0.4,
                  spaceProjects: getInterstellar().visualProjects(
                    simulationSession.snapshot,
                    star.id,
                  ),
                },
              );
          },
        });
        if (scene) {
          sceneState.hits = scene.hits;
          if (diagnostics) diagnostics.stars = scene.visibleCount;
          const entry = $('galaxy-sun');
          const sun = scene.sun;
          entry.hidden =
            !sun ||
            sun.x < 20 ||
            sun.x > sceneState.width - 20 ||
            sun.y < 90 ||
            sun.y > sceneState.height - 180;
          if (!entry.hidden) {
            entry.classList.toggle('above', sun.y < sceneState.height * 0.44 && sun.y > 225);
            entry.style.transform = `translate3d(${Math.round(sun.x)}px,${Math.round(sun.y)}px,0) translate(-50%,-12px)`;
          }
        }
        if (startupDialog) updateGraphicsStatus();
        if (
          startupDialog &&
          ((!galaxyState.initialGalaxyView && scene) || !$('webgl-required').hidden)
        ) {
          $('loading-progress').value = 3;
          startupDialog.close();
          startupDialog = null;
        }
        requestAnimationFrame(render);
        return;
      }
      if (diagnostics) diagnostics.stars = 0;
      // The physics/poll loop continues independently. Give the visible globe the GPU.
      if ($('surface-dialog').open) {
        renderSurface(now);
        requestAnimationFrame(render);
        return;
      }
      if (genesis.active) {
        sceneState.hits = [];
        if (genesis.render(ctx, sceneState.width, sceneState.height, now)) {
          requestAnimationFrame(render);
          return;
        }
      }
      background();
      sceneState.hits = [];
      if (simulationSession.snapshot) {
        const root = simulationSession.snapshot.bodies.find(
          (b) => b.id === navigationState.systemRoot,
        );
        const followed = navigationState.following
          ? simulationSession.snapshot.bodies.find((b) => b.id === navigationState.selected)
          : null;
        const target = followed?.position || root?.position || sceneOrigin();
        const elapsed = navigationState.lastCameraFrame
          ? Math.max(1 / 240, Math.min(0.1, (now - navigationState.lastCameraFrame) / 1000))
          : 1 / 60;
        navigationState.lastCameraFrame = now;
        if (!simulationSession.snapshot.paused && !planetRenderer.reducedMotion)
          sceneState.compactAnimationTime += elapsed;
        const damping = 1 - Math.exp(-elapsed * 9);
        if (navigationState.cameraTransition) {
          const move = navigationState.cameraTransition;
          const t = Math.max(0, Math.min(1, (now - move.started) / 800));
          const ease = t * t * (3 - 2 * t);
          navigationState.distance = Math.exp(
            Math.log(move.distance) +
              (Math.log(navigationState.targetDistance) - Math.log(move.distance)) * ease,
          );
          const offsetLength = Math.hypot(...move.offset);
          const zoomingIn = navigationState.targetDistance < move.distance;
          const pan = zoomingIn
            ? (1 - ease) * Math.min(1, navigationState.distance / move.distance)
            : 1 -
              Math.pow(Math.min(1, navigationState.distance / Math.max(offsetLength, 0.0001)), 2) *
                (3 - 2 * Math.min(1, navigationState.distance / Math.max(offsetLength, 0.0001)));
          camera.center = target.map((v, k) => v + move.offset[k] * pan);
          navigationState.yaw = move.yaw + move.angle * ease;
          navigationState.pitch = move.pitch + (move.toPitch - move.pitch) * ease;
          if (t >= 1) {
            camera.center = [...target];
            navigationState.distance = navigationState.targetDistance;
            navigationState.cameraTransition = null;
          }
        } else {
          camera.center =
            root || followed || simulationSession.snapshot.bodies.some((b) => b.id === 'sun')
              ? [...target]
              : camera.center.map((x, k) => x + (target[k] - x) * damping);
          navigationState.distance +=
            (navigationState.targetDistance - navigationState.distance) * damping;
        }
        const labFocus = followed || root;
        const labRange =
          labFocus?.id === 'sun'
            ? stellarDistance(labFocus) * 1.45
            : labFocus
              ? Math.max(0.000008, (labFocus.radius / AU) * 8)
              : 0;
        const labEligible =
          labFocus &&
          (labFocus.id === 'sun' || ['planet', 'moon'].includes(labFocus.kind)) &&
          !$('surface-dialog').open;
        labUI.navigation(
          labEligible ? labFocus.id : null,
          navigationState.distance < labRange,
          navigationState.distance > labRange * 1.35,
        );
        camera.focal = Math.min(sceneState.width, sceneState.height) * 1.16;
        camera.sx =
          sceneState.width * (sceneState.width <= 760 || surfaceState.focusInterface ? 0.5 : 0.58);
        camera.sy = sceneState.height * 0.47;
        if (sceneState.stellarPreview) {
          const { width, height } = sceneState;
          if (width <= 760) {
            camera.sy = height * (sceneState.stellarShot ? 0.31 : 0.435);
            camera.focal = Math.min(camera.focal, height * 0.48);
          } else {
            // Reservar o espaço dos painéis sem alterar a distância orbital.
            const leftEdge = width <= 1100 ? 258 : width <= 1300 ? 546 : 606;
            const gap = width - 344 - leftEdge;
            camera.sx = leftEdge + gap * 0.44;
            camera.focal = Math.min(camera.focal, gap * 1.98);
          }
        }
        if (sceneState.stellarShot && sceneState.stellarPreview) {
          sceneState.stellarShot.render(ctx, sceneState.width, sceneState.height, now, null, camera);
          labUI.render(now);
          requestAnimationFrame(render);
          return;
        }
        if (sceneState.showOrbits) {
          if (root) {
            for (const b of viewBodies().filter((b) => b.parent === root.id)) {
              ctx.setLineDash([3, 5]);
              line(orbitPoints(b, root), rgba(b.color, 0.55), 1);
              ctx.setLineDash([]);
              const history = sceneState.trails.get(b.id) || [];
              const relative = history
                .filter((x) => x.root)
                .map((x) => x.p.map((v, k) => v - x.root[k] + root.position[k]));
              drawTrail(relative, b);
            }
          } else {
            if (now - sceneState.orbitStamp > 900) {
              sceneState.orbitCache = viewBodies()
                .filter((b) => b.id !== 'sun')
                .map((b) => ({
                  id: b.id,
                  color: b.color,
                  points: orbitPoints(
                    b,
                    simulationSession.snapshot.bodies.find((x) => x.id === 'sun'),
                  ),
                }));
              sceneState.orbitStamp = now;
            }
            ctx.setLineDash([2, 4]);
            for (const o of sceneState.orbitCache)
              line(o.points, rgba(o.color, o.id === navigationState.selected ? 0.65 : 0.32), 0.9);
            ctx.setLineDash([]);
            for (const b of viewBodies().filter((b) => b.id !== 'sun')) {
              const history = sceneState.trails.get(b.id);
              if (history?.length > 1)
                drawTrail(
                  history.filter((x) => !x.root).map((x) => x.p),
                  b,
                );
            }
          }
        }
        drawOrbitComparison();
        const solarBody = simulationSession.snapshot.bodies.find((b) => b.id === 'sun');
        const sunScreen = solarBody ? project(solarBody.position) : null;
        const visible = viewBodies()
          .map((b) => ({ b, s: projectSceneBody(b, now) }))
          .filter((x) => x.s)
          .sort((a, b) => b.s.depth - a.s.depth);
        const labels = [];
        drawBodies(visible, sunScreen, now, labels);
        if (sceneState.showLabels) drawBodyLabels(labels);
        renderSurface();
        labUI.render(now);
      }
      requestAnimationFrame(render);
    }
    requestAnimationFrame(render);

    // Camera controls: pointer rotation, pinch zoom, scroll, and keyboard shortcuts.

    canvas.addEventListener('pointerdown', (e) => {
      if (navigationState.viewMode === 'galaxy') {
        canvas.setPointerCapture(e.pointerId);
        sceneState.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (sceneState.pointers.size === 1) {
          sceneState.drag = {
            x: e.clientX,
            y: e.clientY,
            startX: e.clientX,
            startY: e.clientY,
            moved: false,
            pan: e.button === 2 || e.shiftKey,
          };
          sceneState.pinched = false;
        }
        if (sceneState.pointers.size === 2) sceneState.pinched = true;
        return;
      }
      if (navigationState.cameraTransition) {
        navigationState.cameraTransition = null;
        navigationState.targetDistance = navigationState.distance;
      }
      canvas.setPointerCapture(e.pointerId);
      sceneState.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (sceneState.pointers.size === 1) {
        sceneState.drag = {
          x: e.clientX,
          y: e.clientY,
          startX: e.clientX,
          startY: e.clientY,
          moved: false,
        };
        sceneState.pinched = false;
      }
      if (sceneState.pointers.size === 2) sceneState.pinched = true;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (navigationState.viewMode === 'galaxy') {
        if (!sceneState.pointers.has(e.pointerId)) {
          canvas.style.cursor = sceneState.hits.some(
            (h) => Math.hypot(h.x - e.clientX, h.y - e.clientY) < h.r,
          )
            ? 'pointer'
            : 'grab';
          return;
        }
        const previous = [...sceneState.pointers.values()];
        sceneState.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (sceneState.pointers.size === 2) {
          const next = [...sceneState.pointers.values()];
          const before = Math.hypot(previous[0].x - previous[1].x, previous[0].y - previous[1].y);
          const after = Math.hypot(next[0].x - next[1].x, next[0].y - next[1].y);
          if (after > 0) galaxyRenderer.zoom(before / after);
          galaxyRenderer.pan(
            (next[0].x + next[1].x - previous[0].x - previous[1].x) / 2,
            (next[0].y + next[1].y - previous[0].y - previous[1].y) / 2,
            sceneState.width,
            sceneState.height,
          );
          return;
        }
        if (!sceneState.drag || sceneState.pinched) return;
        const dx = e.clientX - sceneState.drag.x;
        const dy = e.clientY - sceneState.drag.y;
        if (Math.hypot(e.clientX - sceneState.drag.startX, e.clientY - sceneState.drag.startY) > 4)
          sceneState.drag.moved = true;
        if (sceneState.drag.pan) galaxyRenderer.pan(dx, dy, sceneState.width, sceneState.height);
        else galaxyRenderer.orbit(dx, dy);
        sceneState.drag.x = e.clientX;
        sceneState.drag.y = e.clientY;
        return;
      }
      if (!sceneState.pointers.has(e.pointerId)) {
        canvas.style.cursor = sceneState.hits.some(
          (h) => Math.hypot(h.x - e.clientX, h.y - e.clientY) < h.r,
        )
          ? 'pointer'
          : 'grab';
        return;
      }
      const previous = [...sceneState.pointers.values()];
      sceneState.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (sceneState.pointers.size === 2) {
        const current = [...sceneState.pointers.values()];
        const before = Math.hypot(previous[0].x - previous[1].x, previous[0].y - previous[1].y);
        const after = Math.hypot(current[0].x - current[1].x, current[0].y - current[1].y);
        if (after > 0) zoom(before / after);
        return;
      }
      if (!sceneState.drag || sceneState.pinched) return;
      if (Math.hypot(e.clientX - sceneState.drag.startX, e.clientY - sceneState.drag.startY) > 4)
        sceneState.drag.moved = true;
      ({
        yaw: navigationState.yaw,
        pitch: navigationState.pitch,
        roll: navigationState.roll,
      } = getPlanetRenderer().rotateView(
        { yaw: navigationState.yaw, pitch: navigationState.pitch, roll: navigationState.roll },
        -(e.clientX - sceneState.drag.x) * 0.005,
        (e.clientY - sceneState.drag.y) * 0.005,
      ));
      sceneState.drag.x = e.clientX;
      sceneState.drag.y = e.clientY;
    });
    canvas.addEventListener('pointerup', (e) => {
      if (navigationState.viewMode === 'galaxy') {
        sceneState.pointers.delete(e.pointerId);
        if (!sceneState.pinched && sceneState.drag && !sceneState.drag.moved) {
          const hit = pickGalaxyObject(sceneState.hits, e.clientX, e.clientY);
          if (hit) selectGalaxyStar(hit.id);
        }
        if (sceneState.pointers.size === 0) {
          sceneState.drag = null;
          sceneState.pinched = false;
        }
        return;
      }
      sceneState.pointers.delete(e.pointerId);
      if (!sceneState.pinched && sceneState.drag && !sceneState.drag.moved && $('lab-dialog').open) {
        const b = simulationSession.snapshot.bodies.find((b) => b.id === labUI.target);
        const screen = b && projectSceneBody(b);
        if (
          screen &&
          labUI.pickSpace(
            (e.clientX - screen.x) / (screen.lunarRadius ?? bodyVisualRadius(b, screen)),
            (screen.y - e.clientY) / (screen.lunarRadius ?? bodyVisualRadius(b, screen)),
            { yaw: navigationState.yaw, pitch: navigationState.pitch, roll: navigationState.roll },
          )
        ) {
          if (sceneState.pointers.size === 0) {
            sceneState.drag = null;
            sceneState.pinched = false;
          }
          return;
        }
      }
      if (!sceneState.pinched && sceneState.drag && !sceneState.drag.moved) {
        const hit = pickBody(sceneState.hits, e.clientX, e.clientY);
        if (hit) selectBody(hit.id);
      }
      if (sceneState.pointers.size === 0) {
        sceneState.drag = null;
        sceneState.pinched = false;
      }
    });
    canvas.addEventListener('pointercancel', (e) => {
      sceneState.pointers.delete(e.pointerId);
      sceneState.drag = null;
    });
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        zoom(Math.exp(Math.max(-100, Math.min(100, e.deltaY)) * 0.0018));
      },
      { passive: false },
    );
    const zoomSceneDependencies = { navigationState, simulationSession, galaxyRenderer, $ };
    function zoom(factor) {
      zoomScene(factor, zoomSceneDependencies);
    }
    function home() {
      if (navigationState.viewMode === 'galaxy') {
        galaxyRenderer.overview();
        return;
      }
      if (navigationState.systemRoot) navigationSpeed(35);
      $('body-search').value = '';
      if (navigationState.systemRoot) navigationState.selected = navigationState.systemRoot;
      navigationState.systemRoot = null;
      navigationState.following = false;
      navigationState.targetDistance = currentSystemName()
        ? Math.max(
            0.08,
            ...simulationSession.snapshot.bodies
              .filter((b) => b.kind === 'planet')
              .map((b) => Math.hypot(...b.position) * 3.6),
          )
        : 42;
      beginCameraTransition(sceneOrigin(), 0.35, 0.66);
      sceneState.orbitStamp = -Infinity;
      sceneState.trails.clear();
      sceneState.lastTrail = -Infinity;
      if (simulationSession.snapshot) {
        updateSystemNavigation();
        buildList();
        updateInspector();
      }
    }

    return { home, zoom, render };
  }

  const galaxyNameOrder = new Intl.Collator('pt-BR', { sensitivity: 'base' });
  const normalize = (value) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('pt-BR');
  function indexCatalog(catalog, blackHole, exoplanetSystem) {
    return [...catalog, blackHole]
      .sort(
        (a, b) =>
          Number(b.id === 'sun') - Number(a.id === 'sun') ||
          Number(!!exoplanetSystem(b.id)) - Number(!!exoplanetSystem(a.id)) ||
          galaxyNameOrder.compare(a.name, b.name),
      )
      .map((star) => {
        const alias =
          star.id === 'sun'
            ? 'sun'
            : star.name === 'Rigil Kentaurus'
              ? 'alfa alpha centauri a'
              : star.name === 'Toliman'
                ? 'alfa alpha centauri b'
                : '';
        const sample = exoplanetSystem(star.id);
        return {
          star,
          search: normalize(
            `${star.name} ${alias} ${(star.aliases || []).join(' ')} ${star.constellation || ''} ${star.spectral_type || star.spectral_class || ''} ${sample ? sample.planets.map((p) => p.name).join(' ') : ''} ${star.explorable || star.id === 'sun' ? 'exploravel explorável sistemas planetas' : ''}`,
          ),
        };
      });
  }
  function searchCatalog(entries, value, page) {
    const query = normalize(value.trim());
    const matches = entries.filter((entry) => entry.search.includes(query));
    const pageSize = 80;
    const pages = Math.max(1, Math.ceil(matches.length / pageSize));
    const currentPage = Math.max(0, Math.min(page, pages - 1));

    return {
      pages,
      currentPage,
      total: matches.length,
      rows: matches.slice(currentPage * pageSize, (currentPage + 1) * pageSize),
    };
  }

  function describeStar(star, distancePc, lightYearsPerParsec, number) {
    const blackHole = star.kind === 'black_hole';
    return {
      name: star.name,
      kind: blackHole
        ? 'Buraco negro supermassivo · centro da Via Láctea'
        : star.catalog
          ? 'Estrela de catálogo · ' + (star.source_name || 'HYG') + ' / J2000'
          : 'Objeto do modelo ilustrativo',
      distance:
        number(distancePc * lightYearsPerParsec, star.catalog ? 2 : 0) +
        (star.catalog ? ' anos-luz do Sol' : ' anos-luz (modelo)'),
      spectrum: blackHole
        ? 'Não se aplica — buraco negro'
        : star.spectral_type || star.spectral_class || 'Não catalogada',
      position: star.position.map((n) => number(n, 2)).join(' · ') + ' pc',
      note: blackHole
        ? 'Massa aproximada de 4 milhões de Sóis. O horizonte não emite luz: a linha tracejada é uma guia do limite teórico; a silhueta escura aparente é maior. Disco e anel luminosos são ilustrativos e ampliados, sem simulação relativística.'
        : star.catalog
          ? star.source_note ||
            'Referência J2000, coordenadas arredondadas. O movimento galáctico é ilustrativo; esta amostra não contém massa nem velocidades individuais.'
          : 'Objeto do modelo cinemático: atravessa braços de densidade e faz pequenas oscilações orbitais. Posição e cor são ilustrativas; não é uma identificação astronômica real.',
      focus: blackHole ? '◎ Aproximar horizonte de eventos' : '◎ Enquadrar estrela',
    };
  }

  function createGalaxyPanel({
    $,
    galaxyRenderer,
    galaxyDays,
    number,
    exoplanetSystem,
    galaxyState,
    simulationSession,
    selectGalaxyStar,
  }) {
    function updateGalaxyInspector() {
      const star = galaxyRenderer.get(galaxyRenderer.selected);
      $('galaxy-inspector').hidden = !star;
      document.body.classList.toggle('galaxy-star-selected', !!star);
      document.body.classList.toggle('galaxy-black-hole-selected', star?.kind === 'black_hole');
      if (!star) return;
      const blackHole = star.kind === 'black_hole';
      $('galaxy-black-hole-details').hidden = !blackHole;
      let distancePc = star.distance_pc;
      if (!star.catalog) {
        const days = galaxyDays();
        const sun = galaxyRenderer.position(galaxyRenderer.get('sun'), days);
        distancePc = Math.hypot(...galaxyRenderer.position(star, days).map((v, k) => v - sun[k]));
      }
      const description = describeStar(star, distancePc, getGalaxyRenderer().PC_LY, number);
      $('galaxy-object-name').textContent = description.name;
      $('galaxy-object-kind').textContent = description.kind;
      $('galaxy-object-distance').textContent = description.distance;
      $('galaxy-object-spectrum').textContent = description.spectrum;
      $('galaxy-object-position').textContent = description.position;
      $('galaxy-object-note').textContent = description.note;
      $('galaxy-focus').textContent = description.focus;
      if (blackHole) {
        $('galaxy-black-hole-mass').textContent = number(star.mass_solar, 0) + ' massas solares';
        $('galaxy-horizon-radius').textContent =
          number(star.schwarzschild_radius_km, 0) + ' km · raio de Schwarzschild aproximado';
        $('galaxy-black-hole-source').href = star.source_url;
      }
      const sample = exoplanetSystem(star.id);
      $('galaxy-choose-destination').hidden = !canChooseDestination(
        galaxyState.civilizationMap,
        star.id,
        simulationSession.snapshot?.system_id,
        sample,
      );
      const mission = simulationSession.snapshot?.interstellar?.missions.find(
        (m) => m.target === star.id,
      );
      $('galaxy-expedition-status').textContent = mission
        ? mission.status === 'outpost'
          ? 'Posto orbital da sua civilização'
          : 'Nave-semente em viagem · ' +
            number(
              Math.max(0, mission.arrival - simulationSession.snapshot.interstellar.days) /
                DAYS_PER_JULIAN_YEAR,
              1,
            ) +
            ' anos restantes'
        : '';
      $('galaxy-enter-system').hidden = star.id !== 'sun' && !sample;
      $('galaxy-enter-system').textContent = sample
        ? `Explorar ${sample.name} · ${sample.planets.length} planetas ↗`
        : 'Entrar no Sistema Solar ↗';
      $('galaxy-system-details').hidden = !sample;
      $('galaxy-system-summary').textContent = sample
        ? sample.planets.map((p) => `${p.name} (${number(p.period_days, 2)} d)`).join(' · ') +
          '. ' +
          sample.note +
          ' Raios ou massas ausentes são estimados. Cores, fases, planos orbitais e ambientes são ilustrativos.'
        : '';
      $('galaxy-system-source').href = sample?.source_url || '#';
      $('galaxy-research-links').replaceChildren();
      for (const [i, url] of (sample?.source_urls || []).entries()) {
        const link = document.createElement('a');
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener';
        link.textContent =
          ['Coordenadas · AAVSO ↗', 'Estrela · estudo de 2020 ↗', 'Não detecção · estudo de 2025 ↗'][
            i
          ] || 'Pesquisa ↗';
        const row = document.createElement('p');
        row.append(link);
        $('galaxy-research-links').append(row);
      }
    }
    let galaxyCatalogPage = 0;
    let galaxyCatalogEntries = null;
    function buildGalaxyList() {
      $('galaxy-star-list').replaceChildren();
      galaxyCatalogEntries ??= indexCatalog(
        galaxyRenderer.catalog,
        galaxyRenderer.blackHole,
        exoplanetSystem,
      );
      const { pages, currentPage, total, rows } = searchCatalog(
        galaxyCatalogEntries,
        $('galaxy-search').value,
        galaxyCatalogPage,
      );
      galaxyCatalogPage = currentPage;
      for (const { star } of rows) {
        const button = document.createElement('button');
        button.className = 'body-row' + (star.id === galaxyRenderer.selected ? ' active' : '');
        button.setAttribute('aria-label', 'Localizar ' + star.name);
        const dot = document.createElement('span');
        dot.className = 'body-dot';
        dot.style.background = star.color;
        const name = document.createElement('span');
        name.className = 'name';
        name.textContent = star.name;
        const sample = exoplanetSystem(star.id);
        if (sample || star.id === 'sun') {
          const badge = document.createElement('small');
          badge.className = 'system-badge';
          badge.textContent = '◉ Explorável' + (sample ? ' · ' + sample.planets.length : '');
          name.append(badge);
          button.setAttribute('aria-label', 'Localizar ' + star.name + ', sistema explorável');
        }
        const distance = document.createElement('span');
        distance.className = 'mass';
        distance.textContent =
          star.kind === 'black_hole'
            ? 'Centro galáctico'
            : number(star.distance_pc * getGalaxyRenderer().PC_LY, 1) + ' a.l.';
        button.append(dot, name, distance);
        button.onclick = () => selectGalaxyStar(star.id, true);
        $('galaxy-star-list').append(button);
      }
      const systems = getStarCatalog().planetary_systems;
      $('galaxy-catalog-count').textContent =
        galaxyRenderer.catalog.length +
        ' estrelas · ' +
        systems.length +
        ' sistemas extrasolares · ' +
        systems.reduce((n, s) => n + s.planets.length, 0) +
        ' planetas extrasolares · ' +
        total +
        ' resultados · página ' +
        (galaxyCatalogPage + 1) +
        '/' +
        pages;
      if (!total) {
        const empty = document.createElement('p');
        empty.textContent =
          'Nenhum resultado. Busque uma estrela, planeta ou designação de catálogo.';
        $('galaxy-star-list').append(empty);
      }
      if (pages > 1) {
        const navigation = document.createElement('div');
        navigation.className = 'catalog-pagination';
        for (const [label, delta] of /** @type {Array<[string,number]>} */ ([
          ['← Anterior', -1],
          ['Próxima →', 1],
        ])) {
          const button = document.createElement('button');
          button.textContent = label;
          button.disabled = galaxyCatalogPage + delta < 0 || galaxyCatalogPage + delta >= pages;
          button.onclick = () => {
            galaxyCatalogPage += delta;
            buildGalaxyList();
            $('galaxy-star-list').scrollTop = 0;
          };
          navigation.append(button);
        }
        $('galaxy-star-list').append(navigation);
      }
    }
    $('galaxy-search').oninput = () => {
      galaxyCatalogPage = 0;
      buildGalaxyList();
    };
    return { buildGalaxyList, updateGalaxyInspector };
  }

  function createGalaxyController({
    simulationSession,
    navigationState,
    sceneState,
    galaxyState,
    $,
    canvas,
    planetRenderer,
    galaxyRenderer,
    visitedSystems,
    galaxyDays,
    exoplanetSystem,
    currentSystemName,
    galaxyViewOptions,
    AU,
    number,
    simulationCalendar,
    labUI,
    updateAdaptiveTime,
    toast,
    api,
    buildList,
    systemDistance,
    navigationSpeed,
    beginCameraTransition,
    enterSystem,
    updateInspector,
    startOrbitComparison,
    zoom,
    home,
  }) {
    const { buildGalaxyList, updateGalaxyInspector } = createGalaxyPanel({
      $,
      galaxyRenderer,
      galaxyDays,
      number,
      exoplanetSystem,
      galaxyState,
      simulationSession,
      selectGalaxyStar,
    });
    function enterGalaxy() {
      if (!simulationSession.snapshot) return;
      galaxyRenderer.overview(true);
      navigationState.viewMode = 'galaxy';
      sceneState.pointers.clear();
      sceneState.drag = null;
      sceneState.pinched = false;
      sceneState.hits = [];
      document.body.classList.toggle('galaxy-mode', true);
      $('galaxy-view').hidden = false;
      $('open-galaxy').hidden = true;
      $('help').hidden = true;
      const brand = /** @type {HTMLElement} */ (document.querySelector('.brand'));
      if (brand) brand.inert = true;
      $('galaxy-return-civilization').hidden = !galaxyState.civilizationMap;
      $('universe').setAttribute(
        'aria-label',
        'Galáxia 3D. Arraste para girar, use a roda para aproximar e selecione uma estrela.',
      );
      $('galaxy-sun-action').textContent =
        !simulationSession.snapshot.system_id &&
        !simulationSession.snapshot.bodies.some((b) => b.id === 'sun')
          ? 'Abrir cenário sem Sol ↗'
          : 'Entrar no Sistema Solar ↗';
      $('galaxy-catalog-box').open = sceneState.width >= 760;
      buildGalaxyList();
      updateGalaxyInspector();
      updateGalaxyTime();
      $('galaxy-neighborhood').focus?.();
    }
    function leaveGalaxy(resumeCivilization = false) {
      if (navigationState.viewMode !== 'galaxy') return;
      if (planetRenderer.graphicsDeferred) planetRenderer.initializeGL();
      if (galaxyState.civilizationMap && !resumeCivilization) labUI.navigation(null, false, true);
      galaxyState.civilizationMap = null;
      navigationState.viewMode = 'solar';
      document.body.classList.toggle('galaxy-mode', false);
      $('galaxy-view').hidden = true;
      $('open-galaxy').hidden = true;
      $('help').hidden = false;
      const brand = /** @type {HTMLElement} */ (document.querySelector('.brand'));
      if (brand) brand.inert = false;
      if (!resumeCivilization) {
        if (!simulationSession.snapshot.stellar_experiment) navigationSpeed(35);
        navigationState.selected = null;
        navigationState.systemRoot = null;
        navigationState.following = false;
        navigationState.lastCameraFrame = 0;
        home();
      }
      $('universe').setAttribute(
        'aria-label',
        (currentSystemName() || 'Sistema Solar') +
          ' tridimensional interativo. Arraste para girar e use a roda para aproximar.',
      );
      $('back-solar').focus?.();
    }
    async function openPlanetarySystem(id) {
      if (galaxyState.switchingSystem || galaxyState.galaxyBusy || !simulationSession.snapshot)
        return;
      if (id !== 'sun' && !exoplanetSystem(id)) return;
      galaxyState.switchingSystem = true;
      try {
        if (planetRenderer.graphicsDeferred) {
          await window.preparePlanetTextures?.();
          const stages = {
            overview: 'Preparando a visão geral…',
            exploration: 'Preparando as superfícies dos planetas…',
            impact: 'Preparando os efeitos de colisão…',
          };
          const progress = $('loading-progress');
          await planetRenderer.prepareSystem(galaxyRenderer.get(id), (stage) => {
            $('loading-label').textContent = stages[stage];
            progress.value = Object.keys(stages).indexOf(stage) + 1;
          });
          progress.value = progress.max;
        }
        const before = await api('state');
        const current = before.system_id || 'sun';
        if (id !== current) {
          visitedSystems.set(current, before);
          const next = JSON.parse(
            JSON.stringify(
              visitedSystems.get(id) ||
                (id === 'sun' ? getInitial() : getExoplanets().create(id, before.epoch)),
            ),
          );
          next.interstellar = before.interstellar;
          await api('load', next, { playback: { paused: before.paused, speed: before.speed } });
          galaxyState.galaxyTimeOffset += before.time - simulationSession.snapshot.time;
        }
        leaveGalaxy();
        sceneState.trails.clear();
        sceneState.orbitStamp = -Infinity;
        const sample = exoplanetSystem(id);
        if (sample) {
          navigationState.targetDistance =
            Math.max(
              0.08,
              ...simulationSession.snapshot.bodies
                .filter((b) => b.kind === 'planet')
                .map((b) => Math.hypot(...b.position)),
            ) * 3.6;
          navigationState.distance = navigationState.targetDistance;
          toast(sample.name + ' · planetas reais; superfícies e ambientes ilustrativos.');
        }
      } catch (error) {
        toast(error.message);
      } finally {
        galaxyState.switchingSystem = false;
        if ($('galaxy-loading').open) $('galaxy-loading').close();
      }
    }
    function selectGalaxyStar(id, focus = false) {
      if (!galaxyRenderer.get(id)) return;
      galaxyRenderer.selected = id;
      if (focus) galaxyRenderer.focus(id);
      buildGalaxyList();
      updateGalaxyInspector();
    }
    $('galaxy-labels').onchange = (e) => (galaxyViewOptions.labels = e.target.checked);
    $('galaxy-orbits').onchange = (e) => (galaxyViewOptions.orbits = e.target.checked);
    $('galaxy-overview').onclick = () => galaxyRenderer.overview();
    $('galaxy-neighborhood').onclick = () => {
      galaxyRenderer.neighborhood();
      updateGalaxyInspector();
    };
    $('galaxy-center').onclick = () => selectGalaxyStar('sagittarius-a-star', true);
    $('galaxy-horizon-guide').onchange = (e) => (galaxyRenderer.horizonGuide = e.target.checked);
    $('galaxy-top').onclick = () => galaxyRenderer.top();
    $('galaxy-zoom-in').onclick = () => galaxyRenderer.zoom(0.7);
    $('galaxy-zoom-out').onclick = () => galaxyRenderer.zoom(1.4);
    $('galaxy-focus').onclick = () => {
      if (galaxyRenderer.selected) galaxyRenderer.focus(galaxyRenderer.selected);
    };
    $('galaxy-close-inspector').onclick = () => {
      galaxyRenderer.releaseFocus();
      galaxyRenderer.selected = null;
      updateGalaxyInspector();
    };
    $('galaxy-enter-system').onclick = () => openPlanetarySystem(galaxyRenderer.selected);

    canvas.addEventListener('contextmenu', (e) => {
      if (navigationState.viewMode === 'galaxy') e.preventDefault();
    });
    function updateGalaxyTime() {
      if (!simulationSession.snapshot) return;
      if (navigationState.viewMode === 'galaxy') updateGalaxyInspector();
      const date = simulationCalendar(simulationSession.snapshot.time);
      $('galaxy-date').textContent = date.date;
      $('galaxy-date').dateTime = date.iso;
      $('galaxy-clock').textContent = date.clock;
      $('galaxy-elapsed').textContent =
        number(simulationSession.snapshot.time / DAYS_PER_JULIAN_YEAR, 2) +
        ' anos decorridos · ' +
        number(simulationSession.snapshot.speed, 1) +
        ' dias/s';
      $('galaxy-pause').textContent = simulationSession.snapshot.paused ? '▶ Retomar' : 'Ⅱ Pausar';
      $('galaxy-pause').disabled = galaxyState.galaxyBusy;
      $('galaxy-speed').disabled = galaxyState.galaxyBusy;
      $('galaxy-years').disabled = galaxyState.galaxyBusy;
      $('galaxy-step').disabled = galaxyState.galaxyBusy;
      $('galaxy-sun').disabled = galaxyState.galaxyBusy;
      if (document.activeElement !== $('galaxy-speed'))
        $('galaxy-speed').value =
          (Math.log(simulationSession.snapshot.speed / 0.1) / Math.log(3650)) * 100;
    }
    $('galaxy-pause').onclick = () => {
      if (simulationSession.snapshot && !galaxyState.galaxyBusy)
        return api('control', { paused: !simulationSession.snapshot.paused }).catch((e) =>
          toast(e.message),
        );
    };
    $('galaxy-speed').oninput = (e) => {
      if (!galaxyState.galaxyBusy)
        return api('control', { speed: 0.1 * Math.pow(3650, Number(e.target.value) / 100) }).catch(
          (e) => toast(e.message),
        );
    };
    $('galaxy-step').onclick = async () => {
      if (galaxyState.galaxyBusy) return;
      galaxyState.galaxyBusy = true;
      updateGalaxyTime();
      $('galaxy-step').textContent = 'Avançando todo o sistema…';
      try {
        const years = Number($('galaxy-years').value);
        await api('time-jump', { years });
        toast(
          'Galáxia e sistema ativo atualizados: ' +
            number(years, 0) +
            ' anos no calendário compartilhado.',
        );
      } catch (error) {
        toast(error.message);
      } finally {
        galaxyState.galaxyBusy = false;
        $('galaxy-step').textContent = 'Avançar tempo';
        updateGalaxyTime();
      }
    };
    $('open-galaxy').onclick = enterGalaxy;
    $('galaxy-sun').onclick = () => openPlanetarySystem('sun');
    $('collision-evolve').onclick = async () => {
      try {
        const before = simulationSession.snapshot.time;
        await api('lab-step', { days: 30 }, { replayDisk: true });
        const packets = simulationSession.snapshot.bodies.filter((b) => b.debris);
        const moons = simulationSession.snapshot.bodies.filter((b) =>
          b.name.startsWith('Lua de impacto'),
        );
        $('collision-feedback').textContent =
          `${number(simulationSession.snapshot.time - before, 2)} dias avançados · ${packets.length} pacotes de detritos · ${moons.length} luas formadas. O passo avança todo o sistema; encontros próximos podem limitar o tempo alcançado.`;
      } catch (error) {
        $('collision-feedback').textContent = error.message;
      }
    };
    $('body-search').oninput = buildList;
    $('fit-moons').onclick = () => {
      const root = simulationSession.snapshot?.bodies.find(
        (b) => b.id === navigationState.systemRoot,
      );
      if (root) {
        navigationState.targetDistance = systemDistance(root, true);
        navigationState.following = false;
        updateInspector();
      }
    };
    $('back-solar').onclick = () => (navigationState.systemRoot ? home() : enterGalaxy());
    $('open-system').onclick = () =>
      navigationState.selected && enterSystem(navigationState.selected);
    $('home').onclick = home;
    $('top').onclick = () => {
      navigationState.cameraTransition = null;
      navigationState.pitch = 1.56;
      navigationState.roll = 0;
    };
    $('zoom-in').onclick = () => zoom(0.7);
    $('zoom-out').onclick = () => zoom(1.4);
    $('orbits').onchange = (e) => (sceneState.showOrbits = e.target.checked);
    $('labels').onchange = (e) => (sceneState.showLabels = e.target.checked);
    $('real-scale').onchange = (e) => {
      sceneState.realScale = e.target.checked;
      if (sceneState.realScale) toast('Escala real: aproxime para enxergar os planetas.');
    };
    $('close-inspector').onclick = () => {
      navigationState.selected = null;
      navigationState.following = false;
      buildList();
      updateInspector();
    };
    $('explore-close').onclick = () => {
      const body = simulationSession.snapshot?.bodies.find((b) => b.id === navigationState.selected);
      if (
        navigationState.viewMode !== 'solar' ||
        !body ||
        (body.id !== 'sun' && !['planet', 'moon'].includes(body.kind))
      )
        return;
      // Re-arm proximity controls after a manual dismissal; they open on arrival.
      labUI.navigation(null, false, true);
      navigationState.following = true;
      navigationState.targetDistance =
        body.id === 'sun' ? stellarDistance(body) : Math.max(0.000002, (body.radius / AU) * 4);
      beginCameraTransition(body.position, navigationState.yaw, navigationState.pitch);
      updateInspector();
    };
    $('stellar-simple').onclick = () => {
      if (!simulationSession.snapshot?.bodies.some((b) => b.id === 'sun')) return;
      leaveGalaxy();
      navigationState.systemRoot = null;
      navigationState.selected = 'sun';
      $('explore-close').onclick();
    };
    $('follow').onclick = () => {
      navigationState.cameraTransition = null;
      navigationState.following = !navigationState.following;
      if (navigationState.following) {
        const b = simulationSession.snapshot.bodies.find((b) => b.id === navigationState.selected);
        navigationState.targetDistance = navigationState.systemRoot
          ? systemDistance(
              simulationSession.snapshot.bodies.find((x) => x.id === navigationState.systemRoot),
            )
          : b.kind === 'star'
            ? 7
            : Math.max(0.04, (b.radius / AU) * 120);
      }
      updateInspector();
    };
    $('pause').onclick = () =>
      simulationSession.snapshot &&
      api('control', { paused: !simulationSession.snapshot.paused }).catch((e) => toast(e.message));
    $('adaptive-time').onchange = (e) => {
      simulationSession.adaptiveTime = e.target.checked;
      simulationSession.effectivePlaybackSpeed = null;
      if (!simulationSession.adaptiveTime) planetRenderer.stopLunarPlayback();
      updateAdaptiveTime();
    };

    $('speed').oninput = (e) => {
      const speed = 0.1 * Math.pow(3650, e.target.value / 100);
      $('speed-value').textContent = `${number(speed, 1)} dias / s`;
      clearTimeout(simulationSession.speedTimer);
      simulationSession.speedTimer = setTimeout(
        () => api('control', { speed }).catch((e) => toast(e.message)),
        100,
      );
    };
    $('reset').onclick = async () => {
      if (!confirm('Reiniciar o Sistema Solar? Salve antes se quiser manter suas alterações.'))
        return;
      try {
        await api('reset');
        galaxyState.galaxyTimeOffset = 0;
        visitedSystems.clear();
        home();
        toast('Sistema Solar reiniciado.');
      } catch (e) {
        toast(e.message);
      }
    };
    $('remove').onclick = async () => {
      if (
        !navigationState.selected ||
        !confirm(
          navigationState.selected === 'sun'
            ? 'Remover a estrela central? Os planetas manterão suas posições e velocidades, sob a gravidade dos corpos restantes.'
            : simulationSession.snapshot.bodies.some((b) => b.parent === navigationState.selected)
              ? 'Remover este planeta e suas luas do cenário?'
              : 'Remover este corpo do cenário?',
        )
      )
        return;
      const id = navigationState.selected;
      try {
        const before = await api('state');
        const removed = before.bodies.find((b) => b.id === id);
        const after = await api('remove', { id });
        home();
        if (removed && ['planet', 'star'].includes(removed.kind) && removed.mass > 0)
          startOrbitComparison(before, after, removed);
        toast(
          'Corpo removido. A gravidade foi recalculada; as posições mudam conforme o tempo avança.',
        );
      } catch (e) {
        toast(e.message);
      }
    };
    $('save').onclick = async () => {
      try {
        const snapshot = { ...(await api('state')) };
        snapshot.exploration = {
          version: 1,
          galaxy_days: galaxyDays(),
          systems: [...visitedSystems]
            .filter(([id]) => id !== (snapshot.system_id || 'sun'))
            .map(([id, scenario]) => ({ id, scenario })),
        };
        const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `galaxy-simulator-dia-${Math.floor(snapshot.time)}.json`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast('Cenário exportado em JSON.');
      } catch (e) {
        toast(e.message);
      }
    };
    $('load').onclick = () => $('file').click();
    $('file').onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        if (file.size > 10000000) throw new Error('O arquivo deve ter até 10 MB.');
        const data = JSON.parse(await file.text());
        const restored = new Map();
        if (data.exploration) {
          if (
            data.exploration.version !== 1 ||
            !Array.isArray(data.exploration.systems) ||
            data.exploration.systems.length > getStarCatalog().planetary_systems.length + 1
          )
            throw new Error('Arquivo de exploração inválido.');
          for (const entry of data.exploration.systems) {
            if (
              (entry.id !== 'sun' && !exoplanetSystem(entry.id)) ||
              restored.has(entry.id) ||
              (entry.scenario.system_id || 'sun') !== entry.id
            )
              throw new Error('Sistema salvo inválido.');
            const validator = createLocalSimulation();
            restored.set(entry.id, validator.request('load', entry.scenario));
          }
        }
        const savedGalaxyDays = data.exploration?.galaxy_days;
        if (
          savedGalaxyDays != null &&
          (!Number.isFinite(savedGalaxyDays) || savedGalaxyDays < 0 || savedGalaxyDays > 1e10)
        )
          throw new Error('Tempo galáctico inválido.');
        await api('load', data);
        galaxyState.galaxyTimeOffset =
          savedGalaxyDays == null ? 0 : savedGalaxyDays - simulationSession.snapshot.time;
        visitedSystems.clear();
        for (const [id, scenario] of restored) visitedSystems.set(id, scenario);
        const snapshot = simulationSession.snapshot;
        if (snapshot.stellar_experiment && snapshot.bodies.some((body) => body.id === 'sun')) {
          // Abrir diretamente no centro evita que a navegação de uma lua
          // substitua a velocidade gravada no experimento.
          if (navigationState.viewMode === 'galaxy')
            await openPlanetarySystem(snapshot.system_id || 'sun');
          navigationState.systemRoot = null;
          navigationState.selected = 'sun';
        }
        home();
        toast(
          simulationSession.snapshot.paused
            ? 'Cenário carregado e pausado.'
            : 'Cenário carregado em execução.',
        );
      } catch (err) {
        toast(err instanceof SyntaxError ? 'Arquivo JSON inválido.' : err.message);
      } finally {
        e.target.value = '';
      }
    };

    return { enterGalaxy, updateGalaxyTime, selectGalaxyStar, leaveGalaxy, openPlanetarySystem };
  }

  function createCivilizationController({
    simulationSession,
    galaxyState,
    navigationState,
    $,
    galaxyRenderer,
    exoplanetSystem,
    AU,
    number,
    labUI,
    toast,
    api,
    beginCameraTransition,
    selectBody,
    updateInspector,
    enterGalaxy,
    leaveGalaxy,
    openPlanetarySystem,
    selectGalaxyStar,
    choosePreset,
  }) {
    function interstellarName(id) {
      return id === 'sun' ? 'Sistema Solar' : exoplanetSystem(id)?.name || id;
    }
    const civilizationStages = ['planetary', 'stellar', 'galactic'];
    let recommendedCivilizationStage = '';
    let expeditionSystem = '';
    let missionListSignature = '';
    let sectorMapSignature = '';
    function updateCivilization(resetStage = false) {
      if (!simulationSession.snapshot || !labUI.civilizationOpen || galaxyState.civilizationMap)
        return;
      const network = simulationSession.snapshot.interstellar;
      const interstellar = getInterstellar();
      const metrics = interstellar.metrics(simulationSession.snapshot);
      $('civilization-summary').textContent =
        'K global: ' +
        (metrics.kardashev === null ? '—' : number(metrics.kardashev, 3)) +
        ' · ' +
        metrics.power_w.toExponential(3) +
        ' W · ' +
        metrics.outposts +
        (metrics.outposts === 1 ? ' posto' : ' postos');
      const origin = simulationSession.snapshot.system_id || 'sun';
      if (expeditionSystem !== origin) {
        expeditionSystem = origin;
        const select = $('expedition-target');
        const destinations = [
          'sun',
          ...getStarCatalog().planetary_systems.map((s) => s.star_id),
        ].filter((id) => id !== origin);
        select.replaceChildren();
        for (const id of destinations) {
          const option = document.createElement('option');
          option.value = id;
          option.textContent = interstellarName(id);
          select.append(option);
        }
        select.value =
          destinations.find(
            (id) =>
              !network.missions.some((m) => m.target === id) &&
              !network.systems.some((s) => s.id === id && s.population >= 1),
          ) || destinations[0];
        $('civilization-feedback').textContent = '';
      }
      const quote = interstellar.quote(simulationSession.snapshot, $('expedition-target').value);
      const source = simulationSession.snapshot.bodies.find((b) => b.id === quote.source);
      $('civilization-origin').textContent =
        'Origem: ' +
        interstellarName(origin) +
        (source ? ' · ' + source.name : quote.source === 'outpost' ? ' · posto orbital' : '');
      $('expedition-quote').textContent =
        quote.distance_ly > 0
          ? number(quote.distance_ly, 2) +
            ' anos-luz · ' +
            number(quote.years, 1) +
            ' anos a 0,1 c · ' +
            number(quote.cost, 0) +
            ' pontos industriais'
          : 'Selecione um destino explorável.';
      $('expedition-reason').textContent = quote.reason || 'Pronta para lançar.';
      $('expedition-launch').disabled = !!quote.reason || interstellarBusy;
      const routes = network.missions.map(
        (m) =>
          interstellarName(m.origin) +
          ' → ' +
          interstellarName(m.target) +
          ' · ' +
          (m.status === 'outpost'
            ? 'Posto orbital estabelecido'
            : number(Math.max(0, m.arrival - network.days) / DAYS_PER_JULIAN_YEAR, 1) +
              ' anos até a chegada'),
      );
      const missionKey = routes.join('|');
      if (missionListSignature !== missionKey) {
        missionListSignature = missionKey;
        $('expedition-list').replaceChildren(
          ...routes.map((text) => {
            const row = document.createElement('p');
            row.className = 'expedition-row';
            row.textContent = text;
            return row;
          }),
        );
      }
      updateOutpost();
      const dysons = updateStrategy(metrics);
      const world = simulationSession.snapshot.bodies.find(
        (b) => b.id === labUI.target && b.environment?.civilization,
      );
      const projects = world?.environment.civilization.space?.projects || {};
      const count = (ids) => ids.filter((id) => projects[id] === 1).length;
      const planetary = count(['satellites', 'orbital']);
      const stellar = count(['collectors', 'dyson']);
      const k = world ? getLab().gameMetrics(world, simulationSession.snapshot).kardashev : null;
      $('planetary-stage-status').textContent = world
        ? planetary + '/2 obras' + (k >= 1 ? ' · K ≥ 1' : '')
        : 'Obras locais indisponíveis';
      $('stellar-stage-status').textContent = quote.source
        ? 'Origem apta a lançar'
        : stellar + '/2 obras' + (k >= 2 ? ' · K ≥ 2' : '');
      $('galactic-stage-status').textContent =
        metrics.kardashev >= 3
          ? 'Tipo III alcançado'
          : dysons >= 3
            ? metrics.sectors + '/12 setores integrados'
            : dysons + '/3 postos com Dyson';
      const next =
        metrics.outposts > dysons || dysons >= 3 || network.sectors?.length
          ? 'galactic'
          : quote.source || network.missions.length || planetary === 2
            ? 'stellar'
            : 'planetary';
      if (resetStage || next !== recommendedCivilizationStage) {
        recommendedCivilizationStage = next;
        for (const stage of civilizationStages)
          $('civilization-stage-' + stage).open = stage === next;
      }
    }
    function updateStrategy(m) {
      const M = getInterstellar();
      const net = simulationSession.snapshot.interstellar;
      const dysons = net.missions.filter(
        (x) => x.status === 'outpost' && x.base.projects.dyson === 1 && x.luminosity_solar > 0,
      ).length;
      $('strategy-objective').textContent =
        m.kardashev >= 3
          ? 'Tipo III alcançado · civilização galáctica'
          : dysons < 3
            ? 'Objetivo: desenvolver ' + dysons + '/3 postos com Dyson'
            : 'Objetivo: integrar setores até Kardashev III';
      $('strategy-next').hidden = dysons >= 3 || m.outposts > 0;
      $('strategy-next').textContent = net.missions.length
        ? 'Aguarde a chegada das naves para desenvolver os postos.'
        : 'Lance expedições no Tipo II para estabelecer os primeiros postos.';
      $('strategy-progress').value = Math.min(1, m.power_w / 1e36);
      $('strategy-energy').textContent =
        number(Math.min(100, m.power_w / 1e34), 2) +
        '% de 10³⁶ W · ' +
        number(m.sectorStars, 0) +
        ' estrelas integradas · ' +
        m.sectors +
        '/12 setores completos';
      $('strategy-start').hidden =
        net.campaign ||
        net.missions.length > 0 ||
        (!!simulationSession.snapshot.system_id && simulationSession.snapshot.system_id !== 'sun');
      $('strategy-start-hint').hidden = $('strategy-start').hidden;
      $('strategy-start').disabled = interstellarBusy;
      const sectors = M.sectorStatus(simulationSession.snapshot);
      const signature = JSON.stringify([
        interstellarBusy,
        sectors.map((q) => [q.reason, q.origin, Math.floor(q.progress * 100)]),
      ]);
      if (signature === sectorMapSignature) return dysons;
      sectorMapSignature = signature;
      $('sector-map').replaceChildren();
      for (const q of sectors) {
        const button = document.createElement('button');
        button.className =
          'sector-card ' + (q.owned ? (q.progress === 1 ? 'integrated' : 'expanding') : '');
        button.textContent =
          q.name +
          ' · ' +
          (q.owned ? number(q.progress * 100, 1) + '%' : number(q.years / 1000, 0) + ' mil anos') +
          (!q.reason ? ' · Conquistar' : '');
        button.title = q.reason || 'Conquistar por 1.500.000 pontos industriais';
        button.disabled = interstellarBusy;
        button.onclick = () => {
          $('sector-detail').textContent =
            q.name +
            ' · ' +
            (q.reason || 'Expansão disponível') +
            ' · ' +
            (q.origin
              ? 'Estaleiro: ' + interstellarName(q.origin)
              : '1 bilhão de estrelas · coleta de 50,1% da potência solar média') +
            '.';
          if (!q.reason) strategyAction('sector-conquer', { target: q.id });
        };
        $('sector-map').append(button);
      }
      return dysons;
    }
    async function strategyAction(path, data = {}) {
      if (interstellarBusy) return;
      interstellarBusy = true;
      updateCivilization();
      try {
        await api(path, data);
        $('civilization-feedback').textContent =
          path === 'campaign-start'
            ? 'Era interestelar iniciada. Escolha seu primeiro destino e lance a nave-semente.'
            : 'Frota de expansão enviada. Avance o tempo para integrar o setor e gerar energia.';
      } catch (error) {
        $('civilization-feedback').textContent = error.message;
      } finally {
        interstellarBusy = false;
        updateCivilization();
      }
    }
    $('strategy-start').onclick = () => strategyAction('campaign-start');
    function openCivilizationMap(mode) {
      galaxyState.civilizationMap = mode;
      enterGalaxy();
      if (mode === 'destination') selectGalaxyStar($('expedition-target').value, true);
    }
    function returnToCivilization(destination) {
      const button = $(
        galaxyState.civilizationMap === 'destination' ? 'expedition-map-view' : 'strategy-map-view',
      );
      if (destination) $('expedition-target').value = destination;
      leaveGalaxy(true);
      updateCivilization();
      button.focus();
    }
    $('expedition-map-view').onclick = () => openCivilizationMap('destination');
    $('strategy-map-view').onclick = () => openCivilizationMap('territories');
    $('galaxy-return-civilization').onclick = () => returnToCivilization();
    $('galaxy-choose-destination').onclick = () => returnToCivilization(galaxyRenderer.selected);
    let interstellarBusy = false;
    let outpostOptionsKey = '';
    function updateOutpost() {
      const M = getInterstellar();
      const posts =
        simulationSession.snapshot.interstellar?.missions.filter((m) => m.status === 'outpost') || [];
      $('outpost-manager').hidden = !posts.length;
      const key = posts.map((m) => m.target).join('|');
      if (key !== outpostOptionsKey) {
        const previous = $('outpost-target').value;
        outpostOptionsKey = key;
        $('outpost-target').replaceChildren();
        for (const m of posts) {
          const option = document.createElement('option');
          option.value = m.target;
          option.textContent = interstellarName(m.target);
          $('outpost-target').append(option);
        }
        $('outpost-target').value = posts.some((m) => m.target === previous)
          ? previous
          : posts[0]?.target || '';
      }
      const target = $('outpost-target').value;
      const m = M.baseFor(simulationSession.snapshot, target);
      if (!m) return;
      $('outpost-summary').textContent =
        number(m.base.industry, 0) +
        ' pontos industriais · ' +
        (m.luminosity_solar > 0 ? (m.base.projects.industry === 1 ? '1.000' : '100') : '0') +
        '/ano · ' +
        M.basePower(simulationSession.snapshot, m).toExponential(3) +
        ' W';
      for (const p of M.projectStatus(simulationSession.snapshot, target)) {
        $('outpost-' + p.id + '-status').textContent =
          p.name +
          ' · ' +
          number(p.progress * 100, 1) +
          '% · ' +
          number(p.cost, 0) +
          ' pontos · ' +
          number(p.years, 0) +
          ' anos de obra';
        $('outpost-' + p.id + '-progress').value = p.progress;
        const button = $('outpost-' + p.id + '-build');
        button.disabled = !!p.reason || interstellarBusy;
        button.textContent =
          p.reason ||
          (Object.hasOwn(m.base.projects, p.id) ? 'Retomar ' + p.name : 'Construir ' + p.name);
      }
      $('outpost-pause').disabled = !m.base.active || interstellarBusy;
      $('outpost-view').disabled = interstellarBusy;
    }
    $('outpost-target').onchange = updateOutpost;
    async function buildOutpost(project) {
      if (interstellarBusy) return;
      interstellarBusy = true;
      updateCivilization();
      try {
        await api('interstellar-build', { target: $('outpost-target').value, project });
        $('civilization-feedback').textContent =
          project === 'pause'
            ? 'Obra pausada. A indústria continua acumulando.'
            : 'Obra iniciada. Avance o tempo para acompanhar.';
      } catch (error) {
        $('civilization-feedback').textContent = error.message;
      } finally {
        interstellarBusy = false;
        updateCivilization();
      }
    }
    for (const id of ['industry', 'collectors', 'dyson'])
      $('outpost-' + id + '-build').onclick = () => buildOutpost(id);
    $('outpost-pause').onclick = () => buildOutpost('pause');
    $('outpost-view').onclick = async () => {
      const target = $('outpost-target').value;
      if (!getInterstellar().baseFor(simulationSession.snapshot, target)) return;
      $('lab-dialog').close();
      await openPlanetarySystem(target);
      if ((simulationSession.snapshot.system_id || 'sun') !== target) return;
      const star = simulationSession.snapshot.bodies.find((b) => b.id === 'sun' && b.kind === 'star');
      if (!star) {
        toast('A estrela foi removida deste cenário.');
        return;
      }
      selectBody(star.id);
      navigationState.following = true;
      navigationState.targetDistance = Math.max(0.00002, (star.radius / AU) * 12);
      beginCameraTransition(star.position, 0.35, 0.4);
      updateInspector();
    };
    $('expedition-target').onchange = () => updateCivilization();
    $('expedition-launch').onclick = async () => {
      if (interstellarBusy) return;
      interstellarBusy = true;
      updateCivilization();
      try {
        await api('interstellar-launch', { target: $('expedition-target').value });
        $('civilization-feedback').textContent =
          'Nave-semente lançada. Avance o tempo para acompanhar a viagem.';
      } catch (error) {
        $('civilization-feedback').textContent = error.message;
      } finally {
        interstellarBusy = false;
        updateCivilization();
      }
    };
    $('civilization-save').onclick = () => $('save').onclick();
    $('help').onclick = () => $('help-dialog').showModal();
    $('open-add').onclick = () => {
      $('form-error').textContent = '';
      const addOption = document.createElement('option');
      addOption.value = '';
      addOption.textContent = 'Adicionar novo corpo';
      $('replace-select').replaceChildren(addOption);
      for (const planet of simulationSession.snapshot.bodies.filter((b) => b.kind === 'planet')) {
        const option = document.createElement('option');
        option.value = planet.id;
        option.textContent = `Substituir ${planet.name}`;
        $('replace-select').append(option);
      }
      $('replace-select').value = '';
      $('replace-field').hidden = !!navigationState.systemRoot;
      $('replace-select').disabled = !!navigationState.systemRoot;
      document
        .querySelectorAll('[data-preset]')
        .forEach(
          /** @param {HTMLElement} b */ (b) =>
            (b.hidden = !!navigationState.systemRoot && b.dataset.preset !== 'moon'),
        );
      choosePreset(navigationState.systemRoot ? 'moon' : 'planet');
      $('add-dialog').showModal();
    };
    document
      .querySelectorAll('.close-dialog')
      .forEach(
        /** @param {HTMLElement} button */ (button) =>
          (button.onclick = () => button.closest('dialog').close()),
      );
    document.querySelectorAll('dialog').forEach((dialog) =>
      dialog.addEventListener('click', (e) => {
        if (e.target === dialog) {
          const r = dialog.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
            dialog.close();
        }
      }),
    );

    return { updateCivilization, returnToCivilization, strategyAction };
  }

  function createCreationController({
    simulationSession,
    navigationState,
    sceneState,
    galaxyState,
    $,
    galaxyRenderer,
    AU,
    G,
    number,
    genesis,
    toast,
    api,
    enterSystem,
    selectBody,
    zoom,
    home,
    returnToCivilization,
  }) {
    const presets = {
      planet: {
        name: 'Novo planeta',
        mass: 1,
        radius: EARTH_RADIUS_KM,
        color: '#b9a2ff',
        a: 2.5,
        e: 0.05,
        inclination: 0,
        phase: 45,
      },
      moon: {
        name: 'Nova lua',
        mass: 0.001,
        radius: 1000,
        color: '#c6cbd4',
        a: 384400,
        e: 0.01,
        inclination: 5,
        phase: 90,
      },
      comet: {
        name: 'Novo cometa',
        mass: 1e-10,
        radius: 5,
        color: '#a0e9ee',
        a: 12,
        e: 0.85,
        inclination: 35,
        phase: 12,
      },
      asteroid: {
        name: 'Novo asteroide',
        mass: 0.0001,
        radius: 200,
        color: '#afa59d',
        a: 2.8,
        e: 0.18,
        inclination: 8,
        phase: 120,
      },
    };
    Object.assign(presets, {
      neutron_star: {
        name: 'Estrela de nêutrons',
        mass: 466000,
        radius: 12,
        color: '#c3eaff',
        a: 15,
        e: 0.05,
        inclination: 0,
        phase: 45,
      },
      black_hole: {
        name: 'Buraco negro',
        mass: 1665000,
        radius: 14.8,
        color: '#ffac66',
        a: 30,
        e: 0.05,
        inclination: 0,
        phase: 45,
      },
      pulsar: {
        name: 'Novo pulsar',
        mass: 466000,
        radius: 12,
        color: '#8bcfff',
        a: 20,
        e: 0.05,
        inclination: 15,
        phase: 45,
      },
      magnetar: {
        name: 'Novo magnetar',
        mass: 600000,
        radius: 12,
        color: '#db9aff',
        a: 25,
        e: 0.05,
        inclination: 10,
        phase: 45,
      },
    });
    // Friendly controls and exact elements share the existing creation payload.
    function orbitPreviewPoint(e, phase) {
      const mean = degreesToRadians(phase);
      // Bisection remains stable for nearly parabolic ellipses.
      let lo = 0;
      let hi = 2 * Math.PI;
      for (let n = 0; n < 48; n++) {
        const mid = (lo + hi) / 2;
        if (mid - e * Math.sin(mid) < mean) lo = mid;
        else hi = mid;
      }
      const E = (lo + hi) / 2;
      return { x: 180 + 82 * Math.cos(E), y: 100 - 82 * Math.sqrt(1 - e * e) * Math.sin(E) };
    }
    function updateFriendlyOrbit() {
      const form = $('add-form');
      const moon = form.elements.kind.value === 'moon';
      const a = Number(form.elements.a.value);
      const e = Number(form.elements.e.value);
      const tilt = Number(form.elements.inclination.value);
      const phase = Number(form.elements.phase.value);
      for (const [id, key] of [
        ['orbit-size', 'a'],
        ['orbit-shape', 'e'],
        ['orbit-tilt', 'inclination'],
        ['orbit-start', 'phase'],
      ])
        $(id).value = form.elements[key].value;
      $('orbit-size').min = form.elements.a.min;
      $('orbit-size').max = form.elements.a.max;
      $('orbit-size-unit').textContent = moon ? 'em km do planeta' : 'em distâncias Terra–Sol';
      $('orbit-shortcuts').hidden = moon;
      const valid =
        Number.isFinite(a) &&
        a > 0 &&
        Number.isFinite(e) &&
        e >= 0 &&
        e < 1 &&
        Number.isFinite(tilt) &&
        Number.isFinite(phase) &&
        phase >= 0 &&
        phase <= 360;
      if (!valid) {
        $('orbit-size-hint').textContent = 'Informe valores válidos para atualizar a prévia.';
        return;
      }
      const references = [
        { a: 0.387, name: 'Mercúrio' },
        { a: 0.723, name: 'Vênus' },
        { a: 1, name: 'Terra' },
        { a: 1.524, name: 'Marte' },
        { a: 5.203, name: 'Júpiter' },
        { a: 9.537, name: 'Saturno' },
        { a: 19.19, name: 'Urano' },
        { a: 30.07, name: 'Netuno' },
      ];
      let reference = '';
      if (!moon) {
        const near = references.find((r) => Math.abs(a - r.a) / r.a < 0.08);
        const next = references.findIndex((r) => r.a > a);
        reference = near
          ? `Tamanho parecido com a órbita de ${near.name}.`
          : next === 0
            ? 'Menor que a órbita de Mercúrio.'
            : next === -1
              ? 'Maior que a órbita de Netuno.'
              : `Entre os tamanhos das órbitas de ${references[next - 1].name} e ${references[next].name}.`;
      }
      $('orbit-size-hint').textContent = moon
        ? 'Medida entre os centros. O caminho precisa ficar fora da superfície do planeta.'
        : `${number(a, 3)} vezes a distância média Terra–Sol. ${reference}`;
      $('orbit-shape-value').textContent =
        e < 0.02
          ? 'Quase circular'
          : e < 0.25
            ? 'Pouco alongada'
            : e < 0.7
              ? 'Alongada'
              : 'Muito alongada';
      $('orbit-shape').setAttribute('aria-valuetext', $('orbit-shape-value').textContent);
      $('orbit-tilt-value').textContent =
        `${number(tilt, 1)}° · ${tilt < 1 ? 'Alinhada' : tilt > 90 ? 'Sentido inverso' : tilt === 90 ? 'Perpendicular' : 'Inclinada'}`;
      $('orbit-tilt').setAttribute('aria-valuetext', $('orbit-tilt-value').textContent);
      $('orbit-start-value').textContent = `${number((phase / 360) * 100, 1)}% da volta em tempo`;
      $('orbit-start').setAttribute('aria-valuetext', $('orbit-start-value').textContent);
      const point = orbitPreviewPoint(e, phase);
      $('orbit-preview-path').setAttribute('ry', 82 * Math.sqrt(1 - e * e));
      $('orbit-preview-center').setAttribute('cx', 180 + 82 * e);
      $('orbit-preview-center').style.fill = moon ? '#c5b6ff' : '#ffdc8a';
      $('orbit-preview-body').setAttribute('cx', point.x);
      $('orbit-preview-body').setAttribute('cy', point.y);
      $('orbit-preview-body').style.fill = form.elements.color.value;
      $('orbit-preview').setAttribute(
        'aria-label',
        `Órbita ${$('orbit-shape-value').textContent.toLowerCase()}. Clique para escolher a posição inicial; o controle abaixo também permite ajustar.`,
      );
      const unit = moon ? 'km' : 'distâncias Terra–Sol';
      $('orbit-distance-summary').textContent =
        `Mais perto: ${number(a * (1 - e), moon ? 0 : 3)} · Mais longe: ${number(a * (1 + e), moon ? 0 : 3)} ${unit}`;
      const angle = degreesToRadians(tilt);
      const dx = 80 * Math.cos(angle);
      const dy = 26 * Math.sin(angle);
      $('orbit-tilt-line').setAttribute('d', `M${150 - dx} ${36 + dy}L${150 + dx} ${36 - dy}`);
    }
    for (const [id, key] of [
      ['orbit-size', 'a'],
      ['orbit-shape', 'e'],
      ['orbit-tilt', 'inclination'],
      ['orbit-start', 'phase'],
    ]) {
      $(id).oninput = () => {
        const source = $(id);
        const target = $('add-form').elements[key];
        target.value = source.value;
        updateFriendlyOrbit();
      };
    }
    $('add-form').addEventListener('input', (event) => {
      if (['a', 'e', 'inclination', 'phase', 'node', 'arg', 'color'].includes(event.target.name))
        updateFriendlyOrbit();
    });
    $('orbit-preview').onclick = (event) => {
      const form = $('add-form');
      const e = Number(form.elements.e.value);
      if (!Number.isFinite(e) || e < 0 || e >= 1) return;
      const svg = $('orbit-preview');
      const point = svg.createSVGPoint();
      point.x = event.clientX;
      point.y = event.clientY;
      const matrix = svg.getScreenCTM();
      if (!matrix) return;
      const local = point.matrixTransform(matrix.inverse());
      // Choose the closest point on the displayed ellipse, then convert E to mean anomaly.
      let best = Infinity;
      let phase = 0;
      for (let i = 0; i < 1440; i++) {
        const E = (i / 1440) * 2 * Math.PI;
        const x = 180 + 82 * Math.cos(E);
        const y = 100 - 82 * Math.sqrt(1 - e * e) * Math.sin(E);
        const distance = (x - local.x) ** 2 + (y - local.y) ** 2;
        if (distance < best) {
          best = distance;
          phase = radiansToDegrees(E - e * Math.sin(E));
        }
      }
      form.elements.phase.value = phase;
      updateFriendlyOrbit();
    };
    const orbitTemplates = {
      earth: { a: 1, e: 0.0167, inclination: 0 },
      mars: { a: 1.524, e: 0.0934, inclination: 1.85 },
      comet: { a: 12, e: 0.85, inclination: 35 },
    };
    document.querySelectorAll('[data-orbit-template]').forEach(
      /** @param {HTMLElement} button */ (button) =>
        (button.onclick = () => {
          const form = $('add-form');
          for (const [key, value] of Object.entries(orbitTemplates[button.dataset.orbitTemplate]))
            form.elements[key].value = value;
          form.elements.phase.value = 45;
          form.elements.node.value = 0;
          form.elements.arg.value = 0;
          updateFriendlyOrbit();
        }),
    );
    // Reveal invalid exact inputs before the browser tries to focus them.
    $('add-form').addEventListener(
      'invalid',
      (event) => {
        if ($('orbit-advanced').contains(event.target)) $('orbit-advanced').open = true;
      },
      true,
    );
    function updateReplacement() {
      const form = $('add-form');
      const replacing = !!$('replace-select').value;
      $('orbit-advanced').hidden = replacing;
      $('simple-orbit-fields').hidden = replacing || form.elements.mode.value === 'cartesian';
      $('simple-orbit-fields')
        .querySelectorAll('input,button')
        .forEach((i) => (i.disabled = replacing || form.elements.mode.value === 'cartesian'));
      if (!replacing && form.elements.mode.value === 'cartesian') $('orbit-advanced').open = true;
      $('initial-fields').hidden = replacing;
      $('creation-mode').disabled = replacing;
      $('orbital-fields').hidden = replacing || form.elements.mode.value === 'cartesian';
      $('cartesian-fields').hidden = replacing || form.elements.mode.value !== 'cartesian';
      for (const id of ['orbital-fields', 'cartesian-fields'])
        $(id)
          .querySelectorAll('input')
          .forEach((i) => (i.disabled = replacing || $(id).hidden));
      form.querySelector('[type=submit]').textContent = replacing
        ? 'Substituir e simular'
        : '＋ Criar e simular';
      updateFriendlyOrbit();
    }
    $('replace-select').onchange = () => {
      if ($('replace-select').value && $('add-form').elements.kind.value === 'moon')
        choosePreset('planet');
      updateReplacement();
    };
    function moonDefaults(planet) {
      if (!planet) return;
      const form = $('add-form');
      form.elements.a.value = planet.name === 'Terra' ? 384400 : Math.max(20000, planet.radius * 12);
      form.elements.name.value = `Nova lua de ${planet.name}`;
    }
    function choosePreset(kind) {
      if (kind === 'moon') $('replace-select').value = '';
      const form = $('add-form');
      const moon = kind === 'moon';
      const hasSun = simulationSession.snapshot.bodies.some((b) => b.id === 'sun');
      form.elements.node.value = 0;
      form.elements.arg.value = 0;
      $('famous-field').hidden = kind !== 'comet';
      $('famous-comet').disabled = kind !== 'comet' || !hasSun;
      $('famous-comet').value = '';
      form.elements.kind.value = kind;
      for (const [key, value] of Object.entries(presets[kind])) form.elements[key].value = value;
      document
        .querySelectorAll('[data-preset]')
        .forEach(
          /** @param {HTMLElement} b */ (b) =>
            b.classList.toggle('active', b.dataset.preset === kind),
        );
      $('parent-field').hidden = !moon;
      $('parent-select').disabled = !moon;
      $('parent-select').replaceChildren();
      for (const planet of simulationSession.snapshot.bodies.filter(
        (b) => b.kind === 'planet' && b.mass > 0,
      )) {
        const option = document.createElement('option');
        option.value = planet.id;
        option.textContent = planet.name;
        $('parent-select').append(option);
      }
      if (moon) {
        const planet =
          simulationSession.snapshot.bodies.find(
            (b) => b.id === navigationState.systemRoot && b.kind === 'planet' && b.mass > 0,
          ) ||
          simulationSession.snapshot.bodies.find(
            (b) => b.name === 'Terra' && b.kind === 'planet' && b.mass > 0,
          ) ||
          simulationSession.snapshot.bodies.find((b) => b.kind === 'planet' && b.mass > 0);
        if (planet) {
          $('parent-select').value = planet.id;
          moonDefaults(planet);
        }
      }
      $('orbit-unit').textContent = moon ? 'km do planeta' : 'UA';
      form.elements.a.min = moon ? '1' : '.05';
      form.elements.a.max = moon ? String(1000 * AU) : '1000';
      $('orbital-option').disabled = !moon && !hasSun;
      $('orbital-option').textContent = moon
        ? 'Órbita ao redor do planeta'
        : 'Órbita ao redor do Sol';
      $('cartesian-option').textContent = moon
        ? 'Posição e velocidade · relativas ao planeta'
        : hasSun
          ? 'Posição e velocidade · relativas ao Sol'
          : 'Posição e velocidade · relativas à origem';
      $('orbit-hint').textContent = moon
        ? 'Distância entre os centros em km. A órbita deve ficar fora da superfície do planeta. A gravidade dos outros corpos pode alterar a estabilidade.'
        : 'O tamanho define a escala da órbita; o formato define quanto a distância varia durante a volta. A prévia é ilustrativa: a gravidade dos outros corpos pode mudar o caminho.';
      $('cartesian-hint').textContent = moon
        ? 'Posição XYZ em km e velocidade em km/s, relativas ao planeta escolhido.'
        : hasSun
          ? 'Coordenadas heliocêntricas em UA, no plano da eclíptica. O eixo Z aponta para fora do plano.'
          : 'Sem Sol: posição em UA e velocidade em km/s relativas à origem inercial do cenário.';
      document
        .querySelectorAll('.position-unit')
        .forEach((unit) => (unit.textContent = moon ? 'km' : 'UA'));
      if (moon) {
        form.elements.x.value = form.elements.a.value;
        form.elements.y.value = 0;
        form.elements.z.value = 0;
        const planet = simulationSession.snapshot.bodies.find(
          (b) => b.id === $('parent-select').value,
        );
        form.elements.vx.value = 0;
        form.elements.vy.value = planet
          ? auPerDayToKmPerSecond(Math.sqrt((G * planet.mass) / (Number(form.elements.a.value) / AU)))
          : 1;
        form.elements.vz.value = 0;
      } else {
        form.elements.x.value = 2.5;
        form.elements.y.value = 0;
        form.elements.z.value = 0;
        form.elements.vx.value = 0;
        form.elements.vy.value = 19;
        form.elements.vz.value = 0;
      }
      form.elements.mode.value = !moon && !hasSun ? 'cartesian' : 'orbital';
      $('orbit-advanced').open = form.elements.mode.value === 'cartesian';
      updateReplacement();
    }
    $('parent-select').onchange = () => {
      const planet = simulationSession.snapshot.bodies.find((b) => b.id === $('parent-select').value);
      moonDefaults(planet);
      if (planet) {
        const form = $('add-form');
        form.elements.x.value = form.elements.a.value;
        form.elements.vy.value = auPerDayToKmPerSecond(
          Math.sqrt((G * planet.mass) / (Number(form.elements.a.value) / AU)),
        );
      }
      updateFriendlyOrbit();
    };
    document
      .querySelectorAll('[data-preset]')
      .forEach(
        /** @param {HTMLElement} button */ (button) =>
          (button.onclick = () => choosePreset(button.dataset.preset)),
      );
    for (const comet of getComets() || []) {
      const option = document.createElement('option');
      option.value = comet.id;
      option.textContent = comet.name;
      $('famous-comet').append(option);
    }
    $('famous-comet').onchange = () => {
      const comet = (getComets() || []).find((c) => c.id === $('famous-comet').value);
      if (!comet || !simulationSession.snapshot.bodies.some((b) => b.id === 'sun')) return;
      const form = $('add-form');
      for (const key of ['name', 'mass', 'radius', 'color', 'a', 'e', 'inclination', 'node', 'arg'])
        form.elements[key].value = comet[key];
      const n = Math.sqrt(G / comet.a ** 3);
      form.elements.phase.value =
        (((comet.phase + radiansToDegrees(n * simulationSession.snapshot.time)) % 360) + 360) % 360;
      form.elements.mode.value = 'orbital';
      $('creation-mode').onchange({ target: { value: 'orbital' } });
    };
    $('creation-mode').onchange = (e) => {
      const cartesian = e.target.value === 'cartesian';
      $('orbital-fields').hidden = cartesian;
      $('cartesian-fields').hidden = !cartesian;
      $('orbital-fields')
        .querySelectorAll('input')
        .forEach((i) => (i.disabled = cartesian));
      $('cartesian-fields')
        .querySelectorAll('input')
        .forEach((i) => (i.disabled = !cartesian));
      updateReplacement();
    };
    $('add-form').onsubmit = async (e) => {
      e.preventDefault();
      const form = e.target;
      /** @type {Record<string,FormDataEntryValue|number|number[]>} */
      const data = Object.fromEntries(new FormData(form));
      if (!data.replace && data.kind === 'moon' && data.mode !== 'cartesian')
        data.a = Number(data.a) / AU;
      if (data.mode === 'cartesian') {
        data.position = ['x', 'y', 'z'].map((k) => Number(data[k]) / (data.kind === 'moon' ? AU : 1));
        data.velocity = ['vx', 'vy', 'vz'].map((k) => Number(data[k]));
      }
      const button = form.querySelector('[type=submit]');
      button.disabled = true;
      $('form-error').textContent = '';
      try {
        const before = new Set(simulationSession.snapshot.bodies.map((b) => b.id));
        const next = await api('add', data);
        const added = data.replace
          ? next.bodies.find((b) => b.id === data.replace)
          : next.bodies.find((b) => !before.has(b.id));
        sceneState.trails.clear();
        sceneState.orbitStamp = -Infinity;
        $('add-dialog').close();
        if (added) {
          if (added.parent) enterSystem(added.parent);
          selectBody(added.id);
        }
        toast(
          data.replace
            ? 'Planeta substituído. A gravidade foi recalculada.'
            : 'Corpo adicionado. A gravidade já está agindo.',
        );
      } catch (err) {
        $('form-error').textContent = err.message;
      } finally {
        button.disabled = false;
      }
    };
    window.addEventListener('keydown', (e) => {
      if (genesis.active) {
        if (e.key === 'Escape') {
          e.preventDefault();
          genesis.close();
        }
        if (e.code === 'Space' && !e.repeat && document.activeElement?.tagName !== 'BUTTON') {
          e.preventDefault();
          $('genesis-pause').click();
        }
        return;
      }
      if (
        navigationState.viewMode === 'galaxy' &&
        galaxyState.civilizationMap &&
        e.key === 'Escape'
      ) {
        e.preventDefault();
        returnToCivilization();
        return;
      }
      if (navigationState.viewMode === 'galaxy') {
        if (['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(document.activeElement.tagName))
          return;
        if (e.code === 'Space') {
          e.preventDefault();
          $('galaxy-pause').click();
        }
        if (e.key.toLowerCase() === 'h') galaxyRenderer.overview();
        if (e.key === '+' || e.key === '=') galaxyRenderer.zoom(0.8);
        if (e.key === '-') galaxyRenderer.zoom(1.25);
        return;
      }
      if (e.key === 'Escape' && $('lab-dialog').open) {
        $('lab-dialog').close();
        return;
      }
      if (
        document.querySelector('dialog[open]') ||
        ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(document.activeElement.tagName)
      )
        return;
      if (e.code === 'Space') {
        e.preventDefault();
        $('pause').click();
      }
      if (e.key.toLowerCase() === 'h') home();
      if (e.key === '+' || e.key === '=') zoom(0.8);
      if (e.key === '-') zoom(1.25);
    });

    return { choosePreset, presets, orbitPreviewPoint, updateFriendlyOrbit };
  }

  function startApplication() {
    const stateGroups = createApplicationState();
    const {
      navigationState,
      surfaceState,
      sceneState,
      simulationSession,
      galaxyState,
      comparisonState,
    } = stateGroups;
    const localSimulation = createLocalSimulation();
    const diagnostics = window.location?.search?.split(/[?&]/).includes('diagnostico=1')
      ? createDiagnostics(simulationSession)
      : undefined;
    if (diagnostics) localSimulation.recordTiming = diagnostics.record;
    const $ = (id) => document.getElementById(id);
    const canvas = /** @type {HTMLCanvasElement} */ ($('universe'));
    const ctx = canvas.getContext('2d');
    const planetRenderer = createPlanetRenderer({ deferGraphics: true });
    const galaxyRenderer = createGalaxyRenderer();

    const skyHost = () => galaxyRenderer.get(simulationSession.snapshot?.system_id || 'sun');
    const visitedSystems = new Map();

    const galaxyDays = () => (simulationSession.snapshot?.time || 0) + galaxyState.galaxyTimeOffset;
    const exoplanetSystem = (id) => getExoplanets()?.get(id);
    const currentSystemName = () => exoplanetSystem(simulationSession.snapshot?.system_id)?.name;
    const galaxyViewOptions = { labels: true, orbits: false };

    const number = (n, digits = 2) =>
      new Intl.NumberFormat('pt-BR', { maximumFractionDigits: digits }).format(n);
    const simulationCalendar = (days, epoch = simulationSession.snapshot?.epoch) =>
      formatSimulationDate(days, epoch);
    const compact = (n) =>
      n !== 0 && Math.abs(n) < 0.001
        ? n.toExponential(1).replace('.', ',')
        : number(n, n < 1 ? 4 : 1);
    const kinds = {
      neutron_star: 'Estrela de nêutrons',
      black_hole: 'Buraco negro',
      pulsar: 'Pulsar',
      magnetar: 'Magnetar',
      star: 'Estrela',
      planet: 'Planeta',
      comet: 'Cometa',
      asteroid: 'Asteroide',
      moon: 'Satélite natural',
    };

    const camera = { center: [0, 0, 0], focal: 1, sx: 0, sy: 0 };
    const genesis = createGenesis({
      getState: () => simulationSession.snapshot,
      api: /** @type {typeof api} */ ((...args) => api(...args)),
      renderer: planetRenderer,
    });
    const stellarLab = setupStellarLab({
      genesis,
      renderer: planetRenderer,
      rgba: (color, alpha) => rgba(color, alpha),
      $,
      simulationSession,
      api: /** @type {typeof api} */ ((...args) => api(...args)),
      sceneState,
      navigationState,
      kinds,
      home: () => home(),
    });
    const labUI = createLab({
      stellarLab,
      getState: () => simulationSession.snapshot,
      api: /** @type {typeof api} */ ((...args) => api(...args)),
      renderer: planetRenderer,
      drawSphere: (...args) => drawSphere(...args),
      toast: (...args) => toast(...args),
      calendar: () => simulationCalendar(simulationSession.snapshot?.time || 0),
      selected: () => navigationState.selected,
      updateCivilization: (...args) => updateCivilization(...args),
      observeSite: (...args) => observeSite(...args),
      orbitalView: () => ({
        yaw: navigationState.yaw,
        pitch: navigationState.pitch,
        roll: navigationState.roll,
      }),
      showCollision: genesis.start,
    });

    const reducedEffects = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || false;

    const smoothRange = (low, high, value) => {
      const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
      return t * t * (3 - 2 * t);
    };

    const { updateAdaptiveTime, toast, advanceTimeInWorker, adaptiveSpeedLimit } =
      createClockController({
        simulationSession,
        galaxyState,
        navigationState,
        surfaceState,
        sceneState,
        localSimulation,
        $,
        planetRenderer,
        AU: KM_PER_AU,
        number,
        genesis,
        labUI,
        smoothRange,
        acceptState: (...args) => acceptState(...args),
        cross: (...args) => cross(...args),
        bodyVisualRadius: (...args) => bodyVisualRadius(...args),
      });

    const { acceptState, api, poll } = createSimulationController({
      simulationSession,
      galaxyState,
      comparisonState,
      navigationState,
      sceneState,
      localSimulation,
      $,
      planetRenderer,
      number,
      simulationCalendar,
      genesis,
      labUI,
      updateAdaptiveTime,
      toast,
      advanceTimeInWorker,
      buildList: () => buildList(),
      updateSystemNavigation: () => updateSystemNavigation(),
      updateInspector: () => updateInspector(),
      trailWindowDays: (...args) => trailWindowDays(...args),
      stopOrbitComparison: () => stopOrbitComparison(),
      updateImpactHistory: () => updateImpactHistory(),
      enterGalaxy: () => enterGalaxy(),
      updateGalaxyTime: () => updateGalaxyTime(),
      updateCivilization: (...args) => updateCivilization(...args),
    });

    const {
      buildList,
      updateSystemNavigation,
      updateInspector,
      viewBodies,
      sceneOrigin,
      navigationSpeed,
      beginCameraTransition,
      selectBody,
      systemDistance,
      enterSystem,
    } = createNavigationController({
      simulationSession,
      navigationState,
      sceneState,
      $,
      exoplanetSystem,
      currentSystemName,
      AU: KM_PER_AU,
      EARTH: EARTH_MASS_IN_SOLAR_MASSES,
      number,
      compact,
      kinds,
      camera,
      reducedEffects,
      toast,
      api,
      home: () => home(),
      selectGalaxyStar: (...args) => selectGalaxyStar(...args),
    });

    const {
      cross,
      trailWindowDays,
      rgba,
      bodyLight,
      project,
      line,
      orbitPoints,
      background,
      drawSphere,
      resize,
    } = createProjectionController({
      skyHost,
      planetRenderer,
      sceneState,
      navigationState,
      simulationSession,
      canvas,
      ctx,
      G,
      camera,
      bodyVisualRadius: (...args) => bodyVisualRadius(...args),
      bodyDisplayPosition: (...args) => bodyDisplayPosition(...args),
    });

    const { renderSurface, ringExtent, observeSite, observatoryFrame } = createObservatoryController({
      skyHost,
      surfaceState,
      simulationSession,
      navigationState,
      $,
      planetRenderer,
      AU: KM_PER_AU,
      EARTH: EARTH_MASS_IN_SOLAR_MASSES,
      number,
      compact,
      labUI,
      viewBodies,
      updateInspector,
      rgba,
      bodyLight,
    });

    const {
      bodyVisualRadius,
      projectSceneBody,
      drawTrail,
      drawBodyLabels,
      drawBody,
      drawBodies,
      bodyDisplayPosition,
      placeBodyLabels,
    } = createBodiesController({
      navigationState,
      sceneState,
      simulationSession,
      ctx,
      planetRenderer,
      AU: KM_PER_AU,
      project,
      line,
      rgba,
      bodyLight,
      ringExtent,
    });

    const {
      stopOrbitComparison,
      updateImpactHistory,
      drawOrbitComparison,
      updateGraphicsStatus,
      startOrbitComparison,
    } = createComparisonController({
      comparisonState,
      simulationSession,
      navigationState,
      $,
      ctx,
      planetRenderer,
      galaxyRenderer,
      number,
      simulationCalendar,
      toast,
      api,
      sceneOrigin,
      updateSystemNavigation,
      project,
      line,
      home: () => home(),
    });

    const { home, zoom, render } = createSceneController({
      diagnostics,
      simulationSession,
      navigationState,
      galaxyState,
      sceneState,
      surfaceState,
      $,
      canvas,
      ctx,
      planetRenderer,
      galaxyRenderer,
      galaxyDays,
      currentSystemName,
      galaxyViewOptions,
      AU: KM_PER_AU,
      number,
      simulationCalendar,
      camera,
      genesis,
      labUI,
      buildList,
      sceneOrigin,
      viewBodies,
      updateSystemNavigation,
      navigationSpeed,
      beginCameraTransition,
      selectBody,
      updateInspector,
      project,
      line,
      orbitPoints,
      background,
      rgba,
      renderSurface,
      bodyVisualRadius,
      projectSceneBody,
      drawTrail,
      drawBodyLabels,
      drawBodies,
      drawOrbitComparison,
      updateGraphicsStatus,
      selectGalaxyStar: (...args) => selectGalaxyStar(...args),
      updateGalaxyTime: () => updateGalaxyTime(),
      updateCivilization: (...args) => updateCivilization(...args),
    });

    const { enterGalaxy, updateGalaxyTime, selectGalaxyStar, leaveGalaxy, openPlanetarySystem } =
      createGalaxyController({
        simulationSession,
        navigationState,
        sceneState,
        galaxyState,
        $,
        canvas,
        planetRenderer,
        galaxyRenderer,
        visitedSystems,
        galaxyDays,
        exoplanetSystem,
        currentSystemName,
        galaxyViewOptions,
        AU: KM_PER_AU,
        number,
        simulationCalendar,
        labUI,
        updateAdaptiveTime,
        toast,
        api,
        buildList,
        systemDistance,
        navigationSpeed,
        beginCameraTransition,
        enterSystem,
        updateInspector,
        startOrbitComparison,
        zoom,
        home,
      });

    const { updateCivilization, returnToCivilization, strategyAction } = createCivilizationController(
      {
        simulationSession,
        galaxyState,
        navigationState,
        $,
        galaxyRenderer,
        exoplanetSystem,
        AU: KM_PER_AU,
        number,
        labUI,
        toast,
        api,
        beginCameraTransition,
        selectBody,
        updateInspector,
        enterGalaxy,
        leaveGalaxy,
        openPlanetarySystem,
        selectGalaxyStar,
        choosePreset: (...args) => choosePreset(...args),
      },
    );

    const { choosePreset, presets, orbitPreviewPoint, updateFriendlyOrbit } =
      createCreationController({
        simulationSession,
        navigationState,
        sceneState,
        galaxyState,
        $,
        galaxyRenderer,
        AU: KM_PER_AU,
        G,
        number,
        genesis,
        toast,
        api,
        enterSystem,
        selectBody,
        zoom,
        home,
        returnToCivilization,
      });

    poll();

    return {
      stateGroups,
      actions: {
        updateAdaptiveTime,
        toast,
        advanceTimeInWorker,
        adaptiveSpeedLimit,
        acceptState,
        api,
        poll,
        buildList,
        updateSystemNavigation,
        updateInspector,
        viewBodies,
        sceneOrigin,
        navigationSpeed,
        beginCameraTransition,
        selectBody,
        systemDistance,
        enterSystem,
        cross,
        trailWindowDays,
        rgba,
        bodyLight,
        project,
        line,
        orbitPoints,
        background,
        drawSphere,
        resize,
        renderSurface,
        ringExtent,
        observeSite,
        observatoryFrame,
        bodyVisualRadius,
        projectSceneBody,
        drawTrail,
        drawBodyLabels,
        drawBody,
        bodyDisplayPosition,
        placeBodyLabels,
        stopOrbitComparison,
        updateImpactHistory,
        drawOrbitComparison,
        updateGraphicsStatus,
        startOrbitComparison,
        home,
        zoom,
        render,
        enterGalaxy,
        updateGalaxyTime,
        selectGalaxyStar,
        leaveGalaxy,
        openPlanetarySystem,
        updateCivilization,
        returnToCivilization,
        strategyAction,
        choosePreset,
        presets,
        orbitPreviewPoint,
        updateFriendlyOrbit,
      },
      resources: {
        diagnostics,
        localSimulation,
        $,
        canvas,
        ctx,
        planetRenderer,
        galaxyRenderer,
        visitedSystems,
        galaxyDays,
        galaxyViewOptions,
        AU: KM_PER_AU,
        number,
        simulationCalendar,
        camera,
        genesis,
        labUI,
      },
    };
  }

  const application = startApplication();
  // Tests and the preview driver install this hook before loading the app.
  window.onOrbitaReady?.(application);

})();
