import { EARTH_MASS_IN_SOLAR_MASSES, EARTH_RADIUS_KM } from '../../core/physics/units.js';

// O catálogo e a criação do cenário usam as mesmas estimativas quando falta uma medida.
export function exoplanetProperties(planet, isGiant) {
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
