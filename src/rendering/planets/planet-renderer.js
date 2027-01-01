import { getCollisions } from '../../infrastructure/browser/services.js';
import { loadEarthPixels, drawEarthCanvas } from './earth-canvas.js';
import { initializeGL, requestDetail, surfaceMap, warmGlobePrograms } from './webgl.js';
import {
  beginImpactFrame,
  observeImpacts,
  activeImpacts,
  sceneImpacts,
  hasActiveEffects,
  impactMaterial,
  impactView,
} from './impact-playback.js';
import { visualNow, craterHeat, drawMeteorHead, incomingStrength } from './meteors.js';
import { drawImpactOverlay } from './impact-overlay.js';
import { drawOrbitalSunshade, drawOrbitalMirrors, drawInfrastructure } from './infrastructure.js';
import { projectileImage, drawGenesis, drawIncoming, meteorFrame } from './projectiles.js';
import { profile } from './profiles.js';
import {
  debrisDustSprite,
  impactCloud,
  drawImpactArm,
  orbitalDust,
  drawDebrisStreams,
} from './dust.js';
import { lunarCrust, drawLunarMineral, drawLunarContact, drawMagmaRain } from './lunar-surface.js';
import { drawDebris } from './debris-layer.js';
import { renderGlobe } from './globe.js';
import { prepareOverview } from './overview.js';
import { tidalResponse, mergingFrame, impactStrain } from './tides.js';
import { contactView } from './contact.js';
import {
  magmaDrop,
  giantShard,
  debrisGrain,
  DEBRIS_GRAINS,
  debrisFlight,
  debrisAccretion,
  debrisStructure,
} from './debris.js';
import { diskPlayback } from './disk-playback.js';
import { drawStarfield, drawBackdrop, prepareSky } from './sky.js';
import { homeView, civilizationAppearance, blendView } from './climate.js';
import { GlobeControls } from './controls.js';
import { shockCloudSample, impactEffect, impactEnvelope } from './impacts.js';
import { IMPACT_LEAD, impactAge, impactTiming, IMPACT_DURATION } from './timing.js';
import {
  ejectaLanding,
  ejectaCurtain,
  impactFront,
  ejectaPosition,
  isVisiblePoint,
} from './ejecta.js';
import { impactBasis } from './vectors.js';
import {
  surfaceToWorld,
  worldToSurface,
  surfaceCoordinates,
  surfaceProjection,
  pickSurface,
  viewMatrix,
  rotateView,
} from './coordinates.js';
import { authoringShader, vertex } from './materials.js';
import { terrainShader } from './terrain.js';
import { fragment } from './shaders.js';

/* Native WebGL spherical surfaces. Geography is local; other detail is procedural. */

class PlanetRenderer {
  constructor({ deferGraphics = false } = {}) {
    this.tideSettings = { ...PlanetRenderer.tideSettings };
    /** @type {Map<string, number>} */
    this.playbackRotation;
    this.qualityLevel = 0;
    this.effectCost = 8;
    this.fastFrames = 0;
    this.encounterResolution = Infinity;
    this.fastEncounterFrames = 0;
    this.impactVisuals = new Map();
    this.knownImpacts = new Set();
    this.diskClips = new Map();
    this.lunarFlashes = new Map();
    this.knownContacts = new Set();
    this.rotationLocks = new Map();
    this.entryDistances = new Map();
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || false;
    this.available = false;
    /** @type {{key: string, texture: WebGLTexture, ready: boolean, requested?: boolean, detailed?: boolean}} */
    this.cloudMap;
    this.canvas = document.createElement('canvas');
    /** @type {HTMLCanvasElement} */
    this.overviewCanvas;
    this.canvas.width = this.canvas.height = 64;
    /** @type {WebGLRenderingContext | WebGL2RenderingContext | null} */
    this.gl = null;
    this.contextLost = false;
    this.contextLosses = 0;
    this.graphicsPreparation = null;
    let resumeScene = false;
    this.canvas.addEventListener?.('webglcontextlost', (event) => {
      event.preventDefault();
      resumeScene = this.available && !this.graphicsPreparation;
      this.contextLost = true;
      this.contextLosses++;
      this.graphicsDeferred = deferGraphics;
      this.available = false;
      this.earthReady = false;
      this.earthCloudsReady = false;
      this.loadEarthPixels();
    });
    this.canvas.addEventListener?.('webglcontextrestored', () => {
      this.contextLost = false;
      // Durante a carga, a própria operação em andamento fará a retomada.
      // Uma nova perda antes de terminar não pode disparar outro ciclo.
      if (!deferGraphics) this.initializeGL();
      else if (resumeScene && !this.graphicsPreparation)
        void this.prepareSystem(null).catch((error) => (this.error = error.message));
    });
    this.graphicsDeferred = deferGraphics;
    if (deferGraphics) this.loadEarthPixels();
    if (!deferGraphics) this.initializeGL();
  }
  loadEarthPixels() {
    return loadEarthPixels(this);
  }

