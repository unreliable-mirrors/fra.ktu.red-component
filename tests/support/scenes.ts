import { AVAILABLE_SHADERS } from "../../dist/index.js";
import type { LayerRequest, SceneRequest, ShaderRequest } from "./browser.ts";
import {
  paintFlatPicture,
  paintMaskPicture,
  paintRectangle,
  paintTestPicture,
} from "./picture.ts";

const asAddress = (png: Buffer) =>
  "data:image/png;base64," + png.toString("base64");

const TEST_PICTURE = asAddress(paintTestPicture());
const MASK_PICTURE = asAddress(paintMaskPicture());
const FLAT_PICTURE = asAddress(paintFlatPicture());
const RECTANGLE = asAddress(paintRectangle());

/** For the fields whose default value is picked at random. */
const FIXED: Record<string, object> = {
  bichromatic_split: { lowColor: "#2b1bd6", highColor: "#ffb01f" },
  hue_offset: { offset: 120 },
  palette_recolour: {
    color1: "#ff0f4b",
    color2: "#ffd60f",
    color3: "#0fff8b",
    color4: "#0f9fff",
    color5: "#a70fff",
  },
  recolour: { toColor: "#ff0fc3" },
};

const OFF = { redDryWet: 0, greenDryWet: 0, blueDryWet: 0, alphaDryWet: 0 };

/** The scene for one shader. The masks get a second layer, which isn't visible itself. */
const sceneOf = (type: string, fields: object = {}): SceneRequest => {
  const shader: ShaderRequest = { type, ...FIXED[type], ...fields };
  const layers: LayerRequest[] =
    type === "mask_to"
      ? [{ picture: MASK_PICTURE }, { picture: TEST_PICTURE, visible: false }]
      : type === "mask_from"
        ? [{ picture: TEST_PICTURE }, { picture: MASK_PICTURE, visible: false }]
        : [{ picture: TEST_PICTURE }];
  if (type.startsWith("mask_")) {
    shader.layer = 1;
  }
  return { layers, shaders: [shader] };
};

const onLayer = ({ layers, shaders }: SceneRequest): SceneRequest => ({
  layers: layers.map((layer, i) => (i === 0 ? { ...layer, shaders } : layer)),
});

const perShader = (scene: (type: string) => SceneRequest, name: string) =>
  Object.fromEntries(
    AVAILABLE_SHADERS.map((type) => [`${type} ${name}`, scene(type)]),
  );

/** Each of these has a picture in `pictures/`. */
export const REFERENCE_SCENES: Record<string, SceneRequest> = {
  original: { layers: [{ picture: TEST_PICTURE }] },
  ...Object.fromEntries(AVAILABLE_SHADERS.map((type) => [type, sceneOf(type)])),
  // Their default values change nothing or little, so these have a picture with other values too.
  "hnoise-strong": sceneOf("hnoise", {
    noiseSize: 20,
    lineThickness: 4,
    strength: 0.5,
  }),
  "adjustment-strong": sceneOf("adjustment", {
    gamma: 1.5,
    contrast: 1.4,
    saturation: 0.5,
    brightness: 0.9,
    red: 1.2,
    blue: 0.6,
  }),
  "light_split-on": sceneOf("light_split", { darken: true, lighten: true }),
};

const small = (type: string, fields: object): SceneRequest => ({
  layers: [
    { picture: FLAT_PICTURE, scale: 0.5, shaders: [{ type, ...fields }] },
  ],
});

export const CHECK_SCENES: Record<string, SceneRequest> = {
  ...perShader((type) => sceneOf(type, OFF), "off"),
  ...perShader((type) => onLayer(sceneOf(type)), "on a layer"),
  "mask picture": { layers: [{ picture: MASK_PICTURE }] },

  "blur, small": small("blur", { radius: 10 }),
  "hsb_blur, small": small("hsb_blur", {
    hueRadius: 10,
    saturationRadius: 10,
    lightnessRadius: 10,
  }),
  "stroke, small": {
    layers: [
      {
        picture: RECTANGLE,
        scale: 0.6,
        shaders: [{ type: "outer_stroke", thickness: 12 }],
      },
    ],
  },

  "mask_from, opened": { ...onLayer(sceneOf("mask_from")), opened: true },
  "mask_to, opened": { ...onLayer(sceneOf("mask_to")), opened: true },
  "mask_from under a layer with a shader": {
    layers: [
      ...onLayer(sceneOf("mask_from")).layers,
      {
        picture: FLAT_PICTURE,
        scale: 0.3,
        panX: 0.8,
        panY: 0.8,
        shaders: [{ type: "adjustment" }],
      },
    ],
  },
  "mask_from a smaller layer, off": {
    layers: [
      {
        picture: TEST_PICTURE,
        shaders: [{ type: "mask_from", layer: 1, ...OFF }],
      },
      { picture: MASK_PICTURE, scale: 0.5, visible: false },
    ],
  },
  "mask_from that hides nothing": {
    layers: [
      {
        picture: TEST_PICTURE,
        shaders: [
          { type: "mask_from", layer: 1, lowThreshold: 0.9, topThreshold: 1 },
        ],
      },
      { picture: FLAT_PICTURE, visible: false },
    ],
  },
};
