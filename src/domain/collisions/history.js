import { validateRecord } from './materials.js';

function validate(data) {
  const count = data.collision_count ?? 0;
  const input = data.events ?? [];
  if (
    !Number.isInteger(count) ||
    count < 0 ||
    count > 1e9 ||
    !Array.isArray(input) ||
    input.length > 24
  )
    throw new Error('Histórico de colisões inválido.');
  const events = input.map((e, index) => {
    if (
      !e ||
      e.type !== 'collision' ||
      !Array.isArray(e.names) ||
      e.names.length !== 2 ||
      !/^#[0-9a-f]{6}$/i.test(e.color)
    )
      throw new Error('Evento de colisão inválido.');
    for (const key of ['position', 'velocity'])
      if (
        !Array.isArray(e[key]) ||
        e[key].length !== 3 ||
        e[key].some((x) => typeof x !== 'number' || !Number.isFinite(x) || Math.abs(x) > 1e12)
      )
        throw new Error('Coordenadas do impacto inválidas.');
    for (const key of ['time', 'speed_kms'])
      if (typeof e[key] !== 'number' || !Number.isFinite(e[key]) || e[key] < 0)
        throw new Error('Tempo ou velocidade do impacto inválido.');
    const number = e.number ?? index + 1;
    if (!Number.isInteger(number) || number < 0 || number > 1e9)
      throw new Error('Número do impacto inválido.');
    const physics = {};
    for (const key of [
      'ejected_mass_solar',
      'delivered_water_kg',
      'energy_j',
      'impactor_radius_km',
      'impactor_density',
      'crater_km',
    ])
      if (e[key] != null) {
        if (typeof e[key] !== 'number' || !Number.isFinite(e[key]) || e[key] < 0 || e[key] > 1e50)
          throw new Error('Dados físicos do impacto inválidos.');
        physics[key] = e[key];
      }
    if (e.ejecta_budget != null) {
      if (e.ejecta_batch != null) physics.ejecta_batch = String(e.ejecta_batch).slice(0, 80);
      physics.ejecta_budget = {};
      for (const fate of ['fallback', 'orbit', 'escape']) {
        const band = e.ejecta_budget[fate];
        if (
          !band ||
          !Number.isFinite(band.mass) ||
          band.mass < 0 ||
          !Array.isArray(band.momentum) ||
          band.momentum.length !== 3 ||
          !band.momentum.every(Number.isFinite)
        )
          throw new Error('Balanço dos detritos inválido.');
        physics.ejecta_budget[fate] = { mass: band.mass, momentum: [...band.momentum] };
      }
    }
    if (e.second_survivor !== undefined) {
      if (
        typeof e.second_survivor !== 'string' ||
        !e.second_survivor ||
        e.second_survivor.length > 80 ||
        e.second_survivor === e.survivor ||
        e.removed
      )
        throw new Error('Segundo sobrevivente inválido.');
      physics.second_survivor = e.second_survivor;
    }
    if (e.pre_contact !== undefined) {
      const record = e.pre_contact;
      const materials = ['rock', 'ice', 'water', 'gas', 'plasma', 'metal', 'mixed', 'unknown'];
      if (
        !record ||
        !materials.includes(record.material) ||
        (record.second_material != null && !materials.includes(record.second_material))
      )
        throw new Error('Material do contato inválido.');
      physics.pre_contact = {
        target: validateRecord(record.target),
        projectile: validateRecord(record.projectile),
        material: record.material,
      };
      if (record.second_material != null)
        physics.pre_contact.second_material = record.second_material;
    }
    if (e.incoming_kms != null) {
      if (
        !Array.isArray(e.incoming_kms) ||
        e.incoming_kms.length !== 3 ||
        e.incoming_kms.some((v) => !Number.isFinite(v) || Math.abs(v) > 1e12)
      )
        throw new Error('Velocidade de chegada inválida.');
      physics.incoming_kms = [...e.incoming_kms];
    }
    if (e.normal != null) {
      if (
        !Array.isArray(e.normal) ||
        e.normal.length !== 3 ||
        e.normal.some((v) => typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 1)
      )
        throw new Error('Normal do impacto inválida.');
      physics.normal = [...e.normal];
    }
    return {
      ...physics,
      id: String(e.id || '').slice(0, 80),
      type: 'collision',
      number,
      time: e.time,
      speed_kms: e.speed_kms,
      position: [...e.position],
      velocity: [...e.velocity],
      names: e.names.map((n) => String(n).slice(0, 40)),
      survivor: String(e.survivor || '').slice(0, 80),
      removed: String(e.removed || '').slice(0, 80),
      color: e.color,
    };
  });
  return { events, collision_count: count };
}

export { validate };
