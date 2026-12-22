import { createComparison } from '../../application/comparison.js';
window.OrbitaComparison = createComparison({
  Simulation: window.OrbitaLocalSimulation,
  workerSource: window.ORBITA_COMPARISON_WORKER,
});