  drawEarthCanvas(target, body, x, y, radius, options) {
    return drawEarthCanvas(this, target, body, x, y, radius, options);
  }

  initializeGL() {
    return initializeGL(this);
  }

  async prepareSystem(host, onStage = undefined) {
    if (this.graphicsPreparation) return this.graphicsPreparation;
    if (!this.graphicsDeferred) return;
    this.graphicsPreparation = this.prepareGraphics(host, onStage);
    try {
      await this.graphicsPreparation;
    } catch (error) {
      this.error = error.message;
      this.graphicsDeferred = true;
      this.available = false;
      throw error;
    } finally {
      this.graphicsPreparation = null;
    }
  }

  async prepareGraphics(host, onStage) {
    const lost = () => this.contextLost || this.gl?.isContextLost?.();
    const firstGeneration = this.contextLosses;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (lost()) {
        onStage?.('recovering');
        const deadline = performance.now() + 10000;
        while (lost() && performance.now() < deadline)
          await new Promise((resolve) => setTimeout(resolve, 50));
        if (lost()) break;
      }
      const generation = this.contextLosses;
      if (initializeGL(this, true)) {
        try {
          const ready = warmGlobePrograms(this, onStage);
          if (host) prepareSky(host);
          this.debrisDustSprite(false);
          this.debrisDustSprite(true);
          await ready;
        } catch (error) {
          if (!lost() && generation === this.contextLosses) throw error;
        }
      } else if (!lost() && !this.gl) {
        this.loadEarthPixels();
        return;
      }
      if (this.available && !lost()) return;
      if (this.contextLosses > firstGeneration + 1) break;
    }
    throw new Error('O WebGL foi interrompido. Tente entrar novamente.');
  }

  surfaceMap(body, forContact = false, detailed = true) {
    return surfaceMap(this, body, forContact, detailed);
  }

  prepareCollision(target, source) {
    if (!this.available || !target || !source) return;
    // Durante a aproximação há tempo para decodificar os dois mapas. Alguns
    // mundos (como Vênus) só usam o albedo de contato ao começar a fusão.
    if (target.name === 'Terra') requestDetail(this, this.cloudMap);
    else this.surfaceMap(target);
    if (source.name === 'Terra') requestDetail(this, this.cloudMap);
    else if (source.kind === 'planet' || source.kind === 'moon') this.surfaceMap(source, true);
  }

  recordDrawCost(milliseconds, resolution = 0) {
    if (!Number.isFinite(milliseconds) || milliseconds < 0) return;
    if (resolution >= 128) {
      // O custo de um globo cresce aproximadamente com a área. Use o custo
      // da aproximação para dimensionar já o primeiro quadro do contato.
      if (milliseconds > 45) {
        const side = resolution * Math.sqrt(32 / milliseconds);
        this.encounterResolution = Math.min(
          this.encounterResolution,
          Math.max(128, Math.ceil(side / 16) * 16),
        );
        this.fastEncounterFrames = 0;
      } else if (resolution >= this.encounterResolution) {
        // Evite oscilações e não estime a capacidade da GPU a partir de luas pequenas.
        if (milliseconds >= 19) this.fastEncounterFrames = 0;
        else if (++this.fastEncounterFrames >= 8) {
          const next = Math.ceil((this.encounterResolution * 1.25) / 16) * 16;
          this.encounterResolution = next >= 1536 ? Infinity : next;
          this.fastEncounterFrames = 0;
        }
      }
    }
    this.effectCost = this.effectCost * 0.85 + milliseconds * 0.15;
    if (this.effectCost > 35) {
      this.qualityLevel = 2;
      this.fastFrames = 0;
    } else if (this.effectCost > 21) {
      this.qualityLevel = Math.max(1, this.qualityLevel);
      this.fastFrames = 0;
    } else if (this.effectCost < 11) {
      if (++this.fastFrames >= 45) {
        this.qualityLevel = Math.max(0, this.qualityLevel - 1);
        this.fastFrames = 0;
      }
    } else this.fastFrames = 0;
  }
  freezeRotation(body, time, reason = 'lab') {
    let lock = this.rotationLocks.get(body.id);
    if (!lock) {
      lock = { time, reasons: new Set() };
      this.rotationLocks.set(body.id, lock);
    }
    lock.reasons.add(reason);
  }
  resumeRotation(id, reason = 'lab') {
    const lock = this.rotationLocks.get(id);
    if (!lock) return;
    lock.reasons.delete(reason);
    if (!lock.reasons.size) this.rotationLocks.delete(id);
  }
  rotationTime(body, time) {
    return this.rotationLocks.get(body.id)?.time ?? this.playbackRotation?.get(body.id) ?? time;
  }
  stopLunarPlayback() {
    // Keep the contact IDs so a clock change cannot replay past mergers.
    this.diskClips.clear();
    this.lunarFlashes.clear();
  }
  observeImpacts(state, silent = false, silentContacts = silent, previousBodies, replayFrom) {
    return observeImpacts(this, state, silent, silentContacts, previousBodies, replayFrom);
  }

  beginImpactFrame(now) {
    beginImpactFrame(this, now);
  }

  activeImpacts(id, now = visualNow()) {
    return activeImpacts(this, id, now);
  }

  sceneImpacts(body, options) {
    return sceneImpacts(this, body, options);
  }

  hasActiveEffects(id) {
    return hasActiveEffects(this, id);
  }

  impactMaterial(body, point, event) {
    return impactMaterial(this, body, point, event);
  }

  impactView(body, now = visualNow(), projectile = null) {
    return impactView(this, body, now, projectile);
  }

  drawImpactOverlay(context, body, x, y, radius, options = {}) {
    return drawImpactOverlay(this, context, body, x, y, radius, options);
  }

  drawOrbitalSunshade(context, body, x, y, radius, options = {}) {
    return drawOrbitalSunshade(context, body, x, y, radius, options);
  }

  drawOrbitalMirrors(context, body, x, y, radius, options = {}) {
    return drawOrbitalMirrors(this, context, body, x, y, radius, options);
  }

  drawInfrastructure(context, body, x, y, radius, options = {}) {
    return drawInfrastructure(this, context, body, x, y, radius, options);
  }

  projectileImage(body, options) {
    return projectileImage(this, body, options);
  }

  drawGenesis(context, body, bodies, x, y, radius, options = {}) {
    return drawGenesis(this, context, body, bodies, x, y, radius, options);
  }

  meteorFrame(body, meteor, options) {
    return meteorFrame(this, body, meteor, options);
  }

  drawIncoming(context, body, bodies, x, y, radius, options = {}) {
    return drawIncoming(this, context, body, bodies, x, y, radius, options);
  }

  weatherTime(body, options = {}) {
    if (this.reducedMotion || options.bake || options.comparison) return 0;
    return (options.now ?? visualNow()) / 1000;
  }
  weatherFrame(body, now = visualNow()) {
    if (!body || this.reducedMotion) return 0;
    return [1, 3, 4, 6, 7, 8, 9, 14].includes(profile(body).type) ? Math.floor(now / 66) : 0;
  }
  debrisDustSprite(hot) {
    return debrisDustSprite(this, hot);
  }

  impactCloud(body, options, effects, scale, frameScale = 1) {
    return impactCloud(this, body, options, effects, scale, frameScale);
  }

  drawImpactArm(effect, seconds, scale, frameScale, center, project, volume, parcels, plates) {
    return drawImpactArm(
      this,
      effect,
      seconds,
      scale,
      frameScale,
      center,
      project,
      volume,
      parcels,
      plates,
    );
  }

  orbitalDust(body, time, scale, project, parcels) {
    return orbitalDust(this, body, time, scale, project, parcels);
  }

  drawDebrisStreams(context, body, x, y, scale, options, front, cloud) {
    return drawDebrisStreams(this, context, body, x, y, scale, options, front, cloud);
  }

  lunarCrust(seed) {
    return lunarCrust(this, seed);
  }

  drawLunarMineral(context, id, cx, cy, r, temperature, rotation = 0) {
    return drawLunarMineral(this, context, id, cx, cy, r, temperature, rotation);
  }

  drawLunarContact(g, c, t, m, x, y, scale, front) {
    return drawLunarContact(this, g, c, t, m, x, y, scale, front);
  }

  drawMagmaRain(context, packet, time, cameraMatrix, x, y, scale, front) {
    return drawMagmaRain(this, context, packet, time, cameraMatrix, x, y, scale, front);
  }

  drawDebris(target, body, x, y, radius, options, front, cloud) {
    return drawDebris(this, target, body, x, y, radius, options, front, cloud);
  }

  /** @param {CanvasRenderingContext2D} target
   * @param {import('../../types/simulation').CelestialBody} body
   * @param {number} x
   * @param {number} y
   * @param {number} radius
   * @param {import('../../types/rendering').RendererOptions} [options] */
  draw(target, body, x, y, radius, options = {}) {
    return renderGlobe(this, target, body, x, y, radius, options);
  }

  prepareOverview(items) {
    return prepareOverview(this, items);
  }

  drawOverview(target, body, x, y, radius, options, tile) {
    if (!tile) return this.draw(target, body, x, y, radius, options);
    const { left, bottom, size, span } = tile;
    const atlas = this.overviewCanvas;
    target.drawImage(
      atlas,
      left,
      atlas.height - bottom - size,
      size,
      size,
      x - span / 2,
      y - span / 2,
      span,
      span,
    );
    this.drawOrbitalMirrors(target, body, x, y, radius, options);
    this.drawOrbitalSunshade(target, body, x, y, radius, options);
    this.drawInfrastructure(target, body, x, y, radius, options);
    return true;
  }
}
PlanetRenderer.tideSettings = getCollisions()?.tideSettings;
PlanetRenderer.tidalResponse = tidalResponse;
PlanetRenderer.mergingFrame = mergingFrame;
PlanetRenderer.contactView = contactView;
PlanetRenderer.magmaDrop = magmaDrop;
PlanetRenderer.diskPlayback = diskPlayback;
PlanetRenderer.giantShard = giantShard;
PlanetRenderer.debrisGrain = debrisGrain;
PlanetRenderer.DEBRIS_GRAINS = DEBRIS_GRAINS;
PlanetRenderer.debrisFlight = debrisFlight;
PlanetRenderer.debrisAccretion = debrisAccretion;
PlanetRenderer.debrisStructure = debrisStructure;
PlanetRenderer.drawStarfield = drawStarfield;
PlanetRenderer.homeView = homeView;
PlanetRenderer.GlobeControls = GlobeControls;
PlanetRenderer.drawBackdrop = drawBackdrop;
PlanetRenderer.civilizationAppearance = civilizationAppearance;
PlanetRenderer.shockCloudSample = shockCloudSample;
PlanetRenderer.craterHeat = craterHeat;
PlanetRenderer.impactStrain = impactStrain;
PlanetRenderer.blendView = blendView;
PlanetRenderer.IMPACT_LEAD = IMPACT_LEAD;
PlanetRenderer.impactEffect = impactEffect;
PlanetRenderer.impactEnvelope = impactEnvelope;
PlanetRenderer.impactAge = impactAge;
PlanetRenderer.impactTiming = impactTiming;
PlanetRenderer.ejectaLanding = ejectaLanding;
PlanetRenderer.ejectaCurtain = ejectaCurtain;
PlanetRenderer.impactFront = impactFront;
PlanetRenderer.drawMeteorHead = drawMeteorHead;
PlanetRenderer.ejectaPosition = ejectaPosition;
PlanetRenderer.impactBasis = impactBasis;
PlanetRenderer.isVisiblePoint = isVisiblePoint;
PlanetRenderer.IMPACT_DURATION = IMPACT_DURATION;
PlanetRenderer.incomingStrength = incomingStrength;
PlanetRenderer.surfaceToWorld = surfaceToWorld;
PlanetRenderer.worldToSurface = worldToSurface;
PlanetRenderer.surfaceCoordinates = surfaceCoordinates;
PlanetRenderer.surfaceProjection = surfaceProjection;
PlanetRenderer.pickSurface = pickSurface;
PlanetRenderer.materialShader =
  '#define ORBITA_AUTHORING\n' +
  authoringShader +
  terrainShader +
  ' return vec4(clamp(color*bump,0.,1.),1.);\n}\nvoid main(){gl_FragColor=planet(vec2(0.));}';
PlanetRenderer.vertexShader = vertex;
PlanetRenderer.fragmentShader = fragment;
PlanetRenderer.profile = profile;
PlanetRenderer.viewMatrix = viewMatrix;
PlanetRenderer.rotateView = rotateView;
export { PlanetRenderer };
