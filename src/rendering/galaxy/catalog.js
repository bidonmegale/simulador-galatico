import { colors, stellarColor, toGalactic } from './coordinates.js';

function makeCatalog(source) {
  const sun = source?.sun_galactocentric_pc || [-8200, 0, 17];
  const hosts = new Map((source?.planetary_systems || []).map((s) => [s.star_id, s]));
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
        ...(component && {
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

export { makeCatalog };
