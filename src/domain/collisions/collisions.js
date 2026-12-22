import {
  tideSettings,
  tideStress,
  heatAfterTide,
  contact,
  downrange,
  rocheDistance,
} from './contact.js';
import { rainDuration } from './ejection.js';
import { nextConjunction, diskMotion, evolve } from './accretion.js';
import { fuse } from './fusion.js';
import { validate } from './history.js';
import { validateBody } from './body-validation.js';

/* Swept contacts, fusion and a bounded, mass-conserving debris/accretion game model. */

const collisions = {
  tideSettings,
  tideStress,
  heatAfterTide,
  contact,
  downrange,
  rocheDistance,
  rainDuration,
  nextConjunction,
  diskMotion,
  fuse,
  validate,
  evolve,
  validateBody,
};
export { collisions };
