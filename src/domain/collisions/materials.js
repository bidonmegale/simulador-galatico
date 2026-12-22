import { inputs } from './inputs.js';

function bodyRecord(body) {
  const record = { kind: body.kind, mass_solar: body.mass, radius_km: body.radius };
  if (body.composition || body.kind === 'comet' || body.kind === 'asteroid')
    record.composition = inputs.lab().projectileComposition(body.composition, body.kind);
  else if (body.environment?.composition) record.composition = body.environment.composition;
  else if (body.exoplanet_class) record.composition = body.exoplanet_class;
  return record;
}
function contactMaterial(body, normal, time, state) {
  if (body.kind === 'star') return 'plasma';
  if (['neutron_star', 'black_hole', 'pulsar', 'magnetar'].includes(body.kind)) return 'unknown';
  const lab = inputs.lab();
  if (lab.giant(body)) return 'gas';
  const metrics = lab.analyse(body, state);
  if (metrics.coverage >= 1) return 'water';
  if (body.name === 'Terra') {
    const map = inputs.waterMap();
    const dot = (axis) => normal.reduce((sum, n, k) => sum + n * axis[k], 0);
    const longitude = Math.atan2(
      dot(lab.surfaceNormal(body, 0, 90, time)),
      dot(lab.surfaceNormal(body, 0, 0, time)),
    );
    const latitude = Math.asin(
      Math.max(-1, Math.min(1, dot(lab.surfaceNormal(body, 90, 0, time)))),
    );
    const x = Math.min(map.width - 1, Math.floor((longitude / (2 * Math.PI) + 0.5) * map.width));
    const y = Math.min(map.height - 1, Math.floor((0.5 - latitude / Math.PI) * map.height));
    const pixel = y * map.width + x;
    if (parseInt(map.hex[pixel >> 2], 16) & (8 >> (pixel % 4))) {
      if (metrics.ice_liters > 0) return 'ice';
      if (metrics.liquid_liters > 0 || metrics.pending) return 'water';
    }
    return 'rock';
  }
  if (metrics.ice_coverage >= 1) return 'ice';
  if (body.composition?.metal === 100) return 'metal';
  if (body.composition?.water === 100) return 'ice';
  if (body.kind === 'comet' || (body.composition && body.composition.rock !== 100)) return 'mixed';
  return 'rock';
}
function validateRecord(record) {
  if (
    !record ||
    !Number.isFinite(record.mass_solar) ||
    record.mass_solar < 0 ||
    !Number.isFinite(record.radius_km) ||
    record.radius_km <= 0
  )
    throw new Error('Corpo pré-contato inválido.');
  const result = { mass_solar: record.mass_solar, radius_km: record.radius_km };
  if (record.kind != null) {
    if (
      ![
        'star',
        'planet',
        'moon',
        'comet',
        'asteroid',
        'neutron_star',
        'black_hole',
        'pulsar',
        'magnetar',
      ].includes(record.kind)
    )
      throw new Error('Tipo pré-contato inválido.');
    result.kind = record.kind;
  }
  if (record.composition != null) {
    if (typeof record.composition === 'string') {
      if (record.composition.length > 160) throw new Error('Composição pré-contato inválida.');
      result.composition = record.composition;
    } else result.composition = inputs.lab().projectileComposition(record.composition);
  }
  return result;
}

export { bodyRecord, contactMaterial, validateRecord };
