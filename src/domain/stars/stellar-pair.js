/** @import {CelestialBody} from '../../types/simulation' */
import { cross, dot, mapVector } from '../../core/math/vectors.js';
import { G, KM_PER_AU, SOLAR_RADIUS_KM, degreesToRadians } from '../../core/physics/units.js';
import { validateNumber } from '../../core/validation.js';
import { predictStar, luminositySolar } from './model.js';
import { stellarSource } from './radiation.js';
import { encounterLimits, massTransfer } from './accretion.js';
import { brownDwarfMass } from './merger.js';

/** @typedef {Pick<CelestialBody, 'mass'|'position'|'velocity'>} Barycenter */

/** @template {CelestialBody | Barycenter} T
 * @param {T} primary
 * @param {CelestialBody} companion */
function describePair(primary, companion) {
  const mass = primary.mass + companion.mass;
  const fraction = companion.mass / mass;
  const separation = mapVector(companion.position, (x, k) => x - primary.position[k]);
  const relative = mapVector(companion.velocity, (v, k) => v - primary.velocity[k]);
  const center = {
    mass,
    position: mapVector(primary.position, (x, k) => x + fraction * separation[k]),
    velocity: mapVector(primary.velocity, (v, k) => v + fraction * relative[k]),
  };
  const distanceAu = Math.hypot(...separation);
  // O centro de um grupo não tem superfície. O contato real é sempre
  // verificado entre duas estrelas, inclusive nas órbitas externas.
  const contactAu = 'radius' in primary ? (primary.radius + companion.radius) / KM_PER_AU : 0;
  const mu = G * mass;
  const speed = Math.hypot(...relative);
  const angular = cross(separation, relative);
  const parameter = dot(angular, angular) / mu;
  const inverseAxis = distanceAu > 0 ? 2 / distanceAu - speed ** 2 / mu : 0;
  // O vetor de excentricidade evita subtrair números quase iguais no caso circular.
  const eccentricity = distanceAu
    ? Math.hypot(...cross(relative, angular).map((x, k) => x / mu - separation[k] / distanceAu))
    : 1;
  const periapsisAu = parameter / (1 + eccentricity);
  const bound = inverseAxis > 0 && periapsisAu > contactAu;
  const periodDays = bound ? (2 * Math.PI) / Math.sqrt(mu * inverseAxis ** 3) : null;
  const apoapsisAu = bound ? (1 + eccentricity) / inverseAxis : null;
  return {
    primary,
    companion,
    center,
    fraction,
    separation,
    relative,
    distanceAu,
    contactAu,
    speed,
    eccentricity,
    periapsisAu,
    apoapsisAu,
    periodDays,
  };
}

/** Preservar o referencial de arquivos antigos com mais de uma fonte luminosa.
 * Retornar na ordem do motor de gravidade, mesmo se a companheira vier primeiro.
 * @param {CelestialBody[]} bodies */
export function stellarMembers(bodies) {
  if (!bodies.some((body) => body.binary_companion)) return null;
  const members = bodies.filter(
    (b) => (b.id === 'sun' || b.binary_companion) && stellarSource(b) && !b.catalog && b.mass > 0,
  );
  return members.length >= 2 && members.some((b) => b.id === 'sun') ? members : null;
}

/** @param {CelestialBody[]} bodies */
export function binaryMembers(bodies) {
  const members = stellarMembers(bodies);
  return members?.length === 2 ? members : null;
}

/** O par não depende da ordem do arquivo nem de um nome escolhido pelo jogador.
 * @param {CelestialBody[]} bodies */
export function stellarPair(bodies) {
  const stars = binaryMembers(bodies);
  if (!stars) return null;
  return stars[0].id === 'sun'
    ? describePair(stars[0], stars[1])
    : describePair(stars[1], stars[0]);
}

/** @param {string} id */
function companionNumber(id) {
  const number = Number(/^stellar-companion-(\d+)$/.exec(id)?.[1] ?? 0);
  return Number.isSafeInteger(number) ? number : 0;
}

/** Uma companheira removida pode ter emitido energia até o último passo.
 * Não reutilizar sua identidade enquanto essa exposição estiver registrada.
 * @param {CelestialBody[]} bodies */
