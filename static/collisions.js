// Gerado por build_offline.cjs a partir de src/infrastructure/browser/collisions.js
(function () {
  'use strict';

  // Data can arrive after startup, including inside a simulation worker.
  const inputs = {
    lab: () => undefined,
    waterMap: () => undefined,
  };

  // Orbital state uses AU, days and solar masses. Body radii stay in km.
  // See docs/tecnica/unidades.md for reference values and compatibility rounding.
  const G = 0.0002959122082855911; // AU³ / (solar mass × day²)
  const KM_PER_AU = 149597870.7;
  const SECONDS_PER_DAY = 86400;
  const DAYS_PER_JULIAN_YEAR = 365.25;
  const SOLAR_MASS_KG = 1.98847e30;
  const GRAVITATIONAL_CONSTANT_SI = 6.6743e-11; // m³ / (kg × s²)

  /** @param {number} auPerDay */
  function auPerDayToKmPerSecond(auPerDay) {
    return (auPerDay * KM_PER_AU) / SECONDS_PER_DAY;
  }

  const tideSettings = { rigidity: 1, maxStretch: 0.34, startRadii: 3 };
  // Near/far differential acceleration in units of the world's own surface gravity.
  function tideStress(body, other, separation, settings = tideSettings) {
    const radius = body.radius;
    const contact = radius + other.radius;
    const onset = settings.startRadii * Math.max(radius, other.radius);
    if (!(body.mass > 0 && other.mass > 0 && separation > contact && separation < onset)) return 0;
    const gradient =
      ((other.mass / body.mass) * 4 * (radius / separation) ** 3) /
      (1 - (radius / separation) ** 2) ** 2;
    const approachFraction = Math.min(1, (onset - separation) / (0.25 * (onset - contact)));
    return (
      (approachFraction * approachFraction * (3 - 2 * approachFraction) * gradient) /
      (Math.max(0.001, settings.rigidity) + gradient)
    );
  }
  // Bounded visual exposure. The response time is tuned for the game's close encounters.
  function heatAfterTide(heat, stress, seconds) {
    // Opening vents takes time even when the companion pulls very strongly.
    const rate = stress / (24 + 200 * stress);
    return heat + (1 - heat) * -Math.expm1(-seconds * rate);
  }
  // Solve |relativePosition + t * relativeDisplacement|² = radius².
  // The smaller root gives the first contact within this time step (0 ≤ t ≤ 1).
  /** @param {number[]} firstStart
   * @param {number[]} firstEnd
   * @param {number[]} secondStart
   * @param {number[]} secondEnd
   * @param {number} radius
   * @returns {number|null} */
  function contact(firstStart, firstEnd, secondStart, secondEnd, radius) {
    const relativePosition = firstStart.map((x, k) => x - secondStart[k]);
    const relativeDisplacement = firstEnd.map(
      (x, k) => x - firstStart[k] - (secondEnd[k] - secondStart[k]),
    );
    const distanceSquaredMinusRadiusSquared =
      relativePosition.reduce((s, x) => s + x * x, 0) - radius * radius;
    if (distanceSquaredMinusRadiusSquared <= 0) return 0;
    const motionSquared = relativeDisplacement.reduce((s, x) => s + x * x, 0);
    const linearCoefficient =
      2 * relativePosition.reduce((s, x, k) => s + x * relativeDisplacement[k], 0);
    const discriminant =
      linearCoefficient * linearCoefficient - 4 * motionSquared * distanceSquaredMinusRadiusSquared;
    if (motionSquared <= 1e-40 || linearCoefficient >= 0 || discriminant < 0) return null;
    const denominator = -linearCoefficient + Math.sqrt(discriminant);
    const contactFraction = denominator
      ? (2 * distanceSquaredMinusRadiusSquared) / denominator
      : null;
    return contactFraction !== null && contactFraction >= 0 && contactFraction <= 1
      ? contactFraction
      : null;
  }

  // Fluid Roche distance in AU, expressed directly in terms of primary mass.
  const silicateDensity = 3300;
  function rocheDistance(host) {
    return (
      (2.44 * Math.cbrt((3 * host.mass * SOLAR_MASS_KG) / (4 * Math.PI * silicateDensity))) / (1000 * KM_PER_AU)
    );
  }
  // Unit incoming velocity projected into the contact plane. Its magnitude is sin(incidence).
  function downrange(normal, velocity) {
    const speed = Math.hypot(...velocity);
    if (!speed) return [0, 0, 0];
    const radial = normal.reduce((sum, n, k) => sum + n * velocity[k], 0);
    return velocity.map((v, k) => (v - radial * normal[k]) / speed);
  }

  // Pressure-supported silicate vapor sits above the radius implied by
  // angular momentum alone. Denser, lower layers rain out first.
  const torusRadius = (rain) => 1.32 + 0.57 * (rain - 1);
  const rainDuration = (p) => p.settle * (p.rain || 1) * Math.log(2.6);
  function eject(state, host, projectile, energy, normal, time, oldMass, oldRadius, incoming) {
    if (
      !['planet', 'moon'].includes(host.kind) ||
      projectile.mass <= 0 ||
      oldMass <= 0 ||
      !(projectile.disruptive || (projectile.mass > 1e-9 && projectile.mass / oldMass > 0.001))
    )
      return 0;
    const count = 24;
    if (state.bodies.length + count + 2 > 1000) return 0;
    const escapeSpeedSquared = (2 * GRAVITATIONAL_CONSTANT_SI * oldMass * SOLAR_MASS_KG) / (oldRadius * 1000);
    // For a uniform launch-speed distribution the mean kinetic energy is
    // m v_max² / 6. Keep a share for heating, deformation and vaporization.
    // Otherwise fast impacts could launch several times the energy supplied.
    const speedRatio = 1.35;
    const reducedMass = (oldMass * projectile.mass) / host.mass;
    const kineticLimit = (3 * 0.82 * reducedMass) / speedRatio ** 2;
    const mass = Math.min(
      host.mass * 0.35,
      kineticLimit,
      projectile.mass * 0.8 + (energy / (escapeSpeedSquared * SOLAR_MASS_KG)) * 0.6,
    );
    if (mass <= 0) return 0;
    const total = host.mass;
    host.mass -= mass;
    host.radius *= Math.cbrt(host.mass / total);
    const u = normal;
    const axis = Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
    const dot = incoming.reduce((sum, x, k) => sum + x * u[k], 0);
    let v = incoming.map((x, k) => x - dot * u[k]);
    if (Math.hypot(...v) < 1e-12)
      v = [
        axis[1] * u[2] - axis[2] * u[1],
        axis[2] * u[0] - axis[0] * u[2],
        axis[0] * u[1] - axis[1] * u[0],
      ];
    const obliquity = Math.min(1, Math.hypot(...downrange(normal, incoming)));
    const length = Math.hypot(...v);
    v = v.map((x) => x / length);
    const batch = `debris-${state.collision_count}-${state.bodies.length}-${time.toFixed(8)}`;
    const radius = host.radius / KM_PER_AU;
    const gravitationalParameter = G * host.mass;
    const circular = Math.sqrt(gravitationalParameter / radius);
    // Uniform mass per launch speed. Bound material can dissipate radial
    // motion into a disk only if its angular momentum supports an exterior orbit.
    const tangentFraction = 0.68 + 0.3 * obliquity;
    const radialFraction = Math.sqrt(1 - tangentFraction ** 2);
    const ceiling = speedRatio * Math.hypot(...incoming);
    if (!ceiling) {
      host.radius *= Math.cbrt(total / host.mass);
      host.mass = total;
      return 0;
    }
    const escapeStart = Math.min(ceiling, Math.SQRT2 * circular);
    const diskStart = Math.min(escapeStart, circular / tangentFraction);
    /** @type {import('../../types/simulation').CollisionEvent['ejecta_budget']} */
    const budget = {};
    const packets = [];
    for (const [fate, low, high] of /** @type {Array<[string,number,number]>} */ ([
      ['fallback', 0, diskStart],
      ['orbit', diskStart, escapeStart],
      ['escape', escapeStart, ceiling],
    ])) {
      const bandMass = (mass * (high - low)) / ceiling;
      budget[fate] = { mass: bandMass, momentum: [0, 0, 0] };
      if (!bandMass) continue;
      const samples = fate === 'orbit' ? count : 1;
      for (let i = 0; i < samples; i++) {
        const band = Math.floor(i / 8);
        const group = band === 2 ? 1 : 0;
        const phase = (2 * Math.PI * (i % 8)) / 8;
        // Sample launch speeds across the bound band.
        const speed = low + (high - low) * (fate === 'orbit' ? (band + 0.5) / 3 : 0.5);
        const side = [
          u[1] * v[2] - u[2] * v[1],
          u[2] * v[0] - u[0] * v[2],
          u[0] * v[1] - u[1] * v[0],
        ];
        // Pair the two sides of the fan. A single-sided launch gives the
        // remnant an artificial kick perpendicular to the collision plane.
        const angle = fate === 'orbit' ? Math.sin(phase) * (0.18 + 0.6 * (1 - obliquity)) : 0;
        const tangent = v.map((x, k) => x * Math.cos(angle) + side[k] * Math.sin(angle));
        const launch = u.map((x, k) => speed * (radialFraction * x + tangentFraction * tangent[k]));
        const packet = {
          id: `${batch}-${fate === 'orbit' ? i : fate}`,
          name: {
            orbit: group ? 'Detritos em acreção' : 'Detritos do anel',
            fallback: 'Detritos em retorno',
            escape: 'Detritos em fuga',
          }[fate],
          kind: 'moon',
          parent: host.id,
          catalog: true,
          mass: bandMass / samples,
          radius:
            Math.cbrt(((bandMass / samples) * SOLAR_MASS_KG) / ((4 / 3) * Math.PI * silicateDensity)) / 1000,
          color: '#ffc38a',
          position: u.map((x, k) => host.position[k] + radius * x),
          velocity: launch.map((x, k) => host.velocity[k] + x),
        };
        const start = u.map((x) => x * radius);
        if (fate === 'orbit') {
          // Viscous spreading transfers specific angular momentum to the outer third.
          const meanJ = radius * (low + high) * 0.5 * tangentFraction;
          const outerRadius = Math.max(radius, rocheDistance(host)) * (1.1 + 0.002 * ((i % 8) - 3.5));
          const innerJ = (3 * meanJ - Math.sqrt(gravitationalParameter * outerRadius)) / 2;
          // An impact arm has an azimuthal overdensity. Differential rotation
          // brings neighboring condensates into contact at distinct epochs.
          const diskPhase = phase + 0.65 * obliquity * Math.sin(phase);
          const rain = 1 + ((i % 8) + band * 0.5) / 8;
          const a = group ? outerRadius : innerJ ** 2 / gravitationalParameter;
          // P = 2 pi r² / j. The hot inner stream retains its specific
          // angular momentum instead of racing around an orbit inside the rock.
          const period = group
            ? 2 * Math.PI * Math.sqrt(a ** 3 / gravitationalParameter)
            : (2 * Math.PI * (radius * torusRadius(rain)) ** 2) /
              Math.max(Math.abs(innerJ), 0.25 * radius * circular);
          packet.rotation_period_days = period;
          packet.kepler = {
            a,
            e: 0,
            mean: diskPhase - (2 * Math.PI * (time % period)) / period,
            period,
            u: [...u],
            v: [...v],
          };
          packet.debris = {
            rain,
            lunar: true,
            batch,
            group,
            obliquity,
            born: time,
            settle: group ? Math.max(2, period * 12) : 2,
            condense: Math.max(30 * DAYS_PER_JULIAN_YEAR, period * 80),
            launch: launch.map((x) => x / radius),
            launch_radius: radius,
          };
        } else {
          packet.stream = { batch, fate, born: time, start, launch, mu: gravitationalParameter };
          if (fate === 'fallback') {
            const a = 1 / (2 / radius - speed ** 2 / gravitationalParameter);
            const sinE = (radius * speed * radialFraction) / Math.sqrt(gravitationalParameter * a);
            const anomaly = Math.atan2(sinE, 1 - radius / a);
            packet.stream.duration =
              (2 * Math.PI - 2 * (anomaly - sinE)) * Math.sqrt(a ** 3 / gravitationalParameter);
          }
        }
        packets.push(packet);
        launch.forEach((x, k) => (budget[fate].momentum[k] += packet.mass * x));
      }
    }
    const recoil = [0, 1, 2].map(
      (k) => Object.values(budget).reduce((sum, g) => sum + g.momentum[k], 0) / total,
    );
    host.velocity = host.velocity.map((v, k) => v - recoil[k]);
    for (const p of packets) p.velocity = p.velocity.map((v, k) => v - recoil[k]);
    // Report inertial launch momenta in solar masses times AU/day.
    for (const band of Object.values(budget))
      band.momentum = band.momentum.map((v, k) => v + band.mass * host.velocity[k]);
    state.bodies.push(...packets);
    return { mass, budget, batch };
  }

  /** @param {import('../../types/simulation').DiskPacket} packet
   * @param {number} time
   * @param {number} [offset] */
  function diskMotion(packet, time, offset = 0) {
    const { u, v, period, born, launch } = packet;
    const meanMotion = (2 * Math.PI) / period;
    const age = Math.max(0, time - born);
    const clock = packet.orbitTime ?? time;
    const inner = packet.lunar && !packet.group;
    // Damped expansion in cylindrical coordinates. Blending Cartesian
    // positions used to take chords through the host and out the other side.
    // The outward, transverse and vertical launch velocities are matched
    // separately. The returned velocity is the derivative in simulation days.
    const dampingTime = period * (inner ? 0.08 : 0.094);
    const x = age / dampingTime;
    const decay = Math.exp(-x);
    const spread = 1 - (1 + x) * decay;
    const ds = (x * decay) / dampingTime;
    const flight = age * decay;
    const df = (1 - x) * decay;
    const radialSpeed = launch[0] * u[0] + launch[1] * u[1] + launch[2] * u[2];
    const tangentialSpeed = launch[0] * v[0] + launch[1] * v[1] + launch[2] * v[2];
    const angle = packet.mean + meanMotion * (born % period);
    // Unwrap the phase before adding neighboring grains, keeping a continuous arm.
    const phase = angle - 2 * Math.PI * Math.floor((angle + 0.55) / (2 * Math.PI)) + offset;
    const theta =
      meanMotion * (clock - born) + phase * spread + (tangentialSpeed - meanMotion) * flight;
    const omega = meanMotion + phase * ds + (tangentialSpeed - meanMotion) * df;
    let target = packet.a;
    let drift = 0;
    if (inner) {
      const duration = rainDuration(packet);
      const t = Math.min(1, age / duration);
      const surface = 1 / (packet.radius_scale || 1);
      const thickness = torusRadius(packet.rain || 1) - 1;
      target = surface * (1 + thickness * (1 - t ** 3));
      drift = t < 1 ? (-3 * surface * thickness * t * t) / duration : 0;
    }
    const r = 1 + (target - 1) * spread + radialSpeed * flight;
    const radialRate = (target - 1) * ds + drift * spread + radialSpeed * df;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    /** @type {import('../../types/simulation').Vector3} */
    const position = [0, 0, 0];
    /** @type {import('../../types/simulation').Vector3} */
    const velocity = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const radial = c * u[k] + s * v[k];
      const transverse = c * v[k] - s * u[k];
      const vertical = launch[k] - radialSpeed * u[k] - tangentialSpeed * v[k];
      position[k] = r * radial + vertical * flight;
      velocity[k] = radialRate * radial + omega * r * transverse + vertical * df;
    }
    return { position, velocity };
  }
  // Both playback and the integrator use the same prediction. Only evolve()
  // can actually consume a packet and write the contact to the catalogue.
  function nextConjunction(outer) {
    let hit = null;
    for (let i = 0; i < outer.length; i++)
      for (let j = i + 1; j < outer.length; j++) {
        const a = outer[i];
        const b = outer[j];
        const x = a.kepler;
        const y = b.kepler;
        const start = Math.max(
          a.debris.ready ?? a.debris.born + a.debris.settle * 2,
          b.debris.ready ?? b.debris.born + b.debris.settle * 2,
        );
        const nx = (2 * Math.PI) / x.period;
        const ny = (2 * Math.PI) / y.period;
        const dn = nx - ny;
        if (!dn || Math.abs(x.a - y.a) > (a.radius + b.radius) / KM_PER_AU) continue;
        if (
          Math.abs(nx * x.a - ny * y.a) >
          Math.sqrt((2 * G * (a.mass + b.mass) * KM_PER_AU) / (a.radius + b.radius))
        )
          continue;
        const turn = (y.mean - x.mean - dn * start) * Math.sign(dn);
        const at = start + (((turn % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) / Math.abs(dn);
        if (!hit || at < hit.at) hit = { a, b, at };
      }
    return hit;
  }
  function evolve(state, landings) {
    const batches = new Map();
    const removed = new Set();
    for (const b of state.bodies) {
      if (!b.debris?.lunar) continue;
      const key = b.debris.batch;
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key).push(b);
    }
    for (const packets of batches.values()) {
      const host = state.bodies.find((b) => b.id === packets[0].parent);
      if (!host) continue;
      const outer = [];
      for (const b of packets) {
        const d = b.debris;
        if (d.group && b.kepler.a >= rocheDistance(host)) {
          outer.push(b);
          continue;
        }
        const condensed = d.born + rainDuration(d);
        if (state.time < condensed) continue;
        landings?.push({ host, packet: b, time: condensed });
        host.mass += b.mass;
        host.radius = Math.cbrt(host.radius ** 3 + b.radius ** 3);
        removed.add(b.id);
      }
      // Advance to exact conjunctions so a time jump cannot skip encounters.
      while (outer.length > 1) {
        const hit = nextConjunction(outer);
        if (!hit || hit.at > state.time) break;
        const { at } = hit;
        const [a, b] = hit.a.mass >= hit.b.mass ? [hit.a, hit.b] : [hit.b, hit.a];
        const x = a.kepler;
        const y = b.kepler;
        const combinedMass = a.mass + b.mass;
        const angle = x.mean + (2 * Math.PI * (at % x.period)) / x.period;
        const distance = (((x.a * a.mass + y.a * b.mass) / combinedMass) * KM_PER_AU) / host.radius;
        const position = x.u.map(
          (v, k) => distance * (v * Math.cos(angle) + x.v[k] * Math.sin(angle)),
        );
        const tangent = x.u.map((v, k) => -v * Math.sin(angle) + x.v[k] * Math.cos(angle));
        (host.lunar_contacts ??= []).push({
          id: b.id,
          survivor: a.id,
          time: at,
          position,
          tangent,
          radius: b.radius / host.radius,
          survivor_radius: a.radius / host.radius,
          approach_sign: Math.sign(1 / y.period - 1 / x.period),
        });
        if (host.lunar_contacts.length > 32) host.lunar_contacts.shift();
        // Mass-weighted tangential momenta at contact set the circularized orbit.
        const specificJ =
          ((a.mass * 2 * Math.PI * x.a ** 2) / x.period +
            (b.mass * 2 * Math.PI * y.a ** 2) / y.period) /
          combinedMass;
        x.a = specificJ ** 2 / (G * host.mass);
        x.period = 2 * Math.PI * Math.sqrt(x.a ** 3 / (G * host.mass));
        x.mean = (angle - (2 * Math.PI * (at % x.period)) / x.period) % (2 * Math.PI);
        a.mass = combinedMass;
        a.radius = Math.cbrt(a.radius ** 3 + b.radius ** 3);
        a.debris.ready = at;
        removed.add(b.id);
        outer.splice(outer.indexOf(b), 1);
        if (x.a < rocheDistance(host)) {
          // Tidal disruption returns the merged mass to the inner debris flow.
          outer.splice(outer.indexOf(a), 1);
          a.debris.group = 0;
          delete a.debris.ready;
          if (state.time >= a.debris.born + a.debris.settle * (a.debris.rain || 1)) {
            landings?.push({ host, packet: a, time: at });
            host.mass += a.mass;
            host.radius = Math.cbrt(host.radius ** 3 + a.radius ** 3);
            removed.add(a.id);
          }
        }
      }
      if (outer.length === 1 && outer[0].debris.ready != null) {
        const moon = outer[0];
        const d = moon.debris;
        moon.impact_origin = { batch: d.batch, group: 1, formed: d.ready, birth_a: moon.kepler.a };
        moon.name = 'Lua de impacto 1';
        moon.color = '#b8b6b4';
        delete moon.debris;
        inputs.lab()?.formImpactMoon(moon, state);
      }
    }
    if (removed.size) {
      state.bodies = state.bodies.filter((b) => !removed.has(b.id));
      state.revision++;
    }
    const groups = new Map();
    for (const b of state.bodies)
      if (
        !b.debris?.lunar &&
        b.debris?.group > 0 &&
        state.time - b.debris.born >= b.debris.condense
      ) {
        const key = b.parent + ':' + b.debris.batch + ':' + b.debris.group;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(b);
      }
    for (const packets of groups.values()) {
      const first = packets[0];
      first.mass = packets.reduce((n, b) => n + b.mass, 0);
      first.radius = Math.cbrt(packets.reduce((n, b) => n + b.radius ** 3, 0));
      // The name is a label, not an identity: successive impacts can each form
      // a "Lua de impacto 1". Keep the parent batch after the packets disappear.
      first.impact_origin = {
        batch: first.debris.batch,
        group: first.debris.group,
        formed: first.debris.born + first.debris.condense,
      };
      first.name = `Lua de impacto ${first.debris.group}`;
      first.color = '#d7c5b1';
      delete first.debris;
      inputs.lab()?.formImpactMoon(first, state);
      const removed = new Set(packets.slice(1).map((b) => b.id));
      state.bodies = state.bodies.filter((b) => !removed.has(b.id));
      state.revision++;
    }
  }

  function bodyRecord(body) {
    const record = { kind: body.kind, mass_solar: body.mass, radius_km: body.radius };
    if (body.composition || body.kind === 'comet' || body.kind === 'asteroid')
      record.composition = inputs.lab().projectileComposition(body.composition, body.kind);
    else if (body.environment?.composition) record.composition = body.environment.composition;
    else if (body.exoplanet_class) record.composition = body.exoplanet_class;
    return record;
  }
  function contactMaterial(body, normal, time, state) {
    if (body.kind === 'star') return 'plasma';
    if (['neutron_star', 'black_hole', 'pulsar', 'magnetar'].includes(body.kind)) return 'unknown';
    const lab = inputs.lab();
    if (lab.giant(body)) return 'gas';
    const metrics = lab.analyse(body, state);
    if (metrics.coverage >= 1) return 'water';
    if (body.name === 'Terra') {
      const map = inputs.waterMap();
      const dot = (axis) => normal.reduce((sum, n, k) => sum + n * axis[k], 0);
      const longitude = Math.atan2(
        dot(lab.surfaceNormal(body, 0, 90, time)),
        dot(lab.surfaceNormal(body, 0, 0, time)),
      );
      const latitude = Math.asin(
        Math.max(-1, Math.min(1, dot(lab.surfaceNormal(body, 90, 0, time)))),
      );
      const x = Math.min(map.width - 1, Math.floor((longitude / (2 * Math.PI) + 0.5) * map.width));
      const y = Math.min(map.height - 1, Math.floor((0.5 - latitude / Math.PI) * map.height));
      const pixel = y * map.width + x;
      if (parseInt(map.hex[pixel >> 2], 16) & (8 >> (pixel % 4))) {
        if (metrics.ice_liters > 0) return 'ice';
        if (metrics.liquid_liters > 0 || metrics.pending) return 'water';
      }
      return 'rock';
    }
    if (metrics.ice_coverage >= 1) return 'ice';
    if (body.composition?.metal === 100) return 'metal';
    if (body.composition?.water === 100) return 'ice';
    if (body.kind === 'comet' || (body.composition && body.composition.rock !== 100)) return 'mixed';
    return 'rock';
  }
  function validateRecord(record) {
    if (
      !record ||
      !Number.isFinite(record.mass_solar) ||
      record.mass_solar < 0 ||
      !Number.isFinite(record.radius_km) ||
      record.radius_km <= 0
    )
      throw new Error('Corpo pré-contato inválido.');
    const result = { mass_solar: record.mass_solar, radius_km: record.radius_km };
    if (record.kind != null) {
      if (
        ![
          'star',
          'planet',
          'moon',
          'comet',
          'asteroid',
          'neutron_star',
          'black_hole',
          'pulsar',
          'magnetar',
        ].includes(record.kind)
      )
        throw new Error('Tipo pré-contato inválido.');
      result.kind = record.kind;
    }
    if (record.composition != null) {
      if (typeof record.composition === 'string') {
        if (record.composition.length > 160) throw new Error('Composição pré-contato inválida.');
        result.composition = record.composition;
      } else result.composition = inputs.lab().projectileComposition(record.composition);
    }
    return result;
  }

  // Gameplay approximation for a grazing encounter between two solid worlds.
  function grazingContact(a, b, normal, incoming) {
    if (
      ![a, b].every(
        (body) =>
          body.mass > 0 && ['planet', 'moon'].includes(body.kind) && !inputs.lab().giant(body),
      )
    )
      return null;
    const radial = incoming.reduce((sum, v, k) => sum + v * normal[k], 0);
    const speed = Math.hypot(...incoming);
    const escape = Math.sqrt((2 * G * (a.mass + b.mass) * KM_PER_AU) / (a.radius + b.radius));
    if (radial > 0 || -radial > speed * 0.5 || speed < 1.3 * escape) return null;
    // Keep tangential motion and return half the incoming normal speed.
    return { impulse: -1.5 * radial, lossFraction: 0.75 * (radial / speed) ** 2 };
  }
  function separateWorlds(a, b, ca, cb, normal, impulse, starts, f, dt) {
    const total = a.mass + b.mass;
    const radius = (a.radius + b.radius) / KM_PER_AU;
    const gap =
      radius * 1e-7 + 16 * Number.EPSILON * Math.max(1, ...ca.map(Math.abs), ...cb.map(Math.abs));
    const correction = radius + gap - Math.hypot(...cb.map((x, k) => x - ca[k]));
    for (const [body, center, weight] of [
      [a, ca, -b.mass / total],
      [b, cb, a.mass / total],
    ]) {
      body.velocity = body.velocity.map((v, k) => v + weight * impulse * normal[k]);
      const contactCenter = center.map((x, k) => x + weight * correction * normal[k]);
      // Extrapolate the new segment back to fraction zero for subsequent swept contacts.
      starts.set(
        body.id,
        contactCenter.map((x, k) => x - f * dt * body.velocity[k]),
      );
      body.position = contactCenter.map((x, k) => x + (1 - f) * dt * body.velocity[k]);
    }
    if (b.parent === a.id) delete b.parent;
    if (a.parent === b.id) delete a.parent;
  }
  function fuse(state, starts, stepDays, beforeContact, afterContact) {
    /** @type {import('../../types/simulation').CollisionEvent[]} */
    const events = [];
    let floorFraction = 0;
    for (;;) {
      const bodies = state.bodies.filter((b) => !b.catalog);
      let best = null;
      for (let i = 0; i < bodies.length; i++)
        for (let j = i + 1; j < bodies.length; j++) {
          const firstBody = bodies[i];
          const secondBody = bodies[j];
          const a0 = starts
            .get(firstBody.id)
            .map((v, k) => v + floorFraction * (firstBody.position[k] - v));
          const b0 = starts
            .get(secondBody.id)
            .map((v, k) => v + floorFraction * (secondBody.position[k] - v));
          const local = contact(
            a0,
            firstBody.position,
            b0,
            secondBody.position,
            (firstBody.radius + secondBody.radius) / KM_PER_AU,
          );
          const f = local === null ? null : floorFraction + (1 - floorFraction) * local;
          if (f !== null && (!best || f < best.f)) best = { f, a: firstBody, b: secondBody };
        }
      if (!best) break;
      let { a, b, f } = best;
      floorFraction = f;
      if (
        b.id === 'sun' ||
        (a.id !== 'sun' && (b.mass > a.mass || (b.mass === a.mass && b.radius > a.radius)))
      )
        [a, b] = [b, a];
      // Finish the preceding climate interval while both worlds still have
      // their original dimensions, reservoirs and gravity.
      beforeContact?.(state.time + f * stepDays);
      delete a.tidal_heating;
      delete b.tidal_heating;
      const oldMass = a.mass;
      const oldRadius = a.radius;
      const total = a.mass + b.mass;
      const wa = total ? a.mass / total : 0.5;
      const wb = 1 - wa;
      const ca = starts.get(a.id).map((v, k) => v + f * (a.position[k] - v));
      const cb = starts.get(b.id).map((v, k) => v + f * (b.position[k] - v));
      const position = ca.map((v, k) => wa * v + wb * cb[k]);
      const speed = auPerDayToKmPerSecond(Math.hypot(...a.velocity.map((v, k) => v - b.velocity[k])));
      const names = [a.name, b.name];
      const energy = total ? ((0.5 * a.mass * b.mass) / total) * SOLAR_MASS_KG * (speed * 1000) ** 2 : 0;
      const impactorRadius = b.radius;
      const density = (b.mass * SOLAR_MASS_KG) / ((4 / 3) * Math.PI * (b.radius * 1000) ** 3);
      let normal = cb.map((v, k) => v - ca[k]);
      const norm = Math.hypot(...normal);
      normal = norm ? normal.map((v) => v / norm) : [1, 0, 0];
      const incoming = b.velocity.map((x, k) => x - a.velocity[k]);
      const pre_contact = {
        target: bodyRecord(a),
        projectile: bodyRecord(b),
        material: contactMaterial(a, normal, state.time + f * stepDays, state),
      };
      const grazing = norm > 0 && grazingContact(a, b, normal, incoming);
      /** @type {ReturnType<typeof eject> | undefined} */
      let ejected;
      if (grazing) {
        pre_contact.second_material = contactMaterial(
          b,
          normal.map((v) => -v),
          state.time + f * stepDays,
          state,
        );
        separateWorlds(a, b, ca, cb, normal, grazing.impulse, starts, f, stepDays);
      } else {
        a.position = a.position.map((v, k) => wa * v + wb * b.position[k]);
        a.velocity = a.velocity.map((v, k) => wa * v + wb * b.velocity[k]);
        starts.set(
          a.id,
          starts.get(a.id).map((v, k) => wa * v + wb * starts.get(b.id)[k]),
        );
        if ((a.mass > 0 && b.mass > 0) || total === 0)
          a.radius = Math.cbrt(a.radius ** 3 + b.radius ** 3);
        a.mass = total;
        if (a.parent === a.id || a.parent === b.id) delete a.parent;
        // Preserve a launched world's satellites instead of deleting their mass.
        if (['planet', 'moon'].includes(a.kind))
          for (const child of state.bodies.filter((m) => m.catalog && m.parent === b.id)) {
            child.parent = a.id;
            if (child.stream) continue;
            child.kepler.a = Math.max(child.kepler.a, ((a.radius + child.radius) * 3) / KM_PER_AU);
            child.kepler.period = 2 * Math.PI * Math.sqrt(child.kepler.a ** 3 / (G * a.mass));
          }
        const removed = new Set([
          b.id,
          ...state.bodies.filter((m) => m.catalog && m.parent === b.id).map((m) => m.id),
        ]);
        for (const child of state.bodies)
          if (!child.catalog && child.parent === b.id && child.id !== a.id) {
            if (a.kind === 'planet') child.parent = a.id;
            else delete child.parent;
          }
        state.bodies = state.bodies.filter((body) => !removed.has(body.id));
        ejected = eject(
          state,
          a,
          b,
          energy,
          normal,
          state.time + f * stepDays,
          oldMass,
          oldRadius,
          incoming,
        );
      }
      const water =
        typeof pre_contact.projectile.composition === 'object'
          ? (b.mass * SOLAR_MASS_KG * pre_contact.projectile.composition.water) / 100
          : b.environment?.water_liters || 0;
      events.push({
        pre_contact,
        ejected_mass_solar: ejected ? ejected.mass : 0,
        ...(ejected && ejected.budget
          ? { ejecta_budget: ejected.budget, ejecta_batch: ejected.batch }
          : {}),
        id:
          globalThis.crypto?.randomUUID?.() ||
          `impact-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        type: 'collision',
        number: state.collision_count + events.length + 1,
        time: state.time + f * stepDays,
        position,
        velocity: /** @type {import('../../types/simulation').Vector3} */ ([...a.velocity]),
        delivered_water_kg: grazing ? 0 : water,
        names,
        energy_j: grazing ? energy * grazing.lossFraction : energy,
        impactor_radius_km: impactorRadius,
        impactor_density: density,
        incoming_kms: incoming.map((v) => auPerDayToKmPerSecond(v)),
        normal,
        survivor: a.id,
        ...(grazing ? { second_survivor: b.id, removed: '' } : { removed: b.id }),
        speed_kms: speed,
        color: a.color,
      });
      // Resolve this hit before searching the remainder of the swept step.
      afterContact?.(events.at(-1), a, grazing ? b : null);
    }
    return events;
  }

  function validate(data) {
    const count = data.collision_count ?? 0;
    const input = data.events ?? [];
    if (
      !Number.isInteger(count) ||
      count < 0 ||
      count > 1e9 ||
      !Array.isArray(input) ||
      input.length > 24
    )
      throw new Error('Histórico de colisões inválido.');
    const events = input.map((e, index) => {
      if (
        !e ||
        e.type !== 'collision' ||
        !Array.isArray(e.names) ||
        e.names.length !== 2 ||
        !/^#[0-9a-f]{6}$/i.test(e.color)
      )
        throw new Error('Evento de colisão inválido.');
      for (const key of ['position', 'velocity'])
        if (
          !Array.isArray(e[key]) ||
          e[key].length !== 3 ||
          e[key].some((x) => typeof x !== 'number' || !Number.isFinite(x) || Math.abs(x) > 1e12)
        )
          throw new Error('Coordenadas do impacto inválidas.');
      for (const key of ['time', 'speed_kms'])
        if (typeof e[key] !== 'number' || !Number.isFinite(e[key]) || e[key] < 0)
          throw new Error('Tempo ou velocidade do impacto inválido.');
      const number = e.number ?? index + 1;
      if (!Number.isInteger(number) || number < 0 || number > 1e9)
        throw new Error('Número do impacto inválido.');
      const physics = {};
      for (const key of [
        'ejected_mass_solar',
        'delivered_water_kg',
        'energy_j',
        'impactor_radius_km',
        'impactor_density',
        'crater_km',
      ])
        if (e[key] != null) {
          if (typeof e[key] !== 'number' || !Number.isFinite(e[key]) || e[key] < 0 || e[key] > 1e50)
            throw new Error('Dados físicos do impacto inválidos.');
          physics[key] = e[key];
        }
      if (e.ejecta_budget != null) {
        if (e.ejecta_batch != null) physics.ejecta_batch = String(e.ejecta_batch).slice(0, 80);
        physics.ejecta_budget = {};
        for (const fate of ['fallback', 'orbit', 'escape']) {
          const band = e.ejecta_budget[fate];
          if (
            !band ||
            !Number.isFinite(band.mass) ||
            band.mass < 0 ||
            !Array.isArray(band.momentum) ||
            band.momentum.length !== 3 ||
            !band.momentum.every(Number.isFinite)
          )
            throw new Error('Balanço dos detritos inválido.');
          physics.ejecta_budget[fate] = { mass: band.mass, momentum: [...band.momentum] };
        }
      }
      if (e.second_survivor !== undefined) {
        if (
          typeof e.second_survivor !== 'string' ||
          !e.second_survivor ||
          e.second_survivor.length > 80 ||
          e.second_survivor === e.survivor ||
          e.removed
        )
          throw new Error('Segundo sobrevivente inválido.');
        physics.second_survivor = e.second_survivor;
      }
      if (e.pre_contact !== undefined) {
        const record = e.pre_contact;
        const materials = ['rock', 'ice', 'water', 'gas', 'plasma', 'metal', 'mixed', 'unknown'];
        if (
          !record ||
          !materials.includes(record.material) ||
          (record.second_material != null && !materials.includes(record.second_material))
        )
          throw new Error('Material do contato inválido.');
        physics.pre_contact = {
          target: validateRecord(record.target),
          projectile: validateRecord(record.projectile),
          material: record.material,
        };
        if (record.second_material != null)
          physics.pre_contact.second_material = record.second_material;
      }
      if (e.incoming_kms != null) {
        if (
          !Array.isArray(e.incoming_kms) ||
          e.incoming_kms.length !== 3 ||
          e.incoming_kms.some((v) => !Number.isFinite(v) || Math.abs(v) > 1e12)
        )
          throw new Error('Velocidade de chegada inválida.');
        physics.incoming_kms = [...e.incoming_kms];
      }
      if (e.normal != null) {
        if (
          !Array.isArray(e.normal) ||
          e.normal.length !== 3 ||
          e.normal.some((v) => typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 1)
        )
          throw new Error('Normal do impacto inválida.');
        physics.normal = [...e.normal];
      }
      return {
        ...physics,
        id: String(e.id || '').slice(0, 80),
        type: 'collision',
        number,
        time: e.time,
        speed_kms: e.speed_kms,
        position: [...e.position],
        velocity: [...e.velocity],
        names: e.names.map((n) => String(n).slice(0, 40)),
        survivor: String(e.survivor || '').slice(0, 80),
        removed: String(e.removed || '').slice(0, 80),
        color: e.color,
      };
    });
    return { events, collision_count: count };
  }

  function validateBody(body) {
    const fields = {};
    if (body.lunar_contacts != null) {
      if (!Array.isArray(body.lunar_contacts) || body.lunar_contacts.length > 32)
        throw new Error('Contatos lunares inválidos.');
      fields.lunar_contacts = body.lunar_contacts.map((c) => {
        if (
          !c ||
          typeof c.id !== 'string' ||
          c.id.length > 100 ||
          !Number.isFinite(c.time) ||
          !Number.isFinite(c.radius) ||
          c.radius <= 0 ||
          !Array.isArray(c.position) ||
          c.position.length !== 3 ||
          !c.position.every(Number.isFinite)
        )
          throw new Error('Contato lunar inválido.');
        const contact = { id: c.id, time: c.time, position: [...c.position], radius: c.radius };
        if (c.survivor != null) {
          if (
            typeof c.survivor !== 'string' ||
            !c.survivor.length ||
            c.survivor.length > 100 ||
            !Number.isFinite(c.survivor_radius) ||
            c.survivor_radius <= 0 ||
            ![1, -1].includes(c.approach_sign) ||
            !Array.isArray(c.tangent) ||
            c.tangent.length !== 3 ||
            !c.tangent.every(Number.isFinite)
          )
            throw new Error('Participantes do contato inválidos.');
          Object.assign(contact, {
            survivor: c.survivor,
            survivor_radius: c.survivor_radius,
            approach_sign: c.approach_sign,
            tangent: [...c.tangent],
          });
        }
        return contact;
      });
    }
    if (body.tidal_heating != null) {
      const { source, heat } = body.tidal_heating;
      if (
        typeof source !== 'string' ||
        !source.length ||
        source.length > 80 ||
        !Number.isFinite(heat) ||
        heat < 0 ||
        heat > 1
      )
        throw new Error('Aquecimento de maré inválido.');
      fields.tidal_heating = { source, heat };
    }
    if (body.disruptive != null) {
      if (typeof body.disruptive !== 'boolean') throw new Error('Lançamento inválido.');
      fields.disruptive = body.disruptive;
    }
    if (body.impact_origin != null) {
      const origin = body.impact_origin;
      if (
        body.kind !== 'moon' ||
        typeof origin !== 'object' ||
        typeof origin.batch !== 'string' ||
        !origin.batch.length ||
        origin.batch.length > 80 ||
        ![1, 2].includes(origin.group)
      )
        throw new Error('Origem da lua inválida.');
      fields.impact_origin = { batch: origin.batch, group: origin.group };
      if (Number.isFinite(origin.birth_a) && origin.birth_a > 0)
        fields.impact_origin.birth_a = origin.birth_a;
      if (origin.formed != null) {
        if (!Number.isFinite(origin.formed) || origin.formed < 0)
          throw new Error('Instante de formação inválido.');
        fields.impact_origin.formed = origin.formed;
      }
    }
    const finiteVector = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
    if (body.stream != null) {
      const { batch, fate, born, start, launch, mu, duration } = body.stream;
      if (
        !body.catalog ||
        body.kind !== 'moon' ||
        body.debris ||
        typeof batch !== 'string' ||
        batch.length > 80 ||
        !['fallback', 'escape'].includes(fate) ||
        !Number.isFinite(born) ||
        born < 0 ||
        !finiteVector(start) ||
        !Math.hypot(...start) ||
        !finiteVector(launch) ||
        !Number.isFinite(mu) ||
        mu <= 0 ||
        (fate === 'fallback' && !(Number.isFinite(duration) && duration > 0))
      )
        throw new Error('Faixa de detritos inválida.');
      fields.stream = {
        batch,
        fate,
        born,
        start: [...start],
        launch: [...launch],
        mu,
        ...(fate === 'fallback' ? { duration } : {}),
      };
    }
    if (body.debris != null) {
      const d = body.debris;
      if (
        !body.catalog ||
        body.kind !== 'moon' ||
        !d ||
        typeof d.batch !== 'string' ||
        d.batch.length > 80 ||
        ![0, 1, 2].includes(d.group)
      )
        throw new Error('Detritos inválidos.');
      for (const key of ['born', 'settle', 'condense'])
        if (typeof d[key] !== 'number' || !Number.isFinite(d[key]) || d[key] < 0 || d[key] > 1e10)
          throw new Error('Tempo dos detritos inválido.');
      if (d.settle <= 0 || d.condense <= 0) throw new Error('Evolução dos detritos inválida.');
      if (
        d.obliquity != null &&
        (!Number.isFinite(d.obliquity) || d.obliquity < 0 || d.obliquity > 1)
      )
        throw new Error('Incidência inválida.');
      fields.debris = /** @type {import('../../types/simulation').Debris} */ ({
        ...(d.obliquity != null ? { obliquity: d.obliquity } : {}),
        batch: d.batch,
        group: d.group,
        born: d.born,
        settle: d.settle,
        condense: d.condense,
      });
      if (d.lunar === true) {
        fields.debris.lunar = true;
        fields.debris.rain = Number.isFinite(d.rain) ? Math.min(2, Math.max(1, d.rain)) : 1;
      }
      if (Number.isFinite(d.ready) && d.ready >= d.born) fields.debris.ready = d.ready;
      if (d.launch != null) {
        if (!finiteVector(d.launch) || !Number.isFinite(d.launch_radius) || d.launch_radius <= 0)
          throw new Error('Velocidade de ejeção inválida.');
        Object.assign(fields.debris, { launch: [...d.launch], launch_radius: d.launch_radius });
      }
    }
    return fields;
  }

  /* Swept contacts, fusion and a bounded, mass-conserving debris/accretion game model. */

  const collisions = {
    tideSettings,
    tideStress,
    heatAfterTide,
    contact,
    downrange,
    rocheDistance,
    rainDuration,
    nextConjunction,
    diskMotion,
    fuse,
    validate,
    evolve,
    validateBody,
  };

  inputs.lab = () => window.OrbitaLab;
  inputs.waterMap = () => window.ORBITA_EARTH_WATER;
  window.OrbitaCollisions = collisions;

})();
