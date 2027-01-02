import { stellarMembers, stellarSystem, tripleOrbitView } from '../../domain/stars/stellar-pair.js';
import { planetaryViews } from './stellar-views.js';
import { getExoplanets, getStarCatalog } from '../../infrastructure/browser/services.js';
import { centauriBodies } from '../../domain/stars/centauri.js';
import { DAYS_PER_JULIAN_YEAR, MILLISECONDS_PER_DAY } from '../../core/physics/units.js';

// A chave histórica de Próxima também identifica o destino do trio. Os
// arquivos e visitas anteriores são carregados como estavam, sem reinicializar corpos.
export function createDestination(exoplanets, id, epoch, catalog) {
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

export function isCentauri(snapshot) {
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

export function stellarViewSystem(snapshot) {
  const system = stellarSystem(snapshot.bodies);
  if (system?.stars.length !== 3) return system;
  if (!isCentauri(snapshot) && getExoplanets()?.get(snapshot.system_id)?.planet_host !== 'C')
    return system;
  const local = planetaryViews(system, snapshot.bodies).get(system.stars[2].id);
  return local ? { ...tripleOrbitView(system, local.planets), tertiaryHost: local.host } : system;
}

export function systemNavigationSpeed(session) {
  return stellarMembers(session.snapshot?.bodies ?? []) ? 400 : 35;
}
