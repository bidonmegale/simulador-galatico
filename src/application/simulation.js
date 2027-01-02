/** @import {SimulationState, SavedScenario, InitialState} from '../types/simulation' */
/** @import {SimulationCommand, CommandData} from '../types/commands' */
/** @typedef {{percent:number,time:number}} TimeProgress */
import {
  explodeStar,
  applyStellarExperiment,
  launchAtStar,
  mergeNeutronStars,
} from './commands/stellar.js';
import { encounterBlackHole } from './commands/black-hole.js';
import {
  createStellarBinary,
  directBinaryImpact,
  undoStellarExperiment,
} from './commands/stellar-binary.js';
import { driftConic } from '../core/physics/conics.js';
import { integrate } from './integration.js';
import { jumpOrbits, advanceYearSteps } from './time-jump.js';
import { updateCatalog } from './catalog.js';
import { cloneJson, validateSimulationSpeed, validateNumber } from '../core/validation.js';
import { parseScenario } from '../infrastructure/persistence/scenario.js';
import { totalEnergy, accelerationsFor } from '../core/physics/gravity.js';
import { placeSatellite } from '../core/physics/satellites.js';
import { addBody } from './commands/add-body.js';
import { launchCollision, launchDemoImpact } from './commands/launch-collision.js';
/* Standalone browser engine: adaptive Velocity Verlet. */

/**
 * @param {object} dependencies
 * @param {() => InitialState} dependencies.initialState
 * @param {typeof import('../domain/planets/lab.js').lab} dependencies.lab
 * @param {typeof import('../domain/collisions/collisions.js').collisions} dependencies.collisions
 * @param {typeof import('../domain/planets/lab.js').interstellar} dependencies.interstellar
 * @param {() => number} dependencies.nowMilliseconds
 */
