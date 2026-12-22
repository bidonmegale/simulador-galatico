import { inputs } from '../../domain/planets/inputs.js';
import { lab, interstellar } from '../../domain/planets/lab.js';
inputs.profiles = () => window.ORBITA_LAB_PROFILES;
inputs.catalog = () => window.ORBITA_STAR_CATALOG;
window.OrbitaLab = lab;
window.OrbitaInterstellar = interstellar;