function nextCompanionId(bodies) {
  let last = 0;
  for (const body of bodies) {
    last = Math.max(last, companionNumber(body.id));
    for (const source of body.environment?.stellar_exposure?.sources ?? [])
      last = Math.max(last, companionNumber(source.id));
  }
  if (!Number.isSafeInteger(last + 1)) throw new Error('Identificador de companheira inválido.');
  return 'stellar-companion-' + (last + 1);
}

/** Coordenadas de Jacobi. Cada órbita descreve uma estrela em relação
 * ao baricentro das anteriores. A ordem é a de inclusão, mesmo quando
 * o arquivo vem reordenado ou uma companheira foi removida.
 * @param {CelestialBody[]} stars */
function describeSystem(stars) {
  const inner = describePair(stars[0], stars[1]);
  /** @type {Array<ReturnType<typeof describePair>>} */
  const orbits = [inner];
  let center = inner.center;
  for (let i = 2; i < stars.length; i++) {
    const orbit = describePair(center, stars[i]);
    orbits.push(orbit);
    center = orbit.center;
  }
  return { stars, orbits, inner, center };
}

/** @param {CelestialBody[]} bodies */
export function stellarSystem(bodies) {
  const members = stellarMembers(bodies);
  if (!members) return null;
  members.sort((a, b) => {
    if (a.id === 'sun') return -1;
    if (b.id === 'sun') return 1;
    return companionNumber(a.id) - companionNumber(b.id) || a.id.localeCompare(b.id);
  });
  return describeSystem(members);
}

// Na escala do trio, o movimento reflexo da estrela em torno dos planetas
// distorce a elipse externa. Usar o baricentro local só para a visualização,
// preservando a identidade da hospedeira para seleção e órbitas planetárias.
/** @param {ReturnType<typeof describeSystem>} system
 * @param {CelestialBody[]} planets */
export function tripleOrbitView(system, planets) {
  if (system.stars.length !== 3 || !planets.length) return system;
  const companion = system.stars[2];
  const neighborhood = { ...companion };
  for (const planet of planets) {
    const mass = neighborhood.mass + planet.mass;
    const fraction = planet.mass / mass;
    for (const key of /** @type {const} */ (['position', 'velocity'])) {
      neighborhood[key] = mapVector(
        neighborhood[key],
        (value, k) => value + fraction * (planet[key][k] - value),
      );
    }
    neighborhood.mass = mass;
  }
  const outer = describePair(system.inner.center, neighborhood);
  return {
    ...system,
    center: outer.center,
    orbits: [system.inner, { ...outer, companion }],
  };
}

/** Referência osculante para diagnósticos e saltos keplerianos. Percorrer
 * de fora para dentro até encontrar a estrela ou o grupo mais próximo.
 * A integração em dias usa todas as atrações separadamente.
 * @param {ReturnType<typeof describePair> | ReturnType<typeof describeSystem>} system
 * @param {CelestialBody} body */
export function orbitalReference(system, body) {
  const orbits = 'orbits' in system ? system.orbits : [system];
  for (let i = orbits.length - 1; i >= 0; i--) {
    const { primary, companion, distanceAu, center } = orbits[i];
    const outer = Math.hypot(...body.position.map((x, k) => x - companion.position[k]));
    if (outer < distanceAu / 2) return companion;
    const inner = Math.hypot(...body.position.map((x, k) => x - primary.position[k]));
    if (inner >= distanceAu / 2) return center;
    if (i === 0) return primary;
  }
  return system.center;
}

/** Verificar a fusão de todas as componentes para que até um encontro
 * em sequência produza um corpo que caiba no arquivo do cenário.
 * @param {CelestialBody[]} stars */
export function checkMergerLimits(stars) {
  if (stars.reduce((sum, star) => sum + star.mass, 0) > 600)
    throw new Error('A massa combinada não pode ultrapassar 600 M☉.');
  if (stars.reduce((sum, star) => sum + luminositySolar(star), 0) > 1e8)
    throw new Error('A luminosidade combinada ultrapassa 100 milhões de L☉.');
  if (Math.cbrt(stars.reduce((sum, star) => sum + star.radius ** 3, 0)) > 1e9)
    throw new Error('O raio da fusão ultrapassaria o limite do cenário.');
}

/** @param {CelestialBody[]} bodies
 * @param {string} base */
