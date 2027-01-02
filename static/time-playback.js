// Gerado por build_offline.cjs a partir de src/infrastructure/browser/time-playback.js
(function () {
  'use strict';

  // Orbital state uses AU, days and solar masses. Body radii stay in km.
  // See docs/tecnica/unidades.md for reference values and compatibility rounding.
  const G = 0.0002959122082855911; // AU³ / (solar mass × day²)
  const DAYS_PER_JULIAN_YEAR = 365.25;

  /* Display-only interpolation; calculated snapshots remain immutable. */

  const clone = (value) => JSON.parse(JSON.stringify(value));
  const mix = (a, b, t) => a + (b - a) * t;
  function channels(from, to, display, list) {
    if (!from || !to || !display) return;
    for (const key of Object.keys(from)) {
      const a = from[key];
      const b = to[key];
      if (typeof a === 'number' && Number.isFinite(a) && typeof b === 'number' && Number.isFinite(b))
        list.push([display, key, a, b]);
      else if (
        a &&
        b &&
        typeof a === 'object' &&
        typeof b === 'object' &&
        !Array.isArray(a) &&
        !Array.isArray(b)
      )
        channels(a, b, display[key], list);
    }
  }
  function arc(startPosition, endPosition, velocity) {
    const ra = Math.hypot(...startPosition);
    const rb = Math.hypot(...endPosition);
    if (ra < 1e-14 || rb < 1e-14)
      return (t) => startPosition.map((v, k) => mix(v, endPosition[k], t));
    const u = startPosition.map((v) => v / ra);
    const v = endPosition.map((v) => v / rb);
    const dot = Math.max(
      -1,
      Math.min(
        1,
        u.reduce((s, x, k) => s + x * v[k], 0),
      ),
    );
    const angle = Math.acos(dot);
    let tangent = v.map((x, k) => x - u[k] * dot);
    let length = Math.hypot(...tangent);
    if (length < 1e-8) {
      const hint = velocity || [0, 0, 0];
      const along = hint.reduce((s, x, k) => s + x * u[k], 0);
      tangent = hint.map((x, k) => x - along * u[k]);
      length = Math.hypot(...tangent);
      if (length < 1e-12) {
        const axis = Math.abs(u[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
        const d = axis.reduce((s, x, k) => s + x * u[k], 0);
        tangent = axis.map((x, k) => x - d * u[k]);
        length = Math.hypot(...tangent);
      }
    }
    tangent = tangent.map((x) => x / length);
    return (t) =>
      u.map((x, k) => mix(ra, rb, t) * (x * Math.cos(angle * t) + tangent[k] * Math.sin(angle * t)));
  }
  function createTimePlayback(getSolver) {
    return class TimePlayback {
      constructor(initial, years, seconds, profile, reducedMotion = false) {
        this.initial = initial;
        this.current = initial;
        this.display = initial;
        this.seconds = seconds;
        this.days = years * DAYS_PER_JULIAN_YEAR;
        // A condensate keeps its ID when it becomes a moon. Leave both stages
        // on the frame's simulation time, including births partway through a jump.
        this.rotation = new Map();
        this.spins = initial.bodies
          .filter((b) => !b.debris && !b.impact_origin)
          .map((body) => {
            const period = profile(body).period || 1;
            const cycles = this.days / period;
            const limit = reducedMotion ? 0 : Math.floor(seconds / 6);
            const fraction = ((((cycles + 0.5) % 1) + 1) % 1) - 0.5;
            return {
              id: body.id,
              start: initial.time,
              period,
              turns: Math.abs(cycles) <= limit ? cycles : Math.sign(cycles) * limit + fraction,
            };
          });
      }
      begin(next, now, milliseconds) {
        this.from = this.current;
        this.to = next;
        this.started = now;
        this.duration = milliseconds;
        this.display = clone(this.from);
        this.values = [];
        this.paths = [];
        this.initialBodies = this.display.bodies;
        this.births = [];
        channels(this.from.interstellar, next.interstellar, this.display.interstellar, this.values);
        const before = new Map(this.from.bodies.map((b) => [b.id, b]));
        const after = new Map(next.bodies.map((b) => [b.id, b]));
        const shown = new Map(this.display.bodies.map((b) => [b.id, b]));
        const primary = this.from.bodies
          .filter((b) => !b.catalog)
          .reduce((best, b) => (!best || b.mass > best.mass ? b : best), null);
        const days = next.time - this.from.time;
        for (const body of this.display.bodies) {
          const end = after.get(body.id);
          if (!end) continue;
          channels(body.environment, end.environment, body.environment, this.values);
          for (const key of ['mass', 'radius'])
            if (Number.isFinite(body[key]) && Number.isFinite(end[key]))
              this.values.push([body, key, body[key], end[key]]);
          const parentId = body.parent || (body.id !== primary?.id ? primary?.id : null);
          const parent = before.get(parentId);
          const endParent = after.get(parentId);
          if (parent && endParent && shown.has(parentId)) {
            if (
              end.catalog &&
              end.impact_origin?.birth_a &&
              end.kepler &&
              getSolver()?.placeSatellite
            ) {
              if (body.debris) {
                // A single worker interval can straddle the last conjunction. Keep
                // both versions so seeking within that interval is deterministic.
                const host = shown.get(parentId);
                this.births.push({
                  moon: clone(end),
                  host,
                  disk: host.impact_disk,
                  mass: endParent.mass,
                });
              } else if (body.impact_origin?.birth_a) {
                this.paths.push({
                  body,
                  parentId,
                  placeSatellite: getSolver().placeSatellite,
                });
                continue;
              }
            }
            const a = body.position.map((x, k) => x - parent.position[k]);
            const b = end.position.map((x, k) => x - endParent.position[k]);
            const velocity = body.velocity.map((x, k) => x - parent.velocity[k]);
            const orbit = body.kepler;
            const solver = getSolver();
            const mu =
              orbit?.period > 0
                ? ((2 * Math.PI) / orbit.period) ** 2 * orbit.a ** 3
                : G * (parent.mass + body.mass);
            // Amostrar o vetor completo na mesma fase. Manter a velocidade
            // inicial enquanto a posição gira inverte a corrente a cada meia volta.
            if (solver && mu > 0 && !body.debris) {
              const orbitAt = (t) => solver.driftConic(a, velocity, mu, t * days);
              this.paths.push({ body, parentId, orbitAt });
            } else this.paths.push({ body, parentId, at: arc(a, b, velocity) });
          } else
            this.paths.push({
              body,
              at: (t) =>
                body.position.map((_, k) => mix(before.get(body.id).position[k], end.position[k], t)),
            });
        }
        for (const path of this.paths) {
          path.start = before.get(path.body.id);
          path.end = after.get(path.body.id);
        }
        this.byPath = new Map(this.paths.map((p) => [p.body.id, p]));
        return this.sample(now);
      }
      sample(now) {
        if (!this.to) return this.display;
        const t = Math.max(0, Math.min(1, (now - this.started) / Math.max(1, this.duration)));
        this.display.time = mix(this.from.time, this.to.time, t);
        for (const [object, key, a, b] of this.values) object[key] = mix(a, b, t);
        const done = new Set();
        const active = new Set();
        const place = (path) => {
          if (done.has(path.body.id) || active.has(path.body.id)) return;
          active.add(path.body.id);
          const parent = this.byPath.get(path.parentId);
          if (parent) place(parent);
          if (path.placeSatellite) path.placeSatellite(path.body, parent.body, this.display.time);
          else if (path.orbitAt) {
            if (t === 0 || t === 1) {
              const sample = t === 0 ? path.start : path.end;
              path.body.position = [...sample.position];
              path.body.velocity = [...sample.velocity];
            } else {
              const sample = path.orbitAt(t);
              path.body.position = sample.position.map((v, k) => v + parent.body.position[k]);
              path.body.velocity = sample.velocity.map((v, k) => v + parent.body.velocity[k]);
            }
          } else {
            const local = path.at(t);
            path.body.velocity = path.start.velocity.map((v, k) => mix(v, path.end.velocity[k], t));
            path.body.position = local.map((v, k) => v + (parent?.body.position[k] || 0));
          }
          active.delete(path.body.id);
          done.add(path.body.id);
        };
        this.paths.forEach(place);
        if (this.births.length) {
          this.display.bodies = this.initialBodies;
          for (const { host, disk } of this.births) host.impact_disk = disk;
          for (const { moon, host, mass } of this.births) {
            const { formed, batch } = moon.impact_origin;
            if (this.display.time < formed) continue;
            this.display.bodies = this.display.bodies.filter((b) => b.debris?.batch !== batch);
            this.display.bodies.push(moon);
            host.impact_disk = host.impact_disk?.filter((p) => p.batch !== batch);
            if (!host.impact_disk?.length) delete host.impact_disk;
            // Use the remnant mass that established the orbit, even if the visible
            // host is still interpolating the return of material from the disk.
            getSolver().placeSatellite(
              moon,
              { mass, position: host.position, velocity: host.velocity },
              this.display.time,
            );
          }
        }
        const progress = Math.max(
          0,
          Math.min(1, (this.display.time - this.initial.time) / this.days),
        );
        for (const spin of this.spins)
          this.rotation.set(spin.id, spin.start + spin.period * spin.turns * progress);
        return this.display;
      }
      finish() {
        this.current = this.to;
        return this.current;
      }
    };
  }

  window.OrbitaTimePlayback = createTimePlayback(() => window.OrbitaLocalSimulation);

})();
