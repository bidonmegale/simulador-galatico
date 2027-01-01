import { sharedShader } from './materials.js';
import { aftermathShader } from './aftermath.js';
import { createTerrainShader, terrainShader } from './terrain.js';
import { surfaceFinishShader } from './shader-surface-finish.js';
import { impactPlumeShader } from './shader-impact-plume.js';
import { exposedMaterialShader, mergingSurfacesShader } from './shader-merging-surfaces.js';
import { contactPlumeShader } from './shader-contact-plume.js';
import { stellarSurfaceShader } from './shader-stellar-surface.js';
import { smallBodiesShader } from './shader-small-bodies.js';
import { grazingShader, compositeShader, volumeShader } from './shader-composite.js';

const view = `
void main() {
  vec2 q = vPosition * uExtent / max(1.0, uZoom) + uViewOffset;
`;

// A geometria dos cometas usa o mesmo ruído do Sol. Nenhum dos dois
// precisa compilar a geografia ou a atmosfera dos planetas.
const bodies = stellarSurfaceShader + smallBodiesShader;
const overviewFragment =
  sharedShader +
  bodies +
  grazingShader +
  view +
  `  vec4 surface = uType == 9. ? stellarSurface(q) : smallBody(q);
  addGrazingEmission(q, surface);
  gl_FragColor = surface;
}
`;

function surfaceShader(terrain) {
  return (
    sharedShader +
    aftermathShader +
    terrain +
    surfaceFinishShader +
    exposedMaterialShader +
    grazingShader +
    compositeShader
  );
}
const drawPlanet = view + '  gl_FragColor = composeSurface(q, planet(q));\n}\n';
const explorationFragment = surfaceShader(terrainShader) + drawPlanet;
const mappedExplorationFragment = surfaceShader(createTerrainShader(true)) + drawPlanet;

// A fusão e os volumes usam a superfície do mesmo quadro na resolução nativa.
// A profundidade vem da mesma interseção analítica nos dois programas.
const impacts = impactPlumeShader + mergingSurfacesShader + contactPlumeShader + volumeShader;
const impactFragment =
  sharedShader +
  impacts +
  `
uniform highp sampler2D uScene;
uniform float uSceneSize;
` +
  view +
  `  vec4 surface = texture2D(uScene, gl_FragCoord.xy / uSceneSize);
  gl_FragColor = composeImpact(q, surface);
}
`;

// O renderizador EGL das ferramentas e dos testes usa um único programa.
const fragment =
  surfaceShader(terrainShader) +
  bodies +
  impacts +
  view +
  `  vec4 surface = uType == 9. ? stellarSurface(q) : uType >= 17. ? smallBody(q) : planet(q);
  gl_FragColor = composeImpact(q, composeSurface(q, surface));
}
`;

export {
  explorationFragment,
  fragment,
  overviewFragment,
  impactFragment,
  mappedExplorationFragment,
};
