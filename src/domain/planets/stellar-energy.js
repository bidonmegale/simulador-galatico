import {
  accumulateRadiation,
  incidentRadiation,
  radiationReport,
  stellarSource,
} from '../stars/radiation.js';
import { analyse, ensure, supported } from './climate.js';
import { kilonovaFront, supernovaFront } from '../stars/front.js';
import { kilonovaFlux } from '../stars/kilonova-light.js';
import { stellarSystem, orbitalReference } from '../stars/stellar-pair.js';
import { stellarEvent, stellarOrbit, updateOrbit, worldValues } from './stellar-history.js';

export function startExposure(environment, time) {
  return (environment.stellar_exposure ??= {
    since: time,
    initial_temperature_k: environment.temperature_k,
    past_j_m2: 0,
    sources: [],
  });
}

export function startStellarEffects(world, state, orbit) {
  const environment = world.environment;
  return (environment.stellar_effects ??= {
    initial: {
      ...worldValues(world, state),
      base_water_liters: environment.base_water_liters,
      distance_au: orbit?.distance_au ?? 0,
      eccentricity: orbit?.eccentricity ?? 0,
      energy_km2_s2: orbit?.energy_km2_s2 ?? 0,
    },
    history: [],
    fronts: [],
    lost_dry_kg: 0,
    lost_water_kg: 0,
    radiation_j_m2: 0,
    matter_j_m2: 0,
    resurfaced: 0,
    unbound_since: orbit?.unbound ? state.time : null,
    rings_dispersed: false,
    fragments: [],
  });
}

// Algumas luas e os corpos personalizados ainda não tiveram o laboratório
// aberto. Inicializá-los com a luz anterior evita um salto de temperatura.
// A cópia usada por Desfazer deve conservar inclusive a ausência do ambiente.
export function trackStellarWorlds(state, previous = undefined, contact = undefined) {
  const originals = new Map(previous?.map((body) => [body.id, body]));
  const previousSources = previous?.filter(stellarSource);
  const oldCenter = originals.get('sun');
  const sources = state.bodies.filter(stellarSource);
  const center = sources.find((body) => body.id === 'sun');
  const system = stellarSystem(sources);
  const oldSystem = previousSources && stellarSystem(previousSources);
  const kilonova = previous && state.stellar_experiment.kilonova;
  const explosion = kilonova || (previous && state.stellar_experiment.supernova);
  for (const body of state.bodies) {
    if (!supported(body)) continue;
    const original = originals.get(body.id);
    if (!body.environment && original)
      body.environment = ensure(original, { ...state, bodies: previous });
    const environment = ensure(body, state);
    const exposure = startExposure(environment, state.time);
    const radiation = incidentRadiation(body, sources);
    accumulateRadiation(exposure, radiation, 0);
    const orbit = stellarOrbit(body, system ? orbitalReference(system, body) : center);
    const prior =
      original &&
      stellarOrbit(original, oldSystem ? orbitalReference(oldSystem, original) : oldCenter);
    const effects = startStellarEffects(body, state, prior ?? orbit);
    // Em órbita livre o local da fusão pode ficar longe da estrela central.
    // O evento já contém o baricentro no instante exato do toque.
    if (contact) {
      const distanceAu = Math.hypot(...body.position.map((x, k) => x - contact.position[k]));
      const ejected = contact.ejected_mass_solar;
      stellarEvent(effects, state.time, 'kilonova', { ejected: 0 }, { ejected });
      if (distanceAu > 0) effects.fronts.push(kilonovaFront(state.time, distanceAu, ejected));
      continue;
    }
    // Reabrir, retomar no worker e adicionar corpos nunca repetem uma explosão.
    if (!previous) continue;
    if (original && oldCenter && center) {
      stellarEvent(
        effects,
        state.time,
        kilonova ? 'kilonova' : explosion ? 'supernova' : 'source',
        {
          flux: incidentRadiation(original, previousSources).total,
          central_mass: oldCenter.mass,
          ...(kilonova ? { ejected: 0 } : {}),
        },
        { flux: radiation.total, central_mass: center.mass, ejected: explosion?.ejected },
      );
      updateOrbit(body, orbit, state.time, prior);
    }
    if (explosion && center) {
      const distanceAu = Math.hypot(...body.position.map((x, k) => x - center.position[k]));
      const createFront = kilonova ? kilonovaFront : supernovaFront;
      if (distanceAu > 0)
        effects.fronts.push(createFront(state.time, distanceAu, explosion.ejected));
    }
  }
}

// A prévia só substitui as fontes. Temperatura e energia acumulada sempre
// pertencem ao mundo real, mesmo durante a edição dos campos da estrela.
export function stellarReading(world, state, sources = state.bodies.filter(stellarSource)) {
  const radiation = incidentRadiation(world, sources);
  const body = { ...world };
  if (!body.environment) ensure(body, state);
  const exposure = body.environment?.stellar_exposure;
  const effects = body.environment?.stellar_effects;
  const transient = kilonovaFlux(effects?.fronts, state.time);
  const total = radiation.total + transient;
  const climate = analyse(body, { ...state, flux_overrides: { [body.id]: total } });
  const system = stellarSystem(state.bodies);
  const reference = system
    ? orbitalReference(system, body)
    : state.bodies.find((source) => source.id === 'sun');
  return {
    ...radiationReport(radiation, exposure),
    total,
    transient,
    climate,
    exposure,
    effects,
    orbit: stellarOrbit(body, reference),
    orbitalReference: system ? (reference.name ?? 'baricentro') : null,
    values: climate.supported && !climate.pending ? worldValues(body, state, climate) : null,
    history: body.environment?.history ?? [],
  };
}
