import { entryAtmosphere } from '../../domain/planets/atmospheric-entry.js';
import {
  auPerDayToKmPerSecond,
  DAYS_PER_JULIAN_YEAR,
  KM_PER_AU,
} from '../../core/physics/units.js';
import { getLab, getLabProfiles } from '../../infrastructure/browser/services.js';
import { randomImpact } from './vectors.js';

function visualNow() {
  return globalThis.performance?.now?.() || 0;
}
function craterHeat(body, crater, time) {
  if (crater.material && getLab()?.impactState)
    return getLab().impactState(body, crater, time).heat;
  const elapsed = Math.max(
    0,
    time - crater.time,
    crater.game_years == null
      ? 0
      : ((body.environment?.civilization?.years ?? crater.game_years) - crater.game_years) *
          DAYS_PER_JULIAN_YEAR,
  );
  return Math.exp(-elapsed / 10) * Math.min(1, crater.energy_j / 1e24);
}
function glowDisc(context, x, y, r, alpha, hot = true) {
  const glow = context.createRadialGradient(x, y, 0, x, y, Math.max(0.1, r));
  glow.addColorStop(0, `rgba(255,${hot ? 242 : 156},${hot ? 202 : 74},${Math.min(1, alpha)})`);
  glow.addColorStop(0.23, `rgba(255,151,51,${alpha * 0.65})`);
  glow.addColorStop(0.6, `rgba(235,61,17,${alpha * 0.23})`);
  glow.addColorStop(1, 'rgba(130,24,9,0)');
  context.fillStyle = glow;
  context.fillRect(x - r, y - r, r * 2, r * 2);
}
// Isothermal atmosphere for the entry visual. Heights in km, speed in km/s.
function entryStrength(body, altitude, speed) {
  const air = entryAtmosphere(body, body.environment || getLabProfiles()?.[body.name]);
  if (!air || !(speed > 0)) return 0;
  const density = air.density * Math.exp(-Math.max(0, altitude) / air.scaleHeightKm);
  // Comprimir o brilho para tornar visível o início da entrada no ar rarefeito.
  const heating = Math.sqrt(density / 1.225) * (speed / 20) ** 2;
  return -Math.expm1(-1.8 * Math.cbrt(heating));
}
function incomingStrength(body, meteor) {
  const distance = Math.hypot(...meteor.position.map((v, k) => v - body.position[k])) * KM_PER_AU;
  const speed = auPerDayToKmPerSecond(
    Math.hypot(...meteor.velocity.map((v, k) => v - body.velocity[k])),
  );
  return entryStrength(body, distance - body.radius - meteor.radius, speed);
}
function projectileMix(source) {
  const mix = source?.composition;
  return [
    (mix?.water ?? (source?.kind === 'comet' ? 70 : 0)) / 100,
    (mix?.metal ?? (source?.kind === 'comet' ? 5 : 0)) / 100,
  ];
}
// O eixo x local aponta para trás. Reutilizar o perfil radial em elipses
// evita contornos duros sem aplicar filtros de desfoque ao quadro inteiro.
function plasmaProfile(context, center, edge) {
  const profile = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  profile.addColorStop(0, center);
  profile.addColorStop(0.42, edge + '85');
  profile.addColorStop(0.75, edge + '20');
  profile.addColorStop(1, edge + '00');
  return profile;
}

function plasmaCloud(context, profile, x, y, length, width, opacity, angle = 0) {
  context.save();
  context.translate(x, y);
  if (angle) context.rotate(angle);
  context.scale(length, width);
  context.globalAlpha *= opacity;
  context.fillStyle = profile;
  context.fillRect(-1, -1, 2, 2);
  context.restore();
}

