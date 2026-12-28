// Keep a bounded window even when the panel stays open throughout a session.
export function createDiagnostics(session) {
  const panel = document.createElement('pre');
  panel.id = 'diagnostics';
  panel.style.cssText =
    'position:fixed;bottom:5rem;left:1rem;z-index:9999;pointer-events:none;background:#071120ed;color:#cff6ff;padding:12px;border:1px solid #487482;border-radius:8px;font:12px/1.55 monospace';
  document.body.append(panel);
  const samples = new Map();
  let previous;
  let refreshed = -Infinity;

  function record(metric, milliseconds) {
    if (!samples.has(metric)) samples.set(metric, []);
    const values = samples.get(metric);
    values.push(milliseconds);
    if (values.length > 120) values.shift();
  }

  function mean(metric) {
    const values = samples.get(metric);
    return values?.length
      ? values.reduce((sum, value) => sum + value, 0) / values.length
      : undefined;
  }

  function refresh(state) {
    const frame = mean('frame');
    const time = (key) => mean(key)?.toFixed(2) ?? '—';
    const debris = state.bodies.filter((body) => body.debris).length;
    panel.textContent = [
      `${frame ? (1000 / frame).toFixed(1) : '—'} FPS · quadro ${time('frame')} ms`,
      `Desenho ${time('render')} ms · física ${time('physics')} ms`,
      `Cópia ${time('copy')} ms · ΔE/E ${state.energy_error?.toExponential(2) ?? '—'}`,
      `Worker ${time('worker')} ms · comunicação ${time('transfer')} ms`,
      `${state.bodies.length} corpos · ${debris} partículas de detritos`,
      `${diagnostics.stars} estrelas visíveis`,
    ].join('\n');
  }

  const diagnostics = {
    samples,
    record,
    stars: 0,
    wrapRender(draw) {
      return (now = performance.now()) => {
        const start = performance.now();
        draw(now);
        record('render', performance.now() - start);
        if (previous !== undefined && now > previous) record('frame', now - previous);
        previous = now;
        if (session.snapshot && now - refreshed >= 500) {
          refresh(session.snapshot);
          refreshed = now;
        }
      };
    },
  };
  return diagnostics;
}
