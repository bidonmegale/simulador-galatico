import { inputs } from '../../domain/collisions/inputs.js';
import { collisions } from '../../domain/collisions/collisions.js';
inputs.lab = () => window.OrbitaLab;
inputs.waterMap = () => window.ORBITA_EARTH_WATER;
window.OrbitaCollisions = collisions;
