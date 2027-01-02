// Each instance owns its mutable state. Controllers receive only the groups they use.
export function createLabState() {
  return {
    labSession: {
      target: null,
      stellar: false,
      undo: [],
      busy: false,
      timeJumpBusy: false,
      lastFormTarget: null,
      meteorReturnSpeed: null,
      picking: false,
      pickWasPlaying: false,
      aim: { latitude: 0, longitude: 0 },
      cinemaSuppressed: false,
      cinemaProjectile: null,
      factorsKey: '',
      launchSequence: 0,
      dismissed: null,
      proximityOpened: false,
      doseByLayer: false,
    },
    previewState: {
      previewYaw: 0.7,
      previewPitch: 0.35,
      previewRoll: 0,
      previewZoom: 1,
      previewKey: '',
      previewView: null,
      lastPreviewNow: 0,
    },
  };
}
