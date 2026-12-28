import type { BodyKind, SavedScenario, SimulationState, Vector3 } from './simulation';

// O formulário aceita valores numéricos em texto. A validação converte as unidades.
type NumericInput = number | string;
interface BodyInput {
  name: string;
  /** Massas terrestres, antes da conversão para massas solares. */
  mass: NumericInput;
  radius: NumericInput;
  kind?: Exclude<BodyKind, 'star'>;
  color?: string;
  replace?: string;
  parent?: string;
  inclination?: NumericInput;
  phase?: NumericInput;
  node?: NumericInput;
  arg?: NumericInput;
}
export type AddBody = BodyInput &
  (
    | { replace: string; mode?: never }
    | { mode: 'cartesian'; position: Vector3; /** km/s na entrada. */ velocity: Vector3 }
    | { mode?: 'orbital'; a: NumericInput; e: NumericInput }
  );
interface Target {
  target: string;
}
export interface TimeJump {
  years: number;
  replaySeconds?: number;
}
export type Evolve = TimeJump & Target & { action: 'game_evolve' };
type LabAction = Target &
  (
    | Evolve
    | { action: 'water'; liters: NumericInput; water_temperature_c?: NumericInput }
    | {
        action: 'game_settings';
        oxygen_percent: NumericInput;
        habitats: NumericInput;
        strategy?: 'balanced' | 'ecology' | 'rebuild' | 'research';
      }
    | { action: 'game_colonize'; population: NumericInput; technology: NumericInput }
    | {
        action: 'space_project';
        project: 'satellites' | 'orbital' | 'collectors' | 'dyson' | 'pause';
      }
    | { action: 'thermal_pulse'; delta_k: NumericInput }
    | { action: 'seed_life'; amount: NumericInput }
    | {
        action: 'giant_atmosphere';
        internal_flux_w_m2: NumericInput;
        optical_depth: NumericInput;
        probe_pressure_bar: NumericInput;
        albedo: NumericInput;
      }
    | { action: 'orbital_sunshade'; blocked_percent: NumericInput }
    | { action: 'orbital_mirrors'; gain_percent: NumericInput }
    | {
        action: 'sphere';
        material: 'water' | 'oxygen' | 'nitrogen' | 'co2';
        mass_kg: NumericInput;
        water_temperature_c?: NumericInput;
      }
    | {
        action: 'atmosphere';
        pressure_bar: NumericInput;
        greenhouse_k: NumericInput;
        albedo: NumericInput;
      }
    | ({
        action: 'meteor';
        diameter_km: NumericInput;
        density: NumericInput;
        speed_kms: NumericInput;
        projectile_type?: 'comet' | 'meteor' | 'metal';
        composition?: { metal: number; water: number; rock: number };
      } & (
        | { latitude_deg: NumericInput; longitude_deg: NumericInput }
        | { latitude_deg?: never; longitude_deg?: never }
      ))
  );
export interface CommandData {
  stellar: {
    mode: 'free' | 'physical';
    kind: 'star' | 'neutron_star' | 'black_hole' | 'pulsar' | 'magnetar';
    mass?: NumericInput;
    temperature?: NumericInput;
    radius?: NumericInput;
    period?: NumericInput;
    activity?: 'flare' | 'arc' | 'cme' | null;
  };
  'stellar-launch': {
    mode: 'free' | 'physical';
    source: string;
    material: 'rock' | 'gas' | 'air';
    mass: NumericInput;
    radius: NumericInput;
    speed: NumericInput;
    direction: NumericInput;
    angle: NumericInput;
    clearance: NumericInput;
  };
  'stellar-undo': undefined;
  state: undefined;
  resume: SimulationState;
  tides: { rigidity?: number; maxStretch?: number; startRadii?: number };
  control: { speed?: NumericInput; paused?: boolean };
  'campaign-start': undefined;
  'sector-conquer': Target;
  'interstellar-build': Target & { project: 'pause' | 'industry' | 'collectors' | 'dyson' };
  'interstellar-launch': Target & { source?: string };
  'lab-open': Target;
  'lab-action': LabAction;
  'time-jump': TimeJump;
  'lab-step': { days: NumericInput };
  'collision-launch': Target & { source: string; speed?: NumericInput; angle?: NumericInput };
  'impact-demo': Target;
  add: AddBody;
  remove: { id: string };
  reset: undefined;
  load: SavedScenario;
}
export type SimulationCommand = {
  [K in keyof CommandData]: CommandData[K] extends undefined
    ? [path: K, data?: Record<string, never>]
    : [path: K, data: CommandData[K]];
}[keyof CommandData];

interface ScreenOptions {
  keepLabUndo?: boolean;
  skipPresentation?: boolean;
  replayDisk?: boolean;
  playback?: CommandData['control'];
}
type ScreenRequest = Exclude<SimulationCommand, [path: 'resume', data: SimulationState]>;
export type ScreenCommand = [...ScreenRequest, options?: ScreenOptions];
