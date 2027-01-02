import { stellarSystem } from '../../domain/stars/stellar-pair.js';
import { companionDirection, companionView } from './stellar-views.js';
import { drawSkyStars, skyMarkers, skyProjection } from '../../rendering/planets/stellar-sky.js';
import { currentStarLabel } from './donor-description.js';
import { compactKinds } from '../../domain/stars/model.js';
import { ringExtent } from './apparent-size.js';
import { createCompactBodyPainter } from './compact-body.js';
import { drawStellarFrame } from './stellar-optics.js';
import {
  createGlobeControls,
  getLab,
  getPlanetRenderer,
} from '../../infrastructure/browser/services.js';
export function createObservatoryController({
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
