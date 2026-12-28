// Gerado por build_offline.cjs a partir de src/infrastructure/workers/comparison-worker.js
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

  if (typeof window !== 'undefined') window.orbitaReferenceStep = orbitaReferenceStep;
  if (typeof document === 'undefined' && typeof self !== 'undefined') {
    let reference = null;
    self.onmessage = (event) => {
      try {
        if (!reference) {
          self.ORBITA_INITIAL = event.data.initial;
          reference = new self.OrbitaLocalSimulation();
          reference.load(event.data.initial);
          if (event.data.tideSettings) reference.request('tides', event.data.tideSettings);
        }
        self.postMessage(orbitaReferenceStep(reference, event.data.actual));
      } catch (error) {
        self.postMessage({ error: error.message });
      }
    };
  }

})();
