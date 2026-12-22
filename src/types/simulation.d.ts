export type Vector3 = [number, number, number];
export type BodyKind =
  | 'star'
  | 'planet'
  | 'moon'
  | 'comet'
  | 'asteroid'
  | 'neutron_star'
  | 'pulsar'
  | 'magnetar'
  | 'black_hole';

export interface PhysicalBody {
  /** Massas solares. */
  mass: number;
  /** Quilômetros. */
  radius: number;
  /** Unidades astronômicas. */
  position: Vector3;
  /** Unidades astronômicas por dia. */
  velocity: Vector3;
  catalog?: boolean;
}
export interface Debris {
  batch: string;
  group: number;
  born: number;
  settle: number;
  condense: number;
  obliquity?: number;
  lunar?: boolean;
  rain?: number;
  ready?: number;
  launch?: Vector3;
  launch_radius?: number;
}
export interface DiskPacket extends Debris {
  body_id: string;
  rotation_period_days?: number;
  chunk_radius: number;
  a: number;
  period: number;
  mean: number;
  u: Vector3;
  v: Vector3;
  radius_scale?: number;
  orbitTime?: number;
}
interface Stream {
  fate: 'escape' | 'fallback';
  born: number;
  duration: number;
  start: Vector3;
  launch: Vector3;
  mu: number;
}
export interface CelestialBody extends PhysicalBody {
  id: string;
  kind: BodyKind;
  name: string;
  color: string;
  parent?: string;
  mass_unknown?: boolean;
  radius_unknown?: boolean;
  exoplanet_class?: 'gas' | 'rock';
  composition?: { rock: number; water: number; metal: number };
  rotation_period_days?: number;
  environment?: PlanetEnvironment;
  kepler?: { a: number; e: number; mean: number; period: number; u: Vector3; v: Vector3 };
  debris?: Debris;
  stream?: Stream;
  disruptive?: boolean;
  luminosity_solar?: number;
  impact_origin?: { formed: number; birth_a?: number };
  tidal_heating?: { source: string; heat: number };
  impact_disk?: DiskPacket[];
  impact_streams?: Stream[];
}

