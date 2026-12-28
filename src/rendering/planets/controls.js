import { degreesToRadians } from '../../core/physics/units.js';
import { rotateView } from './coordinates.js';
import { visualNow } from './meteors.js';

class GlobeControls {
  constructor(canvas, options) {
    this.canvas = canvas;
    this.options = options;
    this.pointers = new Map();
    this.velocity = [0, 0];
    this.lastStep = 0;
    this.pinching = false;
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => this.cancel(e));
    canvas.addEventListener('lostpointercapture', (e) => this.cancel(e));
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.options.start?.();
        this.zoomBy(
          Math.exp(
            -Math.max(
              -240,
              Math.min(240, e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 300 : 1)),
            ) * 0.0015,
          ),
        );
      },
      { passive: false },
    );
    canvas.addEventListener('keydown', (e) => this.key(e));
    canvas.addEventListener('dblclick', (e) => {
      e.preventDefault();
      if (!this.options.picking?.()) this.options.reset?.();
    });
  }
  get dragging() {
    return this.pointers.size > 0;
  }
  get moving() {
    return Math.hypot(...this.velocity) > 0.003;
  }
  stop() {
    this.velocity = [0, 0];
    this.lastStep = 0;
  }
  reset() {
    this.pointers.clear();
    this.pinching = false;
    this.stop();
    this.canvas.classList?.remove?.('is-dragging');
  }
  // Keep pitch continuous across poles and full turns for drag, keys and inertia.
  change(view) {
    this.options.change({
      ...view,
      yaw: Math.atan2(Math.sin(view.yaw), Math.cos(view.yaw)),
      zoom: Math.max(1, Math.min(this.options.maxZoom?.() ?? 12, view.zoom || 1)),
    });
  }
  zoomBy(amount) {
    this.options.start?.();
    this.stop();
    const view = this.options.view();
    this.change({ ...view, zoom: (view.zoom || 1) * amount });
  }
  down(e) {
    if (e.button != null && e.button !== 0) return;
    this.options.start?.();
    this.stop();
    this.canvas.focus?.({ preventScroll: true });
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {}
    this.pointers.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      time: e.timeStamp || 0,
      moved: false,
    });
    this.canvas.classList?.add?.('is-dragging');
    if (this.pointers.size > 1) {
      this.pinching = true;
      for (const p of this.pointers.values()) p.moved = true;
    }
  }
  move(event) {
    const pointer = this.pointers.get(event.pointerId);
    if (!pointer) return;
    const before = [...this.pointers.values()].slice(0, 2);
    const oldDistance =
      before.length === 2 ? Math.hypot(before[0].x - before[1].x, before[0].y - before[1].y) : 0;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    const elapsedSeconds = Math.max(
      0.008,
      Math.min(0.05, ((event.timeStamp || 0) - pointer.time) / 1000 || 1 / 60),
    );
    if (Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY) > 3)
      pointer.moved = true;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.time = event.timeStamp || 0;
    if (this.pointers.size > 1) {
      const pair = [...this.pointers.values()].slice(0, 2);
      const distance = Math.hypot(pair[0].x - pair[1].x, pair[0].y - pair[1].y);
      if (oldDistance > 8 && distance > 8) this.zoomBy(distance / oldDistance);
      return;
    }
    if (!pointer.moved) return;
    const radius = Math.max(35, this.options.radius());
    const view = this.options.view();
    const yaw = -dx / radius;
    const pitch = dy / radius;
    this.change(rotateView(view, yaw, pitch));
    this.velocity = [
      Math.max(-2, Math.min(2, yaw / elapsedSeconds)),
      Math.max(-2, Math.min(2, pitch / elapsedSeconds)),
    ];
  }
  up(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    this.pointers.delete(e.pointerId);
    if (!p.moved && !this.pinching) this.options.tap?.(e);
    if (!this.pointers.size) {
      this.canvas.classList?.remove?.('is-dragging');
      if (
        this.pinching ||
        !this.options.inertia?.() ||
        !p.moved ||
        (e.timeStamp || 0) - p.time > 85
      )
        this.stop();
      else this.lastStep = visualNow();
      this.pinching = false;
    } else this.stop();
  }
  cancel(e) {
    if (this.pointers.delete(e.pointerId)) {
      this.stop();
      if (!this.pointers.size) {
        this.pinching = false;
        this.canvas.classList?.remove?.('is-dragging');
      }
    }
  }
  update(now) {
    if (this.dragging || !this.moving) return;
    const dt = Math.max(0, Math.min(0.05, (now - this.lastStep) / 1000));
    this.lastStep = now;
    if (!this.options.inertia?.()) {
      this.stop();
      return;
    }
    const decay = Math.exp(-dt * 14);
    const view = this.options.view();
    const distance = (1 - decay) / 14;
    this.change(rotateView(view, this.velocity[0] * distance, this.velocity[1] * distance));
    this.velocity = this.velocity.map((v) => v * decay);
    if (!this.moving) this.stop();
  }
  key(e) {
    const step = degreesToRadians(e.shiftKey ? 3 : 12);
    const moves = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    if (moves[e.key]) {
      this.options.start?.();
      this.stop();
      const view = this.options.view();
      this.change(rotateView(view, ...moves[e.key]));
    } else if (e.key === '+' || e.key === '=') {
      this.options.start?.();
      this.zoomBy(1.2);
    } else if (e.key === '-' || e.key === '_') {
      this.options.start?.();
      this.zoomBy(1 / 1.2);
    } else if (e.key === 'Home' || e.key === '0') this.options.reset?.();
    else return;
    e.preventDefault();
    e.stopPropagation?.();
  }
}

export { GlobeControls };
