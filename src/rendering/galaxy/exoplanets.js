import { exoplanetProperties } from '../../domain/planets/exoplanet.js';
import { multipleBodies } from '../../domain/stars/centauri.js';
import {
  DAYS_PER_JULIAN_YEAR,
  MILLISECONDS_PER_DAY,
  G,
  SOLAR_RADIUS_KM,
} from '../../core/physics/units.js';
import { getLab, getStarCatalog } from '../../infrastructure/browser/services.js';
import { stellarColor } from './coordinates.js';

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

export { exoplanets };
