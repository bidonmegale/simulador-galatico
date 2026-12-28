import type { Vector3, CelestialBody } from './simulation';

export interface RendererOptions {
  /** Relógio da animação em milissegundos. */
  now?: number;
  /** Dias simulados. */
  time?: number;
  rotationTime?: number;
  yaw?: number;
  pitch?: number;
  roll?: number;
  zoom?: number;
  pixelRatio?: number;
  viewport?: [number, number];
  viewportExtent?: number;
  center?: [number, number];
  light?: Vector3;
  cinematic?: boolean;
  encounter?: boolean;
  comparison?: boolean;
  bake?: boolean;
  debrisTime?: number;
  contactVisible?: (point: number[]) => boolean;
  lunarSequence?: ReturnType<typeof import('../rendering/planets/disk-playback.js').diskPlayback>;
  approachBodies?: CelestialBody[];
  fragmentAxis?: Vector3;
  fragmentHeat?: number;
  fragmentStrain?: number;
  giantVapor?: boolean;
  replayImpact?: ReturnType<typeof import('../rendering/planets/impacts.js').impactEffect>;
  tide?: ReturnType<typeof import('../rendering/planets/tides.js').approachTide>;
}
