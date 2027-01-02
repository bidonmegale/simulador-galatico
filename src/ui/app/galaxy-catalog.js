import { exoplanetProperties } from '../../domain/planets/exoplanet.js';

function planetSummary(star, sample, isGiant) {
  if (star.id === 'sun') return { count: 8, types: 'both' };
  if (!sample?.planets.length) return { count: 0, types: '' };
  const classes = new Set(
    sample.planets.map((planet) => exoplanetProperties(planet, isGiant).exoplanet_class),
  );
  return {
    count: sample.planets.length,
    types: classes.size > 1 ? 'both' : classes.has('gas') ? 'gas' : 'rock',
  };
}

const galaxyNameOrder = new Intl.Collator('pt-BR', { sensitivity: 'base' });
const normalize = (value) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');
export function indexCatalog(catalog, blackHole, exoplanetSystem, isGiant = undefined) {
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
        spectralClass: star === blackHole ? '' : star.spectral_class || 'unknown',
        planets: planetSummary(star, sample, isGiant),
        search: normalize(
          `${star.name} ${alias} ${(star.aliases || []).join(' ')} ${star.constellation || ''} ${star.spectral_type || star.spectral_class || ''} ${sample ? sample.planets.map((p) => p.name).join(' ') : ''} ${star.explorable || star.id === 'sun' ? 'exploravel explorável sistemas planetas' : ''}`,
        ),
      };
    });
}
function matchesCatalogFilters(
  { spectralClass, planets },
  { spectrum = '', count = '', type = '' },
) {
  if (spectrum && spectralClass !== spectrum) return false;
  if (count) {
    if (!spectralClass) return false;
    if (count.endsWith('+')) {
      if (planets.count < Number(count.slice(0, -1))) return false;
    } else if (planets.count !== Number(count)) return false;
  }
  return !type || planets.types === 'both' || planets.types === type;
}

export function searchCatalog(entries, value, page, filters = {}) {
  const query = normalize(value.trim());
  const matches = entries.filter(
    (entry) => entry.search.includes(query) && matchesCatalogFilters(entry, filters),
  );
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
