import { MAX_SCENARIO_DAYS } from '../../core/physics/units.js';
function validateBody(body) {
  const fields = {};
  if (body.lunar_contacts != null) {
    if (!Array.isArray(body.lunar_contacts) || body.lunar_contacts.length > 32)
      throw new Error('Contatos lunares inválidos.');
    fields.lunar_contacts = body.lunar_contacts.map((c) => {
      if (
        !c ||
        typeof c.id !== 'string' ||
        c.id.length > 100 ||
        !Number.isFinite(c.time) ||
        !Number.isFinite(c.radius) ||
        c.radius <= 0 ||
        !Array.isArray(c.position) ||
        c.position.length !== 3 ||
        !c.position.every(Number.isFinite)
      )
        throw new Error('Contato lunar inválido.');
      const contact = { id: c.id, time: c.time, position: [...c.position], radius: c.radius };
      if (c.survivor != null) {
        if (
          typeof c.survivor !== 'string' ||
          !c.survivor.length ||
          c.survivor.length > 100 ||
          !Number.isFinite(c.survivor_radius) ||
          c.survivor_radius <= 0 ||
          ![1, -1].includes(c.approach_sign) ||
          !Array.isArray(c.tangent) ||
          c.tangent.length !== 3 ||
          !c.tangent.every(Number.isFinite)
        )
          throw new Error('Participantes do contato inválidos.');
        Object.assign(contact, {
          survivor: c.survivor,
          survivor_radius: c.survivor_radius,
          approach_sign: c.approach_sign,
          tangent: [...c.tangent],
        });
      }
      return contact;
    });
  }
  if (body.tidal_heating != null) {
    const { source, heat } = body.tidal_heating;
    if (
      typeof source !== 'string' ||
      !source.length ||
      source.length > 80 ||
      !Number.isFinite(heat) ||
      heat < 0 ||
      heat > 1
    )
      throw new Error('Aquecimento de maré inválido.');
    fields.tidal_heating = { source, heat };
  }
  if (body.disruptive != null) {
    if (typeof body.disruptive !== 'boolean') throw new Error('Lançamento inválido.');
    fields.disruptive = body.disruptive;
  }
  if (body.impact_origin != null) {
    const origin = body.impact_origin;
    if (
      body.kind !== 'moon' ||
      typeof origin !== 'object' ||
      typeof origin.batch !== 'string' ||
      !origin.batch.length ||
      origin.batch.length > 80 ||
      ![1, 2].includes(origin.group)
    )
      throw new Error('Origem da lua inválida.');
    fields.impact_origin = { batch: origin.batch, group: origin.group };
    if (Number.isFinite(origin.birth_a) && origin.birth_a > 0)
      fields.impact_origin.birth_a = origin.birth_a;
    if (origin.formed != null) {
      if (!Number.isFinite(origin.formed) || origin.formed < 0)
        throw new Error('Instante de formação inválido.');
      fields.impact_origin.formed = origin.formed;
    }
  }
  const finiteVector = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
  if (body.stream != null) {
    const { batch, fate, born, start, launch, mu, duration } = body.stream;
    if (
      !body.catalog ||
      body.kind !== 'moon' ||
      body.debris ||
      typeof batch !== 'string' ||
      batch.length > 80 ||
      !['fallback', 'escape'].includes(fate) ||
      !Number.isFinite(born) ||
      born < 0 ||
      !finiteVector(start) ||
      !Math.hypot(...start) ||
      !finiteVector(launch) ||
      !Number.isFinite(mu) ||
      mu <= 0 ||
      (fate === 'fallback' && !(Number.isFinite(duration) && duration > 0))
    )
      throw new Error('Faixa de detritos inválida.');
    fields.stream = {
      batch,
      fate,
      born,
      start: [...start],
      launch: [...launch],
      mu,
      ...(fate === 'fallback' ? { duration } : {}),
    };
  }
  if (body.debris != null) {
    const d = body.debris;
    if (
      !body.catalog ||
      body.kind !== 'moon' ||
      !d ||
      typeof d.batch !== 'string' ||
      d.batch.length > 80 ||
      ![0, 1, 2].includes(d.group)
    )
      throw new Error('Detritos inválidos.');
    for (const key of ['born', 'settle', 'condense'])
      if (
        typeof d[key] !== 'number' ||
        !Number.isFinite(d[key]) ||
        d[key] < 0 ||
        d[key] > (key === 'born' ? MAX_SCENARIO_DAYS : 1e10)
      )
        throw new Error('Tempo dos detritos inválido.');
    if (d.settle <= 0 || d.condense <= 0) throw new Error('Evolução dos detritos inválida.');
    if (
      d.obliquity != null &&
      (!Number.isFinite(d.obliquity) || d.obliquity < 0 || d.obliquity > 1)
    )
      throw new Error('Incidência inválida.');
    fields.debris = /** @type {import('../../types/simulation').Debris} */ ({
      ...(d.obliquity != null ? { obliquity: d.obliquity } : {}),
      batch: d.batch,
      group: d.group,
      born: d.born,
      settle: d.settle,
      condense: d.condense,
    });
    if (d.lunar === true) {
      fields.debris.lunar = true;
      fields.debris.rain = Number.isFinite(d.rain) ? Math.min(2, Math.max(1, d.rain)) : 1;
    }
    if (Number.isFinite(d.ready) && d.ready >= d.born) fields.debris.ready = d.ready;
    if (d.launch != null) {
      if (!finiteVector(d.launch) || !Number.isFinite(d.launch_radius) || d.launch_radius <= 0)
        throw new Error('Velocidade de ejeção inválida.');
      Object.assign(fields.debris, { launch: [...d.launch], launch_radius: d.launch_radius });
    }
  }
  return fields;
}

export { validateBody };
