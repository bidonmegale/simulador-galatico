import { sharedShader } from './materials.js';
import { aftermathShader } from './aftermath.js';
import { terrainShader } from './terrain.js';
import { surfaceFinishShader } from './shader-surface-finish.js';
import { impactPlumeShader } from './shader-impact-plume.js';
import { mergingSurfacesShader } from './shader-merging-surfaces.js';
import { contactPlumeShader } from './shader-contact-plume.js';
import { stellarSurfaceShader } from './shader-stellar-surface.js';
import { smallBodiesShader } from './shader-small-bodies.js';
import { compositeShader } from './shader-composite.js';

const fragment = [
  sharedShader,
  aftermathShader,
  terrainShader,
  surfaceFinishShader,
  impactPlumeShader,
  mergingSurfacesShader,
  contactPlumeShader,
  stellarSurfaceShader,
  smallBodiesShader,
  compositeShader,
].join('');

export { fragment };
