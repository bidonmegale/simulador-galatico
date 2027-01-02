import {
  DAYS_PER_JULIAN_YEAR,
  G,
  degreesToRadians,
  SOLAR_RADIUS_KM,
} from '../../core/physics/units.js';

// Condições iniciais em coordenadas de Jacobi. A integração usa a gravidade mútua.
// O período observado fixa o semieixo sem arredondá-lo a milhares de UA.
export function centauriOrbit(system, inner, hostMass = 0) {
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

export function centauriBodies(system, localBodies, catalog, year) {
  return multipleBodies(system, year, localBodies, catalog);
}

// Um registro do mapa pode representar o grupo inteiro. Alfa Centauri conserva
// as três entradas históricas e o cenário planetário no baricentro de C.
export function multipleBodies(system, year, localBodies = undefined, catalog = undefined) {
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
