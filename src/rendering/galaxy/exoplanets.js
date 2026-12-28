import {
  EARTH_MASS_IN_SOLAR_MASSES,
  G,
  EARTH_RADIUS_KM,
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
    const source = getStarCatalog().planetary_systems;
    if (this.systemSource !== source) {
      this.systemSource = source;
      this.systemIndex = new Map((source || []).map((s) => [s.star_id, s]));
    }
    return this.systemIndex.get(id);
  },
  create(id, epoch) {
    const system = this.get(id);
    if (!system) throw new Error('Sistema não disponível.');
    const star = {
      id: 'sun',
      name: system.name,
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
        const mass = p.mass_earth ?? p.radius_earth ** 3;
        const radius = p.radius_earth ?? (mass > 30 ? 11.209 : Math.cbrt(mass));
        const phase = i * 2.3999632297;
        const e = p.eccentricity;
        const a = p.semimajor_au;
        const r = a * (1 - e);
        const v = Math.sqrt((G * (star.mass + mass * EARTH_MASS_IN_SOLAR_MASSES) * (1 + e)) / r);
        const body = {
          id: id + '-planet-' + i,
          name: p.name,
          kind: 'planet',
          exoplanet_class: mass > 30 ? 'gas' : 'rock',
          mass: mass * EARTH_MASS_IN_SOLAR_MASSES,
          radius: radius * EARTH_RADIUS_KM,
          color: colors[i % colors.length],
          position: [r * Math.cos(phase), r * Math.sin(phase), 0],
          velocity: [-v * Math.sin(phase), v * Math.cos(phase), 0],
        };
        if (
          getLab()?.giant(body) ||
          (radius * EARTH_RADIUS_KM >= 15000 && (5514 * mass) / radius ** 3 < 3000)
        )
          body.exoplanet_class = 'gas';
        return body;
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
  },
};

export { exoplanets };
