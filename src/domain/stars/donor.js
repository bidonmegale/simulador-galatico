/** @import {CelestialBody} from '../../types/simulation' */
import {
  GRAVITATIONAL_CONSTANT_SI,
  SOLAR_MASS_KG,
  SOLAR_LUMINOSITY_W,
  SOLAR_RADIUS_KM,
  SECONDS_PER_DAY,
} from '../../core/physics/units.js';
import { luminositySolar, photosphereLuminosity, stellarValues } from './model.js';
import { stellarColor } from './color.js';

/** O catálogo não traz a massa do núcleo. Identificar estrelas expandidas
 * pelo raio relativo à sequência principal e guardar a massa no início
 * da remoção do envelope para que o limite não recue a cada passo.
 * @param {CelestialBody} donor */
export function donorStructure(donor) {
  const { mass, giant_initial_mass: initial = mass } = donor;
  const expanded =
    donor.giant_initial_mass != null || donor.radius / SOLAR_RADIUS_KM >= 4 * mass ** 0.8;
  if (expanded) {
    // Cenários representativos, não uma relação massa inicial–final calibrada.
    const core = initial < 2 ? Math.min(0.4, initial * 0.4) : initial * 0.3;
    const exposed = mass <= core + 1e-12;
    const type = initial < 2 ? 'heliumCore' : initial < 8 ? 'heliumStar' : 'massiveCore';
    return {
      type: exposed ? type : initial < 8 ? 'giant' : 'supergiant',
      core,
      exposed,
      radiusPower: 0.1,
      lightPower: 0,
    };
  }
  const type =
    mass < 0.5 ? 'redDwarf' : mass < 1.5 ? 'solar' : mass < 8 ? 'intermediate' : 'massive';
  const lightPower = mass < 0.43 ? 2.3 : mass < 2 ? 4 : mass < 20 ? 3.5 : 1.5;
  return { type, core: 0, exposed: false, radiusPower: mass < 1.5 ? 0.8 : 0.57, lightPower };
}

/** Transbordamento progressivo fora do limite de ruptura. A escala
 * de Kelvin–Helmholtz GM²/(RL) limita a taxa térmica. O peso quadrático
 * suaviza a entrada em contato sem impor um prazo para esgotar a estrela.
 * @param {CelestialBody} donor
 * @param {number} filling */
export function overflowPerDay(donor, filling) {
  if (filling <= 1 || donorStructure(donor).exposed) return 0;
  const thermalDays =
    (GRAVITATIONAL_CONSTANT_SI * (donor.mass * SOLAR_MASS_KG) ** 2) /
    (donor.radius * 1000 * luminositySolar(donor) * SOLAR_LUMINOSITY_W * SECONDS_PER_DAY);
  return (donor.mass / thermalDays) * Math.min(1, (filling - 1) ** 2);
}

/** @param {CelestialBody} donor
 * @param {ReturnType<typeof donorStructure>} structure
 * @param {number} previousMass */
export function updateDonor(donor, structure, previousMass) {
  const ratio = donor.mass / previousMass;
  if (structure.core) donor.giant_initial_mass ??= previousMass;
  const { exposed, type } = donorStructure(donor);
  if (exposed) {
    // Fotosfera representativa após o desprendimento do envelope.
    const radiusSolar = type === 'heliumCore' ? 0.05 : 0.25 * donor.mass ** 0.6;
    donor.radius = radiusSolar * SOLAR_RADIUS_KM;
    donor.luminosity_solar = photosphereLuminosity(
      radiusSolar,
      type === 'heliumCore' ? 20000 : 50000,
    );
  } else {
    donor.radius = Math.max(0.001, donor.radius * ratio ** structure.radiusPower);
    donor.luminosity_solar = luminositySolar(donor) * ratio ** structure.lightPower;
  }
  donor.color = stellarColor(
    '',
    donor.luminosity_solar,
    donor.radius / SOLAR_RADIUS_KM,
    donor.color,
  );
}

// Classes térmicas aproximadas para estrelas sem espectro medido.
// O raio separa as gigantes das anãs de temperatura semelhante.
/** @param {CelestialBody} body */
export function stellarClass(body) {
  const { temperature, radius } = stellarValues(body);
  if (body.brown_dwarf) return 'Anã marrom';
  if (temperature === 0) return 'Estrela sem emissão';
  const { type, exposed, core } = donorStructure(body);
  if (exposed) {
    if (type === 'heliumCore') return 'Núcleo de hélio exposto';
    return type === 'massiveCore' ? 'Estrela de hélio massiva' : 'Estrela de hélio';
  }
  if (core) {
    const size = type === 'supergiant' ? 'Supergigante' : 'Gigante';
    return size + (temperature < 5000 ? ' vermelha' : temperature >= 10000 ? ' azul' : ' amarela');
  }
  if (radius < 0.04 && body.mass >= 0.15 && body.mass < 1.45) return 'Anã branca provável';
  if (temperature < 3900) return 'Anã vermelha · M';
  if (temperature < 5300) return 'Anã laranja · K';
  if (temperature < 6000) return 'Anã amarela · G';
  if (temperature < 7400) return 'Anã branco-amarelada · F';
  if (temperature < 10000) return 'Estrela branca · A';
  if (temperature < 30000) return 'Estrela branco-azulada · B';
  return 'Estrela azul · O';
}
