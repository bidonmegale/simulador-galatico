import { impactSites, impactState, impact } from './impacts.js';
import {
  gasBarPerKg,
  rotationProfile,
  surfaceNormal,
  radialFlightDays,
  apply,
} from './experiments.js';
import { formImpactMoon, visualSnapshot, giant, supported, ensure, analyse } from './climate.js';
import { SPACE_PROJECTS, spacePower } from './space-projects.js';
import {
  spaceStatus,
  GAME_FACTOR_TARGETS,
  oxygenPressure,
  liquidWaterTarget,
  gameExplanation,
  gameMetrics,
  gameAdvance,
} from './civilization.js';
import { projectileComposition } from './composition.js';
import { YEAR_DAYS } from './parameters.js';
import { gameEnsure } from './population.js';
import { advance } from './evolution.js';
import { stellarReading, trackStellarWorlds } from './stellar-energy.js';
import { validate } from './validation.js';
import { interstellar } from './interstellar.js';

/* Educational 0D surface and giant-atmosphere models. Physical estimates plus a separate fictional civilization game. */

const lab = {
  impactSites,
  impactState,
  gasBarPerKg,
  formImpactMoon,
  SPACE_PROJECTS,
  spaceStatus,
  spacePower,
  projectileComposition,
  YEAR_DAYS,
  GAME_FACTOR_TARGETS,
  oxygenPressure,
  liquidWaterTarget,
  gameExplanation,
  visualSnapshot,
  rotationProfile,
  surfaceNormal,
  radialFlightDays,
  gameEnsure,
  gameMetrics,
  gameAdvance,
  giant,
  supported,
  ensure,
  analyse,
  stellarReading,
  trackStellarWorlds,
  advance,
  apply,
  impact,
  validate,
};

export { lab };

export { interstellar };
