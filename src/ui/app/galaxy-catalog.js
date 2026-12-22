const galaxyNameOrder = new Intl.Collator('pt-BR', { sensitivity: 'base' });
const normalize = (value) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');
export function indexCatalog(catalog, blackHole, exoplanetSystem) {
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
        search: normalize(
          `${star.name} ${alias} ${(star.aliases || []).join(' ')} ${star.constellation || ''} ${star.spectral_type || star.spectral_class || ''} ${sample ? sample.planets.map((p) => p.name).join(' ') : ''} ${star.explorable || star.id === 'sun' ? 'exploravel explorável sistemas planetas' : ''}`,
        ),
      };
    });
}
export function searchCatalog(entries, value, page) {
  const query = normalize(value.trim());
  const matches = entries.filter((entry) => entry.search.includes(query));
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
