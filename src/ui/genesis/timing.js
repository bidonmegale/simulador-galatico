export { contactClipSeconds as clipDuration } from '../../rendering/planets/timing.js';
export const slowMotion = 0.25;
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const ease = (x) => {
  x = clamp(x, 0, 1);
  return x * x * (3 - 2 * x);
};
// Only the host at contact and its short clock history are needed. The
// renderer can reconstruct the material and every orbit from those inputs.
// Never load a snapshot into the simulation or fire a second collision.
export function clipTime(clip, seconds) {
  const frames = clip.frames;
  const i = frames.findIndex((f) => f.seconds >= seconds);
  if (i < 0) return frames.at(-1).time;
  if (!i) return frames[0].time;
  const a = frames[i - 1];
  const b = frames[i];
  return a.time + ((b.time - a.time) * (seconds - a.seconds)) / (b.seconds - a.seconds);
}
export function playbackRate(shot, replay, snapshot) {
  if (!shot) return null;
  if (replay || shot.evolving || shot.finished) return 0;
  if (!shot.event || shot.event.second_survivor) return shot.rate;
  const period = shot.disk.find((p) => p.group)?.period || 0.15;
  return Math.min(snapshot.speed, period * (0.004 + 0.038 * ease(shot.contactSeconds / 11)));
}
