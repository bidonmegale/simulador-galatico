const baseFor = (state, id) =>
  state.interstellar?.missions.find((m) => m.target === id && m.status === 'outpost');
const claim = (m) =>
  m?.status === 'outpost'
    ? 0.001 * (m.base?.projects.collectors || 0) + 0.5 * (m.base?.projects.dyson || 0)
    : 0;

export { baseFor, claim };
