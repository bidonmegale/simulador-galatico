import { getExoplanets } from '../../infrastructure/browser/services.js';
import { donorStructure, stellarClass } from '../../domain/stars/donor.js';

const collapse = 'O colapso pode deixar uma estrela de nêutrons ou um buraco negro.';
const strippedCollapse = 'Pode ocorrer uma supernova Ib ou Ic. ' + collapse;
const tracks = {
  redDwarf: ['Encolhe e perde brilho.', 'Anã branca após uma evolução muito lenta.'],
  solar: [
    'Encolhe, esfria e perde brilho, sem disparar uma supernova.',
    'Anã branca. Se conservar o envelope, pode antes passar por gigante vermelha.',
  ],
  intermediate: ['Encolhe e perde brilho.', 'Anã branca após a perda do envelope.'],
  massive: ['Encolhe e perde brilho.', 'Pode haver supernova. ' + collapse],
  giant: [
    'Perde o envelope e aquece.',
    'Anã branca. Se o núcleo não acender o hélio, pode formar uma anã branca de hélio.',
  ],
  supergiant: ['Pode expor uma estrela de hélio.', strippedCollapse],
  heliumCore: ['Perdeu o envelope.', 'Anã branca de hélio.'],
  heliumStar: ['Perdeu o envelope.', 'Anã branca após a queima de hélio.'],
  massiveCore: ['Perdeu o envelope.', strippedCollapse],
};

export function donorDescription(donor) {
  const { type, exposed } = donorStructure(donor);
  const [consequence, fate] = tracks[type];
  return { label: stellarClass(donor), consequence, fate, exposed };
}

// Preservar o espectro medido enquanto os parâmetros da estrela não mudarem.
export function currentStarLabel(body, snapshot, preview = false) {
  const original = snapshot.stellar_experiment?.before?.bodies.find((star) => star.id === body.id);
  if (
    preview ||
    body.giant_initial_mass ||
    body.binary_companion ||
    (original &&
      (original.mass !== body.mass ||
        original.radius !== body.radius ||
        (original.luminosity_solar ?? 1) !== (body.luminosity_solar ?? 1)))
  )
    return stellarClass(body);
  const { label } = getExoplanets().stellarInfo(body);
  return label === 'Não catalogada' ? stellarClass(body) : label;
}
