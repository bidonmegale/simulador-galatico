// Gerado por build_offline.cjs a partir de src/infrastructure/browser/planet-renderer.js
(function () {
  'use strict';

  // These scripts are loaded in stages. Resolve them on demand so late assets
  // and optional services work in the offline launcher and isolated render tests.
  const getCollisions = () => window.OrbitaCollisions;
  const getLab = () => window.OrbitaLab;
  const getLabProfiles = () => window.ORBITA_LAB_PROFILES;
  const getPlanetAssets = () => window.ORBITA_PLANET_ASSETS;

  const IMPACT_DURATION = 28000;
  const IMPACT_LEAD = 0.55;
  const DEFAULT_IMPACT_DURATION = 20000;
  // A visão normal e o cinema protegem a mesma janela de compressão que
  // pode ser revista em câmera lenta, com ao menos dez amostras por segundo.
  const contactClipSeconds = 3;
  const maxContactStepSeconds = 0.1;
  const ease01 = (t) => {
    t = Math.max(0, Math.min(1, t));
    return t * t * (3 - 2 * t);
  };
  function impactTiming(effect) {
    return effect.duration || DEFAULT_IMPACT_DURATION;
  }
  function impactElapsed(effect, now) {
    return (effect.pausedAt ?? now) - effect.born;
  }
  function impactAge(effect, now) {
    const lead = effect.giant ? 0 : IMPACT_LEAD * 1000;
    return (impactElapsed(effect, now) - lead) / ((impactTiming(effect) - lead) / 19);
  }

  // Atmosfera isotérmica usada apenas na apresentação da entrada.
  function entryAtmosphere(body, air = body.environment) {
    if (!(air?.dry_pressure_bar > 0 && air.temperature_k > 0 && body.mass > 0)) return null;
    const thermal = (8314.46 / (air.molecular_mass || 29)) * air.temperature_k;
    const gravity = (1.3271244e11 * body.mass * 1000) / body.radius ** 2;
    return {
      scaleHeightKm: thermal / (1000 * gravity),
      density: (air.dry_pressure_bar * 1e5) / thermal,
    };
  }

  // Orbital state uses AU, days and solar masses. Body radii stay in km.
  // See docs/tecnica/unidades.md for reference values and compatibility rounding.
  const G = 0.0002959122082855911; // AU³ / (solar mass × day²)
  const KM_PER_AU = 149597870.7;
  const SECONDS_PER_DAY = 86400;
  const DAYS_PER_JULIAN_YEAR = 365.25;

  const EARTH_RADIUS_KM = 6371;
  const SOLAR_RADIUS_KM = 695700;
  const SOLAR_MASS_KG = 1.98847e30;
  const GRAVITATIONAL_CONSTANT_SI = 6.6743e-11; // m³ / (kg × s²)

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

  function dot3(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }
  function cross3(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function unit3(a) {
    const length = Math.hypot(...a) || 1;
    return a.map((v) => v / length);
  }
  function impactBasis(point) {
    const normal = unit3(point);
    const tangent = unit3(cross3(normal, Math.abs(normal[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0]));
    return { normal, tangent, across: cross3(normal, tangent) };
  }
  function randomImpact(i) {
    const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function visualNow() {
    return globalThis.performance?.now?.() || 0;
  }
  function craterHeat(body, crater, time) {
    if (crater.material && getLab()?.impactState)
      return getLab().impactState(body, crater, time).heat;
    const elapsed = Math.max(
      0,
      time - crater.time,
      crater.game_years == null
        ? 0
        : ((body.environment?.civilization?.years ?? crater.game_years) - crater.game_years) *
            DAYS_PER_JULIAN_YEAR,
    );
    return Math.exp(-elapsed / 10) * Math.min(1, crater.energy_j / 1e24);
  }
  function glowDisc(context, x, y, r, alpha, hot = true) {
    const glow = context.createRadialGradient(x, y, 0, x, y, Math.max(0.1, r));
    glow.addColorStop(0, `rgba(255,${hot ? 242 : 156},${hot ? 202 : 74},${Math.min(1, alpha)})`);
    glow.addColorStop(0.23, `rgba(255,151,51,${alpha * 0.65})`);
    glow.addColorStop(0.6, `rgba(235,61,17,${alpha * 0.23})`);
    glow.addColorStop(1, 'rgba(130,24,9,0)');
    context.fillStyle = glow;
    context.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Isothermal atmosphere for the entry visual. Heights in km, speed in km/s.
  function entryStrength(body, altitude, speed) {
    const air = entryAtmosphere(body, body.environment || getLabProfiles()?.[body.name]);
    if (!air || !(speed > 0)) return 0;
    const density = air.density * Math.exp(-Math.max(0, altitude) / air.scaleHeightKm);
    // Comprimir o brilho para tornar visível o início da entrada no ar rarefeito.
    const heating = Math.sqrt(density / 1.225) * (speed / 20) ** 2;
    return -Math.expm1(-1.8 * Math.cbrt(heating));
  }
  function incomingStrength(body, meteor) {
    const distance = Math.hypot(...meteor.position.map((v, k) => v - body.position[k])) * KM_PER_AU;
    const speed = auPerDayToKmPerSecond(
      Math.hypot(...meteor.velocity.map((v, k) => v - body.velocity[k])),
    );
    return entryStrength(body, distance - body.radius - meteor.radius, speed);
  }
  function projectileMix(source) {
    const mix = source?.composition;
    return [
      (mix?.water ?? (source?.kind === 'comet' ? 70 : 0)) / 100,
      (mix?.metal ?? (source?.kind === 'comet' ? 5 : 0)) / 100,
    ];
  }
  // O eixo x local aponta para trás. Reutilizar o perfil radial em elipses
  // evita contornos duros sem aplicar filtros de desfoque ao quadro inteiro.
  function plasmaProfile(context, center, edge) {
    const profile = context.createRadialGradient(0, 0, 0, 0, 0, 1);
    profile.addColorStop(0, center);
    profile.addColorStop(0.42, edge + '85');
    profile.addColorStop(0.75, edge + '20');
    profile.addColorStop(1, edge + '00');
    return profile;
  }

  function plasmaCloud(context, profile, x, y, length, width, opacity, angle = 0) {
    context.save();
    context.translate(x, y);
    if (angle) context.rotate(angle);
    context.scale(length, width);
    context.globalAlpha *= opacity;
    context.fillStyle = profile;
    context.fillRect(-1, -1, 2, 2);
    context.restore();
  }

  function drawPlasmaWake(context, length, now, reduced, icy, metallic) {
    const gas = plasmaProfile(context, icy ? '#78dfff' : '#ff9635', icy ? '#398aff' : '#ff4010');
    const fire = plasmaProfile(context, icy ? '#efffff' : '#fffbd6', icy ? '#86ecff' : '#ffbc42');
    // Uma base colorida mantém o rastro visível também sobre nuvens claras.
    plasmaCloud(context, gas, length * 0.42, 0, length * 0.52, 2.25, 0.72);
    context.globalCompositeOperation = 'lighter';
    plasmaCloud(context, gas, length * 0.31, 0, length * 0.4, 3.2, 0.36);
    plasmaCloud(context, fire, length * 0.25, 0, length * 0.34, 1.15, 0.78);

    if (!reduced) {
      // Cada porção de gás se alarga e perde energia ao se afastar da rocha.
      // Usar o tempo absoluto mantém o movimento independente da taxa de quadros.
      for (let i = 0; i < 28; i++) {
        const age = (i / 28 + now / 720) % 1;
        const drift = Math.sin(13 * age - now / 95) * 0.48 + randomImpact(i) * 2 - 1;
        const spread = (0.32 + age * (icy ? 2.3 : 1.65)) * drift;
        const width = (0.48 + randomImpact(i + 30)) * (0.55 + age);
        const opacity = Math.sin(Math.PI * age) * (1 - age);
        plasmaCloud(context, gas, length * age, spread, length * 0.17, width, opacity * 0.65);
      }
      for (let i = 0; i < 14; i++) {
        const age = (randomImpact(i) + now / (380 + 310 * randomImpact(i + 20))) % 1;
        const side = randomImpact(i + 50) * 2 - 1;
        const scatter = side * (0.85 + 4 * age);
        const lag = length * age * (0.5 + 0.45 * randomImpact(i + 70));
        const intensity = Math.sin(Math.PI * age);
        plasmaCloud(
          context,
          fire,
          lag,
          scatter,
          0.24 + intensity * 0.8,
          0.16,
          intensity * 0.9,
          side * 0.26,
        );
      }
    }

    // Núcleo estreito com ponta translúcida e frente arredondada.
    const core = context.createLinearGradient(0, 0, length, 0);
    core.addColorStop(0, '#fffff9');
    core.addColorStop(0.18, icy ? '#b4faffed' : metallic ? '#fff3b5ed' : '#ffc16dd9');
    core.addColorStop(0.48, icy ? '#4cbfff66' : '#f7612c63');
    core.addColorStop(1, icy ? '#425fff00' : '#a22d1500');
    context.fillStyle = core;
    context.beginPath();
    context.moveTo(0, -0.72);
    context.quadraticCurveTo(length * 0.25, -0.18, length, 0);
    context.quadraticCurveTo(length * 0.25, 0.18, 0, 0.72);
    context.arc(0, 0, 0.72, Math.PI / 2, 1.5 * Math.PI);
    context.fill();
  }

  function drawMeteorHead(
    context,
    x,
    y,
    dx,
    dy,
    size,
    now = 0,
    reduced = false,
    strength = 1,
    source,
  ) {
    const heat = Math.max(0, (strength - 0.08) / 0.92);
    size = Math.max(size, 5 * Math.sqrt(heat));
    const [ice, metal] = projectileMix(source);
    const icy = ice > 0.25;
    // The diffuse coma persists above the atmosphere. Plasma below still
    // follows air density, even when the nucleus is a mixture of ice and rock.
    if (ice > 0) {
      context.save();
      context.globalCompositeOperation = 'lighter';
      const r = size * (4 + ice * 5);
      const mist = context.createRadialGradient(x, y, 0, x, y, r);
      mist.addColorStop(0, '#e4ffff');
      mist.addColorStop(0.24, '#6eeaff91');
      mist.addColorStop(1, '#438cff00');
      context.globalAlpha *= ice * (reduced ? 0.45 : 0.85);
      context.fillStyle = mist;
      context.fillRect(x - r, y - r, 2 * r, 2 * r);
      context.restore();
    }
    context.save();
    context.translate(x, y);
    context.rotate(reduced ? 0.3 : now * 0.00048);
    context.scale(size, size);
    context.fillStyle = icy ? '#9abeca' : metal > 0.5 ? '#b5b9c7' : '#aca49a';
    context.beginPath();
    context.moveTo(-1.12, -0.23);
    context.lineTo(-0.65, -0.78);
    context.lineTo(0.14, -0.89);
    context.lineTo(0.88, -0.46);
    context.lineTo(1.05, 0.27);
    context.lineTo(0.54, 0.72);
    context.lineTo(-0.31, 0.86);
    context.lineTo(-0.92, 0.46);
    context.closePath();
    context.fill();
    if (size > 2) {
      context.fillStyle = icy ? '#e2ffff' : '#c9c0af';
      context.beginPath();
      context.moveTo(-0.65, -0.78);
      context.lineTo(0.14, -0.89);
      context.lineTo(0.42, -0.31);
      context.lineTo(-0.38, -0.12);
      context.closePath();
      context.fill();
      context.fillStyle = '#91897e';
      context.beginPath();
      context.moveTo(-0.92, 0.46);
      context.lineTo(-0.38, -0.12);
      context.lineTo(0.33, 0.39);
      context.lineTo(-0.31, 0.86);
      context.closePath();
      context.fill();
    }
    context.restore();
    if (!heat) return;
    context.save();
    context.translate(x, y);
    context.scale(size, size);
    context.globalAlpha *= heat * (reduced ? 0.65 : 1);
    const halo = plasmaProfile(context, heat > 0.65 ? '#ffcd72' : '#ff6925', '#ff3510');
    plasmaCloud(context, halo, 0, 0, 3.6, 3.6, 1);
    // De frente só se vê a região incandescente em torno da rocha.
    if (Math.hypot(dx, dy) >= 0.0001) {
      context.rotate(Math.atan2(-dy, -dx));
      const length = (reduced ? 7 : 22) * Math.sqrt(heat);
      drawPlasmaWake(context, length, now, reduced, icy, metal > 0.5);
    }
    context.globalCompositeOperation = 'lighter';
    context.globalAlpha *= heat ** 2;
    glowDisc(context, 0, 0, 4.5, 0.68);
    context.fillStyle = '#fff9df';
    context.beginPath();
    context.arc(0, 0, 0.72, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  const profiles = {
    Terra: { type: 1, tilt: 23.44, period: 0.99727 },
    Lua: { type: 2, tilt: 1.54, period: 27.32 },
    Mercúrio: { type: 16, tilt: 0.03, period: 58.65 },
    Vênus: { type: 6, tilt: 177.36, period: 243.02 },
    Marte: { type: 5, tilt: 25.19, period: 1.02596 },
    Júpiter: { type: 3, tilt: 3.13, period: 0.41354 },
    Saturno: { type: 4, tilt: 26.73, period: 0.444 },
    Urano: { type: 7, tilt: 97.77, period: 0.718 },
    Netuno: { type: 8, tilt: 28.32, period: 0.671 },
    Io: { type: 11, tilt: 0, period: 1.769 },
    Europa: { type: 12, tilt: 0, period: 3.551 },
    Ganymede: { type: 15, tilt: 0, period: 7.1556, tint: '#a79c85' },
    Callisto: { type: 15, tilt: 0, period: 16.689, style: 1, tint: '#847b6a' },
    Titan: { type: 14, tilt: 0, period: 15.945, pressure: 1.5 },
    Enceladus: { type: 13, tilt: 0, period: 1.3702, style: 3, tint: '#e4e8e5' },
    Tethys: { type: 13, tilt: 0, period: 1.8878, tint: '#d4d3cd' },
    Dione: { type: 13, tilt: 0, period: 2.7369, tint: '#c4c5bf' },
    Rhea: { type: 13, tilt: 0, period: 4.5182, tint: '#c3bfb5' },
    Iapetus: { type: 15, tilt: 0, period: 79.3215, style: 2, tint: '#a7a193' },
    Triton: { type: 13, tilt: 0, period: 5.8769, style: 2, tint: '#c9bcb4' },
  };
  const surfaceAliases = {
    Ganimedes: 'Ganymede',
    Calisto: 'Callisto',
    Titã: 'Titan',
    Encélado: 'Enceladus',
    Tétis: 'Tethys',
    Díone: 'Dione',
    Reia: 'Rhea',
    Jápeto: 'Iapetus',
    Japeto: 'Iapetus',
    Tritão: 'Triton',
  };
  function exoplanetTint(body) {
    let hash = 0;
    for (const c of body.name) hash = (Math.imul(hash, 31) + c.codePointAt(0)) >>> 0;
    const palette =
      body.exoplanet_class === 'gas'
        ? ['#d9ac78', '#94cbd5', '#b4a3d8', '#d9c99a', '#91bcb0', '#d99f91', '#a2b8dc']
        : ['#c69272', '#aaa2ba', '#bca779', '#91aaa0', '#c28e88', '#a5adba', '#b4a08e'];
    return palette[hash % palette.length];
  }
  // Relative effective temperature from L/Lsun = (R/Rsun)^2 (T/Tsun)^4.
  // Keep the existing solar material for stars with no luminosity estimate.
  function stellarTraits(body) {
    const size = (body.radius || SOLAR_RADIUS_KM) / SOLAR_RADIUS_KM;
    const temperature =
      body.luminosity_solar > 0 ? (body.luminosity_solar / (size * size)) ** 0.25 : 1;
    const unit = (x) => Math.min(1, Math.max(0, x));
    const giant = unit(Math.log(Math.max(1, size / 1.7)) / Math.log(21));
    return [
      unit((0.94 - temperature) / 0.43) * (1 - giant),
      giant,
      unit((temperature - 1.03) / 0.49),
    ];
  }
  function profile(body) {
    const name = surfaceAliases[body.name] || body.name;
    let base;
    if (body.kind === 'star')
      base = { type: 9, tilt: 7.25, period: 25.05, stellar: stellarTraits(body) };
    else if (body.kind === 'comet')
      base = { type: 17, tilt: 15, period: 1, style: name.startsWith('67P/') ? 1 : 0 };
    else if (body.kind === 'asteroid') base = { type: 18, tilt: 15, period: 1 };
    else if (name === 'J1407b' && body.exoplanet_class === 'gas')
      base = { type: 3, tilt: 25, period: 0.6, ringCount: 30, extent: 6.1 };
    else
      base =
        profiles[name] ||
        (body.exoplanet_class === 'gas'
          ? { type: 3, tilt: 10, period: 0.5 }
          : body.kind === 'moon'
            ? { type: 2, tilt: 0, period: 27 }
            : { type: 10, tilt: 15, period: 1 });
    const rotation = getLab()?.rotationProfile?.(body);
    // The stable name hash gives uncatalogued moons individual terrain, not copies.
    let seed = 0;
    for (const character of body.impact_origin?.birth_a || body.lunarPacket ? body.id : name)
      seed = (Math.imul(seed, 31) + character.codePointAt(0)) >>> 0;
    // Adjacent suffixes (TRAPPIST-1 b, c, ...) otherwise differ by just 1/16.
    if (body.exoplanet_class) {
      seed = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
      seed = Math.imul(seed ^ (seed >>> 15), 0x846ca68b);
      seed = (seed ^ (seed >>> 16)) >>> 0;
    }
    const style =
      body.exoplanet_class === 'gas' ? -2 : body.exoplanet_class === 'rock' ? -3 : base.style || 0;
    const effects = body.environment?.stellar_effects;
    return {
      ...base,
      ...(effects?.rings_dispersed ? { ringsDispersed: true, ringCount: 0, extent: 1.12 } : {}),
      ...(effects?.fragments.length ? { belt: true } : {}),
      seed: name === 'Lua' ? 0 : body.exoplanet_class ? (seed % 8388608) / 16384 : (seed % 8192) / 16,
      tint: body.exoplanet_class ? exoplanetTint(body) : base.tint,
      style,
      ...(rotation
        ? { period: rotation.period, tilt: rotation.tilt }
        : body.kind === 'moon'
          ? { period: body.rotation_period_days || body.kepler?.period || base.period }
          : {}),
    };
  }

  function viewMatrix(yaw, pitch, roll = 0) {
    const cosYaw = Math.cos(yaw);
    const sinYaw = Math.sin(yaw);
    const cosPitch = Math.cos(pitch);
    const sinPitch = Math.sin(pitch);
    const cosRoll = Math.cos(roll);
    const sinRoll = Math.sin(roll);
    return [
      cosRoll * cosYaw + sinRoll * sinPitch * sinYaw,
      -cosRoll * sinYaw + sinRoll * sinPitch * cosYaw,
      -sinRoll * cosPitch,
      sinRoll * cosYaw - cosRoll * sinPitch * sinYaw,
      -sinRoll * sinYaw - cosRoll * sinPitch * cosYaw,
      cosRoll * cosPitch,
      cosPitch * sinYaw,
      cosPitch * cosYaw,
      sinPitch,
    ];
  }
  // Compose rotations in screen space, so dragging keeps working at either pole.
  // Euler angles are only storage; the rotation itself uses an orthogonal matrix.
  function rotateView(view, yawStep, pitchStep) {
    const angle = Math.hypot(yawStep, pitchStep);
    if (!angle) return { ...view };
    if (!yawStep && !(view.roll || 0)) return { ...view, pitch: view.pitch + pitchStep, roll: 0 };
    const x = pitchStep / angle;
    const y = -yawStep / angle;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const t = 1 - c;
    const r = [c + x * x * t, x * y * t, y * s, x * y * t, c + y * y * t, -x * s, -y * s, x * s, c];
    const cameraMatrix = viewMatrix(view.yaw, view.pitch, view.roll || 0);
    const n = Array.from({ length: 9 }, (_, i) =>
      [0, 1, 2].reduce(
        (sum, k) => sum + r[Math.floor(i / 3) * 3 + k] * cameraMatrix[k * 3 + (i % 3)],
        0,
      ),
    );
    const pitch = Math.asin(Math.max(-1, Math.min(1, n[8])));
    const cp = Math.hypot(n[6], n[7]);
    let yaw;
    let roll;
    if (cp > 1e-9) {
      yaw = Math.atan2(n[6], n[7]);
      roll = Math.atan2(-n[2], n[5]);
    } else {
      yaw = view.yaw;
      roll = Math.atan2(n[3], n[0]) + Math.sign(n[8]) * yaw;
    }
    const near = (a, b) => b + Math.atan2(Math.sin(a - b), Math.cos(a - b));
    const candidates = [
      [yaw, pitch, roll],
      [yaw + Math.PI, Math.PI - pitch, roll + Math.PI],
    ].map((v) => v.map((a, i) => near(a, [view.yaw, view.pitch, view.roll || 0][i])));
    candidates.sort(
      (a, b) =>
        a.reduce((sum, v, i) => sum + (v - [view.yaw, view.pitch, view.roll || 0][i]) ** 2, 0) -
        b.reduce((sum, v, i) => sum + (v - [view.yaw, view.pitch, view.roll || 0][i]) ** 2, 0),
    );
    return { ...view, yaw: candidates[0][0], pitch: candidates[0][1], roll: candidates[0][2] };
  }
  function spinVector(vector, angle) {
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    return [cosine * vector[0] - sine * vector[1], sine * vector[0] + cosine * vector[1], vector[2]];
  }
  function tiltVector(vector, angle) {
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    return [vector[0], cosine * vector[1] - sine * vector[2], sine * vector[1] + cosine * vector[2]];
  }
  function surfaceToWorld(body, normal, time) {
    const p = profile(body);
    return tiltVector(spinVector(normal, (time / p.period) * 2 * Math.PI), degreesToRadians(p.tilt));
  }
  function worldToSurface(body, normal, time) {
    const p = profile(body);
    return spinVector(
      tiltVector(normal, degreesToRadians(-p.tilt)),
      (-time / p.period) * 2 * Math.PI,
    );
  }
  function surfaceCoordinates(body, world, time) {
    const n = worldToSurface(body, world, time);
    return {
      latitude: radiansToDegrees(Math.asin(Math.max(-1, Math.min(1, n[2])))),
      longitude: radiansToDegrees(Math.atan2(n[1], n[0])),
    };
  }
  function surfaceProjection(body, latitude, longitude, options) {
    const latitudeRadians = degreesToRadians(latitude);
    const longitudeRadians = degreesToRadians(longitude);
    const worldNormal = surfaceToWorld(
      body,
      [
        Math.cos(latitudeRadians) * Math.cos(longitudeRadians),
        Math.cos(latitudeRadians) * Math.sin(longitudeRadians),
        Math.sin(latitudeRadians),
      ],
      options.rotationTime ?? options.time ?? 0,
    );
    const cameraMatrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
    return [0, 1, 2].map((k) =>
      worldNormal.reduce((sum, v, j) => sum + v * cameraMatrix[k * 3 + j], 0),
    );
  }
  function pickSurface(body, x, y, options) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || x * x + y * y > 1) return null;
    const view = [x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))];
    const cameraMatrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
    const world = [0, 1, 2].map((k) =>
      view.reduce((sum, v, j) => sum + v * cameraMatrix[j * 3 + k], 0),
    );
    return surfaceCoordinates(body, world, options.rotationTime ?? options.time ?? 0);
  }

  // Os três eixos são constantes por quadro. A textura gira com a superfície,
  // sem usar o ângulo de incidência da luz em nenhum dos materiais.
  function surfaceFrame(body, options, spin) {
    const matrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
    const [right, up, depth] = [0, 3, 6].map((i) =>
      worldToSurface(body, matrix.slice(i, i + 3), spin),
    );
    return (x, y, z) => [0, 1, 2].map((k) => right[k] * x + up[k] * y + depth[k] * z);
  }

  function stellarMaterial(body, time) {
    const effects = body.environment?.stellar_effects;
    if (!effects || body.environment.model === 'giant') return null;
    const metrics = getLab()?.analyse(body, { time, bodies: [] });
    if (!metrics?.supported || metrics.pending) return null;
    const condensed = metrics.liquid_liters + metrics.ice_liters;
    const original = effects.initial.base_water_liters;
    return {
      dry: original ? Math.max(0, 1 - condensed / original) : 0,
      ice: metrics.ice_coverage,
      melt: metrics.melt_fraction,
      renewed: effects.resurfaced,
    };
  }

  function mix(color, next, amount) {
    return color.map((value, i) => value + amount * (next[i] - value));
  }

  function stellarColor(color, point, material, earth) {
    if (!material) return color;
    const { dry, ice, melt, renewed } = material;
    if (!renewed && !ice && dry < 0.001) return color;
    const [x, y, z] = point;
    const rock = Math.sin(11 * x + 3 * Math.sin(8 * y) + 5 * z);
    const grain = Math.cos(61 * z + Math.sin(23 * x) * 4) * Math.sin(y * 84 + rock * 4);
    const relief = rock * 0.07 + 0.05 * grain;
    const ocean = earth ? ease01((color[2] - color[0]) * 6) : 0;
    if (ocean && dry) color = mix(color, [0.68 + relief, 0.55 + relief, 0.38 + relief], ocean * dry);
    if (renewed) {
      const fissure = Math.abs(rock + 0.58 * Math.sin(18 * z + y * 11) + 0.23 * grain);
      const seam = Math.exp(-fissure * 7);
      const lava = [1, 0.43 + 0.5 * seam + relief, 0.08 + seam * 0.32];
      const crust = [0.58 + relief, 0.51 + relief, 0.48 + relief];
      const heat = ease01(melt * 1.5 + seam - 0.5 * fissure) * Math.min(1, melt * 9);
      color = mix(color, mix(crust, lava, heat), renewed * (1 - ocean * (1 - dry)));
    }
    if (ice) {
      const cover = ease01((ice - 1 + Math.abs(z) + ocean * 0.79 + relief) * 6);
      color = mix(color, [0.77 + relief, 0.9 + relief * 0.6, 1], cover * 0.91);
    }
    return color;
  }

  function drawStellarSurface(renderer, target, body, x, y, radius, options, spin) {
    const surface = profile(body);
    const tint = surface.tint || body.color;
    const size = Math.min(384, Math.ceil(radius * 2));
    const material = stellarMaterial(body, options.time || 0);
    const key = JSON.stringify([
      body.id,
      tint,
      options.yaw,
      options.pitch,
      options.roll,
      spin,
      material,
      size,
      surface.tilt,
    ]);
    const canvas = (renderer.cpuStellarCanvas ??= document.createElement('canvas'));
    if (renderer.cpuStellarKey !== key) {
      canvas.width = canvas.height = size;
      const context = canvas.getContext('2d');
      const image = context.createImageData(size, size);
      const coordinates = surfaceFrame(body, options, spin);
      const base = [1, 3, 5].map((index) => parseInt(tint.slice(index, index + 2), 16) / 255);
      for (let j = 0; j < size; j++)
        for (let i = 0; i < size; i++) {
          const u = ((i + 0.5) * 2) / size - 1;
          const v = 1 - ((j + 0.5) * 2) / size;
          const depth = 1 - u * u - v * v;
          if (depth < 0) continue;
          const point = coordinates(u, v, Math.sqrt(depth));
          const [px, py, pz] = point;
          const variation = Math.sin(19 * py + 9 * px) * Math.cos(pz * 38 + 2 * Math.sin(px * 23));
          const bands = Math.sin(31 * pz + 0.22 * variation + Math.sin(pz * 9) * 2);
          const pattern =
            body.environment.model === 'giant'
              ? 0.19 + 0.14 * bands + 0.06 * Math.cos(122 * pz + variation)
              : 0.13 + 0.09 * variation + 0.04 * Math.cos(71 * px + pz * 61);
          const color = stellarColor(mix(base, [1, 0.99, 0.94], pattern), point, material, false);
          const offset = 4 * (j * size + i);
          for (let k = 0; k < 3; k++) image.data[offset + k] = color[k] * 255;
          image.data[offset + 3] = 255 * Math.min(1, 0.5 + depth * size * 0.25);
        }
      context.putImageData(image, 0, 0);
      renderer.cpuStellarKey = key;
    }
    target.drawImage(canvas, x - radius, y - radius, radius * 2, radius * 2);
  }

  function loadEarthPixels(renderer) {
    if (typeof Image === 'undefined') return;
    for (const [key, field] of [
      ['earth', 'earthPixels'],
      ['earthClouds', 'cloudPixels'],
    ]) {
      const url = getPlanetAssets()?.[key];
      if (!url || renderer[field]) continue;
      const image = new Image();
      image.onload = () => {
        try {
          if (!(image.naturalWidth || image.width)) return;
          const canvas = document.createElement('canvas');
          canvas.width = image.naturalWidth || image.width;
          canvas.height = image.naturalHeight || image.height;
          const context = canvas.getContext('2d', { willReadFrequently: true });
          context.drawImage(image, 0, 0);
          renderer[field] = {
            width: canvas.width,
            height: canvas.height,
            data: context.getImageData(0, 0, canvas.width, canvas.height).data,
          };
          renderer.cpuEarthKey = null;
        } catch {}
      };
      image.src = url;
    }
  }
  function drawEarthCanvas(renderer, target, body, x, y, radius, options) {
    if (!renderer.earthPixels) return false;
    const scale = radius * (options.zoom || 1);
    const size = Math.max(32, Math.min(384, Math.ceil(scale * 2)));
    const time = renderer.weatherTime(body, options);
    const spin = options.rotationTime ?? renderer.rotationTime(body, options.time || 0);
    const impact = renderer.sceneImpacts(body, options).at(-1);
    const age = impact ? impactAge(impact, options.now ?? visualNow()) : -1;
    const air = 1 - Math.exp(-(body.environment?.dry_pressure_bar ?? 1) / 0.05);
    const key = JSON.stringify([
      size,
      options.yaw,
      options.pitch,
      options.roll,
      spin,
      Math.floor(time * 8),
      air,
      body.environment,
      body.craters,
      impact?.point,
      Math.floor(age * 8),
    ]);
    if (renderer.cpuEarthKey !== key) {
      const c = (renderer.cpuEarthCanvas ??= document.createElement('canvas'));
      c.width = c.height = size;
      const context = c.getContext('2d');
      const image = context.createImageData(size, size);
      const coordinates = surfaceFrame(body, options, spin);
      const material = stellarMaterial(body, options.time || 0);
      const sample = (map, p) => {
        const u = (Math.atan2(p[1], p[0]) / (2 * Math.PI) + 0.5) * map.width - 0.5;
        const v = Math.max(
          0,
          Math.min(
            map.height - 1,
            (0.5 - Math.asin(Math.max(-1, Math.min(1, p[2]))) / Math.PI) * map.height - 0.5,
          ),
        );
        const x = Math.floor(u);
        const y = Math.floor(v);
        const fx = u - x;
        const fy = v - y;
        const a = 4 * (y * map.width + ((x + map.width) % map.width));
        const b = 4 * (y * map.width + ((x + 1) % map.width));
        const stride = y < map.height - 1 ? map.width * 4 : 0;
        const data = map.data;
        return [0, 1, 2].map(
          (k) =>
            ((data[a + k] * (1 - fx) + data[b + k] * fx) * (1 - fy) +
              (data[a + stride + k] * (1 - fx) + data[b + stride + k] * fx) * fy) /
            255,
        );
      };
      for (let j = 0; j < size; j++)
        for (let i = 0; i < size; i++) {
          const nx = ((i + 0.5) / size) * 2 - 1;
          const ny = 1 - ((j + 0.5) / size) * 2;
          const r2 = nx * nx + ny * ny;
          if (r2 > 1) continue;
          const b = coordinates(nx, ny, Math.sqrt(1 - r2));
          let color = stellarColor(sample(renderer.earthPixels, b), b, material, true);
          let cloudBody = b;
          let response = air * (1 - (material?.dry || 0) * 0.77);
          if (impact && age >= 0 && air > 0.01 && impact.material <= 2.5) {
            const source = unit3(impact.point);
            const cosine = Math.max(
              -1,
              Math.min(
                1,
                b.reduce((sum, v, k) => sum + v * source[k], 0),
              ),
            );
            const angle = Math.acos(cosine);
            const front = impact.scale * (1 + 5 * Math.sqrt(age + 0.001));
            const width = Math.max(0.008, impact.scale * 0.8);
            const smooth = (a, z, t) => {
              const f = Math.max(0, Math.min(1, (t - a) / (z - a)));
              return f * f * (3 - 2 * f);
            };
            const envelope =
              (1 - Math.exp(-age * 4)) *
              Math.exp(-age * 0.12) *
              (1 - smooth(11, 18, age)) *
              Math.min(1, impact.power) *
              air;
            const compression = Math.exp(-(((angle - front) / width) ** 2)) * envelope;
            const wake = (1 - smooth(front - width, front + width, angle)) * envelope;
            const clearing = (1 - smooth(front * 0.55, front + width, angle)) * wake * 0.94;
            const tangent = b.map((v, k) => v - source[k] * cosine);
            const length = Math.hypot(...tangent);
            const original = Math.max(0, angle - impact.scale * (2.8 * compression + 1.15 * wake));
            if (length > 0.00001)
              cloudBody = source.map(
                (v, k) => v * Math.cos(original) + (tangent[k] / length) * Math.sin(original),
              );
            response *= (1 + 1.8 * compression) * (1 - clearing);
          }
          if (renderer.cloudPixels && response > 0) {
            const lat = Math.asin(Math.max(-1, Math.min(1, b[2])));
            const jets = Math.sin(lat * 9) * 0.55 + Math.sin(lat * 21) * 0.12;
            const drift = time * 0.012 + jets * 0.1 * Math.sin(time * 0.025);
            const p = spinVector(cloudBody, drift);
            const density = sample(renderer.cloudPixels, p);
            const high = sample(
              renderer.cloudPixels,
              spinVector(p, 0.025 * Math.sin(time * 0.018) * (1 - p[2] * p[2])),
            );
            density[2] = high[2];
            const depth = density[0] * 1.2 + density[1] * 3.5 + density[2] * 0.45;
            const blend = Math.max(0, Math.min(1, (depth - 0.105) / 0.435));
            response *= 0.09 + 0.91 * blend * blend * (3 - 2 * blend);
            const whites = [
              [0.9, 0.94, 0.97],
              [0.99, 0.99, 0.98],
              [0.95, 0.97, 1],
            ];
            for (let channel = 0; channel < 3; channel++) {
              const a = 1 - Math.exp(-density[channel] * [1.2, 3.5, 0.45][channel] * response);
              color = color.map((v, k) => v * (1 - a) + whites[channel][k] * a);
            }
          }
          const at = (j * size + i) * 4;
          for (let k = 0; k < 3; k++) image.data[at + k] = Math.round(color[k] * 255);
          image.data[at + 3] = 255 * Math.min(1, 0.5 + (1 - Math.sqrt(r2)) * size * 0.5);
        }
      context.putImageData(image, 0, 0);
      renderer.cpuEarthKey = key;
    }
    target.drawImage(
      renderer.cpuEarthCanvas,
      x - (options.center?.[0] || 0) * scale - scale,
      y + (options.center?.[1] || 0) * scale - scale,
      scale * 2,
      scale * 2,
    );
    return true;
  }

  // Cada símbolo custa dois bytes em UTF-8. Há 94² pares ASCII imprimíveis
  // (espaço até ~, exceto <) e 1792 caracteres de U+0100 a U+07FF.
  // Sem <, o conteúdo nunca encerra a tag script que transporta a imagem.
  const asciiPairs = 94 * 94;
  const extraPairs = asciiPairs + 1792 - 8192;

  function digit(code) {
    return code - (code > 60 ? 33 : 32);
  }

  function decodePortableImage(text, size) {
    const bytes = new Uint8Array(size);
    let pending = 0;
    let bits = 0;
    let offset = 0;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      const value =
        code >= 256 ? asciiPairs + code - 256 : digit(code) * 94 + digit(text.charCodeAt(++i));
      pending |= value << bits;
      // Os primeiros códigos de 13 bits têm duas representações, uma para
      // cada valor do 14º bit. O tamanho original descarta o último enchimento.
      bits += (value & 8191) < extraPairs ? 14 : 13;
      while (bits >= 8 && offset < size) {
        bytes[offset++] = pending & 255;
        pending >>>= 8;
        bits -= 8;
      }
    }
    return bytes;
  }

  // Use apenas as chaves do manifesto local. Um nome vindo de um cenário salvo
  // nunca vira o endereço de um script.
  async function loadTextureDetail(name) {
    const assets = getPlanetAssets();
    const files = assets?.detailFiles;
    if (!files || !Object.hasOwn(files, name)) return null;
    const file = files[name];
    if (!assets.base) {
      // O mapa pode ser solicitado antes do fim da leitura do HTML portátil.
      if (document.readyState === 'loading')
        await new Promise((resolve) =>
          document.addEventListener('DOMContentLoaded', resolve, { once: true }),
        );
      const block = document.getElementById(file);
      if (!block?.textContent) return null;
      if (!block.dataset?.size) return block.textContent;
      const bytes = decodePortableImage(block.textContent, Number(block.dataset.size));
      return URL.createObjectURL(new Blob([bytes], { type: 'image/' + block.dataset.format }));
    }
    return new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = new URL(file, assets.base).href;
      script.addEventListener('texture', (event) =>
        resolve(/** @type {CustomEvent} */ (event).detail),
      );
      // Um pacote opcional ausente conserva o mapa da vista geral.
      script.onload = script.onerror = () => {
        script.remove();
        resolve(null);
      };
      document.head.append(script);
    });
  }

  // A superfície só precisa de uma textura intermediária durante um impacto.
  // O alvo cresce junto com o globo e é reutilizado, inclusive nos recortes
  // de cinema. As coordenadas de ambos começam no canto inferior esquerdo.
  function createImpactTarget(gl) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return {
      texture,
      framebuffer: gl.createFramebuffer(),
      floatingPoint: !!(gl.RGBA16F && gl.getExtension('EXT_color_buffer_float')),
      size: 0,
    };
  }

  function beginImpactSurface(renderer, resolution) {
    const { gl } = renderer;
    gl.activeTexture(gl.TEXTURE5);
    const target = (renderer.impactTarget ??= createImpactTarget(gl));
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    if (target.size < resolution) {
      gl.bindTexture(gl.TEXTURE_2D, target.texture);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.texture, 0);
      // Conservar a precisão e a luz acima de 1 até compor as duas camadas.
      // WebGL 1 aceita RGBA com a mesma precisão do canvas de saída.
      if (target.floatingPoint) {
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA16F,
          resolution,
          resolution,
          0,
          gl.RGBA,
          gl.HALF_FLOAT,
          null,
        );
        target.floatingPoint = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      }
      if (!target.floatingPoint)
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          resolution,
          resolution,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          null,
        );
      target.size = resolution;
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  function bindImpactSurface(renderer) {
    const { gl, impactTarget, uniforms } = renderer;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, impactTarget.texture);
    gl.uniform1i(uniforms.uScene, 5);
    gl.uniform1f(uniforms.uSceneSize, impactTarget.size);
    gl.activeTexture(gl.TEXTURE0);
  }

  const vertex = `
attribute vec2 aPosition;
varying vec2 vPosition;
void main() {
  vPosition = aPosition;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;
  const shaderHeader = `
precision highp float;
varying vec2 vPosition;
uniform float uExtent, uType, uRotation, uTilt, uHasSun, uDetail, uEarthReady;
uniform float uZoom, uAir, uVolumeQuality;
uniform vec2 uViewOffset;
uniform float uLabWater, uLabIce, uLabSteam, uLabHeat, uFragmentHeat;
uniform float uMelt, uResurfaced, uLunarTemp;
uniform float uBiosphere, uCities, uDust, uCivilDamage;
uniform vec4 uAirFronts[8];
uniform vec2 uAirChanges[8];
uniform float uSurfaceSeed, uSurfaceStyle, uPixelSize, uWeatherTime;
uniform vec4 uImpactShape;
// Intersection of the two compressed worlds in the collision plane.
// Axial and tangential centre, radius and inclination in host coordinates.
uniform vec4 uContactRim;
uniform vec2 uContactPulse;  // local phase, energy of the initial jet
uniform vec4 uImpactorShape;
// World-space direction to the companion and fractional axial stretch.
uniform vec4 uTide;
uniform vec3 uTideStress;  // strain, tremor phase, accumulated volcanic heat
uniform vec4 uFractureSites[4];
uniform float uFractureHeat[4];
uniform vec3 uBlastTangent, uCraterDrift[8];
uniform float uObliquity;
uniform vec4 uCraterSites[8];
uniform float uCraterHeat[8];
uniform vec3 uBlastPoint;
uniform float uGiantImpact, uBlastAge, uBlastPower, uAtmosphericImpact, uBlastScale, uBlastMaterial;
uniform vec3 uLight, uTint;
uniform mat3 uViewToWorld;
uniform sampler2D uEarth, uSurface, uEarthClouds;
uniform float uEarthCloudsReady;
uniform float uSurfaceReady;
const float PI = 3.141592653589793;
float hash(float n) {
  return fract(sin(n) * 43758.5453);
}
float noise(vec3 x) {
  vec3 p = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  float n = dot(p, vec3(1.0, 57.0, 113.0));
  return mix(mix(mix(hash(n), hash(n + 1.0), f.x), mix(hash(n + 57.0), hash(n + 58.0), f.x), f.y),
             mix(mix(hash(n + 113.0), hash(n + 114.0), f.x),
                 mix(hash(n + 170.0), hash(n + 171.0), f.x), f.y),
             f.z);
}
`;

  const frequencies = 'vec4(1., 2.03, 4.11, 8.17)';
  const weights = 'vec4(.53, .27, .13, .07)';
  // O gerador de mapas mantém o fonte que identifica os PNGs do manifesto.
  const bakedNoise = `float fbm(vec3 p) {
  // Repeating the entire noise function at each call site makes software
  // drivers compile thousands of trigonometric expressions on the first draw.
  const vec4 frequency = ${frequencies};
  const vec4 weight = ${weights};
  float sum = 0.;
  for (int octave = 0; octave < 4; octave++)
    sum += weight[octave] * noise(p * frequency[octave]);
  return sum;
}
`;

  // O limite estático é exigido pelo WebGL 1. Em alguns drivers, um limite de
  // quatro expande cada chamada em 32 senos durante a compilação. O deslocamento
  // esvazia os quatro pesos exatamente na quarta iteração, na mesma ordem.
  const runtimeNoise = `float fbm(vec3 p) {
  vec4 frequency = ${frequencies};
  vec4 weight = ${weights};
  float sum = 0.;
  for (int octave = 0; octave < 16; octave++) {
    sum += weight.x * noise(p * frequency.x);
    frequency = frequency.yzwx;
    weight = vec4(weight.yzw, 0.);
    if (weight.x == 0.) break;
  }
  return sum;
}
`;

  const materialFunctions = `vec3 rotateX(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
}
vec3 rotateZ(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
}
vec3 bodyNormal(vec3 n) {
  return rotateZ(rotateX(n, -uTilt), -uRotation);
}
// Widths are fractions of Saturn's radius. Integrate the narrow features
// over the projected pixel so they fade smoothly as the rings tilt away.
vec3 ringlets(float r, vec3 centers, vec3 widths, float pixelWidth) {
  vec3 span = sqrt(widths * widths + .24 * pixelWidth * pixelWidth);
  vec3 distance = (r - centers) / span;
  return exp(-distance * distance) * widths / span;
}

vec4 saturnRings(float r, float pixelWidth) {
  float feather = max(.004, .55 * pixelWidth);
  float inner = smoothstep(1.23 - feather, 1.25 + feather, r);
  float outer = 1. - smoothstep(2.276 - feather, 2.285 + feather, r);
  float cassini = smoothstep(1.94 - feather, 1.94 + feather, r) -
                  smoothstep(2.035 - feather, 2.035 + feather, r);
  // Tilt and distance attenuate the finer density waves first.
  vec3 frequency = vec3(67., 157., 338.);
  vec3 filter = exp(-.10 * frequency * frequency * pixelWidth * pixelWidth);
  vec3 waves = sin(r * frequency + vec3(1.4, 2.1, 2.8) * sin(r * vec3(24., 29., 37.))) * filter;
  float bands = dot(vec3(.082, .054, .059), waves);
  float fine = sin(581. * r + 2.9 * sin(57. * r)) * exp(-33756. * pixelWidth * pixelWidth);
  float icy = smoothstep(1.49, 1.55, r);
  float pale = smoothstep(1.95, 2.04, r);
  float zones = mix(.285, .89, icy) + .062 * smoothstep(1.68, 1.83, r);
  zones = mix(zones, .695, pale);
  vec3 gaps = ringlets(r, vec3(1.63, 1.848, 2.21), vec3(.014, .012, .007), pixelWidth);
  float density = zones * (1. + bands + .042 * fine) * (1. - dot(gaps, vec3(.19, .12, .81)));
  density *= inner * outer * (1. - .987 * cassini);
  // Thin bright plateaus in the translucent C ring, a thread in the
  // Cassini division and the detached, ice-rich outermost strand.
  vec3 plateaus = ringlets(r, vec3(1.304, 1.395, 1.473), vec3(.013, .006, .012), pixelWidth);
  vec3 strands = ringlets(r, vec3(1.962, 2.019, 2.323), vec3(.003, .004, .005), pixelWidth);
  density += dot(plateaus, vec3(.23, .17, .24)) + dot(strands, vec3(.23, .17, .72));
  vec3 dust = vec3(.65, .55, .448) + plateaus.x * .15;
  vec3 ice = mix(vec3(.984, .893, .748), vec3(.935, .933, .927), pale);
  float frost = smoothstep(.12, .85, .42 + .34 * waves.y + .33 * waves.x + .23 * fine);
  ice += vec3(.018, .065, .119) * frost;
  vec3 pigment = mix(dust, ice, icy);
  return vec4(pigment, clamp(density, 0., 1.));
}
vec3 atmosphereColor() {
  if (uType == 5.)
    return vec3(.72, .39, .22);
  if (uType == 6. || uType == 14.)
    return vec3(.95, .69, .27);
  if (uType == 3. || uType == 4.)
    return vec3(.80, .71, .52);
  if (uType == 7. || uType == 8.)
    return vec3(.43, .72, .82);
  return vec3(.20, .52, 1.);
}
float region(vec2 coordinate, vec2 center, vec2 spread) {
  vec2 d = coordinate - center;
  d.x = atan(sin(d.x), cos(d.x));
  return exp(-dot(d / spread, d / spread) * 2.0);
}
// Mineral terraces and dust follow the distance to each connected chasma.
// Positions use the game's illustrative Mars map, in body-fixed radians.
float marsChasma(float x, float y, float center, float halfLength, float offset, float slope,
                 float bend, float width) {
  float t = (x - center) / halfLength;
  float path = offset + t * (slope + t * bend);
  float taper = 1. - smoothstep(.28, 1., abs(t));
  return length(vec2(max(abs(t) - .92, 0.) * halfLength, y - path)) / (width * (.24 + .76 * taper));
}
// Albedo-only crater detail: concentric mineral rims and ejecta, never a
// directional light or a dark hemisphere. Uniform on the entire sphere.
vec3 hash3(vec3 p) {
  return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)),
                        dot(p, vec3(113.5, 271.9, 124.6)))) *
               43758.5453);
}
vec3 craterMaterial(vec3 point, float seed) {
  vec3 material = vec3(0.);
#ifdef ORBITA_AUTHORING
  // Large old basins, bright fresh rims and narrow mineral rays.
  for (int j = 0; j < 112; j++) {
    float i = float(j) + seed, z = hash(i * 7.7 + 12.) * 2. - 1.,
          angle = hash(i * 9.1 + 3.) * 2. * PI;
    vec3 center = vec3(sqrt(1. - z * z) * cos(angle), sqrt(1. - z * z) * sin(angle), z);
    float size = .009 + .15 * pow(hash(i + 31.), 2.7), d = length(point - center) / size;
    float roughD = d * (.985 + .035 * noise(point * 110.));
    float rim = exp(-pow((roughD - 1.) * 12., 2.));
    float bowl = (1. - smoothstep(.15, .94, d)) * (.65 + .35 * noise(point * 180.));
    float terrace = exp(-pow((d - .8) * 17., 2.)) * .35;
    float ejecta = exp(-max(0., d - 1.) * 3.) * smoothstep(.95, 1.1, d);
    vec3 axis = normalize(cross(center, abs(z) < .9 ? vec3(0., 0., 1.) : vec3(0., 1., 0.)));
    float azimuth = atan(dot(point, axis), dot(point, cross(center, axis)));
    float rays =
        pow(.5 + .5 * sin(azimuth * (21. + floor(hash(i) * 20.)) + noise(point * 90.) * 2.), 12.);
    float young = step(.72, hash(i + 71.));
    float wall = exp(-pow((roughD - .76) * 9., 2.)),
          peak = exp(-d * d / .045) * smoothstep(.04, .09, size);
    material += vec3(rim * .095 + terrace * .025 - bowl * .07 - wall * .025 + peak * .035,
                     ejecta * (.018 + young * rays * .07), bowl);
  }
  // Dense fine craters live in a 3D lattice, so neither poles nor seams stretch.
  if (uDetail > .5) {
    vec3 p = point * 22., cell = floor(p);
    for (int x = -1; x <= 1; x++)
      for (int y = -1; y <= 1; y++)
        for (int z = -1; z <= 1; z++) {
          vec3 c = cell + vec3(float(x), float(y), float(z)), random = hash3(c + seed);
          if (random.x > .82) {
            vec3 center = normalize(c + .15 + random * .7);
            float size = (.20 + .34 * random.z) / 22., d = length(point - center) / size;
            float rim = exp(-pow((d - 1.) * 9., 2.)), floorMask = 1. - smoothstep(.3, .88, d);
            material.x += rim * .045 - floorMask * .035;
            material.y += rim * .006;
          }
        }
  }
#endif
  return material;
}
float stoneGrain(vec3 p) {
  float grains = noise(p * 160.) - .5;
  float ridges = pow(1. - abs(noise(p * 74.) * 2. - 1.), 5.);
  float resolved = 1. - smoothstep(.008, .025, uPixelSize);
  return grains * .035 * resolved + ridges * .025;
}
// Backtrace the cloud layer along the sphere: outward advection, compression at
// the front, then a turbulent clearing in its wake. Terrain coordinates stay put.
// Differential winds move independently of the solid globe and its inspection lock.
vec3 weatherCoordinate(vec3 p) {
  float latitude = asin(clamp(p.z, -1., 1.));
  float speed = (uType == 3. || uType == 4.) ? .045 : .018;
  float jets = sin(latitude * 9.) * .55 + sin(latitude * 21.) * .12;
  // The mean wind keeps circulating. Bound the displacement between latitude
  // bands so hours of observing cannot stretch a cloud into subpixel stripes.
  float travel = uWeatherTime * speed;
  float drift = uType == 1. ? uWeatherTime * .012 + jets * .10 * sin(uWeatherTime * .025)
                            : travel + jets * .19 * sin(travel / .19);
  return rotateZ(p, drift);
}
// Use the same pressure front for the surface, clouds and ocean. The
// kilometre-scale meteor law otherwise sweeps giant impacts across half
// the globe before the visible wave has even left the joined limbs.
float giantWave(vec3 point, float age) {
  float start = .74 * uBlastScale * (1. - exp(-age * 14.));
  return (start + .91 * age) * (1. + .17 * uObliquity * dot(point, uBlastTangent));
}
vec3 shockCloudCoordinate(vec3 point, out float compression, out float clearing) {
  compression = 0.;
  clearing = 0.;
#ifdef ORBITA_EXPLORATION
  return point;
#else
  if (uBlastPower <= 0. || uBlastAge < 0. || uAir < .01 || uBlastMaterial > 2.5)
    return point;
  vec3 source = normalize(uBlastPoint);
  float cosine = clamp(dot(point, source), -1., 1.), angle = acos(cosine);
  float age = uBlastAge, front = uBlastScale * (1. + 5. * sqrt(age + .001)),
        width = max(.008, uBlastScale * .8);
  bool giant = uGiantImpact > .5 && uGiantImpact < 1.5;
  if (giant) {
    front = giantWave(point, age);
    width = .041 + .10 * uBlastScale + .018 * age;
  }
  float envelope = (1. - exp(-age * 4.)) * exp(-age * .12) * (1. - smoothstep(11., 18., age)) *
                   min(1., uBlastPower) * uAir;
  compression = exp(-pow((angle - front) / width, 2.)) * envelope;
  float wake = (1. - smoothstep(front - width, front + width, angle)) * envelope;
  clearing = (1. - smoothstep(front * .55, front + width, angle)) * wake * .94;
  float displacement = uBlastScale * (2.8 * compression + 1.15 * wake);
  if (giant)
    displacement = width * (.86 * compression + .43 * wake);
  float original = max(0., angle - displacement);
  vec3 tangent = point - source * cosine;
  float magnitude = length(tangent);
  if (magnitude < .00001)
    return point;
  return normalize(source * cos(original) + tangent / magnitude * sin(original));
#endif
}

// A volume-preserving spheroid compresses along the collision axis, rebounds,
// and relaxes. There is no subtraction of material from the surviving globe.
vec4 relaxedSurface(vec2 q, out float edge) {
  vec3 axis = rotateX(rotateZ(uImpactShape.xyz, uRotation), uTilt);
  if (uTide.w > 0.)
    axis = uTide.xyz;
  axis = vec3(dot(axis, uViewToWorld[0]), dot(axis, uViewToWorld[1]), dot(axis, uViewToWorld[2]));
  float axial = uTide.w > 0. ? 1. + uTide.w : 1. - uImpactShape.w, radial = inversesqrt(axial);
  vec3 origin = vec3(q, 0.) / radial + axis * dot(vec3(q, 0.), axis) * (1. / axial - 1. / radial);
  vec3 ray = vec3(0., 0., 1.) / radial + axis * axis.z * (1. / axial - 1. / radial);
  float a = dot(ray, ray), b = dot(origin, ray), c = dot(origin, origin) - 1.;
  float discriminant = b * b - a * c;
  edge = 1. - sqrt(max(0., 1. - discriminant / a));
  if (discriminant < 0.)
    return vec4(0., 0., 1., -99.);
  float z = (-b + sqrt(discriminant)) / a;
  return vec4(normalize(origin + ray * z), z);
}
uniform vec4 uContactClimate;  // pre-impact water, ice, vegetation and pre-impact weight
void applySurfaceClimate(inout vec3 color, inout float landMask, out float freeze, vec3 b,
                         float detail, float type, float water, float ice, float vegetation) {
  float terrain = fbm(b * 5.2);
  if (water > .0001) {
    float flood = 1.0 - smoothstep(water - .02, water + .04, terrain);
    flood = mix(flood, 1.0, step(.9999, water));
    color = mix(color, vec3(.025, .18, .38), flood);
    landMask *= 1. - flood;
  }
  freeze = 0.;
  if (ice > .0001) {
    freeze = type == 1.0 ? (1.0 - landMask) * min(1.0, ice / .69)
                         : 1.0 - smoothstep(ice - .03, ice + .04, terrain);
    color = mix(color, vec3(.79, .89, .94), freeze * .95);
  }
  // Ecosystem color changes use fixed geography, so recovery never moves continents.
  if (type != 3.0 && type != 4.0 && type != 6.0 && type != 7.0 && type != 8.0) {
    float greenery = landMask * (1. - min(1., ice)) * smoothstep(.30, .65, fbm(b * 14.));
    vec3 drySoil = vec3(.33, .25, .15) * (.7 + .5 * detail);
    if (type == 1.0) {
      greenery = max(greenery, landMask * smoothstep(.9, 1.3, color.g / max(.01, color.r)));
      color = mix(color, drySoil, greenery * (1. - vegetation) * .85);
    } else
      color = mix(color, vec3(.10, .28, .10) * (.7 + .6 * detail), greenery * vegetation * .85);
  }
}
// Orthographic camera rays share the terrain's view, tilt and spin transforms.
vec3 earthCloudShell(vec2 q, float height) {
  float blend = smoothstep(900., 2400., 2. / max(.00001, uPixelSize)) * step(.75, uVolumeQuality);
  float radius = 1. + height / ${EARTH_RADIUS_KM}. * blend;
  return bodyNormal(uViewToWorld * normalize(vec3(q, sqrt(max(0., radius * radius - dot(q, q))))));
}
// The second set of UVs moves the wrap by half a turn. Both reads use
// REPEAT, so the sampled texels match, but only the continuous coordinates
// provide correct implicit mip derivatives in a quad crossing longitude 180.
vec3 cloudTexels(vec3 p) {
  vec2 uv = vec2(atan(p.y, p.x) / (2. * PI) + .5, asin(clamp(p.z, -1., 1.)) / PI + .5);
  vec2 wrapped = vec2(fract(uv.x + .5) - .5, uv.y);
  vec3 primary = texture2D(uEarthClouds, uv).rgb;
  vec3 alternate = texture2D(uEarthClouds, wrapped).rgb;
  return abs(uv.x - .5) > .25 ? alternate : primary;
}
vec3 earthCloudAtlas(vec3 cloudPoint) {
  vec3 density = cloudTexels(cloudPoint);
  vec3 high =
      rotateZ(cloudPoint, .025 * sin(uWeatherTime * .018) * (1. - cloudPoint.z * cloudPoint.z));
  density.b = cloudTexels(high).b;
  return density;
}
// Optical depths compose after the coastal finish; never depend on sunlight.
vec3 earthCloudDensity(vec3 b, out float response) {
  float compression, clearing;
  vec3 cloudPoint = weatherCoordinate(shockCloudCoordinate(b, compression, clearing));
  response = max(0., uAir) * (1. + 1.8 * compression) * (1. - clamp(clearing, 0., 1.));
  if (uEarthCloudsReady > .5) {
    return earthCloudAtlas(cloudPoint);
  }
  vec3 cloudFlow = rotateZ(cloudPoint, .04 + .06 * sin(cloudPoint.z * 5.));
  vec3 curl = vec3(fbm(cloudFlow * 5.), fbm(cloudFlow * 5. + vec3(5., 2., 1.)),
                   fbm(cloudFlow * 5. + vec3(1., 7., 3.))) -
              .5;
  vec3 flow = cloudFlow * vec3(10., 10., 16.) + curl * 2.8;
  float systems = smoothstep(.40, .64, fbm(cloudFlow * 3.7 + vec3(4., 1., 7.)));
  float cloudBase = fbm(flow + vec3(2., 0., .1));
  float wisps = fbm(flow * 3.8 + curl * 2.);
  // A meandering midlatitude front on the sphere, broken into weather systems.
  float frontLat = .50 + .22 * (cloudFlow.x * cloudFlow.x - cloudFlow.y * cloudFlow.y) +
                   .17 * cloudFlow.y + .13 * curl.z;
  float across = (abs(cloudFlow.z) - frontLat) / (.062 + .028 * systems);
  float frontal = exp(-across * across) * smoothstep(.29, .58, cloudBase + systems * .17);
  float threads = .5 + .5 * sin(across * 11. + curl.x * 6. + wisps * 3.);
  float cloud = pow(smoothstep(.54, .74, cloudBase + (wisps - .5) * .12), 1.35) * systems * .72;
  cloud += frontal * (.44 + .30 * threads + .23 * wisps) * 1.;

  return vec3(cloud * .5, cloud * .5, cloud * .12);
}
vec3 earthCloudCompose(vec3 color, vec3 density, float response) {
  vec3 tau = density * vec3(1.2, 3.5, .45) * response, alpha = vec3(1.) - exp(-tau);
  color = mix(color, vec3(.90, .94, .97), alpha.r);
  color = mix(color, vec3(.99, .99, .98), alpha.g);
  return mix(color, vec3(.95, .97, 1.), alpha.b);
}

vec3 exposedImpactMaterial(vec3 p, float heat, vec4 site);
// Zonal jets on extrasolar giants. Two long-lived vortices bend the cloud
// lanes locally. The longitude delta wraps, including across the map seam.
vec3 extrasolarWeather(vec3 b) {
  float compression, clearing;
  vec3 air = shockCloudCoordinate(b, compression, clearing);
  vec3 wind = weatherCoordinate(air);
  vec3 traits = fract(uSurfaceSeed * vec3(.7548777, .5698403, .438579));
  float lat = asin(clamp(air.z, -1., 1.)), lon = atan(air.y, air.x);
  float phase = traits.x * 2. * PI;
  float waves = 9. + 29. * traits.y;
  float frequency = 3. + floor(5. * traits.z);
  float wave = sin(frequency * atan(wind.y, wind.x) + lat * 7. + phase);
  float jet = lat + (.012 + .046 * traits.x) * wave * (1. - air.z * air.z);
  float eye = 0., crest = 0.;
  for (int i = 0; i < 2; i++) {
    float side = 1. - 2. * float(i);
    float dl = lon - phase - float(i) * PI;
    float size = (.16 + .17 * traits.z) * (1. - .28 * float(i));
    float center = side * (.21 + .38 * traits.x);
    vec2 d = vec2(atan(sin(dl), cos(dl)), (lat - center) * 1.93) / size;
    float radius = length(d);
    if (radius < 3.) {
      float twist =
          side * (3.6 + .24 * sin(uWeatherTime * .31 + phase)) * exp(-radius * radius * .56);
      vec3 swirl = rotateZ(vec3(d, 0.), twist);
      jet += (swirl.y - d.y) * size * .52 * (1. - smoothstep(2., 3., radius));
      vec3 spun = rotateZ(swirl, side * (radius * 1.7 - uWeatherTime * .19));
      float curl = fbm(spun * vec3(3., 5., 1.) + phase);
      float ring = radius + .22 * (curl - .5);
      float bands = .5 + .5 * sin(23. * ring + curl * 4.);
      eye += (1. - smoothstep(.58, 1.12, ring)) * (.41 + .52 * curl);
      crest += (1. - smoothstep(.025, .36, abs(ring - 1.04))) * (.35 + .6 * bands);
    }
  }
  vec3 p = rotateZ(wind, phase + .24 * sin(jet * 13. + phase));
  p.z = sin(jet);
  float fold = fbm(p * vec3(9., 9., 19.) + phase);
  float fine = fbm(p * vec3(23., 23., 72.) + 3.2 * fold + uWeatherTime * .022);
  float front = jet + .046 * (fold - .5) + .018 * (fine - .5);
  float belt = sin(waves * front + phase + 1.6 * sin(front * 6. + phase));
  float filament = .5 + .5 * sin(front * (92. + 83. * traits.x) + fine * 4.);
  float opacity = smoothstep(-.38, .84, belt + .51 * (fine - .5) + .43 * (traits.y - .5));
  vec3 pearl = mix(uTint, vec3(1., .99, .95), .56 + .26 * traits.x);
  vec3 pigment = mix(uTint, vec3(.97, .57, .32), smoothstep(.04, .28, uTint.r - uTint.b) * .47);
  // Secondary pigments follow the storm tracks, not the viewing angle.
  vec3 trace = mix(vec3(.28, .69, .87), vec3(1., .65, .29), traits.z);
  pigment = mix(pigment, trace, .38 * smoothstep(.32, .67, fold));
  vec3 clouds = mix(pigment, pearl, opacity * (.65 + .32 * fold));
  clouds = mix(clouds, pigment, eye);
  float detail = 1. - smoothstep(.008, .047, uPixelSize);
  float streaks = (.076 * (filament - .38) + .14 * (fine - .5)) * detail;
  float froth = crest * (.58 + .52 * fine) + smoothstep(.49, .79, fine) * .18;
  return mix(clouds + streaks, vec3(1., .99, .96), clamp(froth * (1. - clearing), 0., 1.));
}
`;

  const sharedShader =
    shaderHeader +
    `#ifdef ORBITA_COMPATIBLE_NOISE
${bakedNoise}#else
${runtimeNoise}#endif
` +
    materialFunctions;
  const authoringShader = shaderHeader + bakedNoise + materialFunctions;

  // Runtime materials stay separate from the baked albedo and share its
  // body-space coordinate system. The simulation supplies all long-term ages.
  const aftermathShader = `
uniform vec4 uDeposit[8];     // medium, ice fraction, metal fraction, strength
uniform vec4 uWeathering[8];  // age, wave angle, wave strength, suspended vapor
uniform vec4 uReturnPlane;    // orbital pole and recent rain of molten rock
uniform vec3 uWaterPhase;     // retained surface water, cold trapping, vapor fraction
uniform float uActiveSite;

// Condensate streaks rotate in the local tangent plane and shear into zonal bands.
// The stain vanishes in physical time even when the impact animation was skipped.
vec3 stormMaterial(vec3 color, vec2 p, float age, float strength, float ice) {
  float t = 1. - exp(-age * 1.7);
  p.x = (p.x - p.y * t * 2.) / (1. + 3.3 * t);
  p.y *= 1.12 + .23 * t;
  float r = length(p);
  if (r > 1.65)
    return color;
  float turn = 2.3 * exp(-r * r * .85) * (1. + t * 1.7);
  vec2 v = rotateZ(vec3(p, 0.), turn).xy;
  float fold = fbm(vec3(v * 3., t * 2.));
  float bands = fbm(vec3(v.x * 6., v.y * 18., fold * 3.));
  float swirl = length(v) + .32 * (fold - .5) + .18 * (bands - .5);
  float mask = 1. - smoothstep(.48, 1.40, swirl);
  float bow = exp(-pow(abs(swirl - .85) / .14, 2.)) * (.35 + .65 * bands);
  float filaments = smoothstep(.37, .74, bands + .12 * sin(24. * swirl - 4. * fold));
  vec3 mineral = mix(vec3(.66, .33, .20), vec3(.54, .62, .82), ice);
  vec3 vapor = mix(vec3(1., .82, .54), vec3(.81, .97, 1.), ice);
  vec3 deck = mix(mineral, vapor, filaments);
  return mix(color, deck, strength * mask * .93) + vapor * bow * strength * .35;
}

// The water depth changes the travel time. Irregular, separated wave crests
// follow geodesic distance, so even a front spanning an ocean hugs the globe.
vec3 returningWater(vec3 color, vec3 p, float angle, float radius, vec4 weather, float mask) {
  float width = max(max(.005, uPixelSize * 1.35), min(.034, radius * .6));
  float delta = angle - weather.y;
  if (abs(delta) < width * 12. && weather.z > .001) {
    float spray = fbm(p * 88.);
    float x = delta / width + (spray - .5) * 1.6;
    float crest = exp(-x * x) + .65 * exp(-pow(abs(x + 3.2) * .80, 2.)) +
                  .37 * exp(-pow(abs(x + 7.1) * .63, 2.));
    float train = (1. - smoothstep(.0, 2., x)) * smoothstep(-12., -4., x);
    vec3 turquoise = vec3(.08, .64, .74);
    color = mix(color, turquoise, weather.z * mask * train * .48);
    color = mix(color, vec3(.86, .99, 1.), crest * (.42 + spray * .55) * weather.z * mask);
  }
  return color;
}

// Narrow glassy swaths remain on both worlds after a grazing encounter.
vec3 grazingTrack(vec3 color, vec2 p, float heat, float opacity) {
  float edge = fbm(vec3(p * 6., 2.));
  float cut = p.y + .10 * sin(p.x * 3.) + .16 * (edge - .5);
  float footprint = length(vec2((p.x - .44) * .60, cut * 2.4));
  float width = 1. - smoothstep(.62, 1.16, footprint + .24 * (edge - .5));
  float fibers = abs(sin(49. * cut + edge * 3.));
  float glass = smoothstep(.56, .91, fibers);
  vec3 mineral = mix(vec3(.53, .37, .29), vec3(.84, .68, .49), edge * .6 + .4 * glass);
  vec3 melt = mix(vec3(.94, .22, .035), vec3(1., .85, .36), glass);
  return mix(color, mix(mineral, melt, heat) * (.85 + edge * .3), opacity * width);
}
`;

  // Clouds in planet-fixed coordinates. The shared shock front displaces the
  // moving air, while the centers of the large vortices stay on their parallels.
  const giantWeatherShader = `
vec2 spinCloud(vec2 p, float angle) {
  float c = cos(angle), s = sin(angle);
  return mat2(c, s, -s, c) * p;
}

// Backtrace several small counter-rotating eddies. Rotate in units of each
// oval's axes, otherwise a long ellipse pulls a whole belt into a single wave.
vec2 jovianWake(vec2 distance, vec2 axes, float strength) {
  vec2 local = distance / axes;
  float turn = strength * exp(-dot(local, local));
  return (spinCloud(local, turn) - local) * axes;
}

vec2 jovianJets(vec2 storm, vec2 wind) {
  vec2 oval = storm / vec2(.32, .163);
  wind.y -= storm.y * 1.08 * exp(-dot(oval, oval) * .67);
  // The wake is confined to a small patch and fades before the longitude seam.
  if (abs(storm.y) < .39 && abs(storm.x - .58) < .81) {
    float curl = .34 * sin(uWeatherTime * .39);
    wind += jovianWake(storm - vec2(.366, .023), vec2(.127, .073), 4.4 + curl);
    wind += jovianWake(storm - vec2(.54, -.035), vec2(.104, .067), -3.76 + curl);
    wind += jovianWake(storm - vec2(.673, .042), vec2(.091, .064), 3.17 - curl);
    wind += jovianWake(storm - vec2(.85, .006), vec2(.173, .061), -2.80 - curl);
  }
  return wind;
}

vec3 redSpot(vec3 deck, vec2 storm, float turbulence, float resolved) {
  vec2 oval = storm / vec2(.25, .105);
  float radius = length(oval);
  if (radius > 1.74) return deck;
  // Two rotating layers spiral around the same fixed center. Their phase
  // difference is bounded even after long sessions with the camera locked.
  float phase = uWeatherTime * .28;
  vec2 spiral = spinCloud(oval, radius * 3.76 - phase);
  float folds = fbm(vec3(spiral * 5.5, 3.4));
  float curl = fbm(vec3(spiral * 13. + 2.5 * folds, .5));
  float threads = .5 + .5 * sin(radius * 57. + folds * 10. + curl * 4.);
  float pigment = smoothstep(.21, .78, .52 * folds + .48 * curl);
  vec3 vortex = mix(vec3(.72, .315, .20), vec3(.97, .608, .414), pigment);
  vortex += vec3(.08, .058, .042) * threads * resolved;
  float wall = radius + .115 * (folds - .5);
  float lip = smoothstep(.69, 1.07, wall);
  vortex = mix(vortex, vec3(.99, .805, .605), lip * .66);
  float collar = 1. - smoothstep(.045, .38, abs(wall - 1.18 + .21 * (turbulence - .5)));
  vec3 foam = mix(vec3(.94, .84, .68), vec3(1., .98, .91), curl + .17 * threads);
  deck = mix(deck, max(deck, foam), collar * (.46 + .39 * folds));
  return mix(deck, vortex, 1. - smoothstep(.89, 1.13, wall));
}

vec3 jovianBelts(vec2 wind, float jet, float turbulence, float lace) {
  float latitude = abs(jet);
  float north = smoothstep(-.1, .1, jet);
  // Broad warm belts, separated by high, pale cloud decks. Their edges
  // split and rejoin where the jets lift the colder blue-white plumes.
  float belts = exp(-pow(abs(latitude - .18 - .025 * north) / .078, 2.));
  belts += exp(-pow(abs(latitude - .40) / .053, 2.)) * .82;
  belts += exp(-pow(abs(latitude - .61) / .042, 2.)) * .62;
  belts += exp(-pow(abs(latitude - .78) / .040, 2.)) * .42;
  float belt = clamp(belts + (turbulence - .5) * .57, 0., 1.);
  vec3 ochre = mix(vec3(.58, .378, .255), vec3(.79, .58, .435), turbulence);
  vec3 cream = mix(vec3(.84, .79, .70), vec3(.96, .925, .85), turbulence);
  vec3 color = mix(cream, ochre, belt);
  float polar = smoothstep(.59, 1.38, latitude);
  vec3 haze = vec3(.69, .707, .713) + vec3(.13, .115, .107) * (turbulence - .5);
  color = mix(color, haze, polar * .75);
  float boundary = exp(-pow(abs(belt - .46) / .19, 2.));
  float crest = smoothstep(.39, .69, turbulence + .16 * lace);
  color = mix(color, vec3(1., .947, .85), boundary * crest * .52);
  float arch = sin(wind.x * 14. + wind.y * 18. + 3.2 * turbulence);
  float festoon = exp(-pow(abs(latitude - .128 - .044 * arch) / .038, 2.));
  color = mix(color, vec3(.75, .84, .92), festoon * (.38 + .30 * crest));
  float ovals = pow(max(0., cos(wind.x * 11. + sin(wind.x * 3.) * .8 + wind.y * 5.)), 18.) *
                exp(-pow(abs(wind.y - .32) / .045, 2.));
  return mix(color, vec3(.99, .97, .90), ovals * .82);
}

vec3 saturnBelts(float jet, float turbulence, float lace) {
  float latitude = abs(jet);
  float bands = sin(jet * 42. + .78 * sin(jet * 14.));
  vec3 color = mix(vec3(.70, .59, .41), vec3(.96, .88, .69), .55 + .23 * bands);
  color += vec3(.072, .058, .046) * (turbulence - .5);
  color += vec3(.034, .031, .027) * lace;
  float equator = 1. - smoothstep(.08, .25, latitude);
  color += vec3(.067, .077, .111) * equator;
  float amber = smoothstep(.24, .39, latitude) * (1. - smoothstep(.45, .70, latitude));
  color += vec3(.081, .032, .008) * amber;
  float polar = smoothstep(.71, 1.40, latitude);
  vec3 cap = vec3(.69, .755, .795) + .084 * bands + .06 * (turbulence - .5);
  color = mix(color, cap, polar * .83);
  float collar = 1. - smoothstep(.008, .044, abs(latitude - .785));
  return color + vec3(.068, .092, .126) * collar;
}

vec3 giantWeather(vec3 body, float longitude, float latitude, float facing) {
  float compression, clearing;
  vec3 weather = weatherCoordinate(shockCloudCoordinate(body, compression, clearing));
  vec2 wind = vec2(atan(weather.y, weather.x), asin(clamp(weather.z, -1., 1.)));
  vec2 storm = vec2(atan(sin(longitude + 1.), cos(longitude + 1.)), latitude + .37);
  if (uType == 3.) wind = jovianJets(storm, wind);
  float shear = wind.x + sin(wind.y * 13.) * .23 + .035 * sin(uWeatherTime * .22 + wind.y * 24.);
  vec3 flow = vec3(cos(shear) * cos(wind.y), sin(shear) * cos(wind.y), sin(wind.y));
  vec3 curl = vec3(fbm(flow * 13.), fbm(flow * 13. + vec3(4., 2., 7.)),
                   fbm(flow * 13. + vec3(7., 3., 1.))) - .5;
  float turbulence = fbm(flow * 28. + curl * 3. + vec3(0., 0., uWeatherTime * .025));
  float wobble = .011 * sin(wind.x * 9. + wind.y * 17.) + .065 * (fbm(flow * 12. + curl) - .5);
  float jet = wind.y + wobble * cos(wind.y) * cos(wind.y);
  // Filter the finest strands both at map scale and on the foreshortened limb.
  float footprint = uPixelSize / max(.16, facing);
  float resolved = 1. - smoothstep(.005, .022, footprint);
  float filaments = sin(jet * 135. + turbulence * 8.) * .025 * resolved;
  if (uType == 4.) {
    float lace = sin(jet * 180. + turbulence * 9.) * resolved;
    return saturnBelts(jet, turbulence, lace) + filaments * .5;
  }
  float lace = sin(jet * 220. + fbm(flow * 55. + curl * 5.) * 10. + uWeatherTime * .12) * resolved;
  vec3 color = jovianBelts(wind, jet, turbulence, lace) + filaments * .65;
  color += vec3(.035, .029, .022) * lace;
  return redSpot(color, storm, turbulence, resolved);
}
`;

  // As superfícies rochosas já têm albedo próprio quando todos os mapas
  // reduzidos estão na GPU. A geração offline e a alternativa sem mapas
  // conservam as mesmas receitas procedurais.
  function createTerrainShader(mapped = false) {
    const proceduralTerrain = (source) => (mapped ? '' : source);
    return `
${giantWeatherShader}
vec4 planet(vec2 q) {
  float edge;
  vec4 hit = relaxedSurface(q, edge);
  vec3 n = hit.xyz, world = uViewToWorld * n, b = bodyNormal(world);
#ifndef ORBITA_OVERVIEW
  if (uTide.w > 0.) {
    // Sample the raised fluid layer separately so coastlines and dry terrain
    // retain the underlying solid figure. The displacement peaks at the near pole.
    vec2 pull = vec2(dot(uTide.xyz, uViewToWorld[0]), dot(uTide.xyz, uViewToWorld[1]));
    float facing = max(0., dot(world, uTide.xyz));
    if (hit.w < -90.)
      facing = max(0., dot(normalize(q), pull));
    float fluidEdge;
    vec4 fluid = relaxedSurface(q - pull * (.075 * uTideStress.x * facing * facing), fluidEdge);
    vec3 fluidBody = bodyNormal(uViewToWorld * fluid.xyz);
    vec2 fluidUV = vec2(atan(fluidBody.y, fluidBody.x) / (2. * PI) + .5,
                        asin(clamp(fluidBody.z, -1., 1.)) / PI + .5);
    vec3 geo = texture2D(uEarth, fluidUV).rgb;
    bool ocean = (uType == 1. && uEarthReady > .5 && geo.b > geo.g * 1.18) ||
                 (uLabWater > .0001 && fbm(fluidBody * 5.2) < uLabWater);
    if (ocean && fluid.w > -90.) {
      hit = fluid;
      n = hit.xyz;
      world = uViewToWorld * n;
      b = fluidBody;
      edge = fluidEdge;
    } else if (hit.w < -90. && uAir > 0.)
      edge = min(0., fluidEdge);
    // Tangential movement in material coordinates keeps the center of mass fixed.
    b = normalize(b + .003 * uTideStress.x * sin(18. * b.yzx + uTideStress.y));
  }
#endif
#ifdef ORBITA_AUTHORING
  float bakeLat = vPosition.y * PI * .5, bakeLon = vPosition.x * PI;
  b = vec3(cos(bakeLon) * cos(bakeLat), sin(bakeLon) * cos(bakeLat), sin(bakeLat));
  world = b;
  n = vec3(0., 0., 1.);
#endif

  // Outside the disk, use the adjacent limb coordinate for the atmospheric halo.
  vec3 airPoint = hit.w < -90. ? bodyNormal(uViewToWorld * vec3(normalize(q), 0.)) : b;
  vec2 localAir = vec2(uDust, uLabSteam);
#ifndef ORBITA_EXPLORATION
  for (int i = 0; i < 8; i++) {
    vec2 change = uAirChanges[i];
    if (change.x == 0. && change.y == 0.)
      break;
    vec4 front = uAirFronts[i];
    float angle = acos(clamp(dot(airPoint, front.xyz), -1., 1.));
    float arrived = smoothstep(0., 2.5, front.w - angle * 3.);
    localAir -= change * (1. - arrived);
  }
#endif
  localAir = clamp(localAir, 0., 1.);
  vec3 stonePoint = rotateZ(rotateX(b, uSurfaceSeed * .17), uSurfaceSeed * .31);
  vec3 cachedAlbedo = uTint;
  if (uSurfaceReady > .5) {
    vec3 mapped = uSurfaceStyle < -.5 ? stonePoint : b;
    if (uType == 3. || uType == 4. || uType == 7. || uType == 8.) {
      float compression, clearing;
      mapped = weatherCoordinate(shockCloudCoordinate(b, compression, clearing));
    }
    vec2 mapUV =
        vec2(atan(mapped.y, mapped.x) / (2. * PI) + .5, asin(clamp(mapped.z, -1., 1.)) / PI + .5);
    // Sample before any per-pixel return. Implicit mip derivatives otherwise
    // depend on inactive lanes at the limb and can vary even in identical frames.
    cachedAlbedo = texture2D(uSurface, mapUV, abs(mapUV.x - .5) > .49 ? -12. : 0.).rgb;
  }
  if (hit.w < -90.) {
#ifndef ORBITA_OVERVIEW
    if (uType == 1. && uEarthCloudsReady > .5 && uVolumeQuality > .75 && uPixelSize < .0022) {
      float blend = smoothstep(900., 2400., 2. / max(.00001, uPixelSize)),
            r = 1. + 11. / ${EARTH_RADIUS_KM}. * blend;
      if (dot(q, q) < r * r) {
        float compression, clearing;
        vec3 point = shockCloudCoordinate(earthCloudShell(q, 11.), compression, clearing);
        float response = max(0., uAir) * (1. + compression * 1.8) * (1. - clearing);
        vec3 density = earthCloudAtlas(weatherCoordinate(point));
        float alpha = 1. - exp(-dot(density, vec3(1.2, 3.5, .45)) * response);
        return vec4(earthCloudCompose(vec3(.90, .94, .97), density, response), alpha);
      }
    }
#endif
    if (uAir > 0. || localAir.x > 0.) {
      float altitude = -edge;
      // Two optical scales, softly fading before the allocated sprite boundary.
      float atmosphere = (.38 * exp(-altitude * 85.) + .12 * exp(-altitude * 24.)) *
                         (1. - smoothstep(.075, .115, altitude));
      vec3 air = mix(atmosphereColor(), vec3(.65, .48, .28), localAir.x);
      return vec4(air, atmosphere * max(uAir, localAir.x));
    }
    return vec4(0.0);
  }
  float latitude = asin(clamp(b.z, -1.0, 1.0)), longitude = atan(b.y, b.x);
  vec2 uv = vec2(longitude / (2.0 * PI) + .5, latitude / PI + .5);
  float detail = fbm(b * 19.0), macro = fbm(b * 4.3);
  vec3 color = uTint;
  float bump = 1.0, specular = 0.0, landMask = 1.0;
  if (uSurfaceReady > .5) {
    color = cachedAlbedo;
    if (uSurfaceStyle < -.5)
      color = mix(color, uTint * (.55 + dot(color, vec3(.2126, .7152, .0722)) * .6), .28);
#ifndef ORBITA_OVERVIEW
    if (uType != 3. && uType != 4. && uType != 6. && uType != 7. && uType != 8. && uType != 14.) {
      float resolved = 1. - smoothstep(.003, .012, uPixelSize);
      float minerals = fbm(stonePoint * 110.) - .5;
      float strata = sin(dot(stonePoint, vec3(171., 83., 129.)) + fbm(stonePoint * 24.) * 12.);
      color += resolved * (vec3(minerals * .10) + vec3(.025, .022, .018) * strata);
      if (uType == 12. || uType == 13.) {
        float vein = abs(sin(dot(stonePoint, vec3(35., 57., 23.)) + fbm(stonePoint * 12.) * 4.));
        color =
            mix(color, vec3(.53, .69, .72), (1. - smoothstep(.015, .055, vein)) * resolved * .18);
      }
    }
#endif
  } else if (uType == 1.0) {
    vec4 earth = texture2D(uEarth, uv);
    float land = step(earth.b, earth.g * 1.18);
    if (uEarthReady < .5) {
      land = smoothstep(.48, .55, fbm(b * 3.0));
      earth.rgb = mix(vec3(.025, .16, .36), vec3(.18, .34, .13), land);
    }
    landMask = land;
    // Geography comes from Natural Earth; biome transitions are smooth fields,
    // replacing the hard rectangular desert patches in the source illustration.
    vec2 geo = vec2(longitude, latitude);
    float degrees = PI / 180.;
    float arid = region(geo, vec2(15., 23.) * degrees, vec2(46., 18.) * degrees);
    arid += region(geo, vec2(48., 25.) * degrees, vec2(26., 16.) * degrees);
    arid += region(geo, vec2(135., -25.) * degrees, vec2(29., 18.) * degrees);
    arid += region(geo, vec2(23., -24.) * degrees, vec2(18., 17.) * degrees);
    arid += region(geo, vec2(-110., 31.) * degrees, vec2(18., 16.) * degrees);
    arid += region(geo, vec2(75., 43.) * degrees, vec2(38., 12.) * degrees);
    float tropical = 1. - smoothstep(.12, .52, abs(latitude));
    vec3 vegetation = mix(vec3(.24, .31, .15), vec3(.075, .23, .095), tropical);
    vegetation = mix(vegetation, vec3(.35, .36, .24), smoothstep(.85, 1.15, abs(latitude)));
    vec3 ground = mix(vegetation, vec3(.64, .49, .28), clamp(arid + (.5 - macro) * .25, 0., 1.));
    ground *= .84 + .30 * detail;
    // Keep Greenland and Antarctica from the geographic ice mask.
    float geographicIce = smoothstep(.58, .82, min(earth.r, min(earth.g, earth.b)));
    ground = mix(ground, vec3(.84, .89, .88), geographicIce);
    // Feather the geographic silhouette without moving the binary mask
    // used by the simulation for impacts, water and settlements.
    float coverage = uEarthReady > .5 ? smoothstep(-.065, .065, earth.g * 1.18 - earth.b) : land;
    color = mix(earth.rgb * (.89 + .21 * detail), ground, coverage);
    float soil = fbm(b * 65.0);
    color *= 1.0 - land * .10 * (1. - soil);
    float polar = smoothstep(1.30, 1.53, abs(latitude));
    color = mix(color, vec3(.82, .91, .94), polar * .92);

    vec3 lightView = vec3(dot(uLight, uViewToWorld[0]), dot(uLight, uViewToWorld[1]),
                          dot(uLight, uViewToWorld[2]));
    specular =
        pow(max(0.0, dot(reflect(-lightView, n), vec3(0., 0., 1.))), 52.0) * (1.0 - land) * .55;
${proceduralTerrain(`#ifndef ORBITA_OVERVIEW
  } else if (uType == 2.0 || uType == 16.0) {
    vec3 warp =
        vec3(noise(stonePoint * 5.), noise(stonePoint * 5. + 3.), noise(stonePoint * 5. + 7.)) - .5;
    float maria = smoothstep(.51, .60, fbm(stonePoint * 3.8 + warp * .9 + vec3(5., 9., 1.)));
    // Broad basalt basins give the Moon a recognizable near side, while the
    // far side remains mostly cratered highlands. Basin boundaries are illustrative.
    if (uType == 2. && uSurfaceSeed < .01) {
      vec2 geo = vec2(longitude, latitude);
      float basins = region(geo, vec2(-.74, .28), vec2(.52, .78));
      basins += region(geo, vec2(-.27, .56), vec2(.42, .34));
      basins += region(geo, vec2(.52, .13), vec2(.34, .26));
      basins += region(geo, vec2(.30, .47), vec2(.28, .25));
      basins += region(geo, vec2(1.02, .30), vec2(.21, .19));
      basins += region(geo, vec2(-.28, -.35), vec2(.31, .28));
      basins += region(geo, vec2(-.66, -.43), vec2(.22, .21));
      basins += region(geo, vec2(2.5, -.5), vec2(.16, .18)) * .45;
      maria = smoothstep(.22, .57, basins + (fbm(b * 32.) - .5) * .18);
    }
    vec3 highlands = uType == 16.0 ? vec3(.62, .58, .52) : vec3(.69, .69, .67);
    vec3 lowlands = uType == 16.0 ? vec3(.43, .39, .35) : vec3(.32, .34, .36);
    color = mix(highlands, lowlands, maria * (uType == 16.0 ? .42 : .88)) * (.91 + .21 * detail);
    vec3 craters = craterMaterial(stonePoint, uSurfaceSeed);
    color = mix(color, highlands * (.80 + .12 * detail), clamp(craters.z * .28, 0., .42));
    color += vec3(craters.x + stoneGrain(stonePoint) + (fbm(stonePoint * 95.) - .5) * .085) +
             vec3(1., .97, .90) * craters.y;
    color = mix(color, vec3(.57, .54, .49), smoothstep(.61, .77, fbm(stonePoint * 7.)) * .08);
#endif`)}
  } else if (uType == 3. && uSurfaceStyle < -1.5) {
    color = extrasolarWeather(b);
  } else if (uType == 3.0 || uType == 4.0) {
    color = giantWeather(b, longitude, latitude, n.z);
${proceduralTerrain(`#ifndef ORBITA_OVERVIEW
  } else if (uType == 5.0) {
    color = mix(vec3(.34, .18, .13), vec3(.76, .39, .22), macro) * (.78 + .38 * detail);
    float cap = smoothstep(1.25, 1.52, abs(latitude) + .08 * (detail - .5));
    color = mix(color, vec3(.88, .87, .82), cap);
    vec3 craters = craterMaterial(stonePoint, uSurfaceSeed);
    color += vec3(craters.x * .40 + stoneGrain(b));
    float ridges = pow(1. - abs(fbm(b * 38.) * 2. - 1.), 9.);
    color = mix(color, vec3(.79, .48, .30), ridges * .16);
    float dust = fbm(b * 8. + vec3(2., 1., 4.));
    color = mix(color, vec3(.72, .42, .27), smoothstep(.45, .72, dust) * .24);
    float x = longitude - .55;
    float y = latitude + .16 + .028 * sin(x * 7.) + .018 * sin(x * 17.) + .037 * (detail - .5);
    float canyon = marsChasma(x, y, -.01, .68, 0., .024, .009, .044);
    canyon = min(canyon, marsChasma(x, y, -.23, .37, .047, -.069, .018, .026));
    canyon = min(canyon, marsChasma(x, y, .30, .33, -.043, -.044, -.036, .032));
    canyon = min(canyon, marsChasma(x, y, -.47, .24, -.031, .062, -.032, .018));
    canyon = min(canyon, marsChasma(x, y, .50, .21, .040, .069, .015, .019));
    float rim = exp(-pow((canyon - 1.18) / .52, 2.));
    float floorMask = 1. - smoothstep(.42, 1.07, canyon);
    vec3 ochre = vec3(.83, .52, .32) * (.86 + .29 * detail);
    color = mix(color, ochre, rim * (.52 + .24 * dust));
    vec3 floorRock = mix(vec3(.39, .21, .17), vec3(.67, .39, .24), smoothstep(.38, .64, dust));
    color = mix(color, floorRock * (.80 + .36 * detail), floorMask * .86);
    float ledges = exp(-pow((canyon - .81) / .13, 2.)) * smoothstep(.28, .66, detail);
    color = mix(color, ochre, ledges * .56);
#endif`)}
  } else if (uType == 6.0) {
    float compression, clearing;
    vec3 weather = weatherCoordinate(shockCloudCoordinate(b, compression, clearing));
    float clouds = fbm(vec3(weather.xy * 6.0, weather.z * 13.0));
    vec3 veil = mix(vec3(.79, .69, .48), vec3(.94, .88, .71), clouds) +
                .018 * sin(latitude * 40.0 + macro * 7.0);
    vec3 rock = mix(vec3(.25, .19, .14), vec3(.53, .36, .23), macro) * (.85 + .22 * detail);
    color = mix(rock, veil, uAir);
  } else if (uType == 7.0 || uType == 8.0) {
    float compression, clearing;
    vec3 air = shockCloudCoordinate(b, compression, clearing);
    vec3 weather = weatherCoordinate(air);
    float weatherLat = asin(clamp(air.z, -1., 1.)), weatherLon = atan(air.y, air.x);
    // Visible-light palettes: Neptune is only modestly bluer than Uranus.
    vec3 base = uType == 7.0 ? vec3(.57, .77, .79) : vec3(.42, .66, .76);
    float contrast = uType == 7.0 ? .018 : .045;
    color = base * (.96 + contrast * sin(weatherLat * 22.0 + macro * 2.0) + .04 * detail);
    if (uType == 8.0) {
      float storm = exp(-pow((weatherLat + .35) / .12, 2.0) -
                        pow(atan(sin(weatherLon - .9), cos(weatherLon - .9)) / .27, 2.0));
      color *= 1.0 - storm * .24;
      float whiteCloud =
          exp(-pow((weatherLat + .48) / .018, 2.)) * smoothstep(.58, .72, fbm(weather * 19.));
      color = mix(color, vec3(.87, .92, .94), whiteCloud * .5);
    }
${proceduralTerrain(`#ifndef ORBITA_OVERVIEW
  } else if (uType == 11.0) {
    // Io: sulfurous plains, dark volcanic calderas and oxidized deposits.
    float sulfur = fbm(b * 8. + vec3(4., 1., 3.));
    color = mix(vec3(.52, .29, .14), vec3(.86, .75, .39), smoothstep(.30, .65, sulfur));
    color = mix(color, vec3(.86, .83, .65), smoothstep(.57, .70, fbm(b * 15.)) * .7);
    float caldera = 0., deposits = 0.;
#ifdef ORBITA_AUTHORING
    for (int j = 0; j < 80; j++) {
      float i = float(j) + uSurfaceSeed, z = hash(i * 3.7 + 19.) * 2. - 1.,
            angle = hash(i * 7.9 + 2.) * 2. * PI;
      vec3 center = vec3(sqrt(1. - z * z) * cos(angle), sqrt(1. - z * z) * sin(angle), z);
      float size = .006 + .035 * pow(hash(i + 8.), 1.6), d = length(b - center) / size;
      d *= .88 + .20 * noise(b * 130. + i);
      caldera = max(caldera, 1. - smoothstep(.40, .85, d));
      deposits = max(deposits, exp(-pow((d - 1.3) / .9, 2.)) * (.6 + .4 * hash(i + 43.)));
    }
#else
    caldera = 1. - smoothstep(.18, .24, fbm(b * 32.));
    deposits = 1. - smoothstep(.26, .39, fbm(b * 32.));
#endif
    color = mix(color, vec3(.63, .27, .11), deposits * .65);
    color = mix(color, vec3(.12, .09, .05), caldera * .92);
  } else if (uType == 12.0) {
    // Europa: multiple families of warped fractures in pale water ice.
    float warp = (fbm(b * 6.) - .5) * .38, fractures = 0., borders = 0.;
    for (int j = 0; j < 5; j++) {
      float f = float(j);
      vec3 axis = normalize(vec3(sin(f * 3.1 + 1.), cos(f * 5.7 + 2.), sin(f * 4.3 + .5)));
      float line = abs(sin(dot(b, axis) * (8. + f * 2.) + warp * (3. + f)));
      fractures = max(fractures, 1. - smoothstep(.007, .025, line));
      borders = max(borders, 1. - smoothstep(.024, .060, line));
    }
    color = mix(vec3(.72, .66, .53), vec3(.95, .92, .81), smoothstep(.22, .75, detail));
    color = mix(color, vec3(.63, .43, .30), borders * .38);
    color = mix(color, vec3(.37, .21, .14), fractures * .75);
    float chaos = smoothstep(.55, .68, fbm(b * 21.));
    color = mix(color, vec3(.68, .57, .42), chaos * .22) + stoneGrain(b) * .5;
  } else if (uType == 13.0) {
    // Bright icy satellites; each keeps its own stable terrain seed.
    color = uTint * (.85 + .20 * detail);
    vec3 craters = craterMaterial(stonePoint, uSurfaceSeed);
    color += vec3(craters.x * .62 + stoneGrain(stonePoint) * .6) + craters.y * .5;
    float seams = abs(sin(dot(b, normalize(vec3(.3, .8, .2))) * 16. + fbm(b * 7.) * 2.));
    color = mix(color, vec3(.58, .66, .68), (1. - smoothstep(.012, .045, seams)) * .16);
    // Enceladus has a clean ice shell and a localized family of blue fissures.
    if (uSurfaceStyle > 2.5) {
      float south = (1. - smoothstep(-.64, -.45, b.z)) * (1. - smoothstep(.30, .68, abs(b.y)));
      float fissures = 0., frost = 0.;
      for (int j = 0; j < 4; j++) {
        float line = abs(b.x - (-.23 + float(j) * .15) + .025 * sin(b.y * 12. + float(j) * .5) +
                         .008 * (noise(b * 35.) - .5));
        fissures = max(fissures, 1. - smoothstep(.004, .012, line));
        frost = max(frost, 1. - smoothstep(.015, .035, line));
      }
      color = mix(color, vec3(.65, .80, .83), frost * south * .35);
      color = mix(color, vec3(.38, .59, .65), fissures * south * .48);
    }
    if (uSurfaceStyle > 1.5 && uSurfaceStyle < 2.5) {
      float frost = smoothstep(.65, 1.15, abs(latitude));
      color = mix(color, vec3(.85, .79, .75), frost * .75);
    }
#endif`)}
  } else if (uType == 14.0) {
    // Titan's optically thick orange haze hides its visible-light surface.
    vec3 movingHaze = weatherCoordinate(b);
    float hazeDetail = fbm(movingHaze * 9.);
    vec3 haze =
        mix(vec3(.63, .40, .16), vec3(.86, .66, .34), .5 + .18 * latitude + .20 * hazeDetail) +
        .012 * sin(latitude * 15. + hazeDetail * 2.);
    vec3 terrain = mix(vec3(.19, .16, .11), vec3(.46, .37, .22), macro) * (.9 + .16 * detail);
    color = mix(terrain, haze, uAir);
#ifndef ORBITA_OVERVIEW
${proceduralTerrain(`  } else if (uType == 15.0) {
    float oldTerrain = smoothstep(.40, .61, macro);
    color = mix(uTint * .60, uTint, oldTerrain) * (.88 + .24 * detail);
    vec3 craters = craterMaterial(stonePoint, uSurfaceSeed);
    color += vec3(craters.x + stoneGrain(stonePoint)) + vec3(.95, .88, .74) * craters.y * 1.8;
    // Old grooved terrains; fresher ice outlines the dark geological provinces.
    if (uSurfaceStyle < .5) {
      float groove = abs(sin(dot(b, vec3(27., 43., 19.)) + fbm(b * 9.) * 6.));
      float province = smoothstep(.48, .62, fbm(stonePoint * 6.));
      color =
          mix(color, vec3(.69, .66, .57), (1. - smoothstep(.035, .12, groove)) * province * .24);
    }
    if (uSurfaceStyle > .5 && uSurfaceStyle < 1.5) {
      float specks = smoothstep(.76, .90, noise(b * 125.));
      color = mix(color, vec3(.75, .72, .64), specks * .65);
    }
    if (uSurfaceStyle > 1.5) {
      float hemisphere = smoothstep(-.2, .25, b.x + .10 * (macro - .5));
      color = mix(vec3(.14, .12, .10), vec3(.78, .76, .68), hemisphere) * (.88 + .24 * detail);
    }
  } else if (uType == 9.0) {
    float granules = noise(b * 110.0), large = fbm(b * 12.0);
    color = mix(uTint * .72, mix(uTint, vec3(1.), .28), large) * (.83 + .25 * granules);
    float spots = smoothstep(.72, .84, fbm(b * 8.0));
    color *= 1.0 - spots * .65;
    return vec4(color * (.66 + .42 * n.z), 1.0);
`)}  } else {
    color = uTint * (.80 + .38 * detail);
    vec3 craters = craterMaterial(stonePoint, uSurfaceSeed);
    color += vec3(craters.x * .7 + stoneGrain(stonePoint)) + craters.y;
#endif
  }
  float thermalSpread = 1.;
#ifndef ORBITA_EXPLORATION
  if (uGiantImpact > 1.5) {
    thermalSpread = 1. - uContactClimate.w;
  } else if ((uGiantImpact > .5 && uBlastPower > 0.) || uContactClimate.w > 0.) {
    float distance = acos(clamp(dot(b, normalize(uBlastPoint)), -1., 1.));
    float arrivalDistance = distance * (1. - .65 * uObliquity * dot(b, uBlastTangent));
    thermalSpread = smoothstep(0., 1.8, uBlastAge - arrivalDistance * 2.2);
  }
#endif
`;
  }

  const terrainShader = createTerrainShader();

  const surfaceFinishShader = `
  // Environmental overlays remain dynamic after the cached albedo.
  // Surface finishes use body coordinates and the existing terrain samples.
  if (uType == 16.) {
    vec3 cell = stonePoint * 23., index = floor(cell);
    vec3 grain = hash3(index);
    float radius = .10 + .12 * grain.y;
    float distance = length(fract(cell) - (.3 + .4 * grain)) - radius;
    float rim = 1. - smoothstep(.018, .058, abs(distance));
    float cluster = smoothstep(.48, .62, macro) * smoothstep(.19, .47, grain.z);
    color += vec3(.15, .14, .12) * rim * cluster;
    vec3 center = normalize(vec3(.40, .89, .20));
    float r = length(b - center);
    if (r < .32) {
      vec3 tangent = normalize(vec3(-center.y, center.x, 0.));
      float azimuth = atan(dot(b, cross(center, tangent)), dot(b, tangent) + .000001);
      float direction = azimuth + sin(azimuth * 3.) * .10 + sin(azimuth * 5.) * .034;
      float ray = pow(.5 + .5 * cos(direction * 9. + detail * 1.4), 16.);
      float reach = .17 + .11 * sin(azimuth * 4. + .6);
      float breaks = smoothstep(.34, .57, detail + .15 * sin(83. * r + azimuth * 3.));
      float ejecta =
          smoothstep(.050, .080, r) * (1. - smoothstep(reach, reach + .045, r)) * ray * breaks;
      float lip = (1. - smoothstep(.004, .016, abs(r - .061))) * (.42 + .55 * detail);
      color += vec3(.24, .22, .19) * (lip + ejecta * .90);
    }
  } else if (uType == 10. && uSurfaceStyle < -2.5) {
    // Grow mineral provinces in body space over the cached crater map.
    // Only the simulation below paints actual ice, vegetation or flooding.
    vec3 traits = fract(uSurfaceSeed * vec3(.7548777, .5698403, .438579));
    vec3 p = stonePoint * (2.1 + traits.x * 3.4);
    vec3 fold = vec3(fbm(p), fbm(p.yzx + 8.), fbm(p.zxy - 3.)) - .5;
    float terrain = fbm(p + 1.28 * fold) + .15 * (detail - .5);
    float province = smoothstep(.42, .57, terrain);
    float boundary = 1. - smoothstep(.005, .042, abs(terrain - .486));
    float drift = fbm(p * 4. + fold * 2.);
    float veins = abs(noise(p * 2. + fold * 1.5 + drift * .27) - .5);
    float cracks =
        (1. - smoothstep(.003, .02 + .02 * traits.z, veins)) * smoothstep(.41, .62, drift);
    float ledges = .5 + .5 * cos(terrain * (88. + traits.y * 56.) + drift * 5.);
    vec3 ore = mix(vec3(.87, .55, .31), vec3(.49, .78, .81), smoothstep(.26, .74, traits.y));
    vec3 strata = mix(uTint, ore, .56 * province);
    float albedo = dot(color, vec3(.30, .58, .12));
    color = mix(color, strata * (.42 + .88 * albedo), .32 + .41 * province);
    float resolved = 1. - smoothstep(.005, .027, uPixelSize / max(.18, n.z));
    vec3 salt = mix(vec3(1., .83, .55), vec3(.78, .92, .99), traits.y);
    color += salt * (boundary * (.05 + .12 * ledges) * drift +
                     resolved * (.18 * cracks + .054 * ledges * province));
    // A fractured basin with annular deposits, at a different site per globe.
    float dist = length(stonePoint - normalize(vec3(.51, .82, .26))) + .028 * (detail - .5);
    float radius = .09 + .21 * traits.z;
    float rings = abs(dist - radius);
    float lip = 1. - smoothstep(.003, .023, rings);
    float apron = exp(-rings * 19.) * (.5 + .5 * cos(201. * rings + drift * 2.));
    color += salt * (.18 * lip + .12 * apron * resolved) * smoothstep(.21, .62, drift);
  } else if (uType == 10.) {
    float outcrop = smoothstep(.44, .57, macro + .12 * (detail - .5));
    vec3 deposit = mix(uTint, vec3(.77, .52, .37), smoothstep(.015, .11, uTint.r - uTint.b) * .54);
    float albedo = dot(color, vec3(.30, .58, .12));
    color = mix(color, deposit * (.35 + .91 * albedo), outcrop * .55);
    float warm = smoothstep(.015, .11, uTint.r - uTint.b);
    float contact = 4. * outcrop * (1. - outcrop) * smoothstep(.42, .63, detail);
    color += vec3(.09, .075, .064) * contact * warm * (noise(stonePoint * 185.) - .5);
    float basin = length(b - normalize(vec3(.51, .82, .26)));
    float lip = 1. - smoothstep(.004, .017, abs(basin - .082 + .007 * (detail - .5)));
    float arc = smoothstep(-.15, .75, (b.z - .258) * 11. + .23 * sin(b.y * 45.));
    color = mix(color, vec3(.84, .72, .94), (1. - warm) * lip * arc * .64);
  } else if (uType == 6.) {
    vec3 air = weatherCoordinate(b);
    float shear = air.z * 21. + air.x * 4. + 3. * air.y * air.x + 1.7 * sin(air.y * 6.);
    float streak = smoothstep(.34, .94, sin(shear)) * smoothstep(-.28, .62, air.x + .35 * air.y);
    color = mix(color, vec3(.84, .67, .42), streak * .27 * uAir);
    float arc = air.z + .19 + .17 * sin(air.y * 4.) + .09 * air.x + .032 * (detail - .5);
    float fork = .095 * smoothstep(-.45, .18, air.x);
    float wisps = 1. - smoothstep(.009, .040, min(abs(arc), abs(arc - fork)));
    float span = 1. - smoothstep(.24, .62, abs(air.x + .11));
    color = mix(color, vec3(.99, .90, .70), wisps * span * (.18 + .23 * detail) * uAir);
  } else if (uType == 1.) {
    specular *= .44;
    vec3 flow = weatherCoordinate(b);
    float openings =
        smoothstep(.59, .93, sin(atan(flow.y, flow.x) * 9. + flow.z * 3. + detail * 2.));
    float front = smoothstep(.26, .48, -flow.z) * (1. - smoothstep(.73, .85, -flow.z));
    vec3 sea = uEarthReady > .5 ? texture2D(uEarth, uv).rgb : vec3(.025, .16, .36);
    color = mix(color, sea, openings * front * (1. - landMask) * .83);
  } else if (uType == 5.) {
    float x = longitude - .55;
    float y = latitude + .16 + .028 * sin(x * 7.) + .018 * sin(x * 17.) + .037 * (detail - .5);
    float forks = min(marsChasma(x, y, .08, .18, .085, .068, .022, .012),
                      marsChasma(x, y, -.40, .15, -.09, -.065, .018, .011));
    color = mix(color, vec3(.81, .49, .31), (1. - smoothstep(.64, 1.9, forks)) * .65);
    float ledge = 1. - smoothstep(.30, 1.35, abs(forks - 1.4));
    float patches = smoothstep(.45, .63, detail + .09 * sin(x * 22.));
    color = mix(color, vec3(.88, .61, .38), ledge * patches * .51);
  } else if (uType == 3. && uSurfaceStyle > -1.5) {
    float dx = atan(sin(longitude - 1.35), cos(longitude - 1.35)) / .24;
    float dy = (latitude - .39) / .093;
    float oval = length(vec2(dx, dy));
    float bend = 1.12 * exp(-.74 * dx * dx);
    float ribbon = 1. - smoothstep(.07, .42, abs(dy - .45 - bend - .08 * sin(dx * 3.)));
    color = mix(color, vec3(.98, .86, .69), ribbon * exp(-.35 * (dx - 1.) * (dx - 1.)) * .65);
    float thread = .5 + .5 * cos(oval * 16. + 2. * detail);
    float edge = (1. - smoothstep(1., 1.65, oval)) * thread;
    color = mix(color, vec3(.94, .83, .67), edge * .66);
    vec3 cloud = mix(vec3(.69, .43, .30), vec3(.87, .67, .48), .34 + .4 * thread + .17 * detail);
    color = mix(color, cloud, (1. - smoothstep(.64, .99, oval)) * .92);
  } else if (uType == 4.) {
    float zone = 1. - smoothstep(.07, .19, abs(abs(b.z) - .31));
    color = mix(color, vec3(.91, .83, .66), zone * .60);
  } else if (uType == 8.) {
    color += vec3(-.040, -.014, .081) * (.78 + .21 * sin(b.z * 22. + macro));
  }
  // Fine deposits are locked to the terrain. Limit their spatial frequency
  // toward the limb, where a single pixel spans a long arc of the globe.
  float footprint = uPixelSize / max(.16, n.z);
  float fine = 1. - smoothstep(.003, .012, footprint);
#ifndef ORBITA_OVERVIEW
  if (fine > 0. && (uType == 1. || uType == 2. || uType == 5. || uType == 10. || uType == 11. ||
                    uType == 12. || uType == 13. || uType == 15. || uType == 16.)) {
    vec3 seam = stonePoint * 43. + 3. * (detail - .5);
    float rock = fbm(seam);
    float veins = 1. - smoothstep(.016, .11, abs(rock - .5));
    float broken = smoothstep(.42, .70, noise(seam * 3.1 + rock));
    float grain = noise(seam * 6.) * (1. - smoothstep(.001, .005, footprint));
    if (uType == 1.) {
      float highland = smoothstep(.48, .69, detail + .24 * (macro - .5));
      color += landMask * fine * vec3(.25, .21, .16) * highland *
               (.62 * veins + .48 * broken + .29 * grain);
    } else if (uType == 12. || uType == 13.) {
      color += vec3(.12, .16, .18) * veins * (.17 + .62 * broken) * fine;
    } else {
      float mineral = smoothstep(.36, .62, detail);
      color += fine * mix(vec3(.10, .09, .08), vec3(.14, .11, .07), step(4., uType)) *
               (.53 * veins * mineral + broken * .37 + grain * .35);
    }
  }
  // Sheared cirrus in the upper decks. Animate the air, never the solid map.
  if (uAir > .01 && footprint < .035 &&
      (uType == 3. || uType == 4. || uType == 6. || uType == 7. || uType == 8. || uType == 14.)) {
    float compression, clearing;
    vec3 air = shockCloudCoordinate(b, compression, clearing);
    vec3 wind = weatherCoordinate(air);
    float billow = fbm(wind * vec3(10., 10., 27.) + vec3(0., 0., uWeatherTime * .022));
    vec3 cirrus = wind * vec3(32., 32., 180.);
    cirrus.z += billow * 8.;
    float ribbons = smoothstep(.50, .78, fbm(cirrus));
    float resolved = 1. - smoothstep(.006, .035, footprint);
    float haze = smoothstep(.32, .66, billow) * uAir * resolved;
    if (uType == 7. || uType == 8.) {
      float jets = sin(48. * wind.z + 2. * billow);
      float cap = smoothstep(.68, .92, abs(wind.z));
      float bands = smoothstep(.36, .94, jets) * .25;
      color += vec3(.16, .16, .17) * (haze * (.58 * ribbons + bands) + .46 * cap * resolved);
      // High methane clouds in finite banks instead of unbroken parallels.
      float lat = asin(clamp(air.z, -1., 1.));
      float wisps = fbm(wind * vec3(15., 15., 79.) + vec3(0., 0., billow * 3.));
      float jet = lat + .028 * (billow - .5) + .012 * (wisps - .5);
      float convection = smoothstep(.46, .73, billow * .48 + .52 * wisps + .10 * ribbons);
      float iceCloud = 0.;
      if (uType == 7.) {
        // Uranus: a broad opalescent cap, curled polar cloud decks and a
        // thin, broken collar where the polar flow meets the zonal wind.
        float pole = length(wind.xy);
        vec3 curl = rotateZ(wind, 3.7 * pole + .23 * sin(uWeatherTime * .12 + 8. * pole));
        float swirl = fbm(curl * vec3(14., 14., 6.) + 1.24 * billow);
        float belt = pole + .030 * (swirl - .5) + .014 * (wisps - .5);
        float collar = 1. - smoothstep(.008, .039 + footprint, abs(belt - .68));
        float hood = (1. - smoothstep(.43, .67, belt)) * smoothstep(.012, .15, belt);
        float crest = .5 + .5 * cos(belt * 91. + swirl * 5.);
        color += vec3(.126, .083, .053) * hood * (.60 + .44 * swirl + .26 * crest) * resolved;
        color += vec3(.072, .112, .125) * collar * (.48 + .72 * swirl) * resolved;
        float cirrusBelt = 1. - smoothstep(.013, .066, abs(abs(jet) - .56));
        iceCloud = convection * (.14 + cirrusBelt * .68 + collar * .38);
      } else {
        // Neptune: the oval turns with the planet. Ice streams around its
        // rim and breaks up into a pair of plumes on the downwind side.
        float dl = atan(air.y, air.x) - .9;
        vec2 d = vec2(atan(sin(dl), cos(dl)) / .27, (lat + .35) / .12);
        float oval = length(d);
        float jetBelt = 1. - smoothstep(.012, .080, abs(abs(jet) - .64));
        iceCloud = convection * (.13 + .53 * jetBelt);
        if (oval < 4.) {
          vec3 spin = rotateZ(vec3(d, 0.), 1.6 * oval - uWeatherTime * .23);
          float cloud = fbm(spin * vec3(3.6, 6.8, 1.) + billow);
          float edge = oval + .15 * (cloud - .5) + .08 * (wisps - .5);
          float rim = 1. - smoothstep(.025, .23, abs(edge - 1.14));
          float arc = smoothstep(-.22, .63, d.y - .31 * d.x);
          float lanes = .5 + .5 * sin(oval * 22. + cloud * 8.);
          color += vec3(.03, .09, .17) * (1. - smoothstep(.3, 1.32, oval)) * cloud *
                   (.35 + .91 * lanes) * resolved;
          float lift = 1.14 * exp(-d.x * d.x * .42) + .15 * sin(3. * d.x);
          float across = (jet + .35) / .12 - lift;
          float split = .40 * smoothstep(1., 2.8, d.x);
          float plume = 1. - smoothstep(.035, .32, abs(abs(across) - split));
          plume *= smoothstep(-.67, .52, d.x) * (1. - smoothstep(1.68, 3.48, d.x));
          iceCloud += rim * (.14 + .54 * arc) * (.23 + .63 * cloud + .38 * lanes) +
                      plume * (.29 + .72 * convection);
        }
      }
      color = mix(color, max(color, vec3(.91, .96, 1.)),
                  clamp(iceCloud, 0., .92) * resolved * uAir * (1. - clearing));
    } else if (uType == 6. || uType == 14.) {
      color += vec3(.09, .10, .12) * haze * (.72 * ribbons + .25 * billow);
      float veil = uAir * resolved * (1. - clearing);
      if (uType == 6.) {
        // Venus: long forked cloud fronts sweep into paired polar curls.
        float latitudeBand = abs(wind.z);
        vec3 vortex = rotateZ(wind, latitudeBand * latitudeBand * 4.2 + .18 * billow);
        float flow = fbm(vortex * vec3(6., 6., 24.) + billow * 1.6);
        float branch = wind.z + .10 * wind.x + .05 * (flow - .5);
        float span = .58 * smoothstep(-.65, .94, wind.y + .16 * wind.x);
        float axis = abs(branch) - span;
        float forks = 1. - smoothstep(.015, .165, abs(axis));
        float threads = .5 + .5 * sin(axis * 126. + flow * 6. + billow * 3.);
        float polar = smoothstep(.56, .92, latitudeBand);
        float spiral =
            .5 + .5 * sin(9. * (vortex.x * vortex.y * 3. + length(vortex.xy)) + .96 * flow);
        float crest = forks * (.38 + .26 * threads + .35 * flow) + polar * spiral * .7;
        color += vec3(.145, .125, .093) * veil * (crest + .34 * smoothstep(.51, .72, flow));
      } else {
        // Titan: amber haze, a pale polar hood and broken methane cloud banks.
        float latitudeBand = abs(wind.z + .026 * (billow - .5));
        float hood = smoothstep(.76, .92, latitudeBand);
        float collar = 1. - smoothstep(.012, .052, abs(latitudeBand - .79));
        float patch = smoothstep(.49, .72, billow + .20 * ribbons);
        float banks = 1. - smoothstep(.015, .092, abs(latitudeBand - .55 - .045 * wind.x));
        color += veil * (vec3(.084, .13, .19) * hood + vec3(.10, .082, .05) * collar);
        color += veil * vec3(.18, .20, .21) * patch * (banks + .17);
      }
    } else {
      color += vec3(.096, .107, .126) * haze * ribbons;
      if (uType == 4. && b.z > .84) {
        // Six-sided polar jet, with finer streamlines following its perimeter.
        float theta = mod(longitude + PI / 6., PI / 3.) - PI / 6.;
        float polar = length(b.xy) * cos(theta) + .012 * (billow - .5);
        float boundary = 1. - smoothstep(.003, .022 + footprint, abs(polar - .237));
        float core = 1. - smoothstep(.14, .247, polar);
        float curl = sin(81. * polar + billow * 4. - uWeatherTime * .24);
        color +=
            vec3(.10, .14, .17) * boundary + vec3(.035, .083, .124) * core * (.78 + .22 * curl);
      }
    }
  }
#endif
  vec3 currentClimate = vec3(uLabWater, uLabIce, uBiosphere);
  vec3 priorClimate = uContactClimate.w > 0.
                          ? uContactClimate.xyz
                          : vec3(currentClimate.xy, uType == 1. ? 1. : uBiosphere);
  vec3 climate = mix(priorClimate, currentClimate, thermalSpread);
  float freeze;
  applySurfaceClimate(color, landMask, freeze, b, detail, uType, climate.x, climate.y, climate.z);
  // Let flooded basins refill as steam condenses. The original ocean mask
  // remains registered to the ground even after the last drop has boiled.
  if (uType == 1. && uWaterPhase.x < .999) {
    float dry = (1. - uWaterPhase.x) * (1. - landMask) * thermalSpread;
    color = mix(color, vec3(.55, .45, .34) + vec3(.19 * (fbm(b * 23.) - .5)), dry);
    landMask += dry;
  }
  if (localAir.y > .001)
    color = mix(color, vec3(.83, .85, .88), smoothstep(.3, .7, fbm(b * 8.0)) * localAir.y * .8);
  float craterGlow = 0.0, citySurvival = 1.0, scarExposure = 0., cloudGap = 0.;
#ifndef ORBITA_EXPLORATION
  for (int i = 0; i < 8; i++) {
    vec4 site = uCraterSites[i];
    if (site.w <= 0.)
      break;
    vec4 deposit = uDeposit[i], weather = uWeathering[i];
    float cosine = clamp(dot(b, site.xyz), -1., 1.);
    float newest = 1. - step(.5, abs(float(i) - uActiveSite));
    float later = mix(1., smoothstep(1.5, 9., uBlastAge), newest);
    if (deposit.x == 3.) {
      if (cosine > cos(min(1.54, site.w * 9.)) && uCraterHeat[i] > .002) {
        vec3 east =
            normalize(cross(abs(site.z) < .999 ? vec3(0., 0., 1.) : vec3(0., 1., 0.), site.xyz));
        vec2 local = vec2(dot(b, east), dot(b, cross(site.xyz, east))) / site.w;
        color = stormMaterial(color, local, weather.x, uCraterHeat[i] * later, deposit.y);
      }
      continue;
    }
    if (deposit.x == 2.) {
      float water = (1. - landMask) * (1. - freeze) * later;
      float front = abs(acos(cosine) - weather.y);
      cloudGap = max(cloudGap, water * weather.z * (1. - smoothstep(.04, .21, front)));
      if (water > 0. && weather.z > .001)
        color = returningWater(color, b, acos(cosine), site.w, weather, water);
      if (water > 0. && weather.w > .002 && cosine > cos(min(1.5, site.w * 10.))) {
        float froth = fbm(b / max(site.w, .004) * .78 + vec3(weather.x * .12));
        float reach = site.w * (3. + 3. * (1. - weather.w));
        float mist = 1. - smoothstep(.25, 1., acos(cosine) / reach + .46 * (froth - .5));
        color = mix(color, vec3(.67, .93, .98), water * mist * weather.w * (.32 + .62 * froth));
      }
      continue;
    }
    if (cosine > cos(min(3.14, site.w * 5.))) {
      float angle = acos(cosine), d = angle / site.w;
      if (deposit.x == 4.) {
        vec3 along = normalize(uCraterDrift[i] + vec3(.000001));
        vec2 local = vec2(dot(b, along), dot(b, cross(site.xyz, along))) / site.w;
        color = grazingTrack(color, local, uCraterHeat[i], (1. - freeze) * (.3 + .7 * landMask));
        scarExposure =
            max(scarExposure,
                1. - smoothstep(.65, 1.26, length(vec2((local.x - .44) * .60, local.y * 2.4))));
        continue;
      }
      citySurvival *= 1. - uCivilDamage * (1. - smoothstep(.8, 2.8, d));
      // Suppress the new scar during the slow-motion approach, then excavate it.
      float opening = .7 * min(d, 1.);
      float excavation = mix(1.0, smoothstep(opening, opening + .32, uBlastAge), newest);
      float rough = .94 + .10 * noise(b * 230.0), basin = 1.0 - smoothstep(.72, 1.02, d * rough);
      vec3 axis =
          normalize(cross(site.xyz, abs(site.xyz.z) < .9 ? vec3(0., 0., 1.) : vec3(0., 1., 0.)));
      vec3 across = cross(site.xyz, axis);
      float azimuth = atan(dot(b, axis), dot(b, across));
      float rays = pow(.5 + .5 * sin(azimuth * 37.0 + noise(b * 110.0) * 5.0), 12.0);

      float ridge = exp(-pow((d * rough - 1.0) / .11, 2.0));
      float terraces = sin(d * 48. + noise(b * 90.) * 2.) * exp(-pow((d - .72) / .22, 2.)) * .035;
      float wall = exp(-pow(abs(d - .78) / .20, 2.0));
      float mineral = noise(b * 59. + site.xyz * 13.);
      float relief = .9 + .36 * mineral;
      vec3 floorColor = mix(vec3(.065, .054, .047), vec3(.18, .15, .12), noise(b * 170.0));
      vec3 rim = mix(vec3(.53, .45, .35), vec3(.77, .82, .85), deposit.z);
      vec3 wallColor = rim * (relief + terraces) * .65;
      float ocean = (1.0 - landMask) * (1. - freeze);
      // Water refills the cavity; no permanent orange hole painted over the ocean.
      float scar = excavation * (1.0 - ocean);
      if (deposit.x > 0.)
        cloudGap = max(cloudGap, scar * (1. - smoothstep(1.2, 3.8, d)) *
                                     max(uCraterHeat[i], smoothstep(1., 4., uZoom)));
      scarExposure = max(scarExposure, (1. - smoothstep(.9, 1.7, d)) * scar);
      color = mix(color, floorColor, basin * scar * .9);
      color = mix(color, wallColor, wall * scar * .65);
      float peak = exp(-d * d / .035) * smoothstep(.008, .02, site.w);
      color = mix(color, rim * .78 * relief, peak * scar * .75);
      color += rim * ridge * scar * (.22 + .14 * mineral);
      float deposition = dot(b - site.xyz, uCraterDrift[i]) / max(.001, sin(angle));
      float rayReach = max(.35, 1. + deposition * .9);
      float ejecta =
          smoothstep(.8, 1.03, d) * exp(-max(0., d - 1.) / rayReach) * (1. - smoothstep(3., 5., d));
      // Near-rim ejecta settle first. Oblique deposits travel farther downrange.
      float returnAge = .9 + max(0., d - 1.) / rayReach;
      float settled = mix(1., smoothstep(returnAge, returnAge + .8, uBlastAge), newest);
      color = mix(color, rim, ejecta * (.12 + rays * .42) * scar * settled);
      float fracture = pow(1.0 - abs(sin(azimuth * 17.0 + noise(b * 140.0) * 4.0)), 8.0);
      float melt = (basin * .32 + fracture * (1.0 - smoothstep(.35, .85, d)) * .5);
      // Resolve a local patch in crater radii, fixed to the recorded contact.
      // Foreshortening compresses surface features as the contact turns toward the limb.
      float pixelsPerRadius = sin(site.w) * max(n.z, 0.) / max(.000001, uPixelSize);
      if (d < 2.8 && scar > 0. && pixelsPerRadius > 6.) {
        vec2 local = vec2(dot(b, axis), dot(b, across)) / sin(site.w);
        vec3 seed = site.xyz * 23.;
        float detailMask = smoothstep(6., 20., pixelsPerRadius) * scar;
        float fineMask = smoothstep(20., 52., pixelsPerRadius);
        float grain = mix(.5, noise(vec3(local * 14., 0.) + seed), fineMask);
        float brokenRim = 1. - smoothstep(.018, .07, abs(d - 1. + (grain - .5) * .12));
        float patches = smoothstep(.45, .73, noise(vec3(local * 5., 0.) + seed));
        float blanket = ejecta * patches * (1. - smoothstep(2., 2.8, d)) * settled;
        color = mix(color, vec3(.57, .50, .41),
                    detailMask * (brokenRim * fineMask * .60 + blanket * .36));
        // Isolated angular clasts in the discontinuous ejecta blanket.
        vec2 grid = local * 8.;
        vec3 clast = hash3(vec3(floor(grid), 0.) + seed);
        vec2 delta = abs(fract(grid) - (.25 + .50 * clast.xy));
        float block =
            1. - smoothstep(.09, .24, max(delta.x, delta.y * .72) + .3 * min(delta.x, delta.y));
        color = mix(color, vec3(.66, .59, .50),
                    detailMask * fineMask * blanket * block * smoothstep(.18, .6, clast.z));
        // Sinuous melt ribbons retain a mineral trace as the stored heat decays.
        float stream = abs(sin(azimuth * 6. + 1.8 * sin(d * 5.) + (grain - .5) * .65));
        float channel = (1. - smoothstep(.10, .42, stream)) * smoothstep(.10, .29, d) *
                        (1. - smoothstep(.77, 1., d));
        color = mix(color, vec3(.25, .21, .18), detailMask * fineMask * channel * .8);
        melt += channel * detailMask * fineMask * .95;
      }
      if (deposit.x > 0. && d < 4.9) {
        // Mineral fans, strings of secondary pits and a cooling network of
        // melt channels. Scale the grain with the basin instead of globe size.
        vec2 patch = vec2(dot(b, axis), dot(b, across)) / sin(site.w);
        vec3 rock = vec3(patch, 0.) + site.xyz * 19.;
        float granules = fbm(rock * 12.);
        float shards = noise(rock * 4. + granules);
        float spokes = fbm(vec3(normalize(patch + vec2(.00001)) * 26., d * .72 + granules * .55));
        float spray = smoothstep(.45, .73, spokes) * ejecta * scar * settled;
        color = mix(color, rim + vec3(.21 * granules), spray * (.7 + .2 * deposit.z));
        if (pixelsPerRadius > 6. && d > 1.1) {
          vec2 tile = patch * 4.;
          vec3 chip = hash3(vec3(floor(tile), site.z));
          float range = length(fract(tile) - (.30 + chip.xy * .4)) + .03 * (granules - .5);
          float pits = exp(-pow(abs(range - .15) / .046, 2.)) * smoothstep(.49, .78, chip.z);
          color += rim * pits * spray * smoothstep(6., 26., pixelsPerRadius) * 1.6;
        }
        float hot = uCraterHeat[i];
        float vein = 1. - smoothstep(.014, .06 + .10 * hot, abs(shards - .5));
        float pool = smoothstep(.88 - .68 * hot, 1.14 - .68 * hot, granules + .25 * vein);
        float lava = scar * later * hot * (basin * (.28 + .58 * pool) + vein * spray * .64);
        vec3 glowing = mix(vec3(.96, .19, .025), vec3(1., .87, .34), vein * hot);
        color = mix(color, glowing, lava);
        float frost = max(deposit.y, step(4.5, deposit.x)) * uWaterPhase.y;
        vec3 powder = mix(vec3(.83, .96, 1.), vec3(.67, .83, .91), granules);
        float cover = (1. - hot) * (.4 * ejecta + .55 * spray + .75 * basin * shards);
        color = mix(color, powder, clamp(frost * cover * scar * later, 0., .95));
        float vapor =
            weather.w * (.23 + .65 * granules) * (1. - smoothstep(.45, 3.9, d + .8 * shards));
        color = mix(color, powder, vapor * later);
      }
      craterGlow += melt * uCraterHeat[i] * scar;
    }
  }
  if (uBlastPower > 0.0 && uBlastAge >= 0.0) {
    float angle = acos(clamp(dot(b, normalize(uBlastPoint)), -1.0, 1.0));
    float source = uBlastScale, age = uBlastAge;
    float travel = source * (1.0 + 5.0 * sqrt(age + .001));
    if (uGiantImpact > .5 && uGiantImpact < 1.5)
      travel = giantWave(b, age);
    float front = exp(-pow((angle - travel) / max(.003, source * .18), 2.0));
    float envelope = exp(-age * .55) * smoothstep(0.0, .08, age);
    float material = uBlastMaterial;
    // The shock follows a great-circle distance, not a flat glowing hoop.
    float ground = exp(-pow(angle / max(.003, travel), 2.0)) * smoothstep(.38, .70, fbm(b * 90.0));
    vec3 dust = material > 1.5 && material < 2.5  ? vec3(.19, .14, .12)
                : material > .5 && material < 1.5 ? vec3(.72, .81, .85)
                                                  : vec3(.36, .28, .19);
    color = mix(color, dust, ground * envelope * .36);
    color += vec3(1.0, .78, .43) * front * exp(-age * 2.8) * .06;
    if (material > .5 && material < 1.5) {
      if (uGiantImpact < .5 && age < 4.5) {
        float opening = smoothstep(0., 1., age), collapse = smoothstep(1., 3.6, age);
        float cavityRadius = source * 2.8 * opening * (1. - collapse);
        float width = max(.001, source * .22);
        float waterMask = (1. - landMask) * min(1., uBlastPower);
        float cavity =
            (1. - smoothstep(0., max(.001, cavityRadius), angle)) * opening * (1. - collapse);
        color = mix(color, vec3(.035, .32, .49), cavity * waterMask * .85);
        float foam = exp(-pow((angle - cavityRadius) / width, 2.)) * opening * (1. - collapse);
        float upwelling = exp(-pow(angle / max(.001, source * .65), 2.)) * collapse *
                          (1. - smoothstep(3.4, 4.5, age));
        color = mix(color, vec3(.77, .94, .96), waterMask * (foam * .7 + upwelling * .75));
      }
      if (uGiantImpact > .5) {
        float spray = fbm(b * 21.), shore = angle + source * (spray - .5) * .55;
        float crest = exp(-pow((shore - travel) / max(.012, source * .28), 2.));
        color = mix(color, vec3(.80, .89, .91), crest * spray * envelope * (1. - landMask) * .72);
      } else {
        float wave =
            sin((angle - travel) * 240.0) * exp(-abs(angle - travel) / max(.006, source * .65));
        color += vec3(.22, .32, .35) * wave * exp(-age * .32) * .3;
        color = mix(color, vec3(.85, .91, .92), front * exp(-age * .45) * .5);
      }
    }
    if (material > 1.5 && material < 2.5 && uGiantImpact < .5 && age < 14. && angle < source * 6.) {
      // Upper haze clears first. A delayed pulse exposes a narrower, deeper deck.
      float radius = angle / source;
      float upper = smoothstep(0., 1.2, age) * (1. - smoothstep(5., 12., age));
      float deep = smoothstep(1.2, 3.8, age) * (1. - smoothstep(6., 14., age));
      float haze = upper * (1. - smoothstep(0., 5. * upper + .01, radius));
      float deck = deep * (1. - smoothstep(0., 2.8 * deep + .01, radius));
      float bands = fbm(weatherCoordinate(b) * 65. + vec3(0., 0., age * .12));
      color = mix(color, color * vec3(1.13, .93, .81), haze);
      color = mix(color, mix(color, vec3(.70, .43, .28), .72) + vec3(.18 * (bands - .5)),
                  deck * min(1., uBlastPower));
    }
    float flash = exp(-pow(angle / max(.01, source * 2.5), 2.0)) * exp(-age * 9.0);
    if (uGiantImpact > .5) {
      float advance = 1. - exp(-age * 2.5);
      vec3 axis = normalize(uBlastPoint + uBlastTangent * (source * uObliquity * advance * .65));
      float distance = acos(clamp(dot(b, axis), -1., 1.)) / source;
      float rim = .88 * sqrt(advance);
      float contactBand = exp(-pow((distance - rim) / (.12 + .19 * advance), 2.));
      float pools = .42 + .85 * noise(b * 49.);
      flash = contactBand * pools * smoothstep(0., .09, age) * exp(-age * 1.4);
      if (uImpactorShape.z > 0.)
        flash *= smoothstep(.45, 1.3, age);
    }
    color += vec3(1.8, 1.25, .6) * flash * uBlastPower;
  }
#endif
  // Illustrative coastal shallows, using the same geographic mask as the land.
  // Keep flood/ice/steam and impact materials authoritative over this finish.
  if (uType == 1. && uEarthReady > .5 && uLabWater < .0001 && uLabIce < .01 && localAir.y < .01 &&
      localAir.x < .01 && (uBlastPower <= 0. || uBlastAge < 0.)) {
    vec2 coastStep = vec2(.0025, .0035);
    vec3 east = texture2D(uEarth, uv + vec2(coastStep.x, 0.)).rgb;
    vec3 west = texture2D(uEarth, uv - vec2(coastStep.x, 0.)).rgb;
    vec3 north = texture2D(uEarth, vec2(uv.x, clamp(uv.y + coastStep.y, 0., 1.))).rgb;
    vec3 south = texture2D(uEarth, vec2(uv.x, clamp(uv.y - coastStep.y, 0., 1.))).rgb;
    vec4 shelf = smoothstep(
        vec4(-.075), vec4(.045),
        1.18 * vec4(east.g, west.g, north.g, south.g) - vec4(east.b, west.b, north.b, south.b));
    float coast = dot(shelf, vec4(.25));
    float openWater = (1. - landMask) * (1. - smoothstep(.12, .32, color.r)) *
                      smoothstep(.06, .18, color.b - color.r);
    float tropical = 1. - smoothstep(.76, 1.26, abs(latitude));
    float banks = fbm(b * 74.);
    float shoals = (smoothstep(.0, .7, coast) + .25 * smoothstep(.57, .74, banks) * tropical) *
                   (.52 + .56 * banks);
    color += vec3(.013, .235, .192) * shoals * openWater * tropical;
    specular *= .75 + .48 * banks + .26 * fine * noise(b * 310.);
    float ripples = noise(b * 180. + vec3(uWeatherTime * .04, 0., 0.)) - .5;
    color +=
        vec3(.008, .018, .024) * ripples * openWater * (1. - smoothstep(.002, .008, uPixelSize));
  }
  float daylight = max(0.0, dot(world, uLight));
  // User preference: fully visible worlds, without a solar terminator or cast shadows.
  // Preserve material detail; autonomous visual polish must not restore dark sides.
  color = color * bump + vec3(specular) * uHasSun;

  float night = mix(1., 1. - smoothstep(-.15, .18, dot(world, uLight)), uHasSun);
  float settlements = smoothstep(.50, .70, fbm(b * 17.)) * smoothstep(.76, .94, noise(b * 230.));
  float cityLand = (uType == 3.0 || uType == 4.0 || uType == 6.0 || uType == 7.0 || uType == 8.0)
                       ? 1.
                       : landMask;
  color += vec3(1., .67, .28) * settlements * uCities * night * cityLand * citySurvival * 2.8;
  float haze = localAir.x * (.65 + .25 * fbm(b * 9.));
  // Keep suspended dust above water from replacing the ocean with rock color.
  vec3 dustySurface = mix(vec3(.24, .43, .57), vec3(.43, .35, .25), landMask);
  color = mix(color, dustySurface, haze * .72);
#ifndef ORBITA_EXPLORATION
  for (int i = 0; i < 4; i++) {
    vec4 scar = uFractureSites[i];
    if (scar.w <= 0.)
      continue;
    float distance = acos(clamp(dot(b, scar.xyz), -1., 1.));
    float meltArea =
        (1. - smoothstep(scar.w * .55, scar.w * 1.25, distance + (noise(b * 29.) - .5) * .055));
    // The melt spreads from contact; old saves keep only the cooled material.
    float live = uGiantImpact > .5 && uGiantImpact < 1.5 && uBlastPower > 0. &&
                         dot(scar.xyz, normalize(uBlastPoint)) > .9999
                     ? 1.
                     : 0.;
    float arrival = mix(1., smoothstep(0., .8, uBlastAge - distance * 1.4), live);
    meltArea *= arrival;
    color = mix(color, exposedImpactMaterial(b, uFractureHeat[i], scar),
                meltArea * (.25 + .75 * uFractureHeat[i]) * landMask);
    vec3 tangent =
        normalize(cross(scar.xyz, abs(scar.z) < .9 ? vec3(0., 0., 1.) : vec3(0., 1., 0.)));
    float angle = atan(dot(b, tangent), dot(b, cross(scar.xyz, tangent)));
    float vein = abs(sin(angle * 11. + sin(distance * 27.) * .25 + noise(b * 31.) * .65));
    float cracks = (1. - smoothstep(.015, .05, vein)) * smoothstep(scar.w * .7, scar.w, distance) *
                   (1. - smoothstep(scar.w, scar.w * 2.3, distance));
    color = mix(color, vec3(1., .55, .15), cracks * uFractureHeat[i] * .9 * arrival);
  }
  // Thermal material replaces the surface gradually; it is not a red tint.
  // All directions emit equally. Cooling exposes solid islands and then seams.
  if (uResurfaced > 0.) {
    float melt = uMelt * thermalSpread;
    // Advect the hot material across a fixed, fractured mineral crust.
    // As the melt fraction falls, plate interiors solidify before their seams.
    float drift = uWeatherTime * .043 * melt;
    vec3 province = stonePoint * 6.1;
    vec3 folds = vec3(fbm(province + 7.), fbm(province + 24.), fbm(province + 47.)) - .5;
    vec3 warped = province + folds * 1.6;
    vec3 flow = warped * 1.55 + vec3(sin(drift), cos(drift * .7), sin(drift * .4)) * .32 * melt;
    float cells = fbm(flow);
    float grain = fbm(stonePoint * 93.);
    float edge1 = abs(noise(warped * 1.67) - .50);
    float edge2 = abs(noise(warped * 4.1 + (grain - .5) * .36) - .50);
    float seams = min(edge1, edge2 * 2.3 + .014);
    float veins = 1. - smoothstep(.006, .012 + .066 * melt, seams);
    float pools = smoothstep(.87 - melt * .79, 1.04 - melt * .76, cells + .09 * (grain - .5));
    float residual = clamp(uLabHeat * 3.4, 0., 1.);
    float liquid = clamp(pools + veins * (.74 + .26 * grain) * residual, 0., 1.);
    vec3 basalt = mix(vec3(.31, .32, .36), vec3(.62, .51, .42), smoothstep(.17, .84, cells));
    basalt += vec3(.13, .11, .09) * (grain - .5 + veins * .56);
    float heat = smoothstep(.20, .82, cells + grain * .18 + veins * .12);
    vec3 lava = mix(vec3(.86, .105, .012), vec3(1., .69, .16), heat * (.60 + .40 * melt));
    lava = mix(lava, vec3(1., .94, .56), veins * melt * .87);
    vec3 surface = mix(basalt, lava, liquid);
    // New impacts in the settling disk arrive in its own orbital plane.
    if (uReturnPlane.w > 0.) {
      float belt = abs(dot(b, uReturnPlane.xyz) + .21 * (cells - .5));
      float rain = (1. - smoothstep(.03, .34, belt)) * uReturnPlane.w;
      vec3 stream = rotateZ(b, drift * .42);
      float droplets = smoothstep(.54, .76, fbm(stream * 45. + folds * 2.));
      surface = mix(surface, vec3(1., .90, .52), rain * (.22 + .77 * droplets));
    }
    float renewal = uResurfaced * thermalSpread;
    // After solidification water may flood the new basaltic crust again.
    renewal *= mix(landMask * (1. - freeze), 1., smoothstep(.01, .15, melt));
    renewal *=
        1. - (1. - smoothstep(.0, .55, melt)) * (.24 + .72 * scarExposure + .04 * uBiosphere);
    if (uWaterPhase.z > .01)
      surface = mix(surface, vec3(.99, .79, .59),
                    uWaterPhase.z * (.07 + .14 * smoothstep(.50, .74, fbm(b * 18.))));
    if (uLunarTemp > 0.) {
      vec3 crust = mix(vec3(.48, .43, .38), color, .55);
      float field = fbm(stonePoint * 8.);
      float seam = abs(noise(stonePoint * 14. + field) - .5);
      vec3 ember =
          mix(vec3(.68, .045, .012), vec3(1., .42, .055), smoothstep(1250., 1750., uLunarTemp));
      ember = mix(ember, vec3(1., .94, .67), smoothstep(1750., 2160., uLunarTemp));
      float warmth = smoothstep(750., 2200., uLunarTemp);
      float cracks = 1. - smoothstep(.002, .006 + .075 * warmth, seam);
      float lakes = smoothstep(.78 - .29 * warmth, .83 - .29 * warmth, field);
      surface = mix(crust, ember, warmth * max(cracks, lakes));
    }
    color = mix(color, surface, renewal);
  }
#endif
  color += vec3(1.0, .22, .025) *
           (uLabHeat * .16 * thermalSpread * (1. - uResurfaced) + craterGlow * .8 * (1. - uMelt));
#ifndef ORBITA_OVERVIEW
  if (uFragmentHeat > 0.) {
    vec3 flow = stonePoint * 21.;
    float crust = fbm(flow);
    float veins = 1. - smoothstep(.008, .036, abs(noise(flow * 1.8 + (crust - .5) * 2.) - .5));
    float pools = smoothstep(.53, .72, crust) * uFragmentHeat;
    // Hot fragments carry a broken mineral crust with narrow incandescent
    // seams; mixing preserves color instead of clipping whole patches to white.
    vec3 mineral = mix(vec3(.35, .38, .40), vec3(.67, .59, .48), smoothstep(.23, .8, crust));
    mineral += (noise(flow * 6.) - .5) * .055;
    color = mix(color, mineral, uFragmentHeat * .66);
    vec3 molten = mix(vec3(1., .24, .025), vec3(1., .76, .26), veins * .65);
    color = mix(color, molten, clamp((veins * .83 + pools * .60) * uFragmentHeat, 0., .94));
  }
  if (uTideStress.x > 0. && landMask > 0. && uType != 3. && uType != 4. && uType != 7. &&
      uType != 8.) {
    float strain = sqrt(uTideStress.x);
    vec3 crust = stonePoint * 7.;
    float province = noise(crust * .56);
    float fault = abs(noise(crust) + .19 * noise(crust * 2.8) - .58);
    float seam = 1. - smoothstep(.006, .014 + .032 * strain, fault);
    float broken = landMask * seam * smoothstep(.68 - .46 * strain, .76 - .46 * strain, province);
    color += vec3(.27, .17, .09) * broken * strain;
    // Ice-shell fractures can open without exposing silicate lava.
    if (uType != 12. && uType != 13. && uType != 14. && uType != 15.) {
      float heat = sqrt(uTideStress.z);
      float vents = smoothstep(.77 - .40 * heat, .84 - .40 * heat, province);
      float flow = 1. - smoothstep(.010, .025 + .085 * heat, fault);
      float pools = smoothstep(.68, .86, noise(crust * 1.6)) * smoothstep(.35, .85, heat);
      float molten = landMask * (1. - freeze) * vents * max(flow, pools) * heat;
      vec3 lava = mix(vec3(.96, .21, .035), vec3(1., .76, .25), seam * heat);
      color = mix(color, lava, molten);
      color += vec3(.22, .045, .008) * molten;
    }
  }
#endif
  if (uType == 1.) {
    float response;
    vec3 density = earthCloudDensity(b, response);
#ifndef ORBITA_OVERVIEW
    if (uVolumeQuality > .75 && uPixelSize < .0022 && uEarthCloudsReady > .5) {
      float compression, clearing;
      vec3 displacement = shockCloudCoordinate(b, compression, clearing) - b;
      density.r =
          earthCloudAtlas(weatherCoordinate(normalize(earthCloudShell(q, 2.) + displacement))).r;
      density.g =
          earthCloudAtlas(weatherCoordinate(normalize(earthCloudShell(q, 7.) + displacement))).g;
      density.b =
          earthCloudAtlas(weatherCoordinate(normalize(earthCloudShell(q, 11.) + displacement))).b;
    }
    // Break up the translucent edges of the atlas at close range.
    // Modulate optical depth only where clouds already exist.
    if (fine > 0. && response > .01) {
      float compression, clearing;
      vec3 weather = weatherCoordinate(shockCloudCoordinate(b, compression, clearing));
      float tuft = fbm(weather * 256.) - .5;
      density *= 1. + fine * tuft * vec3(.54, .88, .31);
    }
#endif
    // Thin out diffuse haze between banks, retaining translucent edges and
    // enough transmission to distinguish a global ocean under convection.
    float depth = dot(density, vec3(1.2, 3.5, .45));
    float opacity = mix(.09, 1., smoothstep(.105, .54, depth));
    response *= opacity * (1. - .24 * smoothstep(.82, 1., uLabWater)) *
                (1. - .77 * uWaterPhase.z * thermalSpread);
    response *= 1. - .97 * clamp(cloudGap, 0., 1.);
    color = earthCloudCompose(color, density, response);
  }
#ifndef ORBITA_EXPLORATION
  // The pressure pulse runs along a great circle, ahead of the much
  // slower melt. A ragged band of condensed vapor follows the pulse.
  if (uGiantImpact > .5 && uGiantImpact < 1.5 && uBlastAge > 0. && uBlastAge < 5.8) {
    float angle = acos(clamp(dot(b, uBlastPoint), -1., 1.));
    float travel = giantWave(b, uBlastAge);
    float grain = noise(stonePoint * 29.);
    float ahead = angle - travel + .023 * (grain - .5);
    float width = max(1.4 * uPixelSize, .009 + .018 * uBlastScale + .006 * uBlastAge);
    float impulse = exp(-abs(ahead) / width);
    float wake = exp(-abs(ahead + width * 2.) / (width * 3.8)) * smoothstep(.22, .78, grain);
    float amp = smoothstep(0., .13, uBlastAge) * (1. - smoothstep(2.7, 3.22, travel)) *
                exp(-uBlastAge * .46);
    amp *= smoothstep(.05, .34, uBlastScale) * min(1., uBlastPower);
    color += amp * (vec3(1., .68, .37) * impulse * (.45 + .54 * grain) +
                    vec3(.40, .72, 1.) * uAir * wake * .70);
  }
#endif
  // Additive limb scattering preserves every hemisphere's material brightness.
  vec3 airGlow = atmosphereColor() * uAir;
  color += airGlow * (.17 * pow(1. - n.z, 4.) + .12 * exp(-n.z * 12.));
  color += mix(airGlow, vec3(1.) * uAir, .35) * .054 * pow(1. - n.z, 1.7);
  if (uType == 1.0) {
    float fresnel = pow(1.0 - n.z, 3.0);
    color += vec3(.08, .27, .65) * fresnel * (.15 + daylight) * uHasSun;
  }
  float coverage = smoothstep(-uPixelSize, uPixelSize, edge);
  return vec4(clamp(color, 0.0, 1.0), coverage);
}
`;

  const impactPlumeShader = `
vec3 surfaceWorld(vec3 p) {
  return rotateX(rotateZ(p, uRotation), uTilt);
}
vec3 toView(vec3 p) {
  return vec3(dot(p, uViewToWorld[0]), dot(p, uViewToWorld[1]), dot(p, uViewToWorld[2]));
}
uniform float uEjectaGravity;
// Local coordinates are measured in crater radii. Advection and toroidal roll
// make the cap boil rather than merely scaling a static noise cloud.
uniform vec2 uProjectileMix;  // fractions of ice and metal in the incoming body
float plumeDensity(vec3 local, float age, float scale, float material) {
  vec3 p = local / max(.001, scale);
  float h = p.z, r = length(p.xy), azimuth = atan(p.y, p.x);
  float birth = smoothstep(0., .10, age), death = 1. - smoothstep(9., 18., age);
  if (h < -.15 || death <= 0.)
    return 0.;
  float water = 1. - step(.5, abs(material - 1.)), gas = 1. - step(.5, abs(material - 2.));
  if (material > 2.5) {
    // A range of launch speeds at similar angles produces a hollow dust sheet.
    // At a given radius gravity lowers the sheet by g*t²/2. Slow grains land first.
    float flight = max(.035, age - .16 * (1. - exp(-age * 3.)));
    float run = max(0., r - .45 * (1. - exp(-age * 3.))), speed = run / flight;
    vec2 bearing = p.xy / max(.001, r);
    float ribs = noise(vec3(bearing * 6., 1.7)) + .32 * noise(vec3(bearing * 19., 4.));
    float altitude = run * (.8 + .48 * ribs) - 1.3 * uEjectaGravity * flight * flight;
    float thickness = .12 + run * .14;
    float sheet = exp(-pow((h - altitude) / thickness, 2.));
    float envelope =
        smoothstep(.05, .75, speed) * (1. - smoothstep(2.5 + ribs, 4. + 2. * ribs, speed));
    float grains = noise(vec3(bearing * 15., speed * 2.8));
    float streamers = smoothstep(.39, .92, ribs) * smoothstep(.19, .78, grains);
    float dust = sheet * envelope * (.055 + 1.4 * streamers) / (1. + .55 * flight * flight);
    float vapor = exp(-length(p) / (.32 + age * 1.6)) * exp(-age * 4.);
    return (dust + vapor) * birth * death * smoothstep(-.10, .12, h);
  }
  float rise = (1. - exp(-age * .52)) * 5.2 - .7 * smoothstep(8., 18., age);
  float spread = .65 + sqrt(min(age, 10.)) * .8 + max(0., age - 5.) * .13;
  float capHeight = mix(.65, .85, gas) * spread;
  // A rolling vortex feeds the rim; shear and buoyancy break it into lobes.
  vec3 flow = p;
  float roll = atan(h - rise, r - spread * .65);
  flow.xy *= 1. + .12 * sin(roll - age * .9);
  flow.z += .35 * cos(roll - age * .9);
  flow.xy -= vec2(.08, -.045) * age * max(0., h);
  vec3 drift = vec3(age * .13, -age * .11, -age * .62);
  vec3 warp = vec3(noise(flow * 1.2 + drift), noise(flow * 1.2 + drift + vec3(7., 3., 1.)),
                   noise(flow * 1.2 + drift + vec3(2., 9., 4.))) -
              .5;
  vec3 curled = rotateX(rotateZ(flow + warp * 1.25, .73), .51);
  float turbulence = noise(curled * 2.4 + drift);
  float detail = noise(curled * 6.2 - drift * .7);
  float lobes = 1. + .14 * sin(azimuth * 7. + age * .3) + .08 * sin(azimuth * 11. - age * .23);
  float cap = 1. - length(vec2(r / (spread * lobes), (h - rise) / capHeight));
  float stem =
      1. - length(vec2(r / (.32 + .22 * sqrt(age + .01)), (h - rise * .45) / max(.2, rise * .72)));
  float torus = 1. - length(vec2((r - spread * .72) / (spread * .40), (h - rise) / (spread * .53)));
  float breakup = (turbulence - .5) * .65 + (detail - .5) * .23;
  // Roll the underside of the cap back into the column. The thin
  // entrained sheet wraps more tightly near the centre of each eddy.
  vec2 eddy = vec2(r / spread - .71, (h - rise) / capHeight + .13) + .18 * warp.xz;
  float winding = age * 1.5 / (1. + 9. * dot(eddy, eddy));
  float ribbon = abs(eddy.x * sin(winding) + eddy.y * cos(winding) + .09 * (detail - .5));
  float curl = smoothstep(.35, 1.7, age) * exp(-dot(eddy, eddy) * 4.);
  float shape = max(max(cap, stem * .75), torus * .85);
  shape += curl * (.48 * exp(-ribbon * 16.) - .25) + .11 * (warp.x + warp.y);
  float density = smoothstep(.04, .48, shape + breakup);
  // Ground-hugging surge grows while the hot column rises, then settles away.
  float surgeRadius = .7 + 3. * sqrt(age + .01);
  float surge =
      1. - length(vec2((r - surgeRadius) / (.45 + age * .12), (h - .17) / (.23 + age * .045)));
  density = max(density, smoothstep(.04, .45, surge + breakup) * exp(-age * .25));
  // Scalloped excavation crown: tall water sheets, shorter incandescent rock jets.
  float crownHeight = max(.15, (water * 2.5 + 2.) * age - age * age * 1.3);
  float crownRadius = .45 + age * 1.7;
  float crown = exp(-pow((r - crownRadius - h * .32) / (.16 + age * .16), 2.));
  crown *= exp(-pow((h - crownHeight * .5) / max(.2, crownHeight * .55), 2.));
  crown *= .25 + .75 * pow(.5 + .5 * sin(azimuth * 17. + turbulence * 2.), 4.);
  density = max(density, crown * exp(-age * .65) * (1. - gas * .65));
  // Narrow jets overtake the dense excavation curtain, then fall back.
  // Evaluate their ballistic envelope in crater radii so small hits stay local.
  float flight = min(age, 4.);
  float jetTop = max(0., flight * (mix(4.2, 6.4, water) - 1.6 * flight));
  float jetRadius = .45 + flight * 1.8 + h * (.42 + .12 * sin(azimuth * 3.));
  float jetOffset = (r - jetRadius) / (.20 + flight * .14);
  float jets = exp(-jetOffset * jetOffset);
  float ribs = .5 + .5 * cos(azimuth * 11. + 1.7 * sin(azimuth * 3.) + h * .34);
  jets *= smoothstep(.46, .93, ribs) * smoothstep(.1, .6, h) *
          (1. - smoothstep(jetTop * .55, jetTop + .01, h));
  density = max(density, jets * (1. - gas) * exp(-flight * .42));
  if (water > .5) {
    // The cavity closes behind the outward spray and feeds a narrower rebound jet.
    float rebound = max(0., age - 1.35);
    float tip = max(0., rebound * (5.8 - 1.55 * rebound));
    float shaft = .22 + .75 * pow(1. - clamp(h / max(.1, tip), 0., 1.), 2.);
    float jet =
        exp(-pow((r + .16 * warp.x * h) / shaft, 2.)) * (1. - smoothstep(tip * .78, tip + .08, h));
    density = mix(density, density * .48, smoothstep(.7, 2., age));
    density += jet * smoothstep(0., .65, rebound) * (1. - smoothstep(2.4, 3.75, rebound));
  }
  float core =
      exp(-dot(p - vec3(0., 0., .45), p - vec3(0., 0., .45)) / (.5 + age * 3.)) * exp(-age * 3.8);
  // Expanding ice vapor outruns the mineral cap and tears into wisps.
  float frost = length(vec2(r / (spread * 1.21), (h - rise * 1.13) / capHeight));
  float veil =
      exp(-abs(frost - 1. + .22 * warp.z) * 7.) * smoothstep(.25, .72, turbulence + .25 * detail);
  density += uProjectileMix.x * veil * 1.5 * exp(-age * .18);
  density = max(density, core);
  // Dissolution is spatial as well as temporal, so the ending never fades a solid blob.
  density *= 1. - smoothstep(7., 18., age) * (.35 + .65 * turbulence);
  return density * birth * death * smoothstep(-.12, .12, h);
}
vec4 impactVolume(vec2 q, float surfaceZ) {
  if (uGiantImpact > .5 || uBlastPower <= 0.0 || uBlastAge < 0.0 || uBlastAge >= 18.0)
    return vec4(0.0);
  vec3 normal = surfaceWorld(normalize(uBlastPoint));
  vec3 tangent = surfaceWorld(uBlastTangent), across = cross(normal, tangent);
  float age = uBlastAge, scale = uBlastScale;
  float bound = scale * (4.5 + sqrt(min(age, 12.) + .01) * 2.0);
  if (uBlastMaterial > 2.5)
    bound = max(bound, scale * min(13., 2. + 4.5 * age));
  vec3 centre = toView(normal * (1.0 + scale * 2.2));
  vec2 delta = q - centre.xy;
  float discriminant = bound * bound - dot(delta, delta);
  if (discriminant <= 0.0)
    return vec4(0.0);
  float dz = sqrt(discriminant), front = centre.z + dz, back = max(centre.z - dz, surfaceZ);
  if (front <= back)
    return vec4(0.0);
  float samples = mix(32., 64., uVolumeQuality), stepSize = (front - back) / samples;
  vec4 accumulated = vec4(0.0);
  vec3 light = normalize(uLight + vec3(.4, .6, .6));
  float material = uBlastMaterial;
  for (int j = 0; j < 64; j++) {
    if (float(j) >= samples || accumulated.a > .985)
      break;
    // Midpoint integration avoids a screen-space stipple pattern in the smoke.
    float z = front - (float(j) + .5) * stepSize;
    vec3 world = uViewToWorld * vec3(q, z), offset = world - normal;
    vec3 local = vec3(dot(offset, tangent), dot(offset, across), dot(offset, normal));
    local.x -= uObliquity * (.95 * max(0., local.z) + scale * min(age, 3.) * .8);
    float density = plumeDensity(local, age, scale, material);
    density *= 1. - smoothstep(bound * .82, bound, length(vec3(q - centre.xy, z - centre.z)));
    if (density > .01) {
      float overhead = clamp(local.z / (scale * 5.) + .25, 0., 1.);
      vec3 localLight = vec3(dot(light, tangent), dot(light, across), dot(light, normal));
      float lightDensity = plumeDensity(local + localLight * scale * .55, age, scale, material);
      float edgeLight = .38 + .62 * exp(-lightDensity * 1.8);
      vec3 rock = mix(vec3(.085, .067, .053), vec3(.65, .59, .49), overhead) * edgeLight;
      vec3 steam = mix(vec3(.32, .47, .57), vec3(.96, .98, 1.), overhead) * (.65 + .35 * edgeLight);
      vec3 gas = mix(vec3(.10, .075, .065), vec3(.58, .45, .32), overhead) * edgeLight;
      vec3 smoke = material > 2.5
                       ? mix(vec3(.33, .30, .27), vec3(.74, .71, .65), edgeLight * overhead)
                   : material > 1.5 ? gas
                   : material > .5  ? steam
                                    : rock;
      float eddies = noise(local / scale * 5. + vec3(0., 0., -age * .65));
      float wet = 1. - step(.5, abs(material - 1.));
      float cooling = material > 2.5 ? 3.8 : mix(.85, 2.2, wet);
      float hot = exp(-age * cooling) * exp(-dot(local, local) / (scale * scale * 10.));
      hot *= .65 + eddies * .8;
      smoke += vec3(.65, .19, .035) * (1. - wet) * exp(-age * cooling) *
               exp(-length(local.xy) / scale) * (.3 + eddies * .7);
      vec3 fire = mix(vec3(2.8, .30, .03), vec3(5., 4.3, 3.), hot);
      // The contact flashes through the water, then the lifted spray scatters
      // pale blue-white light. Only the compact core retains the flash color.
      if (wet > .5) {
        float coreFlash = exp(-age * 7. - dot(local, local) / (scale * scale * 1.5));
        fire = mix(vec3(1.36, 1.83, 2.10), fire, coreFlash);
      }
      vec3 color = mix(smoke, fire, clamp(hot * 1.8, 0., 1.));
      // Backlit spray tips stay pearly while newly excavated rock cools to amber.
      float loft = smoothstep(.6, 2.8, local.z / scale) * exp(-age * .54) * (.4 + eddies * .6);
      if (material < 1.5)
        color += mix(vec3(1.55, .46, .07), vec3(.55, .96, 1.25), wet) * loft;
      float ice = uProjectileMix.x, metal = uProjectileMix.y;
      float frost = ice * smoothstep(.03, .65, age) * (.42 + .56 * overhead);
      color = mix(color, vec3(.42, .91, 1.44) * (.56 + edgeLight * .72 + eddies * .46), frost);
      color += metal * vec3(.7, .68, .46) * hot;
      color = vec3(1.) - exp(-color * 1.25);
      float alpha = 1.0 - exp(-density * stepSize / max(.001, scale) * 2.7 * min(1.5, uBlastPower));
      accumulated.rgb += (1.0 - accumulated.a) * color * alpha;
      accumulated.a += (1.0 - accumulated.a) * alpha;
    }
  }
  return accumulated;
}
`;

  const exposedMaterialShader = `

// Newly exposed material uses irregular melt channels and mineral islands.
// These are intrinsic colors, not a directional lighting or relief shadow term.
vec3 exposedImpactMaterial(vec3 p, float heat, vec4 site) {
  float depth =
            (1. - smoothstep(0., site.w * 1.3, acos(clamp(dot(normalize(p), site.xyz), -1., 1.)))) *
            .18,
        grain = noise(p * 145.);
  // A finite, surface-tangent flow carries molten channels outward and curls
  // them around the basin. It settles exactly onto the saved mineral texture.
  float live = uGiantImpact > .5 && uGiantImpact < 1.5 && uBlastPower > 0. &&
                       dot(site.xyz, normalize(uBlastPoint)) > .9999
                   ? 1.
                   : 0.;
  float age = max(0., uBlastAge), fade = 1. - smoothstep(9., 14., age);
  float travel = live * age * exp(-age * .38) * fade;
  float cosine = dot(p, site.xyz);
  vec3 outward = p * cosine - site.xyz;
  vec3 swirl = cross(site.xyz, p);
  vec3 advected = normalize(p - (outward * .16 + swirl * .10) * travel);
  vec3 flow = advected * 14.;
  vec3 warped = flow + (vec3(noise(flow + 17.), noise(flow + 39.), noise(flow + 61.)) - .5) * 2.8;
  float cells = fbm(warped), rock = noise(warped * 3.7);
  float ridge = abs(noise(warped * 2.2) - .5);
  float channels = 1. - smoothstep(.018, .072, ridge);
  // Cooled strata follow the impact basin; their colors describe minerals,
  // never a normal/light dot product or an artificial dark hemisphere.
  float terrace = .5 + .5 * sin(depth * 91. + fbm(p * 27.) * 9.);
  float wall = smoothstep(.02, .19, depth);
  vec3 basalt = mix(vec3(.30, .34, .37), vec3(.65, .61, .53), smoothstep(.26, .78, cells));
  vec3 strata = mix(vec3(.45, .40, .36), vec3(.78, .70, .56), smoothstep(.22, .8, terrace));
  vec3 mineral = mix(strata, basalt, wall * .72) + (grain - .5) * .065;
  mineral += vec3(.10, .095, .08) * pow(rock, 5.);
  float molten = heat * smoothstep(.012, .16, depth);
  // Fresh molten islands brighten, then expose mineral crust between channels.
  float advancing = live * fade * exp(-pow((acos(clamp(cosine, -1., 1.)) - age * .22) / .18, 2.));
  molten = clamp(molten + advancing * .45, 0., 1.);
  float pools = smoothstep(.42, .66, cells) * (.50 + .50 * wall);
  float lava = clamp((channels * .90 + pools * .78) * molten, 0., .96);
  vec3 magma = mix(vec3(.94, .17, .025), vec3(1., .62, .12), smoothstep(.26, .76, cells));
  magma = mix(magma, vec3(1., .89, .48), channels * .65 * smoothstep(.42, .7, cells));
  vec3 color = mix(mineral, magma, lava);
  color += vec3(.24, .055, .008) * molten * (.22 + pools * .35);
  return clamp(color, 0., 1.);
}

`;
  const mergingSurfacesShader = `
uniform float uGiantVapor, uSlabCount;
uniform float uCrustCount;
uniform vec4 uCrustAxis[2];
uniform vec3 uCrustCross[2];
uniform sampler2D uCrustMap;
uniform vec4 uEjectaSlabs[12];  // surface coordinates and radius relative to host
void giantSlabs(vec2 q, inout vec4 surface, inout float depth) {
  for (int i = 0; i < 12; i++) {
    if (float(i) >= uSlabCount)
      break;
    vec4 slab = uEjectaSlabs[i];
    if (slab.w <= 0.)
      continue;
    vec3 center = toView(surfaceWorld(slab.xyz));
    vec2 delta = q - center.xy;
    if (float(i) < uCrustCount) {
      if (dot(delta, delta) > 2.9 * slab.w * slab.w)
        continue;
      vec4 axis = i == 0 ? uCrustAxis[0] : uCrustAxis[1];
      vec3 a = axis.xyz, b = i == 0 ? uCrustCross[0] : uCrustCross[1];
      float det = a.x * b.y - a.y * b.x;
      if (abs(det) < 1e-9)
        continue;
      vec2 uv = vec2(delta.x * b.y - delta.y * b.x, a.x * delta.y - a.y * delta.x) / det;
      if (max(abs(uv.x), abs(uv.y)) >= 1.)
        continue;
      float z = center.z + uv.x * a.z + uv.y * b.z;
      if (z <= depth)
        continue;
      vec4 crust = texture2D(uCrustMap, vec2((float(i) + (uv.x + 1.) * .5) * .5, (uv.y + 1.) * .5));
      // Canvas composites a*t over this pixel. Together the two coverages
      // equal a, including the translucent perimeter of the shared texture.
      crust.a *= (1. - axis.w) / max(.00001, 1. - crust.a * axis.w);
      if (crust.a < .01)
        continue;
      float alpha = crust.a + surface.a * (1. - crust.a);
      surface =
          vec4((crust.rgb * crust.a + surface.rgb * surface.a * (1. - crust.a)) / alpha, alpha);
      depth = z;
      continue;
    }
    if (center.z <= depth)
      continue;
    vec2 d = delta / slab.w;
    if (dot(d, d) > 1.6)
      continue;
    float angle = float(i) * 2.4 + uBlastAge * (.7 + .12 * float(i));
    vec2 axis = vec2(cos(angle), sin(angle));
    vec2 p = vec2(dot(d, axis), dot(d, vec2(-axis.y, axis.x)));
    float edge = max(max(abs(p.x + .23 * p.y), abs(p.y) * 1.65), abs(p.x * .72 - p.y * .92));
    float aa = clamp(uPixelSize / slab.w, .03, .45);
    float cover = 1. - smoothstep(1. - aa, 1., edge);
    if (cover <= 0.)
      continue;
    float seam = 1. - smoothstep(.045, .22, abs(p.y + .27 * p.x - .24 + .11 * abs(p.x)));
    vec3 mineral = mix(vec3(.20, .14, .12), vec3(.47, .32, .24), smoothstep(-.6, .55, p.x - p.y));
    vec3 color = mix(mineral, vec3(1., .63, .28), seam);
    float alpha = cover + surface.a * (1. - cover);
    surface = vec4((color * cover + surface.rgb * surface.a * (1. - cover)) / alpha, alpha);
    depth = center.z;
  }
}
// Dimensions in host radii: center along the contact normal, downrange offset,
// axial radius and transverse radius of the still-coherent incoming material.
uniform vec3 uImpactorMaterial;  // tilt, rotation at contact, map availability
uniform vec3 uImpactorTint;
uniform vec4 uImpactorClimate;  // water, ice, vegetation, surface type
uniform sampler2D uImpactorMap;
// Angular plates on the incoming world's own terrain. Measuring the gap
// between the two nearest seeds keeps adjacent cells on the same hot fault.
float plateFault(vec3 p) {
  vec3 cell = floor(p), f = fract(p);
  vec2 nearest = vec2(9.);
  for (int i = -1; i <= 1; i++)
    for (int j = -1; j <= 1; j++)
      for (int k = -1; k <= 1; k++) {
        vec3 d = vec3(float(i), float(j), float(k));
        vec3 seed = fract((cell + d) * vec3(.1031, .1030, .0973));
        seed += dot(seed, seed.yxz + 33.33);
        vec3 v = d + .15 + .70 * fract((seed.xxy + seed.yzz) * seed.zyx) - f;
        float r = dot(v, v);
        nearest = vec2(min(nearest.x, r), min(nearest.y, max(nearest.x, r)));
      }
  return sqrt(nearest.y) - sqrt(nearest.x);
}
void mergingWorld(vec2 q, inout vec4 surface, inout float surfaceZ) {
  if (uImpactorShape.z <= 0.)
    return;
  vec3 axis = toView(surfaceWorld(uBlastPoint)), tangent = toView(surfaceWorld(uBlastTangent));
  vec3 center = axis * uImpactorShape.x + tangent * uImpactorShape.y;
  vec2 delta = q - center.xy;
  float axial = uImpactorShape.z, radial = uImpactorShape.w;
  float bound = max(axial, radial);
  if (dot(delta, delta) > bound * bound)
    return;
  // Intersect in the undeformed material coordinates. The same intersection
  // supplies the original terrain coordinate and depth for both globe and vapor.
  float stretch = 1. / axial - 1. / radial;
  vec3 base = vec3(delta, 0.) / radial + axis * dot(delta, axis.xy) * stretch;
  vec3 ray = vec3(0., 0., 1. / radial) + axis * axis.z * stretch;
  float a = dot(ray, ray), b = dot(base, ray), disc = b * b - a * (dot(base, base) - 1.);
  if (disc <= 0.)
    return;
  float depth = (sqrt(disc) - b) / a, z = center.z + depth;
  if (z <= surfaceZ)
    return;
  vec3 normal = normalize(base + ray * depth);
  // An oblique compression drags the near crust downrange. The displacement
  // and incandescence both travel across the incoming world's own geography.
  float facing = clamp(.5 - .5 * dot(normal, axis), 0., 1.);
  float loading = smoothstep(0., 1.15, uBlastAge) * facing;
  vec3 rock = normalize(normal - tangent * (.57 * uObliquity * loading));
  vec3 material = rotateZ(rotateX(uViewToWorld * rock, -uImpactorMaterial.x), -uImpactorMaterial.y);
  vec2 uv = vec2(atan(material.y, material.x) / (2. * PI) + .5,
                 asin(clamp(material.z, -1., 1.)) / PI + .5);
  vec3 crust = uImpactorMaterial.z > .5 ? texture2D(uImpactorMap, uv).rgb
                                        : uImpactorTint * (.83 + .32 * fbm(material * 10.));
  float sourceType = uImpactorClimate.w;
  float land = sourceType == 1. ? step(crust.b, crust.g * 1.18) : 1.;
  float freeze;
  if (any(greaterThan(uImpactorClimate.xyz, vec3(.0001))) || sourceType == 1.)
    applySurfaceClimate(crust, land, freeze, material, fbm(material * 19.), sourceType,
                        uImpactorClimate.x, uImpactorClimate.y, uImpactorClimate.z);
  // Measure proximity to the target's compressed ellipsoid. The incandescent
  // seam follows the intersection even as the projectile spreads downrange.
  vec3 point = vec3(q, z);
  float axialHost = 1. - uImpactShape.w;
  float along = dot(point, axis);
  float gap = sqrt(max(0., (dot(point, point) - along * along) * axialHost +
                               along * along / (axialHost * axialHost))) -
              1.;
  float scale = max(.025, uBlastScale), grain = fbm(material * 13.);
  float heat = (1. - smoothstep(.015, .36, max(0., gap) / scale + .18 * (grain - .5))) *
               smoothstep(0., .08, uBlastAge);
  if (sourceType != 3. && sourceType != 4. && sourceType != 7. && sourceType != 8.) {
    // The pressure signal outruns bulk melting. Open the boundaries first,
    // then let the exposed liquid eat into each plate from its edges.
    float delay = max(0., .57 * (1. - facing) - .12 + .13 * (grain - .5));
    float stress = smoothstep(0., .17, uBlastAge - delay);
    if (stress > 0.) {
      vec3 warp = vec3(grain, noise(material * 9.), noise(material * 6. + 7.)) - .5;
      float boundary =
          plateFault(material * 2.87 + warp * .34 + .055 * (noise(material * 43.) - .5));
      float molten = smoothstep(.13, .77, uBlastAge - delay * 1.55);
      float width = .035 + .066 * molten;
      float aa = clamp(uPixelSize * 1.6 / radial, .014, .14);
      float split = 1. - smoothstep(width * .3, width + aa, boundary);
      float roots =
          1. - smoothstep(.005, .029 + .03 * molten, abs(noise(material * 8. + grain) - .50));
      float veins = max(split, roots * (.35 + .45 * molten));
      float pools = smoothstep(.47, .82, grain + loading * .34);
      heat = max(heat, stress * (.055 + .92 * veins + molten * (.26 + .38 * pools)));
      crust += vec3(.86, .19, .021) * stress * (.39 * exp(-boundary * 7.) + .48 * veins);
    }
  }
  vec3 melt =
      mix(vec3(1., .25, .032), vec3(1., .94, .62), smoothstep(.66, 1., heat + .16 * (grain - .5)));
  float coverage = smoothstep(0., max(.0001, 2. * uPixelSize / bound), disc / a);
  float alpha = coverage + surface.a * (1. - coverage);
  surface = vec4(
      (mix(crust, melt, min(1., heat)) * coverage + surface.rgb * surface.a * (1. - coverage)) /
          max(.0001, alpha),
      alpha);
  surfaceZ = z;
}
`;

  const contactPlumeShader = `

// A hot weld on BOTH visible surfaces. The two implicit distances vanish
// together only at the intersection, even when the camera is end-on.
void contactEmission(vec2 q, float depth, inout vec4 surface) {
  if (uContactPulse.y <= 0. || depth < -4. || uImpactorShape.z <= 0.)
    return;
  vec3 axis = toView(surfaceWorld(uBlastPoint)), tangent = toView(surfaceWorld(uBlastTangent));
  vec3 point = vec3(q, depth);
  float axial = dot(point, axis), host = 1. - uImpactShape.w;
  vec3 side = point - axial * axis, relative = side - uImpactorShape.y * tangent;
  float a = length(vec2(axial / host, length(side) * sqrt(host))) - 1.;
  float b = length(vec2((axial - uImpactorShape.x) / uImpactorShape.z,
                        length(relative) / uImpactorShape.w)) -
            1.;
  float d = (abs(a) + abs(b) * min(uImpactorShape.z, uImpactorShape.w)) / max(.025, uBlastScale);
  if (d > .82)
    return;
  float grain = noise(uViewToWorld * point * 51.);
  float core = exp(-d * 12.);
  float edge = exp(-d * 4.) * (.68 + .74 * grain);
  surface.rgb += uContactPulse.y * (1. - smoothstep(.47, .82, d)) *
                 (vec3(1.42, .54, .081) * edge + vec3(1., 1.1, .95) * core);
}
// Material squeezed sideways out of the contact, before the larger plume
// rises. Sample this in the existing depth-clipped volume pass. Its folds
// move with the expanding sheet and cool from the tips toward the root.
vec4 contactJet(vec3 p, float scale, float lengthScale, vec2 tilt, float stepSize) {
  vec2 v = vec2(p.x - uContactRim.y, p.z + 1. - uContactRim.x);
  vec2 plane = vec2(dot(v, vec2(tilt.x, -tilt.y)), p.y);
  float height = dot(v, tilt.yx) / scale;
  float radius = length(plane), s = (radius - uContactRim.z) / scale;
  if (s < -.12 || s > lengthScale * 1.65 || height < -.38 || height > 1.2)
    return vec4(0.);
  vec2 bearing = plane / max(.0001, radius);
  float age = uContactPulse.x, bias = uObliquity * bearing.x;
  float flight = max(0., s) / lengthScale;
  float lobe = noise(vec3(bearing * 3.5, age * .22));
  float channel = noise(vec3(bearing * 14.5 + 1.65 * lobe, flight * 1.85 - age * .48));
  float reach = .19 + .78 * lobe + .52 * channel + .37 * bias;
  if (flight > reach + .16)
    return vec4(0.);
  float fold = .02 + .28 * lobe + .30 * channel + .14 * bias;
  float arc = s * (fold - .27) + .15 * s * s;
  float width = .058 + .095 * max(0., s) + .016 * age;
  float across = abs(height - arc);
  if (across > width * 3.6)
    return vec4(0.);
  float thread = noise(vec3(37. * bearing + 1.6 * channel, flight * 4.4 - age * .55 + height * 5.));
  float plume =
      noise(vec3(bearing * (5. + flight * 6.) + channel * 1.6, flight * 7. - age + height * 3.));
  float breakup = .41 * channel + .31 * thread + .28 * plume;
  float ribbon = exp(-abs(height - arc + width * 1.42 * (plume - .5)) / width * 1.8);
  float mist = exp(-across / width * .95) * (.11 + .43 * plume);
  float spray = smoothstep(.23 + .36 * flight, .63 + .23 * flight, breakup);
  float density = (mist + ribbon * (.70 + 3. * spray)) * (.10 + spray);
  density *= smoothstep(-.12, .035, s) * (1. - smoothstep(reach - .31, reach + .09, flight));
  float heat = clamp(.91 - flight * .82 + 1.27 * (breakup - .5) + .22 * ribbon - .25 * age, 0., 1.);
  vec3 color = mix(vec3(.71, .30, .13), vec3(1., .43, .062), smoothstep(.02, .51, heat));
  color = mix(color, vec3(1.30, 1.14, .80), smoothstep(.44, .95, heat));
  color = mix(color, vec3(.89, .93, 1.), uAtmosphericImpact * .73);
  float alpha = 1. - exp(-density * uContactPulse.y * stepSize / scale * 7.6);
  return vec4(color * alpha, alpha);
}

// Planet-scale ejecta, independent of the local meteor plume. Emission only:
// vapor rolls in a sheared fan and a corrugated crown, with no lighting/shadows.
vec4 giantEjectaVolume(vec2 q, float surfaceZ) {
  if (uGiantVapor < .5 || uGiantImpact < .5 || uBlastPower <= 0. || uBlastAge <= 0. ||
      uBlastAge >= 14.)
    return vec4(0.);
  float age = uBlastAge, scale = clamp(uBlastScale, .06, .8);
  float rock = 1. - step(.5, uAtmosphericImpact);
  float bend = rock * uObliquity * smoothstep(.16, 3.2, age);
  float transfer = clamp(uGiantVapor - 1., 0., 1.) * smoothstep(1.3, 5.5, age);
  // Smaller projectiles start with a narrower fan and need more residual vapor.
  transfer *= smoothstep(.15, .45, scale);
  scale *= 1. - .38 * transfer;
  vec3 normal = surfaceWorld(normalize(uBlastPoint));
  vec3 tangent = surfaceWorld(normalize(uBlastTangent));
  tangent = normalize(tangent - normal * dot(normal, tangent));
  vec3 across = cross(normal, tangent);
  float opening = smoothstep(0., 1.8, age);
  float impulse = smoothstep(.15, 1.5, uBlastPower);
  float reach =
      scale * (.22 + 2.38 * sqrt(age + .02) * mix(.48, 1., opening)) * mix(.68, 1., impulse);
  float width = scale * (.16 + 1.19 * sqrt(age + .02) * mix(.62, 1., opening));
  vec3 centreWorld = normal * (1. + reach * .38) + tangent * reach * .35 * uObliquity;
  vec3 centre = toView(centreWorld);
  float bound = reach * .85 + width * 1.2;
  bool jetting = uContactPulse.y > 0. && uImpactorShape.z > 0.;
  float spread = .01 + 1.12 * (1. - exp(-3.2 * uContactPulse.x)) + .26 * uContactPulse.x;
  vec2 tilt = vec2(cos(uContactRim.w), sin(uContactRim.w));
  vec2 delta = q - centre.xy;
  float discriminant = bound * bound - dot(delta, delta);
  if (discriminant <= 0. && !jetting)
    return vec4(0.);
  float dz = sqrt(max(0., discriminant)), front = centre.z + dz, back = centre.z - dz;
  // Intersect with the plume's height range before ray marching. Bound
  // empty space on either side of the fan, especially at grazing angles.
  if (abs(toView(normal).z) > .01) {
    vec3 axis = toView(normal);
    float origin = dot(q, axis.xy) - 1.;
    float nearZ = (-origin - width * (.15 + 1.4 * bend)) / axis.z,
          farZ = (width * 2.65 - origin) / axis.z;
    front = min(front, max(nearZ, farZ));
    back = max(back, min(nearZ, farZ));
  }
  // Keep the ray interval tight. A long empty interval during the first
  // few frames would undersample the thin, fast-moving sheet.
  float vaporFront = front, vaporBack = back;
  if (jetting) {
    vec3 origin = toView(normal * uContactRim.x + tangent * uContactRim.y);
    vec2 offset = q - origin.xy;
    float extent = uContactRim.z + scale * (.12 + spread * 1.68);
    float range = extent * extent - dot(offset, offset);
    jetting = range > 0.;
    if (jetting) {
      float halfDepth = sqrt(range);
      if (front <= back) {
        front = origin.z + halfDepth;
        back = origin.z - halfDepth;
      } else {
        front = max(front, origin.z + halfDepth);
        back = min(back, origin.z - halfDepth);
      }
    }
  }
  back = max(back, surfaceZ);
  if (front <= back)
    return vec4(0.);
  float samples = mix(jetting ? 30. : 18., 48., uVolumeQuality),
        stepSize = (front - back) / samples;
  vec3 pixel = fract(gl_FragCoord.xyx * vec3(.1031, .1030, .0973));
  pixel += dot(pixel, pixel.yzx + 33.33);
  float phase = fract((pixel.x + pixel.y) * pixel.z);
  vec4 sum = vec4(0.);
  for (int j = 0; j < 48; j++) {
    if (float(j) >= samples || sum.a > .97)
      break;
    // Fixed subpixel phase breaks up coherent sampling bands on thin sheets.
    float z = front - (float(j) + .17 + .66 * phase) * stepSize;
    vec3 world = uViewToWorld * vec3(q, z), offset = world - normal;
    vec3 p = vec3(dot(offset, tangent), dot(offset, across), dot(offset, normal));
    if (jetting) {
      vec4 jet = contactJet(p, scale, spread, tilt, stepSize);
      sum += (1. - sum.a) * jet;
    }
    if (z > vaporFront || z < vaporBack || length(world) < .995)
      continue;
    // Fast downrange debris wraps around the limb. Use a curved section
    // in the collision plane, leaving the base anchored to the surface.
    float arc = atan(p.x, max(.001, 1. + p.z));
    float above = length(vec2(p.x, p.z + 1.)) - 1.;
    float curve = bend * smoothstep(-.08, .74, arc);
    p.xz = mix(p.xz, vec2(arc * (1. + .44 * above), above), curve);
    float height = p.z / width;
    if (height < -.23 || height > 2.65)
      continue;
    // Anchor the throat at contact. Only the rising layers drift downrange.
    float lift = smoothstep(0., 1.2, height);
    vec2 centered = p.xy - vec2(reach * uObliquity * (.50 * lift + .22 * max(0., height)), 0.);
    if (dot(centered, centered) > width * width * 12.)
      continue;
    vec3 flow = vec3(centered / width, height) - vec3(age * .08 * uObliquity, 0., age * .15);
    // Advect the noise around the rising toroidal head. The inner lip
    // overturns faster than the outer haze, winding the vapor into billows.
    vec2 fan = centered / width;
    float span = length(fan);
    vec2 outward = fan / max(.001, span);
    float fold = outward.x * outward.y + .23 * sin(5. * outward.y + age * .31);
    vec2 core = vec2(span - .89 - .23 * fold, height - .83 - .28 * fold);
    float turn = opening * (2.1 + 2.7 * (1. - exp(-age * .65))) * exp(-dot(core, core) * 3.7);
    float cs = cos(turn), sn = sin(turn);
    vec2 rolled = mat2(cs, sn, -sn, cs) * core;
    flow += vec3(outward * (rolled.x - core.x), rolled.y - core.y);
    vec3 curl = vec3(noise(flow * 2.1), noise(flow * 2.1 + 14.7), noise(flow * 2.1 + 35.2)) - .5;
    float coarse = noise(flow * 3.1 + curl * 1.5), fine = noise(flow * 10.3 + curl * 2.4);
    float wisps = noise(flow * 23. + curl * 4. + vec3(fine * 2.));
    float texture = coarse * .55 + fine * .30 + wisps * .15;
    // Fast vapor and the denser melt occupy different parts of the expanding fan.
    // In a frontal contact the section is annular. Tangential motion opens it downrange.
    float distanceAlong = clamp(p.x / reach, 0., 1.);
    vec2 section = centered / (width * mix(.57, 1.12, lift) * vec2(.92 + .62 * uObliquity, 1.));
    float radius = length(section);
    vec2 bearing = section / max(.001, radius);
    // Broad sectors travel and disperse together across neighboring filaments.
    float lobes = noise(vec3(bearing * 2.7, age * .06)) - .5;
    float sector = smoothstep(-.33, .34, lobes);
    radius /= 1. + opening * lift * (sector - .5) * .58;
    float death = 1. - smoothstep(mix(4., 7., sector), mix(9., 14., sector), age);
    float crest =
        reach * (.22 + .34 * radius - .20 * radius * radius + .26 * uObliquity * distanceAlong);
    float vaporHeight = (p.z - crest) / width;
    float vaporShape = radius * radius * .92 + vaporHeight * vaporHeight * 3.8;
    float vapor = exp(-vaporShape * 1.8) * smoothstep(.26, .76, texture) * exp(-age * .37);
    float scroll = exp(-abs(rolled.y + .09 * (fine - .5)) * 12. - dot(core, core) * 4.);
    vapor += scroll * opening * (.25 + 1.3 * texture) * exp(-age * .29);
    float throat = exp(-dot(p.xy, p.xy) / (scale * scale * .29) - abs(p.z) / (scale * .88));
    vapor += throat * (.7 + .6 * coarse) * exp(-age * .36);

    // A corrugated, hollow sheet has a dense lip and striations between its folds.
    float lipRadius =
        .27 + .92 * height + .11 * sin(height * 5. + lobes * 8.) + .18 * lobes + .14 * coarse;
    float offsetFromLip = radius - lipRadius + opening * (.26 * (fine - .5) + .085 * (wisps - .5));
    float sheet = exp(-pow(abs(offsetFromLip / (.15 + .045 * height * height)), 2.));
    float crownTop = .53 + .55 * lobes + .41 * uObliquity * distanceAlong + .14 * sector * opening;
    sheet *= smoothstep(-.02, .13, height) * (1. - smoothstep(crownTop, crownTop + .40, height));
    float flutes = noise(vec3(bearing * 9. + curl.xy * .9, height * 2.4 - age * .09));
    float folds =
        (.18 + 1.28 * smoothstep(.28, .78, flutes + .3 * (fine - .5))) * (.30 + .98 * fine);
    // The rim rolls over as the sheet expands. Its cross section winds outward
    // from the lip; neighboring folds shed longer threads on the downrange side.
    vec2 lip = vec2(radius - lipRadius, height - crownTop);
    float rollAngle = atan(lip.y, lip.x + .00001);
    float rollRadius = .17 + .08 * lobes + .055 * sin(rollAngle - age * .65 + lobes * 5.);
    float rolledLip = exp(-pow(abs((length(lip) - rollRadius) / (.066 + .03 * fine)), 2.));
    float stretch = clamp((height - crownTop) / (.44 + .36 * uObliquity * distanceAlong), 0., 1.);
    float threads = exp(-pow(abs((offsetFromLip + .12 * stretch) / (.12 - .055 * stretch)), 2.));
    threads *= smoothstep(.48, .78, flutes + .22 * (fine - .5)) * smoothstep(-.10, .10, lip.y) *
               (1. - smoothstep(.4, 1., stretch));
    float rim = (rolledLip * (.35 + .85 * flutes) + threads) * smoothstep(.08, .65, age);
    float lace = smoothstep(.19, .68, texture + .23 * (flutes - .5));
    float melt = (sheet * folds + rim) * (.14 + 1.48 * lace) * exp(-age * mix(.32, .18, sector));
    // Strands of liquid rock stretch above the lip, then break into
    // knots. Bearing follows the fan so each jet stays on its own fold.
    float braid = flutes + .27 * (fine - .5) + .14 * (wisps - .5);
    float peak = crownTop + .28 + .87 * smoothstep(.34, .83, flutes);
    float spine = radius - .31 - .84 * height - .28 * lobes - .12 * curl.x;
    float spray = exp(-abs(spine) * 10.) * smoothstep(.47, .81, braid);
    spray *= smoothstep(.1, .52, height) * (1. - smoothstep(peak - .25, peak, height));
    spray *= opening * exp(-age * .25) * (.5 + 1.3 * wisps);
    melt += spray * 2.2;
    // The high-entropy jet cools from the outside in. A lower curtain of
    // liquid rock lags behind the advancing vapor and falls into the wake.
    vec2 jetAxis =
        vec2(.12 + .44 * height + .37 * bend * height * height, .18 * (coarse - .5) * height);
    vec2 jetSection = p.xy / width - jetAxis;
    float gap = length(jetSection * vec2(.70, 1.)) - .13 - .20 * height;
    float jet = exp(-abs(gap + .18 * (fine - .5)) * 8.) * smoothstep(.18, .71, texture);
    jet *= smoothstep(-.08, .22, height) * (1. - smoothstep(.78, 1.65, height));
    jet *= uObliquity * exp(-.29 * age) * (.26 + 1.65 * flutes);
    float stream = exp(-abs(height - .18 - .38 * distanceAlong +
                            .32 * distanceAlong * distanceAlong + .16 * (texture - .5)) *
                       10.);
    stream *= smoothstep(.04, .39, distanceAlong) *
              exp(-abs(p.y / width) * 3.5 - abs(p.x / reach - .54) * 3.);
    stream *= rock * bend * (.36 + fine + wisps) * exp(-age * .18);
    melt += jet * 1.8 + stream * 2.5;
    float density = (vapor * 1.55 + melt * 1.9) * death * (1. - exp(-age * 15.));
    // Thin gaps between dense folds expose only the slabs behind those gaps.
    float gaps = smoothstep(.32, .70, flutes) * smoothstep(.28, .75, radius);
    density *= 1. - .74 * gaps * opening * (1. - smoothstep(6., 10., age)) * step(.5, uSlabCount);
    density *= 1. - .82 * transfer;
    density *= smoothstep(-.17, .04, height);
    density *= 1. - smoothstep(bound * .72, bound, length(world - centreWorld));
    density *= 1. - .96 * smoothstep(0., .16, uContactPulse.y) * (1. - smoothstep(.38, .92, age));
    float moltenFraction = melt / max(.001, melt + vapor * 1.55);
    float heat = (.58 + .85 * lace) * exp(-age * .22) * (.56 + .74 * flutes + .45 * fine) *
                 exp(-max(0., height) * .85);
    heat += spray * .95 + jet * 1.5 + stream * 1.7;
    vec3 condensate = mix(vec3(.46, .37, .34), vec3(.96, .82, .66), texture);
    vec3 molten = mix(vec3(.58, .21, .11), vec3(1., .42, .085), smoothstep(.09, .48, heat));
    molten = mix(molten, vec3(1., .94, .73), smoothstep(.38, .88, heat));
    molten = mix(molten, vec3(1., .81, .45), clamp(rim * flutes * exp(-age * .27), 0., .85));
    condensate =
        mix(condensate, vec3(1., .68, .36), exp(-age * .58) * smoothstep(.28, .74, texture));
    vec3 color = mix(condensate, molten, moltenFraction * (uBlastMaterial == 2. ? .25 : 1.));
    color += vec3(1., .54, .14) * exp(-age * .51) * (throat * 1.9 + scroll * .7 + spray + jet);
    color = mix(color, vec3(.84, .90, 1.) * (.75 + .56 * texture), uAtmosphericImpact * .54);
    color = mix(color, vec3(.68, .91, 1.), uProjectileMix.x * (1. - moltenFraction) * .84);
    float alpha = 1. - exp(-density * stepSize / max(.01, scale) * 2.3 * min(1.4, uBlastPower));
    sum.rgb += (1. - sum.a) * color * alpha;
    sum.a += (1. - sum.a) * alpha;
  }
  return sum;
}
`;

  const stellarSurfaceShader = `

// Emissive stellar material, independent of the baked surface maps.
// Hash the three lattice coordinates separately. Collapsing them onto one
// linear index repeats the same granules along short diagonals of the globe.
vec3 plasmaHash(vec3 cell) {
  vec3 h = fract(cell * vec3(.1031, .1030, .0973));
  h += dot(h, h.yxz + 33.33);
  return fract((h.xxy + h.yzz) * h.zyx);
}
vec4 plasmaPermute(vec4 v) {
  v = mod(v, 289.);
  return mod((v * 34. + 1.) * v, 289.);
}
float plasmaNoise(vec3 p) {
  vec3 c = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  vec4 plane =
      plasmaPermute(plasmaPermute(c.x + vec4(0., 1., 0., 1.)) + c.y + vec4(0., 0., 1., 1.));
  vec4 a = plasmaPermute(plane + c.z), b = plasmaPermute(plane + c.z + 1.);
  vec4 v = mix(fract(a * .02439), fract(b * .02439), f.z);
  return mix(mix(v.x, v.y, f.x), mix(v.z, v.w, f.x), f.y);
}
// Nearest granule and distance to the surrounding intergranular lanes.
float granulation(vec3 p) {
  vec3 cell = floor(p), f = fract(p);
  float first = 1., second = 1.;
  for (int i = 0; i < 8; i++) {
    vec3 offset = mod(floor(float(i) * vec3(1., .5, .25)), 2.);
    vec3 delta = f - offset - .62 * (plasmaHash(cell + offset) - .5);
    float d = dot(delta, delta);
    second = min(second, max(d, first));
    first = min(first, d);
  }
  return smoothstep(.005, .38, second - first) * .64 + .36 * (1. - smoothstep(.04, .69, first));
}
// Cool dwarfs, extended envelopes and hot photospheres blend continuously.
// These are visual weights, independent of the simulated spin and irradiance.
uniform vec3 uStellar;
// A bundle of rising magnetic loops opens into a departing front. Distances
// are in stellar radii. Stagger the cycles so the regions peak in turn.
float plasmaEjection(float lateral, float height, float cycle, float turbulence,
                     float strands, float pixel) {
  if (cycle > .48 || abs(lateral) > .44) return 0.;
  float rise = smoothstep(0., .32, cycle);
  float release = smoothstep(.19, .48, cycle);
  float intensity = smoothstep(0., .085, cycle) * (1. - smoothstep(.26, .48, cycle));
  float width = .075 + .082 * rise + .094 * release;
  float x = (lateral - height * (.42 + .18 * turbulence)) / width;
  float y = (height - .24 * release) / (.085 + .184 * rise);
  float shell = length(vec2(x, y)) + .16 * turbulence;
  float distanceToFront = abs(shell - 1.);
  float braid = sin(45. * shell + strands * 3. - cycle * 26. + x * 2.);
  float contrast = 1. - smoothstep(.002, .012, pixel);
  float ropes = .48 + contrast * (.36 * braid + .16 * sin(79. * shell - cycle * 38.));
  float front = exp(-distanceToFront * 12.) + ropes * exp(-distanceToFront * 3.8);
  float wake = exp(-abs(x) * 2.4) * (1. - smoothstep(.55, 1.2, y)) * release;
  return intensity * (front + wake) * (.46 + 1.24 * strands);
}

vec4 stellarSurface(vec2 q) {
  float dwarf = uStellar.x, giant = uStellar.y, blue = uStellar.z;
  float seed = mod(uSurfaceSeed, 73.);
  float phase = seed * 2.39996;
  float activityScale = .58 + .83 * fract(seed * .618034);
  float r = length(q), time = uWeatherTime * (1. + .31 * dwarf - .56 * giant),
        pixel = max(.0001, uPixelSize);
  float warmth = smoothstep(-.12, .28, uTint.r - uTint.b);
  vec3 tint = mix(uTint, vec3(1., .33, .16), dwarf * .63);
  tint = mix(tint, vec3(.59, .79, 1.), blue * .64);
  vec3 ember = tint * mix(vec3(.52, .68, 1.), vec3(1., .47, .19), warmth);
  vec3 hot = mix(tint, vec3(1.), .64 - .21 * dwarf);
  vec3 point = bodyNormal(uViewToWorld * vec3(q / max(1., r), sqrt(max(0., 1. - r * r))));
  vec3 origin = point + vec3(seed * .13, seed * .07, -seed * .19);
  // The orbital overview only resolves large convection cells. Skip the
  // cellular search and fine coronal loops on a star a few pixels across.
  if (pixel > .036) {
    float coarse = plasmaNoise(origin * (6. - 3.6 * giant) + time * .016);
    if (r > 1.) {
      float h = r - 1.;
      return vec4(tint, (.46 + .32 * coarse) * exp(-h * (14. - 4. * dwarf)) *
                            (1. - smoothstep(.24, .38, h)));
    }
    return vec4(mix(tint, hot, .08 + .5 * coarse), smoothstep(-pixel, pixel, 1. - r));
  }
  if (r > 1.) {
    float h = r - 1.;
    if (h >= .58)
      return vec4(0.);
    float field = plasmaNoise(origin * (9. - 5. * giant) + time * .024);
    vec3 foot = origin + (.018 * field + .19 * h) * sin(point.zxy * 9. + time * .07);
    float rays = plasmaNoise(foot * 63. + time * .09);
    float strands = plasmaNoise(foot * 174. - time * .18 + vec3(h * 24., h * 9., 0.));
    float corona = (.14 + .72 * field * field) * exp(-h * (13. - 6. * rays));
    corona += (.34 + .72 * rays + .41 * strands) * exp(-h * 43.);
    corona += .62 * smoothstep(.51, .82, strands) * exp(-h * 20.);
    // A broad turbulent fringe on giants, fine radial wind on hot stars.
    corona += giant * 1.6 * field * exp(-h * (9. + 8. * rays));
    corona += blue * (.3 + 1.5 * pow(rays, 3.)) * exp(-h * 7.);
    // Fold nested loops back into the limb. The field is sampled in
    // rotating body coordinates so the prominences follow camera motion.
    float arc = 0., ejecta = 0.;
    for (int i = 0; i < 3; i++) {
      float k = float(i);
      float angle = 2.1 * k + .2 + phase;
      vec3 axis = normalize(vec3(cos(angle), sin(angle), .43 - k * .28 + .33 * sin(phase + k)));
      float along = dot(point, axis);
      float slope = length(cross(point, axis));
      float span = (.106 + .042 * k) * max(.4, slope) * (1. + .4 * giant - .22 * dwarf);
      float latitude = along + .19 * sin(k * 2.4 + phase + time * .027);
      float dx = (latitude - .27 * h) / span;
      float cycle = fract(time / 24. + k / 3. + .13 + seed * .127);
      // Select one side of the magnetic belt instead of mirroring the eruption.
      float side = dot(point, vec3(-sin(angle), cos(angle), .28));
      ejecta += smoothstep(-.32, .38, side) * smoothstep(.26, .69, slope) *
                plasmaEjection(latitude, h, cycle, field - .5, strands, pixel);
      float dy = h / ((.15 + .062 * sin(k * 4. + .8 + phase + time * .057)) *
                      (1. + .44 * dwarf - .37 * giant));
      float shell = length(vec2(dx, dy));
      float curl = .057 * (rays - .5) + .17 * (field - .5);
      float dist = abs(shell - 1. + curl);
      float filament = .5 + .5 * sin(58. * (shell + curl) + strands * 2.4 - time * .49);
      float veil = exp(-dist * 5.) * (.19 + .74 * filament * filament);
      float spine = exp(-dist * 25.);
      float glow =
          (.23 + .77 * smoothstep(.32, .83, field + .16 * rays)) * smoothstep(.26, .69, slope);
      arc += (veil + spine * .54) * glow * (.30 + .8 * strands);
    }
    arc *= (1. - smoothstep(.009, .057, pixel)) * activityScale *
           (1. + 1.7 * dwarf - .78 * blue - .55 * giant);
    ejecta *= (1. + .48 * dwarf - .42 * giant) * (1. - smoothstep(.013, .036, pixel));
    // The front rises by .24 radii on top of a .269-radius loop.
    // Fade the quiet corona separately so the front can finish its rise.
    float emission = 1.65 * arc + 2.6 * ejecta;
    corona *= 1. - smoothstep(.265, .38, h);
    float alpha = (1. - exp(-corona - emission)) * (1. - smoothstep(.51, .58, h));
    vec3 plasma = mix(ember, tint, smoothstep(0., 1.1, corona + emission));
    return vec4(mix(plasma, hot, smoothstep(.7, 3.4, corona + emission)), alpha);
  }
  float footprint = pixel / max(.13, sqrt(1. - r * r));
  float resolved = 1. - smoothstep(.005, .026, footprint);
  float fine = 1. - smoothstep(.002, .009, footprint);
  float large = plasmaNoise(origin * (7. - 4.6 * giant) +
                            .43 * sin(point.zxy * (10. - 6. * giant) + time * .062));
  float faculae = plasmaNoise(origin * 17. + large * 1.6);
  float field = plasmaNoise(origin * 32. + vec3(large, faculae, 1.) + time * .036);
  float activity = smoothstep(.56, .84, .43 * large + .57 * faculae + .13 * (activityScale - 1.)) *
                   (1. - smoothstep(.38, .79, abs(point.z)));
  float boil = .5, grain = .5;
  if (resolved > 0.) {
    vec3 flow = origin * ((91. - 65. * giant + 26. * dwarf) * (.55 + .45 * activityScale)) +
                vec3(field, faculae, large) * 1.84;
    flow += .32 * sin(point.yzx * 25. + time * .24);
    grain = plasmaNoise(flow.yzx * 1.91 + time * .11);
    if (footprint < .002)
      grain += .52 * (1. - smoothstep(.0005, .002, footprint)) *
               (plasmaNoise(flow.zxy * 6.2 - time * .21) - .5);
    boil = granulation(flow + .35 * (grain - .5));
  }
  float cells = mix(.5, boil, resolved);
  float heat = .51 + .32 * (large - .5) + .34 * (field - .5) + .37 * (cells - .5) +
               .52 * fine * (grain - .5);
  heat += activity * (.15 + field * .22);
  if (giant > .01) {
    // Superposed convection scales break up the huge cells at their borders.
    vec3 plume = origin * mix(10., 3.2, giant) + .56 * vec3(large, faculae, field * .38);
    float convection = granulation(plume + .16 * sin(point.zxy * 6. + time * .09));
    heat += giant * (.55 * (convection - .48) + .38 * (large - .5) + .17 * (faculae - .5));
  }
  if (blue > .01) {
    float stream = plasmaNoise(origin * vec3(7., 7., 40.) + 1.2 * large + time * .03);
    heat = mix(heat, .54 + .14 * (stream - .5) + .22 * (field - .5) + .12 * (grain - .5), blue);
  }
  // Follow the contours of the magnetic regions across the photosphere.
  float ribbon = abs(faculae - .63 + .09 * sin(large * 16. + time * .29 + field));
  float ribbonFlux = exp(-ribbon * 42.) * smoothstep(.46, .81, large) * resolved;
  heat += ribbonFlux * (.22 + .23 * field);
  // Compress highlights as the disk fills the frame, retaining convective detail.
  float exposure = smoothstep(1., 3.6, uZoom);
  heat = heat * (1. - .14 * exposure) - .055 * warmth;
  vec3 color = mix(ember, tint, smoothstep(.03, .56, heat));
  color = mix(color, hot, smoothstep(.43, .92, heat));
  float spots = plasmaNoise(origin * (49. - 16. * activityScale) + field * .87 +
                            vec3(.14 * grain, .22 * cells, 0.));
  float core = activity * smoothstep(.57, .95, spots) * (1. - smoothstep(.014, .034, footprint));
  if (dwarf > .01) {
    // Extended magnetic regions, with knots of emission along broken rims.
    float patch = plasmaNoise(origin * (5. + activityScale) + .38 * faculae + .18 * field);
    float flux = .75 * patch + .25 * faculae + .085 * (grain - .5);
    float zone = smoothstep(.54, .84, flux);
    float plage = 4. * zone * (1. - zone) * smoothstep(.34, .83, field);
    color += vec3(1., .63, .36) * plage * dwarf * .61;
    core = max(core, zone * dwarf * (.42 + .37 * spots));
  }
  core *= 1. - .88 * blue;
  color = mix(color, ember * .68, smoothstep(.14, .60, core));
  color = mix(color, tint * vec3(.29, .18, .15), smoothstep(.45, .78, core));
  color += hot * (.29 * exp(-max(0., 1. - r) * 72.) + .064 * activity);
  return vec4(clamp(color, 0., 1.), smoothstep(-pixel, pixel, 1. - r));
}
`;

  const smallBodiesShader = `

// Distances in body space. The two lobes share a smooth neck, so rotating
// the camera reveals a continuous solid rather than a warped flat outline.
float nucleusDistance(vec3 p, vec3 traits) {
  vec3 q = p + .046 * sin(p.yzx * 5. + traits * 6.) + .019 * sin(p.zxy * 11. + traits.zxy * 7.);
  float d;
  if (uSurfaceStyle > .5) {
    float a = (length((q + vec3(.33, .04, .065)) / vec3(.62, .52, .55)) - 1.) * .52;
    float b = (length((q - vec3(.51, .02, .21)) / vec3(.44, .38, .39)) - 1.) * .38;
    float neck = max(.17 - abs(a - b), 0.);
    d = min(a, b) - neck * neck / .68;
  } else {
    vec3 axes = vec3(.94, .58 + .21 * traits.y, .49 + .29 * traits.z);
    if (uType == 18.)
      axes += vec3(0., .07, .09);
    q.yz *= 1. + .15 * sin(q.x * 4. + traits.x * 6.);
    d = (length(q / axes) - 1.) * min(axes.y, axes.z);
  }
  return d + .052 * (plasmaNoise(p * 6. + traits * 12.) - .5);
}
vec4 smallBody(vec2 q) {
  float pixel = uPixelSize;
#ifndef ORBITA_OVERVIEW
  if (uDetail < .5)
#endif
    return vec4(uTint, 1. - smoothstep(.90 - pixel, .90 + pixel, length(q)));
#ifndef ORBITA_OVERVIEW
  if (dot(q, q) > 1.24)
    return vec4(0.);
  vec3 traits = fract(uSurfaceSeed * vec3(.7548777, .5698403, .438579));
  vec3 ray = bodyNormal(uViewToWorld[2]);
  vec3 origin = bodyNormal(uViewToWorld * vec3(q, 0.));
  float z = sqrt(max(0., 1.24 - dot(q, q))), best = 2., depth = z;
  // A grazing ray can pass over a near ridge before reaching the far lobe.
  // Keep it moving and refine the first crossing to avoid gaps at the rim.
  float previous = 1., stepSize = 0.;
  for (int i = 0; i < 64; i++) {
    float d = nucleusDistance(origin + ray * z, traits);
    if (d < best) {
      best = d;
      depth = z;
    }
    if (d <= 0.) {
      depth = z + stepSize * (-d) / (previous - d);
      break;
    }
    if (z < -1.12)
      break;
    previous = d;
    stepSize = max(.012, .78 * d);
    z -= stepSize;
  }
  if (best > pixel)
    return vec4(0.);
  vec3 p = origin + ray * depth;
  vec3 stone = p + traits * 5.;
  float rock = fbm(stone * 5.), grain = fbm(stone * 42.);
  float strata = length(p + vec3(.34, .04, .09)) + .12 * rock + .024 * grain;
  float terraces = smoothstep(.32, .68, .5 + .5 * sin(strata * 96.));
  float seam = abs(noise(stone * 10. + rock) - .5);
  float pores = smoothstep(.68, .91, noise(stone * 32. + grain));
  float dust = smoothstep(.25, .66, rock + .28 * (grain - .5));
  vec3 basalt = mix(vec3(.31, .29, .28), uTint, .23);
  vec3 gravel = mix(vec3(.78, .69, .58), uTint, .32);
  vec3 color = mix(basalt, gravel, .68 * dust + .22 * grain + .1 * terraces);
  color +=
      .22 * (grain - .5) + .08 * (noise(stone * 119.) - .5) * (1. - smoothstep(.004, .011, pixel));
  color = mix(color, basalt, pores * .86);
  if (uType == 17.) {
    float frost = smoothstep(.52, .74, rock + .27 * (grain - .5));
    float vein = 1. - smoothstep(.003, .033, seam);
    color = mix(color, vec3(.83, .94, .99), frost * (.58 + .4 * vein));
    color += vec3(.10, .15, .18) * vein * dust;
  }
  return vec4(color, 1. - smoothstep(.05 * pixel, pixel, best));
#endif
}
`;

  const grazingShader = `
uniform float uGrazing;
vec3 grazingEmission(vec3 point) {
  float along = atan(dot(point, uBlastTangent), dot(point, uBlastPoint));
  float across = asin(clamp(dot(point, cross(uBlastPoint, uBlastTangent)), -1., 1.));
  float span = clamp(uBlastScale, .04, .8), age = max(0., uBlastAge);
  float progress = along / span, arrival = 1.8 * max(0., progress);
  float hot = smoothstep(-.25, .18, age - arrival) * exp(-max(0., age - arrival) * .31);
  float width = span * (.065 + .12 * (1. - smoothstep(.0, 1.1, progress)));
  float edge = abs(across) / width, texture = noise(point * 27.) + .38 * noise(point * 79.);
  float footprint = (1. - smoothstep(.15, 1.25, edge + .5 - texture)) *
                    smoothstep(-.46, -.02, progress) * (1. - smoothstep(.68, 1.4, progress));
  // Ribbons of melt run along the scrape. Their bright cores cool first,
  // leaving a broader copper-colored trace on each departing surface.
  float shear = across / width + .34 * sin(progress * 7. + texture * 2.4);
  float seam = exp(-pow((abs(shear) - .48) / .19, 2.));
  float resolved = smoothstep(1., 5., width / max(.00001, uPixelSize));
  float core = seam * resolved * exp(-max(0., age - arrival) * .7);
  vec3 melt =
      mix(vec3(.76, .15, .025), vec3(1., .78, .40), clamp(.42 * hot * texture + core, 0., 1.));
  return melt * footprint * hot * uGrazing;
}
void addGrazingEmission(vec2 q, inout vec4 surface) {
  if (uGrazing > 0. && dot(q, q) < 1.) {
    vec3 point = bodyNormal(uViewToWorld * vec3(q, sqrt(1. - dot(q, q))));
    surface.rgb += grazingEmission(point);
  }
}
`;

  const compositeShader = `
uniform float uRingCount;
float giantRingDensity(float r, float pixelWidth) {
  // Each annulus stays inside its own cell, including the two narrow
  // ringlets on either side of the wide gaps. Keep those ringlets visible
  // even at intermediate zoom, then integrate unresolved bands into haze.
  float spacing = 4.4 / uRingCount, t = (r - 1.4) / spacing;
  if (t < 0. || t >= uRingCount)
    return 0.;
  float index = floor(t), group = mod(index, 8.), pixel = pixelWidth / spacing;
  float width = mix(.45, .71, hash(index + 7.));
  float center = .5;
  if (group > 5.5) {
    width = group > 6.5 ? .32 : .39;
    center = group > 6.5 ? .64 : .36;
  }
  float feather = clamp(pixel * .66, .007, .18);
  float d = abs(fract(t) - center);
  float band = 1. - smoothstep(width * .5 - feather, width * .5 + feather, d);
  float density = mix(.53, .94, hash(index + 30.)) * (group > 6.5 ? .80 : 1.);
  float detail = 1. + .075 * sin(r * 420.) * exp(-pixelWidth * pixelWidth * 18000.);
  return mix(band * density * detail, .35, smoothstep(.25, .94, pixel));
}

vec4 composeSurface(vec2 q, vec4 surface) {
  // Titan's thin upper haze is outside the solid limb. Integrate it across
  // each pixel at a distance and let it vanish with the atmosphere.
  if (uType == 14. && uAir > 0. && surface.a < 1.) {
    float h = length(q) - 1.;
    float width = max(.014, uPixelSize * .64);
    float layer = .19 * exp(-pow(abs(h - .036) / width, 2.)) * .014 / width;
    layer += .23 * exp(-abs(h - .016) * 38.);
    layer *= uAir * (1. - surface.a) * (1. - smoothstep(.074, .11, h));
    float total = surface.a + layer;
    surface =
        vec4((surface.rgb * surface.a + layer * vec3(.39, .69, 1.)) / max(total, .0001), total);
  }
  addGrazingEmission(q, surface);
  // Negative count means that a stellar front dispersed the native rings.
  if (uRingCount >= 0. && (uType == 4.0 || uType == 7.0 || uRingCount > 0.)) {
    vec3 pole = rotateX(vec3(0., 0., 1.), uTilt),
         normal = vec3(dot(pole, uViewToWorld[0]), dot(pole, uViewToWorld[1]),
                       dot(pole, uViewToWorld[2]));
    if (abs(normal.z) > .002) {
      float z = -(normal.x * q.x + normal.y * q.y) / normal.z;
      vec3 point = vec3(q, z);
      float r = length(point);
      vec2 radialGradient =
          vec2(q.x - z * normal.x / normal.z, q.y - z * normal.y / normal.z) / max(.001, r);
      float pixelWidth = uPixelSize * max(1., length(radialGradient));
      vec3 ring;
      float density;
      if (uRingCount > 0.) {
        density = giantRingDensity(r, pixelWidth);
        float zone = floor((r - 1.4) * uRingCount / 4.4), t = hash(zone + 9.);
        ring = mix(vec3(.52, .76, .88), vec3(.96, .79, .55), t);
        ring = mix(ring, vec3(.95, .93, .87), .30 + .18 * sin(r * 6.));
      } else if (uType == 4.) {
        vec4 material = saturnRings(r, pixelWidth);
        density = material.a;
        ring = material.rgb;
      } else {
        ring = vec3(.81, .83, .84);
        float outer = (r - 1.75) / max(.016, pixelWidth * .5);
        density = exp(-outer * outer) * .40 * min(1., .032 / max(.032, pixelWidth));
        // Faint ringlets and the bright narrow rim of the outer band. Integrate
        // their opacity over the projected area even when seen nearly edge-on.
        vec3 width = vec3(.009, .007, .011);
        vec3 span = max(width, vec3(pixelWidth * .53));
        vec3 dr = (r - vec3(1.42, 1.51, 1.63)) / span;
        density += dot(vec3(.27, .21, .38), exp(-dr * dr) * width / span);
        vec3 thread = max(vec3(.004, .005, .006), vec3(pixelWidth * .58));
        vec3 distance = (r - vec3(1.553, 1.687, 1.765)) / thread;
        density += dot(vec3(.00073, .0012, .0024), exp(-distance * distance) / thread);
      }
      density *= smoothstep(.002, .025, abs(normal.z));
      if (density > .001) {
        float sphereZ = dot(q, q) < 1.0 ? sqrt(1.0 - dot(q, q)) : -999.0;
        if (z > sphereZ || dot(q, q) >= 1.0) {
          float a = density * .90;
          float total = a + surface.a * (1.0 - a);
          surface =
              vec4((ring * a + surface.rgb * surface.a * (1.0 - a)) / max(.001, total), total);
        }
      }
    }
  }
  return surface;
}
`;

  const volumeShader = `
vec4 composeImpact(vec2 q, vec4 surface) {
  float surfaceEdge;
  float sphereZ = relaxedSurface(q, surfaceEdge).w;
  mergingWorld(q, surface, sphereZ);
  contactEmission(q, sphereZ, surface);
  if (uSlabCount > .5)
    giantSlabs(q, surface, sphereZ);
  vec4 plume = uGiantImpact > .5 ? giantEjectaVolume(q, sphereZ) : impactVolume(q, sphereZ);
  float alpha = plume.a + surface.a * (1. - plume.a);
  vec3 color = (plume.rgb + surface.rgb * surface.a * (1. - plume.a)) / max(.0001, alpha);
  return vec4(color, alpha);
}
`;

  const view = `
void main() {
  vec2 q = vPosition * uExtent / max(1.0, uZoom) + uViewOffset;
`;

  // A geometria dos cometas usa o mesmo ruído do Sol. Nenhum dos dois
  // precisa compilar a geografia ou a atmosfera dos planetas.
  const bodies = stellarSurfaceShader + smallBodiesShader;
  const overviewFragment =
    sharedShader +
    bodies +
    grazingShader +
    view +
    `  vec4 surface = uType == 9. ? stellarSurface(q) : smallBody(q);
  addGrazingEmission(q, surface);
  gl_FragColor = surface;
}
`;

  function surfaceShader(terrain) {
    return (
      sharedShader +
      aftermathShader +
      terrain +
      surfaceFinishShader +
      exposedMaterialShader +
      grazingShader +
      compositeShader
    );
  }
  const drawPlanet = view + '  gl_FragColor = composeSurface(q, planet(q));\n}\n';
  const explorationFragment = surfaceShader(terrainShader) + drawPlanet;
  const mappedExplorationFragment = surfaceShader(createTerrainShader(true)) + drawPlanet;

  // A fusão e os volumes usam a superfície do mesmo quadro na resolução nativa.
  // A profundidade vem da mesma interseção analítica nos dois programas.
  const impacts = impactPlumeShader + mergingSurfacesShader + contactPlumeShader + volumeShader;
  const impactFragment =
    sharedShader +
    impacts +
    `
uniform highp sampler2D uScene;
uniform float uSceneSize;
` +
    view +
    `  vec4 surface = texture2D(uScene, gl_FragCoord.xy / uSceneSize);
  gl_FragColor = composeImpact(q, surface);
}
`;

  // O renderizador EGL das ferramentas e dos testes usa um único programa.
  const fragment =
    surfaceShader(terrainShader) +
    bodies +
    impacts +
    view +
    `  vec4 surface = uType == 9. ? stellarSurface(q) : uType >= 17. ? smallBody(q) : planet(q);
  gl_FragColor = composeImpact(q, composeSurface(q, surface));
}
`;

  // Os perfis rochosos também incluem os quatro mapas usados por luas
  // genéricas e exoplanetas. A Terra e as atmosferas têm caminhos próprios.
  const mappedWorlds = Object.keys(profiles).filter((name) =>
    [2, 5, 11, 12, 13, 15, 16].includes(profiles[name].type),
  );

  function hasTerrainMaps(renderer) {
    return mappedWorlds.every((name) => renderer.surfaceTextures.get(name)?.ready);
  }

  const uniformNames = [
    'uScene',
    'uSceneSize',
    'uDeposit[0]',
    'uWeathering[0]',
    'uWaterPhase',
    'uReturnPlane',
    'uActiveSite',
    'uStellar',
    'uProjectileMix',
    'uCrustMap',
    'uCrustCount',
    'uCrustAxis[0]',
    'uCrustCross[0]',
    'uContactRim',
    'uContactPulse',
    'uContactClimate',
    'uImpactorClimate',
    'uSlabCount',
    'uEjectaSlabs[0]',
    'uImpactorShape',
    'uImpactorMaterial',
    'uImpactorTint',
    'uImpactorMap',
    'uEjectaGravity',
    'uGrazing',
    'uAirFronts[0]',
    'uAirChanges[0]',
    'uImpactShape',
    'uTide',
    'uTideStress',
    'uFractureSites[0]',
    'uFractureHeat[0]',
    'uRingCount',
    'uWeatherTime',
    'uSurface',
    'uSurfaceReady',
    'uPixelSize',
    'uSurfaceSeed',
    'uSurfaceStyle',
    'uBiosphere',
    'uCities',
    'uDust',
    'uCivilDamage',
    'uExtent',
    'uAir',
    'uVolumeQuality',
    'uZoom',
    'uViewOffset',
    'uType',
    'uRotation',
    'uTilt',
    'uHasSun',
    'uDetail',
    'uEarthReady',
    'uLabWater',
    'uLabIce',
    'uLabSteam',
    'uLabHeat',
    'uMelt',
    'uResurfaced',
    'uLunarTemp',
    'uFragmentHeat',
    'uCraterSites[0]',
    'uCraterHeat[0]',
    'uGiantVapor',
    'uObliquity',
    'uCraterDrift[0]',
    'uBlastTangent',
    'uBlastPoint',
    'uGiantImpact',
    'uBlastAge',
    'uBlastPower',
    'uBlastScale',
    'uBlastMaterial',
    'uAtmosphericImpact',
    'uLight',
    'uTint',
    'uViewToWorld',
    'uEarth',
    'uEarthClouds',
    'uEarthCloudsReady',
  ];

  function linkGlobeProgram(gl, source) {
    const program = gl.createProgram();
    const shaders = [];
    try {
      for (const [type, text] of [
        [gl.VERTEX_SHADER, vertex],
        [gl.FRAGMENT_SHADER, source],
      ]) {
        const shader = gl.createShader(type);
        shaders.push(shader);
        gl.shaderSource(shader, text);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
      }
      gl.bindAttribLocation(program, 0, 'aPosition');
      gl.linkProgram(program);
      return { program, shaders };
    } catch (error) {
      gl.deleteProgram(program);
      throw error;
    } finally {
      // O programa mantém as referências aos shaders até sua exclusão.
      for (const shader of shaders) gl.deleteShader(shader);
    }
  }

  class GlobeLinkError extends Error {}

  function finishGlobeProgram(gl, { program, shaders }) {
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = [
        gl.getProgramInfoLog(program),
        ...shaders.map((shader) => gl.getShaderInfoLog(shader)),
      ]
        .filter(Boolean)
        .join('\n');
      gl.deleteProgram(program);
      throw new GlobeLinkError(log || 'Falha ao preparar o programa dos planetas.');
    }
    const uniforms = Object.fromEntries(
      uniformNames.map((key) => [key, gl.getUniformLocation(program, key)]),
    );
    return { program, uniforms };
  }

  function useGlobeProgram(renderer, selected) {
    if (renderer.program !== selected.program) {
      renderer.gl.useProgram(selected.program);
      renderer.program = selected.program;
      renderer.uniforms = selected.uniforms;
    }
    return selected.uniforms;
  }

  // A consulta de LINK_STATUS pode bloquear até o driver terminar e levar o
  // Chrome a reiniciar a GPU. A extensão oferece uma consulta sem essa espera.
  async function waitForGPU(isCurrent, pending) {
    const deadline = performance.now() + 20000;
    while (isCurrent() && pending()) {
      if (performance.now() >= deadline)
        throw new Error('O WebGL não concluiu a preparação. Tente entrar novamente.');
      await new Promise((resolve) => setTimeout(resolve, 12));
    }
  }

  async function waitForDraw(gl, isCurrent) {
    if (!isCurrent()) return;
    const fence = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) {
      // O WebGL 1 só permite confirmar o primeiro desenho lendo um pixel.
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      return;
    }
    gl.flush();
    try {
      await waitForGPU(isCurrent, () => {
        const status = gl.clientWaitSync(fence, 0, 0);
        if (status === gl.WAIT_FAILED && isCurrent())
          throw new Error('O WebGL não confirmou o primeiro desenho.');
        return status === gl.TIMEOUT_EXPIRED;
      });
    } finally {
      if (isCurrent()) gl.deleteSync(fence);
    }
  }

  function drawWarmupPixel(renderer, selected) {
    const { gl } = renderer;
    const uniforms = useGlobeProgram(renderer, selected);
    const surface = renderer.surfaceTextures.get('Lua');
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, surface?.ready ? surface.texture : renderer.texture);
    gl.uniform1i(uniforms.uSurface, 1);
    gl.uniform1i(uniforms.uEarthClouds, 4);
    gl.activeTexture(gl.TEXTURE0);
    gl.viewport(0, 0, 1, 1);
    if (selected === renderer.impactProgram) bindImpactSurface(renderer);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  // Inicialização síncrona para consumidores diretos do renderizador. O jogo
  // entra sempre por warmGlobePrograms, também ao restaurar o contexto.
  function initializePrograms(renderer) {
    const { gl } = renderer;
    const create = (source) => finishGlobeProgram(gl, linkGlobeProgram(gl, source));
    renderer.overviewProgram = create(overviewFragment);
    renderer.explorationProgram = create(explorationFragment);
    renderer.impactProgram = create(impactFragment);
    useGlobeProgram(renderer, renderer.overviewProgram);
  }

  async function warmGlobePrograms(renderer, onStage = undefined) {
    const { gl, surfaceTextures, contextLosses } = renderer;
    // O navegador pode reutilizar gl na restauração, mas os mapas são novos.
    const isCurrent = () =>
      renderer.surfaceTextures === surfaceTextures &&
      renderer.contextLosses === contextLosses &&
      !renderer.contextLost &&
      !gl.isContextLost?.();
    const extension = gl.getExtension('KHR_parallel_shader_compile');
    async function compile(source) {
      if (!isCurrent()) return;
      const pending = linkGlobeProgram(gl, source);
      if (extension) {
        try {
          await waitForGPU(
            isCurrent,
            () => !gl.getProgramParameter(pending.program, extension.COMPLETION_STATUS_KHR),
          );
        } catch (error) {
          if (isCurrent()) gl.deleteProgram(pending.program);
          throw error;
        }
      }
      if (isCurrent()) return finishGlobeProgram(gl, pending);
    }
    // Só recorra à forma alternativa se o driver recusar a vinculação.
    // Uma perda de contexto ou um tempo esgotado interrompe toda a tentativa.
    async function prepare(source, fallback = '#define ORBITA_COMPATIBLE_NOISE\n' + source) {
      try {
        return await compile(source);
      } catch (error) {
        if (!(error instanceof GlobeLinkError) || !isCurrent()) throw error;
        return compile(fallback);
      }
    }
    for (const name of mappedWorlds) surfaceMap(renderer, { name }, false, false);
    onStage?.('overview');
    const overview = await prepare(overviewFragment);
    if (!isCurrent()) return;
    renderer.overviewProgram = overview;
    drawWarmupPixel(renderer, overview);
    await waitForDraw(gl, isCurrent);
    if (!isCurrent()) return;

    onStage?.('exploration');
    const surface = hasTerrainMaps(renderer)
      ? await prepare(mappedExplorationFragment, explorationFragment)
      : await prepare(explorationFragment);
    if (!isCurrent()) return;
    renderer.explorationProgram = surface;
    drawWarmupPixel(renderer, surface);
    await waitForDraw(gl, isCurrent);
    if (!isCurrent()) return;

    onStage?.('impact');
    const impact = await prepare(impactFragment);
    if (!isCurrent()) return;
    renderer.impactProgram = impact;
    beginImpactSurface(renderer, 1);
    drawWarmupPixel(renderer, surface);
    if (!isCurrent()) return;
    drawWarmupPixel(renderer, impact);
    await waitForDraw(gl, isCurrent);
    if (isCurrent()) {
      useGlobeProgram(renderer, overview);
      renderer.available = true;
    }
  }

  function initializeGL(renderer, preparing = false) {
    renderer.graphicsDeferred = false;
    renderer.available = false;
    renderer.earthReady = false;
    renderer.earthCloudsReady = false;
    renderer.error = null;
    renderer.surfaceTextures = new Map();
    renderer.materialRevision = (renderer.materialRevision || 0) + 1;
    try {
      if (typeof WebGLRenderingContext === 'undefined') return;
      const attributes = {
        alpha: true,
        premultipliedAlpha: false,
        preserveDrawingBuffer: true,
        antialias: false,
        depth: false,
        stencil: false,
      };
      const gl =
        renderer.canvas.getContext('webgl2', attributes) ||
        renderer.canvas.getContext('webgl', attributes);
      if (!gl) return;
      renderer.gl = gl;
      renderer.crustTexture = null;
      renderer.uploadedCrust = null;
      renderer.program = null;
      renderer.explorationProgram = null;
      renderer.impactProgram = null;
      renderer.impactTarget = null;
      renderer.overviewProgram = null;
      if (!preparing) initializePrograms(renderer);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW,
      );
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0);
      renderer.texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, renderer.texture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array([10, 50, 110, 0]),
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const texture = renderer.texture;
      const image = new Image();
      image.onload = () => {
        if (renderer.texture !== texture || gl.isContextLost?.()) return;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        renderer.earthReady = true;
        try {
          const width = image.naturalWidth || image.width;
          const height = image.naturalHeight || image.height;
          if (width && height) {
            const map = document.createElement('canvas');
            map.width = width;
            map.height = height;
            const context = map.getContext('2d', { willReadFrequently: true });
            context.drawImage(image, 0, 0);
            renderer.earthPixels = {
              width,
              height,
              data: context.getImageData(0, 0, width, height).data,
            };
          }
        } catch {}
      };
      image.src = getPlanetAssets()?.earth || '';
      gl.activeTexture(gl.TEXTURE4);
      const cloudTexture = (renderer.cloudTexture = gl.createTexture());
      gl.bindTexture(gl.TEXTURE_2D, cloudTexture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array([0, 0, 0, 255]),
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      renderer.cloudMap = { key: 'earthClouds', texture: cloudTexture, ready: false };
      loadMap(renderer, renderer.cloudMap, getPlanetAssets()?.earthClouds);
      renderer.available = !preparing;
      return true;
    } catch (error) {
      renderer.error = error.message;
      renderer.available = false;
    } finally {
      if (!renderer.available && !preparing) renderer.loadEarthPixels();
    }
  }
  // Só troque o nível pequeno quando o mapa completo tiver sido decodificado.
  // A referência do mapa também identifica a geração do contexto WebGL.
  function loadMap(renderer, map, url, detail = false) {
    if (!url || typeof Image === 'undefined') return;
    const image = new Image();
    const release = () => {
      if (detail && url.startsWith('blob:')) URL.revokeObjectURL(url);
    };
    image.onerror = release;
    image.onload = () => {
      release();
      const gl = renderer.gl;
      const clouds = map === renderer.cloudMap;
      if (
        (!clouds && renderer.surfaceTextures.get(map.key) !== map) ||
        gl.isContextLost?.() ||
        map.detailed
      )
        return;
      gl.activeTexture(clouds ? gl.TEXTURE4 : gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, map.texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.activeTexture(gl.TEXTURE0);
      map.ready = true;
      map.detailed = detail;
      if (clouds) renderer.earthCloudsReady = true;
      renderer.materialRevision++;
    };
    image.src = url;
  }

  function requestDetail(renderer, map) {
    if (!map || map.requested || !getPlanetAssets()?.detailFiles) return;
    map.requested = true;
    loadTextureDetail(map.key).then((url) => loadMap(renderer, map, url, true));
  }

  function surfaceMap(renderer, body, forContact, detailed) {
    const surfaces = getPlanetAssets()?.surfaces || {};
    const name = surfaceAliases[body.name] || body.name;
    const variants = ['Lua', 'Mercúrio', 'Callisto', 'Ganymede'];
    const p = profile(body);
    // Dense haze must still respond to atmosphere removal in the live shader.
    if (!renderer.gl || (!forContact && [3, 4, 6, 7, 8, 14].includes(p.type))) return null;
    const generic =
      !profiles[name] &&
      body.exoplanet_class !== 'gas' &&
      (body.kind === 'moon' || body.kind === 'planet');
    const key = surfaces[name]
      ? name
      : generic
        ? variants[Math.floor(p.seed * 16) % variants.length]
        : name;
    const url = name === 'Terra' ? getPlanetAssets()?.earth : surfaces[key];
    if (!url || typeof Image === 'undefined') return null;
    let map = renderer.surfaceTextures.get(key);
    if (!map) {
      map = { key, texture: renderer.gl.createTexture(), ready: false };
      renderer.surfaceTextures.set(key, map);
      loadMap(renderer, map, url);
    }
    if (forContact || detailed) requestDetail(renderer, map);
    return map;
  }

  /** @import { Vector3 } from '../../types/simulation' */

  /**
   * Array.map preserva as três coordenadas, mas o tipo padrão perde o tamanho da tupla.
   * @param {Vector3} vector
   * @param {(component:number, axis:number)=>number} transform
   * @returns {Vector3}
   */
  function mapVector(vector, transform) {
    return /** @type {Vector3} */ (vector.map(transform));
  }

  /** @param {readonly number[]} a
   * @param {readonly number[]} b */
  const dot = (a, b) => a.reduce((sum, component, axis) => sum + component * b[axis], 0);
  /** @param {Vector3} a
   * @param {Vector3} b
   * @returns {Vector3} */
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];

  /** @import {Vector3} from '../../types/simulation' */
  /** @typedef {{position: Vector3, velocity: Vector3, solarDistance?: {a:number,e:number}}} OrbitStep */
  /**
   * @typedef {object} ConicOrbit
   * @property {Vector3} position UA
   * @property {number} gravitationalParameter UA³/dia²
   * @property {number} inverseSemiMajorAxis 1/UA
   * @property {number} eccentricity
   * @property {Vector3} periapsisAxis
   * @property {Vector3} transverseAxis
   */

  /** @param {ConicOrbit} orbit
   * @param {number} days */
  function advanceEllipse(
    {
      position,
      gravitationalParameter,
      inverseSemiMajorAxis,
      eccentricity,
      periapsisAxis,
      transverseAxis,
    },
    days,
  ) {
    const semiMajorAxis = 1 / inverseSemiMajorAxis;
    const minorAxisRatio = Math.sqrt(1 - eccentricity * eccentricity);
    const meanMotion = Math.sqrt(
      gravitationalParameter / (semiMajorAxis * semiMajorAxis * semiMajorAxis),
    );
    const initialAnomaly = Math.atan2(
      dot(position, transverseAxis) / (semiMajorAxis * minorAxisRatio),
      dot(position, periapsisAxis) / semiMajorAxis + eccentricity,
    );
    const meanAnomaly =
      (((initialAnomaly - eccentricity * Math.sin(initialAnomaly) + meanMotion * days) %
        (2 * Math.PI)) +
        2 * Math.PI) %
      (2 * Math.PI);
    let eccentricAnomaly = eccentricity < 0.8 ? meanAnomaly : Math.PI;

    // Solve Kepler’s equation with Newton iterations.
    for (let iteration = 0; iteration < 40; iteration++) {
      const step =
        (eccentricAnomaly - eccentricity * Math.sin(eccentricAnomaly) - meanAnomaly) /
        (1 - eccentricity * Math.cos(eccentricAnomaly));
      eccentricAnomaly -= step;
      if (Math.abs(step) < 1e-13) break;
    }
    const anomalyRate = meanMotion / (1 - eccentricity * Math.cos(eccentricAnomaly));
    const x = semiMajorAxis * (Math.cos(eccentricAnomaly) - eccentricity);
    const y = semiMajorAxis * minorAxisRatio * Math.sin(eccentricAnomaly);
    const vx = -semiMajorAxis * Math.sin(eccentricAnomaly) * anomalyRate;
    const vy = semiMajorAxis * minorAxisRatio * Math.cos(eccentricAnomaly) * anomalyRate;
    return { x, y, vx, vy };
  }

  /** @param {ConicOrbit} orbit
   * @param {number} days */
  function advanceHyperbola(
    { position, gravitationalParameter, inverseSemiMajorAxis, eccentricity, transverseAxis },
    days,
  ) {
    const semiMajorAxis = -1 / inverseSemiMajorAxis;
    const minorAxisRatio = Math.sqrt(eccentricity * eccentricity - 1);
    const meanMotion = Math.sqrt(
      gravitationalParameter / (semiMajorAxis * semiMajorAxis * semiMajorAxis),
    );
    const initialAnomaly = Math.asinh(
      dot(position, transverseAxis) / (semiMajorAxis * minorAxisRatio),
    );
    const meanAnomaly = eccentricity * Math.sinh(initialAnomaly) - initialAnomaly + meanMotion * days;
    let hyperbolicAnomaly = Math.asinh(meanAnomaly / eccentricity);

    // Solve Kepler’s equation with Newton iterations.
    for (let iteration = 0; iteration < 50; iteration++) {
      const step =
        (eccentricity * Math.sinh(hyperbolicAnomaly) - hyperbolicAnomaly - meanAnomaly) /
        (eccentricity * Math.cosh(hyperbolicAnomaly) - 1);
      hyperbolicAnomaly -= Math.max(-1, Math.min(1, step));
      if (Math.abs(step) < 1e-13) break;
    }
    const anomalyRate = meanMotion / (eccentricity * Math.cosh(hyperbolicAnomaly) - 1);
    const x = semiMajorAxis * (eccentricity - Math.cosh(hyperbolicAnomaly));
    const y = semiMajorAxis * minorAxisRatio * Math.sinh(hyperbolicAnomaly);
    const vx = -semiMajorAxis * Math.sinh(hyperbolicAnomaly) * anomalyRate;
    const vy = semiMajorAxis * minorAxisRatio * Math.cosh(hyperbolicAnomaly) * anomalyRate;
    return { x, y, vx, vy };
  }

  /** @param {Vector3} position
   * @param {Vector3} velocity
   * @param {number} gravitationalParameter */
  function instantaneousOrbit(position, velocity, gravitationalParameter) {
    const distance = Math.hypot(...position);
    const speedSquared = dot(velocity, velocity);
    const angularMomentum = cross(position, velocity);
    const angularMomentumMagnitude = Math.hypot(...angularMomentum);
    if (gravitationalParameter <= 0 || distance < 1e-12 || angularMomentumMagnitude < 1e-14)
      return null;
    const eccentricityVector = mapVector(
      cross(velocity, angularMomentum),
      (component, axis) => component / gravitationalParameter - position[axis] / distance,
    );
    const eccentricity = Math.hypot(...eccentricityVector);
    const inverseSemiMajorAxis = 2 / distance - speedSquared / gravitationalParameter;
    if (Math.abs(inverseSemiMajorAxis) < 1e-12 || Math.abs(eccentricity - 1) < 1e-9) return null;
    // The first axis points to periapsis. Circular orbits use the current radius.
    const periapsisAxis =
      eccentricity > 1e-9
        ? mapVector(eccentricityVector, (component) => component / eccentricity)
        : mapVector(position, (component) => component / distance);
    const normal = mapVector(angularMomentum, (component) => component / angularMomentumMagnitude);
    const transverseAxis = cross(normal, periapsisAxis);

    return {
      position,
      gravitationalParameter,
      inverseSemiMajorAxis,
      eccentricity,
      periapsisAxis,
      transverseAxis,
    };
  }

  // Perto da parábola, calcular a anomalia por sqrt(|1-e²|) perde precisão.
  // Resolver o tempo de voo em variável universal χ, inclusive em energia zero.
  // Os termos de Stumpff já incluem os fatores χ² e χ³, respectivamente.
  /** @param {number} chi @param {number} inverseAxis */
  function universalTerms(chi, inverseAxis) {
    const z = inverseAxis * chi ** 2;
    if (Math.abs(z) < 0.001)
      return {
        second: chi ** 2 * (1 / 2 - z / 24 + z ** 2 / 720 - z ** 3 / 40320),
        third: chi ** 3 * (1 / 6 - z / 120 + z ** 2 / 5040 - z ** 3 / 362880),
      };
    const angle = Math.sqrt(Math.abs(z));
    const cosine = z > 0 ? Math.cos(angle) : Math.cosh(angle);
    const sine = z > 0 ? Math.sin(angle) : Math.sinh(angle);
    return {
      second: (1 - cosine) / inverseAxis,
      third: (chi * (1 - sine / angle)) / inverseAxis,
    };
  }

  /** @param {Vector3} position
   * @param {Vector3} velocity
   * @param {number} mu
   * @param {number} days
   * @returns {OrbitStep} */
  function nearParabolicDrift(position, velocity, mu, days) {
    const initialRadius = Math.hypot(...position);
    const rootMu = Math.sqrt(mu);
    const radial = dot(position, velocity) / rootMu;
    const inverseAxis = 2 / initialRadius - dot(velocity, velocity) / mu;
    const shape = 1 - inverseAxis * initialRadius;
    const period = inverseAxis > 0 ? (2 * Math.PI) / (rootMu * inverseAxis ** 1.5) : Infinity;
    const elapsed = days % period;
    const target = rootMu * elapsed;
    /** @param {number} chi */
    function equation(chi) {
      const { second, third } = universalTerms(chi, inverseAxis);
      const residual = initialRadius * chi + radial * second + shape * third - target;
      // A derivada é o raio orbital. Manter a raiz cercada evita que uma
      // iteração de Newton junto ao periastro ultrapasse a outra extremidade.
      const radius = initialRadius + radial * (chi - inverseAxis * third) + shape * second;
      return { residual, radius };
    }
    const sign = elapsed < 0 ? -1 : 1;
    let high = Math.min(Math.abs(target) / initialRadius, Math.cbrt(6 * Math.abs(target)));
    for (let i = 0; i < 64 && sign * equation(sign * high).residual < 0; i++) high *= 2;
    let low = 0;
    let estimate = high * 0.5;
    for (let i = 0; i < 60; i++) {
      const { residual, radius } = equation(sign * estimate);
      if (Math.abs(residual) <= Math.abs(target) * 2e-15) break;
      if (sign * residual > 0) high = estimate;
      else low = estimate;
      const next = estimate - (sign * residual) / radius;
      estimate = next > low && next < high ? next : (low + high) / 2;
    }
    const chi = sign * estimate;
    const { second, third } = universalTerms(chi, inverseAxis);
    const f = 1 - second / initialRadius;
    const g = elapsed - third / rootMu;
    const nextPosition = mapVector(position, (x, k) => f * x + g * velocity[k]);
    const radius = Math.hypot(...nextPosition);
    const fdot = (rootMu * (inverseAxis * third - chi)) / (initialRadius * radius);
    const gdot = 1 - second / radius;
    return {
      position: nextPosition,
      velocity: mapVector(velocity, (v, k) => fdot * position[k] + gdot * v),
    };
  }

  // Long jumps, debris and close black hole pairs use two-body motion.
  /** @param {Vector3} position Posição relativa em UA.
   * @param {Vector3} velocity Velocidade relativa em UA por dia.
   * @param {number} gravitationalParameter Parâmetro gravitacional em UA³ por dia².
   * @param {number} days
   * @returns {OrbitStep} */
  function driftConic(position, velocity, gravitationalParameter, days) {
    /** @returns {OrbitStep} */
    const linearMotion = () => ({
      position: mapVector(position, (component, axis) => component + velocity[axis] * days),
      velocity: [...velocity],
    });
    const orbit = instantaneousOrbit(position, velocity, gravitationalParameter);
    if (!orbit) {
      if (
        gravitationalParameter <= 0 ||
        Math.hypot(...position) < 1e-12 ||
        Math.hypot(...cross(position, velocity)) < 1e-14
      )
        return linearMotion();
      const result = nearParabolicDrift(position, velocity, gravitationalParameter, days);
      if (![...result.position, ...result.velocity].every(Number.isFinite))
        throw new Error('Não foi possível calcular a passagem quase parabólica.');
      return result;
    }
    const { inverseSemiMajorAxis, eccentricity, periapsisAxis, transverseAxis } = orbit;
    let orbitalState;
    if (inverseSemiMajorAxis > 0 && eccentricity < 1) {
      orbitalState = advanceEllipse(orbit, days);
    } else if (inverseSemiMajorAxis < 0 && eccentricity > 1) {
      orbitalState = advanceHyperbola(orbit, days);
    } else return linearMotion();

    // Project the in-plane solution back into the original 3D frame.
    const { x, y, vx, vy } = orbitalState;
    /** @type {OrbitStep} */
    const result = {
      position: mapVector(
        periapsisAxis,
        (component, axis) => x * component + y * transverseAxis[axis],
      ),
      velocity: mapVector(
        periapsisAxis,
        (component, axis) => vx * component + vy * transverseAxis[axis],
      ),
    };
    if (![...result.position, ...result.velocity].every(Number.isFinite))
      throw new Error('Não foi possível calcular este salto orbital.');
    if (inverseSemiMajorAxis > 0 && eccentricity < 1)
      result.solarDistance = { a: 1 / inverseSemiMajorAxis, e: eccentricity };
    return result;
  }

  function surfaceFlood(body, metrics) {
    const area = 4 * Math.PI * (body.radius * 1000) ** 2;
    const baseline = Math.min(1, (body.environment?.base_water_liters || 0) / 1000 / (area * 3800));
    return Math.max(0, Math.min(1, (metrics.coverage - baseline) / Math.max(1e-9, 1 - baseline)));
  }
  function surfaceClimate(body) {
    const metrics = getLab()?.analyse(body, { time: 0, bodies: [] });
    const water = metrics?.supported && !metrics.pending ? surfaceFlood(body, metrics) : 0;
    return [water, metrics?.ice_coverage || 0, civilizationAppearance(body, metrics).vegetation];
  }
  function civilizationAppearance(body, metrics) {
    const environment = body.environment;
    const civilization = environment?.civilization;
    if (!civilization)
      return { vegetation: body.name === 'Terra' ? 1 : 0, cities: 0, dust: 0, damage: 0 };
    const m = metrics ?? getLab()?.analyse(body, { time: 0, bodies: [] });
    const wet =
      m && !m.pending
        ? Math.min(1, m.liquid_liters / Math.max(1, 4 * Math.PI * (body.radius * 1000) ** 2 * 10000))
        : 0;
    const temperature = Math.exp(
      -((Math.max(0, Math.abs((environment.temperature_k || 288) - 288) - 10) / 55) ** 2),
    );
    const population = Math.min(1, Math.sqrt(Math.max(0, civilization.population) / 1.6e10));
    const technology = Math.max(0, Math.min(1, (civilization.technology - 1) / 4));
    const artificial = environment.model === 'giant' ? civilization.habitats : 1;
    return {
      vegetation: Math.min(1, civilization.biosphere * wet * temperature),
      cities: population * technology * (1 - civilization.infrastructure_damage) * artificial,
      dust: (environment.impact_dust || 0) * (1 - Math.exp(-environment.dry_pressure_bar / 0.05)),
      damage: civilization.infrastructure_damage || 0,
    };
  }
  function blendView(from, to, seconds) {
    if (!from) return { ...to, center: [...to.center], moving: false };
    const amount = 1 - Math.exp(-Math.max(0, Math.min(0.25, seconds)) / 0.24);
    const angle = Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw));
    const view = {
      yaw: from.yaw + angle * amount,
      pitch: from.pitch + (to.pitch - from.pitch) * amount,
      zoom: Math.exp(Math.log(from.zoom) + (Math.log(to.zoom) - Math.log(from.zoom)) * amount),
      radius: from.radius + (to.radius - from.radius) * amount,
      center: from.center.map((v, k) => v + (to.center[k] - v) * amount),
    };
    const error =
      Math.abs(angle) +
      Math.abs(to.pitch - view.pitch) +
      Math.abs(Math.log(to.zoom / view.zoom)) +
      Math.abs(to.radius - view.radius) / 100 +
      Math.hypot(...view.center.map((v, k) => v - to.center[k]));
    return error < 0.0005
      ? { ...to, center: [...to.center], moving: false }
      : { ...view, moving: true };
  }

  function homeView(body, time = 0) {
    const p = profile(body);
    if (p.ringCount) return { yaw: 0.35, pitch: 1.1, zoom: 1 };
    // Cross the near arc over the globe while keeping the northern jet in view.
    if (p.type === 4) return { yaw: 0.62, pitch: 0.77, zoom: 1 };
    if (p.type === 7) return { yaw: 0.76, pitch: -0.22, zoom: 1 };
    let feature = null;
    if (p.type === 17 || p.type === 18) feature = [Math.PI / 2, 0.16];
    else if (p.type === 3 && p.style === -2) {
      const phase = (p.seed * 0.7548777) % 1;
      feature = [phase * 2 * Math.PI + 0.19, 0.13 + 0.38 * phase];
    } else if (p.type === 3) feature = [-1, -0.18];
    else if (p.type === 5) feature = [0.55, -0.13];
    else if (p.type === 8) feature = [0.9, -0.15];
    else if (p.type === 2 && p.seed === 0) feature = [0.15, 0.12];
    else if (p.type === 13 && p.style === 3) feature = [0.4, -0.75];
    if (!feature) return { yaw: 0.35, pitch: 0.28, zoom: 1 };
    const [lon, lat] = feature;
    const world = surfaceToWorld(
      body,
      [Math.cos(lon) * Math.cos(lat), Math.sin(lon) * Math.cos(lat), Math.sin(lat)],
      time,
    );
    return {
      yaw: Math.atan2(world[0], world[1]),
      pitch: Math.asin(Math.max(-1, Math.min(1, world[2]))),
      zoom: 1,
    };
  }

  function debrisSeed(packet) {
    let seed = 0;
    for (const c of packet.body_id ||
      [packet.batch, packet.fate ?? packet.group, packet.mean ?? packet.born].join('/'))
      seed = (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0;
    return seed % 65521;
  }

  // Continuous ejecta flight in host-radius units and simulation days.
  // The damped correction matches launch position/velocity and converges to the
  // existing Kepler ring; cooling never controls translation.
  function debrisFlight(packet, time, offset = 0) {
    if (packet.launch)
      return getCollisions()
        .diskMotion(packet, time, offset)
        .position.map((x) => x * (packet.radius_scale || 1));
    const age = Math.max(0, time - packet.born);
    const meanMotion = (2 * Math.PI) / packet.period;
    const seed = packet.mean + meanMotion * packet.born;
    const phase = seed + offset;
    const dampingTime = packet.period * 0.12;
    const decay = Math.exp(-age / dampingTime);
    const normal = [
      packet.u[1] * packet.v[2] - packet.u[2] * packet.v[1],
      packet.u[2] * packet.v[0] - packet.u[0] * packet.v[2],
      packet.u[0] * packet.v[1] - packet.u[1] * packet.v[0],
    ];
    const circular = meanMotion * packet.a;
    const escape = circular * Math.sqrt(2 * packet.a);
    const radial = escape * (0.3 + 0.13 * Math.sin(seed * 4.7 + offset * 3));
    const tangent = escape * (0.55 + 0.12 * Math.cos(seed * 2.1 + offset));
    return packet.u.map((u, k) => {
      const v = packet.v[k];
      const z = normal[k];
      const start = u;
      const initial = packet.a * (u * Math.cos(phase) + v * Math.sin(phase));
      const initialVelocity = circular * (-u * Math.sin(phase) + v * Math.cos(phase));
      const bias = packet.obliquity ?? 1;
      const lateral = v * (bias + (1 - bias) * Math.cos(phase)) + z * (1 - bias) * Math.sin(phase);
      const launchVelocity =
        u * radial + lateral * tangent + z * escape * 0.12 * Math.sin(seed * 3.1 + offset * 5);
      const correction = start - initial;
      const orbit =
        packet.a *
        (u *
          Math.cos(
            phase + meanMotion * (packet.orbitTime == null ? age : packet.orbitTime - packet.born),
          ) +
          v *
            Math.sin(
              phase + meanMotion * (packet.orbitTime == null ? age : packet.orbitTime - packet.born),
            ));
      return (
        orbit +
        (correction + (launchVelocity - initialVelocity + correction / dampingTime) * age) * decay
      );
    });
  }

  // Representative droplets from a cooling inner packet. Age fixes which
  // fractions have condensed. The display clock can slow their orbital sweep
  // independently, but the last drop always lands before the packet is consumed.
  function magmaDrop(packet, time, index) {
    if (!packet.lunar || packet.group || !packet.launch) return null;
    const duration = getCollisions().rainDuration(packet);
    const seed = debrisSeed(packet) + index * 67;
    const arrival = 0.55 + 0.43 * randomImpact(seed + 1);
    const span = 0.09 + 0.13 * randomImpact(seed + 2);
    const t = 1 + ((time - packet.born) / duration - arrival) / span;
    if (t <= 0 || t >= 1.12) return null;
    const offset = (randomImpact(seed + 3) - 0.5) * 3.5;
    const normal = cross3(packet.u, packet.v);
    const inclination = (randomImpact(seed + 4) - 0.5) * 0.34;
    const path = (f) => {
      const point = debrisFlight(packet, time, offset + f * (0.32 + 0.36 * f));
      const radius = Math.max(1, Math.hypot(...point));
      const distance = 1 + (radius - 1) * (1 - f * f);
      const direction = unit3(point.map((v, k) => v + normal[k] * inclination * (1 - f)));
      return direction.map((v) => v * distance);
    };
    return {
      position: path(Math.min(t, 1)),
      trail: path(Math.max(0, t - 0.12)),
      heat: ease01(t / 0.22) * (1 - ease01((t - 0.89) / 0.23)),
      flash: ease01((t - 0.955) / 0.055) * (1 - ease01((t - 1.01) / 0.11)),
      size: 0.32 + randomImpact(seed + 5) ** 3,
      progress: t,
    };
  }

  // A deterministic Voronoi partition of the projectile image. Irregular plates
  // meet exactly before separation, avoiding repeated triangular wheel spokes.
  const PROJECTILE_CELLS = Array.from({ length: 12 }, (_, i) => {
    const angle = i * 2.399963 + 0.27;
    const r = Math.sqrt((i + 0.5) / 12) * 0.88;
    return [Math.cos(angle) * r, Math.sin(angle) * r];
  }).map((point, index, seeds) => {
    let polygon = [
      [-1.1, -1.1],
      [1.1, -1.1],
      [1.1, 1.1],
      [-1.1, 1.1],
    ];
    for (const [other, q] of seeds.entries()) {
      if (other === index) continue;
      const normal = [q[0] - point[0], q[1] - point[1]];
      const bound = (q[0] ** 2 + q[1] ** 2 - point[0] ** 2 - point[1] ** 2) / 2;
      const output = [];
      const distance = (p) => p[0] * normal[0] + p[1] * normal[1] - bound;
      for (let i = 0; i < polygon.length; i++) {
        const a = polygon[i];
        const b = polygon[(i + 1) % polygon.length];
        const da = distance(a);
        const db = distance(b);
        if (da <= 0) output.push(a);
        if (da <= 0 !== db <= 0) {
          const t = da / (da - db);
          output.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
      }
      polygon = output;
    }
    return polygon;
  });

  // Presentation-only fragments of the destroyed projectile. Deterministic in
  // seconds, bounded, and tied to the real contact frame; no extra physical mass.
  function giantShard(normal, tangent, ratio, seconds, index, obliquity = 1) {
    const across = unit3(cross3(normal, tangent));
    const seed = randomImpact(index + 400);
    const angle = ((index + 0.5) / 12) * Math.PI * 2;
    const t = Math.max(0, seconds);
    const fade = 1 - ease01((t - 0.3) / 2.2);
    const drift = (0.12 + seed * 0.5) * t;
    const position = normal.map(
      (v, k) =>
        v * (1 + ratio - ratio * t * 0.75) +
        ratio *
          (tangent[k] * (Math.cos(angle) * drift + t * 0.5 * obliquity) +
            across[k] * Math.sin(angle) * drift),
    );
    return {
      position,
      fade,
      spin: (seed - 0.5) * t * 0.7,
      angle,
      seed,
      polygon: PROJECTILE_CELLS[index % 12],
    };
  }

  function debrisAccretion(packet, disk, time) {
    const members = packet.group
      ? disk.filter((p) => p.batch === packet.batch && p.group === packet.group)
      : [packet];
    const progress = packet.group
      ? Math.max(0, Math.min(1, (time - packet.born) / packet.condense))
      : 0;
    const t = Math.max(0, Math.min(1, (progress - 0.15) / 0.85));
    const fraction = t * t * (3 - 2 * t);
    return {
      leader: members[0],
      fraction,
      radius: Math.cbrt(
        members.reduce((sum, p) => sum + (p.chunk_radius || 0.07) ** 3, 0) * fraction,
      ),
    };
  }

  // Hierarchical aggregation: eight seeds gather into four, two, then one.
  // All stages are derived from saved simulation time; no frame-dependent state.
  /** @returns {ReturnType<typeof debrisAccretion> & {mean:number,mergerHeat?:number,mergerWave?:number}} */
  function debrisStructure(packet, disk, time) {
    const base = debrisAccretion(packet, disk, time);
    if (packet.lunar) {
      const cooling = (time - packet.born) / packet.settle;
      const fraction = packet.group ? ease01((cooling - 0.24) / 1.76) : 0;
      return {
        ...base,
        mean: packet.mean,
        fraction,
        radius: (packet.chunk_radius || 0) * Math.cbrt(fraction),
        mergerHeat: 0,
        mergerWave: 0,
      };
    }
    if (!packet.group) return { ...base, radius: 0, mean: packet.mean };
    const members = disk.filter((p) => p.batch === packet.batch && p.group === packet.group);
    const index = members.indexOf(packet);
    const progress = Math.max(0, Math.min(1, (time - packet.born) / packet.condense));
    let volume = (packet.chunk_radius || 0.07) ** 3;
    let mean = packet.mean;
    let mergerHeat = 0;
    let mergerWave = 0;
    const levels = Math.ceil(Math.log2(members.length));
    for (let level = 0; level < levels; level++) {
      const width = 2 ** level;
      const start = 0.3 + (level * 0.7) / Math.max(1, levels);
      const end = 0.3 + ((level + 1) * 0.7) / Math.max(1, levels);
      const block = Math.floor(index / (width * 2)) * width * 2;
      const receiver = members[block];
      const variation = 0.5 + 0.5 * Math.sin(block * 12.7 + packet.group * 4.3);
      const from = start + (end - start) * 0.16 * variation;
      const to = end - (end - start) * 0.08 * (1 - variation);
      const t = Math.max(0, Math.min(1, (progress - from) / (to - from)));
      const merge = ease01(t / 0.72);
      const transfer = ease01((t - 0.65) / 0.35);
      if (index === block || index === block + width) {
        const heat = Math.sin(Math.PI * transfer) * 0.7;
        if (heat > mergerHeat) {
          mergerHeat = heat;
          mergerWave = transfer;
        }
      }
      if (index === block) {
        const incoming = members
          .slice(block + width, block + width * 2)
          .reduce((sum, p) => sum + (p.chunk_radius || 0.07) ** 3, 0);
        volume += incoming * transfer;
      } else if (index >= block + width) {
        const delta = Math.atan2(Math.sin(receiver.mean - mean), Math.cos(receiver.mean - mean));
        mean += delta * merge;
        if (index === block + width) volume *= 1 - transfer;
      }
    }
    return {
      ...base,
      mean,
      mergerHeat,
      mergerWave,
      radius: Math.cbrt(Math.max(0, volume) * base.fraction),
    };
  }

  // Three condensations share the solid volume of each exterior packet. Their
  // along-track separation closes as the surrounding grains settle onto them.
  const condensationShares = [0.55, 0.29, 0.16];
  const condensationAngles = [0, 0.3, -0.44];
  function condensationOffset(index, fraction) {
    const end = index === 1 ? 0.76 : 1;
    return condensationAngles[index] * (1 - ease01((fraction - 0.3) / (end - 0.3)));
  }

  // Dust and solid grains sample the same rotating, inclined feeding arms.
  // Use elapsed time relative to the impact so a late calendar date has no effect.
  function lunarFlow(packet, a, time) {
    const f = a.fraction;
    if (!packet.lunar || !packet.group || f <= 0 || f >= 1) return null;
    const seed = packet.mean + (2 * Math.PI * packet.born) / packet.period;
    const key = debrisSeed(packet);
    const spin = randomImpact(key + 42);
    const spread = randomImpact(key + 14);
    const phase =
      seed +
      spin * 6.28 +
      (((packet.orbitTime ?? time) - packet.born) / packet.period) * (1.8 + spin) +
      f * (4 + spin * 3);
    const feed =
      ease01((f - 0.14 * spin) / (0.15 + 0.24 * spread)) * ease01((1 - f) / (0.22 + 0.24 * spin));
    return {
      center: debrisFlight(packet, time),
      normal: cross3(packet.u, packet.v),
      phase,
      strength: feed * (0.48 + 0.52 * spread),
      pitch: 3.4 + 2.4 * spin,
      inner: a.radius * 0.91,
      span: packet.a * (packet.radius_scale || 1) * (0.29 - 0.17 * f) * (0.55 + 0.56 * spread),
    };
  }
  function lunarSpiral(packet, flow, arm, t, scatter = 0) {
    const { center, normal, phase, inner, span } = flow;
    const theta =
      phase +
      arm * (2.68 + 0.32 * Math.sin(phase * 0.4)) -
      flow.pitch * Math.log1p(2.8 * t) +
      0.22 * Math.sin(8 * t + phase * 0.4) +
      scatter;
    const r = inner + span * t * (1 + 0.09 * Math.sin(3 * theta + phase));
    const u = r * Math.cos(theta);
    const v = r * Math.sin(theta);
    const z =
      r *
      (0.13 * Math.sin(theta + phase * 0.2) + 0.08 * Math.sin(2 * theta + 5 * t) + scatter * 0.28);
    return center.map((x, k) => x + packet.u[k] * u + packet.v[k] * v + normal[k] * z);
  }
  const DEBRIS_GRAINS = 72;
  function debrisGrain(
    packet,
    aggregation,
    time,
    index,
    flow = lunarFlow(packet, aggregation, time),
  ) {
    const age = Math.max(0, time - packet.born);
    const remaining = 1 - aggregation.fraction;
    const seed = packet.mean + (2 * Math.PI * packet.born) / packet.period;
    const random = (n) => {
      const v = Math.sin(index * 127.1 + seed * 311.7 + n * 74.7) * 43758.5453;
      return v - Math.floor(v);
    };
    const spread = random(1) * 2 - 1;
    const delta = Math.atan2(
      Math.sin(aggregation.mean - packet.mean),
      Math.cos(aggregation.mean - packet.mean),
    );
    const collected = { ...packet, mean: packet.mean + delta * aggregation.fraction };
    // Differential spreading of a plume into a broad orbital stream.
    const turns = age / packet.period;
    const shear = -spread * 2.8 * (1 - Math.exp(-turns * 0.7));
    const launchSpread =
      packet.obliquity == null
        ? 0
        : spread * (1.1 - 0.6 * packet.obliquity) * Math.exp(-age / (packet.period * 0.16));
    const knot =
      packet.lunar && packet.group
        ? condensationOffset(index % 3, aggregation.fraction) * aggregation.fraction
        : 0;
    const world = debrisFlight(
      collected,
      time,
      knot + ((index / DEBRIS_GRAINS - 0.5) * 0.8 + launchSpread + shear) * remaining,
    );
    const emerge = ease01(age / (packet.period * 0.12));
    // Late dust follows narrowing, three-dimensional feeding spirals around each seed.
    if (!packet.lunar && aggregation.fraction > 0.05 && packet.group) {
      const nucleus = debrisFlight({ ...packet, mean: aggregation.mean }, time);
      const gather = ease01((aggregation.fraction - 0.05) / 0.95);
      const angle = seed + index * 2.39996 + ((packet.orbitTime ?? time) / packet.period) * 6;
      const reach = packet.a * 0.24 * (1 - gather) * Math.sqrt(random(7));
      for (let k = 0; k < 3; k++)
        world[k] =
          world[k] * (1 - gather) +
          (nucleus[k] + reach * (packet.u[k] * Math.cos(angle) + packet.v[k] * Math.sin(angle))) *
            gather;
    }
    const normal = [
      packet.u[1] * packet.v[2] - packet.u[2] * packet.v[1],
      packet.u[2] * packet.v[0] - packet.u[0] * packet.v[2],
      packet.u[0] * packet.v[1] - packet.u[1] * packet.v[0],
    ];
    const vertical =
      (random(3) * 2 - 1) *
      (0.035 + (packet.lunar ? 0.12 : 0.25) * Math.exp(-age / (packet.period * 2)));
    const radial =
      spread * 0.065 +
      Math.sin(
        (((packet.orbitTime ?? time) - packet.born) / packet.period) * 2 * Math.PI + seed + index,
      ) *
        0.025;
    for (let k = 0; k < 3; k++)
      world[k] += emerge * remaining * (world[k] * radial + normal[k] * vertical);
    let heat = Math.exp(-age / (packet.settle * (0.22 + random(4) * 0.75)));
    if (flow && index % 4 !== 3) {
      // Each stream drains inward. Hide the wrap between landing and re-entry.
      const t = (random(8) + 2 - 1.65 * aggregation.fraction) % 1;
      const point = lunarSpiral(packet, flow, index % 2, t, (random(9) - 0.5) * 0.39);
      const capture = ease01(aggregation.fraction / 0.28);
      for (let k = 0; k < 3; k++) world[k] += (point[k] - world[k]) * capture;
      heat += capture * (1 - heat) * (1 - t) * 0.9;
      return {
        world,
        remaining: remaining * (1 - capture + capture * ease01(t / 0.1) * ease01((1 - t) / 0.1)),
        heat,
        size: 0.18 + 2.3 * random(5) ** 6,
        seed: random(6),
      };
    }
    return { world, remaining, heat, size: 0.18 + 2.3 * random(5) ** 6, seed: random(6) };
  }

  function shockCloudSample(point, source, age, scale, power, air = 1, material = 0) {
    const original = unit3(point);
    const normal = unit3(source);
    const empty = { point: original, compression: 0, clearing: 0, displacement: 0 };
    if (power <= 0 || age < 0 || air < 0.01 || material > 2.5) return empty;
    const cosine = Math.max(-1, Math.min(1, dot3(original, normal)));
    const angle = Math.acos(cosine);
    const front = scale * (1 + 5 * Math.sqrt(age + 0.001));
    const width = Math.max(0.008, scale * 0.8);
    const smooth = (a, b, x) => ease01((x - a) / (b - a));
    const envelope =
      (1 - Math.exp(-age * 4)) *
      Math.exp(-age * 0.12) *
      (1 - smooth(11, 18, age)) *
      Math.min(1, power) *
      air;
    const compression = Math.exp(-(((angle - front) / width) ** 2)) * envelope;
    const wake = (1 - smooth(front - width, front + width, angle)) * envelope;
    const clearing = (1 - smooth(front * 0.55, front + width, angle)) * wake * 0.94;
    const displacement = scale * (2.8 * compression + 1.15 * wake);
    const back = Math.max(0, angle - displacement);
    const tangent = original.map((v, k) => v - normal[k] * cosine);
    const length = Math.hypot(...tangent);
    return {
      point:
        length < 0.00001
          ? original
          : unit3(normal.map((v, k) => v * Math.cos(back) + (tangent[k] / length) * Math.sin(back))),
      compression,
      clearing,
      displacement,
    };
  }

  function impactEnvelope(body, event) {
    const giant =
      (event.ejected_mass_solar || 0) > 0 ||
      (event.impactor_radius_km || 0) / Math.max(1, body.radius) >= 0.08;
    const energy = Math.max(0, event.energy_j || 0);
    const relativeSize = EARTH_RADIUS_KM / Math.max(1, body.radius);
    const power = Math.max(0.15, Math.min(1.5, Math.pow(Math.max(1, energy) / 1e25, 0.12)));
    const crater = (event.crater_km || 0) / (2 * Math.max(1, body.radius));
    const flash = 0.015 * Math.pow(Math.max(1, energy) / 1e25, 0.18) * Math.pow(relativeSize, 0.65);
    const scale = Math.max(0.004, Math.min(0.24, Math.max(crater * 0.85, flash)));
    const duration = Math.min(IMPACT_DURATION, 10000 + 4000 * Math.log10(1 + energy / 1e22));
    const gravity =
      (GRAVITATIONAL_CONSTANT_SI * body.mass * SOLAR_MASS_KG) / (body.radius * 1000) ** 2;
    // sqrt(R/g) sets a gravity response scale, compressed for presentation.
    // Binding energy limits the response to glancing/low-energy encounters.
    const binding =
      (0.6 * GRAVITATIONAL_CONSTANT_SI * (body.mass * SOLAR_MASS_KG) ** 2) /
      Math.max(1, body.radius * 1000);
    const energyRatio = energy / Math.max(1, binding);
    const relaxation = Math.max(
      0.7,
      Math.min(1.65, Math.sqrt(Math.max(1, body.radius * 1000) / Math.max(0.01, gravity)) / 805),
    );
    const strength = Math.min(1, Math.pow(Math.max(0, energyRatio), 0.28) * 2.4);
    return {
      giant,
      contactScale: Math.min(
        1,
        Math.max(0.02, (event.impactor_radius_km || 0) / Math.max(1, body.radius)),
      ),
      power,
      scale,
      duration,
      gravity,
      relaxation,
      strength,
    };
  }
  /**
   * @typedef {object} ImpactFrame
   * @property {import('../../types/simulation').CollisionEvent} event
   * @property {number} born
   * @property {number} [presentedMs] Tempo visual já exibido, sem as pausas entre quadros.
   * @property {number[]} point
   * @property {number[]} tangent
   * @property {number} [obliquity]
   * @property {ReturnType<typeof surfaceClimate> | null} contactClimate
   * @property {number[] | null} [airChange]
   * @property {string} [bodyId]
   * @property {boolean} [grazing]
   * @property {ReturnType<typeof impactArmPaths>} [armPaths]
   * @property {string} [crustTint]
   * @property {{kind:string, composition:unknown}} [sourceMaterial]
   * @property {number[]} [streamDirection]
   * @property {import('../../types/simulation').CelestialBody} [projectile]
   * @property {ReturnType<typeof surfaceClimate>} [projectileClimate]
   */

  /**
   * @param {import('../../types/simulation').CollisionEvent} event
   * @param {number} born
   * @returns {ReturnType<typeof impactEnvelope> & ImpactFrame}
   */
  function impactEffect(body, event, born) {
    const departing = !!event.second_survivor && event.second_survivor === body.id;
    const normal = (event.normal || [1, 0, 0]).map((n) => (departing ? -n : n));
    const point = worldToSurface(body, normal, event.time);
    const incoming = event.incoming_kms?.map((v) => (departing ? -v : v));
    const drift = incoming ? getCollisions().downrange(normal, incoming) : null;
    const obliquity = drift ? Math.min(1, Math.hypot(...drift)) : undefined;
    const tangent =
      obliquity > 1e-7 ? worldToSurface(body, unit3(drift), event.time) : impactBasis(point).tangent;
    const envelope = impactEnvelope(body, event);
    const env = body.environment;
    const report = env?.experiments?.find(
      (entry) =>
        entry.type === 'impact' &&
        entry.time === event.time &&
        entry.energy_j === event.energy_j * (event.second_survivor ? 0.5 : 1),
    );
    let contactClimate = null;
    const prior = report?.before?.visual;
    const record = departing ? event.pre_contact?.projectile : event.pre_contact?.target;
    if (envelope.giant && prior) {
      const host = {
        ...body,
        ...prior,
        radius: record?.radius_km ?? prior.radius,
        mass: record?.mass_solar ?? prior.mass,
      };
      contactClimate = surfaceClimate(host);
    }
    if (event.second_survivor)
      return {
        event,
        bodyId: body.id,
        born,
        point,
        tangent,
        obliquity,
        contactClimate,
        ...envelope,
        giant: true,
        grazing: true,
        duration: 5200,
      };
    let airChange = null;
    if (report?.after && env.model !== 'giant') {
      const pressure = env.dry_pressure_bar;
      const air = 1 - Math.exp(-pressure / 0.05);
      const steam = (sample) => Math.max(0, Math.min(1, (sample.pressure_bar - pressure) / 5));
      const dust = ((report.after.impact_dust || 0) - (report.before.impact_dust || 0)) * air;
      const vapor = steam(report.after) - steam(report.before);
      if (dust || vapor) airChange = [dust, vapor];
    }
    /** @type {ReturnType<typeof impactEffect>} */
    const effect = { event, born, point, tangent, obliquity, airChange, contactClimate, ...envelope };
    if (envelope.giant && event.ejected_mass_solar > 0 && obliquity != null) {
      effect.armPaths = impactArmPaths(body, event);
    }
    return effect;
  }
  // Sample the recorded ejecta once in the rotating contact frame. The presentation
  // clock is measured in local dynamical times so the bend scales with the world.
  function impactArmPaths(body, event) {
    const disk = (body.impact_disk || []).filter((p) => p.born === event.time && p.launch);
    const streams = (body.impact_streams || []).filter((p) => p.born === event.time);
    const paths = [];
    const radius = body.radius / KM_PER_AU;
    const bound = disk.find((p) => p.group && p.a > 1) || disk[0];
    const daysPerSecond = bound
      ? bound.period * 0.05
      : 0.42 * Math.sqrt(radius ** 3 / (G * body.mass));
    function trace(kind, packet, position, duration = Infinity) {
      const points = [];
      for (let i = 0; i <= 56; i++) {
        const days = i * 0.25 * daysPerSecond;
        if (days >= duration) break;
        points.push(worldToSurface(body, position(days), event.time));
      }
      if (points.length > 1) {
        const seed = debrisSeed(packet);
        paths.push({ kind, points, seed, profile: streamProfile(seed) });
      }
    }
    if (bound) {
      trace('orbit', bound, (days) => debrisFlight(bound, event.time + days));
      // The interior ribbon overtakes the slower outer plume.
      const interior = disk.filter((p) => !p.group && p.period < bound.period);
      const direction = unit3(bound.launch);
      const inner = interior.find((p) => dot3(direction, unit3(p.launch)) < 0.975) || interior[0];
      if (inner) trace('inner', inner, (days) => debrisFlight(inner, event.time + days));
    }
    for (const f of streams) {
      trace(
        f.fate,
        f,
        (days) => driftConic(f.start, f.launch, f.mu, days).position.map((v) => v / radius),
        f.duration,
      );
    }
    // Prefer the exterior, then a second packet with its own launch velocity.
    const featured = ['orbit', 'inner', 'escape', 'fallback']
      .filter((kind) => paths.some((p) => p.kind === kind))
      .slice(0, 2);
    for (const path of paths) {
      const slot = featured.indexOf(path.kind);
      if (slot < 0) continue;
      path.plate = {
        slot,
        rank: (slot ? 0.23 : 0.07) + 0.035 * randomImpact(path.seed + 3),
        spin: (slot ? -0.72 : 0.91) * (0.9 + 0.24 * randomImpact(path.seed + 2)),
        phase: randomImpact(path.seed + 4) * Math.PI,
      };
    }
    return paths;
  }

  function streamProfile(seed) {
    return {
      gap: 0.34 + 0.13 * randomImpact(seed),
      width: 0.12 + 0.03 * randomImpact(seed + 11),
      knot: 0.65 + 0.16 * randomImpact(seed + 31),
    };
  }
  // Rank labels the same material at every time and in every camera.
  function streamBand(profile, rank) {
    const d = (rank - profile.gap) / profile.width;
    const gap = ease01(1 - Math.abs(d));
    const ridge = Math.exp(-(((rank - profile.knot) / 0.085) ** 2));
    return { lead: 1 - ease01((d + 1) / 2), density: (0.53 + 0.47 * ridge) * (1 - 0.985 * gap), gap };
  }
  function armFlight(lag, lead) {
    return (
      lag * (0.84 + 0.09 * lead) + Math.max(0, lag - 2) * ease01((lag - 2) / 3) * (0.36 * lead - 0.08)
    );
  }
  function armSample(path, flight) {
    const sample = flight * 4;
    const index = Math.floor(sample);
    const points = path.points;
    if (index < 0 || index + 1 >= points.length) return null;
    const a = points[index];
    const b = points[index + 1];
    const t = sample - index;
    // Interpolate local tangents across sample boundaries for continuous tumbling.
    const prev = points[Math.max(0, index - 1)];
    const next = points[Math.min(index + 2, points.length - 1)];
    const position = a.map((v, k) => v + (b[k] - v) * t);
    const tangent = unit3(b.map((v, k) => (v - prev[k]) * (1 - t) + (next[k] - a[k]) * t));
    return { position, tangent };
  }
  function crustPose(path, seconds, contactScale) {
    const { rank, spin, phase, slot } = path.plate;
    const lag = seconds - 0.12 - rank * 6.2;
    const flight = armFlight(lag, streamBand(path.profile, rank).lead);
    const sample = armSample(path, flight);
    if (!sample) return null;
    const axis = sample.tangent;
    const normal = unit3(cross3(sample.position, axis));
    const side = cross3(axis, normal);
    const roll = phase + flight * spin;
    const size = (slot ? 0.65 : 1) * Math.min(0.19, 0.36 * contactScale) * ease01(lag / 0.52);
    return {
      position: sample.position,
      axis: axis.map((v) => v * size),
      cross: normal.map(
        (v, k) => (v * Math.cos(roll) + side[k] * Math.sin(roll)) * size * (slot ? 0.42 : 0.67),
      ),
      thickness: normal.map((v, k) => (-v * Math.sin(roll) + side[k] * Math.cos(roll)) * size * 0.27),
      flight,
      handoff: ease01((flight - 0.4) / 0.85),
      slot,
    };
  }

  // One small albedo atlas per impact. WebGL and Canvas read the same chipped
  // outline, broken vein and grain, including when only a few pixels cover it.
  const PLATE_TILE = 64;
  const crustAtlases = new WeakMap();
  function crustAtlas(effect) {
    const cached = crustAtlases.get(effect.armPaths);
    if (cached) return cached;
    const n = PLATE_TILE;
    const w = n * 2;
    const pixels = new Uint8ClampedArray(w * n * 4);
    const source = effect.projectile;
    const composition = effect.event.pre_contact?.projectile?.composition;
    const tint =
      source?.color ||
      effect.crustTint ||
      (composition === 'ice' ? '#b4ced5' : composition === 'metal' ? '#bab3a6' : '#ba9480');
    const rgb = [1, 3, 5].map((i) => parseInt(tint.slice(i, i + 2), 16));
    for (const path of effect.armPaths) {
      if (!path.plate) continue;
      const { slot } = path.plate;
      const chip = 0.5 + 0.55 * randomImpact(path.seed + 8);
      const bend = 0.13 + 0.18 * randomImpact(path.seed + 17);
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const u = ((x + 0.5) * 2) / n - 1;
          const v = ((y + 0.5) * 2) / n - 1;
          const grain = randomImpact(path.seed + x + y * n);
          const angle = Math.atan2(v, u);
          const ridges =
            0.1 * Math.sin(5 * angle + chip) +
            0.06 * Math.cos(9 * angle - 0.5) +
            0.042 * Math.sin(17 * angle + bend);
          const edge = Math.max(
            Math.hypot(u * 0.87, v * 1.06) + ridges,
            u + v - 1 + chip,
            -u + v - 0.48,
            u - v - 0.6,
            -u - v - 0.52,
          );
          const alpha = ease01((0.926 - edge + 0.067 * (grain - 0.5)) / 0.05);
          const seam =
            v -
            0.19 * u +
            bend * Math.abs(u + 0.23) +
            0.082 * Math.sin(7 * u + chip) +
            0.039 * Math.sin(19 * u + v);
          const fracture = Math.min(
            Math.abs(seam),
            Math.abs(u + v * 0.39 + 0.072 * Math.sin(11 * v) + 0.22) * 1.7,
          );
          const vein = 1 - ease01((fracture - 0.021) / 0.09);
          const strata =
            0.59 +
            0.1 * Math.sin(v * 10 + u * 7 + bend) +
            0.23 * grain +
            0.15 * Number(seam > 0.1) +
            0.06 * Math.cos(19 * u - v * 7);
          const offset = 4 * (y * w + x + n * slot);
          for (let k = 0; k < 3; k++) {
            const mineral = rgb[k] * strata + [92, 21, 3][k] * (0.23 + grain * 0.38 + 0.32 * edge);
            pixels[offset + k] =
              mineral * (1 - vein) + [255, 112 + 108 * vein, 44 + 87 * vein][k] * vein;
          }
          pixels[offset + 3] = Math.round(255 * alpha);
        }
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = n;
    const context = canvas.getContext('2d');
    if (context?.putImageData && context.createImageData) {
      const image = context.createImageData(w, n);
      image.data.set(pixels);
      context.putImageData(image, 0, 0);
    }
    const atlas = { canvas, pixels };
    crustAtlases.set(effect.armPaths, atlas);
    return atlas;
  }

  // A física pode publicar o encontro entre dois quadros. O instante do RAF
  // também pode anteceder a publicação. Apresente o contato no quadro zero e
  // preserve a compressão mesmo se o driver demorar a devolver um quadro.
  function beginImpactFrame(renderer, now) {
    if (renderer.reducedMotion) return;
    for (const effect of renderer.impactVisuals.values()) {
      if (!effect.giant || impactElapsed(effect, now) >= impactTiming(effect)) continue;
      const previous = effect.presentedMs;
      const stepMs = previous < contactClipSeconds * 1000 ? maxContactStepSeconds * 1000 : 500;
      const maximum = previous == null ? 0 : previous + stepMs;
      const instant = effect.pausedAt ?? now;
      effect.presentedMs = Math.max(previous ?? 0, Math.min(instant - effect.born, maximum));
      effect.born = instant - effect.presentedMs;
    }
  }

  function observeImpacts(renderer, state, silent, silentContacts, previousBodies, replayFrom) {
    if (silent) {
      renderer.impactVisuals.clear();
      renderer.knownImpacts.clear();
      renderer.rotationLocks.clear();
      renderer.entryDistances.clear();
    }
    const now = visualNow();
    const incoming = state.bodies.filter(
      (b) => (b.kind === 'asteroid' || b.kind === 'comet') && b.parent,
    );
    const pending = new Set(incoming.map((b) => b.parent));
    if (silentContacts) renderer.stopLunarPlayback();
    const contacts = new Set();
    for (const host of state.bodies) {
      let clip = renderer.diskClips.get(host.id);
      if (clip) {
        if (state.paused && !clip.manual) clip.pausedAt ??= now;
        if (!state.paused) {
          if (clip.pausedAt != null) {
            clip.start += now - clip.pausedAt;
            delete clip.pausedAt;
          }
          clip.manual = false;
        }
        if (
          (clip.pausedAt ?? now) - clip.start >=
          (clip.opening + clip.interval * clip.contacts.length + 2.5) * 1000
        ) {
          renderer.diskClips.delete(host.id);
          clip = null;
        }
      }
      if (
        !silent &&
        !silentContacts &&
        !renderer.reducedMotion &&
        replayFrom != null &&
        host.kind === 'planet'
      ) {
        const old = previousBodies?.find((p) => p.id === host.id)?.impact_disk;
        const seed = old?.findLast((p) => p.lunar && p.group && p.launch);
        const fresh = host.lunar_contacts?.some(
          (c) => c.survivor && !renderer.knownContacts.has(host.id + '/' + c.id + '/' + c.time),
        );
        if (
          seed &&
          (!clip || clip.batch !== seed.batch) &&
          (fresh || state.time - replayFrom > seed.settle)
        ) {
          const opening = 14 * ease01((2 - (replayFrom - seed.born) / seed.settle) / 1.7);
          clip = {
            batch: seed.batch,
            packets: old.filter((p) => p.batch === seed.batch),
            start: now,
            manual: state.paused,
            from: replayFrom,
            to: state.time,
            contacts: [],
            opening,
            interval: 2.65,
          };
          renderer.diskClips.set(host.id, clip);
        }
      }
      if (clip) {
        const moon = state.bodies.find((b) => b.impact_origin?.batch === clip.batch);
        if (moon)
          clip.moon = {
            id: moon.id,
            period: moon.kepler.period,
            radius: moon.radius / host.radius,
            position: moon.position.map((v, k) => ((v - host.position[k]) * KM_PER_AU) / host.radius),
          };
      }
      let nextStart = now;
      for (const f of renderer.lunarFlashes.values())
        if (f.host === host.id)
          nextStart = Math.max(nextStart, f.start + (f.contact.survivor ? 1800 : 180));
      for (const contact of [...(host.lunar_contacts || [])].sort((a, b) => a.time - b.time)) {
        const key = host.id + '/' + contact.id + '/' + contact.time;
        contacts.add(key);
        if (!silentContacts && !renderer.knownContacts.has(key)) {
          if (clip && contact.survivor && clip.packets.some((p) => p.body_id === contact.id)) {
            clip.contacts.push(contact);
            delete clip.handoffTime;
            continue;
          }
          // The live disk already draws the survivor. A second pair at the old
          // longitude would appear to trail it when the clock is accelerated.
          if (contact.survivor && previousBodies?.some((b) => b.id === contact.id)) continue;
          renderer.lunarFlashes.set(key, { host: host.id, contact, start: nextStart });
          nextStart += contact.survivor ? 1800 : 180;
        }
      }
    }
    renderer.knownContacts = contacts;
    for (const [key, f] of renderer.lunarFlashes)
      if (now - f.start > 1800) renderer.lunarFlashes.delete(key);
    for (const id of pending) {
      const body = state.bodies.find((b) => b.id === id);
      if (body) renderer.freezeRotation(body, state.time, 'meteor');
    }
    for (const event of state.events || []) {
      if (renderer.knownImpacts.has(event.id)) continue;
      renderer.knownImpacts.add(event.id);
      const body = state.bodies.find((b) => b.id === event.survivor);
      if (!silent && body) {
        if (!event.second_survivor) renderer.freezeRotation(body, event.time, 'meteor');
        const effect = impactEffect(body, event, now);
        const source = previousBodies?.find((b) => b.id === event.removed);
        if (source?.kind === 'comet')
          effect.sourceMaterial = { kind: source.kind, composition: source.composition };
        if (effect.giant && !effect.grazing && ['planet', 'moon'].includes(body.kind)) {
          const stream = body.impact_streams?.find((f) => f.born === event.time);
          if (stream) effect.streamDirection = worldToSurface(body, unit3(stream.launch), event.time);
          if (source && ['planet', 'moon'].includes(source.kind)) {
            effect.projectile = source;
            effect.projectileClimate = surfaceClimate(source);
          }
        }
        if (
          !effect.giant &&
          (renderer.incomingIds?.has(event.removed) || event.removed?.startsWith('meteor-'))
        )
          effect.born -= IMPACT_LEAD * 1000;
        renderer.impactVisuals.set(event.id, effect);
        if (event.second_survivor) {
          const departing = state.bodies.find((b) => b.id === event.second_survivor);
          if (departing)
            renderer.impactVisuals.set(
              event.id + '/' + departing.id,
              impactEffect(departing, event, now),
            );
        }
      }
    }
    renderer.incomingIds = new Set(incoming.map((b) => b.id));
    for (const id of renderer.entryDistances.keys())
      if (!renderer.incomingIds.has(id)) renderer.entryDistances.delete(id);
    for (const [id, effect] of renderer.impactVisuals) {
      if (state.paused) effect.pausedAt ??= now;
      else if (effect.pausedAt != null) {
        effect.born += now - effect.pausedAt;
        delete effect.pausedAt;
      }
      if (
        impactElapsed(effect, now) > impactTiming(effect) ||
        (effect.event.ejected_mass_solar > 0 && state.time - effect.event.time > 1)
      )
        renderer.impactVisuals.delete(id);
    }
    for (const id of renderer.rotationLocks.keys()) {
      if (!state.bodies.some((b) => b.id === id)) {
        renderer.rotationLocks.delete(id);
        continue;
      }
      if (!pending.has(id) && !renderer.activeImpacts(id, now).length)
        renderer.resumeRotation(id, 'meteor');
    }
    if (renderer.knownImpacts.size > 100)
      renderer.knownImpacts = new Set((state.events || []).map((e) => e.id));
  }
  function activeImpacts(renderer, id, now) {
    return [...renderer.impactVisuals.values()].filter(
      (e) => (e.bodyId ?? e.event.survivor) === id && impactElapsed(e, now) < impactTiming(e),
    );
  }
  function sceneImpacts(renderer, body, options) {
    if (options.comparison) return [];
    const now = options.now ?? visualNow();
    if (options.replayImpact) {
      const effect = options.replayImpact;
      if (now - effect.born >= impactTiming(effect)) return [];
      return [effect.pausedAt == null ? effect : { ...effect, pausedAt: null }];
    }
    return renderer.activeImpacts(body.id, now);
  }
  function hasActiveEffects(renderer, id) {
    return (
      renderer.diskClips.has(id) ||
      renderer.activeImpacts(id).length > 0 ||
      [...renderer.lunarFlashes.values()].some((f) => f.host === id && visualNow() - f.start < 1800)
    );
  }
  function impactMaterial(renderer, body, point, event) {
    const recorded = event?.pre_contact?.material;
    if (recorded === 'water' || recorded === 'gas') return recorded;
    const airless =
      (body.environment?.dry_pressure_bar ??
        getLabProfiles()?.[body.name]?.dry_pressure_bar ??
        (['asteroid', 'comet', 'moon'].includes(body.kind) ? 0 : 1)) < 0.02;
    if (['rock', 'metal', 'ice', 'mixed'].includes(recorded)) return airless ? 'vacuum' : 'rock';
    if (body.environment?.model === 'giant' || [3, 4, 7, 8].includes(profile(body).type))
      return 'gas';
    if (body.environment && getLab()) {
      const metrics = getLab().analyse(body, { time: 0, bodies: [] });
      if (metrics.supported && !metrics.pending && surfaceFlood(body, metrics) >= 0.9999)
        return 'water';
    }
    if (body.name === 'Terra' && renderer.earthPixels) {
      const { width, height, data } = renderer.earthPixels;
      const p = unit3(point);
      const x = Math.min(
        width - 1,
        Math.max(0, Math.floor((Math.atan2(p[1], p[0]) / (2 * Math.PI) + 0.5) * width)),
      );
      const y = Math.min(
        height - 1,
        Math.max(
          0,
          Math.floor((0.5 - Math.asin(Math.max(-1, Math.min(1, p[2]))) / Math.PI) * height),
        ),
      );
      const i = (y * width + x) * 4;
      return data[i + 2] > data[i + 1] * 1.18 ? 'water' : 'rock';
    }
    if (airless) return 'vacuum';
    return 'rock';
  }
  function impactView(renderer, body, now, projectile) {
    const effects = renderer.activeImpacts(body.id, now);
    const effect = (projectile ? effects.filter((e) => e.event.removed === projectile) : effects).at(
      -1,
    );
    if (!effect || effect.giant) return null;
    const normal = surfaceToWorld(body, effect.point, renderer.rotationTime(body, effect.event.time));
    const yaw = Math.atan2(normal[0], normal[1]);
    const pitch = Math.asin(Math.max(-1, Math.min(1, normal[2]))) - 1.05;
    const cameraMatrix = viewMatrix(yaw, pitch);
    const centre = [
      dot3(normal, cameraMatrix.slice(0, 3)),
      dot3(normal, cameraMatrix.slice(3, 6)) + 0.085,
    ];
    const age = impactAge(effect, now);
    const stage =
      age < 0
        ? 'APROXIMAÇÃO'
        : age < 0.22
          ? 'CONTATO'
          : age < 1.5
            ? 'ESCAVAÇÃO E EJEÇÃO'
            : age < 7
              ? renderer.impactMaterial(body, effect.point, effect.event) === 'vacuum'
                ? 'EJEÇÃO E EXPANSÃO DO VAPOR'
                : 'ASCENSÃO DA PLUMA'
              : age < 14
                ? 'QUEDA DO MATERIAL'
                : 'CRATERA E RESÍDUOS';
    return {
      effect,
      yaw,
      pitch,
      center: centre,
      zoom: Math.max(2.4, Math.min(10, 0.24 / effect.scale) / (1 + 0.6 * ease01(age / 6))),
      stage,
      age,
    };
  }

  function tidalResponse(body, other, offset, settings = getCollisions().tideSettings) {
    if (!['planet', 'moon'].includes(body.kind) || !['planet', 'moon'].includes(other.kind))
      return null;
    const radius = body.radius;
    const separation = Math.hypot(...offset);
    const stress = getCollisions().tideStress(body, other, separation, settings);
    if (!stress) return null;
    const ratio = other.mass / body.mass;
    const stiffness = Math.max(0.001, settings.rigidity);
    // Fluid Roche radius expressed with masses and the satellite radius.
    const roche = 2.44 * radius * Math.cbrt(ratio / stiffness);
    const shedding =
      other.mass > body.mass ? stress * ease01((roche - separation) / (0.45 * roche)) : 0;
    return {
      axis: offset.map((v) => v / separation),
      stretch: settings.maxStretch * stress,
      stress,
      shedding,
      heat:
        body.tidal_heating && body.tidal_heating.source === other.id ? body.tidal_heating.heat : 0,
    };
  }
  function approachTide(body, bodies, settings) {
    if (!bodies || body.catalog || !['planet', 'moon'].includes(body.kind)) return null;
    let strongest = null;
    for (const other of bodies) {
      if (
        other.id === body.id ||
        other.catalog ||
        other.debris ||
        !['planet', 'moon'].includes(other.kind)
      )
        continue;
      const delta = other.position.map((v, k) => v - body.position[k]);
      if (
        dot3(
          delta,
          other.velocity.map((v, k) => v - body.velocity[k]),
        ) >= 0
      )
        continue;
      const tide = tidalResponse(
        body,
        other,
        delta.map((v) => v * KM_PER_AU),
        settings,
      );
      if (tide && tide.stress > (strongest?.stress || 0)) strongest = tide;
    }
    return strongest;
  }
  function impactStrain(effect, age, reduced = false) {
    if (!effect?.giant || effect.grazing || reduced || age <= 0 || age >= 14) return 0;
    const t = age / (effect.relaxation || 1);
    const compression = (t / 0.8) ** 2 * Math.exp(2 - (2 * t) / 0.8);
    const rebound = t > 1.3 ? ((t - 1.3) / 1.5) ** 2 * Math.exp(2 - (2 * (t - 1.3)) / 1.5) * 0.18 : 0;
    return (
      0.095 *
      Math.min(1, (effect.contactScale || 0.08) * 2 + 0.2) *
      (effect.strength ?? Math.min(1, effect.power || 0)) *
      (1 - 0.56 * (effect.obliquity || 0) ** 2) *
      (compression - rebound) *
      (1 - ease01((age - 10) / 4))
    );
  }

  // Find the two intersections in the plane of incidence. Their chord gives
  // the scale and tilt of the annular source of the first sheet of ejecta.
  // Both surfaces are the same spheroids used for depth in the fragment shader.
  function contactRim(shape, hostAxis) {
    const [normal, drift, axial, radial] = shape;
    const hostRadial = 1 / Math.sqrt(hostAxis);
    const middle = Math.atan2(drift / hostRadial, normal / hostAxis);
    const inside = (angle) =>
      ((hostAxis * Math.cos(angle) - normal) / axial) ** 2 +
        ((hostRadial * Math.sin(angle) - drift) / radial) ** 2 <
      1;
    if (!inside(middle)) return null;
    const boundary = (sign) => {
      let a = middle;
      let b = middle + sign * Math.PI;
      for (let i = 0; i < 16; i++) {
        const mid = (a + b) * 0.5;
        if (inside(mid)) a = mid;
        else b = mid;
      }
      return [hostAxis * Math.cos(a), hostRadial * Math.sin(a)];
    };
    const lo = boundary(-1);
    const hi = boundary(1);
    const dx = hi[0] - lo[0];
    const dy = hi[1] - lo[1];
    return [
      (hi[0] + lo[0]) * 0.5,
      (hi[1] + lo[1]) * 0.5,
      Math.hypot(dx, dy) * 0.5,
      Math.atan2(-dx, dy),
    ];
  }

  function mergingFrame(effect, body, now, tide = getCollisions()?.tideSettings) {
    const source = effect?.projectile;
    if (!source) return null;
    const record = effect.event.pre_contact?.target;
    const hostRadius = record?.radius_km || body.radius;
    const hostMass = record?.mass_solar || body.mass;
    const seconds = impactElapsed(effect, now) / 1000;
    const duration = Math.max(
      1.4,
      Math.min(
        4,
        2.8 *
          Math.sqrt(source.radius / hostRadius / 0.27) *
          Math.sqrt(12 / Math.max(1, effect.event.speed_kms || 12)),
      ),
    );
    const t = seconds / duration;
    if (t < 0 || t >= 1) return null;
    const settling = 1 - ease01(t);
    const radius = body.radius + (hostRadius - body.radius) * settling;
    const ratio = source.radius / radius;
    // The engine moves the survivor to the barycenter at contact. Retain the
    // original spacing on screen while the two large silhouettes coalesce.
    const fraction = hostMass + source.mass > 0 ? source.mass / (hostMass + source.mass) : 0.5;
    const offset = (hostRadius + source.radius) * fraction * settling;
    const drift = effect.obliquity || 0;
    const compression = ease01(t / 0.64);
    const host = { mass: hostMass, radius: hostRadius };
    const distance = (source.radius + hostRadius) * (1 + 1e-6);
    const stress = getCollisions().tideStress(source, host, distance, tide);
    const axial = (1 + tide.maxStretch * stress) * (1 - compression) + 0.48 * compression;
    const remaining = 1 - 0.88 * ease01((t - 0.3) / 0.7);
    const shape = [
      1 + ratio * (1 - 2.25 * t),
      ratio * drift * (1.45 * t - 0.6 * t * t),
      ratio * remaining * axial,
      (ratio * remaining) / Math.sqrt(axial),
    ];
    // Carry the target's tidal bulge across the handoff from live orbits.
    const stretch = tide.maxStretch * getCollisions().tideStress(host, source, distance, tide);
    const strain = impactStrain(effect, impactAge(effect, now)) - stretch * (1 - ease01(t / 0.21));
    const phase = seconds * (0.6 + 1.1 / duration);
    const rim = phase < 2 && t < 0.56 ? contactRim(shape, 1 - strain) : null;
    const pressure = (0.35 + 0.65 * (effect.strength ?? 1)) * (1 - 0.42 * drift ** 2);
    const pulse = rim
      ? pressure *
        (0.32 + 0.68 * ease01(phase / 0.085)) *
        (1 - ease01((phase - 0.32) / 1.68)) *
        (1 - ease01((t - 0.34) / 0.22))
      : 0;
    return { radius, offset, shape, strain, rim, phase, pulse };
  }

  function ejectaGravity(effect) {
    return Math.max(0.5, Math.min(2, Math.sqrt((effect?.gravity || 9.81) / 9.81)));
  }
  function ejectaPosition(effect, age, index) {
    const scale = effect.scale || 0.035;
    const seed = randomImpact(index);
    const delay = 0.05 + randomImpact(index + 70) * 0.35;
    const t = age - delay;
    if (t <= 0) return null;
    const gravity = scale * 4 * ejectaGravity(effect);
    const upward = scale * (3 + seed * 7);
    const flow = index >= 12 && index % 3 === 0 && effect.streamDirection;
    const radial = flow ? dot3(flow, effect.point) : 1;
    const sideways = flow
      ? upward / Math.max(0.01, radial)
      : scale * (1.5 + randomImpact(index + 20) * 4);
    const height = upward * t - 0.5 * gravity * t * t;
    if (height <= 0) return null;
    const frame = impactBasis(effect.point);
    const azimuth = index * 2.399963 + seed * 0.4;
    const drift = effect.obliquity || 0;
    const lateral = flow
      ? flow.map((v, k) => v - frame.normal[k] * radial)
      : frame.tangent.map(
          (v, k) =>
            v * Math.cos(azimuth) +
            frame.across[k] * Math.sin(azimuth) +
            (effect.tangent?.[k] || 0) * drift * 1.6,
        );
    const length = Math.hypot(...lateral);
    const angle = sideways * t * length;
    const tangent = lateral.map((v) => v / (length || 1));
    // A lifted clast slows its angular sweep as the lever arm grows. Bound
    // fragments should fall back near the fan, never draw several revolutions.
    const arc = effect.giant ? 1.88 * Math.atan(angle / 1.88) : angle;
    const altitude = effect.giant ? 1.55 * Math.log1p(height / 1.55) : height;
    const direction = frame.normal.map((v, k) => v * Math.cos(arc) + tangent[k] * Math.sin(arc));
    return {
      position: direction.map((v) => v * (1 + altitude)),
      height: altitude,
      progress: t / ((2 * upward) / gravity),
      seed,
    };
  }
  function giantSolidEjecta(effect, material) {
    if (!(effect.event.ejected_mass_solar > 0)) return false;
    if (material !== 'gas') return true;
    if (effect.projectile) return !getLab().giant(effect.projectile);
    const source = effect.event.pre_contact?.projectile;
    if (!source) return false;
    return !getLab().giant({
      kind: 'planet',
      radius: source.radius_km,
      mass: source.mass_solar,
      exoplanet_class: source.composition,
    });
  }

  // As mesmas posições delimitam o recorte visível e alimentam o shader.
  function ejectaSlabs(effect, age, material, plates = []) {
    const count = 12;
    const slabs = new Float32Array(count * 4);
    for (const { slot, position, axis } of plates)
      slabs.set([...position, Math.hypot(...axis)], 4 * slot);
    const mineral = material === 'gas' ? 0.55 : material === 'water' ? 0.85 : 1;
    const scale = effect.contactScale * (0.85 + 0.35 * effect.strength) * mineral;
    // Os blocos maiores acompanham o material mais lento perto da origem.
    const blast = { ...effect, scale: scale * 0.24 };
    const first = effect.armPaths?.some((path) => path.plate) ? 2 : 0;
    for (let i = first; i < count; i++) {
      const piece = ejectaPosition(blast, age * 0.72, i);
      if (!piece) continue;
      const size =
        scale * (0.065 + 0.065 * piece.seed) * ease01(age / 0.48) * (1 - ease01((age - 6) / 4));
      slabs.set([...piece.position, size], 4 * i);
    }
    return slabs;
  }

  function ejectaLanding(effect, index) {
    const scale = effect.scale || 0.035;
    const seed = randomImpact(index);
    const gravity = scale * 4 * ejectaGravity(effect);
    const flight = (2 * scale * (3 + seed * 7)) / gravity;
    const delay = 0.05 + randomImpact(index + 70) * 0.35;
    const sample = ejectaPosition(effect, delay + flight - 1e-6, index);
    return { age: delay + flight, position: unit3(sample.position), seed };
  }
  // Thin ejecta curtains follow ballistic motion on the sphere, with ragged fingers.
  function ejectaCurtain(effect, age, phase, layer = 1, frame = impactBasis(effect.point)) {
    if (age <= 0 || age >= 3.8) return null;
    const scale = effect.scale || 0.035;
    const azimuth = frame.tangent.map(
      (v, k) => v * Math.cos(phase) + frame.across[k] * Math.sin(phase),
    );
    const bias = effect.tangent ? dot3(azimuth, effect.tangent) * (effect.obliquity || 0) : 0;
    const fold =
      0.5 + 0.5 * Math.sin(phase * 11 + 1.9 * Math.sin(phase * 3) + 0.7 * Math.cos(phase * 7));
    const angle = scale * (0.48 + age * (1.05 + layer * (1.32 + 0.55 * fold))) * (1 + bias * 0.65);
    const height =
      scale * layer * Math.max(0, age * (2.6 + 2.6 * fold - 1.45 * ejectaGravity(effect) * age));
    return frame.normal.map(
      (v, k) => (1 + height) * (v * Math.cos(angle) + azimuth[k] * Math.sin(angle)),
    );
  }
  function clipToHorizon(hidden, exposed) {
    // Clip the strip where it emerges from behind the globe's horizon.
    let lo = 0;
    let hi = 1;
    for (let step = 0; step < 6; step++) {
      const t = (lo + hi) * 0.5;
      if (isVisiblePoint(hidden.map((v, k) => v + (exposed[k] - v) * t))) hi = t;
      else lo = t;
    }
    for (let k = 0; k < 3; k++) hidden[k] += (exposed[k] - hidden[k]) * hi;
  }
  // Sort the translucent folds from back to front in the current view.
  function drawEjectaCurtain(context, effect, age, material, base, project, screen, lowDetail) {
    const count = lowDetail ? 64 : 144;
    const frame = impactBasis(effect.point);
    const fade = ease01(age / 0.18) * (1 - ease01((age - 1.25) / 2.55)) * Math.min(1, effect.power);
    const water = material === 'water';
    const airless = material === 'vacuum';
    const panels = [];
    let previous;
    for (let j = 0; j <= count; j++) {
      const phase = (j / count) * Math.PI * 2;
      const foot = project(ejectaCurtain(effect, age, phase, 0, frame));
      const lip = project(ejectaCurtain(effect, age, phase, 1, frame));
      // Once a fold lands its projected lip can still be far from the
      // foot. Fade by physical height before clipping to avoid flat wedges.
      const lift = ease01((Math.hypot(...lip) - 1) / (effect.scale * 0.75));
      const footVisible = isVisiblePoint(foot);
      const lipVisible = isVisiblePoint(lip);
      if (footVisible && !lipVisible) clipToHorizon(lip, foot);
      if (lipVisible && !footVisible) clipToHorizon(foot, lip);
      const section = {
        foot: screen(foot),
        lip: screen(lip),
        z: lip[2],
        visible: footVisible || lipVisible,
        lift,
      };
      if (previous?.visible && section.visible && previous.lift && section.lift)
        panels.push({ a: previous, b: section, depth: previous.z + section.z, phase });
      previous = section;
    }
    panels.sort((a, b) => a.depth - b.depth);
    context.save();
    context.lineJoin = 'round';
    context.lineCap = 'round';
    const hot = Math.exp(-age * 1.8);
    context.fillStyle = water ? '#a3daea' : airless ? '#b8aa99' : '#c49a74';
    context.strokeStyle = water
      ? '#e2fbff'
      : `rgb(255,${Math.round(183 + 43 * hot)},${Math.round(121 + 32 * hot)})`;
    context.lineWidth = Math.max(0.5, Math.min(2, base * 0.035));
    for (const { a, b, phase } of panels) {
      const rib = 0.5 + 0.5 * Math.cos(phase * 19 + 1.6 * Math.sin(phase * 5));
      const opacity = fade * Math.min(a.lift, b.lift) * (1 - ease01((age - 1.25) / 1.5));
      context.globalAlpha = opacity * (0.04 + 0.19 * rib);
      context.beginPath();
      context.moveTo(...a.foot);
      context.lineTo(...a.lip);
      context.lineTo(...b.lip);
      context.lineTo(...b.foot);
      context.closePath();
      context.fill();
      context.globalAlpha = opacity * (water ? 0.48 : 0.18 + 0.34 * hot) * rib;
      context.beginPath();
      context.moveTo(...a.lip);
      context.lineTo(...b.lip);
      context.stroke();
    }
    context.restore();
  }
  // Great-circle front: used by the GPU scene overlay.
  function impactFront(effect, age, phase) {
    if (age < 0 || age >= 18) return null;
    const frame = impactBasis(effect.point);
    const scale = effect.scale || 0.035;
    const angle = Math.min(Math.PI * 0.85, scale * (1 + 5 * Math.sqrt(age + 0.001)));
    const ripple = 1 + 0.018 * Math.sin(phase * 13 + age * 0.7) + 0.012 * Math.sin(phase * 23 - age);
    const a = angle * ripple;
    const height = 1.002 + scale * 0.025 * Math.exp(-age * 0.5);
    return frame.normal.map(
      (v, k) =>
        height *
        (v * Math.cos(a) +
          (frame.tangent[k] * Math.cos(phase) + frame.across[k] * Math.sin(phase)) * Math.sin(a)),
    );
  }
  function isVisiblePoint(q) {
    const r2 = q[0] * q[0] + q[1] * q[1];
    return r2 >= 1 || q[2] >= Math.sqrt(1 - r2) - 0.003;
  }

  // Front depth of a spheroid in view coordinates, matching relaxedSurface
  // and mergingWorld. Canvas trails must not shine through either world.
  function spheroidDepth(axis, center, axial, radial) {
    const inverse = 1 / (radial * radial);
    const stretch = 1 / (axial * axial) - inverse;
    const a = inverse + stretch * axis[2] * axis[2];
    return (x, y) => {
      x -= center[0];
      y -= center[1];
      const along = x * axis[0] + y * axis[1];
      const b = stretch * along * axis[2];
      const disc = b * b - a * ((x * x + y * y) * inverse + stretch * along * along - 1);
      return disc < 0 ? -Infinity : center[2] + (Math.sqrt(disc) - b) / a;
    };
  }
  function contactView(frame, axis, tangent) {
    const [distance, drift, axial, radial] = frame.shape;
    const center = axis.map((v, k) => v * distance + tangent[k] * drift);
    // The screen basis (right, up, toward eye) reverses handedness.
    const hostAxis = 1 - frame.strain;
    const across = cross3(tangent, axis);
    const host = spheroidDepth(axis, [0, 0, 0], hostAxis, 1 / Math.sqrt(hostAxis));
    const source = spheroidDepth(axis, center, axial, radial);
    /** @param {number[]} point */
    const visible = ([x, y, z], slack = 0.002) => z + slack >= Math.max(host(x, y), source(x, y));
    return { axis, tangent, across, center, host, source, visible };
  }

  // Limites em raios do alvo, com Y positivo para cima. Só o que passa pelo
  // shader precisa caber aqui. Os detritos orbitais usam o Canvas separadamente.
  function contactBounds(frame, view, effect, age, globeExtent, slabs, project) {
    const axial = 1 - frame.strain;
    const halo = 1.12 * Math.max(axial, 1 / Math.sqrt(axial));
    const radius = Math.max(globeExtent, halo);
    let left = -radius;
    let right = radius;
    let top = radius;
    let bottom = -radius;
    function include([x, y], size) {
      left = Math.min(left, x - size);
      right = Math.max(right, x + size);
      top = Math.max(top, y + size);
      bottom = Math.min(bottom, y - size);
    }
    include(view.center, Math.max(frame.shape[2], frame.shape[3]));

    // Limites superiores das duas esferas de giantEjectaVolume. Desconsidere
    // a atenuação para cobrir também choques oblíquos e jatos vistos de lado.
    const scale = Math.max(0.06, Math.min(0.8, effect.contactScale));
    const root = Math.sqrt(age + 0.02);
    const opening = ease01(age / 1.8);
    const reach = scale * (0.22 + 2.38 * root * (0.48 + 0.52 * opening));
    const width = scale * (0.16 + 1.19 * root * (0.62 + 0.38 * opening));
    // O centro se desloca até hypot(0.38, 0.35) vezes o alcance a partir do contato.
    include(view.axis, 1.37 * reach + 1.2 * width);
    if (frame.rim) {
      const [height, offset, rimRadius] = frame.rim;
      const center = view.axis.map((v, i) => v * height + view.tangent[i] * offset);
      const spread = 0.01 + 1.12 * (1 - Math.exp(-3.2 * frame.phase)) + 0.26 * frame.phase;
      include(center, rimRadius + scale * (0.12 + 1.68 * spread));
    }
    // giantSlabs limita o quadrado da distância a 2,9 raios ao quadrado.
    for (let i = 0; i < (slabs?.length ?? 0); i += 4)
      if (slabs[i + 3] > 0) include(project(slabs.subarray(i, i + 3)), 1.71 * slabs[i + 3]);
    return { left, right, top, bottom };
  }

  // The cores are in the WebGL volume. Add a soft bloom at exposed parts
  // of the seam, then resolve the fastest droplets below the volume's pixel
  // scale. The azimuth stays fixed in the rotating collision frame.
  function drawContactSpray(g, frame, view, screen, scale, effect, solid, lowDetail) {
    if (!frame.rim || frame.pulse <= 0 || scale * effect.contactScale < 2) return;
    const { axis, tangent, across, visible } = view;
    const [h, d, r, tilt] = frame.rim;
    const cs = Math.cos(tilt);
    const sn = Math.sin(tilt);
    const age = frame.phase;
    const power = frame.pulse;
    const size = effect.contactScale;
    const px = scale * size;
    const origin = axis.map((v, k) => h * v + d * tangent[k]);
    const down = tangent.map((v, k) => v * cs - axis[k] * sn);
    const up = axis.map((v, k) => v * cs + tangent[k] * sn);
    const point = (angle, run, lift) => {
      const x = Math.cos(angle) * (r + run);
      const y = Math.sin(angle) * (r + run);
      return origin.map((v, k) => v + x * down[k] + y * across[k] + lift * up[k]);
    };
    g.save();
    g.globalCompositeOperation = 'lighter';
    const samples = lowDetail ? 24 : 48;
    const glow = power * (0.45 + 0.55 * Math.exp(-age * 3));
    for (let i = 0; i < samples; i++) {
      const angle = (i * 2 * Math.PI) / samples;
      const q = point(angle, size * 0.025, 0);
      if (!visible(q, 0.012 * size)) continue;
      const [x, y] = screen(q);
      const heat = glow * (0.82 + 0.26 * Math.sin(5 * angle + age) + 0.22 * randomImpact(i));
      glowDisc(g, x, y, px * (0.61 + 0.37 * age), (heat * 4.7) / samples);
    }
    if (solid)
      for (let i = 0; i < (lowDetail ? 48 : 112); i++) {
        const family = Math.floor(i / 4);
        const seed = randomImpact(i + 830);
        const angle = family * 2.399963 + (seed - 0.5) * 0.2;
        const lag = age - 0.23 * randomImpact(family + 912) - 0.042 * seed;
        if (lag <= 0) continue;
        const bias = (effect.obliquity || 0) * Math.cos(angle);
        const speed = (1.6 + 2.1 * randomImpact(family + 321) + 1.25 * seed) * (1 + 0.43 * bias);
        const travel = (t) => (size * t * speed) / (1 + 0.95 * t);
        const flight = (t) => {
          const run = travel(t);
          return point(
            angle + 0.08 * t,
            run,
            run * (0.04 + 0.45 * randomImpact(family + 146) + 0.18 * bias - 0.28 * t),
          );
        };
        const q = flight(lag);
        if (!visible(q)) continue;
        const prev = flight(Math.max(0, lag - 0.026 - 0.035 * seed));
        const [x, y] = screen(q);
        const [x0, y0] = screen(prev);
        const width = Math.max(0.46, Math.min(3, px * (0.005 + 0.015 * seed ** 3)));
        const alpha = power * ease01(lag / 0.055) * Math.exp(-lag * 1.25);
        if (visible(prev)) {
          g.lineWidth = width * 0.92;
          g.strokeStyle = `rgba(255,148,54,${alpha * 0.68})`;
          g.beginPath();
          g.moveTo(x0, y0);
          g.lineTo(x, y);
          g.stroke();
        }
        g.fillStyle = `rgba(255,215,139,${alpha})`;
        g.beginPath();
        g.arc(x, y, width, 0, Math.PI * 2);
        g.fill();
      }
    g.restore();
  }

  function drawImpactOverlay(renderer, context, body, x, y, radius, options) {
    const now = options.now ?? visualNow();
    const time = options.time || 0;
    const spinTime = options.rotationTime ?? renderer.rotationTime(body, time);
    const cameraMatrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
    const zoom = options.zoom || 1;
    const offset = options.center || [0, 0];
    const effects = renderer.sceneImpacts(body, options);
    if (!effects.length) return;
    const rows = [0, 3, 6].map((i) => worldToSurface(body, cameraMatrix.slice(i, i + 3), spinTime));
    const project = (point) => rows.map((row) => dot3(row, point));
    const merging =
      !renderer.reducedMotion && mergingFrame(effects.at(-1), body, now, renderer.tideSettings);
    if (merging) radius *= merging.radius / body.radius;
    const screen = (q) => [
      x + (q[0] - offset[0]) * radius * zoom,
      y - (q[1] - offset[1]) * radius * zoom,
    ];
    for (const effect of effects) {
      if (effect.grazing || (!renderer.available && !effect.event.removed?.startsWith('meteor-')))
        continue;
      const age = impactAge(effect, now);
      const power = effect.power;
      const material = renderer.impactMaterial(body, effect.point, effect.event);
      const surface = project(effect.point);
      const visibleContact = isVisiblePoint(surface);
      const [sx, sy] = screen(surface);
      const base = effect.scale * radius * zoom;
      if (effect.giant) {
        // The actual body already reached the contact. Never replay a meteor head,
        // local plume or crater close-up over a planetary collision.
        const seconds = impactElapsed(effect, now) / 1000;
        const view =
          merging && effect === effects.at(-1)
            ? contactView(merging, surface, project(effect.tangent))
            : null;
        const exposed = view?.visible || isVisiblePoint;
        const solid = giantSolidEjecta(effect, material);
        if (view && options.giantVapor !== false) {
          drawContactSpray(
            context,
            merging,
            view,
            screen,
            radius * zoom,
            effect,
            solid,
            renderer.qualityLevel === 2,
          );
        }
        if (!view && visibleContact && seconds >= 0 && seconds < 4.5) {
          const size = radius * zoom * effect.contactScale;
          const flash = (1 - Math.exp(-seconds * 38)) * Math.exp(-seconds * 1.7);
          context.save();
          context.globalCompositeOperation = 'lighter';
          glowDisc(
            context,
            sx,
            sy,
            Math.max(2, size * (0.48 + 0.85 * ease01(seconds / 0.8))),
            flash * (renderer.reducedMotion ? 0.06 : 0.32),
          );
          context.restore();
        }
        if (seconds > 0 && seconds < 11 && !renderer.reducedMotion && solid) {
          const blast = { ...effect, scale: Math.max(0.12, effect.contactScale * 0.9) };
          const fade =
            (view ? ease01((merging.phase - 0.16) / 0.55) : 1 - Math.exp(-seconds * 5)) *
            Math.exp(-seconds * 0.32);
          context.save();
          context.globalCompositeOperation = 'lighter';
          // Hot fragments with exposure along their own trajectory, not radial screen lines.
          for (let j = 12; j < (renderer.qualityLevel === 2 ? 40 : 100); j++) {
            const piece = ejectaPosition(blast, seconds * 0.75, j);
            if (!piece) continue;
            const q = project(piece.position);
            if (!exposed(q)) continue;
            const [px, py] = screen(q);
            const prior = ejectaPosition(blast, Math.max(0.001, seconds * 0.75 - 0.018), j);
            const size = Math.max(0.6, radius * zoom * (0.0015 + 0.006 * piece.seed));
            if (prior) {
              const pq = project(prior.position);
              if (exposed(pq)) {
                context.strokeStyle = `rgba(255,169,87,${fade * 0.6})`;
                context.lineWidth = size * 0.7;
                const [ox, oy] = screen(pq);
                const exposure = Math.min(
                  1,
                  (8 * size) / Math.max(0.1, Math.hypot(px - ox, py - oy)),
                );
                context.beginPath();
                context.moveTo(px + (ox - px) * exposure, py + (oy - py) * exposure);
                context.lineTo(px, py);
                context.stroke();
              }
            }
            context.fillStyle = `rgba(255,227,174,${fade})`;
            context.beginPath();
            if (size < 1.4) context.arc(px, py, size, 0, Math.PI * 2);
            else {
              // A tumbling slab shows its incandescent seam as it turns.
              const angle = piece.seed * 8 + seconds * (piece.seed - 0.5) * 3;
              const ux = Math.cos(angle) * size;
              const uy = Math.sin(angle) * size;
              const thickness = 0.32 + 0.48 * Math.abs(Math.cos(angle * 1.6));
              const vx = -uy * thickness;
              const vy = ux * thickness;
              context.moveTo(px - ux, py - uy);
              context.lineTo(px + vx, py + vy);
              context.lineTo(px + ux * 1.4, py + uy * 1.4);
              context.lineTo(px - vx * 0.6, py - vy * 0.6);
              context.closePath();
              context.fillStyle = `rgba(232,131,67,${fade})`;
              context.fill();
              context.beginPath();
              context.moveTo(px - ux, py - uy);
              context.lineTo(px + vx, py + vy);
              context.lineTo(px + ux, py + uy);
              context.fillStyle = `rgba(255,232,174,${fade})`;
            }
            context.fill();
          }
          context.restore();
        }
        if (seconds > 0 && seconds < 18 && !renderer.reducedMotion && solid) {
          const returning = { ...effect, scale: Math.max(0.12, effect.contactScale * 0.9) };
          context.save();
          context.globalCompositeOperation = 'lighter';
          for (let j = 0; j < (renderer.qualityLevel === 2 ? 16 : 40); j++) {
            const landing = ejectaLanding(returning, j);
            const since = seconds * 0.75 - landing.age;
            if (since < 0 || since > 0.42) continue;
            const q = project(landing.position);
            if (!exposed(q)) continue;
            const p = screen(q);
            const fade = Math.sin((Math.PI * since) / 0.42) * (1 - seconds / 18);
            glowDisc(
              context,
              p[0],
              p[1],
              Math.max(1, radius * zoom * (0.012 + landing.seed * 0.018) * (1 + since * 3)),
              fade * 0.35,
            );
          }
          context.restore();
        }
        continue;
      }
      if (age < 0) {
        // Um RAF anterior à publicação do contato não deve repetir a queda.
        if (effect.event.removed?.startsWith('meteor-')) continue;
        if (!renderer.reducedMotion) {
          const drift = effect.obliquity || 0;
          const radial = Math.sqrt(Math.max(0, 1 - drift * drift));
          const point = effect.point.map(
            (n, k) => n * (1 - age * 1.7 * radial) + age * 1.7 * drift * (effect.tangent?.[k] || 0),
          );
          const q = project(point);
          if (isVisiblePoint(q)) {
            const head = screen(q);
            const altitude = (Math.hypot(...point) - 1) * body.radius;
            drawMeteorHead(
              context,
              head[0],
              head[1],
              sx - head[0],
              sy - head[1],
              Math.max(2, base * 0.12),
              now,
              false,
              entryStrength(body, altitude, effect.event.speed_kms),
              effect.sourceMaterial || effect.event.pre_contact?.projectile,
            );
          }
        }
        continue;
      }
      if (visibleContact && age < 0.45) {
        context.save();
        context.globalCompositeOperation = 'lighter';
        glowDisc(
          context,
          sx,
          sy,
          base * (2.5 + age * 7),
          Math.exp(-age * 10) * power * (renderer.reducedMotion ? 0.16 : 0.85),
        );
        context.restore();
      }
      // Curved pressure front: luminous rim plus soft condensation, never a screen ring.
      const air =
        material === 'gas'
          ? 1
          : 1 -
            Math.exp(-(body.environment?.dry_pressure_bar ?? (body.name === 'Terra' ? 1 : 0)) / 0.05);
      if (!renderer.reducedMotion && age > 0.03 && age < 15 && air > 0.01) {
        const fade = (1 - Math.exp(-age * 5)) * Math.exp(-age * 0.28) * Math.min(1, power) * air;
        const segments = renderer.qualityLevel === 2 ? 48 : 96;
        context.save();
        context.globalCompositeOperation = 'lighter';
        for (let layer = 0; layer < 2; layer++) {
          context.strokeStyle = layer
            ? `rgba(213,236,255,${fade * 0.44})`
            : `rgba(147,197,238,${fade * 0.12})`;
          context.lineWidth = Math.max(0.6, base * (layer ? 0.045 : 0.28));
          context.beginPath();
          let connected = false;
          for (let j = 0; j <= segments; j++) {
            const local = impactFront(effect, age, (j / segments) * Math.PI * 2);
            const q = project(local);
            if (!isVisiblePoint(q)) {
              connected = false;
              continue;
            }
            const [px, py] = screen(q);
            if (connected) context.lineTo(px, py);
            else context.moveTo(px, py);
            connected = true;
          }
          context.stroke();
        }
        context.restore();
      }
      // Local incandescent fireball fades into the plume; no full-screen flash.
      if (visibleContact && age < 3 && !renderer.reducedMotion) {
        context.save();
        context.globalCompositeOperation = 'lighter';
        const cooling = material === 'water' ? 6 : 1.8;
        glowDisc(
          context,
          sx,
          sy,
          base * (1.1 + Math.sqrt(age) * 1.7),
          Math.exp(-age * cooling) * Math.min(1, power) * 0.4,
        );
        context.restore();
      }
      if (!renderer.reducedMotion && material !== 'gas' && base >= 1 && age > 0 && age < 3.8) {
        drawEjectaCurtain(
          context,
          effect,
          age,
          material,
          base,
          project,
          screen,
          renderer.qualityLevel === 2,
        );
      }
      // Splashes flatten toward the limb. Dry sites kick up a few secondary grains.
      if (!renderer.reducedMotion && material !== 'gas' && age > 0.4 && age < 13) {
        context.save();
        const count = renderer.qualityLevel === 2 ? 24 : 72;
        for (let j = 0; j < count; j++) {
          const landing = ejectaLanding(effect, j);
          const t = age - landing.age;
          if (t < 0 || t > 1.1) continue;
          const q = project(landing.position.map((v) => v * 1.003));
          if (!isVisiblePoint(q)) continue;
          const p = screen(q);
          const fade = (1 - t / 1.1) * (0.3 + landing.seed * 0.4);
          if (material === 'water') {
            context.strokeStyle = `rgba(201,239,255,${fade})`;
            context.lineWidth = Math.max(0.5, base * 0.025);
            const ripple = Math.max(0.5, base * (0.025 + t * 0.18));
            context.beginPath();
            context.ellipse(
              p[0],
              p[1],
              ripple,
              ripple * Math.min(1, Math.abs(q[2])),
              Math.atan2(q[0], q[1]),
              0,
              Math.PI * 2,
            );
            context.stroke();
          } else {
            const frame = impactBasis(landing.position);
            context.fillStyle = `rgba(193,181,163,${fade})`;
            for (let grain = 0; grain < 4; grain++) {
              const bearing = 2 * Math.PI * randomImpact(j * 4 + grain);
              const lift = t * (0.75 + landing.seed - t * ejectaGravity(effect));
              if (lift <= 0) continue;
              const dust = project(
                frame.normal.map(
                  (n, k) =>
                    n * (1 + effect.scale * lift) +
                    effect.scale *
                      t *
                      0.9 *
                      (frame.tangent[k] * Math.cos(bearing) + frame.across[k] * Math.sin(bearing)),
                ),
              );
              if (!isVisiblePoint(dust)) continue;
              const [px, py] = screen(dust);
              context.beginPath();
              context.arc(px, py, Math.max(0.45, Math.min(2, base * 0.022)), 0, Math.PI * 2);
              context.fill();
            }
          }
        }
        context.restore();
      }
      const [, metal] = projectileMix(effect.sourceMaterial || effect.event.pre_contact?.projectile);
      // Actual 3D ballistic arcs with curvature and planet occlusion.
      if (!renderer.reducedMotion && material !== 'gas')
        for (
          let j = 0;
          j < Math.min(renderer.qualityLevel === 2 ? 48 : 240, Math.round(80 + 110 * power));
          j++
        ) {
          const debris = ejectaPosition(effect, age, j);
          if (!debris) continue;
          const q = project(debris.position);
          if (!isVisiblePoint(q)) continue;
          const [px, py] = screen(q);
          const water = material === 'water';
          const size = Math.max(0.45, Math.min(4, base * (0.01 + debris.seed ** 3 * 0.055)));
          // Only a fraction of rocky ejecta is melt. Fine droplets cool first.
          const heat = water
            ? 0
            : randomImpact(j + 230) * Math.exp(-age / (0.32 + debris.seed * 1.3 + metal * 0.94));
          context.save();
          if (heat > 0.17 || water) {
            context.globalCompositeOperation = water ? 'source-over' : 'lighter';
            context.strokeStyle = water
              ? `rgba(211,232,239,${0.32 * (1 - debris.progress)})`
              : `rgba(255,171,88,${heat * 0.72})`;
            context.lineWidth = Math.max(0.45, size * 0.65);
            const past = ejectaPosition(effect, age - (water ? 0.025 : 0.1 * heat), j);
            if (past) {
              const tail = project(past.position);
              if (isVisiblePoint(tail)) {
                context.beginPath();
                context.moveTo(...screen(tail));
                context.lineTo(px, py);
                context.stroke();
              }
            }
          }
          context.globalCompositeOperation = 'source-over';
          context.globalAlpha = 0.62 + 0.32 * debris.seed;
          const mineral = 120 + Math.floor(debris.seed * 57);
          context.fillStyle = water
            ? '#cfe8ed'
            : heat > 0.3
              ? '#ffbc79'
              : `rgb(${mineral + 12},${mineral + 4},${mineral - 6})`;
          context.beginPath();
          if (water || size < 1.15) context.arc(px, py, size, 0, Math.PI * 2);
          else {
            const spin = debris.seed * 8 + age * (debris.seed - 0.5) * 3;
            const dx = Math.cos(spin) * size;
            const dy = Math.sin(spin) * size;
            context.moveTo(px - dx - dy * 0.32, py - dy + dx * 0.32);
            context.lineTo(px + dx * 0.45 - dy * 0.56, py + dy * 0.45 + dx * 0.56);
            context.lineTo(px + dx, py + dy);
            context.lineTo(px + dy * 0.55, py - dx * 0.55);
            context.closePath();
          }
          context.fill();
          context.restore();
        }
    }
  }

  function drawOrbitalSunshade(context, body, x, y, radius, options) {
    const blocked = body.environment?.sunshade_percent;
    if (!(blocked > 0)) return;
    const scale = radius * (options.zoom || 1);
    const center = options.center || [0, 0];
    const view = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
    const light = options.light || [-0.8, 0.5, 0.3];
    const dx = dot3(light, view.slice(0, 3));
    const dy = -dot3(light, view.slice(3, 6));
    // Schematic separation keeps the reflector readable beside the illuminated globe.
    const angle = Math.hypot(dx, dy) > 0.02 ? Math.atan2(dy, dx) : -0.8;
    const size = Math.max(3, Math.min(50, scale * 0.27)) * (0.55 + 0.45 * Math.sqrt(blocked / 100));
    const orbit = scale + size * 1.5 + 2;
    context.save();
    context.translate(
      x - center[0] * scale + orbit * Math.cos(angle),
      y + center[1] * scale + orbit * Math.sin(angle),
    );
    context.rotate(angle + Math.PI / 2);
    const height = size * (0.26 + 0.38 * Math.abs(dot3(light, view.slice(6, 9))));
    const panels = 12;
    for (let i = 0; i < panels; i++) {
      const a = (i * 2 * Math.PI) / panels;
      const b = ((i + 1) * 2 * Math.PI) / panels;
      context.fillStyle = ['#ffda83', '#ffecc1', '#c18b57'][i % 3];
      context.strokeStyle = '#82684c';
      context.lineWidth = 0.65;
      context.beginPath();
      context.moveTo(0, -height * 0.45);
      context.lineTo(size * Math.cos(a), height * Math.sin(a));
      context.lineTo(size * Math.cos(b), height * Math.sin(b));
      context.closePath();
      context.fill();
      context.stroke();
    }
    context.strokeStyle = '#ffefc8';
    context.lineWidth = Math.max(1, size * 0.045);
    context.beginPath();
    context.moveTo(0, -height * 0.45);
    context.lineTo(0, -height * 1.4);
    context.stroke();
    context.restore();
  }
  function drawOrbitalMirrors(renderer, context, body, x, y, radius, options) {
    const gain = body.environment?.mirror_gain_percent;
    if (!(gain > 0)) return;
    const count = 2 * Math.ceil(gain / 100);
    const scale = radius * (options.zoom || 1);
    const orbit = Math.max(10, scale * 1.38);
    const size = Math.max(2.3, Math.min(14, scale * 0.083));
    const center = options.center || [0, 0];
    const view = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
    const phase =
      renderer.reducedMotion || options.comparison || options.bake
        ? 0
        : (options.now ?? visualNow()) * 0.00012;
    for (let i = 0; i < count; i++) {
      const angle = phase + (i * 2 * Math.PI) / count;
      const point = [Math.cos(angle), 0.8 * Math.sin(angle), 0.6 * Math.sin(angle)];
      const dx = orbit * dot3(point, view.slice(0, 3));
      const dy = orbit * dot3(point, view.slice(3, 6));
      if (dot3(point, view.slice(6, 9)) < 0 && Math.hypot(dx, dy) < scale + size) continue;
      context.save();
      context.translate(x + dx - center[0] * scale, y - dy + center[1] * scale);
      context.rotate(-0.42);
      context.fillStyle = '#92ddf3';
      context.fillRect(-size, -size * 0.58, size * 2, size * 1.16);
      context.strokeStyle = '#ffdfa2';
      context.lineWidth = 1;
      context.strokeRect(-size, -size * 0.58, size * 2, size * 1.16);
      context.strokeStyle = '#fff';
      context.beginPath();
      context.moveTo(-size * 0.7, size * 0.36);
      context.lineTo(size * 0.05, -size * 0.36);
      context.stroke();
      context.restore();
    }
  }
  function drawInfrastructure(renderer, context, body, x, y, radius, options) {
    if (radius < 8) return;
    const projects = options.spaceProjects || body.environment?.civilization?.space?.projects;
    if (!projects) return;
    // Display-time animation stays legible during slow simulation and pause, like clouds.
    // Comparison/baked views and reduced-motion preferences retain a fixed arrangement.
    const clock =
      renderer.reducedMotion || options.comparison || options.bake
        ? 0
        : (options.now ?? visualNow()) / 1000;
    const cameraMatrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
    const stellar = body.kind === 'star';
    if (stellar) {
      // The seed station is visible immediately; industrial modules grow with the works.
      if (projects.outpost)
        renderer.drawInfrastructure(context, { kind: 'planet' }, x, y, radius * 1.45, {
          ...options,
          spaceProjects: { satellites: 1 / 7, orbital: projects.industry || 0 },
        });
      if (projects.shipyard) {
        context.save();
        context.strokeStyle = '#ffd995';
        context.fillStyle = '#befff0';
        context.lineWidth = 2;
        const dockX = x + radius * 2.3;
        const dockY = y - radius * 0.7;
        context.strokeRect(dockX - 10, dockY - 6, 20, 12);
        for (let i = 0; i < 3; i++) {
          const sx = dockX + 16 + i * 10;
          const sy = dockY - i * 6;
          context.beginPath();
          context.moveTo(sx + 5, sy);
          context.lineTo(sx - 4, sy - 3);
          context.lineTo(sx - 4, sy + 3);
          context.closePath();
          context.fill();
        }
        context.restore();
      }
      const dyson = Math.max(0, Math.min(1, projects.dyson || 0));
      const collectors = Math.max(0, Math.min(1, projects.collectors || 0));
      if (!dyson && !collectors) return;
      // Broad industrial bands form a coherent sphere, rather than independent icons.
      const panels = [];
      const segments = radius > 80 ? 144 : 80;
      const phase = clock * 0.025;
      const projection = (v) =>
        [0, 1, 2].map((k) => v.reduce((sum, value, j) => sum + value * cameraMatrix[k * 3 + j], 0));
      const ringPoint = (angle, r, tilt, node, height = 0) => {
        const a = Math.cos(angle) * r;
        const b = Math.sin(angle) * r;
        const v = [
          a,
          b * Math.cos(tilt) - height * Math.sin(tilt),
          b * Math.sin(tilt) + height * Math.cos(tilt),
        ];
        return projection([
          v[0] * Math.cos(node) - v[1] * Math.sin(node),
          v[0] * Math.sin(node) + v[1] * Math.cos(node),
          v[2],
        ]);
      };
      const rings =
        dyson > 0
          ? [
              [0.15, 0.2],
              [1.2, 0.4],
              [1.2, 2.45],
              [1.2, 4.5],
            ]
          : [[0.15, 0.2]];
      for (let ring = 0; ring < rings.length; ring++) {
        const [tilt, node] = rings[ring];
        const completion =
          dyson > 0 ? (ring === 0 ? Math.max(collectors, dyson) : dyson) : collectors;
        const outer = 1.88 + ring * 0.045;
        const inner = outer - (dyson > 0 ? 0.19 : 0.1);
        const built = Math.floor(segments * completion);
        for (let j = 0; j < built; j++) {
          const a = (j / segments) * Math.PI * 2 + phase;
          const b = ((j + 0.985) / segments) * Math.PI * 2 + phase;
          const q = ringPoint((a + b) / 2, (inner + outer) / 2, tilt, node);
          if (q[2] < 0 && Math.hypot(q[0], q[1]) < 1.12) continue;
          const points = [
            ringPoint(a, inner, tilt, node),
            ringPoint(a, outer, tilt, node),
            ringPoint(b, outer, tilt, node),
            ringPoint(b, inner, tilt, node),
          ];
          const wall = [
            points[1],
            ringPoint(a, outer, tilt, node, -0.065),
            ringPoint(b, outer, tilt, node, -0.065),
            points[2],
          ];
          const ridge = j % 4 === 0;
          panels.push({
            depth: q[2],
            points,
            wall,
            ring,
            index: j,
            ridge,
            light: [ringPoint(a, inner + 0.025, tilt, node), ringPoint(b, inner + 0.025, tilt, node)],
            detail: [
              ringPoint((a + b) / 2, inner + 0.04, tilt, node),
              ringPoint((a + b) / 2, outer - 0.025, tilt, node),
            ],
          });
        }
      }
      panels.sort((a, b) => a.depth - b.depth);
      context.save();
      const face = (points, fill, stroke) => {
        context.beginPath();
        points.forEach((q, i) =>
          i
            ? context.lineTo(x + q[0] * radius, y - q[1] * radius)
            : context.moveTo(x + q[0] * radius, y - q[1] * radius),
        );
        context.closePath();
        context.fillStyle = fill;
        context.fill();
        context.strokeStyle = stroke;
        context.lineWidth = Math.max(0.35, radius * 0.0013);
        context.stroke();
      };
      const track = (points, color, width) => {
        context.beginPath();
        context.moveTo(x + points[0][0] * radius, y - points[0][1] * radius);
        context.lineTo(x + points[1][0] * radius, y - points[1][1] * radius);
        context.strokeStyle = color;
        context.lineWidth = width;
        context.stroke();
      };
      for (const p of panels) {
        face(p.wall, '#546775', '#9babb3');
        face(p.points, p.ridge ? '#b7b4a2' : p.index % 2 ? '#758694' : '#657886', '#d8ccaa');
        track(p.light, '#f5d78a', Math.max(0.6, radius * 0.003));
        if (radius > 45)
          track(p.detail, p.ridge ? '#e5dfc7' : '#344f67', Math.max(0.5, radius * 0.003));
      }
      context.restore();
      return;
    }
    /** @type {Array<[string,number,number,number]>} */
    const families = [
      ['satellites', 7, 1.3, 0.35],
      ['orbital', 4, 1.75, -0.55],
    ];
    if (!families.some(([type]) => (projects[type] || 0) > 0)) return;
    const points = [];
    const project = (angle, orbit, tilt) => {
      const v = [
        Math.cos(angle) * orbit,
        Math.sin(angle) * Math.sin(tilt) * orbit,
        Math.sin(angle) * Math.cos(tilt) * orbit,
      ];
      return [0, 1, 2].map((k) =>
        v.reduce((sum, value, j) => sum + value * cameraMatrix[k * 3 + j], 0),
      );
    };
    const visible = (q) => q[2] >= 0 || Math.hypot(q[0], q[1]) > 1.12;
    context.save();
    context.lineWidth = 0.6;
    for (const [type, max, orbit, tilt] of families) {
      const fraction = projects[type] || 0;
      if (fraction <= 0) continue;
      // Fine orbital tracks communicate depth, without drawing across the back of the globe.
      if (radius > 35) {
        context.strokeStyle = stellar ? '#eacb7130' : '#94d7f02b';
        context.beginPath();
        let pen = false;
        for (let j = 0; j <= 96; j++) {
          const q = project((j / 96) * Math.PI * 2, orbit, tilt);
          if (!visible(q)) {
            pen = false;
            continue;
          }
          const sx = x + q[0] * radius;
          const sy = y - q[1] * radius;
          if (pen) context.lineTo(sx, sy);
          else context.moveTo(sx, sy);
          pen = true;
        }
        context.stroke();
      }
      const count = Math.ceil(max * fraction);
      for (let i = 0; i < count; i++) {
        const angle =
          (i / max) * Math.PI * 2 +
          clock * (type === 'satellites' ? 0.22 : type === 'orbital' ? 0.1 : 0.045) +
          (type === 'dyson' ? (i % 3) * 0.25 : 0);
        const q = project(
          angle,
          orbit + (type === 'dyson' ? (i % 3) * 0.12 : 0),
          tilt + (type === 'dyson' ? ((i % 3) - 1) * 0.55 : 0),
        );
        if (visible(q))
          points.push({
            type,
            q,
            angle,
            size: Math.max(
              1.7,
              Math.min(type === 'orbital' ? 13 : 9, radius * (type === 'orbital' ? 0.055 : 0.035)),
            ),
          });
      }
    }
    points.sort((a, b) => a.q[2] - b.q[2]);
    const polygon = (vertices, fill, stroke) => {
      context.beginPath();
      vertices.forEach(([a, b], i) => (i ? context.lineTo(a, b) : context.moveTo(a, b)));
      context.closePath();
      context.fillStyle = fill;
      context.fill();
      if (stroke) {
        context.strokeStyle = stroke;
        context.stroke();
      }
    };
    for (const { type, q, angle, size } of points) {
      context.save();
      context.translate(x + q[0] * radius, y - q[1] * radius);
      context.rotate(-angle * 0.6);
      context.scale(size, size);
      context.lineWidth = 0.09;
      if (type === 'satellites') {
        // Small service bus, blue photovoltaic wings and an off-axis dish.
        context.strokeStyle = '#d0e5ee';
        context.beginPath();
        context.moveTo(-2.5, 0);
        context.lineTo(2.5, 0);
        context.stroke();
        for (const side of [-1, 1]) {
          const left = side < 0 ? -2.8 : 0.8;
          polygon(
            [
              [left, -0.65],
              [left + 2, -0.65],
              [left + 2, 0.65],
              [left, 0.65],
            ],
            '#23588b',
            '#83bfdf',
          );
          context.strokeStyle = '#639cc0';
          context.lineWidth = 0.04;
          for (let j = 1; j < 5; j++) {
            context.beginPath();
            context.moveTo(left + j * 0.4, -0.65);
            context.lineTo(left + j * 0.4, 0.65);
            context.stroke();
          }
          context.beginPath();
          context.moveTo(left, 0);
          context.lineTo(left + 2, 0);
          context.stroke();
        }
        polygon(
          [
            [-0.55, -0.7],
            [0.3, -0.7],
            [0.6, -0.35],
            [0.6, 0.65],
            [-0.55, 0.65],
          ],
          '#cbd9e2',
          '#f5fbff',
        );
        polygon(
          [
            [-0.55, -0.7],
            [0.3, -0.7],
            [0.3, -0.3],
            [-0.55, -0.3],
          ],
          '#f0ce83',
        );
        context.strokeStyle = '#cde4ef';
        context.lineWidth = 0.1;
        context.beginPath();
        context.moveTo(0, -0.6);
        context.lineTo(0, -1.3);
        context.stroke();
        context.beginPath();
        context.ellipse(0, -1.35, 0.5, 0.23, -0.3, 0, Math.PI * 2);
        context.fillStyle = '#e5f4f7';
        context.fill();
      } else if (type === 'orbital') {
        // Industrial station: a silver torus, central dock and wide radiator banks.
        context.strokeStyle = '#7697a7';
        context.lineWidth = 0.55;
        context.beginPath();
        context.ellipse(0, 0, 1.15, 0.72, 0, 0, Math.PI * 2);
        context.stroke();
        context.strokeStyle = '#e2f3ee';
        context.lineWidth = 0.12;
        context.beginPath();
        context.ellipse(0, -0.09, 1.15, 0.72, 0, 0, Math.PI * 2);
        context.stroke();
        for (const side of [-1, 1])
          for (let j = 0; j < 3; j++) {
            const left = side < 0 ? -3.3 : 1.5;
            const top = -1.05 + j * 0.72;
            polygon(
              [
                [left, top],
                [left + 1.8, top],
                [left + 1.8, top + 0.5],
                [left, top + 0.5],
              ],
              '#356f7d',
              '#9bd7cf',
            );
          }
        context.strokeStyle = '#dce9eb';
        context.lineWidth = 0.17;
        context.beginPath();
        context.moveTo(-1.6, 0);
        context.lineTo(1.6, 0);
        context.moveTo(0, -1.2);
        context.lineTo(0, 1.2);
        context.stroke();
        polygon(
          [
            [-0.35, -1],
            [0.35, -1],
            [0.35, 1],
            [-0.35, 1],
          ],
          '#d7e5e9',
          '#f6fcff',
        );
        context.fillStyle = '#8ff5db';
        context.beginPath();
        context.arc(0, 0, 0.2, 0, Math.PI * 2);
        context.fill();
      }
      context.restore();
    }
    context.restore();
  }

  const shortArc = (x) => Math.atan2(Math.sin(x), Math.cos(x));
  function diskPlayback(host, clip, time, now) {
    const seconds = Math.max(0, ((clip.pausedAt ?? now) - clip.start) / 1000);
    const { packets, from, opening, batch, contacts } = clip;
    const seed = packets.find((p) => p.group);
    const born = seed.born;
    const f = opening ? ease01(seconds / opening) : 1;
    const end = Math.max(from, Math.min(clip.to, born + seed.settle * 2.04));
    // Spend the first part of the shot on launch, where a fraction of an
    // orbit matters. Linear interpolation of days skips the entire plume.
    const unit = seed.period * 0.025;
    const age = (from - born + unit) * Math.pow((end - born + unit) / (from - born + unit), f) - unit;
    const clock = born + age;
    const tracks = new Map();
    for (const p of packets) {
      const elapsed = Math.max(0, age - (from - born));
      const drift =
        p.period * 0.11 * (1 - Math.exp(-elapsed / (p.period * 0.11))) + seconds * p.period * 0.055;
      const orbitTime = from + drift;
      const settle = ease01(age / (p.period * 0.48));
      const part = { ...p, orbitTime: clock + (orbitTime - clock) * settle };
      if (!p.group) {
        part.visibility = 1 - ease01((age / getCollisions().rainDuration(p) - 0.84) / 0.16);
        if (part.visibility < 0.001) continue;
      }
      tracks.set(p.body_id, part);
    }
    const phase = (p) => p.mean + (2 * Math.PI * p.orbitTime) / p.period;
    let flash;
    for (let i = 0; i < contacts.length; i++) {
      const c = contacts[i];
      const a = tracks.get(c.survivor);
      const b = tracks.get(c.id);
      const t = (seconds - opening - i * clip.interval) / clip.interval;
      if (t <= 0) break;
      if (!a || !b) continue;
      const total = a.chunk_radius ** 3 + b.chunk_radius ** 3;
      const share = b.chunk_radius ** 3 / total;
      const gap = shortArc(phase(b) - phase(a));
      const sign = Math.sign(gap) || 1;
      const radii = a.chunk_radius + b.chunk_radius;
      // A small radial offset produces a glancing contact. Keep the actual
      // centre distance at first touch equal to the sum of both radii.
      const offset = (randomImpact(debrisSeed(b) + 7) - 0.5) * 1.08;
      const limit =
        2 * Math.asin(Math.min(1, (radii * Math.sqrt(1 - offset * offset)) / (a.a + b.a)));
      // Slow the presentation near contact without bringing either rock
      // to a stop just before the two surfaces meet.
      const approach = Math.min(1, t / 0.48);
      const brake = Math.min(0.65, radii / Math.max(radii, a.a * Math.abs(gap)));
      const touch = ease01(approach) * (1 - brake) + approach * approach * brake;
      const compression = ease01((t - 0.48) / 0.1);
      const merge = ease01((t - 0.53) / 0.3);
      const separation =
        (gap * (1 - touch) + sign * limit * touch) * (1 - 0.23 * compression) * (1 - merge);
      a.mean += share * (gap - separation);
      b.mean -= (1 - share) * (gap - separation);
      const radius = a.a + (b.a - a.a) * share;
      const miss = offset * radii * touch * (1 - merge);
      a.a += (radius - a.a) * touch - share * miss;
      b.a += (radius - b.a) * touch + (1 - share) * miss;
      a.chunk_radius = Math.cbrt(total * (1 - share + share * merge));
      b.chunk_radius = Math.cbrt(total * share * (1 - merge));
      if (merge >= 1) tracks.delete(b.body_id);
      if (t >= 1) continue;
      const theta = phase(a);
      const tangent = a.v.map(
        (v, k) =>
          (v * Math.cos(theta) - a.u[k] * Math.sin(theta)) * Math.sqrt(1 - offset * offset) +
          sign * offset * (a.u[k] * Math.cos(theta) + v * Math.sin(theta)),
      );
      const position = debrisFlight(a, clock);
      const progress = 0.46 + ((t - 0.48) * 0.54) / 0.52;
      flash = { ...c, position, tangent, approach_sign: -sign, progress, attached: true, merge };
      const heat = ease01((t - 0.48) / 0.05) * (1 - ease01((t - 0.55) / 0.45));
      a.contactHeat = heat;
      b.contactHeat = heat;
      a.strain = b.strain =
        (compression - 0.26 * ease01((t - 0.57) / 0.1)) * (1 - ease01((t - 0.63) / 0.32));
      a.axis = b.axis = tangent;
      break;
    }
    const handoff = ease01((seconds - opening - contacts.length * clip.interval) / 2.5);
    const live = host.impact_disk || [];
    if (handoff > 0 && clip.handoffTime == null) {
      clip.handoffTime = time;
      clip.handoffSeconds = seconds;
    }
    if (handoff > 0)
      for (const p of tracks.values()) {
        const target = live.find((q) => q.body_id === p.body_id);
        const destination = target
          ? debrisFlight(target, time)
          : clip.moon?.id === p.body_id
            ? clip.moon.position
            : null;
        if (!destination) {
          p.a += (0.96 - p.a) * handoff;
          p.mean += 3 * handoff ** 2;
          p.fall = handoff;
          p.chunk_radius *= 1 - handoff ** 4;
          continue;
        }
        const theta = Math.atan2(dot3(destination, p.v), dot3(destination, p.u));
        // Unwrap the destination across the angular seam as the physical
        // catalogue advances independently of the slow presentation.
        const travel =
          2 *
          Math.PI *
          ((time - clip.handoffTime) / (target?.period || clip.moon.period) -
            (seconds - clip.handoffSeconds) * 0.055);
        p.mean += (shortArc(theta - phase(p) - travel) + travel) * handoff;
        p.a += (Math.hypot(...destination) / (p.radius_scale || 1) - p.a) * handoff;
        p.chunk_radius += ((target?.chunk_radius || clip.moon.radius) - p.chunk_radius) * handoff;
      }
    return {
      disk: [...live.filter((p) => p.batch !== batch), ...tracks.values()],
      clock,
      flash,
      done: handoff >= 1,
    };
  }

  function projectileImage(renderer, body, options) {
    if (renderer.projectileSprite?.id === body.id) return renderer.projectileSprite;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const context = canvas.getContext?.('2d');
    if (!context || !renderer.available) return null;
    renderer.draw(context, { ...body, impact_disk: [] }, 128, 128, 112, {
      ...options,
      comparison: true,
      fragmentHeat: 0,
      pixelRatio: 1,
    });
    renderer.projectileSprite = { id: body.id, canvas };
    return renderer.projectileSprite;
  }
  function drawGenesis(renderer, context, body, bodies, x, y, radius, options) {
    options = { ...options, encounter: true };
    const cameraMatrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
    const project = (p) => [0, 1, 2].map((k) => dot3(p, cameraMatrix.slice(k * 3, k * 3 + 3)));
    const disk = options.disk || body.impact_disk || [];
    const time = options.time || 0;
    const batches = new Set(disk.map((p) => p.batch));
    const oldDisk = (body.impact_disk || []).filter((p) => !batches.has(p.batch));
    const displayed = {
      ...body,
      impact_disk: [...oldDisk, ...disk]
        .filter((p) => p.lunar || !p.group || time - p.born < p.condense)
        .map((p) => ({ ...p, orbitTime: options.orbitTime })),
    };
    const companions = [];
    const shards = [];
    const age = options.contactSeconds;
    if (options.newborn) {
      const { body: moon, position, blend, push } = options.newborn;
      const i = displayed.impact_disk.findIndex((p) => p.body_id === moon.id);
      if (i >= 0) {
        // Replace only the presentation copy. Interpolating along the orbital
        // plane keeps the hot satellite above the surface during the handoff.
        const [p] = displayed.impact_disk.splice(i, 1);
        const start = debrisFlight(p, time);
        const angle = (q) => Math.atan2(dot3(q, p.v), dot3(q, p.u));
        const delta = angle(position) - angle(start);
        const phase = angle(start) + shortArc(delta) * blend;
        const distance = Math.hypot(...start) * (1 - blend) + Math.hypot(...position) * blend;
        const q = project(
          blend === 1
            ? position
            : p.u.map((v, k) => distance * (v * Math.cos(phase) + p.v[k] * Math.sin(phase))),
        );
        const perspective = 1 / (1 - (push * Math.min(q[2], 4)) / 8);
        q[0] *= perspective;
        q[1] *= perspective;
        const heat = Math.max(0, Math.min(1, ((moon.environment?.temperature_k || 0) - 900) / 1400));
        companions.push({
          body: moon,
          q,
          size: ((radius * moon.radius) / body.radius) * perspective,
          heat: heat * 0.63,
        });
      }
    }
    if (age == null) options = { ...options, approachBodies: bodies };
    if (
      options.thermalStart &&
      body.environment &&
      !body.environment.impact_thermal &&
      age >= 0 &&
      age < 10
    ) {
      const t = ease01(age / 10);
      displayed.environment = {
        ...body.environment,
        temperature_k: Math.exp(
          Math.log(Math.max(1, options.thermalStart.temperature)) * (1 - t) +
            Math.log(Math.max(1, body.environment.temperature_k)) * t,
        ),
        impact_dust:
          options.thermalStart.dust +
          ((body.environment.impact_dust || 0) - options.thermalStart.dust) * t,
      };
    }
    for (const source of bodies.filter(
      (b) =>
        b.id === options.departing ||
        (b.parent === body.id &&
          !b.debris &&
          (b.disruptive ||
            (b.impact_origin && (b.impact_origin.birth_a || !batches.has(b.impact_origin.batch))))),
    )) {
      // During accelerated playback the final satellite follows the last
      // displayed nucleus. Its physical longitude belongs to a different clock.
      if (options.lunarSequence?.disk.some((p) => p.batch === source.impact_origin?.batch)) continue;
      const q = project(
        source.position.map((v, k) => ((v - body.position[k]) * KM_PER_AU) / body.radius),
      );
      companions.push({ body: source, q, size: (radius * source.radius) / body.radius });
    }
    if (
      options.projectile &&
      !renderer.sceneImpacts(body, options).at(-1)?.projectile &&
      age >= 0 &&
      age < 2.5 &&
      !renderer.reducedMotion
    ) {
      const image = renderer.projectileImage(options.projectile, options);
      if (image) {
        const normal = options.contactNormal || [1, 0, 0];
        const effect = renderer.sceneImpacts(body, options).at(-1);
        const tangent = effect?.tangent
          ? surfaceToWorld(body, effect.tangent, effect.event.time)
          : disk[0]?.v || impactBasis(normal).tangent;
        for (let i = 0; i < 12; i++) {
          const piece = giantShard(
            normal,
            tangent,
            options.projectile.radius / body.radius,
            age,
            i,
            effect?.obliquity,
          );
          shards.push({
            ...piece,
            index: i,
            q: project(piece.position),
            image: image.canvas,
            size: ((radius * options.projectile.radius) / body.radius) * (1 - ease01(age / 3) * 0.55),
          });
        }
      }
    } else renderer.projectileSprite = null;
    const formedGroups = new Map();
    for (const packet of disk)
      if (packet.group && !formedGroups.has(packet.batch + ':' + packet.group))
        formedGroups.set(packet.batch + ':' + packet.group, packet);
    for (const packet of formedGroups.values()) {
      const group = packet.group;
      if (packet.lunar || time - packet.born < packet.condense) continue;
      const moon = bodies.find(
        (b) =>
          b.parent === body.id &&
          !b.debris &&
          (b.impact_origin
            ? b.impact_origin.batch === packet.batch && b.impact_origin.group === group
            : b.id === packet.batch + '-' + group * 8),
      );
      if (!moon) continue;
      const heat = moon.environment?.impact_thermal
        ? Math.max(0, Math.min(1, (moon.environment.temperature_k - 1400) / 600))
        : 0.16 *
          Math.exp(-(time - packet.born - packet.condense) / Math.max(1, packet.condense * 0.08));
      companions.push({
        body: { ...moon, rotation_period_days: packet.period },
        q: project(debrisFlight({ ...packet, orbitTime: options.orbitTime }, time)),
        size: (radius * moon.radius) / body.radius,
        heat,
        materialTime: options.orbitTime ?? time,
      });
    }
    const paint = (c) => {
      const cx = x + c.q[0] * radius;
      const cy = y - c.q[1] * radius;
      if (c.heat > 0.02 && !renderer.reducedMotion) {
        context.save();
        context.globalCompositeOperation = 'lighter';
        glowDisc(context, cx, cy, Math.max(4, c.size * 4), c.heat * 0.5);
        context.restore();
      }
      renderer.draw(context, c.body, cx, cy, Math.max(2, c.size), {
        ...options,
        time: c.materialTime ?? time,
        rotationTime: undefined,
        comparison: c.body.id !== options.departing,
        replayImpact: undefined,
        fragmentHeat: c.body.environment?.impact_thermal ? 0 : c.heat || 0,
        disk: undefined,
        lunarSequence: undefined,
      });
    };
    const shatter = (c) => {
      const cx = x + c.q[0] * radius;
      const cy = y - c.q[1] * radius;
      context.save();
      context.translate(cx, cy);
      context.rotate(c.spin);
      context.globalAlpha = c.fade;
      const path = () => {
        context.beginPath();
        c.polygon.forEach((p, i) =>
          i
            ? context.lineTo(p[0] * c.size, p[1] * c.size)
            : context.moveTo(p[0] * c.size, p[1] * c.size),
        );
        context.closePath();
      };
      path();
      context.clip();
      context.beginPath();
      context.arc(0, 0, c.size, 0, Math.PI * 2);
      context.clip();
      const extent = (c.size * 256) / 112;
      context.drawImage(c.image, -extent / 2, -extent / 2, extent, extent);
      context.globalCompositeOperation = 'lighter';
      context.strokeStyle = `rgba(255,172,81,${Math.min(0.5, age * 0.8)})`;
      context.lineWidth = Math.max(0.55, c.size * 0.015);
      path();
      context.stroke();
      context.restore();
    };
    for (const c of companions.filter((c) => c.q[2] < 0)) paint(c);
    for (const c of shards.filter((c) => c.q[2] < 0)) shatter(c);
    renderer.draw(context, displayed, x, y, radius, options);
    for (const c of companions.filter((c) => c.q[2] >= 0)) paint(c);
    for (const c of shards.filter((c) => c.q[2] >= 0)) shatter(c);
    renderer.drawImpactOverlay(context, body, x, y, radius, options);
    context.save();
    context.font = '11px system-ui';
    context.fillStyle = '#d9e4e9';
    if (!options.cinematic && (age == null || age > 12))
      for (const c of companions) {
        if (c.q[2] < 0 && Math.hypot(c.q[0], c.q[1]) < 1) continue;
        const px = x + c.q[0] * radius + c.size + 10;
        context.textAlign = px > x * 1.65 ? 'right' : 'left';
        context.fillText(
          c.body.name,
          px > x * 1.65 ? x + c.q[0] * radius - c.size - 10 : px,
          y - c.q[1] * radius + 4,
        );
      }
    context.restore();
  }
  // Uma única projeção para a rocha e o plasma. A escala da distância fica
  // fixa durante todo o lançamento, inclusive quando começa a incandescência.
  function meteorFrame(renderer, body, meteor, options) {
    const time = options.time || 0;
    const spin = options.rotationTime ?? renderer.rotationTime(body, time);
    const camera = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
    const relative = meteor.position.map((v, k) => v - body.position[k]);
    const velocity = meteor.velocity.map((v, k) => v - body.velocity[k]);
    const project = (offset, at) => {
      const world = surfaceToWorld(body, worldToSurface(body, offset, at), spin);
      return [0, 3, 6].map((i) => dot3(world, camera.slice(i, i + 3)));
    };
    const speed = Math.hypot(...velocity);
    if (!meteor.id?.startsWith('meteor-') || !body.environment?.dry_pressure_bar || !speed) {
      const point = project(
        relative.map((v) => (v * KM_PER_AU) / body.radius),
        time,
      );
      return {
        point,
        direction: project(unit3(velocity), time),
        strength: incomingStrength(body, meteor),
        visible: isVisiblePoint(point),
      };
    }

    // Um segundo de voo na velocidade inicial corresponde a um raio na tela.
    // O relógio e os vetores da simulação permanecem intactos.
    if (!renderer.entryDistances.has(meteor.id)) {
      const daysPerSecond = Math.min(0.1, options.daysPerSecond || 0.1);
      renderer.entryDistances.set(meteor.id, Math.max(1, speed * KM_PER_AU * daysPerSecond));
    }
    const distanceScaleKm = renderer.entryDistances.get(meteor.id);
    const gapKm = (offset) =>
      Math.max(0, Math.hypot(...offset) * KM_PER_AU - body.radius - meteor.radius);
    const projectFlight = (offset, at) => {
      const distance = 1 + gapKm(offset) / distanceScaleKm;
      return project(unit3(offset), at).map((v) => v * distance);
    };
    const altitudeKm = gapKm(relative);
    const speedKms = auPerDayToKmPerSecond(speed);
    const ignition = dot3(relative, velocity) < 0 ? ease01(1 - altitudeKm / distanceScaleKm) : 0;
    const strength = Math.max(
      entryStrength(body, altitudeKm, speedKms),
      ignition * entryStrength(body, 0, speedKms),
    );
    const point = projectFlight(relative, time);
    // Diferenciar a mesma projeção inclui a rotação aparente no globo travado.
    const stepDays = Math.min(1e-6, (0.001 * distanceScaleKm) / (speed * KM_PER_AU));
    const previous = projectFlight(
      relative.map((v, k) => v - velocity[k] * stepDays),
      time - stepDays,
    );
    const direction = unit3(point.map((v, k) => v - previous[k]));
    return { point, direction, strength, visible: isVisiblePoint(point) };
  }

  function drawIncoming(renderer, context, body, bodies, x, y, radius, options) {
    const now = options.now ?? visualNow();
    const scale = radius * (options.zoom || 1);
    const center = options.center || [0, 0];
    for (const meteor of bodies.filter(
      (b) => b.parent === body.id && (b.kind === 'asteroid' || b.kind === 'comet'),
    )) {
      const { point: q, direction, strength, visible } = meteorFrame(renderer, body, meteor, options);
      if (Math.hypot(...q) > 80 || !visible) continue;
      drawMeteorHead(
        context,
        x + (q[0] - center[0]) * scale,
        y - (q[1] - center[1]) * scale,
        direction[0],
        -direction[1],
        Math.max(1.4, (scale * meteor.radius) / body.radius),
        now,
        renderer.reducedMotion,
        strength,
        meteor,
      );
    }
  }

  /**
   * @typedef {object} DustSample
   * @property {number[]} q
   * @property {number} short
   * @property {number} opacity
   * @property {boolean} hot
   * @property {number} [angle]
   * @property {number} [long]
   * @property {number} [halo]
   * @property {{offset:number[], heat:number}} [thread]
   */

  // One small procedural sprite per material, reused for every dust parcel.
  // Its opacity carries grainy, irregular density; there is no opaque fog or shadow.
  function debrisDustSprite(renderer, hot) {
    const key = hot ? 'hot' : 'mineral';
    renderer.debrisSprites ??= new Map();
    if (renderer.debrisSprites.has(key)) return renderer.debrisSprites.get(key);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const context = canvas.getContext?.('2d');
    if (!context?.createImageData || !context.putImageData) return null;
    const image = context.createImageData(64, 64);
    const color = hot ? [255, 168, 88] : [208, 195, 174];
    // Correlated density at three scales keeps stretched wisps from
    // looking like a row of identical feathered discs.
    const lattice = Float32Array.from({ length: 1024 }, (_, i) => randomImpact(i + (hot ? 43 : 731)));
    const cloudNoise = (u, v) => {
      const i = Math.floor(u);
      const j = Math.floor(v);
      const t = ease01(u - i);
      const s = ease01(v - j);
      const key = i + j * 31;
      const row = (k) => lattice[k & 1023] * (1 - t) + lattice[(k + 1) & 1023] * t;
      return row(key) * (1 - s) + row(key + 31) * s;
    };
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 64; x++) {
        const u = (x - 31.5) / 31.5;
        const v = (y - 31.5) / 31.5;
        const r = u * u + v * v;
        const eddy = cloudNoise(u * 3, v * 3);
        const detail = cloudNoise(u * 7 + eddy * 2, v * 7 - eddy * 2);
        const cloud =
          0.24 + 0.48 * eddy + 0.47 * detail + 0.22 * cloudNoise(u * 17 - detail, v * 17 + eddy);
        const grain = 0.72 + 0.28 * randomImpact(x + y * 64 + 581);
        const alpha = Math.max(0, 1 - r) ** 2 * cloud * grain;
        const offset = (y * 64 + x) * 4;
        for (let k = 0; k < 3; k++) image.data[offset + k] = color[k];
        image.data[offset + 3] = Math.round(alpha * 255);
      }
    context.putImageData(image, 0, 0);
    renderer.debrisSprites.set(key, canvas);
    return canvas;
  }
  // Coordinates in this list are in projected host radii. Both Canvas passes
  // share it, including the depth order where the orbital disk crosses the arm.
  function impactCloud(renderer, body, options, effects, scale, frameScale) {
    const parcels = [];
    const plates = [];
    const matrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
    const project = (p) => [
      matrix[0] * p[0] + matrix[1] * p[1] + matrix[2] * p[2],
      matrix[3] * p[0] + matrix[4] * p[1] + matrix[5] * p[2],
      matrix[6] * p[0] + matrix[7] * p[1] + matrix[8] * p[2],
    ];
    if (!renderer.reducedMotion)
      for (const effect of effects) {
        const seconds = impactElapsed(effect, options.now ?? visualNow()) / 1000;
        if (
          !effect.armPaths?.length ||
          seconds <= 0 ||
          seconds >= 14 ||
          !giantSolidEjecta(effect, renderer.impactMaterial(body, effect.point, effect.event))
        )
          continue;
        const spin = options.rotationTime ?? renderer.rotationTime(body, options.time || 0);
        const rows = [0, 3, 6].map((i) => worldToSurface(body, matrix.slice(i, i + 3), spin));
        const view = (p) => rows.map((row) => dot3(row, p));
        const volume =
          renderer.available && effect === effects.at(-1) && options.giantVapor !== false;
        renderer.drawImpactArm(
          effect,
          seconds,
          scale,
          frameScale,
          options.center || [0, 0],
          view,
          volume,
          parcels,
          plates,
        );
      }
    if (body.impact_disk?.length && scale >= 12)
      renderer.orbitalDust(body, options.debrisTime ?? options.time ?? 0, scale, project, parcels);
    parcels.sort((a, b) => a.q[2] - b.q[2]);
    return { parcels, plates };
  }
  function drawImpactArm(
    renderer,
    effect,
    seconds,
    scale,
    frameScale,
    center,
    project,
    volume,
    parcels,
    plates,
  ) {
    const inHostFrame = (q) => q.map((v, k) => v * frameScale + (center[k] || 0) * (1 - frameScale));
    const strength =
      ease01((effect.obliquity - 0.02) / 0.32) *
      ease01(seconds / 1.1) *
      (1 - ease01((seconds - 9) / 5));
    const across = cross3(effect.point, effect.tangent);
    const count = renderer.qualityLevel > 1 ? 48 : 96;
    const age = ease01((seconds - 1) / 5);
    for (const path of effect.armPaths) {
      if (path.plate) {
        const pose = crustPose(path, seconds, effect.contactScale);
        if (pose) {
          const atlas = crustAtlas(effect);
          const axis = project(pose.axis);
          const face = project(pose.cross);
          const edge = project(pose.thickness);
          const q = project(pose.position);
          // The support of the elliptical cross-section retains the thickness of
          // a slab seen edge-on. Both renderers use this same projected basis.
          const f = axis[0] * face[1] - axis[1] * face[0];
          const e = axis[0] * edge[1] - axis[1] * edge[0];
          const width = Math.hypot(f, e) || 1;
          const cross = face.map((v, k) => (v * f + edge[k] * e) / width);
          const piece = { ...pose, axis, cross, q, atlas, frameScale };
          if (volume && pose.handoff < 1) plates.push(piece);
          const opacity = (volume ? pose.handoff : 1) * (1 - ease01((seconds - 10) / 4));
          if (opacity > 0) parcels.push({ q: inHostFrame(q), piece, opacity });
        }
      }
      if (!strength) continue;
      let previous;
      for (let i = 0; i < count; i++) {
        const rank = i / count;
        const band = streamBand(path.profile, rank);
        const lag = seconds - 0.12 - rank * 6.2;
        const flight = armFlight(lag, band.lead);
        const sample = armSample(path, flight);
        if (!sample) continue;
        const seed = randomImpact(path.seed + Math.round(rank * 96));
        const spread = ease01(flight / 3) * (0.035 + 0.08 * effect.contactScale);
        const rough = spread * 0.48 * Math.sin(rank * 19 + path.seed);
        const side = spread * (0.37 * Math.sin(rank * 29 + path.seed) + 0.26 * (seed - 0.5));
        const q = inHostFrame(
          project(sample.position.map((v, k) => v * (1 + rough) + across[k] * side)),
        );
        if (Math.hypot(...q) < frameScale * 0.99) continue;
        const tangent = project(sample.tangent);
        const sky = Math.hypot(tangent[0], tangent[1]);
        const follows = path.plate ? rank - path.plate.rank : 1;
        const wake = follows >= 0 && follows < 0.12 ? 1 - ease01(follows / 0.12) : 0;
        const width =
          (0.045 + 0.115 * effect.contactScale) *
          frameScale *
          (0.9 + 0.15 * seed) *
          (1 - 0.56 * wake);
        const shear = age * band.gap;
        const short = Math.max(0.65 / scale, width * (1 - 0.61 * shear));
        const long = short + sky * width * (1.15 + 1.7 * shear + 0.8 * wake);
        const opening = path.plate ? 0.12 + 0.88 * ease01(Math.abs(follows) / 0.041) : 1;
        const density = ((1 - age) * 0.77 + age * band.density) * opening;
        const opacity =
          strength *
          ease01(flight / 0.26) *
          (1 - ease01((rank - 0.88) / 0.12)) *
          density *
          (path.kind === 'orbit'
            ? 0.9
            : path.kind === 'inner'
              ? 0.55
              : path.kind === 'escape'
                ? 0.32
                : 0.6);
        // Stretch each wisp across the projected sample spacing. Keep real
        // gaps between streams and cool the grains at slightly different times.
        const item = {
          q,
          angle: Math.atan2(-tangent[1], tangent[0]),
          short,
          long,
          opacity,
          hot: flight < 1.15 + seed * 0.95,
        };
        if (previous && previous.i === i - 1) {
          const dx = q[0] - previous.item.q[0];
          const dy = q[1] - previous.item.q[1];
          const span = Math.min(width * 5, Math.hypot(dx, dy) * 1.35);
          for (const w of [previous.item, item])
            if (span > w.long) {
              w.long = span;
              w.angle = Math.atan2(-dy, dx);
            }
        }
        previous = { i, item };
        parcels.push(item);
        // A diffuse wake surrounds a much thinner stream of suspended melt.
        item.halo = short * 2.45;
        // Incandescent striae peel away from the vapor. Both transverse
        // displacements are in the collision frame before projection.
        const roll = rank * 32 + path.seed + flight * 1.6;
        const swirl = project(
          sample.position.map((v, k) => v * 0.53 * Math.cos(roll) + across[k] * Math.sin(roll)),
        );
        item.thread = {
          offset: swirl.map((v) => v * short * 0.81),
          heat: (0.42 + 0.58 * seed) * Math.exp(-flight * 0.29),
        };
        // Chunks are carried by the same parcels as the hot wake. Sample
        // persistent ranks so the largest pieces survive changes in detail.
        const rankId = Math.round(rank * 96);
        const stone = randomImpact(path.seed + rankId + 251);
        if (stone > 0.39 && rankId % 2 === 0 && opening > 0.5) {
          item.chip = width * (0.13 + 0.45 * stone ** 4);
          item.spin = stone * 12 + flight * (0.3 + seed) * (rankId % 4 ? 1 : -1);
        }
        item.short *= 0.64 + 0.33 * seed;
      }
    }
  }
  function orbitalDust(renderer, body, time, scale, project, parcels) {
    const samples = renderer.qualityLevel > 1 ? 20 : renderer.qualityLevel > 0 ? 30 : 44;
    const strands = renderer.qualityLevel > 1 ? 3 : 5;
    for (const packet of body.impact_disk) {
      const age = Math.max(0, time - packet.born);
      const a = debrisStructure(packet, body.impact_disk, time);
      const heat = Math.exp(-age / packet.settle);
      const remaining = 1 - a.fraction;
      const birth = 1 - Math.exp(-age / (packet.period * 0.025));
      if (remaining < 0.01 || birth < 0.01) continue;
      const turns = age / packet.period;
      const spread = 1 - Math.exp(-turns);
      const dispersion = packet.obliquity == null ? 1 : 0.2 + 0.8 * (1 - Math.exp(-turns / 0.6));
      const length =
        (packet.lunar ? 0.38 + 2.18 * Math.sqrt(spread) : 0.08 + 1.9 * spread) * remaining;
      const normal = cross3(packet.u, packet.v);
      const seed = packet.mean + (packet.born / packet.period) * 2 * Math.PI;
      const delta = Math.atan2(Math.sin(a.mean - packet.mean), Math.cos(a.mean - packet.mean));
      const collected = { ...packet, mean: packet.mean + delta * a.fraction };
      const profile = streamProfile(debrisSeed(packet));
      // Diffusion redistributes a finite amount of material. Do not brighten
      // every sample as the same packet spreads over a larger area.
      const cloud = packet.lunar ? heat * ease01(turns / 1.35) * remaining * 0.36 : 0;
      const column = packet.lunar
        ? Math.min(1.3, (packet.chunk_radius || 0.07) / 0.095) * ease01(turns / 0.32)
        : 1;
      const shear = 1 - Math.exp(-turns * 0.7);
      for (let strand = 0; strand < strands; strand++) {
        const lane = strand / (strands - 1) - 0.5;
        /** @type {DustSample[]} */
        const line = [];
        for (let j = 0; j <= samples; j++) {
          const rank = j / samples;
          const t = rank - 0.5;
          const band = streamBand(profile, rank);
          const offset = t * length;
          const laneDrift = packet.lunar ? -lane * 2.8 * shear * remaining : 0;
          const world = debrisFlight(
            collected,
            time,
            offset + laneDrift - 0.32 * spread * band.lead * remaining,
          );
          const wave = Math.sin(offset * 4 + seed * 2.3);
          const radial =
            (lane * (packet.group ? 0.12 : 0.2) * remaining + wave * 0.014) * birth +
            cloud * (lane * 0.28 + t * 0.32);
          const height =
            (Math.sin(offset * 7 + seed + strand) * 0.014 + lane * 0.034) * birth * remaining +
            cloud * (lane * 0.55 + Math.sin(offset * 3 + seed) * 0.12);
          const p = world.map((v, k) => v * (1 + radial) + normal[k] * height);
          const density =
            (0.25 + 0.75 * band.density) *
            (1 - 0.9 * band.gap * spread) *
            Math.sin((Math.PI * (j + 0.5)) / (samples + 1));
          const width =
            (0.05 + ((packet.a * length) / samples) * 0.6) *
            (1 + 0.22 * wave) *
            (packet.lunar ? 1 + 0.85 * Math.exp(-turns * 3) : 1);
          const opacity = packet.lunar
            ? 0.17 * column * birth * remaining * density * (0.8 + 0.2 * dispersion) * (5 / strands)
            : (packet.group ? 0.1 : 0.14) *
              dispersion *
              birth *
              remaining *
              density *
              (44 / samples) *
              (5 / strands);
          line.push({
            q: project(p),
            short: width * (1 - 0.48 * shear * band.gap),
            opacity,
            hot: heat > 0.12 + 0.29 * randomImpact(j + strand * 97 + seed),
          });
        }
        // Adjacent samples already include the curvature and thickness of this lane.
        // Their 3-D separation bounds the length, even when the flow points at us.
        for (let j = 0; j <= samples; j++) {
          const item = line[j];
          const prev = line[Math.max(0, j - 1)].q;
          const next = line[Math.min(samples, j + 1)].q;
          const dx = next[0] - prev[0];
          const dy = next[1] - prev[1];
          const dz = next[2] - prev[2];
          const sky = Math.hypot(dx, dy);
          item.angle = Math.atan2(-dy, dx);
          item.long =
            item.short + Math.min(sky, (item.short * 1.8 * sky) / (Math.hypot(sky, dz) || 1));
          if (packet.lunar) {
            const area = item.long * item.short;
            item.opacity *= (packet.visibility ?? 1) * Math.min(1.7, (0.014 * (44 / samples)) / area);
            // In the inner torus a thin luminous midplane remains beneath the
            // spreading vapor. Differential rotation winds the hot knots into arcs.
            if (!packet.group && strand === Math.floor(strands / 2) && turns > 0.18) {
              const phase =
                seed + (j / samples) * 9 + ((packet.orbitTime ?? time) * 2) / packet.period;
              const crest = 0.5 + 0.5 * Math.sin(phase + 0.75 * Math.sin(phase * 2.1));
              item.halo = item.short * (2.5 + crest);
              item.thread = { offset: [0, 0, 0], heat: (0.45 + 1.3 * crest ** 2) * heat };
              item.opacity *= 1 + 1.75 * heat * ease01((turns - 0.18) / 0.7);
            }
          }
          parcels.push(item);
        }
      }
      const flow = !renderer.reducedMotion && lunarFlow(packet, a, time);
      if (flow) {
        const count = samples * 2;
        for (let arm = 0; arm < 2; arm++) {
          let prev = project(lunarSpiral(packet, flow, arm, 0));
          for (let j = 1; j <= count; j++) {
            const t = j / count;
            const next = project(lunarSpiral(packet, flow, arm, t));
            const dx = next[0] - prev[0];
            const dy = next[1] - prev[1];
            const ripple = Math.sin(t * 24 + flow.phase * 1.5 + arm);
            const width = Math.max(
              0.8 / scale,
              flow.span * (0.035 + 0.093 * t) * (0.95 + 0.24 * ripple),
            );
            const fleck = randomImpact(j + arm * 131 + Math.floor(seed * 13));
            const density = flow.strength * (1 - t * t) * (0.76 + 0.22 * ripple) * (arm ? 0.72 : 1);
            // A train of knots falls inward along each arm. A thin stream
            // curls around the main strand and gets hotter near the seed.
            const pulse = 0.5 + 0.5 * Math.cos(26 * t + flow.phase * 3 + arm * 2.2);
            const filament = project(
              lunarSpiral(packet, flow, arm, t, 0.14 * Math.sin(13 * t + flow.phase + arm)),
            );
            const thread = {
              offset: filament.map((v, k) => v - next[k]),
              heat: (1 - t) * (0.35 + 0.85 * pulse ** 3),
            };
            parcels.push({
              q: next.map((x, k) => (x + prev[k]) * 0.5),
              angle: Math.atan2(-dy, dx),
              thread,
              long: width + Math.hypot(dx, dy),
              short: width,
              halo: width * 2.75,
              opacity: density * (0.55 + 0.6 * fleck),
              hot: t < 0.52 + 0.22 * fleck + 0.15 * ripple,
              vortex: true,
            });
            prev = next;
          }
        }
      }
      if (!packet.lunar && packet.group && a.radius > 0.001 && a.fraction > 0.06) {
        const center = debrisFlight({ ...packet, mean: a.mean }, time);
        const clock = (packet.orbitTime ?? time) / packet.period;
        const reach = Math.max(a.radius * 1.5, packet.a * 0.23 * remaining);
        const envelope = ease01(a.fraction / 0.2) * remaining;
        for (let arm = 0; arm < 2; arm++)
          for (let j = 0; j < samples; j++) {
            const t = (j + 0.5) / samples;
            const angle = seed + arm * Math.PI + clock * 1.7 + t * 5.8;
            const r = a.radius * 0.85 + reach * t * t;
            const vertical = Math.sin(angle * 1.4) * reach * 0.1 * t;
            const q = project(
              center.map(
                (v, k) =>
                  v +
                  r * (packet.u[k] * Math.cos(angle) + packet.v[k] * Math.sin(angle)) +
                  normal[k] * vertical,
              ),
            );
            const size = Math.max(1 / scale, reach * (0.035 + 0.09 * t));
            parcels.push({
              q,
              long: size,
              short: size,
              angle: 0,
              opacity: 0.18 * envelope * Math.sin(Math.PI * t) * (44 / samples),
              hot: a.mergerHeat > 0.1,
            });
          }
      }
    }
  }
  function drawDebrisStreams(renderer, context, body, x, y, scale, options, front, cloud) {
    if (!context.drawImage || !scale) return;
    cloud ??= renderer.impactCloud(body, options, [], scale);
    if (!cloud.parcels.length) return;
    const warm = renderer.debrisDustSprite(true);
    const mineral = renderer.debrisDustSprite(false);
    context.save();
    for (const item of cloud.parcels) {
      const { q, piece, opacity } = item;
      if (q[2] >= 0 !== front || opacity <= 0.001) continue;
      if (front && !(options.contactVisible || isVisiblePoint)(q)) continue;
      const px = x + q[0] * scale;
      const py = y - q[1] * scale;
      context.save();
      context.globalAlpha = Math.min(1, opacity);
      if (piece) {
        const { axis, cross, slot, frameScale, atlas } = piece;
        const r = frameScale * scale;
        context.transform(axis[0] * r, -axis[1] * r, cross[0] * r, -cross[1] * r, px, py);
        context.drawImage(atlas.canvas, slot * PLATE_TILE, 0, PLATE_TILE, PLATE_TILE, -1, -1, 2, 2);
      } else if (warm && mineral) {
        const l = item.long * scale;
        const h = item.short * scale;
        context.translate(px, py);
        context.rotate(item.angle);
        context.drawImage(item.hot ? warm : mineral, -l, -h, 2 * l, 2 * h);
        if (item.halo) {
          const width = item.halo * scale;
          context.globalAlpha *= 0.22;
          context.drawImage(item.hot ? warm : mineral, -l, -width, 2 * l, 2 * width);
        }
        if (item.thread && h > 1.2 && renderer.qualityLevel < 2) {
          const { heat, offset } = item.thread;
          const along = scale * (offset[0] * Math.cos(item.angle) - offset[1] * Math.sin(item.angle));
          const cross =
            -scale * (offset[0] * Math.sin(item.angle) + offset[1] * Math.cos(item.angle));
          context.save();
          context.globalCompositeOperation = 'lighter';
          context.globalAlpha = Math.min(0.8, opacity * heat * 0.92);
          context.drawImage(warm, along - l, cross - h * 0.32, 2 * l, h * 0.64);
          context.globalAlpha *= 0.55;
          context.drawImage(mineral, along - l * 0.7, cross - h * 0.13, l * 1.4, h * 0.26);
          context.restore();
        }
        if (item.chip && item.chip * scale > 0.48) {
          const r = item.chip * scale;
          context.globalAlpha = Math.min(1, opacity * 1.7);
          context.rotate(item.spin);
          context.fillStyle = item.hot ? '#ffbf6c' : '#c29576';
          context.beginPath();
          context.moveTo(-r, -r * 0.22);
          context.lineTo(-0.28 * r, -0.67 * r);
          context.lineTo(0.67 * r, -0.41 * r);
          context.lineTo(r, 0.16 * r);
          context.lineTo(0.12 * r, 0.64 * r);
          context.lineTo(-0.79 * r, 0.37 * r);
          context.fill();
          context.fillStyle = item.hot ? '#fff1b8' : '#efb477';
          context.beginPath();
          context.moveTo(-r, -r * 0.22);
          context.lineTo(-0.28 * r, -0.67 * r);
          context.lineTo(0.6 * r, -0.38 * r);
          context.fill();
        }
      }
      context.restore();
    }
    context.restore();
  }

  // Stable relief and melt channels share the same mineral boundaries.
  // Cache both layers so cooling only changes their blend.
  function lunarCrust(renderer, seed) {
    renderer.crusts ??= new Map();
    const key = seed % 24;
    if (renderer.crusts.has(key)) return renderer.crusts.get(key);
    const size = 128;
    const layers = [0, 1].map(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d');
      return { canvas, ctx, image: ctx.createImageData(size, size) };
    });
    const field = Float32Array.from({ length: 4096 }, (_, i) => randomImpact(i + key * 4096));
    function noise(x, y) {
      const i = Math.floor(x);
      const j = Math.floor(y);
      const u = ease01(x - i);
      const v = ease01(y - j);
      const k = i + j * 61;
      return (
        (field[k & 4095] * (1 - u) + field[(k + 1) & 4095] * u) * (1 - v) +
        (field[(k + 61) & 4095] * (1 - u) + field[(k + 62) & 4095] * u) * v
      );
    }
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const u = (x - 63.5) / 57;
        const v = (y - 63.5) / 57;
        const d = Math.hypot(u, v);
        const rock = noise(u * 4, v * 4);
        const grain = noise(u * 15, v * 15);
        const fleck = noise(x * 0.53, y * 0.53);
        const edge = 0.99 + 0.15 * (rock - 0.5) + 0.055 * (grain - 0.5) + 0.024 * (fleck - 0.5);
        if (d > edge) continue;
        const seam = Math.abs(
          noise(u * 3.8 + 0.55 * grain, v * 3.8 + 0.45 * rock) - 0.5 + 0.054 * (fleck - 0.5),
        );
        const vein = Math.exp(-seam * 38);
        const albedo =
          89 + rock * 79 + grain * 48 + fleck * 48 + field[(x + 137 * y) & 4095] * 38 - 39 * vein;
        const at = (x + y * size) * 4;
        layers[0].image.data.set([albedo, albedo * 0.93, albedo * 0.85, 255], at);
        layers[1].image.data.set(
          [
            255,
            83 + vein * 156,
            28 + vein * 107,
            255 * Math.min(1, 0.24 + vein * 1.7 + 0.46 * grain),
          ],
          at,
        );
      }
    for (const layer of layers) layer.ctx.putImageData(layer.image, 0, 0);
    const sprites = layers.map((layer) => layer.canvas);
    renderer.crusts.set(key, sprites);
    return sprites;
  }
  function drawLunarMineral(renderer, context, id, cx, cy, r, temperature, rotation) {
    let seed = 0;
    for (const ch of id) seed = (31 * seed + ch.charCodeAt(0)) >>> 0;
    const heat = ease01((temperature - 750) / 1450);
    if (r >= 3 && context.drawImage && renderer.lunarCrust) {
      if (heat > 0.02 && context.createRadialGradient && !renderer.reducedMotion) {
        context.save();
        context.globalCompositeOperation = 'lighter';
        glowDisc(context, cx, cy, r * 2.55, heat * 0.52);
        context.restore();
      }
      const [rock, melt] = renderer.lunarCrust(seed);
      const w = (r * 64) / 57;
      if (rotation) {
        context.save();
        context.translate(cx, cy);
        context.rotate(-rotation);
        cx = cy = 0;
      }
      context.drawImage(rock, cx - w, cy - w, 2 * w, 2 * w);
      if (heat > 0) {
        context.save();
        context.globalAlpha *= heat;
        context.drawImage(melt, cx - w, cy - w, 2 * w, 2 * w);
        context.restore();
      }
      if (rotation) context.restore();
      return;
    }
    context.fillStyle = '#c5b49e';
    context.beginPath();
    for (let j = 0; j < 12; j++) {
      const angle = (j * Math.PI) / 6;
      const edge = r * (0.9 + 0.18 * randomImpact((seed % 4096) + j));
      const px = cx + Math.cos(angle) * edge;
      const py = cy + Math.sin(angle) * edge;
      if (j) context.lineTo(px, py);
      else context.moveTo(px, py);
    }
    context.closePath();
    context.fill();
    // Mineral facets keep the same shape and position as the survivor grows.
    for (let j = 0; j < 25; j++) {
      const phase = randomImpact((seed % 4096) + j * 3) * Math.PI * 2;
      const d = 0.72 * r * Math.sqrt(randomImpact(j + (seed % 997)));
      const px = cx + d * Math.cos(phase);
      const py = cy + d * Math.sin(phase);
      const width = r * (0.05 + 0.19 * randomImpact(j + 7));
      const angle = phase * 0.4 + (seed % 7);
      const dx = width * Math.cos(angle);
      const dy = width * Math.sin(angle);
      context.fillStyle = ['#a99b8d', '#d6c9b8', '#b4a391', '#e0d4c0'][j % 4];
      context.beginPath();
      context.moveTo(px - dx, py - dy);
      context.lineTo(px - dy * 0.46, py + dx * 0.46);
      context.lineTo(px + dx, py + dy);
      context.lineTo(px + dy * 0.22, py - dx * 0.22);
      context.closePath();
      context.fill();
      const opening = heat * ease01((heat - randomImpact((seed % 4096) + j + 57) * 0.65) / 0.35);
      if (opening > 0) {
        context.save();
        context.globalAlpha *= opening;
        context.fillStyle = '#ffcb71';
        context.fill();
        context.strokeStyle = '#ffad54';
        context.lineWidth = r * 0.018 * opening;
        context.beginPath();
        context.moveTo(px - dx, py - dy);
        context.lineTo(px + 0.3 * dy, py - 0.3 * dx);
        context.lineTo(px + 1.45 * dx, py + 1.45 * dy);
        context.stroke();
        context.restore();
      }
    }
  }
  function drawLunarContact(renderer, g, c, t, m, x, y, scale, front) {
    // Short presentation of a recorded conjunction, in host-radius units.
    const a = c.survivor_radius;
    const b = c.radius;
    const volume = a ** 3 + b ** 3;
    const share = b ** 3 / volume;
    const transfer = renderer.reducedMotion ? 1 : (c.merge ?? ease01((t - 0.46) / 0.22));
    const approach = Math.min(1, t / 0.46);
    const separation = (a + b) * (1 + 3.4 * (1 - approach ** 1.45)) * (1 - transfer) ** 2;
    const distance = Math.hypot(...c.position);
    const travel = renderer.reducedMotion || c.attached ? 0 : (a + b) * (t - 0.46) * 1.6;
    const project = (offset) => {
      const angle = (travel + offset) / distance;
      const point = c.position.map(
        (v, k) => v * Math.cos(angle) + distance * c.tangent[k] * Math.sin(angle),
      );
      return [0, 1, 2].map((k) => dot3(point, m.slice(k * 3, k * 3 + 3)));
    };
    const drawRock = (id, offset, radius) => {
      const q = project(offset);
      if (q[2] >= 0 !== front || radius <= 0) return;
      const cx = x + q[0] * scale;
      const cy = y - q[1] * scale;
      const r = radius * scale;
      const residual = renderer.reducedMotion
        ? 0
        : ease01((t - 0.46) / 0.05) * Math.exp(-Math.max(0, t - 0.51) * 3.6);
      renderer.drawLunarMineral(g, id, cx, cy, r, 720 + 1350 * residual);
    };
    const offset = c.approach_sign * separation;
    g.save();
    g.globalAlpha = 1 - ease01((t - 0.86) / 0.14);
    if (!c.attached) drawRock(c.survivor, share * offset, Math.cbrt(a ** 3 + b ** 3 * transfer));
    if (!c.attached) drawRock(c.id, -(1 - share) * offset, b * Math.cbrt(1 - transfer));
    if (t > 0.46 && !renderer.reducedMotion && g.createRadialGradient) {
      const age = (t - 0.46) / 0.54;
      const fade = (1 - age) ** 2;
      const ignition = ease01(age / 0.065);
      const contact = c.attached
        ? -a * (1 - transfer) * (0.98 - 0.2 * ease01(age / 0.2))
        : share * (a + b) - a;
      const origin = project(c.approach_sign * contact);
      const normal = unit3(cross3(c.position, c.tangent));
      const radial = unit3(cross3(c.tangent, normal));
      const r = Math.min(a, b);
      const dust = g.drawImage && renderer.debrisDustSprite(true);
      g.globalCompositeOperation = 'lighter';
      if (origin[2] >= 0 === front) {
        const px = x + origin[0] * scale;
        const py = y - origin[1] * scale;
        glowDisc(g, px, py, Math.max(3, r * scale * (1.15 + age * 2.4)), ignition * fade * 0.65);
        // An incandescent seam widens perpendicular to the approach. Hot
        // material is concentrated at the join, not across both hemispheres.
        if (dust && g.rotate) {
          const tangent = project(c.approach_sign * contact + r);
          const angle = Math.atan2(origin[1] - tangent[1], tangent[0] - origin[0]);
          g.save();
          g.translate(px, py);
          g.rotate(angle);
          for (let n = -9; n <= 9; n++) {
            const u = n / 9;
            const w = r * scale * (0.11 + 0.27 * age) * (0.74 + 0.49 * randomImpact(n + 11 + c.time));
            g.globalAlpha = ignition * fade * (0.57 - 0.38 * u * u);
            g.drawImage(
              dust,
              w * (0.67 * Math.sin(n * 1.4 + age * 7) - 1) +
                r * scale * u * u * 0.43 * c.approach_sign,
              u * r * scale * (0.18 + 1.1 * ease01(age / 0.31)) - 1.8 * w,
              2 * w,
              3.6 * w,
            );
          }
          g.restore();
        }
      }
      // A thin, torn curtain leaves the contact plane. Slower folds curl
      // back towards the merged body as the incandescent edge cools.
      if (dust && scale * r > 2) {
        const count = renderer.qualityLevel > 1 ? 32 : 96;
        for (let j = 0; j < count; j++) {
          const angle = (j * 2 * Math.PI) / count;
          const fold = Math.sin(angle * 5 + c.time) + 0.56 * Math.sin(angle * 11);
          const velocity = 4.1 + fold + 1.2 * Math.cos(2 * angle - c.time);
          const reach = r * (0.27 + age * (velocity - 2.7 * age));
          const bend = r * age * (fold * 0.46 + 0.78 * Math.sin(angle * 2 + age * 5));
          const q = origin.slice();
          for (let k = 0; k < 3; k++) {
            const d =
              reach *
                (radial[k] * Math.cos(angle + age * 0.7) + normal[k] * Math.sin(angle + age * 0.7)) +
              bend * c.tangent[k];
            for (let n = 0; n < 3; n++) q[n] += d * m[n * 3 + k];
          }
          if (q[2] >= 0 !== front) continue;
          const w = r * scale * (0.19 + 0.47 * age) * (0.9 + 0.23 * fold);
          g.globalAlpha = ignition * fade * (0.18 + 0.15 * randomImpact(j + c.time)) * (96 / count);
          g.drawImage(dust, x + q[0] * scale - w, y - q[1] * scale - w, 2 * w, 2 * w);
        }
      }
      // Two unequal fans of melt expand across the contact plane. Slow
      // droplets curve back toward the remnant as the fast ones escape.
      const count = renderer.qualityLevel > 1 ? 36 : 96;
      for (let j = 0; j < count; j++) {
        const speed = randomImpact(j + 91 + c.time);
        const fan = j % 2 ? 1 : -1;
        const launch = age - 0.11 * randomImpact(j + 78 + c.time);
        if (launch <= 0) continue;
        const angle =
          c.time * 2.1 + (fan < 0 ? Math.PI : 0) + (randomImpact(j + 35 + c.time) - 0.5) * 1.62;
        const roll = angle + launch * (1 - speed) * 1.1;
        const reach = r * launch * (3.2 + speed * 7.3 - 5.3 * launch) * (fan > 0 ? 1 : 0.73);
        if (reach <= 0) continue;
        const q = origin.slice();
        for (let k = 0; k < 3; k++) {
          const d =
            radial[k] * Math.cos(roll) +
            normal[k] * Math.sin(roll) +
            c.tangent[k] * c.approach_sign * (0.28 - speed * 0.55);
          for (let n = 0; n < 3; n++) q[n] += reach * d * m[n * 3 + k];
        }
        if (q[2] >= 0 !== front) continue;
        const px = x + scale * q[0];
        const py = y - scale * q[1];
        const size = Math.max(0.36, r * scale * (0.014 + 0.046 * speed));
        g.globalAlpha = fade * ignition;
        if (dust && j % 5 > 1) {
          const h = size * (7 + launch * 18);
          g.globalAlpha *= 0.24;
          g.drawImage(dust, px - h, py - h, h * 2, h * 2);
        } else if (g.lineTo && g.rotate) {
          const theta = Math.atan2(origin[1] - q[1], q[0] - origin[0]);
          g.save();
          g.translate(px, py);
          g.rotate(theta);
          g.fillStyle = speed > 0.6 ? '#ffe6a1' : '#ff8e3e';
          g.beginPath();
          g.moveTo(-size * (2.6 + speed * 3), 0);
          g.lineTo(0, -size * 0.62);
          g.lineTo(size, 0);
          g.lineTo(0, size * 0.62);
          g.fill();
          g.restore();
        } else {
          g.fillStyle = '#ff9844';
          g.beginPath();
          g.arc(px, py, size, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    g.restore();
  }
  function drawMagmaRain(renderer, context, packet, time, cameraMatrix, x, y, scale, front) {
    const phase = (time - packet.born) / getCollisions().rainDuration(packet);
    if (phase < 0.33 || phase > 1) return;
    const project = (p) =>
      [0, 3, 6].map(
        (i) => cameraMatrix[i] * p[0] + cameraMatrix[i + 1] * p[1] + cameraMatrix[i + 2] * p[2],
      );
    context.save();
    context.globalCompositeOperation = 'lighter';
    for (let i = 0; i < (renderer.qualityLevel === 2 ? 14 : 36); i++) {
      const drop = magmaDrop(packet, time, i);
      if (!drop) continue;
      const q = project(drop.position);
      if (q[2] >= 0 !== front || (front && !isVisiblePoint(q))) continue;
      const px = x + q[0] * scale;
      const py = y - q[1] * scale;
      const r = Math.max(0.5, scale * 0.008 * drop.size);
      context.globalAlpha = Math.min(1, (packet.visibility ?? 1) * (0.5 + 0.45 * drop.size));
      if (drop.flash > 0)
        glowDisc(context, px, py, Math.max(3, scale * 0.053 * drop.size), drop.flash * 0.8);
      if (drop.progress >= 1) continue;
      const prev = project(drop.trail);
      const dx = (q[0] - prev[0]) * scale;
      const dy = (prev[1] - q[1]) * scale;
      const size = Math.hypot(dx, dy) || 1;
      const tx = (-dy / size) * r;
      const ty = (dx / size) * r;
      context.globalAlpha *= drop.heat;
      context.fillStyle = '#ff6526';
      context.beginPath();
      context.moveTo(px - dx, py - dy);
      context.lineTo(px + tx, py + ty);
      context.lineTo(px - tx, py - ty);
      context.closePath();
      context.fill();
      glowDisc(context, px, py, r * 4.5, 0.5);
      context.fillStyle = '#ffe7a1';
      context.beginPath();
      context.arc(px, py, r, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  const turn = 2 * Math.PI;

  // Projeção ortográfica do plano equatorial. A troca de passe ocorre quando
  // a profundidade muda de sinal, mesmo ao olhar o polo sul ou girar a câmera.
  function nativeRings(context, surface, axes, scale, front) {
    if (surface.ringsDispersed) return;
    const outer = surface.ringCount ? 5.8 : surface.type === 4 ? 2.34 : surface.type === 7 ? 1.82 : 0;
    if (!outer) return;
    const [right, up, depth] = axes;
    const node = Math.atan2(-depth[0], depth[1]) + (front ? 0 : Math.PI);
    const count = surface.ringCount || (surface.type === 4 ? 40 : 9);
    const width = (outer - 1.22) / count;
    context.save();
    context.scale(scale, scale);
    context.transform(right[0], -up[0], right[1], -up[1], 0, 0);
    for (let i = 0; i < count; i++) {
      if (surface.type === 4 && i >= 12 && i <= 13) continue;
      context.strokeStyle = surface.type === 7 ? '#aedbea' : i % 3 ? '#efd7b5' : '#fff6dc';
      context.globalAlpha *= 0.5 + 0.5 * randomImpact(i);
      context.lineWidth = width * (surface.type === 7 ? 0.25 : 0.93);
      context.beginPath();
      context.arc(0, 0, outer - width * (i + 0.5), node, node + Math.PI);
      context.stroke();
      context.globalAlpha = 1;
    }
    context.restore();
  }

  const minerals = ['#e3b990', '#c8dcf0', '#efdfce', '#fff6dc', '#aec5de'];
  function fragments(context, body, axes, scale, front, time, quality) {
    const moons = body.environment.stellar_effects.fragments;
    const [right, up, depth] = axes;
    const samples = Math.ceil(Math.min(2100, 18 * scale) / (quality > 1 ? 2 : 1));
    // Comprima só o raio desenhado para enquadrar as faixas junto do globo.
    // A fase orbital usa a órbita da lua em UA e o relógio simulado em dias.
    const bands = moons.map((moon) => ({
      radius: 1.34 + 0.99 * Math.tanh(Math.log(moon.orbit_km / body.radius) / 3),
      phase: (time - moon.time) * Math.sqrt((G * body.mass) / (moon.orbit_km / KM_PER_AU) ** 3),
    }));
    for (let i = 0; i < samples; i++) {
      const band = bands[i % bands.length];
      const spread = randomImpact(i * 7) + randomImpact(i * 7 + 1) - 1;
      const radius = band.radius + spread * 0.19;
      const angle = turn * randomImpact(i * 7 + 2) + band.phase * (band.radius / radius) ** 1.5;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      const z = (randomImpact(i * 7 + 3) - 0.5) * (0.04 + 0.1 * Math.abs(spread));
      if (depth[0] * x + depth[1] * y + depth[2] * z >= 0 !== front) continue;
      const px = (right[0] * x + right[1] * y + right[2] * z) * scale;
      const py = -(up[0] * x + up[1] * y + up[2] * z) * scale;
      const grain = randomImpact(i * 7 + 4);
      const size = Math.max(0.65, scale * (0.004 + 0.025 * grain ** 8));
      context.globalAlpha = (0.23 + 0.77 * grain) * Math.min(1, scale / 30);
      context.fillStyle = minerals[i % minerals.length];
      if (size < 1.7) context.fillRect(px - size * 0.5, py - size * 0.5, size, size);
      else {
        context.beginPath();
        context.ellipse(px, py, size * 0.79, size * 0.47, angle * 3, 0, turn);
        context.fill();
      }
    }
  }

  function drawStellarBelt(renderer, context, body, x, y, radius, options, front) {
    const scale = radius * (options.zoom || 1);
    if (scale < 2) return;
    const surface = profile(body);
    const belt = surface.belt;
    if (!belt && (surface.ringsDispersed || !(surface.ringCount || [4, 7].includes(surface.type))))
      return;
    const matrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
    const axes = [0, 3, 6].map((i) => worldToSurface(body, matrix.slice(i, i + 3), 0));
    context.save();
    context.translate(x - (options.center?.[0] || 0) * scale, y + (options.center?.[1] || 0) * scale);
    if (!renderer.available) nativeRings(context, surface, axes, scale, front);
    if (belt) fragments(context, body, axes, scale, front, options.time || 0, renderer.qualityLevel);
    context.restore();
  }

  function drawDebris(renderer, target, body, x, y, radius, options, front, cloud) {
    const stellar = body.environment?.stellar_effects;
    if (stellar && (stellar.fragments.length || !renderer.available))
      drawStellarBelt(renderer, target, body, x, y, radius, options, front);
    if (
      !cloud?.parcels.length &&
      !body.impact_disk?.length &&
      !body.impact_streams?.length &&
      !body.lunar_contacts?.length
    )
      return;
    const cameraMatrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
    const scale = radius * (options.zoom || 1);
    const time = options.time || 0;
    x -= (options.center?.[0] || 0) * scale;
    y += (options.center?.[1] || 0) * scale;
    target.save();
    const encounter = options.lunarSequence?.flash;
    for (const flash of renderer.lunarFlashes?.values() || []) {
      if (flash.host !== body.id || (options.lunarSequence && flash.contact.survivor)) continue;
      const t = ((options.now ?? visualNow()) - flash.start) / 1800;
      if (t < 0 || t >= 1) continue;
      const c = flash.contact;
      if (c.survivor) {
        renderer.drawLunarContact(target, c, t, cameraMatrix, x, y, scale, front);
        continue;
      }
      const q = [0, 1, 2].map((k) => dot3(c.position, cameraMatrix.slice(k * 3, k * 3 + 3)));
      if (q[2] >= 0 !== front) continue;
      const cx = x + q[0] * scale;
      const cy = y - q[1] * scale;
      const size = Math.max(3, scale * c.radius);
      target.save();
      target.globalCompositeOperation = 'lighter';
      glowDisc(target, cx, cy, size * (renderer.reducedMotion ? 2 : 3 + 4 * t), (1 - t) ** 2);
      if (!renderer.reducedMotion) {
        target.strokeStyle = '#ffb66b';
        target.lineWidth = Math.max(1, size * 0.17);
        for (let j = 0; j < 16; j++) {
          const angle = j * 2.39996 + c.time;
          const reach = size * (1 + t * 6) * (0.5 + randomImpact(j));
          const dx = Math.cos(angle) * reach;
          const dy = Math.sin(angle) * reach;
          target.globalAlpha = (1 - t) ** 2;
          target.beginPath();
          target.moveTo(cx + dx * 0.72, cy + dy * 0.72);
          target.lineTo(cx + dx, cy + dy);
          target.stroke();
        }
      }
      target.restore();
    }
    for (const f of body.impact_streams || []) {
      const age = time - f.born;
      if (age <= 0 || age >= f.duration) continue;
      const crossing = Math.hypot(...f.start) / Math.hypot(...f.launch);
      // A short exposure of one packet on its own conic, in simulation days.
      const trail = Math.min(
        age,
        crossing * 1.6,
        f.duration == null ? Infinity : (f.duration - age) * 3,
      );
      const units = KM_PER_AU / body.radius;
      const sample = (t) => driftConic(f.start, f.launch, f.mu, t).position.map((v) => v * units);
      const head = sample(age);
      if (Math.hypot(...head) > 44) continue;
      const count = renderer.qualityLevel > 1 ? 12 : 24;
      let last;
      const dust =
        scale >= 12 && target.drawImage && renderer.debrisDustSprite?.(f.fate === 'escape');
      target.fillStyle = f.fate === 'escape' ? '#ffcb91' : '#d7b69a';
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const point = i === 0 ? head : sample(age - t * trail);
        const q = [0, 1, 2].map((k) => dot3(point, cameraMatrix.slice(k * 3, k * 3 + 3)));
        if (q[2] >= 0 !== front || (front && options.contactVisible && !options.contactVisible(q))) {
          last = null;
          continue;
        }
        const width = Math.min(1, age / crossing) * scale * (0.003 + 0.014 * t);
        const px = x + q[0] * scale + Math.cos(i * 2.4) * width * t;
        const py = y - q[1] * scale + Math.sin(i * 2.4) * width * t;
        if (dust && last) {
          const dx = px - last.x;
          const dy = py - last.y;
          const h = Math.max(0.65, scale * (0.005 + 0.014 * t));
          const l = Math.hypot(dx, dy) * 0.95 + h;
          target.save();
          target.translate((px + last.x) / 2, (py + last.y) / 2);
          target.rotate(Math.atan2(dy, dx));
          target.globalAlpha = 0.52 * (1 - t) ** 1.5 * Math.min(1, age / (crossing * 0.06));
          target.drawImage(dust, -l, -h, l * 2, h * 2);
          target.restore();
        }
        last = { x: px, y: py };
        if (dust && i % 3 === 0) {
          const size = Math.max(1, scale * (0.018 + 0.025 * t));
          target.globalAlpha = 0.28 * (1 - 0.8 * t);
          target.drawImage(dust, px - size, py - size, size * 2, size * 2);
        }
        target.globalAlpha =
          (dust && i ? 0.24 : 1) * (1 - 0.84 * t) * Math.min(1, age / (crossing * 0.06));
        target.beginPath();
        target.arc(px, py, Math.max(0.7, scale * (i === 0 ? 0.015 : 0.008)), 0, Math.PI * 2);
        target.fill();
      }
      target.globalAlpha = 1;
    }
    renderer.drawDebrisStreams?.(target, body, x, y, scale, options, front, cloud);
    const diskTime = options.debrisTime ?? time;
    let visibleDisk = body.impact_disk || [];
    if (encounter) {
      const line = cameraMatrix.slice(6, 9);
      const ordered = visibleDisk.map((p) => ({
        p,
        depth: dot3(debrisFlight(p, diskTime), line),
      }));
      visibleDisk = ordered.sort((a, b) => a.depth - b.depth).map((item) => item.p);
    }
    for (const packet of visibleDisk) {
      const time = diskTime;
      const age = Math.max(0, time - packet.born);
      const cool = Math.min(1, age / packet.settle);
      const seed = packet.mean + (2 * Math.PI * packet.born) / packet.period;
      const aggregation = debrisStructure(packet, body.impact_disk, time);
      if (packet.lunar && packet.group && !options.lunarSequence && !renderer.reducedMotion) {
        const hit = body.lunar_contacts?.findLast(
          (c) => c.survivor === packet.body_id && c.time <= time,
        );
        if (hit) aggregation.mergerHeat = 1 - ease01((time - hit.time) / (0.08 * packet.period));
      }
      if (
        packet.lunar &&
        !packet.group &&
        packet.launch &&
        !renderer.reducedMotion &&
        scale >= 24 &&
        target.createRadialGradient
      ) {
        renderer.drawMagmaRain?.(target, packet, time, cameraMatrix, x, y, scale, front);
      }
      const chunk = debrisFlight({ ...packet, mean: aggregation.mean }, time);
      const cq = [0, 1, 2].map((k) =>
        chunk.reduce((sum, v, j) => sum + v * cameraMatrix[k * 3 + j], 0),
      );
      const gathering =
        packet.lunar && packet.group && aggregation.fraction > 0 && aggregation.fraction < 1;
      if (gathering) {
        target.globalAlpha = 1;
        const f = aggregation.fraction;
        const first = condensationShares[1] * (1 - ease01((f - 0.65) / 0.11));
        const second = condensationShares[2] * (1 - ease01((f - 0.89) / 0.11));
        const shares = [1 - first - second, first, second];
        const normal = cross3(packet.u, packet.v);
        const heat = Math.exp(-(((f - 0.7) / 0.05) ** 2)) + Math.exp(-(((f - 0.94) / 0.04) ** 2));
        const rocks = [];
        for (let j = 0; j < shares.length; j++) {
          const size = scale * aggregation.radius * Math.cbrt(shares[j]);
          if (size < 0.25) continue;
          let point = chunk;
          if (j) {
            const spread = condensationOffset(j, f);
            point = debrisFlight(packet, time, spread);
            // The two smaller knots curl into the main seed from opposite
            // sides, with an out-of-plane component that decays at capture.
            const capture = renderer.reducedMotion ? 0 : ease01((f - 0.22) / 0.28);
            const turn = capture * (1 - spread / condensationAngles[j]) * 4.5;
            const radial = unit3(chunk);
            const tangent = cross3(normal, radial);
            const reach = Math.hypot(...point.map((v, k) => v - chunk[k])) * Math.sign(spread);
            point = point.map(
              (v, k) =>
                v +
                capture *
                  (chunk[k] -
                    v +
                    reach *
                      (tangent[k] * Math.cos(turn) +
                        radial[k] * Math.sin(turn) +
                        normal[k] * 0.18 * Math.sin(turn * 0.75))),
            );
          }
          const q = [0, 1, 2].map((k) => dot3(point, cameraMatrix.slice(k * 3, k * 3 + 3)));
          const localHeat =
            j === 0
              ? heat
              : j === 1
                ? Math.exp(-(((f - 0.7) / 0.05) ** 2))
                : Math.exp(-(((f - 0.94) / 0.04) ** 2));
          if (q[2] >= 0 === front) rocks.push({ q, j, size, localHeat });
        }
        for (const { q, j, size, localHeat } of rocks.sort((a, b) => a.q[2] - b.q[2])) {
          const px = x + q[0] * scale;
          const py = y - q[1] * scale;
          renderer.drawLunarMineral(
            target,
            (packet.body_id || packet.batch) + (j ? '-' + j : ''),
            px,
            py,
            size,
            renderer.reducedMotion ? 0 : 800 + 950 * (1 - f) + 750 * localHeat,
          );
        }
      } else if (aggregation.radius > 1e-6 && cq[2] >= 0 === front) {
        const size = scale * aggregation.radius;
        const cx = x + cq[0] * scale;
        const cy = y - cq[1] * scale;
        const spin = seed * 3 + age * 1.7;
        target.globalAlpha = 1;
        if (packet.fall && target.createRadialGradient && !renderer.reducedMotion) {
          const dust = target.drawImage && renderer.debrisDustSprite(true);
          target.save();
          target.globalCompositeOperation = 'lighter';
          if (dust)
            for (let j = 0; j < 32; j++) {
              const t = j / 32;
              const back = Math.max(0, packet.fall - t * 0.27);
              const point = debrisFlight(
                {
                  ...packet,
                  a: packet.a + 2.1 * (packet.fall - back),
                  mean: packet.mean + 3.7 * (back ** 2 - packet.fall ** 2),
                },
                time,
              );
              const q = [0, 1, 2].map((k) => dot3(point, cameraMatrix.slice(k * 3, k * 3 + 3)));
              if (q[2] >= 0 !== front) continue;
              const w = size * (1.4 + t * 1.8);
              target.globalAlpha = packet.fall * (1 - t) * 0.48;
              target.drawImage(dust, x + q[0] * scale - w, y - q[1] * scale - w, 2 * w, 2 * w);
            }
          target.restore();
        }
        if (target.createRadialGradient && aggregation.mergerHeat > 0.01 && !renderer.reducedMotion) {
          target.save();
          target.globalCompositeOperation = 'lighter';
          glowDisc(target, cx, cy, Math.max(size * 3.5, 5), aggregation.mergerHeat * 0.3);
          // An irregular expanding veil replaces the hard geometric merger ring.
          const dust = target.drawImage && renderer.debrisDustSprite?.(true);
          const count = renderer.qualityLevel > 1 ? 20 : 36;
          if (dust)
            for (let j = 0; j < count; j++) {
              const angle = (j / count) * Math.PI * 2;
              const reach =
                aggregation.radius *
                (1.3 + aggregation.mergerWave * 4.5) *
                (0.9 + 0.16 * Math.sin(angle * 5 + seed));
              const world = chunk.map(
                (v, k) => v + reach * (packet.u[k] * Math.cos(angle) + packet.v[k] * Math.sin(angle)),
              );
              const q = [0, 1, 2].map((k) => dot3(world, cameraMatrix.slice(k * 3, k * 3 + 3)));
              if (q[2] < 0 && Math.hypot(q[0], q[1]) < 1) continue;
              const width = Math.max(1.5, size * (0.28 + aggregation.mergerWave * 0.8));
              target.globalAlpha = aggregation.mergerHeat * (0.1 + 0.1 * randomImpact(j + 13));
              target.drawImage(
                dust,
                x + q[0] * scale - width,
                y - q[1] * scale - width,
                width * 2,
                width * 2,
              );
            }
          target.restore();
        }
        const screen = options.viewport;
        if (
          screen &&
          (cx + size < 0 || cy + size < 0 || cx - size > screen[0] || cy - size > screen[1])
        )
          continue;
        const spinTime = options.orbitTime ?? packet.orbitTime ?? time;
        const period = packet.rotation_period_days || packet.period;
        if (renderer.available && size >= 2) {
          const fragment = {
            lunarPacket: !!packet.body_id && packet.lunar,
            id: packet.body_id || 'fragment-' + packet.batch + '-' + packet.mean,
            name:
              packet === aggregation.leader
                ? 'Lua de impacto ' + packet.group
                : 'Aglomerado ' + packet.batch + ' ' + packet.mean,
            kind: 'moon',
            radius: Math.max(1, (body.radius || EARTH_RADIUS_KM) * aggregation.radius),
            mass: 1e-12,
            color: '#d7c5b1',
            rotation_period_days: period,
            position: [0, 0, 0],
            velocity: [0, 0, 0],
          };
          // Real spherical terrain and cached moon materials, using the same shader
          // and resolution policy as the parent. No atmosphere or directional shadows.
          renderer.draw(target, fragment, cx, cy, size, {
            time: spinTime,
            yaw: options.yaw || 0,
            pitch: options.pitch || 0,
            roll: options.roll || 0,
            fragmentAxis: packet.axis,
            fragmentStrain: packet.strain,
            pixelRatio: options.pixelRatio,
            light: options.light,
            fragmentHeat: Math.max(
              (packet.contactHeat || 0) * 0.68,
              packet.fall || 0,
              1 - cool,
              0.16 * aggregation.fraction,
              (aggregation.mergerHeat || 0) * 0.75,
            ),
            comparison: true,
          });
        } else if (packet.lunar && packet.body_id) {
          if (packet.strain && target.rotate) {
            const dx = dot3(packet.axis, cameraMatrix.slice(0, 3));
            const dy = -dot3(packet.axis, cameraMatrix.slice(3, 6));
            const axial = 1 - 0.18 * packet.strain;
            const radial = 1 / Math.sqrt(axial);
            const angle = Math.atan2(dy, dx);
            target.save();
            target.translate(cx, cy);
            target.rotate(angle);
            target.scale(
              Math.hypot(
                axial * Math.hypot(dx, dy),
                radial * dot3(packet.axis, cameraMatrix.slice(6, 9)),
              ),
              radial,
            );
            target.rotate(-angle);
            target.translate(-cx, -cy);
          }
          renderer.drawLunarMineral(
            target,
            packet.body_id,
            cx,
            cy,
            size,
            Math.max(
              2200 * (packet.fall || 0),
              1580 * (packet.contactHeat || 0),
              1750 * aggregation.mergerHeat,
            ),
            (spinTime / period) * 2 * Math.PI,
          );
          if (packet.strain && target.rotate) target.restore();
        } else {
          // Stable material detail, independent of lighting: no dark hemisphere.
          const heat = 1 - cool;
          const rounding = Math.min(1, age / Math.max(1, packet.condense));
          const rock = (px, py, r, seedOffset, fill) => {
            target.fillStyle = fill;
            target.beginPath();
            for (let j = 0; j < 28; j++) {
              const a = spin + (j * Math.PI * 2) / 28;
              const edge =
                1 +
                (0.1 - 0.045 * rounding) * Math.sin((j * Math.PI * 6) / 28 + seedOffset) +
                0.045 * Math.sin((j * Math.PI * 14) / 28 + seedOffset * 3);
              const vx = px + Math.cos(a) * r * edge;
              const vy = py + Math.sin(a) * r * edge;
              if (!j) target.moveTo(vx, vy);
              else target.lineTo(vx, vy);
            }
            target.closePath();
            target.fill();
          };
          target.globalAlpha = 1;
          rock(cx, cy, size, seed, cool < 0.5 ? '#dca476' : '#c7b8a1');
          // Mineral grains and cooling islands stay inside the silhouette.
          for (let j = 0; j < 65; j++) {
            const h = (Math.sin(j * 127.1 + seed * 311.7) * 43758.5453) % 1;
            const angle = j * 2.399963 + seed;
            const dist = Math.sqrt(Math.abs(h)) * 0.82 * size;
            const px = cx + Math.cos(angle + spin) * dist;
            const py = cy + Math.sin(angle + spin) * dist;
            const grain = size * (0.025 + 0.065 * Math.abs(Math.sin(j * 13.7 + seed)));
            rock(px, py, grain, j + seed, ['#e5d5bd', '#b4a58f', '#d5c4a7', '#edc399'][j % 4]);
          }
          // Narrow bright fissures, distributed across the whole exposed material.
          if (heat > 0.08)
            for (let j = 0; j < 11; j++) {
              const a = spin + j * 2.39996;
              const dist = size * (0.15 + 0.55 * Math.abs(Math.sin(j * 7.1 + seed)));
              const px = cx + Math.cos(a) * dist;
              const py = cy + Math.sin(a) * dist;
              target.globalAlpha = heat * 0.8;
              rock(px, py, size * (0.025 + 0.045 * heat), j, '#ffe2a6');
            }
          target.globalAlpha = 1;
        }
      }
      const project = (world) =>
        [0, 1, 2].map((k) => world.reduce((sum, v, j) => sum + v * cameraMatrix[k * 3 + j], 0));
      if (aggregation.fraction >= 1) continue;
      const flow = renderer.reducedMotion ? null : lunarFlow(packet, aggregation, time);
      const previousTime = Math.max(packet.born, time - packet.period * 0.002);
      const previousPacket =
        packet.orbitTime == null
          ? packet
          : { ...packet, orbitTime: packet.orbitTime - packet.period * 0.002 };
      const previousFlow = flow && lunarFlow(previousPacket, aggregation, previousTime);
      for (let i = 0; i < DEBRIS_GRAINS; i++) {
        const grain = debrisGrain(packet, aggregation, time, i, flow);
        const q = project(grain.world);
        grain.remaining *=
          (packet.visibility ?? 1) * (packet.lunar ? ease01(age / (packet.period * 0.24)) : 1);
        if (
          q[2] >= 0 !== front ||
          grain.remaining < 0.001 ||
          (front && options.contactVisible && !options.contactVisible(q))
        )
          continue;
        const px = x + q[0] * scale;
        const py = y - q[1] * scale;
        const solid = packet.lunar ? Math.min(1.18, (packet.chunk_radius || 0.07) / 0.095) : 1;
        const size = packet.lunar
          ? Math.max(0.29, Math.min(4, scale * 0.009 * solid * grain.size))
          : Math.max(0.22, Math.min(2.2, scale * 0.004 * grain.size));
        if (
          !renderer.reducedMotion &&
          packet.lunar &&
          !packet.launch &&
          !packet.group &&
          age > packet.settle * (packet.rain || 1) * 0.65 &&
          i % 5 === 0
        ) {
          // Condensed droplets leave short incandescent trails toward the surface.
          const trail = 0.04 * scale;
          const dist = Math.max(0.1, Math.hypot(q[0], q[1]));
          target.globalAlpha = grain.remaining;
          target.strokeStyle = '#ffad62';
          target.lineWidth = Math.max(0.65, size);
          target.beginPath();
          target.moveTo(px, py);
          target.lineTo(px + (q[0] * trail) / dist, py - (q[1] * trail) / dist);
          target.stroke();
        }
        // Fine dust supplies the bulk of the stream; only rare large grains read as rocks.
        if (i % (renderer.qualityLevel > 1 ? 8 : 4) === 0 && target.drawImage && scale > 35) {
          const dust = renderer.debrisDustSprite?.(grain.heat > 0.25);
          if (dust) {
            const haze = Math.max(1.3, scale * (0.012 + 0.016 * grain.heat) * solid);
            target.globalAlpha = grain.remaining * (0.12 + 0.08 * grain.heat);
            target.drawImage(dust, px - haze, py - haze, haze * 2, haze * 2);
          }
        }
        // A short exposure along the actual path; length bounded at any zoom.
        const previous = project(
          debrisGrain(previousPacket, aggregation, previousTime, i, previousFlow).world,
        );
        const dx = (q[0] - previous[0]) * scale;
        const dy = -(q[1] - previous[1]) * scale;
        const length = Math.hypot(dx, dy);
        const factor = Math.min(1, 12 / Math.max(1, length));
        if (length > 0.7 && grain.heat > 0.08 && !renderer.reducedMotion) {
          target.globalAlpha = grain.remaining * grain.heat * 0.25;
          target.fillStyle = '#efad73';
          const nx = (-dy / length) * size * 0.45;
          const ny = (dx / length) * size * 0.45;
          target.beginPath();
          target.moveTo(px + nx, py + ny);
          target.lineTo(px - dx * factor, py - dy * factor);
          target.lineTo(px - nx, py - ny);
          target.closePath();
          target.fill();
        }
        target.globalAlpha = (0.32 + 0.43 * grain.seed) * grain.remaining * solid;
        target.fillStyle =
          grain.heat > 0.65
            ? '#f7d4a4'
            : grain.heat > 0.25
              ? '#dca574'
              : ['#c7bbaa', '#a99e8f', '#dbcebc'][i % 3];
        target.beginPath();
        if (size > 1.3) {
          for (let corner = 0; corner < 5; corner++) {
            const angle = (corner * Math.PI * 2) / 5 + grain.seed * 6;
            const edge = size * (0.65 + randomImpact(i + corner) * 0.5);
            if (corner) target.lineTo(px + Math.cos(angle) * edge, py + Math.sin(angle) * edge);
            else target.moveTo(px + Math.cos(angle) * edge, py + Math.sin(angle) * edge);
          }
          target.closePath();
        } else target.arc(px, py, size, 0, Math.PI * 2);
        target.fill();
        if (size > 1.8) {
          target.globalAlpha *= 0.7;
          target.fillStyle = '#f2e5cf';
          target.beginPath();
          target.moveTo(px - size * 0.6, py - size * 0.1);
          target.lineTo(px + size * 0.15, py - size * 0.55);
          target.lineTo(px + size * 0.4, py + size * 0.25);
          target.closePath();
          target.fill();
        }
      }
    }
    if (encounter && encounter.progress > 0.46)
      renderer.drawLunarContact(
        target,
        encounter,
        encounter.progress,
        cameraMatrix,
        x,
        y,
        scale,
        front,
      );
    target.restore();
  }

  // WebGL conta as linhas a partir de baixo. Em Canvas, a origem fica no topo.
  // Na margem transparente da estrela, amostre até o centro do último texel
  // para não misturar o quadro anterior ou a estrela vizinha no atlas.
  // O recorte vale só para a textura, sem limitar as estruturas orbitais.
  function copyGlobe(target, canvas, left, bottom, size, x, y, side, body, options) {
    const inset = body.kind === 'star' && !(options.zoom > 1) ? 0.5 : 0;
    const span = size - 2 * inset;
    const width = (side * span) / size;
    target.drawImage(
      canvas,
      left + inset,
      canvas.height - bottom - size + inset,
      span,
      span,
      x - width / 2,
      y - width / 2,
      width,
      width,
    );
  }

  function globeExtent(surfaceProfile) {
    return (
      surfaceProfile.extent ||
      (surfaceProfile.type === 4 || surfaceProfile.type === 7
        ? 2.55
        : surfaceProfile.type === 9
          ? 1.6
          : 1.12)
    );
  }

  function globeResolution(side, options) {
    const pixelRatio = Math.min(options.pixelRatio ?? window.devicePixelRatio ?? 1, 2);
    return Math.max(32, 2 ** Math.ceil(Math.log2(side * pixelRatio)));
  }

  /** @param {import('../../types/rendering').RendererOptions} options */
  function renderGlobe(renderer, target, body, x, y, radius, options, tile = null) {
    if (radius <= 0 || (radius < 2 && renderer.available)) return false;
    const started = visualNow();
    const effects = renderer.sceneImpacts(body, options);
    const activeEffects = effects.length > 0;
    const now = options.now ?? started;
    const active = effects.at(-1);
    const frame = renderer.reducedMotion
      ? null
      : mergingFrame(active, body, now, renderer.tideSettings);
    const clip = renderer.diskClips?.get(body.id);
    if (clip && !options.comparison && !options.lunarSequence) {
      const scene = diskPlayback(body, clip, options.time, now);
      if (!scene.done) {
        body = { ...body, impact_disk: scene.disk };
        options = { ...options, debrisTime: scene.clock, lunarSequence: scene };
      }
    }
    const hostRadius = radius;
    const scale = radius * (options.zoom || 1);
    const spinTime = options.rotationTime ?? renderer.rotationTime(body, options.time || 0);
    const frameScale = frame ? frame.radius / body.radius : 1;
    let contact;
    let project;
    if (frame) {
      const matrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
      // Leve os três eixos à superfície uma vez para projetar também os
      // fragmentos sem repetir a rotação completa para cada um.
      const axes = [0, 3, 6].map((i) => worldToSurface(body, matrix.slice(i, i + 3), spinTime));
      project = (point) => axes.map((axis) => dot3(axis, point));
      contact = contactView(frame, project(active.point), project(active.tangent));
      // Disk packets use the final host radius. Convert their projections
      // back to the instantaneous frame used by the two colliding bodies.
      const center = options.center || [0, 0];
      options = {
        ...options,
        contactVisible: (q) =>
          contact.visible([
            (q[0] - center[0]) / frameScale + center[0],
            (q[1] - center[1]) / frameScale + center[1],
            q[2] / frameScale,
          ]),
      };
    }
    const cloud =
      body.impact_disk?.length || effects.some((effect) => effect.armPaths?.length)
        ? renderer.impactCloud(body, options, effects, scale, frameScale)
        : undefined;
    if (!renderer.available) {
      if (body.name === 'Terra' && renderer.earthPixels) {
        renderer.drawDebris(target, body, x, y, radius, options, false, cloud);
        renderer.drawEarthCanvas(target, body, x, y, radius, options);
        renderer.drawDebris(target, body, x, y, radius, options, true, cloud);
        renderer.drawOrbitalMirrors(target, body, x, y, radius, options);
        renderer.drawOrbitalSunshade(target, body, x, y, radius, options);
        return true;
      }
      if (
        !body.environment?.stellar_effects &&
        !body.impact_origin?.birth_a &&
        !cloud &&
        !body.impact_streams?.length &&
        !body.lunar_contacts?.length &&
        !(body.environment?.sunshade_percent > 0) &&
        !(body.environment?.mirror_gain_percent > 0)
      )
        return false;
      renderer.drawDebris(target, body, x, y, radius, options, false, cloud);
      const cx = x - (options.center?.[0] || 0) * scale;
      const cy = y + (options.center?.[1] || 0) * scale;
      if (body.impact_origin?.birth_a) {
        const spinTime = options.rotationTime ?? renderer.rotationTime(body, options.time || 0);
        renderer.drawLunarMineral(
          target,
          body.id,
          cx,
          cy,
          scale,
          body.environment?.temperature_k || 0,
          (spinTime / profile(body).period) * 2 * Math.PI,
        );
      } else if (body.environment?.stellar_effects && scale >= 2) {
        drawStellarSurface(renderer, target, body, cx, cy, scale, options, spinTime);
      } else {
        target.fillStyle = body.color;
        target.beginPath();
        target.arc(cx, cy, scale, 0, Math.PI * 2);
        target.fill();
      }
      renderer.drawDebris(target, body, x, y, radius, options, true, cloud);
      renderer.drawOrbitalMirrors(target, body, x, y, radius, options);
      renderer.drawOrbitalSunshade(target, body, x, y, radius, options);
      return true;
    }
    renderer.drawDebris(target, body, x, y, radius, options, false, cloud);
    // A close shot of accreting moons can place the parent several screens
    // away. Keep its debris passes but avoid shading an invisible large globe.
    if (options.viewport && !activeEffects && !options.center) {
      const reach = scale * (profile(body).extent || 2.6);
      if (
        x + reach < 0 ||
        y + reach < 0 ||
        x - reach > options.viewport[0] ||
        y - reach > options.viewport[1]
      ) {
        renderer.drawDebris(target, body, x, y, radius, options, true, cloud);
        return true;
      }
    }
    const merging = frame?.shape;
    if (frame) radius *= frame.radius / body.radius;
    const gl = renderer.gl;
    const surfaceProfile = profile(body);
    const age = active ? impactAge(active, now) : -IMPACT_LEAD;
    const showVapor =
      active?.giant && !active.grazing && !renderer.reducedMotion && options.giantVapor !== false;
    const material = active ? renderer.impactMaterial(body, active.point, active.event) : 'rock';
    const slabs =
      showVapor && age > 0 && age < 10 && giantSolidEjecta(active, material)
        ? ejectaSlabs(active, age, material, cloud?.plates)
        : null;
    const tide = frame
      ? null
      : (options.tide ?? approachTide(body, options.approachBodies, renderer.tideSettings));
    const blastExtent = effects.reduce(
      (extent, effect) => (effect.grazing ? extent : Math.max(extent, 1.65, 1 + effect.scale * 14)),
      1.12,
    );
    let extent = Math.max(
      options.viewportExtent || 0,
      globeExtent(surfaceProfile),
      blastExtent,
      merging ? Math.hypot(merging[0], merging[1]) + Math.max(merging[2], merging[3]) : 0,
      tide ? 1.12 + tide.stretch + 0.1 * tide.stress : 0,
    );
    // A close-up can put most of the sprite off screen. Spend the framebuffer
    // on the visible crop, without changing any material or particle coordinates.
    let drawX = x;
    let drawY = y;
    let viewOffset = options.center || [0, 0];
    let crop = null;
    if (active?.giant && options.viewport) {
      const [w, h] = options.viewport;
      const unit = radius * Math.max(1, options.zoom || 1);
      // No primeiro contato a pluma ainda é pequena. Concentre a resolução
      // nos dois corpos, inclusive quando a GPU já reduziu o tamanho do quadro.
      const bounds =
        frame && !options.center
          ? contactBounds(frame, contact, active, age, globeExtent(surfaceProfile), slabs, project)
          : null;
      const left = Math.max(0, x + unit * (bounds?.left ?? -extent));
      const right = Math.min(w, x + unit * (bounds?.right ?? extent));
      const top = Math.max(0, y - unit * (bounds?.top ?? extent));
      const bottom = Math.min(h, y - unit * (bounds?.bottom ?? -extent));
      if (right <= left || bottom <= top) {
        renderer.drawDebris(target, body, x, y, hostRadius, options, true, cloud);
        return true;
      }
      drawX = (left + right) * 0.5;
      drawY = (top + bottom) * 0.5;
      viewOffset = [viewOffset[0] + (drawX - x) / unit, viewOffset[1] + (y - drawY) / unit];
      crop = [right - left, bottom - top];
      extent = Math.max(...crop) / (2 * radius);
    }
    const side = radius * 2 * extent;
    const pixelRatio = Math.min(options.pixelRatio ?? window.devicePixelRatio ?? 1, 2);
    const requested = crop
      ? Math.ceil((side * pixelRatio) / 32) * 32
      : globeResolution(side, options);
    const adaptiveResolution = Math.min(
      activeEffects || tide || options.encounter ? renderer.encounterResolution : Infinity,
      renderer.playbackRotation ? [640, 384, 256][renderer.qualityLevel] : Infinity,
      (options.cinematic || activeEffects ? [1536, 1024, 768] : [1024, 640, 384])[
        renderer.qualityLevel
      ],
      Math.max(32, requested),
    );
    // A pluma amplia o recorte e divide a resolução com a superfície em fusão.
    // Preserve um pixel por pixel CSS até o teto de cinema em qualidade baixa.
    const resolution = active?.giant
      ? Math.max(adaptiveResolution, Math.min(768, requested, Math.ceil(side / 32) * 32))
      : adaptiveResolution;
    // Reuse the allocated drawing buffer across large and small bodies. Resizing it
    // for every moon repeatedly reallocates GPU storage in the same scene.
    if (renderer.canvas.width < resolution) {
      renderer.canvas.width = renderer.canvas.height = resolution;
    }
    gl.viewport(tile?.left || 0, tile?.bottom || 0, resolution, resolution);
    // The fullscreen quad replaces every pixel in the viewport. Only a
    // scissored impact leaves parts of the source rectangle untouched.
    if (crop) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    const lab = getLab();
    const history = lab?.impactSites?.(body) || body.environment?.craters || [];
    const pixelSize = (2 * extent) / (resolution * Math.max(1, options.zoom || 1));
    const minorOrStar = surfaceProfile.type === 9 || surfaceProfile.type >= 17;
    const uniforms = useGlobeProgram(
      renderer,
      minorOrStar ? renderer.overviewProgram : renderer.explorationProgram,
    );
    const squeeze = options.fragmentStrain && !renderer.reducedMotion;
    const shapeAxis = squeeze
      ? worldToSurface(body, options.fragmentAxis, spinTime)
      : active?.point || [1, 0, 0];
    const power = active
      ? active.power *
        (renderer.reducedMotion ? 0.25 * ease01(age / 0.6) * (1 - ease01((age - 12) / 6)) : 1)
      : 0;

    // A silhueta do alvo e a profundidade do vapor precisam coincidir mesmo
    // durante o achatamento do contato, a rotação e o recorte de cinema.
    function setSharedUniforms(uniforms) {
      gl.uniform1f(uniforms.uVolumeQuality, [1, 0.5, 0][renderer.qualityLevel]);
      gl.uniform1f(uniforms.uPixelSize, pixelSize);
      gl.uniform1f(uniforms.uZoom, options.zoom || 1);
      gl.uniform2fv(uniforms.uViewOffset, new Float32Array(viewOffset));
      gl.uniform1f(uniforms.uExtent, extent);
      gl.uniform1f(uniforms.uTilt, degreesToRadians(surfaceProfile.tilt));
      gl.uniform1f(
        uniforms.uRotation,
        ((spinTime / surfaceProfile.period) * 2 * Math.PI) % (2 * Math.PI),
      );
      gl.uniform4fv(uniforms.uImpactorShape, merging || [0, 0, 0, 0]);
      gl.uniform4fv(
        uniforms.uTide,
        new Float32Array([...(tide?.axis || [0, 0, 0]), tide?.stretch || 0]),
      );
      gl.uniform4fv(
        uniforms.uImpactShape,
        new Float32Array([
          ...shapeAxis,
          squeeze
            ? 0.18 * options.fragmentStrain
            : (frame?.strain ?? impactStrain(active, age, renderer.reducedMotion)),
        ]),
      );
      // 0: local impact; 1: moving giant material; 2: giant with reduced motion.
      gl.uniform1f(
        uniforms.uGiantImpact,
        active?.giant && !active.grazing ? (renderer.reducedMotion ? 2 : 1) : 0,
      );
      gl.uniform3fv(uniforms.uBlastPoint, new Float32Array(active?.point || [1, 0, 0]));
      gl.uniform1f(uniforms.uObliquity, active?.obliquity ?? (active?.giant ? 1 : 0));
      gl.uniform3fv(
        uniforms.uBlastTangent,
        new Float32Array(active?.tangent || impactBasis(active?.point || [1, 0, 0]).tangent),
      );
      gl.uniform1f(uniforms.uBlastAge, renderer.reducedMotion && age >= 0 ? 3 : age);
      gl.uniform1f(uniforms.uBlastPower, active?.grazing ? 0 : power);
      gl.uniform1f(uniforms.uBlastScale, active?.giant ? active.contactScale : active?.scale || 0.03);
      gl.uniform1f(
        uniforms.uBlastMaterial,
        material === 'gas' ? 2 : material === 'water' ? 1 : material === 'vacuum' ? 3 : 0,
      );
      gl.uniform3fv(uniforms.uLight, new Float32Array(options.light || [0, 0, 0]));
      gl.uniformMatrix3fv(
        uniforms.uViewToWorld,
        false,
        new Float32Array(viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0)),
      );
    }
    setSharedUniforms(uniforms);
    gl.uniform1f(uniforms.uWeatherTime, renderer.weatherTime(body, options));
    // O mapa de 128 × 64 cobre 2π de longitude. Antes de resolver um
    // texel inteiro, a filtragem já usa as escalas menores desse mapa.
    const detailed = pixelSize < (2 * Math.PI) / 128 || activeEffects;
    if (detailed && body.name === 'Terra') requestDetail(renderer, renderer.cloudMap);
    const map =
      options.bake || body.name === 'Terra' || body.exoplanet_class === 'gas'
        ? null
        : renderer.surfaceMap(body, false, detailed);
    gl.uniform1f(uniforms.uSurfaceReady, map?.ready ? 1 : 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, map?.ready ? map.texture : renderer.texture);
    gl.uniform1i(uniforms.uSurface, 1);
    if (surfaceProfile.stellar)
      gl.uniform3fv(uniforms.uStellar, new Float32Array(surfaceProfile.stellar));
    gl.uniform1f(
      uniforms.uRingCount,
      surfaceProfile.ringsDispersed ? -1 : surfaceProfile.ringCount || 0,
    );
    const pressure =
      body.environment?.dry_pressure_bar ??
      surfaceProfile.pressure ??
      (body.name === 'Terra' ? 1 : body.name === 'Vênus' ? 92 : 0);
    const air =
      body.environment?.model === 'giant' || [3, 4, 7, 8].includes(surfaceProfile.type)
        ? 1
        : 1 - Math.exp(-pressure / 0.05);
    gl.uniform1f(uniforms.uSurfaceSeed, surfaceProfile.seed);
    const genericMap = map && !getPlanetAssets()?.surfaces?.[surfaceAliases[body.name] || body.name];
    gl.uniform1f(uniforms.uSurfaceStyle, surfaceProfile.style || (genericMap ? -1 : 0));
    gl.uniform1f(uniforms.uAir, air);
    gl.uniform1f(uniforms.uType, surfaceProfile.type);
    gl.uniform1f(uniforms.uHasSun, options.light ? 1 : 0);
    gl.uniform1f(uniforms.uDetail, radius >= 16 ? 1 : 0);
    gl.uniform1f(uniforms.uEarthReady, renderer.earthReady ? 1 : 0);
    let water = 0;
    let ice = 0;
    let steam = 0;
    let heat = 0;
    let retained = 1;
    let cold = 0;
    let boiled = 0;
    let melt = 0;
    const stellarEffects = body.environment?.stellar_effects;
    if (body.environment && getLab()) {
      const climate = getLab().analyse(body, { time: options.time || 0, bodies: [] });
      if (climate.supported && !climate.pending) {
        const environment = body.environment;
        water = surfaceFlood(body, climate);
        ice = climate.ice_coverage;
        steam =
          climate.model === 'giant'
            ? 0
            : Math.min(1, Math.max(0, climate.pressure_bar - environment.dry_pressure_bar) / 5);
        heat = Math.min(1, Math.max(0, (environment.temperature_k - 900) / 1800));
        cold = ease01((273.16 - environment.temperature_k) / 18);
        if (stellarEffects || environment.impact_thermal) melt = climate.melt_fraction || 0;
        const ocean = stellarEffects?.initial.base_water_liters ?? environment.base_water_liters;
        if (ocean > 0) {
          retained = Math.min(1, (climate.liquid_liters + climate.ice_liters) / ocean);
          boiled = ease01((1 - retained - 0.002) / 0.998);
        }
      }
    }
    gl.uniform3fv(uniforms.uWaterPhase, [retained, cold, boiled]);
    gl.uniform1f(
      uniforms.uLunarTemp,
      body.impact_origin?.birth_a ? body.environment?.temperature_k || 0 : 0,
    );
    gl.uniform1f(uniforms.uMelt, melt);
    gl.uniform1f(
      uniforms.uResurfaced,
      Math.max(body.environment?.impact_thermal?.resurfaced || 0, stellarEffects?.resurfaced || 0),
    );
    gl.uniform1f(uniforms.uFragmentHeat, options.fragmentHeat || 0);
    const appearance = civilizationAppearance(body);
    for (const [key, value] of [
      ['uBiosphere', appearance.vegetation],
      ['uCities', appearance.cities],
      ['uDust', appearance.dust],
      ['uCivilDamage', appearance.damage],
    ])
      gl.uniform1f(uniforms[key], value);
    const fronts = new Float32Array(32);
    const changes = new Float32Array(16);
    const spreading = effects
      .filter((effect) => effect.airChange && impactAge(effect, now) < 12)
      .slice(-8);
    spreading.forEach((effect, i) => {
      fronts.set([...effect.point, impactAge(effect, now)], i * 4);
      changes.set(effect.airChange, i * 2);
    });
    gl.uniform4fv(uniforms['uAirFronts[0]'], fronts);
    gl.uniform2fv(uniforms['uAirChanges[0]'], changes);
    const sites = new Float32Array(32);
    const drifts = new Float32Array(24);
    const heats = new Float32Array(8);
    const deposits = new Float32Array(32);
    const weathering = new Float32Array(32);
    let activeSite = -1;
    let rain = [0, 0, 0, 0];
    for (const [i, crater] of history
      .filter((c) => c.diameter_km > 0)
      .slice(-8)
      .entries()) {
      const point = worldToSurface(body, crater.normal, crater.time);
      const r = Math.max(0.002, Math.min(0.5, crater.diameter_km / (2 * body.radius)));
      const drift = crater.downrange && worldToSurface(body, crater.downrange, crater.time);
      if (drift) drifts.set(drift, i * 3);
      sites.set([...point, r], i * 4);
      if (
        active &&
        !renderer.reducedMotion &&
        (crater.event_id
          ? active.event.id === crater.event_id
          : crater.time === active.event.time && dot3(point, active.point) > 0.99999)
      )
        activeSite = i;
      if (!crater.material || !lab?.impactState) {
        heats[i] = craterHeat(body, crater, options.time || 0);
        continue;
      }
      const s = lab.impactState(body, crater, options.time ?? 0);
      const gas = crater.material === 'gas';
      const mode = gas
        ? 3
        : crater.grazing
          ? 4
          : crater.material === 'water' && !crater.planetary
            ? 2
            : crater.material === 'ice'
              ? 5
              : 1;
      const mist = crater.vapor_kg > 0 ? s.mist * s.power : 0;
      deposits.set([mode, s.ice, s.metal, s.power], i * 4);
      weathering.set(
        [
          Math.min(80, gas ? s.age / s.stormDays : s.age),
          Math.min(Math.PI, s.distance),
          s.wave,
          mist,
        ],
        i * 4,
      );
      heats[i] = gas ? s.storm : s.heat;
      const fallen = crater.ejecta;
      if (fallen?.last_day != null) {
        const age = Math.max(0, crater.time + s.age - fallen.last_day);
        const rainStrength =
          Math.min(1, fallen.heat_j / Math.max(1, crater.energy_j * 0.002)) * Math.exp(-age / 0.65);
        const tangent =
          drift && Math.hypot(...drift) > 0.001 ? unit3(drift) : impactBasis(point).tangent;
        if (rainStrength > rain[3]) rain = [...unit3(cross3(point, tangent)), rainStrength];
      }
    }
    gl.uniform1f(uniforms.uActiveSite, activeSite);
    gl.uniform4fv(uniforms.uReturnPlane, rain);
    gl.uniform4fv(uniforms['uDeposit[0]'], deposits);
    gl.uniform4fv(uniforms['uWeathering[0]'], weathering);
    const fractures = new Float32Array(16);
    const fractureHeats = new Float32Array(4);
    for (const [i, c] of (body.environment?.craters || [])
      .filter((c) => c.fracture_radius > 0)
      .slice(-4)
      .entries()) {
      fractures.set([...worldToSurface(body, c.normal, c.time), c.fracture_radius], i * 4);
      fractureHeats[i] = body.environment?.impact_thermal
        ? Math.max(0, Math.min(1, (body.environment.temperature_k - 900) / 1800))
        : Math.exp(-Math.max(0, (options.time || 0) - c.time) / 120);
    }
    gl.uniform4fv(uniforms['uFractureSites[0]'], fractures);
    gl.uniform1fv(uniforms['uFractureHeat[0]'], fractureHeats);
    gl.uniform3fv(uniforms['uCraterDrift[0]'], drifts);
    gl.uniform4fv(uniforms['uCraterSites[0]'], sites);
    gl.uniform1fv(uniforms['uCraterHeat[0]'], heats);
    const priorWeight = renderer.reducedMotion ? 1 - ease01(age / 3) : 1;
    gl.uniform4fv(
      uniforms.uContactClimate,
      active?.contactClimate && !(renderer.reducedMotion && active.grazing)
        ? [...active.contactClimate, priorWeight]
        : [0, 0, 0, 0],
    );
    gl.uniform3fv(
      uniforms.uTideStress,
      new Float32Array([
        tide?.stress || 0,
        renderer.reducedMotion ? 0 : (tide?.stress || 0) * 50,
        tide?.heat || 0,
      ]),
    );
    gl.uniform1f(uniforms.uGrazing, active?.grazing ? power * (1 - ease01((age - 12) / 7)) : 0);
    for (const [key, value] of [
      ['uLabWater', water],
      ['uLabIce', ice],
      ['uLabSteam', steam],
      ['uLabHeat', heat],
    ])
      gl.uniform1f(uniforms[key], value);
    const tint = surfaceProfile.tint || body.color;
    gl.uniform3fv(
      uniforms.uTint,
      new Float32Array([1, 3, 5].map((i) => parseInt(tint.slice(i, i + 2), 16) / 255)),
    );
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, renderer.texture);
    gl.uniform1i(uniforms.uEarth, 0);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, renderer.cloudTexture);
    gl.uniform1i(uniforms.uEarthClouds, 4);
    gl.uniform1f(uniforms.uEarthCloudsReady, renderer.earthCloudsReady ? 1 : 0);
    if (crop) {
      const [left, bottom] = crop.map((span) =>
        Math.max(0, Math.floor((1 - span / side) * resolution * 0.5) - 1),
      );
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(left, bottom, resolution - 2 * left, resolution - 2 * bottom);
    }
    if (activeEffects && renderer.impactProgram) {
      beginImpactSurface(renderer, resolution);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      const uniforms = useGlobeProgram(renderer, renderer.impactProgram);
      bindImpactSurface(renderer);
      setSharedUniforms(uniforms);
      if (merging) {
        const source = active.projectile;
        const material = profile(source);
        const earth = source.name === 'Terra';
        gl.uniform4fv(uniforms.uImpactorClimate, [
          ...(active.projectileClimate || surfaceClimate(source)),
          material.type,
        ]);
        const atlas = earth ? null : renderer.surfaceMap(source, true);
        const ready = earth ? renderer.earthReady : atlas?.ready;
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, atlas?.ready ? atlas.texture : renderer.texture);
        gl.uniform1i(uniforms.uImpactorMap, 2);
        const turn =
          (renderer.rotationTime(source, active.event.time) / material.period) * 2 * Math.PI;
        gl.uniform3fv(uniforms.uImpactorMaterial, [
          degreesToRadians(material.tilt),
          turn % (2 * Math.PI),
          ready ? 1 : 0,
        ]);
        const tint = material.tint || source.color || '#b7a79b';
        gl.uniform3fv(
          uniforms.uImpactorTint,
          [1, 3, 5].map((i) => parseInt(tint.slice(i, i + 2), 16) / 255),
        );
      }
      gl.uniform4fv(uniforms.uContactRim, frame?.rim || [0, 0, 0, 0]);
      gl.uniform2fv(
        uniforms.uContactPulse,
        showVapor && frame?.rim ? [frame.phase, frame.pulse] : [0, 0],
      );
      const armStrength =
        active?.armPaths?.length && giantSolidEjecta(active, material)
          ? ease01((active.obliquity - 0.02) / 0.32)
          : 0;
      gl.uniform1f(uniforms.uGiantVapor, showVapor ? 1 + armStrength : 0);
      gl.uniform2fv(
        uniforms.uProjectileMix,
        projectileMix(active?.sourceMaterial || active?.event.pre_contact?.projectile),
      );
      let crustSlots = 0;
      if (slabs) {
        if (cloud?.plates.length) {
          const axes = new Float32Array(8);
          const crosses = new Float32Array(6);
          const atlas = cloud.plates[0].atlas;
          for (const piece of cloud.plates) {
            const { slot, axis, cross } = piece;
            axes.set([...axis, piece.handoff], 4 * slot);
            crosses.set(cross, 3 * slot);
            crustSlots = Math.max(crustSlots, slot + 1);
          }
          gl.uniform4fv(uniforms['uCrustAxis[0]'], axes);
          gl.uniform3fv(uniforms['uCrustCross[0]'], crosses);
          gl.activeTexture(gl.TEXTURE3);
          renderer.crustTexture ??= gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, renderer.crustTexture);
          if (renderer.uploadedCrust !== atlas) {
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
            gl.texImage2D(
              gl.TEXTURE_2D,
              0,
              gl.RGBA,
              2 * PLATE_TILE,
              PLATE_TILE,
              0,
              gl.RGBA,
              gl.UNSIGNED_BYTE,
              new Uint8Array(atlas.pixels.buffer),
            );
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            renderer.uploadedCrust = atlas;
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
          }
          gl.uniform1i(uniforms.uCrustMap, 3);
        }
        gl.uniform4fv(uniforms['uEjectaSlabs[0]'], slabs);
      }
      gl.uniform1f(uniforms.uCrustCount, crustSlots);
      gl.uniform1f(uniforms.uSlabCount, slabs ? slabs.length / 4 : 0);
      gl.uniform1f(uniforms.uEjectaGravity, ejectaGravity(active));
      gl.uniform1f(uniforms.uAtmosphericImpact, body.environment?.model === 'giant' ? 1 : 0);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    if (crop) gl.disable(gl.SCISSOR_TEST);
    if (tile) {
      tile.span = side;
      return true;
    }
    copyGlobe(target, renderer.canvas, 0, 0, resolution, drawX, drawY, side, body, options);
    if (tide?.shedding > 0) {
      const cameraMatrix = viewMatrix(options.yaw || 0, options.pitch || 0, options.roll || 0);
      const scale = radius * (options.zoom || 1);
      const center = options.center || [0, 0];
      target.save();
      target.globalAlpha = tide.shedding;
      target.fillStyle = body.color || '#e1b99c';
      for (let i = 0; i < 12; i++) {
        const reach = 1 + tide.stretch + tide.shedding * (0.06 + 0.5 * randomImpact(i + 41));
        const pos = tide.axis.map(
          (v, k) => v * reach + (randomImpact(i * 3 + k + 71) - 0.5) * 0.19 * tide.shedding,
        );
        const px = dot3(pos, cameraMatrix.slice(0, 3));
        const py = dot3(pos, cameraMatrix.slice(3, 6));
        if (Math.hypot(px, py) < 1 + tide.stretch && dot3(pos, cameraMatrix.slice(6, 9)) < 0)
          continue;
        target.beginPath();
        target.arc(
          x + (px - center[0]) * scale,
          y - (py - center[1]) * scale,
          scale * (0.009 + 0.012 * randomImpact(i + 91)),
          0,
          Math.PI * 2,
        );
        target.fill();
      }
      target.restore();
    }
    renderer.drawDebris(target, body, x, y, hostRadius, options, true, cloud);
    renderer.drawOrbitalMirrors(target, body, x, y, radius, options);
    renderer.drawOrbitalSunshade(target, body, x, y, radius, options);
    renderer.drawInfrastructure(target, body, x, y, radius, options);
    if (radius >= 64 || activeEffects || body.impact_disk?.length)
      renderer.recordDrawCost(visualNow() - started, resolution);
    return true;
  }

  // Pack small, independent globes in one WebGL drawing buffer. A single copy
  // into a 2D atlas avoids waiting for the driver once per moon. The caller
  // still composites each tile in depth order, between tails, flares and labels.
  function prepareOverview(renderer, items) {
    if (!renderer.available || items.length < 2) return;
    const slots = [];
    for (const { body, radius, options } of items) {
      if (
        !options ||
        radius < 2 ||
        radius >= 64 ||
        body.environment?.stellar_effects?.fragments.length ||
        body.impact_disk?.length ||
        body.impact_streams?.length ||
        body.lunar_contacts?.length ||
        renderer.hasActiveEffects(body.id) ||
        renderer.sceneImpacts(body, options).length
      )
        continue;
      const extent = globeExtent(profile(body));
      const size = globeResolution(radius * 2 * extent, options);
      if (size > 128 || approachTide(body, options.approachBodies, renderer.tideSettings)) continue;
      slots.push({ body, radius, options, size });
    }
    if (slots.length < 2) return;
    // Powers of two fit on aligned rows. Bound both the allocation and the
    // copy even for a crowded catalogue. Excess bodies use the normal path.
    slots.sort((a, b) => b.size - a.size);
    const area = slots.reduce((sum, slot) => sum + slot.size ** 2, 0);
    const side = Math.min(512, 2 ** Math.ceil(Math.log2(Math.sqrt(area))));
    const canvas = (renderer.overviewCanvas ??= document.createElement('canvas'));
    if (canvas.width !== side || canvas.height !== side) canvas.width = canvas.height = side;
    const context = canvas.getContext('2d');
    if (!context) return;
    if (renderer.canvas.width < side) renderer.canvas.width = renderer.canvas.height = side;

    const tiles = new Map();
    let left = 0;
    let bottom = 0;
    let rowHeight = 0;
    for (const { body, radius, options, size } of slots) {
      if (left + size > side) {
        bottom += rowHeight;
        left = rowHeight = 0;
      }
      if (bottom + size > side) break;
      const tile = { left, bottom, size, span: 0 };
      renderGlobe(
        renderer,
        context,
        body,
        0,
        0,
        radius,
        { ...options, approachBodies: undefined, viewport: undefined },
        tile,
      );
      tiles.set(body, tile);
      rowHeight = Math.max(rowHeight, size);
      left += size;
    }
    context.globalCompositeOperation = 'copy';
    context.drawImage(
      renderer.canvas,
      0,
      renderer.canvas.height - side,
      side,
      side,
      0,
      0,
      side,
      side,
    );
    return tiles;
  }

  // Artistic thresholds in parsecs refer to the explorable sample, not the
  // boundaries of the Milky Way. Use the catalog epoch, independent of playback.
  const localSky = { region: 'local', seed: 0 };
  function skyProfile(host) {
    if (!host?.position || !host.id || host.id === 'sun') return localSky;
    let seed = 2166136261;
    for (const character of host.id) seed = Math.imul(seed ^ character.charCodeAt(0), 16777619) >>> 0;
    const [x, y, z] = host.position;
    const radiusPc = Math.hypot(x, y);
    let region = 'disk';
    if (radiusPc < 4000) region = 'center';
    else if (radiusPc >= 8900 || Math.abs(z) >= 700) region = 'outer';
    else if (host.id === 'aavso-v1400-centauri') region = 'young';
    // No nebula or age survey is bundled. Vary the scenery deterministically
    // near the plane without assigning physical properties to any star.
    else if (Math.abs(z) < 200 && seed % 5 === 0) region = 'nebula';
    else if (Math.abs(z) < 200 && seed % 7 === 0) region = 'young';
    return { region, seed };
  }

  // Bake a small, seamless-in-time layer once. The grain and dust stay fixed
  // to the sky rather than following a planet's spin or the simulation clock.
  const textures = new Map();

  function skyTexture(profile) {
    // Keep the current system and one other view (e.g. comparison or genesis).
    const key = profile.region + profile.seed;
    if (!textures.has(key)) {
      if (textures.size >= 2) textures.delete(textures.keys().next().value);
      textures.set(key, bakeSky(profile));
    }
    return textures.get(key);
  }

  function prepareSky(host) {
    const profile = skyProfile(host);
    if (profile.region !== 'outer') skyTexture(profile);
  }

  function skyCanvas(w, h) {
    const canvas =
      typeof OffscreenCanvas === 'function'
        ? new OffscreenCanvas(w, h)
        : window.document?.createElement('canvas');
    if (!canvas) return null;
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }

  function bakeSky({ region, seed }) {
    const w = 800;
    const h = 500;
    const center = region === 'center';
    const young = region === 'young';
    const nebula = region === 'nebula';
    const offset = seed % 65536;
    const slope = seed ? 0.49 + randomImpact(offset) * 0.45 : 0.71;
    const intercept = 0.43 + slope / 2;
    const canvas = skyCanvas(w, h);
    if (!canvas) return null;
    const context = canvas.getContext('2d');
    const image = context?.createImageData?.(w, h);
    if (!image?.data) return null;
    const grid = new Float32Array(256 * 256);
    for (let i = 0; i < grid.length; i++) grid[i] = randomImpact(i + 29 + offset) - 0.5;
    function sample(x, y) {
      const i = Math.floor(x);
      const j = Math.floor(y);
      const a = i & 255;
      const b = (i + 1) & 255;
      const c = (j & 255) * 256;
      const d = ((j + 1) & 255) * 256;
      let u = x - i;
      let v = y - j;
      u *= u * (3 - 2 * u);
      v *= v * (3 - 2 * v);
      return (
        (grid[c + a] * (1 - u) + grid[c + b] * u) * (1 - v) +
        (grid[d + a] * (1 - u) + grid[d + b] * u) * v
      );
    }
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const x = i / w;
        const y = j / h;
        const t = y + slope * x - intercept;
        let u = x * 7;
        let v = t * 8;
        let gas = 0;
        const warp = sample(u, v);
        v += warp * 1.7;
        for (let k = 0, weight = 0.55; k < 7; k++, weight *= 0.69) {
          gas += weight * sample(u, v);
          const next = 1.78 * u - 1.04 * v;
          v = 1.04 * u + 1.78 * v;
          u = next;
        }
        const lane = t + 0.09 * warp + 0.08 * gas;
        const cloud = Math.exp(-lane * lane * 19);
        const dust = 0.86 * Math.exp(-Math.pow((lane + 0.038 * gas) / 0.04, 2));
        const grain = grid[(i + j * w) & 65535];
        const light = cloud * (1 - dust) * Math.max(0, 0.56 + gas * 2.6 + grain * 0.23);
        const p = (j * w + i) * 4;
        if (nebula || young) {
          // Turbulence bends the narrow emission fronts along the cloud edges.
          const ridge = lane + 0.14 * gas + 0.045 * warp;
          const wisps = Math.exp(-ridge * ridge * 175) * (0.7 + 0.6 * warp + grain * 0.14);
          const knot = Math.exp(-((x - 0.72) ** 2) * 18);
          const emission = light * (0.56 + knot * 0.56);
          image.data[p] = emission * (young ? 24 : 65) + wisps * (young ? 76 : 18);
          image.data[p + 1] = emission * (young ? 48 : 16) + wisps * 47;
          image.data[p + 2] = emission * (young ? 69 : 43) + wisps * (young ? 26 : 96);
        } else if (center) {
          const bulge = Math.exp(-((x - 0.64) ** 2) * 8);
          const gold = light * (0.6 + bulge * 0.5) + cloud * bulge * 0.25;
          image.data[p] = gold * 84;
          image.data[p + 1] = gold * 56;
          image.data[p + 2] = gold * 30 + light * 6;
        } else {
          const warm = Math.exp(-((x - 0.18) ** 2) * 9);
          image.data[p] = light * (15 + warm * 18);
          image.data[p + 1] = light * (23 + warm * 4);
          image.data[p + 2] = light * (39 - warm * 16);
        }
        image.data[p + 3] = 255;
      }
    context.putImageData(image, 0, 0);
    // Unresolved stars concentrate along the band. These are decorative only.
    for (let i = offset; i < offset + (center ? 13500 : 4400); i++) {
      const x = randomImpact(i + 96);
      const spread = randomImpact(i + 8300) + randomImpact(i + 16200) - 1;
      const y = intercept - slope * x + spread * 0.31;
      context.fillStyle = i % 4 && !center ? '#bfdcff' : '#ffdfc4';
      context.globalAlpha = (0.04 + 0.38 * randomImpact(i + 5290) ** 4) * (1 - Math.abs(spread));
      context.fillRect(x * w, y * h, center ? 0.87 : 0.68, center ? 0.87 : 0.68);
    }

    return canvas;
  }

  // A single transparent sprite serves all inclinations and distances.
  let spiral;
  function bakeSpiral() {
    const size = 128;
    const canvas = skyCanvas(size, size);
    const context = canvas?.getContext('2d');
    const image = context?.createImageData?.(size, size);
    if (!image?.data) return null;
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const x = (2 * i + 1) / size - 1;
        const y = (2 * j + 1) / size - 1;
        const r = Math.hypot(x, y);
        const core = Math.exp(-r * r * 52);
        const grain = randomImpact(i + j * size);
        const phase = Math.atan2(y, x) - Math.log(0.14 + r) * 2.5 + grain * 0.3;
        const arms = Math.cos(phase) ** 6 * (0.65 + grain * 0.7);
        const p = (j * size + i) * 4;
        image.data[p] = 152 + 120 * core;
        image.data[p + 1] = 176 + 62 * core;
        image.data[p + 2] = 245 - 44 * core;
        image.data[p + 3] = 160 * core + (38 + 96 * arms) * Math.max(0, 1 - r) ** 1.6;
      }
    }
    context.putImageData(image, 0, 0);
    return canvas;
  }

  // Very distant objects barely shift. Draw in screen space so the projected
  // disks retain their aspect ratio when a phone is rotated.
  function drawDistantGalaxies(context, width, height, seed, dx, dy) {
    if (spiral === undefined) spiral = bakeSpiral();
    if (!spiral) return;
    const scale = Math.min(width, height);
    for (let i = 0; i < 12; i++) {
      const key = (seed % 65536) + i;
      const x = (i === 0 ? 0.73 : randomImpact(key)) + dx * 0.06;
      const y = (i === 0 ? 0.26 : randomImpact(key + 20)) + dy * 0.06;
      const radius = scale * (i === 0 ? 0.055 : 0.012 + 0.023 * randomImpact(key + 40));
      context.save();
      context.translate(x * width, y * height);
      context.rotate(randomImpact(key + 60) * Math.PI);
      context.scale(radius, radius * (0.19 + randomImpact(key + 80) * 0.42));
      context.drawImage(spiral, -1, -1, 2, 2);
      context.restore();
    }
  }

  // The background has no random work, texture uploads or allocations per star per frame.
  const starGroups = Array.from({ length: 12 }, (_, group) => {
    const tier = Math.floor(group / 4);
    const count = [270, 74, 9][tier];
    return Array.from({ length: count }, (_, i) => ({
      x: randomImpact(i + group * 311),
      y: randomImpact(i + group * 311 + 4800),
      radius: [0.37, 0.61, 1.02][tier] * (0.72 + 0.55 * randomImpact(i + group * 311 + 9800)),
    }));
  });
  function drawStarfield(
    context,
    width,
    height,
    yaw = 0,
    pitch = 0,
    density = 1,
    deepSky = true,
    host = undefined,
  ) {
    const profile = skyProfile(host);
    const colors = ['167,202,255', '222,236,255', '255,229,198', '187,211,255'];
    const amount = Math.min(1, Math.sqrt((width * height) / 950000));
    const dx = 0.023 * Math.sin(yaw);
    const dy = 0.026 * Math.sin(pitch);
    context.save();
    const outer = profile.region === 'outer';
    if (outer) {
      context.fillStyle = '#02040b';
      context.fillRect(0, 0, width, height);
      drawDistantGalaxies(context, width, height, profile.seed, dx, dy);
      density *= 0.64;
    }
    const dust = deepSky && !outer && skyTexture(profile);
    if (dust) {
      context.globalCompositeOperation = 'lighter';
      context.globalAlpha = density * (profile.region === 'local' ? 0.52 : 0.84);
      context.drawImage(
        dust,
        (dx - 0.035) * width,
        (dy - 0.035) * height,
        width * 1.07,
        height * 1.07,
      );
      context.globalCompositeOperation = 'source-over';
      context.globalAlpha = 1;
    }
    for (let group = 0; group < starGroups.length; group++) {
      const tier = Math.floor(group / 4);
      // Keep the galactic map on its original single plane.
      const depth = deepSky ? [0.18, 0.46, 0.75][tier] : 1;
      const shiftX = dx * depth + (profile.seed % 997) / 997;
      const shiftY = dy * depth + (profile.seed % 991) / 991;
      const rgb = colors[group % 4];
      const points = starGroups[group];
      const count = Math.min(points.length, Math.ceil(points.length * amount * density));
      context.fillStyle = `rgba(${rgb},${[0.39, 0.57, 0.94][tier]})`;
      context.beginPath();
      for (let i = 0; i < count; i++) {
        const s = points[i];
        const x = ((s.x + 1 + shiftX) % 1) * width;
        const y = ((s.y + 1 + shiftY) % 1) * height;
        context.moveTo(x + s.radius, y);
        context.arc(x, y, s.radius, 0, Math.PI * 2);
      }
      context.fill();
      if (tier !== 2) continue;
      for (let i = 0; i < count; i++) {
        const s = points[i];
        const x = ((s.x + 1 + shiftX) % 1) * width;
        const y = ((s.y + 1 + shiftY) % 1) * height;
        const r = s.radius * 9;
        const glow = context.createRadialGradient(x, y, 0, x, y, r);
        glow.addColorStop(0, `rgba(${rgb},.54)`);
        glow.addColorStop(0.22, `rgba(${rgb},.13)`);
        glow.addColorStop(1, `rgba(${rgb},0)`);
        context.fillStyle = glow;
        context.fillRect(x - r, y - r, r * 2, r * 2);
        if (s.radius > 1.19) {
          context.fillRect(x - r, y - 0.35, r * 2, 0.7);
          context.fillRect(x - 0.35, y - r, 0.7, r * 2);
        }
      }
    }
    context.restore();
  }

  function drawBackdrop(g, width, height, host = undefined, yaw = 0, pitch = 0) {
    const glow = g.createRadialGradient(
      width * 0.48,
      height * 0.52,
      0,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.68,
    );
    glow.addColorStop(0, '#102039');
    glow.addColorStop(0.58, '#060e1c');
    glow.addColorStop(1, '#03060d');
    g.fillStyle = glow;
    g.fillRect(0, 0, width, height);
    g.save();
    drawStarfield(g, width, height, yaw, pitch, 0.82, true, host);
    const inset = width * 0.035;
    const length = width * 0.028;
    g.strokeStyle = '#86b6c327';
    g.lineWidth = Math.max(1, width / 700);
    for (const [x, y, dx, dy] of [
      [inset, inset, 1, 1],
      [width - inset, inset, -1, 1],
      [inset, height - inset, 1, -1],
      [width - inset, height - inset, -1, -1],
    ]) {
      g.beginPath();
      g.moveTo(x, y + dy * length);
      g.lineTo(x, y);
      g.lineTo(x + dx * length, y);
      g.stroke();
    }
    g.restore();
  }

  class GlobeControls {
    constructor(canvas, options) {
      this.canvas = canvas;
      this.options = options;
      this.pointers = new Map();
      this.velocity = [0, 0];
      this.lastStep = 0;
      this.pinching = false;
      canvas.addEventListener('pointerdown', (e) => this.down(e));
      canvas.addEventListener('pointermove', (e) => this.move(e));
      canvas.addEventListener('pointerup', (e) => this.up(e));
      canvas.addEventListener('pointercancel', (e) => this.cancel(e));
      canvas.addEventListener('lostpointercapture', (e) => this.cancel(e));
      canvas.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault();
          this.options.start?.();
          this.zoomBy(
            Math.exp(
              -Math.max(
                -240,
                Math.min(240, e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 300 : 1)),
              ) * 0.0015,
            ),
          );
        },
        { passive: false },
      );
      canvas.addEventListener('keydown', (e) => this.key(e));
      canvas.addEventListener('dblclick', (e) => {
        e.preventDefault();
        if (!this.options.picking?.()) this.options.reset?.();
      });
    }
    get dragging() {
      return this.pointers.size > 0;
    }
    get moving() {
      return Math.hypot(...this.velocity) > 0.003;
    }
    stop() {
      this.velocity = [0, 0];
      this.lastStep = 0;
    }
    reset() {
      this.pointers.clear();
      this.pinching = false;
      this.stop();
      this.canvas.classList?.remove?.('is-dragging');
    }
    // Keep pitch continuous across poles and full turns for drag, keys and inertia.
    change(view) {
      this.options.change({
        ...view,
        yaw: Math.atan2(Math.sin(view.yaw), Math.cos(view.yaw)),
        zoom: Math.max(1, Math.min(this.options.maxZoom?.() ?? 12, view.zoom || 1)),
      });
    }
    zoomBy(amount) {
      this.options.start?.();
      this.stop();
      const view = this.options.view();
      this.change({ ...view, zoom: (view.zoom || 1) * amount });
    }
    down(e) {
      if (e.button != null && e.button !== 0) return;
      this.options.start?.();
      this.stop();
      this.canvas.focus?.({ preventScroll: true });
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {}
      this.pointers.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
        time: e.timeStamp || 0,
        moved: false,
      });
      this.canvas.classList?.add?.('is-dragging');
      if (this.pointers.size > 1) {
        this.pinching = true;
        for (const p of this.pointers.values()) p.moved = true;
      }
    }
    move(event) {
      const pointer = this.pointers.get(event.pointerId);
      if (!pointer) return;
      const before = [...this.pointers.values()].slice(0, 2);
      const oldDistance =
        before.length === 2 ? Math.hypot(before[0].x - before[1].x, before[0].y - before[1].y) : 0;
      const dx = event.clientX - pointer.x;
      const dy = event.clientY - pointer.y;
      const elapsedSeconds = Math.max(
        0.008,
        Math.min(0.05, ((event.timeStamp || 0) - pointer.time) / 1000 || 1 / 60),
      );
      if (Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY) > 3)
        pointer.moved = true;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.time = event.timeStamp || 0;
      if (this.pointers.size > 1) {
        const pair = [...this.pointers.values()].slice(0, 2);
        const distance = Math.hypot(pair[0].x - pair[1].x, pair[0].y - pair[1].y);
        if (oldDistance > 8 && distance > 8) this.zoomBy(distance / oldDistance);
        return;
      }
      if (!pointer.moved) return;
      const radius = Math.max(35, this.options.radius());
      const view = this.options.view();
      const yaw = -dx / radius;
      const pitch = dy / radius;
      this.change(rotateView(view, yaw, pitch));
      this.velocity = [
        Math.max(-2, Math.min(2, yaw / elapsedSeconds)),
        Math.max(-2, Math.min(2, pitch / elapsedSeconds)),
      ];
    }
    up(e) {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      this.pointers.delete(e.pointerId);
      if (!p.moved && !this.pinching) this.options.tap?.(e);
      if (!this.pointers.size) {
        this.canvas.classList?.remove?.('is-dragging');
        if (
          this.pinching ||
          !this.options.inertia?.() ||
          !p.moved ||
          (e.timeStamp || 0) - p.time > 85
        )
          this.stop();
        else this.lastStep = visualNow();
        this.pinching = false;
      } else this.stop();
    }
    cancel(e) {
      if (this.pointers.delete(e.pointerId)) {
        this.stop();
        if (!this.pointers.size) {
          this.pinching = false;
          this.canvas.classList?.remove?.('is-dragging');
        }
      }
    }
    update(now) {
      if (this.dragging || !this.moving) return;
      const dt = Math.max(0, Math.min(0.05, (now - this.lastStep) / 1000));
      this.lastStep = now;
      if (!this.options.inertia?.()) {
        this.stop();
        return;
      }
      const decay = Math.exp(-dt * 14);
      const view = this.options.view();
      const distance = (1 - decay) / 14;
      this.change(rotateView(view, this.velocity[0] * distance, this.velocity[1] * distance));
      this.velocity = this.velocity.map((v) => v * decay);
      if (!this.moving) this.stop();
    }
    key(e) {
      const step = degreesToRadians(e.shiftKey ? 3 : 12);
      const moves = {
        ArrowLeft: [step, 0],
        ArrowRight: [-step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      if (moves[e.key]) {
        this.options.start?.();
        this.stop();
        const view = this.options.view();
        this.change(rotateView(view, ...moves[e.key]));
      } else if (e.key === '+' || e.key === '=') {
        this.options.start?.();
        this.zoomBy(1.2);
      } else if (e.key === '-' || e.key === '_') {
        this.options.start?.();
        this.zoomBy(1 / 1.2);
      } else if (e.key === 'Home' || e.key === '0') this.options.reset?.();
      else return;
      e.preventDefault();
      e.stopPropagation?.();
    }
  }

  /* Native WebGL spherical surfaces. Geography is local; other detail is procedural. */

  class PlanetRenderer {
    constructor({ deferGraphics = false } = {}) {
      this.tideSettings = { ...PlanetRenderer.tideSettings };
      /** @type {Map<string, number>} */
      this.playbackRotation;
      this.qualityLevel = 0;
      this.effectCost = 8;
      this.fastFrames = 0;
      this.encounterResolution = Infinity;
      this.fastEncounterFrames = 0;
      this.impactVisuals = new Map();
      this.knownImpacts = new Set();
      this.diskClips = new Map();
      this.lunarFlashes = new Map();
      this.knownContacts = new Set();
      this.rotationLocks = new Map();
      this.entryDistances = new Map();
      this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || false;
      this.available = false;
      /** @type {{key: string, texture: WebGLTexture, ready: boolean, requested?: boolean, detailed?: boolean}} */
      this.cloudMap;
      this.canvas = document.createElement('canvas');
      /** @type {HTMLCanvasElement} */
      this.overviewCanvas;
      this.canvas.width = this.canvas.height = 64;
      /** @type {WebGLRenderingContext | WebGL2RenderingContext | null} */
      this.gl = null;
      this.contextLost = false;
      this.contextLosses = 0;
      this.graphicsPreparation = null;
      let resumeScene = false;
      this.canvas.addEventListener?.('webglcontextlost', (event) => {
        event.preventDefault();
        resumeScene = this.available && !this.graphicsPreparation;
        this.contextLost = true;
        this.contextLosses++;
        this.graphicsDeferred = deferGraphics;
        this.available = false;
        this.earthReady = false;
        this.earthCloudsReady = false;
        this.loadEarthPixels();
      });
      this.canvas.addEventListener?.('webglcontextrestored', () => {
        this.contextLost = false;
        // Durante a carga, a própria operação em andamento fará a retomada.
        // Uma nova perda antes de terminar não pode disparar outro ciclo.
        if (!deferGraphics) this.initializeGL();
        else if (resumeScene && !this.graphicsPreparation)
          void this.prepareSystem(null).catch((error) => (this.error = error.message));
      });
      this.graphicsDeferred = deferGraphics;
      if (deferGraphics) this.loadEarthPixels();
      if (!deferGraphics) this.initializeGL();
    }
    loadEarthPixels() {
      return loadEarthPixels(this);
    }

    drawEarthCanvas(target, body, x, y, radius, options) {
      return drawEarthCanvas(this, target, body, x, y, radius, options);
    }

    initializeGL() {
      return initializeGL(this);
    }

    async prepareSystem(host, onStage = undefined) {
      if (this.graphicsPreparation) return this.graphicsPreparation;
      if (!this.graphicsDeferred) return;
      this.graphicsPreparation = this.prepareGraphics(host, onStage);
      try {
        await this.graphicsPreparation;
      } catch (error) {
        this.error = error.message;
        this.graphicsDeferred = true;
        this.available = false;
        throw error;
      } finally {
        this.graphicsPreparation = null;
      }
    }

    async prepareGraphics(host, onStage) {
      const lost = () => this.contextLost || this.gl?.isContextLost?.();
      const firstGeneration = this.contextLosses;
      for (let attempt = 0; attempt < 2; attempt++) {
        if (lost()) {
          onStage?.('recovering');
          const deadline = performance.now() + 10000;
          while (lost() && performance.now() < deadline)
            await new Promise((resolve) => setTimeout(resolve, 50));
          if (lost()) break;
        }
        const generation = this.contextLosses;
        if (initializeGL(this, true)) {
          try {
            const ready = warmGlobePrograms(this, onStage);
            if (host) prepareSky(host);
            this.debrisDustSprite(false);
            this.debrisDustSprite(true);
            await ready;
          } catch (error) {
            if (!lost() && generation === this.contextLosses) throw error;
          }
        } else if (!lost() && !this.gl) {
          this.loadEarthPixels();
          return;
        }
        if (this.available && !lost()) return;
        if (this.contextLosses > firstGeneration + 1) break;
      }
      throw new Error('O WebGL foi interrompido. Tente entrar novamente.');
    }

    surfaceMap(body, forContact = false, detailed = true) {
      return surfaceMap(this, body, forContact, detailed);
    }

    prepareCollision(target, source) {
      if (!this.available || !target || !source) return;
      // Durante a aproximação há tempo para decodificar os dois mapas. Alguns
      // mundos (como Vênus) só usam o albedo de contato ao começar a fusão.
      if (target.name === 'Terra') requestDetail(this, this.cloudMap);
      else this.surfaceMap(target);
      if (source.name === 'Terra') requestDetail(this, this.cloudMap);
      else if (source.kind === 'planet' || source.kind === 'moon') this.surfaceMap(source, true);
    }

    recordDrawCost(milliseconds, resolution = 0) {
      if (!Number.isFinite(milliseconds) || milliseconds < 0) return;
      if (resolution >= 128) {
        // O custo de um globo cresce aproximadamente com a área. Use o custo
        // da aproximação para dimensionar já o primeiro quadro do contato.
        if (milliseconds > 45) {
          const side = resolution * Math.sqrt(32 / milliseconds);
          this.encounterResolution = Math.min(
            this.encounterResolution,
            Math.max(128, Math.ceil(side / 16) * 16),
          );
          this.fastEncounterFrames = 0;
        } else if (resolution >= this.encounterResolution) {
          // Evite oscilações e não estime a capacidade da GPU a partir de luas pequenas.
          if (milliseconds >= 19) this.fastEncounterFrames = 0;
          else if (++this.fastEncounterFrames >= 8) {
            const next = Math.ceil((this.encounterResolution * 1.25) / 16) * 16;
            this.encounterResolution = next >= 1536 ? Infinity : next;
            this.fastEncounterFrames = 0;
          }
        }
      }
      this.effectCost = this.effectCost * 0.85 + milliseconds * 0.15;
      if (this.effectCost > 35) {
        this.qualityLevel = 2;
        this.fastFrames = 0;
      } else if (this.effectCost > 21) {
        this.qualityLevel = Math.max(1, this.qualityLevel);
        this.fastFrames = 0;
      } else if (this.effectCost < 11) {
        if (++this.fastFrames >= 45) {
          this.qualityLevel = Math.max(0, this.qualityLevel - 1);
          this.fastFrames = 0;
        }
      } else this.fastFrames = 0;
    }
    freezeRotation(body, time, reason = 'lab') {
      let lock = this.rotationLocks.get(body.id);
      if (!lock) {
        lock = { time, reasons: new Set() };
        this.rotationLocks.set(body.id, lock);
      }
      lock.reasons.add(reason);
    }
    resumeRotation(id, reason = 'lab') {
      const lock = this.rotationLocks.get(id);
      if (!lock) return;
      lock.reasons.delete(reason);
      if (!lock.reasons.size) this.rotationLocks.delete(id);
    }
    rotationTime(body, time) {
      return this.rotationLocks.get(body.id)?.time ?? this.playbackRotation?.get(body.id) ?? time;
    }
    stopLunarPlayback() {
      // Keep the contact IDs so a clock change cannot replay past mergers.
      this.diskClips.clear();
      this.lunarFlashes.clear();
    }
    observeImpacts(state, silent = false, silentContacts = silent, previousBodies, replayFrom) {
      return observeImpacts(this, state, silent, silentContacts, previousBodies, replayFrom);
    }

    beginImpactFrame(now) {
      beginImpactFrame(this, now);
    }

    activeImpacts(id, now = visualNow()) {
      return activeImpacts(this, id, now);
    }

    sceneImpacts(body, options) {
      return sceneImpacts(this, body, options);
    }

    hasActiveEffects(id) {
      return hasActiveEffects(this, id);
    }

    impactMaterial(body, point, event) {
      return impactMaterial(this, body, point, event);
    }

    impactView(body, now = visualNow(), projectile = null) {
      return impactView(this, body, now, projectile);
    }

    drawImpactOverlay(context, body, x, y, radius, options = {}) {
      return drawImpactOverlay(this, context, body, x, y, radius, options);
    }

    drawOrbitalSunshade(context, body, x, y, radius, options = {}) {
      return drawOrbitalSunshade(context, body, x, y, radius, options);
    }

    drawOrbitalMirrors(context, body, x, y, radius, options = {}) {
      return drawOrbitalMirrors(this, context, body, x, y, radius, options);
    }

    drawInfrastructure(context, body, x, y, radius, options = {}) {
      return drawInfrastructure(this, context, body, x, y, radius, options);
    }

    projectileImage(body, options) {
      return projectileImage(this, body, options);
    }

    drawGenesis(context, body, bodies, x, y, radius, options = {}) {
      return drawGenesis(this, context, body, bodies, x, y, radius, options);
    }

    meteorFrame(body, meteor, options) {
      return meteorFrame(this, body, meteor, options);
    }

    drawIncoming(context, body, bodies, x, y, radius, options = {}) {
      return drawIncoming(this, context, body, bodies, x, y, radius, options);
    }

    weatherTime(body, options = {}) {
      if (this.reducedMotion || options.bake || options.comparison) return 0;
      return (options.now ?? visualNow()) / 1000;
    }
    weatherFrame(body, now = visualNow()) {
      if (!body || this.reducedMotion) return 0;
      return [1, 3, 4, 6, 7, 8, 9, 14].includes(profile(body).type) ? Math.floor(now / 66) : 0;
    }
    debrisDustSprite(hot) {
      return debrisDustSprite(this, hot);
    }

    impactCloud(body, options, effects, scale, frameScale = 1) {
      return impactCloud(this, body, options, effects, scale, frameScale);
    }

    drawImpactArm(effect, seconds, scale, frameScale, center, project, volume, parcels, plates) {
      return drawImpactArm(
        this,
        effect,
        seconds,
        scale,
        frameScale,
        center,
        project,
        volume,
        parcels,
        plates,
      );
    }

    orbitalDust(body, time, scale, project, parcels) {
      return orbitalDust(this, body, time, scale, project, parcels);
    }

    drawDebrisStreams(context, body, x, y, scale, options, front, cloud) {
      return drawDebrisStreams(this, context, body, x, y, scale, options, front, cloud);
    }

    lunarCrust(seed) {
      return lunarCrust(this, seed);
    }

    drawLunarMineral(context, id, cx, cy, r, temperature, rotation = 0) {
      return drawLunarMineral(this, context, id, cx, cy, r, temperature, rotation);
    }

    drawLunarContact(g, c, t, m, x, y, scale, front) {
      return drawLunarContact(this, g, c, t, m, x, y, scale, front);
    }

    drawMagmaRain(context, packet, time, cameraMatrix, x, y, scale, front) {
      return drawMagmaRain(this, context, packet, time, cameraMatrix, x, y, scale, front);
    }

    drawDebris(target, body, x, y, radius, options, front, cloud) {
      return drawDebris(this, target, body, x, y, radius, options, front, cloud);
    }

    /** @param {CanvasRenderingContext2D} target
     * @param {import('../../types/simulation').CelestialBody} body
     * @param {number} x
     * @param {number} y
     * @param {number} radius
     * @param {import('../../types/rendering').RendererOptions} [options] */
    draw(target, body, x, y, radius, options = {}) {
      return renderGlobe(this, target, body, x, y, radius, options);
    }

    prepareOverview(items) {
      return prepareOverview(this, items);
    }

    drawOverview(target, body, x, y, radius, options, tile) {
      if (!tile) return this.draw(target, body, x, y, radius, options);
      const { left, bottom, size, span } = tile;
      copyGlobe(target, this.overviewCanvas, left, bottom, size, x, y, span, body, options);
      this.drawOrbitalMirrors(target, body, x, y, radius, options);
      this.drawOrbitalSunshade(target, body, x, y, radius, options);
      this.drawInfrastructure(target, body, x, y, radius, options);
      return true;
    }
  }
  PlanetRenderer.tideSettings = getCollisions()?.tideSettings;
  PlanetRenderer.tidalResponse = tidalResponse;
  PlanetRenderer.mergingFrame = mergingFrame;
  PlanetRenderer.contactView = contactView;
  PlanetRenderer.magmaDrop = magmaDrop;
  PlanetRenderer.diskPlayback = diskPlayback;
  PlanetRenderer.giantShard = giantShard;
  PlanetRenderer.debrisGrain = debrisGrain;
  PlanetRenderer.DEBRIS_GRAINS = DEBRIS_GRAINS;
  PlanetRenderer.debrisFlight = debrisFlight;
  PlanetRenderer.debrisAccretion = debrisAccretion;
  PlanetRenderer.debrisStructure = debrisStructure;
  PlanetRenderer.drawStarfield = drawStarfield;
  PlanetRenderer.homeView = homeView;
  PlanetRenderer.GlobeControls = GlobeControls;
  PlanetRenderer.drawBackdrop = drawBackdrop;
  PlanetRenderer.civilizationAppearance = civilizationAppearance;
  PlanetRenderer.shockCloudSample = shockCloudSample;
  PlanetRenderer.craterHeat = craterHeat;
  PlanetRenderer.impactStrain = impactStrain;
  PlanetRenderer.blendView = blendView;
  PlanetRenderer.IMPACT_LEAD = IMPACT_LEAD;
  PlanetRenderer.impactEffect = impactEffect;
  PlanetRenderer.impactEnvelope = impactEnvelope;
  PlanetRenderer.impactAge = impactAge;
  PlanetRenderer.impactTiming = impactTiming;
  PlanetRenderer.ejectaLanding = ejectaLanding;
  PlanetRenderer.ejectaCurtain = ejectaCurtain;
  PlanetRenderer.impactFront = impactFront;
  PlanetRenderer.drawMeteorHead = drawMeteorHead;
  PlanetRenderer.ejectaPosition = ejectaPosition;
  PlanetRenderer.impactBasis = impactBasis;
  PlanetRenderer.isVisiblePoint = isVisiblePoint;
  PlanetRenderer.IMPACT_DURATION = IMPACT_DURATION;
  PlanetRenderer.incomingStrength = incomingStrength;
  PlanetRenderer.surfaceToWorld = surfaceToWorld;
  PlanetRenderer.worldToSurface = worldToSurface;
  PlanetRenderer.surfaceCoordinates = surfaceCoordinates;
  PlanetRenderer.surfaceProjection = surfaceProjection;
  PlanetRenderer.pickSurface = pickSurface;
  PlanetRenderer.materialShader =
    '#define ORBITA_AUTHORING\n' +
    authoringShader +
    terrainShader +
    ' return vec4(clamp(color*bump,0.,1.),1.);\n}\nvoid main(){gl_FragColor=planet(vec2(0.));}';
  PlanetRenderer.vertexShader = vertex;
  PlanetRenderer.fragmentShader = fragment;
  PlanetRenderer.profile = profile;
  PlanetRenderer.viewMatrix = viewMatrix;
  PlanetRenderer.rotateView = rotateView;

  window.OrbitaPlanetRenderer = PlanetRenderer;

})();
