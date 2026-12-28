const IMPACT_DURATION = 28000;
const IMPACT_LEAD = 0.55;
const DEFAULT_IMPACT_DURATION = 20000;
// A visão normal e o cinema protegem a mesma janela de compressão que
// pode ser revista em câmera lenta, com ao menos dez amostras por segundo.
export const contactClipSeconds = 3;
export const maxContactStepSeconds = 0.1;
const ease01 = (t) => {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
};
function impactTiming(effect) {
  return effect.duration || DEFAULT_IMPACT_DURATION;
}
function impactElapsed(effect, now) {
  return (effect.pausedAt ?? now) - effect.born;
}
function impactAge(effect, now) {
  const lead = effect.giant ? 0 : IMPACT_LEAD * 1000;
  return (impactElapsed(effect, now) - lead) / ((impactTiming(effect) - lead) / 19);
}

export { ease01, impactElapsed, impactAge, IMPACT_LEAD, impactTiming, IMPACT_DURATION };