export function availableCompanionName(bodies, base) {
  let name = base;
  let serial = 2;
  while (bodies.some((body) => body.name.toLowerCase() === name.toLowerCase()))
    name = base + ' ' + serial++;
  return name;
}

/** @param {CelestialBody[]} bodies
 * @param {import('../../types/commands').StellarCompanionInput} input
 * @param {'black_hole'|'neutron_star'} [compactKind] */
export function newCompanion(bodies, input, compactKind) {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name || name.length > 40) throw new Error('Use um nome de 1 a 40 caracteres.');
  const duplicate = bodies.find((b) => b.name.toLowerCase() === name.toLowerCase());
  if (duplicate)
    throw new Error(
      duplicate.kind === 'star'
        ? 'Já existe outra estrela com esse nome.'
        : 'Escolha um nome diferente dos outros corpos.',
    );
  const mass = validateNumber(input.mass, 'Massa solar', 0.001, 600);
  if (input.brownDwarf != null && (input.brownDwarf !== true || !brownDwarfMass(mass)))
    throw new Error('Use de 0,012 a 0,08 M☉ para uma anã marrom.');
  // Usar o modelo da bancada sem copiar atividade, composição ou reservas da primária.
  return predictStar(
    {
      id: nextCompanionId(bodies),
      name,
      kind: 'star',
      color: '#ffdf9d',
      binary_companion: true,
      ...(input.brownDwarf ? { brown_dwarf: true } : {}),
      mass: 1,
      radius: SOLAR_RADIUS_KM,
      position: [0, 0, 0],
      velocity: [0, 0, 0],
    },
    {
      kind: compactKind ?? 'star',
      mode: 'free',
      mass,
      radius: input.radius,
      temperature: input.temperature,
      period: 25.05,
    },
    0,
  );
}

/** @param {CelestialBody[]} bodies
 * @param {import('../../types/commands').CommandData['stellar-binary']} input */
export function predictBinary(bodies, input) {
  const host = bodies.find((body) => body.id === 'sun');
  if (!host || !stellarSource(host) || !(host.mass > 0))
    throw new Error('Escolha um sistema com uma estrela central.');
  const system = stellarSystem(bodies);
  const members = system?.stars ?? [host];
  if (bodies.some((body) => body.kind === 'star' && !members.includes(body)))
    throw new Error('Já existe outra estrela fora do grupo criado na bancada.');
  if (bodies.length >= 1000 || bodies.filter((b) => !b.catalog).length >= 60)
    throw new Error('Sem espaço para mais um corpo dinâmico.');
  const { compactKind } = input;
  if (
    compactKind != null &&
    (!['black_hole', 'neutron_star'].includes(compactKind) || input.brownDwarf)
  )
    throw new Error('Tipo de companheira inválido.');
  const companion = newCompanion(bodies, input, compactKind);
  checkMergerLimits([...members, companion]);
  const distance = validateNumber(input.separationAu, 'Separação em UA', 0.0001, 1000);
  if (!system && distance <= (host.radius + companion.radius) / KM_PER_AU)
    throw new Error('As superfícies se tocam. Aumente a separação ou reduza os raios.');
  const phase = degreesToRadians(validateNumber(input.phaseDegrees, 'Fase em graus', -360, 360));
  const ratio = validateNumber(input.speedRatio, 'Velocidade relativa à circular', 0.01, 2);
  const center = system?.center ?? host;
  const mass = center.mass + companion.mass;
  const speed = ratio * Math.sqrt((G * mass) / distance);
  const direction = [Math.cos(phase), Math.sin(phase), 0];
  const tangent = [-Math.sin(phase), Math.cos(phase), 0];
  // Aplicar o mesmo recuo a todas as estrelas internas preserva os vetores
  // relativos e o movimento do baricentro, sem deslocar planetas nem luas.
  const stars = [...members, companion].map((star) => {
    const adding = star === companion;
    const origin = adding ? center : star;
    const weight = (adding ? center.mass : -companion.mass) / mass;
    return {
      ...star,
      position: mapVector(origin.position, (x, k) => x + weight * distance * direction[k]),
      velocity: mapVector(origin.velocity, (v, k) => v + weight * speed * tangent[k]),
    };
  });
  const others = bodies.filter((body) => !members.includes(body));
  for (const star of stars) {
    for (const body of others) {
      const gap = Math.hypot(...star.position.map((x, k) => x - body.position[k]));
      if (gap <= (star.radius + body.radius) / KM_PER_AU)
        throw new Error(star.name + ' atingiria ' + body.name + '. Mude a separação ou a fase.');
    }
    others.push(star);
  }
  const preview = describeSystem(stars);
  const outer = preview.orbits[preview.orbits.length - 1];
  // Manter os campos da prévia binária na órbita que acaba de ser configurada.
  return { ...outer, ...preview };
}

