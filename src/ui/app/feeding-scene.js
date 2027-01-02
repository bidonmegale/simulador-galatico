import { G, KM_PER_AU, kmPerSecondToAuPerDay } from '../../core/physics/units.js';
import { planetaryFeeding, stellarFeeding } from '../../domain/stars/stellar-feeding.js';
import { stellarMembers } from '../../domain/stars/stellar-pair.js';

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
export function sceneFlows(snapshot, stars = null, draft = false) {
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
export function feedingFrame(flows, camera, navigation, scene) {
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
