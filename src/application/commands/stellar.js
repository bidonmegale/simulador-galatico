import { predictAging, stellarProgress } from '../../domain/stars/aging.js';
import { predictSupernova } from '../../domain/stars/supernova.js';
import { predictKilonova } from '../../domain/stars/kilonova.js';
import { predictEncounter } from '../../domain/stars/encounter.js';
import { mapVector } from '../../core/math/vectors.js';

import { cloneJson } from '../../core/validation.js';
import { predictExperiment } from '../../domain/stars/model.js';

/** @param {import('../../types/simulation').SimulationState} state
 * @param {import('../../types/commands').CommandData['stellar']} input */
export function applyStellarExperiment(state, input) {
  const target = input.target ?? 'sun';
  const star = state.bodies.find(
    (body) => body.id === target && (body.id === 'sun' || body.binary_companion),
  );
  if (!star) throw new Error('Estrela selecionada indisponível.');
  const previous = state.stellar_experiment;
  const previousProgress = (previous?.target ?? 'sun') === target ? previous?.progress : undefined;
  const progress = input.progress === undefined ? undefined : stellarProgress(input.progress);
  const { result, captured } =
    progress === undefined
      ? predictExperiment(star, state.bodies, input, state.time)
      : predictAging(star, state.bodies, previousProgress ?? 0, progress);
  if (captured.some((body) => body.id === 'sun'))
    throw new Error('A expansão atingiria a estrela principal. Use o experimento de colisão.');
  state.stellar_experiment = {
    before: state.stellar_experiment?.before ?? cloneJson(state),
    target,
    progress,
    mode: input.mode,
    activity: input.activity || null,
    blackHole: result.kind === 'black_hole' ? state.stellar_experiment?.blackHole : undefined,
    captured: [
      ...(state.stellar_experiment?.captured ?? []),
      ...captured.map((body) => body.name),
    ].slice(-1000),
  };
  Object.assign(star, result);
  delete star.giant_initial_mass;
  if (captured.length) state.bodies = state.bodies.filter((body) => !captured.includes(body));
}

/** @param {import('../../types/simulation').SimulationState} state
 * @param {import('../../types/commands').CommandData['stellar-launch']} input */
export function launchAtStar(state, input) {
  const { star, source, companion, result, captured, mass, radius, path, report, outgoing } =
    predictEncounter(state.bodies, input);
  const hit = report.incorporated > 0;
  // Validar a explosão antes de remover o projétil ou aplicar o recuo.
  const explosion = hit && input.supernova ? predictSupernova(result, input.supernova) : null;
  const removed = new Set(captured.map((body) => body.id));
  if (source && hit) {
    removed.add(source.id);
    for (const body of state.bodies) if (body.parent === source.id) removed.add(body.id);
  }
  state.stellar_experiment = {
    before: state.stellar_experiment?.before ?? cloneJson(state),
    mode: input.mode,
    activity: null,
    captured: [
      ...(state.stellar_experiment?.captured ?? []),
      ...state.bodies.filter((b) => removed.has(b.id)).map((b) => b.name),
    ].slice(-1000),
    encounter: report,
    supernova: explosion?.report,
  };
  Object.assign(star, explosion?.result ?? result);
  if (hit) {
    delete star.giant_initial_mass;
    state.bodies = state.bodies.filter((b) => !removed.has(b.id));
    return;
  }
  finishPassage(
    state,
    star,
    source,
    companion ?? {
      id: source?.id ?? '',
      name: report.name,
      color: '#efb780',
      kind: 'planet',
      ...source,
      mass,
      radius,
      position: star.position,
      velocity: star.velocity,
    },
    path[path.length - 1],
    outgoing,
  );
}

/** @param {import('../../types/simulation').SimulationState} state
 * @param {import('../../types/simulation').CelestialBody} star
 * @param {import('../../types/simulation').CelestialBody | undefined} source
 * @param {import('../../types/simulation').CelestialBody} projectile
 * @param {{x:number,y:number}} end
 * @param {import('../../types/simulation').Vector3} outgoing */
export function finishPassage(state, star, source, projectile, end, outgoing) {
  let serial = 1;
  while (state.bodies.some((b) => b.id === 'stellar-projectile-' + serial)) serial++;
  const body = {
    ...projectile,
    id:
      source?.id ?? (projectile.binary_companion ? projectile.id : 'stellar-projectile-' + serial),
    position: mapVector(star.position, (x, k) => x + [end.x, end.y, 0][k]),
    velocity: mapVector(star.velocity, (v, k) => v + outgoing[k]),
  };
  delete body.catalog;
  delete body.kepler;
  delete body.parent;
  if (source) {
    for (const moon of state.bodies.filter((b) => b.parent === source.id)) {
      moon.position = mapVector(moon.position, (x, k) => x - source.position[k] + body.position[k]);
      moon.velocity = mapVector(moon.velocity, (v, k) => v - source.velocity[k] + body.velocity[k]);
    }
    state.bodies[state.bodies.indexOf(source)] = body;
  } else state.bodies.push(body);
}

/** @param {import('../../types/simulation').SimulationState} state
 * @param {import('../../types/commands').CommandData['supernova']} input */
export function explodeStar(state, input) {
  const star = state.bodies.find((body) => body.id === 'sun');
  if (!star) throw new Error('O sistema não tem estrela central.');
  const { report, result } = predictSupernova(star, input);
  state.stellar_experiment = {
    before: state.stellar_experiment?.before ?? cloneJson(state),
    mode: 'free',
    activity: null,
    captured: state.stellar_experiment?.captured ?? [],
    supernova: report,
  };
  Object.assign(star, result);
  delete star.giant_initial_mass;
}

/** @param {import('../../types/simulation').SimulationState} state
 * @param {import('../../types/commands').CommandData['kilonova']} input */
export function mergeNeutronStars(state, input) {
  const star = state.bodies.find((body) => body.id === 'sun');
  if (!star) throw new Error('O sistema não tem estrela central.');
  const { report, result } = predictKilonova(star, input, state.time);
  state.stellar_experiment = {
    before: state.stellar_experiment?.before ?? cloneJson(state),
    mode: 'free',
    activity: null,
    captured: state.stellar_experiment?.captured ?? [],
    kilonova: report,
  };
  Object.assign(star, result);
  delete star.giant_initial_mass;
}
