// Gerado por build_offline.cjs a partir de src/infrastructure/browser/comparison.js
(function () {
  'use strict';

  // Orbital state uses AU, days and solar masses. Body radii stay in km.
  // See docs/tecnica/unidades.md for reference values and compatibility rounding.
  const KM_PER_AU = 149597870.7;

  /* Shared calculation for a live, unmodified reference scenario. */
  function orbitaReferenceStep(reference, actual) {
    const remaining = actual.time - reference.state.time;
    if (remaining < -1e-7) return { ready: false, time: reference.state.time };
    if (remaining > 1e-10) reference.advance(remaining);
    if (Math.abs(reference.state.time - actual.time) > 1e-7)
      return { ready: false, time: reference.state.time };
    const sun = actual.bodies.find((b) => b.id === 'sun');
    const referenceSun = reference.state.bodies.find((b) => b.id === 'sun');
    const lookup = new Map(reference.state.bodies.map((b) => [b.id, b]));
    const differences = actual.bodies
      .filter((b) => b.kind === 'planet' && lookup.has(b.id))
      .map((b) => {
        const before = lookup.get(b.id);
        const frame = actual.reference_frame;
        const inertial = frame
          ? frame.position.map((p, k) => p + frame.velocity[k] * (actual.time - frame.time))
          : [0, 0, 0];
        const origin = sun && referenceSun ? sun.position : inertial;
        const referenceOrigin = sun && referenceSun ? referenceSun.position : inertial;
        const position = b.position.map((v, k) => v - origin[k]);
        const previous = before.position.map((v, k) => v - referenceOrigin[k]);
        return {
          id: b.id,
          name: b.name,
          color: b.color,
          position,
          reference: previous,
          km: Math.hypot(...position.map((v, k) => v - previous[k])) * KM_PER_AU,
        };
      });
    return { ready: true, time: actual.time, differences };
  }

  /* Live counterfactual: the same physics, same elapsed time, original masses retained. */

  const dynamicSnapshot = (state) => ({ ...state, bodies: state.bodies.filter((b) => !b.catalog) });
  function createComparison({ Simulation, workerSource }) {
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

  window.OrbitaComparison = createComparison({
    Simulation: window.OrbitaLocalSimulation,
    workerSource: window.ORBITA_COMPARISON_WORKER,
  });

})();