export function createSimulation({
  initialState,
  lab,
  collisions,
  interstellar: expeditions,
  nowMilliseconds,
}) {
  class LocalSimulation {
    constructor() {
      /** @type {SimulationState} */
      this.state;
      /** @type {(state: SimulationState, seconds:number) => number} */
      this.playbackSpeed;
      /** @type {((bodies: SimulationState['bodies'], timeDays: number) => void) | undefined} */
      this.onPlaybackStep = undefined;
      /** @type {(progress: TimeProgress) => void} */
      this.onTimeProgress;
      /** @type {((metric:string, milliseconds:number) => void) | undefined} */
      this.recordTiming = undefined;
      this.tideSettings = { ...collisions?.tideSettings };
      this.reset();
    }

    reset() {
      this.state = Object.assign(cloneJson(initialState()), {
        interstellar: expeditions.fresh(),
        collisions: true,
        events: [],
        collision_count: 0,
        clock_version: 2,
      });
      const today = new Date();
      this.state.epoch = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()))
        .toISOString()
        .replace('.000Z', 'Z');
      this.state.engine = 'N-corpos + luas keplerianas';
      this.referenceEnergy = this.energy();
      this.last = nowMilliseconds();
    }

    energy() {
      return totalEnergy(this.state.bodies);
    }
    acceleration() {
      return accelerationsFor(this.state.bodies);
    }

    /** @param {number} days
     * @param {LocalSimulation['onPlaybackStep']} [onStep] */
    advance(days, onStep) {
      if (!this.recordTiming) return integrate(this, days, lab, collisions, onStep);
      const start = nowMilliseconds();
      const result = integrate(this, days, lab, collisions, onStep);
      this.recordTiming('physics', nowMilliseconds() - start);
      return result;
    }
    /** @param {number} days */
    advanceLabDays(days) {
      // Um lote de 1.600 passos pode cobrir menos de um dia em órbitas
      // muito curtas. Só o avanço explícito da bancada pede novos lotes.
      // Limitar também o trabalho quadrático quando há muitos pares.
      const count = this.state.bodies.filter((body) => !body.catalog).length;
      const batches = this.state.stellar_experiment
        ? Math.max(1, Math.floor(64 * (8 / Math.max(8, count)) ** 2))
        : 1;
      let remaining = days;
      for (let i = 0; i < batches && remaining > 1e-10; i++) {
        const elapsed = this.advance(remaining);
        if (elapsed <= 1e-12) break;
        remaining -= elapsed;
      }
    }
    jumpOrbits(days, landings) {
      return jumpOrbits(this, days, landings);
    }
    /** @param {number} years
     * @param {(progress: TimeProgress) => void} [onProgress] */
    advanceYears(years, onProgress) {
      const steps = this.advanceYearSteps(years);
      let step;
      do {
        step = steps.next();
        if (step.done === false && step.value.percent % 10 === 0) onProgress?.(step.value);
      } while (!step.done);
      return step.value;
    }
    advanceYearSteps(years) {
      return advanceYearSteps(this, years, lab, nowMilliseconds);
    }
    async replayYears(path, data, onFrame) {
      if (path !== 'time-jump' && !(path === 'lab-action' && data.action === 'game_evolve'))
        throw new Error('Reprodução de tempo inválida.');
      const years = validateNumber(data.years, 'Anos do sistema', 1, 10000000);
      const previousTime = this.state.time;
      const run = async () => {
        for (const progress of this.advanceYearSteps(years)) {
          const frame = cloneJson(this.state);
          expeditions.update(frame, frame.time - previousTime);
          await onFrame({ progress, state: frame });
        }
      };
      try {
        if (path === 'lab-action') await lab.apply(this.state, data, run);
        else await run();
        expeditions.update(this.state, this.state.time - previousTime);
        this.edit();
        this.state.energy_error = this.referenceEnergy
          ? Math.abs((this.energy() - this.referenceEnergy) / this.referenceEnergy)
          : 0;
        this.last = nowMilliseconds();
        return cloneJson(this.state);
      } finally {
        this.last = nowMilliseconds();
      }
    }
    static placeSatellite(body, parent, time) {
      return placeSatellite(body, parent, time);
    }

    updateCatalog(landings) {
      return updateCatalog(this.state, landings, collisions);
    }

    /** @param {CommandData['add']} data */
    add(data) {
      addBody(this.state, data);
      if (this.state.stellar_experiment) lab.trackStellarWorlds(this.state);
      this.edit();
    }

    edit() {
      this.state.revision++;
      this.referenceEnergy = this.energy();
    }

    stellarEdit(change) {
      // Os comandos substituem os vetores e podem editar o centro no lugar.
      // Conservar também a leitura imediatamente anterior à segunda intervenção.
      const previous = this.state.bodies.map((body) => ({ ...body }));
      change();
      lab.trackStellarWorlds(this.state, previous);
      this.edit();
    }

    /** @param {SavedScenario} data */
    load(data) {
      const restored = parseScenario(data, { collisions, lab, expeditions });
      // Experimentos antigos conservam a temperatura registrada. A medição
      // de energia começa na data salva, sem reconstruir um passado incerto.
      if (restored.stellar_experiment) lab.trackStellarWorlds(restored);
      Object.assign(this.state, restored);
      this.updateCatalog();
      this.edit();
    }

    /** @param {CommandData['collision-launch']} data */
    launchCollision(data) {
      launchCollision(this.state, data, { lab, updateCatalog: () => this.updateCatalog() });
      this.edit();
    }
    demoImpact(id) {
      launchDemoImpact(this.state, id);
      this.edit();
    }

    /** @param {SimulationCommand} args
     * @returns {SimulationState} */
    request(...args) {
      const [path, data] = args;
      const now = nowMilliseconds();
      const elapsed = Math.min((now - this.last) / 1000, 0.15);
      this.last = now;
      const previousTime = this.state.time;
      switch (path) {
        case 'state': {
          // A view may slow playback without changing the saved/manual speed or
          // the shared physical clock. Explicit steps and time jumps bypass it.
          const requested =
            this.playbackSpeed?.(this.state, Math.max(0, elapsed)) ?? this.state.speed;
          const speed = Number.isFinite(requested)
            ? Math.max(0, Math.min(this.state.speed, requested))
            : this.state.speed;
          if (!this.state.paused) {
            let remaining = Math.max(0, elapsed) * speed;
            // Em grupos pequenos, órbitas de cinco dias exigem cerca de
            // 1.500 passos por mês. Limitar a cinco lotes por atualização
            // (150 ms a 1.000 dias/s), sem aumentar o passo da física.
            const batches = this.state.bodies.length <= 8 ? Math.ceil(remaining / 30) : 1;
            for (let i = 0; i < batches && remaining > 1e-10; i++) {
              const advanced = this.advance(remaining, this.onPlaybackStep);
              if (advanced <= 1e-12) break;
              remaining -= advanced;
            }
          }
          break;
        }
        case 'control': {
          const controls = data ?? {};
          const speed =
            'speed' in controls ? validateSimulationSpeed(controls.speed) : this.state.speed;
          if ('paused' in controls && typeof controls.paused !== 'boolean')
            throw new Error('Estado de pausa inválido.');
          this.state.speed = speed;
          if ('paused' in controls) this.state.paused = controls.paused;
          break;
        }
        case 'campaign-start':
          expeditions.startCampaign(this.state);
          this.edit();
          break;
        case 'sector-conquer':
          expeditions.conquer(this.state, data);
          this.edit();
          break;
        case 'interstellar-build':
          expeditions.build(this.state, data);
          this.edit();
          break;
        case 'interstellar-launch':
          expeditions.launch(this.state, data);
          this.edit();
          break;
        case 'supernova':
          this.stellarEdit(() => explodeStar(this.state, data));
          break;
        case 'kilonova':
          this.stellarEdit(() => mergeNeutronStars(this.state, data));
          break;
        case 'stellar-launch':
          this.stellarEdit(() => launchAtStar(this.state, data));
          break;
        case 'black-hole-encounter':
          this.stellarEdit(() => encounterBlackHole(this.state, data));
          break;
        case 'stellar':
          this.stellarEdit(() => applyStellarExperiment(this.state, data));
          break;
        case 'stellar-binary':
          this.stellarEdit(() => createStellarBinary(this.state, data));
          break;
        case 'stellar-binary-impact': {
          const days = directBinaryImpact(this.state);
          this.edit();
          // Limitar o trabalho síncrono em pares muito abertos. A margem acomoda
          // o erro da aproximação radial e a integração resolve o contato real.
          this.advanceLabDays(Math.min(30, days * 1.002 + 1e-8));
          break;
        }
        case 'stellar-undo':
          undoStellarExperiment(this.state);
          this.edit();
          break;
        case 'lab-open': {
          const body = this.state.bodies.find((b) => b.id === data.target);
          if (!body) throw new Error('Corpo não encontrado.');
          lab.ensure(body, this.state);
          break;
        }
        case 'lab-action':
          lab.apply(this.state, data, (years) => this.advanceYears(years, this.onTimeProgress));
          this.edit();
          break;
        case 'time-jump':
          this.advanceYears(
            validateNumber(data.years, 'Anos do sistema', 1, 10000000),
            this.onTimeProgress,
          );
          this.edit();
          break;
        case 'lab-step':
          this.advanceLabDays(validateNumber(data.days, 'Dias', 0.01, 365));
          break;
        case 'collision-launch':
          this.launchCollision(data);
          break;
        case 'impact-demo':
          this.demoImpact(data.target);
          break;
        case 'add':
          this.add(data);
          break;
        case 'remove': {
          if (data.id === 'sun') {
            const sun = this.state.bodies.find((b) => b.id === 'sun');
            if (sun)
              this.state.reference_frame = {
                position: [...sun.position],
                velocity: [...sun.velocity],
                time: this.state.time,
              };
          }
          if (!this.state.bodies.some((b) => b.id === data.id))
            throw new Error('Corpo não encontrado.');
          const removed = new Set([data.id]);
          if (data.id === 'sun') {
            for (const b of this.state.bodies) if (b.parent === 'sun') delete b.parent;
          } else
            for (let i = 0; i < this.state.bodies.length; i++)
              for (const b of this.state.bodies) if (removed.has(b.parent)) removed.add(b.id);
          this.state.bodies = this.state.bodies.filter((b) => !removed.has(b.id));
          this.edit();
          break;
        }
        case 'tides': {
          const settings = { ...this.tideSettings, ...data };
          this.tideSettings = {
            rigidity: validateNumber(settings.rigidity, 'Rigidez', 0.1, 10),
            maxStretch: validateNumber(settings.maxStretch, 'Alongamento', 0.01, 0.6),
            startRadii: validateNumber(settings.startRadii, 'Início da maré', 2.1, 10),
          };
          break;
        }
        case 'resume':
          // Internal handoff between engines. Legacy imports open paused.
          this.load(data);
          this.state.paused = data.paused;
          this.state.engine = data.engine;
          break;
        case 'reset':
          this.reset();
          break;
        case 'load':
          this.load(data);
          break;
        default:
          throw new Error('Operação desconhecida.');
      }
      expeditions.update(
        this.state,
        ['load', 'resume', 'reset', 'stellar-undo'].includes(path)
          ? 0
          : this.state.time - previousTime,
      );
      this.state.energy_error = this.referenceEnergy
        ? Math.abs((this.energy() - this.referenceEnergy) / this.referenceEnergy)
        : 0;
      if (!this.recordTiming) return cloneJson(this.state);
      const start = nowMilliseconds();
      const snapshot = cloneJson(this.state);
      this.recordTiming('copy', nowMilliseconds() - start);
      return snapshot;
    }
  }
  LocalSimulation.driftConic = driftConic;
  return LocalSimulation;
}
