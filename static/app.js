// Gerado por build_offline.cjs a partir de src/infrastructure/browser/app.js
(function () {
  'use strict';

  /** @import { Vector3 } from '../../types/simulation' */

  /**
   * Array.map preserva as três coordenadas, mas o tipo padrão perde o tamanho da tupla.
   * @param {Vector3} vector
   * @param {(component:number, axis:number)=>number} transform
   * @returns {Vector3}
   */
  function mapVector(vector, transform) {
    return /** @type {Vector3} */ (vector.map(transform));
  }

  /** @param {readonly number[]} a
   * @param {readonly number[]} b */
  const dot = (a, b) => a.reduce((sum, component, axis) => sum + component * b[axis], 0);
  /** @param {Vector3} a
   * @param {Vector3} b
   * @returns {Vector3} */
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];

  // Orbital state uses AU, days and solar masses. Body radii stay in km.
  // See docs/tecnica/unidades.md for reference values and compatibility rounding.
  const G = 0.0002959122082855911; // AU³ / (solar mass × day²)
  const EARTH_MASS_IN_SOLAR_MASSES = 3.0034896e-6;
  const KM_PER_AU = 149597870.7;
  const METERS_PER_AU = KM_PER_AU * 1000;
  const SECONDS_PER_DAY = 86400;
  const MILLISECONDS_PER_DAY = SECONDS_PER_DAY * 1000;
  const DAYS_PER_JULIAN_YEAR = 365.25;
  // A um bilhão de anos, dois instantes consecutivos em Float64 distam cerca de 5 s.
  const MAX_SCENARIO_DAYS = 1_000_000_000 * DAYS_PER_JULIAN_YEAR;
  const LIGHT_KM_PER_SECOND = 299792.458;

  const EARTH_RADIUS_KM = 6371;
  const SOLAR_RADIUS_KM = 695700;
  const SOLAR_MASS_KG = 1.98847e30;
  const SOLAR_LUMINOSITY_W = 3.828e26;
  const GRAVITATIONAL_CONSTANT_SI = 6.6743e-11; // m³ / (kg × s²)

  // Keep multiplication before division to preserve existing trajectories.
  /** @param {number} kmPerSecond */
  function kmPerSecondToAuPerDay(kmPerSecond) {
    return (kmPerSecond * SECONDS_PER_DAY) / KM_PER_AU;
  }

  /** @param {number} auPerDay */
  function auPerDayToKmPerSecond(auPerDay) {
    return (auPerDay * KM_PER_AU) / SECONDS_PER_DAY;
  }

  /** @param {number} degrees */
  function degreesToRadians(degrees) {
    return (degrees * Math.PI) / 180;
  }

  /** @param {number} radians */
  function radiansToDegrees(radians) {
    return (radians * 180) / Math.PI;
  }

  // Kinetic energy in joules requires m/s, including returning ejecta.
  /** @param {number} auPerDay */
  function auPerDayToMetersPerSecond(auPerDay) {
    return (auPerDay * METERS_PER_AU) / SECONDS_PER_DAY;
  }

  /** @template T
   * @param {T} value
   * @returns {T} */

  /** @param {unknown} value
   * @param {string} label
   * @param {number} min
   * @param {number} max */
  const validateNumber = (value, label, min, max) => {
    const n = Number(value);
    if (
      value === null ||
      value === '' ||
      typeof value === 'boolean' ||
      !Number.isFinite(n) ||
      n < min ||
      n > max
    )
      throw new Error(`${label}: valor fora do intervalo ${min} a ${max}.`);
    return n;
  };

  // Playback rate in simulated days per real second, shared by controls and saves.
  const maxPlaybackDaysPerSecond = 1000;

  /** @type {Record<string,string>} */
  const colors$1 = {
    O: '#a6c8ff',
    B: '#bfd8ff',
    A: '#e5edff',
    F: '#fff0ce',
    G: '#ffdf9d',
    K: '#ffc18b',
    M: '#f49c82',
  };
  // Use the recorded class first. For an unclassified host, interpolate
  // only its display color from the relative temperature; keep its label.
  /** @param {string} spectral
   * @param {number} luminosity
   * @param {number} radius
   * @param {string} fallback */
  function stellarColor(spectral, luminosity, radius, fallback) {
    if (colors$1[spectral]) return colors$1[spectral];
    if (!(luminosity > 0 && radius > 0)) return fallback;
    const temperatureRatio = (luminosity / (radius * radius)) ** 0.25;
    /** @type {Array<[number,string]>} */
    const stops = [
      [0.45, '#f47a59'],
      [0.65, colors$1.M],
      [0.83, colors$1.K],
      [1, colors$1.G],
      [1.15, colors$1.F],
      [1.38, colors$1.A],
      [1.8, colors$1.B],
      [3, colors$1.O],
    ];
    for (let i = 1; i < stops.length; i++) {
      const [end, b] = stops[i];
      const [start, a] = stops[i - 1];
      if (temperatureRatio > end) continue;
      const f = Math.max(0, Math.min(1, (temperatureRatio - start) / (end - start)));
      return (
        '#' +
        [1, 3, 5]
          .map((k) =>
            Math.round(
              parseInt(a.slice(k, k + 2), 16) * (1 - f) + parseInt(b.slice(k, k + 2), 16) * f,
            )
              .toString(16)
              .padStart(2, '0'),
          )
          .join('')
      );
    }
    return colors$1.O;
  }

  /** @import {CelestialBody, Accretion} from '../../types/simulation' */

  /** @param {number} massSolar */
  function schwarzschildKm(massSolar) {
    return (2 * GRAVITATIONAL_CONSTANT_SI * SOLAR_MASS_KG * massSolar) / 299792458 ** 2 / 1000;
  }

  // Tempos ilustrativos em dias de simulação. A massa em trânsito já gravita
  // no centro. Só o material que chegou ao núcleo altera o raio do horizonte.
  const returnDays = 10;
  const drainDays = 60;

  /** @param {CelestialBody} body
   * @param {number} time */
  function accretionAt(body, time) {
    const supply = body.accretion;
    if (!supply) return { stream: 0, disk: 0, core: body.mass };
    const elapsed = Math.max(0, time - supply.since);
    // Solução analítica de S' = -S/T e D' = S/T - D/U. Saltos e passos
    // curtos consultam a mesma origem, sem acumular erro a cada quadro.
    const returning = Math.exp(-elapsed / returnDays);
    const draining = Math.exp(-elapsed / drainDays);
    const stream = supply.stream * returning;
    const disk =
      supply.disk * draining +
      (supply.stream * drainDays * (draining - returning)) / (drainDays - returnDays);
    return { stream, disk, core: body.mass - (stream + disk) };
  }

  /** @param {CelestialBody} first
   * @param {CelestialBody} second */
  function encounterLimits(first, second) {
    const hole = first.kind === 'black_hole' ? first : second;
    const other = first === hole ? second : first;
    const binary = other.kind === 'black_hole';
    const contactKm = first.radius + second.radius;
    // Escala de ruptura por marés. Ignora resistência, rotação e estrutura interna.
    const tidalKm = binary || !other.mass ? 0 : other.radius * Math.cbrt(hole.mass / other.mass);
    return { hole, other, binary, contactKm, tidalKm, thresholdKm: Math.max(contactKm, tidalKm) };
  }

  /** @param {ReturnType<typeof encounterLimits>} limits
   * @param {number} periapsisKm
   * @param {number} specificEnergy Energia orbital relativa em UA²/dia². */
  function massTransfer(limits, periapsisKm, specificEnergy) {
    const { hole, other, binary, contactKm, tidalKm } = limits;
    if (binary || periapsisKm <= contactKm) return other.mass;
    // Na ruptura sem contato, distribuir a massa uniformemente em energia
    // entre ε - Δε e ε + Δε. A parte com energia negativa fica ligada.
    const spread = (G * hole.mass * other.radius * KM_PER_AU) / tidalKm ** 2;
    const bound = Math.min(1, Math.max(0, 0.5 - specificEnergy / (2 * spread)));
    return other.mass * bound;
  }

  /** @import {CelestialBody} from '../../types/simulation' */

  const compactKinds = ['black_hole', 'neutron_star', 'pulsar', 'magnetar'];
  const activities = ['flare', 'arc', 'cme'];
  const solarTemperatureK = 5772;
  /** @param {number} radiusSolar
   * @param {number} temperatureK */
  function photosphereLuminosity(radiusSolar, temperatureK) {
    return radiusSolar ** 2 * (temperatureK / solarTemperatureK) ** 4;
  }

  // O mesmo emissor térmico ilustrativo vale para um remanescente criado
  // na bancada ou adicionado à órbita sem luminosidade no cenário antigo.
  const neutronRadiusKm = 12;
  const neutronLuminosity = (neutronRadiusKm / SOLAR_RADIUS_KM) ** 2 * (1e6 / solarTemperatureK) ** 4;

  /** @param {CelestialBody} body */
  function luminositySolar(body) {
    if (body.kind === 'star') return body.luminosity_solar ?? 1;
    if (body.kind === 'black_hole' || !compactKinds.includes(body.kind)) return 0;
    return body.luminosity_solar ?? neutronLuminosity;
  }

  /** @param {CelestialBody} body */
  function stellarValues(body) {
    const luminosity = luminositySolar(body);
    const radius = body.radius / SOLAR_RADIUS_KM;
    return {
      mass: body.mass,
      radius,
      luminosity,
      temperature: solarTemperatureK * (luminosity / radius ** 2) ** 0.25,
      period: body.rotation_period_days ?? 25.05,
    };
  }

  /** @param {CelestialBody} star
   * @param {CelestialBody} planet
   * @param {Map<string, number[]>} [positions] */
  function irradiance(star, planet, positions) {
    const luminosity = luminositySolar(star);
    if (!luminosity || star === planet) return 0;
    const [x, y, z] = planet.position;
    const center = star.position;
    const distanceMeters = Math.hypot(x - center[0], y - center[1], z - center[2]) * METERS_PER_AU;
    if (!distanceMeters) return 0;
    // Um passo pode terminar dentro da fotosfera antes de resolver o contato.
    const radiusMeters = Math.max(distanceMeters, star.radius * 1000);
    return (luminosity * SOLAR_LUMINOSITY_W) / (4 * Math.PI * radiusMeters * radiusMeters);
  }

  // Período orbital na superfície, sem correções por pressão ou relatividade.
  /** @param {number} radiusKm
   * @param {number} mass */
  function breakupDays(radiusKm, mass) {
    return 2 * Math.PI * Math.sqrt((radiusKm / KM_PER_AU) ** 3 / (G * mass));
  }

  /** @param {CelestialBody} star
   * @param {import('../../types/commands').CommandData['stellar']} input
   * @param {number} time */
  function predictStar(star, input, time) {
    const { mode, kind, activity } = input;
    if (!['physical', 'free'].includes(mode)) throw new Error('Modo estelar inválido.');
    const mass = validateNumber(input.mass ?? star.mass, 'Massa solar', 0.001, 600);
    if (star.kind !== 'star' && mode !== 'free')
      throw new Error('Para trocar um remanescente, use o modo livre ou desfaça o experimento.');
    if (kind !== 'star') {
      if (mode !== 'free' || !compactKinds.includes(kind) || activity)
        throw new Error(
          'Escolha o modo livre para transformar a estrela. Atividade solar exige uma estrela.',
        );
      const blackHole = kind === 'black_hole';
      // Raio de Schwarzschild em km. Remanescentes de nêutrons usam um raio
      // ilustrativo fixo e emissão térmica de corpo negro, sem aquecimento por feixes.
      let accretion = blackHole ? star.accretion : undefined;
      // Alterar a massa atua no núcleo atual. Registrar o gás restante na data
      // da edição evita salvar mais matéria inicial do que a nova massa total.
      if (accretion && mass !== star.mass) {
        const { stream, disk } = accretionAt(star, time);
        accretion = { ...accretion, since: time, stream, disk };
      }
      const coreMass = accretion ? accretionAt({ ...star, mass, accretion }, time).core : mass;
      if (coreMass < 0.001 - Number.EPSILON * mass)
        throw new Error('Reserve ao menos 0,001 M☉ para o núcleo além da matéria em trânsito.');
      const radius = blackHole ? schwarzschildKm(coreMass) : neutronRadiusKm;
      const luminosity_solar = blackHole ? 0 : neutronLuminosity;
      return {
        ...star,
        accretion,
        kind,
        mass,
        radius,
        luminosity_solar,
        rotation_period_days: undefined,
        color: blackHole ? '#ffb653' : kind === 'magnetar' ? '#ff99c7' : '#9ae6ff',
      };
    }
    if (activity && !activities.includes(activity)) throw new Error('Atividade desconhecida.');
    const physical = mode === 'physical';
    const radius = validateNumber(
      input.radius,
      'Raio em R☉',
      physical ? 0.01 : 0.000001,
      1e9 / SOLAR_RADIUS_KM,
    );
    const temperature = validateNumber(
      input.temperature,
      'Temperatura em K',
      physical ? 1500 : 1,
      physical ? 100000 : 1e7,
    );
    const period = validateNumber(input.period, 'Rotação em dias', 0.001, 1e8);
    const radiusKm = radius * SOLAR_RADIUS_KM;
    const minimum = breakupDays(radiusKm, mass);
    if (physical && period < minimum)
      throw new Error(
        'Rotação acima do limite de ruptura. Use pelo menos ' +
          Math.ceil(minimum * 1000) / 1000 +
          ' dias ou escolha o modo livre.',
      );
    const luminosity_solar = validateNumber(
      photosphereLuminosity(radius, temperature),
      'Luminosidade solar',
      0,
      1e8,
    );
    return {
      ...star,
      accretion: undefined,
      kind,
      mass,
      radius: radiusKm,
      rotation_period_days: period,
      luminosity_solar,
      color:
        star.kind === 'star' && temperature === stellarValues(star).temperature
          ? star.color
          : stellarColor('', luminosity_solar, radius, star.color),
    };
  }

  /** @param {CelestialBody} star
   * @param {CelestialBody[]} bodies */
  function engulfedBodies(star, bodies) {
    const swallowed = new Set();
    for (const body of bodies) {
      if (body.id === star.id) continue;
      const distanceKm = KM_PER_AU * Math.hypot(...body.position.map((x, i) => x - star.position[i]));
      if (distanceKm <= star.radius + body.radius) swallowed.add(body.id);
    }
    // As órbitas de catálogo dependem do hospedeiro e deixam o cenário com ele.
    let previous;
    do {
      previous = swallowed.size;
      for (const body of bodies) if (swallowed.has(body.parent)) swallowed.add(body.id);
    } while (previous !== swallowed.size);
    return bodies.filter((body) => swallowed.has(body.id));
  }

  /** @param {CelestialBody} star
   * @param {CelestialBody[]} bodies
   * @param {import('../../types/commands').CommandData['stellar']} input
   * @param {number} [time] */
  function predictExperiment(star, bodies, input, time = 0) {
    return predictExpansion(star, bodies, predictStar(star, input, time));
  }

  /** A fotosfera pode crescer por edição direta ou pela fusão de duas estrelas.
   * @param {CelestialBody} star
   * @param {CelestialBody[]} bodies
   * @param {CelestialBody} candidate */
  function predictExpansion(star, bodies, candidate) {
    const result = { ...candidate };
    const captured =
      result.kind === 'star' && result.radius > star.radius ? engulfedBodies(result, bodies) : [];
    // Expansão instantânea com absorção inelástica dos corpos dinâmicos.
    // A troca isolada preserva exatamente os vetores do centro.
    for (const body of captured) {
      if (body.catalog || !body.mass) continue;
      const total = result.mass + body.mass;
      for (const key of /** @type {const} */ (['velocity', 'position'])) {
        result[key] = /** @type {import('../../types/simulation').Vector3} */ (
          result[key].map((x, i) => (x * result.mass + body[key][i] * body.mass) / total)
        );
      }
      result.mass = total;
    }
    if (result.mass > 600) throw new Error('A absorção ultrapassaria 600 massas solares.');
    return { result, captured };
  }

  /** @import {CelestialBody, StellarExposure} from '../../types/simulation' */

  /** @param {CelestialBody} body */
  function stellarSource(body) {
    return body.kind === 'star' || compactKinds.includes(body.kind);
  }

  /** Fluxo incidente numa área perpendicular aos raios, em W/m².
   * @param {CelestialBody} world
   * @param {CelestialBody[]} sources
   * @param {{sourceId:string, byWorld:Record<string, number>}} [orbitalMean]
   * @param {Map<string, number[]>} [startPositions]
   */
  function incidentRadiation(world, sources, orbitalMean, startPositions) {
    let total = 0;
    const contributions = sources.map((source) => {
      // O salto fornece a média orbital apenas para o primário. As outras
      // fontes continuam nas posições da amostra, sem duplicar o primário.
      const mean = orbitalMean?.sourceId === source.id ? orbitalMean.byWorld[world.id] : undefined;
      let flux = mean !== undefined && Number.isFinite(mean) ? mean : irradiance(source, world);
      total += flux;
      return { source, flux };
    });
    return { total, contributions };
  }

  /** @import {CelestialBody} from '../../types/simulation' */

  /** Faixa aproximada adotada pelo perfil. A massa sozinha não classifica um corpo do catálogo.
   * @param {number} massSolar */
  function brownDwarfMass(massSolar) {
    return massSolar >= 0.012 && massSolar <= 0.08;
  }

  /** Fusão inelástica, sem ejeção. A velocidade é resolvida no referencial de cada encontro.
   * @param {CelestialBody} first
   * @param {CelestialBody} second
   * @param {number} energyJ */
  function stellarMerger(first, second, energyJ) {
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

  /** @import {CelestialBody} from '../../types/simulation' */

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
  function stellarMembers(bodies) {
    if (!bodies.some((body) => body.binary_companion)) return null;
    const members = bodies.filter(
      (b) => (b.id === 'sun' || b.binary_companion) && stellarSource(b) && !b.catalog && b.mass > 0,
    );
    return members.length >= 2 && members.some((b) => b.id === 'sun') ? members : null;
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
  function stellarSystem(bodies) {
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
  function tripleOrbitView(system, planets) {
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
  function orbitalReference(system, body) {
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
  function checkMergerLimits(stars) {
    if (stars.reduce((sum, star) => sum + star.mass, 0) > 600)
      throw new Error('A massa combinada não pode ultrapassar 600 M☉.');
    if (stars.reduce((sum, star) => sum + luminositySolar(star), 0) > 1e8)
      throw new Error('A luminosidade combinada ultrapassa 100 milhões de L☉.');
    if (Math.cbrt(stars.reduce((sum, star) => sum + star.radius ** 3, 0)) > 1e9)
      throw new Error('O raio da fusão ultrapassaria o limite do cenário.');
  }

  /** @param {CelestialBody[]} bodies
   * @param {string} base */
  function availableCompanionName(bodies, base) {
    let name = base;
    let serial = 2;
    while (bodies.some((body) => body.name.toLowerCase() === name.toLowerCase()))
      name = base + ' ' + serial++;
    return name;
  }

  /** @param {CelestialBody[]} bodies
   * @param {import('../../types/commands').StellarCompanionInput} input
   * @param {'black_hole'|'neutron_star'} [compactKind] */
  function newCompanion(bodies, input, compactKind) {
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
  function predictBinary(bodies, input) {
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
  function innerPerturbation(stars) {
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
  function stellarEncounters(stars) {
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
  function headOnApproach(pair) {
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

  // These scripts are loaded in stages. Resolve them on demand so late assets
  // and optional services work in the offline launcher and isolated render tests.
  const getComets = () => window.ORBITA_COMETS;
  const getExoplanets = () => window.OrbitaExoplanets;
  const getGalaxyRenderer = () => window.OrbitaGalaxyRenderer;
  const getInitial = () => window.ORBITA_INITIAL;
  const getInterstellar = () => window.OrbitaInterstellar;
  const getLab = () => window.OrbitaLab;
  const getMainSequence = () => window.ORBITA_MAIN_SEQUENCE;
  const getBinaryProfiles = () => window.ORBITA_BINARY_PROFILES;
  const getPlanetRenderer = () => window.OrbitaPlanetRenderer;
  const getStarCatalog = () => window.ORBITA_STAR_CATALOG;
  const getTimeWorker = () => window.ORBITA_TIME_WORKER;
  const createOrbitComparison = (before, onResult, tideSettings = undefined) =>
    new window.OrbitaComparison(before, onResult, tideSettings);
  const createTimePlayback = (...args) => new window.OrbitaTimePlayback(...args);
  const createLocalSimulation = () => new window.OrbitaLocalSimulation();
  const createPlanetRenderer = (options) => new window.OrbitaPlanetRenderer(options);
  const createGalaxyRenderer = () => new window.OrbitaGalaxyRenderer();
  const createGlobeControls = (canvas, options) =>
    new window.OrbitaPlanetRenderer.GlobeControls(canvas, options);
  const createLab = (options) => window.createOrbitaLabUI(options);
  const createGenesis = (options) => window.createOrbitaGenesis(options);

  function separation(first, second) {
    return Math.hypot(...first.position.map((v, k) => v - second.position[k]));
  }

  // Usar a mesma referência do traçado orbital. Um planeta circumbinário
  // pertence ao baricentro e não deve criar uma falsa hospedeira individual.
  function planetaryViews(system, bodies) {
    const views = new Map();
    if (!system) return views;
    for (const planet of bodies) {
      if (planet.kind !== 'planet' || planet.parent || planet.catalog) continue;
      const reference = orbitalReference(system, planet);
      const host = system.stars.find((star) => star === reference);
      if (!host) continue;
      const group = views.get(host.id) ?? {
        host,
        planets: [],
        distance: (host.radius / KM_PER_AU) * 12,
      };
      group.planets.push(planet);
      group.distance = Math.max(group.distance, separation(host, planet) * 3.8);
      views.set(host.id, group);
    }
    return views;
  }

  function companionDirection(system, observer) {
    const host = system.stars.includes(observer) ? observer : orbitalReference(system, observer);
    const companions = system.stars.filter((star) => star !== host && star.kind === 'star');
    if (!companions.length) return null;
    // A direção do centro de massa continua entre os membros de um par distante.
    const delta = [0, 1, 2].map((k) =>
      companions.reduce(
        (sum, star) => sum + star.mass * (star.position[k] - observer.position[k]),
        0,
      ),
    );
    const nearest = companions.reduce((a, b) =>
      separation(a, observer) < separation(b, observer) ? a : b,
    );
    const reference = nearest.position.map((v, k) => v - observer.position[k]);
    const length = Math.hypot(...delta);
    // Companheiras em direções opostas não cabem no mesmo campo visual.
    return delta.reduce((sum, v, k) => sum + v * reference[k], 0) >
      0.95 * length * Math.hypot(...reference)
      ? delta
      : reference;
  }

  // A câmera olha na direção oposta ao eixo que aponta para o observador.
  // Deixar o par fora do disco do alvo, sem prender o céu à câmera.
  function companionView(direction, horizontal = 0.17, vertical = 0.2) {
    const [x, y, z] = direction;
    return getPlanetRenderer().rotateView(
      {
        yaw: Math.atan2(-x, -y),
        pitch: Math.atan2(-z, Math.hypot(x, y)),
        roll: 0,
      },
      horizontal,
      vertical,
    );
  }

  // Somente pares pouco resolvidos na escala externa recebem ampliação.
  // Usar os apoastros mantém o fator estável durante a órbita.
  function pairMagnification(system) {
    if (!system || system.orbits.length < 2) return 1;
    const inner = system.inner.apoapsisAu;
    const outer = system.orbits[1].apoapsisAu;
    // Em trios com planetas em C, separar os alvos de A e B também quando
    // a órbita externa tem apenas uma ordem de grandeza a mais que a interna.
    if (!inner || !outer || outer / inner < (system.tertiaryHost ? 10 : 30)) return 1;
    return Math.min(280, (0.85 * outer) / inner);
  }

  function expandedPair(system) {
    const factor = pairMagnification(system);
    if (factor === 1) return null;
    const center = system.inner.center.position;
    return (point) => point.map((value, k) => center[k] + (value - center[k]) * factor);
  }

  // Condições iniciais em coordenadas de Jacobi. A integração usa a gravidade mútua.
  // O período observado fixa o semieixo sem arredondá-lo a milhares de UA.
  function centauriOrbit(system, inner, hostMass = 0) {
    const { A, B, C } = system.components;
    const elements = inner ? system.inner_ab : system.outer_ab_c;
    const primaryMass = inner ? hostMass || A.mass_solar : A.mass_solar + B.mass_solar;
    const companionMass = inner ? B.mass_solar : C.mass_solar;
    const totalMass = primaryMass + companionMass;
    const periodYears = elements.period_years;
    const meanMotion = (2 * Math.PI) / (periodYears * DAYS_PER_JULIAN_YEAR);
    const axisAu = Math.cbrt((G * totalMass) / meanMotion ** 2);
    const eccentricity = elements.eccentricity;
    const minorAu = axisAu * Math.sqrt(1 - eccentricity ** 2);
    const fraction = companionMass / totalMass;
    const initialCycles = (system.epoch_year - elements.periastron_year) / periodYears;

    function stateAt(elapsedYears) {
      const mean = 2 * Math.PI * ((initialCycles + elapsedYears / periodYears) % 1);
      // Para órbitas muito excêntricas, iniciar longe da derivada quase nula no periastro.
      let anomaly = eccentricity < 0.8 ? mean : Math.sign(mean) * Math.PI;
      for (let i = 0; i < 40; i++) {
        const delta =
          (anomaly - eccentricity * Math.sin(anomaly) - mean) /
          (1 - eccentricity * Math.cos(anomaly));
        anomaly -= delta;
        if (Math.abs(delta) < 1e-13) break;
      }
      const cos = Math.cos(anomaly);
      const sin = Math.sin(anomaly);
      const rate = meanMotion / (1 - eccentricity * cos);
      const x = axisAu * (cos - eccentricity);
      const y = minorAu * sin;
      function body(factor) {
        return {
          position: [factor * x, factor * y, 0],
          velocity: [-factor * axisAu * sin * rate, factor * minorAu * cos * rate, 0],
        };
      }
      return {
        primary: body(-fraction),
        companion: body(1 - fraction),
        distanceAu: Math.hypot(x, y),
      };
    }
    return { axisAu, minorAu, eccentricity, fraction, periodYears, stateAt };
  }

  function orient([x, y], elements) {
    const argument = degreesToRadians(elements.argument_deg);
    const node = degreesToRadians(elements.node_deg);
    const inclination = degreesToRadians(elements.inclination_deg);
    const along = x * Math.cos(argument) - y * Math.sin(argument);
    const across = x * Math.sin(argument) + y * Math.cos(argument);
    return [
      along * Math.cos(node) - across * Math.sin(node) * Math.cos(inclination),
      along * Math.sin(node) + across * Math.cos(node) * Math.cos(inclination),
      across * Math.sin(inclination),
    ];
  }

  function centauriBodies(system, localBodies, catalog, year) {
    return multipleBodies(system, year, localBodies, catalog);
  }

  // Um registro do mapa pode representar o grupo inteiro. Alfa Centauri conserva
  // as três entradas históricas e o cenário planetário no baricentro de C.
  function multipleBodies(system, year, localBodies = undefined, catalog = undefined) {
    const elapsed = year - system.epoch_year;
    // Em um par com planetas, a órbita de B é relativa ao baricentro de A e seus planetas.
    const localMass =
      system.planet_host === 'A' ? localBodies.reduce((sum, body) => sum + body.mass, 0) : 0;
    const inner = centauriOrbit(system, true, localMass).stateAt(elapsed);

    function member(component, orbit, id) {
      const entry = component.name ? component : catalog.find((star) => star.id === component.id);
      return {
        id,
        name: entry.name,
        kind: 'star',
        mass: component.mass_solar,
        radius: component.radius_solar * SOLAR_RADIUS_KM,
        luminosity_solar: component.luminosity_solar,
        color: entry.color,
        ...(id === 'sun' ? {} : { binary_companion: true }),
        position: orient(orbit.position, system.inner_ab),
        velocity: orient(orbit.velocity, system.inner_ab),
      };
    }
    const pair = [
      member(system.components.A, inner.primary, 'sun'),
      member(system.components.B, inner.companion, 'stellar-companion-1'),
    ];
    if (system.planet_host === 'A') {
      // O plano planetário é ilustrativo e coplanar com o par. Rotacionar também
      // a velocidade preserva o semieixo e a excentricidade do catálogo.
      const [primary, companion] = pair;
      const neighborhood = localBodies.map((body) => {
        const member = body.id === 'sun' ? primary : { ...body };
        for (const key of ['position', 'velocity']) {
          const origin = inner.primary[key];
          member[key] = orient(
            body[key].map((value, k) => value + origin[k]),
            system.inner_ab,
          );
        }
        return member;
      });
      return [...neighborhood, companion];
    }
    if (!system.components.C) return pair;
    const outer = centauriOrbit(system, false).stateAt(elapsed);
    const [host, ...planets] = localBodies ?? [
      member(system.components.C, { position: [0, 0], velocity: [0, 0] }, 'stellar-companion-2'),
    ];
    const tertiary = {
      ...host,
      ...(system.planet_host === 'C' && { color: system.components.C.color }),
      id: 'stellar-companion-2',
      binary_companion: true,
    };
    const neighborhood = [tertiary, ...planets];
    const bodies = [...pair, ...neighborhood];
    const total = bodies.reduce((sum, body) => sum + body.mass, 0);
    for (const key of ['position', 'velocity']) {
      const offset = orient(
        outer.companion[key].map((value, k) => value - outer.primary[key][k]),
        system.outer_ab_c,
      );
      for (const body of neighborhood) body[key] = body[key].map((value, k) => value + offset[k]);
      const center = offset.map(
        (_, k) => bodies.reduce((sum, body) => sum + body.mass * body[key][k], 0) / total,
      );
      for (const body of bodies) body[key] = body[key].map((value, k) => value - center[k]);
    }
    return bodies;
  }

  // A chave histórica de Próxima também identifica o destino do trio. Os
  // arquivos e visitas anteriores são carregados como estavam, sem reinicializar corpos.
  function createDestination(exoplanets, id, epoch, catalog) {
    const scenario = exoplanets.create(id, epoch);
    const system = getStarCatalog().alpha_centauri;
    if (id === system.components.C.id) {
      const year =
        2000 +
        (Date.parse(epoch) - Date.UTC(2000, 0, 1, 12)) /
          (MILLISECONDS_PER_DAY * DAYS_PER_JULIAN_YEAR);
      scenario.bodies = centauriBodies(system, scenario.bodies, catalog, year);
    }
    return scenario;
  }

  function isCentauri(snapshot) {
    return (
      !!snapshot?.system_id &&
      snapshot.system_id === getStarCatalog().alpha_centauri.components.C.id &&
      snapshot.bodies.some((body) => body.id === 'sun') &&
      snapshot.bodies.some((body) => body.id === 'stellar-companion-1' && body.binary_companion) &&
      snapshot.bodies.some(
        (body) =>
          body.id === 'stellar-companion-2' &&
          body.binary_companion &&
          body.name === 'Proxima Centauri',
      )
    );
  }

  function stellarViewSystem(snapshot) {
    const system = stellarSystem(snapshot.bodies);
    if (system?.stars.length !== 3) return system;
    if (!isCentauri(snapshot) && getExoplanets()?.get(snapshot.system_id)?.planet_host !== 'C')
      return system;
    const local = planetaryViews(system, snapshot.bodies).get(system.stars[2].id);
    return local ? { ...tripleOrbitView(system, local.planets), tertiaryHost: local.host } : system;
  }

  function systemNavigationSpeed(session) {
    return stellarMembers(session.snapshot?.bodies ?? []) ? 400 : 35;
  }

  // Margem de jogo para corpos comuns. A densidade relativa à Terra varia
  // com massa / raio³. Só deslocamos a outra barra ao sair dessa faixa.
  function adjustBodySize(key, value, start, limits) {
    const clamp = (number, low, high) => Math.max(low, Math.min(high, number));
    const margin = 16;
    if (key === 'radius') {
      if (start.mass === 0) return { mass: 0 };
      const volume = (value / EARTH_RADIUS_KM) ** 3;
      return {
        mass: clamp(
          clamp(start.mass, volume / margin, volume * margin),
          limits.minMass,
          limits.maxMass,
        ),
      };
    }
    if (value === 0) return { radius: start.radius };
    const radius = EARTH_RADIUS_KM * Math.cbrt(value);
    const factor = Math.cbrt(margin);
    return {
      radius: clamp(clamp(start.radius, radius / factor, radius * factor), 0.001, limits.maxRadius),
    };
  }

  function adjustComposition(key, value, start) {
    const [first, second] = Object.keys(start).filter((name) => name !== key);
    const total = start[first] + start[second];
    const remaining = 100 - value;
    const share = total > 0 ? start[first] / total : 0.5;
    const portion = Number((remaining * share).toFixed(6));
    return { [first]: portion, [second]: Number((remaining - portion).toFixed(6)) };
  }

  const minimumSpeed = 0.1;
  const speedRatio = maxPlaybackDaysPerSecond / minimumSpeed;

  function speedFromPercent(percent) {
    return minimumSpeed * speedRatio ** (percent / 100);
  }

  function speedPercent(daysPerSecond) {
    return (100 * Math.log(daysPerSecond / minimumSpeed)) / Math.log(speedRatio);
  }

  // Os demais limites vêm dos próprios campos, inclusive ao trocar unidades.
  const limits = {
    'stellar-period': [0.001, 1e8],
    'binary-mass': [0.001, 600],
    'binary-radius': [1e-6, 1e9 / SOLAR_RADIUS_KM],
    'binary-temperature': [1, 1e7],
    'binary-separation': [0.0001, 1000],
    'binary-phase': [-360, 360],
    'shot-speed': [1, 10000],
    'shot-direction': [-360, 360],
    'shot-mass': [1e-15, 4000],
    'shot-radius': [0.001, 200000],
  };

  const binaryCurves = new WeakMap();

  function numericBounds(field, key) {
    const curve = binaryCurves.get(field);
    if (curve) {
      const dimension = key.slice('binary-'.length);
      return [10 ** curve.min(dimension), 10 ** curve.max(dimension)];
    }
    if (key === 'lab-sphere-layer') {
      const kgPerMeter = Number(field.dataset.kgPerMeter) || 1;
      return [1 / kgPerMeter, 1e30 / kgPerMeter];
    }
    if (limits[key]) return limits[key];
    if (field.min !== '') return [+field.min, +field.max];
    const moonPosition = ['x', 'y', 'z'].includes(key) && field.form.elements.kind.value === 'moon';
    const extent = moonPosition ? 10000 * KM_PER_AU : 10000;
    return [-extent, extent];
  }

  function numericScale(field) {
    const key = field.id || field.name;
    const [min, max] = numericBounds(field, key);
    const step = field.step === 'any' ? 0 : Number(field.step || 1);
    // Escala simétrica nas coordenadas e velocidades, com zero no centro.
    const signed = min <= -1e4;
    const log = min > 0 && max / min >= 500;
    const offset =
      key === 'mass' ? 1e-15 : key === 'lab-internal-flux' || key === 'lab-optical-depth' ? 0.01 : 0;
    const encode = signed
      ? Math.asinh
      : log || offset
        ? (value) => Math.log10(value + offset)
        : (value) => value;
    const decode = signed
      ? Math.sinh
      : log || offset
        ? (value) => 10 ** value - offset
        : (value) => value;
    const low = encode(min);
    const high = encode(max);
    return {
      position: (value) => (encode(Math.max(min, value)) - low) / (high - low),
      value(position) {
        if (position <= 0) return min;
        if (position >= 1) return max;
        const raw = decode(low + position * (high - low));
        const rounded = step ? min + Math.round((raw - min) / step) * step : raw;
        return Math.max(min, Math.min(max, Number(rounded.toPrecision(step ? 12 : 5))));
      },
    };
  }

  function setCompanionCurve(field, curve) {
    for (const key of ['mass', 'radius', 'temperature']) binaryCurves.set(field(key), curve);
  }

  function linkedGroup(field, $) {
    const key = field.id || field.name;
    if (key.endsWith('-fraction')) {
      return {
        fields: ['water', 'rock', 'metal'].map((name) => $('lab-' + name + '-fraction')),
        property: (input) => input.id,
        adjust: adjustComposition,
      };
    }
    const prefix = key.startsWith('binary-') ? 'binary-' : key.startsWith('shot-') ? 'shot-' : '';
    const property = (input) => (prefix ? input.id.slice(prefix.length) : input.name);
    if (prefix === 'binary-') {
      const curve = binaryCurves.get($('binary-mass'));
      if (!curve || !['mass', 'radius', 'temperature'].includes(property(field))) return;
      return {
        fields: ['mass', 'radius', 'temperature'].map((name) => $(prefix + name)),
        property,
        adjust: curve.adjust,
      };
    }
    if (!['mass', 'radius'].includes(property(field))) return;
    if (!prefix && compactKinds.includes(field.form.elements.kind.value)) return;
    const fields = ['mass', 'radius'].map((name) =>
      prefix ? $(prefix + name) : field.form.elements[name],
    );
    const bounds = prefix
      ? { minMass: 1e-15, maxMass: 4000, maxRadius: 200000 }
      : { minMass: 0, maxMass: +fields[0].max, maxRadius: +fields[1].max };
    return {
      fields,
      property,
      adjust: (name, value, start) => adjustBodySize(name, value, start, bounds),
    };
  }

  function beginAdjustment(field, $) {
    const group = linkedGroup(field, $);
    if (!group) return () => {};
    const { fields, property, adjust } = group;
    const start = Object.fromEntries(fields.map((input) => [property(input), input.valueAsNumber]));
    if (Object.values(start).some((value) => !Number.isFinite(value) || value < 0)) return () => {};
    return (value) => {
      const changes = adjust(property(field), value, start);
      for (const input of fields) {
        const next = changes[property(input)];
        if (input !== field && Number.isFinite(next)) input.value = Number(next.toPrecision(10));
      }
    };
  }

  function installNumericControls($) {
    const controls = [];
    for (const field of /** @type {NodeListOf<HTMLInputElement>} */ (
      document.querySelectorAll('input[type="number"]')
    )) {
      if (field.id && $(field.id + '-range')) continue;
      const label = field.closest('label');
      const container = document.createElement('div');
      container.className = 'numeric-control';
      const slider = document.createElement('input');
      slider.type = 'range';
      slider.id = (field.id || 'create-' + field.name) + '-range';
      slider.min = '0';
      slider.max = '1';
      slider.step = 'any';
      label.before(container);
      container.append(label, slider);
      let previous;
      function sync() {
        const state = [
          field.value,
          field.disabled,
          field.min,
          field.max,
          field.dataset.kgPerMeter,
          field.form?.elements['kind']?.value,
          binaryCurves.get(field),
        ];
        if (previous && state.every((value, index) => value === previous[index])) return;
        previous = state;
        slider.disabled = field.disabled;
        slider.setAttribute('aria-label', label.textContent.trim().replace(/\s+/g, ' '));
        slider.value = String(
          Number.isFinite(field.valueAsNumber)
            ? numericScale(field).position(field.valueAsNumber)
            : 0,
        );
        slider.setAttribute('aria-valuetext', field.value || 'Sem valor');
      }
      controls.push(sync);
      const observer = new MutationObserver(sync);
      observer.observe(field, {
        attributes: true,
        attributeFilter: ['min', 'max', 'disabled', 'data-kg-per-meter'],
      });
      let adjust;
      slider.onpointerdown = () => {
        adjust = null;
      };
      slider.oninput = (event) => {
        event.stopPropagation();
        // A prévia recebe um único evento com todos os campos já coerentes.
        adjust ??= beginAdjustment(field, $);
        const value = numericScale(field).value(slider.valueAsNumber);
        adjust(value);
        field.value = String(value);
        field.dispatchEvent(new Event('input', { bubbles: true }));
      };
      slider.onchange = (event) => {
        event.stopPropagation();
        adjust = null;
        field.dispatchEvent(new Event('change', { bubbles: true }));
      };
    }
    if (!controls.length) return;
    // Seleções, atalhos e abertura de painéis também escrevem em .value.
    const syncAll = () => controls.forEach((sync) => sync());
    for (const name of ['input', 'change', 'click', 'pointerup'])
      document.addEventListener(name, syncAll);
    for (const name of ['toggle', 'reset'])
      document.addEventListener(name, () => requestAnimationFrame(syncAll), true);
    syncAll();
  }

  /** @import {CelestialBody} from '../../types/simulation' */

  /** O catálogo não traz a massa do núcleo. Identificar estrelas expandidas
   * pelo raio relativo à sequência principal e guardar a massa no início
   * da remoção do envelope para que o limite não recue a cada passo.
   * @param {CelestialBody} donor */
  function donorStructure(donor) {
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
  function overflowPerDay(donor, filling) {
    if (filling <= 1 || donorStructure(donor).exposed) return 0;
    const thermalDays =
      (GRAVITATIONAL_CONSTANT_SI * (donor.mass * SOLAR_MASS_KG) ** 2) /
      (donor.radius * 1000 * luminositySolar(donor) * SOLAR_LUMINOSITY_W * SECONDS_PER_DAY);
    return (donor.mass / thermalDays) * Math.min(1, (filling - 1) ** 2);
  }

  // Classes térmicas aproximadas para estrelas sem espectro medido.
  // O raio separa as gigantes das anãs de temperatura semelhante.
  /** @param {CelestialBody} body */
  function stellarClass(body) {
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

  function donorDescription(donor) {
    const { type, exposed } = donorStructure(donor);
    const [consequence, fate] = tracks[type];
    return { label: stellarClass(donor), consequence, fate, exposed };
  }

  // Preservar o espectro medido enquanto os parâmetros da estrela não mudarem.
  function currentStarLabel(body, snapshot, preview = false) {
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

  // Interpolação logarítmica entre dois tipos vizinhos, reversível em cada grandeza.
  function interpolate(points, input, value, output) {
    const upper = points.findIndex((point) => point[input] >= value);
    if (upper < 0) return points.at(-1)[output];
    if (upper === 0) return points[0][output];
    const before = points[upper - 1];
    const after = points[upper];
    const fraction = Math.log(value / before[input]) / Math.log(after[input] / before[input]);
    return before[output] * (after[output] / before[output]) ** fraction;
  }

  function stellarAdjustments(reference, sequence) {
    // Inclua a estrela atual sem saltos e descarte vizinhas que inverteriam uma barra.
    // Uma gigante pode ter raio maior que o de toda a sequência principal.
    const points = [reference];
    for (const [mass, radius, temperature] of sequence) {
      const smaller =
        mass < reference.mass && radius < reference.radius && temperature < reference.temperature;
      const larger =
        mass > reference.mass && radius > reference.radius && temperature > reference.temperature;
      if (smaller || larger)
        points.push({
          mass,
          radius,
          temperature,
          luminosity: photosphereLuminosity(radius, temperature),
        });
    }
    if (points.length < 2 || !(reference.luminosity > 0)) return null;
    points.sort((a, b) => a.mass - b.mass);
    // Margens de jogabilidade em torno da curva, sem pretensão de limites físicos.
    const radiusFactor = 1.6;
    const temperatureFactor = 1.25;
    const factors = {
      radius: radiusFactor,
      temperature: temperatureFactor,
      luminosity: radiusFactor ** 2 * temperatureFactor ** 4,
    };
    function clamp(value, min, max) {
      return Math.min(max, Math.max(min, value));
    }
    function adjust(key, value, current) {
      // Desloque a massa só até a borda da faixa compatível com o pedido.
      const mass =
        key === 'mass'
          ? value
          : clamp(
              current.mass,
              interpolate(points, key, value / factors[key], 'mass'),
              interpolate(points, key, value * factors[key], 'mass'),
            );
      const typicalRadius = interpolate(points, 'mass', mass, 'radius');
      const typicalTemperature = interpolate(points, 'mass', mass, 'temperature');
      const minTemperature = typicalTemperature / temperatureFactor;
      const maxTemperature = typicalTemperature * temperatureFactor;
      let minRadius = typicalRadius / radiusFactor;
      let maxRadius = typicalRadius * radiusFactor;
      if (key === 'luminosity') {
        // Mantenha o raio se a temperatura sozinha puder fornecer a luz pedida.
        minRadius = Math.max(minRadius, Math.sqrt(value / photosphereLuminosity(1, maxTemperature)));
        maxRadius = Math.min(maxRadius, Math.sqrt(value / photosphereLuminosity(1, minTemperature)));
      }
      const radius = key === 'radius' ? value : clamp(current.radius, minRadius, maxRadius);
      let temperature = clamp(current.temperature, minTemperature, maxTemperature);
      if (key === 'temperature') temperature = value;
      if (key === 'luminosity')
        temperature =
          typicalTemperature * (value / photosphereLuminosity(radius, typicalTemperature)) ** 0.25;
      return { mass, radius, temperature };
    }
    return {
      min: (key) => Math.log10(points[0][key]),
      max: (key) => Math.log10(points.at(-1)[key]),
      adjust,
    };
  }

  /** @import {CelestialBody} from '../../types/simulation' */

  /** Fração do percurso didático, sem relação com a data orbital.
   * @param {unknown} value */
  function stellarProgress(value) {
    return validateNumber(value, 'Evolução estelar (%)', 0, 100);
  }

  /** @param {number} mass
   * @param {number} progress */
  function agingTrackPoint(mass, progress) {
    // O catálogo não informa a idade. Partimos da estrela atual e reservamos
    // os últimos 30% do controle para explorar em detalhe as fases rápidas.
    const main = Math.min(progress / 70, 1);
    const late = Math.max(0, (progress - 70) / 30);
    const dwarf = mass < 0.35;
    const giant = mass >= 8 ? 'Supergigante vermelha' : 'Gigante vermelha';
    const phase =
      progress < 70
        ? 'Sequência principal'
        : dwarf
          ? late < 2 / 3
            ? 'Aquecimento da anã'
            : 'Anã azul hipotética'
          : late < 2 / 3
            ? 'Expansão'
            : giant;
    // Multiplicadores ilustrativos contínuos. As anãs de baixa massa
    // aquecem sem passar pela expansão de uma gigante solar.
    const radius = 1.2 ** main * (dwarf ? 0.9 : 100) ** late;
    const temperature = 1.04 ** main * (dwarf ? 2 : 0.6) ** late;
    const millionYears = Math.max(3, 5000 * mass ** -2.5) * (main + 0.1 * late);
    return { phase, radius, temperature, millionYears };
  }

  /** @param {CelestialBody} star
   * @param {CelestialBody[]} bodies
   * @param {number} previous
   * @param {number} progress */
  function predictAging(star, bodies, previous, progress) {
    if (star.kind !== 'star' || star.brown_dwarf || star.mass < 0.075)
      throw new Error('Escolha uma estrela em fusão para acompanhar a evolução.');
    if (stellarProgress(progress) <= previous) throw new Error('Escolha uma fase posterior.');
    const current = stellarValues(star);
    const from = agingTrackPoint(star.mass, previous);
    const to = agingTrackPoint(star.mass, progress);
    // Usar razões evita reaplicar a expansão já salva ao retomar o percurso.
    return predictExperiment(star, bodies, {
      kind: 'star',
      mode: 'free',
      radius: current.radius * (to.radius / from.radius),
      temperature: current.temperature * (to.temperature / from.temperature),
      period: current.period,
    });
  }

  /** @param {number} initialMass
   * @param {unknown} percent */
  function massBalance(initialMass, percent) {
    const intensity = validateNumber(percent, 'Intensidade (%)', 1, 99);
    // No modo livre a intensidade é a fração de massa expulsa isotropicamente.
    // A massa inicial já inclui o material incorporado no contato.
    const remaining = initialMass * ((100 - intensity) / 100);
    if (remaining < 0.001) throw new Error('Reduza a intensidade para preservar ao menos 0,001 M☉.');
    return { initialMass, intensity, ejected: initialMass - remaining, remaining };
  }

  /** @param {import('../../types/simulation').CelestialBody} star
   * @param {import('../../types/commands').CommandData['supernova']} input
   * @param {number} [incorporated] */
  function predictSupernova(star, input, incorporated = 0) {
    if (star.kind !== 'star' || !compactKinds.includes(input.kind))
      throw new Error('A supernova exige uma estrela e um remanescente compacto.');
    const report = massBalance(star.mass + incorporated, input.intensity);
    const { result } = predictExperiment(star, [], {
      mode: 'free',
      kind: input.kind,
      mass: report.remaining,
    });
    return { report, result };
  }

  // Approximate stellar bloom in screen space. Draw before the disk to preserve
  // sunspots and use screen blending so the light cannot darken other surfaces.
  function drawStellarOptics(context, color, rgba, x, y, radius, viewport) {
    const [width, height] = viewport;
    if (radius <= 0) return;
    const coverage = radius / Math.min(width, height);
    const detail = Math.min(1, coverage * 6);
    const exposure = 1 / (1 + 4 * coverage * coverage);
    const reach = radius * (7 - 4.7 * detail);
    context.save();
    context.globalCompositeOperation = 'screen';
    const halo = context.createRadialGradient(x, y, radius * 0.96, x, y, reach);
    halo.addColorStop(0, rgba(color, 0.31 + detail * 0.29));
    halo.addColorStop(0.09, rgba(color, 0.15 + detail * 0.09));
    halo.addColorStop(0.32, rgba(color, 0.06 + detail * 0.026));
    halo.addColorStop(1, rgba(color, 0));
    context.fillStyle = halo;
    context.fillRect(x - reach, y - reach, reach * 2, reach * 2);

    // Lens reflections lie along the line through the optical centre. Suppress
    // them for map markers, centred stars and sources outside the viewport.
    const dx = width / 2 - x;
    const dy = height / 2 - y;
    const edge = Math.min(x, width - x, y, height - y);
    const offset = Math.min(1, Math.hypot(dx, dy) / (width * 0.22));
    const strength = exposure * detail * offset * Math.min(1, edge / radius);
    if (strength > 0.01) {
      for (const [distance, scale] of [
        [1.54, 0.17],
        [1.88, 0.048],
        [2.42, 0.32],
      ]) {
        const cx = x + dx * distance;
        const cy = y + dy * distance;
        const size = radius * scale;
        const ghost = context.createRadialGradient(cx, cy, 0, cx, cy, size);
        ghost.addColorStop(0, rgba(color, strength * 0.024));
        ghost.addColorStop(0.84, rgba(color, strength * 0.06));
        ghost.addColorStop(1, rgba(color, 0));
        context.fillStyle = ghost;
        context.fillRect(cx - size, cy - size, size * 2, size * 2);
      }
    }
    context.restore();
  }

  function drawStellarFrame(
    ctx,
    star,
    rgba,
    x,
    y,
    radius,
    viewport,
    drawSurface,
    activity,
    seconds,
  ) {
    const spin = Math.min(
      1,
      breakupDays(star.radius, star.mass) / (star.rotation_period_days ?? 25.05),
    );
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 1 - 0.23 * spin ** 2);
    ctx.translate(-x, -y);
    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.max(0.08, (star.luminosity_solar ?? 1) ** 0.35));
    drawStellarOptics(ctx, star.color, rgba, x, y, radius, viewport);
    ctx.restore();
    if (!drawSurface()) {
      ctx.fillStyle = star.color;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.translate(x, y);
    ctx.scale(radius, radius);
    ctx.globalCompositeOperation = 'screen';
    const light = Math.log10(star.luminosity_solar ?? 1);
    if (light > 0 || spin > 0.05) {
      ctx.fillStyle = rgba(star.color, Math.min(0.55, Math.max(0, light * 0.13) + spin * 0.24));
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
    }
    if (activity || spin > 0.15) drawPlasma(ctx, star.color, rgba, activity, seconds, spin);
    ctx.restore();
  }

  // O plasma é ilustrativo. A animação nunca altera o relógio orbital.
  function drawPlasma(ctx, color, rgba, activity, seconds, spin) {
    ctx.rotate(-0.55);
    const phase = seconds * 1.6;
    const arcs = Math.floor(spin * 12) + (activity === 'arc' ? 1 : 0);
    for (let i = 0; i < arcs; i++) {
      const height =
        (i === 0 && activity === 'arc' ? 0.91 : 0.24 * spin) * (1 + 0.13 * Math.sin(phase + i));
      ctx.save();
      ctx.rotate(i * 2.4);
      for (let strand = 0; strand < 12; strand++) {
        ctx.lineWidth = 0.011;
        ctx.strokeStyle = strand === 5 ? '#fff7de' : rgba(color, 0.32);
        ctx.beginPath();
        ctx.moveTo(0.88, -0.25);
        ctx.bezierCurveTo(
          1 + height,
          -0.65 + strand * 0.03,
          1 + height * 0.8,
          0.63 - strand * 0.02,
          0.9,
          0.22,
        );
        ctx.stroke();
      }
      ctx.restore();
    }
    if (activity === 'flare' || activity === 'cme') {
      const size = 0.58 + 0.15 * Math.sin(phase * 2);
      const glow = ctx.createRadialGradient(0.91, 0, 0, 0.91, 0, size);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(0.22, '#fff1ac');
      glow.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0.91 - size, -size, 2 * size, 2 * size);
      for (let i = 0; i < 110; i++) {
        const u = (i * 0.618 + seconds * 0.29) % 1;
        const angle = Math.sin(i * 37) * 0.52;
        const length = activity === 'cme' ? 1.32 : 0.52;
        ctx.strokeStyle = rgba(color, (1 - u) * 0.85);
        ctx.lineWidth = 0.006 + (i % 5) * 0.002;
        ctx.beginPath();
        for (const t of [u, u + 0.12])
          ctx.lineTo(0.91 + length * t * Math.cos(angle), t * Math.sin(angle) * 1.25);
        ctx.stroke();
      }
    }
  }

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ease = (x) => {
    x = clamp(x, 0, 1);
    return x * x * (3 - 2 * x);
  };

  // Trajetória instantânea de uma parcela no referencial do receptor.
  // Unidades locais: separação, velocidade circular e tempo dinâmico.
  // A trilha externa é apenas uma indicação da dispersão, sem massa extra.
  function streamOrbit({ donor, hole }, outer = false) {
    const offset = donor.position.map((x, k) => x - hole.position[k]);
    const distance = Math.hypot(...offset);
    if (!(distance > 0 && hole.mass > 0)) return [];
    const radial = offset.map((x) => x / distance);
    const circular = Math.sqrt((G * hole.mass) / distance);
    const velocity = donor.velocity.map((v, k) => (v - hole.velocity[k]) / circular);
    const radialSpeed = dot(velocity, radial);
    const lateral = velocity.map((v, k) => v - radialSpeed * radial[k]);
    const speed = Math.hypot(...lateral);
    const tangent = lateral.map((v) => (speed > 1e-9 ? v / speed : 0));
    const surface = Math.min(0.8, donor.radius / KM_PER_AU / distance);
    const start = 1 + (outer ? surface : -surface);
    const horizon = hole.radius / KM_PER_AU / distance;
    const path = [];
    function append(x, y) {
      path.push({
        position: hole.position.map((v, k) => v + distance * (x * radial[k] + y * tangent[k])),
        radius: Math.hypot(x, y),
      });
    }
    let x = start,
      y = 0;
    // A cauda distante marca o rastro atrás da doadora. Reconstruímos
    // esse trecho para trás no tempo a partir da superfície externa.
    let vx = outer ? -radialSpeed : radialSpeed,
      vy = outer ? -speed : speed;
    const bound = vx * vx + vy * vy < 2 / start;
    append(x, y);
    // Verlet com passo local limitado. Encerrar no primeiro periastro,
    // no horizonte ou na saída de cena de uma parcela em escape.
    // Suprimir a oscilação do sinal radial por arredondamento em órbitas circulares.
    const nearlyCircular = Math.hypot(radialSpeed, start * speed ** 2 - 1) < 0.01;
    let approaching = radialSpeed <= 0;
    for (let i = 0; i < (outer ? 32 : 144); i++) {
      const r = Math.hypot(x, y);
      if (r <= Math.max(horizon, 0.0001) || r > 2.5) break;
      const step = 0.05 * Math.min(r ** 1.5, r / Math.hypot(vx, vy));
      vx -= (0.5 * step * x) / r ** 3;
      vy -= (0.5 * step * y) / r ** 3;
      x += step * vx;
      y += step * vy;
      const next = Math.hypot(x, y);
      if (next <= horizon) break;
      append(x, y);
      vx -= (0.5 * step * x) / next ** 3;
      vy -= (0.5 * step * y) / next ** 3;
      if (next < r) approaching = true;
      // O periastro não tem direção definida no limite circular. Usar
      // meia volta para a transição evita saltos por ruído do integrador.
      if (outer || !bound || (nearlyCircular ? i < 62 : !approaching || next < r)) continue;
      // Dissipação ilustrativa após a primeira passagem. A escala do
      // anel segue o momento angular específico (r_c = h²/GM).
      const ring = (start * speed) ** 2;
      if (ring <= 3 * horizon || speed < 1e-9) break;
      const angle = Math.atan2(y, x);
      for (let j = 1; j <= 180; j++) {
        const turn = j * 0.1;
        const radius =
          (ring + (next - ring) * Math.exp(-turn)) * Math.exp(-0.23 * Math.max(0, turn - 4));
        if (radius <= horizon) break;
        append(radius * Math.cos(angle + turn), radius * Math.sin(angle + turn));
      }
      break;
    }
    return path;
  }

  function drawFilament(ctx, path, project, phase, width, intensity, outer, wind = false) {
    const points = path.map((sample) => project(sample.position));
    const count = points.length - 1;
    if (count < 1) return;
    // Um véu amplo e fios mais finos compartilham a mesma órbita. A cor
    // acompanha a aproximação ao centro, inclusive nas passagens de escape.
    for (let i = 1; !wind && i <= count; i++) {
      const a = points[i - 1],
        b = points[i];
      if (!a || !b) continue;
      const fraction = i / count;
      const heat = Math.max(0, 1 - path[i].radius);
      const color =
        heat > 0.82 ? '#d6f5ff' : heat > 0.52 ? '#fff0bf' : heat > 0.18 ? '#ffac54' : '#ef6035';
      const fade = Math.min(1, (1 - fraction) * 8) * (outer ? 0.45 * (1 - fraction) : 1);
      const power = intensity * fade;
      const thickness = width * (0.4 + 0.6 * path[i].radius);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = color;
      ctx.globalAlpha = power * 0.08;
      ctx.lineWidth = thickness * 3;
      ctx.stroke();
      ctx.globalAlpha = power * 0.34;
      ctx.lineWidth = Math.max(0.65, thickness * 0.42);
      ctx.stroke();
    }
    for (let i = 0; i < (wind ? 85 : outer ? 65 : 330); i++) {
      const t = ((i * 0.61803398875 + phase) % 1) * count;
      const index = Math.floor(t);
      const a = points[index],
        b = points[index + 1];
      if (!a || !b) continue;
      const u = t - index;
      const r = path[index].radius;
      const spread = width * (0.25 + 0.6 * r) * Math.sin(i * 41);
      const x = a.x + (b.x - a.x) * u + spread * Math.cos(i * 7);
      const y = a.y + (b.y - a.y) * u + spread * Math.sin(i * 7);
      ctx.globalAlpha = intensity * (outer ? 0.38 : 0.72) * Math.min(1, (1 - t / count) * 6);
      ctx.fillStyle = r < 0.42 ? '#fffbea' : '#ffb475';
      ctx.beginPath();
      ctx.arc(x, y, 0.48 + 0.64 * Math.cos(i) ** 2, 0, 2 * Math.PI);
      ctx.fill();
    }
  }

  function drawFeeding(ctx, items, flows, time, project) {
    if (!flows.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const flow of flows) {
      const { donor, hole, overflow, filling } = flow;
      const source = items.find(
        (item) => item.body === donor || (donor.id && item.body.id === donor.id),
      );
      const target = items.find(
        (item) => item.body === hole || (hole.id && item.body.id === hole.id),
      );
      if (!target && !source) continue;
      // Mesmo em conjunção ou com a doadora fora do quadro, o arco
      // projetado pode atravessar boa parte da tela.
      const origin = target?.projection ?? project(hole.position);
      const from = source?.projection ?? project(donor.position);
      const distance = Math.hypot(...donor.position.map((x, k) => x - hole.position[k]));
      const period = 2 * Math.PI * Math.sqrt(distance ** 3 / (G * hole.mass));
      const phase = (time / period) % 1;
      const separation = from && origin ? Math.hypot(from.x - origin.x, from.y - origin.y) : 0;
      const span = Math.max(separation, distance * (origin?.scale ?? from?.scale ?? 0));
      if (span < 3) continue;
      const width = Math.max(1.4, Math.min(8, span * 0.024, (source?.radius ?? 12) * 0.45));
      const age = flow.age ?? 0;
      const intensity = Math.min(1, 0.32 + 3 * (filling - 1)) * (1 - age) ** 2;
      const path = streamOrbit(flow);
      if (!overflow) {
        // O vento capturado continua difuso e segue a mesma órbita do gás.
        drawFilament(
          ctx,
          path,
          project,
          phase,
          width * 3,
          Math.min(0.45, filling * 0.68),
          false,
          true,
        );
        continue;
      }
      if (filling > 1.1)
        drawFilament(
          ctx,
          streamOrbit(flow, true),
          project,
          phase,
          width,
          Math.min(1, 5 * (filling - 1.1)) * (1 - age) ** 4,
          true,
        );
      drawFilament(
        ctx,
        age ? path.slice(Math.floor(age * path.length)) : path,
        project,
        phase,
        width,
        intensity,
        false,
      );
    }
    ctx.restore();
  }

  /** @import {CelestialBody} from '../../types/simulation' */

  const windSpeed = kmPerSecondToAuPerDay(400);
  const solarWindPerDay = 1e-14 / DAYS_PER_JULIAN_YEAR;

  /** Aproximação instantânea de Eggleton, com q = massa da doadora / massa do receptor.
   * O contato e a ruptura completa continuam a cargo do motor de colisões.
   * @param {CelestialBody} donor
   * @param {CelestialBody} hole */
  function rocheContact(donor, hole) {
    const distanceAu = Math.hypot(...donor.position.map((x, k) => x - hole.position[k]));
    const { thresholdKm } = encounterLimits(hole, donor);
    if (distanceAu * KM_PER_AU <= thresholdKm) return null;
    const root = Math.cbrt(donor.mass / hole.mass);
    const rocheFraction = (0.49 * root ** 2) / (0.6 * root ** 2 + Math.log1p(root));
    const onsetAu = donor.radius / KM_PER_AU / rocheFraction;
    const filling = onsetAu / distanceAu;
    return { donor, hole, onsetAu, filling, distanceAu };
  }

  /** @param {CelestialBody} donor
   * @param {CelestialBody} hole */
  function feedingRate(donor, hole) {
    const contact = rocheContact(donor, hole);
    if (!contact) return null;
    const { distanceAu, filling, onsetAu } = contact;
    // Vento isotrópico de referência. Só transportamos a fração interceptada,
    // limitada à oferta da doadora mesmo quando o raio de foco é grande.
    const orbitalSpeed = Math.hypot(...donor.velocity.map((v, k) => v - hole.velocity[k]));
    const relativeSpeed = Math.hypot(windSpeed, orbitalSpeed);
    const focusAu = (2 * G * hole.mass) / relativeSpeed ** 2;
    const fraction = Math.min(1, ((focusAu / (2 * distanceAu)) ** 2 * relativeSpeed) / windSpeed);
    const wind = donor.mass * solarWindPerDay * fraction;
    const overflow = overflowPerDay(donor, filling);
    return { donor, hole, onsetAu, filling, rate: wind + overflow, overflow };
  }

  /** Cada estrela alimenta o receptor que captura mais gás, sem contar
   * o mesmo vento várias vezes num grupo com mais de um buraco negro.
   * @param {CelestialBody[]} stars */
  function stellarFeeding(stars) {
    const holes = stars.filter((b) => b.kind === 'black_hole');
    const flows = [];
    for (const donor of stars) {
      if (donor.kind !== 'star' || donor.brown_dwarf || donor.mass <= 0.001) continue;
      let strongest = null;
      for (const hole of holes) {
        const flow = feedingRate(donor, hole);
        if (flow && (!strongest || flow.rate > strongest.rate)) strongest = flow;
      }
      if (strongest) flows.push(strongest);
    }
    return flows;
  }

  /** @param {CelestialBody[]} bodies */
  function planetaryFeeding(bodies) {
    const holes = bodies.filter((b) => b.kind === 'black_hole' && b.mass > 0 && !b.catalog);
    const flows = [];
    for (const donor of bodies) {
      if (
        !['planet', 'moon'].includes(donor.kind) ||
        donor.catalog ||
        donor.debris ||
        !(donor.mass > 0)
      )
        continue;
      let strongest = null;
      for (const hole of holes) {
        if (hole.mass <= donor.mass) continue;
        const contact = rocheContact(donor, hole);
        if (!contact || contact.filling <= 1) continue;
        // Taxa ilustrativa por tempo dinâmico local. Começa em zero no lóbulo.
        const dynamicalDays = Math.sqrt(contact.distanceAu ** 3 / (G * hole.mass));
        const rate = (donor.mass * (contact.filling - 1) ** 2) / dynamicalDays;
        if (!strongest || rate > strongest.rate) strongest = { ...contact, rate, overflow: rate };
      }
      if (strongest) flows.push(strongest);
    }
    return flows;
  }

  // Reconstruir a última corrente a partir do contato salvo. Ela se enrola
  // e apaga em três voltas locais. O disco já recebeu a massa no motor.
  function fadingStream(hole, event, time) {
    const projectile = event.pre_contact?.projectile;
    const target = event.pre_contact?.target;
    if (
      target?.kind !== 'black_hole' ||
      !['planet', 'moon', 'star'].includes(projectile?.kind) ||
      !event.normal ||
      !event.incoming_kms ||
      !(projectile.mass_solar > 0) ||
      event.ejected_mass_solar >= projectile.mass_solar
    )
      return null;
    const distanceAu =
      (projectile.radius_km / KM_PER_AU) * Math.cbrt(target.mass_solar / projectile.mass_solar);
    if (!(distanceAu > (target.radius_km + projectile.radius_km) / KM_PER_AU)) return null;
    const period = 2 * Math.PI * Math.sqrt(distanceAu ** 3 / (G * hole.mass));
    const age = (time - event.time) / (3 * period);
    if (!(age >= 0 && age < 1)) return null;
    const donor = {
      mass: 0, // O material já faz parte da massa do receptor.
      position: event.normal.map((v, k) => hole.position[k] + distanceAu * v),
      velocity: event.incoming_kms.map((v, k) => hole.velocity[k] + kmPerSecondToAuPerDay(v)),
      radius: projectile.radius_km,
    };
    return { hole, donor, overflow: true, filling: 2, age, distanceAu };
  }

  // A prévia hipotética só contém os componentes propostos. Nas vistas
  // ao vivo a escolha do receptor considera o sistema inteiro, antes do corte.
  function sceneFlows(snapshot, stars = null, draft = false) {
    if (draft) return stellarFeeding(stars).map((flow) => ({ ...flow, age: null }));
    const { bodies, time, events, collisions } = snapshot;
    if (!bodies.some((b) => b.kind === 'black_hole')) return [];
    const members = stellarMembers(bodies);
    const flows = members ? stellarFeeding(members) : [];
    if (collisions) flows.push(...planetaryFeeding(bodies));
    const tails = [];
    const visible = flows.filter(
      ({ hole, donor }) =>
        !stars ||
        (stars.some((s) => s.id === hole.id) &&
          (donor.kind !== 'star' || stars.some((s) => s.id === donor.id))),
    );
    for (const hole of stars ?? bodies) {
      if (
        hole.kind !== 'black_hole' ||
        !hole.accretion ||
        visible.some((flow) => flow.hole.id === hole.id && flow.overflow)
      )
        continue;
      const event = events?.findLast(
        (e) =>
          e.survivor === hole.id && e.time <= time && e.pre_contact?.target.kind === 'black_hole',
      );
      const tail = event && fadingStream(hole, event, time);
      if (tail) tails.push(tail);
    }
    return [...visible.map((flow) => ({ ...flow, age: null })), ...tails];
  }

  // A câmera de inspeção do horizonte é milhares de vezes mais próxima
  // que a do par. Enquadrar a corrente sem mexer no zoom salvo da órbita.
  function feedingFrame(flows, camera, navigation, scene) {
    const main = flows.find((f) => f.hole.id === 'sun') ?? flows[0];
    if (!main) return null;
    const center = main.hole.position;
    const bodies = [
      ...new Set(flows.flatMap((flow) => (flow.age == null ? [flow.hole, flow.donor] : [flow.hole]))),
    ];
    const extent = Math.max(
      ...flows.flatMap(({ donor, hole }) =>
        [donor, hole].map((b) => Math.hypot(...b.position.map((v, k) => v - center[k]))),
      ),
    );
    if (!(extent > 0)) return null;
    const scale = Math.min(camera.focal * 0.19, scene.height * 0.21, scene.width * 0.32) / extent;
    const { yaw, pitch, roll } = navigation;
    function project(point) {
      const [x, y, z] = point.map((v, k) => (v - center[k]) * scale);
      const horizontal = x * Math.cos(yaw) - y * Math.sin(yaw);
      const along = x * Math.sin(yaw) + y * Math.cos(yaw);
      const vertical = z * Math.cos(pitch) - along * Math.sin(pitch);
      return {
        x: camera.sx + horizontal * Math.cos(roll) - vertical * Math.sin(roll),
        y: camera.sy - horizontal * Math.sin(roll) - vertical * Math.cos(roll),
        depth: -along * Math.cos(pitch) - z * Math.sin(pitch),
        scale,
      };
    }
    return { bodies, project };
  }

  /** @import {Vector3} from '../../types/simulation' */
  /** @typedef {{position: Vector3, velocity: Vector3, solarDistance?: {a:number,e:number}}} OrbitStep */

  /** @param {Vector3} position
   * @param {Vector3} velocity
   * @param {number} gravitationalParameter */
  function instantaneousOrbit(position, velocity, gravitationalParameter) {
    const distance = Math.hypot(...position);
    const speedSquared = dot(velocity, velocity);
    const angularMomentum = cross(position, velocity);
    const angularMomentumMagnitude = Math.hypot(...angularMomentum);
    if (gravitationalParameter <= 0 || distance < 1e-12 || angularMomentumMagnitude < 1e-14)
      return null;
    const eccentricityVector = mapVector(
      cross(velocity, angularMomentum),
      (component, axis) => component / gravitationalParameter - position[axis] / distance,
    );
    const eccentricity = Math.hypot(...eccentricityVector);
    const inverseSemiMajorAxis = 2 / distance - speedSquared / gravitationalParameter;
    if (Math.abs(inverseSemiMajorAxis) < 1e-12 || Math.abs(eccentricity - 1) < 1e-9) return null;
    // The first axis points to periapsis. Circular orbits use the current radius.
    const periapsisAxis =
      eccentricity > 1e-9
        ? mapVector(eccentricityVector, (component) => component / eccentricity)
        : mapVector(position, (component) => component / distance);
    const normal = mapVector(angularMomentum, (component) => component / angularMomentumMagnitude);
    const transverseAxis = cross(normal, periapsisAxis);

    return {
      position,
      gravitationalParameter,
      inverseSemiMajorAxis,
      eccentricity,
      periapsisAxis,
      transverseAxis,
    };
  }

  const turn$3 = Math.PI * 2;

  // A lente amplia uma população fixa de pontos de fundo, alongando as imagens
  // tangencialmente perto do anel. Não lemos pixels dos planetas ou da interface.
  function lensedSky(ctx, radius, yaw) {
    if (radius < 10) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const count = radius > 36 ? 220 : 84;
    for (let i = 1; i <= count; i++) {
      const source = (i * 0.75487766) % 1;
      const distance = 1.025 + 1.9 * source ** 2;
      const angle = i * 2.39996 + yaw * (1.4 - source);
      const size = (0.48 + (i % 9) * 0.12) / radius;
      const arc = (size * (0.7 + 21 / (1 + 180 * source ** 2))) / distance;
      ctx.strokeStyle = i % 4 ? '#a9d9ff' : '#ffe9c9';
      ctx.globalAlpha = 0.12 + 0.72 * ((i * 0.56984) % 1) ** 3;
      ctx.lineWidth = size;
      ctx.beginPath();
      ctx.arc(0, 0, distance, angle, angle + arc);
      ctx.stroke();
    }
    ctx.restore();
  }

  function silhouette(ctx, radius, heat) {
    const halo = ctx.createRadialGradient(0, 0, 0.98, 0, 0, 2.5);
    halo.addColorStop(0, '#effaff');
    halo.addColorStop(0.023, heat > 0.2 ? '#ffad6292' : '#9ac9fb88');
    halo.addColorStop(0.09, heat > 0.2 ? '#fb71423b' : '#6992e537');
    halo.addColorStop(0.32, heat > 0.2 ? '#ff664616' : '#5a7abe13');
    halo.addColorStop(1, '#5369c000');
    ctx.fillStyle = halo;
    ctx.fillRect(-2.5, -2.5, 5, 5);
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, turn$3);
    ctx.fillStyle = '#010209';
    ctx.fill();
    ctx.strokeStyle = heat > 0.2 ? '#fff1c6' : '#c8e9ff';
    ctx.lineWidth = Math.max(0.011, 1.25 / radius);
    ctx.stroke();
  }

  // A metade distante do disco forma um arco acima da silhueta. A metade
  // próxima cruza a imagem à frente dela. As distâncias aqui são aparentes.
  function drawDisk(ctx, radius, front, phase, heat, pitch) {
    if (heat <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const opening = 0.09 + 0.28 * Math.sin(pitch) ** 2;
    const extent = 1.2 + 2.15 * heat;
    const high = radius >= 28;
    const bands = high ? 16 : 8;
    const light = ctx.createLinearGradient(-extent, 0, extent, 0);
    light.addColorStop(0, '#f65723');
    light.addColorStop(0.25, '#ffc978');
    light.addColorStop(0.38, '#fff1db');
    light.addColorStop(0.55, '#ffae57');
    light.addColorStop(0.78, '#ee5927');
    light.addColorStop(1, '#8e251b');
    ctx.strokeStyle = light;
    ctx.lineCap = 'round';
    function trace(orbit, angle, span, steps, offset) {
      for (let j = 0; j <= steps; j++) {
        const a = angle + (span * j) / steps;
        const sin = Math.sin(a);
        const x = orbit * Math.cos(a);
        const bend = front ? 0.16 : 1.08 + 0.1 * orbit;
        const lens = bend * sin * Math.exp((-x * x) / 1.35) * (1 - opening);
        ctx.lineTo(x, orbit * opening * sin + lens + offset);
      }
    }
    const start = front ? 0 : Math.PI;
    const opacity = ctx.globalAlpha * heat;
    // Preencher faixas adjacentes evita repintar a largura do halo inteiro
    // para cada órbita. Só os filamentos em rotação precisam de traços finos.
    ctx.fillStyle = light;
    const spacing = (extent - 0.76) / bands;
    for (let i = 0; i < bands; i++) {
      const u = i / bands;
      const orbit = 1.18 + i * spacing;
      const intensity = opacity * (1 - u) ** 1.5;
      ctx.globalAlpha = intensity * (0.66 + 0.18 * Math.sin(i * 23 + phase * 0.7));
      ctx.beginPath();
      trace(orbit, start, Math.PI, high ? 56 : 22, 0);
      trace(orbit + spacing * 1.32, start + Math.PI, -Math.PI, high ? 56 : 22, 0);
      ctx.fill();
    }
    if (high) {
      // Cada filamento acompanha uma órbita. Os internos giram mais depressa.
      for (let i = 1; i <= 240; i++) {
        const u = ((i * 0.75487766) % 1) ** 1.4;
        const orbit = 1.22 + u * (extent - 0.55);
        const angle = (i * 2.39996 + (phase * 3.5) / orbit ** 1.5) % turn$3;
        const span = 0.04 + 0.81 * ((i * 0.438447) % 1) ** 2;
        const wrapped = front && angle > Math.PI ? angle - turn$3 : angle;
        const from = Math.max(wrapped, start),
          to = Math.min(wrapped + span, start + Math.PI);
        if (from >= to) continue;
        ctx.strokeStyle = i % 4 ? light : '#fffad9';
        ctx.lineWidth = (0.007 + 0.016 * ((i * 0.56984) % 1)) * (1 + u);
        ctx.globalAlpha = opacity * (0.25 + 0.66 * (1 - u) ** 2);
        ctx.beginPath();
        trace(orbit, from, to - from, 9, 0.049 * Math.sin(i * 13) * (1 + 0.7 * u));
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Escala em raios visuais da silhueta. A massa em M☉ regula unicamente a
  // extensão e o brilho da imagem. O horizonte físico é calculado no domínio.
  function drawBlackHoleLight(ctx, radius, seconds, diskMass, yaw, pitch, feeding = false) {
    // O primeiro termo deixa visível até um disco de massa planetária. O
    // segundo mantém legível o crescimento quando uma estrela alimenta o disco.
    // A escala do vento destaca um disco muito tênue sem alterar sua massa.
    const windGlow = feeding ? Math.min(0.44, 0.12 * Math.log10(1 + diskMass * 1e20)) : 0;
    const heat = Math.max(
      windGlow,
      clamp(0.067 * Math.log10(1 + diskMass * 1e10) + 0.33 * diskMass ** 0.27, 0, 1),
    );
    ctx.save();
    ctx.rotate(-0.22 + 0.14 * Math.sin(yaw));
    lensedSky(ctx, radius, yaw);
    const phase = seconds + turn$3 + (yaw % turn$3);
    drawDisk(ctx, radius, false, phase, heat, pitch);
    silhouette(ctx, radius, heat);
    if (heat > 0) {
      ctx.save();
      ctx.globalAlpha *= heat;
      ctx.scale(1, 0.17 + 0.32 * Math.abs(Math.sin(pitch)));
      const reach = 2 + 3 * heat;
      const haze = ctx.createRadialGradient(0, 0, 0, 0, 0, reach);
      haze.addColorStop(0, '#ffa55400');
      haze.addColorStop(0.31, '#ff893834');
      haze.addColorStop(0.62, '#f54e2219');
      haze.addColorStop(1, '#f54e2200');
      ctx.fillStyle = haze;
      ctx.fillRect(-reach, -reach, reach * 2, reach * 2);
      ctx.restore();
      drawDisk(ctx, radius, true, phase, heat, pitch);
    }
    ctx.restore();
  }

  function createCompactBodyPainter(rgba) {
    // Compact-object artwork uses the projected core radius as its unit.
    function compactGlow(g, x, y, size, stops) {
      const gradient = g.createRadialGradient(x, y, 0, x, y, size);
      for (const [at, color] of stops) gradient.addColorStop(at, color);
      g.fillStyle = gradient;
      g.fillRect(x - size, y - size, size * 2, size * 2);
    }
    function drawCompactBody(g, b, x, y, r, seconds, time, yaw, pitch) {
      g.save();
      g.translate(x, y);
      g.scale(r, r);
      const color = b.color;
      if (b.kind === 'black_hole') {
        drawBlackHoleLight(g, r, seconds, accretionAt(b, time).disk, yaw, pitch, !!b.accretion?.fed);
        g.restore();
        return;
      }
      const pulsar = b.kind === 'pulsar';
      const magnetar = b.kind === 'magnetar';
      const phase = seconds * (pulsar ? 1.6 : 0.55);
      g.rotate(pulsar ? -0.52 + 0.32 * Math.sin(phase) : magnetar ? -0.42 : -0.2);
      compactGlow(g, 0, 0, 3.5, [
        [0, rgba(color, 0.65)],
        [0.3, rgba(color, 0.42)],
        [0.53, rgba(color, 0.11)],
        [1, rgba(color, 0)],
      ]);
      if (pulsar) {
        const length = 4.7 + 1.1 * Math.cos(phase);
        for (const side of [-1, 1]) {
          for (const spread of [0.76, 0.37, 0.11]) {
            const beam = g.createLinearGradient(0, side * 0.72, 0, side * length);
            beam.addColorStop(0, '#effaff');
            beam.addColorStop(0.21, rgba(color, 0.66));
            beam.addColorStop(1, rgba(color, 0));
            g.fillStyle = beam;
            g.beginPath();
            g.moveTo(-0.09, side * 0.72);
            g.lineTo(-spread, side * length);
            g.lineTo(spread, side * length);
            g.lineTo(0.09, side * 0.72);
            g.closePath();
            g.fill();
          }
        }
      }
      if (magnetar) {
        for (const side of [-1, 1]) {
          for (let i = 0; i < 5; i++) {
            const span = 1.3 + i * 0.49;
            const lift = 1.35 + i * 0.25 + 0.09 * Math.sin(phase + i * 0.6);
            g.lineWidth = 0.045 + 0.014 * (4 - i);
            g.strokeStyle = rgba(color, 0.68 - i * 0.095);
            g.beginPath();
            g.moveTo(side * 0.18, -0.88);
            g.bezierCurveTo(side * span, -lift * 1.7, side * span, lift * 1.5, side * 0.16, 0.9);
            g.stroke();
          }
        }
      }
      const surface = g.createRadialGradient(-0.22, -0.33, 0.05, 0, 0, 1);
      surface.addColorStop(0, '#fffdfa');
      surface.addColorStop(0.47, '#e7f5ff');
      surface.addColorStop(0.82, color);
      surface.addColorStop(1, magnetar ? '#785699' : '#5781a6');
      g.fillStyle = surface;
      g.beginPath();
      g.arc(0, 0, 1, 0, Math.PI * 2);
      g.fill();
      g.clip();
      for (const side of [-1, 1]) {
        const spotX = side * (pulsar ? 0.08 : 0.3 * Math.cos(phase));
        const spotY = side * 0.8;
        compactGlow(g, spotX, spotY, 0.53, [
          [0, '#ffffff'],
          [0.27, '#fff6dd'],
          [1, rgba(color, 0)],
        ]);
      }
      if (magnetar) {
        g.strokeStyle = '#fff4e6';
        g.lineWidth = 0.052;
        g.beginPath();
        g.moveTo(-0.4, -0.92);
        g.quadraticCurveTo(0.48, -0.36, -0.03, -0.08);
        g.quadraticCurveTo(-0.36, 0.17, 0.38, 0.54);
        g.stroke();
      }
      g.restore();
    }

    return drawCompactBody;
  }

  function bodyLabel(body, selected) {
    return !body.catalog || body.id === selected || (!body.radius_unknown && body.radius >= 100)
      ? body.name
      : null;
  }
  // Allocate labels after depth sorting, so even the farthest name avoids
  // foreground bodies. Never move the actual projected position or hit target.
  function placeBodyLabels(items, w, h, focus, measure) {
    const boxes = items.map(({ x, y, r }) => ({
      x: x - r - 2,
      y: y - r - 2,
      w: 2 * r + 4,
      h: 2 * r + 4,
    }));
    const rank = (item) =>
      item.id === focus
        ? 0
        : item.kind === 'star'
          ? 1
          : item.kind === 'planet'
            ? 2
            : item.kind === 'moon'
              ? 3
              : 4;
    const result = [];
    for (const item of items.slice().sort((a, b) => rank(a) - rank(b) || b.r - a.r)) {
      if (!item.label) continue;
      const { x, y, r } = item;
      const bw = measure(item) + 8;
      const bh = 17;
      for (const [side, row] of [
        ...(item.vertical ? [[0, item.vertical]] : []),
        [1, 0],
        [-1, 0],
        [1, -1],
        [1, 1],
        [-1, -1],
        [-1, 1],
        [1, -2],
        [1, 2],
        [-1, -2],
        [-1, 2],
        [1, -3],
        [-1, 3],
      ]) {
        const bx = x + (side === 0 ? -bw / 2 : side > 0 ? r + 5 : -r - 5 - bw);
        const by = y + row * (side === 0 ? r + 15 : 19) - bh / 2;
        if (bx < 3 || bx + bw > w - 3 || by < 3 || by + bh > h - 3) continue;
        if (
          boxes.some(
            (b) => bx < b.x + b.w + 2 && bx + bw + 2 > b.x && by < b.y + b.h + 1 && by + bh + 1 > b.y,
          )
        )
          continue;
        const box = { x: bx, y: by, w: bw, h: bh };
        boxes.push(box);
        result.push({ ...box, item, side, row });
        break;
      }
    }
    return result;
  }
  function paintBodyLabels(ctx, items, sceneState, rgba, selected) {
    const font = (item) => (item.id === selected ? '600 12px system-ui' : '11px system-ui');
    const boxes = placeBodyLabels(items, sceneState.width, sceneState.height, selected, (item) => {
      ctx.font = font(item);
      return ctx.measureText(item.label)?.width ?? item.label.length * 7;
    });
    ctx.save();
    for (const { x, y, w, h, item, side, row } of boxes) {
      const focused = item.id === selected;
      if (row) {
        ctx.strokeStyle = rgba(item.color, focused ? 0.85 : 0.5);
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(item.x + side * (item.r + 1), item.y);
        ctx.lineTo(side > 0 ? x : x + w, y + h / 2);
        ctx.stroke();
      }
      ctx.font = font(item);
      ctx.fillStyle = focused ? '#ffe6ac' : '#d0dbea';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#030711d9';
      ctx.lineJoin = 'round';
      ctx.strokeText(item.label, x + 4, y + 12);
      ctx.fillText(item.label, x + 4, y + 12);
    }
    ctx.restore();
  }

  const orbitColors = ['#ffd28d', '#9ad4ff', '#f6a8d2', '#b5ee99', '#c6b5ff', '#ffac8a'];

  function componentColor(index) {
    return orbitColors[index % orbitColors.length];
  }

  // O cenário admite até 60 corpos dinâmicos. Depois de Z usar AA, AB...
  function componentLabel(index) {
    const prefix = index >= 26 ? String.fromCharCode(64 + Math.floor(index / 26)) : '';
    return prefix + String.fromCharCode(65 + (index % 26));
  }

  // Uma elipse relativa dá as duas trajetórias no referencial do baricentro.
  // Amostrar a anomalia excêntrica mantém resolução nas duas extremidades.
  function binaryTracks(pair, index = 0) {
    if (!pair.periodDays) return [];
    const orbit = instantaneousOrbit(pair.separation, pair.relative, G * pair.center.mass);
    if (!orbit) return [];
    const { eccentricity, periapsisAxis, transverseAxis, inverseSemiMajorAxis } = orbit;
    const axis = 1 / inverseSemiMajorAxis;
    const minor = axis * Math.sqrt(1 - eccentricity ** 2);
    const tracks = [
      {
        star: pair.primary,
        weight: -pair.fraction,
        color: index ? '#a4f5df' : componentColor(0),
        group: index > 0,
        points: [],
      },
      {
        star: pair.companion,
        weight: 1 - pair.fraction,
        color: componentColor(index + 1),
        points: [],
      },
    ];
    for (let i = 0; i <= 160; i++) {
      const angle = (2 * Math.PI * i) / 160;
      const x = axis * (Math.cos(angle) - eccentricity);
      const y = minor * Math.sin(angle);
      for (const track of tracks)
        track.points.push(
          pair.center.position.map(
            (v, k) => v + track.weight * (x * periapsisAxis[k] + y * transverseAxis[k]),
          ),
        );
    }
    return tracks;
  }

  function systemSpan(system) {
    return Math.max(...system.orbits.map((orbit) => orbit.apoapsisAu ?? orbit.distanceAu));
  }

  function markBarycenter(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#a4f5df';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, 2 * Math.PI);
    for (let i = 0; i < 4; i++) {
      ctx.moveTo(6, 0);
      ctx.lineTo(10, 0);
      ctx.rotate(Math.PI / 2);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawStellarComponent(
    ctx,
    star,
    position,
    radius,
    view,
    time,
    renderer,
    rgba,
    viewport,
    activity,
  ) {
    const { x, y } = position;
    if (star.kind !== 'star') {
      const paint = createCompactBodyPainter(rgba);
      paint(ctx, star, x, y, radius, time, time, view.yaw, view.pitch);
      return;
    }
    function surface() {
      if (renderer.available) {
        const drawn = renderer.draw(ctx, star, x, y, radius, {
          time,
          now: time * 1000,
          yaw: view.yaw,
          pitch: view.pitch,
          roll: 0,
          zoom: 1,
          cinematic: true,
          viewport,
          pixelRatio: Math.min(1.6, 160 / radius),
        });
        if (drawn) return true;
      }
      // Alternativa em Canvas 2D para a bancada sem WebGL.
      const disk = ctx.createRadialGradient(x, y, 0, x, y, radius);
      disk.addColorStop(0, star.brown_dwarf ? '#ffb677' : '#fffbe8');
      disk.addColorStop(0.68, star.color);
      disk.addColorStop(1, rgba(star.color, 0.85));
      ctx.fillStyle = disk;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, 2 * Math.PI);
      ctx.fill();
      return true;
    }
    drawStellarFrame(ctx, star, rgba, x, y, radius, viewport, surface, activity, time);
  }

  function drawSystemLabels(ctx, discs, view, portrait, available, width, height, rgba) {
    // Reservar a faixa entre a navegação e a bancada. O mesmo posicionador
    // da cena principal evita que A, B e o baricentro disputem o mesmo espaço.
    const { sx, sy } = view;
    const left = portrait ? 0 : Math.max(0, sx - available * 0.75);
    const right = portrait ? width : Math.min(width, sx + available * 0.55);
    const top = portrait ? 128 : 64;
    const bottom = height * (portrait ? 0.43 : 0.82);
    const items = discs.map(({ id, star, point, radius, color }) => {
      const name = star.name.length > 19 ? star.name.slice(0, 17) + '…' : star.name;
      return {
        id,
        color,
        label: id + ' · ' + name,
        x: point.x - left,
        y: point.y - top,
        r: radius,
        vertical: point.y < sy ? -1 : 1,
      };
    });
    items.push({
      id: 'center',
      color: '#acf3e0',
      label: 'Baricentro',
      x: sx - left,
      y: sy - top,
      r: 10,
      vertical: 1,
    });
    const font = (item) =>
      item.id === 'center' ? '500 11px system-ui' : '600 ' + (portrait ? 11 : 13) + 'px system-ui';
    const labels = placeBodyLabels(items, right - left, bottom - top, 'center', (item) => {
      ctx.font = font(item);
      return ctx.measureText(item.label).width;
    });
    ctx.translate(left, top);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const { x, y, w, h, item, side, row } of labels) {
      if (row && side) {
        ctx.strokeStyle = rgba(item.color, 0.65);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(item.x + side * (item.r + 1), item.y);
        ctx.lineTo(side > 0 ? x : x + w, y + h / 2);
        ctx.stroke();
      }
      ctx.font = font(item);
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#060d18c9';
      ctx.strokeText(item.label, x + w / 2, y + h / 2);
      ctx.fillStyle = item.color;
      ctx.fillText(item.label, x + w / 2, y + h / 2);
    }
  }

  // A bancada mostra a órbita no plano da câmera em projeção ortográfica. Só o
  // diâmetro aparente é ampliado, sem alterar separações ou limites de contato.
  function drawBinaryView(
    ctx,
    width,
    height,
    system,
    tracks,
    view,
    state,
    renderer,
    rgba,
    scene,
    draft = false,
  ) {
    const { sx, sy, yaw, pitch, zoom } = view;
    const portrait = width <= 760 && height > width;
    const available = portrait
      ? width
      : height <= 600
        ? Math.min(width * 0.5, height)
        : view.focal / 1.98;
    const { stars, orbits, center } = system;
    const flows = sceneFlows(state, stars, draft);
    const worlds = flows.flatMap(({ donor }) =>
      'kind' in donor && donor.kind !== 'star' ? [donor] : [],
    );
    const outer = orbits.at(-1);
    const extent = Math.max(
      Math.max(outer.fraction, 1 - outer.fraction) * (outer.apoapsisAu ?? outer.distanceAu),
      ...flows.map((flow) =>
        flow.age == null
          ? 0
          : Math.hypot(...flow.donor.position.map((v, k) => v - center.position[k])),
      ),
      ...[...stars, ...worlds].map((star) =>
        Math.hypot(...star.position.map((x, k) => x - center.position[k])),
      ),
    );
    const span = Math.min(available * 0.355, height * (portrait ? 0.122 : 0.22));
    const scale = (span * zoom) / Math.max(1e-12, extent);
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const tilt = Math.sin(pitch);
    const depth = Math.cos(pitch);
    function project(point) {
      const [x, y, z] = point.map((v, k) => (v - center.position[k]) * scale);
      const along = x * sin + y * cos;
      return {
        x: sx + x * cos - y * sin,
        y: sy + along * tilt - z * depth,
        z: along * depth + z * tilt,
        scale,
      };
    }
    const largest = Math.max(...stars.map((star) => star.radius));
    const discs = stars.map((star, i) => {
      const physical = (scale * star.radius) / KM_PER_AU;
      // Limitar a ampliação pela vizinha mais próxima. Sem isso, uma órbita
      // externa larga transforma o par interno em um único disco aparente.
      const nearest = Math.min(
        ...stars.map((other) =>
          star === other
            ? Infinity
            : Math.hypot(...star.position.map((x, k) => x - other.position[k])),
        ),
      );
      const enlarged =
        Math.min(span * 0.29 * zoom, nearest * scale * (stars.length > 2 ? 0.32 : 0.19)) *
        (star.kind === 'star' ? Math.sqrt(star.radius / largest) : 0.32);
      return {
        star,
        point: project(star.position),
        radius: Math.max(0.5, physical, scene.realScale ? 0 : enlarged),
        color: componentColor(i),
        id: componentLabel(i),
      };
    });
    ctx.save();
    if (scene.showOrbits) {
      ctx.save();
      ctx.setLineDash([3, 5]);
      ctx.strokeStyle = '#bfd7ec70';
      ctx.beginPath();
      for (const orbit of orbits) {
        const start = project(orbit.primary.position);
        const end = project(orbit.companion.position);
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
      }
      ctx.stroke();
      ctx.restore();
      for (const { color, points, group } of tracks) {
        ctx.setLineDash(group ? [4, 5] : []);
        ctx.beginPath();
        for (const point of points) {
          const screen = project(point);
          ctx.lineTo(screen.x, screen.y);
        }
        ctx.strokeStyle = rgba(color, 0.59);
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    const markers = worlds.map((body) => ({
      body,
      projection: project(body.position),
      radius: Math.max(scene.realScale ? 0.5 : 4, (scale * body.radius) / KM_PER_AU),
    }));
    drawFeeding(
      ctx,
      [
        ...discs.map(({ star, point, radius }) => ({ body: star, projection: point, radius })),
        ...markers,
      ],
      flows,
      state.time,
      project,
    );
    for (const { body, projection, radius } of markers) {
      ctx.fillStyle = body.color;
      ctx.beginPath();
      ctx.arc(projection.x, projection.y, radius, 0, 2 * Math.PI);
      ctx.fill();
    }
    for (const { star, point, radius } of discs.sort((a, b) => a.point.z - b.point.z))
      drawStellarComponent(
        ctx,
        star,
        point,
        radius,
        view,
        state.time,
        renderer,
        rgba,
        [width, height],
        star.id === (state.stellar_experiment?.target ?? 'sun')
          ? state.stellar_experiment?.activity
          : null,
      );
    markBarycenter(ctx, sx, sy);
    if (scene.showLabels)
      drawSystemLabels(ctx, discs, view, portrait, available, width, height, rgba);
    ctx.restore();
  }

  // A cônica é relativa. Mostrar os dois movimentos no referencial do baricentro,
  // com uma única escala para distâncias e raios, inclusive no primeiro contato.
  function encounterFrame(scene, progress, contactFraction, width, height, camera, normal) {
    const { star, companion, merger, path } = scene;
    const { yaw, pitch } = camera ?? normal;
    const fraction = companion.mass / (star.mass + companion.mass);
    const lengthKm = star.radius + companion.radius;
    const first = star.radius / lengthKm;
    const second = companion.radius / lengthKm;
    const flight = Math.min(1, (progress ?? 0) / (merger ? contactFraction : 1));
    const sample = flight * (path.length - 1);
    const start = path[Math.floor(sample)];
    const end = path[Math.ceil(sample)];
    const phase = merger ? Math.max(0, (progress - contactFraction) / (1 - contactFraction)) : 0;
    const joined = ease(phase / 0.52);
    const project = ({ r, theta }) => {
      const distance = (r * KM_PER_AU) / lengthKm;
      const along = Math.sin(theta + yaw) * distance;
      return {
        x: Math.cos(theta + yaw) * distance,
        y: -along * Math.sin(pitch),
        z: along * Math.cos(pitch),
      };
    };
    const r = start.r + (end.r - start.r) * (sample % 1);
    const theta = start.theta + (end.theta - start.theta) * (sample % 1);
    const direction = project({ r, theta });
    const relative = {
      x: direction.x * (1 - joined),
      y: direction.y * (1 - joined),
      z: direction.z * (1 - joined),
    };
    // Alargar a fotosfera à medida que o volume da companheira se incorpora.
    const radiusA = Math.cbrt(first ** 3 + second ** 3 * joined);
    const radiusB = second * Math.cbrt(1 - joined);
    const discs = [
      { body: joined > 0.5 ? merger : star, weight: -fraction, radius: radiusA },
      { body: companion, weight: 1 - fraction, radius: radiusB },
    ];
    const tracks = progress == null ? path.map(project) : null;
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity;
    for (const point of tracks ?? [relative]) {
      for (const { weight, radius } of discs) {
        left = Math.min(left, weight * point.x - radius);
        right = Math.max(right, weight * point.x + radius);
        top = Math.min(top, weight * point.y - radius);
        bottom = Math.max(bottom, weight * point.y + radius);
      }
    }
    const portrait = width <= 760 && height > width;
    const space = camera || portrait ? width : Math.max(140, normal.focal / 1.98);
    const size = camera ? height * 0.48 : height * (portrait ? 0.187 : 0.43);
    const zoom = camera ? camera.radius / Math.min(width * 0.197, height * 0.251) : normal.zoom;
    const scale = Math.min((space * 0.81) / (right - left), size / (bottom - top)) * zoom;
    const x = (camera ? width * 0.5 : normal.sx) - ((left + right) * scale) / 2;
    const y = (camera ? camera.y : normal.sy) - ((top + bottom) * scale) / 2;
    const pointAt = (point, weight) => ({
      x: x + point.x * weight * scale,
      y: y + point.y * weight * scale,
      z: point.z * weight,
    });
    const [a, b] = discs.map(({ body, weight, radius }) => ({
      body,
      ...pointAt(relative, weight),
      radius: radius * scale,
      track: tracks?.map((point) => pointAt(point, weight)),
    }));
    // O eixo do clarão permanece definido quando os centros coincidem.
    const angle = Math.atan2(direction.y, direction.x);
    return { a, b, phase, joined, scale, yaw, pitch, angle, distance: (r * KM_PER_AU) / lengthKm };
  }

  function drawTrack(ctx, disc, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.7;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    for (const point of disc.track) ctx.lineTo(point.x, point.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const nearest = disc.track[120];
    ctx.beginPath();
    ctx.arc(nearest.x, nearest.y, disc.radius, 0, Math.PI * 2);
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.6;
    ctx.stroke();
    ctx.restore();
  }

  function drawName(ctx, disc, other, color, width) {
    const name = disc.body.name;
    const label = name.length > 20 ? name.slice(0, 18) + '…' : name;
    ctx.save();
    ctx.font = '600 ' + (width < 760 ? 11 : 13) + 'px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const edge = 12 + ctx.measureText(label).width / 2;
    const x = Math.max(edge, Math.min(width - edge, disc.x));
    const y = disc.y + (disc.y < other.y ? -1 : 1) * (disc.radius + 16);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#060d18da';
    ctx.strokeText(label, x, y);
    ctx.fillStyle = color;
    ctx.fillText(label, x, y);
    ctx.restore();
  }

  // Filamentos ilustrativos na direção do outro corpo. As duas famílias
  // se curvam em sentidos opostos e desaparecem quando resta um único disco.
  function plasmaBridge(ctx, frame, seconds) {
    const { a, b, distance, joined } = frame;
    const strength = ease((2.4 - distance) / 1.4) * (1 - joined);
    if (strength <= 0) return;
    const span = Math.hypot(b.x - a.x, b.y - a.y);
    const reach = Math.min(a.radius, b.radius) * 0.68;
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(frame.angle);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 52; i++) {
      const u = i / 52;
      const side = i % 2 ? 1 : -1;
      const loop = reach * side * (0.2 + u + 0.12 * Math.sin(seconds * 6 + i));
      const twist = reach * (0.3 * Math.sin(i * 37) + 0.19 * Math.sin(4 * seconds + i * 0.32));
      ctx.strokeStyle = i % 5 ? '#ff782a' : '#fff5af';
      ctx.globalAlpha = strength * (0.24 - u * 0.15);
      ctx.lineWidth = 0.6 + reach * 0.026 * (1 - u);
      ctx.beginPath();
      ctx.moveTo(a.radius * 0.78, loop * 0.52);
      ctx.bezierCurveTo(
        a.radius + twist,
        loop * 1.45 + twist,
        span - b.radius + twist,
        -loop + twist,
        span - b.radius * 0.8,
        -loop * 0.5,
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  function contactGlow(ctx, frame, dwarf) {
    const { a, angle, phase, joined, scale } = frame;
    if (phase <= 0 || phase >= 1) return;
    const glow = ease(phase * 12) * (1 - ease(phase));
    const radius = scale * (dwarf ? 0.51 : 0.91);
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(angle);
    ctx.translate(a.radius * (1 - joined) * 0.94, 0);
    ctx.globalCompositeOperation = 'lighter';
    const flash = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 1.5);
    flash.addColorStop(0, '#fffce6');
    flash.addColorStop(0.18, '#ffc161c9');
    flash.addColorStop(0.51, '#ff742947');
    flash.addColorStop(1, '#ed3d0000');
    ctx.fillStyle = flash;
    ctx.globalAlpha = glow;
    ctx.fillRect(-2 * radius, -2 * radius, 4 * radius, 4 * radius);
    // As frentes são mais extensas na direção perpendicular ao encontro.
    // O gradiente suaviza a extremidade das fibras em expansão.
    const reach = radius * (0.3 + 1.35 * Math.sqrt(phase));
    const front = ctx.createRadialGradient(0, 0, 0, 0, 0, reach * 1.55);
    front.addColorStop(0, '#fffbe8');
    front.addColorStop(0.42, '#ffe399');
    front.addColorStop(0.71, '#ff843376');
    front.addColorStop(1, '#fd540000');
    ctx.strokeStyle = front;
    ctx.lineCap = 'round';
    for (let i = 0; i < 200; i++) {
      const u = (i * 0.618034) % 1;
      const spread = Math.sin(i * 37);
      const direction = (dwarf ? 0 : i % 2 ? 1.55 : -1.55) + 0.82 * spread;
      const length = reach * (0.56 + u);
      const turn = (0.28 + 0.64 * phase) * Math.sin(13 * i);
      ctx.lineWidth = 0.7 + radius * (i % 6 ? 0.005 : 0.05) * (1.1 - u);
      ctx.globalAlpha = glow * (i % 6 ? 0.34 : 0.085);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(
        length * 0.48 * Math.cos(direction - turn),
        length * 0.48 * Math.sin(direction - turn),
        length * 0.83 * Math.cos(direction + turn * 0.46),
        length * 0.83 * Math.sin(direction + turn * 0.46),
        length * Math.cos(direction + turn),
        length * Math.sin(direction + turn),
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCompanionEncounter(
    ctx,
    width,
    height,
    scene,
    progress,
    contactFraction,
    duration,
    renderer,
    rgba,
    camera,
    normal,
  ) {
    const frame = encounterFrame(scene, progress, contactFraction, width, height, camera, normal);
    const { a, b, yaw, pitch, phase } = frame;
    const seconds = (progress ?? 0) * duration;
    if (progress == null) {
      drawTrack(ctx, a, '#ffd28d');
      drawTrack(ctx, b, '#8afbf1');
    }
    for (const disc of a.z < b.z ? [a, b] : [b, a]) {
      if (disc.radius < 0.4) continue;
      drawStellarComponent(
        ctx,
        disc.body,
        disc,
        disc.radius,
        { yaw, pitch },
        seconds,
        renderer,
        rgba,
        [width, height],
        null,
      );
    }
    if (progress == null) {
      if (normal?.showLabels !== false) {
        drawName(ctx, a, b, '#ffd28d', width);
        drawName(ctx, b, a, '#8afbf1', width);
      }
      return 'Prévia do encontro';
    }
    plasmaBridge(ctx, frame, seconds);
    contactGlow(ctx, frame, scene.companion.brown_dwarf);
    if (!scene.merger)
      return progress < 0.4 ? 'Aproximação' : progress < 0.6 ? 'Passagem próxima' : 'Afastamento';
    if (!phase) return frame.distance < 2.1 ? 'Ponte de plasma' : 'Aproximação';
    if (phase < 0.45) return 'Contato das fotosferas';
    if (!scene.companion.brown_dwarf) return 'Fusão estelar';
    const { beforeK, afterK } = scene.report.stellar;
    return afterK > beforeK ? 'Aquecimento da estrela' : 'Expansão da estrela';
  }

  const encounterSeconds = 8.2;
  const contactFraction = 0.64;

  function circle(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fill();
  }

  function plasma(ctx, radius, phase, scale) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1 - phase;
    const reach = radius * scale;
    const flare = ctx.createRadialGradient(0, 0, 0, 0, 0, reach * 0.8);
    flare.addColorStop(0, '#fffce6');
    flare.addColorStop(0.22, '#ffba47b0');
    flare.addColorStop(1, '#ff480000');
    circle(ctx, 0, 0, reach * 0.8, flare);
    for (let i = 0; i < 180; i++) {
      const t = (i * 0.618034) % 1;
      const spread = Math.sin(i * 37) * 0.64;
      const length = reach * (0.15 + Math.sin(phase * Math.PI) * 1.3) * (0.18 + t);
      ctx.strokeStyle = i % 6 ? '#ff822b36' : '#fff1a480';
      ctx.lineWidth = 1 + reach * 0.026 * (1 - t);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(
        length * 0.65,
        spread * length * 0.4,
        length * (1 - 0.6 * phase),
        spread * length,
      );
      ctx.stroke();
    }
    circle(ctx, 0, 0, reach * 0.3 * (1 - phase), '#fffadc');
    ctx.beginPath();
    ctx.arc(-radius, 0, radius, 0, 2 * Math.PI);
    ctx.clip();
    for (let i = 0; i < 3; i++) {
      const wave = phase - i * 0.12;
      if (wave < 0) continue;
      ctx.beginPath();
      ctx.arc(0, 0, reach * wave * 2, 0, 2 * Math.PI);
      ctx.lineWidth = 3 + i * 2;
      ctx.strokeStyle = '#ffe7a7aa';
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawEncounter(ctx, width, height, scene, progress, renderer, rgba, camera, normal) {
    if (scene.companion)
      return drawCompanionEncounter(
        ctx,
        width,
        height,
        scene,
        progress,
        contactFraction,
        encounterSeconds,
        renderer,
        rgba,
        camera,
        normal,
      );
    const { path, star, source, material, radius, mass, report, rocheKm } = scene;

    const aiming = progress === null;
    const contact = report.incorporated > 0;
    const flight = aiming ? 0 : Math.min(1, progress / (contact ? contactFraction : 1));
    const sample = flight * (path.length - 1);
    const a = path[Math.floor(sample)],
      b = path[Math.ceil(sample)];
    const blend = sample % 1;
    const distance = a.r + (b.r - a.r) * blend;
    const starAU = star.radius / KM_PER_AU;
    const yaw = camera?.yaw ?? normal.yaw;
    const pitch = camera?.pitch ?? normal.pitch;
    const theta = a.theta + (b.theta - a.theta) * blend + yaw;
    const dx = Math.cos(theta),
      dy = -Math.sin(theta) * Math.sin(pitch);
    const bearing = Math.atan2(dy, dx);
    let scale, cx, cy;
    if (camera) {
      // Enquadrar os dois corpos na aproximação e aproximar a câmera da
      // fotosfera à medida que a separação diminui.
      const fit = Math.min(width * 0.82, height * 0.52) / (distance + starAU);
      scale = Math.min(
        camera.radius / starAU,
        (fit * camera.radius) / Math.min(width * 0.197, height * 0.251),
      );
      cx = camera.x - dx * (distance - starAU) * scale * 0.34;
      cy = camera.y - dy * (distance - starAU) * scale * 0.42;
    } else {
      const [left, right, bottom, top] = path.reduce(
        (box, p) => [
          Math.min(box[0], p.x),
          Math.max(box[1], p.x),
          Math.min(box[2], p.y),
          Math.max(box[3], p.y),
        ],
        [-starAU, starAU, -starAU, starAU],
      );
      const space = width <= 760 ? width * 0.81 : Math.max(100, (normal.focal / 1.98) * 0.85);
      scale = Math.min(
        space / (right - left),
        (height * (width <= 760 ? 0.15 : 0.43)) / (top - bottom),
      );
      cx = normal.sx - ((left + right) / 2) * scale;
      cy = normal.sy + ((top + bottom) / 2) * scale;
      // Manter a estrela no lugar ao ampliar ou girar a órbita.
      scale *= normal.zoom;
    }
    const r = starAU * scale;
    const options = {
      yaw,
      pitch,
      roll: 0,
      zoom: 1,
      now: (progress ?? 0) * encounterSeconds * 1000,
      time: 0,
      cinematic: true,
      viewport: [width, height],
    };
    ctx.save();
    drawStellarFrame(
      ctx,
      star,
      rgba,
      cx,
      cy,
      r,
      [width, height],
      () => renderer.available && renderer.draw(ctx, star, cx, cy, r, options),
      null,
      (progress ?? 0) * encounterSeconds,
    );
    if (aiming) {
      function projectOrbit(point) {
        const angle = point.theta + yaw;
        return [
          cx + point.r * scale * Math.cos(angle),
          cy - point.r * scale * Math.sin(angle) * Math.sin(pitch),
        ];
      }
      ctx.beginPath();
      for (const point of path) ctx.lineTo(...projectOrbit(point));
      ctx.setLineDash([8, 7]);
      ctx.strokeStyle = '#8afbf1';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.setLineDash([]);
      circle(ctx, ...projectOrbit(path[120]), 6, '#ffffff');
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(bearing);
    const offset = distance * scale * Math.hypot(dx, dy);
    ctx.translate(offset, 0);
    const size = Math.max(
      camera ? Math.min(width, height) * 0.026 : 6,
      Math.min(r * 0.55, (radius / KM_PER_AU) * scale),
    );
    const heat = aiming ? 0 : Math.max(0, Math.min(1, (4 - distance / starAU) / 3));
    const split = !aiming && distance * KM_PER_AU < rocheKm;
    let caption = aiming
      ? 'MIRA  /  PLANO ORBITAL'
      : flight > 0.5 && !contact
        ? 'Passagem próxima'
        : 'Encontro de mundos';
    if (contact && flight === 1) {
      const phase = (progress - contactFraction) / (1 - contactFraction);
      caption =
        phase < 0.4
          ? 'Pluma de impacto'
          : phase < 0.85
            ? 'Ondas na fotosfera'
            : 'Absorção pela estrela';
      ctx.translate(r * Math.hypot(dx, dy) - offset, 0);
      plasma(
        ctx,
        r,
        phase,
        Math.max(0.15, Math.min(1.2, 0.52 * (mass / EARTH_MASS_IN_SOLAR_MASSES) ** 0.17)),
      );
    } else {
      if (material !== 'rock' && heat > 0) {
        caption = 'Escape atmosférico';
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 90; i++) {
          const t = (i * 0.618034 + flight * 1.5) % 1;
          const drift = Math.sin(i * 13);
          const length = t * size * 10 * heat;
          ctx.strokeStyle = rgba('#ffab52', (1 - t) * heat * 0.45);
          ctx.lineWidth = size * (1 - t) * 0.13;
          ctx.beginPath();
          ctx.moveTo(0, drift * size);
          ctx.quadraticCurveTo(
            length * 0.38,
            drift * size * (1 + t),
            length,
            drift * size * (1 + 0.5 * t) + size * 0.3 * Math.sin(5 * t + flight * 10),
          );
          ctx.stroke();
        }
        ctx.restore();
      }
      const breakup = split
        ? Math.min(1, (rocheKm - distance * KM_PER_AU) / Math.max(1, rocheKm - report.distanceKm))
        : 0;
      if (split) {
        caption = 'Fragmentação por marés';
        for (let i = 0; i < 100; i++) {
          const spread = Math.sin(i * 23 + flight * 2);
          const fragment = size * (0.025 + (i % 9) * 0.013) * breakup;
          ctx.fillStyle = i % 3 ? '#ffad50' : '#fff5bf';
          ctx.beginPath();
          ctx.ellipse(
            spread * size * (1 + breakup * 2.5),
            Math.cos(i * 7) * size * (1 + breakup * 0.4),
            fragment * 1.9,
            fragment,
            spread * 0.25,
            0,
            2 * Math.PI,
          );
          ctx.fill();
        }
      }
      const core = size * (1 - breakup ** 3);
      if (core > 0.5) {
        ctx.scale(1 + breakup * 0.6, 1 - breakup * 0.22);
        ctx.rotate(-bearing);
        if (!source || !renderer.available || !renderer.draw(ctx, source, 0, 0, core, options))
          circle(ctx, 0, 0, core, source?.color ?? (material === 'gas' ? '#e6b486' : '#a4cbdf'));
        if (material !== 'gas' && heat > 0) {
          if (!split && heat > 0.42) caption = 'Fusão da superfície';
          circle(ctx, 0, 0, core, rgba('#ff6723', heat * 0.85));
        }
      }
    }
    ctx.restore();
    ctx.restore();
    return caption;
  }

  // Ruído contínuo e periódico. A mesma semente mantém os filamentos imóveis
  // no gás durante a pausa, a expansão e a repetição do filme.
  function createNoise() {
    const grid = new Float32Array(256 * 256);
    let seed = 34819;
    for (let i = 0; i < grid.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      grid[i] = seed / 2147483648 - 1;
    }
    return function noise(x, y) {
      const i = Math.floor(x);
      const j = Math.floor(y);
      const u = x - i;
      const v = y - j;
      const a = u * u * (3 - 2 * u);
      const b = v * v * (3 - 2 * v);
      const top = (j & 255) << 8;
      const bottom = ((j + 1) & 255) << 8;
      const left = i & 255;
      const right = (i + 1) & 255;
      return (
        (1 - b) * ((1 - a) * grid[top + left] + a * grid[top + right]) +
        b * ((1 - a) * grid[bottom + left] + a * grid[bottom + right])
      );
    };
  }

  function turbulence(noise, x, y) {
    let sum = 0;
    let amplitude = 0.6;
    for (let i = 0; i < 6; i++) {
      sum += noise(x, y) * amplitude;
      // Girar o domínio entre oitavas evita alinhar as estrias à grade.
      const nextX = 1.68 * x - 1.25 * y;
      y = 1.25 * x + 1.68 * y;
      x = nextX;
      amplitude *= 0.55;
    }
    return sum;
  }

  function ridge(distance) {
    return 1 / (1 + distance * distance);
  }

  // Calculamos as três camadas juntas para que os mesmos redemoinhos
  // deformem a frente azul e os filamentos quentes atrás dela.
  function paintGasRows({ outer, inner, shock }, size, firstRow, endRow, noise) {
    for (let row = firstRow; row < endRow; row++) {
      const y = (2 * row + 1) / size - 1;
      for (let col = 0; col < size; col++) {
        const x = (2 * col + 1) / size - 1;
        const radius = Math.sqrt(x * x + y * y);
        if (radius >= 1 || radius < 0.04) continue;
        const index = 4 * (row * size + col);
        const edge = Math.min(1, (1 - radius) * 12, (radius - 0.04) * 6);
        const dx = x / radius;
        const dy = y / radius;
        const warp = turbulence(noise, 4 * x + 9, 4 * y);
        const curl = turbulence(noise, 5 * x, 5 * y + 5);
        const u = x + 0.12 * curl;
        const v = y + 0.12 * warp;
        const folds = turbulence(noise, 13 * u, 13 * v);
        const fine = turbulence(noise, 36 * u + folds, 36 * v + warp);
        const plume = noise(3 * dx, 3 * dy) + 0.46 * noise(6 * dx, 6 * dy);
        const strands = turbulence(noise, 21 * dx + 3 * u, 21 * dy + 3 * v);
        const rim = radius - 0.76 + 0.053 * plume + 0.17 * warp + 0.048 * folds;
        const lace = ridge(56 * rim) + 0.46 * ridge(102 * (rim + 0.046 + fine * 0.024));
        const mist = ridge(9 * rim);
        const light = edge * Math.max(0, 0.83 + curl + 0.52 * fine);
        const blue = light * (lace * 1.25 + mist * (0.48 + 0.39 * folds));
        const violet = edge * ridge(6 * (rim + 0.17)) * Math.max(0, 0.58 - folds + fine);
        outer[index] = 60 * blue + 99 * violet;
        outer[index + 1] = 169 * blue + 34 * violet;
        outer[index + 2] = 240 * blue + 99 * violet;
        outer[index + 3] = 255;

        const front = radius - 0.55 + 0.105 * plume + 0.205 * curl + 0.11 * folds + 0.071 * strands;
        const density = edge * Math.max(0, 0.69 - warp + 0.66 * fine + 0.34 * strands);
        const fire =
          density * (ridge(10 * front) + ridge(64 * front) + 0.58 * ridge(14 * (front + 0.15)));
        const veins = ridge(18 * (folds + 0.18 * fine)) * ridge(6 * front);
        const hot = fire * (0.33 + veins + 0.55 * ridge(44 * front));
        inner[index] = 222 * fire + 128 * hot;
        inner[index + 1] = 58 * fire + 132 * hot;
        inner[index + 2] = 12 * fire + 88 * hot;
        inner[index + 3] = 255;

        if (radius > 0.68) {
          // A crista se divide em arcos mais estreitos onde o gás se acumula.
          const boundary = radius - 0.89 + 0.014 * warp + 0.007 * folds;
          const crest = ridge(215 * boundary);
          const echo = ridge(130 * (boundary + 0.025 + 0.028 * curl));
          const halo = ridge(23 * (boundary + 0.019));
          const emission = edge * Math.max(0, 0.86 + warp + 0.6 * fine - 0.32 * plume);
          const line = emission * (crest + 0.38 * echo);
          const haze = emission * halo;
          shock[index] = 157 * line + 9 * haze;
          shock[index + 1] = 212 * line + 65 * haze;
          shock[index + 2] = 250 * line + 151 * haze;
          shock[index + 3] = 255;
        }
      }
    }
  }

  let cachedGas;

  function createGasLayers(size) {
    if (cachedGas?.size >= size) return cachedGas;
    const noise = createNoise();
    function layer() {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const context = canvas.getContext('2d');
      return { canvas, context, pixels: context.createImageData(size, size) };
    }
    const layers = { outer: layer(), inner: layer(), shock: layer() };
    let row = 0;

    // Preparar em intervalos curtos durante os três segundos anteriores ao
    // clarão, mesmo em máquinas que desenham poucos quadros nesse intervalo.
    function prepare(endRow) {
      if (row === size) return;
      paintGasRows(
        {
          outer: layers.outer.pixels.data,
          inner: layers.inner.pixels.data,
          shock: layers.shock.pixels.data,
        },
        size,
        row,
        endRow,
        noise,
      );
      row = endRow;
      if (row < size) {
        setTimeout(() => prepare(Math.min(size, row + 5)), 4);
        return;
      }
      for (const sheet of Object.values(layers)) {
        sheet.context.putImageData(sheet.pixels, 0, 0);
        sheet.pixels = null;
      }
    }

    // Só a textura de maior resolução fica em memória para novos disparos.
    cachedGas = {
      size,
      outer: layers.outer.canvas,
      inner: layers.inner.canvas,
      shock: layers.shock.canvas,
      finish: () => prepare(size),
    };
    setTimeout(() => prepare(5), 0);
    return cachedGas;
  }

  function radiance(ctx, radius, stops) {
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    for (const [position, color] of stops) gradient.addColorStop(position, color);
    ctx.fillStyle = gradient;
    ctx.fillRect(-radius, -radius, 2 * radius, 2 * radius);
  }

  // A luz se concentra pouco antes do ressalto. O brilho horizontal decai
  // mais depressa que o halo, sem pulsos de tela inteira.
  function drawBurst(ctx, base, elapsed, strength) {
    const luminosity = (0.7 + strength * 0.42) * Math.exp(-Math.max(0, elapsed) * 1.35);
    const rise = ease((elapsed + 0.52) / 0.52);
    if (!rise || elapsed > 6) return;
    const flash = elapsed < 0 ? 0.22 * rise : 1;
    const spread = elapsed < 0 ? 0.7 : 1 + 0.4 * ease(elapsed);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, luminosity * flash);
    radiance(ctx, base * (3.1 + strength) * spread, [
      [0, '#fffded'],
      [0.08, '#fff9dc'],
      [0.2, '#ffc15ec0'],
      [0.47, '#ff641547'],
      [1, '#f5350300'],
    ]);
    ctx.globalAlpha = rise * (elapsed < 0 ? 0.65 : Math.exp(-elapsed * 1.65));
    ctx.scale(base, base);
    ctx.save();
    ctx.scale(1, 0.037);
    radiance(ctx, 5.5, [
      [0, '#ffffff'],
      [0.34, '#81cdff80'],
      [0.72, '#479cff29'],
      [1, '#296eff00'],
    ]);
    ctx.scale(1, 0.14);
    radiance(ctx, 4, [
      [0, '#ffffff'],
      [0.46, '#fff9ccaa'],
      [1, '#fff9cc00'],
    ]);
    ctx.restore();
    ctx.globalAlpha = rise * (elapsed < 0 ? 0.6 : 1 - ease(elapsed / 3.3));
    radiance(ctx, elapsed < 0 ? 0.38 : 1.36 - 0.94 * ease(elapsed / 1.9), [
      [0, '#ffffff'],
      [0.13, '#ffffff'],
      [0.31, '#fff7cdaa'],
      [0.63, '#ff8b1848'],
      [1, '#ff611000'],
    ]);
    if (elapsed > 0) {
      ctx.globalAlpha = ease(elapsed / 1.9) * (1 - ease((elapsed - 2.2) / 3.8));
      radiance(ctx, 1.34, [
        [0, '#e5fcff'],
        [0.07, '#90dbffab'],
        [0.24, '#508eff53'],
        [0.57, '#7434be20'],
        [1, '#6a48c800'],
      ]);
    }
    ctx.restore();
  }

  // Raios finos atravessam o gás enquanto o núcleo ainda está exposto.
  function drawRays(ctx, radius, elapsed, yaw) {
    const fade = 1 - ease((elapsed - 0.35) / 2.7);
    if (!fade) return;
    ctx.save();
    ctx.rotate(yaw);
    ctx.scale(radius, radius);
    const beam = ctx.createLinearGradient(0, 0, 1, 0);
    beam.addColorStop(0, '#ffecd6a0');
    beam.addColorStop(0.36, '#ffc67a4a');
    beam.addColorStop(0.75, '#ffb06420');
    beam.addColorStop(1, '#ffb06400');
    ctx.fillStyle = beam;
    for (let i = 0; i < 168; i++) {
      ctx.rotate(2.399963);
      const length = 0.52 + 0.62 * ((i * 0.754877666) % 1);
      const width = 0.002 + 0.031 * ((i * 0.56984) % 1) ** 4;
      ctx.globalAlpha = fade * (0.23 + 0.73 * ((i * 0.41421) % 1));
      ctx.save();
      ctx.scale(length, width);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(1, -1);
      ctx.lineTo(1, 1);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // Direções em uma esfera, com velocidades e rastros independentes.
  // O tempo absoluto preserva a trajetória ao pausar e rever o filme.
  function createEjecta() {
    const particles = Array.from({ length: 1050 }, (_, i) => {
      const z = 2 * ((i * 0.56984029) % 1) - 1;
      const angle = i * 2.399963;
      const speed = 0.44 + 0.66 * ((i * 0.754877666) % 1) ** 2;
      return {
        x: Math.sqrt(1 - z * z) * Math.cos(angle) * speed,
        y: Math.sqrt(1 - z * z) * Math.sin(angle) * speed,
        z: z * speed,
        tail: 0.035 + 0.34 * ((i * 0.32517) % 1) ** 3,
        size: 0.4 + 1.5 * ((i * 0.41421) % 1) ** 4,
        color: ['#ffe6b3', '#ff8839', '#fff8e9', '#83dcff'][i % 4],
      };
    });

    return function drawEjecta(ctx, radius, elapsed, yaw, pitch, strength) {
      const sinYaw = Math.sin(yaw);
      const cosYaw = Math.cos(yaw);
      const sinPitch = Math.sin(pitch);
      const cosPitch = Math.cos(pitch);
      const fade = ease(1 + elapsed) * (1 - ease((elapsed - 3.4) / 5.6)) * (0.5 + strength * 0.5);
      const blur = 1 - ease(elapsed / 3.8);
      const expanding = elapsed >= 0;
      const count = expanding ? particles.length : 240;
      const pixelScale = Math.min(1.6, Math.max(0.6, radius / 250));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let i = 0; i < count; i++) {
        const p = particles[i];
        const lateral = p.x * sinYaw + p.y * cosYaw;
        const depth = lateral * cosPitch - p.z * sinPitch;
        const scale = radius / (1 - depth * 0.19);
        const x = (p.x * cosYaw - p.y * sinYaw) * scale;
        const y = (lateral * sinPitch + p.z * cosPitch) * scale;
        const tail = p.tail * blur + 0.001;
        ctx.globalAlpha = fade * (0.56 + depth * 0.34);
        ctx.lineWidth = p.size * pixelScale;
        ctx.strokeStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(x * (1 - tail), y * (1 - tail));
        ctx.lineTo(x, y);
        ctx.stroke();
        if (p.size > 1.3) {
          ctx.globalAlpha *= 0.1;
          ctx.lineWidth *= 2.6;
          ctx.stroke();
        }
      }
      ctx.restore();
    };
  }

  const flashSeconds = 3;
  const novaSeconds = 12;

  function drawLayer(ctx, image, radius, angle, tilt, opacity) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.scale(1, tilt);
    ctx.rotate(angle);
    ctx.drawImage(image, -radius, -radius, 2 * radius, 2 * radius);
    ctx.restore();
  }

  function createSupernovaFrame(star, explosion, renderer, rgba, planets) {
    const compact = createCompactBodyPainter(rgba);
    const strength = explosion.report.intensity / 100;
    // Escala comprimida para mostrar a frente cruzando as órbitas em poucos segundos.
    const markers = planets.map((body) => {
      const [x, y, z] = body.position.map((value, i) => value - star.position[i]);
      return { angle: Math.atan2(y, x), distance: Math.hypot(x, y, z), color: body.color };
    });
    const outer = Math.max(1e-9, ...markers.map((point) => point.distance));
    const drawEjecta = createEjecta();
    let gas;

    function drawCollapse(ctx, base, seconds, yaw, pitch, width, height) {
      const elapsed = seconds - flashSeconds;
      const contraction = Math.max(0, elapsed + 1);
      const radius =
        base *
        (1 + 0.07 * Math.sin(seconds * (7 + seconds * 1.4))) *
        (1 - 0.94 * ease(contraction ** 2));
      if (contraction)
        drawEjecta(ctx, base * (2.7 - contraction * 2.6), elapsed, yaw, pitch, strength);
      drawStellarFrame(
        ctx,
        star,
        rgba,
        0,
        0,
        radius,
        [width, height],
        () => {
          if (!renderer.available) return false;
          return renderer.draw(ctx, star, 0, 0, radius, {
            yaw,
            pitch,
            roll: 0,
            zoom: 1,
            now: seconds * 1000,
            time: 0,
            cinematic: true,
            viewport: [width, height],
          });
        },
        'arc',
        seconds,
      );
      ctx.fillStyle = '#92341790';
      for (let i = 0; i < 12; i++) {
        const angle = i * 2.4 + seconds * 0.16 + yaw;
        const distance = radius * (0.3 + 0.05 * i);
        ctx.beginPath();
        ctx.ellipse(
          distance * Math.cos(angle),
          distance * Math.sin(angle),
          radius * 0.046,
          radius * 0.022,
          angle,
          0,
          2 * Math.PI,
        );
        ctx.fill();
      }
      drawBurst(ctx, base, elapsed, strength);
      return contraction ? 'Colapso' : 'Instabilidade';
    }

    function drawOrbits(ctx, scale, elapsed, yaw, pitch) {
      if (elapsed >= 4) return;
      ctx.save();
      ctx.globalAlpha = ease(elapsed / 0.65) * (1 - ease((elapsed - 2.4) / 1.6));
      for (const marker of markers) {
        const orbit = scale * (1.8 + 2.5 * (marker.distance / outer) ** 0.35);
        ctx.strokeStyle = '#c1dbff23';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(0, 0, orbit, orbit * Math.abs(Math.sin(pitch)), 0, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.fillStyle = marker.color;
        ctx.beginPath();
        ctx.arc(
          orbit * Math.cos(marker.angle + yaw),
          orbit * Math.sin(marker.angle + yaw) * Math.sin(pitch),
          3,
          0,
          2 * Math.PI,
        );
        ctx.fill();
      }
      ctx.restore();
    }

    return function draw(ctx, width, height, seconds, camera, normal) {
      const { yaw, pitch } = camera ?? normal;
      const base =
        camera?.radius ??
        Math.max(
          30,
          Math.min(
            width <= 760 ? width * 0.23 : normal.focal * 0.085,
            height * (width <= 760 ? 0.083 : 0.18),
          ),
        ) * normal.zoom;
      ctx.save();
      ctx.translate(camera?.x ?? normal.sx, camera?.y ?? normal.sy);
      const elapsed = seconds - flashSeconds;
      if (seconds < novaSeconds) {
        gas ??= createGasLayers(width <= 760 ? 384 : camera ? 768 : 640);
        if (elapsed >= 0) gas.finish();
      }
      if (elapsed < 0) {
        const phase = drawCollapse(ctx, base, seconds, yaw, pitch, width, height);
        ctx.restore();
        return phase;
      }
      // Recuo gradual da câmera, independente das coordenadas orbitais.
      // No celular, o painel inferior reduz a área livre para a nebulosa.
      const retreat = camera ? 1.12 : width <= 760 ? 1.24 : 0.56;
      const scale = base / (1 + elapsed * retreat);
      const reach = scale * (0.1 + elapsed * (1.61 + strength * 0.88));
      drawOrbits(ctx, scale, elapsed, yaw, pitch);
      ctx.globalCompositeOperation = 'lighter';
      const fade = ease((novaSeconds - seconds) / 3.2);
      const tilt = Math.abs(Math.sin(pitch));
      const expansion = ease(elapsed / 5);
      const intensity = fade * (0.67 + 0.33 * strength);
      if (fade > 0) {
        // A face distante da nuvem permanece visível no interior da cavidade.
        drawLayer(
          ctx,
          gas.outer,
          reach * (0.32 + expansion * 0.36),
          yaw + 2.1,
          0.8 + 0.2 * tilt,
          intensity * 0.18 * expansion,
        );
        drawLayer(
          ctx,
          gas.outer,
          reach * (0.94 + 0.18 * expansion),
          yaw + 0.08 * expansion,
          0.84 + 0.16 * tilt,
          intensity * ease(elapsed / 2.2),
        );
        drawLayer(
          ctx,
          gas.inner,
          reach * (0.94 + 0.29 * expansion),
          yaw - 0.06 * expansion,
          0.91 + 0.09 * tilt,
          intensity,
        );
        const shock = 1 - ease((elapsed - 1.3) / 3.2);
        if (shock) drawLayer(ctx, gas.shock, reach * 1.25, yaw, 1, shock * (0.66 + 0.4 * strength));
        drawRays(ctx, reach * 1.94, elapsed, yaw);
        drawEjecta(ctx, reach * (1.01 + expansion * 0.31), elapsed, yaw, pitch, strength);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = ease((elapsed - 1.8) / 2.2);
      if (ctx.globalAlpha > 0)
        compact(ctx, explosion.result, 0, 0, Math.max(3, base * (0.05 + 0.14 * (1 - fade))), seconds);
      drawBurst(ctx, base / (1 + elapsed * 0.22), elapsed, strength);
      ctx.restore();
      return elapsed < 1.4
        ? 'Explosão'
        : elapsed < 4
          ? 'Onda de choque'
          : elapsed < 7
            ? 'Nebulosa'
            : 'Remanescente';
    };
  }

  function setupSupernova({ $, state, api, player, format, renderer, rgba }) {
    const field = (name) => $('nova-' + name);
    const settings = () => ({
      kind: field('kind').value,
      intensity: Number(field('intensity').value),
    });
    const star = () => state().bodies.find((body) => body.id === 'sun');
    const summary = (report) =>
      'Ejetada ' + format(report.ejected) + ' M☉ · Restante ' + format(report.remaining) + ' M☉';
    function preview() {
      field('aim').hidden = !field('armed').checked;
      try {
        field('preview').textContent = summary(predictSupernova(star(), settings()).report);
        field('fire').disabled = false;
      } catch (error) {
        field('preview').textContent = error.message;
        field('fire').disabled = true;
      }
    }
    field('action').ontoggle = () => {
      if (!field('action').open) return;
      preview();
      field('action').scrollIntoView?.({ block: 'nearest' });
    };
    field('fields').oninput = preview;
    field('aim').onclick = () => {
      $('shot-action').open = true;
    };
    function armed() {
      return field('armed').checked;
    }
    function play(encounter, data, cinema) {
      const input = settings();
      const original = encounter?.result ?? star();
      const explosion = predictSupernova(original, input);
      const planets = state().bodies.filter(
        (body) =>
          body.kind === 'planet' &&
          body.id !== encounter?.source?.id &&
          !encounter?.captured.includes(body),
      );
      const draw = createSupernovaFrame(original, explosion, renderer, rgba, planets);
      const arrival = encounter ? encounterSeconds * contactFraction + 0.45 : 0;
      const duration = arrival + novaSeconds;
      const kind = field('kind').selectedOptions[0].textContent;
      player.play({
        title: (encounter ? encounter.report.name + ' → ' : '') + original.name + ' · Supernova',
        yaw: encounter ? -encounter.path[0].theta + 0.15 : 0,
        view: { yaw: 0, pitch: Math.PI / 2, zoom: 1 },
        cinema,
        duration,
        contactAt: arrival,
        commitAt: arrival + flashSeconds,
        commit: () =>
          encounter ? api('stellar-launch', { ...data, supernova: input }) : api('supernova', input),
        draw: (ctx, width, height, seconds, camera, normal) =>
          seconds < arrival
            ? drawEncounter(
                ctx,
                width,
                height,
                encounter,
                seconds / encounterSeconds,
                renderer,
                rgba,
                camera,
                normal,
              )
            : draw(ctx, width, height, seconds - arrival, camera, normal),
        describe: (seconds, done) => ({
          stage:
            seconds < arrival
              ? 1
              : seconds < arrival + 2
                ? 2
                : seconds < arrival + flashSeconds
                  ? 3
                  : done
                    ? 5
                    : 4,
          description: done
            ? kind + ' · ' + summary(explosion.report)
            : 'Supernova no impacto · ' + kind,
          speed: 'Intensidade ' + input.intensity + '%',
          material: format(seconds >= arrival + flashSeconds ? explosion.report.ejected : 0) + ' M☉',
          resultLabel: 'Incorporado',
          result: format(encounter && seconds >= arrival ? encounter.report.incorporated : 0) + ' M☉',
        }),
        replayLabel: 'Rever supernova',
        finishedLabel: 'Supernova concluída',
      });
    }
    field('fire').onclick = () => play(null, null, false);
    return { armed, play, settings };
  }

  /** @import {CelestialBody,Vector3} from '../../types/simulation' */

  /** @param {CelestialBody} body */
  function launchable(body) {
    return (
      ['planet', 'moon', 'asteroid', 'comet'].includes(body.kind) &&
      !body.debris &&
      !body.stream &&
      body.mass > 0
    );
  }

  /** @typedef {import('../../types/commands').CommandData['stellar-launch']} Launch */

  /** As entradas planetárias usam M⊕ e km. Os perfis da bancada usam M☉ e R☉.
   * @param {CelestialBody[]} bodies
   * @param {Launch} input */
  function prepareProjectile(bodies, input) {
    if ('companion' in input) {
      if (input.source !== '' || input.mode !== 'free' || !input.companion)
        throw new Error('Escolha uma nova companheira no modo livre.');
      const companion = newCompanion(bodies, input.companion);
      checkMergerLimits([...bodies.filter((body) => body.kind === 'star'), companion]);
      return {
        source: undefined,
        companion,
        mass: companion.mass,
        radius: companion.radius,
        material: 'star',
      };
    }
    const source = bodies.find((b) => b.id === input.source);
    if (input.source !== '' && (!source || !launchable(source)))
      throw new Error('Projétil indisponível.');
    if (
      !['physical', 'free'].includes(input.mode) ||
      !['rock', 'air', 'gas'].includes(input.material)
    )
      throw new Error('Modo ou material inválido.');
    const mass =
      validateNumber(input.mass, 'Massa terrestre', 1e-15, 4000) * EARTH_MASS_IN_SOLAR_MASSES;
    const radius = validateNumber(input.radius, 'Raio em km', 0.001, 200000);
    return { source, companion: undefined, mass, radius, material: input.material };
  }

  /** @param {CelestialBody[]} bodies
   * @param {Launch} input */
  function predictEncounter(bodies, input) {
    const star = bodies.find((b) => b.id === 'sun');
    if (!star || star.kind !== 'star')
      throw new Error('O lançamento exige uma estrela com fotosfera.');
    const { source, companion, mass, radius, material } = prepareProjectile(bodies, input);
    const speed = kmPerSecondToAuPerDay(validateNumber(input.speed, 'Velocidade em km/s', 1, 10000));
    const direction = degreesToRadians(validateNumber(input.direction, 'Direção', -360, 360));
    const angle = degreesToRadians(validateNumber(input.angle, 'Incidência', 0, 90));
    const clearance = validateNumber(input.clearance, 'Folga em raios estelares', 0, 4);
    const hit = clearance === 0;
    const distanceKm = star.radius * (1 + clearance) + radius;
    const closest = distanceKm / KM_PER_AU;
    const start = (6 * (star.radius + radius)) / KM_PER_AU;
    const mu = G * (star.mass + mass);
    // Energia específica e momento angular fixam o primeiro contato na perna
    // de entrada, inclusive na tangência. Na passagem, a mira fixa o periastro.
    const terminalSpeed = Math.sqrt(speed ** 2 + 2 * mu * (1 / closest - 1 / start));
    const momentum = closest * terminalSpeed * (hit ? Math.sin(angle) : 1);
    const { path, incoming, outgoing } = encounterArc({
      start,
      closest,
      speed,
      direction,
      mu,
      momentum,
      hit,
    });
    // O limite de Roche e a ejeção de fragmentos valem só para projéteis planetários.
    const rocheKm = companion
      ? 0
      : (material === 'gas' ? 2.44 : 1.26) * radius * Math.cbrt(star.mass / mass);
    const fragmented = rocheKm > distanceKm;
    const energy = hit
      ? ((0.5 * SOLAR_MASS_KG * mass * star.mass) / (star.mass + mass)) *
        auPerDayToMetersPerSecond(terminalSpeed) ** 2
      : 0;
    // Fração ilustrativa limitada, crescente com a energia e a incidência rasante.
    const bindingEnergy =
      mass * SOLAR_MASS_KG * auPerDayToMetersPerSecond(Math.sqrt(mu / closest)) ** 2;
    const ejected = companion
      ? 0
      : mass * Math.min(0.45, (energy / bindingEnergy) * (0.05 + 0.1 * Math.sin(angle) ** 2));
    const incorporated = hit ? mass - ejected : 0;
    if (star.mass + incorporated > 600) throw new Error('Massa final acima de 600 M☉.');
    if (
      !hit &&
      ((!source && bodies.length >= 1000) ||
        ((!source || source.catalog) && bodies.filter((b) => !b.catalog).length >= 60))
    )
      throw new Error('Sem espaço para mais um corpo dinâmico.');
    // A ejeção é isotrópica no referencial do centro de massa. Na passagem
    // o recuo compensa a deflexão do projétil na bancada.
    const velocity = mapVector(
      star.velocity,
      (v, k) => v + (mass / (star.mass + mass)) * (incoming[k] - (hit ? 0 : outgoing[k])),
    );
    const properties =
      companion && hit ? stellarMerger(star, companion, energy) : { mass: star.mass + incorporated };
    const { result, captured } = predictExpansion(star, bodies, { ...star, ...properties, velocity });
    /** @type {NonNullable<import('../../types/simulation').Scenario['stellar_experiment']>['encounter']} */
    const report = {
      name: companion?.name ?? source?.name ?? 'Projétil estelar',
      fragmented,
      distanceKm,
      incorporated,
      ejected,
      energy,
    };
    if (companion) {
      const beforeK = stellarValues(star).temperature;
      report.stellar = {
        kind: companion.brown_dwarf ? 'brown-dwarf' : 'star',
        speedKms: auPerDayToKmPerSecond(terminalSpeed),
        beforeK,
        afterK: stellarValues(result).temperature,
      };
    }
    return {
      star,
      source,
      companion,
      result,
      captured,
      merger: companion && hit ? result : undefined,
      mass,
      radius,
      path,
      report,
      rocheKm,
      material,
      incoming,
      outgoing,
    };
  }

  /** @param {{start:number,closest:number,speed:number,direction:number,mu:number,momentum:number,hit:boolean}} orbit */
  function encounterArc({ start, closest, speed, direction, mu, momentum, hit }) {
    if (momentum >= start * speed)
      throw new Error('Aumente a velocidade ou reduza a folga ou o ângulo.');
    const parameter = momentum ** 2 / mu;
    const eccentricity = Math.hypot(
      parameter / start - 1,
      (momentum * Math.sqrt(speed ** 2 - (momentum / start) ** 2)) / mu,
    );
    /** @param {number} r */
    const anomaly = (r) => Math.acos(Math.max(-1, Math.min(1, (parameter / r - 1) / eccentricity)));
    const initial = anomaly(start);
    // Amostrar em raio concentra pontos no periastro sem singularidade no tiro radial.
    const path = [];
    for (let i = 0; i <= (hit ? 120 : 240); i++) {
      const u = Math.abs(i - 120) / 120;
      // Entre dois horizontes a faixa de distâncias pode cobrir muitas ordens de grandeza.
      const r =
        start > closest * 100
          ? closest * (start / closest) ** u
          : closest + (start - closest) * u ** 2;
      const theta = direction + initial + (i > 120 ? 1 : -1) * anomaly(r);
      path.push({ x: r * Math.cos(theta), y: r * Math.sin(theta), r, theta });
    }
    /** @param {number} theta @param {number} sign @returns {Vector3} */
    function velocity(theta, sign) {
      const tangent = momentum / start;
      const radial = sign * Math.sqrt(speed ** 2 - tangent ** 2);
      return [
        radial * Math.cos(theta) - tangent * Math.sin(theta),
        radial * Math.sin(theta) + tangent * Math.cos(theta),
        0,
      ];
    }
    return {
      path,
      incoming: velocity(direction, -1),
      outgoing: velocity(path[path.length - 1].theta, 1),
    };
  }

  function companionText(report, format) {
    const { kind, speedKms, beforeK, afterK } = report.stellar;
    const speed = format(speedKms) + ' km/s';
    if (!report.incorporated)
      return [
        report.name,
        'Passagem próxima',
        'Periastro a ' +
          report.distanceKm.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) +
          ' km',
        speed,
        'Sem transferência de massa',
      ].join(' · ');
    return [
      report.name,
      kind === 'brown-dwarf'
        ? afterK > beforeK
          ? 'Absorção e aquecimento ilustrativo'
          : 'Absorção'
        : 'Fusão estelar',
      speed + ' no contato',
      'Massa incorporada de ' + format(report.incorporated) + ' M☉',
      format(beforeK) + ' → ' + format(afterK) + ' K',
      format(report.energy) + ' J',
    ].join(' · ');
  }

  function setupStellarScenarios({
    $,
    field,
    state,
    aim,
    api,
    player,
    format,
    renderer,
    rgba,
  }) {
    const buttons = field('scenarios').querySelectorAll('button');
    const projectileHint = field('hint').textContent;
    const trajectory = ['speed', 'angle', 'clearance'];
    let projectileSettings;
    let companion;

    function select(id) {
      const profile = getBinaryProfiles().profiles.find((item) => item.encounter?.id === id);
      for (const button of buttons)
        button.setAttribute('aria-pressed', String(button.dataset.scenario === id));
      field('source-field').hidden = field('projectile').hidden = field('model').hidden = !!profile;
      field('profile').hidden = !profile;
      field('more-title').textContent = profile
        ? 'Direção do encontro'
        : 'Material, massa, raio e direção';
      if (profile) {
        if (!companion)
          projectileSettings = Object.fromEntries(trajectory.map((key) => [key, field(key).value]));
        const { label, mass, radius, temperature, brownDwarf } = profile;
        const name = availableCompanionName(state().bodies, label);
        companion = { name, mass, radius, temperature, ...(brownDwarf ? { brownDwarf: true } : {}) };
        field('pair').textContent = name;
        field('properties').textContent =
          format(mass) + ' M☉ · ' + format(radius) + ' R☉ · ' + format(temperature) + ' K';
        for (const key of trajectory) field(key).value = profile.encounter[key];
        field('more').open = false;
        field('fire').before(field('status'));
      } else {
        if (companion) for (const key of trajectory) field(key).value = projectileSettings[key];
        companion = undefined;
        field('more').open = !field('source').value;
        field('cancel').after(field('status'));
      }
      aim();
    }
    for (const button of buttons) button.onclick = () => select(button.dataset.scenario);
    for (const [name, clearance] of [
      ['contact', 0],
      ['pass', 2],
    ]) {
      field(name).onclick = () => {
        field('clearance').value = clearance;
        aim();
      };
    }

    function update(passing) {
      field('contact').setAttribute('aria-pressed', String(!passing));
      field('pass').setAttribute('aria-pressed', String(passing));
      field('hint').hidden = !!companion && !passing;
      field('hint').textContent = companion
        ? 'Após a passagem, a companheira segue em movimento e contribui para o fluxo nos mundos.'
        : projectileHint;
    }

    function play(encounter, data, view, cinema) {
      const { report, star, path, merger } = encounter;
      const contactAt = merger ? encounterSeconds * contactFraction : null;
      const summary = companionText(report, format);
      const heating = report.stellar.afterK > report.stellar.beforeK;
      const dwarfExplanation = heating
        ? 'A absorção da anã marrom aquece a estrela. O ganho térmico é ilustrativo.'
        : 'A luminosidade aumenta. Com a expansão da superfície emissora, a temperatura efetiva pode cair.';
      player.play({
        title: star.name + ' + ' + report.name,
        yaw: -path[0].theta + 0.15,
        view,
        cinema,
        duration: encounterSeconds,
        contactAt,
        commitAt: contactAt ?? encounterSeconds,
        disarm: !!merger,
        commit: () => api('stellar-launch', data),
        onFinish() {
          const panel = $(merger ? 'stellar-settings' : 'binary-action');
          panel.open = true;
          // Durante leaveCinema a bancada ainda está oculta. Esperar o retorno
          // da cena para posicionar a leitura abaixo da aba fixa.
          requestAnimationFrame(() => {
            if (panel.open) (merger ? $('stellar-report') : panel).scrollIntoView({ block: 'start' });
          });
        },
        draw: (ctx, width, height, seconds, camera, normal) =>
          drawEncounter(
            ctx,
            width,
            height,
            encounter,
            seconds / encounterSeconds,
            renderer,
            rgba,
            camera,
            normal,
          ),
        describe(seconds, done) {
          const merged = merger && seconds >= contactAt;
          return {
            stage: done ? 5 : seconds < 2 ? 1 : seconds < 4 ? 2 : seconds < 6 ? 3 : 4,
            description: done
              ? summary
              : !merger
                ? 'A trajetória se curva com a atração mútua. As superfícies ficam separadas.'
                : report.stellar.kind === 'brown-dwarf'
                  ? dwarfExplanation
                  : 'As fotosferas se unem. A fusão conserva a massa e o momento do par.',
            speed:
              format(report.stellar.speedKms) + (merger ? ' km/s · contato' : ' km/s · periastro'),
            material: '0 M☉',
            resultLabel: 'Massa central',
            result: format(merged ? merger.mass : star.mass) + ' M☉',
          };
        },
        replayLabel: merger ? 'Rever impacto' : 'Rever passagem',
        finishedLabel: 'Encontro concluído',
      });
    }

    return {
      select,
      update,
      play,
      get companion() {
        return companion;
      },
    };
  }

  function encounterText(report, format) {
    if (report.stellar) return companionText(report, format);
    const outcome = report.incorporated ? 'Contato e absorção' : 'Passagem próxima';
    return [
      report.name,
      outcome,
      report.fragmented ? 'Fragmentação por marés' : 'Sem fragmentação',
      'Distância mínima entre centros ' + format(report.distanceKm) + ' km',
      'Incorporada ' + format(report.incorporated / EARTH_MASS_IN_SOLAR_MASSES) + ' M⊕',
      'Ejetada ' + format(report.ejected / EARTH_MASS_IN_SOLAR_MASSES) + ' M⊕',
      'Energia ' + format(report.energy) + ' J',
    ].join(' · ');
  }

  function setupLaunch({
    $,
    state,
    api,
    refresh,
    format,
    renderer,
    rgba,
    sceneState,
    genesis,
    player,
  }) {
    const nova = setupSupernova({
      $,
      state,
      api,
      player,
      format,
      renderer,
      rgba,
    });
    const field = (name) => $('shot-' + name);
    const action = field('action');
    let encounter;
    // A distância orbital do laboratório controla também quando o painel fecha.
    // A mira e o voo compartilham um enquadramento independente.
    let view;
    const { close } = player;
    const scenarios = setupStellarScenarios({
      $,
      field,
      state,
      aim,
      api,
      player,
      format,
      renderer,
      rgba,
    });
    /** @returns {import('../../types/commands').CommandData['stellar-launch']} */
    function inputs() {
      const trajectory = {
        mode: /** @type {const} */ ('free'),
        speed: field('speed').value,
        direction: field('direction').value,
        angle: field('angle').value,
        clearance: field('clearance').value,
      };
      if (scenarios.companion) return { ...trajectory, source: '', companion: scenarios.companion };
      return {
        ...trajectory,
        source: field('source').value,
        material: field('material').value,
        mass: field('mass').value,
        radius: field('radius').value,
      };
    }
    function aim() {
      field('angle').disabled = Number(field('clearance').value) > 0;
      scenarios.update(field('angle').disabled);
      try {
        encounter = predictEncounter(state().bodies, inputs());
        field('status').textContent = 'Previsão · ' + encounterText(encounter.report, format);
        if (encounter.captured.length) {
          const names = encounter.captured.slice(0, 4).map((body) => body.name);
          field('status').textContent +=
            ' · A expansão também absorverá ' +
            names.join(', ') +
            (encounter.captured.length > 4 ? '…' : '');
        }
        if (nova.armed()) {
          if (encounter.report.incorporated) {
            const { report } = predictSupernova(encounter.result, nova.settings());
            field('status').textContent +=
              ' · Supernova no contato · ' + format(report.ejected) + ' M☉ ejetadas';
          } else field('status').textContent += ' · Sem disparo da supernova';
        }
        field('fire').disabled = field('normal').disabled = false;
        sceneState.stellarShot = {
          view,
          render(ctx, width, height, now, cinema, camera) {
            drawEncounter(ctx, width, height, encounter, null, renderer, rgba, cinema, camera);
          },
        };
      } catch (error) {
        field('fire').disabled = field('normal').disabled = true;
        field('status').textContent = error.message;
        sceneState.stellarShot = null;
      }
    }
    function choose() {
      const body = state().bodies.find((b) => b.id === field('source').value);
      field('mass').value = body ? body.mass / EARTH_MASS_IN_SOLAR_MASSES : 1;
      field('radius').value = body?.radius ?? 6371;
      field('material').value =
        body?.exoplanet_class === 'gas' || body?.radius > 20000
          ? 'gas'
          : body?.radius < 3000
            ? 'rock'
            : 'air';
    }
    action.ontoggle = () => {
      if (!action.open) {
        if (sceneState.stellarShot?.view === view && !sceneState.stellarShot?.sequence)
          sceneState.stellarShot = null;
        return;
      }
      view = { yaw: 0, pitch: Math.PI / 2, zoom: 1 };
      field('fields').hidden = field('fire').hidden = field('normal').hidden = false;
      field('cancel').textContent = 'Cancelar mira';
      const bodies = state().bodies.filter(launchable);
      field('source').replaceChildren(
        new Option('Criar projétil', ''),
        ...bodies.map((b) => new Option(b.name, b.id)),
      );
      field('source').value = bodies.find((b) => b.name === 'Júpiter')?.id ?? '';
      field('target').textContent = 'Alvo · ' + state().bodies.find((body) => body.id === 'sun').name;
      choose();
      scenarios.select('');
      action.scrollIntoView?.({ block: 'start' });
    };
    field('fields').oninput = (event) => {
      if (event.target === field('source')) {
        choose();
        if (!event.target.value) field('more').open = true;
      }
      aim();
    };
    field('cancel').onclick = close;
    function launch(cinema) {
      const data = inputs();
      const { report, star, path } = encounter;
      const hit = report.incorporated > 0;
      if (hit && nova.armed()) return nova.play(encounter, data, cinema);
      if (encounter.companion) return scenarios.play(encounter, data, view, cinema);
      const duration = encounterSeconds;
      const arrival = hit ? duration * contactFraction : duration;
      let seconds = renderer.reducedMotion ? duration : 0;
      field('status').textContent = 'Em aproximação';
      let previous = null,
        paused = false,
        slow = false,
        committed = false,
        error = '',
        caption = '';
      field('fields').hidden = field('fire').hidden = field('normal').hidden = true;
      field('cancel').textContent = 'Cancelar lançamento';
      const flight = {
        view,
        title: report.name + ' → ' + star.name,
        yaw: -path[0].theta + 0.15,
        get playing() {
          return seconds < duration;
        },
        advance(now) {
          // Uma pausa longa na renderização não deve consumir toda a aproximação.
          if (previous !== null && !paused)
            seconds = Math.min(
              duration,
              seconds + (Math.min(500, Math.max(0, now - previous)) / 1000) * (slow ? 0.25 : 1),
            );
          previous = now;
          // A câmera pode rever o encontro. Apenas o primeiro contato ou a
          // saída da trajetória autoriza a transferência de massa e momento.
          if (seconds >= arrival && !committed) {
            committed = true;
            field('cancel').textContent = 'Voltar aos experimentos';
            api('stellar-launch', data)
              .then(() => {
                if (sceneState.stellarPreview) refresh();
              })
              .catch((reason) => {
                error = reason.message;
                field('status').textContent = error;
              });
          }
          return { seconds, contact: hit && seconds >= arrival ? seconds - arrival : null };
        },
        render(ctx, width, height, now, camera, normal) {
          if (!camera) flight.advance(now);
          caption = drawEncounter(
            ctx,
            width,
            height,
            encounter,
            seconds / duration,
            renderer,
            rgba,
            camera,
            normal,
          );
          if (!camera)
            field('status').textContent =
              error || (committed ? encounterText(report, format) : caption);
        },
        leaveCinema() {
          paused = slow = false;
          previous = null;
          if (committed) close();
        },
        pause() {
          if (seconds === duration) flight.replay();
          else paused = !paused;
        },
        changeSpeed() {
          if (seconds === duration) genesis.close();
          else slow = !slow;
        },
        replay() {
          seconds = 0;
          previous = null;
          paused = false;
        },
        panel(manual) {
          const finished = seconds >= duration;
          const stage = finished
            ? 5
            : seconds >= arrival
              ? 4
              : seconds >= arrival * 0.72
                ? 3
                : seconds >= arrival * 0.36
                  ? 2
                  : 1;
          const put = (key, text) => {
            const element = $('genesis-' + key);
            if (element.textContent !== text) element.textContent = text;
          };
          $('genesis').setAttribute('data-phase', '0' + stage);
          $('genesis').setAttribute('data-replay', 'false');
          for (let i = 1; i <= 5; i++)
            $('genesis-step-' + i).setAttribute('data-active', String(i <= stage));
          put('number', '0' + stage + ' / 05');
          put('clock', seconds.toFixed(1).replace('.', ',') + ' s');
          put('phase', caption);
          put(
            'description',
            error ||
              (seconds >= arrival
                ? encounterText(report, format)
                : 'Arraste para girar a câmera. Use a roda para aproximar ou afastar.'),
          );
          put('speed', data.speed + ' km/s · lançamento');
          put('material', format(seconds >= arrival ? report.ejected / EARTH_MASS_IN_SOLAR_MASSES : 0) + ' M⊕');
          put('moons', format(seconds >= arrival ? report.incorporated / EARTH_MASS_IN_SOLAR_MASSES : 0) + ' M⊕');
          put('camera', manual ? 'Câmera livre' : 'Câmera de cinema');
          $('genesis-camera').setAttribute('aria-pressed', String(!manual));
          put('pause', finished ? 'Concluído' : paused ? '▶ Continuar' : 'Ⅱ Pausar');
          $('genesis-pause').disabled = finished;
          $('genesis-evolve').hidden = false;
          $('genesis-evolve').disabled = false;
          put(
            'evolve',
            finished ? 'Voltar ao laboratório' : slow ? 'Velocidade normal' : 'Câmera lenta · 0,25×',
          );
          put(
            'timescale',
            finished ? 'Encontro concluído' : slow ? 'Câmera lenta' : 'Tempo cinematográfico',
          );
          $('genesis-replay').hidden = !finished;
          put('replay', hit ? '↺ Rever impacto' : '↺ Rever passagem');
        },
      };
      sceneState.stellarShot = flight;
      if (cinema) genesis.startStellar(flight);
    }
    field('fire').onclick = () => launch(true);
    field('normal').onclick = () => launch(false);
  }

  const collapseSeconds = 8;
  const turn$2 = 2 * Math.PI;

  function drawMatter(ctx, body, radius, seconds, view, renderer, rgba, width, height) {
    if (radius < 0.5) return;
    const pitch = view.pitch;
    function surface() {
      if (!renderer.available) return false;
      return renderer.draw(ctx, body, 0, 0, radius, {
        yaw: view.yaw + seconds * 0.18,
        pitch,
        roll: 0,
        zoom: 1,
        now: seconds * 1000,
        time: 0,
        cinematic: true,
        viewport: [width, height],
      });
    }

    drawStellarFrame(ctx, body, rgba, 0, 0, radius, [width, height], surface, null, seconds);
    if (!renderer.available) {
      const gas = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
      gas.addColorStop(0, '#fffde4de');
      gas.addColorStop(0.78, '#ffb449aa');
      gas.addColorStop(1, '#fe6c29a8');
      ctx.fillStyle = gas;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, turn$2);
      ctx.fill();
    }
  }

  // Trajetórias paramétricas em espiral. O tempo é o do filme, inclusive ao
  // rever o evento. A projeção da matéria não participa do teste de captura.
  function swirl(ctx, radius, seconds, yaw, pitch, amount) {
    if (amount <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.rotate(-0.22);
    ctx.scale(radius, radius * (0.43 + 0.48 * Math.abs(Math.sin(pitch))));
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 2.15);
    glow.addColorStop(0, '#ffe39dc4');
    glow.addColorStop(0.28, '#ff862063');
    glow.addColorStop(0.55, '#eb47211e');
    glow.addColorStop(1, '#f73f0000');
    ctx.globalAlpha = amount;
    ctx.fillStyle = glow;
    ctx.fillRect(-2.15, -2.15, 4.3, 4.3);
    // O raio diminui enquanto o plasma gira. A dispersão angular independente
    // do raio mantém a espiral contínua ao girar a câmera.
    for (let i = 1; i <= 410; i++) {
      const u = (i * 0.754877666 + 2 - seconds * 0.19) % 1;
      const orbit = 0.38 + u * 1.85;
      const scatter = Math.sin(i * 17.58) * 0.66 + Math.sin(i * 13.277) * 0.33;
      const angle = ((i % 3) * turn$2) / 3 + scatter + yaw + seconds * 1.4 - 5.8 * Math.log(orbit);
      const slope = 1 + 0.14 * Math.sin(i * 23);
      const haze = i % 5 === 0;
      ctx.strokeStyle = i % 4 ? '#ff661b' : '#ffe6b2';
      ctx.lineWidth = haze ? 0.087 : 0.003 + (i % 9) * 0.0017;
      ctx.globalAlpha = amount * ease(u / 0.16) * (1 - u) ** 1.6 * (haze ? 0.11 : 0.95);
      if (ctx.globalAlpha < 0.004) continue;
      const arc = 0.96 - u * 0.75;
      const end = orbit * (0.84 + u * 0.125);
      const mid = ((orbit + end) * 0.5) / Math.cos(arc * 0.5);
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * orbit, Math.sin(angle) * orbit * slope);
      ctx.quadraticCurveTo(
        Math.cos(angle + arc * 0.5) * mid,
        Math.sin(angle + arc * 0.5) * mid * slope,
        Math.cos(angle + arc) * end,
        Math.sin(angle + arc) * end * slope,
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCollapse(ctx, width, height, seconds, camera, star, renderer, rgba) {
    const { y, radius: base, yaw, pitch } = camera;
    const shrink = ease((seconds - 0.6) / 4.6);
    const reveal = ease((seconds - 4.1) / 1.6);
    const plasma = ease(seconds / 2.9) * (1 - ease((seconds - 5.1) / 2.9));
    ctx.save();
    ctx.translate(width / 2, y);
    const radius = base * (1 - 0.98 * shrink);
    if (reveal < 1) {
      ctx.save();
      ctx.rotate(-shrink * seconds * 0.4);
      drawMatter(ctx, star, radius, seconds, camera, renderer, rgba, width, height);
      ctx.restore();
    }
    swirl(ctx, base * (1 - 0.29 * shrink), seconds, yaw, pitch, plasma);
    if (reveal > 0) {
      const core = base * 0.51 * reveal;
      ctx.save();
      ctx.scale(core, core);
      // O anel transitório usa plasma da própria estrela. Ao fim, não sobra disco.
      drawBlackHoleLight(ctx, core, seconds, star.mass * 0.02 * plasma ** 8, yaw, pitch);
      ctx.restore();
    }
    ctx.restore();
    return seconds < 2
      ? 'Contração da estrela'
      : seconds < 4
        ? 'Rotação do plasma'
        : seconds < 6
          ? 'Distorção da luz'
          : seconds < collapseSeconds
            ? 'Formação do horizonte'
            : 'Buraco negro';
  }

  const outcomes = {
    capture: 'Captura direta',
    disruption: 'Fragmentação por marés',
    merger: 'Fusão de buracos negros',
    flyby: 'Passagem próxima · órbita ligada',
    escape: 'Ejeção · trajetória de escape',
  };
  const mergerModel =
    'Fusão aproximada ao toque dos horizontes. Somamos as massas e o momento, sem perdas por ondas gravitacionais.';

  function massText(value, format) {
    return value > 0 && value < 0.01
      ? format(value / EARTH_MASS_IN_SOLAR_MASSES) + ' M⊕'
      : format(value) + ' M☉';
  }

  function blackHoleText(report, format) {
    const label = report.name + ' · ' + outcomes[report.outcome];
    if (report.outcome === 'merger') return label + ' · ' + mergerModel;
    if (!report.captured && !report.ejected) return label + ' · Sem transferência de massa';
    return (
      label +
      ' · Capturada ' +
      massText(report.captured, format) +
      ' · Ejetada ' +
      massText(report.ejected, format)
    );
  }

  function setupBlackHoleLab({
    $,
    state,
    api,
    format,
    player,
    renderer,
    rgba,
    inputs,
    advance,
  }) {
    const field = (name) => $('hole-' + name);
    const center = () => state().bodies.find((body) => body.id === 'sun');
    function inventory(body) {
      const collapse = field('collapse');
      collapse.hidden = body.id !== 'sun' || body.kind !== 'black_hole' || center().kind !== 'star';
      collapse.disabled = $('stellar-apply').disabled;
      $('stellar-apply').textContent = collapse.hidden
        ? 'Aplicar experimento'
        : 'Aplicar instantaneamente';
      field('inventory').hidden = body.kind !== 'black_hole' || body !== center();
      if (field('inventory').hidden) return;
      const { core, stream, disk } = accretionAt(body, state().time);
      field('source').textContent = body.accretion
        ? 'Última captura · ' + body.accretion.source
        : 'Sem matéria no disco';
      field('core').textContent = format(core) + ' M☉';
      field('disk').textContent = massText(disk, format);
      field('stream').textContent = massText(stream, format);
      field('radius').textContent = format(body.radius) + ' km';
      field('steps').hidden = !body.accretion;
    }
    field('step').onclick = () => advance(10, field('steps'));
    field('drain').onclick = () => advance(60, field('steps'));

    field('collapse').onclick = () => {
      try {
        const data = inputs();
        const star = center();
        const { result } = predictExperiment(star, state().bodies, data, state().time);
        const mass = format(result.mass) + ' M☉';
        player.play({
          title: star.name + ' · Colapso em buraco negro',
          yaw: 0,
          view: { yaw: 0, pitch: 0.88, zoom: 1 },
          cinema: true,
          duration: collapseSeconds,
          contactAt: null,
          commitAt: collapseSeconds,
          commit: () => api('stellar', data),
          draw: (ctx, width, height, seconds, camera) =>
            drawCollapse(ctx, width, height, seconds, camera, star, renderer, rgba),
          describe: (seconds, done) => ({
            stage: done ? 5 : seconds < 2 ? 1 : seconds < 4 ? 2 : seconds < 6 ? 3 : 4,
            description: done
              ? 'Horizonte de ' +
                format(result.radius) +
                ' km · Emissão estelar nula. A posição e a velocidade foram preservadas.'
              : 'O plasma acompanha a contração. A luz de fundo se curva junto ao horizonte.',
            speed: 'Massa final · ' + mass,
            material: '0 M☉',
            resultLabel: 'Horizonte',
            result: format(result.radius) + ' km',
          }),
          replayLabel: 'Rever colapso',
          finishedLabel: 'Colapso concluído',
        });
      } catch (error) {
        $('stellar-warning').textContent = error.message;
      }
    };

    return { inventory };
  }

  // O cinema e a bancada compartilham o relógio de apresentação. A câmera e
  // o replay nunca enviam um segundo comando para o motor da simulação.
  function createStellarPlayer({
    $,
    state,
    isPrimary,
    sceneState,
    genesis,
    renderer,
    refresh,
  }) {
    const field = (name) => $('nova-' + name);
    function showActions() {
      const kind = isPrimary() && state()?.bodies.find((body) => body.id === 'sun')?.kind;
      const playing = sceneState.stellarShot?.sequence;
      $('stellar-settings').hidden = !!playing;
      $('binary-action').hidden = !!playing || !kind;
      $('nova-action').hidden = $('shot-action').hidden = playing || kind !== 'star';
    }
    function close() {
      field('player').hidden = true;
      for (const name of ['pause', 'slow', 'skip', 'back']) field(name).onclick = null;
      field('action').open = $('shot-action').open = false;
      $('binary-action').open = $('kilo-action').open = false;
      sceneState.stellarShot = null;
      showActions();
    }
    function play({
      title,
      yaw,
      view,
      cinema,
      duration,
      contactAt,
      commitAt,
      commit,
      disarm = true,
      replayOnly = false,
      draw,
      describe,
      onFinish,
      replayLabel,
      finishedLabel,
    }) {
      // Com movimento reduzido, só iniciar o filme por pedido de repetição.
      let seconds = renderer.reducedMotion && !replayOnly ? duration : 0;
      let previous = null,
        paused = false,
        slow = false,
        committed = replayOnly,
        caption = '',
        error = '';
      function commitIfReady() {
        if (seconds < commitAt || committed || sceneState.stellarShot !== flight) return;
        committed = true;
        commit()
          .then(() => {
            if (disarm) field('armed').checked = false;
            if (sceneState.stellarPreview) refresh();
          })
          .catch((reason) => {
            error = reason.message;
            seconds = duration;
          });
      }
      function returnToLab() {
        close();
        if (committed && !error) onFinish?.();
      }
      const flight = {
        sequence: true,
        view,
        title,
        yaw,
        playing: true,
        advance(now) {
          if (previous !== null && !paused)
            seconds = Math.min(
              duration,
              seconds + (Math.max(0, now - previous) / 1000) * (slow ? 0.25 : 1),
            );
          previous = now;
          commitIfReady();
          return {
            seconds,
            contact: contactAt == null || seconds < contactAt ? null : seconds - contactAt,
          };
        },
        render(ctx, width, height, now, camera, normal) {
          if (!camera) flight.advance(now);
          caption = draw(ctx, width, height, seconds, camera, normal);
          if (!camera) flight.panel(false);
        },
        leaveCinema: returnToLab,
        cancel: close,
        pause() {
          if (seconds < duration) paused = !paused;
        },
        changeSpeed() {
          if (seconds === duration) genesis.close();
          else slow = !slow;
        },
        replay() {
          if (seconds < duration) {
            seconds = duration;
            commitIfReady();
            return;
          }
          seconds = 0;
          previous = null;
          paused = false;
        },
        panel(manual) {
          const done = seconds === duration;
          const info = describe(seconds, done);
          const pause = paused ? '▶ Continuar' : 'Ⅱ Pausar';
          const speed = slow ? 'Velocidade normal' : 'Câmera lenta · 0,25×';
          const skip = done ? '↺ ' + replayLabel : 'Pular ao resultado';
          function put(id, text) {
            if ($(id).textContent !== text) $(id).textContent = text;
          }
          if (!cinema) {
            const detail = done ? info.description : info.clock;
            put('nova-status', error || caption + (detail ? ' · ' + detail : ''));
            field('pause').hidden = field('slow').hidden = done;
            put('nova-pause', pause);
            put('nova-slow', speed);
            put('nova-skip', skip);
            put('nova-back', committed ? 'Voltar aos experimentos' : 'Cancelar');
            return;
          }
          const stage = info.stage;
          $('genesis').setAttribute('data-phase', '0' + stage);
          $('genesis').setAttribute('data-replay', 'false');
          for (let i = 1; i <= 5; i++)
            $('genesis-step-' + i).setAttribute('data-active', String(i <= stage));
          put('genesis-number', '0' + stage + ' / 05');
          put('genesis-clock', info.clock ?? seconds.toFixed(1).replace('.', ',') + ' s');
          put('genesis-phase', caption);
          put('genesis-description', error || info.description);
          put('genesis-speed', info.speed);
          put('genesis-material', info.material);
          put('genesis-result-label', info.resultLabel);
          put('genesis-moons', info.result);
          put('genesis-camera', manual ? 'Câmera livre' : 'Câmera de cinema');
          $('genesis-camera').setAttribute('aria-pressed', String(!manual));
          put('genesis-pause', done ? 'Concluído' : pause);
          $('genesis-pause').disabled = done;
          $('genesis-evolve').hidden = $('genesis-evolve').disabled = false;
          put('genesis-evolve', done ? 'Voltar ao laboratório' : speed);
          put(
            'genesis-timescale',
            done ? finishedLabel : slow ? 'Câmera lenta' : 'Tempo cinematográfico',
          );
          $('genesis-replay').hidden = false;
          put('genesis-replay', skip);
        },
      };
      sceneState.stellarShot = flight;
      showActions();
      field('player').hidden = cinema;
      field('pause').onclick = flight.pause;
      field('slow').onclick = flight.changeSpeed;
      field('skip').onclick = flight.replay;
      field('back').onclick = returnToLab;
      commitIfReady();
      if (cinema) genesis.startStellar(flight);
      else field('player').scrollIntoView?.({ block: 'nearest' });
    }
    return { play, close, showActions };
  }

  /** @import {StellarFront} from '../../types/simulation' */

  // Duas componentes inspiradas em GW170817. Os máximos e a forma da curva
  // são aproximações bolométricas, não filtros fotométricos. A largura cresce
  // com a raiz da massa, a integral com a massa. Ver docs/astronomia/quilonova.md.
  const referenceEjecta = 0.05;
  const blueComponent = { peakDays: 0.55, peakWatts: 4.7e34 };
  const redComponent = { peakDays: 3.5, peakWatts: 6e33 };
  /** @param {number} ejected Massa total ejetada em M☉. */
  const kilonovaScale = (ejected) => Math.sqrt(ejected / referenceEjecta);
  /** @param {number} ejected */
  const lightDurationDays = (ejected) => 60 * kilonovaScale(ejected);

  /** @param {number} ejected
   * @param {number} days Idade da emissão em dias. */
  function kilonovaPower(ejected, days) {
    const scale = kilonovaScale(ejected);
    /** @param {typeof blueComponent} component */
    const power = ({ peakDays, peakWatts }) => {
      const x = days / (peakDays * scale);
      return peakWatts * scale * x * Math.exp(1 - x);
    };
    if (days <= 0 || days >= lightDurationDays(ejected)) return { blue: 0, red: 0, total: 0 };
    const blueW = power(blueComponent);
    const redW = power(redComponent);
    return { blue: blueW, red: redW, total: blueW + redW };
  }

  /** @param {StellarFront} front */
  const area = (front) => 4 * Math.PI * (front.distance_au * METERS_PER_AU) ** 2;

  /** Fluxo instantâneo em W/m² com atraso de propagação até o mundo.
   * @param {StellarFront[] | undefined} fronts
   * @param {number} time */
  function kilonovaFlux(fronts, time) {
    let flux = 0;
    for (const front of fronts ?? []) {
      if (front.kind === 'kilonova')
        flux += kilonovaPower(front.ejected, time - front.radiation_at).total / area(front);
    }
    return flux;
  }

  const events = {
    source: 'Alteração da fonte',
    supernova: 'Supernova',
    kilonova: 'Fusão de estrelas de nêutrons',
    radiation: 'Chegada da radiação',
    matter: 'Frente de matéria',
    escape: 'Expulsão da órbita',
    capture: 'Retorno à órbita',
    orbit: 'Mudança orbital',
    freeze: 'Água congelada',
    thaw: 'Degelo',
    evaporation: 'Evaporação da água',
    condensation: 'Condensação da água',
    melting: 'Fusão da crosta',
    solidification: 'Solidificação da crosta',
    gasEscape: 'Início da perda de gases',
    airLoss: 'Perda do ar seco',
    extinction: 'Extinção da civilização',
    rings: 'Anéis dispersos',
    belt: 'Cinturão de detritos',
    fragmentation: 'Lua fragmentada',
  };
  const labels = {
    temperature_k: 'Temperatura',
    pressure_bar: 'Pressão total',
    dry_pressure_bar: 'Pressão seca',
    liquid_liters: 'Líquido',
    ice_liters: 'Gelo',
    vapor_liters: 'Vapor',
    melt_fraction: 'Rocha fundida',
    habitability: 'Habitabilidade',
    population: 'População',
    distance_au: 'Distância',
    central_mass: 'Massa central',
    ejected: 'Massa ejetada',
    light_received: 'Luz da quilonova',
    flux: 'Fluxo',
    eccentricity: 'Excentricidade',
    energy_km2_s2: 'Energia orbital por massa',
    unbound: 'Órbita',
    rings: 'Anéis',
    lost_dry_kg: 'Gás perdido',
    lost_water_kg: 'Água perdida',
    radiation_j_m2: 'Radiação',
    matter_j_m2: 'Energia da frente',
    debris_kg: 'Detritos',
    moon_kg: 'Massa da lua',
  };
  const units = {
    pressure_bar: 'bar',
    dry_pressure_bar: 'bar',
    liquid_liters: 'L',
    ice_liters: 'L',
    vapor_liters: 'L',
    distance_au: 'UA',
    central_mass: 'M☉',
    ejected: 'M☉',
    flux: 'W/m²',
    energy_km2_s2: 'km²/s²',
    radiation_j_m2: 'J/m²',
    matter_j_m2: 'J/m²',
    lost_dry_kg: 'kg',
    lost_water_kg: 'kg',
    debris_kg: 'kg',
    moon_kg: 'kg',
  };
  function item(tag, text) {
    const element = document.createElement(tag);
    element.textContent = text;
    return element;
  }

  function surfaceState(reading) {
    const { climate, effects } = reading;
    if (climate.model === 'giant') return climate.phase;
    if (climate.melt_fraction >= 1) return 'Oceano de magma';
    if (climate.melt_fraction > 0) return 'Fusão parcial';
    if (climate.ice_liters) return 'Água congelada';
    if (climate.liquid_liters) return 'Água líquida';
    if (climate.vapor_liters) return 'Água em vapor';
    if (effects.lost_water_kg) return 'Água perdida';
    return effects.resurfaced ? 'Crosta solidificada' : 'Superfície seca';
  }

  const population = new Intl.NumberFormat('pt-BR', {
    notation: 'compact',
    maximumFractionDigits: 2,
  });

  function setupStellarEffects({ field, update, measure, temperature }) {
    const modes = ['climate', 'effects', 'history'];
    let mode = 'climate';
    const archive = field('history-world');
    let archiveKey;
    let timelineKey;
    const duration = (days) => {
      const seconds = days * SECONDS_PER_DAY;
      if (seconds < 60) return measure(seconds) + ' s';
      if (seconds < 3600) return measure(seconds / 60) + ' min';
      if (days < 1) return measure(seconds / 3600) + ' h';
      return measure(days) + ' d';
    };
    function value(key, n) {
      if (key === 'temperature_k') return temperature(n);
      if (key === 'unbound') return n ? 'Em fuga' : 'Ligada';
      if (key === 'light_received') return n ? 'Chegou' : 'Em trânsito';
      if (key === 'rings') return n ? 'Intactos' : 'Dispersos';
      if (key === 'melt_fraction') return measure(n * 100) + '%';
      if (key === 'habitability') return measure(n) + '%';
      if (key === 'population') return population.format(Math.floor(n));
      return measure(n) + (units[key] ? ' ' + units[key] : '');
    }

    for (const name of modes)
      field(name + '-tab').onclick = () => {
        mode = name;
        update();
        field('measurement').scrollIntoView({ block: 'start' });
      };
    archive.onchange = update;

    function showHistory(world, reading) {
      const { effects, exposure } = reading;
      const { fragments } = effects;
      field('archive').hidden = !fragments.length;
      const key = JSON.stringify([world.id, ...fragments.map((moon) => moon.id)]);
      if (key !== archiveKey) {
        const chosen = archive.value;
        archiveKey = key;
        archive.replaceChildren(
          new Option(world.name, world.id),
          ...fragments.map((moon) => new Option(moon.name + ' · fragmentada', moon.id)),
        );
        if (fragments.some((moon) => moon.id === chosen)) archive.value = chosen;
      }
      const target = fragments.find((moon) => moon.id === archive.value) ?? effects;
      // Não fechar uma comparação expandida enquanto o relógio atualiza o painel.
      const since = target.since ?? exposure.since;
      const nextKey = JSON.stringify([archive.value, since, target.history]);
      if (timelineKey === nextKey) return;
      timelineKey = nextKey;
      field('history-hint').textContent = target.history.length
        ? 'Tempo desde o início da medição. Abra um evento para comparar os valores.'
        : 'Ainda não houve mudanças registradas.';
      const open = new Set(
        Array.from(field('events').querySelectorAll('details[open]'), (entry) => entry.dataset.key),
      );
      const entries = target.history.map((event) => {
        const li = document.createElement('li');
        li.dataset.event = event.type;
        const details = document.createElement('details');
        details.dataset.key = JSON.stringify([archive.value, event.time, event.type, event.source]);
        details.open = open.has(details.dataset.key);
        const summary = document.createElement('summary');
        summary.append(
          item('strong', events[event.type] + (event.source ? ' · ' + event.source : '')),
          item('span', '+' + duration(Math.max(0, event.time - since))),
        );
        details.append(summary);
        for (const [key, [before, after]] of Object.entries(event.changes)) {
          const change = document.createElement('div');
          change.append(
            item('span', labels[key]),
            item('span', value(key, before) + ' → ' + value(key, after)),
          );
          details.append(change);
        }
        li.append(details);
        return li;
      });
      field('events').replaceChildren(...entries);
    }

    function showFronts(world, reading, snapshot) {
      const front = reading.effects.fronts.at(-1);
      field('arrivals').hidden = field('quarter-hour').hidden = !front;
      field('front-detail').textContent = '';
      if (!front) return;
      const kilonova = front.kind === 'kilonova';
      field('arrival-title').textContent = kilonova
        ? 'Chegadas da quilonova'
        : 'Chegadas da supernova';
      field('arrival-matter').textContent = kilonova ? 'Rápida' : 'Matéria';
      field('arrival-slow').hidden = !kilonova;
      const time = snapshot.time;
      const phase = (at, passed) =>
        passed ? '✓ há ' + duration(Math.max(0, time - at)) : 'em ' + duration(at - time);
      field('front-detail').textContent =
        'Luz ' +
        phase(front.radiation_at, front.stage >= 1) +
        (kilonova ? ' · Rápida ' : ' · Matéria ') +
        phase(front.matter_at, front.stage >= 2) +
        (kilonova ? ' · Lenta ' + phase(front.slow_at, front.stage === 3) : '');
      const rows = snapshot.bodies
        .filter((body) => body.kind === 'planet' || body === world)
        .map((body) => ({ body, arrival: body.environment?.stellar_effects?.fronts.at(-1) }))
        .filter(({ arrival }) => arrival?.emitted === front.emitted && arrival.kind === front.kind)
        .sort((a, b) => a.arrival.matter_at - b.arrival.matter_at)
        .map(({ body, arrival }) => {
          const row = document.createElement('tr');
          row.append(item('td', body.name));
          const times = [arrival.radiation_at, arrival.matter_at];
          if (kilonova) times.push(arrival.slow_at);
          for (const at of times) {
            const cell = item('td', (at <= time ? '✓ ' : '') + duration(at - arrival.emitted));
            if (at <= time) cell.dataset.arrived = 'true';
            row.append(cell);
          }
          return row;
        });
      field('arrival-note').textContent = kilonova
        ? 'Tempo desde a fusão. A matéria viaja a 30% e 10% da velocidade da luz. ✓ indica que já chegou.'
        : 'Tempo desde a explosão, pela distância na emissão. ✓ indica que já chegou.';
      field('fronts').replaceChildren(...rows);
    }

    function showWorld(world, reading, time) {
      const { climate, orbit, effects, values } = reading;
      const giant = climate.model === 'giant';
      field('surface-state').textContent = surfaceState(reading);
      field('world-temp').textContent = temperature(values.temperature_k);
      const orbitDescription =
        world.kind === 'moon'
          ? 'Lua'
          : effects.unbound_since !== null
            ? 'Mundo errante há ' + duration(time - effects.unbound_since)
            : 'Órbita ligada';
      const reference = reading.orbitalReference;
      const origin = !reference
        ? 'do centro'
        : reference === 'baricentro'
          ? 'do baricentro'
          : 'de ' + reference;
      field('orbit-state').textContent =
        orbitDescription + (orbit ? ' · ' + measure(orbit.distance_au) + ' UA ' + origin : '');
      field('water').hidden = !climate.water_liters;
      if (climate.water_liters) {
        const shares = [values.liquid_liters, values.ice_liters, values.vapor_liters].map(
          (amount) => (100 * amount) / climate.water_liters,
        );
        shares.forEach(
          (percent, index) => (field('water-bar').children[index].style.width = percent + '%'),
        );
        field('water-key').replaceChildren(
          ...['Líquido', 'Gelo', 'Vapor'].map((label, i) =>
            item('span', label + ' ' + Math.round(shares[i]) + '%'),
          ),
        );
      }
      const life =
        values.population >= 1
          ? 'População · ' + value('population', values.population)
          : effects.initial.population >= 1 ||
              effects.history.some((event) => event.type === 'extinction')
            ? 'Civilização extinta'
            : 'Sem civilização';
      field('life').textContent =
        life + ' · Habitabilidade ' + value('habitability', values.habitability);
      const count = effects.fragments.length;
      const mass = effects.fragments.reduce((sum, moon) => sum + moon.mass_kg, 0);
      field('belt').textContent = [
        effects.rings_dispersed ? 'Anéis dispersos' : '',
        count
          ? 'Cinturão de ' + count + (count === 1 ? ' lua' : ' luas') + ' · ' + measure(mass) + ' kg'
          : '',
      ]
        .filter(Boolean)
        .join(' · ');
      if (mode === 'history') return;
      field('limits').hidden = !climate.outside;
      const fields = ['temperature_k'];
      if (!giant) fields.push('dry_pressure_bar', 'pressure_bar', 'melt_fraction');
      if (!giant && (climate.water_liters || effects.lost_water_kg))
        fields.push('liquid_liters', 'ice_liters', 'vapor_liters');
      fields.push('habitability', 'population');
      if (orbit) fields.push('distance_au');
      if (orbit?.eccentricity != null) fields.push('eccentricity', 'energy_km2_s2');
      const rows = fields.map((key) => {
        const row = document.createElement('tr');
        const current = values[key] ?? orbit?.[key];
        row.append(
          item('td', labels[key]),
          item('td', value(key, effects.initial[key])),
          item('td', value(key, current)),
        );
        return row;
      });
      field('world-values').replaceChildren(...rows);
      field('escape').textContent =
        effects.lost_dry_kg || effects.lost_water_kg
          ? 'Perda para o espaço · ' +
            measure(effects.lost_dry_kg) +
            ' kg de ar seco e ' +
            measure(effects.lost_water_kg) +
            ' kg de água.'
          : '';
    }

    return function show(world, reading, snapshot, editing) {
      if (!snapshot.stellar_experiment && !reading?.effects) mode = 'climate';
      const available = !editing && !!reading?.effects;
      const selected = available ? mode : 'climate';
      field('views').hidden = !available;
      for (const name of modes)
        field(name + '-tab').setAttribute('aria-pressed', String(selected === name));
      const focused = selected !== 'climate';
      field('temperature-card').hidden = focused;
      field('world-report').hidden = !focused;
      field('effects').hidden = selected !== 'effects';
      field('history').hidden = selected !== 'history';
      field('planet-table').hidden = focused;
      if (available) showFronts(world, reading, snapshot);
      else field('arrivals').hidden = field('quarter-hour').hidden = true;
      if (focused) showWorld(world, reading, snapshot.time);
      if (selected === 'history') showHistory(world, reading);
      return focused;
    };
  }

  const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
  const signed = new Intl.NumberFormat('pt-BR', {
    maximumFractionDigits: 2,
    signDisplay: 'exceptZero',
  });
  const compact = new Intl.NumberFormat('pt-BR', {
    notation: 'scientific',
    maximumFractionDigits: 2,
  });

  function measure(value) {
    return Math.abs(value) >= 1e5 || (value && Math.abs(value) < 0.01)
      ? compact.format(value)
      : decimal.format(value);
  }
  const temperature = (kelvin) => measure(kelvin - 273.15) + ' °C';
  const duration = (days) => {
    const value = measure(days);
    return value + (value === '1' ? ' dia' : ' dias');
  };

  function drawHistory(field, reading, time) {
    const { history, exposure, climate } = reading;
    const since = exposure?.since ?? history[0]?.time ?? time;
    const samples = history.filter((sample) => sample.time >= since && sample.time < time);
    // O histórico climático é circular. Evitar uma reta entre o início do
    // experimento e o primeiro ponto que sobreviveu à janela de 180 amostras.
    if (
      exposure &&
      since < time &&
      (!samples.length || samples[0].time > since) &&
      (history.length < 180 || history[0].time < since)
    )
      samples.unshift({ time: since, temperature_k: exposure.initial_temperature_k });
    const chart = field('curve');
    chart.toggleAttribute('hidden', !samples.length);
    if (!samples.length) return;
    samples.push({ time, temperature_k: climate.temperature_k });
    const span = time - samples[0].time;
    const values = samples.map((sample) => sample.temperature_k);
    const maximum = Math.max(...values);
    const minimum = Math.min(...values);
    // Manter pelo menos um décimo de grau no eixo para que o arredondamento
    // não transforme uma variação imperceptível numa diagonal de ponta a ponta.
    const padding = Math.max(0, 0.1 - (maximum - minimum)) / 2;
    const high = maximum + padding;
    const low = minimum - padding;
    const y = (value) => 8 + (50 * (high - value)) / (high - low);
    const line = samples
      .map((sample) => {
        const x = 4 + (177 * (sample.time - samples[0].time)) / span;
        return x.toFixed(2) + ' ' + y(sample.temperature_k).toFixed(2);
      })
      .join(' L');
    field('line').setAttribute('d', 'M' + line);
    field('area').setAttribute('d', 'M' + line + ' V63 H4 Z');
    field('last').setAttribute('cy', y(climate.temperature_k));
    field('high').textContent = temperature(high);
    field('low').textContent = temperature(low);
    field('window').textContent = 'Há ' + duration(span);
    chart.setAttribute(
      'aria-label',
      'Temperatura em ' +
        duration(span) +
        ', de ' +
        temperature(values[0]) +
        ' a ' +
        temperature(climate.temperature_k) +
        '. Mínima de ' +
        temperature(minimum) +
        ' e máxima de ' +
        temperature(maximum) +
        '.',
    );
  }

  function showTemperature(field, reading, time, editing) {
    const { climate, exposure } = reading;
    const current = climate.temperature_k;
    const difference = climate.equilibrium_k - current;
    const steady = Math.abs(difference) < 0.01;
    field('temperature-card').dataset.trend = steady ? 'steady' : difference > 0 ? 'hot' : 'cold';
    field('current').textContent = temperature(current);
    field('trend').textContent = steady
      ? 'Estável'
      : difference > 0
        ? editing
          ? 'Vai aquecer'
          : 'Aquecendo'
        : editing
          ? 'Vai resfriar'
          : 'Resfriando';
    field('change').textContent = exposure
      ? temperature(exposure.initial_temperature_k) +
        ' no início · ' +
        signed.format(current - exposure.initial_temperature_k) +
        ' °C em ' +
        duration(time - exposure.since)
      : climate.model === 'giant'
        ? 'Temperatura atual a 1 bar'
        : 'Temperatura média atual';
    field('target-label').textContent = editing ? 'Equilíbrio previsto' : 'Equilíbrio';
    field('equilibrium').textContent = temperature(climate.equilibrium_k);
    field('absorbed').textContent = measure(climate.absorbed_flux_w_m2) + ' W/m²';
    field('interior').hidden = climate.model !== 'giant';
    if (climate.model === 'giant')
      field('internal').textContent = measure(climate.internal_flux_w_m2) + ' W/m²';
    drawHistory(field, reading, time);
  }

  function setupStellarEnergy({ field, state, row, update, advance, kinds }) {
    const panel = field('energy');
    const select = field('world');
    const lab = getLab();
    const showEffects = setupStellarEffects({ field, update, measure, temperature });
    let optionsKey;
    let worldView;
    panel.ontoggle = () => {
      if (!panel.open) return;
      update();
      panel.scrollIntoView({ block: 'start' });
    };
    field('follow').onclick = () => {
      field('settings').open = panel.open = true;
      field('effects-tab').click();
    };
    select.onchange = update;
    field('quarter-hour').onclick = () => advance(15 / (24 * 60));
    field('day').onclick = () => advance(1);
    field('month').onclick = () => advance(30);

    function chooseWorld(bodies) {
      const worlds = bodies.filter(
        (b) => b.kind === 'planet' || (b.kind === 'moon' && lab.supported(b)),
      );
      const key = JSON.stringify(worlds.map((b) => [b.id, b.name, b.parent]));
      // Conservar o foco e a seleção nas atualizações periódicas da bancada.
      if (key !== optionsKey) {
        optionsKey = key;
        const chosen =
          worlds.find((b) => b.id === select.value) ??
          worlds.find((b) =>
            b.environment?.stellar_effects?.fragments.some((moon) => moon.id === select.value),
          ) ??
          worlds.find((b) => b.name === 'Terra') ??
          worlds[0];
        const names = new Map(bodies.map((b) => [b.id, b.name]));
        select.replaceChildren(
          ...worlds.map((b) => {
            const parent = b.kind === 'moon' && names.get(b.parent);
            return new Option(parent ? b.name + ' · ' + parent : b.name, b.id);
          }),
        );
        if (chosen) select.value = chosen.id;
      }
      return worlds.find((b) => b.id === select.value);
    }

    function showSources(reading, editing) {
      const { rows, past, total, exposure } = reading;
      const measuring = exposure && !editing;
      const energy = (joules) => (measuring ? joules / 1e6 : null);
      const lines = rows.map(({ source, flux, energy_j_m2 }) =>
        row(
          source.kind === 'star' ? source.name : source.name + ' · ' + kinds[source.kind],
          flux,
          energy(energy_j_m2),
        ),
      );
      const transientEnergy = reading.effects?.kilonova_j_m2 ?? 0;
      if (
        reading.transient ||
        transientEnergy ||
        reading.effects?.fronts.some((f) => f.kind === 'kilonova')
      )
        lines.push(row('Quilonova', reading.transient, energy(transientEnergy)));
      if (measuring && past) lines.push(row('Fontes anteriores', null, energy(past)));
      if (lines.length > 1)
        lines.push(
          row(
            'Total',
            total,
            energy(rows.reduce((sum, entry) => sum + entry.energy_j_m2, past + transientEnergy)),
          ),
        );
      field('source-caption').textContent = editing ? 'Fluxo previsto' : 'Radiação incidente';
      field('contributions').replaceChildren(...lines);
      field('energy-hint').textContent = editing
        ? 'Aplique a mudança para medir seus efeitos.'
        : measuring
          ? 'W/m² agora · MJ/m² acumulados desde o início da medição.'
          : 'A energia começa a acumular ao aplicar o experimento.';
    }

    return function showEnergy(preview, captured, editing) {
      if (!panel.open) return;
      const snapshot = state();
      const baseline = snapshot.stellar_experiment?.before ?? snapshot;
      const originals = new Map(baseline.bodies.map((b) => [b.id, b]));
      const before = baseline.bodies.filter(stellarSource);
      const sources = snapshot.bodies
        .filter((b) => stellarSource(b) && !captured.includes(b))
        .map((b) => (b.id === preview.id ? preview : b));
      field('flux-column').textContent = editing ? 'Previsão' : 'Agora';
      field('flux').replaceChildren(
        ...snapshot.bodies
          .filter((b) => b.kind === 'planet')
          .map((planet) => {
            const previous = originals.get(planet.id);
            return row(
              planet.name,
              previous
                ? incidentRadiation(previous, before).total +
                    kilonovaFlux(previous.environment?.stellar_effects?.fronts, baseline.time)
                : null,
              captured.includes(planet)
                ? null
                : incidentRadiation(planet, sources).total +
                    kilonovaFlux(planet.environment?.stellar_effects?.fronts, snapshot.time),
            );
          }),
      );
      const world = chooseWorld(snapshot.bodies);
      const absorbed = captured.includes(world);
      const reading = world && !absorbed ? lab.stellarReading(world, snapshot, sources) : null;
      const available = reading?.climate.supported;
      field('energy-note').textContent = !world
        ? 'Nenhum mundo disponível.'
        : absorbed
          ? 'A expansão absorverá este mundo.'
          : !available
            ? 'Sem modelo térmico para este corpo.'
            : editing
              ? 'Prévia do fluxo e do equilíbrio. A curva mostra as temperaturas já medidas.'
              : '';
      select.disabled = !world;
      field('thermal').hidden = !available;
      field('steps').hidden = editing || (!snapshot.stellar_experiment && !reading?.effects);
      const focused = showEffects(world, reading, snapshot, editing);
      field('sources').hidden = field('energy-hint').hidden = !reading || focused;
      if (available) showTemperature(field, reading, snapshot.time, editing);
      if (reading) showSources(reading, editing);
      if (!focused) return;
      if (worldView?.id !== world.id)
        worldView = { id: world.id, ...getPlanetRenderer().homeView(world, snapshot.time) };
      return worldView;
    };
  }

  function orbitLabel(index) {
    const inner =
      index < 4
        ? Array.from({ length: index + 1 }, (_, i) => componentLabel(i)).join('')
        : 'A…' + componentLabel(index);
    return inner + ' + ' + componentLabel(index + 1);
  }

  function setupStellarBinary({
    $,
    state,
    api,
    refresh,
    format,
    renderer,
    rgba,
    sceneState,
    advance,
    frameSystem,
  }) {
    const field = (name) => $('binary-' + name);
    const action = field('action');
    const world = field('world');
    const model = field('profile');
    const orbitSelect = field('orbit');
    const shot = {
      binary: true,
      draft: true,
      view: { yaw: 0, pitch: 0.84, zoom: 1 },
      render(ctx, width, height, now, cinema, view) {
        const current = state();
        if (!shot.draft && (current.time !== lastTime || current.revision !== lastRevision))
          setSystem(stellarViewSystem(current));
        if (focused)
          drawBinaryView(
            ctx,
            width,
            height,
            focused,
            tracks,
            view,
            current,
            renderer,
            rgba,
            sceneState,
            shot.draft,
          );
      },
    };
    let system, focused, tracks, lastTime, lastRevision, worldOptions, configuredFor;
    let focusId = null;
    let adding = false;
    let busy = false;
    let suggestedName, customName, reviewedEvent;

    function setSystem(next) {
      system = next;
      focused = null;
      if (!system) return;
      const index = shot.draft ? -1 : system.orbits.findIndex((o) => o.companion.id === focusId);
      const orbits = index < 0 ? system.orbits : system.orbits.slice(0, index + 1);
      focused = {
        orbits,
        center: orbits.at(-1).center,
        stars: system.stars.slice(0, orbits.length + 1),
      };
      tracks = orbits.flatMap(binaryTracks);
      lastTime = state().time;
      lastRevision = state().revision;
    }
    /** @returns {import('../../types/commands').CommandData['stellar-binary']} */
    function inputs() {
      const kind = getBinaryProfiles().profiles[model.value]?.compactKind;
      return {
        name: field('name').value,
        compactKind: kind === 'black_hole' || kind === 'neutron_star' ? kind : undefined,
        ...(getBinaryProfiles().profiles[model.value]?.brownDwarf ? { brownDwarf: true } : {}),
        mass: field('mass').value,
        radius: field('radius').value,
        temperature: field('temperature').value,
        separationAu: field('separation').value,
        speedRatio: field('speed').value,
        phaseDegrees: field('phase').value,
      };
    }
    function chooseProfile() {
      const profile = getBinaryProfiles().profiles[model.value];
      for (const key of ['radius', 'temperature'])
        field(key + '-field').hidden = !!profile?.compactKind;
      if (!profile) return;
      field('mass').value = profile.mass;
      setCompanionCurve(
        field,
        profile.compactKind
          ? null
          : stellarAdjustments(
              { ...profile, luminosity: photosphereLuminosity(profile.radius, profile.temperature) },
              getMainSequence(),
            ),
      );
      if (!profile.compactKind) {
        field('radius').value = profile.radius;
        field('temperature').value = profile.temperature;
      }
    }
    function initialize(active) {
      const presets = getBinaryProfiles();
      const count = active?.stars.length ?? 1;
      const suggestion = active && presets.outer[(count - 2) % presets.outer.length];
      model.replaceChildren(
        ...presets.profiles.map((profile, i) => new Option(profile.label, String(i))),
        new Option('Personalizada', 'custom'),
      );
      model.value = String(suggestion?.profile ?? 0);
      chooseProfile();
      customName = false;
      suggestedName = availableCompanionName(state().bodies, suggestion?.name ?? 'Companheira');
      field('name').value = suggestedName;
      field('separation').value = active
        ? Number(Math.min(1000, systemSpan(active) * presets.separationFactor).toPrecision(6))
        : presets.separationAu;
      field('speed').value = presets.speedRatio;
      field('phase').value = suggestion?.phaseDegrees ?? presets.phaseDegrees;
      field('create').textContent = active
        ? 'Adicionar ' + (count + 1) + 'º corpo'
        : 'Criar sistema binário';
      configuredFor = [state().system_id, count].join('/');
    }
    function showReference(active) {
      const count = active?.stars.length ?? 1;
      field('reference').textContent = active
        ? 'Separação e velocidade em relação ao baricentro dos ' +
          count +
          ' corpos atuais. A gravidade mútua pode alterar as órbitas.'
        : 'Separação entre os centros de A e B. Use 1× para uma órbita circular.';
    }
    function showFlux() {
      const planets = state().bodies.filter((body) => body.kind === 'planet');
      field('radiation').hidden = field('energy').hidden = !planets.length;
      if (!planets.length) return;
      const options = JSON.stringify(planets.map((body) => [body.id, body.name]));
      if (worldOptions !== options) {
        const choice =
          planets.find((b) => b.id === world.value) ??
          planets.find((b) => b.name === 'Terra') ??
          planets[0];
        world.replaceChildren(...planets.map((body) => new Option(body.name, body.id)));
        world.value = choice.id;
        worldOptions = options;
      }
      const planet = planets.find((b) => b.id === world.value);
      const { total, contributions } = incidentRadiation(planet, system.stars);
      const bar = field('flux-bar');
      const split = field('flux-split');
      if (bar.childElementCount !== contributions.length) {
        bar.replaceChildren(...contributions.map(() => document.createElement('span')));
        split.replaceChildren(...contributions.map(() => document.createElement('span')));
      }
      contributions.forEach(({ source, flux }, index) => {
        const segment = bar.children[index];
        const label = split.children[index];
        segment.style.background = label.style.color = componentColor(index);
        segment.style.width = (total ? (100 * flux) / total : 0) + '%';
        label.title = source.name;
        label.textContent = componentLabel(index) + ' · ' + format(flux) + ' W/m²';
      });
      field('total').textContent =
        (system.stars.length === 2 ? 'Soma do par' : 'Soma das estrelas') +
        ' · ' +
        format(total) +
        ' W/m²';
    }
    function showFocus() {
      const multiple = system.stars.length > 2;
      field('focus').hidden = !multiple || shot.draft;
      if (!field('focus').hidden) {
        if (
          orbitSelect.length !== system.orbits.length ||
          system.orbits.some((o, i) => orbitSelect.options[i].value !== o.companion.id)
        )
          orbitSelect.replaceChildren(
            ...system.orbits.map((o, i) => new Option(orbitLabel(i), o.companion.id)),
          );
        orbitSelect.value = focused.orbits.at(-1).companion.id;
      }
      if (shot.draft) field('mode').textContent = 'Prévia da órbita';
      else if (focused.stars.length < system.stars.length)
        field('mode').textContent =
          focused.stars.length + ' de ' + system.stars.length + ' corpos em foco';
      else if (multiple)
        field('mode').textContent = system.stars.length + ' corpos · gravidade mútua';
      else
        field('mode').textContent = system.inner.periodDays
          ? 'Sistema em órbita'
          : 'Encontro estelar';
      field('guide').textContent = multiple
        ? 'O alvo marca o baricentro em foco. A linha tracejada acompanha o grupo interno. As curvas e os saltos em anos são aproximados. Avance em dias para observar as perturbações.'
        : 'O alvo marca o centro de massa. Os discos são ampliados. Arraste para girar e use a roda ou a pinça para aproximar.';
    }
    function riskText({ i, j, outcome, transfer }) {
      const labels = {
        tides: 'Ruptura por marés',
        capture: 'Colisão e captura',
        merger: 'Fusão de buracos negros',
        collision: 'Colisão',
      };
      const pair = componentLabel(i) + ' e ' + componentLabel(j);
      let text = labels[outcome] + ' entre ' + pair + '.';
      if (transfer) {
        const { receiver, donor, captured, mass } = transfer;
        text +=
          ' O buraco negro ' +
          componentLabel(receiver) +
          ' pode capturar ' +
          format(captured) +
          ' M☉ de ' +
          componentLabel(donor) +
          '.';
        if (mass > captured) text += ' Cerca de ' + format(mass - captured) + ' M☉ escapariam.';
      }
      return text;
    }
    function showFeeding() {
      const panel = field('feeding');
      const flows = stellarFeeding(system.stars);
      panel.hidden = !flows.length;
      if (!flows.length) return;
      const massText = (mass) =>
        mass < 1e-6 ? format(mass * SOLAR_MASS_KG) + ' kg' : format(mass) + ' M☉';
      const lines = [];
      for (const { donor, hole, rate, filling, onsetAu, overflow } of flows) {
        lines.push(
          donor.name +
            ' → ' +
            hole.name +
            ' · ' +
            (overflow ? 'Transbordamento de Roche' : 'Captura de vento estelar'),
        );
        const annual = (rate * DAYS_PER_JULIAN_YEAR).toExponential(2).replace('.', ',');
        lines.push(
          'Taxa estimada · ' + annual + ' M☉/ano · ' + massText(rate / SECONDS_PER_DAY) + '/s',
        );
        const track = donorDescription(donor);
        lines.push(track.label + (overflow || track.exposed ? ' · ' + track.consequence : ''));
        if (filling <= 1 && !track.exposed)
          lines.push(
            'Sem transbordamento. Só o vento transfere massa, e a variação pode ficar abaixo da precisão exibida.',
          );
        lines.push('Destino possível · ' + track.fate);
        lines.push(
          'Lóbulo de Roche · ' +
            format(100 * filling) +
            '% preenchido. Contato abaixo de ' +
            format(onsetAu) +
            ' UA.',
        );
      }
      if (!shot.draft) {
        for (const hole of new Set(flows.map((flow) => flow.hole))) {
          const gas = accretionAt(hole, state().time);
          lines.push(
            hole.name +
              ' · Recebido ' +
              massText(hole.accretion?.fed ?? 0) +
              ' · Disco ' +
              massText(gas.disk),
          );
        }
      }
      if (shot.draft)
        lines.push('Prévia · avance o relógio após criar o sistema para acompanhar a captura.');
      panel.textContent = lines.join('\n');
    }
    function showForecast() {
      showFeeding();
      const risks = stellarEncounters(system.stars);
      const forecast = field('forecast');
      forecast.dataset.risk = String(!!risks.length);
      const orbit = focused.orbits.at(-1);
      const index = focused.orbits.length - 1;
      const messages = [];
      const multiple = system.stars.length > 2;
      const involvesFocus = risks.some(({ i, j }) => i <= index && j === index + 1);
      if (!involvesFocus) {
        const path = orbit.periodDays
          ? orbit.eccentricity < 1e-6
            ? 'órbita circular'
            : 'órbita elíptica'
          : 'trajetória de escape';
        messages.push(orbitLabel(index) + ' · ' + path + '.');
      }
      if (risks.length) {
        messages.push('Risco de encontro.', ...risks.map(riskText));
        messages.push(
          state().collisions ? 'Avance em dias para acompanhar.' : 'Colisões desativadas no cenário.',
        );
      } else {
        messages.push('Sem colisão prevista.');
      }
      if (shot.draft) {
        const change = auPerDayToKmPerSecond(orbit.speed * orbit.fraction);
        messages.push(
          'A inclusão desvia a trajetória de ' +
            (multiple ? 'cada corpo anterior' : 'A') +
            ' e muda sua velocidade em ' +
            format(change) +
            ' km/s.',
        );
        const body = orbit.companion;
        if (body.kind !== 'star')
          messages.push(
            (body.kind === 'black_hole' ? 'Horizonte' : 'Raio') +
              ' · ' +
              format(body.radius) +
              ' km.',
          );
      }
      if (multiple)
        messages.push(
          'Desvio da órbita de A e B · a perturbação externa equivale a ' +
            format(100 * innerPerturbation(system.stars)) +
            '% da atração mútua agora. As previsões por par podem mudar.',
        );
      forecast.textContent = messages.join(' ');
    }
    function showLastEvent(snapshot) {
      const before = snapshot.stellar_experiment?.before;
      const event =
        before &&
        snapshot.events.findLast(
          (e) =>
            e.number > before.collision_count &&
            e.removed?.startsWith('stellar-companion-') &&
            (e.survivor === 'sun' || e.survivor.startsWith('stellar-companion-')),
        );
      const notice = field('last-event');
      notice.hidden = !event;
      if (!event) return null;
      const survivor = snapshot.bodies.find((b) => b.id === event.survivor);
      notice.textContent =
        'Último encontro · ' +
        event.names.join(' + ') +
        (survivor
          ? ' · Massa atual de ' + survivor.name + ' · ' + format(survivor.mass) + ' M☉'
          : '') +
        (event.ejected_mass_solar ? ' · Ejeção de ' + format(event.ejected_mass_solar) + ' M☉' : '');
      return event.id;
    }
    function describe() {
      showForecast();
      const { distanceAu, periodDays, speed, eccentricity } = focused.orbits.at(-1);
      showFocus();
      field('title').textContent = system.stars
        .map((star, i) => componentLabel(i) + ' · ' + star.name)
        .join('  +  ');
      field('distance').textContent = format(distanceAu) + ' UA';
      field('period').textContent = periodDays ? format(periodDays) + ' dias' : 'Sem volta fechada';
      field('velocity').textContent = format(auPerDayToKmPerSecond(speed)) + ' km/s';
      field('eccentricity').textContent = format(eccentricity < 1e-6 ? 0 : eccentricity);
      field('total-mass').textContent = format(system.center.mass) + ' M☉';
      field('luminosity').textContent =
        format(system.stars.reduce((sum, star) => sum + luminositySolar(star), 0)) + ' L☉';
      showFlux();
    }
    function showActions(impact) {
      const multiple = system.stars.length > 2;
      const { periodDays } = focused.orbits.at(-1);
      const canOrbit = periodDays && periodDays >= 0.04 && periodDays <= 365;
      field('quarter').textContent = canOrbit ? '+¼ volta' : '+7 dias';
      field('turn').textContent = canOrbit ? '+1 volta' : '+30 dias';
      field('quarter').onclick = () => advance(canOrbit ? periodDays / 4 : 7, field('steps'));
      field('turn').onclick = () => advance(canOrbit ? periodDays : 30, field('steps'));
      field('frame').textContent = multiple
        ? 'Enquadrar sistema na vista orbital'
        : 'Enquadrar par na vista orbital';
      field('impact').textContent = multiple ? 'Provocar colisão de A e B' : 'Provocar colisão';
      const compact = system.stars.slice(0, 2).some((body) => body.kind !== 'star');
      if (compact) {
        field('impact').hidden = field('impact-hint').hidden = true;
        field('add').hidden = false;
        return;
      }
      field('impact').hidden = !!state().stellar_experiment?.beforeBinaryImpact;
      field('add').hidden = field('impact').hidden && !impact;
      field('impact-hint').hidden = !!impact;
      field('impact-hint').textContent = field('impact').hidden
        ? 'Aproximação iniciada. Avance em dias para acompanhar o encontro ou desfaça para retomar a órbita.'
        : 'Queda frontal em cerca de ' +
          format(headOnApproach(system.inner).days) +
          ' dias. O comando avança até 30 dias e permite desfazer.';
    }
    function showMerger(impact) {
      const survivor = state().bodies.find((body) => body.id === impact.survivor);
      const before = state().stellar_experiment.beforeBinaryImpact.bodies;
      const primary = before.find((body) => body.id === impact.survivor);
      const dwarf = before.find((body) => body.id === impact.removed)?.brown_dwarf;
      let temperature = '';
      if (dwarf && primary && survivor) {
        const beforeK = stellarValues(primary).temperature;
        const afterK = stellarValues(survivor).temperature;
        const label = afterK > beforeK ? 'Aquecimento ilustrativo' : 'Temperatura efetiva';
        temperature = ' · ' + label + ' de ' + format(beforeK) + ' K para ' + format(afterK) + ' K';
      }
      field('result').textContent =
        impact.names.join(' + ') +
        ' · ' +
        format(impact.speed_kms) +
        ' km/s no contato · ' +
        format(impact.energy_j) +
        ' J' +
        (survivor ? ' · Massa final de ' + format(survivor.mass) + ' M☉' : '') +
        temperature +
        '.';
    }
    function update() {
      if (!action.open || action.hidden) return;
      const snapshot = state();
      const active = stellarViewSystem(snapshot);
      const lastEvent = showLastEvent(snapshot);
      const prior = snapshot.stellar_experiment?.beforeBinaryImpact;
      const impact =
        prior &&
        snapshot.events.findLast(
          (event) =>
            event.time >= prior.time &&
            event.pre_contact?.target.kind === 'star' &&
            event.pre_contact?.projectile.kind === 'star',
        );
      if (!active || (prior && !impact)) adding = false;
      shot.draft = adding || !active;
      field('fields').hidden = field('create').hidden = !adding && (!!active || !!impact);
      field('cancel').hidden = !adding;
      field('live').hidden = shot.draft;
      field('outcome').hidden = !impact || adding;
      field('feeding').hidden = true;
      field('forecast').textContent = '';
      field('warning').textContent = '';
      field('readings').hidden = field('guide').hidden = true;
      if (sceneState.stellarShot === shot) sceneState.stellarShot = null;
      field('restart').hidden = true;
      if (!active && !impact && lastEvent && lastEvent !== reviewedEvent) {
        // Após o encontro, mostrar o remanescente até o jogador pedir uma nova prévia.
        field('fields').hidden = field('create').hidden = true;
        field('restart').hidden = false;
        field('restart').onclick = () => {
          reviewedEvent = lastEvent;
          configuredFor = null;
          update();
        };
        return;
      }
      if (impact && !adding) {
        field('last-event').hidden = true;
        showMerger(impact);
        field('restore').textContent = active
          ? '↶ Restaurar o sistema anterior'
          : '↶ Restaurar as duas estrelas';
        if (!active) return;
      }
      try {
        if (shot.draft && configuredFor !== [snapshot.system_id, active?.stars.length ?? 1].join('/'))
          initialize(active);
        if (shot.draft) showReference(active);
        setSystem(shot.draft ? predictBinary(snapshot.bodies, inputs()) : active);
        describe();
        sceneState.stellarShot = shot;
        field('readings').hidden = field('guide').hidden = false;
        field('create').disabled = busy;
        field('impact').disabled = busy;
        if (!shot.draft) showActions(impact);
      } catch (error) {
        if (active) {
          setSystem(active);
          sceneState.stellarShot = shot;
        }
        field('warning').textContent = error.message;
        field('create').disabled = field('impact').disabled = true;
      }
    }
    action.ontoggle = () => {
      adding = false;
      focusId = null;
      if (!action.open) {
        if (sceneState.stellarShot === shot) sceneState.stellarShot = null;
        return;
      }
      shot.view = { yaw: 0, pitch: 0.84, zoom: 1 };
      refresh();
      action.scrollIntoView({ block: 'start' });
    };
    field('add').onclick = () => {
      adding = true;
      configuredFor = null;
      shot.view.zoom = 1;
      update();
      field('fields').scrollIntoView({ block: 'start' });
    };
    field('cancel').onclick = () => {
      adding = false;
      update();
      field('summary').scrollIntoView({ block: 'start' });
    };
    orbitSelect.onchange = () => {
      focusId = orbitSelect.value;
      shot.view.zoom = 1;
      update();
    };
    field('fields').oninput = ({ target }) => {
      if (target === model) {
        chooseProfile();
        const profile = getBinaryProfiles().profiles[model.value];
        if (profile?.compactKind && !customName)
          field('name').value = availableCompanionName(state().bodies, profile.label);
        else if (!customName) field('name').value = suggestedName;
      } else if (target === field('name')) customName = true;
      else if (
        !getBinaryProfiles().profiles[model.value]?.compactKind &&
        ['mass', 'radius', 'temperature'].some((name) => field(name) === target)
      )
        model.value = 'custom';
      update();
    };
    world.onchange = showFlux;
    field('energy').onclick = () => {
      $('stellar-settings').open = $('stellar-energy').open = true;
      refresh();
      $('stellar-world').value = world.value;
      $('stellar-climate-tab').click();
      $('stellar-energy').scrollIntoView({ block: 'start' });
    };
    field('hour').onclick = () => advance(1 / 24, field('steps'));
    field('day').onclick = () => advance(1, field('steps'));
    field('frame').onclick = () => frameSystem(system);
    field('restore').onclick = () => $('stellar-undo').click();

    async function apply(impact) {
      if (busy) return;
      busy = field('create').disabled = field('impact').disabled = true;
      try {
        if (impact) await api('stellar-binary-impact');
        else await api('stellar-binary', inputs());
        if (!sceneState.stellarPreview) return;
        adding = false;
        focusId = null;
        shot.view.zoom = 1;
        busy = false;
        refresh();
        field(impact && !field('outcome').hidden ? 'outcome' : 'summary').scrollIntoView({
          block: 'start',
        });
      } catch (error) {
        field('warning').textContent = error.message;
      } finally {
        busy = field('create').disabled = field('impact').disabled = false;
      }
    }
    field('create').onclick = () => apply(false);
    field('impact').onclick = () => apply(true);
    return { update };
  }

  /** @import {BodyKind, CelestialBody, CollisionEvent} from '../../types/simulation' */
  /** @import {CommandData} from '../../types/commands' */

  // Limiar didático para o resultado final, sem prever o tempo de colapso,
  // a equação de estado nuclear ou as perdas de massa por ondas e neutrinos.
  const neutronMassLimit = 2.3;

  /** @param {BodyKind | undefined} kind */
  function neutronKind(kind) {
    return kind === 'neutron_star' || kind === 'pulsar' || kind === 'magnetar';
  }

  /** @param {CollisionEvent} event */
  function isKilonovaContact(event) {
    return (
      (event.ejected_mass_solar ?? 0) > 0 &&
      neutronKind(event.pre_contact?.target.kind) &&
      neutronKind(event.pre_contact?.projectile.kind)
    );
  }

  /** @param {number} primaryMass Massa A em M☉.
   * @param {number} secondaryMass Massa B em M☉.
   * @param {number} ejected Massa ejetada em M☉.
   * @param {number} emitted Dias do cenário no contato. */
  function remnantBalance(primaryMass, secondaryMass, ejected, emitted) {
    const remaining = primaryMass + secondaryMass - ejected;
    // Evitar mudar de classe por um erro de arredondamento na soma decimal.
    /** @type {'black_hole' | 'neutron_star'} */
    const kind = remaining > neutronMassLimit + 4 * Number.EPSILON ? 'black_hole' : 'neutron_star';
    return { primaryMass, secondaryMass, ejected, remaining, kind, emitted };
  }

  /** @param {CommandData['kilonova']} input
   * @param {number} emitted Dias do cenário no contato. */
  function kilonovaBalance(input, emitted) {
    const primaryMass = validateNumber(input.primaryMass, 'Massa A (M☉)', 1, neutronMassLimit);
    const secondaryMass = validateNumber(input.secondaryMass, 'Massa B (M☉)', 1, neutronMassLimit);
    const ejected = validateNumber(input.ejected, 'Massa ejetada (M☉)', 0.001, 0.1);
    return remnantBalance(primaryMass, secondaryMass, ejected, emitted);
  }

  /** @param {CelestialBody} center
   * @param {ReturnType<typeof remnantBalance>} report */
  function neutronRemnant(center, report) {
    const result = predictStar(
      center,
      { mode: 'free', kind: report.kind, mass: report.remaining },
      report.emitted,
    );
    return { report, result };
  }

  /** O par de laboratório tem o baricentro e o movimento da estrela original.
   * A ejeção é simétrica nesse referencial. Não há impulso residual.
   * @param {CelestialBody | undefined} center
   * @param {CommandData['kilonova']} input
   * @param {number} time */
  function predictKilonova(center, input, time) {
    if (!center || (center.kind !== 'star' && !neutronKind(center.kind)))
      throw new Error('Escolha uma estrela ou uma estrela de nêutrons no centro do sistema.');
    return neutronRemnant(center, kilonovaBalance(input, time));
  }

  /** Espiral quase circular na aproximação de quadrupolo. A separação a
   * satisfaz da/dt = -K/a³. Integrar a frequência kepleriana dá uma fase
   * proporcional a a₀^(5/2) − a^(5/2). Encerrar ao toque dos raios adotados.
   * @param {ReturnType<typeof kilonovaBalance>} report
   * @param {number} fraction Fração do intervalo até o contato. */
  function neutronOrbit(report, fraction) {
    const primaryKg = report.primaryMass * SOLAR_MASS_KG;
    const secondaryKg = report.secondaryMass * SOLAR_MASS_KG;
    const mu = GRAVITATIONAL_CONSTANT_SI * (primaryKg + secondaryKg);
    const decay =
      (64 * GRAVITATIONAL_CONSTANT_SI ** 2 * primaryKg * secondaryKg * mu) /
      (5 * (LIGHT_KM_PER_SECOND * 1000) ** 5);
    const contactM = 2 * neutronRadiusKm * 1000;
    const initialM = 4 * contactM;
    const span = initialM ** 4 - contactM ** 4;
    const remaining = 1 - Math.min(1, Math.max(0, fraction));
    const separationM = (contactM ** 4 + remaining * span) ** 0.25;
    return {
      separationKm: separationM / 1000,
      secondsLeft: (remaining * span) / (4 * decay),
      waveHz: Math.sqrt(mu / separationM ** 3) / Math.PI,
      phaseFraction: (initialM ** 2.5 - separationM ** 2.5) / (initialM ** 2.5 - contactM ** 2.5),
    };
  }

  const turn$1 = 2 * Math.PI;
  const colors = ['#75dcff', '#beaeff'];

  function drawOrbitLabel(ctx, star, label, offset) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#040a18';
    ctx.fillStyle = star.color;
    ctx.strokeText(label, star.x, star.y + offset);
    ctx.fillText(label, star.x, star.y + offset);
    ctx.restore();
  }

  // As cristas sugerem a fase orbital. A distância entre elas não representa
  // o comprimento de onda físico, muito maior que o par no início do filme.
  function waveTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    const scale = canvas.width / 4;
    ctx.translate(scale * 2, scale * 2);
    ctx.scale(scale, scale);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 2; i++) {
      ctx.rotate(Math.PI);
      const intensity = ctx.createRadialGradient(0, 0, 0.2, 0, 0, 1.92);
      intensity.addColorStop(0, colors[i] + '00');
      intensity.addColorStop(0.17, colors[i] + 'a0');
      intensity.addColorStop(0.56, colors[i] + '51');
      intensity.addColorStop(1, colors[i] + '00');
      ctx.strokeStyle = intensity;
      ctx.beginPath();
      for (let j = 0; j <= 480; j++) {
        const theta = (-turn$1 * j) / 176;
        const radius = 0.25 + (1.7 * j) / 480;
        ctx.lineTo(radius * Math.cos(theta), radius * Math.sin(theta));
      }
      for (const width of [0.13, 0.048, 0.019, 0.004]) {
        ctx.globalAlpha = width > 0.02 ? 0.12 : 0.43;
        ctx.lineWidth = Math.max(1 / scale, width);
        ctx.stroke();
      }
    }
    return canvas;
  }

  let waves;
  function drawWaves(ctx, size, angle, pitch, strength) {
    waves ??= waveTexture();
    ctx.save();
    ctx.scale(size, -size * Math.sin(pitch));
    ctx.rotate(angle);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = strength;
    ctx.drawImage(waves, -2, -2, 4, 4);
    ctx.restore();
  }

  function drawWake(ctx, star, pitch, size, progress, strength) {
    const { angle, radius, distance, color } = star;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const sin = Math.sin(pitch);
    const cos = Math.cos(pitch);
    // Filamentos que se abrem para trás no plano orbital, com pequenas
    // oscilações verticais. A semente depende da fibra, não do quadro.
    for (let i = 0; i < 38; i++) {
      const strand = Math.sin(i * 17.8);
      const far = i % 5 === 0;
      const length = (1.65 + Math.cos(i * 13.57)) * (0.6 + progress * 0.65);
      const spread = 0.66 * strand;
      const vertical = Math.sin(i * 45.7 + progress * 8) * 0.38;
      const end = angle - length;
      const origin = distance + radius * (0.4 + spread);
      const reach = origin + length * size * 0.16;
      const gradient = ctx.createLinearGradient(
        star.x,
        star.y,
        Math.cos(end) * reach,
        -Math.sin(end) * reach * sin - vertical * radius * cos,
      );
      gradient.addColorStop(0, color);
      gradient.addColorStop(1, color + '00');
      ctx.strokeStyle = gradient;
      ctx.globalAlpha = strength * (far ? 0.065 : 0.18 + 0.13 * Math.sin(i));
      ctx.lineWidth = far ? radius * 0.38 : 0.6 + radius * 0.022 * (1 + strand);
      ctx.beginPath();
      for (let j = 0; j <= 24; j++) {
        const u = j / 24;
        const theta = angle - length * u;
        const r = origin + (reach - origin) * u;
        const height = radius * (vertical + u * 0.15 * Math.sin(i + u * 8 + angle));
        ctx.lineTo(r * Math.cos(theta), -r * Math.sin(theta) * sin - height * cos);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawNeutronOrbit(ctx, report, frame, view, size, compact) {
    const { yaw, pitch, showLabels } = view;
    const { orbit, progress, joined, preview } = frame;
    // Comprimir o número de voltas sem trocar a separação nem a frequência
    // indicadas pelo modelo. Uma única escala para os dois raios e a órbita.
    const angle = yaw + 0.43 + 2.45 * turn$1 * orbit.phaseFraction;
    const scale = (size * (1.28 + 0.55 * ease(progress))) / (8 * neutronRadiusKm);
    const radius = scale * neutronRadiusKm;
    const separation = orbit.separationKm * scale * (1 - joined);
    const fraction = report.secondaryMass / (report.primaryMass + report.secondaryMass);
    const stars = [-fraction, 1 - fraction].map((weight, index) => {
      const distance = Math.abs(weight) * separation;
      return {
        index,
        kind: 'neutron_star',
        color: colors[index],
        angle: angle + (index ? 0 : Math.PI),
        distance,
        radius,
        x: weight * separation * Math.cos(angle),
        y: -weight * separation * Math.sin(angle) * Math.sin(pitch),
        z: weight * separation * Math.sin(angle) * Math.cos(pitch),
      };
    });
    drawWaves(ctx, size, angle, pitch, (0.64 + progress * 0.32) * (1 - joined));
    for (const star of stars) drawWake(ctx, star, pitch, size, progress, 1 - joined);
    for (const star of stars.sort((a, b) => a.z - b.z)) {
      ctx.save();
      ctx.translate(star.x, star.y);
      // Alongamento de maré ilustrativo nos últimos instantes.
      const axis = Math.atan2(Math.sin(angle) * -Math.sin(pitch), Math.cos(angle));
      const stretch = 1 + 0.13 * ((2 * neutronRadiusKm) / orbit.separationKm) ** 3;
      ctx.rotate(axis);
      ctx.scale(stretch, 1 / Math.sqrt(stretch));
      ctx.globalAlpha = 1 - joined;
      compact(ctx, star, 0, 0, radius, progress * 7 + star.index * 2);
      ctx.restore();
    }
    if (!preview || !showLabels) return;
    for (const star of stars) {
      const mass = star.index ? report.secondaryMass : report.primaryMass;
      const label = (star.index ? 'B' : 'A') + ' · ' + mass.toLocaleString('pt-BR') + ' M☉';
      const sign = star.y === 0 ? (star.index ? -1 : 1) : Math.sign(star.y);
      drawOrbitLabel(ctx, star, label, sign * (radius + 22));
    }
  }

  const turn = 2 * Math.PI;
  const knotsPerStream = 38;

  // Ventos polares azuis e duas caudas de maré avermelhadas no plano do
  // par. A geometria é ilustrativa. Inclinação e azimute só mudam a vista.
  function buildCloud(polar) {
    let seed = polar ? 19482 : 5297;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const knots = [];
    for (let i = 0; i < 120; i++) {
      const sign = i % 2 ? 1 : -1;
      const angle = turn * random();
      const speed = 0.62 + 0.42 * random();
      const latitude = random() - 0.5;
      const ripple = random() * turn;
      const density = 0.55 + random() * 0.9;
      const length = 0.31 + random() * 0.69;
      for (let j = 0; j < knotsPerStream; j++) {
        const s = (j / (knotsPerStream - 1)) * length;
        const turbulence = 0.048 * Math.sin(13 * s + ripple) + 0.02 * Math.sin(34 * s + angle);
        const radius = polar
          ? speed * (0.26 + 0.37 * Math.sin(s * Math.PI) + latitude * 0.28)
          : speed * (0.35 + 0.76 * s);
        const theta = polar
          ? angle + sign * s + turbulence
          : (i % 2) * Math.PI - 3.8 * s + latitude * 1.1 + turbulence * 2;
        const z = polar
          ? sign * speed * (0.23 + s) * (1 + turbulence)
          : (latitude * 0.4 + turbulence + 0.09 * Math.sin(8 * s + angle)) * radius;
        const width = random();
        const hot = random() < 0.17;
        const size = 0.012 + 0.13 * width ** 2;
        const distance = radius + turbulence + (random() - 0.5) * size;
        knots.push({
          x: distance * Math.cos(theta),
          y: distance * Math.sin(theta),
          z: z + (random() - 0.5) * size,
          size,
          density,
          hot,
          projectedX: 0,
          projectedY: 0,
          alpha: (0.09 + 0.45 * (1 - width) ** 3) * (hot ? 1 : 0.78) * (1.15 - s * 0.58),
        });
      }
    }
    return knots;
  }

  // Manter alguns fios e grumos brilhantes na resolução da tela. Os pontos
  // são as projeções da mesma corrente que alimenta o volume difuso.
  function drawFilaments(ctx, knots, polar, radius, intensity) {
    ctx.save();
    ctx.scale(radius, radius);
    ctx.strokeStyle = polar ? '#86e7ff' : '#ffe2a8';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(0.7 / radius, 0.003);
    for (let start = 0; start < knots.length; start += 5 * knotsPerStream) {
      const first = knots[start];
      ctx.beginPath();
      ctx.moveTo(first.projectedX, first.projectedY);
      for (let j = 1; j < knotsPerStream - 2; j += 2) {
        const a = knots[start + j];
        const b = knots[start + j + 2];
        ctx.quadraticCurveTo(
          a.projectedX,
          a.projectedY,
          (a.projectedX + b.projectedX) / 2,
          (a.projectedY + b.projectedY) / 2,
        );
      }
      ctx.globalAlpha = 0.105 * intensity * first.density;
      ctx.stroke();
    }
    ctx.fillStyle = ctx.strokeStyle;
    ctx.globalAlpha = 0.55 * intensity;
    for (const knot of knots) {
      if (!knot.hot) continue;
      const diameter = Math.max(0.8 / radius, 0.004 + knot.alpha * 0.006);
      ctx.fillRect(
        knot.projectedX - diameter / 2,
        knot.projectedY - diameter / 2,
        diameter,
        diameter,
      );
    }
    ctx.restore();
  }

  // Acumular a densidade antes de convertê-la em cor. Somar milhares de
  // imagens diretamente em 8 bits satura o centro e apaga os filamentos.
  // A tabela de emissão mantém as regiões densas distintas nas duas bandas.
  function emissionTable(polar) {
    const table = new Uint8ClampedArray(4096 * 4);
    for (let i = 0; i < 4096; i++) {
      const column = i / 255;
      const faint = 1 - Math.exp(-1.55 * column);
      const warm = 1 - Math.exp(-0.65 * column);
      const bright = 1 - Math.exp(-0.16 * column);
      table[4 * i] = polar ? 38 * faint + 175 * bright : 252 * faint;
      table[4 * i + 1] = polar ? 220 * warm + 31 * bright : 103 * warm + 117 * bright;
      table[4 * i + 2] = polar ? 252 * faint : 48 * faint + 65 * bright ** 2;
      table[4 * i + 3] = 255;
    }
    return new Uint32Array(table.buffer);
  }

  // Projetar as nuvens difusas em grades menores. Cada grumo ocupa no
  // máximo 9 × 9 amostras. Reunir as escalas por interpolação bilinear antes
  // de converter a densidade em cor preserva o brilho e evita halos quadrados.
  function expand(coarse, fine) {
    const width = coarse.width;
    const low = coarse.column;
    const high = fine.column;
    for (let y = 0; y < width - 1; y++) {
      let from = y * width;
      let to = 4 * y * width;
      for (let x = 0; x < width - 1; x++, from++, to += 2) {
        const a = low[from],
          b = low[from + 1];
        const c = low[from + width],
          d = low[from + width + 1];
        high[to] += a;
        high[to + 1] += 0.5 * (a + b);
        high[to + fine.width] += 0.5 * (a + c);
        high[to + fine.width + 1] += 0.25 * (a + b + c + d);
      }
    }
  }

  function deposit({ column, width }, cx, cy, radius, amount) {
    const left = Math.max(0, Math.ceil(cx - radius));
    const right = Math.min(width - 1, Math.floor(cx + radius));
    const top = Math.max(0, Math.ceil(cy - radius));
    const bottom = Math.min(width - 1, Math.floor(cy + radius));
    const inverse = 1 / (radius * radius);
    for (let y = top; y <= bottom; y++) {
      const line = 1 - (y - cy) ** 2 * inverse;
      const offset = y * width;
      for (let x = left; x <= right; x++) {
        const weight = line - (x - cx) ** 2 * inverse;
        if (weight > 0) {
          const square = weight * weight;
          column[offset + x] += amount * square * square * weight;
        }
      }
    }
  }

  function cloudRenderer(polar) {
    const knots = buildCloud(polar);
    const colors = emissionTable(polar);
    const width = 384;
    const extent = 1.62;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = width;
    const context = canvas.getContext('2d', { alpha: false });
    const image = context.createImageData(width, width);
    const pixels = new Uint32Array(image.data.buffer);
    const levels = [width, width / 2, width / 4, width / 8].map((width) => ({
      width,
      column: new Float32Array(width * width),
    }));
    const column = levels[0].column;
    let lastRotation, lastPitch;
    function project(rotation, pitch) {
      if (rotation === lastRotation && pitch === lastPitch) return;
      lastRotation = rotation;
      lastPitch = pitch;
      const sin = Math.sin(rotation),
        cos = Math.cos(rotation);
      const sinPitch = Math.sin(pitch),
        cosPitch = Math.cos(pitch);
      for (const level of levels) level.column.fill(0);
      for (const knot of knots) {
        const x = knot.x * cos - knot.y * sin;
        const along = knot.x * sin + knot.y * cos;
        const y = -along * sinPitch - knot.z * cosPitch;
        const depth = along * cosPitch - knot.z * sinPitch;
        const perspective = 1 / (1 - depth * 0.14);
        knot.projectedX = x * perspective;
        knot.projectedY = y * perspective;
        const scale = (width / (2 * extent)) * perspective;
        const radius = Math.max(1.5, scale * knot.size);
        const level = radius > 16 ? 3 : radius > 8 ? 2 : radius > 4 ? 1 : 0;
        const ratio = levels[level].width / width;
        deposit(
          levels[level],
          (width / 2 + x * scale) * ratio,
          (width / 2 + y * scale) * ratio,
          radius * ratio,
          knot.density * knot.alpha,
        );
      }
      for (let i = levels.length - 1; i > 0; i--) expand(levels[i], levels[i - 1]);
      for (let i = 0; i < column.length; i++)
        pixels[i] = colors[Math.min(4095, Math.round(column[i] * 255))];
      context.putImageData(image, 0, 0);
    }

    return function drawCloud(ctx, radius, rotation, pitch, intensity) {
      if (intensity < 0.002) return;
      project(rotation, pitch);
      const reach = radius * extent;
      ctx.globalAlpha = Math.min(1, intensity);
      ctx.drawImage(canvas, -reach, -reach, 2 * reach, 2 * reach);
      drawFilaments(ctx, knots, polar, radius, ctx.globalAlpha);
    };
  }

  function createKilonovaEjecta() {
    const polar = cloudRenderer(true);
    const equatorial = cloudRenderer(false);

    return function drawKilonovaEjecta(ctx, frame, size, yaw, pitch) {
      const { days, power, joined } = frame;
      // Comprimir o raio da frente e o alcance dinâmico da luz. A energia
      // entregue aos mundos usa a velocidade e a potência sem compressão.
      const expansion = Math.log1p(days * 20);
      const blue = (power.blue / blueComponent.peakWatts) ** 0.5;
      const red = (power.red / redComponent.peakWatts) ** 0.5;
      const twist = 1.3 * ease(joined) + expansion * 0.22;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      polar(ctx, size * (0.28 + expansion * 0.25), yaw + twist, pitch, blue * 1.12);
      equatorial(ctx, size * (0.23 + expansion * 0.17), yaw + twist, pitch, red);
      ctx.restore();
    };
  }

  const kilonovaContact = 5;
  const kilonovaDuration = 15;

  function afterglowFrame(report, days) {
    const power = kilonovaPower(report.ejected, days);
    const blue = power.blue > power.red;
    const stage = power.total === 0 ? 5 : blue ? 3 : 4;
    return {
      days,
      power,
      stage,
      caption: stage === 5 ? 'Remanescente' : blue ? 'Quilonova azul' : 'Quilonova vermelha',
      joined: 1,
      progress: 1,
      elapsed: null,
      orbit: null,
      preview: false,
    };
  }

  // Segundos do filme, milissegundos da espiral e dias de emissão são
  // relógios distintos. O avanço do sistema nunca depende do cinema.
  function kilonovaFrame(report, seconds) {
    const elapsed = (seconds ?? 0) - kilonovaContact;
    const progress = Math.min(1, (seconds ?? 0) / kilonovaContact);
    if (elapsed < 0)
      return {
        stage: 1,
        caption: 'Órbita em espiral',
        orbit: neutronOrbit(report, 1 - (1 - progress) ** 1.32),
        preview: seconds == null,
        progress,
        elapsed,
        joined: 0,
        days: 0,
        power: null,
      };
    const fraction = elapsed / (kilonovaDuration - kilonovaContact);
    const days = 18 * kilonovaScale(report.ejected) * fraction ** 2.4;
    const frame = afterglowFrame(report, days);
    frame.elapsed = elapsed;
    frame.joined = ease(elapsed / 0.52);
    if (elapsed < 0.78) {
      frame.stage = 2;
      frame.caption = 'Fusão de estrelas de nêutrons';
    } else if (fraction >= 1) {
      frame.stage = 5;
      frame.caption = 'Remanescente da fusão';
    }
    return frame;
  }

  function frameSize(width, height, camera, normal) {
    if (camera) return Math.min(width * 0.41, height * 0.28) * (camera.zoom ?? 1);
    const portrait = width <= 760 && height > width;
    const available = portrait ? width * 0.44 : normal.focal * 0.237;
    return Math.max(40, Math.min(available, height * (portrait ? 0.17 : 0.25))) * normal.zoom;
  }

  function createKilonovaPainter(rgba) {
    const compact = createCompactBodyPainter(rgba);
    let ejecta;
    return function draw(ctx, width, height, report, frame, camera, normal) {
      const view = camera ?? normal;
      const { yaw, pitch } = view;
      const size = frameSize(width, height, camera, normal);
      const { joined, elapsed, days } = frame;
      ctx.save();
      ctx.translate(camera ? width / 2 : normal.sx, camera ? camera.y : normal.sy);
      if (joined < 1) {
        const orbit = frame.orbit ?? neutronOrbit(report, 1);
        drawNeutronOrbit(ctx, report, { ...frame, orbit }, view, size, compact);
      }
      if (elapsed != null && elapsed >= -0.2 && elapsed <= 2.4) {
        if (elapsed >= 0) drawRays(ctx, size * (0.42 + elapsed * 0.68), 0.35 + elapsed * 1.8, yaw);
        drawBurst(ctx, size * 0.42, elapsed * 2.6, report.ejected * 10);
      }
      if (joined > 0) {
        if (frame.power.total > 0) {
          ejecta ??= createKilonovaEjecta();
          ejecta(ctx, frame, size, yaw, pitch);
        }
        // Ampliar o remanescente quando o gás se dissipa. A câmera pode
        // atravessar as camadas sem alterar a massa nem a temperatura.
        const blackHole = report.kind === 'black_hole';
        const body = { kind: report.kind, color: '#a6eaff' };
        const reveal = elapsed == null ? 1 : ease((elapsed - 0.34) / 1.6);
        const radius = size * (0.065 + 0.2 * (1 - Math.min(1, (frame.power.total / 5e33) ** 0.28)));
        ctx.globalAlpha = reveal;
        if (reveal)
          compact(
            ctx,
            body,
            0,
            0,
            Math.max(3, radius * (blackHole ? 1 : 0.82)),
            days,
            report.emitted,
            yaw,
            pitch,
          );
      }
      ctx.restore();
      return frame.caption;
    };
  }

  const remnantName = (report) =>
    report.kind === 'black_hole' ? 'Buraco negro' : 'Estrela de nêutrons';

  const luminosity = new Intl.NumberFormat('pt-BR', {
    notation: 'compact',
    maximumSignificantDigits: 3,
  });

  function lightText(watts) {
    return luminosity.format(watts / SOLAR_LUMINOSITY_W) + ' L☉';
  }

  function kilonovaText(report, format) {
    return [
      'Quilonova',
      format(report.primaryMass) + ' + ' + format(report.secondaryMass) + ' M☉',
      'Ejeção de ' + format(report.ejected) + ' M☉',
      remnantName(report) + ' de ' + format(report.remaining) + ' M☉',
    ].join(' · ');
  }

  const markerX = (days) => 34 + (208 * days) / 14;

  function plotLight(field, report) {
    const paths = { blue: '', red: '' };
    // Mais amostras nas primeiras horas. Encerrar cada traço no limite
    // inferior da escala logarítmica em vez de sugerir um brilho residual.
    for (let i = 0; i <= 180; i++) {
      const days = 14 * (i / 180) ** 2;
      const light = kilonovaPower(report.ejected, days);
      for (const band of ['blue', 'red']) {
        const value = light[band] / SOLAR_LUMINOSITY_W;
        const y = 73 - 26 * (Math.log10(Math.max(1e6, value)) - 6);
        if (value < 1e6 && paths[band]) continue;
        paths[band] += (i ? 'L' : 'M') + markerX(days).toFixed(2) + ' ' + y.toFixed(2);
      }
    }
    for (const band of ['blue', 'red']) field(band).setAttribute('d', paths[band]);
    const scale = kilonovaScale(report.ejected);
    const peak = (component) => ageText(component.peakDays * scale);
    field('chart').setAttribute(
      'aria-label',
      'Luminosidade em escala logarítmica nos primeiros 14 dias. Pico azul em ' +
        peak(blueComponent) +
        ' e vermelho em ' +
        peak(redComponent) +
        '.',
    );
    field('marker').setAttribute('d', '');
  }

  function ageText(days) {
    const value = days < 1 / 24 ? days * 1440 : days < 1 ? days * 24 : days;
    const unit = days < 1 / 24 ? ' min' : days < 1 ? ' h' : ' d';
    return value.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + unit;
  }

  function describeFrame(report, seconds, format) {
    const { stage, orbit, days, power } = kilonovaFrame(report, seconds);
    const explanations = [
      'As estrelas de nêutrons irradiam ondas gravitacionais. A órbita encolhe e o par gira cada vez mais rápido.',
      'As superfícies se tocam. Parte da matéria escapa em duas correntes que se expandem pelo espaço.',
      'O decaimento de núcleos recém-formados aquece a matéria. A luz azul escapa primeiro pela camada mais transparente.',
      'A matéria rica em lantanídeos retém a luz por mais tempo. A emissão se desloca para o vermelho e o infravermelho.',
      kilonovaText(report, format),
    ];
    const merged = !orbit;
    return {
      stage,
      description: explanations[stage - 1],
      clock: merged ? 'T + ' + ageText(days) : 'T − ' + Math.round(orbit.secondsLeft * 1000) + ' ms',
      speed: merged
        ? 'Luz · ' + lightText(power.total)
        : 'Ondas gravitacionais · ' + format(orbit.waveHz) + ' Hz',
      material: format(merged ? report.ejected : 0) + ' M☉',
      resultLabel: merged ? 'Remanescente' : 'Separação',
      result: merged ? format(report.remaining) + ' M☉' : format(orbit.separationKm) + ' km',
    };
  }

  function setupKilonova({ $, state, api, player, format, rgba, sceneState, advance }) {
    const field = (name) => $('kilo-' + name);
    const action = field('action');
    const center = () => state().bodies.find((body) => body.id === 'sun');
    const report = () => state().stellar_experiment?.kilonova;
    const draw = createKilonovaPainter(rgba);
    let view;
    let lastTime;

    function update() {
      const event = report();
      if (!event || !action.open || !sceneState.stellarShot?.afterglow || lastTime === state().time)
        return;
      lastTime = state().time;
      const days = lastTime - event.emitted;
      const power = kilonovaPower(event.ejected, days);
      const x = markerX(days);
      field('marker').setAttribute('d', days <= 14 ? 'M' + x + ' 6V74' : '');
      field('phase').textContent = 'Desde a fusão · ' + ageText(days);
      field('title').textContent =
        days === 0
          ? 'Início da emissão'
          : power.total === 0
            ? 'Fim da emissão'
            : power.blue > power.red
              ? 'Predomínio azul'
              : 'Predomínio vermelho';
      field('detail').textContent = 'Luz da quilonova · ' + lightText(power.total);
    }

    function preview() {
      const input = {
        primaryMass: field('primary').value,
        secondaryMass: field('secondary').value,
        ejected: field('ejected').value,
      };
      try {
        const { report: prediction } = predictKilonova(center(), input, state().time);
        const start = neutronOrbit(prediction, 0);
        const contact = neutronOrbit(prediction, 1);
        field('phase').textContent = 'Previsão da fusão';
        field('title').textContent =
          remnantName(prediction) + ' · ' + format(prediction.remaining) + ' M☉';
        field('detail').textContent =
          start.separationKm +
          ' → ' +
          contact.separationKm +
          ' km · ' +
          Math.round(start.secondsLeft * 1000) +
          ' ms até o contato';
        plotLight(field, prediction);
        field('warning').textContent = '';
        field('card').hidden = field('fire').disabled = field('normal').disabled = false;
        sceneState.stellarShot = {
          view,
          cancel: player.close,
          render(ctx, width, height, now, camera, normal) {
            draw(ctx, width, height, prediction, kilonovaFrame(prediction, null), camera, normal);
          },
        };
        return { prediction, input };
      } catch (error) {
        field('warning').textContent = error.message;
        field('card').hidden = field('fire').disabled = field('normal').disabled = true;
        sceneState.stellarShot = null;
        return null;
      }
    }

    function configure() {
      view = { yaw: 0, pitch: 0.72, zoom: 1 };
      const event = report();
      field('setup').hidden = field('start').hidden = !!event;
      field('result').hidden = !event;
      field('warning').textContent = '';
      if (event) {
        field('card').hidden = false;
        field('balance').textContent = kilonovaText(event, format);
        plotLight(field, event);
        lastTime = undefined;
        sceneState.stellarShot = {
          view,
          afterglow: true,
          cancel: player.close,
          render(ctx, width, height, now, camera, normal) {
            const frame = afterglowFrame(event, state().time - event.emitted);
            draw(ctx, width, height, event, frame, camera, normal);
          },
        };
        update();
        return;
      }
      const preset = getBinaryProfiles().kilonova;
      const star = center();
      const reuse = star.kind !== 'star' && star.mass >= 1 && star.mass <= neutronMassLimit;
      field('primary').value = reuse ? star.mass : preset.primaryMass;
      field('secondary').value = preset.secondaryMass;
      field('ejected').value = preset.ejected;
      field('intro').textContent =
        'O par de estrelas de nêutrons substitui ' +
        (star.name === 'Sol' ? 'o Sol' : star.name) +
        '.';
      field('guide').textContent =
        'O jogo forma um buraco negro acima de ' +
        format(neutronMassLimit) +
        ' M☉ restantes. O limite e a curva de luz são ilustrativos. A letra c indica a velocidade da luz.';
      preview();
    }

    action.ontoggle = () => {
      if (!action.open) {
        if (sceneState.stellarShot?.view === view && !sceneState.stellarShot?.sequence)
          sceneState.stellarShot = null;
        return;
      }
      configure();
      action.scrollIntoView({ block: 'start' });
    };

    function play(cinema) {
      const past = report();
      const prepared = past ? null : preview();
      if (!past && !prepared) return;
      const event = past ?? prepared.prediction;
      player.play({
        title:
          'Quilonova · ' + format(event.primaryMass) + ' + ' + format(event.secondaryMass) + ' M☉',
        yaw: 0,
        view,
        cinema,
        duration: kilonovaDuration,
        contactAt: kilonovaContact,
        commitAt: kilonovaContact,
        replayOnly: !!past,
        commit: () => api('kilonova', prepared.input),
        onFinish() {
          action.open = true;
          requestAnimationFrame(() => {
            if (action.open) action.scrollIntoView({ block: 'start' });
          });
        },
        draw: (ctx, width, height, seconds, camera, normal) =>
          draw(ctx, width, height, event, kilonovaFrame(event, seconds), camera, normal),
        describe: (seconds) => describeFrame(event, seconds, format),
        replayLabel: 'Rever quilonova',
        finishedLabel: 'Fusão concluída',
      });
    }

    field('fields').oninput = preview;
    field('cancel').onclick = player.close;
    field('fire').onclick = field('replay').onclick = () => play(true);
    field('normal').onclick = () => play(false);
    field('worlds').onclick = () => $('stellar-follow').click();
    for (const [name, days] of [
      ['minute', 15 / 1440],
      ['day', 1],
      ['week', 7],
    ])
      field(name).onclick = () => advance(days, field('steps'));
    return { update };
  }

  // Um remanescente de poucos quilômetros usa uma escala visual ampliada na bancada.
  function stellarDistance(body) {
    return Math.max(0.00001, (body.radius / KM_PER_AU) * 6.5);
  }

  function setupStellarLab({
    $,
    genesis,
    renderer,
    rgba,
    simulationSession,
    api,
    sceneState,
    navigationState,
    kinds,
    home,
  }) {
    const field = (name) => $('stellar-' + name);
    const scene = $('lab-dialog');
    const state = () => simulationSession.snapshot;
    let target = 'sun';
    const targetStar = (snapshot) => snapshot.bodies.find((body) => body.id === target);
    // Uma companheira criada na bancada pode não existir no cenário anterior.
    const originalStar = () =>
      targetStar(state().stellar_experiment?.before ?? state()) ?? targetStar(state());
    const targetExperiment = () => {
      const experiment = state().stellar_experiment;
      return (experiment?.target ?? 'sun') === target ? experiment : null;
    };
    const format = (value) =>
      value == null
        ? '—'
        : value.toLocaleString('pt-BR', {
            maximumSignificantDigits: 5,
            notation: value !== 0 && (value < 0.001 || value >= 1e6) ? 'scientific' : 'standard',
          });
    let lastReading = 0;
    let editing = false;
    const timeline = field('progress');
    const appliedProgress = () => targetExperiment()?.progress ?? 0;
    const aging = () => Number(timeline.value) > appliedProgress();
    let playing = false;
    function stopPlayback() {
      playing = false;
      field('play').textContent = 'Acelerar prévia';
    }
    function previewAge() {
      if (!aging()) return refresh();
      editing = true;
      field('fields').hidden = true;
      if (Number(timeline.value) >= 100) stopPlayback();
      update();
    }
    timeline.oninput = () => {
      stopPlayback();
      previewAge();
    };
    field('play').onclick = () => {
      if (playing) return stopPlayback();
      playing = true;
      field('play').textContent = 'Pausar prévia';
      timeline.value = Math.min(100, Number(timeline.value) + 2);
      previewAge();
    };
    field('reset').onclick = () => refresh();
    field('aging').ontoggle = () => {
      if (!field('aging').open) stopPlayback();
    };
    function row(label, before, after) {
      const tr = document.createElement('tr');
      for (const value of [label, format(before), format(after)]) {
        const td = document.createElement('td');
        td.textContent = value;
        tr.append(td);
      }
      return tr;
    }
    function inputs() {
      if (aging())
        return {
          kind: /** @type {const} */ ('star'),
          mode: /** @type {const} */ ('free'),
          progress: Number(timeline.value),
          activity: null,
        };
      const kind = field('kind').value;
      return {
        kind,
        mode: /** @type {const} */ ('free'),
        mass: field('mass').value,
        temperature: field('temperature').value,
        radius: field('radius').value,
        period: field('period').value,
        activity: kind === 'star' ? field('activity').value || null : null,
      };
    }
    function stellarType(body, predicting, stage) {
      if (body.kind !== 'star') return kinds[body.kind];
      if (body.brown_dwarf) return 'Anã marrom';
      if (predicting ? aging() : appliedProgress() > 0 && !body.giant_initial_mass)
        return stage.phase;
      return currentStarLabel(body, state(), predicting);
    }
    let renderOverview;
    function showOverview(body, values, predicting, stage) {
      const horizon = body.kind === 'black_hole';
      const rows = [
        ['Tipo', stellarType(body, predicting, stage)],
        ['Massa', format(values.mass) + ' M☉'],
        [horizon ? 'Horizonte' : 'Raio', format(values.radius) + ' R☉'],
        ['Raio em km', format(body.radius) + ' km'],
      ];
      if (!horizon) {
        rows.push(
          ['Temperatura', format(values.temperature) + ' K'],
          ['Luminosidade', format(values.luminosity) + ' L☉'],
        );
      }
      if (body.kind === 'star') rows.push(['Rotação', format(values.period) + ' dias']);
      renderOverview?.(body.name, rows, [predicting ? 'Previsão dos ajustes' : 'Estado atual']);
    }
    function showValues(preview, captured, predicting, stage) {
      const original = originalStar();
      const before = stellarValues(original);
      const after = stellarValues(preview);
      showOverview(preview, after, predicting, stage);
      field('column').textContent = predicting ? 'Previsão' : 'Agora';
      field('values').replaceChildren(
        ...Object.entries({
          mass: 'Massa · M☉',
          radius: 'Raio · R☉',
          temperature: 'Temp. · K',
          luminosity: 'Luminosidade · L☉',
          period: 'Rotação · d',
        }).map(([key, label]) =>
          row(
            label,
            key === 'period' && original.kind !== 'star' ? null : before[key],
            key === 'period' && preview.kind !== 'star' ? null : after[key],
          ),
        ),
      );
      sceneState.stellarPreview.world = showEnergy(preview, captured, predicting);
    }
    const linkedProperties = ['mass', 'radius', 'temperature', 'luminosity'];
    let adjustments;
    let dragStart;
    function showAdjustments() {
      const enabled = adjustments && field('kind').value === 'star';
      field('link-hint').hidden = !enabled;
      const radius = Number(field('radius').value);
      const temperature = Number(field('temperature').value);
      const luminosity = photosphereLuminosity(radius, temperature);
      field('luminosity').textContent = radius > 0 && temperature > 0 ? format(luminosity) : '—';
      for (const key of linkedProperties) {
        const slider = field(key + '-range');
        slider.hidden = !enabled && key === 'luminosity';
        if (slider.hidden) continue;
        const fallback = {
          mass: [0.001, 600],
          radius: [1e-6, 1e9 / SOLAR_RADIUS_KM],
          temperature: [1, 1e7],
        };
        slider.min = enabled ? adjustments.min(key) : Math.log10(fallback[key][0]);
        slider.max = enabled ? adjustments.max(key) : Math.log10(fallback[key][1]);
        const value = key === 'luminosity' ? luminosity : Number(field(key).value);
        if (value > 0) slider.value = Math.log10(value);
        slider.setAttribute('aria-valuetext', format(value));
      }
    }
    function update() {
      const star = targetStar(state());
      if (!star) return;
      reportExperiment(star);
      field('aging').hidden = star.kind !== 'star' || star.brown_dwarf || star.mass < 0.075;
      const progress = Number(timeline.value);
      const stage = agingTrackPoint(star.mass, progress);
      field('phase').textContent =
        stage.phase + ' · +' + format(stage.millionYears) + ' milhões de anos';
      field('play').disabled = progress >= 100;
      field('reset').disabled = !aging();
      timeline.disabled = appliedProgress() >= 100;
      field('photosphere').hidden = field('kind').value !== 'star';
      showAdjustments();
      field('guide').textContent =
        'Gravidade newtoniana. Plasma, deformação e discos ilustrativos. Nos remanescentes, a emissão é estimada e a rotação não é modelada.';
      const data = inputs();
      let preview = star;
      let captured = [];
      let invalid = '';
      if (editing) {
        try {
          ({ result: preview, captured } = aging()
            ? predictAging(star, state().bodies, appliedProgress(), progress)
            : predictExperiment(star, state().bodies, data, state().time));
        } catch (error) {
          invalid = error.message;
        }
      }
      sceneState.stellarPreview = {
        body: preview,
        editing,
        activity: invalid ? targetExperiment()?.activity : data.activity,
      };
      showValues(preview, captured, editing && !invalid, stage);
      field('warning').textContent = captured.length
        ? 'A expansão absorverá ' +
          captured.length +
          ' corpos, incluindo ' +
          captured
            .slice(0, 5)
            .map((b) => b.name)
            .join(', ') +
          '.'
        : invalid;
      if (invalid) {
        stopPlayback();
        field('steps').hidden = true;
        field('energy-note').textContent = 'Dados atuais. Corrija os ajustes para ver a previsão.';
      }
      field('apply').disabled = !!invalid || (!editing && appliedProgress() > 0);
      holes.inventory(preview);
      if (aging()) field('apply').textContent = 'Aplicar evolução';
      if (target === 'sun') {
        binary.update();
        kilonova.update();
      } else $('kilo-action').hidden = true;
    }
    function reportExperiment(star) {
      const experiment = targetExperiment();
      const original = originalStar();
      field('host').textContent = star.name + ' · ' + kinds[star.kind];
      field('undo').disabled = !state().stellar_experiment;
      field('undo').textContent = experiment?.beforeBinaryImpact
        ? '↶ Desfazer colisão'
        : '↶ Desfazer experimento';
      field('follow').hidden = !experiment || !!sceneState.stellarShot;
      let text = experiment
        ? kinds[original.kind] +
          ' → ' +
          kinds[star.kind] +
          ' · ' +
          format(original.mass) +
          ' → ' +
          format(star.mass) +
          ' M☉ · ' +
          format(luminositySolar(original)) +
          ' → ' +
          format(luminositySolar(star)) +
          ' L☉'
        : '';
      if (experiment?.captured.length) {
        const names = experiment.captured;
        // O resumo do último encontro já cita o doador.
        if (names.length > 1 || names[0] !== experiment.blackHole?.name)
          text +=
            ' · Capturas (' +
            names.length +
            ') · ' +
            (names.length > 4 ? '… ' : '') +
            names.slice(-4).join(', ');
      }
      if (experiment?.supernova) {
        const { intensity, ejected } = experiment.supernova;
        text += ' · Supernova · ' + intensity + '% · Ejetada ' + format(ejected) + ' M☉';
      }
      if (experiment?.encounter) text += ' · ' + encounterText(experiment.encounter, format);
      if (experiment?.kilonova) text += ' · ' + kilonovaText(experiment.kilonova, format);
      if (experiment?.blackHole) text += ' · ' + blackHoleText(experiment.blackHole, format);
      if (field('report').textContent !== text) field('report').textContent = text;
    }
    function refresh() {
      stopPlayback();
      timeline.min = appliedProgress();
      timeline.value = appliedProgress();
      field('fields').hidden = false;
      editing = false;
      const experiment = state().stellar_experiment;
      const star = targetStar(state());
      const original = originalStar();
      const values = stellarValues(star.kind === 'star' ? star : original);
      adjustments = stellarAdjustments(values, getMainSequence());
      field('kind').value = star.kind;
      field('mass').value = star.mass;
      dragStart = null;
      for (const key of ['temperature', 'radius', 'period']) field(key).value = values[key];
      field('activity').value = targetExperiment()?.activity ?? '';
      player.showActions();
      if (
        experiment?.supernova ||
        experiment?.kilonova ||
        experiment?.blackHole ||
        sceneState.stellarShot?.sequence
      ) {
        navigationState.cameraTransition = null;
        navigationState.distance = navigationState.targetDistance = stellarDistance(star);
      }
      update();
    }
    const player = createStellarPlayer({
      $,
      state,
      isPrimary: () => target === 'sun',
      sceneState,
      genesis,
      renderer,
      refresh,
    });
    async function advance(days, buttons = field('steps')) {
      const status = field('step-status');
      status.textContent = '';
      try {
        const start = state().time;
        const result = await api('lab-step', { days });
        if (sceneState.stellarPreview) refresh();
        if (result.time - start < days - 1e-5)
          status.textContent =
            'Avanço parcial de ' +
            format(result.time - start) +
            ' dias. Uma órbita curta atingiu o limite de passos.';
      } catch (error) {
        status.textContent = error.message;
      }
      if (status.textContent) {
        buttons.after(status);
        status.scrollIntoView({ block: 'nearest' });
      }
    }
    const showEnergy = setupStellarEnergy({ field, state, row, update, advance, kinds });
    const controls = { $, state, api, refresh, format, renderer, rgba, sceneState, player };
    const kilonova = setupKilonova({ ...controls, advance });
    setupLaunch({ ...controls, genesis });
    const holes = setupBlackHoleLab({ ...controls, inputs, advance });
    const binary = setupStellarBinary({
      ...controls,
      advance,
      frameSystem(system) {
        scene.close();
        home();
        navigationState.targetDistance = Math.max(0.0001, 3.8 * systemSpan(system));
      },
    });
    field('tab').onclick = () => {
      const workspace = field('workspace');
      workspace.hidden = !workspace.hidden;
      if (workspace.hidden) player.close();
      scene.dataset.area = workspace.hidden ? '' : 'stellar';
      field('tab').setAttribute('aria-expanded', String(!workspace.hidden));
    };
    field('fields').onchange = () => {
      dragStart = null;
    };
    field('fields').oninput = (event) => {
      const property = linkedProperties.find((key) => event?.target === field(key + '-range'));
      if (property && (!adjustments || field('kind').value !== 'star')) {
        field(property).value = Number((10 ** Number(event.target.value)).toPrecision(10));
        dragStart = null;
      } else if (adjustments && property) {
        // Voltar com o mouse ao ponto inicial deve desfazer também as correções.
        if (dragStart?.property !== property) {
          dragStart = { property };
          for (const key of ['mass', 'radius', 'temperature'])
            dragStart[key] = Number(field(key).value) || stellarValues(targetStar(state()))[key];
        }
        const values = adjustments.adjust(property, 10 ** Number(event.target.value), dragStart);
        for (const [key, value] of Object.entries(values))
          field(key).value = Number(value.toPrecision(10));
      } else dragStart = null;
      editing = true;
      update();
    };
    field('orbit').onclick = () => {
      scene.close();
      home();
    };
    async function run(undo) {
      stopPlayback();
      try {
        const restorePair = undo && state().stellar_experiment?.beforeBinaryImpact;
        if (!restorePair) player.close();
        field('step-status').textContent = '';
        if (undo) await api('stellar-undo');
        else await api('stellar', { ...inputs(), target });
        if (!sceneState.stellarPreview) return;
        if (!targetStar(state())) return scene.close();
        // Reenquadrar apenas ao aplicar. A prévia nunca desloca o sistema físico.
        navigationState.cameraTransition = null;
        navigationState.distance = navigationState.targetDistance = stellarDistance(
          targetStar(state()),
        );
        refresh();
        if (restorePair) {
          $('binary-action').open = true;
          $('binary-action').scrollIntoView({ block: 'start' });
        }
        if (field('energy').open && field('settings').open)
          field('energy').scrollIntoView({ block: 'start' });
      } catch (error) {
        field('warning').textContent = error.message;
      }
    }
    field('apply').onclick = () => run(false);
    field('undo').onclick = () => run(true);

    return {
      get canAdvance() {
        const shot = sceneState.stellarShot;
        return !editing && (!shot || shot.afterglow || (shot.binary && !shot.draft));
      },
      open(showPanel, id = 'sun') {
        target = id;
        renderOverview = showPanel;
        field('step-status').textContent = '';
        field('workspace').hidden = true;
        field('tab').setAttribute('aria-expanded', 'false');
        scene.dataset.area = '';
        $('binary-action').open = false;
        if (target !== 'sun') field('settings').open = true;
        refresh();
      },
      update() {
        for (const name of ['day', 'month', 'quarter-hour'])
          field(name).disabled = !!simulationSession.cancelTimeAdvance;
        const now = performance.now();
        if (now - lastReading > 400) {
          lastReading = now;
          if (playing) {
            if (!field('settings').open || field('workspace').hidden) stopPlayback();
            else {
              timeline.value = Math.min(100, Number(timeline.value) + 2);
              return previewAge();
            }
          }
          update();
        }
      },
      close() {
        renderOverview = null;
        stopPlayback();
        player.close();
        $('nova-armed').checked = false;
        sceneState.stellarPreview = null;
      },
    };
  }

  // New scenarios start on today’s calendar date; old files without an epoch retain J2000.
  const SIMULATION_EPOCH_MS = Date.UTC(2000, 0, 1, 12);
  const simulationDateFormatter = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const simulationClockFormatter = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  function formatSimulationDate(days, epoch) {
    const origin = epoch ? Date.parse(epoch) : SIMULATION_EPOCH_MS;
    const date = new Date(origin + days * MILLISECONDS_PER_DAY);
    if (!Number.isFinite(date.getTime())) {
      // Gregorian dates repeat every 400 years (146097 days), beyond Date's range.
      const cycles = Math.floor(days / 146097);
      const within = new Date(origin + (days - cycles * 146097) * MILLISECONDS_PER_DAY);
      const year = within.getUTCFullYear() + cycles * 400;
      const month = String(within.getUTCMonth() + 1).padStart(2, '0');
      const day = String(within.getUTCDate()).padStart(2, '0');
      return {
        date: `${day}/${month}/${year}`,
        clock: simulationClockFormatter.format(within) + ' UTC aprox.',
        iso: `+${String(year).padStart(6, '0')}-${month}-${day}T${within.toISOString().slice(11)}`,
      };
    }
    return {
      date: simulationDateFormatter.format(date),
      clock: simulationClockFormatter.format(date) + ' UTC aprox.',
      iso: date.toISOString(),
    };
  }

  // Keep a bounded window even when the panel stays open throughout a session.
  function createDiagnostics(session) {
    const panel = document.createElement('pre');
    panel.id = 'diagnostics';
    panel.style.cssText =
      'position:fixed;bottom:5rem;left:1rem;z-index:9999;pointer-events:none;background:#071120ed;color:#cff6ff;padding:12px;border:1px solid #487482;border-radius:8px;font:12px/1.55 monospace';
    document.body.append(panel);
    const samples = new Map();
    let previous;
    let refreshed = -Infinity;

    function record(metric, milliseconds) {
      if (!samples.has(metric)) samples.set(metric, []);
      const values = samples.get(metric);
      values.push(milliseconds);
      if (values.length > 120) values.shift();
    }

    function mean(metric) {
      const values = samples.get(metric);
      return values?.length
        ? values.reduce((sum, value) => sum + value, 0) / values.length
        : undefined;
    }

    function refresh(state) {
      const frame = mean('frame');
      const time = (key) => mean(key)?.toFixed(2) ?? '—';
      const debris = state.bodies.filter((body) => body.debris).length;
      panel.textContent = [
        `${frame ? (1000 / frame).toFixed(1) : '—'} FPS · quadro ${time('frame')} ms`,
        `Desenho ${time('render')} ms · física ${time('physics')} ms`,
        `Cópia ${time('copy')} ms · ΔE/E ${state.energy_error?.toExponential(2) ?? '—'}`,
        `Worker ${time('worker')} ms · comunicação ${time('transfer')} ms`,
        `${state.bodies.length} corpos · ${debris} partículas de detritos`,
        `${diagnostics.stars} estrelas visíveis`,
      ].join('\n');
    }

    const diagnostics = {
      samples,
      record,
      stars: 0,
      wrapRender(draw) {
        return (now = performance.now()) => {
          const start = performance.now();
          draw(now);
          record('render', performance.now() - start);
          if (previous !== undefined && now > previous) record('frame', now - previous);
          previous = now;
          if (session.snapshot && now - refreshed >= 500) {
            refresh(session.snapshot);
            refreshed = now;
          }
        };
      },
    };
    return diagnostics;
  }

  // Each instance owns its mutable state. Controllers receive only the groups they use.
  function createApplicationState() {
    return {
      navigationState: {
        viewMode: 'galaxy',
        stellarView: 'all',
        selected: null,
        following: false,
        systemRoot: null,
        cameraTransition: null,
        yaw: 0.35,
        pitch: 0.66,
        roll: 0,
        distance: 42,
        targetDistance: 42,
        lastCameraFrame: 0,
      },
      surfaceState: {
        surfaceBody: null,
        surfaceYaw: 0,
        surfacePitch: 0.2,
        surfaceRoll: 0,
        surfaceZoom: 1,
        surfaceFrameKey: '',
        surfaceTour: true,
        surfaceLastNow: 0,
        impactRotation: null,
        focusInterface: false,
      },
      sceneState: {
        width: 0,
        height: 0,
        hits: [],
        trails: new Map(),
        orbitCache: [],
        orbitStamp: -Infinity,
        lastTrail: -Infinity,
        showOrbits: true,
        showLabels: true,
        realScale: false,
        pointers: new Map(),
        drag: null,
        pinched: false,
        compactAnimationTime: 0,
        stellarPreview: null,
        stellarShot: null,
      },
      simulationSession: {
        lastStateAt: 0,
        scenarioGeneration: 0,
        cancelTimeAdvance: null,
        timePlayback: null,
        lastPlaybackUI: 0,
        speedTimer: undefined,
        adaptiveTime: true,
        effectivePlaybackSpeed: null,
        queue: Promise.resolve(),
        online: false,
        snapshot: null,
      },
      galaxyState: {
        galaxyBusy: false,
        initialGalaxyView: true,
        civilizationMap: null,
        switchingSystem: false,
        galaxyTimeOffset: 0,
      },
      comparisonState: {
        orbitComparison: null,
        comparisonTarget: null,
        comparisonTracks: new Map(),
        seenImpacts: new Set(),
        historySignature: '',
      },
    };
  }

  /** @import {TimeJump, Evolve} from '../../types/commands' */
  const minimumOrbitSeconds = 24;

  function createClockController({
    simulationSession,
    galaxyState,
    navigationState,
    surfaceState,
    sceneState,
    localSimulation,
    $,
    planetRenderer,
    AU,
    number,
    genesis,
    labUI,
    smoothRange,
    acceptState,
    cross,
    bodyVisualRadius,
  }) {
    function stellarSpeedLimit(snapshot, system, center, scale, cameraDistance) {
      if (!system) return snapshot.speed;
      const shot = sceneState.stellarShot;
      const liveView = shot?.binary && !shot.draft;
      if (!liveView && !system.stars.includes(center)) return snapshot.speed;

      const magnification =
        !sceneState.stellarPreview &&
        !navigationState.following &&
        navigationState.stellarView === 'all' &&
        !sceneState.realScale
          ? pairMagnification(system)
          : 1;
      let limit = snapshot.speed;
      for (const orbit of system.orbits) {
        const { distanceAu, periodDays, separation, relative } = orbit;
        if (!(distanceAu > 0)) continue;
        // A bancada enquadra o sistema com câmera própria, independente do zoom orbital.
        const apparentDistance = distanceAu * (orbit === system.inner ? magnification : 1);
        const visibility = liveView
          ? 1
          : smoothRange(4, 20, apparentDistance * scale) *
            (1 - smoothRange(0.5, 1.2, apparentDistance / cameraDistance));
        if (visibility <= 0) continue;
        // O período protege a volta inteira. A velocidade angular também limita
        // a passagem pelo periastro e as trajetórias abertas, sem período.
        const angularSpeed = Math.hypot(...cross(separation, relative)) / distanceAu ** 2;
        const daysPerTurn = Math.min(periodDays ?? Infinity, (2 * Math.PI) / angularSpeed);
        limit = Math.min(limit, daysPerTurn / (minimumOrbitSeconds * visibility));
      }
      return limit;
    }

    function surfaceWorld(snapshot) {
      if (
        !$('surface-dialog').open ||
        surfaceState.impactRotation != null ||
        !snapshot.bodies.some((body) => body.binary_companion)
      )
        return null;
      return snapshot.bodies.find(
        (body) => body.id === surfaceState.surfaceBody && ['planet', 'moon'].includes(body.kind),
      );
    }
    function adaptiveSpeedLimit(snapshot) {
      const base = snapshot.speed;
      const world = surfaceWorld(snapshot);
      if (world && simulationSession.adaptiveTime && navigationState.viewMode === 'solar')
        return Math.min(base, Math.abs(getPlanetRenderer().profile(world).period) / 60);
      if (
        !simulationSession.adaptiveTime ||
        navigationState.viewMode !== 'solar' ||
        ($('surface-dialog').open && surfaceState.impactRotation == null)
      )
        return base;
      const root = snapshot.bodies.find((b) => b.id === navigationState.systemRoot);
      const focus =
        (navigationState.following &&
          snapshot.bodies.find((b) => b.id === navigationState.selected)) ||
        root;
      const center =
        focus ||
        snapshot.bodies.find((b) => b.id === navigationState.stellarView && b.kind === 'star') ||
        snapshot.bodies.find((b) => b.id === 'sun');
      if (!center) return base;
      // Brake for the destination before arriving; accelerate only as the camera
      // actually moves away. The same distance serves wheel, pinch and buttons.
      const cameraDistance = Math.max(
        1e-9,
        Math.min(navigationState.distance, navigationState.targetDistance),
      );
      const focal = Math.max(1, Math.min(sceneState.width, sceneState.height)) * 1.16;
      const scale = focal / cameraDistance;
      const system = stellarViewSystem(snapshot);
      let limit = stellarSpeedLimit(snapshot, system, center, scale, cameraDistance);
      const tripleOverview =
        system &&
        !focus &&
        !sceneState.stellarPreview &&
        navigationState.stellarView === 'all' &&
        system.tertiaryHost;
      // Na bancada a distância da câmera do horizonte não indica o tamanho
      // do par. Proteger também a queda radial e a cauda após uma ruptura.
      if (snapshot.bodies.some((b) => b.kind === 'black_hole')) {
        for (const { donor, hole, overflow } of sceneFlows(snapshot)) {
          if (!overflow || (!sceneState.stellarPreview && center !== hole && center !== donor))
            continue;
          const distance = Math.hypot(...donor.position.map((x, k) => x - hole.position[k]));
          const visibility = sceneState.stellarShot?.binary
            ? 1
            : smoothRange(4, 20, distance * scale);
          if (!visibility) continue;
          const period =
            2 * Math.PI * Math.sqrt(distance ** 3 / (G * (hole.mass + (donor.mass ?? 0))));
          limit = Math.min(limit, period / (minimumOrbitSeconds * visibility));
        }
      }
      if (center.kind === 'star' || (focus && ['planet', 'moon'].includes(focus.kind))) {
        // Stars also center the system without explicit tracking. Ignore the
        // enlarged map marker so distant stars never slow the overview.
        const radius =
          center.kind === 'star' ? (center.radius / AU) * scale : bodyVisualRadius(center, { scale });
        const detail = smoothRange(8, 120, radius);
        for (const stream of center.impact_streams || []) {
          if (stream.fate === 'fallback' && detail > 0)
            limit = Math.min(limit, stream.duration / (9 * detail));
        }
        const period = Math.abs(getPlanetRenderer().profile(center).period);
        // A detailed globe takes at least a minute per revolution.
        if (detail > 0 && period > 0) limit = Math.min(limit, period / (60 * detail));
      }
      // Give a launched world several seconds to traverse one target radius.
      // This caps the shared playback clock only while the pair is closing.
      for (const source of snapshot.bodies) {
        const small = source.parent && ['asteroid', 'comet'].includes(source.kind);
        // O brilho acompanha o voo sem frear o relógio do laboratório.
        if (small && source.id.startsWith('meteor-')) continue;
        if (!small && (!source.disruptive || !['planet', 'moon'].includes(source.kind))) continue;
        const host = snapshot.bodies.find((b) => b.id === source.parent);
        if (!host || !(focus?.id === host.id || focus?.id === source.id)) continue;
        const offset = source.position.map((v, k) => v - host.position[k]);
        const velocity = source.velocity.map((v, k) => v - host.velocity[k]);
        const radii = (Math.hypot(...offset) * AU) / Math.max(host.radius, source.radius);
        if (
          offset.reduce((sum, v, k) => sum + v * velocity[k], 0) < 0 &&
          radii < (small ? 3 : planetRenderer.tideSettings.startRadii)
        ) {
          // Give a nearby projectile a visible approach without slowing a distant orbit.
          const seconds = small ? 2 * smoothRange(8, 90, bodyVisualRadius(host, { scale })) : 5;
          if (seconds > 0)
            limit = Math.min(limit, host.radius / (AU * Math.hypot(...velocity) * seconds));
        }
      }
      for (const body of snapshot.bodies) {
        if (
          root
            ? body.parent !== root.id || body.kind !== 'moon'
            : body.parent || body.kind !== 'planet'
        )
          continue;
        if (body.id === center.id) continue;
        // Medir o tamanho da órbita a partir da hospedeira. A separação
        // entre as estrelas não torna visíveis os planetas de Próxima.
        const reference = tripleOverview ? orbitalReference(system, body) : center;
        const offset = body.position.map((v, k) => v - reference.position[k]);
        const radius = Math.hypot(...offset);
        const pixels = radius * scale;
        // Smooth visibility weights avoid rate jumps at the edge of the view and
        // keep distant catalogue moons from governing a close-up of the planet.
        const visibility =
          smoothRange(4, 20, pixels) * (1 - smoothRange(0.5, 1.2, radius / cameraDistance));
        if (visibility <= 0) continue;
        const velocity = body.velocity.map((v, k) => v - reference.velocity[k]);
        const screenSpeed = Math.hypot(...velocity) * scale;
        const angularSpeed =
          radius > 0 ? Math.hypot(...cross(offset, velocity)) / (radius * radius) : 0;
        if (screenSpeed > 0) limit = Math.min(limit, 100 / (screenSpeed * visibility));
        if (angularSpeed > 0)
          limit = Math.min(limit, (2 * Math.PI) / (minimumOrbitSeconds * angularSpeed * visibility));
      }
      return limit;
    }
    localSimulation.playbackSpeed = (snapshot, elapsed) => {
      // A compilação no primeiro acesso pode durar vários segundos. Desconte
      // a espera do relógio automático sem mudar a pausa ou a velocidade salva.
      if (galaxyState.switchingSystem) return 0;
      if (genesis.active) return genesis.rate(snapshot);
      if (sceneState.stellarShot?.playing) return 0;
      const limit = adaptiveSpeedLimit(snapshot);
      const bypass =
        !simulationSession.adaptiveTime ||
        navigationState.viewMode !== 'solar' ||
        ($('surface-dialog').open && surfaceState.impactRotation == null && !surfaceWorld(snapshot));
      // Braking is immediate to prevent a fast spin on arrival. Recovery is gradual
      // and multiplicative, so going back from minutes/s to days/s feels continuous.
      if (
        bypass ||
        simulationSession.effectivePlaybackSpeed === null ||
        limit <= simulationSession.effectivePlaybackSpeed
      )
        simulationSession.effectivePlaybackSpeed = limit;
      else if (!snapshot.paused)
        simulationSession.effectivePlaybackSpeed = Math.exp(
          Math.log(simulationSession.effectivePlaybackSpeed) +
            (Math.log(limit) - Math.log(simulationSession.effectivePlaybackSpeed)) *
              (1 - Math.exp(-elapsed / 1.2)),
        );
      return simulationSession.effectivePlaybackSpeed;
    };
    function updateSpeedSlider(actual, formatted) {
      const slider = $('speed');
      const adaptive = simulationSession.adaptiveTime;
      if (slider.disabled !== adaptive) {
        slider.disabled = adaptive;
        slider.step = adaptive ? 'any' : '1';
      }
      if (adaptive) {
        // A escala manual começa em 0,1 dia/s. O logaritmo em segundos
        // mantém visíveis as velocidades menores e inclui zero na escala.
        const maximum = simulationSession.snapshot.speed;
        slider.value =
          (100 * Math.log1p(actual * SECONDS_PER_DAY)) / Math.log1p(maximum * SECONDS_PER_DAY);
        slider.ariaValueText = formatted;
      } else {
        slider.ariaValueText = null;
        if (document.activeElement !== slider) slider.value = speedPercent(actual);
      }
    }

    function updateAdaptiveTime() {
      if (!simulationSession.snapshot) return;
      const limit = adaptiveSpeedLimit(simulationSession.snapshot);
      const speed = Math.min(limit, simulationSession.effectivePlaybackSpeed ?? limit);
      const active =
        simulationSession.adaptiveTime &&
        navigationState.viewMode === 'solar' &&
        (!$('surface-dialog').open || !!surfaceWorld(simulationSession.snapshot));
      const actual = active ? speed : simulationSession.snapshot.speed;
      const formatted =
        actual < 1 / 24
          ? `${number(actual * 1440, 1)} min/s`
          : actual < 1
            ? `${number(actual * 24, 1)} h/s`
            : `${number(actual, 1)} dias/s`;
      updateSpeedSlider(actual, formatted);
      $('adaptive-time').checked = simulationSession.adaptiveTime;
      $('effective-speed').textContent = simulationSession.snapshot.paused
        ? 'Pausado'
        : `Efetiva: ${formatted}`;
      $('effective-speed').title = active
        ? 'O zoom e o movimento dos corpos limitam o avanço de todo o sistema.'
        : 'Velocidade manual. A adaptação está desligada ou suspensa nesta vista.';
    }

    let toastTimer;
    function toast(message) {
      $('toast').textContent = message;
      $('toast').hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => ($('toast').hidden = true), 4200);
    }
    /**
     * @param {[data: TimeJump, path: 'time-jump'] | [data: Evolve, path?: 'lab-action']} args
     */
    async function advanceTimeInWorker(...args) {
      const [data, command] = args;
      const path = command ?? 'lab-action';
      const seconds = data.replaySeconds ?? 0;
      if (!Number.isFinite(seconds) || seconds < 0 || seconds > 3600 || (seconds > 0 && seconds < 1))
        throw new Error('A reprodução deve durar de 1 segundo a 60 minutos.');
      const replay = seconds > 0;
      const snapshot = localSimulation.request('state');
      let worker;
      let url;
      let timer;
      let release;
      const releaseFrame = () => release?.();
      let closed = false;
      let rejectWorker;
      const cancellation = new Error('Avanço cancelado pela troca de cenário.');
      simulationSession.cancelTimeAdvance = () => {
        closed = true;
        rejectWorker?.(cancellation);
        releaseFrame();
      };
      let skip = false;
      let previousPercent = 0;
      const fields = ['game-years', 'game-time-mode', 'game-replay-duration', 'game-replay-unit'];
      const disabled = fields.map((id) => $(id).disabled);
      fields.forEach((id) => ($(id).disabled = true));
      $('game-time-progress').hidden = false;
      $('game-time-bar').value = 0;
      $('game-time-status').textContent = replay ? 'Preparando evolução…' : 'Calculando avanço…';
      $('game-time-skip').hidden = !replay;
      $('game-time-skip').onclick = () => {
        skip = true;
        simulationSession.timePlayback = null;
        planetRenderer.playbackRotation = null;
        clearTimeout(timer);
        releaseFrame();
        $('game-time-skip').hidden = true;
      };
      const progress = (value) => {
        $('game-time-bar').value = value.percent;
        if (value.percent % 10 === 0)
          $('game-time-status').textContent =
            `${number(value.percent, 0)}% · ${number((data.years * value.percent) / 100, 0)} de ${number(data.years, 0)} anos`;
        if (path === 'time-jump')
          $('galaxy-step').textContent = `Avançando · ${number(value.percent, 0)}%`;
        else labUI.progress(value);
      };
      const showFrame = async (frame, ready = () => {}) => {
        if (closed) throw cancellation;
        if (skip) {
          ready();
          progress(frame.progress);
          return;
        }
        if (!simulationSession.timePlayback)
          simulationSession.timePlayback = createTimePlayback(
            snapshot,
            data.years,
            seconds,
            getPlanetRenderer().profile,
            planetRenderer.reducedMotion,
          );
        const duration = seconds * 10 * (frame.progress.percent - previousPercent);
        previousPercent = frame.progress.percent;
        acceptState(
          simulationSession.timePlayback.begin(frame.state, performance.now(), duration),
          true,
        );
        planetRenderer.playbackRotation = simulationSession.timePlayback.rotation;
        // Calculate the following snapshot while the current transition is drawn.
        ready();
        await new Promise((resolve) => {
          release = resolve;
          timer = setTimeout(resolve, duration);
        });
        release = null;
        if (closed) throw cancellation;
        if (!skip && simulationSession.timePlayback) {
          simulationSession.timePlayback.sample(simulationSession.timePlayback.started + duration);
          simulationSession.snapshot = simulationSession.timePlayback.finish();
        }
        progress(frame.progress);
      };
      try {
        if (typeof Worker !== 'undefined' && getTimeWorker()) {
          try {
            url = URL.createObjectURL(new Blob([getTimeWorker()], { type: 'text/javascript' }));
            worker = new Worker(url);
          } catch {
            if (url) URL.revokeObjectURL(url);
            url = null;
          }
        }
        if (!worker) {
          // Use an isolated engine so failures preserve the original scenario here too.
          const simulation = createLocalSimulation();
          simulation.request('resume', snapshot);
          simulation.request('tides', localSimulation.tideSettings);
          simulation.onTimeProgress = progress;
          if (replay) return await simulation.replayYears(path, data, showFrame);
          if (command === 'time-jump') return simulation.request('time-jump', data);
          return simulation.request('lab-action', data);
        }
        return await new Promise((resolve, reject) => {
          rejectWorker = reject;
          const record = !replay && localSimulation.recordTiming;
          let frames = Promise.resolve();
          worker.onmessage = async (event) => {
            if (closed) return;
            const result = event.data;
            try {
              if (result.frame) {
                frames = frames.then(() =>
                  showFrame(result.frame, () => worker.postMessage({ nextFrame: true })),
                );
                frames.catch(reject);
                return;
              }
              if (result.progress) {
                progress(result.progress);
                return;
              }
              if (result.error) reject(new Error(result.error));
              else {
                if (record && Number.isFinite(result.workerMs)) {
                  record('worker', result.workerMs);
                  // Includes startup, queueing and structured cloning in both directions.
                  record('transfer', Math.max(0, performance.now() - sent - result.workerMs));
                }
                await frames;
                resolve(result.state);
              }
            } catch (error) {
              reject(error);
            }
          };
          worker.onerror = () =>
            reject(
              new Error(
                'Não foi possível concluir o avanço do tempo. O cenário anterior foi preservado.',
              ),
            );
          const sent = record ? performance.now() : 0;
          worker.postMessage({
            ...(record && { measure: true }),
            state: snapshot,
            data,
            path,
            replay,
            tideSettings: localSimulation.tideSettings,
          });
        });
      } catch (error) {
        acceptState(snapshot, true);
        throw error;
      } finally {
        closed = true;
        simulationSession.cancelTimeAdvance = null;
        releaseFrame();
        clearTimeout(timer);
        worker?.terminate();
        if (url) URL.revokeObjectURL(url);
        simulationSession.timePlayback = null;
        planetRenderer.playbackRotation = null;
        fields.forEach((id, i) => ($(id).disabled = disabled[i]));
        $('game-time-progress').hidden = true;
        $('game-time-skip').onclick = null;
        if (path === 'time-jump') $('galaxy-step').textContent = 'Avançar tempo';
      }
    }

    return { updateAdaptiveTime, toast, advanceTimeInWorker, adaptiveSpeedLimit };
  }

  function createSimulationController({
    simulationSession,
    galaxyState,
    comparisonState,
    navigationState,
    sceneState,
    localSimulation,
    $,
    planetRenderer,
    number,
    simulationCalendar,
    genesis,
    labUI,
    updateAdaptiveTime,
    toast,
    advanceTimeInWorker,
    buildList,
    updateSystemNavigation,
    updateInspector,
    trailWindowDays,
    stopOrbitComparison,
    updateImpactHistory,
    enterGalaxy,
    updateGalaxyTime,
    updateCivilization,
  }) {
    function recordTrailPoint(body, time, root, parent) {
      const trail = sceneState.trails.get(body.id) ?? [];
      const previous = trail.at(-1);
      if (previous?.time === time) return;
      const windowDays = trailWindowDays(body, parent);
      if (previous && time - previous.time > windowDays * 0.15) trail.length = 0;
      while (trail.length && trail[0].time < time - windowDays) trail.shift();
      trail.push({ p: [...body.position], time, root: root ? [...root.position] : null });
      if (trail.length > 180) trail.shift();
      sceneState.trails.set(body.id, trail);
    }

    function sampleSolarTrails(bodies, timeDays) {
      if (
        navigationState.viewMode !== 'solar' ||
        navigationState.systemRoot ||
        !sceneState.showOrbits
      )
        return;
      const sun = bodies.find((body) => body.id === 'sun');
      if (!sun) return;
      for (const body of bodies) {
        if (body === sun || body.parent) continue;
        const previous = sceneState.trails.get(body.id)?.at(-1);
        if (previous) {
          // Uma corda de 2,5% do raio equivale a cerca de 1,4° em órbita circular.
          // Usar distâncias ao quadrado evita raízes e alocações a cada passo.
          let radiusSquared = 0;
          let displacementSquared = 0;
          for (let k = 0; k < 3; k++) {
            radiusSquared += (body.position[k] - sun.position[k]) ** 2;
            displacementSquared += (body.position[k] - previous.p[k]) ** 2;
          }
          if (displacementSquared < 0.025 ** 2 * radiusSquared) continue;
        }
        recordTrailPoint(body, timeDays, null, sun);
      }
    }
    localSimulation.onPlaybackStep = sampleSolarTrails;

    /** @overload
     * @param {...import('../../types/commands').ScreenCommand} args
     * @returns {Promise<import('../../types/simulation').SimulationState>} */
    function api(path, data = {}, options = {}) {
      const replacing = path === 'reset' || path === 'load' || path === 'stellar-undo';
      if (replacing) {
        // Invalidate even a jump still waiting for its turn in the command queue.
        simulationSession.scenarioGeneration++;
        simulationSession.cancelTimeAdvance?.();
        clearTimeout(simulationSession.speedTimer);
      }
      const generation = simulationSession.scenarioGeneration;
      const result = simulationSession.queue.then(async () => {
        const jump = path === 'time-jump' || (path === 'lab-action' && data.action === 'game_evolve');
        const checkScenario = () => {
          if (generation !== simulationSession.scenarioGeneration)
            throw new Error('Avanço cancelado pela troca de cenário.');
        };
        if (jump) checkScenario();
        if (
          path === 'lab-action' ||
          path === 'time-jump' ||
          path === 'stellar' ||
          path === 'stellar-binary' ||
          path === 'stellar-binary-impact' ||
          path === 'black-hole-encounter' ||
          path === 'supernova' ||
          path === 'kilonova' ||
          path === 'stellar-launch'
        )
          stopOrbitComparison();
        let payload;
        if (jump) {
          const advanced = await advanceTimeInWorker(data, path);
          checkScenario();
          payload = localSimulation.request('resume', advanced);
        } else payload = localSimulation.request(path, data);
        if (path === 'collision-launch')
          planetRenderer.prepareCollision(
            payload.bodies.find((body) => body.id === data.target),
            payload.bodies.find((body) => body.id === data.source),
          );
        if (path === 'tides') planetRenderer.tideSettings = { ...localSimulation.tideSettings };
        if (path === 'stellar-binary' || path === 'stellar-binary-impact') {
          sceneState.trails.delete('sun');
          for (const star of payload.bodies.filter((b) => b.kind === 'star'))
            sceneState.trails.delete(star.id);
          sceneState.lastTrail = -Infinity;
        }
        if (path === 'black-hole-encounter' || path === 'stellar-launch') {
          // A bancada reposiciona o participante. Não ligar as duas órbitas
          // com um segmento que nunca foi percorrido.
          if (data.source) sceneState.trails.delete(data.source);
          sceneState.lastTrail = -Infinity;
        }
        if (replacing) {
          genesis.close();
          sceneState.stellarShot?.cancel?.();
          simulationSession.effectivePlaybackSpeed = null;
          stopOrbitComparison();
          if (!options.keepLabUndo) labUI.resetUndo();
          sceneState.trails.clear();
          sceneState.lastTrail = -Infinity;
          sceneState.orbitCache = [];
          sceneState.orbitStamp = -Infinity;
          sceneState.hits = [];
          navigationState.cameraTransition = null;
        }
        if (path === 'load' && options.playback)
          payload = localSimulation.request('control', options.playback);
        // A new step or speed command supersedes any close-up of the previous
        // interval. Only the dedicated formation button requests a disk replay.
        if (
          path === 'lab-step' ||
          path === 'collision-launch' ||
          (path === 'control' && 'speed' in data)
        )
          planetRenderer.stopLunarPlayback();
        acceptState(
          payload,
          jump || options.skipPresentation || replacing,
          options.replayDisk,
          replacing,
        );
        return payload;
      });
      simulationSession.queue = result.catch(() => {});
      return result;
    }
    function setConnection(value) {
      if (simulationSession.online === value && $('connection').textContent !== 'Conectando…') return;
      simulationSession.online = value;
      $('connection').textContent = value ? 'Simulação local · standalone' : 'Simulação interrompida';
      $('connection').classList.toggle('offline', !value);
    }
    async function poll() {
      // A troca solicita o estado assim que a cena estiver pronta. Enquanto
      // isso, evite clonar o catálogo e reconstruir os painéis sob o diálogo.
      if (galaxyState.switchingSystem) {
        setTimeout(poll, 55);
        return;
      }
      try {
        await api('state');
        if (galaxyState.initialGalaxyView) {
          galaxyState.initialGalaxyView = false;
          enterGalaxy();
        }
        setConnection(true);
      } catch {
        setConnection(false);
      }
      setTimeout(poll, simulationSession.online ? 55 : 1800);
    }
    function acceptState(next, suppressImpacts = false, replayDisk = false, replacing = false) {
      const newImpacts = (next.events || []).filter((e) => !comparisonState.seenImpacts.has(e.id));
      if (suppressImpacts) {
        comparisonState.seenImpacts.clear();
        comparisonState.historySignature = '';
      }
      if (simulationSession.snapshot && !suppressImpacts) {
        for (const event of newImpacts) {
          if (navigationState.selected === event.removed) navigationState.selected = event.survivor;
          if (navigationState.systemRoot === event.removed) {
            const survivor = next.bodies.find((b) => b.id === event.survivor);
            navigationState.systemRoot = survivor?.kind === 'planet' ? survivor.id : null;
            if (!navigationState.systemRoot) {
              navigationState.following = false;
              navigationState.targetDistance = 42;
            }
          }
        }
        if (newImpacts.length) {
          const e = newImpacts.at(-1);
          toast(
            isKilonovaContact(e)
              ? `Quilonova · ${e.names[0]} e ${e.names[1]} · ${number(e.ejected_mass_solar, 3)} M☉ ejetadas`
              : `${e.names[1]} colidiu com ${e.names[0]} · ${number(e.speed_kms, 1)} km/s${e.second_survivor ? ' · ambos sobreviveram' : ''}`,
          );
        }
      }
      for (const e of next.events || []) comparisonState.seenImpacts.add(e.id);
      if (comparisonState.seenImpacts.size > 200)
        comparisonState.seenImpacts = new Set((next.events || []).map((e) => e.id));
      const changed =
        replacing ||
        !simulationSession.snapshot ||
        next.revision !== simulationSession.snapshot.revision ||
        next.bodies.map((b) => b.id).join() !==
          simulationSession.snapshot.bodies.map((b) => b.id).join();
      if (simulationSession.snapshot && next.time < simulationSession.snapshot.time) {
        sceneState.trails.clear();
        sceneState.lastTrail = -Infinity;
      }
      const silent = suppressImpacts || !simulationSession.snapshot;
      planetRenderer.observeImpacts(
        next,
        silent,
        silent || genesis.active || !simulationSession.adaptiveTime,
        simulationSession.snapshot?.bodies,
        replayDisk ? simulationSession.snapshot?.time : undefined,
      );
      simulationSession.snapshot = next;
      simulationSession.lastStateAt = performance.now();
      if (changed) {
        if (!simulationSession.snapshot.bodies.some((b) => b.id === navigationState.selected)) {
          navigationState.selected = null;
          navigationState.following = false;
        }
        if (
          navigationState.systemRoot &&
          !simulationSession.snapshot.bodies.some((b) => b.id === navigationState.systemRoot)
        )
          navigationState.systemRoot = null;
        buildList();
        sceneState.orbitStamp = -Infinity;
        const ids = new Set(simulationSession.snapshot.bodies.map((b) => b.id));
        for (const id of sceneState.trails.keys()) if (!ids.has(id)) sceneState.trails.delete(id);
      }
      updateSystemNavigation();
      updateImpactHistory();
      const calendar = simulationCalendar(simulationSession.snapshot.time);
      $('sim-date').textContent = calendar.date;
      $('sim-date').dateTime = calendar.iso;
      $('sim-date').title =
        `Início do cenário: ${simulationCalendar(0).date}. Posições orbitais aproximadas.`;
      $('sim-clock').textContent = calendar.clock;
      $('sim-time').textContent = `Dia ${number(simulationSession.snapshot.time, 1)} da simulação`;
      $('pause').textContent = simulationSession.snapshot.paused ? '▶' : 'Ⅱ';
      $('pause').setAttribute(
        'aria-label',
        simulationSession.snapshot.paused ? 'Retomar simulação' : 'Pausar simulação',
      );
      $('speed-value').textContent = `${number(simulationSession.snapshot.speed, 1)} dias / s`;
      updateAdaptiveTime();
      $('engine').textContent = simulationSession.snapshot.engine;
      $('energy').textContent = `ΔE/E ${simulationSession.snapshot.energy_error.toExponential(1)}`;
      $('energy').title =
        'Variação relativa da energia dos corpos dinâmicos. A referência é redefinida após edições e fusões; energia de impacto é dissipada.';
      updateInspector();
      labUI.update();
      updateGalaxyTime();
      updateCivilization();
      if (comparisonState.orbitComparison) {
        $('comparison-status').textContent = simulationSession.snapshot.paused
          ? 'Simulação pausada: retome o tempo para acumular o efeito.'
          : 'O desvio cresce com o tempo. As elipses solares pontilhadas são apenas referência.';
        comparisonState.orbitComparison.model.update(simulationSession.snapshot);
      }
      const now = performance.now();
      if (now - sceneState.lastTrail > 90 && !simulationSession.snapshot.paused) {
        const root = next.bodies.find((body) => body.id === navigationState.systemRoot);
        for (const body of next.bodies) recordTrailPoint(body, next.time, root);
        sceneState.lastTrail = now;
      }
    }

    return { acceptState, api, poll };
  }

  function createNavigationController({
    simulationSession,
    navigationState,
    sceneState,
    $,
    exoplanetSystem,
    currentSystemName,
    AU,
    EARTH,
    number,
    compact,
    kinds,
    camera,
    reducedEffects,
    toast,
    api,
    home,
    selectGalaxyStar,
  }) {
    function normalizeSearch(value) {
      return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('pt-BR')
        .trim();
    }
    function buildList() {
      $('body-list').replaceChildren();
      const query = normalizeSearch($('body-search').value);
      const bodies = query
        ? (simulationSession.snapshot?.bodies || []).filter((b) =>
            normalizeSearch(b.name).includes(query),
          )
        : viewBodies();
      $('body-search-status').hidden = !query;
      $('body-search-status').textContent = query
        ? bodies.length
          ? number(bodies.length, 0) +
            ' ' +
            (bodies.length === 1 ? 'resultado' : 'resultados') +
            ' em todo o sistema estelar'
          : 'Nenhum corpo encontrado. Tente outro nome ou limpe a busca.'
        : '';
      for (const b of bodies) {
        const row = document.createElement('button');
        row.className = 'body-row' + (b.id === navigationState.selected ? ' active' : '');
        row.setAttribute('aria-label', `Selecionar ${b.name}`);
        const dot = document.createElement('span');
        dot.className = 'body-dot';
        dot.style.background = b.color;
        const name = document.createElement('span');
        name.className = 'name';
        name.textContent = b.name;
        if (query) {
          const parent = simulationSession.snapshot.bodies.find((body) => body.id === b.parent);
          const detail = document.createElement('small');
          detail.className = 'body-search-context';
          detail.textContent = parent ? 'Lua de ' + parent.name : kinds[b.kind] || 'Corpo celeste';
          name.append(detail);
          row.setAttribute('aria-label', 'Selecionar ' + b.name + ', ' + detail.textContent);
        }
        const mass = document.createElement('span');
        mass.className = 'mass';
        mass.textContent = b.mass_unknown ? '—' : compact(b.mass / EARTH);
        row.append(dot, name, mass);
        row.onclick = () => selectBody(b.id);
        $('body-list').append(row);
      }
    }
    function sceneOrigin(snapshot = simulationSession.snapshot) {
      const sun = snapshot?.bodies.find((b) => b.id === 'sun');
      if (sun) return sun.position;
      const frame = snapshot?.reference_frame;
      return frame
        ? frame.position.map((p, k) => p + frame.velocity[k] * (snapshot.time - frame.time))
        : [0, 0, 0];
    }
    function viewBodies() {
      if (!simulationSession.snapshot) return [];
      if (!navigationState.systemRoot)
        return simulationSession.snapshot.bodies.filter((b) => !b.parent || b.impact_origin?.birth_a);
      const root = simulationSession.snapshot.bodies.find((b) => b.id === navigationState.systemRoot);
      const departing = new Set(
        (simulationSession.snapshot.events || [])
          .filter((e) => e.survivor === navigationState.systemRoot && e.second_survivor)
          .map((e) => e.second_survivor),
      );
      return simulationSession.snapshot.bodies.filter(
        (b) =>
          b.id === navigationState.systemRoot ||
          b.parent === navigationState.systemRoot ||
          (root &&
            departing.has(b.id) &&
            Math.hypot(...b.position.map((x, k) => x - root.position[k])) <
              2 * navigationState.distance),
      );
    }
    function updateSystemNavigation() {
      const root = simulationSession.snapshot?.bodies.find(
        (b) => b.id === navigationState.systemRoot,
      );
      $('system-nav').hidden = false;
      $('fit-moons').hidden = !root;
      const triple =
        isCentauri(simulationSession.snapshot) ||
        exoplanetSystem(simulationSession.snapshot.system_id)?.planet_host === 'C';
      const selector = $('stellar-view');
      const system = stellarSystem(simulationSession.snapshot.bodies);
      const views = planetaryViews(system, simulationSession.snapshot.bodies);
      selector.hidden = !!root || !system || (!views.size && system.stars.length < 3);
      if (!selector.hidden) {
        const options = [['all', 'Visão geral']];
        if (system.stars.length > 2) options.push(['pair', 'Par A + B']);
        for (const { host, planets } of views.values())
          options.push([
            host.id,
            host.name + ' · ' + planets.length + (planets.length === 1 ? ' planeta' : ' planetas'),
          ]);
        const key = JSON.stringify(options);
        if (key !== selector.dataset.options) {
          selector.dataset.options = key;
          selector.replaceChildren(
            ...options.map(([value, label]) => {
              const option = document.createElement('option');
              option.value = value;
              option.textContent = label;
              return option;
            }),
          );
        }
        if (!options.some(([value]) => value === navigationState.stellarView))
          navigationState.stellarView = 'all';
        selector.value = navigationState.stellarView;
      }
      $('scene-title').hidden = true;
      $('system-title').textContent = root
        ? root.name === 'Terra'
          ? 'Sistema da Terra'
          : `Sistema de ${root.name}`
        : currentSystemName()
          ? `Sistema de ${currentSystemName()}`
          : simulationSession.snapshot.bodies.some((b) => b.id === 'sun')
            ? 'Sistema Solar'
            : 'Cenário sem Sol';
      const multiple = exoplanetSystem(simulationSession.snapshot.system_id)?.components;
      $('scene-subtitle').textContent = multiple
        ? (multiple.C ? 'Sistema trino' : 'Sistema duplo') + ' · Órbitas estelares'
        : currentSystemName()
          ? 'Exoplanetas reais · aparência e ambiente ilustrativos'
          : simulationSession.snapshot.bodies.some((b) => b.id === 'sun')
            ? 'Um sistema. Infinitas possibilidades.'
            : 'Sem Sol · gravidade apenas dos corpos restantes';
      $('back-solar').textContent = !root
        ? '← Galáxia'
        : currentSystemName()
          ? `← ${currentSystemName()}`
          : simulationSession.snapshot.bodies.some((b) => b.id === 'sun')
            ? '← Sistema Solar'
            : '← Visão geral';
      $('count').textContent = root
        ? `${viewBodies().length} corpos`
        : `${simulationSession.snapshot.bodies.length} corpos`;
      $('open-add').textContent = root ? '＋ Adicionar lua' : '＋ Adicionar corpo';
      if (!root) {
        $('system-name').textContent = currentSystemName()
          ? `Sistema de ${currentSystemName()}`
          : simulationSession.snapshot.bodies.some((b) => b.id === 'sun')
            ? 'Sistema Solar'
            : 'Cenário sem Sol';
        $('system-description').textContent = triple
          ? 'Sistema triplo · gravidade mútua'
          : simulationSession.snapshot.bodies.filter((b) => b.kind === 'planet').length +
            ' planetas · explorar sistema';
      }
      if (root) {
        const moons = viewBodies().filter((b) => b.parent === root.id).length;
        $('system-name').textContent =
          root.name === 'Terra' ? 'Sistema da Terra' : `Sistema de ${root.name}`;
        $('system-description').textContent =
          moons === 0
            ? 'Sem luas · adicione a primeira'
            : `${moons} ${moons === 1 ? 'satélite natural' : 'satélites naturais'}`;
      }
    }
    function systemDistance(root, all = false) {
      const distances = simulationSession.snapshot.bodies
        .filter(
          (b) => b.parent === root.id && (all || !b.catalog || b.kepler?.a * AU < root.radius * 100),
        )
        .map((b) => Math.hypot(...b.position.map((v, k) => v - root.position[k])));
      return (
        Math.max(0.0004, (root.radius / AU) * 90, ...distances.map((r) => r * 4.2)) *
        (sceneState.width < 760 ? 1.2 : 1)
      );
    }
    function navigationSpeed(speed) {
      clearTimeout(simulationSession.speedTimer);
      if (simulationSession.snapshot)
        api('control', { speed }).catch((error) => toast(error.message));
    }
    function beginCameraTransition(target, toYaw, toPitch) {
      const angle = Math.atan2(
        Math.sin(toYaw - navigationState.yaw),
        Math.cos(toYaw - navigationState.yaw),
      );
      navigationState.cameraTransition = {
        started: performance.now(),
        distance: Math.max(0.0001, navigationState.distance),
        offset: camera.center.map((v, k) => v - target[k]),
        yaw: navigationState.yaw,
        pitch: navigationState.pitch,
        angle,
        toPitch,
      };
      if (reducedEffects) {
        camera.center = [...target];
        navigationState.distance = navigationState.targetDistance;
        navigationState.yaw += angle;
        navigationState.pitch = toPitch;
        navigationState.cameraTransition = null;
      }
    }
    function enterSystem(id) {
      if (navigationState.viewMode === 'galaxy') return;
      const root = simulationSession.snapshot.bodies.find((b) => b.id === id);
      if (!root) return;
      if (navigationState.systemRoot !== id) navigationSpeed(2);
      $('body-search').value = '';
      navigationState.systemRoot = id;
      navigationState.selected = id;
      navigationState.following = false;
      navigationState.targetDistance = systemDistance(root);
      // Follow the moving reference frame exactly at lunar scale.
      const group = stellarSystem(simulationSession.snapshot.bodies);
      const direction = group && companionDirection(group, root);
      if (direction) {
        const view = companionView(direction);
        navigationState.roll = view.roll;
        beginCameraTransition(root.position, view.yaw, view.pitch);
      } else beginCameraTransition(root.position, 0.35, 0.7);
      sceneState.trails.clear();
      sceneState.lastTrail = -Infinity;
      sceneState.orbitStamp = -Infinity;
      updateSystemNavigation();
      buildList();
      updateInspector();
    }
    function showBodies(open) {
      document.body.classList.toggle('bodies-open', open);
      $('toggle-bodies').setAttribute('aria-expanded', String(open));
    }
    $('toggle-bodies').onclick = () =>
      showBodies($('toggle-bodies').getAttribute('aria-expanded') !== 'true');
    function selectBody(id) {
      showBodies(false);
      if (navigationState.viewMode === 'galaxy') {
        selectGalaxyStar(id);
        return;
      }
      const body = simulationSession.snapshot.bodies.find((b) => b.id === id);
      if (!body) return;
      if (body.kind === 'planet' && navigationState.systemRoot !== id) {
        enterSystem(id);
        return;
      }
      if (body.parent && body.parent !== navigationState.systemRoot) enterSystem(body.parent);
      else if (
        navigationState.systemRoot &&
        body.id !== navigationState.systemRoot &&
        body.parent !== navigationState.systemRoot
      ) {
        home();
      }
      navigationState.selected = id;
      navigationState.following = false;
      buildList();
      updateSystemNavigation();
      updateInspector();
    }
    function updateInspector() {
      const b = simulationSession.snapshot?.bodies.find((b) => b.id === navigationState.selected);
      $('inspector').hidden = !b;
      if (!b) return;
      const group = stellarSystem(simulationSession.snapshot.bodies);
      const sun =
        simulationSession.snapshot.bodies.find((x) => x.id === b.parent) ||
        (group && !group.stars.includes(b) ? orbitalReference(group, b) : null) ||
        simulationSession.snapshot.bodies.find((x) => x.id === 'sun');
      const system = b.id === 'sun' || b.binary_companion ? group : null;
      const origin = system?.center.position || sun?.position || sceneOrigin();
      const velocity = system?.center.velocity ||
        sun?.velocity ||
        simulationSession.snapshot.reference_frame?.velocity || [0, 0, 0];
      const radius = Math.hypot(...b.position.map((v, k) => v - origin[k]));
      const speed = auPerDayToKmPerSecond(Math.hypot(...b.velocity.map((v, k) => v - velocity[k])));
      $('object-name').textContent = b.name;
      $('object-kind').textContent = b.catalog
        ? 'Lua · órbita kepleriana de catálogo'
        : kinds[b.kind] || 'Corpo celeste';
      if (b.impact_origin?.birth_a)
        $('object-kind').textContent =
          'Lua de impacto · formação no dia ' + number(b.impact_origin.formed, 2);
      if (system)
        $('object-kind').textContent = b.binary_companion
          ? (b.brown_dwarf ? 'Anã marrom' : kinds[b.kind]) +
            ' ' +
            componentLabel(system.stars.indexOf(b)) +
            ' · Companheira'
          : kinds[b.kind] + ' A · Primária';
      else if (b.kind === 'star')
        $('object-kind').textContent = 'Estrela · ' + currentStarLabel(b, simulationSession.snapshot);
      $('object-dot').style.background = b.color;
      const values = [
        [
          'Massa',
          system
            ? compact(b.mass) + ' M☉'
            : b.mass_unknown
              ? 'Não catalogada'
              : `${compact(b.mass / EARTH)} Terras`,
        ],
        ['Raio físico', b.radius_unknown ? 'Não catalogado' : `${number(b.radius, 1)} km`],
        [
          system
            ? 'Distância ao baricentro'
            : b.parent
              ? 'Distância ao planeta'
              : sun
                ? sun.name
                  ? `Distância a ${sun.name}`
                  : 'Distância ao baricentro'
                : 'Distância à origem',
          b.parent ? `${number(radius * AU, 0)} km` : `${number(radius, 3)} UA`,
        ],
        ['Velocidade relativa', `${number(speed, 2)} km/s`],
      ];
      $('object-data').replaceChildren(
        ...values.map(([label, value]) => {
          const row = document.createElement('div');
          const dt = document.createElement('dt');
          const dd = document.createElement('dd');
          dt.textContent = label;
          dd.textContent = value;
          row.append(dt, dd);
          return row;
        }),
      );
      $('open-system').hidden = !(b.kind === 'planet' && !navigationState.systemRoot);
      $('open-system').textContent = `◉ Explorar sistema de ${b.name}`;
      $('remove').hidden = false;
      $('remove').textContent =
        b.id === 'sun' && b.kind === 'star' && !currentSystemName()
          ? '☀ Remover o Sol'
          : b.kind === 'star'
            ? '☀ Remover estrela'
            : 'Remover corpo';
      const sample = exoplanetSystem(simulationSession.snapshot.system_id);
      const record = sample?.planets.find((p) => p.name === b.name);
      if (record) {
        const row = document.createElement('div');
        const dt = document.createElement('dt');
        const dd = document.createElement('dd');
        dt.textContent = 'Dados de referência';
        dd.textContent =
          `Período: ${number(record.period_days, 3)} dias · massa ${record.mass_kind === 'minimum' ? 'mínima' : record.mass_kind === 'estimated' ? 'estimada' : 'medida'} · raio ${record.radius_kind === 'estimated' ? 'estimado' : 'medido'}. Cores, superfície e ambiente ilustrativos.` +
          (record.note ? ' ' + record.note : '');
        row.append(dt, dd);
        $('object-data').append(row);
      }
      $('explore-planets').hidden =
        !system || !planetaryViews(system, simulationSession.snapshot.bodies).has(b.id);
      const labButton = $('explore-close');
      labButton.textContent =
        b.id === 'sun' || system || b.kind === 'star'
          ? '☀ Laboratório Estelar'
          : '⊕ Laboratório Planetário';
      labButton.hidden = !system && b.id !== 'sun' && !['planet', 'moon'].includes(b.kind);
      $('follow').textContent = navigationState.following
        ? '◎ Acompanhando · parar'
        : '◎ Acompanhar corpo';
    }

    // Perspective projection of actual XYZ coordinates; scene scale never changes the physics.

    return {
      buildList,
      updateSystemNavigation,
      updateInspector,
      viewBodies,
      sceneOrigin,
      navigationSpeed,
      beginCameraTransition,
      selectBody,
      systemDistance,
      enterSystem,
    };
  }

  function createProjectionController({
    skyHost,
    planetRenderer,
    sceneState,
    navigationState,
    simulationSession,
    canvas,
    ctx,
    G,
    camera,
    bodyVisualRadius,
    bodyDisplayPosition,
  }) {
    function resize() {
      sceneState.width = window.innerWidth;
      sceneState.height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      // Reatribuir a mesma dimensão também apaga o quadro pausado do cinema.
      const width = Math.floor(sceneState.width * dpr);
      const height = Math.floor(sceneState.height * dpr);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    window.addEventListener('resize', resize);
    resize();
    function project(point, center = camera.center) {
      const x = point[0] - center[0];
      const y = point[1] - center[1];
      const z = point[2] - center[2];
      const horizontal = Math.cos(navigationState.yaw) * x - Math.sin(navigationState.yaw) * y;
      const ry = Math.sin(navigationState.yaw) * x + Math.cos(navigationState.yaw) * y;
      const vertical = Math.cos(navigationState.pitch) * z - Math.sin(navigationState.pitch) * ry;
      const rx =
        Math.cos(navigationState.roll) * horizontal - Math.sin(navigationState.roll) * vertical;
      const up =
        Math.sin(navigationState.roll) * horizontal + Math.cos(navigationState.roll) * vertical;
      const depth =
        navigationState.distance -
        (Math.cos(navigationState.pitch) * ry + Math.sin(navigationState.pitch) * z);
      if (depth <= navigationState.distance * 0.005) return null;
      const scale = camera.focal / depth;
      return { x: camera.sx + rx * scale, y: camera.sy - up * scale, scale, depth };
    }
    function drawSphere(body, material, progress, mass, lane) {
      const screen = project(bodyDisplayPosition(body));
      if (!screen) return;
      const radius = bodyVisualRadius(body, screen);
      const remaining = 1 - progress;
      const x = screen.x - radius * 0.32 - remaining * Math.min(sceneState.width * 0.45, 380);
      const y =
        screen.y -
        radius * 0.22 -
        remaining * Math.min(sceneState.height * 0.33, 240) * (1 - lane * 0.35);
      ctx.save();
      ctx.fillStyle = { water: '#67caff', co2: '#ffc17c', oxygen: '#99f5ea', nitrogen: '#c6adff' }[
        material
      ];
      ctx.globalAlpha = Math.min(1, remaining * 8);
      ctx.beginPath();
      ctx.arc(x, y, (2 + 0.055 * Math.log10(mass) ** 2) * (1 + 0.3 * remaining), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    function line(points, color, lineWidth = 1, origin = null) {
      const center = origin ? camera.center.map((value, k) => value - origin[k]) : camera.center;
      ctx.beginPath();
      let started = false;
      for (const p of points) {
        const screen = project(p, center);
        if (
          !screen ||
          Math.abs(screen.x) > sceneState.width * 15 ||
          Math.abs(screen.y) > sceneState.height * 15
        ) {
          started = false;
          continue;
        }
        if (!started) {
          ctx.moveTo(screen.x, screen.y);
          started = true;
        } else ctx.lineTo(screen.x, screen.y);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
    const cross = (a, b) => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
    // Keep less than one revolution, even when simulated years pass rapidly.
    function trailWindowDays(
      body,
      parent = simulationSession.snapshot.bodies.find((b) => b.id === (body.parent || 'sun')),
    ) {
      if (!parent || parent.id === body.id) return 365;
      if (body.catalog && body.kepler?.period) return Math.min(36500, body.kepler.period * 0.7);
      const r = Math.hypot(...body.position.map((v, k) => v - parent.position[k]));
      const v2 = body.velocity.reduce((sum, v, k) => sum + (v - parent.velocity[k]) ** 2, 0);
      const mu = G * (parent.mass + body.mass);
      const inverseA = 2 / r - v2 / mu;
      if (!(inverseA > 0) || !Number.isFinite(inverseA)) return 365;
      const period = 2 * Math.PI * Math.sqrt((1 / inverseA) ** 3 / mu);
      return Math.min(36500, period * 0.7);
    }
    function orbitPoints(body, sun, origin = sun?.position) {
      if (!sun) return [];
      if (body.catalog && body.kepler) {
        const o = body.kepler;
        const result = [];
        for (let j = 0; j <= 64; j++) {
          const angle = (j / 64) * 2 * Math.PI;
          const x = o.a * (Math.cos(angle) - o.e);
          const y = o.a * Math.sqrt(1 - o.e * o.e) * Math.sin(angle);
          result.push(o.u.map((u, k) => origin[k] + x * u + y * o.v[k]));
        }
        return result;
      }
      const relativePosition = body.position.map((v, k) => v - sun.position[k]);
      const relativeVelocity = body.velocity.map((x, k) => x - sun.velocity[k]);
      const radius = Math.hypot(...relativePosition);
      const angularMomentum = cross(relativePosition, relativeVelocity);
      const momentumMagnitude = Math.hypot(...angularMomentum);
      const gravitationalParameter = G * (sun.mass + body.mass);
      if (radius < 1e-8 || momentumMagnitude < 1e-12) return [];
      const velocityCrossMomentum = cross(relativeVelocity, angularMomentum);
      const eccentricityVector = velocityCrossMomentum.map(
        (x, k) => x / gravitationalParameter - relativePosition[k] / radius,
      );
      const eccentricity = Math.hypot(...eccentricityVector);
      if (eccentricity >= 0.999 || !Number.isFinite(eccentricity)) return [];
      const periapsisAxis =
        eccentricity > 1e-6
          ? eccentricityVector.map((x) => x / eccentricity)
          : relativePosition.map((x) => x / radius);
      const normal = angularMomentum.map((x) => x / momentumMagnitude);
      const transverseAxis = cross(normal, periapsisAxis);
      const semiLatusRectum = (momentumMagnitude * momentumMagnitude) / gravitationalParameter;
      const result = [];
      for (let j = 0; j <= 240; j++) {
        const angle = (j / 240) * 2 * Math.PI;
        const rr = semiLatusRectum / (1 + eccentricity * Math.cos(angle));
        result.push(
          periapsisAxis.map(
            (x, k) => origin[k] + rr * (x * Math.cos(angle) + transverseAxis[k] * Math.sin(angle)),
          ),
        );
      }
      return result;
    }
    function background() {
      ctx.fillStyle = '#080c15';
      ctx.fillRect(0, 0, sceneState.width, sceneState.height);
      const glow = ctx.createRadialGradient(
        sceneState.width * 0.64,
        sceneState.height * 0.44,
        0,
        sceneState.width * 0.64,
        sceneState.height * 0.44,
        sceneState.width * 0.65,
      );
      glow.addColorStop(0, '#0b1426');
      glow.addColorStop(0.6, '#060b18');
      glow.addColorStop(1, '#030610');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, sceneState.width, sceneState.height);
      getPlanetRenderer().drawStarfield(
        ctx,
        sceneState.width,
        sceneState.height,
        planetRenderer.reducedMotion ? 0 : navigationState.yaw,
        planetRenderer.reducedMotion ? 0 : navigationState.pitch,
        1,
        true,
        skyHost(),
      );
    }
    function rgba(hex, alpha) {
      return `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${alpha})`;
    }
    function bodyLight(body) {
      const sun = simulationSession.snapshot?.bodies.find((b) => b.id === 'sun');
      if (!sun || sun.id === body.id) return null;
      const direction = sun.position.map((v, k) => v - body.position[k]);
      const length = Math.hypot(...direction);
      return length > 1e-12 ? direction.map((v) => v / length) : null;
    }

    return {
      cross,
      trailWindowDays,
      rgba,
      bodyLight,
      project,
      line,
      orbitPoints,
      background,
      drawSphere,
      resize,
    };
  }

  // Projetar uma direção celeste no referencial da câmera. Z positivo aponta
  // para o observador, portanto a metade visível tem profundidade negativa.
  function skyProjection(direction, matrix, cx, cy, focal) {
    const [x, y, z] = [0, 1, 2].map((row) =>
      direction.reduce((sum, v, k) => sum + v * matrix[row * 3 + k], 0),
    );
    if (z >= 0) return null;
    const scale = focal / -z;
    return { x: cx + x * scale, y: cy - y * scale, scale, depth: -z };
  }

  function skyMarkers(stars, observer, project, pixelRatio, realScale) {
    const markers = [];
    for (const star of stars) {
      if (star === observer || star.kind !== 'star') continue;
      const direction = star.position.map((v, k) => v - observer.position[k]);
      const distance = Math.hypot(...direction);
      if (!(distance > 0)) continue;
      const screen = project(star, direction);
      if (!screen) continue;
      const flux = luminositySolar(star) / distance ** 2;
      const physical = (star.radius / KM_PER_AU) * screen.scale;
      const radius = Math.max(
        physical,
        pixelRatio * (realScale ? 0.65 : Math.min(5, 1 + 2 * (flux * 1e8) ** 0.12)),
      );
      markers.push({ star, x: screen.x, y: screen.y, radius, flux, depth: screen.depth });
    }
    // Resolver fontes muito próximas sem alterar o ponto médio nem inverter
    // a orientação. A escala real conserva a separação angular projetada.
    if (!realScale)
      for (let i = 0; i < markers.length; i++)
        for (let j = 0; j < i; j++) {
          const a = markers[i],
            b = markers[j];
          const dx = a.x - b.x,
            dy = a.y - b.y;
          const gap = Math.hypot(dx, dy);
          if (!gap || gap >= 26 * pixelRatio) continue;
          const shift = (Math.min(96, (26 * pixelRatio) / gap) - 1) / 2;
          a.x += dx * shift;
          a.y += dy * shift;
          b.x -= dx * shift;
          b.y -= dy * shift;
        }
    return markers.sort((a, b) => b.depth - a.depth);
  }

  function drawSkyStars(context, markers, width, height, pixelRatio = 1) {
    context.save();
    context.globalCompositeOperation = 'screen';
    for (const { star, x, y, radius, flux } of markers) {
      const reach = Math.max(14 * pixelRatio, radius * 7);
      if (x < -reach || y < -reach || x > width + reach || y > height + reach) continue;
      const halo = context.createRadialGradient(x, y, 0, x, y, reach);
      halo.addColorStop(0, star.color);
      halo.addColorStop(0.22, star.color + '70');
      halo.addColorStop(0.55, star.color + '20');
      halo.addColorStop(1, star.color + '00');
      context.globalAlpha = Math.min(1, Math.max(0.18, (flux * 1e8) ** 0.15));
      context.fillStyle = halo;
      context.fillRect(x - reach, y - reach, reach * 2, reach * 2);
      context.fillStyle = star.color;
      context.beginPath();
      context.arc(x, y, radius, 0, 2 * Math.PI);
      context.fill();
    }
    context.restore();
  }

  function ringExtent(profile) {
    if (profile.belt && !profile.ringCount) return 2.6;
    if (profile.ringsDispersed) return 1;
    return profile.ringCount
      ? profile.extent
      : profile.type === 4
        ? 2.34
        : profile.type === 7
          ? 1.82
          : 1;
  }

  function projectedBodyRadius(body, projection, navigationState, sceneState) {
    const exotic = ['neutron_star', 'black_hole', 'pulsar', 'magnetar'].includes(body.kind);
    const fakeRadius = exotic
      ? 9
      : body.kind === 'star'
        ? Math.max(6, Math.min(65, 17 * Math.pow(body.radius / SOLAR_RADIUS_KM, 0.4)))
        : Math.max(2.2, Math.pow(body.radius / EARTH_RADIUS_KM, 0.37) * 3.4);
    // Physical projection takes over continuously as we approach a planet or moon.
    const physical = (body.radius / KM_PER_AU) * projection.scale;
    const overview = Math.min(65, fakeRadius * Math.pow(Math.max(0.2, projection.scale / 24), 0.15));
    const close =
      body.kind === 'star' ||
      (navigationState.systemRoot && (body.kind === 'planet' || body.kind === 'moon'))
        ? Math.min(Math.min(sceneState.width, sceneState.height) * 1.5, physical)
        : 0;
    const radius = sceneState.realScale ? Math.max(0.08, physical) : Math.max(overview, close);
    return radius;
  }

  // Ao enquadrar uma órbita externa, os marcadores ampliados do par interno
  // podem esconder um ao outro. Respeitar o tamanho físico e o centro de cada
  // estrela, reduzindo somente a ampliação e a área extra de seleção.
  function separateStellarMarkers(items) {
    const stars = items.filter(({ body }) => body.id === 'sun' || body.binary_companion);
    if (stars.length < 2) return;
    for (const item of stars) {
      const { x, y, scale } = item.projection;
      let nearest = Infinity;
      for (const other of stars)
        if (other !== item)
          nearest = Math.min(nearest, Math.hypot(x - other.projection.x, y - other.projection.y));
      const physical = (item.body.radius / KM_PER_AU) * scale;
      item.radius = Math.min(item.radius, Math.max(physical, 2, nearest * 0.36));
      item.hitLimit = Math.max(item.radius, nearest / 2);
    }
  }

  function createObservatoryController({
    sceneState,
    skyHost,
    surfaceState,
    simulationSession,
    navigationState,
    $,
    planetRenderer,
    AU,
    EARTH,
    number,
    compact,
    labUI,
    viewBodies,
    updateInspector,
    rgba,
    bodyLight,
  }) {
    const drawCompact = createCompactBodyPainter(rgba);
    // Leave room for the stellar corona and the outermost rings at 1×.
    // Input and rendering share this radius, including on high-density displays.
    function observatoryFrame(body, w, h, dpr) {
      const surfaceProfile = getPlanetRenderer().profile(body);
      const outer = surfaceProfile.type === 9 ? 1.58 : ringExtent(surfaceProfile);
      if (surfaceState.impactRotation != null) {
        const narrow = w / dpr <= 760 && h >= w;
        const radius = Math.min(h * (narrow ? 0.24 : 0.39), w * (narrow ? 0.44 : 0.31));
        return { cx: w * (narrow ? 0.5 : 0.635), cy: h * (narrow ? 0.35 : 0.45), radius };
      }
      const wide = w / h > 1.4;
      const top = wide ? 0.045 * h : Math.min(h * 0.32, 214 * dpr);
      const bottom = h - Math.min(h * 0.28, 158 * dpr);
      const cx = w * (wide ? 0.625 : 0.5);
      const cy = (top + bottom) / 2;
      const radius = Math.min((bottom - top) * 0.48, w * (wide ? 0.318 : 0.44)) / outer;
      return { cx, cy, radius };
    }
    // Project the anti-stellar axis into the observatory camera. Only the airy
    // envelope is drawn here, behind the rotating solid nucleus.
    function drawCometEnvelope(g, body, cx, cy, radius) {
      const star = simulationSession.snapshot.bodies.find((b) => b.id === 'sun');
      if (!star) return;
      const delta = body.position.map((v, i) => v - star.position[i]);
      const range = Math.hypot(...delta);
      if (range < 1e-9) return;
      const matrix = getPlanetRenderer().viewMatrix(
        surfaceState.surfaceYaw,
        surfaceState.surfacePitch,
        surfaceState.surfaceRoll,
      );
      const projectAxis = (row) =>
        delta.reduce((sum, v, i) => sum + v * matrix[row * 3 + i], 0) / range;
      const dx = projectAxis(0);
      const dy = -projectAxis(1);
      const span = Math.hypot(dx, dy);
      g.save();
      g.translate(cx, cy);
      g.rotate(Math.atan2(dy, dx));
      g.scale(radius, radius);
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = Math.min(1, 1.6 / range);
      const glow = g.createRadialGradient(0, 0, 0.25, 0, 0, 1.72);
      glow.addColorStop(0, '#b7ffed88');
      glow.addColorStop(0.36, '#53e7cf4a');
      glow.addColorStop(1, '#2e96d400');
      g.fillStyle = glow;
      g.fillRect(-1.72, -1.72, 3.44, 3.44);
      if (span > 0.02) {
        g.globalAlpha *= span;
        for (let i = -9; i <= 9; i++) {
          const f = i / 9;
          const length = (1.4 + 2.3 * span) * (1 - 0.37 * f * f);
          const trail = g.createLinearGradient(0, 0, length, 0);
          trail.addColorStop(0, '#b2fff130');
          trail.addColorStop(0.32, '#8bcfff16');
          trail.addColorStop(1, '#689efd00');
          g.strokeStyle = trail;
          g.lineWidth = 0.12 + 0.08 * Math.cos(i * 4.3);
          g.beginPath();
          g.moveTo(0, f * 0.32);
          g.quadraticCurveTo(length * 0.36, f * 0.65, length, f * 0.83 + 0.056 * Math.sin(i * 2.7));
          g.stroke();
        }
      }
      g.restore();
    }
    function planetarySystem(body) {
      return body &&
        (body.kind === 'planet' || body.kind === 'moon') &&
        surfaceState.impactRotation == null
        ? stellarSystem(simulationSession.snapshot.bodies)
        : null;
    }

    // O observatório fixa a textura durante a inspeção. Converter a direção
    // atual ao referencial do terreno e daí para a rotação visual congelada.
    function skyDirection(body, direction) {
      const graphics = getPlanetRenderer();
      const time = simulationSession.snapshot.time;
      const local = graphics.worldToSurface(body, direction, time);
      return graphics.surfaceToWorld(body, local, planetRenderer.rotationTime(body, time));
    }

    function observatoryHome(body) {
      const system = planetarySystem(body);
      const direction = system && companionDirection(system, body);
      if (direction) {
        const wide = window.innerWidth / window.innerHeight > 1.4;
        return companionView(skyDirection(body, direction), wide ? -0.5 : 0, wide ? 0.06 : 0.46);
      }
      return getPlanetRenderer().homeView(
        body,
        planetRenderer.rotationTime(body, simulationSession.snapshot.time),
      );
    }

    function renderSurface(now = performance.now()) {
      if (!surfaceState.surfaceBody || !$('surface-dialog').open) return;
      const elapsed = surfaceState.surfaceLastNow
        ? Math.max(0, Math.min(0.1, (now - surfaceState.surfaceLastNow) / 1000))
        : 0;
      surfaceState.surfaceLastNow = now;
      if (surfaceState.surfaceTour && !planetRenderer.reducedMotion)
        surfaceState.surfaceYaw += elapsed * 0.065;
      surfaceControls.update(now);
      const body = simulationSession.snapshot?.bodies.find((b) => b.id === surfaceState.surfaceBody);
      const target = $('surface-canvas');
      const context = target.getContext('2d');
      const rect = target.getBoundingClientRect?.();
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
      if (rect?.width && rect?.height) {
        const rw = Math.round(rect.width * pixelRatio);
        const rh = Math.round(rect.height * pixelRatio);
        if (target.width !== rw || target.height !== rh) {
          target.width = rw;
          target.height = rh;
          surfaceState.surfaceFrameKey = '';
        }
      }
      const canvasWidth = target.width;
      const canvasHeight = target.height;
      const live = surfaceState.impactRotation == null;
      const host = skyHost();
      const key = JSON.stringify([
        host?.id,
        planetRenderer.reducedMotion,
        canvasWidth,
        canvasHeight,
        surfaceState.surfaceBody,
        live && planetRenderer.weatherFrame(body, now),
        simulationSession.snapshot?.time,
        simulationSession.snapshot?.revision,
        body?.environment?.temperature_k,
        body?.environment?.water_liters,
        surfaceState.surfaceYaw,
        surfaceState.surfacePitch,
        surfaceState.surfaceRoll,
        surfaceState.surfaceZoom,
        surfaceControls.dragging,
        surfaceControls.moving,
        live && planetRenderer.hasActiveEffects(surfaceState.surfaceBody) ? performance.now() : 0,
        body ? bodyLight(body) : null,
        planetRenderer.available,
        planetRenderer.earthReady,
        planetRenderer.materialRevision,
      ]);
      if (surfaceState.surfaceFrameKey === key) return;
      surfaceState.surfaceFrameKey = key;
      context.clearRect(0, 0, canvasWidth, canvasHeight);
      getPlanetRenderer().drawBackdrop(
        context,
        canvasWidth,
        canvasHeight,
        host,
        planetRenderer.reducedMotion ? 0 : surfaceState.surfaceYaw,
        planetRenderer.reducedMotion ? 0 : surfaceState.surfacePitch,
      );
      if (!body) {
        $('surface-description').textContent = 'Este corpo não está mais no cenário.';
        return;
      }
      const { cx, cy, radius } = observatoryFrame(body, canvasWidth, canvasHeight, pixelRatio);
      const system = planetarySystem(body);
      if (system) {
        const matrix = getPlanetRenderer().viewMatrix(
          surfaceState.surfaceYaw,
          surfaceState.surfacePitch,
          surfaceState.surfaceRoll,
        );
        const focal = Math.min(canvasWidth, canvasHeight) * 1.12 * surfaceState.surfaceZoom;
        const markers = skyMarkers(
          system.stars,
          body,
          (_star, direction) => skyProjection(skyDirection(body, direction), matrix, cx, cy, focal),
          pixelRatio,
          sceneState.realScale,
        );
        drawSkyStars(context, markers, canvasWidth, canvasHeight, pixelRatio);
      }
      if (body.kind === 'comet')
        drawCometEnvelope(context, body, cx, cy, radius * surfaceState.surfaceZoom);
      const focused = surfaceState.impactRotation != null;
      const viewportExtent = focused
        ? Math.min(
            surfaceState.surfaceZoom * 1.06,
            Math.max(cx, canvasWidth - cx, cy, canvasHeight - cy) / radius,
          )
        : 0;
      const impactView = {
        daysPerSecond: simulationSession.effectivePlaybackSpeed ?? simulationSession.snapshot.speed,
        now,
        time: simulationSession.snapshot.time,
        rotationTime: surfaceState.impactRotation ?? undefined,
        yaw: surfaceState.surfaceYaw,
        pitch: surfaceState.surfacePitch,
        roll: surfaceState.surfaceRoll,
        zoom: surfaceState.surfaceZoom,
        viewportExtent,
        comparison: focused,
      };
      const drawSurface = () =>
        planetRenderer.draw(context, body, cx, cy, radius, {
          ...impactView,
          viewport: [canvasWidth, canvasHeight],
          approachBodies: simulationSession.snapshot.bodies,
          cinematic: true,
          interactive: surfaceControls.dragging || surfaceControls.moving,
          light: bodyLight(body),
        });
      const seconds = planetRenderer.reducedMotion ? 0 : now / 1000;
      if (compactKinds.includes(body.kind))
        drawCompact(
          context,
          body,
          cx,
          cy,
          radius * surfaceState.surfaceZoom * 0.44,
          seconds,
          impactView.time,
          impactView.yaw,
          impactView.pitch,
        );
      else if (body.kind === 'star')
        drawStellarFrame(
          context,
          body,
          rgba,
          cx,
          cy,
          radius * surfaceState.surfaceZoom,
          [canvasWidth, canvasHeight],
          drawSurface,
          body.id === (simulationSession.snapshot.stellar_experiment?.target ?? 'sun')
            ? simulationSession.snapshot.stellar_experiment?.activity
            : null,
          seconds,
        );
      else if (!drawSurface()) {
        if (
          body.environment?.sunshade_percent > 0 ||
          body.environment?.mirror_gain_percent > 0 ||
          body.impact_streams?.length ||
          body.lunar_contacts?.length ||
          body.impact_origin?.birth_a ||
          body.impact_disk?.some((p) => p.lunar)
        ) {
          const view = {
            time: simulationSession.snapshot.time,
            yaw: surfaceState.surfaceYaw,
            pitch: surfaceState.surfacePitch,
            roll: surfaceState.surfaceRoll,
            zoom: surfaceState.surfaceZoom,
          };
          planetRenderer.drawDebris(context, body, cx, cy, radius, view, false);
          context.fillStyle = body.color;
          context.beginPath();
          context.arc(cx, cy, radius * surfaceState.surfaceZoom, 0, 2 * Math.PI);
          context.fill();
          planetRenderer.drawDebris(context, body, cx, cy, radius, view, true);
          planetRenderer.drawOrbitalMirrors(context, body, cx, cy, radius, { ...view, now });
          planetRenderer.drawOrbitalSunshade(context, body, cx, cy, radius, {
            ...view,
            light: bodyLight(body),
          });
        } else {
          context.fillStyle = '#e0e9f3';
          context.font = '16px system-ui';
          context.fillText(
            'WebGL indisponível. Ative a aceleração gráfica do navegador.',
            24,
            canvasHeight / 2,
          );
        }
      }
      const moon = simulationSession.snapshot.bodies.find(
        (b) => b.parent === body.id && b.impact_origin?.birth_a && b.kepler,
      );
      if (moon && surfaceState.impactRotation == null) {
        // Angular radius at the sublunar point, displayed on a fixed sky scale.
        const distance = moon.kepler.a * AU - body.radius;
        const apparent = Math.asin(Math.min(1, moon.radius / Math.max(1, distance)));
        const skyRadius = Math.max(0.5, canvasHeight * apparent);
        const mx = canvasWidth * 0.16;
        const my = canvasHeight * 0.19;
        if (
          !planetRenderer.draw(context, moon, mx, my, skyRadius, {
            comparison: true,
            time: simulationSession.snapshot.time,
          })
        ) {
          context.beginPath();
          context.arc(mx, my, skyRadius, 0, 2 * Math.PI);
          context.fillStyle = moon.color;
          context.fill();
        }
        context.fillStyle = '#e0e9f3';
        context.font = '14px system-ui';
        context.fillText(
          'Lua no céu · ' + number((apparent * 360) / Math.PI, 2) + '°',
          canvasWidth * 0.04,
          my + skyRadius + 20,
        );
      }
      if (!focused) planetRenderer.drawImpactOverlay(context, body, cx, cy, radius, impactView);
      planetRenderer.drawIncoming(
        context,
        body,
        simulationSession.snapshot.bodies,
        cx,
        cy,
        radius,
        impactView,
      );
    }
    $('surface-view').onclick = () =>
      openObservatory(
        simulationSession.snapshot?.bodies.find((b) => b.id === navigationState.selected),
      );
    function openObservatory(body) {
      if (!body) return;
      labUI.leaveImpact();
      surfaceState.impactRotation = null;
      if (surfaceState.surfaceBody && surfaceState.surfaceBody !== body.id)
        planetRenderer.resumeRotation(surfaceState.surfaceBody, 'surface');
      surfaceState.surfaceFrameKey = '';
      surfaceState.surfaceBody = body.id;
      surfaceState.surfaceLastNow = 0;
      surfaceState.surfaceTour = !planetRenderer.reducedMotion && !planetarySystem(body);
      updateSurfaceTour();
      planetRenderer.freezeRotation(body, simulationSession.snapshot.time, 'surface');
      surfaceControls.reset();
      const view = observatoryHome(body);
      surfaceState.surfaceYaw = view.yaw;
      surfaceState.surfacePitch = view.pitch;
      surfaceState.surfaceRoll = view.roll || 0;
      surfaceState.surfaceZoom = 1;
      $('surface-name').textContent = body.name;
      $('surface-name').dataset.length =
        body.name.length > 15 ? 'long' : body.name.length > 7 ? 'medium' : 'short';
      const { type, stellar } = getPlanetRenderer().profile(body);
      const categories = { moon: 'SATÉLITE NATURAL', comet: 'COMETA', asteroid: 'ASTEROIDE' };
      $('surface-kind').textContent =
        (body.brown_dwarf && 'ANÃ MARROM · COMPANHEIRA SUBESTELAR') ||
        categories[body.kind] ||
        ([3, 4].includes(type)
          ? 'GIGANTE GASOSO'
          : [7, 8].includes(type)
            ? 'GIGANTE DE GELO'
            : body.kind === 'star'
              ? 'ESTRELA · ' + currentStarLabel(body, simulationSession.snapshot)
              : 'MUNDO ROCHOSO');
      const small = body.kind === 'comet' || body.kind === 'asteroid';
      const mass =
        small && body.mass === 0
          ? 'Massa desprezível no modelo'
          : (small ? compact(body.mass / EARTH) : number(body.mass / EARTH, 3)) +
            ' massas terrestres';
      $('surface-facts').textContent = `${number(body.radius, small ? 1 : 0)} km de raio  /  ${mass}`;
      $('surface-magnification').textContent = '1,0×';
      let description = 'Atmosferas em movimento · geologia ilustrativa · iluminação integral';
      if (stellar) {
        const [dwarf, giant, hot] = stellar;
        description =
          dwarf > 0.6
            ? 'Regiões ativas · manchas agrupadas · arcos de plasma'
            : giant > 0.4
              ? 'Grandes células de convecção · plasma em movimento'
              : hot > 0.5
                ? 'Fotosfera azulada · filamentos radiais de plasma'
                : 'Granulação · arcos de plasma · ejeções coronais';
      } else if (body.kind === 'comet')
        description = 'Núcleo irregular · gelo e poeira · forma ilustrativa';
      else if (body.kind === 'asteroid') description = 'Rocha e regolito · forma ilustrativa';
      else if (body.exoplanet_class === 'gas')
        description = 'Correntes atmosféricas · tempestades ilustrativas · iluminação integral';
      else if (body.exoplanet_class === 'rock')
        description = 'Bacias e veios minerais ilustrativos · iluminação integral';
      if (compactKinds.includes(body.kind)) {
        $('surface-kind').textContent = $('object-kind').textContent;
        description = 'Gravidade newtoniana · disco e campos ilustrativos';
      }
      $('surface-description').textContent = description;
      if (!$('surface-dialog').open) $('surface-dialog').showModal();
    }
    function observeSite(body, site) {
      if (!$('surface-dialog').open || surfaceState.surfaceBody !== body.id) openObservatory(body);
      const planetGraphics = getPlanetRenderer();
      // Fix only this view to the actual, body-relative contact, including when
      // the physical clock jumps forward and the live rotation locks are cleared.
      surfaceState.impactRotation = planetRenderer.rotationTime(
        body,
        simulationSession.snapshot.time,
      );
      const point = planetGraphics.worldToSurface(body, site.normal, site.time);
      const world = planetGraphics.surfaceToWorld(body, point, surfaceState.impactRotation);
      surfaceControls.reset();
      surfaceState.surfaceTour = false;
      updateSurfaceTour();
      surfaceState.surfaceYaw = Math.atan2(world[0], world[1]);
      surfaceState.surfacePitch = Math.asin(Math.max(-1, Math.min(1, world[2])));
      surfaceState.surfaceRoll = 0;
      const local = getLab().impactState(body, site, simulationSession.snapshot.time);
      const radius = Math.max(0.002, site.diameter_km / (2 * body.radius));
      const wave = local.wave > 0.02 ? Math.sin(Math.min(Math.PI / 2, local.distance)) : 0;
      surfaceState.surfaceZoom = site.planetary
        ? 1
        : Math.max(1, Math.min(40, 0.22 / radius, 0.8 / Math.max(0.001, wave)));
      $('surface-magnification').textContent = number(surfaceState.surfaceZoom, 1) + '×';
      surfaceState.surfaceFrameKey = '';
    }
    $('surface-dialog').addEventListener('close', () => {
      // A slow frame can delay the previous dialog's close event until after
      // we have reopened the observatory on a different world.
      if ($('surface-dialog').open) return;
      planetRenderer.resumeRotation(surfaceState.surfaceBody, 'surface');
      surfaceState.surfaceBody = null;
      surfaceState.impactRotation = null;
      surfaceControls.reset();
    });
    const surfaceControls = createGlobeControls($('surface-canvas'), {
      maxZoom: () => (surfaceState.impactRotation == null ? 12 : 40),
      start: () => {
        surfaceState.surfaceTour = false;
        updateSurfaceTour();
      },
      view: () => ({
        yaw: surfaceState.surfaceYaw,
        pitch: surfaceState.surfacePitch,
        roll: surfaceState.surfaceRoll,
        zoom: surfaceState.surfaceZoom,
      }),
      change: (view) => {
        surfaceState.surfaceYaw = view.yaw;
        surfaceState.surfacePitch = view.pitch;
        surfaceState.surfaceRoll = view.roll || 0;
        surfaceState.surfaceZoom = view.zoom;
        $('surface-magnification').textContent = number(surfaceState.surfaceZoom, 1) + '×';
        surfaceState.surfaceFrameKey = '';
      },
      radius: () => {
        const c = $('surface-canvas');
        const rect = c.getBoundingClientRect();
        const body = simulationSession.snapshot?.bodies.find(
          (b) => b.id === surfaceState.surfaceBody,
        );
        return body
          ? (observatoryFrame(body, c.width, c.height, c.width / rect.width).radius *
              surfaceState.surfaceZoom *
              rect.width) /
              c.width
          : 1;
      },
      inertia: () => !planetRenderer.reducedMotion,
      reset: () => {
        surfaceControls.stop();
        const body = simulationSession.snapshot?.bodies.find(
          (b) => b.id === surfaceState.surfaceBody,
        );
        if (body) {
          const view = observatoryHome(body);
          surfaceState.surfaceYaw = view.yaw;
          surfaceState.surfacePitch = view.pitch;
          surfaceState.surfaceRoll = view.roll || 0;
        }
        surfaceState.surfaceZoom = 1;
        surfaceState.surfaceFrameKey = '';
      },
    });
    function updateSurfaceTour() {
      $('surface-tour').textContent = surfaceState.surfaceTour
        ? 'Ⅱ Pausar passeio'
        : '▷ Iniciar passeio';
      $('surface-tour').setAttribute('aria-pressed', String(surfaceState.surfaceTour));
      $('surface-tour').disabled = planetRenderer.reducedMotion;
    }
    $('surface-tour').onclick = () => {
      surfaceState.surfaceTour = !surfaceState.surfaceTour;
      surfaceState.surfaceLastNow = 0;
      updateSurfaceTour();
    };
    $('surface-plus').onclick = () => surfaceControls.zoomBy(1.25);
    $('surface-minus').onclick = () => surfaceControls.zoomBy(0.8);
    $('surface-home').onclick = () => {
      surfaceControls.options.reset();
      $('surface-magnification').textContent = '1,0×';
    };
    function nextSurface(direction) {
      const worlds = simulationSession.snapshot
        ? viewBodies().filter((b) => b.kind === 'planet' || b.kind === 'moon')
        : [];
      if (!worlds.length) return;
      const index = worlds.findIndex((b) => b.id === surfaceState.surfaceBody);
      const next = worlds[(index + direction + worlds.length) % worlds.length];
      navigationState.selected = next.id;
      updateInspector();
      $('surface-view').onclick();
    }
    $('surface-prev').onclick = () => nextSurface(-1);
    $('surface-next').onclick = () => nextSurface(1);
    $('toggle-time').onclick = () => {
      const open = document.body.classList.toggle('time-open');
      $('toggle-time').setAttribute('aria-expanded', String(open));
    };
    $('focus-interface').onclick = () => {
      surfaceState.focusInterface = !surfaceState.focusInterface;
      document.body.classList.toggle('contemplation', surfaceState.focusInterface);
      $('focus-interface').setAttribute('aria-pressed', String(surfaceState.focusInterface));
      $('focus-interface').textContent = surfaceState.focusInterface
        ? '◫ Mostrar painéis'
        : '◫ Contemplar';
    };

    return { renderSurface, ringExtent, observeSite, observatoryFrame };
  }

  function isBodyVisible(body, selected, bodies, diskClips, kmPerAu) {
    if (body.debris) return false;
    // The last surviving seed already represents this moon during the handoff.
    if (
      body.impact_origin &&
      diskClips?.get(body.parent)?.moon?.id === body.id &&
      selected !== body.id
    )
      return false;
    if (body.stream) {
      const host = bodies.find((p) => p.id === body.parent);
      if (
        host &&
        Math.hypot(...body.position.map((x, k) => x - host.position[k])) * kmPerAu <= 40 * host.radius
      )
        return false;
    }
    return true;
  }

  function createBodiesController({
    navigationState,
    sceneState,
    simulationSession,
    ctx,
    planetRenderer,
    AU,
    project,
    line,
    rgba,
    bodyLight,
    ringExtent,
  }) {
    const bodyVisualRadius = (body, projection) =>
      projectedBodyRadius(body, projection, navigationState, sceneState);
    // Use the disk's host-relative projection for its surviving body as well.
    function projectSceneBody(body, now = performance.now()) {
      if (body.id.startsWith('meteor-') && body.parent) {
        const host = simulationSession.snapshot.bodies.find((other) => other.id === body.parent);
        const center = host && project(bodyDisplayPosition(host, now));
        if (center && host.environment?.dry_pressure_bar > 0) {
          const frame = planetRenderer.meteorFrame(host, body, {
            time: simulationSession.snapshot.time,
            daysPerSecond:
              simulationSession.effectivePlaybackSpeed ?? simulationSession.snapshot.speed,
            yaw: navigationState.yaw,
            pitch: navigationState.pitch,
            roll: navigationState.roll,
          });
          if (!frame.visible) return null;
          const radius = bodyVisualRadius(host, center);
          return {
            ...center,
            x: center.x + frame.point[0] * radius,
            y: center.y - frame.point[1] * radius,
            depth: center.depth - (frame.point[2] * radius) / center.scale,
            meteorFrame: frame,
          };
        }
      }
      const point = project(bodyDisplayPosition(body, now));
      if (
        !point ||
        !body.impact_origin?.birth_a ||
        body.disruptive ||
        (navigationState.following && navigationState.selected === body.id)
      )
        return point;
      const host = simulationSession.snapshot.bodies.find((b) => b.id === body.parent);
      const center = host && project(bodyDisplayPosition(host, now));
      if (!center) return point;
      const hostRadius = bodyVisualRadius(host, center);
      const local = body.position.map((v, k) => ((v - host.position[k]) * AU) / host.radius);
      const matrix = getPlanetRenderer().viewMatrix(
        navigationState.yaw,
        navigationState.pitch,
        navigationState.roll,
      );
      const axis = (row) => local.reduce((sum, v, k) => sum + v * matrix[row * 3 + k], 0);
      return {
        ...point,
        x: center.x + axis(0) * hostRadius,
        y: center.y - axis(1) * hostRadius,
        lunarRadius: (hostRadius * body.radius) / host.radius,
      };
    }
    function bodyDisplayPosition(b, now = performance.now()) {
      if (planetRenderer.impactVisuals.size && !planetRenderer.reducedMotion) {
        const effect = planetRenderer.activeImpacts(b.id, now).at(-1);
        const frame = getPlanetRenderer().mergingFrame(effect, b, now, planetRenderer.tideSettings);
        if (frame) return b.position.map((v, k) => v - (frame.offset * effect.event.normal[k]) / AU);
      }
      const parent =
        (b.kind === 'asteroid' || b.kind === 'comet') && b.parent
          ? simulationSession.snapshot.bodies.find((p) => p.id === b.parent)
          : null;
      if (
        !parent ||
        planetRenderer.rotationTime(parent, simulationSession.snapshot.time) ===
          simulationSession.snapshot.time
      )
        return b.position;
      const planetGraphics = getPlanetRenderer();
      const relative = b.position.map((v, k) => v - parent.position[k]);
      return planetGraphics
        .surfaceToWorld(
          parent,
          planetGraphics.worldToSurface(parent, relative, simulationSession.snapshot.time),
          planetRenderer.rotationTime(parent, simulationSession.snapshot.time),
        )
        .map((v, k) => v + parent.position[k]);
    }
    const drawCompactBody = createCompactBodyPainter(rgba);
    // Draw the measured trajectory from oldest to newest. Keep the dashed
    // reference orbit distinct even where both curves coincide.
    function drawTrail(points, b) {
      if (points.length < 2) return;
      const focus = b.id === navigationState.selected;
      const steps = Math.min(points.length - 1, 9);
      ctx.save();
      for (let i = 0; i < steps; i++) {
        const start = Math.floor((i * (points.length - 1)) / steps);
        const end = Math.floor(((i + 1) * (points.length - 1)) / steps);
        const weight = (i + 1) / steps;
        const segment = points.slice(start, end + 1);
        if (focus) line(segment, rgba(b.color, 0.13 * weight), 4);
        line(
          segment,
          rgba(b.color, (focus ? 0.96 : 0.72) * weight),
          0.72 + weight * (focus ? 1.16 : 0.65),
        );
      }
      ctx.restore();
    }

    // The ion tail points away from the star. The dust fans back toward the
    // previous path, using the transverse component of the relative velocity.
    function drawComet(b, s, sunScreen, r) {
      const sun = simulationSession.snapshot.bodies.find((x) => x.id === 'sun');
      const dx = s.x - sunScreen.x;
      const dy = s.y - sunScreen.y;
      const len = Math.hypot(dx, dy);
      const range = Math.hypot(...b.position.map((v, k) => v - sun.position[k]));
      const activity = Math.min(1, 1.6 / Math.max(0.1, range));
      const length = 148 * activity;
      if (len < 0.1 || length < 3) return;
      const prev = project(b.position.map((v, k) => v - (b.velocity[k] - sun.velocity[k]) * 0.1));
      const vx = prev ? prev.x - s.x : 0;
      const vy = prev ? prev.y - s.y : 0;
      const bend = (0.35 * (dx * vy - dy * vx)) / (len * Math.max(0.00001, Math.hypot(vx, vy)));
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(Math.atan2(dy, dx));
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.sqrt(activity);
      const filament = (span, curve, color, width, alpha) => {
        const light = ctx.createLinearGradient(0, 0, span, 0);
        light.addColorStop(0, rgba(color, alpha));
        light.addColorStop(0.32, rgba(color, alpha * 0.43));
        light.addColorStop(1, rgba(color, 0));
        ctx.strokeStyle = light;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(span * 0.5, 0, span, span * curve);
        ctx.stroke();
      };
      for (let i = -6; i <= 6; i++) {
        const f = i / 6;
        filament(
          length * (0.74 - 0.16 * f * f),
          bend + f * 0.16,
          '#ffe1ae',
          1.2 + length * 0.032,
          0.065 * (1 - 0.65 * f * f),
        );
        filament(
          length * (1 - 0.28 * f * f),
          f * 0.033,
          '#7fcfff',
          1 + length * 0.009,
          0.08 * (1 - 0.76 * f * f),
        );
      }
      const size = Math.min(26, r * 3.8 + 4);
      const coma = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
      coma.addColorStop(0, '#f1fffde0');
      coma.addColorStop(0.24, '#7cf9db60');
      coma.addColorStop(1, '#68dadd00');
      ctx.fillStyle = coma;
      ctx.fillRect(-size, -size, size * 2, size * 2);
      ctx.restore();
    }

    function drawBodyLabels(items) {
      paintBodyLabels(ctx, items, sceneState, rgba, navigationState.selected);
    }
    function planBody(body, projection, now, framed = false) {
      if (
        !isBodyVisible(
          body,
          navigationState.selected,
          simulationSession.snapshot.bodies,
          planetRenderer.diskClips,
          AU,
        )
      )
        return;
      let radius = projection.lunarRadius ?? bodyVisualRadius(body, projection);
      if (!framed && body.id === sceneState.stellarPreview?.body.id) {
        // Limitar a ampliação da prévia mantém os controles utilizáveis durante
        // a expansão. O raio físico e os vetores orbitais só mudam ao aplicar.
        const frame = (stellarDistance(body) * projection.scale) / 6.5;
        const preview = sceneState.stellarPreview.body;
        const ratio = body.kind === 'star' ? preview.radius / body.radius : 1;
        radius = frame * (preview.kind === 'star' ? Math.min(1.45, Math.max(0.3, ratio)) : 0.42);
        body = preview;
      }
      const exotic = ['neutron_star', 'black_hole', 'pulsar', 'magnetar'].includes(body.kind);
      const margin = body.kind === 'comet' ? Math.max(radius * 8, 165) : radius * 8;
      if (
        projection.x < -margin ||
        projection.x > sceneState.width + margin ||
        projection.y < -margin ||
        projection.y > sceneState.height + margin
      )
        return;
      const useDetail =
        body.kind !== 'moon' || !body.radius_unknown || body.id === navigationState.selected;
      const incoming =
        (body.kind === 'asteroid' || body.kind === 'comet') &&
        body.parent &&
        simulationSession.snapshot.bodies.find((other) => other.id === body.parent);
      const options =
        planetRenderer.available && !exotic && !incoming && useDetail && radius >= 2
          ? {
              now,
              viewport: planetRenderer.impactVisuals.size
                ? [sceneState.width, sceneState.height]
                : undefined,
              approachBodies: simulationSession.snapshot.bodies,
              time: simulationSession.snapshot.time,
              yaw: navigationState.yaw,
              pitch: navigationState.pitch,
              roll: navigationState.roll,
              light: bodyLight(body),
              spaceProjects:
                body.id === 'sun'
                  ? simulationSession.snapshot.bodies.reduce(
                      (sum, world) => {
                        const p = world.environment?.civilization?.space?.projects;
                        for (const id of ['collectors', 'dyson'])
                          sum[id] = Math.min(1, (sum[id] || 0) + (p?.[id] || 0));
                        return sum;
                      },
                      getInterstellar().visualProjects(
                        simulationSession.snapshot,
                        simulationSession.snapshot.system_id || 'sun',
                      ),
                    )
                  : undefined,
            }
          : undefined;
      return { body, projection, radius, exotic, useDetail, incoming, options };
    }

    function drawBodies(visible, sunScreen, now, labels, flows = [], frame = null) {
      const items = visible.map(({ b, s }) => planBody(b, s, now, !!frame)).filter(Boolean);
      if (!sceneState.realScale && (!sceneState.stellarPreview || frame))
        separateStellarMarkers(items);
      drawFeeding(ctx, items, flows, simulationSession.snapshot.time, frame?.project ?? project);
      const tiles = planetRenderer.prepareOverview(items);
      for (const item of items) paintBody(item, sunScreen, now, labels, tiles?.get(item.body));
    }

    function drawBody(body, projection, sunScreen, now, labels) {
      const item = planBody(body, projection, now);
      if (item) paintBody(item, sunScreen, now, labels);
    }

    function paintBody(item, sunScreen, now, labels, tile = undefined) {
      const { body, projection, radius, exotic, useDetail, incoming, options } = item;
      if (body.kind === 'comet' && !body.parent && sunScreen)
        drawComet(body, projection, sunScreen, radius);
      if (body.kind === 'star') {
        drawStellarFrame(
          ctx,
          body,
          rgba,
          projection.x,
          projection.y,
          radius,
          [sceneState.width, sceneState.height],
          () => {
            if (!options) return false;
            planetRenderer.drawOverview(ctx, body, projection.x, projection.y, radius, options, tile);
            return true;
          },
          body.id === sceneState.stellarPreview?.body.id
            ? sceneState.stellarPreview.activity
            : body.id === (simulationSession.snapshot.stellar_experiment?.target ?? 'sun')
              ? simulationSession.snapshot.stellar_experiment?.activity
              : null,
          sceneState.compactAnimationTime,
        );
      }
      if (exotic)
        drawCompactBody(
          ctx,
          body,
          projection.x,
          projection.y,
          radius,
          sceneState.compactAnimationTime,
          simulationSession.snapshot.time,
          navigationState.yaw,
          navigationState.pitch,
        );
      if (body.kind !== 'star' && !exotic && !incoming && planetRenderer.available) {
        // Unresolved catalogue moons remain small map markers, not substitute globes.
        if (!useDetail || radius < 2) {
          ctx.fillStyle = body.color;
          ctx.beginPath();
          ctx.arc(projection.x, projection.y, radius, 0, Math.PI * 2);
          ctx.fill();
        } else
          planetRenderer.drawOverview(ctx, body, projection.x, projection.y, radius, options, tile);
      }
      if (
        !planetRenderer.available &&
        (body.environment?.stellar_effects ||
          body.environment?.sunshade_percent > 0 ||
          body.environment?.mirror_gain_percent > 0 ||
          body.impact_origin?.birth_a ||
          body.impact_disk?.length ||
          body.impact_streams?.length ||
          body.lunar_contacts?.length ||
          planetRenderer.hasActiveEffects(body.id))
      ) {
        planetRenderer.draw(ctx, body, projection.x, projection.y, radius, {
          now,
          time: simulationSession.snapshot.time,
          yaw: navigationState.yaw,
          pitch: navigationState.pitch,
          roll: navigationState.roll,
          light: bodyLight(body),
        });
      } else if (!planetRenderer.available || radius < 2) {
        planetRenderer.drawOrbitalMirrors(ctx, body, projection.x, projection.y, radius, {
          now,
          yaw: navigationState.yaw,
          pitch: navigationState.pitch,
          roll: navigationState.roll,
        });
        if (body.environment?.sunshade_percent)
          planetRenderer.drawOrbitalSunshade(ctx, body, projection.x, projection.y, radius, {
            yaw: navigationState.yaw,
            pitch: navigationState.pitch,
            roll: navigationState.roll,
            light: bodyLight(body),
          });
      }
      if (planetRenderer.impactVisuals.size)
        planetRenderer.drawImpactOverlay(ctx, body, projection.x, projection.y, radius, {
          now,
          time: simulationSession.snapshot.time,
          yaw: navigationState.yaw,
          pitch: navigationState.pitch,
          roll: navigationState.roll,
        });
      if (projection.meteorFrame) {
        const { direction, strength } = projection.meteorFrame;
        getPlanetRenderer().drawMeteorHead(
          ctx,
          projection.x,
          projection.y,
          direction[0],
          -direction[1],
          radius,
          now,
          planetRenderer.reducedMotion,
          strength,
          body,
        );
      } else if (incoming) {
        const parent = incoming;
        const destination = project(bodyDisplayPosition(parent));
        if (destination) {
          const gap = Math.hypot(projection.x - destination.x, projection.y - destination.y);
          const planetRadius = bodyVisualRadius(parent, destination);
          if (projection.depth < destination.depth || gap > planetRadius) {
            const velocity = body.velocity.map((v, k) => v - parent.velocity[k]);
            const previous = project(
              bodyDisplayPosition({
                ...body,
                position: body.position.map((v, k) => v - velocity[k] * 0.0001),
              }),
            );
            getPlanetRenderer().drawMeteorHead(
              ctx,
              projection.x,
              projection.y,
              previous ? projection.x - previous.x : destination.x - projection.x,
              previous ? projection.y - previous.y : destination.y - projection.y,
              radius,
              now,
              planetRenderer.reducedMotion,
              getPlanetRenderer().incomingStrength(parent, body),
              body,
            );
          }
        }
      }
      // O painel já identifica o objeto. A marca de seleção atravessaria o disco.
      const framingHole =
        body.id === sceneState.stellarPreview?.body.id && body.kind === 'black_hole';
      if (!framingHole && body.id === navigationState.selected) {
        ctx.strokeStyle = '#d2c3ffa0';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.arc(projection.x, projection.y, Math.max(radius + 6, 9), 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (!framingHole && sceneState.showLabels) {
        const label = bodyLabel(body, navigationState.selected);
        const outer = body.kind === 'planet' ? ringExtent(getPlanetRenderer().profile(body)) : 1;
        labels.push({
          x: projection.x,
          y: projection.y,
          r: radius * outer,
          id: body.id,
          kind: body.kind,
          color: body.color,
          label,
        });
      }
      sceneState.hits.push({
        id: body.id,
        x: projection.x,
        y: projection.y,
        r: Math.min(item.hitLimit ?? Infinity, Math.max(radius + 5, 13)),
      });
    }

    return {
      bodyVisualRadius,
      projectSceneBody,
      drawTrail,
      drawBodyLabels,
      drawBody,
      drawBodies,
      bodyDisplayPosition,
      placeBodyLabels,
    };
  }

  function createComparisonController({
    comparisonState,
    simulationSession,
    navigationState,
    $,
    ctx,
    planetRenderer,
    galaxyRenderer,
    number,
    simulationCalendar,
    toast,
    api,
    sceneOrigin,
    updateSystemNavigation,
    project,
    line,
    home,
  }) {
    function stopOrbitComparison() {
      comparisonState.orbitComparison?.model.stop();
      comparisonState.orbitComparison = null;
      comparisonState.comparisonTarget = null;
      comparisonState.comparisonTracks.clear();
      $('comparison-panel').hidden = true;
      if (simulationSession.snapshot) updateSystemNavigation();
    }
    function startOrbitComparison(before, after, removed) {
      stopOrbitComparison();
      const planets = after.bodies.filter((b) => b.kind === 'planet');
      if (!planets.length) return;
      comparisonState.comparisonTarget = (
        planets.find((b) => b.name === (removed.id === 'sun' ? 'Terra' : 'Saturno')) || planets[0]
      ).id;
      $('comparison-target').replaceChildren(
        ...planets.map((b) => {
          const option = document.createElement('option');
          option.value = b.id;
          option.textContent = b.name;
          return option;
        }),
      );
      $('comparison-target').value = comparisonState.comparisonTarget;
      $('comparison-title').textContent = `${removed.name} removido`;
      $('comparison-panel').hidden = false;
      comparisonState.orbitComparison = {
        start: before.time,
        model: createOrbitComparison(before, receiveOrbitComparison, planetRenderer.tideSettings),
      };
      receiveOrbitComparison({
        ready: true,
        time: before.time,
        differences: planets.map((b) => {
          const relative = b.position.map((v, k) => v - sceneOrigin(after)[k]);
          return {
            id: b.id,
            name: b.name,
            color: b.color,
            position: relative,
            reference: [...relative],
            km: 0,
          };
        }),
      });
      comparisonState.orbitComparison.model.update(after);
      updateSystemNavigation();
    }
    function receiveOrbitComparison(result) {
      if (!comparisonState.orbitComparison) return;
      if (result.error) {
        $('comparison-status').textContent =
          'Não foi possível calcular a referência: ' + result.error;
        return;
      }
      if (!result.ready) {
        $('comparison-status').textContent = 'Calculando o cenário de referência…';
        return;
      }
      for (const difference of result.differences) {
        if (!comparisonState.comparisonTracks.has(difference.id))
          comparisonState.comparisonTracks.set(difference.id, []);
        const track = comparisonState.comparisonTracks.get(difference.id);
        const previous = track.at(-1);
        if (!previous || result.time - previous.time >= 0.25)
          track.push({ ...difference, time: result.time });
        if (track.length > 1600) track.shift();
      }
      if (!result.differences.some((b) => b.id === comparisonState.comparisonTarget))
        comparisonState.comparisonTarget = result.differences[0]?.id;
      $('comparison-target').value = comparisonState.comparisonTarget || '';
      updateComparisonReadout();
    }
    function updateComparisonReadout() {
      const track = comparisonState.comparisonTracks.get(comparisonState.comparisonTarget) || [];
      const last = track.at(-1);
      $('comparison-distance').textContent = last
        ? `${number(last.km, last.km < 1 ? 3 : 0)} km`
        : 'Calculando…';
      $('comparison-elapsed').textContent =
        `${number(last ? last.time - comparisonState.orbitComparison.start : 0, 1)} dias após a remoção`;
      const chart = $('comparison-chart');
      const context = chart.getContext('2d');
      const w = chart.width;
      const h = chart.height;
      context.clearRect(0, 0, w, h);
      context.strokeStyle = '#71809a55';
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(2, h - 7);
      context.lineTo(w - 2, h - 7);
      context.stroke();
      if (!last) return;
      $('comparison-current').style.color = last.color;
      const first = track[0];
      const range = Math.max(1e-8, last.time - first.time);
      const maximum = Math.max(1e-6, ...track.map((p) => p.km));
      context.beginPath();
      track.forEach((p, i) => {
        const x = 3 + ((p.time - first.time) / range) * (w - 6);
        const y = h - 8 - (p.km / maximum) * (h - 14);
        if (i) context.lineTo(x, y);
        else context.moveTo(x, y);
      });
      context.strokeStyle = last.color;
      context.lineWidth = 2;
      context.stroke();
    }
    function drawOrbitComparison() {
      if (!comparisonState.orbitComparison || navigationState.systemRoot) return;
      const track = comparisonState.comparisonTracks.get(comparisonState.comparisonTarget);
      if (!track?.length) return;
      const origin = sceneOrigin();
      const toWorld = (p) => p.map((v, k) => v + origin[k]);
      ctx.setLineDash([5, 5]);
      line(
        track.map((p) => toWorld(p.reference)),
        'rgba(212,221,236,.75)',
        1.4,
      );
      ctx.setLineDash([]);
      line(
        track.map((p) => toWorld(p.position)),
        track.at(-1).color,
        2,
      );
      const ghost = project(toWorld(track.at(-1).reference));
      if (ghost) {
        ctx.strokeStyle = '#d4ddecaa';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ghost.x, ghost.y, 7, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    $('close-comparison').onclick = stopOrbitComparison;
    $('comparison-target').onchange = (e) => {
      comparisonState.comparisonTarget = e.target.value;
      home();
      updateComparisonReadout();
    };
    $('comparison-speed').onclick = () => {
      home();
      api('control', { speed: 365, paused: false }).catch((err) => toast(err.message));
    };
    function updateImpactHistory() {
      const signature = JSON.stringify([
        simulationSession.snapshot.epoch,
        simulationSession.snapshot.collision_count,
        (simulationSession.snapshot.events || []).map((e) => e.id),
      ]);
      if (signature === comparisonState.historySignature) return;
      comparisonState.historySignature = signature;
      $('impact-count').textContent = String(simulationSession.snapshot.collision_count || 0);
      const events = [...(simulationSession.snapshot.events || [])].reverse();
      $('impact-history').replaceChildren();
      if (!events.length) {
        const paragraph = document.createElement('p');
        paragraph.className = 'muted';
        paragraph.textContent = 'Nenhum impacto registrado ainda.';
        $('impact-history').append(paragraph);
        return;
      }
      for (const e of events) {
        const row = document.createElement('article');
        const title = document.createElement('strong');
        const details = document.createElement('p');
        row.className = 'impact-row';
        title.textContent = `${e.names[1]} → ${e.names[0]}`;
        const date = simulationCalendar(e.time);
        details.textContent = `${date.date} · ${date.clock} · ${number(e.speed_kms, 1)} km/s · ${e.second_survivor ? 'contato rasante · os dois corpos sobreviveram' : e.ejected_mass_solar ? `${number(e.ejected_mass_solar / EARTH_MASS_IN_SOLAR_MASSES, 4)} massas terrestres ejetadas` : 'fusão'}`;
        if (e.ejecta_budget && e.ejected_mass_solar) {
          const share = (key) =>
            number((100 * e.ejecta_budget[key].mass) / e.ejected_mass_solar, 1) + '%';
          details.textContent += ` · retorno ${share('fallback')} · órbita ${share('orbit')} · escape ${share('escape')}`;
        }
        row.append(title, details);
        $('impact-history').append(row);
      }
    }
    function updateGraphicsStatus() {
      const graphicsUnavailable =
        navigationState.viewMode === 'galaxy'
          ? galaxyRenderer.starLayer?.available === false
          : !planetRenderer.available;
      $('webgl-required').hidden = !graphicsUnavailable;
    }

    return {
      stopOrbitComparison,
      updateImpactHistory,
      drawOrbitComparison,
      updateGraphicsStatus,
      startOrbitComparison,
    };
  }

  // Deixe uma margem de um raio do marcador solar. No mapa distante, o Sol
  // cruza o eixo do foco a cada volta sem precisar trocar o nome de lado.
  function solarLabelAbove(sunY, height) {
    return sunY > 225 && sunY < height * 0.44 - 12;
  }

  // Solar bodies are drawn back to front. Galaxy markers take precedence over stars.
  function pickBody(hits, x, y) {
    return hits.findLast((h) => Math.hypot(h.x - x, h.y - y) < h.r);
  }
  function pickGalaxyObject(hits, x, y) {
    const candidates = hits.filter((h) =>
      h.w
        ? Math.abs(h.x - x) < h.w / 2 && Math.abs(h.y - y) < h.h / 2
        : Math.hypot(h.x - x, h.y - y) < h.r,
    );
    candidates.sort(
      (a, b) =>
        b.priority - a.priority ||
        Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y) ||
        a.depth - b.depth,
    );
    return candidates[0];
  }
  function canChooseDestination(mode, id, currentSystem, sample) {
    return mode === 'destination' && (id === 'sun' || !!sample) && id !== (currentSystem || 'sun');
  }

  function zoomScene(factor, { navigationState, simulationSession, galaxyRenderer, $ }) {
    if (navigationState.viewMode === 'galaxy') {
      galaxyRenderer.zoom(factor);
      return;
    }
    if (navigationState.cameraTransition) {
      navigationState.cameraTransition = null;
      navigationState.targetDistance = navigationState.distance;
    }
    const focus = simulationSession.snapshot?.bodies.find(
      (b) =>
        b.id ===
        (navigationState.following
          ? navigationState.selected
          : navigationState.systemRoot ||
            (navigationState.stellarView === 'all' || navigationState.stellarView === 'pair'
              ? 'sun'
              : navigationState.stellarView)),
    );
    const minimum =
      focus?.id === 'sun' && focus.kind !== 'star' && navigationState.following
        ? stellarDistance(focus) * 0.48
        : focus?.kind === 'star'
          ? Math.max(0.000002, (focus.radius / KM_PER_AU) * 3)
          : navigationState.systemRoot
            ? Math.max(0.000002, ((focus?.radius || 1) / KM_PER_AU) * 1.08)
            : 0.0001;
    navigationState.targetDistance = Math.max(
      minimum,
      Math.min(
        simulationSession.snapshot?.bodies.some((b) => b.binary_companion) ? 100000 : 15000,
        navigationState.targetDistance * factor,
      ),
    );
    if (
      factor > 1 &&
      $('lab-dialog').open &&
      navigationState.targetDistance >
        (focus?.id === 'sun'
          ? stellarDistance(focus) * 1.45
          : Math.max(0.000008, ((focus?.radius || 1) / KM_PER_AU) * 8)) *
          1.35
    )
      $('lab-dialog').close();
  }

  // O lançamento do laboratório aponta para o impacto. Uma órbita em torno
  // do Sol ou do alvo não representa esse voo.
  function showsOrbitalTrack(body) {
    return !(body.kind === 'asteroid' && body.id.startsWith('meteor-'));
  }

  function createSceneController({
    diagnostics,
    simulationSession,
    navigationState,
    galaxyState,
    sceneState,
    surfaceState,
    $,
    canvas,
    ctx,
    planetRenderer,
    galaxyRenderer,
    galaxyDays,
    currentSystemName,
    galaxyViewOptions,
    AU,
    number,
    simulationCalendar,
    camera,
    genesis,
    labUI,
    buildList,
    sceneOrigin,
    viewBodies,
    updateSystemNavigation,
    navigationSpeed,
    beginCameraTransition,
    selectBody,
    updateInspector,
    project,
    line,
    orbitPoints,
    background,
    rgba,
    renderSurface,
    bodyVisualRadius,
    projectSceneBody,
    drawTrail,
    drawBodyLabels,
    drawBodies,
    drawOrbitComparison,
    updateGraphicsStatus,
    selectGalaxyStar,
    updateGalaxyTime,
    updateCivilization,
  }) {
    let startupDialog = $('galaxy-loading');
    function focusedWorld() {
      return sceneState.stellarPreview?.world &&
        !sceneState.stellarShot &&
        !$('stellar-workspace').hidden &&
        $('stellar-settings').open &&
        $('stellar-energy').open
        ? sceneState.stellarPreview.world
        : null;
    }
    let still;
    function drawFocusedWorld(world, view, now) {
      const snapshot = simulationSession.snapshot;
      const { width, height } = sceneState;
      const outer = ringExtent(getPlanetRenderer().profile(world));
      const radius = (Math.min(camera.focal * 0.255, camera.sy * 0.55) * view.zoom) / outer;
      const interactive = !!sceneState.drag?.moved || sceneState.pinched;
      const options = {
        ...view,
        zoom: 1,
        time: snapshot.time,
        now,
        cinematic: true,
        interactive,
        viewport: [width, height],
        pixelRatio: Math.min(1.5, (interactive ? 96 : 216) / (radius * outer)),
      };
      if (!snapshot.paused || planetRenderer.hasActiveEffects(world.id)) {
        still = null;
        planetRenderer.draw(ctx, world, camera.sx, camera.sy, radius, options);
        return;
      }
      // Um relatório pausado conserva a mesma imagem entre quadros, inclusive
      // ao abrir comparações. Invalidar também quando terminar de chegar um mapa.
      const key = JSON.stringify([
        view,
        width,
        height,
        camera.sx,
        camera.sy,
        radius,
        interactive,
        planetRenderer.available,
        planetRenderer.earthReady,
        !!planetRenderer.earthPixels,
        !!planetRenderer.cloudPixels,
        planetRenderer.materialRevision,
      ]);
      if (still?.world !== world || still.key !== key) {
        const image = still?.image ?? document.createElement('canvas');
        image.width = width;
        image.height = height;
        planetRenderer.draw(image.getContext('2d'), world, camera.sx, camera.sy, radius, options);
        still = { image, world, key };
      }
      ctx.drawImage(still.image, 0, 0);
    }
    const render = diagnostics ? diagnostics.wrapRender(drawScene) : drawScene;
    function drawScene(now = performance.now()) {
      if (simulationSession.timePlayback) {
        simulationSession.snapshot = simulationSession.timePlayback.sample(performance.now());
        if (now - simulationSession.lastPlaybackUI >= 200) {
          simulationSession.lastPlaybackUI = now;
          const date = simulationCalendar(simulationSession.snapshot.time);
          $('sim-date').textContent = date.date;
          $('sim-clock').textContent = date.clock;
          $('sim-time').textContent =
            `Dia ${number(simulationSession.snapshot.time, 1)} da simulação`;
          labUI.update();
          updateGalaxyTime();
          updateCivilization();
        }
      }
      updateGraphicsStatus();
      if (planetRenderer.impactVisuals.size) planetRenderer.beginImpactFrame(now);
      if (navigationState.viewMode === 'galaxy') {
        // O diálogo já cobre a galáxia. Preserve o último quadro enquanto
        // as texturas e o estado do novo sistema estão sendo preparados.
        if (galaxyState.switchingSystem) {
          requestAnimationFrame(render);
          return;
        }
        if (!galaxyState.civilizationMap) labUI.navigation(null, false, true);
        sceneState.hits = [];
        const displayDays =
          galaxyDays() +
          (simulationSession.snapshot && !simulationSession.snapshot.paused && !galaxyState.galaxyBusy
            ? Math.max(0, Math.min(0.12, (now - simulationSession.lastStateAt) / 1000)) *
              simulationSession.snapshot.speed
            : 0);
        const scene = galaxyRenderer.draw(ctx, sceneState.width, sceneState.height, {
          days: displayDays,
          now,
          ...galaxyViewOptions,
          territories: simulationSession.snapshot?.interstellar?.sectors || [],
          missions: simulationSession.snapshot?.interstellar?.missions || [],
          infrastructure: (star, p, r) => {
            if (simulationSession.snapshot)
              planetRenderer.drawInfrastructure(
                ctx,
                { kind: 'star' },
                p.x,
                p.y,
                Math.max(12, r * 2),
                {
                  now,
                  yaw: 0.35,
                  pitch: 0.4,
                  spaceProjects: getInterstellar().visualProjects(
                    simulationSession.snapshot,
                    star.id,
                  ),
                },
              );
          },
        });
        if (scene) {
          sceneState.hits = scene.hits;
          if (diagnostics) diagnostics.stars = scene.visibleCount;
          const entry = $('galaxy-sun');
          const sun = scene.sun;
          entry.hidden =
            !sun ||
            sun.x < 20 ||
            sun.x > sceneState.width - 20 ||
            sun.y < 90 ||
            sun.y > sceneState.height - 180;
          if (!entry.hidden) {
            entry.classList.toggle('above', solarLabelAbove(sun.y, sceneState.height));
            entry.style.transform = `translate3d(${Math.round(sun.x)}px,${Math.round(sun.y)}px,0) translate(-50%,-12px)`;
          }
        }
        if (startupDialog) updateGraphicsStatus();
        if (
          startupDialog &&
          ((!galaxyState.initialGalaxyView && scene) || !$('webgl-required').hidden)
        ) {
          $('loading-progress').value = 3;
          startupDialog.close();
          startupDialog = null;
        }
        requestAnimationFrame(render);
        return;
      }
      if (diagnostics) diagnostics.stars = 0;
      // The physics/poll loop continues independently. Give the visible globe the GPU.
      if ($('surface-dialog').open) {
        renderSurface(now);
        requestAnimationFrame(render);
        return;
      }
      if (genesis.active) {
        sceneState.hits = [];
        if (genesis.render(ctx, sceneState.width, sceneState.height, now)) {
          requestAnimationFrame(render);
          return;
        }
      }
      background();
      sceneState.hits = [];
      if (simulationSession.snapshot) {
        const root = simulationSession.snapshot.bodies.find(
          (b) => b.id === navigationState.systemRoot,
        );
        const followed = navigationState.following
          ? simulationSession.snapshot.bodies.find((b) => b.id === navigationState.selected)
          : null;
        const group = stellarViewSystem(simulationSession.snapshot);
        const system = root ? null : group;
        // Em sistemas múltiplos, o baricentro não corresponde a uma estrela.
        const labFocus =
          followed ||
          root ||
          (!system ? simulationSession.snapshot.bodies.find((b) => b.id === 'sun') : null);

        const host =
          !sceneState.stellarPreview &&
          system?.stars.find((star) => star.id === navigationState.stellarView);
        const focus =
          host?.position ??
          (system && navigationState.stellarView === 'pair' ? system.inner.center.position : null);
        const target = labFocus?.position || focus || system?.center.position || sceneOrigin();
        const elapsed = navigationState.lastCameraFrame
          ? Math.max(1 / 240, Math.min(0.1, (now - navigationState.lastCameraFrame) / 1000))
          : 1 / 60;
        navigationState.lastCameraFrame = now;
        if (!simulationSession.snapshot.paused && !planetRenderer.reducedMotion)
          sceneState.compactAnimationTime += elapsed;
        const damping = 1 - Math.exp(-elapsed * 9);
        if (navigationState.cameraTransition) {
          const move = navigationState.cameraTransition;
          const t = Math.max(0, Math.min(1, (now - move.started) / 800));
          const ease = t * t * (3 - 2 * t);
          navigationState.distance = Math.exp(
            Math.log(move.distance) +
              (Math.log(navigationState.targetDistance) - Math.log(move.distance)) * ease,
          );
          const offsetLength = Math.hypot(...move.offset);
          const zoomingIn = navigationState.targetDistance < move.distance;
          const pan = zoomingIn
            ? (1 - ease) * Math.min(1, navigationState.distance / move.distance)
            : 1 -
              Math.pow(Math.min(1, navigationState.distance / Math.max(offsetLength, 0.0001)), 2) *
                (3 - 2 * Math.min(1, navigationState.distance / Math.max(offsetLength, 0.0001)));
          camera.center = target.map((v, k) => v + move.offset[k] * pan);
          navigationState.yaw = move.yaw + move.angle * ease;
          navigationState.pitch = move.pitch + (move.toPitch - move.pitch) * ease;
          if (t >= 1) {
            camera.center = [...target];
            navigationState.distance = navigationState.targetDistance;
            navigationState.cameraTransition = null;
          }
        } else {
          camera.center =
            labFocus || system
              ? [...target]
              : camera.center.map((x, k) => x + (target[k] - x) * damping);
          navigationState.distance +=
            (navigationState.targetDistance - navigationState.distance) * damping;
        }
        const labRange =
          labFocus?.id === 'sun' || labFocus?.binary_companion
            ? stellarDistance(labFocus) * 1.45
            : labFocus
              ? Math.max(0.000008, (labFocus.radius / AU) * 8)
              : 0;
        const labEligible =
          labFocus &&
          (labFocus.id === 'sun' ||
            labFocus.binary_companion ||
            ['planet', 'moon'].includes(labFocus.kind)) &&
          !$('surface-dialog').open;
        labUI.navigation(
          labEligible ? labFocus.id : null,
          navigationState.distance < labRange,
          navigationState.distance > labRange * 1.35,
        );
        camera.focal = Math.min(sceneState.width, sceneState.height) * 1.16;
        camera.sx =
          sceneState.width * (sceneState.width <= 760 || surfaceState.focusInterface ? 0.5 : 0.58);
        camera.sy = sceneState.height * 0.47;
        if (sceneState.stellarPreview) {
          const { width, height } = sceneState;
          if (height <= 600 && width > height) {
            camera.sx = (width - Math.min(280, width * 0.46)) * 0.5;
            camera.sy = height * 0.46;
            camera.focal = Math.min(camera.focal, width * 0.7);
          } else if (width <= 760) {
            // O relatório térmico aberto ocupa a parte inferior da tela.
            const settingsOpen =
              !$('stellar-workspace').hidden &&
              ($('stellar-settings').open || $('binary-action').open);
            const compactPreview = sceneState.stellarPreview.body.kind === 'black_hole';
            camera.sy =
              height * (sceneState.stellarShot || compactPreview || settingsOpen ? 0.29 : 0.435);
            camera.focal = Math.min(camera.focal, height * 0.48);
          } else {
            // Reservar o espaço dos painéis sem alterar a distância orbital.
            const leftEdge = width <= 1100 ? 258 : width <= 1300 ? 546 : 606;
            const gap = width - 344 - leftEdge;
            camera.sx = leftEdge + gap * 0.44;
            camera.focal = Math.min(camera.focal, gap * 1.98);
          }
        }
        // O último par pode ter se fundido entre duas leituras do painel.
        // Desenhar o remanescente já neste quadro, sem esperar a próxima leitura.
        const shot = sceneState.stellarShot;
        if (shot && sceneState.stellarPreview && (!shot.binary || shot.draft || system)) {
          sceneState.stellarShot.render(ctx, sceneState.width, sceneState.height, now, null, {
            ...camera,
            ...sceneState.stellarShot.view,
            showLabels: sceneState.showLabels,
          });
          labUI.render(now);
          requestAnimationFrame(render);
          return;
        }
        const view = focusedWorld();
        const world = view && simulationSession.snapshot.bodies.find((body) => body.id === view.id);
        if (world) {
          // Usar a mesma superfície da órbita sem mover a seleção ou a câmera estelar.
          drawFocusedWorld(world, view, now);
          labUI.render(now);
          requestAnimationFrame(render);
          return;
        }
        still = null;
        const preview = sceneState.stellarPreview;
        const flows = preview?.editing ? [] : sceneFlows(simulationSession.snapshot);
        const frame = preview && feedingFrame(flows, camera, navigationState, sceneState);
        const overview =
          !preview && !followed && navigationState.stellarView === 'all' && !sceneState.realScale;
        const expand = overview ? expandedPair(system) : null;
        const observer = root || followed || host;
        const distant =
          group && observer && !preview && !frame
            ? group.stars.filter(
                (star) =>
                  star.kind === 'star' &&
                  star !== observer &&
                  (root || separation(star, observer) > navigationState.distance * 6),
              )
            : [];
        const labels = [];
        if (distant.length) {
          const sky = skyMarkers(
            distant,
            observer,
            (star) => project(star.position),
            1,
            sceneState.realScale,
          );
          drawSkyStars(ctx, sky, sceneState.width, sceneState.height);
          for (const { star, x, y, radius } of sky) {
            if (!root) sceneState.hits.push({ id: star.id, x, y, r: Math.max(radius, 7) });
            if (
              sceneState.showLabels &&
              x >= 0 &&
              x <= sceneState.width &&
              y >= 0 &&
              y <= sceneState.height
            )
              labels.push({
                id: star.id,
                kind: star.kind,
                label: star.name,
                x,
                y,
                r: radius,
                color: star.color,
              });
          }
        }
        // Planetas em torno de outra estrela seriam desenhados sobre seu
        // marcador no céu. Manter a lista completa para a troca de foco.
        const bodiesInView = (frame?.bodies ?? viewBodies()).filter((body) => {
          if (!distant.length || root) return true;
          if (distant.includes(body)) return false;
          return (
            body.kind !== 'planet' || !distant.some((star) => star === orbitalReference(system, body))
          );
        });
        if (!frame && sceneState.showOrbits) {
          const orbitBodies = bodiesInView.filter(showsOrbitalTrack);
          if (root) {
            for (const b of orbitBodies.filter((b) => b.parent === root.id)) {
              ctx.setLineDash([3, 5]);
              line(orbitPoints(b, root), rgba(b.color, 0.55), 1);
              ctx.setLineDash([]);
              const history = sceneState.trails.get(b.id) || [];
              const relative = history
                .filter((x) => x.root)
                .map((x) => x.p.map((v, k) => v - x.root[k] + root.position[k]));
              drawTrail(relative, b);
            }
          } else {
            if (now - sceneState.orbitStamp > 900) {
              const sun = simulationSession.snapshot.bodies.find((x) => x.id === 'sun');
              sceneState.orbitCache = orbitBodies
                .filter((b) => b !== sun && !system?.stars.includes(b))
                .map((body) => {
                  const reference = system ? orbitalReference(system, body) : sun;
                  // A forma da órbita pode esperar 900 ms. A estrela se desloca
                  // a cada quadro, então guardar a curva em coordenadas locais.
                  const hostId = system?.stars.includes(reference) ? reference.id : null;
                  return {
                    id: body.id,
                    color: body.color,
                    hostId,
                    points: orbitPoints(body, reference, hostId ? [0, 0, 0] : undefined),
                  };
                });
              sceneState.orbitStamp = now;
            }
            ctx.setLineDash([2, 4]);
            for (const orbit of sceneState.orbitCache) {
              const host = orbit.hostId && system?.stars.find((star) => star.id === orbit.hostId);
              if (orbit.hostId && !host) continue;
              const opacity = orbit.id === navigationState.selected ? 0.65 : 0.32;
              line(orbit.points, rgba(orbit.color, opacity), 0.9, host?.position);
            }
            ctx.setLineDash([]);
            if (system && !distant.length) {
              for (const track of system.orbits.flatMap(binaryTracks)) {
                const points =
                  expand &&
                  (track.star === system.inner.primary || track.star === system.inner.companion)
                    ? track.points.map(expand)
                    : track.points;
                if (track.group) ctx.setLineDash([4, 5]);
                line(points, rgba(track.color, 0.6), 1.3);
                if (track.group) ctx.setLineDash([]);
              }
            }
            for (const b of orbitBodies.filter((b) => system || b.id !== 'sun')) {
              const history = sceneState.trails.get(b.id);
              if (!expand && !distant.length && history?.length > 1)
                drawTrail(
                  history.filter((x) => !x.root).map((x) => x.p),
                  b,
                );
            }
          }
        }
        if (!frame) drawOrbitComparison();
        const solarBody = simulationSession.snapshot.bodies.find((b) => b.id === 'sun');
        const sunScreen = solarBody ? (frame?.project ?? project)(solarBody.position) : null;
        const visible = bodiesInView
          // Na visão geral, preservar a estrela quando os marcadores se sobrepõem.
          .filter(
            (b) =>
              !expand ||
              b.kind !== 'planet' ||
              b.id === navigationState.selected ||
              !system.stars.some(
                (star) => separation(star, b) * camera.focal < 12 * navigationState.distance,
              ),
          )
          .map((b) => ({
            b,
            s: frame
              ? frame.project(b.position)
              : expand && (b === system.inner.primary || b === system.inner.companion)
                ? project(expand(b.position))
                : projectSceneBody(b, now),
          }))
          .filter((x) => x.s)
          .sort((a, b) => b.s.depth - a.s.depth);
        drawBodies(visible, sunScreen, now, labels, flows, frame);
        if (system && !distant.length && sceneState.showOrbits && !sceneState.stellarPreview) {
          const center = project(system.center.position);
          if (center && center.scale * systemSpan(system) > 60)
            markBarycenter(ctx, center.x, center.y);
        }
        if (sceneState.showLabels) drawBodyLabels(labels);
        renderSurface();
        labUI.render(now);
      }
      requestAnimationFrame(render);
    }
    requestAnimationFrame(render);

    // Camera controls: pointer rotation, pinch zoom, scroll, and keyboard shortcuts.

    canvas.addEventListener('pointerdown', (e) => {
      if (navigationState.viewMode === 'galaxy') {
        canvas.setPointerCapture(e.pointerId);
        sceneState.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (sceneState.pointers.size === 1) {
          sceneState.drag = {
            x: e.clientX,
            y: e.clientY,
            startX: e.clientX,
            startY: e.clientY,
            moved: false,
            pan: e.button === 2 || e.shiftKey,
          };
          sceneState.pinched = false;
        }
        if (sceneState.pointers.size === 2) sceneState.pinched = true;
        return;
      }
      if (navigationState.cameraTransition) {
        navigationState.cameraTransition = null;
        navigationState.targetDistance = navigationState.distance;
      }
      canvas.setPointerCapture(e.pointerId);
      sceneState.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (sceneState.pointers.size === 1) {
        sceneState.drag = {
          x: e.clientX,
          y: e.clientY,
          startX: e.clientX,
          startY: e.clientY,
          moved: false,
        };
        sceneState.pinched = false;
      }
      if (sceneState.pointers.size === 2) sceneState.pinched = true;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (navigationState.viewMode === 'galaxy') {
        if (!sceneState.pointers.has(e.pointerId)) {
          canvas.style.cursor = sceneState.hits.some(
            (h) => Math.hypot(h.x - e.clientX, h.y - e.clientY) < h.r,
          )
            ? 'pointer'
            : 'grab';
          return;
        }
        const previous = [...sceneState.pointers.values()];
        sceneState.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (sceneState.pointers.size === 2) {
          const next = [...sceneState.pointers.values()];
          const before = Math.hypot(previous[0].x - previous[1].x, previous[0].y - previous[1].y);
          const after = Math.hypot(next[0].x - next[1].x, next[0].y - next[1].y);
          if (after > 0) galaxyRenderer.zoom(before / after);
          galaxyRenderer.pan(
            (next[0].x + next[1].x - previous[0].x - previous[1].x) / 2,
            (next[0].y + next[1].y - previous[0].y - previous[1].y) / 2,
            sceneState.width,
            sceneState.height,
          );
          return;
        }
        if (!sceneState.drag || sceneState.pinched) return;
        const dx = e.clientX - sceneState.drag.x;
        const dy = e.clientY - sceneState.drag.y;
        if (Math.hypot(e.clientX - sceneState.drag.startX, e.clientY - sceneState.drag.startY) > 4)
          sceneState.drag.moved = true;
        if (sceneState.drag.pan) galaxyRenderer.pan(dx, dy, sceneState.width, sceneState.height);
        else galaxyRenderer.orbit(dx, dy);
        sceneState.drag.x = e.clientX;
        sceneState.drag.y = e.clientY;
        return;
      }
      if (!sceneState.pointers.has(e.pointerId)) {
        canvas.style.cursor = sceneState.hits.some(
          (h) => Math.hypot(h.x - e.clientX, h.y - e.clientY) < h.r,
        )
          ? 'pointer'
          : 'grab';
        return;
      }
      const previous = [...sceneState.pointers.values()];
      sceneState.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (sceneState.pointers.size === 2) {
        const current = [...sceneState.pointers.values()];
        const before = Math.hypot(previous[0].x - previous[1].x, previous[0].y - previous[1].y);
        const after = Math.hypot(current[0].x - current[1].x, current[0].y - current[1].y);
        if (after > 0)
          zoom(before / after, (current[0].x + current[1].x) / 2, (current[0].y + current[1].y) / 2);
        return;
      }
      if (!sceneState.drag || sceneState.pinched) return;
      if (Math.hypot(e.clientX - sceneState.drag.startX, e.clientY - sceneState.drag.startY) > 4)
        sceneState.drag.moved = true;
      const dx = (e.clientX - sceneState.drag.x) * 0.005;
      const dy = (e.clientY - sceneState.drag.y) * 0.005;
      const view = sceneState.stellarShot?.view ?? focusedWorld();
      if (view) {
        view.yaw -= dx;
        view.pitch = Math.max(-Math.PI, Math.min(Math.PI, view.pitch + dy));
      } else {
        const { yaw, pitch, roll } = navigationState;
        Object.assign(navigationState, getPlanetRenderer().rotateView({ yaw, pitch, roll }, -dx, dy));
      }
      sceneState.drag.x = e.clientX;
      sceneState.drag.y = e.clientY;
    });
    canvas.addEventListener('pointerup', (e) => {
      if (navigationState.viewMode === 'galaxy') {
        sceneState.pointers.delete(e.pointerId);
        if (!sceneState.pinched && sceneState.drag && !sceneState.drag.moved) {
          const hit = pickGalaxyObject(sceneState.hits, e.clientX, e.clientY);
          if (hit) selectGalaxyStar(hit.id);
        }
        if (sceneState.pointers.size === 0) {
          sceneState.drag = null;
          sceneState.pinched = false;
        }
        return;
      }
      sceneState.pointers.delete(e.pointerId);
      if (!sceneState.pinched && sceneState.drag && !sceneState.drag.moved && $('lab-dialog').open) {
        const b = simulationSession.snapshot.bodies.find((b) => b.id === labUI.target);
        const screen = b && projectSceneBody(b);
        if (
          screen &&
          labUI.pickSpace(
            (e.clientX - screen.x) / (screen.lunarRadius ?? bodyVisualRadius(b, screen)),
            (screen.y - e.clientY) / (screen.lunarRadius ?? bodyVisualRadius(b, screen)),
            { yaw: navigationState.yaw, pitch: navigationState.pitch, roll: navigationState.roll },
          )
        ) {
          if (sceneState.pointers.size === 0) {
            sceneState.drag = null;
            sceneState.pinched = false;
          }
          return;
        }
      }
      if (!sceneState.pinched && sceneState.drag && !sceneState.drag.moved) {
        const hit = pickBody(sceneState.hits, e.clientX, e.clientY);
        if (hit) selectBody(hit.id);
      }
      if (sceneState.pointers.size === 0) {
        sceneState.drag = null;
        sceneState.pinched = false;
      }
    });
    canvas.addEventListener('pointercancel', (e) => {
      sceneState.pointers.delete(e.pointerId);
      sceneState.drag = null;
    });
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        zoom(Math.exp(Math.max(-100, Math.min(100, e.deltaY)) * 0.0018), e.clientX, e.clientY);
      },
      { passive: false },
    );
    const zoomSceneDependencies = { navigationState, simulationSession, galaxyRenderer, $ };
    function zoom(factor, x = NaN, y = NaN) {
      const view = sceneState.stellarShot?.view ?? focusedWorld();
      if (view && navigationState.viewMode !== 'galaxy') {
        view.zoom = Math.max(0.35, Math.min(4, view.zoom / factor));
        return;
      }
      if (
        navigationState.viewMode === 'solar' &&
        !navigationState.systemRoot &&
        !sceneState.stellarPreview
      ) {
        const snapshot = simulationSession.snapshot;
        const group = snapshot && stellarSystem(snapshot.bodies);
        if (group) {
          const hit = pickBody(sceneState.hits, x, y);
          const id = hit?.id ?? navigationState.selected;
          if (
            factor < 1 &&
            navigationState.stellarView !== id &&
            id &&
            planetaryViews(group, snapshot.bodies).has(id)
          )
            return frameStars(id);
          const host = group.stars.find((star) => star.id === navigationState.stellarView);
          if (host && navigationState.cameraTransition) return;
          if (host && factor > 1) {
            const neighborhood = planetaryViews(group, snapshot.bodies).get(host.id);
            if (neighborhood && navigationState.targetDistance * factor > neighborhood.distance * 6)
              return home();
          }
        }
      }
      zoomScene(factor, zoomSceneDependencies);
    }
    function frameStars(view) {
      const snapshot = simulationSession.snapshot;
      const system = stellarSystem(snapshot.bodies);
      if (!system) return;
      if (view === 'all') return home();
      const group = planetaryViews(system, snapshot.bodies).get(view);
      if (!group && view !== 'pair') return;
      navigationState.stellarView = view;
      navigationState.following = false;
      navigationState.selected = null;
      const direction = group && companionDirection(system, group.host);
      const angles = direction ? companionView(direction) : { yaw: 0.35, pitch: 1.1, roll: 0 };
      navigationState.roll = angles.roll;
      navigationState.targetDistance =
        group?.distance ?? (system.inner.apoapsisAu ?? system.inner.distanceAu) * 2.2;
      beginCameraTransition(
        group?.host.position ?? system.inner.center.position,
        angles.yaw,
        angles.pitch,
      );
      sceneState.orbitStamp = -Infinity;
      buildList();
      updateSystemNavigation();
      updateInspector();
    }
    $('stellar-view').onchange = () => frameStars($('stellar-view').value);
    $('explore-planets').onclick = () => frameStars(navigationState.selected);
    function home() {
      if (navigationState.viewMode === 'galaxy') {
        galaxyRenderer.overview();
        return;
      }
      if (navigationState.systemRoot) navigationSpeed(systemNavigationSpeed(simulationSession));
      $('body-search').value = '';
      if (navigationState.systemRoot) navigationState.selected = navigationState.systemRoot;
      navigationState.systemRoot = null;
      if (navigationState.stellarView !== 'all') navigationState.roll = 0;
      navigationState.stellarView = 'all';
      navigationState.following = false;
      navigationState.targetDistance = currentSystemName()
        ? Math.max(
            0.08,
            ...simulationSession.snapshot.bodies
              .filter((b) => b.kind === 'planet')
              .map((b) => Math.hypot(...b.position) * 3.6),
          )
        : 42;
      const system = simulationSession.snapshot && stellarViewSystem(simulationSession.snapshot);
      if (system)
        navigationState.targetDistance = Math.max(
          navigationState.targetDistance,
          systemSpan(system) * 3.8,
        );
      const triple = system?.tertiaryHost;
      beginCameraTransition(system?.center.position ?? sceneOrigin(), triple ? 2.65 : 0.35, 0.66);
      sceneState.orbitStamp = -Infinity;
      sceneState.trails.clear();
      sceneState.lastTrail = -Infinity;
      if (simulationSession.snapshot) {
        updateSystemNavigation();
        buildList();
        updateInspector();
      }
    }

    return { home, zoom, render };
  }

  // O catálogo e a criação do cenário usam as mesmas estimativas quando falta uma medida.
  function exoplanetProperties(planet, isGiant) {
    const massEarth = planet.mass_earth ?? planet.radius_earth ** 3;
    const radiusEarth = planet.radius_earth ?? (massEarth > 30 ? 11.209 : Math.cbrt(massEarth));
    const body = {
      name: planet.name,
      kind: 'planet',
      mass: massEarth * EARTH_MASS_IN_SOLAR_MASSES,
      radius: radiusEarth * EARTH_RADIUS_KM,
      exoplanet_class: massEarth > 30 ? 'gas' : 'rock',
    };
    // Densidade em kg/m³, relativa à densidade média da Terra.
    if (isGiant?.(body) || (body.radius >= 15000 && (5514 * massEarth) / radiusEarth ** 3 < 3000))
      body.exoplanet_class = 'gas';
    return body;
  }

  function planetSummary(star, sample, isGiant) {
    if (star.id === 'sun') return { count: 8, types: 'both' };
    if (!sample?.planets.length) return { count: 0, types: '' };
    const classes = new Set(
      sample.planets.map((planet) => exoplanetProperties(planet, isGiant).exoplanet_class),
    );
    return {
      count: sample.planets.length,
      types: classes.size > 1 ? 'both' : classes.has('gas') ? 'gas' : 'rock',
    };
  }

  const galaxyNameOrder = new Intl.Collator('pt-BR', { sensitivity: 'base' });
  const normalize = (value) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('pt-BR');
  function indexCatalog(catalog, blackHole, exoplanetSystem, isGiant = undefined) {
    return [...catalog, blackHole]
      .sort(
        (a, b) =>
          Number(b.id === 'sun') - Number(a.id === 'sun') ||
          Number(!!exoplanetSystem(b.id)) - Number(!!exoplanetSystem(a.id)) ||
          galaxyNameOrder.compare(a.name, b.name),
      )
      .map((star) => {
        const alias =
          star.id === 'sun'
            ? 'sun'
            : star.centauriComponent === 'C'
              ? 'sistema trino sistema triplo alphacentauri alfacentauri alphacentauro alfacentauro'
              : star.multiplicity === 'binary'
                ? 'sistema duplo sistema binário'
                : star.multiplicity === 'triple' && !star.centauriComponent
                  ? 'sistema trino sistema triplo'
                  : '';
        const sample = exoplanetSystem(star.id);
        return {
          star,
          spectralClass: star === blackHole ? '' : star.spectral_class || 'unknown',
          planets: planetSummary(star, sample, isGiant),
          search: normalize(
            `${star.name} ${alias} ${(star.aliases || []).join(' ')} ${star.constellation || ''} ${star.spectral_type || star.spectral_class || ''} ${sample ? sample.planets.map((p) => p.name).join(' ') : ''} ${star.explorable || star.id === 'sun' ? 'exploravel explorável sistemas planetas' : ''}`,
          ),
        };
      });
  }
  function matchesCatalogFilters(
    { star, spectralClass, planets },
    { multiplicity = '', spectrum = '', count = '', type = '' },
  ) {
    if (multiplicity && star.multiplicity !== multiplicity) return false;
    if (spectrum && spectralClass !== spectrum) return false;
    if (count) {
      if (!spectralClass) return false;
      if (count.endsWith('+')) {
        if (planets.count < Number(count.slice(0, -1))) return false;
      } else if (planets.count !== Number(count)) return false;
    }
    return !type || planets.types === 'both' || planets.types === type;
  }

  function searchCatalog(entries, value, page, filters = {}) {
    const query = normalize(value.trim());
    // Alfa Centauri tem três marcadores no mapa. No filtro de trios, C representa
    // o destino e fornece os planetas, mas a busca e a classe podem identificar A ou B.
    const centauri =
      filters.multiplicity === 'triple'
        ? entries.filter((entry) => entry.star.centauriComponent)
        : null;
    const matches = entries.filter((entry) => {
      if (centauri && entry.star.centauriComponent) {
        return (
          entry.star.centauriComponent === 'C' &&
          centauri.some(
            (component) =>
              component.search.includes(query) &&
              matchesCatalogFilters({ ...component, planets: entry.planets }, filters),
          )
        );
      }
      return entry.search.includes(query) && matchesCatalogFilters(entry, filters);
    });
    const pageSize = 80;
    const pages = Math.max(1, Math.ceil(matches.length / pageSize));
    const currentPage = Math.max(0, Math.min(page, pages - 1));

    return {
      pages,
      currentPage,
      total: matches.length,
      rows: matches.slice(currentPage * pageSize, (currentPage + 1) * pageSize),
    };
  }

  function describeStar(star, distancePc, lightYearsPerParsec, number) {
    const blackHole = star.kind === 'black_hole';
    return {
      name: star.name,
      kind: blackHole
        ? 'Buraco negro supermassivo · centro da Via Láctea'
        : star.catalog
          ? 'Estrela de catálogo · ' + (star.source_name || 'HYG') + ' / J2000'
          : 'Objeto do modelo ilustrativo',
      distance:
        number(distancePc * lightYearsPerParsec, star.catalog ? 2 : 0) +
        (star.catalog ? ' anos-luz do Sol' : ' anos-luz (modelo)'),
      spectrum: blackHole
        ? 'Não se aplica — buraco negro'
        : star.spectral_type || star.spectral_class || 'Não catalogada',
      position: star.position.map((n) => number(n, 2)).join(' · ') + ' pc',
      note: blackHole
        ? 'Massa aproximada de 4 milhões de Sóis. O horizonte não emite luz: a linha tracejada é uma guia do limite teórico; a silhueta escura aparente é maior. Disco e anel luminosos são ilustrativos e ampliados, sem simulação relativística.'
        : star.catalog
          ? star.source_note ||
            'Referência J2000, coordenadas arredondadas. O movimento galáctico é ilustrativo; esta amostra não contém massa nem velocidades individuais.'
          : 'Objeto do modelo cinemático: atravessa braços de densidade e faz pequenas oscilações orbitais. Posição e cor são ilustrativas; não é uma identificação astronômica real.',
      focus: blackHole ? '◎ Aproximar horizonte de eventos' : '◎ Enquadrar estrela',
    };
  }

  function createGalaxyPanel({
    $,
    galaxyRenderer,
    galaxyDays,
    number,
    exoplanetSystem,
    galaxyState,
    simulationSession,
    selectGalaxyStar,
  }) {
    function updateGalaxyInspector() {
      const star = galaxyRenderer.get(galaxyRenderer.selected);
      $('galaxy-inspector').hidden = !star;
      document.body.classList.toggle('galaxy-star-selected', !!star);
      document.body.classList.toggle('galaxy-black-hole-selected', star?.kind === 'black_hole');
      if (!star) return;
      const blackHole = star.kind === 'black_hole';
      $('galaxy-black-hole-details').hidden = !blackHole;
      let distancePc = star.distance_pc;
      if (!star.catalog) {
        const days = galaxyDays();
        const sun = galaxyRenderer.position(galaxyRenderer.get('sun'), days);
        distancePc = Math.hypot(...galaxyRenderer.position(star, days).map((v, k) => v - sun[k]));
      }
      const description = describeStar(star, distancePc, getGalaxyRenderer().PC_LY, number);
      $('centauri-enter').hidden = !star.centauriComponent;
      if (star.centauriComponent) {
        description.kind =
          'Alfa Centauri ' + star.centauriComponent + ' · Sistema triplo · ' + description.kind;
        description.note =
          'Rigil Kentaurus (A) e Toliman (B) formam o par interno. Próxima (C) tem dois planetas, b e d. ' +
          description.note;
      }
      $('galaxy-object-name').textContent = description.name;
      $('galaxy-object-kind').textContent = description.kind;
      $('galaxy-object-distance').textContent = description.distance;
      $('galaxy-object-spectrum').textContent = description.spectrum;
      $('galaxy-object-position').textContent = description.position;
      $('galaxy-object-note').textContent = description.note;
      $('galaxy-focus').textContent = description.focus;
      if (blackHole) {
        $('galaxy-black-hole-mass').textContent = number(star.mass_solar, 0) + ' massas solares';
        $('galaxy-horizon-radius').textContent =
          number(star.schwarzschild_radius_km, 0) + ' km · raio de Schwarzschild aproximado';
        $('galaxy-black-hole-source').href = star.source_url;
      }
      const sample = exoplanetSystem(star.id);
      if (sample?.components) {
        $('galaxy-object-kind').textContent =
          (sample.components.C ? 'Sistema trino' : 'Sistema duplo') + ' · ' + description.kind;
        $('galaxy-object-note').textContent = sample.note;
      }
      $('galaxy-choose-destination').hidden = !canChooseDestination(
        galaxyState.civilizationMap,
        star.id,
        simulationSession.snapshot?.system_id,
        sample?.components && !sample.planets.length ? null : sample,
      );
      const mission = simulationSession.snapshot?.interstellar?.missions.find(
        (m) => m.target === star.id,
      );
      $('galaxy-expedition-status').textContent = mission
        ? mission.status === 'outpost'
          ? 'Posto orbital da sua civilização'
          : 'Nave-semente em viagem · ' +
            number(
              Math.max(0, mission.arrival - simulationSession.snapshot.interstellar.days) /
                DAYS_PER_JULIAN_YEAR,
              1,
            ) +
            ' anos restantes'
        : '';
      $('galaxy-enter-system').hidden = !!star.centauriComponent || (star.id !== 'sun' && !sample);
      $('galaxy-enter-system').textContent = sample?.components
        ? 'Explorar ' + sample.name + ' ↗'
        : sample
          ? `Explorar ${sample.name} · ${sample.planets.length} planetas ↗`
          : 'Entrar no Sistema Solar ↗';
      $('galaxy-system-details').hidden = !sample;
      $('galaxy-system-source').textContent = sample?.components
        ? 'Fonte das órbitas ↗'
        : 'Fonte dos planetas ↗';
      $('galaxy-system-summary').textContent = sample?.components
        ? Object.values(sample.components)
            .map((star) => star.name)
            .join(' · ') +
          ' · Período A+B de ' +
          number(sample.inner_ab.period_years, 2) +
          ' anos.' +
          sample.planets.map((p) => ' ' + p.name + ' (' + number(p.period_days, 2) + ' d).').join('')
        : sample
          ? sample.planets.map((p) => `${p.name} (${number(p.period_days, 2)} d)`).join(' · ') +
            '. ' +
            sample.note +
            ' Raios ou massas ausentes são estimados. Cores, fases, planos orbitais e ambientes são ilustrativos.'
          : '';
      $('galaxy-system-source').href = sample?.source_url || '#';
      $('galaxy-research-links').replaceChildren();
      for (const [i, url] of (sample?.source_urls || []).entries()) {
        const link = document.createElement('a');
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener';
        link.textContent =
          ['Coordenadas · AAVSO ↗', 'Estrela · estudo de 2020 ↗', 'Não detecção · estudo de 2025 ↗'][
            i
          ] || 'Pesquisa ↗';
        const row = document.createElement('p');
        row.append(link);
        $('galaxy-research-links').append(row);
      }
    }
    const multiplicity = $('galaxy-multiplicity');
    const spectrum = $('galaxy-spectrum');
    const count = $('galaxy-planet-count');
    const type = $('galaxy-planet-type');
    const systems = getStarCatalog().planetary_systems;
    const maxPlanets = systems.reduce((max, system) => Math.max(max, system.planets.length), 8);
    for (const minimum of [true, false]) {
      const group = document.createElement('optgroup');
      group.label = minimum ? 'No mínimo' : 'Exatamente';
      for (let amount = 1; amount <= maxPlanets; amount++) {
        const option = document.createElement('option');
        option.value = String(amount) + (minimum ? '+' : '');
        option.textContent = (minimum ? 'Pelo menos ' : 'Exatamente ') + amount;
        group.append(option);
      }
      count.append(group);
    }
    let galaxyCatalogPage = 0;
    let galaxyCatalogEntries = null;
    function buildGalaxyList() {
      $('galaxy-star-list').replaceChildren();
      galaxyCatalogEntries ??= indexCatalog(
        galaxyRenderer.catalog,
        galaxyRenderer.blackHole,
        exoplanetSystem,
        getLab()?.giant,
      );
      const filters = {
        multiplicity: multiplicity.value,
        spectrum: spectrum.value,
        count: count.value,
        type: type.value,
      };
      const active = Object.values(filters).filter(Boolean).length;
      $('galaxy-filter-title').textContent = active ? `Filtros (${active})` : 'Filtros';
      const { pages, currentPage, total, rows } = searchCatalog(
        galaxyCatalogEntries,
        $('galaxy-search').value,
        galaxyCatalogPage,
        filters,
      );
      galaxyCatalogPage = currentPage;
      for (const { star, planets } of rows) {
        const button = document.createElement('button');
        button.className = 'body-row' + (star.id === galaxyRenderer.selected ? ' active' : '');
        button.setAttribute('aria-label', 'Localizar ' + star.name);
        const dot = document.createElement('span');
        dot.className = 'body-dot';
        dot.style.background = star.color;
        const name = document.createElement('span');
        name.className = 'name';
        const triple = star.centauriComponent === 'C';
        const grouped = filters.multiplicity === 'triple';
        const displayName = triple
          ? 'Alfa Centauri'
          : grouped
            ? (exoplanetSystem(star.id)?.name ?? star.name)
            : star.name;
        name.textContent = displayName;
        if (star.centauriComponent && !grouped) {
          const component = document.createElement('small');
          component.className = 'system-badge';
          component.textContent = triple
            ? 'Sistema triplo · Próxima (C)'
            : 'Alfa Centauri ' + star.centauriComponent + ' · Triplo';
          name.append(component);
        }
        if (star.multiplicity && !star.centauriComponent && !planets.count) {
          const badge = document.createElement('small');
          badge.className = 'system-badge';
          badge.textContent =
            star.multiplicity === 'binary'
              ? 'Sistema duplo · Explorável'
              : 'Sistema trino · Explorável';
          name.append(badge);
          button.setAttribute('aria-label', 'Localizar ' + star.name + ', ' + badge.textContent);
        }
        if (planets.count) {
          const badge = document.createElement('small');
          badge.className = 'system-badge';
          badge.textContent =
            (star.multiplicity === 'binary'
              ? 'Duplo · '
              : star.multiplicity === 'triple' && (grouped || !star.centauriComponent)
                ? 'Trino · '
                : '◉ Explorável · ') +
            planets.count +
            (planets.count === 1 ? ' planeta' : ' planetas');
          name.append(badge);
          button.setAttribute(
            'aria-label',
            'Localizar ' +
              (grouped
                ? displayName + ', sistema trino'
                : triple
                  ? 'Alfa Centauri, sistema triplo, Próxima'
                  : star.name) +
              ', sistema explorável',
          );
        }
        const distance = document.createElement('span');
        distance.className = 'mass';
        distance.textContent =
          star.kind === 'black_hole'
            ? 'Centro galáctico'
            : number(star.distance_pc * getGalaxyRenderer().PC_LY, 1) + ' a.l.';
        button.append(dot, name, distance);
        button.onclick = () => selectGalaxyStar(star.id, true);
        $('galaxy-star-list').append(button);
      }
      $('galaxy-catalog-count').textContent =
        galaxyRenderer.catalog.length +
        ' estrelas · ' +
        (systems.length +
          (getStarCatalog().multiple_systems?.filter((system) => !system.planet_host).length ?? 0)) +
        ' sistemas extrasolares · ' +
        systems.reduce((n, s) => n + s.planets.length, 0) +
        ' planetas extrasolares · ' +
        total +
        ' resultados · página ' +
        (galaxyCatalogPage + 1) +
        '/' +
        pages;
      if (!total) {
        const empty = document.createElement('p');
        empty.textContent = 'Nenhum resultado. Altere a busca ou limpe os filtros.';
        $('galaxy-star-list').append(empty);
      }
      if (pages > 1) {
        const navigation = document.createElement('div');
        navigation.className = 'catalog-pagination';
        for (const [label, delta] of /** @type {Array<[string,number]>} */ ([
          ['← Anterior', -1],
          ['Próxima →', 1],
        ])) {
          const button = document.createElement('button');
          button.textContent = label;
          button.disabled = galaxyCatalogPage + delta < 0 || galaxyCatalogPage + delta >= pages;
          button.onclick = () => {
            galaxyCatalogPage += delta;
            buildGalaxyList();
            $('galaxy-star-list').scrollTop = 0;
          };
          navigation.append(button);
        }
        $('galaxy-star-list').append(navigation);
      }
    }
    function refreshResults() {
      galaxyCatalogPage = 0;
      buildGalaxyList();
      $('galaxy-star-list').scrollTop = 0;
    }
    $('galaxy-search').oninput = refreshResults;
    for (const control of [multiplicity, spectrum, count, type]) control.onchange = refreshResults;
    $('galaxy-clear').onclick = () => {
      for (const control of [$('galaxy-search'), multiplicity, spectrum, count, type])
        control.value = '';
      refreshResults();
    };
    return { buildGalaxyList, updateGalaxyInspector };
  }

  function createGalaxyController({
    simulationSession,
    navigationState,
    sceneState,
    galaxyState,
    $,
    canvas,
    planetRenderer,
    galaxyRenderer,
    visitedSystems,
    galaxyDays,
    exoplanetSystem,
    currentSystemName,
    galaxyViewOptions,
    AU,
    number,
    simulationCalendar,
    labUI,
    updateAdaptiveTime,
    toast,
    api,
    buildList,
    systemDistance,
    navigationSpeed,
    beginCameraTransition,
    enterSystem,
    updateInspector,
    startOrbitComparison,
    zoom,
    home,
  }) {
    const { buildGalaxyList, updateGalaxyInspector } = createGalaxyPanel({
      $,
      galaxyRenderer,
      galaxyDays,
      number,
      exoplanetSystem,
      galaxyState,
      simulationSession,
      selectGalaxyStar,
    });
    function enterGalaxy() {
      if (!simulationSession.snapshot) return;
      galaxyRenderer.overview(true);
      navigationState.viewMode = 'galaxy';
      sceneState.pointers.clear();
      sceneState.drag = null;
      sceneState.pinched = false;
      sceneState.hits = [];
      document.body.classList.toggle('galaxy-mode', true);
      $('galaxy-view').hidden = false;
      $('open-galaxy').hidden = true;
      $('help').hidden = true;
      const brand = /** @type {HTMLElement} */ (document.querySelector('.brand'));
      if (brand) brand.inert = true;
      $('galaxy-return-civilization').hidden = !galaxyState.civilizationMap;
      $('universe').setAttribute(
        'aria-label',
        'Galáxia 3D. Arraste para girar, use a roda para aproximar e selecione uma estrela.',
      );
      $('galaxy-sun-action').textContent =
        !simulationSession.snapshot.system_id &&
        !simulationSession.snapshot.bodies.some((b) => b.id === 'sun')
          ? 'Abrir cenário sem Sol ↗'
          : 'Entrar no Sistema Solar ↗';
      $('galaxy-catalog-box').open = sceneState.width >= 760;
      buildGalaxyList();
      updateGalaxyInspector();
      updateGalaxyTime();
      $('galaxy-neighborhood').focus?.();
    }
    function leaveGalaxy(resumeCivilization = false) {
      if (navigationState.viewMode !== 'galaxy') return;
      if (planetRenderer.graphicsDeferred) planetRenderer.initializeGL();
      if (galaxyState.civilizationMap && !resumeCivilization) labUI.navigation(null, false, true);
      galaxyState.civilizationMap = null;
      navigationState.viewMode = 'solar';
      document.body.classList.toggle('galaxy-mode', false);
      $('galaxy-view').hidden = true;
      $('open-galaxy').hidden = true;
      $('help').hidden = false;
      const brand = /** @type {HTMLElement} */ (document.querySelector('.brand'));
      if (brand) brand.inert = false;
      if (!resumeCivilization) {
        if (!simulationSession.snapshot.stellar_experiment)
          navigationSpeed(systemNavigationSpeed(simulationSession));
        navigationState.selected = null;
        navigationState.systemRoot = null;
        navigationState.following = false;
        navigationState.lastCameraFrame = 0;
        home();
      }
      $('universe').setAttribute(
        'aria-label',
        (currentSystemName() || 'Sistema Solar') +
          ' tridimensional interativo. Arraste para girar e use a roda para aproximar.',
      );
      $('back-solar').focus?.();
    }
    async function openPlanetarySystem(id) {
      if (galaxyState.switchingSystem || galaxyState.galaxyBusy || !simulationSession.snapshot)
        return;
      if (id !== 'sun' && !exoplanetSystem(id)) return;
      galaxyState.switchingSystem = true;
      try {
        if (planetRenderer.graphicsDeferred || planetRenderer.graphicsPreparation) {
          await window.preparePlanetTextures?.();
          const stages = {
            overview: 'Preparando a visão geral…',
            exploration: 'Preparando as superfícies dos planetas…',
            impact: 'Preparando os efeitos de colisão…',
            recovering: 'Restabelecendo a conexão com a placa de vídeo…',
          };
          const progress = $('loading-progress');
          await planetRenderer.prepareSystem(galaxyRenderer.get(id), (stage) => {
            $('loading-label').textContent = stages[stage];
            progress.value = stage === 'recovering' ? 0 : Object.keys(stages).indexOf(stage) + 1;
          });
          progress.value = progress.max;
        }
        const before = await api('state');
        const current = before.system_id || 'sun';
        if (id !== current) {
          visitedSystems.set(current, before);
          const next = JSON.parse(
            JSON.stringify(
              visitedSystems.get(id) ||
                (id === 'sun'
                  ? getInitial()
                  : createDestination(getExoplanets(), id, before.epoch, galaxyRenderer.catalog)),
            ),
          );
          next.interstellar = before.interstellar;
          await api('load', next, { playback: { paused: before.paused, speed: before.speed } });
          galaxyState.galaxyTimeOffset += before.time - simulationSession.snapshot.time;
        }
        leaveGalaxy();
        sceneState.trails.clear();
        sceneState.orbitStamp = -Infinity;
        const sample = exoplanetSystem(id);
        if (isCentauri(simulationSession.snapshot)) {
          toast(
            sceneState.realScale
              ? 'Alfa Centauri · Desative a escala real para distinguir o par na visão geral.'
              : 'Alfa Centauri · Par A+B ampliado. Aproxime sobre Próxima para ver os planetas.',
          );
        } else if (sample?.components) {
          toast(sample.name + ' · ' + sample.note);
        } else if (sample) {
          navigationState.targetDistance =
            Math.max(
              0.08,
              ...simulationSession.snapshot.bodies
                .filter((b) => b.kind === 'planet')
                .map((b) => Math.hypot(...b.position)),
            ) * 3.6;
          navigationState.distance = navigationState.targetDistance;
          toast(sample.name + ' · planetas reais; superfícies e ambientes ilustrativos.');
        }
      } catch (error) {
        toast(error.message);
      } finally {
        galaxyState.switchingSystem = false;
        if ($('galaxy-loading').open) $('galaxy-loading').close();
      }
    }
    function selectGalaxyStar(id, focus = false) {
      if (!galaxyRenderer.get(id)) return;
      if (id !== galaxyRenderer.selected) $('galaxy-inspector').scrollTop = 0;
      galaxyRenderer.selected = id;
      if (focus) galaxyRenderer.focus(id);
      buildGalaxyList();
      updateGalaxyInspector();
    }
    $('galaxy-labels').onchange = (e) => (galaxyViewOptions.labels = e.target.checked);
    $('galaxy-orbits').onchange = (e) => (galaxyViewOptions.orbits = e.target.checked);
    $('galaxy-overview').onclick = () => galaxyRenderer.overview();
    $('galaxy-neighborhood').onclick = () => {
      galaxyRenderer.neighborhood();
      updateGalaxyInspector();
    };
    $('galaxy-center').onclick = () => selectGalaxyStar('sagittarius-a-star', true);
    $('galaxy-horizon-guide').onchange = (e) => (galaxyRenderer.horizonGuide = e.target.checked);
    $('galaxy-top').onclick = () => galaxyRenderer.top();
    $('galaxy-zoom-in').onclick = () => galaxyRenderer.zoom(0.7);
    $('galaxy-zoom-out').onclick = () => galaxyRenderer.zoom(1.4);
    $('galaxy-focus').onclick = () => {
      if (galaxyRenderer.selected) galaxyRenderer.focus(galaxyRenderer.selected);
    };
    $('galaxy-close-inspector').onclick = () => {
      galaxyRenderer.releaseFocus();
      galaxyRenderer.selected = null;
      updateGalaxyInspector();
    };
    $('centauri-enter').onclick = () =>
      openPlanetarySystem(getStarCatalog().alpha_centauri.components.C.id);
    $('galaxy-enter-system').onclick = () => openPlanetarySystem(galaxyRenderer.selected);

    canvas.addEventListener('contextmenu', (e) => {
      if (navigationState.viewMode === 'galaxy') e.preventDefault();
    });
    function updateGalaxyTime() {
      if (!simulationSession.snapshot) return;
      if (navigationState.viewMode === 'galaxy') updateGalaxyInspector();
      const date = simulationCalendar(simulationSession.snapshot.time);
      $('galaxy-date').textContent = date.date;
      $('galaxy-date').dateTime = date.iso;
      $('galaxy-clock').textContent = date.clock;
      $('galaxy-elapsed').textContent =
        number(simulationSession.snapshot.time / DAYS_PER_JULIAN_YEAR, 2) +
        ' anos decorridos · ' +
        number(simulationSession.snapshot.speed, 1) +
        ' dias/s';
      $('galaxy-pause').textContent = simulationSession.snapshot.paused ? '▶ Retomar' : 'Ⅱ Pausar';
      $('galaxy-pause').disabled = galaxyState.galaxyBusy;
      $('galaxy-speed').disabled = galaxyState.galaxyBusy;
      $('galaxy-years').disabled = galaxyState.galaxyBusy;
      $('galaxy-step').disabled = galaxyState.galaxyBusy;
      $('galaxy-sun').disabled = galaxyState.galaxyBusy;
      if (document.activeElement !== $('galaxy-speed'))
        $('galaxy-speed').value = speedPercent(simulationSession.snapshot.speed);
    }
    $('galaxy-pause').onclick = () => {
      if (simulationSession.snapshot && !galaxyState.galaxyBusy)
        return api('control', { paused: !simulationSession.snapshot.paused }).catch((e) =>
          toast(e.message),
        );
    };
    $('galaxy-speed').oninput = (e) => {
      if (!galaxyState.galaxyBusy)
        return api('control', { speed: speedFromPercent(Number(e.target.value)) }).catch((e) =>
          toast(e.message),
        );
    };
    $('galaxy-step').onclick = async () => {
      if (galaxyState.galaxyBusy) return;
      galaxyState.galaxyBusy = true;
      updateGalaxyTime();
      $('galaxy-step').textContent = 'Avançando todo o sistema…';
      try {
        const years = Number($('galaxy-years').value);
        await api('time-jump', { years });
        toast(
          'Galáxia e sistema ativo atualizados: ' +
            number(years, 0) +
            ' anos no calendário compartilhado.',
        );
      } catch (error) {
        toast(error.message);
      } finally {
        galaxyState.galaxyBusy = false;
        $('galaxy-step').textContent = 'Avançar tempo';
        updateGalaxyTime();
      }
    };
    $('open-galaxy').onclick = enterGalaxy;
    $('galaxy-sun').onclick = () => openPlanetarySystem('sun');
    $('collision-evolve').onclick = async () => {
      try {
        const before = simulationSession.snapshot.time;
        await api('lab-step', { days: 30 }, { replayDisk: true });
        const packets = simulationSession.snapshot.bodies.filter((b) => b.debris);
        const moons = simulationSession.snapshot.bodies.filter((b) =>
          b.name.startsWith('Lua de impacto'),
        );
        $('collision-feedback').textContent =
          `${number(simulationSession.snapshot.time - before, 2)} dias avançados · ${packets.length} pacotes de detritos · ${moons.length} luas formadas. O passo avança todo o sistema; encontros próximos podem limitar o tempo alcançado.`;
      } catch (error) {
        $('collision-feedback').textContent = error.message;
      }
    };
    $('body-search').oninput = buildList;
    $('fit-moons').onclick = () => {
      const root = simulationSession.snapshot?.bodies.find(
        (b) => b.id === navigationState.systemRoot,
      );
      if (root) {
        navigationState.targetDistance = systemDistance(root, true);
        navigationState.following = false;
        updateInspector();
      }
    };
    $('back-solar').onclick = () => (navigationState.systemRoot ? home() : enterGalaxy());
    $('open-system').onclick = () =>
      navigationState.selected && enterSystem(navigationState.selected);
    $('home').onclick = home;
    $('top').onclick = () => {
      navigationState.cameraTransition = null;
      navigationState.pitch = 1.56;
      navigationState.roll = 0;
    };
    $('zoom-in').onclick = () => zoom(0.7);
    $('zoom-out').onclick = () => zoom(1.4);
    $('orbits').onchange = (e) => (sceneState.showOrbits = e.target.checked);
    $('labels').onchange = (e) => (sceneState.showLabels = e.target.checked);
    $('real-scale').onchange = (e) => {
      sceneState.realScale = e.target.checked;
      if (sceneState.realScale) toast('Escala real: aproxime para enxergar os planetas.');
    };
    $('close-inspector').onclick = () => {
      navigationState.selected = null;
      navigationState.following = false;
      buildList();
      updateInspector();
    };
    $('explore-close').onclick = () => {
      const body = simulationSession.snapshot?.bodies.find((b) => b.id === navigationState.selected);
      if (
        navigationState.viewMode !== 'solar' ||
        !body ||
        (body.id !== 'sun' && !body.binary_companion && !['planet', 'moon'].includes(body.kind))
      )
        return;
      // Re-arm proximity controls after a manual dismissal; they open on arrival.
      labUI.navigation(null, false, true);
      navigationState.following = true;
      navigationState.targetDistance =
        body.id === 'sun' || body.binary_companion
          ? stellarDistance(body)
          : Math.max(0.000002, (body.radius / AU) * 4);
      beginCameraTransition(body.position, navigationState.yaw, navigationState.pitch);
      updateInspector();
    };
    $('stellar-simple').onclick = () => {
      if (!simulationSession.snapshot?.bodies.some((b) => b.id === 'sun')) return;
      // A prévia 2D pula a preparação de WebGL. Carregar só os mapas locais
      // em segundo plano e preservar a superfície simples se faltarem arquivos.
      if (!planetRenderer.earthPixels)
        window
          .preparePlanetTextures?.({ background: true })
          .then(() => planetRenderer.loadEarthPixels())
          .catch(() => toast('Mapa terrestre indisponível. Usando superfície simplificada.'));
      leaveGalaxy();
      navigationState.systemRoot = null;
      navigationState.selected = 'sun';
      $('explore-close').onclick();
    };
    $('follow').onclick = () => {
      navigationState.cameraTransition = null;
      navigationState.following = !navigationState.following;
      if (navigationState.following) {
        const b = simulationSession.snapshot.bodies.find((b) => b.id === navigationState.selected);
        navigationState.targetDistance = navigationState.systemRoot
          ? systemDistance(
              simulationSession.snapshot.bodies.find((x) => x.id === navigationState.systemRoot),
            )
          : b.kind === 'star'
            ? 7
            : Math.max(0.04, (b.radius / AU) * 120);
      }
      updateInspector();
    };
    $('pause').onclick = () =>
      simulationSession.snapshot &&
      api('control', { paused: !simulationSession.snapshot.paused }).catch((e) => toast(e.message));
    $('adaptive-time').onchange = (e) => {
      simulationSession.adaptiveTime = e.target.checked;
      simulationSession.effectivePlaybackSpeed = null;
      if (!simulationSession.adaptiveTime) planetRenderer.stopLunarPlayback();
      updateAdaptiveTime();
    };

    $('speed').oninput = (e) => {
      if (simulationSession.adaptiveTime) return;
      const speed = speedFromPercent(Number(e.target.value));
      $('speed-value').textContent = `${number(speed, 1)} dias / s`;
      clearTimeout(simulationSession.speedTimer);
      simulationSession.speedTimer = setTimeout(
        () => api('control', { speed }).catch((e) => toast(e.message)),
        100,
      );
    };
    $('reset').onclick = async () => {
      if (!confirm('Reiniciar o Sistema Solar? Salve antes se quiser manter suas alterações.'))
        return;
      try {
        await api('reset');
        galaxyState.galaxyTimeOffset = 0;
        visitedSystems.clear();
        home();
        toast('Sistema Solar reiniciado.');
      } catch (e) {
        toast(e.message);
      }
    };
    $('remove').onclick = async () => {
      if (
        !navigationState.selected ||
        !confirm(
          navigationState.selected === 'sun'
            ? 'Remover a estrela central? Os planetas manterão suas posições e velocidades, sob a gravidade dos corpos restantes.'
            : simulationSession.snapshot.bodies.some((b) => b.parent === navigationState.selected)
              ? 'Remover este planeta e suas luas do cenário?'
              : 'Remover este corpo do cenário?',
        )
      )
        return;
      const id = navigationState.selected;
      try {
        const before = await api('state');
        const removed = before.bodies.find((b) => b.id === id);
        const after = await api('remove', { id });
        home();
        if (removed && ['planet', 'star'].includes(removed.kind) && removed.mass > 0)
          startOrbitComparison(before, after, removed);
        toast(
          'Corpo removido. A gravidade foi recalculada; as posições mudam conforme o tempo avança.',
        );
      } catch (e) {
        toast(e.message);
      }
    };
    $('save').onclick = async () => {
      try {
        const snapshot = { ...(await api('state')) };
        snapshot.exploration = {
          version: 1,
          galaxy_days: galaxyDays(),
          systems: [...visitedSystems]
            .filter(([id]) => id !== (snapshot.system_id || 'sun'))
            .map(([id, scenario]) => ({ id, scenario })),
        };
        const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `galaxy-simulator-dia-${Math.floor(snapshot.time)}.json`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast('Cenário exportado em JSON.');
      } catch (e) {
        toast(e.message);
      }
    };
    $('load').onclick = () => $('file').click();
    $('file').onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        if (file.size > 10000000) throw new Error('O arquivo deve ter até 10 MB.');
        const data = JSON.parse(await file.text());
        const restored = new Map();
        if (data.exploration) {
          if (
            data.exploration.version !== 1 ||
            !Array.isArray(data.exploration.systems) ||
            data.exploration.systems.length >
              getStarCatalog().planetary_systems.length +
                (getStarCatalog().multiple_systems?.filter((system) => !system.planet_host).length ??
                  0) +
                1
          )
            throw new Error('Arquivo de exploração inválido.');
          for (const entry of data.exploration.systems) {
            if (
              (entry.id !== 'sun' && !exoplanetSystem(entry.id)) ||
              restored.has(entry.id) ||
              (entry.scenario.system_id || 'sun') !== entry.id
            )
              throw new Error('Sistema salvo inválido.');
            const validator = createLocalSimulation();
            restored.set(entry.id, validator.request('load', entry.scenario));
          }
        }
        const savedGalaxyDays = data.exploration?.galaxy_days;
        if (
          savedGalaxyDays != null &&
          (!Number.isFinite(savedGalaxyDays) ||
            savedGalaxyDays < 0 ||
            savedGalaxyDays > MAX_SCENARIO_DAYS)
        )
          throw new Error('Tempo galáctico inválido.');
        await api('load', data);
        galaxyState.galaxyTimeOffset =
          savedGalaxyDays == null ? 0 : savedGalaxyDays - simulationSession.snapshot.time;
        visitedSystems.clear();
        for (const [id, scenario] of restored) visitedSystems.set(id, scenario);
        const snapshot = simulationSession.snapshot;
        if (snapshot.stellar_experiment && snapshot.bodies.some((body) => body.id === 'sun')) {
          // Abrir diretamente no centro evita que a navegação de uma lua
          // substitua a velocidade gravada no experimento.
          if (navigationState.viewMode === 'galaxy')
            await openPlanetarySystem(snapshot.system_id || 'sun');
          navigationState.systemRoot = null;
          navigationState.selected = 'sun';
        }
        home();
        toast(
          simulationSession.snapshot.paused
            ? 'Cenário carregado e pausado.'
            : 'Cenário carregado em execução.',
        );
      } catch (err) {
        toast(err instanceof SyntaxError ? 'Arquivo JSON inválido.' : err.message);
      } finally {
        e.target.value = '';
      }
    };

    return { enterGalaxy, updateGalaxyTime, selectGalaxyStar, leaveGalaxy, openPlanetarySystem };
  }

  function createCivilizationController({
    simulationSession,
    galaxyState,
    navigationState,
    $,
    galaxyRenderer,
    exoplanetSystem,
    AU,
    number,
    labUI,
    toast,
    api,
    beginCameraTransition,
    selectBody,
    updateInspector,
    enterGalaxy,
    leaveGalaxy,
    openPlanetarySystem,
    selectGalaxyStar,
    choosePreset,
  }) {
    function interstellarName(id) {
      return id === 'sun' ? 'Sistema Solar' : exoplanetSystem(id)?.name || id;
    }
    const civilizationStages = ['planetary', 'stellar', 'galactic'];
    let recommendedCivilizationStage = '';
    let expeditionSystem = '';
    let missionListSignature = '';
    let sectorMapSignature = '';
    function updateCivilization(resetStage = false) {
      if (!simulationSession.snapshot || !labUI.civilizationOpen || galaxyState.civilizationMap)
        return;
      const network = simulationSession.snapshot.interstellar;
      const interstellar = getInterstellar();
      const metrics = interstellar.metrics(simulationSession.snapshot);
      $('civilization-summary').textContent =
        'K global: ' +
        (metrics.kardashev === null ? '—' : number(metrics.kardashev, 3)) +
        ' · ' +
        metrics.power_w.toExponential(3) +
        ' W · ' +
        metrics.outposts +
        (metrics.outposts === 1 ? ' posto' : ' postos');
      const origin = simulationSession.snapshot.system_id || 'sun';
      if (expeditionSystem !== origin) {
        expeditionSystem = origin;
        const select = $('expedition-target');
        const destinations = [
          'sun',
          ...getStarCatalog().planetary_systems.map((s) => s.star_id),
        ].filter((id) => id !== origin);
        select.replaceChildren();
        for (const id of destinations) {
          const option = document.createElement('option');
          option.value = id;
          option.textContent = interstellarName(id);
          select.append(option);
        }
        select.value =
          destinations.find(
            (id) =>
              !network.missions.some((m) => m.target === id) &&
              !network.systems.some((s) => s.id === id && s.population >= 1),
          ) || destinations[0];
        $('civilization-feedback').textContent = '';
      }
      const quote = interstellar.quote(simulationSession.snapshot, $('expedition-target').value);
      const source = simulationSession.snapshot.bodies.find((b) => b.id === quote.source);
      $('civilization-origin').textContent =
        'Origem: ' +
        interstellarName(origin) +
        (source ? ' · ' + source.name : quote.source === 'outpost' ? ' · posto orbital' : '');
      $('expedition-quote').textContent =
        quote.distance_ly > 0
          ? number(quote.distance_ly, 2) +
            ' anos-luz · ' +
            number(quote.years, 1) +
            ' anos a 0,1 c · ' +
            number(quote.cost, 0) +
            ' pontos industriais'
          : 'Selecione um destino explorável.';
      $('expedition-reason').textContent = quote.reason || 'Pronta para lançar.';
      $('expedition-launch').disabled = !!quote.reason || interstellarBusy;
      const routes = network.missions.map(
        (m) =>
          interstellarName(m.origin) +
          ' → ' +
          interstellarName(m.target) +
          ' · ' +
          (m.status === 'outpost'
            ? 'Posto orbital estabelecido'
            : number(Math.max(0, m.arrival - network.days) / DAYS_PER_JULIAN_YEAR, 1) +
              ' anos até a chegada'),
      );
      const missionKey = routes.join('|');
      if (missionListSignature !== missionKey) {
        missionListSignature = missionKey;
        $('expedition-list').replaceChildren(
          ...routes.map((text) => {
            const row = document.createElement('p');
            row.className = 'expedition-row';
            row.textContent = text;
            return row;
          }),
        );
      }
      updateOutpost();
      const dysons = updateStrategy(metrics);
      const world = simulationSession.snapshot.bodies.find(
        (b) => b.id === labUI.target && b.environment?.civilization,
      );
      const projects = world?.environment.civilization.space?.projects || {};
      const count = (ids) => ids.filter((id) => projects[id] === 1).length;
      const planetary = count(['satellites', 'orbital']);
      const stellar = count(['collectors', 'dyson']);
      const k = world ? getLab().gameMetrics(world, simulationSession.snapshot).kardashev : null;
      $('planetary-stage-status').textContent = world
        ? planetary + '/2 obras' + (k >= 1 ? ' · K ≥ 1' : '')
        : 'Obras locais indisponíveis';
      $('stellar-stage-status').textContent = quote.source
        ? 'Origem apta a lançar'
        : stellar + '/2 obras' + (k >= 2 ? ' · K ≥ 2' : '');
      $('galactic-stage-status').textContent =
        metrics.kardashev >= 3
          ? 'Tipo III alcançado'
          : dysons >= 3
            ? metrics.sectors + '/12 setores integrados'
            : dysons + '/3 postos com Dyson';
      const next =
        metrics.outposts > dysons || dysons >= 3 || network.sectors?.length
          ? 'galactic'
          : quote.source || network.missions.length || planetary === 2
            ? 'stellar'
            : 'planetary';
      if (resetStage || next !== recommendedCivilizationStage) {
        recommendedCivilizationStage = next;
        for (const stage of civilizationStages)
          $('civilization-stage-' + stage).open = stage === next;
      }
    }
    function updateStrategy(m) {
      const M = getInterstellar();
      const net = simulationSession.snapshot.interstellar;
      const dysons = net.missions.filter(
        (x) => x.status === 'outpost' && x.base.projects.dyson === 1 && x.luminosity_solar > 0,
      ).length;
      $('strategy-objective').textContent =
        m.kardashev >= 3
          ? 'Tipo III alcançado · civilização galáctica'
          : dysons < 3
            ? 'Objetivo: desenvolver ' + dysons + '/3 postos com Dyson'
            : 'Objetivo: integrar setores até Kardashev III';
      $('strategy-next').hidden = dysons >= 3 || m.outposts > 0;
      $('strategy-next').textContent = net.missions.length
        ? 'Aguarde a chegada das naves para desenvolver os postos.'
        : 'Lance expedições no Tipo II para estabelecer os primeiros postos.';
      $('strategy-progress').value = Math.min(1, m.power_w / 1e36);
      $('strategy-energy').textContent =
        number(Math.min(100, m.power_w / 1e34), 2) +
        '% de 10³⁶ W · ' +
        number(m.sectorStars, 0) +
        ' estrelas integradas · ' +
        m.sectors +
        '/12 setores completos';
      $('strategy-start').hidden =
        net.campaign ||
        net.missions.length > 0 ||
        (!!simulationSession.snapshot.system_id && simulationSession.snapshot.system_id !== 'sun');
      $('strategy-start-hint').hidden = $('strategy-start').hidden;
      $('strategy-start').disabled = interstellarBusy;
      const sectors = M.sectorStatus(simulationSession.snapshot);
      const signature = JSON.stringify([
        interstellarBusy,
        sectors.map((q) => [q.reason, q.origin, Math.floor(q.progress * 100)]),
      ]);
      if (signature === sectorMapSignature) return dysons;
      sectorMapSignature = signature;
      $('sector-map').replaceChildren();
      for (const q of sectors) {
        const button = document.createElement('button');
        button.className =
          'sector-card ' + (q.owned ? (q.progress === 1 ? 'integrated' : 'expanding') : '');
        button.textContent =
          q.name +
          ' · ' +
          (q.owned ? number(q.progress * 100, 1) + '%' : number(q.years / 1000, 0) + ' mil anos') +
          (!q.reason ? ' · Conquistar' : '');
        button.title = q.reason || 'Conquistar por 1.500.000 pontos industriais';
        button.disabled = interstellarBusy;
        button.onclick = () => {
          $('sector-detail').textContent =
            q.name +
            ' · ' +
            (q.reason || 'Expansão disponível') +
            ' · ' +
            (q.origin
              ? 'Estaleiro: ' + interstellarName(q.origin)
              : '1 bilhão de estrelas · coleta de 50,1% da potência solar média') +
            '.';
          if (!q.reason) strategyAction('sector-conquer', { target: q.id });
        };
        $('sector-map').append(button);
      }
      return dysons;
    }
    async function strategyAction(path, data = {}) {
      if (interstellarBusy) return;
      interstellarBusy = true;
      updateCivilization();
      try {
        await api(path, data);
        $('civilization-feedback').textContent =
          path === 'campaign-start'
            ? 'Era interestelar iniciada. Escolha seu primeiro destino e lance a nave-semente.'
            : 'Frota de expansão enviada. Avance o tempo para integrar o setor e gerar energia.';
      } catch (error) {
        $('civilization-feedback').textContent = error.message;
      } finally {
        interstellarBusy = false;
        updateCivilization();
      }
    }
    $('strategy-start').onclick = () => strategyAction('campaign-start');
    function openCivilizationMap(mode) {
      galaxyState.civilizationMap = mode;
      enterGalaxy();
      if (mode === 'destination') selectGalaxyStar($('expedition-target').value, true);
    }
    function returnToCivilization(destination) {
      const button = $(
        galaxyState.civilizationMap === 'destination' ? 'expedition-map-view' : 'strategy-map-view',
      );
      if (destination) $('expedition-target').value = destination;
      leaveGalaxy(true);
      updateCivilization();
      button.focus();
    }
    $('expedition-map-view').onclick = () => openCivilizationMap('destination');
    $('strategy-map-view').onclick = () => openCivilizationMap('territories');
    $('galaxy-return-civilization').onclick = () => returnToCivilization();
    $('galaxy-choose-destination').onclick = () => returnToCivilization(galaxyRenderer.selected);
    let interstellarBusy = false;
    let outpostOptionsKey = '';
    function updateOutpost() {
      const M = getInterstellar();
      const posts =
        simulationSession.snapshot.interstellar?.missions.filter((m) => m.status === 'outpost') || [];
      $('outpost-manager').hidden = !posts.length;
      const key = posts.map((m) => m.target).join('|');
      if (key !== outpostOptionsKey) {
        const previous = $('outpost-target').value;
        outpostOptionsKey = key;
        $('outpost-target').replaceChildren();
        for (const m of posts) {
          const option = document.createElement('option');
          option.value = m.target;
          option.textContent = interstellarName(m.target);
          $('outpost-target').append(option);
        }
        $('outpost-target').value = posts.some((m) => m.target === previous)
          ? previous
          : posts[0]?.target || '';
      }
      const target = $('outpost-target').value;
      const m = M.baseFor(simulationSession.snapshot, target);
      if (!m) return;
      $('outpost-summary').textContent =
        number(m.base.industry, 0) +
        ' pontos industriais · ' +
        (m.luminosity_solar > 0 ? (m.base.projects.industry === 1 ? '1.000' : '100') : '0') +
        '/ano · ' +
        M.basePower(simulationSession.snapshot, m).toExponential(3) +
        ' W';
      for (const p of M.projectStatus(simulationSession.snapshot, target)) {
        $('outpost-' + p.id + '-status').textContent =
          p.name +
          ' · ' +
          number(p.progress * 100, 1) +
          '% · ' +
          number(p.cost, 0) +
          ' pontos · ' +
          number(p.years, 0) +
          ' anos de obra';
        $('outpost-' + p.id + '-progress').value = p.progress;
        const button = $('outpost-' + p.id + '-build');
        button.disabled = !!p.reason || interstellarBusy;
        button.textContent =
          p.reason ||
          (Object.hasOwn(m.base.projects, p.id) ? 'Retomar ' + p.name : 'Construir ' + p.name);
      }
      $('outpost-pause').disabled = !m.base.active || interstellarBusy;
      $('outpost-view').disabled = interstellarBusy;
    }
    $('outpost-target').onchange = updateOutpost;
    async function buildOutpost(project) {
      if (interstellarBusy) return;
      interstellarBusy = true;
      updateCivilization();
      try {
        await api('interstellar-build', { target: $('outpost-target').value, project });
        $('civilization-feedback').textContent =
          project === 'pause'
            ? 'Obra pausada. A indústria continua acumulando.'
            : 'Obra iniciada. Avance o tempo para acompanhar.';
      } catch (error) {
        $('civilization-feedback').textContent = error.message;
      } finally {
        interstellarBusy = false;
        updateCivilization();
      }
    }
    for (const id of ['industry', 'collectors', 'dyson'])
      $('outpost-' + id + '-build').onclick = () => buildOutpost(id);
    $('outpost-pause').onclick = () => buildOutpost('pause');
    $('outpost-view').onclick = async () => {
      const target = $('outpost-target').value;
      if (!getInterstellar().baseFor(simulationSession.snapshot, target)) return;
      $('lab-dialog').close();
      await openPlanetarySystem(target);
      if ((simulationSession.snapshot.system_id || 'sun') !== target) return;
      const star = simulationSession.snapshot.bodies.find((b) => b.id === 'sun' && b.kind === 'star');
      if (!star) {
        toast('A estrela foi removida deste cenário.');
        return;
      }
      selectBody(star.id);
      navigationState.following = true;
      navigationState.targetDistance = Math.max(0.00002, (star.radius / AU) * 12);
      beginCameraTransition(star.position, 0.35, 0.4);
      updateInspector();
    };
    $('expedition-target').onchange = () => updateCivilization();
    $('expedition-launch').onclick = async () => {
      if (interstellarBusy) return;
      interstellarBusy = true;
      updateCivilization();
      try {
        await api('interstellar-launch', { target: $('expedition-target').value });
        $('civilization-feedback').textContent =
          'Nave-semente lançada. Avance o tempo para acompanhar a viagem.';
      } catch (error) {
        $('civilization-feedback').textContent = error.message;
      } finally {
        interstellarBusy = false;
        updateCivilization();
      }
    };
    $('civilization-save').onclick = () => $('save').onclick();
    $('help').onclick = () => $('help-dialog').showModal();
    $('open-add').onclick = () => {
      $('form-error').textContent = '';
      const addOption = document.createElement('option');
      addOption.value = '';
      addOption.textContent = 'Adicionar novo corpo';
      $('replace-select').replaceChildren(addOption);
      for (const planet of simulationSession.snapshot.bodies.filter((b) => b.kind === 'planet')) {
        const option = document.createElement('option');
        option.value = planet.id;
        option.textContent = `Substituir ${planet.name}`;
        $('replace-select').append(option);
      }
      $('replace-select').value = '';
      $('replace-field').hidden = !!navigationState.systemRoot;
      $('replace-select').disabled = !!navigationState.systemRoot;
      document
        .querySelectorAll('[data-preset]')
        .forEach(
          /** @param {HTMLElement} b */ (b) =>
            (b.hidden = !!navigationState.systemRoot && b.dataset.preset !== 'moon'),
        );
      choosePreset(navigationState.systemRoot ? 'moon' : 'planet');
      $('add-dialog').showModal();
    };
    document
      .querySelectorAll('.close-dialog')
      .forEach(
        /** @param {HTMLElement} button */ (button) =>
          (button.onclick = () => button.closest('dialog').close()),
      );
    document.querySelectorAll('dialog').forEach((dialog) =>
      dialog.addEventListener('click', (e) => {
        if (e.target === dialog) {
          const r = dialog.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
            dialog.close();
        }
      }),
    );

    return { updateCivilization, returnToCivilization, strategyAction };
  }

  function createCreationController({
    simulationSession,
    navigationState,
    sceneState,
    galaxyState,
    $,
    galaxyRenderer,
    AU,
    G,
    number,
    genesis,
    toast,
    api,
    enterSystem,
    selectBody,
    zoom,
    home,
    returnToCivilization,
  }) {
    const presets = {
      planet: {
        name: 'Novo planeta',
        mass: 1,
        radius: EARTH_RADIUS_KM,
        color: '#b9a2ff',
        a: 2.5,
        e: 0.05,
        inclination: 0,
        phase: 45,
      },
      moon: {
        name: 'Nova lua',
        mass: 0.001,
        radius: 1000,
        color: '#c6cbd4',
        a: 384400,
        e: 0.01,
        inclination: 5,
        phase: 90,
      },
      comet: {
        name: 'Novo cometa',
        mass: 1e-10,
        radius: 5,
        color: '#a0e9ee',
        a: 12,
        e: 0.85,
        inclination: 35,
        phase: 12,
      },
      asteroid: {
        name: 'Novo asteroide',
        mass: 0.0001,
        radius: 200,
        color: '#afa59d',
        a: 2.8,
        e: 0.18,
        inclination: 8,
        phase: 120,
      },
    };
    Object.assign(presets, {
      neutron_star: {
        name: 'Estrela de nêutrons',
        mass: 466000,
        radius: 12,
        color: '#c3eaff',
        a: 15,
        e: 0.05,
        inclination: 0,
        phase: 45,
      },
      black_hole: {
        name: 'Buraco negro',
        mass: 1665000,
        radius: 14.8,
        color: '#ffac66',
        a: 30,
        e: 0.05,
        inclination: 0,
        phase: 45,
      },
      pulsar: {
        name: 'Novo pulsar',
        mass: 466000,
        radius: 12,
        color: '#8bcfff',
        a: 20,
        e: 0.05,
        inclination: 15,
        phase: 45,
      },
      magnetar: {
        name: 'Novo magnetar',
        mass: 600000,
        radius: 12,
        color: '#db9aff',
        a: 25,
        e: 0.05,
        inclination: 10,
        phase: 45,
      },
    });
    // Friendly controls and exact elements share the existing creation payload.
    function orbitPreviewPoint(e, phase) {
      const mean = degreesToRadians(phase);
      // Bisection remains stable for nearly parabolic ellipses.
      let lo = 0;
      let hi = 2 * Math.PI;
      for (let n = 0; n < 48; n++) {
        const mid = (lo + hi) / 2;
        if (mid - e * Math.sin(mid) < mean) lo = mid;
        else hi = mid;
      }
      const E = (lo + hi) / 2;
      return { x: 180 + 82 * Math.cos(E), y: 100 - 82 * Math.sqrt(1 - e * e) * Math.sin(E) };
    }
    function updateFriendlyOrbit() {
      const form = $('add-form');
      const moon = form.elements.kind.value === 'moon';
      const a = Number(form.elements.a.value);
      const e = Number(form.elements.e.value);
      const tilt = Number(form.elements.inclination.value);
      const phase = Number(form.elements.phase.value);
      for (const [id, key] of [
        ['orbit-size', 'a'],
        ['orbit-shape', 'e'],
        ['orbit-tilt', 'inclination'],
        ['orbit-start', 'phase'],
      ])
        $(id).value = form.elements[key].value;
      $('orbit-size').min = form.elements.a.min;
      $('orbit-size').max = form.elements.a.max;
      $('orbit-size-unit').textContent = moon ? 'em km do planeta' : 'em distâncias Terra–Sol';
      $('orbit-shortcuts').hidden = moon;
      const valid =
        Number.isFinite(a) &&
        a > 0 &&
        Number.isFinite(e) &&
        e >= 0 &&
        e < 1 &&
        Number.isFinite(tilt) &&
        Number.isFinite(phase) &&
        phase >= 0 &&
        phase <= 360;
      if (!valid) {
        $('orbit-size-hint').textContent = 'Informe valores válidos para atualizar a prévia.';
        return;
      }
      const references = [
        { a: 0.387, name: 'Mercúrio' },
        { a: 0.723, name: 'Vênus' },
        { a: 1, name: 'Terra' },
        { a: 1.524, name: 'Marte' },
        { a: 5.203, name: 'Júpiter' },
        { a: 9.537, name: 'Saturno' },
        { a: 19.19, name: 'Urano' },
        { a: 30.07, name: 'Netuno' },
      ];
      let reference = '';
      if (!moon) {
        const near = references.find((r) => Math.abs(a - r.a) / r.a < 0.08);
        const next = references.findIndex((r) => r.a > a);
        reference = near
          ? `Tamanho parecido com a órbita de ${near.name}.`
          : next === 0
            ? 'Menor que a órbita de Mercúrio.'
            : next === -1
              ? 'Maior que a órbita de Netuno.'
              : `Entre os tamanhos das órbitas de ${references[next - 1].name} e ${references[next].name}.`;
      }
      $('orbit-size-hint').textContent = moon
        ? 'Medida entre os centros. O caminho precisa ficar fora da superfície do planeta.'
        : `${number(a, 3)} vezes a distância média Terra–Sol. ${reference}`;
      $('orbit-shape-value').textContent =
        e < 0.02
          ? 'Quase circular'
          : e < 0.25
            ? 'Pouco alongada'
            : e < 0.7
              ? 'Alongada'
              : 'Muito alongada';
      $('orbit-shape').setAttribute('aria-valuetext', $('orbit-shape-value').textContent);
      $('orbit-tilt-value').textContent =
        `${number(tilt, 1)}° · ${tilt < 1 ? 'Alinhada' : tilt > 90 ? 'Sentido inverso' : tilt === 90 ? 'Perpendicular' : 'Inclinada'}`;
      $('orbit-tilt').setAttribute('aria-valuetext', $('orbit-tilt-value').textContent);
      $('orbit-start-value').textContent = `${number((phase / 360) * 100, 1)}% da volta em tempo`;
      $('orbit-start').setAttribute('aria-valuetext', $('orbit-start-value').textContent);
      const point = orbitPreviewPoint(e, phase);
      $('orbit-preview-path').setAttribute('ry', 82 * Math.sqrt(1 - e * e));
      $('orbit-preview-center').setAttribute('cx', 180 + 82 * e);
      $('orbit-preview-center').style.fill = moon ? '#c5b6ff' : '#ffdc8a';
      $('orbit-preview-body').setAttribute('cx', point.x);
      $('orbit-preview-body').setAttribute('cy', point.y);
      $('orbit-preview-body').style.fill = form.elements.color.value;
      $('orbit-preview').setAttribute(
        'aria-label',
        `Órbita ${$('orbit-shape-value').textContent.toLowerCase()}. Clique para escolher a posição inicial; o controle abaixo também permite ajustar.`,
      );
      const unit = moon ? 'km' : 'distâncias Terra–Sol';
      $('orbit-distance-summary').textContent =
        `Mais perto: ${number(a * (1 - e), moon ? 0 : 3)} · Mais longe: ${number(a * (1 + e), moon ? 0 : 3)} ${unit}`;
      const angle = degreesToRadians(tilt);
      const dx = 80 * Math.cos(angle);
      const dy = 26 * Math.sin(angle);
      $('orbit-tilt-line').setAttribute('d', `M${150 - dx} ${36 + dy}L${150 + dx} ${36 - dy}`);
    }
    for (const [id, key] of [
      ['orbit-size', 'a'],
      ['orbit-shape', 'e'],
      ['orbit-tilt', 'inclination'],
      ['orbit-start', 'phase'],
    ]) {
      $(id).oninput = () => {
        const source = $(id);
        const target = $('add-form').elements[key];
        target.value = source.value;
        updateFriendlyOrbit();
      };
    }
    $('add-form').addEventListener('input', (event) => {
      if (['a', 'e', 'inclination', 'phase', 'node', 'arg', 'color'].includes(event.target.name))
        updateFriendlyOrbit();
    });
    $('orbit-preview').onclick = (event) => {
      const form = $('add-form');
      const e = Number(form.elements.e.value);
      if (!Number.isFinite(e) || e < 0 || e >= 1) return;
      const svg = $('orbit-preview');
      const point = svg.createSVGPoint();
      point.x = event.clientX;
      point.y = event.clientY;
      const matrix = svg.getScreenCTM();
      if (!matrix) return;
      const local = point.matrixTransform(matrix.inverse());
      // Choose the closest point on the displayed ellipse, then convert E to mean anomaly.
      let best = Infinity;
      let phase = 0;
      for (let i = 0; i < 1440; i++) {
        const E = (i / 1440) * 2 * Math.PI;
        const x = 180 + 82 * Math.cos(E);
        const y = 100 - 82 * Math.sqrt(1 - e * e) * Math.sin(E);
        const distance = (x - local.x) ** 2 + (y - local.y) ** 2;
        if (distance < best) {
          best = distance;
          phase = radiansToDegrees(E - e * Math.sin(E));
        }
      }
      form.elements.phase.value = phase;
      updateFriendlyOrbit();
    };
    const orbitTemplates = {
      earth: { a: 1, e: 0.0167, inclination: 0 },
      mars: { a: 1.524, e: 0.0934, inclination: 1.85 },
      comet: { a: 12, e: 0.85, inclination: 35 },
    };
    document.querySelectorAll('[data-orbit-template]').forEach(
      /** @param {HTMLElement} button */ (button) =>
        (button.onclick = () => {
          const form = $('add-form');
          for (const [key, value] of Object.entries(orbitTemplates[button.dataset.orbitTemplate]))
            form.elements[key].value = value;
          form.elements.phase.value = 45;
          form.elements.node.value = 0;
          form.elements.arg.value = 0;
          updateFriendlyOrbit();
        }),
    );
    // Reveal invalid exact inputs before the browser tries to focus them.
    $('add-form').addEventListener(
      'invalid',
      (event) => {
        if ($('orbit-advanced').contains(event.target)) $('orbit-advanced').open = true;
      },
      true,
    );
    function updateReplacement() {
      const form = $('add-form');
      const replacing = !!$('replace-select').value;
      $('orbit-advanced').hidden = replacing;
      $('simple-orbit-fields').hidden = replacing || form.elements.mode.value === 'cartesian';
      $('simple-orbit-fields')
        .querySelectorAll('input,button')
        .forEach((i) => (i.disabled = replacing || form.elements.mode.value === 'cartesian'));
      if (!replacing && form.elements.mode.value === 'cartesian') $('orbit-advanced').open = true;
      $('initial-fields').hidden = replacing;
      $('creation-mode').disabled = replacing;
      $('orbital-fields').hidden = replacing || form.elements.mode.value === 'cartesian';
      $('cartesian-fields').hidden = replacing || form.elements.mode.value !== 'cartesian';
      for (const id of ['orbital-fields', 'cartesian-fields'])
        $(id)
          .querySelectorAll('input')
          .forEach((i) => (i.disabled = replacing || $(id).hidden));
      form.querySelector('[type=submit]').textContent = replacing
        ? 'Substituir e simular'
        : '＋ Criar e simular';
      updateFriendlyOrbit();
    }
    $('replace-select').onchange = () => {
      if ($('replace-select').value && $('add-form').elements.kind.value === 'moon')
        choosePreset('planet');
      updateReplacement();
    };
    function moonDefaults(planet) {
      if (!planet) return;
      const form = $('add-form');
      form.elements.a.value = planet.name === 'Terra' ? 384400 : Math.max(20000, planet.radius * 12);
      form.elements.name.value = `Nova lua de ${planet.name}`;
    }
    function choosePreset(kind) {
      if (kind === 'moon') $('replace-select').value = '';
      const form = $('add-form');
      const moon = kind === 'moon';
      const hasSun = simulationSession.snapshot.bodies.some((b) => b.id === 'sun');
      form.elements.node.value = 0;
      form.elements.arg.value = 0;
      $('famous-field').hidden = kind !== 'comet';
      $('famous-comet').disabled = kind !== 'comet' || !hasSun;
      $('famous-comet').value = '';
      form.elements.kind.value = kind;
      for (const [key, value] of Object.entries(presets[kind])) form.elements[key].value = value;
      document
        .querySelectorAll('[data-preset]')
        .forEach(
          /** @param {HTMLElement} b */ (b) =>
            b.classList.toggle('active', b.dataset.preset === kind),
        );
      $('parent-field').hidden = !moon;
      $('parent-select').disabled = !moon;
      $('parent-select').replaceChildren();
      for (const planet of simulationSession.snapshot.bodies.filter(
        (b) => b.kind === 'planet' && b.mass > 0,
      )) {
        const option = document.createElement('option');
        option.value = planet.id;
        option.textContent = planet.name;
        $('parent-select').append(option);
      }
      if (moon) {
        const planet =
          simulationSession.snapshot.bodies.find(
            (b) => b.id === navigationState.systemRoot && b.kind === 'planet' && b.mass > 0,
          ) ||
          simulationSession.snapshot.bodies.find(
            (b) => b.name === 'Terra' && b.kind === 'planet' && b.mass > 0,
          ) ||
          simulationSession.snapshot.bodies.find((b) => b.kind === 'planet' && b.mass > 0);
        if (planet) {
          $('parent-select').value = planet.id;
          moonDefaults(planet);
        }
      }
      $('orbit-unit').textContent = moon ? 'km do planeta' : 'UA';
      form.elements.a.min = moon ? '1' : '.05';
      form.elements.a.max = moon ? String(1000 * AU) : '1000';
      $('orbital-option').disabled = !moon && !hasSun;
      $('orbital-option').textContent = moon
        ? 'Órbita ao redor do planeta'
        : 'Órbita ao redor do Sol';
      $('cartesian-option').textContent = moon
        ? 'Posição e velocidade · relativas ao planeta'
        : hasSun
          ? 'Posição e velocidade · relativas ao Sol'
          : 'Posição e velocidade · relativas à origem';
      $('orbit-hint').textContent = moon
        ? 'Distância entre os centros em km. A órbita deve ficar fora da superfície do planeta. A gravidade dos outros corpos pode alterar a estabilidade.'
        : 'O tamanho define a escala da órbita; o formato define quanto a distância varia durante a volta. A prévia é ilustrativa: a gravidade dos outros corpos pode mudar o caminho.';
      $('cartesian-hint').textContent = moon
        ? 'Posição XYZ em km e velocidade em km/s, relativas ao planeta escolhido.'
        : hasSun
          ? 'Coordenadas heliocêntricas em UA, no plano da eclíptica. O eixo Z aponta para fora do plano.'
          : 'Sem Sol: posição em UA e velocidade em km/s relativas à origem inercial do cenário.';
      document
        .querySelectorAll('.position-unit')
        .forEach((unit) => (unit.textContent = moon ? 'km' : 'UA'));
      if (moon) {
        form.elements.x.value = form.elements.a.value;
        form.elements.y.value = 0;
        form.elements.z.value = 0;
        const planet = simulationSession.snapshot.bodies.find(
          (b) => b.id === $('parent-select').value,
        );
        form.elements.vx.value = 0;
        form.elements.vy.value = planet
          ? auPerDayToKmPerSecond(Math.sqrt((G * planet.mass) / (Number(form.elements.a.value) / AU)))
          : 1;
        form.elements.vz.value = 0;
      } else {
        form.elements.x.value = 2.5;
        form.elements.y.value = 0;
        form.elements.z.value = 0;
        form.elements.vx.value = 0;
        form.elements.vy.value = 19;
        form.elements.vz.value = 0;
      }
      form.elements.mode.value = !moon && !hasSun ? 'cartesian' : 'orbital';
      $('orbit-advanced').open = form.elements.mode.value === 'cartesian';
      updateReplacement();
    }
    $('parent-select').onchange = () => {
      const planet = simulationSession.snapshot.bodies.find((b) => b.id === $('parent-select').value);
      moonDefaults(planet);
      if (planet) {
        const form = $('add-form');
        form.elements.x.value = form.elements.a.value;
        form.elements.vy.value = auPerDayToKmPerSecond(
          Math.sqrt((G * planet.mass) / (Number(form.elements.a.value) / AU)),
        );
      }
      updateFriendlyOrbit();
    };
    document
      .querySelectorAll('[data-preset]')
      .forEach(
        /** @param {HTMLElement} button */ (button) =>
          (button.onclick = () => choosePreset(button.dataset.preset)),
      );
    for (const comet of getComets() || []) {
      const option = document.createElement('option');
      option.value = comet.id;
      option.textContent = comet.name;
      $('famous-comet').append(option);
    }
    $('famous-comet').onchange = () => {
      const comet = (getComets() || []).find((c) => c.id === $('famous-comet').value);
      if (!comet || !simulationSession.snapshot.bodies.some((b) => b.id === 'sun')) return;
      const form = $('add-form');
      for (const key of ['name', 'mass', 'radius', 'color', 'a', 'e', 'inclination', 'node', 'arg'])
        form.elements[key].value = comet[key];
      const n = Math.sqrt(G / comet.a ** 3);
      form.elements.phase.value =
        (((comet.phase + radiansToDegrees(n * simulationSession.snapshot.time)) % 360) + 360) % 360;
      form.elements.mode.value = 'orbital';
      $('creation-mode').onchange({ target: { value: 'orbital' } });
    };
    $('creation-mode').onchange = (e) => {
      const cartesian = e.target.value === 'cartesian';
      $('orbital-fields').hidden = cartesian;
      $('cartesian-fields').hidden = !cartesian;
      $('orbital-fields')
        .querySelectorAll('input')
        .forEach((i) => (i.disabled = cartesian));
      $('cartesian-fields')
        .querySelectorAll('input')
        .forEach((i) => (i.disabled = !cartesian));
      updateReplacement();
    };
    $('add-form').onsubmit = async (e) => {
      e.preventDefault();
      const form = e.target;
      /** @type {Record<string,FormDataEntryValue|number|number[]>} */
      const data = Object.fromEntries(new FormData(form));
      if (!data.replace && data.kind === 'moon' && data.mode !== 'cartesian')
        data.a = Number(data.a) / AU;
      if (data.mode === 'cartesian') {
        data.position = ['x', 'y', 'z'].map((k) => Number(data[k]) / (data.kind === 'moon' ? AU : 1));
        data.velocity = ['vx', 'vy', 'vz'].map((k) => Number(data[k]));
      }
      const button = form.querySelector('[type=submit]');
      button.disabled = true;
      $('form-error').textContent = '';
      try {
        const before = new Set(simulationSession.snapshot.bodies.map((b) => b.id));
        const next = await api('add', data);
        const added = data.replace
          ? next.bodies.find((b) => b.id === data.replace)
          : next.bodies.find((b) => !before.has(b.id));
        sceneState.trails.clear();
        sceneState.orbitStamp = -Infinity;
        $('add-dialog').close();
        if (added) {
          if (added.parent) enterSystem(added.parent);
          selectBody(added.id);
        }
        toast(
          data.replace
            ? 'Planeta substituído. A gravidade foi recalculada.'
            : 'Corpo adicionado. A gravidade já está agindo.',
        );
      } catch (err) {
        $('form-error').textContent = err.message;
      } finally {
        button.disabled = false;
      }
    };
    window.addEventListener('keydown', (e) => {
      if (genesis.active) {
        if (e.key === 'Escape') {
          e.preventDefault();
          genesis.close();
        }
        if (e.code === 'Space' && !e.repeat && document.activeElement?.tagName !== 'BUTTON') {
          e.preventDefault();
          $('genesis-pause').click();
        }
        return;
      }
      if (
        navigationState.viewMode === 'galaxy' &&
        galaxyState.civilizationMap &&
        e.key === 'Escape'
      ) {
        e.preventDefault();
        returnToCivilization();
        return;
      }
      if (navigationState.viewMode === 'galaxy') {
        if (['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(document.activeElement.tagName))
          return;
        if (e.code === 'Space') {
          e.preventDefault();
          $('galaxy-pause').click();
        }
        if (e.key.toLowerCase() === 'h') galaxyRenderer.overview();
        if (e.key === '+' || e.key === '=') galaxyRenderer.zoom(0.8);
        if (e.key === '-') galaxyRenderer.zoom(1.25);
        return;
      }
      if (e.key === 'Escape' && $('lab-dialog').open) {
        $('lab-dialog').close();
        return;
      }
      if (
        document.querySelector('dialog[open]') ||
        ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(document.activeElement.tagName)
      )
        return;
      if (e.code === 'Space') {
        e.preventDefault();
        $('pause').click();
      }
      if (e.key.toLowerCase() === 'h') home();
      if (e.key === '+' || e.key === '=') zoom(0.8);
      if (e.key === '-') zoom(1.25);
    });

    return { choosePreset, presets, orbitPreviewPoint, updateFriendlyOrbit };
  }

  function startApplication() {
    const stateGroups = createApplicationState();
    const {
      navigationState,
      surfaceState,
      sceneState,
      simulationSession,
      galaxyState,
      comparisonState,
    } = stateGroups;
    const localSimulation = createLocalSimulation();
    const diagnostics = window.location?.search?.split(/[?&]/).includes('diagnostico=1')
      ? createDiagnostics(simulationSession)
      : undefined;
    if (diagnostics) localSimulation.recordTiming = diagnostics.record;
    const $ = (id) => document.getElementById(id);
    const canvas = /** @type {HTMLCanvasElement} */ ($('universe'));
    const ctx = canvas.getContext('2d');
    const planetRenderer = createPlanetRenderer({ deferGraphics: true });
    const galaxyRenderer = createGalaxyRenderer();

    const skyHost = () => galaxyRenderer.get(simulationSession.snapshot?.system_id || 'sun');
    const visitedSystems = new Map();

    const galaxyDays = () => (simulationSession.snapshot?.time || 0) + galaxyState.galaxyTimeOffset;
    const exoplanetSystem = (id) => getExoplanets()?.get(id);
    const currentSystemName = () =>
      isCentauri(simulationSession.snapshot)
        ? 'Alfa Centauri'
        : exoplanetSystem(simulationSession.snapshot?.system_id)?.name;
    const galaxyViewOptions = { labels: true, orbits: false };

    const number = (n, digits = 2) =>
      new Intl.NumberFormat('pt-BR', { maximumFractionDigits: digits }).format(n);
    const simulationCalendar = (days, epoch = simulationSession.snapshot?.epoch) =>
      formatSimulationDate(days, epoch);
    const compact = (n) =>
      n !== 0 && Math.abs(n) < 0.001
        ? n.toExponential(1).replace('.', ',')
        : number(n, n < 1 ? 4 : 1);
    const kinds = {
      neutron_star: 'Estrela de nêutrons',
      black_hole: 'Buraco negro',
      pulsar: 'Pulsar',
      magnetar: 'Magnetar',
      star: 'Estrela',
      planet: 'Planeta',
      comet: 'Cometa',
      asteroid: 'Asteroide',
      moon: 'Satélite natural',
    };

    const camera = { center: [0, 0, 0], focal: 1, sx: 0, sy: 0 };
    const genesis = createGenesis({
      getState: () => simulationSession.snapshot,
      api: /** @type {typeof api} */ ((...args) => api(...args)),
      renderer: planetRenderer,
    });
    const stellarLab = setupStellarLab({
      genesis,
      renderer: planetRenderer,
      rgba: (color, alpha) => rgba(color, alpha),
      $,
      simulationSession,
      api: /** @type {typeof api} */ ((...args) => api(...args)),
      sceneState,
      navigationState,
      kinds,
      home: () => home(),
    });
    const labUI = createLab({
      stellarLab,
      getState: () => simulationSession.snapshot,
      api: /** @type {typeof api} */ ((...args) => api(...args)),
      renderer: planetRenderer,
      drawSphere: (...args) => drawSphere(...args),
      toast: (...args) => toast(...args),
      calendar: () => simulationCalendar(simulationSession.snapshot?.time || 0),
      selected: () => navigationState.selected,
      updateCivilization: (...args) => updateCivilization(...args),
      observeSite: (...args) => observeSite(...args),
      orbitalView: () => ({
        yaw: navigationState.yaw,
        pitch: navigationState.pitch,
        roll: navigationState.roll,
      }),
      showCollision: genesis.start,
    });

    const reducedEffects = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || false;

    const smoothRange = (low, high, value) => {
      const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
      return t * t * (3 - 2 * t);
    };

    const { updateAdaptiveTime, toast, advanceTimeInWorker, adaptiveSpeedLimit } =
      createClockController({
        simulationSession,
        galaxyState,
        navigationState,
        surfaceState,
        sceneState,
        localSimulation,
        $,
        planetRenderer,
        AU: KM_PER_AU,
        number,
        genesis,
        labUI,
        smoothRange,
        acceptState: (...args) => acceptState(...args),
        cross: (...args) => cross(...args),
        bodyVisualRadius: (...args) => bodyVisualRadius(...args),
      });

    const { acceptState, api, poll } = createSimulationController({
      simulationSession,
      galaxyState,
      comparisonState,
      navigationState,
      sceneState,
      localSimulation,
      $,
      planetRenderer,
      number,
      simulationCalendar,
      genesis,
      labUI,
      updateAdaptiveTime,
      toast,
      advanceTimeInWorker,
      buildList: () => buildList(),
      updateSystemNavigation: () => updateSystemNavigation(),
      updateInspector: () => updateInspector(),
      trailWindowDays: (...args) => trailWindowDays(...args),
      stopOrbitComparison: () => stopOrbitComparison(),
      updateImpactHistory: () => updateImpactHistory(),
      enterGalaxy: () => enterGalaxy(),
      updateGalaxyTime: () => updateGalaxyTime(),
      updateCivilization: (...args) => updateCivilization(...args),
    });

    const {
      buildList,
      updateSystemNavigation,
      updateInspector,
      viewBodies,
      sceneOrigin,
      navigationSpeed,
      beginCameraTransition,
      selectBody,
      systemDistance,
      enterSystem,
    } = createNavigationController({
      simulationSession,
      navigationState,
      sceneState,
      $,
      exoplanetSystem,
      currentSystemName,
      AU: KM_PER_AU,
      EARTH: EARTH_MASS_IN_SOLAR_MASSES,
      number,
      compact,
      kinds,
      camera,
      reducedEffects,
      toast,
      api,
      home: () => home(),
      selectGalaxyStar: (...args) => selectGalaxyStar(...args),
    });

    const {
      cross,
      trailWindowDays,
      rgba,
      bodyLight,
      project,
      line,
      orbitPoints,
      background,
      drawSphere,
      resize,
    } = createProjectionController({
      skyHost,
      planetRenderer,
      sceneState,
      navigationState,
      simulationSession,
      canvas,
      ctx,
      G,
      camera,
      bodyVisualRadius: (...args) => bodyVisualRadius(...args),
      bodyDisplayPosition: (...args) => bodyDisplayPosition(...args),
    });

    const { renderSurface, ringExtent, observeSite, observatoryFrame } = createObservatoryController({
      sceneState,
      skyHost,
      surfaceState,
      simulationSession,
      navigationState,
      $,
      planetRenderer,
      AU: KM_PER_AU,
      EARTH: EARTH_MASS_IN_SOLAR_MASSES,
      number,
      compact,
      labUI,
      viewBodies,
      updateInspector,
      rgba,
      bodyLight,
    });

    const {
      bodyVisualRadius,
      projectSceneBody,
      drawTrail,
      drawBodyLabels,
      drawBody,
      drawBodies,
      bodyDisplayPosition,
      placeBodyLabels,
    } = createBodiesController({
      navigationState,
      sceneState,
      simulationSession,
      ctx,
      planetRenderer,
      AU: KM_PER_AU,
      project,
      line,
      rgba,
      bodyLight,
      ringExtent,
    });

    const {
      stopOrbitComparison,
      updateImpactHistory,
      drawOrbitComparison,
      updateGraphicsStatus,
      startOrbitComparison,
    } = createComparisonController({
      comparisonState,
      simulationSession,
      navigationState,
      $,
      ctx,
      planetRenderer,
      galaxyRenderer,
      number,
      simulationCalendar,
      toast,
      api,
      sceneOrigin,
      updateSystemNavigation,
      project,
      line,
      home: () => home(),
    });

    const { home, zoom, render } = createSceneController({
      diagnostics,
      simulationSession,
      navigationState,
      galaxyState,
      sceneState,
      surfaceState,
      $,
      canvas,
      ctx,
      planetRenderer,
      galaxyRenderer,
      galaxyDays,
      currentSystemName,
      galaxyViewOptions,
      AU: KM_PER_AU,
      number,
      simulationCalendar,
      camera,
      genesis,
      labUI,
      buildList,
      sceneOrigin,
      viewBodies,
      updateSystemNavigation,
      navigationSpeed,
      beginCameraTransition,
      selectBody,
      updateInspector,
      project,
      line,
      orbitPoints,
      background,
      rgba,
      renderSurface,
      bodyVisualRadius,
      projectSceneBody,
      drawTrail,
      drawBodyLabels,
      drawBodies,
      drawOrbitComparison,
      updateGraphicsStatus,
      selectGalaxyStar: (...args) => selectGalaxyStar(...args),
      updateGalaxyTime: () => updateGalaxyTime(),
      updateCivilization: (...args) => updateCivilization(...args),
    });

    const { enterGalaxy, updateGalaxyTime, selectGalaxyStar, leaveGalaxy, openPlanetarySystem } =
      createGalaxyController({
        simulationSession,
        navigationState,
        sceneState,
        galaxyState,
        $,
        canvas,
        planetRenderer,
        galaxyRenderer,
        visitedSystems,
        galaxyDays,
        exoplanetSystem,
        currentSystemName,
        galaxyViewOptions,
        AU: KM_PER_AU,
        number,
        simulationCalendar,
        labUI,
        updateAdaptiveTime,
        toast,
        api,
        buildList,
        systemDistance,
        navigationSpeed,
        beginCameraTransition,
        enterSystem,
        updateInspector,
        startOrbitComparison,
        zoom,
        home,
      });

    const { updateCivilization, returnToCivilization, strategyAction } = createCivilizationController(
      {
        simulationSession,
        galaxyState,
        navigationState,
        $,
        galaxyRenderer,
        exoplanetSystem,
        AU: KM_PER_AU,
        number,
        labUI,
        toast,
        api,
        beginCameraTransition,
        selectBody,
        updateInspector,
        enterGalaxy,
        leaveGalaxy,
        openPlanetarySystem,
        selectGalaxyStar,
        choosePreset: (...args) => choosePreset(...args),
      },
    );

    const { choosePreset, presets, orbitPreviewPoint, updateFriendlyOrbit } =
      createCreationController({
        simulationSession,
        navigationState,
        sceneState,
        galaxyState,
        $,
        galaxyRenderer,
        AU: KM_PER_AU,
        G,
        number,
        genesis,
        toast,
        api,
        enterSystem,
        selectBody,
        zoom,
        home,
        returnToCivilization,
      });

    installNumericControls($);
    poll();

    return {
      stateGroups,
      actions: {
        updateAdaptiveTime,
        toast,
        advanceTimeInWorker,
        adaptiveSpeedLimit,
        acceptState,
        api,
        poll,
        buildList,
        updateSystemNavigation,
        updateInspector,
        viewBodies,
        sceneOrigin,
        navigationSpeed,
        beginCameraTransition,
        selectBody,
        systemDistance,
        enterSystem,
        cross,
        trailWindowDays,
        rgba,
        bodyLight,
        project,
        line,
        orbitPoints,
        background,
        drawSphere,
        resize,
        renderSurface,
        ringExtent,
        observeSite,
        observatoryFrame,
        bodyVisualRadius,
        projectSceneBody,
        drawTrail,
        drawBodyLabels,
        drawBody,
        bodyDisplayPosition,
        placeBodyLabels,
        stopOrbitComparison,
        updateImpactHistory,
        drawOrbitComparison,
        updateGraphicsStatus,
        startOrbitComparison,
        home,
        zoom,
        render,
        enterGalaxy,
        updateGalaxyTime,
        selectGalaxyStar,
        leaveGalaxy,
        openPlanetarySystem,
        updateCivilization,
        returnToCivilization,
        strategyAction,
        choosePreset,
        presets,
        orbitPreviewPoint,
        updateFriendlyOrbit,
      },
      resources: {
        diagnostics,
        localSimulation,
        $,
        canvas,
        ctx,
        planetRenderer,
        galaxyRenderer,
        visitedSystems,
        galaxyDays,
        galaxyViewOptions,
        AU: KM_PER_AU,
        number,
        simulationCalendar,
        camera,
        genesis,
        labUI,
      },
    };
  }

  const application = startApplication();
  // Tests and the preview driver install this hook before loading the app.
  window.onOrbitaReady?.(application);

})();
