// These scripts are loaded in stages. Resolve them on demand so late assets
// and optional services work in the offline launcher and isolated render tests.
export const getCollisions = () => window.OrbitaCollisions;
export const getComets = () => window.ORBITA_COMETS;
export const getExoplanets = () => window.OrbitaExoplanets;
export const getGalaxyRenderer = () => window.OrbitaGalaxyRenderer;
export const getInitial = () => window.ORBITA_INITIAL;
export const getInterstellar = () => window.OrbitaInterstellar;
export const getLab = () => window.OrbitaLab;
export const getLabProfiles = () => window.ORBITA_LAB_PROFILES;
export const getMainSequence = () => window.ORBITA_MAIN_SEQUENCE;
export const getBinaryProfiles = () => window.ORBITA_BINARY_PROFILES;
export const getPlanetAssets = () => window.ORBITA_PLANET_ASSETS;
export const getPlanetRenderer = () => window.OrbitaPlanetRenderer;
export const getStarCatalog = () => window.ORBITA_STAR_CATALOG;
export const getTimeWorker = () => window.ORBITA_TIME_WORKER;
export const createOrbitComparison = (before, onResult, tideSettings = undefined) =>
  new window.OrbitaComparison(before, onResult, tideSettings);
export const createTimePlayback = (...args) => new window.OrbitaTimePlayback(...args);
export const createLocalSimulation = () => new window.OrbitaLocalSimulation();
export const createPlanetRenderer = (options) => new window.OrbitaPlanetRenderer(options);
export const createGalaxyRenderer = () => new window.OrbitaGalaxyRenderer();
export const createGlobeControls = (canvas, options) =>
  new window.OrbitaPlanetRenderer.GlobeControls(canvas, options);
export const createLab = (options) => window.createOrbitaLabUI(options);
export const createGenesis = (options) => window.createOrbitaGenesis(options);
