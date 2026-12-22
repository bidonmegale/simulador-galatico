import * as camera from './camera.js';
import { drawBlackHole } from './black-hole.js';
import { drawStellarGlow, createGlowSprite } from './stellar-glow.js';
import { drawGalaxyLabels } from './labels.js';
import {
  getInterstellar,
  getPlanetRenderer,
  getStarCatalog,
} from '../../infrastructure/browser/services.js';
import { makeCatalog } from './catalog.js';
import {
  generateStars,
  wrap,
  modelPosition,
  SPIRAL_MODEL,
  spiralPhase,
  orbitFrequencies,
  armStrength,
} from './dynamics.js';
import {
  CENTRAL_BLACK_HOLE,
  rotate,
  TAU,
  SOLAR_TURN_DAYS,
  clamp,
  randomSeed,
  rotationRate,
  toGalactic,
  PC_LY,
  stellarColor,
} from './coordinates.js';
import { GalacticStarLayer } from './star-layer.js';
import { exoplanets } from './exoplanets.js';

/* Object-based galactic scene. Coordinates are parsecs; perspective matches the solar view. */

class GalaxyRenderer {
  constructor() {
    /** @type {GalacticStarLayer} */
    this.starLayer;
    this.catalog = makeCatalog(getStarCatalog());
    this.structural = generateStars();
    this.blackHole = CENTRAL_BLACK_HOLE;
    this.horizonGuide = true;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || false;
    this.objects = [...this.catalog, ...this.structural, this.blackHole];
    this.byId = new Map(this.objects.map((s) => [s.id, s]));
    this.camera = camera.createCamera();
    this.selected = null;
    this.lastNow = null;
    this.builds = 0;
    this.key = '';
    this.lastDays = 0;
  }
  get(id) {
    return this.byId.get(id) || null;
  }
  position(star, days = 0) {
    return star.kind === 'black_hole'
      ? [...star.position]
      : star.catalog
        ? rotate(star.position, wrap((TAU * days) / SOLAR_TURN_DAYS))
        : modelPosition(star, days);
  }
  project(point, width, height) {
    return camera.createProjection(
      this.camera,
      width,
      height,
      this.selected === this.blackHole.id,
    )(point);
  }
  overview(immediate = false) {
    camera.overview(this.camera, immediate);
  }
  releaseFocus() {
    camera.releaseFocus(this.camera);
  }
  focus(id, distance) {
    const star = this.get(id);
    if (!star) return false;
    camera.focus(this.camera, star, this.position(star, this.lastDays), distance);
    this.selected = id;
    return true;
  }
  neighborhood() {
    return this.focus('sun', 180);
  }
  zoom(factor) {
    camera.zoom(this.camera, factor);
  }
  orbit(dx, dy) {
    camera.orbit(this.camera, dx, dy);
  }
  pan(dx, dy, width, height) {
    camera.pan(this.camera, dx, dy, width, height);
  }
  top() {
    this.camera.pitch = 1.56;
  }
  line(g, points, width, height, color, dashed = false) {
    g.beginPath();
    let active = false;
    for (const point of points) {
      const p = this.project(point, width, height);
      if (!p || Math.abs(p.x) > width * 10 || Math.abs(p.y) > height * 10) {
        active = false;
        continue;
      }
      if (active) g.lineTo(p.x, p.y);
      else g.moveTo(p.x, p.y);
      active = true;
    }
    g.strokeStyle = color;
    g.lineWidth = 1;
    g.setLineDash(dashed ? [3, 5] : []);
    g.stroke();
    g.setLineDash([]);
  }
  drawBlackHole(g, width, height, days, labels = true) {
    return drawBlackHole(this, g, width, height, days, labels);
  }
  stellarGlowSprite() {
    if (this.glowSprite === undefined) this.glowSprite = createGlowSprite();
    return this.glowSprite;
  }
  drawStellarGlow(g, width, height, days, alpha) {
    return drawStellarGlow(this, g, width, height, days, alpha);
  }
  draw(
    context,
    width,
    height,
    {
      days = 0,
      now = 0,
      labels = true,
      orbits = false,
      infrastructure = null,
      territories = [],
      missions = [],
    } = {},
  ) {
    if (width <= 0 || height <= 0 || !Number.isFinite(days)) return null;
    const c = this.camera;
    const anchor = c.anchor && this.get(c.anchor);
    camera.updateCamera(c, anchor && this.position(anchor, days), now, this.lastNow);
    this.lastNow = now;
    this.lastDays = days;
    labels = labels && c.distance < 12000;
    if (this.key !== `${width}:${height}`) {
      this.key = `${width}:${height}`;
      this.builds++;
    }
    this.starLayer ??= new GalacticStarLayer();
    const directStars =
      this.starLayer.available &&
      !this.starLayer.gl.isContextLost() &&
      this.starLayer.attach(context.canvas);
    context.globalAlpha = 1;
    if (directStars) {
      context.clearRect(0, 0, width, height);
      if (this.starLayer.backgroundWidth !== width) {
        this.starLayer.canvas.style.background = `radial-gradient(circle ${width * 0.7}px at 58% 44%, #0c1323, #030610)`;
        this.starLayer.backgroundWidth = width;
      }
    } else {
      context.fillStyle = '#080c15';
      context.fillRect(0, 0, width, height);
      const glow = context.createRadialGradient(
        width * 0.58,
        height * 0.44,
        0,
        width * 0.58,
        height * 0.44,
        width * 0.7,
      );
      glow.addColorStop(0, '#101a2b');
      glow.addColorStop(1, '#080c15');
      context.fillStyle = glow;
      context.fillRect(0, 0, width, height);
    }
    getPlanetRenderer()?.drawStarfield(context, width, height, c.yaw, c.pitch, 0.32, false);
    if (orbits && c.distance > 1500) {
      for (const r of [4000, 8200, 12000, 16000])
        this.line(
          context,
          Array.from({ length: 129 }, (_, i) => [
            r * Math.cos((i * TAU) / 128),
            r * Math.sin((i * TAU) / 128),
            0,
          ]),
          width,
          height,
          '#9bb1da24',
          true,
        );
    }
    const structuralAlpha = clamp((c.distance - 900) / 2600, 0, 1);
    const visible = [];
    // Territory boundaries are a strategic overlay, not shadows on celestial bodies.
    if (c.distance > 6000)
      for (const sector of territories) {
        const index = Number(sector.id.split('-')[1]);
        const a = (index * TAU) / 12;
        const b = a + TAU / 12 - 0.025;
        const points = [];
        for (let j = 0; j <= 18; j++) {
          const angle = a + ((b - a) * j) / 18;
          points.push([14500 * Math.cos(angle), 14500 * Math.sin(angle), 0]);
        }
        for (let j = 18; j >= 0; j--) {
          const angle = a + ((b - a) * j) / 18;
          points.push([4500 * Math.cos(angle), 4500 * Math.sin(angle), 0]);
        }
        const projected = points.map((p) => this.project(p, width, height));
        if (projected.some((p) => !p)) continue;
        context.save();
        context.fillStyle = sector.progress === 1 ? '#71e8bb24' : '#ffc66e18';
        context.strokeStyle = sector.progress === 1 ? '#87f3c4aa' : '#ffd38caa';
        context.lineWidth = 1.5;
        context.beginPath();
        projected.forEach((p, i) => (i ? context.lineTo(p.x, p.y) : context.moveTo(p.x, p.y)));
        context.closePath();
        context.fill();
        context.stroke();
        const label = this.project(
          [10000 * Math.cos((a + b) / 2), 10000 * Math.sin((a + b) / 2), 0],
          width,
          height,
        );
        if (label) {
          context.fillStyle = sector.progress === 1 ? '#b7ffdd' : '#ffe0a1';
          context.font = '11px sans-serif';
          context.fillText(
            (getInterstellar()?.SECTORS[index]?.name || 'Setor') +
              ' ' +
              Math.round(sector.progress * 100) +
              '%',
            label.x,
            label.y,
          );
        }
        // Industrial nodes appear as the sector is integrated.
        for (let j = 0; j < Math.ceil(sector.progress * 20); j++) {
          const angle = a + 0.04 + ((b - a - 0.08) * (j % 5)) / 4;
          const r = 6000 + Math.floor(j / 5) * 2100;
          const p = this.project([r * Math.cos(angle), r * Math.sin(angle), 0], width, height);
          if (p) {
            context.fillStyle = '#b2ffe5';
            context.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
          }
        }
        context.restore();
      }
    for (const mission of missions) {
      const origin = this.get(mission.origin);
      const target = this.get(mission.target);
      if (!origin || !target) continue;
      const a = this.position(origin, days);
      const b = this.position(target, days);
      this.line(
        context,
        [a, b],
        width,
        height,
        mission.status === 'outpost' ? '#86edc56a' : '#ffd38c8a',
      );
      const p = this.project(b, width, height);
      if (p && c.distance < 6000) {
        context.save();
        context.strokeStyle = mission.status === 'outpost' ? '#91ffd3' : '#ffd38c';
        context.lineWidth = 1.5;
        context.beginPath();
        context.arc(p.x, p.y, 13, 0, TAU);
        context.stroke();
        context.restore();
      }
    }
    if (!this.starLayer.available)
      this.drawStellarGlow(context, width, height, days, structuralAlpha);
    const selectedStar = this.get(this.selected);
    const source =
      structuralAlpha > 0
        ? this.objects
        : selectedStar && !selectedStar.catalog
          ? [...this.catalog, selectedStar]
          : this.catalog;
    const projectStar = camera.createProjection(
      c,
      width,
      height,
      this.selected === this.blackHole.id,
    );
    for (const star of source) {
      if (star.kind === 'black_hole') continue;
      if (
        star.catalog &&
        c.distance >= 2500 &&
        star.id !== 'sun' &&
        star.id !== this.selected &&
        !labels
      )
        continue;
      const p = projectStar(this.position(star, days));
      if (p && p.x > -30 && p.x < width + 30 && p.y > -30 && p.y < height + 30)
        visible.push({ star, p });
    }

    const hits = [];
    this.starLayer.draw(context, width, height, visible, this.selected, structuralAlpha, c, days);
    for (const { star, p } of visible) {
      const prominent = star.catalog || star.id === this.selected;
      const beacon = star.id === 'sun' || star.id === this.selected;
      const apparent = clamp(3.4 - (star.magnitude || 0) * 0.3, 1.8, 5);
      const r = beacon
        ? star.id === 'sun'
          ? 5.5
          : apparent
        : star.catalog
          ? apparent * clamp(Math.sqrt(90 / p.depth), 0.27, 0.86)
          : clamp((star.brightness ** 3 + 0.15) * 1.15, 0.35, 1.35);
      if (prominent) {
        context.globalAlpha = beacon ? 1 : clamp(r * 0.62, 0.42, 0.92);
        context.fillStyle = star.color;
        if (beacon || r > 1.7) {
          const halo = context.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 5);
          halo.addColorStop(0, star.color + 'aa');
          halo.addColorStop(0.25, star.color + '34');
          halo.addColorStop(1, star.color + '00');
          context.fillStyle = halo;
          context.fillRect(p.x - r * 5, p.y - r * 5, r * 10, r * 10);
          const sphere = context.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
          sphere.addColorStop(0, '#fff9ee');
          sphere.addColorStop(0.62, star.color);
          sphere.addColorStop(1, star.color + '96');
          context.fillStyle = sphere;
        }
        context.beginPath();
        context.arc(p.x, p.y, r, 0, TAU);
        context.fill();
        context.globalAlpha = 1;
      }
      if (prominent && (c.distance < 2500 || star.id === this.selected))
        infrastructure?.(star, p, r);
      // The catalogue occupies a small real neighborhood; don't select unresolved copies at galactic scale.
      if (
        (prominent && (c.distance < 2500 || star.id === 'sun' || star.id === this.selected)) ||
        (!prominent && structuralAlpha > 0.5)
      )
        hits.push({
          id: star.id,
          x: p.x,
          y: p.y,
          r: Math.max(7, r + 3),
          priority: prominent ? 1 : 0,
          depth: p.depth,
        });
    }
    context.globalAlpha = 1;
    const picked = visible.find((s) => s.star.id === this.selected);
    if (picked) {
      context.strokeStyle = '#d2c3ffa0';
      context.lineWidth = 1;
      context.setLineDash([3, 4]);
      context.beginPath();
      context.arc(picked.p.x, picked.p.y, 10, 0, TAU);
      context.stroke();
      context.setLineDash([]);
    }
    const blackHole = this.drawBlackHole(context, width, height, days, labels);
    if (blackHole) hits.push({ ...blackHole, priority: 3 });
    const sun = this.project(this.position(this.get('sun'), days), width, height);
    const markers = drawGalaxyLabels(context, {
      width,
      height,
      selected: this.selected,
      distance: c.distance,
      sun,
      blackHole,
      labels,
      visible,
      hits,
    });
    this.hits = hits;
    return {
      sun,
      hits,
      blackHole,
      labelsVisible: labels,
      explorableMarkers: markers,
      catalogCount: this.catalog.length,
      visibleCount: visible.length,
      scale_pc: c.distance,
    };
  }
}
GalaxyRenderer.StarLayer = GalacticStarLayer;
GalaxyRenderer.CENTRAL_BLACK_HOLE = CENTRAL_BLACK_HOLE;
GalaxyRenderer.SPIRAL_MODEL = SPIRAL_MODEL;
GalaxyRenderer.orbitFrequencies = orbitFrequencies;
GalaxyRenderer.spiralPhase = spiralPhase;
GalaxyRenderer.armStrength = armStrength;
GalaxyRenderer.modelPosition = modelPosition;
GalaxyRenderer.randomSeed = randomSeed;
GalaxyRenderer.rotationRate = rotationRate;
GalaxyRenderer.generateStars = generateStars;
GalaxyRenderer.toGalactic = toGalactic;
GalaxyRenderer.makeCatalog = makeCatalog;
GalaxyRenderer.SOLAR_TURN_DAYS = SOLAR_TURN_DAYS;
GalaxyRenderer.PC_LY = PC_LY;
GalaxyRenderer.stellarColor = stellarColor;
export { GalaxyRenderer };

export { exoplanets };
