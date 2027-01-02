import { solarLabelAbove } from '../../rendering/galaxy/labels.js';
import {
  companionDirection,
  companionView,
  planetaryViews,
  expandedPair,
  separation,
} from './stellar-views.js';
import { drawSkyStars, skyMarkers } from '../../rendering/planets/stellar-sky.js';
import { stellarViewSystem, systemNavigationSpeed } from './centauri.js';
import { sceneFlows, feedingFrame } from './feeding-scene.js';
import { stellarDistance } from './stellar-lab.js';
import { binaryTracks, markBarycenter, systemSpan } from './binary-view.js';
import { stellarSystem, orbitalReference } from '../../domain/stars/stellar-pair.js';
import { ringExtent } from './apparent-size.js';
import { pickBody, pickGalaxyObject } from './selection.js';
import { getInterstellar, getPlanetRenderer } from '../../infrastructure/browser/services.js';
import { zoomScene } from './zoom.js';

// O lançamento do laboratório aponta para o impacto. Uma órbita em torno
// do Sol ou do alvo não representa esse voo.
export function showsOrbitalTrack(body) {
  return !(body.kind === 'asteroid' && body.id.startsWith('meteor-'));
}

export function createSceneController({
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
