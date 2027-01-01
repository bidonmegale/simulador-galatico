import { kilonovaFront, supernovaFront } from '../stars/front.js';
import { finite } from './parameters.js';
import { maxStellarEvents } from './stellar-history.js';

const types = new Set([
  'source',
  'supernova',
  'kilonova',
  'radiation',
  'matter',
  'escape',
  'capture',
  'orbit',
  'freeze',
  'thaw',
  'evaporation',
  'condensation',
  'melting',
  'solidification',
  'airLoss',
  'gasEscape',
  'extinction',
  'belt',
  'rings',
  'fragmentation',
]);
const initialValues = {
  temperature_k: 1e7,
  pressure_bar: 1e10,
  dry_pressure_bar: 200,
  liquid_liters: 1e30,
  ice_liters: 1e30,
  vapor_liters: 1e30,
  melt_fraction: 1,
  population: 1e15,
  habitability: 100,
  base_water_liters: 1e30,
  distance_au: 4e8,
  eccentricity: 1e40,
  energy_km2_s2: 1e40,
};
const limits = {
  ...initialValues,
  flux: 1e50,
  central_mass: 600,
  ejected: 0.1,
  light_received: 1,
  unbound: 1,
  rings: 1,
  lost_dry_kg: 1e33,
  lost_water_kg: 1e33,
  radiation_j_m2: 1e50,
  kilonova_j_m2: 1e50,
  matter_j_m2: 1e50,
  moon_kg: 2e33,
  debris_kg: 2e33,
};
function measurement(key, value) {
  if (!Object.hasOwn(limits, key)) throw new Error('Grandeza estelar desconhecida.');
  const minimum = key === 'temperature_k' ? 2.725 : key === 'energy_km2_s2' ? -limits[key] : 0;
  return finite(value, key, minimum, limits[key]);
}

function nameOf(text, max = 40) {
  if (typeof text !== 'string' || !text || text.length > max)
    throw new Error('Origem dos detritos inválida.');
  return text;
}

function historyOf(history, time) {
  if (!Array.isArray(history) || history.length > maxStellarEvents)
    throw new Error('Histórico estelar inválido.');
  let last = 0;
  return history.map((event) => {
    if (
      !types.has(event?.type) ||
      !event.changes ||
      typeof event.changes !== 'object' ||
      !Object.keys(event.changes).length
    )
      throw new Error('Evento estelar inválido.');
    last = finite(event.time, 'Data do evento estelar', last, time);
    const changes = {};
    for (const [key, pair] of Object.entries(event.changes)) {
      if (!Array.isArray(pair) || pair.length !== 2)
        throw new Error('Comparação estelar inválida.');
      changes[key] = pair.map((value) => measurement(key, value));
    }
    return {
      time: last,
      type: event.type,
      changes,
      ...(event.source != null ? { source: nameOf(event.source) } : {}),
    };
  });
}

function frontsOf(fronts, time) {
  if (!Array.isArray(fronts) || fronts.length > 128) throw new Error('Lista de frentes inválida.');
  let emitted = 0;
  return fronts.map((item) => {
    emitted = finite(item?.emitted, 'Data da emissão', emitted, time);
    const kilonova = item.kind === 'kilonova';
    if (item.kind != null && !kilonova) throw new Error('Tipo de frente inválido.');
    const createFront = kilonova ? kilonovaFront : supernovaFront;
    const front = createFront(
      emitted,
      finite(item.distance_au, 'Distância da explosão', 1e-15, 4e8),
      finite(item.ejected, 'Massa ejetada', 0.000001, kilonova ? 0.1 : 600),
    );
    // Não permitir adiantar, adiar ou repetir os efeitos ao editar o arquivo.
    front.stage =
      kilonova && time >= front.slow_at
        ? 3
        : time >= front.matter_at
          ? 2
          : time >= front.radiation_at
            ? 1
            : 0;
    if (
      item.radiation_at !== front.radiation_at ||
      item.matter_at !== front.matter_at ||
      item.slow_at !== front.slow_at ||
      item.stage !== front.stage
    )
      throw new Error(
        kilonova ? 'Chegada da quilonova inconsistente.' : 'Chegada da supernova inconsistente.',
      );
    return front;
  });
}

export function validateStellarEffects(raw, time) {
  if (
    typeof raw.rings_dispersed !== 'boolean' ||
    !Array.isArray(raw.fragments) ||
    raw.fragments.length > 1000
  )
    throw new Error('Cinturão de detritos inválido.');
  const ids = new Set();
  const fragments = raw.fragments.map((moon) => {
    const id = nameOf(moon?.id, 80);
    if (ids.has(id)) throw new Error('Lua fragmentada duplicada.');
    ids.add(id);
    const at = finite(moon.time, 'Data de fragmentação', 0, time);
    return {
      id,
      name: nameOf(moon.name),
      since: finite(moon.since, 'Início da medição da lua', 0, at),
      time: at,
      mass_kg: finite(moon.mass_kg, 'Massa fragmentada', Number.MIN_VALUE, 2e33),
      orbit_km: finite(moon.orbit_km, 'Órbita do cinturão', 0.001, 1e17),
      history: historyOf(moon.history, at),
    };
  });
  return {
    initial: Object.fromEntries(
      Object.keys(initialValues).map((key) => [key, measurement(key, raw.initial?.[key])]),
    ),
    history: historyOf(raw.history, time),
    fronts: frontsOf(raw.fronts, time),
    lost_dry_kg: measurement('lost_dry_kg', raw.lost_dry_kg),
    lost_water_kg: measurement('lost_water_kg', raw.lost_water_kg),
    radiation_j_m2: measurement('radiation_j_m2', raw.radiation_j_m2),
    ...(raw.kilonova_j_m2 != null
      ? { kilonova_j_m2: measurement('kilonova_j_m2', raw.kilonova_j_m2) }
      : {}),
    matter_j_m2: measurement('matter_j_m2', raw.matter_j_m2),
    resurfaced: finite(raw.resurfaced, 'Crosta fundida', 0, 1),
    unbound_since:
      raw.unbound_since === null ? null : finite(raw.unbound_since, 'Início da fuga', 0, time),
    rings_dispersed: raw.rings_dispersed,
    fragments,
  };
}
