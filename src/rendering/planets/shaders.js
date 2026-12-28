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

// Keep the same terrain, atmosphere, illumination and rings in both programs.
// Omit the whole volume integrator until a body actually needs impact effects.
const surfaces = [sharedShader, aftermathShader, terrainShader, surfaceFinishShader].join('');
const impacts = [impactPlumeShader, mergingSurfacesShader, contactPlumeShader].join('');
const scene = [stellarSurfaceShader, smallBodiesShader, compositeShader].join('');
const explorationFragment = '#define ORBITA_EXPLORATION\n' + surfaces + scene;
const overviewFragment = '#define ORBITA_OVERVIEW\n' + explorationFragment;
const fragment = surfaces + impacts + scene;

export { explorationFragment, fragment, overviewFragment };
