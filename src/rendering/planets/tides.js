import { KM_PER_AU } from '../../core/physics/units.js';
import { getCollisions } from '../../infrastructure/browser/services.js';
import { ease01, impactElapsed, impactAge } from './timing.js';
import { dot3 } from './vectors.js';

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

export { mergingFrame, approachTide, impactStrain, tidalResponse };
