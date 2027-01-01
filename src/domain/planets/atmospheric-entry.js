// Atmosfera isotérmica usada apenas na apresentação da entrada.
export function entryAtmosphere(body, air = body.environment) {
  if (!(air?.dry_pressure_bar > 0 && air.temperature_k > 0 && body.mass > 0)) return null;
  const thermal = (8314.46 / (air.molecular_mass || 29)) * air.temperature_k;
  const gravity = (1.3271244e11 * body.mass * 1000) / body.radius ** 2;
  return {
    scaleHeightKm: thermal / (1000 * gravity),
    density: (air.dry_pressure_bar * 1e5) / thermal,
  };
}
