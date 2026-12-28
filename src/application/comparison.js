import { orbitaReferenceStep } from './reference-step.js';
/* Live counterfactual: the same physics, same elapsed time, original masses retained. */

const dynamicSnapshot = (state) => ({ ...state, bodies: state.bodies.filter((b) => !b.catalog) });
export function createComparison({ Simulation, workerSource }) {
  return class OrbitaComparison {
    constructor(before, onResult, tideSettings = undefined) {
      this.tideSettings = tideSettings && { ...tideSettings };
      this.initial = JSON.parse(JSON.stringify(dynamicSnapshot(before)));
      this.onResult = onResult;
      this.pending = null;
      this.busy = false;
      this.stopped = false;
      this.started = false;
      if (typeof Worker !== 'undefined' && workerSource) {
        try {
          this.url = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
          this.worker = new Worker(this.url);
          this.worker.onmessage = (e) => {
            if (this.worker) this.finish(e.data);
          };
          this.worker.onerror = () => {
            if (this.stopped || !this.worker) return;
            this.worker.terminate();
            this.worker = null;
            this.started = false;
            this.busy = false;
            if (this.current) this.update(this.current);
          };
        } catch {
          this.worker = null;
        }
      }
    }
    update(state) {
      if (this.stopped) return;
      const actual = JSON.parse(JSON.stringify(dynamicSnapshot(state)));
      if (this.busy) {
        this.pending = actual;
        return;
      }
      this.busy = true;
      this.current = actual;
      if (this.worker) {
        this.worker.postMessage({
          actual,
          tideSettings: this.tideSettings,
          initial: this.started ? undefined : this.initial,
        });
        this.started = true;
        return;
      }
      Promise.resolve()
        .then(() => {
          if (this.stopped) return null;
          if (!this.reference) {
            this.reference = new Simulation();
            this.reference.load(this.initial);
            if (this.tideSettings) this.reference.request('tides', this.tideSettings);
          }
          return orbitaReferenceStep(this.reference, actual);
        })
        .then((result) => {
          if (result) this.finish(result);
        })
        .catch((error) => this.finish({ error: error.message }));
    }
    finish(result) {
      this.busy = false;
      if (this.stopped) return;
      this.onResult(result);
      if (this.pending) {
        const next = this.pending;
        this.pending = null;
        this.update(next);
      }
    }
    stop() {
      if (this.stopped) return;
      this.stopped = true;
      this.worker?.terminate();
      if (this.url) URL.revokeObjectURL(this.url);
      this.pending = null;
    }
  };
}