// Comparar a aceleração diferencial das companheiras externas em A e B
// com a atração mútua do par. O fator G cancela na razão instantânea.
/** @param {CelestialBody[]} stars */
export function innerPerturbation(stars) {
  const [first, second] = stars;
  const pair = describePair(first, second);
  const external = stars.slice(2);
  /** @param {CelestialBody} body */
  function attraction(body) {
    const total = mapVector(body.position, () => 0);
    for (const source of external) {
      const delta = mapVector(source.position, (x, k) => x - body.position[k]);
      const distance = Math.hypot(...delta);
      if (!distance) continue;
      for (let k = 0; k < 3; k++) total[k] += (source.mass * delta[k]) / distance ** 3;
    }
    return total;
  }
  const a = attraction(first),
    b = attraction(second);
  return (
    (Math.hypot(...a.map((value, k) => value - b[k])) * pair.distanceAu ** 2) / pair.center.mass
  );
}

/** Cada par usa os vetores relativos reais. O baricentro de uma órbita externa
 * não representa uma superfície. Perturbações podem mudar o próximo periastro.
 * @param {CelestialBody[]} stars */
export function stellarEncounters(stars) {
  const risks = [];
  for (let i = 0; i < stars.length; i++) {
    for (let j = i + 1; j < stars.length; j++) {
      const first = stars[i],
        second = stars[j];
      const pair = describePair(first, second);
      const limits =
        first.kind === 'black_hole' || second.kind === 'black_hole'
          ? encounterLimits(first, second)
          : null;
      const limitAu = limits ? limits.thresholdKm / KM_PER_AU : pair.contactAu;
      if (pair.distanceAu > limitAu) {
        if (pair.periapsisAu > limitAu) continue;
        // Em uma trajetória aberta de saída o periastro já passou.
        if (
          pair.speed ** 2 >= (2 * G * pair.center.mass) / pair.distanceAu &&
          dot(pair.separation, pair.relative) > 0
        )
          continue;
      }
      const energy = pair.speed ** 2 / 2 - (G * pair.center.mass) / pair.distanceAu;
      const transfer =
        limits && !limits.binary
          ? {
              receiver: limits.hole === first ? i : j,
              donor: limits.other === first ? i : j,
              captured: massTransfer(limits, pair.periapsisAu * KM_PER_AU, energy),
              mass: limits.other.mass,
            }
          : null;
      risks.push({
        i,
        j,
        periapsisAu: pair.periapsisAu,
        limitAu,
        transfer,
        outcome:
          pair.periapsisAu > pair.contactAu
            ? 'tides'
            : transfer
              ? 'capture'
              : limits
                ? 'merger'
                : 'collision',
      });
    }
  }
  return risks;
}

/** Queda radial com a velocidade de escape, mantendo o momento do par.
 * A duração é a integral de dr / sqrt(2GM/r) até o toque das fotosferas.
 * Serve para enquadrar o avanço, o contato é resolvido pelo motor de colisões.
 * @param {NonNullable<ReturnType<typeof stellarPair>>} pair */
export function headOnApproach(pair) {
  const { primary, companion, center, fraction, separation, distanceAu, contactAu } = pair;
  checkMergerLimits([primary, companion]);
  if (distanceAu <= contactAu) throw new Error('As estrelas já estão em contato.');
  const escapeSpeed = Math.sqrt((2 * G * center.mass) / distanceAu);
  const speeds = [-fraction, 1 - fraction].map((weight) =>
    mapVector(center.velocity, (v, k) => v - (weight * escapeSpeed * separation[k]) / distanceAu),
  );
  const days = (2 * (distanceAu ** 1.5 - contactAu ** 1.5)) / (3 * Math.sqrt(2 * G * center.mass));
  return { speeds, days };
}
