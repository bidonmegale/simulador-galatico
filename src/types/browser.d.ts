interface CentauriStar {
  id: string;
  mass_solar: number;
  radius_solar: number;
  luminosity_solar: number;
}

type CatalogComponent = Omit<CentauriStar, 'id'> & { name: string; color: string };

interface CentauriOrbit {
  period_years: number;
  eccentricity: number;
  periastron_year: number;
  inclination_deg: number;
  node_deg: number;
  argument_deg: number;
}

// Forma dos campos consumidos pelo jogo. Carregar o catálogo de 16 MB no
// compilador faria a verificação depender de cada estrela individual.
interface StarCatalog {
  multiple_systems?: {
    planet_host?: 'A' | 'C';
    star_id: string;
    name: string;
    note: string;
    source_url: string;
    epoch_year: number;
    components: { A: CatalogComponent; B: CatalogComponent; C?: CatalogComponent };
    inner_ab: CentauriOrbit;
    outer_ab_c?: CentauriOrbit;
  }[];
  alpha_centauri: {
    source_url: string;
    epoch_year: number;
    components: {
      A: CentauriStar;
      B: CentauriStar;
      C: { id: string; mass_solar: number };
    };
    inner_ab: CentauriOrbit;
    outer_ab_c: CentauriOrbit;
  };
  stars: {
    id: string;
    name: string;
    spectral_type?: string;
    spectral_class?: string;
    equatorial_pc: number[];
    magnitude: number;
  }[];
  planetary_systems: {
    star_id: string;
    name: string;
    stellar_mass_solar: number;
    stellar_radius_solar: number;
    luminosity_solar: number;
    planets: {
      name: string;
      semimajor_au: number;
      period_days: number;
      mass_earth: number | null;
      radius_earth: number | null;
      eccentricity: number;
    }[];
  }[];
}

// Recursos instalados pelas entradas do navegador e dos workers.
interface Window {
  ORBITA_INITIAL: import('./simulation').InitialState;
  ORBITA_STAR_CATALOG: StarCatalog;
  ORBITA_COMETS: typeof import('../../data/comet_catalog.json').comets;
  ORBITA_LAB_PROFILES: typeof import('../../data/lab_profiles.json').profiles;
  ORBITA_MAIN_SEQUENCE: number[][];
  ORBITA_BINARY_PROFILES: typeof import('../../data/perfis-binarios.json');
  ORBITA_EARTH_WATER: { width: number; height: number; hex: string };
  ORBITA_PLANET_ASSETS: {
    earth: string;
    earthClouds: string;
    surfaces: Record<string, string>;
    detailFiles?: Record<string, string>;
    base?: string;
  };
  ORBITA_TIME_WORKER: string;
  ORBITA_COMPARISON_WORKER: string;
  OrbitaLab: typeof import('../domain/planets/lab.js').lab;
  OrbitaInterstellar: typeof import('../domain/planets/lab.js').interstellar;
  OrbitaCollisions: typeof import('../domain/collisions/collisions.js').collisions;
  OrbitaLocalSimulation: ReturnType<typeof import('../application/simulation.js').createSimulation>;
  OrbitaComparison: ReturnType<typeof import('../application/comparison.js').createComparison>;
  OrbitaTimePlayback: ReturnType<
    typeof import('../application/time-playback.js').createTimePlayback
  >;
  OrbitaGalaxyRenderer: typeof import('../rendering/galaxy/galaxy-renderer.js').GalaxyRenderer;
  OrbitaExoplanets: typeof import('../rendering/galaxy/galaxy-renderer.js').exoplanets;
  OrbitaPlanetRenderer: typeof import('../rendering/planets/planet-renderer.js').PlanetRenderer;
  OrbitaGenesisCamera: typeof import('../ui/genesis.js').genesisCamera;
  createOrbitaGenesis: typeof import('../ui/genesis.js').createGenesis;
  createOrbitaLabUI: typeof import('../ui/laboratory/lab-ui.js').createLabUI;
  OrbitaImpactComparison: typeof import('../ui/impact-comparison.js');
  orbitaReferenceStep: typeof import('../application/reference-step.js').orbitaReferenceStep;
  preparePlanetTextures?: (options?: { background?: boolean }) => Promise<void>;
  onOrbitaReady?: (
    application: ReturnType<typeof import('../ui/app/app.js').startApplication>,
  ) => void;
}
