/** @import {CelestialBody} from '../../types/simulation' */
import {
  GRAVITATIONAL_CONSTANT_SI,
  SOLAR_MASS_KG,
  SOLAR_RADIUS_KM,
} from '../../core/physics/units.js';
import { stellarColor } from './color.js';
import { luminositySolar } from './model.js';

/** Faixa aproximada adotada pelo perfil. A massa sozinha não classifica um corpo do catálogo.
 * @param {number} massSolar */
export function brownDwarfMass(massSolar) {
  return massSolar >= 0.012 && massSolar <= 0.08;
}

/** Fusão inelástica, sem ejeção. A velocidade é resolvida no referencial de cada encontro.
 * @param {CelestialBody} first
 * @param {CelestialBody} second
 * @param {number} energyJ */
export function stellarMerger(first, second, energyJ) {
  const mass = first.mass + second.mass;
  const radius = Math.cbrt(first.radius ** 3 + second.radius ** 3);
  let luminosity = luminositySolar(first) + luminositySolar(second);
  if (first.brown_dwarf || second.brown_dwarf) {
    // A razão entre o choque e a escala gravitacional GM²/R controla o
    // aquecimento ilustrativo. Limitar o ganho de potência a 50% evita
    // extrapolar impactos rápidos. Não há curva de resfriamento estelar.
    const bindingJ = (GRAVITATIONAL_CONSTANT_SI * (mass * SOLAR_MASS_KG) ** 2) / (radius * 1000);
    const gain = Math.min(0.5, (2 * energyJ) / bindingJ);
    luminosity = Math.min(1e8, luminosity * (1 + gain));
  }
  return {
    mass,
    radius,
    luminosity_solar: luminosity,
    color: stellarColor('', luminosity, radius / SOLAR_RADIUS_KM, first.color),
  };
}
