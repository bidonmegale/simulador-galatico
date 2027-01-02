function validateMultiples(catalog) {
  const available = new Set(catalog.stars.map((star) => star.id));
  const hosts = new Map(catalog.planetary_systems.map((host) => [host.star_id, host]));
  for (const star of Object.values(catalog.alpha_centauri.components)) available.delete(star.id);
  const errors = [];
  for (const [index, system] of (catalog.multiple_systems ?? []).entries()) {
    const issue = (field) =>
      errors.push(`multiple_systems[${index}] (${system?.star_id ?? '?'}) · ${field}`);
    if (!available.delete(system?.star_id)) issue('star_id ausente, repetido ou já ocupado');
    if (!system) continue;
    for (const field of ['name', 'note', 'source_url']) {
      if (typeof system[field] !== 'string' || !system[field].trim()) issue(field);
    }
    if (!/^https:\/\//.test(system.source_url)) issue('fonte HTTPS inválida');
    if (!Number.isFinite(system.epoch_year)) issue('epoch_year');
    const components = system.components ?? {};
    const host = hosts.get(system.star_id);
    if (host || system.planet_host !== undefined) {
      const letter = components.C ? 'C' : 'A';
      const component = components[letter];
      if (!host?.planets.length || system.planet_host !== letter)
        issue('planet_host deve ser ' + letter + ' com planetas cadastrados');
      if (
        host &&
        (component?.mass_solar !== host.stellar_mass_solar ||
          component?.radius_solar !== host.stellar_radius_solar ||
          component?.luminosity_solar !== host.luminosity_solar)
      )
        issue('propriedades de ' + letter + ' divergem da hospedeira');
    }
    if (!['AB', 'ABC'].includes(Object.keys(components).sort().join('')))
      issue('esperados A e B ou A, B e C');
    const names = new Set();
    for (const [letter, star] of Object.entries(components)) {
      if (typeof star?.name !== 'string' || !star.name.trim() || names.has(star.name))
        issue(letter + '.name');
      names.add(star?.name);
      if (!/^#[a-f0-9]{6}$/i.test(star?.color)) issue(letter + '.color');
      for (const field of ['mass_solar', 'radius_solar', 'luminosity_solar']) {
        if (!Number.isFinite(star?.[field]) || star[field] <= 0) issue(letter + '.' + field);
      }
    }
    if (!!components.C !== !!system.outer_ab_c) issue('C e outer_ab_c devem aparecer juntos');
    for (const key of components.C ? ['inner_ab', 'outer_ab_c'] : ['inner_ab']) {
      const orbit = system[key];
      for (const field of [
        'period_years',
        'periastron_year',
        'eccentricity',
        'inclination_deg',
        'node_deg',
        'argument_deg',
      ]) {
        if (!Number.isFinite(orbit?.[field])) issue(key + '.' + field);
      }
      if (orbit?.period_years <= 0) issue(key + '.period_years');
      if (orbit?.eccentricity < 0 || orbit?.eccentricity >= 1) issue(key + '.eccentricity');
      if (orbit?.inclination_deg < 0 || orbit?.inclination_deg > 180)
        issue(key + '.inclination_deg');
    }
    if (system.outer_ab_c?.period_years <= system.inner_ab?.period_years)
      issue('período externo deve superar o interno');
  }
  if (errors.length) throw new Error(errors.join('\n'));
}
module.exports = validateMultiples;
if (require.main === module) validateMultiples(require('../data/star_catalog.json'));
