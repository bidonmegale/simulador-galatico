import { SOLAR_RADIUS_KM } from '../../core/physics/units.js';
import { getLab } from '../../infrastructure/browser/services.js';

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

export { profile, surfaceAliases, profiles };
