import { getLab } from '../../infrastructure/browser/services.js';
import { profile } from './profiles.js';
import { surfaceToWorld } from './coordinates.js';

function surfaceFlood(body, metrics) {
  const area = 4 * Math.PI * (body.radius * 1000) ** 2;
  const baseline = Math.min(1, (body.environment?.base_water_liters || 0) / 1000 / (area * 3800));
  return Math.max(0, Math.min(1, (metrics.coverage - baseline) / Math.max(1e-9, 1 - baseline)));
}
function surfaceClimate(body) {
  const metrics = getLab()?.analyse(body, { time: 0, bodies: [] });
  const water = metrics?.supported && !metrics.pending ? surfaceFlood(body, metrics) : 0;
  return [water, metrics?.ice_coverage || 0, civilizationAppearance(body, metrics).vegetation];
}
function civilizationAppearance(body, metrics) {
  const environment = body.environment;
  const civilization = environment?.civilization;
  if (!civilization)
    return { vegetation: body.name === 'Terra' ? 1 : 0, cities: 0, dust: 0, damage: 0 };
  const m = metrics ?? getLab()?.analyse(body, { time: 0, bodies: [] });
  const wet =
    m && !m.pending
      ? Math.min(1, m.liquid_liters / Math.max(1, 4 * Math.PI * (body.radius * 1000) ** 2 * 10000))
      : 0;
  const temperature = Math.exp(
    -((Math.max(0, Math.abs((environment.temperature_k || 288) - 288) - 10) / 55) ** 2),
  );
  const population = Math.min(1, Math.sqrt(Math.max(0, civilization.population) / 1.6e10));
  const technology = Math.max(0, Math.min(1, (civilization.technology - 1) / 4));
  const artificial = environment.model === 'giant' ? civilization.habitats : 1;
  return {
    vegetation: Math.min(1, civilization.biosphere * wet * temperature),
    cities: population * technology * (1 - civilization.infrastructure_damage) * artificial,
    dust: (environment.impact_dust || 0) * (1 - Math.exp(-environment.dry_pressure_bar / 0.05)),
    damage: civilization.infrastructure_damage || 0,
  };
}
function blendView(from, to, seconds) {
  if (!from) return { ...to, center: [...to.center], moving: false };
  const amount = 1 - Math.exp(-Math.max(0, Math.min(0.25, seconds)) / 0.24);
  const angle = Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw));
  const view = {
    yaw: from.yaw + angle * amount,
    pitch: from.pitch + (to.pitch - from.pitch) * amount,
    zoom: Math.exp(Math.log(from.zoom) + (Math.log(to.zoom) - Math.log(from.zoom)) * amount),
    radius: from.radius + (to.radius - from.radius) * amount,
    center: from.center.map((v, k) => v + (to.center[k] - v) * amount),
  };
  const error =
    Math.abs(angle) +
    Math.abs(to.pitch - view.pitch) +
    Math.abs(Math.log(to.zoom / view.zoom)) +
    Math.abs(to.radius - view.radius) / 100 +
    Math.hypot(...view.center.map((v, k) => v - to.center[k]));
  return error < 0.0005
    ? { ...to, center: [...to.center], moving: false }
    : { ...view, moving: true };
}

function homeView(body, time = 0) {
  const p = profile(body);
  if (p.ringCount) return { yaw: 0.35, pitch: 1.1, zoom: 1 };
  // Cross the near arc over the globe while keeping the northern jet in view.
  if (p.type === 4) return { yaw: 0.62, pitch: 0.77, zoom: 1 };
  if (p.type === 7) return { yaw: 0.76, pitch: -0.22, zoom: 1 };
  let feature = null;
  if (p.type === 17 || p.type === 18) feature = [Math.PI / 2, 0.16];
  else if (p.type === 3 && p.style === -2) {
    const phase = (p.seed * 0.7548777) % 1;
    feature = [phase * 2 * Math.PI + 0.19, 0.13 + 0.38 * phase];
  } else if (p.type === 3) feature = [-1, -0.18];
  else if (p.type === 5) feature = [0.55, -0.13];
  else if (p.type === 8) feature = [0.9, -0.15];
  else if (p.type === 2 && p.seed === 0) feature = [0.15, 0.12];
  else if (p.type === 13 && p.style === 3) feature = [0.4, -0.75];
  if (!feature) return { yaw: 0.35, pitch: 0.28, zoom: 1 };
  const [lon, lat] = feature;
  const world = surfaceToWorld(
    body,
    [Math.cos(lon) * Math.cos(lat), Math.sin(lon) * Math.cos(lat), Math.sin(lat)],
    time,
  );
  return {
    yaw: Math.atan2(world[0], world[1]),
    pitch: Math.asin(Math.max(-1, Math.min(1, world[2]))),
    zoom: 1,
  };
}

export { surfaceFlood, civilizationAppearance, surfaceClimate, homeView, blendView };
