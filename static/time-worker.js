// Gerado por build_offline.cjs a partir de src/infrastructure/workers/time-worker.js
(function () {
  'use strict';

  /* Time playback waits for each displayed frame, keeping memory bounded. */
  let acknowledgeFrame = null;
  self.onmessage = async (event) => {
    if (event.data.nextFrame) {
      acknowledgeFrame?.();
      acknowledgeFrame = null;
      return;
    }
    try {
      const { state, data, path = 'lab-action', replay = false } = event.data;
      const started = event.data.measure ? performance.now() : undefined;
      self.ORBITA_INITIAL = state;
      const simulation = new self.OrbitaLocalSimulation();
      simulation.request('resume', state);
      if (event.data.tideSettings) simulation.request('tides', event.data.tideSettings);
      simulation.onTimeProgress = (progress) => self.postMessage({ progress });
      const result = replay
        ? await simulation.replayYears(
            path,
            data,
            (frame) =>
              new Promise((resolve) => {
                acknowledgeFrame = resolve;
                self.postMessage({ frame });
              }),
          )
        : simulation.request(path, data);
      if (started === undefined) self.postMessage({ state: result });
      else self.postMessage({ state: result, workerMs: performance.now() - started });
    } catch (error) {
      self.postMessage({ error: error.message });
    }
  };

})();
