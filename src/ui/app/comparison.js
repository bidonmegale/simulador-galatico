import { EARTH_MASS_IN_SOLAR_MASSES } from '../../core/physics/units.js';
import { createOrbitComparison } from '../../infrastructure/browser/services.js';
export function createComparisonController({
  comparisonState,
  simulationSession,
  navigationState,
  $,
  ctx,
  planetRenderer,
  galaxyRenderer,
  number,
  simulationCalendar,
  toast,
  api,
  sceneOrigin,
  updateSystemNavigation,
  project,
  line,
  home,
}) {
  function stopOrbitComparison() {
    comparisonState.orbitComparison?.model.stop();
    comparisonState.orbitComparison = null;
    comparisonState.comparisonTarget = null;
    comparisonState.comparisonTracks.clear();
    $('comparison-panel').hidden = true;
    if (simulationSession.snapshot) updateSystemNavigation();
  }
  function startOrbitComparison(before, after, removed) {
    stopOrbitComparison();
    const planets = after.bodies.filter((b) => b.kind === 'planet');
    if (!planets.length) return;
    comparisonState.comparisonTarget = (
      planets.find((b) => b.name === (removed.id === 'sun' ? 'Terra' : 'Saturno')) || planets[0]
    ).id;
    $('comparison-target').replaceChildren(
      ...planets.map((b) => {
        const option = document.createElement('option');
        option.value = b.id;
        option.textContent = b.name;
        return option;
      }),
    );
    $('comparison-target').value = comparisonState.comparisonTarget;
    $('comparison-title').textContent = `${removed.name} removido`;
    $('comparison-panel').hidden = false;
    comparisonState.orbitComparison = {
      start: before.time,
      model: createOrbitComparison(before, receiveOrbitComparison, planetRenderer.tideSettings),
    };
    receiveOrbitComparison({
      ready: true,
      time: before.time,
      differences: planets.map((b) => {
        const relative = b.position.map((v, k) => v - sceneOrigin(after)[k]);
        return {
          id: b.id,
          name: b.name,
          color: b.color,
          position: relative,
          reference: [...relative],
          km: 0,
        };
      }),
    });
    comparisonState.orbitComparison.model.update(after);
    updateSystemNavigation();
  }
  function receiveOrbitComparison(result) {
    if (!comparisonState.orbitComparison) return;
    if (result.error) {
      $('comparison-status').textContent =
        'Não foi possível calcular a referência: ' + result.error;
      return;
    }
    if (!result.ready) {
      $('comparison-status').textContent = 'Calculando o cenário de referência…';
      return;
    }
    for (const difference of result.differences) {
      if (!comparisonState.comparisonTracks.has(difference.id))
        comparisonState.comparisonTracks.set(difference.id, []);
      const track = comparisonState.comparisonTracks.get(difference.id);
      const previous = track.at(-1);
      if (!previous || result.time - previous.time >= 0.25)
        track.push({ ...difference, time: result.time });
      if (track.length > 1600) track.shift();
    }
    if (!result.differences.some((b) => b.id === comparisonState.comparisonTarget))
      comparisonState.comparisonTarget = result.differences[0]?.id;
    $('comparison-target').value = comparisonState.comparisonTarget || '';
    updateComparisonReadout();
  }
  function updateComparisonReadout() {
    const track = comparisonState.comparisonTracks.get(comparisonState.comparisonTarget) || [];
    const last = track.at(-1);
    $('comparison-distance').textContent = last
      ? `${number(last.km, last.km < 1 ? 3 : 0)} km`
      : 'Calculando…';
    $('comparison-elapsed').textContent =
      `${number(last ? last.time - comparisonState.orbitComparison.start : 0, 1)} dias após a remoção`;
    const chart = $('comparison-chart');
    const context = chart.getContext('2d');
    const w = chart.width;
    const h = chart.height;
    context.clearRect(0, 0, w, h);
    context.strokeStyle = '#71809a55';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(2, h - 7);
    context.lineTo(w - 2, h - 7);
    context.stroke();
    if (!last) return;
    $('comparison-current').style.color = last.color;
    const first = track[0];
    const range = Math.max(1e-8, last.time - first.time);
    const maximum = Math.max(1e-6, ...track.map((p) => p.km));
    context.beginPath();
    track.forEach((p, i) => {
      const x = 3 + ((p.time - first.time) / range) * (w - 6);
      const y = h - 8 - (p.km / maximum) * (h - 14);
      if (i) context.lineTo(x, y);
      else context.moveTo(x, y);
    });
    context.strokeStyle = last.color;
    context.lineWidth = 2;
    context.stroke();
  }
  function drawOrbitComparison() {
    if (!comparisonState.orbitComparison || navigationState.systemRoot) return;
    const track = comparisonState.comparisonTracks.get(comparisonState.comparisonTarget);
    if (!track?.length) return;
    const origin = sceneOrigin();
    const toWorld = (p) => p.map((v, k) => v + origin[k]);
    ctx.setLineDash([5, 5]);
    line(
      track.map((p) => toWorld(p.reference)),
      'rgba(212,221,236,.75)',
      1.4,
    );
    ctx.setLineDash([]);
    line(
      track.map((p) => toWorld(p.position)),
      track.at(-1).color,
      2,
    );
    const ghost = project(toWorld(track.at(-1).reference));
    if (ghost) {
      ctx.strokeStyle = '#d4ddecaa';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(ghost.x, ghost.y, 7, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  $('close-comparison').onclick = stopOrbitComparison;
  $('comparison-target').onchange = (e) => {
    comparisonState.comparisonTarget = e.target.value;
    home();
    updateComparisonReadout();
  };
  $('comparison-speed').onclick = () => {
    home();
    api('control', { speed: 365, paused: false }).catch((err) => toast(err.message));
  };
  function updateImpactHistory() {
    const signature = JSON.stringify([
      simulationSession.snapshot.epoch,
      simulationSession.snapshot.collision_count,
      (simulationSession.snapshot.events || []).map((e) => e.id),
    ]);
    if (signature === comparisonState.historySignature) return;
    comparisonState.historySignature = signature;
    $('impact-count').textContent = String(simulationSession.snapshot.collision_count || 0);
    const events = [...(simulationSession.snapshot.events || [])].reverse();
    $('impact-history').replaceChildren();
    if (!events.length) {
      const paragraph = document.createElement('p');
      paragraph.className = 'muted';
      paragraph.textContent = 'Nenhum impacto registrado ainda.';
      $('impact-history').append(paragraph);
      return;
    }
    for (const e of events) {
      const row = document.createElement('article');
      const title = document.createElement('strong');
      const details = document.createElement('p');
      row.className = 'impact-row';
      title.textContent = `${e.names[1]} → ${e.names[0]}`;
      const date = simulationCalendar(e.time);
      details.textContent = `${date.date} · ${date.clock} · ${number(e.speed_kms, 1)} km/s · ${e.second_survivor ? 'contato rasante · os dois corpos sobreviveram' : e.ejected_mass_solar ? `${number(e.ejected_mass_solar / EARTH_MASS_IN_SOLAR_MASSES, 4)} massas terrestres ejetadas` : 'fusão'}`;
      if (e.ejecta_budget && e.ejected_mass_solar) {
        const share = (key) =>
          number((100 * e.ejecta_budget[key].mass) / e.ejected_mass_solar, 1) + '%';
        details.textContent += ` · retorno ${share('fallback')} · órbita ${share('orbit')} · escape ${share('escape')}`;
      }
      row.append(title, details);
      $('impact-history').append(row);
    }
  }
  function updateGraphicsStatus() {
    const graphicsUnavailable =
      navigationState.viewMode === 'galaxy'
        ? galaxyRenderer.starLayer?.available === false
        : !planetRenderer.available;
    $('webgl-required').hidden = !graphicsUnavailable;
  }

  return {
    stopOrbitComparison,
    updateImpactHistory,
    drawOrbitComparison,
    updateGraphicsStatus,
    startOrbitComparison,
  };
}
