// Gerado por build_offline.cjs a partir de src/infrastructure/browser/local-engine.js
(function () {
  'use strict';

  /** @template T
   * @param {T} value
   * @returns {T} */
  function cloneJson(value) {
    return JSON.parse(JSON.stringify(value));
  }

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
  /** @param {unknown} v
   * @param {string} label
   * @param {number} max */
  const validateVector = (v, label, max) => {
    if (!Array.isArray(v) || v.length !== 3) throw new Error(`${label}: informe três coordenadas.`);
    return /** @type {import('../types/simulation').Vector3} */ (
      v.map((x) => validateNumber(x, label, -max, max))
    );
  };
  /** @param {unknown} x */
  const isHexColor = (x) => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x);

  // Playback rate in simulated days per real second, shared by controls and saves.
  const maxPlaybackDaysPerSecond = 1000;
  /** @param {unknown} value */
  function validateSimulationSpeed(value) {
    return validateNumber(value, 'Velocidade', 0.1, maxPlaybackDaysPerSecond);
  }

  // Orbital state uses AU, days and solar masses. Body radii stay in km.
  // See docs/tecnica/unidades.md for reference values and compatibility rounding.
  const G = 0.0002959122082855911; // AU³ / (solar mass × day²)
  const EARTH_MASS_IN_SOLAR_MASSES = 3.0034896e-6;
  const KM_PER_AU = 149597870.7;
  const METERS_PER_AU = KM_PER_AU * 1000;
  const SECONDS_PER_DAY = 86400;
  const DAYS_PER_JULIAN_YEAR = 365.25;
  // A um bilhão de anos, dois instantes consecutivos em Float64 distam cerca de 5 s.
  const MAX_SCENARIO_DAYS = 1_000_000_000 * DAYS_PER_JULIAN_YEAR;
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

  // Kinetic energy in joules requires m/s, including returning ejecta.
  /** @param {number} auPerDay */
  function auPerDayToMetersPerSecond(auPerDay) {
    return (auPerDay * METERS_PER_AU) / SECONDS_PER_DAY;
  }

  /** @type {Record<string,string>} */
  const colors = {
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
    if (colors[spectral]) return colors[spectral];
    if (!(luminosity > 0 && radius > 0)) return fallback;
    const temperatureRatio = (luminosity / (radius * radius)) ** 0.25;
    /** @type {Array<[number,string]>} */
    const stops = [
      [0.45, '#f47a59'],
      [0.65, colors.M],
      [0.83, colors.K],
      [1, colors.G],
      [1.15, colors.F],
      [1.38, colors.A],
      [1.8, colors.B],
      [3, colors.O],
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
    return colors.O;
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

  /** @param {CelestialBody[]} bodies
   * @param {number} time */
  function advanceAccretion(bodies, time) {
    for (const body of bodies) {
      if (!body.accretion) continue;
      // Após 20 tempos de drenagem resta menos de três bilionésimos da oferta.
      if (time - body.accretion.since >= 20 * drainDays) delete body.accretion;
      body.radius = schwarzschildKm(accretionAt(body, time).core);
    }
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
   * @param {number} captured Massa ligada, em M☉.
   * @param {number} time
   * @returns {Accretion | undefined} */
  function combinedSupply({ hole, other, binary }, captured, time) {
    const current = accretionAt(hole, time);
    // Uma fusão soma os reservatórios já presentes sem criar gás dos horizontes.
    const incoming = binary ? accretionAt(other, time) : null;
    const stellarStream = other.kind === 'star' ? captured * 0.9 : 0;
    const stream = current.stream + (incoming?.stream ?? stellarStream);
    const disk = current.disk + (incoming?.disk ?? captured - stellarStream);
    if (!(stream + disk > 0)) return undefined;
    const source = binary
      ? (hole.accretion?.source ?? other.accretion?.source)
      : captured
        ? other.name
        : hole.accretion?.source;
    const fed = (hole.accretion?.fed ?? 0) + (binary ? (other.accretion?.fed ?? 0) : 0);
    return { since: time, stream, disk, source: source ?? other.name, ...(fed ? { fed } : {}) };
  }

  /** @param {ReturnType<typeof encounterLimits>} limits
   * @param {number} captured
   * @param {number} time */
  function accretingRemnant(limits, captured, time) {
    const { hole } = limits;
    const mass = hole.mass + captured;
    const accretion = combinedSupply(limits, captured, time);
    const core = mass - ((accretion?.disk ?? 0) + (accretion?.stream ?? 0));
    return {
      kind: /** @type {const} */ ('black_hole'),
      mass,
      radius: schwarzschildKm(core),
      luminosity_solar: 0,
      rotation_period_days: undefined,
      color: hole.color,
      accretion,
    };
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

  /** @import {CelestialBody, StellarExposure} from '../../types/simulation' */

  /** @param {CelestialBody} body */
  function stellarSource(body) {
    return body.kind === 'star' || compactKinds.includes(body.kind);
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

  /** @param {import('../../types/simulation').SimulationState} state
   * @param {import('../../types/commands').CommandData['stellar']} input */
  function applyStellarExperiment(state, input) {
    const target = input.target ?? 'sun';
    const star = state.bodies.find(
      (body) => body.id === target && (body.id === 'sun' || body.binary_companion),
    );
    if (!star) throw new Error('Estrela selecionada indisponível.');
    const previous = state.stellar_experiment;
    const previousProgress = (previous?.target ?? 'sun') === target ? previous?.progress : undefined;
    const progress = input.progress === undefined ? undefined : stellarProgress(input.progress);
    const { result, captured } =
      progress === undefined
        ? predictExperiment(star, state.bodies, input, state.time)
        : predictAging(star, state.bodies, previousProgress ?? 0, progress);
    if (captured.some((body) => body.id === 'sun'))
      throw new Error('A expansão atingiria a estrela principal. Use o experimento de colisão.');
    state.stellar_experiment = {
      before: state.stellar_experiment?.before ?? cloneJson(state),
      target,
      progress,
      mode: input.mode,
      activity: input.activity || null,
      blackHole: result.kind === 'black_hole' ? state.stellar_experiment?.blackHole : undefined,
      captured: [
        ...(state.stellar_experiment?.captured ?? []),
        ...captured.map((body) => body.name),
      ].slice(-1e3),
    };
    Object.assign(star, result);
    delete star.giant_initial_mass;
    if (captured.length) state.bodies = state.bodies.filter((body) => !captured.includes(body));
  }

  /** @param {import('../../types/simulation').SimulationState} state
   * @param {import('../../types/commands').CommandData['stellar-launch']} input */
  function launchAtStar(state, input) {
    const { star, source, companion, result, captured, mass, radius, path, report, outgoing } =
      predictEncounter(state.bodies, input);
    const hit = report.incorporated > 0;
    // Validar a explosão antes de remover o projétil ou aplicar o recuo.
    const explosion = hit && input.supernova ? predictSupernova(result, input.supernova) : null;
    const removed = new Set(captured.map((body) => body.id));
    if (source && hit) {
      removed.add(source.id);
      for (const body of state.bodies) if (body.parent === source.id) removed.add(body.id);
    }
    state.stellar_experiment = {
      before: state.stellar_experiment?.before ?? cloneJson(state),
      mode: input.mode,
      activity: null,
      captured: [
        ...(state.stellar_experiment?.captured ?? []),
        ...state.bodies.filter((b) => removed.has(b.id)).map((b) => b.name),
      ].slice(-1e3),
      encounter: report,
      supernova: explosion?.report,
    };
    Object.assign(star, explosion?.result ?? result);
    if (hit) {
      delete star.giant_initial_mass;
      state.bodies = state.bodies.filter((b) => !removed.has(b.id));
      return;
    }
    finishPassage(
      state,
      star,
      source,
      companion ?? {
        id: source?.id ?? '',
        name: report.name,
        color: '#efb780',
        kind: 'planet',
        ...source,
        mass,
        radius,
        position: star.position,
        velocity: star.velocity,
      },
      path[path.length - 1],
      outgoing,
    );
  }

  /** @param {import('../../types/simulation').SimulationState} state
   * @param {import('../../types/simulation').CelestialBody} star
   * @param {import('../../types/simulation').CelestialBody | undefined} source
   * @param {import('../../types/simulation').CelestialBody} projectile
   * @param {{x:number,y:number}} end
   * @param {import('../../types/simulation').Vector3} outgoing */
  function finishPassage(state, star, source, projectile, end, outgoing) {
    let serial = 1;
    while (state.bodies.some((b) => b.id === 'stellar-projectile-' + serial)) serial++;
    const body = {
      ...projectile,
      id:
        source?.id ?? (projectile.binary_companion ? projectile.id : 'stellar-projectile-' + serial),
      position: mapVector(star.position, (x, k) => x + [end.x, end.y, 0][k]),
      velocity: mapVector(star.velocity, (v, k) => v + outgoing[k]),
    };
    delete body.catalog;
    delete body.kepler;
    delete body.parent;
    if (source) {
      for (const moon of state.bodies.filter((b) => b.parent === source.id)) {
        moon.position = mapVector(moon.position, (x, k) => x - source.position[k] + body.position[k]);
        moon.velocity = mapVector(moon.velocity, (v, k) => v - source.velocity[k] + body.velocity[k]);
      }
      state.bodies[state.bodies.indexOf(source)] = body;
    } else state.bodies.push(body);
  }

  /** @param {import('../../types/simulation').SimulationState} state
   * @param {import('../../types/commands').CommandData['supernova']} input */
  function explodeStar(state, input) {
    const star = state.bodies.find((body) => body.id === 'sun');
    if (!star) throw new Error('O sistema não tem estrela central.');
    const { report, result } = predictSupernova(star, input);
    state.stellar_experiment = {
      before: state.stellar_experiment?.before ?? cloneJson(state),
      mode: 'free',
      activity: null,
      captured: state.stellar_experiment?.captured ?? [],
      supernova: report,
    };
    Object.assign(star, result);
    delete star.giant_initial_mass;
  }

  /** @param {import('../../types/simulation').SimulationState} state
   * @param {import('../../types/commands').CommandData['kilonova']} input */
  function mergeNeutronStars(state, input) {
    const star = state.bodies.find((body) => body.id === 'sun');
    if (!star) throw new Error('O sistema não tem estrela central.');
    const { report, result } = predictKilonova(star, input, state.time);
    state.stellar_experiment = {
      before: state.stellar_experiment?.before ?? cloneJson(state),
      mode: 'free',
      activity: null,
      captured: state.stellar_experiment?.captured ?? [],
      kilonova: report,
    };
    Object.assign(star, result);
    delete star.giant_initial_mass;
  }

  /** @import {CelestialBody, BlackHoleEncounter} from '../../types/simulation' */
  /** @typedef {import('../../types/commands').CommandData['black-hole-encounter']} EncounterInput */

  /** @param {CelestialBody} center
   * @param {CelestialBody} body */
  function canApproach(center, body) {
    if (center.id === body.id || !(body.mass > 0)) return false;
    if (body.kind === 'black_hole') return body.mass >= 0.001;
    return center.kind === 'black_hole' && (body.kind === 'star' || launchable(body));
  }

  /** @param {CelestialBody} center
   * @param {CelestialBody[]} bodies
   * @param {EncounterInput} input
   * @returns {CelestialBody} */
  function companion(center, bodies, input) {
    if (input.projectile === 'existing') {
      const source = bodies.find((body) => body.id === input.source);
      if (!source || !canApproach(center, source))
        throw new Error('Corpo indisponível para o encontro.');
      return source;
    }
    const location = { id: '', position: center.position, velocity: center.velocity };
    if (input.projectile === 'star' && center.kind === 'black_hole')
      return {
        ...location,
        kind: 'star',
        name: 'Estrela solar',
        mass: 1,
        radius: SOLAR_RADIUS_KM,
        luminosity_solar: 1,
        color: '#ffdf9d',
      };
    if (input.projectile !== 'black_hole') throw new Error('O encontro exige um buraco negro.');
    const mass = validateNumber(input.mass, 'Massa do buraco negro', 0.001, 600);
    return {
      ...location,
      kind: 'black_hole',
      name: 'Buraco negro',
      mass,
      radius: schwarzschildKm(mass),
      luminosity_solar: 0,
      color: '#ffb653',
    };
  }

  /** @param {CelestialBody[]} bodies
   * @param {EncounterInput} input
   * @param {number} time */
  function predictBlackHoleEncounter(bodies, input, time) {
    const center = bodies.find((body) => body.id === 'sun');
    if (!center || !['star', 'black_hole'].includes(center.kind))
      throw new Error('Escolha uma estrela ou um buraco negro central.');
    const projectile = companion(center, bodies, input);
    const limits = encounterLimits(center, projectile);
    const { other, binary, contactKm, thresholdKm } = limits;
    const periapsisKm = thresholdKm * validateNumber(input.periapsis, 'Periastro', 0, 4);
    const speedRatio = validateNumber(input.speedRatio, 'Velocidade relativa à de escape', 0.65, 2);
    const direction = degreesToRadians(validateNumber(input.direction, 'Direção', -360, 360));
    const total = center.mass + projectile.mass;
    const mu = G * total;
    // A distância inicial mínima evita inserir um par de buracos negros na
    // órbita comum a poucos km do periastro. O trecho próximo é analítico.
    const start = Math.max((8 * thresholdKm) / KM_PER_AU, 0.08 * Math.cbrt(total));
    const speed = speedRatio * Math.sqrt((2 * mu) / start);
    const specificEnergy = ((speedRatio ** 2 - 1) * mu) / start;
    const periapsis = periapsisKm / KM_PER_AU;
    const momentum = Math.sqrt(2 * periapsis * (mu + specificEnergy * periapsis));
    const hit = periapsisKm <= thresholdKm;
    const closest = Math.max(periapsisKm, thresholdKm) / KM_PER_AU;
    const arc = encounterArc({ start, closest, speed, direction, mu, momentum, hit });
    const captured = hit ? massTransfer(limits, periapsisKm, specificEnergy) : 0;
    const remnant = hit ? accretingRemnant(limits, captured, time) : null;
    if (remnant && remnant.mass > 600) throw new Error('Massa final acima de 600 M☉.');
    if (
      !hit &&
      ((!projectile.id && bodies.length >= 1000) ||
        ((!projectile.id || projectile.catalog) && bodies.filter((b) => !b.catalog).length >= 60))
    )
      throw new Error('Sem espaço para mais um corpo dinâmico.');

    /** @type {BlackHoleEncounter} */
    const report = {
      name: hit ? other.name : projectile.name,
      outcome: !hit
        ? speedRatio >= 1
          ? 'escape'
          : 'flyby'
        : binary
          ? 'merger'
          : periapsisKm <= contactKm
            ? 'capture'
            : 'disruption',
      periapsisKm,
      thresholdKm,
      speedKms: auPerDayToKmPerSecond(speed),
      captured,
      ejected: hit ? other.mass - captured : 0,
    };
    return { center, projectile, limits, report, remnant, ...arc };
  }

  /** @import {SimulationState} from '../../types/simulation' */

  /** @param {SimulationState} state
   * @param {import('../../types/commands').CommandData['black-hole-encounter']} input */
  function encounterBlackHole(state, input) {
    const { center, projectile, remnant, report, path, incoming, outgoing } =
      predictBlackHoleEncounter(state.bodies, input, state.time);
    const source = input.projectile === 'existing' ? projectile : undefined;
    const previous = state.stellar_experiment;
    state.stellar_experiment = {
      before: previous?.before ?? cloneJson(state),
      mode: 'free',
      activity: null,
      captured: [...(previous?.captured ?? []), ...(report.captured ? [report.name] : [])].slice(
        -1e3,
      ),
      blackHole: report,
    };
    // Como nos lançamentos estelares, a bancada impõe o vetor relativo inicial.
    // O material ejetado leva a velocidade do baricentro (sem impulso assimétrico).
    const fraction = projectile.mass / (center.mass + projectile.mass);
    center.velocity = mapVector(
      center.velocity,
      (v, k) => v + fraction * (incoming[k] - (remnant ? 0 : outgoing[k])),
    );
    if (!remnant) {
      finishPassage(state, center, source, projectile, path[path.length - 1], outgoing);
      return;
    }
    // O centro continua identificável como 'sun' mesmo quando a vítima foi a estrela.
    Object.assign(center, remnant);
    if (!source) return;
    const removed = new Set([source.id]);
    for (const body of state.bodies) {
      if (body.parent !== source.id) continue;
      if (body.catalog) removed.add(body.id);
      else delete body.parent;
    }
    state.bodies = state.bodies.filter((body) => !removed.has(body.id));
  }

  /** @import {SimulationState} from '../../types/simulation' */

  /** @param {SimulationState} state
   * @param {import('../../types/commands').CommandData['stellar-binary']} input */
  function createStellarBinary(state, input) {
    const { stars, companion } = predictBinary(state.bodies, input);
    const experiment = state.stellar_experiment;
    state.stellar_experiment = {
      before: experiment?.before ?? cloneJson(state),
      beforeBinaryImpact: experiment?.beforeBinaryImpact,
      mode: 'free',
      activity: experiment?.activity ?? null,
      captured: experiment?.captured ?? [],
    };
    const updated = new Map(stars.map((star) => [star.id, star]));
    state.bodies = state.bodies.map((body) => updated.get(body.id) ?? body);
    state.bodies.push(companion);
  }

  /** @param {SimulationState} state */
  function directBinaryImpact(state) {
    const pair = stellarSystem(state.bodies)?.inner;
    if (!pair) throw new Error('Crie o sistema binário antes de provocar a colisão.');
    if (!state.collisions) throw new Error('Ative as colisões no cenário.');
    const { speeds, days } = headOnApproach(pair);
    // Um único nível adicional, sem copiar recursivamente o experimento original.
    const checkpoint = cloneJson({ ...state, stellar_experiment: null });
    if (state.stellar_experiment) {
      state.stellar_experiment.beforeBinaryImpact ??= checkpoint;
    } else {
      state.stellar_experiment = { before: checkpoint, mode: 'free', activity: null, captured: [] };
    }
    [pair.primary.velocity, pair.companion.velocity] = speeds;
    return days;
  }

  /** @param {SimulationState} state */
  function undoStellarExperiment(state) {
    const experiment = state.stellar_experiment;
    if (!experiment) throw new Error('Não há experimento estelar para desfazer.');
    const { beforeBinaryImpact, ...original } = experiment;
    Object.assign(state, beforeBinaryImpact ?? experiment.before, {
      revision: state.revision,
      stellar_experiment: beforeBinaryImpact ? original : null,
    });
  }

  /** @import {Vector3} from '../../types/simulation' */
  /** @typedef {{position: Vector3, velocity: Vector3, solarDistance?: {a:number,e:number}}} OrbitStep */
  /**
   * @typedef {object} ConicOrbit
   * @property {Vector3} position UA
   * @property {number} gravitationalParameter UA³/dia²
   * @property {number} inverseSemiMajorAxis 1/UA
   * @property {number} eccentricity
   * @property {Vector3} periapsisAxis
   * @property {Vector3} transverseAxis
   */

  /** @param {ConicOrbit} orbit
   * @param {number} days */
  function advanceEllipse(
    {
      position,
      gravitationalParameter,
      inverseSemiMajorAxis,
      eccentricity,
      periapsisAxis,
      transverseAxis,
    },
    days,
  ) {
    const semiMajorAxis = 1 / inverseSemiMajorAxis;
    const minorAxisRatio = Math.sqrt(1 - eccentricity * eccentricity);
    const meanMotion = Math.sqrt(
      gravitationalParameter / (semiMajorAxis * semiMajorAxis * semiMajorAxis),
    );
    const initialAnomaly = Math.atan2(
      dot(position, transverseAxis) / (semiMajorAxis * minorAxisRatio),
      dot(position, periapsisAxis) / semiMajorAxis + eccentricity,
    );
    const meanAnomaly =
      (((initialAnomaly - eccentricity * Math.sin(initialAnomaly) + meanMotion * days) %
        (2 * Math.PI)) +
        2 * Math.PI) %
      (2 * Math.PI);
    let eccentricAnomaly = eccentricity < 0.8 ? meanAnomaly : Math.PI;

    // Solve Kepler’s equation with Newton iterations.
    for (let iteration = 0; iteration < 40; iteration++) {
      const step =
        (eccentricAnomaly - eccentricity * Math.sin(eccentricAnomaly) - meanAnomaly) /
        (1 - eccentricity * Math.cos(eccentricAnomaly));
      eccentricAnomaly -= step;
      if (Math.abs(step) < 1e-13) break;
    }
    const anomalyRate = meanMotion / (1 - eccentricity * Math.cos(eccentricAnomaly));
    const x = semiMajorAxis * (Math.cos(eccentricAnomaly) - eccentricity);
    const y = semiMajorAxis * minorAxisRatio * Math.sin(eccentricAnomaly);
    const vx = -semiMajorAxis * Math.sin(eccentricAnomaly) * anomalyRate;
    const vy = semiMajorAxis * minorAxisRatio * Math.cos(eccentricAnomaly) * anomalyRate;
    return { x, y, vx, vy };
  }

  /** @param {ConicOrbit} orbit
   * @param {number} days */
  function advanceHyperbola(
    { position, gravitationalParameter, inverseSemiMajorAxis, eccentricity, transverseAxis },
    days,
  ) {
    const semiMajorAxis = -1 / inverseSemiMajorAxis;
    const minorAxisRatio = Math.sqrt(eccentricity * eccentricity - 1);
    const meanMotion = Math.sqrt(
      gravitationalParameter / (semiMajorAxis * semiMajorAxis * semiMajorAxis),
    );
    const initialAnomaly = Math.asinh(
      dot(position, transverseAxis) / (semiMajorAxis * minorAxisRatio),
    );
    const meanAnomaly = eccentricity * Math.sinh(initialAnomaly) - initialAnomaly + meanMotion * days;
    let hyperbolicAnomaly = Math.asinh(meanAnomaly / eccentricity);

    // Solve Kepler’s equation with Newton iterations.
    for (let iteration = 0; iteration < 50; iteration++) {
      const step =
        (eccentricity * Math.sinh(hyperbolicAnomaly) - hyperbolicAnomaly - meanAnomaly) /
        (eccentricity * Math.cosh(hyperbolicAnomaly) - 1);
      hyperbolicAnomaly -= Math.max(-1, Math.min(1, step));
      if (Math.abs(step) < 1e-13) break;
    }
    const anomalyRate = meanMotion / (eccentricity * Math.cosh(hyperbolicAnomaly) - 1);
    const x = semiMajorAxis * (eccentricity - Math.cosh(hyperbolicAnomaly));
    const y = semiMajorAxis * minorAxisRatio * Math.sinh(hyperbolicAnomaly);
    const vx = -semiMajorAxis * Math.sinh(hyperbolicAnomaly) * anomalyRate;
    const vy = semiMajorAxis * minorAxisRatio * Math.cosh(hyperbolicAnomaly) * anomalyRate;
    return { x, y, vx, vy };
  }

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

  /** Convert a bound trajectory to the catalogue's mean anomaly at day zero.
   * @param {Vector3} position
   * @param {Vector3} velocity
   * @param {number} gravitationalParameter
   * @param {number} time */
  function catalogOrbit(position, velocity, gravitationalParameter, time) {
    const orbit = instantaneousOrbit(position, velocity, gravitationalParameter);
    if (!orbit || orbit.inverseSemiMajorAxis <= 0 || orbit.eccentricity >= 0.999) return null;
    const { eccentricity: e, periapsisAxis: u, transverseAxis: v } = orbit;
    const a = 1 / orbit.inverseSemiMajorAxis;
    const period = 2 * Math.PI * Math.sqrt(a ** 3 / gravitationalParameter);
    // Keep the elements within the bounds accepted by scenario files.
    if (a < 1e-10 || a > 100 || period < 0.001 || period > 1e8) return null;
    const anomaly = Math.atan2(
      dot(position, v) / (a * Math.sqrt(1 - e * e)),
      dot(position, u) / a + e,
    );
    const mean = anomaly - e * Math.sin(anomaly) - 2 * Math.PI * ((time % period) / period);
    return { a, e, period, mean, u, v };
  }

  // Perto da parábola, calcular a anomalia por sqrt(|1-e²|) perde precisão.
  // Resolver o tempo de voo em variável universal χ, inclusive em energia zero.
  // Os termos de Stumpff já incluem os fatores χ² e χ³, respectivamente.
  /** @param {number} chi @param {number} inverseAxis */
  function universalTerms(chi, inverseAxis) {
    const z = inverseAxis * chi ** 2;
    if (Math.abs(z) < 0.001)
      return {
        second: chi ** 2 * (1 / 2 - z / 24 + z ** 2 / 720 - z ** 3 / 40320),
        third: chi ** 3 * (1 / 6 - z / 120 + z ** 2 / 5040 - z ** 3 / 362880),
      };
    const angle = Math.sqrt(Math.abs(z));
    const cosine = z > 0 ? Math.cos(angle) : Math.cosh(angle);
    const sine = z > 0 ? Math.sin(angle) : Math.sinh(angle);
    return {
      second: (1 - cosine) / inverseAxis,
      third: (chi * (1 - sine / angle)) / inverseAxis,
    };
  }

  /** @param {Vector3} position
   * @param {Vector3} velocity
   * @param {number} mu
   * @param {number} days
   * @returns {OrbitStep} */
  function nearParabolicDrift(position, velocity, mu, days) {
    const initialRadius = Math.hypot(...position);
    const rootMu = Math.sqrt(mu);
    const radial = dot(position, velocity) / rootMu;
    const inverseAxis = 2 / initialRadius - dot(velocity, velocity) / mu;
    const shape = 1 - inverseAxis * initialRadius;
    const period = inverseAxis > 0 ? (2 * Math.PI) / (rootMu * inverseAxis ** 1.5) : Infinity;
    const elapsed = days % period;
    const target = rootMu * elapsed;
    /** @param {number} chi */
    function equation(chi) {
      const { second, third } = universalTerms(chi, inverseAxis);
      const residual = initialRadius * chi + radial * second + shape * third - target;
      // A derivada é o raio orbital. Manter a raiz cercada evita que uma
      // iteração de Newton junto ao periastro ultrapasse a outra extremidade.
      const radius = initialRadius + radial * (chi - inverseAxis * third) + shape * second;
      return { residual, radius };
    }
    const sign = elapsed < 0 ? -1 : 1;
    let high = Math.min(Math.abs(target) / initialRadius, Math.cbrt(6 * Math.abs(target)));
    for (let i = 0; i < 64 && sign * equation(sign * high).residual < 0; i++) high *= 2;
    let low = 0;
    let estimate = high * 0.5;
    for (let i = 0; i < 60; i++) {
      const { residual, radius } = equation(sign * estimate);
      if (Math.abs(residual) <= Math.abs(target) * 2e-15) break;
      if (sign * residual > 0) high = estimate;
      else low = estimate;
      const next = estimate - (sign * residual) / radius;
      estimate = next > low && next < high ? next : (low + high) / 2;
    }
    const chi = sign * estimate;
    const { second, third } = universalTerms(chi, inverseAxis);
    const f = 1 - second / initialRadius;
    const g = elapsed - third / rootMu;
    const nextPosition = mapVector(position, (x, k) => f * x + g * velocity[k]);
    const radius = Math.hypot(...nextPosition);
    const fdot = (rootMu * (inverseAxis * third - chi)) / (initialRadius * radius);
    const gdot = 1 - second / radius;
    return {
      position: nextPosition,
      velocity: mapVector(velocity, (v, k) => fdot * position[k] + gdot * v),
    };
  }

  // Long jumps, debris and close black hole pairs use two-body motion.
  /** @param {Vector3} position Posição relativa em UA.
   * @param {Vector3} velocity Velocidade relativa em UA por dia.
   * @param {number} gravitationalParameter Parâmetro gravitacional em UA³ por dia².
   * @param {number} days
   * @returns {OrbitStep} */
  function driftConic(position, velocity, gravitationalParameter, days) {
    /** @returns {OrbitStep} */
    const linearMotion = () => ({
      position: mapVector(position, (component, axis) => component + velocity[axis] * days),
      velocity: [...velocity],
    });
    const orbit = instantaneousOrbit(position, velocity, gravitationalParameter);
    if (!orbit) {
      if (
        gravitationalParameter <= 0 ||
        Math.hypot(...position) < 1e-12 ||
        Math.hypot(...cross(position, velocity)) < 1e-14
      )
        return linearMotion();
      const result = nearParabolicDrift(position, velocity, gravitationalParameter, days);
      if (![...result.position, ...result.velocity].every(Number.isFinite))
        throw new Error('Não foi possível calcular a passagem quase parabólica.');
      return result;
    }
    const { inverseSemiMajorAxis, eccentricity, periapsisAxis, transverseAxis } = orbit;
    let orbitalState;
    if (inverseSemiMajorAxis > 0 && eccentricity < 1) {
      orbitalState = advanceEllipse(orbit, days);
    } else if (inverseSemiMajorAxis < 0 && eccentricity > 1) {
      orbitalState = advanceHyperbola(orbit, days);
    } else return linearMotion();

    // Project the in-plane solution back into the original 3D frame.
    const { x, y, vx, vy } = orbitalState;
    /** @type {OrbitStep} */
    const result = {
      position: mapVector(
        periapsisAxis,
        (component, axis) => x * component + y * transverseAxis[axis],
      ),
      velocity: mapVector(
        periapsisAxis,
        (component, axis) => vx * component + vy * transverseAxis[axis],
      ),
    };
    if (![...result.position, ...result.velocity].every(Number.isFinite))
      throw new Error('Não foi possível calcular este salto orbital.');
    if (inverseSemiMajorAxis > 0 && eccentricity < 1)
      result.solarDistance = { a: 1 / inverseSemiMajorAxis, e: eccentricity };
    return result;
  }

  /** @import { PhysicalBody, Vector3 } from '../../types/simulation' */
  /** @param {readonly PhysicalBody[]} allBodies */
  function totalEnergy(allBodies) {
    const bodies = allBodies.filter((body) => !body.catalog);
    let energy = 0;
    for (let i = 0; i < bodies.length; i++) {
      const firstBody = bodies[i];
      energy +=
        0.5 *
        firstBody.mass *
        firstBody.velocity.reduce((sum, component) => sum + component * component, 0);
      for (let j = i + 1; j < bodies.length; j++) {
        const secondBody = bodies[j];
        const distance = Math.hypot(
          ...firstBody.position.map((component, axis) => component - secondBody.position[axis]),
        );
        if (distance > 1e-12) energy -= (G * firstBody.mass * secondBody.mass) / distance;
      }
    }
    return energy;
  }

  /** @param {readonly PhysicalBody[]} allBodies
   * @param {readonly PhysicalBody[]} [binary] Par cuja atração mútua já é integrada por Kepler. */
  function accelerationsFor(allBodies, binary) {
    const bodies = allBodies.filter((body) => !body.catalog);
    /** @type {Vector3[]} */
    const accelerations = bodies.map(() => [0, 0, 0]);
    for (let i = 0; i < bodies.length; i++)
      for (let j = i + 1; j < bodies.length; j++) {
        const firstBody = bodies[i];
        const secondBody = bodies[j];
        if (binary && firstBody === binary[0] && secondBody === binary[1]) continue;
        const displacement = secondBody.position.map(
          (component, axis) => component - firstBody.position[axis],
        );
        // Limit acceleration when bodies overlap during a collision.
        const minimumDistance = Math.max(
          ((firstBody.radius + secondBody.radius) / KM_PER_AU) * 0.1,
          1e-9,
        );
        const distanceSquared = Math.max(
          displacement.reduce((sum, component) => sum + component * component, 0),
          minimumDistance * minimumDistance,
        );
        const gravityFactor = G / (distanceSquared * Math.sqrt(distanceSquared));
        for (let axis = 0; axis < 3; axis++) {
          accelerations[i][axis] += gravityFactor * secondBody.mass * displacement[axis];
          accelerations[j][axis] -= gravityFactor * firstBody.mass * displacement[axis];
        }
      }
    return accelerations;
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

  /** @param {CelestialBody} donor
   * @param {ReturnType<typeof donorStructure>} structure
   * @param {number} previousMass */
  function updateDonor(donor, structure, previousMass) {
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

  // Aproximação de mundo rochoso. A contração mais lenta que M^(1/3)
  // permite que a perda se intensifique até o limite de ruptura do motor.
  const planetExponent = 0.27;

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

  /** @param {CelestialBody[]} bodies
   * @param {number} time Fim do passo em dias
   * @param {number} days
   * @param {boolean} [includePlanets] */
  function advanceStellarFeeding(bodies, time, days, includePlanets = true) {
    if (!(days > 0) || !bodies.some((b) => b.kind === 'black_hole')) return;
    const stars = stellarMembers(bodies);
    const flows = stars ? stellarFeeding(stars) : [];
    if (includePlanets) flows.push(...planetaryFeeding(bodies));
    for (const { donor, hole, rate, overflow, filling } of flows) {
      const planet = donor.kind !== 'star';
      const structure = planet ? null : donorStructure(donor);
      const minimum = planet
        ? donor.mass * Math.max(Number.EPSILON, (0.001 / donor.radius) ** (1 / planetExponent))
        : Math.max(0.001, structure && overflow ? structure.core : 0);
      const quantum = 2 ** (Math.floor(Math.log2(Math.max(hole.mass, donor.mass))) - 52);
      // Reservar apenas incrementos representáveis. Sem este limite, uma
      // lua menor que o último bit do receptor poderia abastecê-lo sem encolher.
      const capacity =
        Math.floor(Math.min(donor.mass - minimum, 600 - hole.mass) / quantum) * quantum;
      // Nos saltos, limitar a perda à contração necessária para encerrar o
      // transbordamento com o lóbulo instantâneo.
      const available = Math.min(
        capacity,
        structure && overflow
          ? donor.mass * (1 - filling ** (-1 / structure.radiusPower))
          : donor.mass,
      );
      const supplied = Math.min(
        available,
        planet ? -donor.mass * Math.expm1((-rate * days) / donor.mass) : rate * days,
      );
      if (!(supplied > 0)) continue;
      const gas = accretionAt(hole, time);
      // Em passos de minutos o vento pode ficar abaixo de um ulp de M☉.
      // Registrar o gás já no disco e acumular a fração até que a mesma
      // quantidade seja representável nas duas massas gravitacionais.
      const credit = supplied + (hole.accretion?.pending ?? 0);
      const amount = Math.floor(Math.min(credit, capacity) / quantum) * quantum;
      if (amount > 0) {
        const previousMass = donor.mass;
        for (let k = 0; k < 3; k++)
          hole.velocity[k] +=
            ((donor.velocity[k] - hole.velocity[k]) * amount) / (hole.mass + amount);
        hole.mass += amount;
        donor.mass -= amount;
        if (planet) {
          donor.radius = Math.max(
            0.001,
            donor.radius * (donor.mass / previousMass) ** planetExponent,
          );
        } else if (structure && overflow) {
          updateDonor(donor, structure, previousMass);
        }
      }
      // Aproximar a oferta como contínua durante o intervalo. A parcela
      // que já drenou participa do núcleo, inclusive em saltos longos.
      const disk = gas.disk + (supplied * drainDays * -Math.expm1(-days / drainDays)) / days;
      hole.accretion = {
        source: donor.name,
        since: time,
        stream: gas.stream,
        disk,
        pending: credit - amount,
        fed: (hole.accretion?.fed ?? 0) + supplied,
      };
      hole.radius = schwarzschildKm(hole.mass - gas.stream - disk);
    }
  }

  /** @import {CelestialBody, Vector3} from '../../types/simulation' */

  /** @param {CelestialBody[]} bodies */
  function closestBinary(bodies) {
    const holes = bodies.filter((body) => body.kind === 'black_hole' && body.mass > 0);
    const neutrons = bodies.filter((body) => neutronKind(body.kind) && body.mass > 0);
    // Prioridade aos pares compactos, que exigem passos muito menores. Manter a
    // ordem dos corpos usada pela gravidade e pela detecção de contato.
    const candidates =
      holes.length >= 2 ? holes : neutrons.length >= 2 ? neutrons : stellarMembers(bodies);
    if (!candidates || candidates.length === 2) return candidates;
    // Só a interação mútua do par de menor tempo dinâmico sai da soma
    // de acelerações. As demais, inclusive as perturbações sobre ele, ficam.
    let fastest = Infinity;
    let pair = null;
    for (let i = 0; i < candidates.length; i++) {
      for (let j = i + 1; j < candidates.length; j++) {
        const first = candidates[i],
          second = candidates[j];
        const distance = Math.hypot(...first.position.map((x, k) => x - second.position[k]));
        const timescaleSquared = distance ** 3 / (first.mass + second.mass);
        if (timescaleSquared < fastest) {
          fastest = timescaleSquared;
          pair = [first, second];
        }
      }
    }
    return pair;
  }

  // Nas passagens de poucos quilômetros, um passo comum de Verlet pode inverter
  // o sinal da energia. Aplicar meio impulso externo, propagar a órbita relativa
  // e transportar o baricentro. O integrador aplica o outro meio impulso ao fim.
  /** @param {CelestialBody[]} binary
   * @param {CelestialBody[]} bodies
   * @param {Vector3[]} external Acelerações sem a interação mútua do par.
   * @param {number} days */
  function binaryDrift(binary, bodies, external, days) {
    const [a, b] = binary;
    const total = a.mass + b.mass;
    const mu = G * total;
    const [va, vb] = binary.map((body) => {
      const acceleration = external[bodies.indexOf(body)];
      return mapVector(body.velocity, (v, k) => v + days * 0.5 * acceleration[k]);
    });
    const position = mapVector(b.position, (x, k) => x - a.position[k]);
    const velocity = mapVector(vb, (v, k) => v - va[k]);
    const distance = Math.hypot(...position);
    // Não saltar a travessia do limite de ruptura mesmo sem contato direto.
    const contact =
      (a.kind === 'black_hole' || b.kind === 'black_hole'
        ? encounterLimits(a, b).thresholdKm
        : a.radius + b.radius) / KM_PER_AU;
    if (distance <= contact) return null;
    const momentum = cross(position, velocity);
    const parameter = dot(momentum, momentum) / mu;
    const inverseAxis = 2 / distance - dot(velocity, velocity) / mu;
    const eccentricity = Math.sqrt(Math.max(0, 1 - parameter * inverseAxis));
    // Se houver contato, preservar a detecção varrida e a hora da fusão.
    if (parameter / (1 + eccentricity) <= contact) return null;
    const relative = driftConic(position, velocity, mu, days);
    const offset = b.mass / total;
    const speed = mapVector(va, (v, k) => v + offset * (vb[k] - v));
    const center = mapVector(a.position, (x, k) => x + offset * position[k] + days * speed[k]);
    return [-offset, 1 - offset].map((weight) => ({
      position: mapVector(center, (x, k) => x + weight * relative.position[k]),
      velocity: mapVector(speed, (v, k) => v + weight * relative.velocity[k]),
    }));
  }

  /** @import {CelestialBody} from '../types/simulation' */
  /**
   * @param {InstanceType<ReturnType<typeof import('./simulation.js').createSimulation>>} simulation
   * @param {number} days
   * @param {typeof import('../domain/planets/lab.js').lab} lab
   * @param {typeof import('../domain/collisions/collisions.js').collisions} collisions
   * @param {(bodies: CelestialBody[], timeDays: number) => void} [onStep]
   */
  function integrate(simulation, days, lab, collisions, onStep) {
    let remaining = days;
    let steps = 0;
    let bodies = simulation.state.bodies.filter((b) => !b.catalog);
    let binary = closestBinary(bodies);
    let accelerations = binary ? accelerationsFor(bodies, binary) : simulation.acceleration();
    const tides = collisions;
    let labTime = simulation.state.time;
    let changedMass = false;
    let measuring =
      !!simulation.state.stellar_experiment ||
      simulation.state.bodies.some((body) => body.environment?.stellar_effects);
    /** @type {Map<string, number[]> | undefined} */
    let startPositions;
    const evolveEnvironmentTo = (time, landings) => {
      const elapsed = time - labTime;
      if (elapsed <= 1e-12) return;
      const previous = simulation.state.time;
      try {
        simulation.state.time = time;
        if (lab?.advance(simulation.state, elapsed, landings, startPositions)) {
          changedMass = true;
          bodies = simulation.state.bodies.filter((body) => !body.catalog);
          simulation.state.revision++;
        }
        startPositions = undefined;
      } finally {
        simulation.state.time = previous;
      }
      labTime = time;
    };
    const applyContact = (event, host, other) => {
      const atContact = { ...simulation.state, time: event.time };
      if (isKilonovaContact(event)) {
        measuring = true;
        lab?.trackStellarWorlds(atContact, undefined, event);
      }
      lab?.impact(host, event, atContact);
      if (other) lab?.impact(other, event, atContact);
    };
    const sampleWorlds = () => {
      const landings = [];
      simulation.updateCatalog(landings);
      evolveEnvironmentTo(simulation.state.time, landings);
      // Retorno de matéria, escape de gás e ruptura de luas alteram as massas.
      if ((landings.length || changedMass) && remaining > 1e-12)
        accelerations = binary ? accelerationsFor(bodies, binary) : simulation.acceleration();
      if (changedMass) simulation.referenceEnergy = simulation.energy();
      changedMass = false;
    };
    while (remaining > 1e-12 && steps < 1600) {
      const starts = new Map(bodies.map((b) => [b.id, [...b.position]]));
      if (measuring && !startPositions) {
        startPositions = starts;
        for (const body of simulation.state.bodies)
          if (body.catalog && body.environment?.stellar_exposure)
            startPositions.set(body.id, [...body.position]);
      }
      let sampleDays = 1;
      let stepDays = Math.min(0.25, remaining);
      let binaryStep = stepDays;
      /** @type {Array<[CelestialBody,CelestialBody,number]>} */
      const encounters = [];
      for (let i = 0; i < bodies.length; i++)
        for (let j = i + 1; j < bodies.length; j++) {
          const firstBody = bodies[i];
          const secondBody = bodies[j];
          const separation = Math.hypot(
            ...firstBody.position.map((x, k) => x - secondBody.position[k]),
          );
          const combinedMass = firstBody.mass + secondBody.mass;
          if (binary && firstBody === binary[0] && secondBody === binary[1]) {
            // Resolver o contato até escalas menores que um segundo, mesmo
            // quando a separação for inferior ao piso dos passos planetários.
            if (separation > 0)
              binaryStep = Math.max(1e-13, 0.025 * Math.sqrt(separation ** 3 / (G * combinedMass)));
            if (
              (firstBody.kind === 'star' ||
                firstBody.binary_companion ||
                secondBody.binary_companion) &&
              bodies.length > 2
            ) {
              // Com outra estrela, resolver a perturbação sobre a órbita
              // interna a cada ~0,05 rad de fase circular. A amostragem da
              // iluminação mantém o limite de ~0,2 rad usado no par isolado.
              const perturbed = bodies.some(
                (body) =>
                  (body.kind === 'star' || body.binary_companion) &&
                  body !== firstBody &&
                  body !== secondBody,
              );
              const phaseStep = Math.max(1e-5, binaryStep * (perturbed ? 2 : 8));
              stepDays = Math.min(stepDays, phaseStep);
              sampleDays = Math.min(sampleDays, Math.max(1e-5, binaryStep * 8));
            }
          } else if (combinedMass > 0 && separation > 1e-9) {
            const pairStep = Math.max(
              1e-5,
              0.025 * Math.sqrt((separation * separation * separation) / (G * combinedMass)),
            );
            stepDays = Math.min(stepDays, pairStep);
            // Quatro passos locais correspondem a cerca de 0,1 rad numa
            // órbita circular. Evita medir sempre a mesma fase em órbitas
            // curtas e resolve a passagem pelo periastro nas excêntricas.
            if (
              measuring &&
              pairStep * 4 < sampleDays &&
              ((firstBody.environment?.stellar_exposure && luminositySolar(secondBody)) ||
                (secondBody.environment?.stellar_exposure && luminositySolar(firstBody)))
            )
              sampleDays = pairStep * 4;
          }
          if (
            (firstBody.kind === 'planet' || firstBody.kind === 'moon') &&
            (secondBody.kind === 'planet' || secondBody.kind === 'moon')
          ) {
            const onset =
              (simulation.tideSettings.startRadii * Math.max(firstBody.radius, secondBody.radius)) /
              KM_PER_AU;
            if (
              separation < onset * 1.1 ||
              separation - onset <
                stepDays *
                  Math.hypot(
                    firstBody.velocity[0] - secondBody.velocity[0],
                    firstBody.velocity[1] - secondBody.velocity[1],
                    firstBody.velocity[2] - secondBody.velocity[2],
                  )
            )
              encounters.push([firstBody, secondBody, separation * KM_PER_AU]);
          }
        }
      const drift = binary && binaryDrift(binary, bodies, accelerations, stepDays);
      if (binary && !drift) {
        // A fração capturada depende da energia na travessia do limite de maré.
        // Reduzir o erro do impulso de meio passo nas aproximações com gás.
        const tidalCapture =
          binary.some((b) => b.kind === 'black_hole') && binary.some((b) => b.kind === 'star');
        stepDays = Math.min(stepDays, tidalCapture ? binaryStep / 5 : binaryStep);
        accelerations = simulation.acceleration();
      }
      for (let i = 0; i < bodies.length; i++)
        for (let k = 0; k < 3; k++) {
          bodies[i].velocity[k] += 0.5 * stepDays * accelerations[i][k];
          bodies[i].position[k] += stepDays * bodies[i].velocity[k];
        }
      if (binary && drift) {
        Object.assign(binary[0], drift[0]);
        Object.assign(binary[1], drift[1]);
      }
      // Integrate in simulated seconds, independently of cameras and render cadence.
      const strongest = new Map();
      for (const [a, b, start] of encounters) {
        const end = KM_PER_AU * Math.hypot(...a.position.map((x, k) => x - b.position[k]));
        const outer = Math.min(
          start,
          simulation.tideSettings.startRadii * Math.max(a.radius, b.radius),
        );
        const inner = Math.max(end, a.radius + b.radius);
        if (outer <= inner) continue;
        const seconds = (stepDays * SECONDS_PER_DAY * (outer - inner)) / (start - end);
        for (const [body, other] of [
          [a, b],
          [b, a],
        ]) {
          const stress = tides.tideStress(body, other, (outer + inner) / 2, simulation.tideSettings);
          if (stress > (strongest.get(body)?.stress || 0))
            strongest.set(body, { source: other.id, stress, seconds });
        }
      }
      for (const body of bodies) {
        const tide = strongest.get(body);
        if (tide) {
          const heat = body.tidal_heating?.source === tide.source ? body.tidal_heating.heat : 0;
          body.tidal_heating = {
            source: tide.source,
            heat: tides.heatAfterTide(heat, tide.stress, tide.seconds),
          };
        } else if (body.tidal_heating) delete body.tidal_heating;
      }
      const impacts = simulation.state.collisions
        ? tides.fuse(
            simulation.state,
            starts,
            stepDays,
            evolveEnvironmentTo,
            applyContact,
            drift ? binary : null,
          )
        : [];
      if (impacts.length) {
        simulation.state.events = [...simulation.state.events, ...impacts].slice(-24);
        simulation.state.collision_count += impacts.length;
        simulation.state.revision++;
        bodies = simulation.state.bodies.filter((b) => !b.catalog);
      }
      advanceStellarFeeding(
        bodies,
        simulation.state.time + stepDays,
        stepDays,
        simulation.state.collisions,
      );
      accelerations = binary && drift ? accelerationsFor(bodies, binary) : simulation.acceleration();
      for (let i = 0; i < bodies.length; i++)
        for (let k = 0; k < 3; k++) bodies[i].velocity[k] += 0.5 * stepDays * accelerations[i][k];
      if (impacts.length) simulation.referenceEnergy = simulation.energy();
      if (binary || impacts.length) {
        const next = closestBinary(bodies);
        if (!drift || next?.[0] !== binary?.[0] || next?.[1] !== binary?.[1])
          accelerations = next ? accelerationsFor(bodies, next) : simulation.acceleration();
        binary = next;
      }
      simulation.state.time += stepDays;
      advanceAccretion(bodies, simulation.state.time);
      remaining -= stepDays;
      steps++;
      // O catálogo só é atualizado em sampleWorlds. Observar apenas os corpos integrados.
      onStep?.(bodies, simulation.state.time);
      // Amostrar nos limites dos passos sem alterar a trajetória gravitacional.
      if (measuring && remaining > 1e-12 && simulation.state.time - labTime >= sampleDays)
        sampleWorlds();
    }
    sampleWorlds();
    return days - remaining;
  }

  /** @import {Vector3} from '../types/simulation' */

  function primaryBody(bodies) {
    return bodies.reduce(
      (best, body) => (!body.catalog && (!best || body.mass > best.mass) ? body : best),
      null,
    );
  }

  // Um baricentro intermediário serve de referência para órbitas internas e
  // planetas. Usar o próprio objeto como chave evita colisões com IDs do cenário.
  function orbitKey(reference) {
    return 'id' in reference ? reference.id : reference;
  }

  function advanceStellarOrbits(system, days, resolvedOrbits) {
    // No salto longo, propagar as órbitas relativas de fora para dentro.
    // Somar o deslocamento do grupo antes de separar suas duas componentes.
    for (let i = system.orbits.length - 1; i >= 0; i--) {
      const orbit = system.orbits[i];
      const center = resolvedOrbits.get(orbit.center);
      const relative = driftConic(orbit.separation, orbit.relative, G * orbit.center.mass, days);
      for (const component of [orbit.primary, orbit.companion]) {
        const weight = component === orbit.primary ? -orbit.fraction : 1 - orbit.fraction;
        resolvedOrbits.set(orbitKey(component), {
          position: mapVector(relative.position, (x, k) => center.position[k] + weight * x),
          velocity: mapVector(relative.velocity, (v, k) => center.velocity[k] + weight * v),
        });
      }
    }
  }

  /**
   * @param {InstanceType<ReturnType<typeof import('./simulation.js').createSimulation>>} simulation
   * @param {number} days
   * @param {import('./catalog.js').Landing[]} [landings]
   */
  function jumpOrbits(simulation, days, landings) {
    const bodies = simulation.state.bodies.filter((b) => !b.catalog);
    const system = stellarSystem(bodies);
    const primary = system?.stars[0] ?? primaryBody(bodies);
    for (const b of bodies) if (b.tidal_heating) delete b.tidal_heating;
    if (!primary || primary.mass <= 0) {
      for (const b of bodies) b.position = mapVector(b.position, (v, k) => v + b.velocity[k] * days);
      simulation.state.time += days;
      simulation.updateCatalog();
      return {};
    }
    const totalMass = bodies.reduce((n, b) => n + b.mass, 0);
    const centerPosition = [0, 1, 2].map(
      (k) => bodies.reduce((n, b) => n + b.mass * b.position[k], 0) / totalMass,
    );
    const centerVelocity = [0, 1, 2].map(
      (k) => bodies.reduce((n, b) => n + b.mass * b.velocity[k], 0) / totalMass,
    );
    const previousVelocities = new Map(bodies.map((b) => [b.id, [...b.velocity]]));
    const bodiesById = new Map(bodies.map((b) => [b.id, b]));
    /** @type {Map<string,ReturnType<typeof driftConic>>} */
    const relativeOrbits = new Map();
    const parents = new Map();
    /** @type {Map<string | object, {position:Vector3,velocity:Vector3}>} */
    const resolvedOrbits = new Map();
    resolvedOrbits.set(system?.center ?? primary.id, { position: [0, 0, 0], velocity: [0, 0, 0] });
    if (system) advanceStellarOrbits(system, days, resolvedOrbits);
    for (const b of bodies) {
      if (resolvedOrbits.has(b.id)) continue;
      const parent = bodiesById.get(b.parent) || (system ? orbitalReference(system, b) : primary);
      parents.set(b.id, orbitKey(parent));
      relativeOrbits.set(
        b.id,
        driftConic(
          mapVector(b.position, (v, k) => v - parent.position[k]),
          mapVector(b.velocity, (v, k) => v - parent.velocity[k]),
          G * (parent.mass + b.mass),
          days,
        ),
      );
    }
    const resolve = (id, visiting = new Set()) => {
      if (resolvedOrbits.has(id)) return resolvedOrbits.get(id);
      if (visiting.has(id)) throw new Error('O cenário contém um ciclo entre corpos principais.');
      visiting.add(id);
      const parent = resolve(parents.get(id), visiting);
      const local = relativeOrbits.get(id);
      const result = {
        position: local.position.map((v, k) => v + parent.position[k]),
        velocity: local.velocity.map((v, k) => v + parent.velocity[k]),
      };
      resolvedOrbits.set(id, result);
      return result;
    };
    for (const b of bodies) resolve(b.id);
    const offset = [0, 1, 2].map(
      (k) =>
        bodies.reduce((n, b) => n + b.mass * resolvedOrbits.get(b.id).position[k], 0) / totalMass,
    );
    const drift = [0, 1, 2].map(
      (k) =>
        bodies.reduce((n, b) => n + b.mass * resolvedOrbits.get(b.id).velocity[k], 0) / totalMass,
    );
    for (const b of bodies) {
      const orbit = resolvedOrbits.get(b.id);
      b.position = mapVector(
        orbit.position,
        (v, k) => v + centerPosition[k] + centerVelocity[k] * days - offset[k],
      );
      b.velocity = mapVector(orbit.velocity, (v, k) => v + centerVelocity[k] - drift[k]);
    }
    // Transport cached debris velocities with their host's new orbital frame.
    // Otherwise updateCatalog mistakes the host's Keplerian velocity change
    // for lost ejecta momentum and repeatedly kicks the planet off its orbit.
    for (const b of simulation.state.bodies) {
      if (!b.catalog || !(b.stream || b.debris?.launch || b.impact_origin)) continue;
      const host = bodiesById.get(b.parent);
      if (!host) continue;
      const oldVelocity = previousVelocities.get(host.id);
      b.velocity = mapVector(b.velocity, (v, k) => v + host.velocity[k] - oldVelocity[k]);
    }
    simulation.state.time += days;
    advanceStellarFeeding(bodies, simulation.state.time, days, simulation.state.collisions);
    advanceAccretion(bodies, simulation.state.time);
    simulation.updateCatalog(landings);
    const overrides = Object.create(null);
    // Os emissores se movem em torno do centro. Medir cada um nas
    // posições da amostra, sem atribuir à primária o fluxo de um foco fixo.
    if (!system && stellarSource(primary)) {
      const luminosityWatts = luminositySolar(primary) * SOLAR_LUMINOSITY_W;
      for (const [id, orbit] of relativeOrbits)
        if (parents.get(id) === primary.id && orbit.solarDistance) {
          const { a, e } = orbit.solarDistance;
          overrides[id] =
            luminosityWatts / (4 * Math.PI * (a * METERS_PER_AU) ** 2 * Math.sqrt(1 - e * e));
        }
      for (let i = 0; i < 3; i++)
        for (const b of simulation.state.bodies)
          if (b.parent && overrides[b.parent] != null) overrides[b.id] = overrides[b.parent];
    }
    return overrides;
  }
  // Both playback and direct jumps consume exactly the same physical steps.
  /**
   * @param {InstanceType<ReturnType<typeof import('./simulation.js').createSimulation>>} simulation
   * @param {number} years
   * @param {typeof import('../domain/planets/lab.js').lab} lab
   * @param {() => number} nowMilliseconds
   */
  function* advanceYearSteps(simulation, years, lab, nowMilliseconds) {
    const days = years * DAYS_PER_JULIAN_YEAR;
    const end = simulation.state.time + days;
    if (end > MAX_SCENARIO_DAYS)
      throw new Error('O salto ultrapassa o limite acumulado de 1 bilhão de anos do cenário.');
    const system = stellarSystem(simulation.state.bodies);
    if (system && stellarEncounters(system.stars).length)
      throw new Error('Avance em dias até resolver o encontro das estrelas antes de saltar em anos.');
    const incoming = () =>
      simulation.state.bodies.some(
        (b) =>
          (b.kind === 'asteroid' || b.kind === 'comet' || b.disruptive) &&
          b.parent &&
          simulation.state.bodies.some(
            (p) =>
              p.id === b.parent &&
              dot(
                b.position.map((v, k) => v - p.position[k]),
                b.velocity.map((v, k) => v - p.velocity[k]),
              ) < 0,
          ),
      );
    // Resolve incoming local projectiles with real contact timing before the long jump.
    let attempts = 0;
    while (incoming() && simulation.state.time < end && attempts++ < 2000) {
      const elapsed = simulation.advance(Math.min(1, end - simulation.state.time));
      if (elapsed < 1e-12) break;
    }
    if (incoming() && simulation.state.time < end)
      throw new Error('O encontro em andamento exige mais tempo de simulação normal antes do salto.');
    const start = simulation.state.time;
    const intervals = 100;
    for (let i = 0; i < intervals; i++) {
      const until = start + ((end - start) * (i + 1)) / intervals;
      const dt = until - simulation.state.time;
      if (dt <= 1e-10) continue;
      const landings = [];
      const sourceId = primaryBody(simulation.state.bodies)?.id;
      const byWorld = simulation.jumpOrbits(dt, landings);
      // Average orbital flux prevents century-size samples aliasing one season forever.
      lab?.advance({ ...simulation.state, orbitalMean: { sourceId, byWorld } }, dt, landings);
      yield { percent: i + 1, time: simulation.state.time };
    }
    simulation.state.time = end;
    simulation.state.clock_version = 2;
    simulation.state.engine = 'N-corpos · saltos longos com órbitas aproximadas';
    simulation.referenceEnergy = simulation.energy();
    simulation.last = nowMilliseconds();
    return days;
  }

  // Playback uses the same instantaneous orbit on its own display copy.
  // For impact moons the accumulated angle includes tidal recession.
  /** @param {import('../../types/simulation').CelestialBody} body
   * @param {import('../../types/simulation').PhysicalBody} parent
   * @param {number} time */
  function placeSatellite(body, parent, time) {
    const orbit = body.kepler;
    if (!orbit) throw new Error('Satélite sem elementos orbitais.');
    let phase = orbit.mean + (2 * Math.PI * time) / orbit.period;
    const origin = body.impact_origin;
    if (origin?.birth_a) {
      const age = Math.max(0, time - origin.formed);
      // Constant-Q tidal approximation: a^(13/2) grows linearly with time.
      const tau = DAYS_PER_JULIAN_YEAR * 5000;
      const log = Math.log1p(age / tau);
      const birthPeriod = 2 * Math.PI * Math.sqrt(origin.birth_a ** 3 / (G * parent.mass));
      phase =
        orbit.mean +
        ((2 * Math.PI) / birthPeriod) * (origin.formed + tau * 1.3 * Math.expm1(log / 1.3));
      orbit.a = origin.birth_a * Math.exp((2 * log) / 13);
      orbit.period = birthPeriod * Math.exp((3 * log) / 13);
    }
    const mean = ((phase % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    let eccentric = orbit.e < 0.8 ? mean : Math.PI;
    for (let i = 0; i < 30; i++) {
      const correction =
        (eccentric - orbit.e * Math.sin(eccentric) - mean) / (1 - orbit.e * Math.cos(eccentric));
      eccentric -= correction;
      if (Math.abs(correction) < 1e-13) break;
    }
    const x = orbit.a * (Math.cos(eccentric) - orbit.e);
    const y = orbit.a * Math.sqrt(1 - orbit.e * orbit.e) * Math.sin(eccentric);
    const n = (2 * Math.PI) / orbit.period;
    const vx = (-orbit.a * n * Math.sin(eccentric)) / (1 - orbit.e * Math.cos(eccentric));
    const vy =
      (orbit.a * n * Math.sqrt(1 - orbit.e * orbit.e) * Math.cos(eccentric)) /
      (1 - orbit.e * Math.cos(eccentric));
    body.position = mapVector(orbit.u, (u, k) => parent.position[k] + x * u + y * orbit.v[k]);
    body.velocity = mapVector(orbit.u, (u, k) => parent.velocity[k] + vx * u + vy * orbit.v[k]);
  }

  /** @import {CelestialBody,SimulationState} from '../types/simulation' */
  /** @typedef {{host:CelestialBody,packet:CelestialBody,time:number}} Landing */
  /**
   * @param {SimulationState} state
   * @param {Landing[] | undefined} landings
   * @param {typeof import('../domain/collisions/collisions.js').collisions} collisions
   */
  function updateCatalog(state, landings, collisions) {
    // Balance each impact family's inertial momentum across the ballistic
    // drift, fallback and condensation, including steps that skip a landing.
    const balances = new Map();
    const tracked = (b) => b.catalog && (b.stream || b.debris?.launch || b.impact_origin);
    for (const b of state.bodies.filter(tracked)) {
      const family = balances.get(b.parent) || { momentum: [0, 0, 0], members: [] };
      b.velocity.forEach((v, k) => (family.momentum[k] += v * b.mass));
      balances.set(b.parent, family);
    }
    const hosts = new Map(state.bodies.map((b) => [b.id, b]));
    for (const [id, family] of balances) {
      const host = hosts.get(id);
      if (host) host.velocity.forEach((v, k) => (family.momentum[k] += v * host.mass));
    }
    state.bodies = state.bodies.filter((b) => {
      const f = b.stream;
      const host = hosts.get(b.parent);
      if (f?.fate !== 'fallback' || !host || state.time - f.born < f.duration) return true;
      landings?.push({ host, packet: b, time: f.born + f.duration });
      host.mass += b.mass;
      host.radius = Math.cbrt(host.radius ** 3 + b.radius ** 3);
      state.revision++;
      return false;
    });
    collisions.evolve(state, landings);
    const byId = new Map(state.bodies.map((b) => [b.id, b]));
    for (const b of state.bodies) {
      delete b.impact_disk;
      delete b.impact_streams;
    }
    for (const b of state.bodies) {
      if (!b.catalog) continue;
      const parent = byId.get(b.parent);
      if (!parent) continue;
      if (tracked(b)) balances.get(b.parent)?.members.push(b);
      if (b.stream) {
        const f = b.stream;
        const local = driftConic(f.start, f.launch, f.mu, Math.max(0, state.time - f.born));
        b.position = mapVector(local.position, (x, k) => parent.position[k] + x);
        b.velocity = mapVector(local.velocity, (x, k) => parent.velocity[k] + x);
        (parent.impact_streams ??= []).push(f);
        continue;
      }
      if (b.debris) {
        const d = b.debris;
        const o = b.kepler;
        const unit = d.launch_radius || parent.radius / KM_PER_AU;
        /** @type {import('../types/simulation').DiskPacket} */
        const packet = {
          ...d,
          body_id: b.id,
          rotation_period_days: b.rotation_period_days,
          chunk_radius: b.radius / parent.radius,
          a: o.a / unit,
          period: o.period,
          mean: o.mean,
          u: o.u,
          v: o.v,
        };
        (parent.impact_disk ??= []).push(packet);
        if (d.launch) {
          packet.radius_scale = (unit * KM_PER_AU) / parent.radius;
          const local = collisions.diskMotion(packet, state.time);
          b.position = mapVector(local.position, (x, k) => parent.position[k] + x * unit);
          b.velocity = mapVector(local.velocity, (x, k) => parent.velocity[k] + x * unit);
          continue;
        }
      }
      placeSatellite(b, parent, state.time);
    }
    for (const [id, { momentum, members }] of balances) {
      const host = byId.get(id);
      if (!host) continue;
      const family = [host, ...members];
      const mass = family.reduce((sum, b) => sum + b.mass, 0);
      for (let k = 0; k < 3; k++) {
        const impulse = momentum[k] - family.reduce((sum, b) => sum + b.mass * b.velocity[k], 0);
        for (const b of family) b.velocity[k] += impulse / mass;
      }
    }
  }

  function migrateClock(environment, oldYears, newYears) {
    const legacyYearsPerJulianYear = 3652.5;
    const convert = (value) =>
      Math.max(0, newYears - Math.max(0, oldYears - value) / legacyYearsPerJulianYear);
    const civilization = environment.civilization;
    if (civilization) {
      civilization.history.forEach((x) => (x.years = convert(x.years)));
      civilization.years = newYears;
    }
    for (const x of [...environment.history, ...environment.craters])
      if (x.game_years != null) x.game_years = convert(x.game_years);
    for (const log of environment.experiments)
      for (const sample of [log.before, log.after])
        if (sample) {
          if (sample.game_years != null) sample.game_years = convert(sample.game_years);
          if (sample.visual)
            migrateClock(
              sample.visual.environment,
              sample.visual.environment.civilization?.years || 0,
              Math.min(newYears, log.time / DAYS_PER_JULIAN_YEAR),
            );
        }
  }
  function parseScenario(data, { collisions, lab, expeditions }) {
    if (
      !data ||
      data.version !== 1 ||
      !Array.isArray(data.bodies) ||
      data.bodies.length < 0 ||
      data.bodies.length > 1000
    )
      throw new Error('Cenário inválido.');
    const ids = new Set();
    const time = validateNumber(data.time, 'Tempo', 0, MAX_SCENARIO_DAYS);
    const bodies = data.bodies.map((b, index) => {
      if (!b || typeof b !== 'object') throw new Error('Corpo inválido.');
      const id = String(b.id || '').slice(0, 80);
      const name = String(b.name || '')
        .trim()
        .slice(0, 40);
      const mass = validateNumber(b.mass, 'Massa solar', 0, 600);
      if (
        !id ||
        ids.has(id) ||
        !name ||
        !isHexColor(b.color) ||
        ![
          'star',
          'planet',
          'comet',
          'asteroid',
          'moon',
          'neutron_star',
          'black_hole',
          'pulsar',
          'magnetar',
        ].includes(b.kind)
      )
        throw new Error('Corpo inválido.');
      if (id === 'sun' && ((b.kind !== 'star' && !compactKinds.includes(b.kind)) || mass <= 0))
        throw new Error('O centro deve ser uma estrela ou remanescente de massa positiva.');
      if (b.binary_companion != null) {
        if (
          b.binary_companion !== true ||
          (b.kind !== 'star' && !compactKinds.includes(b.kind)) ||
          mass <= 0 ||
          id === 'sun' ||
          b.catalog ||
          b.parent != null
        )
          throw new Error('Estrela companheira inválida.');
      }
      if (
        b.brown_dwarf != null &&
        (b.kind !== 'star' || b.brown_dwarf !== true || !b.binary_companion || !brownDwarfMass(mass))
      )
        throw new Error('Anã marrom inválida.');
      let catalogFields = {};
      if (b.catalog && b.stream) catalogFields = { catalog: true };
      else if (b.catalog) {
        const o = b.kepler;
        if (b.kind !== 'moon' || !o || typeof o !== 'object')
          throw new Error('Órbita de catálogo inválida.');
        catalogFields = {
          catalog: true,
          radius_unknown: !!b.radius_unknown,
          mass_unknown: !!b.mass_unknown,
          kepler: {
            a: validateNumber(o.a, 'a', 1e-10, 100),
            e: validateNumber(o.e, 'e', 0, 0.999),
            mean: validateNumber(o.mean, 'M', -1e8, 1e8),
            period: validateNumber(o.period, 'P', 0.001, 1e8),
            u: validateVector(o.u, 'u', 1),
            v: validateVector(o.v, 'v', 1),
          },
        };
      }
      const rotation =
        b.rotation_period_days != null
          ? {
              rotation_period_days: validateNumber(
                b.rotation_period_days,
                'Período de rotação',
                0.001,
                1e8,
              ),
            }
          : {};
      const stellar =
        b.kind === 'black_hole' && (id === 'sun' || b.accretion || b.luminosity_solar != null)
          ? { luminosity_solar: 0 }
          : (b.kind === 'star' || compactKinds.includes(b.kind)) && b.luminosity_solar != null
            ? { luminosity_solar: validateNumber(b.luminosity_solar, 'Luminosidade solar', 0, 1e8) }
            : {};
      const exoplanet =
        b.kind === 'planet' && ['gas', 'rock'].includes(b.exoplanet_class)
          ? { exoplanet_class: b.exoplanet_class }
          : {};
      ids.add(id);
      return {
        ...collisions.validateBody(b),
        ...(b.composition != null ? { composition: lab.projectileComposition(b.composition) } : {}),
        ...exoplanet,
        ...stellar,
        ...(b.binary_companion ? { binary_companion: true } : {}),
        ...(b.kind === 'star' && b.giant_initial_mass != null
          ? {
              giant_initial_mass: validateNumber(
                b.giant_initial_mass,
                'Massa inicial da gigante',
                mass,
                600,
              ),
            }
          : {}),
        ...(b.brown_dwarf ? { brown_dwarf: true } : {}),
        ...(b.accretion != null ? { accretion: parseAccretion(b, mass, time) } : {}),
        ...(b.environment != null ? { environment: lab.validate(b.environment, time) } : {}),
        ...catalogFields,
        ...rotation,
        ...(b.parent != null ? { parent: String(b.parent).slice(0, 80) } : {}),
        id,
        name,
        mass,
        radius: validateNumber(b.radius, 'Raio', 0.001, 1e9),
        color: b.color,
        kind: b.kind,
        position: validateVector(b.position, 'Posição', 1e8),
        velocity: validateVector(b.velocity, 'Velocidade', 1e4),
      };
    });
    if (bodies.filter((b) => !b.catalog).length > 60)
      throw new Error('O cenário excede 60 corpos dinâmicos.');
    for (const b of bodies)
      if (b.parent && (!ids.has(b.parent) || b.parent === b.id))
        throw new Error('Corpo principal do satélite inválido.');
    advanceAccretion(bodies, time);
    const speed = validateSimulationSpeed(data.speed ?? 35);
    const epoch = data.epoch ?? '2000-01-01T12:00:00Z';
    if (
      typeof epoch !== 'string' ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(epoch) ||
      !Number.isFinite(Date.parse(epoch)) ||
      new Date(epoch).toISOString().replace('.000Z', 'Z') !== epoch
    )
      throw new Error('Data inicial inválida.');
    const collisionsEnabled = data.collisions ?? true;
    if (typeof collisionsEnabled !== 'boolean') throw new Error('Estado de colisões inválido.');
    let reference_frame = data.reference_frame ?? null;
    if (reference_frame !== null) {
      if (typeof reference_frame !== 'object' || Array.isArray(reference_frame))
        throw new Error('Referencial do cenário inválido.');
      reference_frame = {
        position: validateVector(reference_frame.position, 'Origem', 1e8),
        velocity: validateVector(reference_frame.velocity, 'Velocidade da origem', 1e4),
        time: validateNumber(reference_frame.time, 'Época da origem', 0, MAX_SCENARIO_DAYS),
      };
    }
    if (data.clock_version != null && data.clock_version !== 2)
      throw new Error('Versão do relógio inválida.');
    if (data.clock_version !== 2)
      for (const b of bodies)
        if (b.environment)
          migrateClock(
            b.environment,
            b.environment.civilization?.years || 0,
            time / DAYS_PER_JULIAN_YEAR,
          );
    const history = collisions.validate(data);
    const system_id = typeof data.system_id === 'string' ? data.system_id.slice(0, 80) : null;
    const interstellar = expeditions.validate(data.interstellar);
    const experiment = data.stellar_experiment;
    let stellar_experiment = null;
    if (experiment != null) {
      const { before, mode, activity, captured } = experiment;
      if (
        !before ||
        before.stellar_experiment != null ||
        typeof before.paused !== 'boolean' ||
        !['physical', 'free'].includes(mode) ||
        (activity !== null && !activities.includes(activity)) ||
        !Array.isArray(captured) ||
        captured.length > 1000 ||
        captured.some((name) => typeof name !== 'string' || name.length > 40)
      )
        throw new Error('Experimento estelar inválido.');
      const restored = parseScenario(before, { collisions, lab, expeditions });
      if (restored.system_id !== system_id || !restored.bodies.some((body) => body.id === 'sun'))
        throw new Error('Sistema de origem inválido.');
      const checkpoint = experiment.beforeBinaryImpact;
      let beforeBinaryImpact;
      if (checkpoint != null) {
        if (checkpoint.stellar_experiment != null || typeof checkpoint.paused !== 'boolean')
          throw new Error('Histórico da colisão binária inválido.');
        const prior = parseScenario(checkpoint, { collisions, lab, expeditions });
        if (prior.system_id !== system_id || prior.time > time || !stellarMembers(prior.bodies))
          throw new Error('Sistema estelar anterior inválido.');
        beforeBinaryImpact = { ...prior, version: 1, paused: checkpoint.paused };
      }
      const target = experiment.target ?? 'sun';
      if (target !== 'sun' && !bodies.some((body) => body.id === target && body.binary_companion))
        throw new Error('Estrela do experimento inválida.');
      stellar_experiment = {
        target,
        before: { ...restored, version: 1, paused: before.paused },
        beforeBinaryImpact,
        progress:
          experiment.progress === undefined ? undefined : stellarProgress(experiment.progress),
        mode,
        activity,
        captured: [...captured],
        blackHole: parseBlackHoleEncounter(experiment.blackHole),
        kilonova: parseKilonova(experiment, restored.time, time),
        supernova:
          experiment.supernova == null
            ? undefined
            : massBalance(
                validateNumber(
                  experiment.supernova.initialMass,
                  'Massa antes da supernova',
                  0.001,
                  600,
                ),
                experiment.supernova.intensity,
              ),
        encounter: parseEncounter(experiment.encounter),
      };
    }
    return {
      stellar_experiment,
      interstellar,
      system_id,
      bodies,
      time,
      speed,
      epoch,
      collisions: true,
      reference_frame,
      ...history,
      clock_version: 2,
      paused: stellar_experiment && typeof data.paused === 'boolean' ? data.paused : true,
    };
  }

  function parseKilonova(experiment, start, time) {
    const saved = experiment.kilonova;
    if (saved == null) return undefined;
    const emitted = validateNumber(saved.emitted, 'Data da quilonova', start, time);
    const report = kilonovaBalance(saved, emitted);
    if (
      saved.kind !== report.kind ||
      saved.remaining !== report.remaining ||
      experiment.mode !== 'free' ||
      experiment.activity ||
      experiment.supernova ||
      experiment.blackHole ||
      experiment.encounter
    )
      throw new Error('Relatório da quilonova inconsistente.');
    return report;
  }

  function parseAccretion(body, mass, time) {
    const { source, since, stream, disk } = body.accretion;
    if (body.kind !== 'black_hole' || typeof source !== 'string' || !source || source.length > 40)
      throw new Error('Origem da acreção inválida.');
    const supply = {
      source,
      since: validateNumber(since, 'Início da acreção', 0, time),
      ...(body.accretion.fed == null
        ? {}
        : {
            fed: validateNumber(body.accretion.fed, 'Matéria recebida', 0, 600),
            pending: validateNumber(body.accretion.pending ?? 0, 'Resíduo de massa', 0, 1e-12),
          }),
      stream: validateNumber(stream, 'Massa em trânsito', 0, mass),
      disk: validateNumber(disk, 'Massa no disco', 0, mass),
    };
    if (supply.stream + supply.disk >= mass)
      throw new Error('Massa insuficiente para o núcleo do buraco negro.');
    return supply;
  }

  function parseBlackHoleEncounter(report) {
    if (report == null) return undefined;
    const { name, outcome } = report;
    if (
      typeof name !== 'string' ||
      !name ||
      name.length > 40 ||
      !['capture', 'disruption', 'merger', 'flyby', 'escape'].includes(outcome)
    )
      throw new Error('Encontro com buraco negro inválido.');
    const periapsisKm = validateNumber(report.periapsisKm, 'Periastro', 0, 1e40);
    const thresholdKm = validateNumber(report.thresholdKm, 'Limite do encontro', 0.001, 1e40);
    const captured = validateNumber(report.captured, 'Massa capturada', 0, 600);
    const ejected = validateNumber(report.ejected, 'Massa em fuga', 0, 600);
    const passage = ['flyby', 'escape'].includes(outcome);
    if (
      passage !== periapsisKm > thresholdKm ||
      (passage && (captured || ejected)) ||
      (outcome !== 'disruption' && ejected) ||
      captured + ejected > 600
    )
      throw new Error('Balanço do encontro inválido.');
    return {
      name,
      outcome,
      periapsisKm,
      thresholdKm,
      captured,
      ejected,
      speedKms: validateNumber(report.speedKms, 'Velocidade do encontro', 0, 1e6),
    };
  }

  function parseEncounter(report) {
    if (report == null) return undefined;
    if (
      typeof report.name !== 'string' ||
      report.name.length > 40 ||
      typeof report.fragmented !== 'boolean'
    )
      throw new Error('Relatório estelar inválido.');
    const result = {
      name: report.name,
      fragmented: report.fragmented,
      distanceKm: validateNumber(report.distanceKm, 'Distância', 0, 1e10),
      incorporated: validateNumber(
        report.incorporated,
        'Massa incorporada',
        0,
        report.stellar == null ? 1 : 600,
      ),
      ejected: validateNumber(report.ejected, 'Massa ejetada', 0, 1),
      energy: validateNumber(report.energy, 'Energia', 0, 1e60),
    };
    if (report.stellar == null) return result;
    const { kind, speedKms, beforeK, afterK } = report.stellar;
    const hit = result.incorporated > 0;
    if (
      !['star', 'brown-dwarf'].includes(kind) ||
      result.fragmented ||
      result.ejected ||
      hit !== result.energy > 0 ||
      (!hit && beforeK !== afterK) ||
      (hit && kind === 'brown-dwarf' && !brownDwarfMass(result.incorporated))
    )
      throw new Error('Balanço da colisão estelar inválido.');
    return {
      ...result,
      stellar: {
        kind,
        speedKms: validateNumber(speedKms, 'Velocidade do encontro', 1, 1e9),
        beforeK: validateNumber(beforeK, 'Temperatura inicial', 0, 1e11),
        afterK: validateNumber(afterK, 'Temperatura do resultado', 0, 1e11),
      },
    };
  }

  /** @param {import('../../types/simulation').SimulationState} state
   * @param {import('../../types/commands').AddBody} data */
  function addBody(state, data) {
    const target = state.bodies.find((b) => b.id === data.replace && b.kind === 'planet');
    if (data.replace && !target) throw new Error('Escolha um planeta para substituir.');
    if (
      !target &&
      (state.bodies.length >= 1000 || state.bodies.filter((b) => !b.catalog).length >= 60)
    )
      throw new Error('Limite: 60 corpos dinâmicos e 1000 corpos totais.');
    const name = String(data.name || '')
      .trim()
      .slice(0, 40);
    if (!name) throw new Error('Informe um nome.');
    const mass = validateNumber(data.mass, 'Massa', 0, 3330000) * EARTH_MASS_IN_SOLAR_MASSES;
    const radius = validateNumber(data.radius, 'Raio', 0.001, 7000000);
    const kind = data.kind || 'planet';
    const tint = data.color || '#c0adff';
    if (
      ![
        'planet',
        'comet',
        'asteroid',
        'moon',
        'neutron_star',
        'black_hole',
        'pulsar',
        'magnetar',
      ].includes(kind) ||
      !isHexColor(tint)
    )
      throw new Error('Tipo ou cor inválido.');
    if (target) {
      if (kind === 'moon') throw new Error('Use um corpo principal para substituir um planeta.');
      state.bodies[state.bodies.indexOf(target)] = {
        id: target.id,
        name,
        mass,
        radius,
        color: tint,
        kind,
        position: [...target.position],
        velocity: [...target.velocity],
      };
      if (kind !== 'planet') state.bodies = state.bodies.filter((b) => b.parent !== target.id);

      return;
    }
    /** @type {(PhysicalBody & {id?:string}) | undefined} */
    let sun =
      kind === 'moon'
        ? state.bodies.find((b) => b.id === data.parent && b.kind === 'planet')
        : state.bodies.find((b) => b.id === 'sun');
    if (kind === 'moon' && (!sun || sun.mass <= 0))
      throw new Error('Escolha um planeta com massa positiva para a lua orbitar.');
    const hasPrimary = !!sun;
    if (!sun) {
      if (data.mode !== 'cartesian')
        throw new Error(
          'Sem o Sol, use posição e velocidade ou crie uma lua ao redor de um planeta.',
        );
      const frame = state.reference_frame;
      sun = {
        mass: 0,
        radius: 0,
        position: frame
          ? mapVector(frame.position, (v, k) => v + frame.velocity[k] * (state.time - frame.time))
          : [0, 0, 0],
        velocity: frame ? [...frame.velocity] : [0, 0, 0],
      };
    }
    let position;
    let velocity;
    if (data.mode === 'cartesian') {
      position = mapVector(
        validateVector(data.position, 'Posição', 10000),
        (x, k) => x + sun.position[k],
      );
      velocity = mapVector(
        validateVector(data.velocity, 'Velocidade', 10000),
        (x, k) => kmPerSecondToAuPerDay(x) + sun.velocity[k],
      );
    } else {
      if (data.mode && data.mode !== 'orbital') throw new Error('Modo de criação inválido.');
      if (!('a' in data) || !('e' in data)) throw new Error('Informe semieixo e excentricidade.');
      const a = validateNumber(data.a, 'Semieixo', kind === 'moon' ? 1e-8 : 0.05, 1000);
      const e = validateNumber(data.e, 'Excentricidade', 0, 0.9999);
      const minimum =
        kind === 'moon'
          ? (sun.radius + radius) / KM_PER_AU
          : Math.max(0.005, (sun.radius + radius) / KM_PER_AU);
      if (a * (1 - e) <= minimum)
        throw new Error(
          'A órbita cruza a superfície do corpo principal. Aumente a distância ou reduza a excentricidade.',
        );
      const inc = degreesToRadians(validateNumber(data.inclination ?? 0, 'Inclinação', 0, 180));
      const mean = degreesToRadians(validateNumber(data.phase ?? 0, 'Fase', 0, 360));
      let eccentric = e < 0.8 ? mean : Math.PI;
      for (let i = 0; i < 30; i++) {
        const correction =
          (eccentric - e * Math.sin(eccentric) - mean) / (1 - e * Math.cos(eccentric));
        eccentric -= correction;
        if (Math.abs(correction) < 1e-13) break;
      }
      const x = a * (Math.cos(eccentric) - e);
      const y = a * Math.sqrt(1 - e * e) * Math.sin(eccentric);
      const n = Math.sqrt((G * (sun.mass + mass)) / (a * a * a));
      const vx = (-a * n * Math.sin(eccentric)) / (1 - e * Math.cos(eccentric));
      const vy = (a * n * Math.sqrt(1 - e * e) * Math.cos(eccentric)) / (1 - e * Math.cos(eccentric));
      const node = degreesToRadians(validateNumber(data.node ?? 0, 'Nó ascendente', 0, 360));
      const arg = degreesToRadians(validateNumber(data.arg ?? 0, 'Argumento de periélio', 0, 360));
      const cO = Math.cos(node);
      const sO = Math.sin(node);
      const cw = Math.cos(arg);
      const sw = Math.sin(arg);
      const ci = Math.cos(inc);
      const si = Math.sin(inc);
      /** @type {Vector3} */
      const u = [cO * cw - sO * sw * ci, sO * cw + cO * sw * ci, sw * si];
      /** @type {Vector3} */
      const v = [-cO * sw - sO * cw * ci, -sO * sw + cO * cw * ci, cw * si];
      position = mapVector(u, (value, k) => sun.position[k] + x * value + y * v[k]);
      velocity = mapVector(u, (value, k) => sun.velocity[k] + vx * value + vy * v[k]);
    }
    if (
      hasPrimary &&
      Math.hypot(...position.map((x, k) => x - sun.position[k])) <= (sun.radius + radius) / KM_PER_AU
    )
      throw new Error('O novo corpo sobrepõe o corpo principal. Aumente a distância.');
    const id =
      globalThis.crypto?.randomUUID?.() ||
      `body-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    state.bodies.push({
      ...(kind === 'moon' ? { parent: sun.id } : {}),
      id,
      name,
      mass,
      radius,
      color: tint,
      kind,
      position,
      velocity,
    });
  }

  /** @import {SimulationState, CelestialBody} from '../../types/simulation' */
  /** @param {SimulationState} state
   * @param {CelestialBody} source
   * @param {CelestialBody} target
   * @param {number} available
   * @param {(moon:CelestialBody)=>number} rotationPeriod */
  function releaseMoons(state, source, target, available, rotationPeriod) {
    // Only the selected projectile moves. Release its moons at their current
    // inertial positions and velocities before changing the projectile's frame.
    const moons = state.bodies.filter(
      (b) => b.parent === source.id && b !== target && b.kind === 'moon' && !b.debris && !b.stream,
    );
    const released = [];
    const catalogMoons = moons.filter((b) => b.catalog);
    // Large systems (e.g. Saturn) exceed the dynamic body limit. Keep bound
    // moons on heliocentric ellipses and reserve dynamic slots for escapees.
    const sun = state.bodies.find((b) => b.id === 'sun');
    const useSolarOrbits = catalogMoons.length > available && sun;
    const solarOrbits = new Map();
    for (const moon of catalogMoons) {
      const orbit =
        useSolarOrbits &&
        !moon.impact_origin &&
        catalogOrbit(
          mapVector(moon.position, (x, k) => x - sun.position[k]),
          mapVector(moon.velocity, (v, k) => v - sun.velocity[k]),
          G * sun.mass,
          state.time,
        );
      if (orbit) solarOrbits.set(moon, orbit);
      else released.push(moon);
    }
    if (released.length > available)
      throw new Error('Não há espaço para liberar as luas do projétil.');
    for (const moon of moons) delete moon.parent;
    for (const [moon, orbit] of solarOrbits) {
      moon.rotation_period_days = rotationPeriod(moon);
      moon.parent = 'sun';
      moon.kepler = orbit;
    }
    if (target.parent === source.id) delete target.parent;
    return released;
  }

  /** @param {SimulationState} state
   * @param {import('../../types/commands').CommandData['collision-launch']} data
   * @param {{lab: {rotationProfile(body: CelestialBody): {period: number}}, updateCatalog(): void}} services */
  function launchCollision(state, data, { lab, updateCatalog }) {
    const target = state.bodies.find((b) => b.id === data.target);
    const source = state.bodies.find((b) => b.id === data.source);
    if (
      !target ||
      !source ||
      target === source ||
      !['planet', 'moon'].includes(target.kind) ||
      !['planet', 'moon', 'asteroid', 'comet'].includes(source.kind) ||
      source.debris ||
      source.stream ||
      target.mass <= 0 ||
      source.mass <= 0 ||
      source.mass > target.mass
    )
      throw new Error('Escolha um alvo maior e um projétil diferente, ambos com massa.');
    const speed = kmPerSecondToAuPerDay(validateNumber(data.speed ?? 12, 'Velocidade', 1, 100));
    const angle = degreesToRadians(validateNumber(data.angle ?? 25, 'Ângulo', 0, 65));
    const available =
      60 -
      state.bodies.filter((b) => !b.catalog).length -
      Number(!!source.catalog) -
      Number(!!target.catalog);
    if (state.bodies.length > 974 || available < 0)
      throw new Error('Não há espaço para o experimento e seus detritos.');
    updateCatalog();

    const released = releaseMoons(
      state,
      source,
      target,
      available,
      (moon) => lab.rotationProfile(moon).period,
    );
    const distance = ((target.radius + source.radius) * 1.6) / KM_PER_AU;
    for (const b of [source, target, ...released]) {
      if (b.catalog) b.rotation_period_days = lab.rotationProfile(b).period;
      delete b.catalog;
      delete b.kepler;
      delete b.tidal_heating;
    }
    source.position = mapVector(target.position, (x, k) => x + (k === 0 ? distance : 0));
    source.velocity = mapVector(
      target.velocity,
      (x, k) => x + speed * (k === 0 ? -Math.cos(angle) : k === 1 ? Math.sin(angle) : 0),
    );
    source.parent = target.id;
    // A local projectile must not trigger a world-scale debris disk just
    // because it was selected from the list of existing bodies.
    source.disruptive =
      ['planet', 'moon'].includes(source.kind) || source.radius >= target.radius * 0.08;
    state.collisions = true;
    state.paused = false;
    state.speed = 0.1;
  }

  /** @param {SimulationState} state
   * @param {string} id */
  function launchDemoImpact(state, id) {
    const planet = state.bodies.find((b) => b.id === id && b.kind === 'planet' && b.mass > 0);
    if (!planet) throw new Error('Escolha um planeta para testar o impacto.');
    if (state.bodies.filter((b) => !b.catalog).length >= 60 || state.bodies.length >= 1000)
      throw new Error('Limite de corpos atingido.');
    const distance = Math.max(planet.radius * 6, 200000) / KM_PER_AU;
    state.bodies.push({
      id:
        globalThis.crypto?.randomUUID?.() ||
        `demo-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      name: 'Asteroide de teste',
      kind: 'asteroid',
      parent: id,
      mass: EARTH_MASS_IN_SOLAR_MASSES * 1e-8,
      radius: 10,
      color: '#ffb078',
      position: [planet.position[0] + distance, planet.position[1], planet.position[2]],
      velocity: [
        planet.velocity[0] - kmPerSecondToAuPerDay(20),
        planet.velocity[1],
        planet.velocity[2],
      ],
    });
    state.collisions = true;
    state.paused = false;
    state.speed = 0.1;
  }

  /** @import {SimulationState, SavedScenario, InitialState} from '../types/simulation' */
  /** @import {SimulationCommand, CommandData} from '../types/commands' */
  /** @typedef {{percent:number,time:number}} TimeProgress */
  /* Standalone browser engine: adaptive Velocity Verlet. */

  /**
   * @param {object} dependencies
   * @param {() => InitialState} dependencies.initialState
   * @param {typeof import('../domain/planets/lab.js').lab} dependencies.lab
   * @param {typeof import('../domain/collisions/collisions.js').collisions} dependencies.collisions
   * @param {typeof import('../domain/planets/lab.js').interstellar} dependencies.interstellar
   * @param {() => number} dependencies.nowMilliseconds
   */
  function createSimulation({
    initialState,
    lab,
    collisions,
    interstellar: expeditions,
    nowMilliseconds,
  }) {
    class LocalSimulation {
      constructor() {
        /** @type {SimulationState} */
        this.state;
        /** @type {(state: SimulationState, seconds:number) => number} */
        this.playbackSpeed;
        /** @type {((bodies: SimulationState['bodies'], timeDays: number) => void) | undefined} */
        this.onPlaybackStep = undefined;
        /** @type {(progress: TimeProgress) => void} */
        this.onTimeProgress;
        /** @type {((metric:string, milliseconds:number) => void) | undefined} */
        this.recordTiming = undefined;
        this.tideSettings = { ...collisions?.tideSettings };
        this.reset();
      }

      reset() {
        this.state = Object.assign(cloneJson(initialState()), {
          interstellar: expeditions.fresh(),
          collisions: true,
          events: [],
          collision_count: 0,
          clock_version: 2,
        });
        const today = new Date();
        this.state.epoch = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()))
          .toISOString()
          .replace('.000Z', 'Z');
        this.state.engine = 'N-corpos + luas keplerianas';
        this.referenceEnergy = this.energy();
        this.last = nowMilliseconds();
      }

      energy() {
        return totalEnergy(this.state.bodies);
      }
      acceleration() {
        return accelerationsFor(this.state.bodies);
      }

      /** @param {number} days
       * @param {LocalSimulation['onPlaybackStep']} [onStep] */
      advance(days, onStep) {
        if (!this.recordTiming) return integrate(this, days, lab, collisions, onStep);
        const start = nowMilliseconds();
        const result = integrate(this, days, lab, collisions, onStep);
        this.recordTiming('physics', nowMilliseconds() - start);
        return result;
      }
      /** @param {number} days */
      advanceLabDays(days) {
        // Um lote de 1.600 passos pode cobrir menos de um dia em órbitas
        // muito curtas. Só o avanço explícito da bancada pede novos lotes.
        // Limitar também o trabalho quadrático quando há muitos pares.
        const count = this.state.bodies.filter((body) => !body.catalog).length;
        const batches = this.state.stellar_experiment
          ? Math.max(1, Math.floor(64 * (8 / Math.max(8, count)) ** 2))
          : 1;
        let remaining = days;
        for (let i = 0; i < batches && remaining > 1e-10; i++) {
          const elapsed = this.advance(remaining);
          if (elapsed <= 1e-12) break;
          remaining -= elapsed;
        }
      }
      jumpOrbits(days, landings) {
        return jumpOrbits(this, days, landings);
      }
      /** @param {number} years
       * @param {(progress: TimeProgress) => void} [onProgress] */
      advanceYears(years, onProgress) {
        const steps = this.advanceYearSteps(years);
        let step;
        do {
          step = steps.next();
          if (step.done === false && step.value.percent % 10 === 0) onProgress?.(step.value);
        } while (!step.done);
        return step.value;
      }
      advanceYearSteps(years) {
        return advanceYearSteps(this, years, lab, nowMilliseconds);
      }
      async replayYears(path, data, onFrame) {
        if (path !== 'time-jump' && !(path === 'lab-action' && data.action === 'game_evolve'))
          throw new Error('Reprodução de tempo inválida.');
        const years = validateNumber(data.years, 'Anos do sistema', 1, 10000000);
        const previousTime = this.state.time;
        const run = async () => {
          for (const progress of this.advanceYearSteps(years)) {
            const frame = cloneJson(this.state);
            expeditions.update(frame, frame.time - previousTime);
            await onFrame({ progress, state: frame });
          }
        };
        try {
          if (path === 'lab-action') await lab.apply(this.state, data, run);
          else await run();
          expeditions.update(this.state, this.state.time - previousTime);
          this.edit();
          this.state.energy_error = this.referenceEnergy
            ? Math.abs((this.energy() - this.referenceEnergy) / this.referenceEnergy)
            : 0;
          this.last = nowMilliseconds();
          return cloneJson(this.state);
        } finally {
          this.last = nowMilliseconds();
        }
      }
      static placeSatellite(body, parent, time) {
        return placeSatellite(body, parent, time);
      }

      updateCatalog(landings) {
        return updateCatalog(this.state, landings, collisions);
      }

      /** @param {CommandData['add']} data */
      add(data) {
        addBody(this.state, data);
        if (this.state.stellar_experiment) lab.trackStellarWorlds(this.state);
        this.edit();
      }

      edit() {
        this.state.revision++;
        this.referenceEnergy = this.energy();
      }

      stellarEdit(change) {
        // Os comandos substituem os vetores e podem editar o centro no lugar.
        // Conservar também a leitura imediatamente anterior à segunda intervenção.
        const previous = this.state.bodies.map((body) => ({ ...body }));
        change();
        lab.trackStellarWorlds(this.state, previous);
        this.edit();
      }

      /** @param {SavedScenario} data */
      load(data) {
        const restored = parseScenario(data, { collisions, lab, expeditions });
        // Experimentos antigos conservam a temperatura registrada. A medição
        // de energia começa na data salva, sem reconstruir um passado incerto.
        if (restored.stellar_experiment) lab.trackStellarWorlds(restored);
        Object.assign(this.state, restored);
        this.updateCatalog();
        this.edit();
      }

      /** @param {CommandData['collision-launch']} data */
      launchCollision(data) {
        launchCollision(this.state, data, { lab, updateCatalog: () => this.updateCatalog() });
        this.edit();
      }
      demoImpact(id) {
        launchDemoImpact(this.state, id);
        this.edit();
      }

      /** @param {SimulationCommand} args
       * @returns {SimulationState} */
      request(...args) {
        const [path, data] = args;
        const now = nowMilliseconds();
        const elapsed = Math.min((now - this.last) / 1000, 0.15);
        this.last = now;
        const previousTime = this.state.time;
        switch (path) {
          case 'state': {
            // A view may slow playback without changing the saved/manual speed or
            // the shared physical clock. Explicit steps and time jumps bypass it.
            const requested =
              this.playbackSpeed?.(this.state, Math.max(0, elapsed)) ?? this.state.speed;
            const speed = Number.isFinite(requested)
              ? Math.max(0, Math.min(this.state.speed, requested))
              : this.state.speed;
            if (!this.state.paused) {
              let remaining = Math.max(0, elapsed) * speed;
              // Em grupos pequenos, órbitas de cinco dias exigem cerca de
              // 1.500 passos por mês. Limitar a cinco lotes por atualização
              // (150 ms a 1.000 dias/s), sem aumentar o passo da física.
              const batches = this.state.bodies.length <= 8 ? Math.ceil(remaining / 30) : 1;
              for (let i = 0; i < batches && remaining > 1e-10; i++) {
                const advanced = this.advance(remaining, this.onPlaybackStep);
                if (advanced <= 1e-12) break;
                remaining -= advanced;
              }
            }
            break;
          }
          case 'control': {
            const controls = data ?? {};
            const speed =
              'speed' in controls ? validateSimulationSpeed(controls.speed) : this.state.speed;
            if ('paused' in controls && typeof controls.paused !== 'boolean')
              throw new Error('Estado de pausa inválido.');
            this.state.speed = speed;
            if ('paused' in controls) this.state.paused = controls.paused;
            break;
          }
          case 'campaign-start':
            expeditions.startCampaign(this.state);
            this.edit();
            break;
          case 'sector-conquer':
            expeditions.conquer(this.state, data);
            this.edit();
            break;
          case 'interstellar-build':
            expeditions.build(this.state, data);
            this.edit();
            break;
          case 'interstellar-launch':
            expeditions.launch(this.state, data);
            this.edit();
            break;
          case 'supernova':
            this.stellarEdit(() => explodeStar(this.state, data));
            break;
          case 'kilonova':
            this.stellarEdit(() => mergeNeutronStars(this.state, data));
            break;
          case 'stellar-launch':
            this.stellarEdit(() => launchAtStar(this.state, data));
            break;
          case 'black-hole-encounter':
            this.stellarEdit(() => encounterBlackHole(this.state, data));
            break;
          case 'stellar':
            this.stellarEdit(() => applyStellarExperiment(this.state, data));
            break;
          case 'stellar-binary':
            this.stellarEdit(() => createStellarBinary(this.state, data));
            break;
          case 'stellar-binary-impact': {
            const days = directBinaryImpact(this.state);
            this.edit();
            // Limitar o trabalho síncrono em pares muito abertos. A margem acomoda
            // o erro da aproximação radial e a integração resolve o contato real.
            this.advanceLabDays(Math.min(30, days * 1.002 + 1e-8));
            break;
          }
          case 'stellar-undo':
            undoStellarExperiment(this.state);
            this.edit();
            break;
          case 'lab-open': {
            const body = this.state.bodies.find((b) => b.id === data.target);
            if (!body) throw new Error('Corpo não encontrado.');
            lab.ensure(body, this.state);
            break;
          }
          case 'lab-action':
            lab.apply(this.state, data, (years) => this.advanceYears(years, this.onTimeProgress));
            this.edit();
            break;
          case 'time-jump':
            this.advanceYears(
              validateNumber(data.years, 'Anos do sistema', 1, 10000000),
              this.onTimeProgress,
            );
            this.edit();
            break;
          case 'lab-step':
            this.advanceLabDays(validateNumber(data.days, 'Dias', 0.01, 365));
            break;
          case 'collision-launch':
            this.launchCollision(data);
            break;
          case 'impact-demo':
            this.demoImpact(data.target);
            break;
          case 'add':
            this.add(data);
            break;
          case 'remove': {
            if (data.id === 'sun') {
              const sun = this.state.bodies.find((b) => b.id === 'sun');
              if (sun)
                this.state.reference_frame = {
                  position: [...sun.position],
                  velocity: [...sun.velocity],
                  time: this.state.time,
                };
            }
            if (!this.state.bodies.some((b) => b.id === data.id))
              throw new Error('Corpo não encontrado.');
            const removed = new Set([data.id]);
            if (data.id === 'sun') {
              for (const b of this.state.bodies) if (b.parent === 'sun') delete b.parent;
            } else
              for (let i = 0; i < this.state.bodies.length; i++)
                for (const b of this.state.bodies) if (removed.has(b.parent)) removed.add(b.id);
            this.state.bodies = this.state.bodies.filter((b) => !removed.has(b.id));
            this.edit();
            break;
          }
          case 'tides': {
            const settings = { ...this.tideSettings, ...data };
            this.tideSettings = {
              rigidity: validateNumber(settings.rigidity, 'Rigidez', 0.1, 10),
              maxStretch: validateNumber(settings.maxStretch, 'Alongamento', 0.01, 0.6),
              startRadii: validateNumber(settings.startRadii, 'Início da maré', 2.1, 10),
            };
            break;
          }
          case 'resume':
            // Internal handoff between engines. Legacy imports open paused.
            this.load(data);
            this.state.paused = data.paused;
            this.state.engine = data.engine;
            break;
          case 'reset':
            this.reset();
            break;
          case 'load':
            this.load(data);
            break;
          default:
            throw new Error('Operação desconhecida.');
        }
        expeditions.update(
          this.state,
          ['load', 'resume', 'reset', 'stellar-undo'].includes(path)
            ? 0
            : this.state.time - previousTime,
        );
        this.state.energy_error = this.referenceEnergy
          ? Math.abs((this.energy() - this.referenceEnergy) / this.referenceEnergy)
          : 0;
        if (!this.recordTiming) return cloneJson(this.state);
        const start = nowMilliseconds();
        const snapshot = cloneJson(this.state);
        this.recordTiming('copy', nowMilliseconds() - start);
        return snapshot;
      }
    }
    LocalSimulation.driftConic = driftConic;
    return LocalSimulation;
  }

  window.OrbitaLocalSimulation = createSimulation({
    initialState: () => window.ORBITA_INITIAL,
    lab: window.OrbitaLab,
    collisions: window.OrbitaCollisions,
    interstellar: window.OrbitaInterstellar,
    nowMilliseconds: () => performance.now(),
  });

})();
