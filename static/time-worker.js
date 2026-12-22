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
      self.ORBITA_INITIAL = state;
      Object.assign(self.OrbitaCollisions.tideSettings, event.data.tideSettings);
      const simulation = new self.OrbitaLocalSimulation();
      simulation.load(state);
      simulation.state.paused = state.paused;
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
      self.postMessage({ state: result });
    } catch (error) {
      self.postMessage({ error: error.message });
    }
  };

})();
