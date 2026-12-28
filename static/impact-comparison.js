// Gerado por build_offline.cjs a partir de src/infrastructure/browser/impact-comparison.js
(function () {
  'use strict';

  // Orbital state uses AU, days and solar masses. Body radii stay in km.
  // See docs/tecnica/unidades.md for reference values and compatibility rounding.
  const KM_PER_AU = 149597870.7;
  const SECONDS_PER_DAY = 86400;
  const SOLAR_MASS_KG = 1.98847e30;

  // Keep multiplication before division to preserve existing trajectories.
  /** @param {number} kmPerSecond */
  function kmPerSecondToAuPerDay(kmPerSecond) {
    return (kmPerSecond * SECONDS_PER_DAY) / KM_PER_AU;
  }

  /** @param {number} degrees */
  function degreesToRadians(degrees) {
    return (degrees * Math.PI) / 180;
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

  // Paired, isolated two-body encounters. The angle is specified at first contact.

  /** @type {import('../types/simulation').Vector3} */
  const normal = [0.6, 0.8, 0];
  const tangent = [0.64, -0.48, 0.6];
  const copy = (value) => JSON.parse(JSON.stringify(value));
  /** @param {() => InstanceType<ReturnType<typeof import('./simulation.js').createSimulation>>} createSimulation */
  function simulateEncounter(createSimulation, planetary, degrees) {
    const sim = createSimulation();
    const target = sim.state.bodies.find((b) => b.name === (planetary ? 'Terra' : 'Lua'));
    /** @type {import('../types/simulation').CelestialBody} */
    const projectile = planetary
      ? sim.state.bodies.find((b) => b.name === 'Lua')
      : {
          id: 'sample-rock',
          name: 'Meteoro rochoso',
          kind: 'asteroid',
          position: [0, 0, 0],
          velocity: [0, 0, 0],
          radius: 5,
          mass: (((4 * Math.PI) / 3) * 5000 ** 3 * 3000) / SOLAR_MASS_KG,
          color: '#c4b7a8',
        };
    for (const body of [target, projectile]) {
      delete body.kepler;
      delete body.catalog;
      delete body.parent;
    }
    target.id = 'comparison-' + (planetary ? 'earth-' : 'moon-') + degrees;
    target.position = [0, 0, 0];
    target.velocity = [0, 0, 0];
    const speed = kmPerSecondToAuPerDay(planetary ? 12 : 20);
    const angle = degreesToRadians(degrees);
    projectile.position = mapVector(normal, (v) => (v * (target.radius + projectile.radius)) / KM_PER_AU);
    projectile.velocity = mapVector(
      normal,
      (n, k) => speed * (-n * Math.cos(angle) + tangent[k] * Math.sin(angle)),
    );
    projectile.parent = target.id;
    sim.state.bodies = [target, projectile];
    sim.state.time = 0;
    const before = copy(target);
    const source = copy(projectile);
    // Integrate outward from contact with reversed velocities to sample both
    // approach paths with identical contact point, speed and gravitational model.
    sim.state.collisions = false;
    projectile.velocity = source.velocity.map((v) => -v);
    const path = [];
    const interval = (planetary ? 440 : 24) / SECONDS_PER_DAY / 32;
    for (let i = 0; i <= 32; i++) {
      path.push(projectile.position.map((v, k) => ((v - target.position[k]) * KM_PER_AU) / before.radius));
      if (i < 32) sim.advance(interval);
    }
    sim.state.bodies = [copy(before), copy(source)];
    sim.state.time = 0;
    sim.state.collisions = true;
    sim.advance(1e-7);
    const after = sim.state.bodies[0];
    const event = sim.state.events[0];
    return { before, after, source, event, path, stepSeconds: interval * SECONDS_PER_DAY };
  }

  // These scripts are loaded in stages. Resolve them on demand so late assets
  // and optional services work in the offline launcher and isolated render tests.
  const getCollisions = () => window.OrbitaCollisions;
  const getPlanetRenderer = () => window.OrbitaPlanetRenderer;
  const createLocalSimulation = () => new window.OrbitaLocalSimulation();

  const approachSeconds = 3;
  const endSeconds = 17;
  function encounter(planetary, degrees) {
    const shot = simulateEncounter(createLocalSimulation, planetary, degrees);
    const { after, event, source } = shot;
    const effect = getPlanetRenderer().impactEffect(after, event, 0);
    if (planetary) {
      effect.crustTint = source.color;
      if (!event.second_survivor) effect.projectile = source;
    }
    // Small-impact visuals include a short synthetic lead on the normal game clock.
    // Here the approach is already sampled and zero on the slider means contact.
    const lead = getPlanetRenderer().IMPACT_LEAD * 1000;
    if (!planetary) effect.born = -lead;
    return { ...shot, effect };
  }
  // Reconstruct exposure along the sampled incoming trajectory. Scrubbing and
  // replaying the same instant must give the same surface on both canvases.
  function approachFrame(shot, index) {
    const { before, source, path, stepSeconds } = shot;
    const tides = getCollisions();
    const i = Math.floor(index);
    const q = path[i].map((v, k) => v + ((path[i + 1] || path[i])[k] - v) * (index - i));
    const offset = q.map((v) => v * before.radius);
    function response(body, other, delta) {
      const tide = getPlanetRenderer().tidalResponse(body, other, delta);
      if (!tide) return null;
      let heat = 0;
      for (let j = path.length - 1; j > index; j--) {
        const next = j - 1 < index ? q : path[j - 1];
        const fraction = Math.min(1, j - index);
        const d = (Math.hypot(...path[j]) + Math.hypot(...next)) * 0.5 * before.radius;
        heat = tides.heatAfterTide(heat, tides.tideStress(body, other, d), stepSeconds * fraction);
      }
      return { ...tide, heat };
    }
    return {
      q,
      targetTide: response(before, source, offset),
      sourceTide: response(
        source,
        before,
        offset.map((v) => -v),
      ),
    };
  }
  function create(renderer) {
    const $ = (id) => document.getElementById(id);
    const pairSelector = /** @type {HTMLSelectElement} */ ($('study-pair'));
    const dialog = /** @type {HTMLDialogElement} */ ($('impact-study'));
    const canvases = [$('study-front'), $('study-grazing')];
    const slider = /** @type {HTMLInputElement} */ ($('study-time'));
    const play = $('study-play');
    const cache = new Map();
    let pair;
    let planetary = false;
    let seconds = -approachSeconds;
    let playing = false;
    let last = null;
    let lastFrame = '';
    function select() {
      planetary = pairSelector.value === 'planet';
      if (!cache.has(planetary))
        cache.set(planetary, [encounter(planetary, 0), encounter(planetary, 65)]);
      pair = cache.get(planetary);
      seconds = -approachSeconds;
      playing = !renderer.reducedMotion;
      last = null;
      lastFrame = '';
      $('study-parameters').textContent = planetary
        ? 'Lua → Terra · 12 km/s no contato'
        : 'Meteoro rochoso de 10 km → Lua · 20 km/s no contato';
    }
    function paint(canvas, shot) {
      const w = Math.max(1, Math.round(canvas.clientWidth));
      const h = Math.max(1, Math.round(canvas.clientHeight));
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      const context = canvas.getContext('2d');
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.fillStyle = '#090f18';
      context.fillRect(0, 0, w, h);
      const planetGraphics = getPlanetRenderer();
      planetGraphics.drawStarfield(context, w, h, 0, 0, 0.35);
      const r = planetary ? Math.min(w * 0.36, h * 0.39) : Math.max(w, h) * 0.49;
      const zoom = planetary ? 1 : 3.6;
      const center = planetary ? [0, 0] : [0.6, 0];
      const x = w * (planetary ? 0.44 : 0.5);
      const y = h * 0.51;
      const post = seconds >= 0;
      const body = post ? shot.after : shot.before;
      const options = {
        yaw: 0,
        pitch: 0,
        zoom,
        center,
        time: post ? shot.event.time + seconds * (planetary ? 0.004 : 1 / SECONDS_PER_DAY) : 0,
        now: seconds * 1000,
        pixelRatio: Math.min(dpr, 1),
        light: [0.5, 0.8, 0.3],
        comparison: !post,
      };
      options.rotationTime = shot.event.time;
      if (post) {
        options.replayImpact = shot.effect;
        if (planetary)
          renderer.drawGenesis(context, body, [], x, y, r, {
            ...options,
            viewport: [w, h],
            contactSeconds: seconds,
            projectile: shot.source,
            contactNormal: shot.event.normal,
          });
        else {
          renderer.draw(context, body, x, y, r, options);
          renderer.drawImpactOverlay(context, body, x, y, r, options);
        }
      } else {
        const { q, targetTide, sourceTide } = approachFrame(
          shot,
          (-seconds / approachSeconds) * (shot.path.length - 1),
        );
        renderer.draw(context, body, x, y, r, { ...options, tide: targetTide });
        renderer.draw(
          context,
          shot.source,
          x + (q[0] - center[0]) * r * zoom,
          y - (q[2] - center[1]) * r * zoom,
          Math.max(2.3, (r * zoom * shot.source.radius) / body.radius),
          { ...options, tide: sourceTide, center: [0, 0], zoom: 1 },
        );
      }
    }
    function render(now) {
      if (playing && last !== null)
        seconds = Math.min(endSeconds, seconds + Math.min(0.25, Math.max(0, (now - last) / 1000)));
      last = now;
      if (seconds >= endSeconds) playing = false;
      slider.value = String(seconds);
      const value = (seconds > 0 ? '+' : '') + seconds.toFixed(1).replace('.', ',') + ' s';
      $('study-clock').textContent = value;
      slider.setAttribute('aria-valuetext', value + ' de reprodução');
      play.textContent = playing ? 'Pausar' : seconds >= endSeconds ? 'Repetir' : 'Reproduzir';
      $('study-availability').hidden = renderer.available;
      const key = [
        planetary,
        seconds,
        canvases[0].clientWidth,
        canvases[0].clientHeight,
        renderer.materialRevision,
        renderer.earthReady,
        renderer.available,
        window.devicePixelRatio,
      ].join('/');
      if (key !== lastFrame && renderer.available) {
        canvases.forEach((canvas, i) => paint(canvas, pair[i]));
      }
      lastFrame = key;
    }
    pairSelector.onchange = select;
    slider.oninput = () => {
      seconds = Number(slider.value);
      playing = false;
    };
    play.onclick = () => {
      if (seconds >= endSeconds) seconds = -approachSeconds;
      playing = !playing;
      last = null;
    };
    $('study-restart').onclick = () => {
      seconds = -approachSeconds;
      playing = !renderer.reducedMotion;
      last = null;
    };
    dialog.addEventListener('close', () => {
      playing = false;
    });
    return {
      open() {
        dialog.showModal();
        select();
      },
      render,
    };
  }

  window.OrbitaImpactComparison = { encounter, approachFrame, create };

})();
