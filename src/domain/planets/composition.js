import { finite } from './parameters.js';

function projectileComposition(raw, type) {
  const value =
    raw ??
    (type === 'comet'
      ? { water: 70, rock: 25, metal: 5 }
      : type === 'metal'
        ? { water: 0, rock: 10, metal: 90 }
        : { water: 0, rock: 100, metal: 0 });
  const result = {};
  for (const key of ['water', 'rock', 'metal'])
    result[key] = finite(value[key], 'Composição (%)', 0, 100);
  if (Math.abs(result.water + result.rock + result.metal - 100) > 1e-6)
    throw new Error('A composição deve somar 100%.');
  return result;
}

export { projectileComposition };