interface Industry {
  industry: number;
  projects: Record<string, number>;
  active: string | null;
}
export interface Civilization {
  version: 1;
  years: number;
  population: number;
  technology: number;
  biosphere: number;
  evolution: number;
  oxygen_percent: number;
  habitats: number;
  ecological_stress: number;
  infrastructure_damage: number;
  microbial_life?: number;
  vegetation?: number;
  animals?: number;
  recovery_years?: number;
  strategy?: string;
  space?: Industry & { health: number };
  history: { years: number; population: number; technology: number; habitability: number }[];
}
export interface Ejecta {
  batch: string;
  fallback_kg: number;
  orbit_kg: number;
  escape_kg: number;
  returned_kg: number;
  rain_kg: number;
  heat_j: number;
  last_day?: number;
}
export interface ImpactSite {
  time: number;
  normal: number[];
  energy_j: number;
  game_years?: number;
  diameter_km?: number;
  fracture_radius?: number;
  ejecta?: Ejecta;
  material?: string;
  planetary?: boolean;
  grazing?: boolean;
  source?: string;
  speed_kms?: number;
  water_kg?: number;
  vapor_kg?: number;
  downrange?: number[];
}
export interface Experiment {
  id: string;
  type: string;
  time: number;
  description: string;
  before: unknown;
  after?: unknown;
  energy_j?: number;
  crater_km?: number;
  thermal_energy_j?: number;
  projectile?: string;
}
export interface PlanetEnvironment {
  version: 1;
  model?: string;
  temperature_k: number;
  albedo: number;
  water_liters: number;
  added_water_liters: number;
  base_water_liters: number;
  base_mass_kg: number;
  dry_pressure_bar?: number;
  greenhouse_k?: number;
  optical_depth?: number;
  internal_flux_w_m2?: number;
  sunshade_percent?: number;
  mirror_gain_percent?: number;
  native_co2_bar?: number;
  added_co2_bar?: number;
  condensed_co2_bar?: number;
  impact_thermal?: { capacity_j_k: number; cooling_days: number; resurfaced: number };
  impact_storms?: ImpactSite[];
  impact_dust?: number;
  impact_vapor_kg?: number;
  civilization?: Civilization;
  history: { time: number; game_years?: number }[];
  experiments: Experiment[];
  craters: ImpactSite[];
}
interface ContactBody {
  kind?: BodyKind;
  mass_solar: number;
  radius_km: number;
  composition?: string | CelestialBody['composition'];
}
export interface CollisionEvent {
  id: string;
  type: 'collision';
  number: number;
  time: number;
  names: string[];
  survivor: string;
  second_survivor?: string;
  removed: string;
  position: Vector3;
  velocity: Vector3;
  color: string;
  energy_j?: number;
  speed_kms: number;
  impactor_radius_km?: number;
  impactor_density?: number;
  incoming_kms?: Vector3;
  normal?: Vector3;
  delivered_water_kg?: number;
  ejected_mass_solar?: number;
  crater_km?: number;
  pre_contact?: {
    material: string;
    second_material?: string;
    target: ContactBody;
    projectile: ContactBody;
  };
  ejecta_budget?: Record<string, { mass: number; momentum: number[] }>;
  ejecta_batch?: string;
}
export interface GalaxyState {
  version: 1;
  days: number;
  campaign: boolean;
  systems: {
    id: string;
    population: number;
    power_w: number;
    claim: number;
    healthy_claim: number;
    luminosity_w: number;
    stellar_power_w: number;
  }[];
  missions: {
    origin: string;
    target: string;
    departure: number;
    arrival: number;
    distance_ly: number;
    status: 'flight' | 'outpost';
    luminosity_solar: number;
    base: Industry;
  }[];
  sectors: { id: string; origin: string; progress: number; started: number }[];
}
export interface Scenario {
  version: 1;
  epoch: string;
  /** Dias desde a época do cenário. */
  time: number;
  speed: number;
  paused: boolean;
  collisions: boolean;
  collision_count: number;
  events: CollisionEvent[];
  bodies: CelestialBody[];
  reference_frame?: { position: Vector3; velocity: Vector3; time: number } | null;
  system_id?: string | null;
  interstellar?: GalaxyState;
  clock_version?: number;
}
// Arquivos antigos recebem os campos ausentes em parseScenario.
export type SavedScenario = Pick<Scenario, 'version' | 'bodies' | 'time'> & Partial<Scenario>;

export interface InitialState extends Scenario {
  revision: number;
  engine: string;
  energy_error: number;
}
export interface SimulationState extends InitialState {
  interstellar: GalaxyState;
  clock_version: number;
}
export interface RendererOptions {
  /** Relógio da animação em milissegundos. */
  now?: number;
  /** Dias simulados. */
  time?: number;
  rotationTime?: number;
  yaw?: number;
  pitch?: number;
  roll?: number;
  zoom?: number;
  pixelRatio?: number;
  viewport?: [number, number];
  viewportExtent?: number;
  center?: [number, number];
  light?: Vector3;
  cinematic?: boolean;
  comparison?: boolean;
  bake?: boolean;
  debrisTime?: number;
  contactVisible?: (point: number[]) => boolean;
  lunarSequence?: ReturnType<typeof import('../rendering/planets/disk-playback.js').diskPlayback>;
  approachBodies?: CelestialBody[];
  fragmentAxis?: Vector3;
  fragmentHeat?: number;
  fragmentStrain?: number;
  giantVapor?: boolean;
  replayImpact?: ReturnType<typeof import('../rendering/planets/impacts.js').impactEffect>;
  tide?: ReturnType<typeof import('../rendering/planets/tides.js').approachTide>;
}
