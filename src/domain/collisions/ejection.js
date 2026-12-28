import { DAYS_PER_JULIAN_YEAR, GRAVITATIONAL_CONSTANT_SI } from '../../core/physics/units.js';
import { SOLAR, downrange, AU, G, silicateDensity, rocheDistance } from './contact.js';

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
  const escapeSpeedSquared = (2 * GRAVITATIONAL_CONSTANT_SI * oldMass * SOLAR) / (oldRadius * 1000);
  // For a uniform launch-speed distribution the mean kinetic energy is
  // m v_max² / 6. Keep a share for heating, deformation and vaporization.
  // Otherwise fast impacts could launch several times the energy supplied.
  const speedRatio = 1.35;
  const reducedMass = (oldMass * projectile.mass) / host.mass;
  const kineticLimit = (3 * 0.82 * reducedMass) / speedRatio ** 2;
  const mass = Math.min(
    host.mass * 0.35,
    kineticLimit,
    projectile.mass * 0.8 + (energy / (escapeSpeedSquared * SOLAR)) * 0.6,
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
  const radius = host.radius / AU;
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
          Math.cbrt(((bandMass / samples) * SOLAR) / ((4 / 3) * Math.PI * silicateDensity)) / 1000,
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

export { rainDuration, torusRadius, eject };
