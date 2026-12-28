import { orbitaReferenceStep } from '../../application/reference-step.js';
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
