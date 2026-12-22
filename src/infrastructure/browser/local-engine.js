import { createSimulation } from '../../application/simulation.js';
window.OrbitaLocalSimulation = createSimulation({
  initialState: () => window.ORBITA_INITIAL,
  lab: window.OrbitaLab,
  collisions: window.OrbitaCollisions,
  interstellar: window.OrbitaInterstellar,
  nowMilliseconds: () => performance.now(),
});
