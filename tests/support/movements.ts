import type { LayerRequest, Moment, Movement } from "./browser.ts";
import { paintTestPicture } from "./picture.ts";

const PICTURE = `data:image/png;base64,${paintTestPicture().toString("base64")}`;

/** From one side to the other and back, turning a little. */
const placeAt = (time: number): Partial<LayerRequest> => ({
  panX: 0.5 + 0.3 * Math.sin(time / 12),
  panY: 0.5 + 0.2 * Math.cos(time / 17),
  rotation: 0.02 * time,
});

/** The last layer moves, and those below it stay. */
const steps = (from: number, to: number, below: number): Moment[] =>
  Array.from({ length: to - from }, (_, i) => ({
    time: from + i,
    layers: [...Array(below).fill({}), placeAt(from + i)],
  }));

/** The last layer is gone, and time goes on. */
const gone = (from: number, count: number, below: number): Moment[] =>
  Array.from({ length: count }, (_, i) => ({
    time: from + i,
    layers: [...Array(below).fill({}), { visible: false }],
  }));

const mover = (scale: number, fields: object = {}): LayerRequest => ({
  picture: PICTURE,
  scale,
  ...placeAt(0),
  ...fields,
});

/** A background so faint that what is drawn before it fades out little by little. */
const faint = (alpha: number): LayerRequest => ({
  type: "background",
  picture: "",
  color: "#c04080",
  shaders: [{ type: "adjustment", alpha }],
});

/** Its colour is see-through itself, and the trails end as what 8 bits hold of it: 10, 3 and 7 of 13. */
export const FADING_BACKGROUND: Movement = {
  scene: {
    layers: [{ type: "background", picture: "", color: "#c040800d" }],
    floats: true,
  },
  moments: Array.from({ length: 300 }, (_, time) => ({ time })),
  trailFade: 0,
};

export type MovementCheck = Movement & {
  /** Nothing else is left at the end: the red, green, blue and alpha of every pixel. */
  endsAs?: [red: number, green: number, blue: number, alpha: number];
};

/** In the size of the reference pictures. */
export const MOVEMENTS: Record<string, MovementCheck> = {
  "trails, over a background with alpha 5 %": {
    scene: { layers: [faint(0.05), mover(0.4)], floats: true },
    moments: steps(0, 60, 1),
    trailFade: 0,
  },
  "ghosts, over a background with alpha 1 %": {
    scene: { layers: [faint(0.01), mover(0.4)], floats: true },
    moments: [...steps(0, 40, 1), ...gone(40, 800, 1)],
    trailFade: 0,
    endsAs: [192, 64, 128, 255],
  },
  "trails, with a Trail fade of 5 %": {
    scene: { layers: [mover(0.4)], floats: true },
    moments: steps(0, 60, 0),
    trailFade: 0.05,
  },
  "ghosts, with a Trail fade of 1 %": {
    scene: { layers: [mover(0.4)], floats: true },
    moments: [...steps(0, 40, 0), ...gone(40, 800, 0)],
    trailFade: 0.01,
    endsAs: [0, 0, 0, 0],
  },
  "Onion Skin, on the scene": {
    scene: {
      layers: [mover(0.4)],
      shaders: [{ type: "onion_skin", copies: 12, spacing: 5 }],
    },
    moments: steps(0, 90, 0),
  },
  "Movement Extraction, on the scene": {
    scene: {
      layers: [mover(0.4)],
      shaders: [{ type: "movement_extraction", delay: 8 }],
    },
    moments: steps(0, 90, 0),
  },
  "Datamosh, on the scene": {
    scene: { layers: [mover(0.4)], shaders: [{ type: "datamosh", blockSize: 8 }] },
    moments: steps(0, 90, 0),
  },
  "Time Slice, on the scene": {
    scene: { layers: [mover(0.4)], shaders: [{ type: "time_slice" }] },
    moments: steps(0, 90, 0),
  },
};

const FULL: LayerRequest = { picture: PICTURE, fillCanvas: true };
const LARGE = mover(2.5);
/** So many steps are compared, and then as many again are timed. */
const COMPARED = 30;
const TIMED = 200;

const large = (
  scene: Movement["scene"],
  trailFade?: number,
): MovementCheck => ({
  scene,
  moments: steps(0, COMPARED, scene.layers.length - 1),
  timed: steps(COMPARED, COMPARED + TIMED, scene.layers.length - 1),
  trailFade,
});

/** At 1920 x 1080, and timed. */
export const LARGE_MOVEMENTS: Record<string, MovementCheck> = {
  "1080p, no shaders": large({ layers: [FULL, LARGE] }),
  "1080p, six shaders": large({
    layers: [
      { ...FULL, shaders: [{ type: "hue_offset", offset: 120 }, { type: "blur" }] },
      { ...LARGE, shaders: [{ type: "halftone" }, { type: "drop_shadow" }] },
    ],
    shaders: [{ type: "adjustment", contrast: 1.2 }, { type: "hnoise" }],
  }),
  "1080p, Onion Skin with 6 copies": large({
    layers: [FULL, { ...LARGE, shaders: [{ type: "onion_skin", copies: 6, spacing: 4 }] }],
  }),
  "1080p, Movement Extraction": large({
    layers: [FULL, LARGE],
    shaders: [{ type: "movement_extraction", delay: 5 }],
  }),
  "1080p, Datamosh": large({ layers: [FULL, LARGE], shaders: [{ type: "datamosh" }] }),
  "1080p, Time Slice": large({ layers: [FULL, LARGE], shaders: [{ type: "time_slice" }] }),
  "1080p, trails with a Trail fade of 5 %, and six shaders": large(
    {
      layers: [
        {
          ...mover(1.5),
          shaders: [{ type: "hue_offset", offset: 120 }, { type: "halftone", mode: "cmyk" }, { type: "outer_glow" }],
        },
      ],
      shaders: [{ type: "adjustment", contrast: 1.2 }, { type: "blur" }, { type: "hnoise" }],
      floats: true,
    },
    0.05,
  ),
};
