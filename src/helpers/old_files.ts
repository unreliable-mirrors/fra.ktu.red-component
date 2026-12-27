import type { SceneState } from "../types/red_scene_state.js";

type Thing = { type: string; signaledFields: Record<string, string> } & Record<
  string,
  unknown
>;

// Fields that a kind of thing didn't have from its first day, with what it did before it had them. That is not always
// what a new thing gets.

const OF_EVERYTHING = { signaledFields: {} };
const OF_LAYERS = { shaders: [], boundingBox: false };
const OF_PICTURES = {
  fillCanvas: false,
  rotation: 0,
  anchorX: 0.5,
  anchorY: 0.5,
  angle: 0,
};
const OF_SHADERS = { alphaDryWet: 1 };

/** Of one type of layer, shader or modulator. */
const OF_TYPE: Record<string, Record<string, unknown>> = {
  video: OF_PICTURES,
  camera: { ...OF_PICTURES, cameraId: "" },
  bayer_dithering: { pixelSize: 1 },
  bichromatic_split: { steps: 0, flatColors: false },
  crosses: { not: false },
  montecarlo: { not: false },
  posterize: { threshold: 0.5 },
  primary_dithering: {
    black: true,
    white: true,
    color1: "#ff0000",
    color2: "#00ff00",
    color3: "#0000ff",
  },
  lfo: { waveform: "sine" },
};

const complete = (
  thing: Record<string, unknown>,
  ...fields: (Record<string, unknown> | undefined)[]
): void => {
  for (const [field, value] of fields.flatMap((of) => Object.entries(of ?? {}))) {
    if (thing[field] === undefined) {
      thing[field] = structuredClone(value);
    }
  }
};

/** It had one threshold, and now has two with a gradient between them. */
const splitThreshold = (lumaKey: Thing): void => {
  const { threshold, signaledFields } = lumaKey;
  for (const field of ["lowThreshold", "topThreshold"]) {
    if (lumaKey[field] === undefined) {
      lumaKey[field] = threshold ?? 0.5;
      if (signaledFields.threshold) {
        signaledFields[field] ??= signaledFields.threshold;
      }
    }
  }
};

const completeThings = (things: unknown[], ofKind = {}): void => {
  for (const thing of things as Thing[]) {
    complete(thing, OF_EVERYTHING, ofKind, OF_TYPE[thing.type]);
    if (thing.type === "luma_key") {
      splitThreshold(thing);
    }
  }
};

/**
 * Gives a scene, such as one of a file that was saved long ago, every field that was added since, so that it looks as it
 * did then. Whoever adds a field to a layer, shader or modulator that exists adds it here too.
 */
export const completeScene = (scene: SceneState): void => {
  complete(scene, { layers: [], shaders: [], modulators: [], signals: [] });
  completeThings(scene.layers, OF_LAYERS);
  for (const layer of scene.layers) {
    completeThings(layer.shaders, OF_SHADERS);
  }
  completeThings(scene.shaders, OF_SHADERS);
  completeThings(scene.modulators);
};
