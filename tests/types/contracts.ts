// Estes exemplos só passam pelo compilador. Cada erro esperado deve ser detectado pelo TypeScript.
import { createSimulation } from '../../src/application/simulation.js';
import { accelerationsFor } from '../../src/core/physics/gravity.js';
import { PlanetRenderer } from '../../src/rendering/planets/planet-renderer.js';
import type {
  SimulationState,
  CelestialBody,
  GalaxyState,
  PlanetEnvironment,
  Civilization,
  CollisionEvent,
  Vector3,
} from '../../src/types/simulation';

declare const simulation: InstanceType<ReturnType<typeof createSimulation>>;
declare const renderer: PlanetRenderer;
declare const context: CanvasRenderingContext2D;
const state: SimulationState = simulation.request('state');
const body: CelestialBody = state.bodies[0];
const acceleration: Vector3 = accelerationsFor(state.bodies)[0];
const galaxy: GalaxyState = state.interstellar;
const event: CollisionEvent = state.events[0];
declare const environment: PlanetEnvironment;
declare const civilization: Civilization;
simulation.request('load', state);
simulation.request('reset');
simulation.request('lab-action', { target: body.id, action: 'game_evolve', years: 25 });
simulation.request('collision-launch', { target: body.id, source: 'moon-301' });
renderer.draw(context, body, 0, 0, 120, { zoom: 2, time: state.time });

// @ts-expect-error Um corpo precisa de três coordenadas.
body.position = [0, 0];
// @ts-expect-error Nem mesmo uma massa em texto numérico entra na física.
accelerationsFor([{ ...body, mass: '1' }]);
// @ts-expect-error O relógio usa anos para saltos.
simulation.request('time-jump', { days: 10 });
// @ts-expect-error Não há nome de comando livre.
simulation.request('teleport');
// @ts-expect-error O alvo sozinho não identifica o projétil.
simulation.request('collision-launch', { target: body.id });
// @ts-expect-error A remoção exige um identificador.
simulation.request('remove');
// @ts-expect-error Um experimento precisa de uma ação válida.
simulation.request('lab-action', { target: body.id, action: 'unknown' });
// @ts-expect-error Ângulo de câmera em radianos.
renderer.draw(context, body, 0, 0, 120, { yaw: '30°' });
// @ts-expect-error Temperatura em kelvin.
environment.temperature_k = '300 K';
// @ts-expect-error A população é numérica.
civilization.population = 'muitos';
// @ts-expect-error Missões possuem estados de voo definidos.
galaxy.missions[0].status = 'lost';
// @ts-expect-error Eventos de colisão usam o discriminador collision.
event.type = 'reset';

simulation.request('add', { name: 'Teste', mass: 1, radius: 6371, a: 1, e: 0 });
simulation.request('add', {
  name: 'Teste',
  mass: 1,
  radius: 6371,
  mode: 'cartesian',
  position: [1, 0, 0],
  velocity: [0, 30, 0],
});
// @ts-expect-error Uma órbita cartesiana exige velocidade.
simulation.request('add', {
  name: 'Teste',
  mass: 1,
  radius: 6371,
  mode: 'cartesian',
  position: [1, 0, 0],
});
// @ts-expect-error O laboratório exige longitude e latitude juntas.
simulation.request('lab-action', {
  target: body.id,
  action: 'meteor',
  diameter_km: 1,
  density: 3000,
  speed_kms: 10,
  latitude_deg: 45,
});

simulation.request('load', { version: 1, bodies: [], time: 0 });
// @ts-expect-error O carregador só aceita a versão 1.
simulation.request('load', { version: 2, bodies: [], time: 0 });