function drawPlasmaWake(context, length, now, reduced, icy, metallic) {
  const gas = plasmaProfile(context, icy ? '#78dfff' : '#ff9635', icy ? '#398aff' : '#ff4010');
  const fire = plasmaProfile(context, icy ? '#efffff' : '#fffbd6', icy ? '#86ecff' : '#ffbc42');
  // Uma base colorida mantém o rastro visível também sobre nuvens claras.
  plasmaCloud(context, gas, length * 0.42, 0, length * 0.52, 2.25, 0.72);
  context.globalCompositeOperation = 'lighter';
  plasmaCloud(context, gas, length * 0.31, 0, length * 0.4, 3.2, 0.36);
  plasmaCloud(context, fire, length * 0.25, 0, length * 0.34, 1.15, 0.78);

  if (!reduced) {
    // Cada porção de gás se alarga e perde energia ao se afastar da rocha.
    // Usar o tempo absoluto mantém o movimento independente da taxa de quadros.
    for (let i = 0; i < 28; i++) {
      const age = (i / 28 + now / 720) % 1;
      const drift = Math.sin(13 * age - now / 95) * 0.48 + randomImpact(i) * 2 - 1;
      const spread = (0.32 + age * (icy ? 2.3 : 1.65)) * drift;
      const width = (0.48 + randomImpact(i + 30)) * (0.55 + age);
      const opacity = Math.sin(Math.PI * age) * (1 - age);
      plasmaCloud(context, gas, length * age, spread, length * 0.17, width, opacity * 0.65);
    }
    for (let i = 0; i < 14; i++) {
      const age = (randomImpact(i) + now / (380 + 310 * randomImpact(i + 20))) % 1;
      const side = randomImpact(i + 50) * 2 - 1;
      const scatter = side * (0.85 + 4 * age);
      const lag = length * age * (0.5 + 0.45 * randomImpact(i + 70));
      const intensity = Math.sin(Math.PI * age);
      plasmaCloud(
        context,
        fire,
        lag,
        scatter,
        0.24 + intensity * 0.8,
        0.16,
        intensity * 0.9,
        side * 0.26,
      );
    }
  }

  // Núcleo estreito com ponta translúcida e frente arredondada.
  const core = context.createLinearGradient(0, 0, length, 0);
  core.addColorStop(0, '#fffff9');
  core.addColorStop(0.18, icy ? '#b4faffed' : metallic ? '#fff3b5ed' : '#ffc16dd9');
  core.addColorStop(0.48, icy ? '#4cbfff66' : '#f7612c63');
  core.addColorStop(1, icy ? '#425fff00' : '#a22d1500');
  context.fillStyle = core;
  context.beginPath();
  context.moveTo(0, -0.72);
  context.quadraticCurveTo(length * 0.25, -0.18, length, 0);
  context.quadraticCurveTo(length * 0.25, 0.18, 0, 0.72);
  context.arc(0, 0, 0.72, Math.PI / 2, 1.5 * Math.PI);
  context.fill();
}

function drawMeteorHead(
  context,
  x,
  y,
  dx,
  dy,
  size,
  now = 0,
  reduced = false,
  strength = 1,
  source,
) {
  const heat = Math.max(0, (strength - 0.08) / 0.92);
  size = Math.max(size, 5 * Math.sqrt(heat));
  const [ice, metal] = projectileMix(source);
  const icy = ice > 0.25;
  // The diffuse coma persists above the atmosphere. Plasma below still
  // follows air density, even when the nucleus is a mixture of ice and rock.
  if (ice > 0) {
    context.save();
    context.globalCompositeOperation = 'lighter';
    const r = size * (4 + ice * 5);
    const mist = context.createRadialGradient(x, y, 0, x, y, r);
    mist.addColorStop(0, '#e4ffff');
    mist.addColorStop(0.24, '#6eeaff91');
    mist.addColorStop(1, '#438cff00');
    context.globalAlpha *= ice * (reduced ? 0.45 : 0.85);
    context.fillStyle = mist;
    context.fillRect(x - r, y - r, 2 * r, 2 * r);
    context.restore();
  }
  context.save();
  context.translate(x, y);
  context.rotate(reduced ? 0.3 : now * 0.00048);
  context.scale(size, size);
  context.fillStyle = icy ? '#9abeca' : metal > 0.5 ? '#b5b9c7' : '#aca49a';
  context.beginPath();
  context.moveTo(-1.12, -0.23);
  context.lineTo(-0.65, -0.78);
  context.lineTo(0.14, -0.89);
  context.lineTo(0.88, -0.46);
  context.lineTo(1.05, 0.27);
  context.lineTo(0.54, 0.72);
  context.lineTo(-0.31, 0.86);
  context.lineTo(-0.92, 0.46);
  context.closePath();
  context.fill();
  if (size > 2) {
    context.fillStyle = icy ? '#e2ffff' : '#c9c0af';
    context.beginPath();
    context.moveTo(-0.65, -0.78);
    context.lineTo(0.14, -0.89);
    context.lineTo(0.42, -0.31);
    context.lineTo(-0.38, -0.12);
    context.closePath();
    context.fill();
    context.fillStyle = '#91897e';
    context.beginPath();
    context.moveTo(-0.92, 0.46);
    context.lineTo(-0.38, -0.12);
    context.lineTo(0.33, 0.39);
    context.lineTo(-0.31, 0.86);
    context.closePath();
    context.fill();
  }
  context.restore();
  if (!heat) return;
  context.save();
  context.translate(x, y);
  context.scale(size, size);
  context.globalAlpha *= heat * (reduced ? 0.65 : 1);
  const halo = plasmaProfile(context, heat > 0.65 ? '#ffcd72' : '#ff6925', '#ff3510');
  plasmaCloud(context, halo, 0, 0, 3.6, 3.6, 1);
  // De frente só se vê a região incandescente em torno da rocha.
  if (Math.hypot(dx, dy) >= 0.0001) {
    context.rotate(Math.atan2(-dy, -dx));
    const length = (reduced ? 7 : 22) * Math.sqrt(heat);
    drawPlasmaWake(context, length, now, reduced, icy, metal > 0.5);
  }
  context.globalCompositeOperation = 'lighter';
  context.globalAlpha *= heat ** 2;
  glowDisc(context, 0, 0, 4.5, 0.68);
  context.fillStyle = '#fff9df';
  context.beginPath();
  context.arc(0, 0, 0.72, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

export {
  glowDisc,
  visualNow,
  craterHeat,
  projectileMix,
  drawMeteorHead,
  entryStrength,
  incomingStrength,
};
